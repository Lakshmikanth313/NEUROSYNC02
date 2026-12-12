package com.neurosync.app.data.supabase;

import java.util.List;

import okhttp3.RequestBody;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.PATCH;
import retrofit2.http.Path;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Query;

public final class SupabaseApi {

    private SupabaseApi() {}

    public interface AuthApi {
        @POST("auth/v1/token")
        Call<SupabaseModels.AuthSessionResponse> signIn(
                @Query("grant_type") String grantType,
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.PasswordGrantRequest request
        );

        @POST("auth/v1/signup")
        Call<SupabaseModels.AuthSessionResponse> signUp(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("redirect_to") String redirectTo,
                @Body SupabaseModels.SignUpRequest request
        );

        @POST("auth/v1/recover")
        Call<Void> recover(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.RecoveryRequest request
        );

        @POST("auth/v1/token")
        Call<SupabaseModels.AuthSessionResponse> refresh(
                @Query("grant_type") String grantType,
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.RefreshRequest request
        );

        @POST("auth/v1/logout")
        Call<Void> logout(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization
        );

        @PUT("auth/v1/user")
        Call<SupabaseModels.AuthSessionResponse> updatePassword(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.PasswordUpdateRequest request
        );
    }

    public interface PostgrestApi {
        @GET("rest/v1/profiles")
        Call<List<SupabaseModels.ProfileResponse>> getProfile(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("id") String idFilter
        );

        @POST("rest/v1/profiles")
        Call<Void> upsertProfile(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.ProfileRequest request
        );

        @GET("rest/v1/patient_profiles")
        Call<List<SupabaseModels.PatientProfileResponse>> getPatientProfile(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("user_id") String userIdFilter
        );

        @POST("rest/v1/patient_profiles")
        Call<Void> upsertPatientProfile(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.PatientProfileRequest request
        );

        @GET("rest/v1/consents")
        Call<List<SupabaseModels.ConsentResponse>> getConsents(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("user_id") String userIdFilter
        );

        @POST("rest/v1/consents")
        Call<Void> upsertConsents(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.ConsentRequest request
        );

        @PATCH("rest/v1/consents")
        Call<Void> updateConsents(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Query("user_id") String userIdFilter,
                @Body java.util.Map<String, Object> request
        );

        @GET("rest/v1/care_team")
        Call<List<SupabaseModels.CareTeamMemberResponse>> getCareTeamMembers(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order
        );

        @GET("rest/v1/care_team")
        Call<List<SupabaseModels.CareTeamLinkedPatientResponse>> getLinkedPatients(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("member_id") String memberIdFilter,
                @Query("order") String order
        );

        @GET("rest/v1/invite_codes")
        Call<List<SupabaseModels.InviteCodeResponse>> getInviteCodes(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("revoked") String revokedFilter,
                @Query("order") String order,
                @Query("limit") int limit
        );

        @GET("rest/v1/alerts")
        Call<List<SupabaseModels.AlertResponse>> getAlerts(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order
        );

        @POST("rest/v1/doctor_reports")
        Call<List<SupabaseModels.DoctorReportResponse>> insertDoctorReport(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.DoctorReportRequest request
        );

        @GET("rest/v1/doctor_reports")
        Call<List<SupabaseModels.DoctorReportResponse>> getDoctorReports(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order
        );

        @GET("rest/v1/doctor_reports")
        Call<List<SupabaseModels.DoctorReportResponse>> getDoctorReport(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("id") String idFilter
        );

        @PATCH("rest/v1/doctor_reports")
        Call<Void> updateDoctorReport(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Query("id") String idFilter,
                @Body SupabaseModels.DoctorReportUpdateRequest request
        );

        @POST("rest/v1/therapist_notes")
        Call<Void> insertTherapistNote(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.TherapistNoteRequest request
        );

        @POST("rest/v1/rehab_plans")
        Call<Void> insertRehabPlan(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.RehabPlanRequest request
        );

        @POST("rest/v1/daily_logs")
        Call<Void> upsertDailyLog(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Query("on_conflict") String onConflict,
                @Body SupabaseModels.DailyLogRequest request
        );

        @GET("rest/v1/daily_logs")
        Call<List<SupabaseModels.DailyLogResponse>> getDailyLogs(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order,
                @Query("limit") int limit
        );

        @POST("rest/v1/exercise_sessions")
        Call<Void> insertExerciseSession(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.ExerciseSessionRequest request
        );

        @GET("rest/v1/exercise_sessions")
        Call<List<SupabaseModels.ExerciseSessionResponse>> getExerciseSessions(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order,
                @Query("limit") int limit
        );

        @POST("rest/v1/rpc/save_camera_session")
        Call<List<SupabaseModels.RpcCameraSessionResponse>> saveCameraSession(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.CameraSessionRpcRequest request
        );

        @POST("rest/v1/rpc/save_photo_measurement")
        Call<List<SupabaseModels.RpcPhotoMeasurementResponse>>
        savePhotoMeasurement(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.PhotoMeasurementRpcRequest request
        );

        @GET("rest/v1/rom_measurements")
        Call<List<SupabaseModels.RomMeasurementResponse>> getRomMeasurements(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order,
                @Query("limit") int limit
        );

        @POST("rest/v1/clinical_assessments")
        Call<Void> insertClinicalAssessment(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Prefer") String prefer,
                @Body SupabaseModels.ClinicalAssessmentRequest request
        );

        @GET("rest/v1/clinical_assessments")
        Call<List<SupabaseModels.ClinicalAssessmentResponse>> getClinicalAssessments(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("scale") String scaleFilter,
                @Query("order") String order
        );

        @GET("rest/v1/recovery_index")
        Call<List<SupabaseModels.RecoveryIndexResponse>> getRecoveryIndex(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter
        );

        @GET("rest/v1/recovery_index_history")
        Call<List<SupabaseModels.RecoveryHistoryResponse>> getRecoveryHistory(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Query("select") String select,
                @Query("patient_id") String patientIdFilter,
                @Query("order") String order,
                @Query("limit") int limit
        );
    }

    public interface FunctionApi {
        @POST("functions/v1/care-team")
        Call<SupabaseModels.CareTeamFunctionResponse> careTeam(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.CareTeamFunctionRequest request
        );

        @POST("functions/v1/delete-account")
        Call<Void> deleteAccount(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization
        );

        @POST("functions/v1/export-data")
        Call<SupabaseModels.ExportResponse> exportData(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization
        );

        @POST("functions/v1/acknowledge-alert")
        Call<Void> acknowledgeAlert(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body java.util.Map<String, Object> request
        );
    }

    public interface StorageApi {
        @PUT("storage/v1/object/reports/{path}")
        Call<Void> uploadReport(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Header("Content-Type") String contentType,
                @Header("x-upsert") String upsert,
                @Path(value = "path", encoded = true) String path,
                @Body RequestBody requestBody
        );

        @POST("storage/v1/object/sign/reports")
        Call<SupabaseModels.SignedUrlResponse> createReportSignedUrl(
                @Header("apikey") String apiKey,
                @Header("Authorization") String authorization,
                @Body SupabaseModels.SignedUrlRequest request
        );
    }
}
