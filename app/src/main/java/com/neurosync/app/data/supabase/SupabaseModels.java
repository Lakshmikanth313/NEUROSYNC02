package com.neurosync.app.data.supabase;

import com.google.gson.annotations.SerializedName;

import java.util.List;
import java.util.Map;

public final class SupabaseModels {

    private SupabaseModels() {}

    public static final class AuthSessionResponse {
        @SerializedName("access_token")
        public String accessToken;
        @SerializedName("refresh_token")
        public String refreshToken;
        @SerializedName("expires_in")
        public long expiresIn;
        @SerializedName("token_type")
        public String tokenType;
        public AuthUserResponse user;
        public String id;
        public String email;
        @SerializedName("confirmation_sent_at")
        public String confirmationSentAt;
    }

    public static final class AuthUserResponse {
        public String id;
        public String email;
        @SerializedName("user_metadata")
        public Map<String, Object> userMetadata;
    }

    public static final class PasswordGrantRequest {
        public String email;
        public String password;

        public PasswordGrantRequest(String email, String password) {
            this.email = email;
            this.password = password;
        }
    }

    public static final class RefreshRequest {
        @SerializedName("refresh_token")
        public String refreshToken;

        public RefreshRequest(String refreshToken) {
            this.refreshToken = refreshToken;
        }
    }

    public static final class SignUpRequest {
        public String email;
        public String password;
        public Map<String, Object> data;

        public SignUpRequest(String email, String password,
                             Map<String, Object> data) {
            this.email = email;
            this.password = password;
            this.data = data;
        }
    }

    public static final class RecoveryRequest {
        public String email;
        @SerializedName("redirect_to")
        public String redirectTo;

        public RecoveryRequest(String email, String redirectTo) {
            this.email = email;
            this.redirectTo = redirectTo;
        }
    }

    public static final class PasswordUpdateRequest {
        public String password;

        public PasswordUpdateRequest(String password) {
            this.password = password;
        }
    }

    public static final class ProfileResponse {
        public String role;
        @SerializedName("full_name")
        public String fullName;
    }

    public static final class ProfileRequest {
        public String id;
        @SerializedName("full_name")
        public String fullName;
        public String role;

        public ProfileRequest(String id, String fullName, String role) {
            this.id = id;
            this.fullName = fullName;
            this.role = role;
        }
    }

    public static final class ConsentRequest {
        @SerializedName("user_id")
        public String userId;
        @SerializedName("health_data")
        public boolean healthData;
        public boolean analysis;
        @SerializedName("sharing_with_care_team")
        public boolean sharingWithCareTeam;
        public boolean notifications;

        public ConsentRequest(String userId) {
            this.userId = userId;
            this.healthData = true;
            this.analysis = false;
            this.sharingWithCareTeam = false;
            this.notifications = true;
        }
    }

    public static final class PatientProfileResponse {
        @SerializedName("user_id")
        public String userId;
        @SerializedName("affected_side")
        public String affectedSide;
    }

    public static final class PatientProfileRequest {
        @SerializedName("user_id")
        public String userId;
        @SerializedName("stroke_date")
        public String strokeDate;
        @SerializedName("affected_side")
        public String affectedSide;
        @SerializedName("stroke_type")
        public String strokeType;
        public String goals;

        public PatientProfileRequest(String userId, String strokeDate,
                                     String affectedSide, String strokeType,
                                     String goals) {
            this.userId = userId;
            this.strokeDate = strokeDate;
            this.affectedSide = affectedSide;
            this.strokeType = strokeType;
            this.goals = goals;
        }
    }

    public static final class ApiErrorResponse {
        public String message;
        public String msg;
        public String code;
        public String details;
        public String hint;
        @SerializedName("error_description")
        public String errorDescription;
        public String error;

        public String bestMessage() {
            if (message != null && !message.trim().isEmpty()) return message;
            if (msg != null && !msg.trim().isEmpty()) return msg;
            if (errorDescription != null && !errorDescription.trim().isEmpty()) {
                return errorDescription;
            }
            if (error != null && !error.trim().isEmpty()) return error;
            return "Supabase request failed.";
        }
    }

