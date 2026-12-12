package com.neurosync.app.data.supabase;

import java.io.IOException;

import android.util.Log;
import retrofit2.Response;

public final class SupabaseResponseErrors {

    private SupabaseResponseErrors() {}

    public static SupabaseAuthException from(Response<?> response,
                                             String operation) {
        return from(response, operation, false);
    }

    public static SupabaseAuthException from(Response<?> response,
                                             String operation,
                                             boolean logErrorBody) {
        int status = response.code();
        String message = null;
        String code = null;
        String raw = null;
        if (response.errorBody() != null) {
            try {
                raw = response.errorBody().string();
                SupabaseModels.ApiErrorResponse parsed =
                        SupabaseClientProvider.gson().fromJson(
                                raw, SupabaseModels.ApiErrorResponse.class);
                if (parsed != null) {
                    message = parsed.bestMessage();
                    code = parsed.code;
                }
                if ((message == null || message.trim().isEmpty()
                        || "Supabase request failed.".equals(message))
                        && raw != null && !raw.trim().isEmpty()) {
                    message = raw.trim();
                }
            } catch (IOException ignored) {
                message = null;
            }
        }

        if (logErrorBody) {
            Log.e("NeuroSyncSupabase",
                    operation + " failed (HTTP " + status + "). Response body: "
                            + (raw == null ? "<unavailable>" : raw));
        }

        if ("42501".equals(code)) {
            message = "Supabase blocked this " + operation
                    + " due to row-level security. Enable Health Data Processing "
                    + "in Care & Privacy and confirm this account owns the record.";
        } else if ("42P01".equals(code) || "PGRST205".equals(code)) {
            message = "A required Supabase table is missing. Run "
                    + "supabase/schema.sql in the Supabase SQL Editor.";
        } else if ("42703".equals(code) || "PGRST204".equals(code)) {
            message = "The Supabase database schema is out of date. Run the latest "
                    + "supabase/schema.sql in the Supabase SQL Editor.";
        } else {
            StringBuilder details = new StringBuilder("Supabase ")
                    .append(operation)
                    .append(" failed (HTTP ")
                    .append(status);
            if (code != null && !code.trim().isEmpty()) {
                details.append(", ").append(code);
            }
            details.append(").");
            if (message != null && !message.trim().isEmpty()
                    && !"Supabase request failed.".equals(message)) {
                details.append(" ").append(message.trim());
            }
            message = details.toString();
        }

        if (code != null && ("42501".equals(code)
                || "42P01".equals(code) || "PGRST205".equals(code)
                || "42703".equals(code) || "PGRST204".equals(code))) {
            message += " (code " + code + ").";
        }
        return new SupabaseAuthException(message, status);
    }
}
