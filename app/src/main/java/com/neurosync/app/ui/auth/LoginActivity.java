package com.neurosync.app.ui.auth;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.ui.care.CaregiverMainActivity;
import com.neurosync.app.ui.care.TherapistMainActivity;
import com.neurosync.app.ui.patient.PatientMainActivity;
import com.neurosync.app.utils.ValidationUtils;

public class LoginActivity extends BaseNeuroSyncActivity {

    private TextInputLayout tilEmail, tilPassword;
    private TextInputEditText etEmail, etPassword;
    private TextView tvErrorBanner;
    private MaterialButton btnLogin;
    private LinearProgressIndicator progressBar;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_login);

        tilEmail = findViewById(R.id.tilEmail);
        tilPassword = findViewById(R.id.tilPassword);
        etEmail = findViewById(R.id.etEmail);
        etPassword = findViewById(R.id.etPassword);
        tvErrorBanner = findViewById(R.id.tvErrorBanner);
        btnLogin = findViewById(R.id.btnLogin);
        progressBar = findViewById(R.id.progressBar);

        btnLogin.setOnClickListener(v -> attemptLogin());
        findViewById(R.id.btnForgotPassword).setOnClickListener(v -> showForgotPasswordDialog());
        findViewById(R.id.btnGoSignup).setOnClickListener(v ->
                startActivity(new Intent(this, SignupActivity.class)));
    }

    private void attemptLogin() {
        String email = etEmail.getText() != null ? etEmail.getText().toString().trim() : "";
        String password = etPassword.getText() != null ? etPassword.getText().toString() : "";

        String emailErr = ValidationUtils.validateEmail(email);
        tilEmail.setError(emailErr);
        tilPassword.setError(password.isEmpty() ? "Password is required." : null);
        tvErrorBanner.setVisibility(View.GONE);

        if (emailErr != null || password.isEmpty()) return;

        setLoading(true);
        RepositoryProvider.auth().signIn(
                email,
                password,
                new AuthRepository.Callback<AuthRepository.User>() {
                    @Override
                    public void onSuccess(AuthRepository.User user) {
                        routeByRole(user.id);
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

    private void routeByRole(String uid) {
        RepositoryProvider.auth().getProfileRole(
                new AuthRepository.Callback<String>() {
                    @Override
                    public void onSuccess(String role) {
                        if ("therapist".equals(role)) {
                            setLoading(false);
                            startActivity(new Intent(
                                    LoginActivity.this, TherapistMainActivity.class));
                            finish();
                        } else if ("caregiver".equals(role)) {
                            setLoading(false);
                            startActivity(new Intent(
                                    LoginActivity.this, CaregiverMainActivity.class));
                            finish();
                        } else {
                            checkPatientOnboarding();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        setLoading(false);
                        tvErrorBanner.setText("Failed to load user role: " + error.getLocalizedMessage());
                        tvErrorBanner.setVisibility(View.VISIBLE);
                    }
                }
        );
    }

    private void checkPatientOnboarding() {
        RepositoryProvider.auth().hasPatientProfile(
                new AuthRepository.Callback<Boolean>() {
                    @Override
                    public void onSuccess(Boolean hasProfile) {
                        setLoading(false);
                        startActivity(new Intent(
                                LoginActivity.this,
                                hasProfile ? PatientMainActivity.class
                                        : OnboardingActivity.class));
                        finish();
                    }

                    @Override
                    public void onError(Exception error) {
                        setLoading(false);
                        tvErrorBanner.setText(
                                "Failed to load patient profile: "
                                        + error.getLocalizedMessage());
                        tvErrorBanner.setVisibility(View.VISIBLE);
                    }
                }
        );
    }

    private void showForgotPasswordDialog() {
        EditText input = new EditText(this);
        input.setHint("Enter your registered email");
        input.setPadding(48, 32, 48, 32);

        new AlertDialog.Builder(this)
                .setTitle("Reset Password")
                .setMessage("We will send a password reset link to your email.")
                .setView(input)
                .setPositiveButton("Send Link", (dialog, which) -> {
                    String email = input.getText().toString().trim();
                    String err = ValidationUtils.validateEmail(email);
                    if (err != null) {
                        Toast.makeText(this, err, Toast.LENGTH_LONG).show();
                        return;
                    }
                    RepositoryProvider.auth().resetPassword(
                            email,
                            new AuthRepository.Callback<Void>() {
                                @Override
                                public void onSuccess(Void result) {
                                    Toast.makeText(
                                            LoginActivity.this,
                                            "Password reset request accepted. Check inbox and spam for " + email,
                                            Toast.LENGTH_LONG).show();
                                }

                                @Override
                                public void onError(Exception error) {
                                    Toast.makeText(
                                            LoginActivity.this,
                                            ValidationUtils.friendlyAuthError(error),
                                            Toast.LENGTH_LONG).show();
                                }
                            }
                    );
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void setLoading(boolean loading) {
        btnLogin.setEnabled(!loading);
        btnLogin.setText(loading ? "Signing in..." : "Log In");
        progressBar.setVisibility(loading ? View.VISIBLE : View.GONE);
    }
}
