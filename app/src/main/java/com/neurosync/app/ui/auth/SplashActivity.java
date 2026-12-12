package com.neurosync.app.ui.auth;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.widget.Toast;

import androidx.core.splashscreen.SplashScreen;

import com.neurosync.app.R;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.ui.care.CaregiverMainActivity;
import com.neurosync.app.ui.care.TherapistMainActivity;
import com.neurosync.app.ui.patient.PatientMainActivity;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.RepositoryProvider;

public class SplashActivity extends BaseNeuroSyncActivity {

    public static final String PREFS_NAME = "neurosync_prefs";
    public static final String KEY_CONSENT_ACCEPTED = "consent_accepted";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_splash);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_CONSENT_ACCEPTED, false)) {
            startActivity(new Intent(this, ConsentActivity.class));
            finish();
            return;
        }

        RepositoryProvider.auth().restoreSession(
                new AuthRepository.Callback<AuthRepository.User>() {
                    @Override
                    public void onSuccess(AuthRepository.User user) {
                        if (user == null) {
                            startActivity(new Intent(
                                    SplashActivity.this, LoginActivity.class));
                            finish();
                            return;
                        }
                        routeAuthenticatedUser(user.id);
                    }

                    @Override
                    public void onError(Exception error) {
                        Toast.makeText(
                                SplashActivity.this,
                                "Could not restore your session. Sign in again.",
                                Toast.LENGTH_LONG).show();
                        startActivity(new Intent(
                                SplashActivity.this, LoginActivity.class));
                        finish();
                    }
                }
        );
    }

    private void routeAuthenticatedUser(String uid) {
        RepositoryProvider.auth().getProfileRole(
                new AuthRepository.Callback<String>() {
                    @Override
                    public void onSuccess(String role) {
                        if ("therapist".equals(role)) {
                            startActivity(new Intent(
                                    SplashActivity.this, TherapistMainActivity.class));
                            finish();
                        } else if ("caregiver".equals(role)) {
                            startActivity(new Intent(
                                    SplashActivity.this, CaregiverMainActivity.class));
                            finish();
                        } else {
                            checkPatientOnboarding();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        Toast.makeText(
                                SplashActivity.this,
                                "Could not load profile. Check connection.",
                                Toast.LENGTH_LONG).show();
                        startActivity(new Intent(
                                SplashActivity.this, LoginActivity.class));
                        finish();
                    }
                }
        );
    }

    private void checkPatientOnboarding() {
        RepositoryProvider.auth().hasPatientProfile(
                new AuthRepository.Callback<Boolean>() {
                    @Override
                    public void onSuccess(Boolean hasProfile) {
                        startActivity(new Intent(
                                SplashActivity.this,
                                hasProfile ? PatientMainActivity.class
                                        : OnboardingActivity.class));
                        finish();
                    }

                    @Override
                    public void onError(Exception error) {
                        startActivity(new Intent(
                                SplashActivity.this, PatientMainActivity.class));
                        finish();
                    }
                }
        );
    }
}
