package com.neurosync.app.data.supabase;

public class SupabaseAuthException extends Exception {

    private final int statusCode;

    public SupabaseAuthException(String message, int statusCode) {
        super(message);
        this.statusCode = statusCode;
    }

    public SupabaseAuthException(String message, int statusCode, Throwable cause) {
        super(message, cause);
        this.statusCode = statusCode;
    }

    public int getStatusCode() {
        return statusCode;
    }
}