    public static final class DailyLogRequest {
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("log_date")
        public String logDate;
        @SerializedName("sleep_hours")
        public double sleepHours;
        @SerializedName("medication_taken")
        public boolean medicationTaken;
        public int mobility;
        public int pain;
        public int fatigue;
        public int spasticity;
        @SerializedName("mood_focus")
        public int moodFocus;
        public String assistance;

        public DailyLogRequest(String patientId, String logDate, double sleepHours,
                               boolean medicationTaken, int mobility, int pain,
                               int fatigue, int spasticity, int moodFocus,
                               String assistance) {
            this.patientId = patientId;
            this.logDate = logDate;
            this.sleepHours = sleepHours;
            this.medicationTaken = medicationTaken;
            this.mobility = mobility;
            this.pain = pain;
            this.fatigue = fatigue;
            this.spasticity = spasticity;
            this.moodFocus = moodFocus;
            this.assistance = assistance;
        }
    }

    public static final class DailyLogResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("log_date")
        public String logDate;
        @SerializedName("sleep_hours")
        public double sleepHours;
        @SerializedName("medication_taken")
        public boolean medicationTaken;
        public int mobility;
        public int pain;
        public int fatigue;
        public int spasticity;
        @SerializedName("mood_focus")
        public int moodFocus;
        public String assistance;
        @SerializedName("created_at")
        public String createdAt;
        @SerializedName("updated_at")
        public String updatedAt;
    }

    public static final class ExerciseSessionRequest {
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("exercise_id")
        public String exerciseId;
        public int reps;
        @SerializedName("duration_sec")
        public int durationSec;
        @SerializedName("pain_level")
        public int painLevel;
        @SerializedName("completed_at")
        public String completedAt;
        @SerializedName("sets_completed")
        public int setsCompleted;
        @SerializedName("stopped_early")
        public boolean stoppedEarly;
        @SerializedName("stop_reason")
        public String stopReason;
        @SerializedName("fatigue_level")
        public Integer fatigueLevel;
        @SerializedName("tracked_by_camera")
        public boolean trackedByCamera;
        @SerializedName("reps_counted")
        public int repsCounted;
        @SerializedName("best_rom_deg")
        public Float bestRomDeg;
        @SerializedName("avg_rom_deg")
        public Float avgRomDeg;
        @SerializedName("target_rom_deg")
        public Float targetRomDeg;
        @SerializedName("compensation_flag")
        public boolean compensationFlag;
        @SerializedName("smoothness_score")
        public Float smoothnessScore;
        @SerializedName("rom_per_rep")
        public List<ExerciseRomRep> romPerRep;

        public ExerciseSessionRequest(String patientId, String exerciseId,
                                      int reps, int durationSec, int painLevel,
                                      String completedAt) {
            this.patientId = patientId;
            this.exerciseId = exerciseId;
            this.reps = reps;
            this.durationSec = durationSec;
            this.painLevel = painLevel;
            this.completedAt = completedAt;
            this.repsCounted = reps;
        }

        public ExerciseSessionRequest(String patientId, String exerciseId,
                                      int reps, int durationSec, int painLevel,
                                      String completedAt, int setsCompleted,
                                      boolean stoppedEarly, String stopReason,
                                      Integer fatigueLevel, boolean trackedByCamera,
                                      int repsCounted, Float bestRomDeg,
                                      Float avgRomDeg, Float targetRomDeg,
                                      boolean compensationFlag,
                                      Float smoothnessScore,
                                      List<ExerciseRomRep> romPerRep) {
            this(patientId, exerciseId, reps, durationSec, painLevel, completedAt);
            this.setsCompleted = setsCompleted;
            this.stoppedEarly = stoppedEarly;
            this.stopReason = stopReason;
            this.fatigueLevel = fatigueLevel;
            this.trackedByCamera = trackedByCamera;
            this.repsCounted = repsCounted;
            this.bestRomDeg = bestRomDeg;
            this.avgRomDeg = avgRomDeg;
            this.targetRomDeg = targetRomDeg;
            this.compensationFlag = compensationFlag;
            this.smoothnessScore = smoothnessScore;
            this.romPerRep = romPerRep;
        }
    }

    public static final class ExerciseRomRep {
        @SerializedName("rep_number")
        public int repNumber;
        @SerializedName("peak_rom_deg")
        public Float peakRomDeg;
        @SerializedName("peak_movement")
        public Float peakMovement;
        @SerializedName("duration_millis")
        public long durationMillis;

        public ExerciseRomRep(int repNumber, Float peakRomDeg,
                              Float peakMovement, long durationMillis) {
            this.repNumber = repNumber;
            this.peakRomDeg = peakRomDeg;
            this.peakMovement = peakMovement;
            this.durationMillis = durationMillis;
        }
    }

    public static final class CameraSessionRpcRequest {
        @SerializedName("p_payload")
        public CameraSessionRpcPayload payload;

        public CameraSessionRpcRequest(CameraSessionRpcPayload payload) {
            this.payload = payload;
        }
    }

    public static final class CameraSessionRpcPayload {
        @SerializedName("client_request_id")
        public String clientRequestId;
        @SerializedName("exercise_id")
        public String exerciseId;
        public int reps;
        @SerializedName("duration_sec")
        public int durationSec;
        @SerializedName("pain_level")
        public int painLevel;
        @SerializedName("fatigue_level")
        public Integer fatigueLevel;
        @SerializedName("sets_completed")
        public int setsCompleted;
        @SerializedName("stopped_early")
        public boolean stoppedEarly;
        @SerializedName("stop_reason")
        public String stopReason;
        @SerializedName("reps_counted")
        public int repsCounted;
        @SerializedName("best_angle_deg")
        public Float bestAngleDeg;
        @SerializedName("avg_angle_deg")
        public Float avgAngleDeg;
        @SerializedName("target_angle_deg")
        public Float targetAngleDeg;
        public String joint;
        public String side;
        public Float confidence;
        @SerializedName("compensation_flag")
        public boolean compensationFlag;
        @SerializedName("smoothness_score")
        public Float smoothnessScore;
        @SerializedName("rom_per_rep")
        public List<ExerciseRomRep> romPerRep;
        @SerializedName("measured_at")
        public String measuredAt;
    }

    public static final class PhotoMeasurementRpcRequest {
        @SerializedName("p_payload")
        public PhotoMeasurementRpcPayload payload;

        public PhotoMeasurementRpcRequest(PhotoMeasurementRpcPayload payload) {
            this.payload = payload;
        }
    }

    public static final class PhotoMeasurementRpcPayload {
        @SerializedName("client_request_id")
        public String clientRequestId;
        @SerializedName("exercise_id")
        public String exerciseId;
        public String joint;
        public String side;
        @SerializedName("best_angle_deg")
        public Float bestAngleDeg;
        @SerializedName("avg_angle_deg")
        public Float avgAngleDeg;
        @SerializedName("target_angle_deg")
        public Float targetAngleDeg;
        public Float confidence;
        @SerializedName("measured_at")
        public String measuredAt;
    }

    public static final class RpcCameraSessionResponse {
        @SerializedName("session_id")
        public String sessionId;
        @SerializedName("client_request_id")
        public String clientRequestId;
        @SerializedName("measurement_id")
        public String measurementId;
    }

    public static final class RpcPhotoMeasurementResponse {
        @SerializedName("measurement_id")
        public String measurementId;
    }

    public static final class RomMeasurementResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("session_id")
        public String sessionId;
        @SerializedName("exercise_id")
        public String exerciseId;
        public String source;
        public String joint;
        public String side;
        @SerializedName("best_angle_deg")
        public Float bestAngleDeg;
        @SerializedName("avg_angle_deg")
        public Float avgAngleDeg;
        @SerializedName("target_angle_deg")
        public Float targetAngleDeg;
        @SerializedName("reps_counted")
        public Integer repsCounted;
        public Float confidence;
        @SerializedName("compensation_flag")
        public boolean compensationFlag;
        @SerializedName("smoothness_score")
        public Float smoothnessScore;
        @SerializedName("measured_at")
        public String measuredAt;
        @SerializedName("created_at")
        public String createdAt;
    }

    public static final class ExerciseSessionResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("exercise_id")
        public String exerciseId;
        public int reps;
        @SerializedName("duration_sec")
        public int durationSec;
        @SerializedName("pain_level")
        public int painLevel;
        @SerializedName("completed_at")
        public String completedAt;
        @SerializedName("tracked_by_camera")
        public boolean trackedByCamera;
        @SerializedName("reps_counted")
        public int repsCounted;
        @SerializedName("best_rom_deg")
        public Float bestRomDeg;
        @SerializedName("avg_rom_deg")
        public Float avgRomDeg;
        @SerializedName("target_rom_deg")
        public Float targetRomDeg;
        @SerializedName("compensation_flag")
        public boolean compensationFlag;
        @SerializedName("smoothness_score")
        public Float smoothnessScore;
        @SerializedName("rom_per_rep")
        public List<ExerciseRomRep> romPerRep;
    }

    public static final class ClinicalAssessmentRequest {
        @SerializedName("patient_id")
        public String patientId;
        public String scale;
        public String type;
        @SerializedName("total_score")
        public int totalScore;
        @SerializedName("item_scores")
        public Map<String, Object> itemScores;
        @SerializedName("performed_by")
        public String performedBy;
        @SerializedName("assessed_at")
        public String assessedAt;
        @SerializedName("server_validated")
        public boolean serverValidated;

        public ClinicalAssessmentRequest(String patientId, String scale,
                                         String type, int totalScore,
                                         Map<String, Object> itemScores,
                                         String performedBy, String assessedAt) {
            this.patientId = patientId;
            this.scale = scale;
            this.type = type;
            this.totalScore = totalScore;
            this.itemScores = itemScores;
            this.performedBy = performedBy;
            this.assessedAt = assessedAt;
            this.serverValidated = false;
        }
    }

    public static final class ClinicalAssessmentResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        public String scale;
        public String type;
        @SerializedName("total_score")
        public int totalScore;
        @SerializedName("item_scores")
        public Map<String, Object> itemScores;
        @SerializedName("performed_by")
        public String performedBy;
        @SerializedName("assessed_at")
        public String assessedAt;
        @SerializedName("server_validated")
        public boolean serverValidated;
        @SerializedName("mcid_reached")
        public boolean mcidReached;
        @SerializedName("mcid_reached_at")
        public String mcidReachedAt;
    }

    public static final class RecoveryIndexResponse {
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("overall_recovery_index")
        public Double overallRecoveryIndex;
        @SerializedName("domain_scores")
        public Map<String, Object> domainScores;
        @SerializedName("component_scores")
        public Map<String, Object> componentScores;
        @SerializedName("normalized_weights")
        public Map<String, Object> normalizedWeights;
        @SerializedName("raw_values")
        public Map<String, Object> rawValues;
        @SerializedName("partial_data")
        public boolean partialData;
        public String trend;
        @SerializedName("rule_summary")
        public String ruleSummary;
        public Object suggestions;
        @SerializedName("last_updated")
        public String lastUpdated;
    }

    public static final class RecoveryHistoryResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("overall_recovery_index")
        public Double overallRecoveryIndex;
        @SerializedName("domain_scores")
        public Map<String, Object> domainScores;
        @SerializedName("component_scores")
        public Map<String, Object> componentScores;
        @SerializedName("partial_data")
        public boolean partialData;
        @SerializedName("created_at")
        public String createdAt;
    }

    public static final class ConsentResponse {
        @SerializedName("user_id")
        public String userId;
        @SerializedName("health_data")
        public boolean healthData;
        public boolean analysis;
        @SerializedName("sharing_with_care_team")
        public boolean sharingWithCareTeam;
        public boolean notifications;
    }

    public static final class CareTeamMemberResponse {
        @SerializedName("member_id")
        public String memberId;
        public String role;
        @SerializedName("linked_at")
        public String linkedAt;
    }

    public static final class CareTeamLinkedPatientResponse {
        @SerializedName("patient_id")
        public String patientId;
        public String role;
        @SerializedName("linked_at")
        public String linkedAt;
    }

    public static final class InviteCodeResponse {
        public String code;
        @SerializedName("expires_at")
        public String expiresAt;
        public boolean revoked;
    }

    public static final class CareTeamFunctionRequest {
        public String action;
        public String code;
        @SerializedName("member_id")
        public String memberId;

        public CareTeamFunctionRequest(String action, String code,
                                       String memberId) {
            this.action = action;
            this.code = code;
            this.memberId = memberId;
        }
    }

    public static final class CareTeamFunctionResponse {
        public String code;
        @SerializedName("expires_at")
        public String expiresAt;
        public boolean revoked;
        public boolean removed;
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("patient_name")
        public String patientName;
    }

    public static final class AlertResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        public String type;
        public String severity;
        public String message;
        public boolean acknowledged;
        @SerializedName("acknowledged_at")
        public String acknowledgedAt;
        @SerializedName("created_at")
        public String createdAt;
    }

    public static final class ExportResponse {
        @SerializedName("signed_url")
        public String signedUrl;
        @SerializedName("file_name")
        public String fileName;
    }

    public static final class DoctorReportRequest {
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("storage_path")
        public String storagePath;
        @SerializedName("file_type")
        public String fileType;
        @SerializedName("doctor_name")
        public String doctorName;
        @SerializedName("report_date")
        public String reportDate;
        @SerializedName("extracted_values")
        public Map<String, Object> extractedValues;
        public boolean verified;
        @SerializedName("extraction_status")
        public String extractionStatus;

        public DoctorReportRequest(String patientId, String storagePath,
                                   String fileType, String doctorName,
                                   String reportDate,
                                   Map<String, Object> extractedValues,
                                   boolean verified,
                                   String extractionStatus) {
            this.patientId = patientId;
            this.storagePath = storagePath;
            this.fileType = fileType;
            this.doctorName = doctorName;
            this.reportDate = reportDate;
            this.extractedValues = extractedValues;
            this.verified = verified;
            this.extractionStatus = extractionStatus;
        }
    }

    public static final class DoctorReportResponse {
        public String id;
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("storage_path")
        public String storagePath;
        @SerializedName("file_type")
        public String fileType;
        @SerializedName("doctor_name")
        public String doctorName;
        @SerializedName("report_date")
        public String reportDate;
        @SerializedName("extracted_values")
        public Map<String, Object> extractedValues;
        public boolean verified;
        @SerializedName("extraction_status")
        public String extractionStatus;
        @SerializedName("extraction_error")
        public String extractionError;
        @SerializedName("created_at")
        public String createdAt;
    }

    public static final class DoctorReportUpdateRequest {
        @SerializedName("doctor_name")
        public String doctorName;
        @SerializedName("report_date")
        public String reportDate;
        @SerializedName("extracted_values")
        public Map<String, Object> extractedValues;
        public boolean verified;
        @SerializedName("extraction_status")
        public String extractionStatus;

        public DoctorReportUpdateRequest(String doctorName, String reportDate,
                                         Map<String, Object> extractedValues,
                                         boolean verified,
                                         String extractionStatus) {
            this.doctorName = doctorName;
            this.reportDate = reportDate;
            this.extractedValues = extractedValues;
            this.verified = verified;
            this.extractionStatus = extractionStatus;
        }
    }

    public static final class SignedUrlRequest {
        @SerializedName("expiresIn")
        public int expiresIn;
        public List<String> paths;

        public SignedUrlRequest(int expiresIn, List<String> paths) {
            this.expiresIn = expiresIn;
            this.paths = paths;
        }
    }

    public static final class SignedUrlResponse {
        @SerializedName("signedURL")
        public String signedUrl;
    }

    public static final class TherapistNoteRequest {
        @SerializedName("patient_id")
        public String patientId;
        @SerializedName("author_id")
        public String authorId;
        public String note;

        public TherapistNoteRequest(String patientId, String authorId,
                                    String note) {
            this.patientId = patientId;
            this.authorId = authorId;
            this.note = note;
        }
    }

    public static final class RehabPlanRequest {
        @SerializedName("patient_id")
        public String patientId;
        public String title;
        public String category;
        public int sets;
        public int reps;
        @SerializedName("duration_sec")
        public int durationSec;
        public String notes;
        @SerializedName("prescribed_sessions_per_week")
        public int prescribedSessionsPerWeek;
        @SerializedName("updated_by")
        public String updatedBy;

        public RehabPlanRequest(String patientId, String title, String category,
                                int sets, int reps, int durationSec,
                                String notes, int prescribedSessionsPerWeek,
                                String updatedBy) {
            this.patientId = patientId;
            this.title = title;
            this.category = category;
            this.sets = sets;
            this.reps = reps;
            this.durationSec = durationSec;
            this.notes = notes;
            this.prescribedSessionsPerWeek = prescribedSessionsPerWeek;
            this.updatedBy = updatedBy;
        }
    }
}
