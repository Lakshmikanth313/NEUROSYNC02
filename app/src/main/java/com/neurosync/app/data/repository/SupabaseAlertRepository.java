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

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseAlertRepository implements AlertRepository {

    private final SupabaseApi.PostgrestApi postgrestApi;
    private final SupabaseApi.FunctionApi functionApi;
    private final EncryptedSessionStore sessionStore;

    SupabaseAlertRepository(SupabaseApi.PostgrestApi postgrestApi,
                            SupabaseApi.FunctionApi functionApi,
                            EncryptedSessionStore sessionStore) {
        this.postgrestApi = postgrestApi;
        this.functionApi = functionApi;
        this.sessionStore = sessionStore;
    }

    @Override
    public void getAlerts(Callback<List<SupabaseModels.AlertResponse>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading alerts.", 401));
            return;
        }
        postgrestApi.getAlerts(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + session.userId,
                        "created_at.desc"
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.AlertResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.AlertResponse>> call,
                            Response<List<SupabaseModels.AlertResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.AlertResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void acknowledge(String alertId, Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before acknowledging an alert.", 401));
            return;
        }
        Map<String, Object> request = new HashMap<>();
        request.put("alert_id", alertId);
        functionApi.acknowledgeAlert(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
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
    public RealtimeSubscription subscribe(
            Callback<SupabaseModels.AlertResponse> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to alerts.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "alerts",
                "patient_id",
                session.userId,
                new RealtimeSubscription.Callback() {
                    @Override
                    public void onChange(RealtimeChange change) {
                        if (change.record == null) return;
                        SupabaseModels.AlertResponse response =
                                SupabaseClientProvider.gson().fromJson(
                                        SupabaseClientProvider.gson().toJson(
                                                change.record),
                                        SupabaseModels.AlertResponse.class
                                );
                        changeCallback.onSuccess(response);
                    }

                    @Override
                    public void onError(Exception error) {
                        errorCallback.onError(error);
                    }
                }
        );
    }

    private Exception apiError(Response<?> response) {
        return SupabaseResponseErrors.from(response, "alert request");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }
}
