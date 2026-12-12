package com.neurosync.app.ui.care;

import android.app.AlertDialog;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.neurosync.app.R;
import com.neurosync.app.data.repository.ClinicalAssessmentRepository;
import com.neurosync.app.data.repository.RehabPlanRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.TherapistNotesRepository;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.ui.dashboard.DashboardFragment;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class PatientDetailActivity extends BaseNeuroSyncActivity {

    public static final String EXTRA_PATIENT_UID = "patient_uid";
    public static final String EXTRA_PATIENT_NAME = "patient_name";
    public static final String EXTRA_IS_THERAPIST = "is_therapist";
    private static final String TAG = "NeuroSyncPatientDetail";

    private String patientUid;
    private LinearLayout llLiveAssessments;
    private RealtimeSubscription assessmentsSubscription;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_patient_detail);

        patientUid = getIntent().getStringExtra(EXTRA_PATIENT_UID);
        String patientName = getIntent().getStringExtra(EXTRA_PATIENT_NAME);
        boolean isTherapist =
                getIntent().getBooleanExtra(EXTRA_IS_THERAPIST, false);

        TextView title = findViewById(R.id.tvPatientDetailTitle);
        title.setText((patientName != null ? patientName : "Patient")
                + (isTherapist ? " (Therapist)" : " (Read-Only)"));
        llLiveAssessments = findViewById(R.id.llLiveAssessments);

        if (isTherapist) {
            findViewById(R.id.llTherapistActions)
                    .setVisibility(View.VISIBLE);
            findViewById(R.id.btnAddNote)
                    .setOnClickListener(v -> showAddNoteDialog());
            findViewById(R.id.btnAssignExercise)
                    .setOnClickListener(v -> showUpdatePlanDialog());
        }

        findViewById(R.id.btnTabDashboard)
                .setOnClickListener(v ->
                        getSupportFragmentManager().beginTransaction()
                                .replace(
                                        R.id.patientDetailContainer,
                                        DashboardFragment.newInstance(patientUid))
                                .commit());

        if (savedInstanceState == null) {
            getSupportFragmentManager().beginTransaction()
                    .replace(
                            R.id.patientDetailContainer,
                            DashboardFragment.newInstance(patientUid))
                    .commit();
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (patientUid == null) return;
        loadAssessments();
        assessmentsSubscription =
                RepositoryProvider.clinicalAssessments().subscribe(
                        patientUid,
                        new ClinicalAssessmentRepository.Callback<
                                RealtimeChange>() {
                            @Override
                            public void onSuccess(RealtimeChange change) {
                                loadAssessments();
                            }

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Assessment subscription failed",
                                        error);
                                renderAssessmentError(error);
                            }
                        },
                        new ClinicalAssessmentRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                renderAssessmentError(error);
                            }
                        }
                );
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (assessmentsSubscription != null) {
            assessmentsSubscription.unsubscribe();
            assessmentsSubscription = null;
        }
    }

    private void loadAssessments() {
        String[] scales = {"barthel", "berg", "fma_ue"};
        List<SupabaseModels.ClinicalAssessmentResponse> all =
                new ArrayList<>();
        final int[] completed = {0};
        for (String scale : scales) {
            RepositoryProvider.clinicalAssessments().getForScale(
                    patientUid,
                    scale,
                    new ClinicalAssessmentRepository.Callback<
                            List<SupabaseModels.ClinicalAssessmentResponse>>() {
                        @Override
                        public void onSuccess(
                                List<SupabaseModels.ClinicalAssessmentResponse> assessments) {
                            all.addAll(assessments);
                            completed[0]++;
                            if (completed[0] == scales.length) {
                                renderAssessments(all);
                            }
                        }

                        @Override
                        public void onError(Exception error) {
                            completed[0]++;
                            if (completed[0] == scales.length) {
                                renderAssessments(all);
                            }
                            renderAssessmentError(error);
                        }
                    }
            );
        }
    }

    private void renderAssessments(
            List<SupabaseModels.ClinicalAssessmentResponse> documents) {
        llLiveAssessments.removeAllViews();
        if (documents.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("No clinical assessments yet.");
            empty.setTextColor(getColor(R.color.ns_text_secondary));
            llLiveAssessments.addView(empty);
            return;
        }

        List<SupabaseModels.ClinicalAssessmentResponse> sorted =
                new ArrayList<>(documents);
        Collections.sort(sorted, Comparator.comparing(
                assessment -> assessment.assessedAt));
        Map<String, SupabaseModels.ClinicalAssessmentResponse> latest =
                new HashMap<>();
        Map<String, SupabaseModels.ClinicalAssessmentResponse> baseline =
                new HashMap<>();
        for (SupabaseModels.ClinicalAssessmentResponse assessment : sorted) {
            latest.put(assessment.scale, assessment);
            if ("baseline".equals(assessment.type)
                    && !baseline.containsKey(assessment.scale)) {
                baseline.put(assessment.scale, assessment);
            }
        }

        for (String scale : latest.keySet()) {
            SupabaseModels.ClinicalAssessmentResponse latestAssessment =
                    latest.get(scale);
            SupabaseModels.ClinicalAssessmentResponse baselineAssessment =
                    baseline.get(scale);
            int baselineScore = baselineAssessment == null
                    ? latestAssessment.totalScore
                    : baselineAssessment.totalScore;
            int change =
                    latestAssessment.totalScore - baselineScore;
            TextView line = new TextView(this);
            line.setText(scaleLabel(scale) + ": latest "
                    + latestAssessment.totalScore
                    + " • baseline " + baselineScore
                    + " • change " + (change >= 0 ? "+" : "") + change
                    + (latestAssessment.mcidReached
                    ? " • Clinically Meaningful Improvement" : ""));
            line.setTextColor(getColor(R.color.ns_text_primary));
            line.setPadding(0, 8, 0, 8);
            llLiveAssessments.addView(line);
        }
    }

    private void renderAssessmentError(Exception error) {
        llLiveAssessments.removeAllViews();
        TextView errorView = new TextView(this);
        errorView.setText("Clinical assessments unavailable: "
                + error.getLocalizedMessage());
        errorView.setTextColor(getColor(R.color.ns_warning));
        llLiveAssessments.addView(errorView);
    }

    private String scaleLabel(String scale) {
        if ("barthel".equals(scale)) return "Barthel";
        if ("berg".equals(scale)) return "Berg";
        if ("fma_ue".equals(scale)) return "FMA-UE";
        return scale;
    }

    private void showAddNoteDialog() {
        EditText input = new EditText(this);
        input.setHint("Clinical observation or encouragement...");
        input.setPadding(48, 32, 48, 32);

        new AlertDialog.Builder(this)
                .setTitle("Add Therapist Note")
                .setView(input)
                .setPositiveButton("Save Note", (dialog, which) -> {
                    String note = input.getText().toString().trim();
                    if (note.isEmpty() || patientUid == null) return;
                    RepositoryProvider.therapistNotes().insert(
                            patientUid,
                            note,
                            new TherapistNotesRepository.Callback<Void>() {
                                @Override
                                public void onSuccess(Void result) {
                                    Toast.makeText(
                                            PatientDetailActivity.this,
                                            "Note saved.",
                                            Toast.LENGTH_SHORT).show();
                                }

                                @Override
                                public void onError(Exception error) {
                                    Toast.makeText(
                                            PatientDetailActivity.this,
                                            "Could not save note: "
                                                    + error.getLocalizedMessage(),
                                            Toast.LENGTH_LONG).show();
                                }
                            }
                    );
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showUpdatePlanDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(48, 24, 48, 12);

        EditText title = new EditText(this);
        title.setHint("Exercise Title");
        layout.addView(title);
        EditText reps = new EditText(this);
        reps.setHint("Target Reps");
        reps.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        layout.addView(reps);
        EditText notes = new EditText(this);
        notes.setHint("Instructions");
        layout.addView(notes);
        EditText prescribed = new EditText(this);
        prescribed.setHint("Prescribed sessions per week");
        prescribed.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        layout.addView(prescribed);

        new AlertDialog.Builder(this)
                .setTitle("Assign / Adjust Rehab Exercise")
                .setView(layout)
                .setPositiveButton("Assign", (dialog, which) -> {
                    int repsValue;
                    int prescribedValue;
                    try {
                        repsValue = Integer.parseInt(
                                reps.getText().toString().trim());
                        prescribedValue = Integer.parseInt(
                                prescribed.getText().toString().trim());
                    } catch (Exception error) {
                        Toast.makeText(
                                this,
                                "Enter valid reps and prescribed sessions.",
                                Toast.LENGTH_LONG).show();
                        return;
                    }
                    if (prescribedValue <= 0) {
                        Toast.makeText(
                                this,
                                "Prescribed sessions must be greater than zero.",
                                Toast.LENGTH_LONG).show();
                        return;
                    }
                    RepositoryProvider.rehabPlans().insert(
                            patientUid,
                            title.getText().toString().trim(),
                            repsValue,
                            notes.getText().toString().trim(),
                            prescribedValue,
                            new RehabPlanRepository.Callback<Void>() {
                                @Override
                                public void onSuccess(Void result) {
                                    Toast.makeText(
                                            PatientDetailActivity.this,
                                            "Rehab plan updated.",
                                            Toast.LENGTH_SHORT).show();
                                }

                                @Override
                                public void onError(Exception error) {
                                    Toast.makeText(
                                            PatientDetailActivity.this,
                                            "Could not save plan: "
                                                    + error.getLocalizedMessage(),
                                            Toast.LENGTH_LONG).show();
                                }
                            }
                    );
                })
                .setNegativeButton("Cancel", null)
                .show();
    }
}
