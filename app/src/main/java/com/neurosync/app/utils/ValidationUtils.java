package com.neurosync.app.utils;

import android.util.Patterns;

import com.neurosync.app.data.supabase.SupabaseAuthException;

import java.util.regex.Pattern;

public final class ValidationUtils {

    private static final Pattern PASSWORD_PATTERN = Pattern.compile(
            "^(?=.*[A-Z])(?=.*\\d)(?=.*[@#$%^&+=!._\\-*?]).{8,}$"
    );

    private ValidationUtils() {}

    public static String validateName(String name) {
        if (name == null || name.trim().length() < 2) {
            return "Please enter your full name (at least 2 characters).";
        }
        return null;
    }

    public static String validateEmail(String email) {
        if (email == null || email.trim().isEmpty()) {
            return "Email is required.";
        }
        if (!Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
            return "Enter a valid email address.";
        }
        return null;
    }

    public static String validatePassword(String password) {
        if (password == null || password.isEmpty()) {
            return "Password is required.";
        }
        if (!PASSWORD_PATTERN.matcher(password).matches()) {
            return "Use 8+ chars with 1 uppercase, 1 number, and 1 special character.";
        }
        return null;
    }

    public static String validateConfirmPassword(String password, String confirm) {
        if (confirm == null || !confirm.equals(password)) {
            return "Passwords do not match.";
        }
        return null;
    }

    public static String friendlyAuthError(Exception e) {
        if (e == null) return "Authentication failed. Please try again.";
        String message = e.getLocalizedMessage();
        String lower = message == null ? "" : message.toLowerCase();
        if (lower.contains("already registered")
                || lower.contains("already exists")
                || lower.contains("user already registered")) {
            return "This email is already registered. Try logging in instead.";
        }
        if (lower.contains("invalid login credentials")
                || lower.contains("invalid credentials")
                || lower.contains("invalid email or password")) {
            return "Incorrect email or password. Please check and try again.";
        }
        if (lower.contains("user not found")
                || lower.contains("no account")) {
            return "No account found with this email.";
        }
        if (e instanceof SupabaseAuthException
                && ((SupabaseAuthException) e).getStatusCode() == 0) {
            return "No internet connection. Please check your network and retry.";
        }
        if (lower.contains("too many")
                || lower.contains("rate limit")
                || lower.contains("email rate limit")) {
            if (lower.contains("email")
                    || lower.contains("signup")
                    || lower.contains("confirmation")) {
                return "Verification email delivery is temporarily rate-limited, so a link may not have been sent. Wait before retrying. The app administrator should configure custom SMTP in Supabase Auth settings.";
            }
            return "Too many attempts. Please wait a few minutes before trying again.";
        }
        if (lower.contains("error sending recovery email")
                || lower.contains("smtp")
                || lower.contains("mail provider")) {
            return "Password reset email could not be sent. Supabase SMTP is not configured or its credentials are invalid.";
        }
        return (message != null && !message.isEmpty())
                ? message
                : "Authentication error. Please try again.";
    }
}
