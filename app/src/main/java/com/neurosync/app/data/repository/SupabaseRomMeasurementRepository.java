package com.neurosync.app.data.repository;

import com.neurosync.app.data.offline.OfflineQueue;
import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.data.supabase.SupabaseRealtimeClient;
import com.neurosync.app.data.supabase.SupabaseResponseErrors;

import java.io.IOException;
import java.util.List;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseRomMeasurementRepository
        implements RomMeasurementRepository {

    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;
    private final OfflineQueue offlineQueue;

    public SupabaseRomMeasurementRepository(
            SupabaseApi.PostgrestApi api,
            EncryptedSessionStore sessionStore,
            OfflineQueue offlineQueue) {
        this.api = api;
        this.sessionStore = sessionStore;
        this.offlineQueue = offlineQueue;
    }

    @Override
    public void getLast100(
            String patientId,
            ExerciseSessionRepository.Callback<
                    List<SupabaseModels.RomMeasurementResponse>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading range-of-motion history.",
                    401));
            return;
        }
        api.getRomMeasurements(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + patientId,
                        "measured_at.desc",
                        100
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.RomMeasurementResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.RomMeasurementResponse>> call,
                            Response<List<SupabaseModels.RomMeasurementResponse>>
                                    response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(SupabaseResponseErrors.from(
                                    response, "range-of-motion read"));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.RomMeasurementResponse>> call,
                            Throwable error) {
                        callback.onError(networkError(error));
                    }
                });
    }

    @Override
    public void savePhotoMeasurement(
            SupabaseModels.PhotoMeasurementRpcRequest request,
            boolean queueOnNetworkFailure,
            ExerciseSessionRepository.Callback<SaveResult> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before saving a photo measurement.", 401));
            return;
        }
        api.savePhotoMeasurement(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        request)
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.RpcPhotoMeasurementResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.RpcPhotoMeasurementResponse>>
                                    call,
                            Response<List<SupabaseModels.RpcPhotoMeasurementResponse>>
                                    response) {
                        if (response.isSuccessful()
                                && response.body() != null
                                && !response.body().isEmpty()
                                && response.body().get(0).measurementId != null) {
                            callback.onSuccess(new SaveResult(false));
                        } else if (!response.isSuccessful()) {
                            callback.onError(SupabaseResponseErrors.from(
                                    response, "photo measurement save", true));
                        } else {
                            callback.onError(new IOException(
                                    "Supabase returned no photo measurement ID."));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.RpcPhotoMeasurementResponse>>
                                    call,
                            Throwable error) {
                        Exception networkError = networkError(error);
                        if (queueOnNetworkFailure
                                && isNetworkError(networkError)) {
                            offlineQueue.enqueuePhotoMeasurement(request);
                            callback.onSuccess(new SaveResult(true));
                        } else {
                            callback.onError(networkError);
                        }
                    }
                });
    }

    @Override
    public RealtimeSubscription subscribe(
            String patientId,
            ExerciseSessionRepository.Callback<RealtimeChange> changeCallback,
            ExerciseSessionRepository.Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to ROM history.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "rom_measurements",
                "patient_id",
                patientId,
                session.accessToken,
                new RealtimeSubscription.Callback() {
                    @Override
                    public void onChange(RealtimeChange change) {
                        changeCallback.onSuccess(change);
                    }

                    @Override
                    public void onError(Exception error) {
                        errorCallback.onError(error);
                    }
                });
    }

    private Exception networkError(Throwable error) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check the network connection.",
                0,
                error);
    }

    private boolean isNetworkError(Exception error) {
        return error instanceof SupabaseAuthException
                && ((SupabaseAuthException) error).getStatusCode() == 0;
    }
}
