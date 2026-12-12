package com.neurosync.app.data.supabase;

public final class AuthSession {

    public String accessToken;
    public String refreshToken;
    public long expiresAtMillis;
    public String userId;
    public String email;
    public String role;
    public String fullName;

    public AuthSession() {}

    public AuthSession(String accessToken, String refreshToken,
                       long expiresAtMillis, String userId, String email,
                       String role, String fullName) {
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.expiresAtMillis = expiresAtMillis;
        this.userId = userId;
        this.email = email;
        this.role = role;
        this.fullName = fullName;
    }

    public boolean isExpired(long nowMillis) {
        return accessToken == null
                || accessToken.trim().isEmpty()
                || expiresAtMillis <= nowMillis + 60_000;
    }
}
