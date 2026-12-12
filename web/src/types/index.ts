export type Role = 'PATIENT' | 'CLINICIAN' | 'ADMIN';

export interface UserProfile {
  id: string;
  patientId?: string;
  email: string;
  name: string;
  role: Role;
  specialization?: string;
  licenseNumber?: string;
  avatarUrl?: string;
}

export interface PatientProfile {
  id: string;
  userId: string;
  name: string;
  age: number;
  gender: string;
  strokeType: 'Ischemic' | 'Hemorrhagic' | 'TIA' | 'Traumatic Brain Injury' | 'Parkinsons';
  strokeDate: string;
  severity: 'Mild' | 'Moderate' | 'Severe';
  affectedSide: 'Left' | 'Right' | 'Bilateral';
  conditionStatus: 'Improving' | 'Stable' | 'Critical Alert' | 'Monitoring';
  riskScore: number; // 0-100
  emergencyContact: string;
  assignedTherapistId?: string;
  therapistName?: string;
  lastActive: string;
}

export interface DigitalTwinData {
  id: string;
  patientId: string;
  motorFunctionScore: number; // 0 - 100
  cognitiveFunctionScore: number; // 0 - 100
  overallRecoveryScore: number; // 0 - 100
  brainActivityLevel: number; // %
  neuroplasticityIndex: number; // %
  activePathways: string[];
  affectedBrainRegions: string[];
  strokeRisk: number; // 0.0 - 1.0
  seizureRisk: number; // 0.0 - 1.0
  motorRecoveryCurve: { day: number; predicted: number; actual: number }[];
  updatedAt: string;
}

export interface VitalsTelemetry {
  timestamp: string;
  heartRate: number; // BPM
  bloodPressureSys: number;
  bloodPressureDia: number;
  spO2: number; // %
}

export interface RiskExplorerInputs {
  heartRate: number;
  bloodPressureSys: number;
  gaitSymmetry: number;
  tremorFrequencyHz: number;
}

export interface RehabExercise {
  id: string;
  title: string;
  category: 'Motor CV' | 'Speech Therapy' | 'Gamified Arcade' | 'Biofeedback';
  description: string;
  targetReps: number;
  completedReps: number;
  accuracy: number; // %
  durationMinutes: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  thumbnail: string;
  targetJoints?: string[];
  phrasesToPractice?: string[];
}

export interface RehabSession {
  id: string;
  patientId: string;
  sessionDate: string;
  durationMinutes: number;
  performanceScore: number;
  painLevel: number; // 0 - 10
  fatigueLevel: number; // 0 - 10
  exercises: {
    exerciseName: string;
    repsTarget: number;
    repsCompleted: number;
    accuracyScore: number;
    rangeOfMotion: number;
  }[];
  notes: string;
}

export interface SymptomLog {
  id: string;
  patientId: string;
  date: string;
  symptomType: 'Tremor' | 'Facial Droop' | 'Speech Slur' | 'Dizziness' | 'Muscle Stiffness' | 'Fatigue' | 'Memory Fog';
  severity: number; // 1-10
  triggers: string[];
  notes: string;
}

export interface RiskPrediction {
  timestamp: string;
  strokeRiskPercentage: number;
  seizureRiskPercentage: number;
  tremorSeverityScore: number;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  contributingFactors: { factor: string; impact: number }[];
  clinicalRecommendations: string[];
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  date: string;
  time: string;
  type: 'Virtual Consultation' | 'In-Person Rehab' | 'Neurology Follow-up' | 'Digital Twin Review';
  status: 'Upcoming' | 'Completed' | 'Cancelled';
  meetingLink?: string;
}
