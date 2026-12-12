package com.neurosync.app.ui.care;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.textfield.TextInputEditText;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.CareTeamRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.ui.auth.LoginActivity;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;

import java.util.List;

public class TherapistMainActivity extends BaseNeuroSyncActivity {

    private static final String TAG = "NeuroSyncCarePortal";
    private TextInputEditText etInviteCode;
    private LinearLayout llPatientsList;
    private RealtimeSubscription linkedPatientsSubscription;

    protected boolean isTherapistRole() {
        return true;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_care_main);

        TextView header = findViewById(R.id.tvCareHeader);
        header.setText(isTherapistRole()
                ? "Therapist Portal"
                : "Caregiver Portal (Read-Only)");
        etInviteCode = findViewById(R.id.etInviteCode);
        llPatientsList = findViewById(R.id.llPatientsList);

        findViewById(R.id.btnLinkPatient)
                .setOnClickListener(v -> linkPatient());
        findViewById(R.id.btnCareLogout)
                .setOnClickListener(v -> logout());
    }

    @Override
    protected void onStart() {
        super.onStart();
        loadLinkedPatients();
        linkedPatientsSubscription =
                RepositoryProvider.careTeam().subscribeLinkedPatients(
                        new CareTeamRepository.Callback<
                                com.neurosync.app.data.supabase.RealtimeChange>() {
                            @Override
                            public void onSuccess(
                                    com.neurosync.app.data.supabase.RealtimeChange change) {
                                loadLinkedPatients();
                            }

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Linked-patient subscription failed",
                                        error);
                                Toast.makeText(
                                        TherapistMainActivity.this,
                                        "Live linked-patient updates unavailable.",
                                        Toast.LENGTH_LONG).show();
                            }
                        },
                        new CareTeamRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Linked-patient subscription failed",
                                        error);
                            }
                        }
                );
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (linkedPatientsSubscription != null) {
            linkedPatientsSubscription.unsubscribe();
            linkedPatientsSubscription = null;
        }
    }

    private void loadLinkedPatients() {
        RepositoryProvider.careTeam().getLinkedPatients(
                new CareTeamRepository.Callback<
                        List<CareTeamRepository.LinkedPatient>>() {
                    @Override
                    public void onSuccess(
                            List<CareTeamRepository.LinkedPatient> patients) {
                        renderLinkedPatients(patients);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load linked patients", error);
                        llPatientsList.removeAllViews();
                        TextView errorView = new TextView(
                                TherapistMainActivity.this);
                        errorView.setText("Could not load linked patients: "
                                + error.getLocalizedMessage());
                        errorView.setTextColor(getColor(R.color.ns_warning));
                        llPatientsList.addView(errorView);
                    }
                }
        );
    }

    private void renderLinkedPatients(
            List<CareTeamRepository.LinkedPatient> patients) {
        llPatientsList.removeAllViews();
        if (patients.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("No linked patients yet.");
            empty.setTextColor(getColor(R.color.ns_text_secondary));
            llPatientsList.addView(empty);
            return;
        }
        for (CareTeamRepository.LinkedPatient patient : patients) {
            MaterialButton button = new MaterialButton(this);
            button.setMinimumHeight(140);
            button.setText(patient.name + " — View Live Progress");
            button.setOnClickListener(v -> {
                Intent intent = new Intent(
                        TherapistMainActivity.this,
                        PatientDetailActivity.class);
                intent.putExtra(
                        PatientDetailActivity.EXTRA_PATIENT_UID,
                        patient.patientId);
                intent.putExtra(
                        PatientDetailActivity.EXTRA_PATIENT_NAME,
                        patient.name);
                intent.putExtra(
                        PatientDetailActivity.EXTRA_IS_THERAPIST,
                        isTherapistRole());
                startActivity(intent);
            });
            llPatientsList.addView(button);
        }
    }

    private void linkPatient() {
        String code = etInviteCode.getText() != null
                ? etInviteCode.getText().toString().trim().toUpperCase()
                : "";
        if (code.length() != 6) {
            Toast.makeText(
                    this,
                    "Enter a valid 6-character invite code.",
                    Toast.LENGTH_SHORT).show();
            return;
        }
        RepositoryProvider.careTeam().linkInvite(
                code,
                new CareTeamRepository.Callback<
                        SupabaseModels.CareTeamFunctionResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.CareTeamFunctionResponse response) {
                        etInviteCode.setText("");
                        loadLinkedPatients();
                        Toast.makeText(
                                TherapistMainActivity.this,
                                "Linked to patient successfully.",
                                Toast.LENGTH_SHORT).show();
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not link patient", error);
                        Toast.makeText(
                                TherapistMainActivity.this,
                                "Link failed: " + error.getLocalizedMessage(),
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void logout() {
        RepositoryProvider.auth().signOut(
                new AuthRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        startActivity(new Intent(
                                TherapistMainActivity.this,
                                LoginActivity.class));
                        finishAffinity();
                    }

                    @Override
                    public void onError(Exception error) {
                        Toast.makeText(
                                TherapistMainActivity.this,
                                "Could not log out: "
                                        + error.getLocalizedMessage(),
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }
}
