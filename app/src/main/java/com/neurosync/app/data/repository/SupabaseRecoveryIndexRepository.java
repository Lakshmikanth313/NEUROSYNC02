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

import java.util.List;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseRecoveryIndexRepository
        implements RecoveryIndexRepository {

    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;

    SupabaseRecoveryIndexRepository(SupabaseApi.PostgrestApi api,
                                    EncryptedSessionStore sessionStore) {
        this.api = api;
        this.sessionStore = sessionStore;
    }

    @Override
    public void getCurrent(
            String patientId,
            Callback<SupabaseModels.RecoveryIndexResponse> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading Recovery Index.", 401));
            return;
        }
        api.getRecoveryIndex(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + patientId
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.RecoveryIndexResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.RecoveryIndexResponse>> call,
                            Response<List<SupabaseModels.RecoveryIndexResponse>> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        callback.onSuccess(response.body().isEmpty()
                                ? null : response.body().get(0));
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.RecoveryIndexResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void getHistory(
            String patientId,
            Callback<List<SupabaseModels.RecoveryHistoryResponse>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading Recovery Index history.", 401));
            return;
        }
        api.getRecoveryHistory(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + patientId,
                        "created_at.asc",
                        10
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.RecoveryHistoryResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.RecoveryHistoryResponse>> call,
                            Response<List<SupabaseModels.RecoveryHistoryResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.RecoveryHistoryResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public RealtimeSubscription subscribeCurrent(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        return subscribeTable(
                "recovery_index", patientId, changeCallback, errorCallback);
    }

    @Override
    public RealtimeSubscription subscribeHistory(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        return subscribeTable(
                "recovery_index_history", patientId, changeCallback, errorCallback);
    }

    private RealtimeSubscription subscribeTable(
            String table,
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to Recovery Index.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                table,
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
        return SupabaseResponseErrors.from(response, "recovery-data request");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }
}
