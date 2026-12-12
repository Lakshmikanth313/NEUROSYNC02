package com.neurosync.app.ui.rehab;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.textfield.TextInputEditText;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.DailyLogRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.SaveResult;
import com.neurosync.app.data.repository.RecoveryIndexRepository;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public class PredictHealthDataActivity extends BaseNeuroSyncActivity {

    private static final String TAG = "NeuroSyncDailyLog";
    private static final String[] CAREGIVER_OPTIONS = {
            "Independent", "Minimal Help", "Full Assistance"
    };

    private TextInputEditText etSleepHours;
    private Switch swMedicationTaken;
    private SeekBar sbMobility, sbPain, sbFatigue, sbSpasticity, sbMood;
    private Spinner spCaregiverAssistance;
    private MaterialButton btnPredictScore;
    private MaterialCardView cardPredictionResult;
    private TextView tvPredictedScore, tvPredictedBreakdown;
    private RealtimeSubscription recoverySubscription;
    private boolean waitingForRecalculation;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Runnable recalculationTimeout = () -> {
        if (waitingForRecalculation && !isFinishing()) {
            waitingForRecalculation = false;
            tvPredictedBreakdown.setText(
                    "The daily log was saved, but no Recovery Index was returned. "
                            + "Enable AI / rule-based analysis in Care & Privacy and "
                            + "ensure recovery_engine.sql is installed in Supabase.");
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_predict_health_data);

        etSleepHours = findViewById(R.id.etSleepHours);
        swMedicationTaken = findViewById(R.id.swMedicationTaken);
        sbMobility = findViewById(R.id.sbMobility);
        sbPain = findViewById(R.id.sbPain);
        sbFatigue = findViewById(R.id.sbFatigue);
        sbSpasticity = findViewById(R.id.sbSpasticity);
        sbMood = findViewById(R.id.sbMood);
        spCaregiverAssistance = findViewById(R.id.spCaregiverAssistance);
        btnPredictScore = findViewById(R.id.btnPredictScore);
        cardPredictionResult = findViewById(R.id.cardPredictionResult);
        tvPredictedScore = findViewById(R.id.tvPredictedScore);
        tvPredictedBreakdown = findViewById(R.id.tvPredictedBreakdown);

        ArrayAdapter<String> caregiverAdapter = new ArrayAdapter<>(
                this, android.R.layout.simple_spinner_dropdown_item,
                CAREGIVER_OPTIONS);
        spCaregiverAssistance.setAdapter(caregiverAdapter);

        bindSlider(sbMobility, findViewById(R.id.tvMobilityVal), "Mobility Level");
        bindSlider(sbPain, findViewById(R.id.tvPainVal), "Pain Level");
        bindSlider(sbFatigue, findViewById(R.id.tvFatigueVal), "Fatigue Level");
        bindSlider(sbSpasticity, findViewById(R.id.tvSpasticityVal),
                "Spasticity / Stiffness");
        bindSlider(sbMood, findViewById(R.id.tvMoodVal),
                "Mood & Cognitive Focus");

        btnPredictScore.setOnClickListener(v -> saveDailyLog());
        loadTodayLog();
    }

    @Override
    protected void onStart() {
        super.onStart();
        String patientId = RepositoryProvider.auth().currentUserId();
        if (patientId == null) {
            showUnavailable("Sign in to load your Recovery Index.");
            return;
        }

        RepositoryProvider.recoveryIndex().getCurrent(
                patientId,
                new RecoveryIndexRepository.Callback<
                        SupabaseModels.RecoveryIndexResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.RecoveryIndexResponse response) {
                        if (response == null) {
                            showUnavailable(
                                    "No Recovery Index yet. Enable AI / rule-based "
                                            + "analysis in Care & Privacy and ensure "
                                            + "recovery_engine.sql is installed in Supabase.");
                        } else {
                            renderRecovery(response);
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load Recovery Index", error);
                        showUnavailable("Could not load Recovery Index: "
                                + error.getLocalizedMessage());
                    }
                }
        );

        recoverySubscription =
                RepositoryProvider.recoveryIndex().subscribeCurrent(
                        patientId,
                        new RecoveryIndexRepository.Callback<RealtimeChange>() {
                            @Override
                            public void onSuccess(RealtimeChange change) {
                                if (change.record == null) return;
                                SupabaseModels.RecoveryIndexResponse response =
                                        SupabaseClientProvider.gson().fromJson(
                                                SupabaseClientProvider.gson().toJson(
                                                        change.record),
                                                SupabaseModels.RecoveryIndexResponse.class
                                        );
                                waitingForRecalculation = false;
                                uiHandler.removeCallbacks(recalculationTimeout);
                                renderRecovery(response);
                            }

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Recovery Index Realtime failed", error);
                                showUnavailable("Live Recovery Index unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        },
                        new RecoveryIndexRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {
                                // The subscription callback reports errors through onError.
                            }

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Recovery Index subscription error", error);
                                showUnavailable("Live Recovery Index unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        }
                );
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (recoverySubscription != null) {
            recoverySubscription.unsubscribe();
            recoverySubscription = null;
        }
        uiHandler.removeCallbacks(recalculationTimeout);
    }

    private void bindSlider(SeekBar seekBar, TextView label, String prefix) {
        seekBar.setMin(1);
        seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar bar, int progress,
                                          boolean fromUser) {
                label.setText(prefix + ": " + progress + " / 10");
            }
            @Override public void onStartTrackingTouch(SeekBar bar) {}
            @Override public void onStopTrackingTouch(SeekBar bar) {}
        });
        label.setText(prefix + ": " + seekBar.getProgress() + " / 10");
    }

    private void loadTodayLog() {
        RepositoryProvider.dailyLogs().getLast30(
                new DailyLogRepository.Callback<
                        List<SupabaseModels.DailyLogResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.DailyLogResponse> logs) {
                        String today = todayId();
                        for (SupabaseModels.DailyLogResponse log : logs) {
                            if (today.equals(log.logDate)) {
                                etSleepHours.setText(
                                        String.format(Locale.US, "%.1f",
                                                log.sleepHours));
                                swMedicationTaken.setChecked(log.medicationTaken);
                                sbMobility.setProgress(log.mobility);
                                sbPain.setProgress(log.pain);
                                sbFatigue.setProgress(log.fatigue);
                                sbSpasticity.setProgress(log.spasticity);
                                sbMood.setProgress(log.moodFocus);
                                selectAssistance(log.assistance);
                                break;
                            }
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load today's daily log", error);
                        Toast.makeText(
                                PredictHealthDataActivity.this,
                                "Could not reload today's log.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void saveDailyLog() {
        String patientId = RepositoryProvider.auth().currentUserId();
        if (patientId == null) {
            Toast.makeText(this, "Sign in again.", Toast.LENGTH_LONG).show();
            return;
        }
        Double sleepHours = readSleepHours();
        if (sleepHours == null) return;

        String selectedAssistance =
                spCaregiverAssistance.getSelectedItem().toString();
        String assistance = "Independent".equals(selectedAssistance)
                ? "independent"
                : "Minimal Help".equals(selectedAssistance)
                ? "minimal" : "full";

        SupabaseModels.DailyLogRequest request =
                new SupabaseModels.DailyLogRequest(
                        patientId,
                        todayId(),
                        sleepHours,
                        swMedicationTaken.isChecked(),
                        sbMobility.getProgress(),
                        sbPain.getProgress(),
                        sbFatigue.getProgress(),
                        sbSpasticity.getProgress(),
                        sbMood.getProgress(),
                        assistance
                );

        setSaving(true);
        waitingForRecalculation = true;
        cardPredictionResult.setVisibility(View.VISIBLE);
        tvPredictedScore.setText("Saving daily log...");
        tvPredictedBreakdown.setText(
                "The daily log is being saved and the Recovery Index is recalculating.");
        uiHandler.removeCallbacks(recalculationTimeout);
        uiHandler.postDelayed(recalculationTimeout, 30_000);

        RepositoryProvider.dailyLogs().save(
                request,
                new DailyLogRepository.Callback<SaveResult>() {
                    @Override
                    public void onSuccess(SaveResult result) {
                        setSaving(false);
                        if (waitingForRecalculation) {
                            tvPredictedBreakdown.setText(
                                    "Daily log saved. Waiting for the updated Recovery Index.");
                            Toast.makeText(
                                    PredictHealthDataActivity.this,
                                    result.offline
                                            ? "Daily log saved offline. It will sync when online."
                                            : "Daily log saved.",
                                    Toast.LENGTH_LONG).show();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not save daily log", error);
                        setSaving(false);
                        waitingForRecalculation = false;
                        uiHandler.removeCallbacks(recalculationTimeout);
                        tvPredictedBreakdown.setText(
                                "Could not save daily log: "
                                        + error.getLocalizedMessage());
                        Toast.makeText(
                                PredictHealthDataActivity.this,
                                "Could not save daily log.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void renderRecovery(SupabaseModels.RecoveryIndexResponse response) {
        cardPredictionResult.setVisibility(View.VISIBLE);
        if (response.overallRecoveryIndex == null) {
            showUnavailable("Recovery Index is not available yet.");
            return;
        }
        tvPredictedScore.setText("Recovery Index: "
                + response.overallRecoveryIndex.intValue() + " / 100");
        StringBuilder details = new StringBuilder();
        details.append("Live Recovery Index updated from recorded rehabilitation data.\n\n");
        if (response.ruleSummary != null) {
            details.append(response.ruleSummary).append("\n\n");
        }
        if (response.suggestions instanceof List) {
            details.append("Suggestions for daily tasks:\n");
            for (Object suggestion : (List<?>) response.suggestions) {
                if (suggestion instanceof String) {
                    details.append("• ").append(suggestion).append('\n');
                }
            }
        }
        tvPredictedBreakdown.setText(details.toString().trim());
    }

    private void showUnavailable(String message) {
        cardPredictionResult.setVisibility(View.VISIBLE);
        tvPredictedScore.setText("Recovery Index unavailable");
        tvPredictedBreakdown.setText(message);
    }

    private Double readSleepHours() {
        String text = etSleepHours.getText() == null
                ? "" : etSleepHours.getText().toString().trim();
        try {
            double value = Double.parseDouble(text);
            if (!Double.isFinite(value) || value < 0 || value > 24) {
                throw new NumberFormatException();
            }
            etSleepHours.setError(null);
            return value;
        } catch (Exception error) {
            etSleepHours.setError("Enter sleep hours from 0 to 24.");
            Toast.makeText(this, "Enter sleep hours from 0 to 24.",
                    Toast.LENGTH_LONG).show();
            return null;
        }
    }

    private void selectAssistance(String assistance) {
        if (assistance == null) return;
        if ("minimal".equals(assistance)) {
            spCaregiverAssistance.setSelection(1);
        } else if ("full".equals(assistance)) {
            spCaregiverAssistance.setSelection(2);
        } else {
            spCaregiverAssistance.setSelection(0);
        }
    }

    private String todayId() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US)
                .format(new Date());
    }

    private void setSaving(boolean saving) {
        btnPredictScore.setEnabled(!saving);
        btnPredictScore.setText(saving ? "Saving..." : "Save Today's Daily Log");
    }
}
