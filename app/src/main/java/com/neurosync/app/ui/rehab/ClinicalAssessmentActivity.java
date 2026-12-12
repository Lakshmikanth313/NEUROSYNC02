package com.neurosync.app.ui.rehab;

import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.ProgressBar;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.ClinicalAssessmentRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.SaveResult;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.model.ClinicalAssessmentData;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.utils.ClinicalAssessmentDraftStore;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class ClinicalAssessmentActivity extends BaseNeuroSyncActivity {

    public static final String EXTRA_SCALE_KEY = "scale_key";
    private static final String TAG = "NeuroSyncClinicalAssessment";

    private ClinicalAssessmentData.ScaleDefinition scale;
    private final Map<String, Integer> answers = new HashMap<>();
    private int currentIndex;
    private boolean typeLoaded;
    private String currentType = "baseline";

    private TextView tvTitle, tvAssessmentType, tvProgress, tvItemTitle,
            tvItemInstruction, tvStatus, tvResultSummary, tvResultDetails,
            tvMcidBadge;
    private ProgressBar progressAssessment;
    private Spinner spPerformedBy;
    private RadioGroup rgOptions;
    private MaterialButton btnBack, btnSaveDraft, btnNext, btnDone;
    private View formContainer;
    private MaterialCardView resultCard;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_clinical_assessment);

        String scaleKey = getIntent().getStringExtra(EXTRA_SCALE_KEY);
        scale = ClinicalAssessmentData.getScale(scaleKey);
        if (scale == null) {
            Toast.makeText(this, "Unknown assessment.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        bindViews();
        tvTitle.setText(scale.title);
        spPerformedBy.setAdapter(new ArrayAdapter<>(
                this, android.R.layout.simple_spinner_dropdown_item,
                new String[]{"self", "therapist"}));

        btnBack.setOnClickListener(v -> goBack());
        btnSaveDraft.setOnClickListener(v -> saveDraft());
        btnNext.setOnClickListener(v -> goNext());
        btnDone.setOnClickListener(v -> finish());

        loadDraft();
        loadAssessmentType();
        renderItem();
    }

    private void bindViews() {
        tvTitle = findViewById(R.id.tvAssessmentTitle);
        tvAssessmentType = findViewById(R.id.tvAssessmentType);
        tvProgress = findViewById(R.id.tvAssessmentProgress);
        tvItemTitle = findViewById(R.id.tvAssessmentItemTitle);
        tvItemInstruction = findViewById(R.id.tvAssessmentItemInstruction);
        tvStatus = findViewById(R.id.tvAssessmentStatus);
        tvResultSummary = findViewById(R.id.tvAssessmentResultSummary);
        tvResultDetails = findViewById(R.id.tvAssessmentResultDetails);
        tvMcidBadge = findViewById(R.id.tvMcidBadge);
        progressAssessment = findViewById(R.id.progressAssessment);
        spPerformedBy = findViewById(R.id.spPerformedBy);
        rgOptions = findViewById(R.id.rgAssessmentOptions);
        btnBack = findViewById(R.id.btnAssessmentBack);
        btnSaveDraft = findViewById(R.id.btnAssessmentSaveDraft);
        btnNext = findViewById(R.id.btnAssessmentNext);
        btnDone = findViewById(R.id.btnAssessmentDone);
        formContainer = findViewById(R.id.assessmentFormContainer);
        resultCard = findViewById(R.id.cardAssessmentResult);
        btnNext.setEnabled(false);
    }

    private void loadDraft() {
        ClinicalAssessmentDraftStore.Draft draft =
                ClinicalAssessmentDraftStore.load(this, scale.key);
        if (draft == null) return;
        if (draft.itemScores != null) answers.putAll(draft.itemScores);
        currentIndex = Math.max(
                0, Math.min(draft.currentIndex, scale.items.size() - 1));
        if ("therapist".equals(draft.performedBy)) spPerformedBy.setSelection(1);
        tvStatus.setText("Draft restored.");
    }

    private void loadAssessmentType() {
        RepositoryProvider.clinicalAssessments().getForScale(
                RepositoryProvider.auth().currentUserId(),
                scale.key,
                new ClinicalAssessmentRepository.Callback<
                        List<SupabaseModels.ClinicalAssessmentResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.ClinicalAssessmentResponse> assessments) {
                        currentType = assessments.isEmpty()
                                ? "baseline" : "follow_up";
                        typeLoaded = true;
                        tvAssessmentType.setText(
                                currentType.equals("baseline")
                                        ? "Type: Baseline (first submission)"
                                        : "Type: Follow-up");
                        btnNext.setEnabled(true);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load assessment history", error);
                        tvStatus.setText("Could not load assessment history: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    private void renderItem() {
        ClinicalAssessmentData.ItemDefinition item =
                scale.items.get(currentIndex);
        tvProgress.setText(String.format(
                Locale.US, "Item %d of %d",
                currentIndex + 1, scale.items.size()));
        progressAssessment.setMax(scale.items.size());
        progressAssessment.setProgress(currentIndex + 1);
        tvItemTitle.setText(item.title);
        tvItemInstruction.setText(item.instruction);
        tvStatus.setText("");

        rgOptions.setOnCheckedChangeListener(null);
        rgOptions.removeAllViews();
        Integer savedAnswer = answers.get(item.id);
        for (ClinicalAssessmentData.Option option : item.options) {
            RadioButton radioButton = new RadioButton(this);
            radioButton.setText(option.label);
            radioButton.setTag(option.score);
            radioButton.setTextColor(getColor(R.color.ns_text_primary));
            radioButton.setMinHeight(56);
            radioButton.setPadding(16, 12, 16, 12);
            rgOptions.addView(radioButton);
            if (savedAnswer != null && savedAnswer == option.score) {
                radioButton.setChecked(true);
            }
        }
        rgOptions.setOnCheckedChangeListener(
                (group, checkedId) -> tvStatus.setText(""));

        btnBack.setEnabled(currentIndex > 0);
        btnNext.setText(currentIndex == scale.items.size() - 1
                ? "Save Assessment" : "Next");
    }

    private void goBack() {
        saveCurrentAnswer();
        if (currentIndex == 0) {
            Toast.makeText(this, "This is the first item.",
                    Toast.LENGTH_SHORT).show();
            return;
        }
        currentIndex--;
        renderItem();
    }

    private void goNext() {
        if (!saveCurrentAnswer()) {
            tvStatus.setText("Choose one score for this item.");
            return;
        }
        if (currentIndex < scale.items.size() - 1) {
            currentIndex++;
            renderItem();
            return;
        }
        saveSubmission();
    }

    private boolean saveCurrentAnswer() {
        int checkedId = rgOptions.getCheckedRadioButtonId();
        if (checkedId == -1) return false;
        RadioButton checked = findViewById(checkedId);
        Object score = checked.getTag();
        if (!(score instanceof Integer)) return false;
        answers.put(scale.items.get(currentIndex).id, (Integer) score);
        return true;
    }

    private void saveDraft() {
        saveCurrentAnswer();
        ClinicalAssessmentDraftStore.Draft draft =
                new ClinicalAssessmentDraftStore.Draft();
        draft.itemScores = new HashMap<>(answers);
        draft.currentIndex = currentIndex;
        draft.performedBy = spPerformedBy.getSelectedItem().toString();
        draft.savedAt = System.currentTimeMillis();
        ClinicalAssessmentDraftStore.save(this, scale.key, draft);
        tvStatus.setText("Draft saved on this device.");
        Toast.makeText(this, "Draft saved.", Toast.LENGTH_SHORT).show();
    }

    private void saveSubmission() {
        if (!typeLoaded) {
            tvStatus.setText("Assessment history is still loading.");
            return;
        }
        if (!ClinicalAssessmentData.allItemsAnswered(scale, answers)) {
            currentIndex = firstMissingIndex();
            renderItem();
            tvStatus.setText("Answer every item before saving.");
            return;
        }

        String patientId = RepositoryProvider.auth().currentUserId();
        if (patientId == null) {
            tvStatus.setText("Sign in to submit this assessment.");
            return;
        }

        btnNext.setEnabled(false);
        btnSaveDraft.setEnabled(false);
        tvStatus.setText("Saving assessment...");

        Map<String, Object> itemScores = new HashMap<>();
        for (Map.Entry<String, Integer> entry : answers.entrySet()) {
            itemScores.put(entry.getKey(), entry.getValue());
        }
        SupabaseModels.ClinicalAssessmentRequest request =
                new SupabaseModels.ClinicalAssessmentRequest(
                        patientId,
                        scale.key,
                        currentType,
                        ClinicalAssessmentData.calculateTotal(scale, answers),
                        itemScores,
                        spPerformedBy.getSelectedItem().toString(),
                        Instant.now().toString()
                );

        RepositoryProvider.clinicalAssessments().insert(
                request,
                new ClinicalAssessmentRepository.Callback<SaveResult>() {
                    @Override
                    public void onSuccess(SaveResult result) {
                        if (isFinishing() || isDestroyed()) return;
                        ClinicalAssessmentDraftStore.clear(
                                ClinicalAssessmentActivity.this, scale.key);
                        if (result.offline) {
                            showSavedSubmission(
                                    request.totalScore,
                                    "Saved on this device and will sync when online.");
                            Toast.makeText(
                                    ClinicalAssessmentActivity.this,
                                    "Assessment saved offline. It will sync when online.",
                                    Toast.LENGTH_LONG).show();
                        } else {
                            tvStatus.setText("Assessment saved. Loading your result...");
                            loadAndShowSummary(request.totalScore);
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        if (isFinishing() || isDestroyed()) return;
                        Log.e(TAG, "Could not save assessment", error);
                        btnNext.setEnabled(true);
                        btnSaveDraft.setEnabled(true);
                        tvStatus.setText("Could not save assessment: "
                                + error.getLocalizedMessage());
                        Toast.makeText(
                                ClinicalAssessmentActivity.this,
                                "Assessment could not be saved.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void loadAndShowSummary(int submittedScore) {
        RepositoryProvider.clinicalAssessments().getForScale(
                RepositoryProvider.auth().currentUserId(),
                scale.key,
                new ClinicalAssessmentRepository.Callback<
                        List<SupabaseModels.ClinicalAssessmentResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.ClinicalAssessmentResponse> assessments) {
                        if (isFinishing() || isDestroyed()) return;
                        if (assessments == null || assessments.isEmpty()) {
                            showSavedSubmission(
                                    submittedScore,
                                    "The save was accepted, but Supabase returned no visible assessment row. Check this account's database policies.");
                            return;
                        }
                        showSummary(assessments, submittedScore);
                    }

                    @Override
                    public void onError(Exception error) {
                        if (isFinishing() || isDestroyed()) return;
                        Log.e(TAG, "Could not load assessment summary", error);
                        showSavedSubmission(
                                submittedScore,
                                "The assessment was saved, but its summary could not be reloaded: "
                                        + error.getLocalizedMessage());
                    }
                }
        );
    }

    private void showSummary(
            List<SupabaseModels.ClinicalAssessmentResponse> assessments,
            int submittedScore) {
        List<SupabaseModels.ClinicalAssessmentResponse> sorted =
                new ArrayList<>();
        if (assessments != null) {
            for (SupabaseModels.ClinicalAssessmentResponse assessment : assessments) {
                if (assessment != null) sorted.add(assessment);
            }
        }
        if (sorted.isEmpty()) {
            showSavedSubmission(
                    submittedScore,
                    "The save was accepted, but no assessment row was returned.");
            return;
        }
        Collections.sort(sorted, Comparator.comparing(
                assessment -> assessment.assessedAt == null
                        ? "" : assessment.assessedAt));
        SupabaseModels.ClinicalAssessmentResponse baseline = sorted.get(0);
        for (SupabaseModels.ClinicalAssessmentResponse assessment : sorted) {
            if ("baseline".equals(assessment.type)) {
                baseline = assessment;
                break;
            }
        }
        SupabaseModels.ClinicalAssessmentResponse latest =
                sorted.get(sorted.size() - 1);
        int change = latest.totalScore - baseline.totalScore;

        formContainer.setVisibility(View.GONE);
        resultCard.setVisibility(View.VISIBLE);
        tvResultSummary.setText(scale.title + " submitted");
        tvResultDetails.setText(String.format(
                Locale.US,
                "Baseline: %d / %d\nLatest: %d / %d\nChange: %s%d",
                baseline.totalScore, scale.maxScore,
                latest.totalScore, scale.maxScore,
                change >= 0 ? "+" : "", change));
        tvMcidBadge.setVisibility(
                latest.mcidReached ? View.VISIBLE : View.GONE);
        tvMcidBadge.setText("Clinically Meaningful Improvement");
    }

    private void showSavedSubmission(int submittedScore, String detail) {
        formContainer.setVisibility(View.GONE);
        resultCard.setVisibility(View.VISIBLE);
        tvResultSummary.setText(scale.title + " saved");
        tvResultDetails.setText(String.format(
                Locale.US,
                "Submitted score: %d / %d\n\n%s",
                submittedScore, scale.maxScore, detail));
        tvMcidBadge.setVisibility(View.GONE);
    }

    private int firstMissingIndex() {
        for (int i = 0; i < scale.items.size(); i++) {
            if (!answers.containsKey(scale.items.get(i).id)) return i;
        }
        return 0;
    }
}
