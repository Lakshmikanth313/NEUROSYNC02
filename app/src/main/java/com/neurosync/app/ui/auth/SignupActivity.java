package com.neurosync.app.ui.auth;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;


import com.google.android.material.button.MaterialButton;
import com.google.android.material.button.MaterialButtonToggleGroup;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.ui.care.CaregiverMainActivity;
import com.neurosync.app.ui.care.TherapistMainActivity;
import com.neurosync.app.utils.ValidationUtils;


public class SignupActivity extends BaseNeuroSyncActivity {

    private TextInputLayout tilName, tilEmail, tilPassword, tilConfirmPassword;
    private TextInputEditText etName, etEmail, etPassword, etConfirmPassword;
    private MaterialButtonToggleGroup toggleRole;
    private MaterialButton btnSignup;
    private LinearProgressIndicator progressBar;
    private TextView tvErrorBanner;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_signup);

        tilName = findViewById(R.id.tilName);
        tilEmail = findViewById(R.id.tilEmail);
        tilPassword = findViewById(R.id.tilPassword);
        tilConfirmPassword = findViewById(R.id.tilConfirmPassword);
        etName = findViewById(R.id.etName);
        etEmail = findViewById(R.id.etEmail);
        etPassword = findViewById(R.id.etPassword);
        etConfirmPassword = findViewById(R.id.etConfirmPassword);
        toggleRole = findViewById(R.id.toggleRole);
        btnSignup = findViewById(R.id.btnSignup);
        progressBar = findViewById(R.id.progressBar);
        tvErrorBanner = findViewById(R.id.tvErrorBanner);

        btnSignup.setOnClickListener(v -> attemptSignup());
        findViewById(R.id.btnBackToLogin).setOnClickListener(v -> finish());
    }

    private String getSelectedRole() {
        int checkedId = toggleRole.getCheckedButtonId();
        if (checkedId == R.id.btnRoleTherapist) return "therapist";
        if (checkedId == R.id.btnRoleCaregiver) return "caregiver";
        return "patient";
    }

    private void attemptSignup() {
        String name = etName.getText() != null ? etName.getText().toString().trim() : "";
        String email = etEmail.getText() != null ? etEmail.getText().toString().trim() : "";
        String password = etPassword.getText() != null ? etPassword.getText().toString() : "";
        String confirm = etConfirmPassword.getText() != null ? etConfirmPassword.getText().toString() : "";

        String nameErr = ValidationUtils.validateName(name);
        String emailErr = ValidationUtils.validateEmail(email);
        String passErr = ValidationUtils.validatePassword(password);
        String confirmErr = ValidationUtils.validateConfirmPassword(password, confirm);

        tilName.setError(nameErr);
        tilEmail.setError(emailErr);
        tilPassword.setError(passErr);
        tilConfirmPassword.setError(confirmErr);
        tvErrorBanner.setVisibility(View.GONE);

        if (nameErr != null || emailErr != null || passErr != null || confirmErr != null) {
            return;
        }

        String role = getSelectedRole();
        setLoading(true);

        RepositoryProvider.auth().signUp(
                name,
                email,
                password,
                role,
                new AuthRepository.Callback<AuthRepository.SignUpResult>() {
                    @Override
                    public void onSuccess(AuthRepository.SignUpResult result) {
                        setLoading(false);
                        if (!result.sessionCreated) {
                            tvErrorBanner.setText(
                                    "Account created. Check your email for a confirmation link before logging in. If it does not arrive, email delivery may be rate-limited; wait before trying again.");
                            tvErrorBanner.setVisibility(View.VISIBLE);
                            return;
                        }
                        if ("therapist".equals(role)) {
                            startActivity(new Intent(
                                    SignupActivity.this, TherapistMainActivity.class));
                        } else if ("caregiver".equals(role)) {
                            startActivity(new Intent(
                                    SignupActivity.this, CaregiverMainActivity.class));
                        } else {
                            startActivity(new Intent(
                                    SignupActivity.this, OnboardingActivity.class));
                        }
                        finishAffinity();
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

    private void setLoading(boolean loading) {
        btnSignup.setEnabled(!loading);
        btnSignup.setText(loading ? "Creating account..." : "Create Account");
        progressBar.setVisibility(loading ? View.VISIBLE : View.GONE);
    }
}
