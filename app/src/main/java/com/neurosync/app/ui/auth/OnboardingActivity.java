package com.neurosync.app.ui.auth;

import android.app.DatePickerDialog;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Spinner;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.google.android.material.textfield.TextInputEditText;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.ui.patient.PatientMainActivity;

import java.util.Calendar;
import java.util.Locale;

public class OnboardingActivity extends BaseNeuroSyncActivity {

    private static final String TAG = "NeuroSyncOnboarding";
    private TextInputEditText etStrokeDate, etGoals;
    private Spinner spAffectedSide, spStrokeType;
    private MaterialButton btnSaveOnboarding;
    private LinearProgressIndicator progressBar;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_onboarding);

        etStrokeDate = findViewById(R.id.etStrokeDate);
        etGoals = findViewById(R.id.etGoals);
        spAffectedSide = findViewById(R.id.spAffectedSide);
        spStrokeType = findViewById(R.id.spStrokeType);
        btnSaveOnboarding = findViewById(R.id.btnSaveOnboarding);
        progressBar = findViewById(R.id.progressOnboarding);

        setupSpinner(spAffectedSide,
                new String[]{"Left", "Right", "Bilateral", "Unsure"});
        setupSpinner(spStrokeType,
                new String[]{"Ischemic", "Hemorrhagic", "TIA", "Unsure"});

        etStrokeDate.setOnClickListener(v -> showDatePicker());
        btnSaveOnboarding.setOnClickListener(v -> saveProfile());
    }

    private void setupSpinner(Spinner spinner, String[] items) {
        ArrayAdapter<String> adapter = new ArrayAdapter<>(
                this, android.R.layout.simple_spinner_dropdown_item, items);
        spinner.setAdapter(adapter);
    }

    private void showDatePicker() {
        Calendar cal = Calendar.getInstance();
        new DatePickerDialog(this, (view, year, month, dayOfMonth) -> {
            String date = String.format(
                    Locale.US, "%04d-%02d-%02d", year, month + 1, dayOfMonth);
            etStrokeDate.setText(date);
        }, cal.get(Calendar.YEAR), cal.get(Calendar.MONTH),
                cal.get(Calendar.DAY_OF_MONTH)).show();
    }

    private void saveProfile() {
        String strokeDate = etStrokeDate.getText() != null
                ? etStrokeDate.getText().toString().trim() : "";
        String goals = etGoals.getText() != null
                ? etGoals.getText().toString().trim() : "";
        if (strokeDate.isEmpty()) {
            Toast.makeText(this, "Please select the stroke date.",
                    Toast.LENGTH_SHORT).show();
            return;
        }
        if (goals.isEmpty()) {
            goals = "Improve daily independence and motor coordination";
        }

        setLoading(true);
        RepositoryProvider.auth().savePatientProfile(
                strokeDate,
                spAffectedSide.getSelectedItem().toString().toLowerCase(Locale.US),
                spStrokeType.getSelectedItem().toString().toLowerCase(Locale.US),
                goals,
                new AuthRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        setLoading(false);
                        startActivity(new Intent(
                                OnboardingActivity.this, PatientMainActivity.class));
                        finishAffinity();
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not save patient profile", error);
                        setLoading(false);
                        Toast.makeText(
                                OnboardingActivity.this,
                                "Could not save profile: "
                                        + error.getLocalizedMessage(),
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void setLoading(boolean loading) {
        btnSaveOnboarding.setEnabled(!loading);
        btnSaveOnboarding.setText(loading ? "Saving..." : "Save Profile");
        progressBar.setVisibility(loading ? View.VISIBLE : View.GONE);
    }
}
