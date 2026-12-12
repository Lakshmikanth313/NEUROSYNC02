package com.neurosync.app.ui.dashboard;

import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.github.mikephil.charting.charts.BarChart;
import com.github.mikephil.charting.charts.LineChart;
import com.github.mikephil.charting.components.LimitLine;
import com.github.mikephil.charting.components.XAxis;
import com.github.mikephil.charting.components.YAxis;
import com.github.mikephil.charting.data.BarData;
import com.github.mikephil.charting.data.BarDataSet;
import com.github.mikephil.charting.data.BarEntry;
import com.github.mikephil.charting.data.Entry;
import com.github.mikephil.charting.data.LineData;
import com.github.mikephil.charting.data.LineDataSet;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.github.mikephil.charting.formatter.ValueFormatter;
import com.github.mikephil.charting.interfaces.datasets.ILineDataSet;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.ExerciseSessionRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.RecoveryIndexRepository;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.model.Exercise;
import com.neurosync.app.utils.ExerciseCatalog;
import com.neurosync.app.utils.RecoveryXAxisValueFormatter;
import com.neurosync.app.utils.RomTrendInsight;

import java.time.DateTimeException;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class DashboardFragment extends Fragment {

    private static final String TAG = "NeuroSyncDashboard";
    private static final String ARG_PATIENT_UID = "patient_uid";

    private LinearProgressIndicator progressDashboard;
    private TextView tvStateBanner, tvAlertText, tvRecoveryIndex, tvTrend,
            tvStreak, tvTodayGoal, tvRuleSummary, tvSuggestions;
    private MaterialCardView cardAlert;
    private LineChart chartRecovery, chartRomHistory;
    private BarChart chartDomains, chartConsistency;
    private Spinner spinnerRomExercise;
    private ArrayAdapter<String> romExerciseAdapter;
    private TextView tvRomHistoryStatus, tvRomInsight, tvRomCompensation;

    private String targetPatientUid;
    private String selectedRomExerciseId;
    private RealtimeSubscription recoverySubscription;
    private RealtimeSubscription historySubscription;
    private RealtimeSubscription exerciseSubscription;
    private RealtimeSubscription romSubscription;
    private final List<Entry> recoveryEntries = new ArrayList<>();
    private final List<String> romExerciseIds = new ArrayList<>();
    private final List<SupabaseModels.RomMeasurementResponse>
            cachedRomMeasurements = new ArrayList<>();
    private LimitLine romTargetLine;
    private boolean replacingRomOptions;
    private static final DateTimeFormatter ROM_DATE_FORMAT =
            DateTimeFormatter.ofPattern("M/d", Locale.US)
                    .withZone(ZoneId.systemDefault());

    public static DashboardFragment newInstance(String patientUid) {
        DashboardFragment fragment = new DashboardFragment();
        Bundle args = new Bundle();
        args.putString(ARG_PATIENT_UID, patientUid);
        fragment.setArguments(args);
        return fragment;
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater,
                             @Nullable ViewGroup container,
                             @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_dashboard, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view,
                              @Nullable Bundle savedInstanceState) {
        targetPatientUid = getArguments() != null
                ? getArguments().getString(ARG_PATIENT_UID)
                : RepositoryProvider.auth().currentUserId();
        if (targetPatientUid == null) {
            targetPatientUid = RepositoryProvider.auth().currentUserId();
        }

        progressDashboard = view.findViewById(R.id.progressDashboard);
        tvStateBanner = view.findViewById(R.id.tvStateBanner);
        tvAlertText = view.findViewById(R.id.tvAlertText);
        tvRecoveryIndex = view.findViewById(R.id.tvRecoveryIndex);
        tvTrend = view.findViewById(R.id.tvTrend);
        tvStreak = view.findViewById(R.id.tvStreak);
        tvTodayGoal = view.findViewById(R.id.tvTodayGoal);
        tvRuleSummary = view.findViewById(R.id.tvRuleSummary);
        tvSuggestions = view.findViewById(R.id.tvSuggestions);
        cardAlert = view.findViewById(R.id.cardAlert);
        chartRecovery = view.findViewById(R.id.chartRecovery);
        chartDomains = view.findViewById(R.id.chartDomains);
        chartConsistency = view.findViewById(R.id.chartConsistency);
        chartRomHistory = view.findViewById(R.id.chartRomHistory);
        spinnerRomExercise = view.findViewById(R.id.spinnerRomExercise);
        tvRomHistoryStatus = view.findViewById(R.id.tvRomHistoryStatus);
        tvRomInsight = view.findViewById(R.id.tvRomInsight);
        tvRomCompensation = view.findViewById(R.id.tvRomCompensation);
        romExerciseAdapter = new ArrayAdapter<>(
                requireContext(),
                android.R.layout.simple_spinner_item,
                new ArrayList<>());
        romExerciseAdapter.setDropDownViewResource(
                android.R.layout.simple_spinner_dropdown_item);
        spinnerRomExercise.setAdapter(romExerciseAdapter);
        spinnerRomExercise.setEnabled(false);
        spinnerRomExercise.setOnItemSelectedListener(
                new AdapterView.OnItemSelectedListener() {
                    @Override
                    public void onItemSelected(AdapterView<?> parent,
                                               View selectedView,
                                               int position,
                                               long id) {
                        if (!replacingRomOptions
                                && position >= 0
                                && position < romExerciseIds.size()) {
                            selectedRomExerciseId = romExerciseIds.get(position);
                            renderSelectedRomHistory();
                        }
                    }

                    @Override
                    public void onNothingSelected(AdapterView<?> parent) {
                    }
                });

        View enterHealth = view.findViewById(R.id.btnEnterHealthData);
        if (targetPatientUid != null
                && targetPatientUid.equals(
                        RepositoryProvider.auth().currentUserId())) {
            enterHealth.setOnClickListener(v -> startActivity(
                    new android.content.Intent(requireContext(),
                            com.neurosync.app.ui.rehab.PredictHealthDataActivity.class)));
        } else {
            enterHealth.setVisibility(View.GONE);
        }

        styleChart(chartRecovery);
        styleChart(chartDomains);
        styleChart(chartConsistency);
        styleChart(chartRomHistory);
    }

    @Override
    public void onStart() {
        super.onStart();
        attachListeners();
    }

    @Override
    public void onStop() {
        super.onStop();
        unsubscribe(recoverySubscription);
        unsubscribe(historySubscription);
        unsubscribe(exerciseSubscription);
        unsubscribe(romSubscription);
        recoverySubscription = null;
        historySubscription = null;
        exerciseSubscription = null;
        romSubscription = null;
    }

    private void attachListeners() {
        if (targetPatientUid == null) {
            showError("Sign in to load the Recovery Index.");
            showRomError("Sign in to load Range of Motion history.");
            return;
        }
        progressDashboard.setVisibility(View.VISIBLE);
        if (cachedRomMeasurements.isEmpty()) {
            tvRomHistoryStatus.setText("Loading range-of-motion history...");
        }
        loadCurrent();
        loadHistory();
        loadExercises();
        loadRomMeasurements();

        recoverySubscription =
                RepositoryProvider.recoveryIndex().subscribeCurrent(
                        targetPatientUid,
                        new RecoveryIndexRepository.Callback<RealtimeChange>() {
                            @Override
                            public void onSuccess(RealtimeChange change) {
                                loadCurrent();
                            }

                            @Override
                            public void onError(Exception error) {
                                showError("Live Recovery Index unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        },
                        new RecoveryIndexRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                showError("Live Recovery Index unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        }
                );

        historySubscription =
                RepositoryProvider.recoveryIndex().subscribeHistory(
                        targetPatientUid,
                        new RecoveryIndexRepository.Callback<RealtimeChange>() {
                            @Override
                            public void onSuccess(RealtimeChange change) {
                                loadHistory();
                            }

                            @Override
                            public void onError(Exception error) {
                                showError("Live history unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        },
                        new RecoveryIndexRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                showError("Live history unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        }
                );

        exerciseSubscription =
                RepositoryProvider.exerciseSessions().subscribe(
                        targetPatientUid,
                        new ExerciseSessionRepository.Callback<RealtimeChange>() {
                            @Override
                            public void onSuccess(RealtimeChange change) {
                                loadExercises();
                            }

                            @Override
                            public void onError(Exception error) {
                                showError("Live exercise history unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        },
                        new ExerciseSessionRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                showError("Live exercise history unavailable: "
                                        + error.getLocalizedMessage());
                            }
                        }
                );

        romSubscription = RepositoryProvider.romMeasurements().subscribe(
                targetPatientUid,
                new ExerciseSessionRepository.Callback<RealtimeChange>() {
                    @Override
                    public void onSuccess(RealtimeChange change) {
                        loadRomMeasurements();
                    }

                    @Override
                    public void onError(Exception error) {
                        showRomError("Live ROM updates unavailable: "
                                + error.getLocalizedMessage());
                    }
                },
                new ExerciseSessionRepository.Callback<Exception>() {
                    @Override
                    public void onSuccess(Exception result) {}

                    @Override
                    public void onError(Exception error) {
                        showRomError("Live ROM updates unavailable: "
                                + error.getLocalizedMessage());
                    }
                });
    }

    private void loadCurrent() {
        RepositoryProvider.recoveryIndex().getCurrent(
                targetPatientUid,
                new RecoveryIndexRepository.Callback<
                        SupabaseModels.RecoveryIndexResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.RecoveryIndexResponse response) {
                        progressDashboard.setVisibility(View.GONE);
                        if (response == null) {
                            tvStateBanner.setText(
                                    "No Recovery Index yet. Complete an assessment or daily log, "
                                            + "enable AI / rule-based analysis in Care & Privacy, "
                                            + "and ensure recovery_engine.sql is installed in Supabase.");
                            tvStateBanner.setVisibility(View.VISIBLE);
                            tvRecoveryIndex.setText("-- / 100");
                            tvRuleSummary.setText("Not enough data yet");
                            return;
                        }
                        tvStateBanner.setVisibility(View.GONE);
                        renderCurrent(response);
                    }

                    @Override
                    public void onError(Exception error) {
                        progressDashboard.setVisibility(View.GONE);
                        Log.e(TAG, "Could not load Recovery Index", error);
                        showError("Recovery Index unavailable: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    private void loadHistory() {
        RepositoryProvider.recoveryIndex().getHistory(
                targetPatientUid,
                new RecoveryIndexRepository.Callback<
                        List<SupabaseModels.RecoveryHistoryResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.RecoveryHistoryResponse> history) {
                        renderHistory(history);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load Recovery Index history", error);
                        showError("Recovery history unavailable: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    private void loadExercises() {
        RepositoryProvider.exerciseSessions().getLast60(
                targetPatientUid,
                new ExerciseSessionRepository.Callback<
                        List<SupabaseModels.ExerciseSessionResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.ExerciseSessionResponse> sessions) {
                        renderSessionStats(sessions);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load exercise sessions", error);
                        showError("Exercise history unavailable: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    private void loadRomMeasurements() {
        RepositoryProvider.romMeasurements().getLast100(
                targetPatientUid,
                new ExerciseSessionRepository.Callback<
                        List<SupabaseModels.RomMeasurementResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.RomMeasurementResponse> measurements) {
                        cachedRomMeasurements.clear();
                        cachedRomMeasurements.addAll(measurements);
                        updateRomExerciseOptions(measurements);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load ROM measurements", error);
                        showRomError("Range of Motion unavailable: "
                                + error.getLocalizedMessage());
                    }
                });
    }

    private void renderCurrent(SupabaseModels.RecoveryIndexResponse response) {
        if (response.overallRecoveryIndex == null) {
            tvRecoveryIndex.setText("-- / 100");
            tvRuleSummary.setText("Not enough data yet");
            return;
        }
        tvRecoveryIndex.setText(
                response.overallRecoveryIndex.intValue() + " / 100");
        tvTrend.setText("Trend: "
                + (response.trend == null
                ? "steady" : response.trend.toUpperCase(Locale.US)));
        tvRuleSummary.setText(
                response.ruleSummary == null || response.ruleSummary.trim().isEmpty()
                        ? "Not enough data yet" : response.ruleSummary);

        StringBuilder suggestions = new StringBuilder();
        if (response.suggestions instanceof List) {
            for (Object item : (List<?>) response.suggestions) {
                if (item instanceof String) {
                    suggestions.append("• ").append(item).append('\n');
                }
            }
        }
        tvSuggestions.setText(suggestions.length() == 0
                ? "Not enough data yet" : suggestions.toString().trim());

        cardAlert.setVisibility(
                response.partialData ? View.VISIBLE : View.GONE);
        if (response.partialData) {
            tvAlertText.setText("Based on partial data.");
        }
        renderDomainBarChart(response.domainScores);
    }

    private void renderHistory(
            List<SupabaseModels.RecoveryHistoryResponse> history) {
        recoveryEntries.clear();
        int index = 0;
        for (SupabaseModels.RecoveryHistoryResponse item : history) {
            if (item.overallRecoveryIndex != null) {
                recoveryEntries.add(new Entry(
                        index++, item.overallRecoveryIndex.floatValue()));
            }
        }
        renderRecoveryLineChart();
    }

    private void renderRecoveryLineChart() {
        if (recoveryEntries.isEmpty()) {
            chartRecovery.clear();
            chartRecovery.setNoDataText("No Recovery Index history yet.");
            chartRecovery.invalidate();
            return;
        }
        LineDataSet dataSet = new LineDataSet(
                recoveryEntries, "Recovery Index");
        dataSet.setColor(Color.parseColor("#00BFA5"));
        dataSet.setCircleColor(Color.parseColor("#00BFA5"));
        dataSet.setLineWidth(2.5f);
        dataSet.setCircleRadius(3f);
        dataSet.setValueTextColor(Color.WHITE);
        dataSet.setDrawValues(false);
        chartRecovery.setData(new LineData(dataSet));
        chartRecovery.getXAxis().setValueFormatter(
                new RecoveryXAxisValueFormatter());
        chartRecovery.getXAxis().setGranularity(1f);
        chartRecovery.getXAxis().setGranularityEnabled(true);
        chartRecovery.invalidate();
    }

    private void renderDomainBarChart(Map<String, Object> domainScores) {
        List<BarEntry> entries = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        if (domainScores != null) {
            addDomain(entries, labels, domainScores,
                    "motor", "Motor");
            addDomain(entries, labels, domainScores,
                    "balance_mobility", "Balance / Mobility");
            addDomain(entries, labels, domainScores,
                    "daily_living", "Daily Living");
            addDomain(entries, labels, domainScores,
                    "cognitive_focus", "Cognitive / Focus");
        }

        if (entries.isEmpty()) {
            chartDomains.clear();
            chartDomains.setNoDataText("No domain scores yet.");
            chartDomains.invalidate();
            return;
        }

        BarDataSet dataSet = new BarDataSet(entries, "Domain Recovery");
        dataSet.setColors(
                Color.parseColor("#00BFA5"),
                Color.parseColor("#0D9CFF"),
                Color.parseColor("#7C4DFF"),
                Color.parseColor("#00E676")
        );
        dataSet.setValueTextColor(Color.WHITE);
        dataSet.setValueTextSize(12f);
        BarData data = new BarData(dataSet);
        data.setBarWidth(0.55f);
        chartDomains.setData(data);
        chartDomains.getXAxis().setValueFormatter(
                new IndexAxisValueFormatter(labels));
        chartDomains.getXAxis().setGranularity(1f);
        chartDomains.invalidate();
    }

    private void addDomain(List<BarEntry> entries, List<String> labels,
                           Map<String, Object> domains, String key,
                           String label) {
        Object domainObject = domains.get(key);
        if (!(domainObject instanceof Map)) return;
        Map<?, ?> domain = (Map<?, ?>) domainObject;
        Object value = domain.get("display_value");
        if (value == null) value = domain.get("displayValue");
        if (!(value instanceof Number)) return;
        entries.add(new BarEntry(entries.size(),
                ((Number) value).floatValue()));
        labels.add(label);
    }

    private void renderSessionStats(
            List<SupabaseModels.ExerciseSessionResponse> sessions) {
        Calendar cal = Calendar.getInstance();
        long todayKey = dayKey(cal.getTimeInMillis());
        int todayCount = 0;
        Set<Long> activeDays = new HashSet<>();
        int[] last7Counts = new int[7];

        for (SupabaseModels.ExerciseSessionResponse session : sessions) {
            long millis;
            try {
                millis = Instant.parse(session.completedAt).toEpochMilli();
            } catch (Exception error) {
                continue;
            }
            long day = dayKey(millis);
            activeDays.add(day);
            if (day == todayKey) todayCount++;
            long diffDays = todayKey - day;
            if (diffDays >= 0 && diffDays < 7) {
                last7Counts[(int) (6 - diffDays)]++;
            }
        }

        int streak = 0;
        long checkDay = todayKey;
        while (activeDays.contains(checkDay)) {
            streak++;
            checkDay--;
        }
        tvStreak.setText(streak + (streak == 1 ? " day" : " days"));
        tvTodayGoal.setText("Today: " + todayCount + " sessions");

        List<BarEntry> entries = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            entries.add(new BarEntry(i, last7Counts[i]));
        }
        BarDataSet dataSet = new BarDataSet(entries, "Sessions/Day");
        dataSet.setColor(Color.parseColor("#0D9CFF"));
        dataSet.setValueTextColor(Color.WHITE);
        chartConsistency.setData(new BarData(dataSet));
        chartConsistency.getXAxis().setValueFormatter(
                new IndexAxisValueFormatter(
                        new String[]{"-6d", "-5d", "-4d", "-3d",
                                "-2d", "Yest", "Today"}));
        chartConsistency.getXAxis().setGranularity(1f);
        chartConsistency.invalidate();
    }

    private void updateRomExerciseOptions(
            List<SupabaseModels.RomMeasurementResponse> measurements) {
        Set<String> uniqueIds = new LinkedHashSet<>();
        for (SupabaseModels.RomMeasurementResponse measurement : measurements) {
            if (measurement != null && measurement.bestAngleDeg != null
                    && measurement.exerciseId != null
                    && !measurement.exerciseId.trim().isEmpty()) {
                uniqueIds.add(measurement.exerciseId);
            }
        }

        List<String> ids = new ArrayList<>(uniqueIds);
        Collections.sort(ids, Comparator.comparing(this::exerciseDisplayName));
        String previouslySelected = selectedRomExerciseId;
        replacingRomOptions = true;
        romExerciseIds.clear();
        romExerciseIds.addAll(ids);
        romExerciseAdapter.clear();
        for (String id : ids) {
            romExerciseAdapter.add(exerciseDisplayName(id));
        }

        if (ids.isEmpty()) {
            selectedRomExerciseId = null;
            spinnerRomExercise.setEnabled(false);
            replacingRomOptions = false;
            chartRomHistory.clear();
            chartRomHistory.setNoDataText("No range-of-motion data yet.");
            chartRomHistory.invalidate();
            clearRomTargetLine();
            tvRomHistoryStatus.setText(
                    "No range of motion data yet. Do a camera session or analyse a photo.");
            tvRomHistoryStatus.setTextColor(
                    requireContext().getColor(R.color.ns_text_secondary));
            tvRomInsight.setText("Not enough data yet");
            tvRomCompensation.setText("");
            return;
        }

        selectedRomExerciseId = ids.contains(previouslySelected)
                ? previouslySelected : ids.get(0);
        spinnerRomExercise.setEnabled(true);
        spinnerRomExercise.setSelection(ids.indexOf(selectedRomExerciseId));
        replacingRomOptions = false;
        renderSelectedRomHistory();
    }

    private String exerciseDisplayName(String exerciseId) {
        for (Exercise exercise : ExerciseCatalog.getDefaultExercises()) {
            if (exercise.id.equals(exerciseId)) {
                return exercise.title;
            }
        }
        return exerciseId.replace('_', ' ').replace('-', ' ');
    }

    private void renderSelectedRomHistory() {
        if (selectedRomExerciseId == null || chartRomHistory == null) {
            return;
        }
        List<SupabaseModels.RomMeasurementResponse> selectedMeasurements =
                new ArrayList<>();
        int invalidTimestampCount = 0;
        for (SupabaseModels.RomMeasurementResponse measurement
                : cachedRomMeasurements) {
            if (measurement == null || measurement.bestAngleDeg == null
                    || !selectedRomExerciseId.equals(measurement.exerciseId)) {
                continue;
            }
            if (parseSessionMillis(measurement.measuredAt) == null) {
                invalidTimestampCount++;
            } else {
                selectedMeasurements.add(measurement);
            }
        }
        Collections.sort(selectedMeasurements,
                Comparator.comparingLong(measurement ->
                        parseSessionMillis(measurement.measuredAt)));

        if (selectedMeasurements.isEmpty()) {
            chartRomHistory.clear();
            chartRomHistory.setNoDataText("No valid ROM measurements yet.");
            chartRomHistory.invalidate();
            clearRomTargetLine();
            tvRomHistoryStatus.setText(
                    invalidTimestampCount > 0
                            ? "ROM sessions were returned, but their dates are invalid."
                            : "Not enough data yet.");
            tvRomHistoryStatus.setTextColor(
                    requireContext().getColor(invalidTimestampCount > 0
                            ? R.color.ns_warning : R.color.ns_text_secondary));
            tvRomInsight.setText("Not enough data yet");
            tvRomCompensation.setText("");
            return;
        }

        List<Entry> cameraEntries = new ArrayList<>();
        List<Entry> photoEntries = new ArrayList<>();
        List<String> dateLabels = new ArrayList<>();
        int flaggedMeasurements = 0;
        int cameraCount = 0;
        int photoCount = 0;
        Float latestTarget = null;
        for (int index = 0; index < selectedMeasurements.size(); index++) {
            SupabaseModels.RomMeasurementResponse measurement =
                    selectedMeasurements.get(index);
            Entry entry = new Entry(index, measurement.bestAngleDeg);
            if ("gallery_photo".equals(measurement.source)) {
                photoEntries.add(entry);
                photoCount++;
            } else {
                cameraEntries.add(entry);
                cameraCount++;
            }
            dateLabels.add(ROM_DATE_FORMAT.format(
                    Instant.ofEpochMilli(
                            parseSessionMillis(measurement.measuredAt))));
            if (measurement.compensationFlag) {
                flaggedMeasurements++;
            }
            if (measurement.targetAngleDeg != null) {
                latestTarget = measurement.targetAngleDeg;
            }
        }

        List<ILineDataSet> dataSets = new ArrayList<>();
        if (!cameraEntries.isEmpty()) {
            LineDataSet cameraSet =
                    new LineDataSet(cameraEntries, "Camera live");
            cameraSet.setColor(Color.parseColor("#00BFA5"));
            cameraSet.setCircleColor(Color.parseColor("#00BFA5"));
            cameraSet.setLineWidth(2.5f);
            cameraSet.setCircleRadius(4f);
            cameraSet.setDrawValues(false);
            dataSets.add(cameraSet);
        }
        if (!photoEntries.isEmpty()) {
            LineDataSet photoSet =
                    new LineDataSet(photoEntries, "Gallery photo");
            photoSet.setColor(Color.parseColor("#FFC857"));
            photoSet.setCircleColor(Color.parseColor("#FFC857"));
            photoSet.setCircleHoleColor(Color.parseColor("#121B2A"));
            photoSet.setDrawCircleHole(true);
            photoSet.setLineWidth(0f);
            photoSet.setCircleRadius(5f);
            photoSet.setDrawValues(false);
            dataSets.add(photoSet);
        }
        chartRomHistory.setData(new LineData(dataSets));
        chartRomHistory.getXAxis().setValueFormatter(
                new IndexAxisValueFormatter(dateLabels));
        chartRomHistory.getXAxis().setGranularity(1f);
        chartRomHistory.getXAxis().setGranularityEnabled(true);
        chartRomHistory.getXAxis().setLabelCount(
                Math.min(6, dateLabels.size()), false);
        chartRomHistory.getAxisLeft().setAxisMinimum(0f);
        chartRomHistory.getAxisLeft().setValueFormatter(new ValueFormatter() {
            @Override
            public String getFormattedValue(float value) {
                return String.format(Locale.US, "%.0f°", value);
            }
        });
        YAxis leftAxis = chartRomHistory.getAxisLeft();
        if (romTargetLine != null) {
            leftAxis.removeLimitLine(romTargetLine);
            romTargetLine = null;
        }
        if (latestTarget != null) {
            romTargetLine = new LimitLine(latestTarget, "Target");
            romTargetLine.setLineColor(Color.parseColor("#FF6B6B"));
            romTargetLine.setTextColor(Color.parseColor("#FF6B6B"));
            romTargetLine.setLineWidth(1.5f);
            leftAxis.addLimitLine(romTargetLine);
        }
        chartRomHistory.notifyDataSetChanged();
        chartRomHistory.invalidate();

        String sessionsLabel = selectedMeasurements.size() + " ROM measurements"
                + " · camera " + cameraCount + " · gallery " + photoCount;
        String liveSuffix = invalidTimestampCount == 0
                ? " · Realtime"
                : " · Live; " + invalidTimestampCount
                + " invalid date(s) skipped";
        tvRomHistoryStatus.setText(sessionsLabel + liveSuffix);
        tvRomHistoryStatus.setTextColor(requireContext().getColor(
                invalidTimestampCount == 0
                        ? R.color.ns_text_secondary : R.color.ns_warning));
        tvRomInsight.setText(RomTrendInsight.fromMeasurements(
                selectedMeasurements));
        tvRomCompensation.setText(flaggedMeasurements == 0
                ? "No compensation warning recorded."
                : "Torso-lean compensation was flagged in "
                + flaggedMeasurements + " of " + selectedMeasurements.size()
                + " measurements. These measurements are estimates.");
        chartRomHistory.getLegend().setEnabled(true);
        chartRomHistory.getLegend().setTextColor(Color.WHITE);
    }

    @Nullable
    private Long parseSessionMillis(@Nullable String measuredAt) {
        if (measuredAt == null) {
            return null;
        }
        try {
            return Instant.parse(measuredAt).toEpochMilli();
        } catch (DateTimeException error) {
            return null;
        }
    }

    private void clearRomTargetLine() {
        if (romTargetLine != null && chartRomHistory != null) {
            chartRomHistory.getAxisLeft().removeLimitLine(romTargetLine);
            romTargetLine = null;
        }
    }

    private void showError(String message) {
        if (!isAdded()) {
            return;
        }
        requireActivity().runOnUiThread(() -> {
            if (tvStateBanner == null || !isAdded()) {
                return;
            }
            tvStateBanner.setText(message);
            tvStateBanner.setVisibility(View.VISIBLE);
        });
    }

    private void showRomError(String message) {
        if (tvRomHistoryStatus == null || !isAdded()) {
            return;
        }
        requireActivity().runOnUiThread(() -> {
            if (tvRomHistoryStatus == null || !isAdded()) {
                return;
            }
            tvRomHistoryStatus.setText(message);
            tvRomHistoryStatus.setTextColor(
                    requireContext().getColor(R.color.ns_warning));
        });
    }

    private void unsubscribe(RealtimeSubscription subscription) {
        if (subscription != null) subscription.unsubscribe();
    }

    private long dayKey(long millis) {
        return millis / (24L * 60L * 60L * 1000L);
    }

    private void styleChart(com.github.mikephil.charting.charts.BarLineChartBase<?> chart) {
        chart.getDescription().setEnabled(false);
        chart.getLegend().setTextColor(Color.WHITE);
        chart.getXAxis().setTextColor(Color.LTGRAY);
        chart.getXAxis().setPosition(XAxis.XAxisPosition.BOTTOM);
        chart.getAxisLeft().setTextColor(Color.LTGRAY);
        chart.getAxisRight().setEnabled(false);
        chart.setNoDataText("Waiting for data...");
        chart.setNoDataTextColor(Color.LTGRAY);
    }
}
