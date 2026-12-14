import { CLINICAL_SCALES, calculateScaleTotal } from '../data/clinicalScales';
import type {
  CareAlert,
  CareTeamLink,
  ClinicalAssessment,
  ConsentSettings,
  DailyLog,
  DoctorReport,
  DoctorReportExtractedValues,
  ExerciseSession,
  InviteCode,
  PatientProfile,
  RecoveryHistoryPoint,
  RecoveryIndexRecord,
  RehabPlanItem,
  ReminderSettings,
  RomMeasurement,
  ScaleKey,
  TherapistNote,
  UserAccount,
  UserRole,
} from '../types/neurosync';
import { computeRecoveryState } from './recoveryEngine';

const STORAGE_KEY = 'neurosync_app_state_v1';
const CONSENT_ACCEPTED_KEY = 'neurosync_consent_accepted_v1';

export interface AppDatabaseState {
  currentUserId: string | null;
  users: UserAccount[];
  patientProfiles: PatientProfile[];
  consents: ConsentSettings[];
  dailyLogs: DailyLog[];
  exerciseSessions: ExerciseSession[];
  romMeasurements: RomMeasurement[];
  assessments: ClinicalAssessment[];
  recoveryIndices: RecoveryIndexRecord[];
  recoveryHistory: RecoveryHistoryPoint[];
  alerts: CareAlert[];
  inviteCodes: InviteCode[];
  careTeamLinks: CareTeamLink[];
  therapistNotes: TherapistNote[];
  rehabPlans: RehabPlanItem[];
  doctorReports: DoctorReport[];
  reminders: Record<string, ReminderSettings>;
}

