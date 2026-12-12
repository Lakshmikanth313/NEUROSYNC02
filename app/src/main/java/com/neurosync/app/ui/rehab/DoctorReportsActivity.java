package com.neurosync.app.ui.rehab;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;

import com.github.mikephil.charting.charts.LineChart;
import com.github.mikephil.charting.components.XAxis;
import com.github.mikephil.charting.data.Entry;
import com.github.mikephil.charting.data.LineData;
import com.github.mikephil.charting.data.LineDataSet;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.textfield.TextInputEditText;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.DoctorReportsRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;
import com.neurosync.app.utils.DoctorReportPdfExporter;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DoctorReportsActivity extends BaseNeuroSyncActivity {

    private static final String TAG = "NeuroSyncReports";
    private static final int MAX_REPORT_BYTES = 10 * 1024 * 1024;
    private static final String STATE_CAMERA_URI = "camera_uri";

    private TextInputEditText etDoctorName, etReportDate;
    private TextView tvStatus;
    private ProgressBar progressUpload;
    private LinearLayout llTimeline;
    private LineChart chartReportValues;
    private MaterialButton btnChoose, btnCamera, btnExportPdf;
    private RealtimeSubscription reportsSubscription;
    private final ExecutorService fileExecutor =
            Executors.newSingleThreadExecutor();
    private Uri cameraUri;
    private ActivityResultLauncher<String[]> filePicker;
    private ActivityResultLauncher<Intent> cameraLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_doctor_reports);
        etDoctorName = findViewById(R.id.etReportDoctorName);
        etReportDate = findViewById(R.id.etReportDate);
        tvStatus = findViewById(R.id.tvReportUploadStatus);
        progressUpload = findViewById(R.id.progressReportUpload);
        llTimeline = findViewById(R.id.llReportTimeline);
        chartReportValues = findViewById(R.id.chartReportValues);
        btnChoose = findViewById(R.id.btnChooseReport);
        btnCamera = findViewById(R.id.btnCaptureReport);
        btnExportPdf = findViewById(R.id.btnExportReportsPdf);
        configureReportChart();
        etReportDate.setText(new SimpleDateFormat(
                "yyyy-MM-dd", Locale.US).format(new Date()));

        filePicker = registerForActivityResult(
                new ActivityResultContracts.OpenDocument(),
                uri -> {
                    if (uri != null) uploadSelectedFile(uri, null);
                });
        cameraLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK
                            && cameraUri != null) {
                        uploadSelectedFile(cameraUri, "image/jpeg");
                    } else {
                        tvStatus.setText("Camera capture was cancelled.");
                    }
                });
        if (savedInstanceState != null
                && savedInstanceState.containsKey(STATE_CAMERA_URI)) {
            cameraUri = Uri.parse(
                    savedInstanceState.getString(STATE_CAMERA_URI));
        }

        btnChoose.setOnClickListener(v ->
                filePicker.launch(new String[]{"application/pdf", "image/*"}));
        btnCamera.setOnClickListener(v -> capturePhoto());
        btnExportPdf.setOnClickListener(v -> exportPdf());
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (cameraUri != null) {
            outState.putString(STATE_CAMERA_URI, cameraUri.toString());
        }
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onStart() {
        super.onStart();
        loadReports();
        String patientId = RepositoryProvider.auth().currentUserId();
        if (patientId == null) {
            tvStatus.setText("Sign in to manage doctor reports.");
            return;
        }
        reportsSubscription =
                RepositoryProvider.doctorReports().subscribe(
                        new DoctorReportsRepository.Callback<
                                RealtimeChange>() {
                            @Override
                            public void onSuccess(RealtimeChange change) {
                                loadReports();
                            }

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Report subscription failed", error);
                                tvStatus.setText("Live report updates unavailable.");
                            }
                        },
                        new DoctorReportsRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                Log.e(TAG, "Report subscription failed", error);
                            }
                        }
                );
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (reportsSubscription != null) {
            reportsSubscription.unsubscribe();
            reportsSubscription = null;
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        fileExecutor.shutdown();
    }

    private void capturePhoto() {
        try {
            File external = getExternalFilesDir(null);
            File reportsDir = new File(
                    external != null ? external : getFilesDir(), "reports");
            if (!reportsDir.exists() && !reportsDir.mkdirs()) {
                throw new IllegalStateException(
                        "Could not create temporary report folder.");
            }
            File photo = File.createTempFile(
                    "neurosync-report-", ".jpg", reportsDir);
            cameraUri = FileProvider.getUriForFile(
                    this,
                    getPackageName() + ".fileprovider",
                    photo);
            Intent intent = new Intent(
                    android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(
                    android.provider.MediaStore.EXTRA_OUTPUT, cameraUri);
            intent.addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            cameraLauncher.launch(intent);
        } catch (ActivityNotFoundException error) {
            Log.e(TAG, "No camera application is available.", error);
            Toast.makeText(
                    this,
                    "No camera app is available. Choose an existing file.",
                    Toast.LENGTH_LONG).show();
        } catch (Exception error) {
            Log.e(TAG, "Could not start camera capture.", error);
            Toast.makeText(
                    this,
                    "Could not open camera: " + error.getLocalizedMessage(),
                    Toast.LENGTH_LONG).show();
        }
    }

    private void uploadSelectedFile(Uri uri, String forcedType) {
        String doctorName = textOf(etDoctorName);
        String reportDate = textOf(etReportDate);
        etDoctorName.setError(null);
        etReportDate.setError(null);
        if (doctorName.length() > 200) {
            etDoctorName.setError(
                    "Doctor name must be 200 characters or fewer.");
            return;
        }
        if (!isValidDate(reportDate)) {
            etReportDate.setError(
                    "Enter a real date in yyyy-MM-dd format.");
            return;
        }
        setUploadBusy(true);
        fileExecutor.execute(() -> readAndUpload(
                uri, forcedType, doctorName, reportDate));
    }

    private void readAndUpload(Uri uri, String forcedType,
                               String doctorName, String reportDate) {
        try {
            String contentType = forcedType != null
                    ? forcedType : getContentResolver().getType(uri);
            if (contentType == null) {
                throw new IllegalArgumentException(
                        "The selected file type could not be identified.");
            }
            contentType = contentType.toLowerCase(Locale.US);
            if (!isSupportedType(contentType)) {
                throw new IllegalArgumentException(
                        "Choose a PDF, JPEG, PNG, or WebP report.");
            }

            byte[] bytes;
            try (InputStream input =
                         getContentResolver().openInputStream(uri);
                 ByteArrayOutputStream output =
                         new ByteArrayOutputStream()) {
                if (input == null) {
                    throw new IllegalArgumentException(
                            "The selected file could not be opened.");
                }
                byte[] buffer = new byte[8192];
                int count;
                int total = 0;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > MAX_REPORT_BYTES) {
                        throw new IllegalArgumentException(
                                "Report files must be 10 MB or smaller.");
                    }
                    output.write(buffer, 0, count);
                }
                bytes = output.toByteArray();
            }
            if (bytes.length == 0) {
                throw new IllegalArgumentException(
                        "The selected report is empty.");
            }
            String finalType = contentType;
            runOnUiThread(() -> uploadBytes(
                    bytes, finalType, doctorName, reportDate));
        } catch (Exception error) {
            Log.e(TAG, "Could not read selected report", error);
            runOnUiThread(() -> {
                setUploadBusy(false);
                tvStatus.setText(error.getLocalizedMessage());
                Toast.makeText(
                        this,
                        error.getLocalizedMessage(),
                        Toast.LENGTH_LONG).show();
            });
        }
    }

    private void uploadBytes(byte[] bytes, String contentType,
                             String doctorName, String reportDate) {
        tvStatus.setText("Uploading private report...");
        RepositoryProvider.doctorReports().upload(
                bytes,
                contentType,
                doctorName,
                reportDate,
                new DoctorReportsRepository.Callback<String>() {
                    @Override
                    public void onSuccess(String reportId) {
                        setUploadBusy(false);
                        tvStatus.setText(
                                "Upload complete. Enter report values manually.");
                        Intent intent = new Intent(
                                DoctorReportsActivity.this,
                                ReportReviewActivity.class);
                        intent.putExtra(
                                ReportReviewActivity.EXTRA_REPORT_ID,
                                reportId);
                        startActivity(intent);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not upload report", error);
                        setUploadBusy(false);
                        tvStatus.setText("Upload failed: "
                                + error.getLocalizedMessage());
                        Toast.makeText(
                                DoctorReportsActivity.this,
                                "Report upload failed.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void loadReports() {
        RepositoryProvider.doctorReports().getReports(
                new DoctorReportsRepository.Callback<
                        List<SupabaseModels.DoctorReportResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.DoctorReportResponse> reports) {
                        renderReports(reports);
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load reports", error);
                        tvStatus.setText("Could not load report timeline: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    private void exportPdf() {
        RepositoryProvider.doctorReports().getReports(
                new DoctorReportsRepository.Callback<
                        List<SupabaseModels.DoctorReportResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.DoctorReportResponse> reports) {
                        DoctorReportPdfExporter.export(
                                DoctorReportsActivity.this,
                                reports,
                                new DoctorReportPdfExporter.Callback() {
                                    @Override
                                    public void onSuccess(Uri uri) {
                                        Intent share = new Intent(
                                                Intent.ACTION_SEND);
                                        share.setType("application/pdf");
                                        share.putExtra(
                                                Intent.EXTRA_STREAM, uri);
                                        share.addFlags(
                                                Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                        startActivity(Intent.createChooser(
                                                share,
                                                "Share Doctor Reports PDF"));
                                    }

                                    @Override
                                    public void onError(Exception error) {
                                        Toast.makeText(
                                                DoctorReportsActivity.this,
                                                "PDF export failed: "
                                                        + error.getLocalizedMessage(),
                                                Toast.LENGTH_LONG).show();
                                    }
                                }
                        );
                    }

                    @Override
                    public void onError(Exception error) {
                        Toast.makeText(
                                DoctorReportsActivity.this,
                                "Could not load reports for PDF.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void configureReportChart() {
        chartReportValues.getDescription().setEnabled(false);
        chartReportValues.getLegend().setTextColor(Color.WHITE);
        chartReportValues.getXAxis().setPosition(
                XAxis.XAxisPosition.BOTTOM);
        chartReportValues.getXAxis().setTextColor(Color.LTGRAY);
        chartReportValues.getAxisLeft().setTextColor(Color.LTGRAY);
        chartReportValues.getAxisRight().setEnabled(false);
        chartReportValues.setNoDataText(
                "No reviewed blood pressure values yet.");
        chartReportValues.setNoDataTextColor(Color.LTGRAY);
    }

    private void renderReports(
            List<SupabaseModels.DoctorReportResponse> reports) {
        List<SupabaseModels.DoctorReportResponse> chronological =
                new ArrayList<>(reports);
        Collections.reverse(chronological);
        renderReportChart(chronological);
        llTimeline.removeAllViews();
        if (chronological.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("No reports uploaded yet.");
            empty.setTextColor(getColor(R.color.ns_text_secondary));
            empty.setPadding(8, 12, 8, 12);
            llTimeline.addView(empty);
            return;
        }

        for (SupabaseModels.DoctorReportResponse report : chronological) {
            MaterialCardView card = new MaterialCardView(this);
            LinearLayout.LayoutParams params =
                    new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT);
            params.bottomMargin = 10;
            card.setLayoutParams(params);
            card.setCardBackgroundColor(getColor(R.color.ns_card_surface));
            card.setClickable(true);
            card.setFocusable(true);

            LinearLayout content = new LinearLayout(this);
            content.setOrientation(LinearLayout.VERTICAL);
            content.setPadding(18, 16, 18, 16);
            TextView title = new TextView(this);
            title.setText(report.doctorName == null
                    || report.doctorName.trim().isEmpty()
                    ? "Doctor report" : report.doctorName);
            title.setTextColor(getColor(R.color.ns_text_primary));
            title.setTextSize(16);
            title.setGravity(Gravity.START);
            TextView subtitle = new TextView(this);
            subtitle.setText((report.reportDate == null
                    ? "" : report.reportDate + "  •  ")
                    + (report.verified
                    ? "Reviewed and confirmed"
                    : statusText(report.extractionStatus)));
            subtitle.setTextColor(getColor(R.color.ns_text_secondary));
            subtitle.setTextSize(13);
            content.addView(title);
            content.addView(subtitle);
            card.addView(content);
            card.setOnClickListener(v -> {
                Intent intent = new Intent(
                        this, ReportReviewActivity.class);
                intent.putExtra(
                        ReportReviewActivity.EXTRA_REPORT_ID,
                        report.id);
                startActivity(intent);
            });
            llTimeline.addView(card);
        }
    }

    private void renderReportChart(
            List<SupabaseModels.DoctorReportResponse> reports) {
        List<Entry> systolic = new ArrayList<>();
        List<Entry> diastolic = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (SupabaseModels.DoctorReportResponse report : reports) {
            if (!report.verified) continue;
            Map<String, Object> values = report.extractedValues;
            if (values == null) continue;
            Object systolicValue = values.get("systolicBp");
            Object diastolicValue = values.get("diastolicBp");
            if (!(systolicValue instanceof Number)
                    && !(diastolicValue instanceof Number)) continue;
            int x = labels.size();
            labels.add(report.reportDate == null
                    ? report.id : report.reportDate);
            if (systolicValue instanceof Number) {
                systolic.add(new Entry(
                        x, ((Number) systolicValue).floatValue()));
            }
            if (diastolicValue instanceof Number) {
                diastolic.add(new Entry(
                        x, ((Number) diastolicValue).floatValue()));
            }
        }
        LineData data = new LineData();
        if (!systolic.isEmpty()) {
            data.addDataSet(reportLine(
                    systolic, "Systolic", Color.parseColor("#FFAB00")));
        }
        if (!diastolic.isEmpty()) {
            data.addDataSet(reportLine(
                    diastolic, "Diastolic", Color.parseColor("#0D9CFF")));
        }
        chartReportValues.setData(data);
        chartReportValues.getXAxis().setValueFormatter(
                new IndexAxisValueFormatter(labels));
        chartReportValues.getXAxis().setGranularity(1f);
        chartReportValues.invalidate();
    }

    private LineDataSet reportLine(List<Entry> entries,
                                   String label,
                                   int color) {
        LineDataSet dataSet = new LineDataSet(entries, label);
        dataSet.setColor(color);
        dataSet.setCircleColor(color);
        dataSet.setLineWidth(2f);
        dataSet.setValueTextColor(Color.WHITE);
        return dataSet;
    }

    private String statusText(String status) {
        if ("manual_required".equals(status)) return "Manual entry required";
        if ("processing".equals(status)) return "Processing";
        if ("review_required".equals(status)) return "Review values";
        return "Uploaded";
    }

    private boolean isSupportedType(String contentType) {
        return "application/pdf".equals(contentType)
                || "image/jpeg".equals(contentType)
                || "image/png".equals(contentType)
                || "image/webp".equals(contentType);
    }

    private String textOf(TextInputEditText editText) {
        return editText.getText() == null
                ? "" : editText.getText().toString().trim();
    }

    private boolean isValidDate(String value) {
        if (!value.matches("\\d{4}-\\d{2}-\\d{2}")) return false;
        SimpleDateFormat formatter =
                new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        formatter.setLenient(false);
        try {
            return formatter.parse(value) != null;
        } catch (Exception error) {
            return false;
        }
    }

    private void setUploadBusy(boolean busy) {
        btnChoose.setEnabled(!busy);
        btnCamera.setEnabled(!busy);
        progressUpload.setVisibility(
                busy ? ProgressBar.VISIBLE : ProgressBar.GONE);
        if (!busy) progressUpload.setProgress(0);
    }
}
