package com.neurosync.app.ui.auth;

import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.utils.ValidationUtils;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public class PasswordResetActivity extends BaseNeuroSyncActivity {

    private TextInputLayout tilPassword, tilConfirmPassword;
    private TextInputEditText etPassword, etConfirmPassword;
    private TextView tvErrorBanner;
    private MaterialButton btnUpdatePassword;
    private LinearProgressIndicator progressBar;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_password_reset);

        tilPassword = findViewById(R.id.tilResetPassword);
        tilConfirmPassword = findViewById(R.id.tilResetConfirmPassword);
        etPassword = findViewById(R.id.etResetPassword);
        etConfirmPassword = findViewById(R.id.etResetConfirmPassword);
        tvErrorBanner = findViewById(R.id.tvResetErrorBanner);
        btnUpdatePassword = findViewById(R.id.btnUpdatePassword);
        progressBar = findViewById(R.id.progressResetPassword);

        btnUpdatePassword.setOnClickListener(v -> updatePassword());
    }

    private void updatePassword() {
        String password = etPassword.getText() != null
                ? etPassword.getText().toString() : "";
        String confirm = etConfirmPassword.getText() != null
                ? etConfirmPassword.getText().toString() : "";
        String passwordError = ValidationUtils.validatePassword(password);
        String confirmError = ValidationUtils.validateConfirmPassword(password, confirm);
        tilPassword.setError(passwordError);
        tilConfirmPassword.setError(confirmError);
        tvErrorBanner.setVisibility(View.GONE);
        if (passwordError != null || confirmError != null) return;

        Uri data = getIntent().getData();
        Map<String, String> params = parseParams(data);
        String accessToken = params.get("access_token");
        String refreshToken = params.get("refresh_token");
        if (accessToken == null || refreshToken == null) {
            tvErrorBanner.setText(
                    "This password reset link is invalid or expired. Request a new link.");
            tvErrorBanner.setVisibility(View.VISIBLE);
            return;
        }

        setLoading(true);
        RepositoryProvider.auth().completePasswordRecovery(
                accessToken,
                refreshToken,
                password,
                new AuthRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        setLoading(false);
                        Toast.makeText(PasswordResetActivity.this,
                                "Password updated. Sign in with your new password.",
                                Toast.LENGTH_LONG).show();
                        finish();
                    }

                    @Override
                    public void onError(Exception error) {
                        setLoading(false);
                        tvErrorBanner.setText(
                                ValidationUtils.friendlyAuthError(error));
                        tvErrorBanner.setVisibility(View.VISIBLE);
                    }
                }
        );
    }

    private Map<String, String> parseParams(Uri uri) {
        Map<String, String> params = new HashMap<>();
        if (uri == null) return params;
        String fragment = uri.getFragment();
        if (fragment == null || fragment.trim().isEmpty()) {
            fragment = uri.getEncodedQuery();
        }
        if (fragment == null || fragment.trim().isEmpty()) {
            fragment = uri.getEncodedFragment();
        }
        if (fragment == null) return params;
        for (String pair : fragment.split("&")) {
            String[] parts = pair.split("=", 2);
            if (parts.length != 2) continue;
            try {
                params.put(
                        URLDecoder.decode(parts[0], StandardCharsets.UTF_8.name()),
                        URLDecoder.decode(parts[1], StandardCharsets.UTF_8.name())
                );
            } catch (Exception ignored) {
                // Ignore malformed parameter values.
            }
        }
        return params;
    }

    private void setLoading(boolean loading) {
        btnUpdatePassword.setEnabled(!loading);
        btnUpdatePassword.setText(loading ? "Updating..." : "Update Password");
        progressBar.setVisibility(loading ? View.VISIBLE : View.GONE);
    }
}
