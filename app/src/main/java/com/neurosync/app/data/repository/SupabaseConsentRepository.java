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

public final class SupabaseConsentRepository implements ConsentRepository {

    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;

    SupabaseConsentRepository(SupabaseApi.PostgrestApi api,
                              EncryptedSessionStore sessionStore) {
        this.api = api;
        this.sessionStore = sessionStore;
    }

    @Override
    public void get(Callback<SupabaseModels.ConsentResponse> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading consent settings.", 401));
            return;
        }
        api.getConsents(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "*",
                        "eq." + session.userId
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.ConsentResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.ConsentResponse>> call,
                            Response<List<SupabaseModels.ConsentResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body().isEmpty()
                                    ? null : response.body().get(0));
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.ConsentResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void update(String key, boolean value,
                       Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before updating consent.", 401));
            return;
        }
        Map<String, Object> request = new HashMap<>();
        request.put(key, value);
        api.updateConsents(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "return=minimal",
                        "eq." + session.userId,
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
            Callback<SupabaseModels.ConsentResponse> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to consent.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "consents",
                "user_id",
                session.userId,
                new RealtimeSubscription.Callback() {
                    @Override
                    public void onChange(RealtimeChange change) {
                        if (change.record == null) return;
                        SupabaseModels.ConsentResponse response =
                                SupabaseClientProvider.gson().fromJson(
                                        SupabaseClientProvider.gson().toJson(
                                                change.record),
                                        SupabaseModels.ConsentResponse.class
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
        return SupabaseResponseErrors.from(response, "privacy-setting update");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }
}
