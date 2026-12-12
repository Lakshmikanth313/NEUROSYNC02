package com.neurosync.app.ui.rehab;

import android.app.DatePickerDialog;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.exifinterface.media.ExifInterface;

import com.google.android.material.button.MaterialButton;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.pose.Pose;
import com.google.mlkit.vision.pose.PoseDetection;
import com.google.mlkit.vision.pose.PoseDetector;
import com.google.mlkit.vision.pose.PoseDetectorOptionsBase;
import com.google.mlkit.vision.pose.PoseLandmark;
import com.google.mlkit.vision.pose.accurate.AccuratePoseDetectorOptions;
import com.google.android.gms.tasks.Tasks;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.ExerciseSessionRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.SaveResult;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.utils.PoseAngleCalculator;
import com.neurosync.app.utils.PoseExerciseDefinition;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class PhotoRomAnalysisActivity extends AppCompatActivity {

    private static final String TAG = "NeuroSyncPhotoROM";
    public static final String EXTRA_EXERCISE_ID =
            "com.neurosync.app.extra.PHOTO_EXERCISE_ID";
    public static final String EXTRA_EXERCISE_NAME =
            "com.neurosync.app.extra.PHOTO_EXERCISE_NAME";
    private static final int MAX_IMAGE_SIDE = 1280;
    private static final float MIN_CONFIDENCE = 0.55f;

    private final ExecutorService photoExecutor =
            Executors.newSingleThreadExecutor();
    private final Calendar measuredDate = Calendar.getInstance();
    private final List<Uri> selectedUris = new ArrayList<>();
    private ActivityResultLauncher<PickVisualMediaRequest> photoPickerLauncher;
    private ActivityResultLauncher<Uri> takePictureLauncher;
    private PoseDetector poseDetector;
    private PoseExerciseDefinition definition;
    private PhotoPoseOverlayView poseOverlay;
    private TextView tvPhotoStatus;
    private TextView tvPhotoResults;
    private TextView tvPhotoSide;
    private TextView tvPhotoDate;
    private MaterialButton btnSave;
    private MaterialButton btnPickPhotos;
    private MaterialButton btnTakePhoto;
    private MaterialButton btnChangeSide;
    private MaterialButton btnChangeDate;
    private boolean affectedSideLeft = true;
    private boolean processing;
    private boolean saving;
    private boolean measurementFinalized;
    private Float bestAngle;
    private Float averageAngle;
    private Float confidence;
    private Bitmap displayBitmap;
    private Pose displayPose;
    private File captureFile;
    private Uri captureUri;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_photo_rom_analysis);
        poseOverlay = findViewById(R.id.photoPoseOverlay);
        tvPhotoStatus = findViewById(R.id.tvPhotoStatus);
        tvPhotoResults = findViewById(R.id.tvPhotoResults);
        tvPhotoSide = findViewById(R.id.tvPhotoSide);
        tvPhotoDate = findViewById(R.id.tvPhotoDate);
        btnSave = findViewById(R.id.btnSavePhotoMeasurement);
        btnPickPhotos = findViewById(R.id.btnPickRomPhotos);
        btnTakePhoto = findViewById(R.id.btnTakeRomPhoto);
        btnChangeSide = findViewById(R.id.btnChangePhotoSide);
        btnChangeDate = findViewById(R.id.btnChangePhotoDate);

        String exerciseId = getIntent().getStringExtra(EXTRA_EXERCISE_ID);
        String exerciseName = getIntent().getStringExtra(EXTRA_EXERCISE_NAME);
        definition = PoseExerciseDefinition.forExercise(exerciseId);
        if (definition == null) {
            finish();
            return;
        }
        ((TextView) findViewById(R.id.tvPhotoExerciseTitle)).setText(
                exerciseName == null ? definition.displayName : exerciseName);
        refreshDateLabel();
        refreshSideLabel();

        photoPickerLauncher = registerForActivityResult(
                new ActivityResultContracts.PickMultipleVisualMedia(5),
                this::analyzePhotos);
        takePictureLauncher = registerForActivityResult(
                new ActivityResultContracts.TakePicture(),
                saved -> {
                    if (Boolean.TRUE.equals(saved) && captureUri != null) {
                        List<Uri> uris = new ArrayList<>();
                        uris.add(captureUri);
                        analyzePhotos(uris);
                    } else {
                        deleteCaptureFile();
                        showStatus("Photo capture was cancelled.");
                    }
                });

        btnPickPhotos.setOnClickListener(view ->
                photoPickerLauncher.launch(new PickVisualMediaRequest.Builder()
                        .setMediaType(
                                ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                        .build()));
        btnTakePhoto.setOnClickListener(view -> takePhoto());
        btnChangeSide.setOnClickListener(view -> chooseAffectedSide());
        btnChangeDate.setOnClickListener(view -> chooseMeasurementDate());
        btnSave.setOnClickListener(view -> saveMeasurement());
        btnSave.setEnabled(false);

        try {
            AccuratePoseDetectorOptions options =
                    new AccuratePoseDetectorOptions.Builder()
                            .setDetectorMode(
                                    PoseDetectorOptionsBase.SINGLE_IMAGE_MODE)
                            .build();
            poseDetector = PoseDetection.getClient(options);
        } catch (Exception error) {
            Log.e(TAG, "Could not initialize on-device pose detection.", error);
            showStatus("Photo pose detection is unavailable. Try again after updating the app.");
            disablePhotoControls();
        }

        RepositoryProvider.auth().getAffectedSide(
                new AuthRepository.Callback<String>() {
                    @Override
                    public void onSuccess(String side) {
                        if (isFinishing() || isDestroyed()) return;
                        if ("left".equalsIgnoreCase(side)
                                || "right".equalsIgnoreCase(side)) {
                            affectedSideLeft = "left".equalsIgnoreCase(side);
                        } else {
                            showStatus("No affected side is set in your profile. Left is selected; you can change it.");
                        }
                        refreshSideLabel();
                    }

                    @Override
                    public void onError(Exception error) {
                        if (!isFinishing() && !isDestroyed()) {
                            showStatus("Could not load your profile side. Left is selected; you can change it.");
                        }
                    }
                });
    }

    private void takePhoto() {
        try {
            deleteCaptureFile();
            captureFile = File.createTempFile(
                    "neurosync_pose_", ".jpg", getCacheDir());
            captureUri = FileProvider.getUriForFile(
                    this,
                    getPackageName() + ".fileprovider",
                    captureFile);
            takePictureLauncher.launch(captureUri);
        } catch (IOException error) {
            Log.e(TAG, "Could not prepare temporary camera photo.", error);
            showStatus("Could not open the camera. Choose an existing photo instead.");
        }
    }

    private void chooseAffectedSide() {
        String[] sides = {"Left", "Right"};
        new android.app.AlertDialog.Builder(this)
                .setTitle("Which side is affected?")
                .setSingleChoiceItems(sides, affectedSideLeft ? 0 : 1,
                        (dialog, which) -> {
                            boolean newSideIsLeft = which == 0;
                            dialog.dismiss();
                            if (affectedSideLeft != newSideIsLeft) {
                                affectedSideLeft = newSideIsLeft;
                                refreshSideLabel();
                                clearMeasurement();
                                if (!selectedUris.isEmpty()) {
                                    analyzePhotos(new ArrayList<>(selectedUris));
                                }
                            }
                        })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void chooseMeasurementDate() {
        DatePickerDialog picker = new DatePickerDialog(
                this,
                (view, year, month, dayOfMonth) -> {
                    measuredDate.set(Calendar.YEAR, year);
                    measuredDate.set(Calendar.MONTH, month);
                    measuredDate.set(Calendar.DAY_OF_MONTH, dayOfMonth);
                    measuredDate.set(Calendar.HOUR_OF_DAY, 12);
                    measuredDate.set(Calendar.MINUTE, 0);
                    measuredDate.set(Calendar.SECOND, 0);
                    measuredDate.set(Calendar.MILLISECOND, 0);
                    refreshDateLabel();
                },
                measuredDate.get(Calendar.YEAR),
                measuredDate.get(Calendar.MONTH),
                measuredDate.get(Calendar.DAY_OF_MONTH));
        picker.setTitle("Date measured");
        picker.show();
    }

    private void refreshSideLabel() {
        String side = affectedSideLeft ? "Left" : "Right";
        tvPhotoSide.setText("Affected side: " + side);
        btnChangeSide.setText("Change side");
    }

    private void refreshDateLabel() {
        tvPhotoDate.setText(String.format(
                Locale.US,
                "Measurement date: %d/%d/%d",
                measuredDate.get(Calendar.MONTH) + 1,
                measuredDate.get(Calendar.DAY_OF_MONTH),
                measuredDate.get(Calendar.YEAR)));
    }

    private void analyzePhotos(List<Uri> uris) {
        if (uris == null || uris.isEmpty() || processing || poseDetector == null) {
            if (uris != null && uris.isEmpty()) {
                showStatus("No photos selected.");
            }
            return;
        }
        selectedUris.clear();
        selectedUris.addAll(uris);
        clearMeasurement();
        processing = true;
        setPhotoControlsEnabled(false);
        showStatus("Analysing " + uris.size()
                + " photo(s) on this phone. No image is uploaded.");

        photoExecutor.execute(() -> {
            int validCount = 0;
            int invalidCount = 0;
            int errorCount = 0;
            float angleTotal = 0f;
            float best = Float.NEGATIVE_INFINITY;
            float bestConfidence = 0f;
            Bitmap bestBitmap = null;
            Pose bestPose = null;
            List<String> summaries = new ArrayList<>();
            for (int index = 0; index < uris.size(); index++) {
                Uri uri = uris.get(index);
                Bitmap bitmap = null;
                try {
                    bitmap = decodePhoto(uri);
                    Pose pose = Tasks.await(poseDetector.process(
                            InputImage.fromBitmap(bitmap, 0)));
                    PoseMeasurement measurement = measurePose(pose);
                    if (measurement == null) {
                        invalidCount++;
                        summaries.add("Photo " + (index + 1)
                                + ": joints were not clear enough.");
                    } else {
                        validCount++;
                        angleTotal += measurement.angle;
                        summaries.add(String.format(
                                Locale.US, "Photo %d: %.0f° · %.0f%% confidence",
                                index + 1, measurement.angle,
                                measurement.confidence * 100f));
                        if (measurement.angle > best) {
                            if (bestBitmap != null && !bestBitmap.isRecycled()) {
                                bestBitmap.recycle();
                            }
                            best = measurement.angle;
                            bestConfidence = measurement.confidence;
                            bestBitmap = bitmap;
                            bestPose = pose;
                            bitmap = null;
                        }
                    }
                } catch (Exception error) {
                    errorCount++;
                    Log.w(TAG, "Could not analyse selected image.", error);
                    summaries.add("Photo " + (index + 1)
                            + ": could not be analysed.");
                } finally {
                    if (bitmap != null && !bitmap.isRecycled()) {
                        bitmap.recycle();
                    }
                }
            }

            final int finalValidCount = validCount;
            final int finalInvalidCount = invalidCount;
            final int finalErrorCount = errorCount;
            final float finalBest = best;
            final float finalAverage = validCount == 0
                    ? 0f : angleTotal / validCount;
            final float finalConfidence = bestConfidence;
            final Bitmap finalBitmap = bestBitmap;
            final Pose finalPose = bestPose;
            final String resultText = joinLines(summaries);
            runOnUiThread(() -> {
                processing = false;
                setPhotoControlsEnabled(true);
                if (isFinishing() || isDestroyed()) {
                    if (finalBitmap != null && !finalBitmap.isRecycled()) {
                        finalBitmap.recycle();
                    }
                    return;
                }
                tvPhotoResults.setText(resultText);
                if (finalValidCount == 0) {
                    showStatus("No usable pose was found. Use a clear side-view photo with the affected joints visible.");
                    return;
                }
                bestAngle = finalBest;
                averageAngle = finalAverage;
                confidence = finalConfidence;
                displayBitmap = finalBitmap;
                displayPose = finalPose;
                poseOverlay.setMeasurement(
                        displayBitmap,
                        displayPose,
                        definition.jointA(affectedSideLeft),
                        definition.vertex(affectedSideLeft),
                        definition.jointC(affectedSideLeft));
                btnSave.setEnabled(true);
                showStatus(String.format(
                        Locale.US,
                        "Found %d usable measurement(s). Best ROM: %.0f°. Photos stay on your phone.",
                        finalValidCount, finalBest));
                if (finalInvalidCount + finalErrorCount > 0) {
                    tvPhotoResults.append("\nSome photos could not be measured; use a clear side view.");
                }
            });
        });
    }

    @Nullable
    private PoseMeasurement measurePose(Pose pose) {
        PoseLandmark first = pose.getPoseLandmark(
                definition.jointA(affectedSideLeft));
        PoseLandmark middle = pose.getPoseLandmark(
                definition.vertex(affectedSideLeft));
        PoseLandmark last = pose.getPoseLandmark(
                definition.jointC(affectedSideLeft));
        if (first == null || middle == null || last == null) {
            return null;
        }
        float confidenceValue = Math.min(
                first.getInFrameLikelihood(),
                Math.min(middle.getInFrameLikelihood(),
                        last.getInFrameLikelihood()));
        if (confidenceValue < MIN_CONFIDENCE) {
            return null;
        }
        float angle = PoseAngleCalculator.angleDegrees(
                first.getPosition().x, first.getPosition().y,
                middle.getPosition().x, middle.getPosition().y,
                last.getPosition().x, last.getPosition().y);
        if (!Float.isFinite(angle)) {
            return null;
        }
        return new PoseMeasurement(angle, confidenceValue);
    }

    private Bitmap decodePhoto(Uri uri) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("Could not open image.");
            BitmapFactory.decodeStream(input, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            throw new IOException("Selected file is not a readable image.");
        }
        int sampleSize = 1;
        while (Math.max(bounds.outWidth / sampleSize,
                bounds.outHeight / sampleSize) > MAX_IMAGE_SIDE) {
            sampleSize *= 2;
        }
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = sampleSize;
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        Bitmap bitmap;
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("Could not reopen image.");
            bitmap = BitmapFactory.decodeStream(input, null, options);
        }
        if (bitmap == null) {
            throw new IOException("Could not decode selected image.");
        }

        int orientation;
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("Could not read image orientation.");
            orientation = new ExifInterface(input).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL);
        }
        Bitmap oriented = applyOrientation(bitmap, orientation);
        if (oriented != bitmap) {
            bitmap.recycle();
            bitmap = oriented;
        }
        int largestSide = Math.max(bitmap.getWidth(), bitmap.getHeight());
        if (largestSide > MAX_IMAGE_SIDE) {
            float scale = MAX_IMAGE_SIDE / (float) largestSide;
            Bitmap scaled = Bitmap.createScaledBitmap(
                    bitmap,
                    Math.max(1, Math.round(bitmap.getWidth() * scale)),
                    Math.max(1, Math.round(bitmap.getHeight() * scale)),
                    true);
            if (scaled != bitmap) {
                bitmap.recycle();
                bitmap = scaled;
            }
        }
        return bitmap;
    }

    private Bitmap applyOrientation(Bitmap bitmap, int orientation) {
        Matrix matrix = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                matrix.setScale(-1f, 1f);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180:
                matrix.setRotate(180f);
                break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                matrix.setScale(1f, -1f);
                break;
            case ExifInterface.ORIENTATION_TRANSPOSE:
                matrix.setRotate(90f);
                matrix.postScale(-1f, 1f);
                break;
            case ExifInterface.ORIENTATION_ROTATE_90:
                matrix.setRotate(90f);
                break;
            case ExifInterface.ORIENTATION_TRANSVERSE:
                matrix.setRotate(270f);
                matrix.postScale(-1f, 1f);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270:
                matrix.setRotate(270f);
                break;
            default:
                return bitmap;
        }
        return Bitmap.createBitmap(
                bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(),
                matrix, true);
    }

    private void saveMeasurement() {
        if (saving || bestAngle == null || confidence == null) {
            return;
        }
        SupabaseModels.PhotoMeasurementRpcPayload payload =
                new SupabaseModels.PhotoMeasurementRpcPayload();
        payload.clientRequestId = UUID.randomUUID().toString();
        payload.exerciseId = definition.exerciseId;
        payload.joint = definition.movementMetric
                == PoseExerciseDefinition.MovementMetric.JOINT_ANGLE
                ? "shoulder_flexion" : "knee_flexion";
        payload.side = affectedSideLeft ? "left" : "right";
        payload.bestAngleDeg = bestAngle;
        payload.avgAngleDeg = averageAngle;
        payload.targetAngleDeg = definition.movementMetric
                == PoseExerciseDefinition.MovementMetric.JOINT_ANGLE
                ? definition.targetAngle : null;
        payload.confidence = confidence;
        payload.measuredAt = measuredDate.toInstant().toString();
        saving = true;
        btnSave.setEnabled(false);
        showStatus("Saving the numeric ROM measurement. No photo is uploaded.");
        RepositoryProvider.romMeasurements().savePhotoMeasurement(
                new SupabaseModels.PhotoMeasurementRpcRequest(payload),
                true,
                new ExerciseSessionRepository.Callback<SaveResult>() {
                    @Override
                    public void onSuccess(SaveResult result) {
                        if (isFinishing() || isDestroyed()) return;
                        saving = false;
                        if (result.offline) {
                            measurementFinalized = true;
                            showStatus("Not sent yet. The numeric measurement is queued on this phone and will sync when online.");
                            btnSave.setEnabled(false);
                        } else {
                            measurementFinalized = true;
                            showStatus("Saved to Supabase. No photo was uploaded.");
                            btnSave.setEnabled(false);
                            Toast.makeText(
                                    PhotoRomAnalysisActivity.this,
                                    "ROM measurement saved.",
                                    Toast.LENGTH_LONG).show();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        if (isFinishing() || isDestroyed()) return;
                        saving = false;
                        btnSave.setEnabled(bestAngle != null);
                        String message = error.getLocalizedMessage();
                        if (message == null || message.trim().isEmpty()) {
                            message = error.getClass().getSimpleName();
                        }
                        showStatus("Could not save ROM measurement: " + message);
                    }
                });
    }

    private void clearMeasurement() {
        bestAngle = null;
        averageAngle = null;
        confidence = null;
        measurementFinalized = false;
        btnSave.setEnabled(false);
        tvPhotoResults.setText("");
        poseOverlay.setMeasurement(null, null, 0, 0, 0);
        if (displayBitmap != null && !displayBitmap.isRecycled()) {
            displayBitmap.recycle();
        }
        displayBitmap = null;
        displayPose = null;
    }

    private void setPhotoControlsEnabled(boolean enabled) {
        btnPickPhotos.setEnabled(enabled);
        btnTakePhoto.setEnabled(enabled);
        btnChangeSide.setEnabled(enabled);
        btnChangeDate.setEnabled(enabled);
        if (bestAngle != null && !saving && !measurementFinalized) {
            btnSave.setEnabled(true);
        }
    }

    private void disablePhotoControls() {
        btnPickPhotos.setEnabled(false);
        btnTakePhoto.setEnabled(false);
        btnSave.setEnabled(false);
    }

    private void showStatus(String message) {
        if (tvPhotoStatus != null) {
            tvPhotoStatus.setText(message);
        }
    }

    private String joinLines(List<String> lines) {
        StringBuilder builder = new StringBuilder();
        for (String line : lines) {
            if (builder.length() > 0) builder.append('\n');
            builder.append(line);
        }
        return builder.toString();
    }

    private void deleteCaptureFile() {
        if (captureFile != null && captureFile.exists()
                && !captureFile.delete()) {
            Log.w(TAG, "Temporary camera photo could not be deleted immediately.");
        }
        captureFile = null;
        captureUri = null;
    }

    @Override
    protected void onDestroy() {
        if (poseDetector != null) {
            poseDetector.close();
            poseDetector = null;
        }
        photoExecutor.shutdownNow();
        if (displayBitmap != null && !displayBitmap.isRecycled()) {
            displayBitmap.recycle();
            displayBitmap = null;
        }
        deleteCaptureFile();
        super.onDestroy();
    }

    private static final class PoseMeasurement {
        final float angle;
        final float confidence;

        PoseMeasurement(float angle, float confidence) {
            this.angle = angle;
            this.confidence = confidence;
        }
    }
}
