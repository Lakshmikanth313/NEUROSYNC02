import type {
  Appointment,
  DigitalTwinData,
  PatientProfile,
  RehabExercise,
  RehabSession,
  RiskPrediction,
  RiskExplorerInputs,
  Role,
  SymptomLog,
  UserProfile,
  VitalsTelemetry
} from '../types';
import { rehabExerciseCatalog } from './exerciseCatalog';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const AUTH_NO_REFRESH_PATHS = new Set([
  '/api/auth/signup',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/auth/forgot-password',
  '/api/auth/reset-password'
]);

type ApiPayload = Record<string, any>;

class ApiService {
  private refreshPromise: Promise<boolean> | null = null;

  async checkHealth(): Promise<boolean> {
    try {
      const response = await fetch(`${BASE_URL}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }

  clearToken(): void {
    if (typeof window !== 'undefined') localStorage.removeItem('neurosync_token');
  }

  private async request<T extends ApiPayload>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (init.body) headers.set('Content-Type', 'application/json');

    const execute = async () => {
      try {
        return await fetch(`${BASE_URL}${path}`, {
          ...init,
          headers,
          credentials: 'include'
        });
      } catch {
        throw new Error('Cannot reach the NeuroSync backend. Start the server and try again.');
      }
    };

    let response = await execute();
    if (response.status === 401 && !AUTH_NO_REFRESH_PATHS.has(path)) {
      if (await this.refreshSession()) response = await execute();
    }

    const payload = await response.json().catch(() => ({})) as ApiPayload;
    if (!response.ok || payload.success === false) {
      if (response.status === 401 || response.status === 403) this.clearToken();
      throw new Error(payload.message || `Request failed (${response.status})`);
    }
    return payload as T;
  }

  private async refreshSession(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = fetch(`${BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' }
      })
        .then((response) => response.ok)
        .catch(() => false);
    }
    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  private mapUser(user: ApiPayload): UserProfile {
    const backendRole = String(user.role || 'PATIENT').toUpperCase();
    const role: Role = ['THERAPIST', 'DOCTOR', 'CLINICIAN'].includes(backendRole)
      ? 'CLINICIAN'
      : backendRole === 'ADMIN' ? 'ADMIN' : 'PATIENT';
    return {
      id: user.uid || user.id,
      patientId: user.patientId || undefined,
      email: user.email,
      name: user.name,
      role,
      specialization: user.specialization || '',
      licenseNumber: user.licenseNumber || ''
    };
  }

  async login(email: string, password: string, rememberMe: boolean): Promise<{ user: UserProfile }> {
    const data = await this.request<ApiPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password, rememberMe })
    });
    if (!data.user) throw new Error('The server returned an incomplete authentication response.');
    return { user: this.mapUser(data.user) };
  }

  async register(input: {
    email: string;
    password: string;
    name: string;
  }): Promise<void> {
    await this.request<ApiPayload>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        fullName: input.name.trim(),
        email: input.email.trim(),
        password: input.password
      })
    });
  }

  async logout(): Promise<void> {
    await this.request<ApiPayload>('/api/auth/logout', { method: 'POST' });
    this.clearToken();
  }

  async forgotPassword(email: string): Promise<void> {
    await this.request<ApiPayload>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim() })
    });
  }

  async resetPassword(token: string, password: string): Promise<void> {
    await this.request<ApiPayload>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password })
    });
  }

  async getCurrentUser(): Promise<UserProfile> {
    const data = await this.request<ApiPayload>('/api/auth/me');
    if (!data.user) throw new Error('The server did not return your account profile.');
    return this.mapUser(data.user);
  }

  private mapPatient(patient: ApiPayload): PatientProfile {
    return {
      id: patient.id || patient.patientId,
      userId: patient.userId,
      name: patient.name,
      age: patient.age || 0,
      gender: patient.gender || 'Not specified',
      strokeType: patient.strokeType || 'Ischemic',
      strokeDate: patient.strokeDate || '',
      severity: patient.severity || 'Moderate',
      affectedSide: patient.affectedSide || 'Right',
      conditionStatus: patient.conditionStatus || 'Stable',
      riskScore: patient.riskScore || 0,
      emergencyContact: patient.emergencyContact || '',
      assignedTherapistId: patient.assignedTherapistId || patient.assignedDoctorId || '',
      therapistName: patient.therapistName || patient.assignedDoctorName || '',
      lastActive: patient.lastActive || 'Recently'
    };
  }

  async getPatient(id: string): Promise<PatientProfile> {
    const data = await this.request<ApiPayload>(`/api/v1/patients/${encodeURIComponent(id)}`);
    if (!data.patient) throw new Error('Patient profile was not found.');
    return this.mapPatient(data.patient);
  }

  async getAllPatients(): Promise<PatientProfile[]> {
    const data = await this.request<ApiPayload>('/api/v1/patients');
    return (data.patients || []).map((patient: ApiPayload) => this.mapPatient(patient));
  }

  async createOrUpdatePatient(patientData: Partial<PatientProfile>): Promise<PatientProfile> {
    const data = await this.request<ApiPayload>('/api/v1/patients', {
      method: 'POST',
      body: JSON.stringify(patientData)
    });
    if (!data.patient) throw new Error('The server did not save the patient profile.');
    return this.mapPatient(data.patient);
  }

  async getDigitalTwin(patientId: string): Promise<DigitalTwinData> {
    const data = await this.request<ApiPayload>(`/api/v1/digital-twin/${encodeURIComponent(patientId)}`);
    const twin = data.twin || data.digitalTwin;
    if (!twin) throw new Error('Digital twin data is not available for this patient.');
    return {
      id: twin.id || `twin-${patientId}`,
      patientId: twin.patientId || patientId,
      motorFunctionScore: twin.motorSymmetry ?? twin.motorFunctionScore ?? 0,
      cognitiveFunctionScore: twin.cognitiveClarityScore ?? twin.cognitiveFunctionScore ?? 0,
      overallRecoveryScore: twin.neuralHealthIndex ?? twin.overallRecoveryScore ?? 0,
      brainActivityLevel: twin.brainActivityLevel ?? 0,
      neuroplasticityIndex: twin.neuroplasticityIndex ?? 0,
      activePathways: twin.activePathways || [],
      affectedBrainRegions: twin.activeBrainRegions || twin.affectedBrainRegions || [],
      strokeRisk: twin.strokeRiskProbability ?? 0,
      seizureRisk: twin.seizureRiskProbability ?? 0,
      motorRecoveryCurve: twin.motorRecoveryCurve || [],
      updatedAt: twin.updatedAt || new Date().toISOString()
    };
  }

  async updateDigitalTwin(data: Partial<DigitalTwinData>): Promise<boolean> {
    await this.request('/api/v1/digital-twin', {
      method: 'POST',
      body: JSON.stringify({
        patientId: data.patientId,
        motorSymmetry: data.motorFunctionScore,
        cognitiveClarityScore: data.cognitiveFunctionScore,
        neuralHealthIndex: data.overallRecoveryScore,
        brainActivityLevel: data.brainActivityLevel,
        neuroplasticityIndex: data.neuroplasticityIndex
      })
    });
    return true;
  }

  private mapVitals(vitals: ApiPayload): VitalsTelemetry {
    return {
      timestamp: new Date(vitals.timestamp || Date.now()).toLocaleTimeString(),
      heartRate: vitals.heartRate,
      bloodPressureSys: vitals.systolicBp,
      bloodPressureDia: vitals.diastolicBp,
      spO2: vitals.spO2
    };
  }

  async getVitals(patientId: string): Promise<VitalsTelemetry | null> {
    const data = await this.request<ApiPayload>(`/api/v1/vitals/latest/${encodeURIComponent(patientId)}`);
    return data.vitals ? this.mapVitals(data.vitals) : null;
  }

  async getVitalsHistory(patientId: string, limit = 30): Promise<VitalsTelemetry[]> {
    const data = await this.request<ApiPayload>(
      `/api/v1/vitals/history/${encodeURIComponent(patientId)}?limit=${limit}`
    );
    return (data.history || []).map((vitals: ApiPayload) => this.mapVitals(vitals));
  }

  async recordVitals(vitalsData: {
    patientId?: string;
    heartRate: number;
    systolicBp: number;
    diastolicBp: number;
    spO2: number;
  }): Promise<VitalsTelemetry> {
    const data = await this.request<ApiPayload>('/api/v1/vitals', {
      method: 'POST',
      body: JSON.stringify(vitalsData)
    });
    if (!data.vitals) throw new Error('The server did not return the saved vitals.');
    return this.mapVitals(data.vitals);
  }

  async getRehabExercises(): Promise<RehabExercise[]> {
    return rehabExerciseCatalog;
  }

  async getRehabSessions(patientId: string): Promise<RehabSession[]> {
    const data = await this.request<ApiPayload>(`/api/v1/rehabilitation/${encodeURIComponent(patientId)}`);
    return (data.sessions || []).map((session: ApiPayload) => {
      const exercise = session.exerciseProgress?.[0];
      return {
        id: session.sessionId || session.id,
        patientId: session.patientId,
        sessionDate: new Date(session.timestamp || session.sessionDate || Date.now()).toISOString().slice(0, 10),
        durationMinutes: session.durationMinutes || Math.ceil((session.durationSeconds || 180) / 60),
        performanceScore: session.accuracyScore ?? session.performanceScore ?? 0,
        painLevel: session.painLevel || 0,
        fatigueLevel: session.fatigueLevel || 0,
        exercises: [{
          exerciseName: session.exerciseName || exercise?.exerciseName || 'Rehabilitation exercise',
          repsTarget: session.targetReps ?? exercise?.repsTarget ?? 0,
          repsCompleted: session.completedReps ?? exercise?.repsCompleted ?? 0,
          accuracyScore: session.accuracyScore ?? exercise?.accuracyScore ?? 0,
          rangeOfMotion: exercise?.rangeOfMotion || 0
        }],
        notes: session.notes || ''
      };
    });
  }

  async recordRehabSession(sessionData: {
    patientId?: string;
    exerciseName: string;
    targetReps: number;
    completedReps: number;
    accuracyScore: number;
    durationSeconds: number;
  }): Promise<boolean> {
    await this.request('/api/v1/rehabilitation', {
      method: 'POST',
      body: JSON.stringify(sessionData)
    });
    return true;
  }

  private mapSymptom(alert: ApiPayload): SymptomLog {
    const severity = alert.severity === 'CRITICAL' ? 9 : alert.severity === 'WARNING' ? 6 : 3;
    const symptomTypes: SymptomLog['symptomType'][] = [
      'Tremor', 'Facial Droop', 'Speech Slur', 'Dizziness',
      'Muscle Stiffness', 'Fatigue', 'Memory Fog'
    ];
    const title = alert.title as SymptomLog['symptomType'];
    const message = String(alert.message || '');
    const triggerMatch = message.match(/\(Triggers: (.*?)\)$/);
    return {
      id: alert.alertId || alert.id,
      patientId: alert.patientId,
      date: new Date(alert.timestamp || Date.now()).toISOString().slice(0, 10),
      symptomType: symptomTypes.includes(title) ? title : 'Tremor',
      severity,
      triggers: triggerMatch ? triggerMatch[1].split(',').map((trigger: string) => trigger.trim()).filter(Boolean) : [],
      notes: triggerMatch ? message.replace(triggerMatch[0], '').trim() : message
    };
  }

  async getSymptomLogs(patientId: string): Promise<SymptomLog[]> {
    const data = await this.request<ApiPayload>(`/api/v1/alerts/${encodeURIComponent(patientId)}`);
    return (data.alerts || []).map((alert: ApiPayload) => this.mapSymptom(alert));
  }

  async addSymptomLog(log: Omit<SymptomLog, 'id'>): Promise<SymptomLog> {
    const data = await this.request<ApiPayload>('/api/v1/alerts', {
      method: 'POST',
      body: JSON.stringify({
        patientId: log.patientId,
        title: log.symptomType,
        message: `${log.notes} (Triggers: ${log.triggers.join(', ')})`,
        severity: log.severity > 7 ? 'CRITICAL' : log.severity > 4 ? 'WARNING' : 'INFO'
      })
    });
    if (!data.alert) throw new Error('The server did not save the symptom log.');
    return this.mapSymptom(data.alert);
  }

  async createEmergencyAlert(patientId: string, vitals: VitalsTelemetry | null): Promise<void> {
    await this.request('/api/v1/alerts', {
      method: 'POST',
      body: JSON.stringify({
        patientId,
        title: 'Emergency assistance requested',
        message: vitals
          ? `Patient requested assistance. Latest saved heart rate: ${vitals.heartRate} BPM; blood oxygen: ${vitals.spO2}%.`
          : 'Patient requested assistance. No vitals readings have been recorded.',
        severity: 'CRITICAL'
      })
    });
  }

  async calculateRiskPrediction(inputs?: Partial<RiskExplorerInputs>): Promise<RiskPrediction> {
    const heartRate = inputs?.heartRate ?? 72;
    const systolic = inputs?.bloodPressureSys ?? 120;
    const tremor = inputs?.tremorFrequencyHz ?? 1.8;
    const gait = inputs?.gaitSymmetry ?? 91;
    const strokeRisk = Math.min(Math.max(8 + (systolic - 120) * 0.4 + (100 - gait) * 0.3, 2), 95);
    const seizureRisk = Math.min(Math.max(3 + tremor * 2.5 + (heartRate > 90 ? 8 : 0), 1), 90);
    const riskLevel: RiskPrediction['riskLevel'] =
      strokeRisk > 60 ? 'CRITICAL' : strokeRisk > 35 ? 'HIGH' : strokeRisk > 20 ? 'MODERATE' : 'LOW';
    return {
      timestamp: new Date().toLocaleTimeString(),
      strokeRiskPercentage: Number(strokeRisk.toFixed(1)),
      seizureRiskPercentage: Number(seizureRisk.toFixed(1)),
      tremorSeverityScore: Number((tremor * 1.5).toFixed(1)),
      riskLevel,
      contributingFactors: [
        { factor: `Systolic BP (${systolic} mmHg)`, impact: Math.round(systolic * 0.25) },
        { factor: `Heart Rate (${heartRate} BPM)`, impact: Math.round(heartRate * 0.2) },
        { factor: `Gait Variance (${100 - gait}%)`, impact: Math.round((100 - gait) * 2) },
        { factor: `Tremor Freq (${tremor} Hz)`, impact: Math.round(tremor * 10) }
      ],
      clinicalRecommendations: [
        'This unvalidated estimate is not medical advice or a diagnosis.',
        'Discuss health concerns and treatment decisions with a licensed clinician.'
      ]
    };
  }

  private mapAppointment(appointment: ApiPayload): Appointment {
    const scheduled = new Date(appointment.scheduledTime);
    return {
      id: appointment.appointmentId || appointment.id,
      patientId: appointment.patientId,
      patientName: appointment.patientName,
      doctorName: appointment.doctorName,
      date: scheduled.toISOString().slice(0, 10),
      time: scheduled.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: appointment.type || 'Virtual Consultation',
      status: appointment.status === 'SCHEDULED'
        ? 'Upcoming'
        : appointment.status === 'COMPLETED' ? 'Completed' : 'Cancelled',
      meetingLink: appointment.meetingLink
    };
  }

  async getAppointments(): Promise<Appointment[]> {
    const data = await this.request<ApiPayload>('/api/v1/appointments');
    return (data.appointments || []).map((appointment: ApiPayload) => this.mapAppointment(appointment));
  }

  async createAppointment(appointment: Omit<Appointment, 'id'>): Promise<Appointment> {
    const scheduledTime = new Date(`${appointment.date}T${appointment.time}`).getTime();
    if (!Number.isFinite(scheduledTime)) throw new Error('Enter a valid appointment date and time.');
    const data = await this.request<ApiPayload>('/api/v1/appointments', {
      method: 'POST',
      body: JSON.stringify({
        patientId: appointment.patientId,
        patientName: appointment.patientName,
        doctorName: appointment.doctorName,
        type: appointment.type,
        scheduledTime,
        notes: `Consultation on ${appointment.date} at ${appointment.time}`
      })
    });
    if (!data.appointment) throw new Error('The server did not save the appointment.');
    return this.mapAppointment(data.appointment);
  }
}

export const apiService = new ApiService();
