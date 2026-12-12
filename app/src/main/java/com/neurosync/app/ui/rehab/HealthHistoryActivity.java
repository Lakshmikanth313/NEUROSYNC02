package com.neurosync.app.ui.rehab;

import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;
import android.widget.Toast;

import com.github.mikephil.charting.charts.LineChart;
import com.github.mikephil.charting.components.XAxis;
import com.github.mikephil.charting.data.Entry;
import com.github.mikephil.charting.data.LineData;
import com.github.mikephil.charting.data.LineDataSet;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.DailyLogRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public class HealthHistoryActivity extends BaseNeuroSyncActivity {

    private static final String TAG = "NeuroSyncHealthHistory";
    private LineChart chart;
    private TextView tvState;
    private TextView tvEntries;
    private RealtimeSubscription dailyLogsSubscription;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_health_history);
        chart = findViewById(R.id.chartHealthHistory);
        tvState = findViewById(R.id.tvHealthHistoryState);
        tvEntries = findViewById(R.id.tvHealthHistoryEntries);
        configureChart();
    }

    @Override
    protected void onStart() {
        super.onStart();
        loadHistory();
        String patientId = RepositoryProvider.auth().currentUserId();
        if (patientId == null) {
            tvState.setText("Sign in to view daily logs.");
            return;
        }
        dailyLogsSubscription = RepositoryProvider.dailyLogs().subscribe(
                patientId,
                new DailyLogRepository.Callback<RealtimeChange>() {
                    @Override
                    public void onSuccess(RealtimeChange result) {
                        loadHistory();
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Daily log Realtime failed", error);
                        tvState.setText("Live updates unavailable: "
                                + error.getLocalizedMessage());
                    }
                },
                new DailyLogRepository.Callback<Exception>() {
                    @Override
                    public void onSuccess(Exception result) {}

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Daily log subscription failed", error);
                        tvState.setText("Live updates unavailable: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (dailyLogsSubscription != null) {
            dailyLogsSubscription.unsubscribe();
            dailyLogsSubscription = null;
        }
    }

    private void loadHistory() {
        RepositoryProvider.dailyLogs().getLast30(
                new DailyLogRepository.Callback<
                        List<SupabaseModels.DailyLogResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.DailyLogResponse> logs) {
                        renderHistory(logs);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load daily logs", error);
                        tvState.setText("Could not load daily logs: "
                                + error.getLocalizedMessage());
                        Toast.makeText(
                                HealthHistoryActivity.this,
                                "Daily history failed to load.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void configureChart() {
        chart.getDescription().setEnabled(false);
        chart.getLegend().setTextColor(Color.WHITE);
        chart.getXAxis().setPosition(XAxis.XAxisPosition.BOTTOM);
        chart.getXAxis().setTextColor(Color.LTGRAY);
        chart.getAxisLeft().setTextColor(Color.LTGRAY);
        chart.getAxisRight().setEnabled(false);
        chart.setNoDataText("No daily logs yet.");
        chart.setNoDataTextColor(Color.LTGRAY);
    }

    private void renderHistory(List<SupabaseModels.DailyLogResponse> logs) {
        if (logs.isEmpty()) {
            tvState.setText("No daily logs yet.");
            tvEntries.setText("");
            chart.clear();
            return;
        }

        List<SupabaseModels.DailyLogResponse> chronological =
                new ArrayList<>(logs);
        Collections.reverse(chronological);
        List<Entry> mobility = new ArrayList<>();
        List<Entry> pain = new ArrayList<>();
        List<Entry> fatigue = new ArrayList<>();
        List<Entry> spasticity = new ArrayList<>();
        List<Entry> mood = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        StringBuilder text = new StringBuilder();

        for (int i = 0; i < chronological.size(); i++) {
            SupabaseModels.DailyLogResponse log = chronological.get(i);
            labels.add(log.logDate);
            mobility.add(new Entry(i, log.mobility));
            pain.add(new Entry(i, log.pain));
            fatigue.add(new Entry(i, log.fatigue));
            spasticity.add(new Entry(i, log.spasticity));
            mood.add(new Entry(i, log.moodFocus));
            text.append(log.logDate)
                    .append("  |  sleep ").append(
                            String.format(Locale.US, "%.1f", log.sleepHours))
                    .append(" h")
                    .append("  |  meds ")
                    .append(log.medicationTaken ? "yes" : "no")
                    .append("  |  mobility ").append(log.mobility)
                    .append("  |  pain ").append(log.pain)
                    .append("  |  fatigue ").append(log.fatigue)
                    .append("  |  spasticity ").append(log.spasticity)
                    .append("  |  mood/focus ").append(log.moodFocus)
                    .append("  |  assistance ").append(log.assistance)
                    .append('\n');
        }

        tvState.setText("Showing " + chronological.size() + " daily logs.");
        tvEntries.setText(text.toString().trim());
        chart.setData(new LineData(
                lineSet(mobility, "Mobility", Color.parseColor("#00BFA5")),
                lineSet(pain, "Pain", Color.parseColor("#FF5252")),
                lineSet(fatigue, "Fatigue", Color.parseColor("#FFAB00")),
                lineSet(spasticity, "Spasticity", Color.parseColor("#7C4DFF")),
                lineSet(mood, "Mood / Focus", Color.parseColor("#0D9CFF"))
        ));
        chart.getXAxis().setValueFormatter(new IndexAxisValueFormatter(labels));
        chart.getXAxis().setGranularity(1f);
        chart.invalidate();
    }

    private LineDataSet lineSet(List<Entry> entries, String label, int color) {
        LineDataSet dataSet = new LineDataSet(entries, label);
        dataSet.setColor(color);
        dataSet.setCircleColor(color);
        dataSet.setLineWidth(2f);
        dataSet.setCircleRadius(3f);
        dataSet.setValueTextColor(Color.WHITE);
        dataSet.setDrawValues(false);
        return dataSet;
    }
}
