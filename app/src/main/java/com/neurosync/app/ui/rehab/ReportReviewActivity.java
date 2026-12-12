package com.neurosync.app.ui.rehab;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.textfield.TextInputEditText;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.DoctorReportsRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;

import java.util.HashMap;
import java.util.Map;

public class ReportReviewActivity extends BaseNeuroSyncActivity {

    public static final String EXTRA_REPORT_ID = "report_id";
    private static final String TAG = "NeuroSyncReportReview";

    private TextView tvMetadata, tvStatus;
    private MaterialButton btnOpen, btnConfirm;
    private TextInputEditText etSystolic, etDiastolic, etBloodSugar,
            etCholesterol, etNihss, etMobility, etMotor,
            etMedications, etDiagnosis, etDoctorNotes;
    private String reportId;
    private String storagePath;
    private String doctorName;
    private String reportDate;
    private boolean fieldsPopulated;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_report_review);
        tvMetadata = findViewById(R.id.tvReportReviewMetadata);
        tvStatus = findViewById(R.id.tvExtractionStatus);
        btnOpen = findViewById(R.id.btnOpenSourceReport);
        btnConfirm = findViewById(R.id.btnConfirmReportValues);
        etSystolic = findViewById(R.id.etReviewSystolicBp);
        etDiastolic = findViewById(R.id.etReviewDiastolicBp);
        etBloodSugar = findViewById(R.id.etReviewBloodSugar);
        etCholesterol = findViewById(R.id.etReviewCholesterol);
        etNihss = findViewById(R.id.etReviewNihss);
        etMobility = findViewById(R.id.etReviewMobility);
        etMotor = findViewById(R.id.etReviewMotor);
        etMedications = findViewById(R.id.etReviewMedications);
        etDiagnosis = findViewById(R.id.etReviewDiagnosis);
        etDoctorNotes = findViewById(R.id.etReviewDoctorNotes);

        reportId = getIntent().getStringExtra(EXTRA_REPORT_ID);
        if (reportId == null || reportId.trim().isEmpty()) {
            Toast.makeText(this, "Report could not be opened.",
                    Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        btnOpen.setOnClickListener(v -> openSourceReport());
        btnConfirm.setOnClickListener(v -> saveReviewedValues());
    }

    @Override
    protected void onStart() {
        super.onStart();
        RepositoryProvider.doctorReports().getReport(
                reportId,
                new DoctorReportsRepository.Callback<
                        SupabaseModels.DoctorReportResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.DoctorReportResponse report) {
                        doctorName = report.doctorName;
                        reportDate = report.reportDate;
                        storagePath = report.storagePath;
                        tvMetadata.setText(
                                (doctorName == null
                                        || doctorName.trim().isEmpty()
                                        ? "Doctor not specified"
                                        : doctorName)
                                        + (reportDate == null
                                        ? "" : "  •  " + reportDate));
                        tvStatus.setText(report.verified
                                ? "Reviewed and confirmed"
                                : "Enter or correct values, then confirm.");
                        if (!fieldsPopulated
                                && report.extractedValues != null) {
                            populateFields(report.extractedValues);
                            fieldsPopulated = true;
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not load report", error);
                        tvStatus.setText("Could not load report: "
                                + error.getLocalizedMessage());
                        Toast.makeText(
                                ReportReviewActivity.this,
                                "Report could not be loaded.",
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }

    private void populateFields(Map<String, Object> data) {
        setNumericText(etSystolic, data.get("systolicBp"));
        setNumericText(etDiastolic, data.get("diastolicBp"));
        setNumericText(etBloodSugar, data.get("bloodSugarMgDl"));
        setNumericText(etCholesterol, data.get("cholesterolMgDl"));
        setNumericText(etNihss, data.get("nihssScore"));
        setNumericText(etMobility, data.get("mobilityScore"));
        setNumericText(etMotor, data.get("motorScore"));
        setText(etMedications, data.get("medications"));
        setText(etDiagnosis, data.get("diagnosis"));
        setText(etDoctorNotes, data.get("doctorNotes"));
    }

    private void setNumericText(TextInputEditText editText, Object value) {
        if (value instanceof Number) {
            editText.setText(String.valueOf(((Number) value).doubleValue()));
        }
    }

    private void setText(TextInputEditText editText, Object value) {
        if (value instanceof String) editText.setText((String) value);
    }

    private void saveReviewedValues() {
        Map<String, Object> values = new HashMap<>();
        if (!addNumber(values, "systolicBp", etSystolic, 50, 260)
                || !addNumber(values, "diastolicBp", etDiastolic, 30, 160)
                || !addNumber(values, "bloodSugarMgDl",
                etBloodSugar, 20, 600)
                || !addNumber(values, "cholesterolMgDl",
                etCholesterol, 50, 1000)
                || !addNumber(values, "nihssScore", etNihss, 0, 42)
                || !addNumber(values, "mobilityScore", etMobility, 0, 100)
                || !addNumber(values, "motorScore", etMotor, 0, 100)) {
            Toast.makeText(
                    this,
                    "Correct the highlighted values.",
                    Toast.LENGTH_LONG).show();
            return;
        }
        addText(values, "medications", etMedications);
        addText(values, "diagnosis", etDiagnosis);
        addText(values, "doctorNotes", etDoctorNotes);

        btnConfirm.setEnabled(false);
        tvStatus.setText("Saving confirmed values...");
        RepositoryProvider.doctorReports().updateReport(
                reportId,
                new SupabaseModels.DoctorReportUpdateRequest(
                        doctorName == null ? "" : doctorName,
                        reportDate == null ? "" : reportDate,
                        values,
                        true,
                        "verified"
                ),
                new DoctorReportsRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        btnConfirm.setEnabled(true);
                        tvStatus.setText("Values confirmed.");
                        Toast.makeText(
                                ReportReviewActivity.this,
                                "Report values confirmed.",
                                Toast.LENGTH_LONG).show();
                    }

                    @Override
                    public void onError(Exception error) {
                        Log.e(TAG, "Could not save report values", error);
                        btnConfirm.setEnabled(true);
                        tvStatus.setText("Could not save values: "
                                + error.getLocalizedMessage());
                    }
                }
        );
    }

    private boolean addNumber(Map<String, Object> values,
                              String key,
                              TextInputEditText editText,
                              double min,
                              double max) {
        String text = editText.getText() == null
                ? "" : editText.getText().toString().trim();
        if (text.isEmpty()) {
            editText.setError(null);
            return true;
        }
        try {
            double value = Double.parseDouble(text);
            if (!Double.isFinite(value) || value < min || value > max) {
                throw new NumberFormatException();
            }
            editText.setError(null);
            values.put(key, value);
            return true;
        } catch (Exception error) {
            editText.setError("Enter a value from " + min + " to " + max + ".");
            return false;
        }
    }

    private void addText(Map<String, Object> values,
                         String key,
                         TextInputEditText editText) {
        String text = editText.getText() == null
                ? "" : editText.getText().toString().trim();
        if (!text.isEmpty()) values.put(key, text);
    }

    private void openSourceReport() {
        if (storagePath == null) {
            Toast.makeText(this, "Source report is unavailable.",
                    Toast.LENGTH_LONG).show();
            return;
        }
        RepositoryProvider.doctorReports().createSignedUrl(
                storagePath,
                new DoctorReportsRepository.Callback<String>() {
                    @Override
                    public void onSuccess(String url) {
                        try {
                            startActivity(new Intent(
                                    Intent.ACTION_VIEW,
                                    Uri.parse(url)));
                        } catch (ActivityNotFoundException error) {
                            Toast.makeText(
                                    ReportReviewActivity.this,
                                    "No app can open this report.",
                                    Toast.LENGTH_LONG).show();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        Toast.makeText(
                                ReportReviewActivity.this,
                                "Could not open report: "
                                        + error.getLocalizedMessage(),
                                Toast.LENGTH_LONG).show();
                    }
                }
        );
    }
}
