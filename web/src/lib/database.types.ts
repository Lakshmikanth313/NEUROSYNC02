export type AppRole = 'patient' | 'therapist' | 'caregiver';
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};
type ReadTable<Row> = Table<Row, Partial<Row>, Partial<Row>>;

export interface Database {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string;
          full_name: string;
          role: AppRole;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          full_name?: string;
          role?: AppRole;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          full_name?: string;
          role?: AppRole;
          created_at?: string;
          updated_at?: string;
        }
      >;
      consents: Table<
        {
          user_id: string;
          health_data: boolean;
          analysis: boolean;
          sharing_with_care_team: boolean;
          notifications: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          health_data?: boolean;
          analysis?: boolean;
          sharing_with_care_team?: boolean;
          notifications?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          health_data?: boolean;
          analysis?: boolean;
          sharing_with_care_team?: boolean;
          notifications?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;
      daily_logs: ReadTable<{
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
        assistance: 'independent' | 'minimal' | 'full';
        created_at: string;
        updated_at: string;
      }>;
      exercise_sessions: ReadTable<{
        id: string;
        patient_id: string;
        exercise_id: string;
        reps: number;
        duration_sec: number;
        pain_level: number;
        completed_at: string;
        created_at: string;
        updated_at: string;
        sets_completed: number;
        stopped_early: boolean;
        stop_reason: string | null;
        fatigue_level: number | null;
        tracked_by_camera: boolean;
        reps_counted: number;
        best_rom_deg: number | null;
        avg_rom_deg: number | null;
        target_rom_deg: number | null;
        compensation_flag: boolean;
        smoothness_score: number | null;
        rom_per_rep: Json | null;
      }>;
      clinical_assessments: ReadTable<{
        id: string;
        patient_id: string;
        scale: 'barthel' | 'berg' | 'fma_ue';
        type: 'baseline' | 'follow_up';
        total_score: number;
        item_scores: Json;
        performed_by: 'self' | 'therapist';
        assessed_at: string;
        server_validated: boolean;
        validation_error: string | null;
        server_validated_at: string | null;
        mcid_reached: boolean;
        mcid_reached_at: string | null;
        created_at: string;
        updated_at: string;
      }>;
      recovery_index: ReadTable<{
        patient_id: string;
        overall_recovery_index: number | null;
        domain_scores: Json;
        component_scores: Json;
        normalized_weights: Json;
        raw_values: Json;
        partial_data: boolean;
        trend: 'improving' | 'steady' | 'declining';
        rule_summary: string | null;
        suggestions: Json;
        last_updated: string;
        updated_at: string;
      }>;
      recovery_index_history: ReadTable<{
        id: string;
        patient_id: string;
        overall_recovery_index: number | null;
        domain_scores: Json;
        component_scores: Json;
        normalized_weights: Json;
        raw_values: Json;
        partial_data: boolean;
        created_at: string;
      }>;
      alerts: ReadTable<{
        id: string;
        patient_id: string;
        type: string;
        severity: 'low' | 'medium' | 'high';
        message: string;
        acknowledged: boolean;
        acknowledged_at: string | null;
        acknowledged_by: string | null;
        created_at: string;
      }>;
      care_team: ReadTable<{
        patient_id: string;
        member_id: string;
        role: 'therapist' | 'caregiver';
        linked_at: string;
      }>;
      doctor_reports: ReadTable<{
        id: string;
        patient_id: string;
        storage_path: string;
        file_type: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
        doctor_name: string | null;
        report_date: string | null;
        extracted_values: Json;
        verified: boolean;
        extraction_status: 'uploaded' | 'processing' | 'review_required' | 'verified' | 'manual_required' | 'failed';
        extraction_error: string | null;
        created_at: string;
        updated_at: string;
      }>;
      invite_codes: ReadTable<{
        code: string;
        patient_id: string;
        expires_at: string;
        revoked: boolean;
        redeemed_by: string | null;
        redeemed_at: string | null;
        created_at: string;
      }>;
      rom_measurements: ReadTable<{
        id: string;
        patient_id: string;
        session_id: string | null;
        client_request_id: string | null;
        exercise_id: string;
        source: 'camera_live' | 'gallery_photo';
        joint: string;
        side: 'left' | 'right';
        best_angle_deg: number | null;
        avg_angle_deg: number | null;
        target_angle_deg: number | null;
        reps_counted: number | null;
        confidence: number | null;
        compensation_flag: boolean;
        smoothness_score: number | null;
        measured_at: string;
        created_at: string;
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      acknowledge_alert: {
        Args: { alert_uuid: string };
        Returns: void;
      };
      acknowledge_all_alerts: {
        Args: { patient_uuid: string };
        Returns: number;
      };
      generate_invite_code: {
        Args: Record<string, never>;
        Returns: Json;
      };
      revoke_invite_code: {
        Args: Record<string, never>;
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Profile = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'id' | 'full_name' | 'role'
>;
export type Consent = Pick<
  Database['public']['Tables']['consents']['Row'],
  'user_id' | 'health_data' | 'analysis' | 'sharing_with_care_team' | 'notifications'
>;
