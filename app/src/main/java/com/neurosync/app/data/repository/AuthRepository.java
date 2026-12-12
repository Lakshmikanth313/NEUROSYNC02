package com.neurosync.app.data.repository;

public interface AuthRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    final class User {
        public final String id;
        public final String email;

        public User(String id, String email) {
            this.id = id;
            this.email = email;
        }
    }

    final class SignUpResult {
        public final User user;
        public final boolean sessionCreated;

        public SignUpResult(User user, boolean sessionCreated) {
            this.user = user;
            this.sessionCreated = sessionCreated;
        }
    }

    void signIn(String email, String password, Callback<User> callback);

    void signUp(String fullName, String email, String password,
                String role, Callback<SignUpResult> callback);

    void resetPassword(String email, Callback<Void> callback);

    void restoreSession(Callback<User> callback);

    void getProfileRole(Callback<String> callback);

    void ensureProfile(Callback<Void> callback);

    void hasPatientProfile(Callback<Boolean> callback);

    void getAffectedSide(Callback<String> callback);

    void savePatientProfile(String strokeDate, String affectedSide,
                            String strokeType, String goals,
                            Callback<Void> callback);

    void signOut(Callback<Void> callback);

    void updatePassword(String currentPassword, String newPassword,
                        Callback<Void> callback);

    void completePasswordRecovery(String accessToken, String refreshToken,
                                  String newPassword, Callback<Void> callback);

    void deleteAccount(String currentPassword, Callback<Void> callback);

    String currentUserId();
}
