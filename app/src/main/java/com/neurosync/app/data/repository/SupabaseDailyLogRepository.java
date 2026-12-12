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

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseDailyLogRepository implements DailyLogRepository {

    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;
    private final OfflineQueue offlineQueue;

    SupabaseDailyLogRepository(SupabaseApi.PostgrestApi api,
                               EncryptedSessionStore sessionStore,
                               OfflineQueue offlineQueue) {
        this.api = api;
        this.sessionStore = sessionStore;
        this.offlineQueue = offlineQueue;
    }

    @Override
    public void save(SupabaseModels.DailyLogRequest request,
                     Callback<SaveResult> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before saving a daily log.", 401));
            return;
        }
        api.upsertDailyLog(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "resolution=merge-duplicates,return=minimal",
                        "patient_id,log_date",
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
                            offlineQueue.enqueueDailyLog(request);
                            callback.onSuccess(new SaveResult(true));
                        } else {
                            callback.onError(error);
                        }
                    }
                });
    }

    @Override
    public void getLast30(
            Callback<List<SupabaseModels.DailyLogResponse>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading daily logs.", 401));
            return;
        }
        api.getDailyLogs(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + session.userId,
                        "log_date.desc",
                        30
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.DailyLogResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.DailyLogResponse>> call,
                            Response<List<SupabaseModels.DailyLogResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.DailyLogResponse>> call,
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
                    "Sign in again before subscribing to daily logs.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "daily_logs",
                patientId,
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