function daysAgoIso(days: number, hour = 10): string {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function daysAgoDate(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function buildInitialSeedState(): AppDatabaseState {
  const patientId = 'user_patient_maya';
  const therapistId = 'user_therapist_elena';
  const caregiverId = 'user_caregiver_arjun';

  const users: UserAccount[] = [
    {
      id: patientId,
      email: 'patient@neurosync.app',
      fullName: 'Maya Patel',
      role: 'patient',
      password: 'Password1!',
      createdAt: daysAgoIso(35),
    },
    {
      id: therapistId,
      email: 'therapist@neurosync.app',
      fullName: 'Dr. Elena Rostova',
      role: 'therapist',
      password: 'Password1!',
      createdAt: daysAgoIso(60),
    },
    {
      id: caregiverId,
      email: 'caregiver@neurosync.app',
      fullName: 'Arjun Patel',
      role: 'caregiver',
      password: 'Password1!',
      createdAt: daysAgoIso(34),
    },
  ];

  const patientProfiles: PatientProfile[] = [
    {
      userId: patientId,
      strokeDate: daysAgoDate(48),
      affectedSide: 'left',
      strokeType: 'ischemic',
      goals: 'Regain independent left shoulder elevation and walk stairs safely without assistance.',
    },
  ];

  const consents: ConsentSettings[] = [
    {
      userId: patientId,
      healthData: true,
      analysis: true,
      sharingWithCareTeam: true,
      notifications: true,
    },
  ];

  const dailyLogs: DailyLog[] = [
    {
      id: 'log_1',
      patientId,
      logDate: daysAgoDate(6),
      sleepHours: 6.5,
      medicationTaken: true,
      mobility: 5,
      pain: 4,
      fatigue: 5,
      spasticity: 5,
      moodFocus: 5,
      assistance: 'minimal',
      createdAt: daysAgoIso(6, 20),
      updatedAt: daysAgoIso(6, 20),
    },
    {
      id: 'log_2',
      patientId,
      logDate: daysAgoDate(5),
      sleepHours: 7.0,
      medicationTaken: true,
      mobility: 6,
      pain: 4,
      fatigue: 4,
      spasticity: 4,
      moodFocus: 6,
      assistance: 'minimal',
      createdAt: daysAgoIso(5, 20),
      updatedAt: daysAgoIso(5, 20),
    },
    {
      id: 'log_3',
      patientId,
      logDate: daysAgoDate(4),
      sleepHours: 7.5,
      medicationTaken: true,
      mobility: 6,
      pain: 3,
      fatigue: 4,
      spasticity: 4,
      moodFocus: 6,
      assistance: 'minimal',
      createdAt: daysAgoIso(4, 20),
      updatedAt: daysAgoIso(4, 20),
    },
    {
      id: 'log_4',
      patientId,
      logDate: daysAgoDate(3),
      sleepHours: 7.5,
      medicationTaken: true,
      mobility: 7,
      pain: 3,
      fatigue: 3,
      spasticity: 3,
      moodFocus: 7,
      assistance: 'minimal',
      createdAt: daysAgoIso(3, 20),
      updatedAt: daysAgoIso(3, 20),
    },
    {
      id: 'log_5',
      patientId,
      logDate: daysAgoDate(2),
      sleepHours: 8.0,
      medicationTaken: true,
      mobility: 7,
      pain: 2,
      fatigue: 3,
      spasticity: 3,
      moodFocus: 7,
      assistance: 'independent',
      createdAt: daysAgoIso(2, 20),
      updatedAt: daysAgoIso(2, 20),
    },
    {
      id: 'log_6',
      patientId,
      logDate: daysAgoDate(1),
      sleepHours: 7.8,
      medicationTaken: true,
      mobility: 8,
      pain: 2,
      fatigue: 3,
      spasticity: 3,
      moodFocus: 8,
      assistance: 'independent',
      createdAt: daysAgoIso(1, 20),
      updatedAt: daysAgoIso(1, 20),
    },
  ];

  const rehabPlans: RehabPlanItem[] = [
    {
      id: 'plan_1',
      patientId,
      title: 'Guided Shoulder Reach',
      category: 'motor',
      sets: 3,
      reps: 10,
      durationSec: 300,
      notes: 'Focus on keeping torso upright without leaning sideways. Pause 0.5s at peak height.',
      prescribedSessionsPerWeek: 5,
      updatedBy: therapistId,
      updatedByName: 'Dr. Elena Rostova',
      createdAt: daysAgoIso(14),
    },
    {
      id: 'plan_2',
      patientId,
      title: 'Seated Knee Lift',
      category: 'motor',
      sets: 3,
      reps: 15,
      durationSec: 360,
      notes: 'Seated upright on a firm chair; lift left knee steadily without pelvic tilt.',
      prescribedSessionsPerWeek: 3,
      updatedBy: therapistId,
      updatedByName: 'Dr. Elena Rostova',
      createdAt: daysAgoIso(14),
    },
  ];

  const exerciseSessions: ExerciseSession[] = [
    {
      id: 'sess_1',
      patientId,
      exerciseId: 'ex_shoulder_reach',
      reps: 10,
      durationSec: 290,
      painLevel: 3,
      fatigueLevel: 4,
      setsCompleted: 1,
      stoppedEarly: false,
      trackedByCamera: true,
      repsCounted: 10,
      bestRomDeg: 68,
      avgRomDeg: 63,
      targetRomDeg: 80,
      compensationFlag: true,
      smoothnessScore: 84,
      completedAt: daysAgoIso(5, 10),
    },
    {
      id: 'sess_2',
      patientId,
      exerciseId: 'ex_seated_march',
      reps: 14,
      durationSec: 340,
      painLevel: 2,
      fatigueLevel: 3,
      setsCompleted: 1,
      stoppedEarly: false,
      trackedByCamera: true,
      repsCounted: 14,
      bestRomDeg: 78,
      avgRomDeg: 74,
      targetRomDeg: null,
      compensationFlag: false,
      smoothnessScore: 88,
      completedAt: daysAgoIso(4, 11),
    },
    {
      id: 'sess_3',
      patientId,
      exerciseId: 'ex_grip_squeeze',
      reps: 12,
      durationSec: 240,
      painLevel: 2,
      fatigueLevel: 3,
      setsCompleted: 3,
      stoppedEarly: false,
      trackedByCamera: false,
      repsCounted: 12,
      compensationFlag: false,
      completedAt: daysAgoIso(3, 15),
    },
    {
      id: 'sess_4',
      patientId,
      exerciseId: 'ex_shoulder_reach',
      reps: 10,
      durationSec: 280,
      painLevel: 2,
      fatigueLevel: 3,
      setsCompleted: 1,
      stoppedEarly: false,
      trackedByCamera: true,
      repsCounted: 10,
      bestRomDeg: 76,
      avgRomDeg: 71,
      targetRomDeg: 80,
      compensationFlag: false,
      smoothnessScore: 90,
      completedAt: daysAgoIso(2, 10),
    },
    {
      id: 'sess_5',
      patientId,
      exerciseId: 'ex_shoulder_reach',
      reps: 10,
      durationSec: 270,
      painLevel: 2,
      fatigueLevel: 2,
      setsCompleted: 1,
      stoppedEarly: false,
      trackedByCamera: true,
      repsCounted: 10,
      bestRomDeg: 82,
      avgRomDeg: 77,
      targetRomDeg: 80,
      compensationFlag: false,
      smoothnessScore: 92,
      completedAt: daysAgoIso(1, 9),
    },
    {
      id: 'sess_6',
      patientId,
      exerciseId: 'ex_seated_march',
      reps: 15,
      durationSec: 330,
      painLevel: 2,
      fatigueLevel: 3,
      setsCompleted: 1,
      stoppedEarly: false,
      trackedByCamera: true,
      repsCounted: 15,
      bestRomDeg: 88,
      avgRomDeg: 83,
      targetRomDeg: null,
      compensationFlag: false,
      smoothnessScore: 91,
      completedAt: daysAgoIso(0, 8),
    },
  ];

  const romMeasurements: RomMeasurement[] = [
    {
      id: 'rom_1',
      patientId,
      sessionId: null,
      exerciseId: 'ex_shoulder_reach',
      source: 'gallery_photo',
      joint: 'shoulder_flexion',
      side: 'left',
      bestAngleDeg: 62,
      avgAngleDeg: 60,
      targetAngleDeg: 80,
      confidence: 0.91,
      compensationFlag: false,
      measuredAt: daysAgoIso(14, 11),
    },
    {
      id: 'rom_2',
      patientId,
      sessionId: 'sess_1',
      exerciseId: 'ex_shoulder_reach',
      source: 'camera_live',
      joint: 'shoulder_flexion',
      side: 'left',
      bestAngleDeg: 68,
      avgAngleDeg: 63,
      targetAngleDeg: 80,
      repsCounted: 10,
      confidence: 0.88,
      compensationFlag: true,
      smoothnessScore: 84,
      measuredAt: daysAgoIso(5, 10),
    },
    {
      id: 'rom_3',
      patientId,
      sessionId: 'sess_4',
      exerciseId: 'ex_shoulder_reach',
      source: 'camera_live',
      joint: 'shoulder_flexion',
      side: 'left',
      bestAngleDeg: 76,
      avgAngleDeg: 71,
      targetAngleDeg: 80,
      repsCounted: 10,
      confidence: 0.92,
      compensationFlag: false,
      smoothnessScore: 90,
      measuredAt: daysAgoIso(2, 10),
    },
    {
      id: 'rom_4',
      patientId,
      sessionId: null,
      exerciseId: 'ex_shoulder_reach',
      source: 'gallery_photo',
      joint: 'shoulder_flexion',
      side: 'left',
      bestAngleDeg: 79,
      avgAngleDeg: 77,
      targetAngleDeg: 80,
      confidence: 0.94,
      compensationFlag: false,
      measuredAt: daysAgoIso(1, 16),
    },
    {
      id: 'rom_5',
      patientId,
      sessionId: 'sess_5',
      exerciseId: 'ex_shoulder_reach',
      source: 'camera_live',
      joint: 'shoulder_flexion',
      side: 'left',
      bestAngleDeg: 82,
      avgAngleDeg: 77,
      targetAngleDeg: 80,
      repsCounted: 10,
      confidence: 0.93,
      compensationFlag: false,
      smoothnessScore: 92,
      measuredAt: daysAgoIso(1, 9),
    },
    {
      id: 'rom_6',
      patientId,
      sessionId: 'sess_2',
      exerciseId: 'ex_seated_march',
      source: 'camera_live',
      joint: 'knee_flexion',
      side: 'left',
      bestAngleDeg: 78,
      avgAngleDeg: 74,
      targetAngleDeg: null,
      repsCounted: 14,
      confidence: 0.89,
      compensationFlag: false,
      smoothnessScore: 88,
      measuredAt: daysAgoIso(4, 11),
    },
    {
      id: 'rom_7',
      patientId,
      sessionId: 'sess_6',
      exerciseId: 'ex_seated_march',
      source: 'camera_live',
      joint: 'knee_flexion',
      side: 'left',
      bestAngleDeg: 88,
      avgAngleDeg: 83,
      targetAngleDeg: null,
      repsCounted: 15,
      confidence: 0.91,
      compensationFlag: false,
      smoothnessScore: 91,
      measuredAt: daysAgoIso(0, 8),
    },
  ];

  const barthelBaseItems: Record<string, number> = {
    feeding: 5,
    bathing: 0,
    grooming: 5,
    dressing: 5,
    bowels: 10,
    bladder: 10,
    toilet_use: 5,
    transfers: 10,
    mobility: 10,
    stairs: 5,
  };
  const barthelFollowItems: Record<string, number> = {
    feeding: 10,
    bathing: 5,
    grooming: 5,
    dressing: 10,
    bowels: 10,
    bladder: 10,
    toilet_use: 10,
    transfers: 15,
    mobility: 10,
    stairs: 5,
  };
  const bergBaseItems: Record<string, number> = Object.fromEntries(
    CLINICAL_SCALES.berg.items.map((i, idx) => [i.id, idx < 6 ? 3 : 2]),
  );
  const bergFollowItems: Record<string, number> = Object.fromEntries(
    CLINICAL_SCALES.berg.items.map((i, idx) => [i.id, idx < 10 ? 3 : 3]),
  );
  const fmaBaseItems: Record<string, number> = Object.fromEntries(
    CLINICAL_SCALES.fma_ue.items.map((i, idx) => [i.id, idx < 28 ? 1 : 0]),
  );
  const fmaFollowItems: Record<string, number> = Object.fromEntries(
    CLINICAL_SCALES.fma_ue.items.map((i, idx) => [i.id, idx < 16 ? 2 : 1]),
  );

  const assessments: ClinicalAssessment[] = [
    {
      id: 'assess_1',
      patientId,
      scale: 'barthel',
      type: 'baseline',
      totalScore: calculateScaleTotal(CLINICAL_SCALES.barthel, barthelBaseItems),
      itemScores: barthelBaseItems,
      performedBy: 'therapist',
      assessedAt: daysAgoIso(28),
      serverValidated: true,
      mcidReached: false,
    },
    {
      id: 'assess_2',
      patientId,
      scale: 'barthel',
      type: 'follow_up',
      totalScore: calculateScaleTotal(CLINICAL_SCALES.barthel, barthelFollowItems),
      itemScores: barthelFollowItems,
      performedBy: 'therapist',
      assessedAt: daysAgoIso(3),
      serverValidated: true,
      mcidReached: true,
      mcidReachedAt: daysAgoIso(3),
    },
    {
      id: 'assess_3',
      patientId,
      scale: 'berg',
      type: 'baseline',
      totalScore: calculateScaleTotal(CLINICAL_SCALES.berg, bergBaseItems),
      itemScores: bergBaseItems,
      performedBy: 'therapist',
      assessedAt: daysAgoIso(28),
      serverValidated: true,
      mcidReached: false,
    },
    {
      id: 'assess_4',
      patientId,
      scale: 'berg',
      type: 'follow_up',
      totalScore: calculateScaleTotal(CLINICAL_SCALES.berg, bergFollowItems),
      itemScores: bergFollowItems,
      performedBy: 'therapist',
      assessedAt: daysAgoIso(3),
      serverValidated: true,
      mcidReached: true,
      mcidReachedAt: daysAgoIso(3),
    },
    {
      id: 'assess_5',
      patientId,
      scale: 'fma_ue',
      type: 'baseline',
      totalScore: calculateScaleTotal(CLINICAL_SCALES.fma_ue, fmaBaseItems),
      itemScores: fmaBaseItems,
      performedBy: 'therapist',
      assessedAt: daysAgoIso(28),
      serverValidated: true,
      mcidReached: false,
    },
    {
      id: 'assess_6',
      patientId,
      scale: 'fma_ue',
      type: 'follow_up',
      totalScore: calculateScaleTotal(CLINICAL_SCALES.fma_ue, fmaFollowItems),
      itemScores: fmaFollowItems,
      performedBy: 'therapist',
      assessedAt: daysAgoIso(3),
      serverValidated: true,
      mcidReached: true,
      mcidReachedAt: daysAgoIso(3),
    },
  ];

  const careTeamLinks: CareTeamLink[] = [
    {
      id: 'link_1',
      patientId,
      memberId: therapistId,
      memberName: 'Dr. Elena Rostova',
      memberRole: 'therapist',
      linkedAt: daysAgoIso(30),
    },
    {
      id: 'link_2',
      patientId,
      memberId: caregiverId,
      memberName: 'Arjun Patel',
      memberRole: 'caregiver',
      linkedAt: daysAgoIso(29),
    },
  ];

  const therapistNotes: TherapistNote[] = [
    {
      id: 'note_1',
      patientId,
      authorId: therapistId,
      authorName: 'Dr. Elena Rostova',
      note: 'Good progression on left shoulder flexion (+14° over 2 weeks). Watch out for slight lateral torso lean past 75°; use mirror feedback during seated sets.',
      createdAt: daysAgoIso(2, 14),
    },
  ];

  const doctorReports: DoctorReport[] = [
    {
      id: 'rep_1',
      patientId,
      fileName: 'neurology-discharge-summary.pdf',
      fileType: 'application/pdf',
      doctorName: 'Dr. Vikram Nair (Neurology)',
      reportDate: daysAgoDate(28),
      extractedValues: {
        systolicBp: 138,
        diastolicBp: 86,
        bloodSugarMgDl: 112,
        cholesterolMgDl: 188,
        nihssScore: 6,
        mobilityScore: 55,
        motorScore: 44,
        medications: 'Aspirin 81mg daily, Atorvastatin 20mg nightly, Lisinopril 10mg daily',
        diagnosis: 'Left MCA ischemic stroke — early subacute rehabilitation phase',
        doctorNotes: 'Cleared for progressive active-assisted upper-limb and seated balance therapy.',
      },
      verified: true,
      extractionStatus: 'verified',
      createdAt: daysAgoIso(27),
    },
    {
      id: 'rep_2',
      patientId,
      fileName: 'outpatient-followup-vitals.pdf',
      fileType: 'application/pdf',
      doctorName: 'Dr. Vikram Nair (Neurology)',
      reportDate: daysAgoDate(7),
      extractedValues: {
        systolicBp: 126,
        diastolicBp: 78,
        bloodSugarMgDl: 104,
        cholesterolMgDl: 174,
        nihssScore: 3,
        mobilityScore: 72,
        motorScore: 61,
        medications: 'Continue Aspirin 81mg, Atorvastatin 20mg, Lisinopril 10mg',
        diagnosis: 'Improving hemiparesis; blood pressure well controlled.',
        doctorNotes: 'Continue guided shoulder flexion target 80° and home balance tasks.',
      },
      verified: true,
      extractionStatus: 'verified',
      createdAt: daysAgoIso(6),
    },
  ];

  const computed = computeRecoveryState({
    patientId,
    consent: consents[0],
    assessments,
    dailyLogs,
    sessions: exerciseSessions,
    rehabPlans,
    previousIndex: null,
    existingAlerts: [],
    nowIso: daysAgoIso(0, 9),
  });

  const currentOverall = computed.index?.overallRecoveryIndex ?? 68;
  const recoveryHistory: RecoveryHistoryPoint[] = [
    {
      id: 'rh_1',
      patientId,
      overallRecoveryIndex: Math.max(15, currentOverall - 22),
      partialData: true,
      createdAt: daysAgoIso(21),
    },
    {
      id: 'rh_2',
      patientId,
      overallRecoveryIndex: Math.max(20, currentOverall - 15),
      partialData: false,
      createdAt: daysAgoIso(14),
    },
    {
      id: 'rh_3',
      patientId,
      overallRecoveryIndex: Math.max(25, currentOverall - 8),
      partialData: false,
      createdAt: daysAgoIso(7),
    },
    {
      id: 'rh_4',
      patientId,
      overallRecoveryIndex: currentOverall,
      partialData: computed.index?.partialData ?? false,
      createdAt: daysAgoIso(0, 9),
    },
  ];

  return {
    currentUserId: null,
    users,
    patientProfiles,
    consents,
    dailyLogs,
    exerciseSessions,
    romMeasurements,
    assessments,
    recoveryIndices: computed.index ? [computed.index] : [],
    recoveryHistory,
    alerts: [],
    inviteCodes: [
      {
        code: 'NS4829',
        patientId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        revoked: false,
      },
    ],
    careTeamLinks,
    therapistNotes,
    rehabPlans,
    doctorReports,
    reminders: {
      [patientId]: { enabled: true, hour: 9, minute: 30 },
    },
  };
}

class NeuroSyncStore {
  private state: AppDatabaseState;
  private listeners = new Set<() => void>();

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): AppDatabaseState {
    if (typeof window === 'undefined') {
      return buildInitialSeedState();
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = buildInitialSeedState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      return JSON.parse(raw) as AppDatabaseState;
    } catch {
      const seeded = buildInitialSeedState();
      return seeded;
    }
  }

  private saveAndNotify(): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore storage quota overflow if large attachments exist
      }
    }
    this.listeners.forEach((listener) => listener());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): AppDatabaseState {
    return this.state;
  }

  isConsentAccepted(): boolean {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(CONSENT_ACCEPTED_KEY) === 'true';
  }

  acceptInitialConsent(): void {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CONSENT_ACCEPTED_KEY, 'true');
    }
    this.listeners.forEach((l) => l());
  }

  getCurrentUser(): UserAccount | null {
    if (!this.state.currentUserId) return null;
    return this.state.users.find((u) => u.id === this.state.currentUserId) ?? null;
  }

  getPatientProfile(userId: string): PatientProfile | null {
    return this.state.patientProfiles.find((p) => p.userId === userId) ?? null;
  }

  signIn(email: string, password: string): UserAccount {
    const normalized = email.trim().toLowerCase();
    const user = this.state.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user || user.password !== password) {
      throw new Error('Incorrect email or password. Please check and try again.');
    }
    this.state = { ...this.state, currentUserId: user.id };
    this.saveAndNotify();
    return user;
  }

  signInDemo(role: UserRole): UserAccount {
    const target = this.state.users.find((u) => u.role === role);
    if (!target) {
      throw new Error('Demo account unavailable.');
    }
    this.state = { ...this.state, currentUserId: target.id };
    this.saveAndNotify();
    return target;
  }

  signUp(fullName: string, email: string, password: string, role: UserRole): UserAccount {
    const normalized = email.trim().toLowerCase();
    if (this.state.users.some((u) => u.email.toLowerCase() === normalized)) {
      throw new Error('This email is already registered. Try logging in instead.');
    }
    const newUser: UserAccount = {
      id: `user_${crypto.randomUUID().slice(0, 8)}`,
      email: normalized,
      fullName: fullName.trim(),
      role,
      password,
      createdAt: new Date().toISOString(),
    };
    const nextConsents =
      role === 'patient'
        ? [
            ...this.state.consents,
            {
              userId: newUser.id,
              healthData: true,
              analysis: false,
              sharingWithCareTeam: false,
              notifications: true,
            },
          ]
        : this.state.consents;

    this.state = {
      ...this.state,
      currentUserId: newUser.id,
      users: [...this.state.users, newUser],
      consents: nextConsents,
    };
    this.saveAndNotify();
    return newUser;
  }

  signOut(): void {
    this.state = { ...this.state, currentUserId: null };
    this.saveAndNotify();
  }

  updatePassword(currentPassword: string, newPassword: string): void {
    const user = this.getCurrentUser();
    if (!user) throw new Error('Sign in required.');
    if (user.password !== currentPassword) {
      throw new Error('Current password is incorrect.');
    }
    this.state = {
      ...this.state,
      users: this.state.users.map((u) =>
        u.id === user.id ? { ...u, password: newPassword } : u,
      ),
    };
    this.saveAndNotify();
  }

  deleteCurrentAccount(currentPassword: string): void {
    const user = this.getCurrentUser();
    if (!user) throw new Error('Sign in required.');
    if (user.password !== currentPassword) {
      throw new Error('Current password is incorrect.');
    }
    const uid = user.id;
    this.state = {
      ...this.state,
      currentUserId: null,
      users: this.state.users.filter((u) => u.id !== uid),
      patientProfiles: this.state.patientProfiles.filter((p) => p.userId !== uid),
      consents: this.state.consents.filter((c) => c.userId !== uid),
      dailyLogs: this.state.dailyLogs.filter((d) => d.patientId !== uid),
      exerciseSessions: this.state.exerciseSessions.filter((s) => s.patientId !== uid),
      romMeasurements: this.state.romMeasurements.filter((r) => r.patientId !== uid),
      assessments: this.state.assessments.filter((a) => a.patientId !== uid),
      recoveryIndices: this.state.recoveryIndices.filter((r) => r.patientId !== uid),
      recoveryHistory: this.state.recoveryHistory.filter((r) => r.patientId !== uid),
      alerts: this.state.alerts.filter((a) => a.patientId !== uid),
      inviteCodes: this.state.inviteCodes.filter((i) => i.patientId !== uid),
      careTeamLinks: this.state.careTeamLinks.filter(
        (l) => l.patientId !== uid && l.memberId !== uid,
      ),
      therapistNotes: this.state.therapistNotes.filter((n) => n.patientId !== uid),
      rehabPlans: this.state.rehabPlans.filter((p) => p.patientId !== uid),
      doctorReports: this.state.doctorReports.filter((r) => r.patientId !== uid),
    };
    this.saveAndNotify();
  }

  savePatientProfile(profile: PatientProfile): void {
    const exists = this.state.patientProfiles.some((p) => p.userId === profile.userId);
    const patientProfiles = exists
      ? this.state.patientProfiles.map((p) => (p.userId === profile.userId ? profile : p))
      : [...this.state.patientProfiles, profile];
    this.state = { ...this.state, patientProfiles };
    this.saveAndNotify();
  }

  getConsent(userId: string): ConsentSettings {
    return (
      this.state.consents.find((c) => c.userId === userId) ?? {
        userId,
        healthData: true,
        analysis: false,
        sharingWithCareTeam: false,
        notifications: true,
      }
    );
  }

  updateConsent(
    userId: string,
    key: keyof Omit<ConsentSettings, 'userId'>,
    value: boolean,
  ): void {
    const existing = this.getConsent(userId);
    const updated: ConsentSettings = { ...existing, [key]: value };
    const exists = this.state.consents.some((c) => c.userId === userId);
    const consents = exists
      ? this.state.consents.map((c) => (c.userId === userId ? updated : c))
      : [...this.state.consents, updated];

    this.state = { ...this.state, consents };
    if (key === 'analysis' || key === 'healthData') {
      this.recomputeForPatient(userId);
    } else {
      this.saveAndNotify();
    }
  }

  private recomputeForPatient(patientId: string): void {
    const consent = this.getConsent(patientId);
    const previousIndex =
      this.state.recoveryIndices.find((r) => r.patientId === patientId) ?? null;
    const result = computeRecoveryState({
      patientId,
      consent,
      assessments: this.state.assessments.filter((a) => a.patientId === patientId),
      dailyLogs: this.state.dailyLogs.filter((d) => d.patientId === patientId),
      sessions: this.state.exerciseSessions.filter((s) => s.patientId === patientId),
      rehabPlans: this.state.rehabPlans.filter((p) => p.patientId === patientId),
      previousIndex,
      existingAlerts: this.state.alerts.filter((a) => a.patientId === patientId),
    });

    let recoveryIndices = this.state.recoveryIndices.filter((r) => r.patientId !== patientId);
    let recoveryHistory = this.state.recoveryHistory;
    if (result.index) {
      recoveryIndices = [...recoveryIndices, result.index];
      if (result.index.overallRecoveryIndex !== null) {
        recoveryHistory = [
          ...recoveryHistory,
          {
            id: `rh_${crypto.randomUUID().slice(0, 8)}`,
            patientId,
            overallRecoveryIndex: result.index.overallRecoveryIndex,
            partialData: result.index.partialData,
            createdAt: result.index.lastUpdated,
          },
        ];
      }
    }

    this.state = {
      ...this.state,
      recoveryIndices,
      recoveryHistory,
      alerts: [...result.newAlerts, ...this.state.alerts],
    };
    this.saveAndNotify();
  }

  saveDailyLog(
    log: Omit<DailyLog, 'id' | 'createdAt' | 'updatedAt'>,
  ): DailyLog {
    const now = new Date().toISOString();
    const existing = this.state.dailyLogs.find(
      (d) => d.patientId === log.patientId && d.logDate === log.logDate,
    );
    let saved: DailyLog;
    let dailyLogs: DailyLog[];
    if (existing) {
      saved = { ...existing, ...log, updatedAt: now };
      dailyLogs = this.state.dailyLogs.map((d) => (d.id === existing.id ? saved : d));
    } else {
      saved = {
        ...log,
        id: `log_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: now,
        updatedAt: now,
      };
      dailyLogs = [...this.state.dailyLogs, saved];
    }
    this.state = { ...this.state, dailyLogs };
    this.recomputeForPatient(log.patientId);
    return saved;
  }

  logExerciseSession(
    session: Omit<ExerciseSession, 'id'>,
    romMeasurement?: Omit<RomMeasurement, 'id' | 'sessionId'>,
  ): ExerciseSession {
    const sessionId = `sess_${crypto.randomUUID().slice(0, 8)}`;
    const savedSession: ExerciseSession = { ...session, id: sessionId };
    let romMeasurements = this.state.romMeasurements;
    if (romMeasurement) {
      romMeasurements = [
        ...romMeasurements,
        {
          ...romMeasurement,
          id: `rom_${crypto.randomUUID().slice(0, 8)}`,
          sessionId,
        },
      ];
    }
    this.state = {
      ...this.state,
      exerciseSessions: [...this.state.exerciseSessions, savedSession],
      romMeasurements,
    };
    this.recomputeForPatient(session.patientId);
    return savedSession;
  }

  savePhotoRomMeasurement(measurement: Omit<RomMeasurement, 'id'>): RomMeasurement {
    const saved: RomMeasurement = {
      ...measurement,
      id: `rom_${crypto.randomUUID().slice(0, 8)}`,
    };
    this.state = {
      ...this.state,
      romMeasurements: [...this.state.romMeasurements, saved],
    };
    this.saveAndNotify();
    return saved;
  }

  submitClinicalAssessment(input: {
    patientId: string;
    scale: ScaleKey;
    itemScores: Record<string, number>;
    performedBy: 'self' | 'therapist';
  }): ClinicalAssessment {
    const scaleDef = CLINICAL_SCALES[input.scale];
    const totalScore = calculateScaleTotal(scaleDef, input.itemScores);
    const existingForScale = this.state.assessments
      .filter((a) => a.patientId === input.patientId && a.scale === input.scale && a.serverValidated)
      .sort((a, b) => Date.parse(a.assessedAt) - Date.parse(b.assessedAt));
    const baseline = existingForScale.find((a) => a.type === 'baseline') ?? existingForScale[0];
    const type: ClinicalAssessment['type'] = baseline ? 'follow_up' : 'baseline';
    const mcidReached =
      type === 'follow_up' && baseline !== undefined && totalScore - baseline.totalScore >= scaleDef.mcid;
    const assessedAt = new Date().toISOString();

    const saved: ClinicalAssessment = {
      id: `assess_${crypto.randomUUID().slice(0, 8)}`,
      patientId: input.patientId,
      scale: input.scale,
      type,
      totalScore,
      itemScores: { ...input.itemScores },
      performedBy: input.performedBy,
      assessedAt,
      serverValidated: true,
      mcidReached,
      mcidReachedAt: mcidReached ? assessedAt : null,
    };

    this.state = {
      ...this.state,
      assessments: [...this.state.assessments, saved],
    };
    this.recomputeForPatient(input.patientId);
    return saved;
  }

  generateInviteCode(patientId: string): InviteCode {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const invite: InviteCode = {
      code,
      patientId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    };
    const inviteCodes = [
      ...this.state.inviteCodes.map((i) =>
        i.patientId === patientId ? { ...i, revoked: true } : i,
      ),
      invite,
    ];
    this.state = { ...this.state, inviteCodes };
    this.saveAndNotify();
    return invite;
  }

  revokeInviteCode(patientId: string): void {
    this.state = {
      ...this.state,
      inviteCodes: this.state.inviteCodes.map((i) =>
        i.patientId === patientId ? { ...i, revoked: true } : i,
      ),
    };
    this.saveAndNotify();
  }

  getActiveInvite(patientId: string): InviteCode | null {
    const now = Date.now();
    return (
      this.state.inviteCodes.find(
        (i) => i.patientId === patientId && !i.revoked && Date.parse(i.expiresAt) > now,
      ) ?? null
    );
  }

  linkPatientByInvite(code: string, memberUser: UserAccount): { patientName: string } {
    if (memberUser.role !== 'therapist' && memberUser.role !== 'caregiver') {
      throw new Error('Only therapists and caregivers can link patients.');
    }
    const normalized = code.trim().toUpperCase();
    const invite = this.state.inviteCodes.find(
      (i) => i.code === normalized && !i.revoked && Date.parse(i.expiresAt) > Date.now(),
    );
    if (!invite) {
      throw new Error('Invalid or expired 6-character invite code.');
    }
    const patient = this.state.users.find((u) => u.id === invite.patientId);
    if (!patient) {
      throw new Error('Patient account could not be found.');
    }
    const alreadyLinked = this.state.careTeamLinks.some(
      (l) => l.patientId === invite.patientId && l.memberId === memberUser.id,
    );
    if (!alreadyLinked) {
      const link: CareTeamLink = {
        id: `link_${crypto.randomUUID().slice(0, 8)}`,
        patientId: invite.patientId,
        memberId: memberUser.id,
        memberName: memberUser.fullName,
        memberRole: memberUser.role,
        linkedAt: new Date().toISOString(),
      };
      this.state = {
        ...this.state,
        careTeamLinks: [...this.state.careTeamLinks, link],
      };
      this.saveAndNotify();
    }
    return { patientName: patient.fullName };
  }

  removeCareTeamMember(patientId: string, memberId: string): void {
    this.state = {
      ...this.state,
      careTeamLinks: this.state.careTeamLinks.filter(
        (l) => !(l.patientId === patientId && l.memberId === memberId),
      ),
    };
    this.saveAndNotify();
  }

  acknowledgeAlert(alertId: string): void {
    const now = new Date().toISOString();
    this.state = {
      ...this.state,
      alerts: this.state.alerts.map((a) =>
        a.id === alertId ? { ...a, acknowledged: true, acknowledgedAt: now } : a,
      ),
    };
    this.saveAndNotify();
  }

  addTherapistNote(patientId: string, author: UserAccount, note: string): void {
    const entry: TherapistNote = {
      id: `note_${crypto.randomUUID().slice(0, 8)}`,
      patientId,
      authorId: author.id,
      authorName: author.fullName,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    this.state = {
      ...this.state,
      therapistNotes: [entry, ...this.state.therapistNotes],
    };
    this.saveAndNotify();
  }

  assignRehabPlan(input: {
    patientId: string;
    title: string;
    reps: number;
    notes: string;
    prescribedSessionsPerWeek: number;
    author: UserAccount;
  }): void {
    const plan: RehabPlanItem = {
      id: `plan_${crypto.randomUUID().slice(0, 8)}`,
      patientId: input.patientId,
      title: input.title.trim(),
      category: 'motor',
      sets: 3,
      reps: input.reps,
      durationSec: 300,
      notes: input.notes.trim(),
      prescribedSessionsPerWeek: input.prescribedSessionsPerWeek,
      updatedBy: input.author.id,
      updatedByName: input.author.fullName,
      createdAt: new Date().toISOString(),
    };
    this.state = {
      ...this.state,
      rehabPlans: [...this.state.rehabPlans, plan],
    };
    this.recomputeForPatient(input.patientId);
  }

  uploadDoctorReport(input: {
    patientId: string;
    fileName: string;
    fileType: string;
    fileDataUrl?: string;
    doctorName: string;
    reportDate: string;
  }): DoctorReport {
    const report: DoctorReport = {
      id: `rep_${crypto.randomUUID().slice(0, 8)}`,
      patientId: input.patientId,
      fileName: input.fileName,
      fileType: input.fileType,
      fileDataUrl: input.fileDataUrl,
      doctorName: input.doctorName.trim(),
      reportDate: input.reportDate,
      extractedValues: {},
      verified: false,
      extractionStatus: 'manual_required',
      createdAt: new Date().toISOString(),
    };
    this.state = {
      ...this.state,
      doctorReports: [report, ...this.state.doctorReports],
    };
    this.saveAndNotify();
    return report;
  }

  updateDoctorReport(
    reportId: string,
    doctorName: string,
    reportDate: string,
    extractedValues: DoctorReportExtractedValues,
  ): void {
    this.state = {
      ...this.state,
      doctorReports: this.state.doctorReports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              doctorName: doctorName.trim(),
              reportDate,
              extractedValues,
              verified: true,
              extractionStatus: 'verified',
            }
          : r,
      ),
    };
    this.saveAndNotify();
  }

  setReminder(userId: string, reminder: ReminderSettings): void {
    this.state = {
      ...this.state,
      reminders: { ...this.state.reminders, [userId]: reminder },
    };
    this.saveAndNotify();
  }

  exportPatientDataJson(patientId: string): string {
    const user = this.state.users.find((u) => u.id === patientId);
    const payload = {
      exportedAt: new Date().toISOString(),
      account: user ? { id: user.id, fullName: user.fullName, email: user.email, role: user.role } : null,
      patientProfile: this.getPatientProfile(patientId),
      consent: this.getConsent(patientId),
      recoveryIndex: this.state.recoveryIndices.find((r) => r.patientId === patientId) ?? null,
      recoveryHistory: this.state.recoveryHistory.filter((r) => r.patientId === patientId),
      clinicalAssessments: this.state.assessments.filter((a) => a.patientId === patientId),
      dailyLogs: this.state.dailyLogs.filter((d) => d.patientId === patientId),
      exerciseSessions: this.state.exerciseSessions.filter((s) => s.patientId === patientId),
      romMeasurements: this.state.romMeasurements.filter((r) => r.patientId === patientId),
      rehabPlans: this.state.rehabPlans.filter((p) => p.patientId === patientId),
      therapistNotes: this.state.therapistNotes.filter((n) => n.patientId === patientId),
      doctorReports: this.state.doctorReports
        .filter((r) => r.patientId === patientId)
        .map(({ fileDataUrl: _omitted, ...rest }) => rest),
      alerts: this.state.alerts.filter((a) => a.patientId === patientId),
    };
    return JSON.stringify(payload, null, 2);
  }
}

export const neurosyncStore = new NeuroSyncStore();
