package com.neurosync.app.data.supabase;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

import java.io.IOException;
import java.security.GeneralSecurityException;

public final class EncryptedSessionStore {

    private static final String PREFS_NAME = "neurosync_supabase_session";
    private static final String KEY_SESSION = "auth_session";
    private final SharedPreferences preferences;

    public EncryptedSessionStore(Context context) {
        try {
            MasterKey masterKey = new MasterKey.Builder(context)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build();
            preferences = EncryptedSharedPreferences.create(
                    context,
                    PREFS_NAME,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            );
        } catch (IOException | GeneralSecurityException error) {
            throw new IllegalStateException(
                    "Could not initialize encrypted Supabase session storage.", error);
        }
    }

    public AuthSession load() {
        String json = preferences.getString(KEY_SESSION, null);
        if (json == null || json.trim().isEmpty()) return null;
        try {
            return SupabaseClientProvider.gson().fromJson(json, AuthSession.class);
        } catch (Exception error) {
            clear();
            return null;
        }
    }

    public void save(AuthSession session) {
        preferences.edit()
                .putString(KEY_SESSION, SupabaseClientProvider.gson().toJson(session))
                .apply();
    }

    public void clear() {
        preferences.edit().remove(KEY_SESSION).apply();
    }
}
