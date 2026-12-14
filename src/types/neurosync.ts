export type UserRole = 'patient' | 'therapist' | 'caregiver';

export type AffectedSide = 'left' | 'right' | 'bilateral' | 'unsure';
export type StrokeType = 'ischemic' | 'hemorrhagic' | 'tia' | 'unsure';
export type AssistanceLevel = 'independent' | 'minimal' | 'full';
export type RecoveryTrend = 'improving' | 'steady' | 'declining';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  password: string;
  createdAt: string;
}

export interface PatientProfile {
  userId: string;
  strokeDate: string;
  affectedSide: AffectedSide;
  strokeType: StrokeType;
  goals: string;
}

export interface ConsentSettings {
  userId: string;
  healthData: boolean;
  analysis: boolean;
  sharingWithCareTeam: boolean;
  notifications: boolean;
}

export interface DailyLog {
  id: string;
  patientId: string;
  logDate: string; // YYYY-MM-DD
  sleepHours: number;
  medicationTaken: boolean;
  mobility: number; // 1-10
  pain: number; // 1-10
  fatigue: number; // 1-10
  spasticity: number; // 1-10
  moodFocus: number; // 1-10
  assistance: AssistanceLevel;
  createdAt: string;
  updatedAt: string;
}

export interface ExerciseDefinition {
  id: string;
  title: string;
  category: string;
  description: string;
  defaultSets: number;
  defaultReps: number;
  defaultDurationSec: number;
  difficulty: 'easy' | 'medium' | 'hard';
  supportsPoseTracking: boolean;
}

export interface ExerciseRomRep {
  repNumber: number;
  peakRomDeg: number | null;
  peakMovement: number | null;
  durationMillis: number;
}

export interface ExerciseSession {
  id: string;
  patientId: string;
  exerciseId: string;
  reps: number;
  durationSec: number;
  painLevel: number;
  fatigueLevel?: number;
  setsCompleted: number;
  stoppedEarly: boolean;
  stopReason?: string | null;
  trackedByCamera: boolean;
  repsCounted: number;
  bestRomDeg?: number | null;
  avgRomDeg?: number | null;
  targetRomDeg?: number | null;
  compensationFlag: boolean;
  smoothnessScore?: number | null;
  romPerRep?: ExerciseRomRep[];
  completedAt: string;
}

export interface RomMeasurement {
  id: string;
  patientId: string;
  sessionId?: string | null;
  exerciseId: string;
  source: 'camera_live' | 'gallery_photo';
  joint: 'shoulder_flexion' | 'knee_flexion';
  side: 'left' | 'right';
  bestAngleDeg: number;
  avgAngleDeg?: number | null;
  targetAngleDeg?: number | null;
  repsCounted?: number | null;
  confidence?: number | null;
  compensationFlag: boolean;
  smoothnessScore?: number | null;
  measuredAt: string;
}

export type ScaleKey = 'barthel' | 'berg' | 'fma_ue';

export interface ClinicalAssessment {
  id: string;
  patientId: string;
  scale: ScaleKey;
  type: 'baseline' | 'follow_up';
  totalScore: number;
  itemScores: Record<string, number>;
  performedBy: 'self' | 'therapist';
  assessedAt: string;
  serverValidated: boolean;
  mcidReached: boolean;
  mcidReachedAt?: string | null;
}

export interface ProportionalDomainResult {
  available: boolean;
  rawValue: number | null;
  displayValue: number | null;
}

export interface RecoveryDomainScores {
  motor: ProportionalDomainResult & {
    baseline: number | null;
    current: number | null;
    max: 66;
  };
  balance_mobility: ProportionalDomainResult & {
    berg: ProportionalDomainResult;
    daily_mobility: ProportionalDomainResult;
  };
  daily_living: ProportionalDomainResult & {
    baseline: number | null;
    current: number | null;
    max: 100;
  };
  cognitive_focus: ProportionalDomainResult & {
    baseline: number | null;
    current: number | null;
    max: 10;
  };
}

export interface RecoveryIndexRecord {
  patientId: string;
  overallRecoveryIndex: number | null;
  domainScores: RecoveryDomainScores;
  componentScores: {
    clinicalAssessments: number | null;
    dailyStability: number | null;
    rehabAdherence: number | null;
  };
  normalizedWeights: {
    clinicalAssessments: number;
    dailyStability: number;
    rehabAdherence: number;
  };
  partialData: boolean;
  trend: RecoveryTrend;
  ruleSummary: string;
  suggestions: string[];
  lastUpdated: string;
}

export interface RecoveryHistoryPoint {
  id: string;
  patientId: string;
  overallRecoveryIndex: number;
  partialData: boolean;
  createdAt: string;
}

export interface CareAlert {
  id: string;
  patientId: string;
  type:
    | 'pain_red_flag'
    | 'spasticity_red_flag'
    | 'missed_session_streak'
    | 'assessment_score_drop'
    | 'recovery_index_drop';
  severity: 'high' | 'medium';
  message: string;
  acknowledged: boolean;
  acknowledgedAt?: string | null;
  createdAt: string;
  sourceKey: string;
}

export interface InviteCode {
  code: string;
  patientId: string;
  expiresAt: string;
  revoked: boolean;
}

export interface CareTeamLink {
  id: string;
  patientId: string;
  memberId: string;
  memberName: string;
  memberRole: 'therapist' | 'caregiver';
  linkedAt: string;
}

export interface TherapistNote {
  id: string;
  patientId: string;
  authorId: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface RehabPlanItem {
  id: string;
  patientId: string;
  title: string;
  category: string;
  sets: number;
  reps: number;
  durationSec: number;
  notes: string;
  prescribedSessionsPerWeek: number;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
}

export interface DoctorReportExtractedValues {
  systolicBp?: number;
  diastolicBp?: number;
  bloodSugarMgDl?: number;
  cholesterolMgDl?: number;
  nihssScore?: number;
  mobilityScore?: number;
  motorScore?: number;
  medications?: string;
  diagnosis?: string;
  doctorNotes?: string;
}

export interface DoctorReport {
  id: string;
  patientId: string;
  fileName: string;
  fileType: string;
  fileDataUrl?: string;
  doctorName: string;
  reportDate: string;
  extractedValues: DoctorReportExtractedValues;
  verified: boolean;
  extractionStatus: 'manual_required' | 'review_required' | 'verified';
  createdAt: string;
}

export interface ReminderSettings {
  enabled: boolean;
  hour: number;
  minute: number;
}
