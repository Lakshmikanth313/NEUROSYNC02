export type UserRole = 'patient' | 'therapist' | 'caregiver';
export type ScaleKey = 'barthel' | 'berg' | 'fma_ue';
export type AssistanceLevel = 'independent' | 'minimal' | 'full';
export type AffectedSide = 'left' | 'right' | 'bilateral' | 'unsure';
export type StrokeType = 'ischemic' | 'hemorrhagic' | 'tia' | 'unsure';

export interface ProfileRow {
  id: string;
  full_name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface PatientProfileRow {
  user_id: string;
  stroke_date: string | null;
  affected_side: AffectedSide | null;
  stroke_type: StrokeType | null;
  goals: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConsentRow {
  user_id: string;
  health_data: boolean;
  analysis: boolean;
  sharing_with_care_team: boolean;
  notifications: boolean;
  created_at: string;
  updated_at: string;
}

export interface DailyLogRow {
  id: string;
  patient_id: string;
  log_date: string;
  sleep_hours: number;
  medication_taken: boolean;
  mobility: number;
  pain: number;
  fatigue: number;
  spasticity: number;
  mood_focus: number;
  assistance: AssistanceLevel;
  created_at: string;
  updated_at: string;
}

export interface ClinicalAssessmentRow {
  id: string;
  patient_id: string;
  scale: ScaleKey;
  type: 'baseline' | 'follow_up';
  total_score: number;
  item_scores: Record<string, number>;
  performed_by: 'self' | 'therapist';
  assessed_at: string;
  server_validated: boolean;
  validation_error: string | null;
  server_validated_at: string | null;
  mcid_reached: boolean;
  mcid_reached_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DomainScoresJson {
  motor?: { available?: boolean; raw_value?: number | null; display_value?: number | null; baseline?: number | null; current?: number | null; max?: number };
  balance_mobility?: { available?: boolean; raw_value?: number | null; display_value?: number | null };
  daily_living?: { available?: boolean; raw_value?: number | null; display_value?: number | null; baseline?: number | null; current?: number | null; max?: number };
  cognitive_focus?: { available?: boolean; raw_value?: number | null; display_value?: number | null; baseline?: number | null; current?: number | null; max?: number };
}

export interface RecoveryIndexRow {
  patient_id: string;
  overall_recovery_index: number | null;
  domain_scores: DomainScoresJson | null;
  component_scores: Record<string, number | null> | null;
  normalized_weights: Record<string, number | null> | null;
  raw_values: Record<string, unknown> | null;
  partial_data: boolean;
  trend: 'improving' | 'steady' | 'declining' | string | null;
  rule_summary: string | null;
  suggestions: string[] | null;
  last_updated: string | null;
  updated_at: string;
}

export interface RecoveryIndexHistoryRow {
  id: string;
  patient_id: string;
  overall_recovery_index: number | null;
  domain_scores: DomainScoresJson | null;
  component_scores: Record<string, number | null> | null;
  normalized_weights: Record<string, number | null> | null;
  raw_values: Record<string, unknown> | null;
  partial_data: boolean;
  created_at: string;
}

export interface ExerciseSessionRow {
  id: string;
  patient_id: string;
  exercise_id: string;
  reps: number;
  duration_sec: number;
  pain_level: number;
  completed_at: string;
  created_at: string;
  updated_at: string;
  sets_completed: number | null;
  stopped_early: boolean | null;
  stop_reason: string | null;
  fatigue_level: number | null;
  tracked_by_camera: boolean | null;
  reps_counted: number | null;
  best_rom_deg: number | null;
  avg_rom_deg: number | null;
  target_rom_deg: number | null;
  compensation_flag: boolean | null;
  smoothness_score: number | null;
  rom_per_rep: unknown;
}

export interface RomMeasurementRow {
  id: string;
  patient_id: string;
  session_id: string | null;
  client_request_id: string | null;
  exercise_id: string;
  source: 'camera_live' | 'gallery_photo' | string;
  joint: string;
  side: 'left' | 'right' | string;
  best_angle_deg: number;
  avg_angle_deg: number | null;
  target_angle_deg: number | null;
  reps_counted: number | null;
  confidence: number | null;
  compensation_flag: boolean;
  smoothness_score: number | null;
  measured_at: string;
  created_at: string;
}

export interface RehabPlanRow {
  id: string;
  patient_id: string;
  title: string;
  category: string | null;
  sets: number | null;
  reps: number | null;
  duration_sec: number | null;
  notes: string | null;
  prescribed_sessions_per_week: number | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  exercise_id: string | null;
  duration_min: number | null;
  assigned_by: string | null;
  active: boolean | null;
}

export interface RehabPlanCompletionRow {
  id: string;
  patient_id: string;
  rehab_plan_id: string;
  plan_date: string;
  completed_at: string;
  created_at: string;
}

export interface DoctorReportRow {
  id: string;
  patient_id: string;
  storage_path: string | null;
  file_type: string | null;
  doctor_name: string | null;
  report_date: string | null;
  extracted_values: Record<string, unknown> | null;
  verified: boolean;
  extraction_status: string | null;
  extraction_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface AlertRow {
  id: string;
  patient_id: string;
  type: string;
  severity: 'high' | 'medium' | string;
  message: string;
  acknowledged: boolean;
  acknowledged_at: string | null;
  created_at: string;
  source_key: string | null;
  acknowledged_by: string | null;
}

export interface CareTeamRow {
  patient_id: string;
  member_id: string;
  role: string;
  linked_at: string;
}

export interface InviteCodeRow {
  code: string;
  patient_id: string;
  expires_at: string;
  revoked: boolean;
  created_at: string;
  redeemed_by: string | null;
  redeemed_at: string | null;
}

export interface TherapistNoteRow {
  id: string;
  patient_id: string;
  author_id: string;
  note: string;
  created_at: string;
}

export interface ReminderRow {
  id: string;
  patient_id: string;
  type: string;
  title: string;
  time_of_day: string;
  days_of_week: string[] | null;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmergencyContactRow {
  id: string;
  patient_id: string;
  contact_name: string;
  phone_number: string;
  relationship: string | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}
