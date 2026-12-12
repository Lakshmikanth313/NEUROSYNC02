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
import com.neurosync.app.data.offline.OfflineQueue;

import java.util.List;

import android.util.Log;
import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseExerciseSessionRepository
        implements ExerciseSessionRepository {

    private static final String TAG = "NeuroSyncCameraSave";
    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;
    private final OfflineQueue offlineQueue;

    SupabaseExerciseSessionRepository(SupabaseApi.PostgrestApi api,
                                      EncryptedSessionStore sessionStore,
                                      OfflineQueue offlineQueue) {
        this.api = api;
        this.sessionStore = sessionStore;
        this.offlineQueue = offlineQueue;
    }

    @Override
    public void insert(SupabaseModels.ExerciseSessionRequest request,
                       Callback<SaveResult> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before saving an exercise.", 401));
            return;
        }
        api.insertExerciseSession(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "return=minimal",
                        request
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call, Response<Void> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(new SaveResult(false));
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(Call<Void> call, Throwable throwable) {
                        Exception error = networkError(throwable);
                        if (isNetworkError(error)) {
                            offlineQueue.enqueueExerciseSession(request);
                            callback.onSuccess(new SaveResult(true));
                        } else {
                            callback.onError(error);
                        }
                    }
                });
    }

    @Override
    public void saveCameraSession(
            SupabaseModels.CameraSessionRpcRequest request,
            boolean queueOnNetworkFailure,
            Callback<SaveResult> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before saving an exercise.", 401));
            return;
        }
        api.saveCameraSession(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        request)
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.RpcCameraSessionResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.RpcCameraSessionResponse>>
                                    call,
                            Response<List<SupabaseModels.RpcCameraSessionResponse>>
                                    response) {
                        if (response.isSuccessful()
                                && response.body() != null
                                && !response.body().isEmpty()
                                && response.body().get(0).sessionId != null
                                && response.body().get(0).measurementId != null) {
                            callback.onSuccess(new SaveResult(false));
                        } else if (!response.isSuccessful()) {
                            callback.onError(SupabaseResponseErrors.from(
                                    response, "camera-session save", true));
                        } else {
                            callback.onError(new SupabaseAuthException(
                                    "Supabase returned no camera-session and ROM IDs.",
                                    response.code()));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.RpcCameraSessionResponse>>
                                    call,
                            Throwable error) {
                        Exception networkError = networkError(error);
                        Log.e(TAG, "Camera-session RPC request failed.",
                                networkError);
                        if (queueOnNetworkFailure
                                && isNetworkError(networkError)) {
                            offlineQueue.enqueueCameraSession(request);
                            callback.onSuccess(new SaveResult(true));
                        } else {
                            callback.onError(networkError);
                        }
                    }
                });
    }

    @Override
    public void getLast60(
            String patientId,
            Callback<List<SupabaseModels.ExerciseSessionResponse>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading exercise sessions.", 401));
            return;
        }
        api.getExerciseSessions(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + patientId,
                        "completed_at.desc",
                        60
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.ExerciseSessionResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.ExerciseSessionResponse>> call,
                            Response<List<SupabaseModels.ExerciseSessionResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.ExerciseSessionResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public RealtimeSubscription subscribe(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to exercise sessions.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "exercise_sessions",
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
                }
        );
    }

    private Exception apiError(Response<?> response) {
        return SupabaseResponseErrors.from(response, "data save/read");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }

    private boolean isNetworkError(Exception error) {
        return error instanceof SupabaseAuthException
                && ((SupabaseAuthException) error).getStatusCode() == 0;
    }
}
