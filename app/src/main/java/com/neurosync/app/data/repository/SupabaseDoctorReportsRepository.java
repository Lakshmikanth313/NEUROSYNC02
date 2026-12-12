package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.data.supabase.SupabaseResponseErrors;
import com.neurosync.app.data.supabase.SupabaseRealtimeClient;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

import okhttp3.MediaType;
import okhttp3.RequestBody;
import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseDoctorReportsRepository
        implements DoctorReportsRepository {

    private final SupabaseApi.PostgrestApi postgrestApi;
    private final SupabaseApi.StorageApi storageApi;
    private final EncryptedSessionStore sessionStore;

    SupabaseDoctorReportsRepository(SupabaseApi.PostgrestApi postgrestApi,
                                    SupabaseApi.StorageApi storageApi,
                                    EncryptedSessionStore sessionStore) {
        this.postgrestApi = postgrestApi;
        this.storageApi = storageApi;
        this.sessionStore = sessionStore;
    }

    @Override
    public void upload(byte[] bytes, String contentType, String doctorName,
                       String reportDate, Callback<String> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before uploading a report.", 401));
            return;
        }
        String reportId = UUID.randomUUID().toString();
        String extension = "application/pdf".equals(contentType)
                ? "pdf"
                : "image/jpeg".equals(contentType) ? "jpg"
                : "image/png".equals(contentType) ? "png" : "webp";
        String storagePath = session.userId + "/" + reportId + "." + extension;
        RequestBody body = RequestBody.create(
                bytes,
                MediaType.parse(contentType)
        );

        storageApi.uploadReport(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        contentType,
                        "false",
                        storagePath,
                        body
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call,
                                           Response<Void> response) {
                        if (!response.isSuccessful()) {
                            callback.onError(apiError(response));
                            return;
                        }
                        postgrestApi.insertDoctorReport(
                                        SupabaseClientProvider.anonKey(),
                                        "Bearer " + session.accessToken,
                                        "return=representation",
                                        new SupabaseModels.DoctorReportRequest(
                                                session.userId,
                                                storagePath,
                                                contentType,
                                                doctorName,
                                                reportDate,
                                                Collections.emptyMap(),
                                                false,
                                                "manual_required"
                                        )
                                )
                                .enqueue(new retrofit2.Callback<
                                        List<SupabaseModels.DoctorReportResponse>>() {
                                    @Override
                                    public void onResponse(
                                            Call<List<SupabaseModels.DoctorReportResponse>> call,
                                            Response<List<SupabaseModels.DoctorReportResponse>> response) {
                                        if (response.isSuccessful()
                                                && response.body() != null
                                                && !response.body().isEmpty()) {
                                            callback.onSuccess(
                                                    response.body().get(0).id);
                                        } else {
                                            callback.onError(apiError(response));
                                        }
                                    }

                                    @Override
                                    public void onFailure(
                                            Call<List<SupabaseModels.DoctorReportResponse>> call,
                                            Throwable throwable) {
                                        callback.onError(networkError(throwable));
                                    }
                                });
                    }

                    @Override
                    public void onFailure(Call<Void> call,
                                          Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void getReports(
            Callback<List<SupabaseModels.DoctorReportResponse>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading reports.", 401));
            return;
        }
        postgrestApi.getDoctorReports(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + session.userId,
                        "created_at.desc"
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.DoctorReportResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.DoctorReportResponse>> call,
                            Response<List<SupabaseModels.DoctorReportResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.DoctorReportResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void getReport(
            String reportId,
            Callback<SupabaseModels.DoctorReportResponse> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading a report.", 401));
            return;
        }
        postgrestApi.getDoctorReport(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + reportId
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.DoctorReportResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.DoctorReportResponse>> call,
                            Response<List<SupabaseModels.DoctorReportResponse>> response) {
                        if (response.isSuccessful()
                                && response.body() != null
                                && !response.body().isEmpty()) {
                            callback.onSuccess(response.body().get(0));
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.DoctorReportResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void updateReport(
            String reportId,
            SupabaseModels.DoctorReportUpdateRequest request,
            Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before updating a report.", 401));
            return;
        }
        postgrestApi.updateDoctorReport(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "return=minimal",
                        "eq." + reportId,
                        request
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call,
                                           Response<Void> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(Call<Void> call,
                                          Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void createSignedUrl(String storagePath,
                                Callback<String> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before opening a report.", 401));
            return;
        }
        storageApi.createReportSignedUrl(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        new SupabaseModels.SignedUrlRequest(
                                3600, Collections.singletonList(storagePath))
                )
                .enqueue(new retrofit2.Callback<
                        SupabaseModels.SignedUrlResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.SignedUrlResponse> call,
                            Response<SupabaseModels.SignedUrlResponse> response) {
                        if (response.isSuccessful()
                                && response.body() != null
                                && response.body().signedUrl != null) {
                            callback.onSuccess(
                                    SupabaseClientProvider.url()
                                            + response.body().signedUrl);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.SignedUrlResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public RealtimeSubscription subscribe(
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to reports.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "doctor_reports",
                "patient_id",
                session.userId,
                new RealtimeSubscription.Callback() {
                    @Override
                    public void onChange(RealtimeChange change) {
                        changeCallback.onSuccess(change);
                    }

                    @Override
                    public void onError(Exception error) {
                        errorCallback.onError(error);
                    }
                }
        );
    }

    private Exception apiError(Response<?> response) {
        return SupabaseResponseErrors.from(response, "report request");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }
}
