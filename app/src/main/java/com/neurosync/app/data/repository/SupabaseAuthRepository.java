package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Base64;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public final class SupabaseAuthRepository implements AuthRepository {

    private static final String PASSWORD_REDIRECT_URL =
            "neurosync://reset-password";
    private static final String SIGNUP_REDIRECT_URL =
            "neurosync://email-confirmed";
    private final SupabaseApi.AuthApi authApi;
    private final SupabaseApi.PostgrestApi postgrestApi;
    private final EncryptedSessionStore sessionStore;

    SupabaseAuthRepository(SupabaseApi.AuthApi authApi,
                           SupabaseApi.PostgrestApi postgrestApi,
                           EncryptedSessionStore sessionStore) {
        this.authApi = authApi;
        this.postgrestApi = postgrestApi;
        this.sessionStore = sessionStore;
    }

    @Override
    public void signIn(String email, String password,
                       AuthRepository.Callback<User> callback) {
        authApi.signIn(
                        "password",
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + SupabaseClientProvider.anonKey(),
                        new SupabaseModels.PasswordGrantRequest(email, password)
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.AuthSessionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Response<SupabaseModels.AuthSessionResponse> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        AuthSession session = sessionFromResponse(response.body());
                        if (session == null) {
                            callback.onError(new SupabaseAuthException(
                                    "Supabase returned an incomplete session.", 500));
                            return;
                        }
                        sessionStore.save(session);
                        callback.onSuccess(new User(session.userId, session.email));
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void signUp(String fullName, String email, String password,
                       String role, AuthRepository.Callback<SignUpResult> callback) {
        Map<String, Object> metadata = new HashMap<>();
        metadata.put("full_name", fullName);
        metadata.put("role", role);
        authApi.signUp(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + SupabaseClientProvider.anonKey(),
                SIGNUP_REDIRECT_URL,
                        new SupabaseModels.SignUpRequest(
                                email,
                                password,
                        metadata
                        )
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.AuthSessionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Response<SupabaseModels.AuthSessionResponse> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        SupabaseModels.AuthSessionResponse body = response.body();
                        AuthSession session = sessionFromResponse(body);
                        if (session != null) {
                            sessionStore.save(session);
                            callback.onSuccess(new SignUpResult(
                                    new User(session.userId, session.email), true));
                            return;
                        }
                        if (body.user != null && body.user.id != null) {
                            callback.onSuccess(new SignUpResult(
                                    new User(body.user.id, body.user.email), false));
                            return;
                        }
                        if (body.id != null) {
                            callback.onSuccess(new SignUpResult(
                                    new User(body.id, body.email), false));
                            return;
                        }
                        callback.onError(new SupabaseAuthException(
                                "Supabase did not return a signup user.", 500));
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void resetPassword(String email, AuthRepository.Callback<Void> callback) {
        authApi.recover(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + SupabaseClientProvider.anonKey(),
                        new SupabaseModels.RecoveryRequest(
                                email, PASSWORD_REDIRECT_URL)
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call, Response<Void> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(Call<Void> call, Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void restoreSession(AuthRepository.Callback<User> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onSuccess(null);
            return;
        }
        if (!session.isExpired(System.currentTimeMillis())) {
            callback.onSuccess(new User(session.userId, session.email));
            return;
        }
        refreshSession(session.refreshToken, callback);
    }

    @Override
    public void getProfileRole(AuthRepository.Callback<String> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading your profile.", 401));
            return;
        }
        postgrestApi.getProfile(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "role",
                        "eq." + session.userId
                )
                .enqueue(new retrofit2.Callback<List<SupabaseModels.ProfileResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.ProfileResponse>> call,
                            Response<List<SupabaseModels.ProfileResponse>> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        if (response.body().isEmpty()) {
                            // Automatically repair/create missing public profile row from token session info
                            ensureProfile(new AuthRepository.Callback<Void>() {
                                @Override
                                public void onSuccess(Void result) {
                                    String role = session.role == null ? "patient" : session.role;
                                    callback.onSuccess(role);
                                }

                                @Override
                                public void onError(Exception error) {
                                    callback.onError(new SupabaseAuthException(
                                            "No profile exists for this account.", 404));
                                }
                            });
                            return;
                        }
                        callback.onSuccess(response.body().get(0).role);
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.ProfileResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void ensureProfile(AuthRepository.Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before restoring your profile.", 401));
            return;
        }
        String role = session.role == null ? "patient" : session.role;
        String fullName = session.fullName == null
                ? session.email
                : session.fullName;
        postgrestApi.upsertProfile(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "resolution=merge-duplicates,return=minimal",
                        new SupabaseModels.ProfileRequest(
                                session.userId, fullName, role)
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call,
                                           Response<Void> response) {
                        if (!response.isSuccessful()) {
                            callback.onError(apiError(response));
                            return;
                        }
                        postgrestApi.upsertConsents(
                                        SupabaseClientProvider.anonKey(),
                                        "Bearer " + session.accessToken,
                                        "resolution=merge-duplicates,return=minimal",
                                        new SupabaseModels.ConsentRequest(
                                                session.userId)
                                )
                                .enqueue(new retrofit2.Callback<Void>() {
                                    @Override
                                    public void onResponse(
                                            Call<Void> call,
                                            Response<Void> response) {
                                        if (response.isSuccessful()) {
                                            callback.onSuccess(null);
                                        } else {
                                            callback.onError(apiError(response));
                                        }
                                    }

                                    @Override
                                    public void onFailure(
                                            Call<Void> call,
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
    public void hasPatientProfile(AuthRepository.Callback<Boolean> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading your profile.", 401));
            return;
        }
        postgrestApi.getPatientProfile(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "user_id",
                        "eq." + session.userId
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.PatientProfileResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.PatientProfileResponse>> call,
                            Response<List<SupabaseModels.PatientProfileResponse>> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        callback.onSuccess(!response.body().isEmpty());
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.PatientProfileResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void getAffectedSide(AuthRepository.Callback<String> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading your affected side.", 401));
            return;
        }
        postgrestApi.getPatientProfile(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "affected_side",
                        "eq." + session.userId
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.PatientProfileResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.PatientProfileResponse>> call,
                            Response<List<SupabaseModels.PatientProfileResponse>> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        String affectedSide = response.body().isEmpty()
                                ? null : response.body().get(0).affectedSide;
                        callback.onSuccess(affectedSide);
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.PatientProfileResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void savePatientProfile(String strokeDate, String affectedSide,
                                   String strokeType, String goals,
                                   AuthRepository.Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before saving your patient profile.", 401));
            return;
        }
        postgrestApi.upsertPatientProfile(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "resolution=merge-duplicates",
                        new SupabaseModels.PatientProfileRequest(
                                session.userId,
                                strokeDate,
                                affectedSide,
                                strokeType,
                                goals
                        )
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call, Response<Void> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(Call<Void> call, Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void signOut(AuthRepository.Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onSuccess(null);
            return;
        }
        authApi.logout(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken
                )
                .enqueue(new retrofit2.Callback<Void>() {
                    @Override
                    public void onResponse(Call<Void> call, Response<Void> response) {
                        sessionStore.clear();
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(Call<Void> call, Throwable throwable) {
                        sessionStore.clear();
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void updatePassword(String currentPassword, String newPassword,
                               AuthRepository.Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null || session.email == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before changing your password.", 401));
            return;
        }
        authApi.signIn(
                        "password",
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + SupabaseClientProvider.anonKey(),
                        new SupabaseModels.PasswordGrantRequest(
                                session.email, currentPassword)
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.AuthSessionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Response<SupabaseModels.AuthSessionResponse> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        AuthSession fresh = sessionFromResponse(response.body());
                        if (fresh == null) {
                            callback.onError(new SupabaseAuthException(
                                    "Supabase returned an incomplete session.", 500));
                            return;
                        }
                        sessionStore.save(fresh);
                        updatePasswordWithAccessToken(
                                fresh.accessToken, newPassword, callback);
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void completePasswordRecovery(String accessToken, String refreshToken,
                                         String newPassword,
                                         AuthRepository.Callback<Void> callback) {
        Map<String, Object> claims = parseJwtClaims(accessToken);
        AuthSession session = new AuthSession(
                accessToken,
                refreshToken,
                System.currentTimeMillis() + 3600_000,
                claims == null ? null : stringClaim(claims, "sub"),
                claims == null ? null : stringClaim(claims, "email"),
                claims == null ? null : stringClaim(claims, "role"),
                claims == null ? null : stringClaim(claims, "full_name")
        );
        sessionStore.save(session);
        updatePasswordWithAccessToken(accessToken, newPassword, callback);
    }

    @Override
    public void deleteAccount(String currentPassword,
                              AuthRepository.Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null || session.email == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before deleting your account.", 401));
            return;
        }
        authApi.signIn(
                        "password",
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + SupabaseClientProvider.anonKey(),
                        new SupabaseModels.PasswordGrantRequest(
                                session.email, currentPassword)
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.AuthSessionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Response<SupabaseModels.AuthSessionResponse> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        AuthSession fresh = sessionFromResponse(response.body());
                        if (fresh == null) {
                            callback.onError(new SupabaseAuthException(
                                    "Supabase returned an incomplete session.", 500));
                            return;
                        }
                        sessionStore.save(fresh);
                        SupabaseClientProvider.functionApi().deleteAccount(
                                        SupabaseClientProvider.anonKey(),
                                        "Bearer " + fresh.accessToken
                                )
                                .enqueue(new retrofit2.Callback<Void>() {
                                    @Override
                                    public void onResponse(
                                            Call<Void> call,
                                            Response<Void> response) {
                                        sessionStore.clear();
                                        if (response.isSuccessful()) {
                                            callback.onSuccess(null);
                                        } else {
                                            callback.onError(apiError(response));
                                        }
                                    }

                                    @Override
                                    public void onFailure(
                                            Call<Void> call,
                                            Throwable throwable) {
                                        callback.onError(networkError(throwable));
                                    }
                                });
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public String currentUserId() {
        AuthSession session = sessionStore.load();
        return session == null ? null : session.userId;
    }

    private void refreshSession(String refreshToken,
                                AuthRepository.Callback<User> callback) {
        authApi.refresh(
                        "refresh_token",
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + SupabaseClientProvider.anonKey(),
                        new SupabaseModels.RefreshRequest(refreshToken)
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.AuthSessionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Response<SupabaseModels.AuthSessionResponse> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            sessionStore.clear();
                            callback.onError(apiError(response));
                            return;
                        }
                        AuthSession refreshed = sessionFromResponse(response.body());
                        if (refreshed == null) {
                            sessionStore.clear();
                            callback.onError(new SupabaseAuthException(
                                    "Supabase returned an incomplete session.", 500));
                            return;
                        }
                        sessionStore.save(refreshed);
                        callback.onSuccess(new User(refreshed.userId, refreshed.email));
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Throwable throwable) {
                        sessionStore.clear();
                        callback.onError(networkError(throwable));
                    }
                });
    }

    private void updatePasswordWithAccessToken(String accessToken,
                                               String newPassword,
                                               AuthRepository.Callback<Void> callback) {
        authApi.updatePassword(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + accessToken,
                        new SupabaseModels.PasswordUpdateRequest(newPassword)
                )
                .enqueue(new retrofit2.Callback<SupabaseModels.AuthSessionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Response<SupabaseModels.AuthSessionResponse> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.AuthSessionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    private AuthSession sessionFromResponse(
            SupabaseModels.AuthSessionResponse response) {
        if (response.accessToken == null
                || response.refreshToken == null
                || response.user == null
                || response.user.id == null) {
            return null;
        }
        long expiresInMillis = response.expiresIn * 1000L;
        if (expiresInMillis <= 0) expiresInMillis = 3600_000L;
        return new AuthSession(
                response.accessToken,
                response.refreshToken,
                System.currentTimeMillis() + expiresInMillis,
                response.user.id,
                response.user.email,
                metadataString(response.user.userMetadata, "role"),
                metadataString(response.user.userMetadata, "full_name")
        );
    }

    private Exception apiError(Response<?> response) {
        int status = response.code();
        String message = "Supabase request failed.";
        if (response.errorBody() != null) {
            try {
                String raw = response.errorBody().string();
                SupabaseModels.ApiErrorResponse parsed =
                        SupabaseClientProvider.gson().fromJson(
                                raw, SupabaseModels.ApiErrorResponse.class);
                if (parsed != null) message = parsed.bestMessage();
            } catch (IOException ignored) {
                // Keep the generic message when the error body cannot be read.
            }
        }
        if (status == 429
                && (message.toLowerCase().contains("email")
                || message.toLowerCase().contains("rate")
                || message.toLowerCase().contains("limit"))) {
            message = "Supabase temporarily rate-limited verification email delivery. "
                    + "A confirmation link may not have been sent. Wait before retrying; "
                    + "the project administrator should configure a custom SMTP provider "
                    + "in Supabase Auth settings.";
        }
        return new SupabaseAuthException(message, status);
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }

    private Map<String, Object> parseJwtClaims(String accessToken) {
        if (accessToken == null) return null;
        try {
            String[] parts = accessToken.split("\\.");
            if (parts.length < 2) return null;
            byte[] decoded = Base64.getUrlDecoder().decode(parts[1]);
            return SupabaseClientProvider.gson().fromJson(
                    new String(decoded, java.nio.charset.StandardCharsets.UTF_8),
                    Map.class
            );
        } catch (Exception error) {
            return null;
        }
    }

    private String stringClaim(Map<String, Object> claims, String key) {
        Object value = claims.get(key);
        return value instanceof String ? (String) value : null;
    }

    private String metadataString(Map<String, Object> metadata, String key) {
        if (metadata == null) return null;
        Object value = metadata.get(key);
        return value instanceof String ? (String) value : null;
    }
}
