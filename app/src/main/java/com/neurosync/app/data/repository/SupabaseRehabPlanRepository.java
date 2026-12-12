package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseRehabPlanRepository
        implements RehabPlanRepository {

    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;

    SupabaseRehabPlanRepository(SupabaseApi.PostgrestApi api,
                                EncryptedSessionStore sessionStore) {
        this.api = api;
        this.sessionStore = sessionStore;
    }

    @Override
    public void insert(String patientId, String title, int reps,
                       String notes, int prescribedSessionsPerWeek,
                       Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before assigning a plan.", 401));
            return;
        }
        api.insertRehabPlan(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "return=minimal",
                        new SupabaseModels.RehabPlanRequest(
                                patientId,
                                title,
                                "motor",
                                3,
                                reps,
                                300,
                                notes,
                                prescribedSessionsPerWeek,
                                session.userId
                        )
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call,
                                           Response<Void> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(new SupabaseAuthException(
                                    "Could not save rehab plan.",
                                    response.code()));
                        }
                    }

                    @Override
                    public void onFailure(Call<Void> call,
                                          Throwable throwable) {
                        callback.onError(new SupabaseAuthException(
                                "Could not reach Supabase.",
                                0,
                                throwable));
                    }
                });
    }
}
