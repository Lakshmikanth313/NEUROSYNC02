package com.neurosync.app.data.repository;

import android.content.Context;

import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.offline.OfflineQueue;
import com.neurosync.app.data.supabase.SupabaseClientProvider;

public final class RepositoryProvider {

    private static AuthRepository authRepository;
    private static DailyLogRepository dailyLogRepository;
    private static ExerciseSessionRepository exerciseSessionRepository;
    private static RomMeasurementRepository romMeasurementRepository;
    private static ClinicalAssessmentRepository clinicalAssessmentRepository;
    private static RecoveryIndexRepository recoveryIndexRepository;
    private static ConsentRepository consentRepository;
    private static CareTeamRepository careTeamRepository;
    private static AlertRepository alertRepository;
    private static ExportRepository exportRepository;
    private static DoctorReportsRepository doctorReportsRepository;
    private static TherapistNotesRepository therapistNotesRepository;
    private static RehabPlanRepository rehabPlanRepository;

    private RepositoryProvider() {}

    public static synchronized void init(Context context) {
        if (authRepository == null) {
            EncryptedSessionStore sessionStore =
                    new EncryptedSessionStore(context.getApplicationContext());
            OfflineQueue offlineQueue =
                    new OfflineQueue(context.getApplicationContext());
            authRepository = new SupabaseAuthRepository(
                    SupabaseClientProvider.authApi(),
                    SupabaseClientProvider.postgrestApi(),
                    sessionStore
            );
            dailyLogRepository = new SupabaseDailyLogRepository(
                    SupabaseClientProvider.postgrestApi(),
                    sessionStore,
                    offlineQueue);
            exerciseSessionRepository = new SupabaseExerciseSessionRepository(
                    SupabaseClientProvider.postgrestApi(),
                    sessionStore,
                    offlineQueue);
            romMeasurementRepository = new SupabaseRomMeasurementRepository(
                    SupabaseClientProvider.postgrestApi(),
                    sessionStore,
                    offlineQueue);
            clinicalAssessmentRepository =
                    new SupabaseClinicalAssessmentRepository(
                            SupabaseClientProvider.postgrestApi(),
                            sessionStore,
                            offlineQueue);
            recoveryIndexRepository = new SupabaseRecoveryIndexRepository(
                    SupabaseClientProvider.postgrestApi(), sessionStore);
            consentRepository = new SupabaseConsentRepository(
                    SupabaseClientProvider.postgrestApi(), sessionStore);
            careTeamRepository = new SupabaseCareTeamRepository(
                    SupabaseClientProvider.postgrestApi(),
                    SupabaseClientProvider.functionApi(),
                    sessionStore);
            alertRepository = new SupabaseAlertRepository(
                    SupabaseClientProvider.postgrestApi(),
                    SupabaseClientProvider.functionApi(),
                    sessionStore);
            exportRepository = new SupabaseExportRepository(
                    SupabaseClientProvider.functionApi(), sessionStore);
            doctorReportsRepository = new SupabaseDoctorReportsRepository(
                    SupabaseClientProvider.postgrestApi(),
                    SupabaseClientProvider.storageApi(),
                    sessionStore);
            therapistNotesRepository = new SupabaseTherapistNotesRepository(
                    SupabaseClientProvider.postgrestApi(), sessionStore);
            rehabPlanRepository = new SupabaseRehabPlanRepository(
                    SupabaseClientProvider.postgrestApi(), sessionStore);
        }
    }

    public static AuthRepository auth() {
        if (authRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return authRepository;
    }

    public static DailyLogRepository dailyLogs() {
        if (dailyLogRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return dailyLogRepository;
    }

    public static ExerciseSessionRepository exerciseSessions() {
        if (exerciseSessionRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return exerciseSessionRepository;
    }

    public static RomMeasurementRepository romMeasurements() {
        if (romMeasurementRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return romMeasurementRepository;
    }

    public static ClinicalAssessmentRepository clinicalAssessments() {
        if (clinicalAssessmentRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return clinicalAssessmentRepository;
    }

    public static RecoveryIndexRepository recoveryIndex() {
        if (recoveryIndexRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return recoveryIndexRepository;
    }

    public static ConsentRepository consents() {
        if (consentRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return consentRepository;
    }

    public static CareTeamRepository careTeam() {
        if (careTeamRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return careTeamRepository;
    }

    public static AlertRepository alerts() {
        if (alertRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return alertRepository;
    }

    public static ExportRepository exports() {
        if (exportRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return exportRepository;
    }

    public static DoctorReportsRepository doctorReports() {
        if (doctorReportsRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return doctorReportsRepository;
    }

    public static TherapistNotesRepository therapistNotes() {
        if (therapistNotesRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return therapistNotesRepository;
    }

    public static RehabPlanRepository rehabPlans() {
        if (rehabPlanRepository == null) {
            throw new IllegalStateException(
                    "RepositoryProvider.init(context) was not called.");
        }
        return rehabPlanRepository;
    }
}
