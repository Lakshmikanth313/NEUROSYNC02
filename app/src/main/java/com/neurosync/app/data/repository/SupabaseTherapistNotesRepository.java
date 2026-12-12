package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseTherapistNotesRepository
        implements TherapistNotesRepository {

    private final SupabaseApi.PostgrestApi api;
    private final EncryptedSessionStore sessionStore;

    SupabaseTherapistNotesRepository(SupabaseApi.PostgrestApi api,
                                     EncryptedSessionStore sessionStore) {
        this.api = api;
        this.sessionStore = sessionStore;
    }

    @Override
    public void insert(String patientId, String note,
                       Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before adding a note.", 401));
            return;
        }
        api.insertTherapistNote(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "return=minimal",
                        new SupabaseModels.TherapistNoteRequest(
                                patientId, session.userId, note)
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call,
                                           Response<Void> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(new SupabaseAuthException(
                                    "Could not save therapist note.",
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
