package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.data.supabase.SupabaseResponseErrors;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseExportRepository implements ExportRepository {

    private final SupabaseApi.FunctionApi functionApi;
    private final EncryptedSessionStore sessionStore;

    SupabaseExportRepository(SupabaseApi.FunctionApi functionApi,
                             EncryptedSessionStore sessionStore) {
        this.functionApi = functionApi;
        this.sessionStore = sessionStore;
    }

    @Override
    public void exportData(Callback<SupabaseModels.ExportResponse> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before exporting data.", 401));
            return;
        }
        functionApi.exportData(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.ExportResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.ExportResponse> call,
                            Response<SupabaseModels.ExportResponse> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.ExportResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    private Exception apiError(Response<?> response) {
        return SupabaseResponseErrors.from(response, "export request");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }
}
