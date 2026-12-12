package com.neurosync.app.ui.rehab;

import android.Manifest;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.media.Image;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Size;
import android.view.WindowManager;
import android.graphics.PointF;
import android.speech.tts.TextToSpeech;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.Camera;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.FocusMeteringResult;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.MeteringPoint;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.pose.Pose;
import com.google.mlkit.vision.pose.PoseDetection;
import com.google.mlkit.vision.pose.PoseDetector;
import com.google.mlkit.vision.pose.PoseDetectorOptionsBase;
import com.google.mlkit.vision.pose.PoseLandmark;
import com.google.mlkit.vision.pose.accurate.AccuratePoseDetectorOptions;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.ExerciseSessionRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.SaveResult;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.utils.FormCompensationDetector;
import com.neurosync.app.utils.MovingAverageFilter;
import com.neurosync.app.utils.MotionSmoothnessTracker;
import com.neurosync.app.utils.PoseAngleCalculator;
import com.neurosync.app.utils.PoseExerciseDefinition;
import com.neurosync.app.utils.RepCounter;

import java.nio.ByteBuffer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.Locale;
import java.time.Instant;

public final class CameraPosePreviewActivity extends AppCompatActivity {

    private static final String TAG = "NeuroSyncCameraPose";
    public static final String EXTRA_EXERCISE_ID =
            "com.neurosync.app.extra.EXERCISE_ID";
    public static final String EXTRA_EXERCISE_NAME =
            "com.neurosync.app.extra.EXERCISE_NAME";

    private static final int LOW_LIGHT_LUMA_THRESHOLD = 38;
    private static final int KNEE_CALIBRATION_FRAME_COUNT = 15;
    private static final long POSE_READY_COUNTDOWN_MILLIS = 2500L;
    private static final long POSE_FALLBACK_TIMEOUT_MILLIS = 10_000L;
    private static final long LAST_GOOD_POSE_HOLD_MILLIS = 1000L;

    private final AtomicBoolean processingFrame = new AtomicBoolean(false);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService analysisExecutor =
            Executors.newSingleThreadExecutor();
    private final MovingAverageFilter angleSmoother =
            new MovingAverageFilter(5);
    private final MovingAverageFilter movementSmoother =
            new MovingAverageFilter(5);
    private final MovingAverageFilter kneeGapSmoother =
            new MovingAverageFilter(5);
    private final MotionSmoothnessTracker smoothnessTracker =
            new MotionSmoothnessTracker();
    private final Deque<Float> kneeCalibrationSamples = new ArrayDeque<>();
    private ActivityResultLauncher<String> cameraPermissionLauncher;
    private PreviewView previewView;
    private PoseOverlayView poseOverlay;
    private TextView statusView;
    private TextView switchCameraButton;
    private TextView affectedSideButton;
    private TextView repCountView;
    private TextView jointAngleView;
    private TextView trackingCueView;
    private TextView muteVoiceButton;
    private TextView targetThresholdView;
    private TextView formFeedbackView;
    private ProgressBar targetProgress;
    private ProcessCameraProvider cameraProvider;
    private Camera camera;
    private ImageAnalysis imageAnalysis;
    private PoseDetector poseDetector;
    private PoseExerciseDefinition trackingDefinition;
    private RepCounter repCounter;
    private TextToSpeech textToSpeech;
    private CameraSelector cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA;
    private boolean usingFrontCamera;
    private boolean hasCameraPermission;
    private boolean affectedSideLeft = true;
    private boolean sideManuallyChanged;
    private boolean kneeBaselineReady;
    private boolean voiceMuted;
    private boolean voiceReady;
    private boolean activityStarted;
    private boolean compensationDetected;
    private boolean savingSession;
    private boolean hasSeenConfidentPose;
    private boolean fallbackPromptShown;
    private float kneeBaselineGap;
    private double confidenceTotal;
    private int confidenceSampleCount;
    private double sessionAngleTotal;
    private int sessionAngleSampleCount;
    private float sessionBestAngle = Float.NEGATIVE_INFINITY;
    private long poseReadySince;
    private long lastGoodPoseAt;
    private long trackingSegmentStartedAt;
    private long accumulatedTrackingMillis;
    private AlertDialog endSessionDialog;
    private String lastSpokenCue = "";
    private String exerciseId;
    private String exerciseName;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.activity_camera_pose_preview);

        previewView = findViewById(R.id.cameraPreview);
        poseOverlay = findViewById(R.id.poseOverlay);
        statusView = findViewById(R.id.tvCameraStatus);
        switchCameraButton = findViewById(R.id.btnSwitchCamera);
        affectedSideButton = findViewById(R.id.btnSwitchAffectedSide);
        repCountView = findViewById(R.id.tvRepCount);
        jointAngleView = findViewById(R.id.tvJointAngle);
        trackingCueView = findViewById(R.id.tvTrackingCue);
        muteVoiceButton = findViewById(R.id.btnMuteVoice);
        targetThresholdView = findViewById(R.id.tvTargetThreshold);
        formFeedbackView = findViewById(R.id.tvFormFeedback);
        targetProgress = findViewById(R.id.pbTargetProgress);
        previewView.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        previewView.setOnTouchListener((view, event) -> {
            if (event.getAction() == android.view.MotionEvent.ACTION_UP) {
                focusAt(event.getX(), event.getY());
            }
            return true;
        });

        exerciseId = getIntent().getStringExtra(EXTRA_EXERCISE_ID);
        exerciseName = getIntent().getStringExtra(EXTRA_EXERCISE_NAME);
        TextView title = findViewById(R.id.tvCameraExerciseTitle);
        title.setText(exerciseName == null ? "Camera pose preview" : exerciseName);

        cameraPermissionLauncher = registerForActivityResult(
                new ActivityResultContracts.RequestPermission(),
                this::onCameraPermissionResult);

        switchCameraButton.setOnClickListener(view -> switchCamera());
        affectedSideButton.setOnClickListener(view -> switchAffectedSide());
        muteVoiceButton.setOnClickListener(view -> toggleVoice());
        findViewById(R.id.btnManualLogging).setOnClickListener(
                view -> confirmManualFallback());
        findViewById(R.id.btnStopPreview).setOnClickListener(
                view -> finishCameraSession());

        if (exerciseId == null || exerciseName == null) {
            showStatus("Exercise information is missing. Use manual logging.");
            return;
        }
        trackingDefinition = PoseExerciseDefinition.forExercise(exerciseId);
        if (trackingDefinition == null) {
            showStatus("Pose tracking is not available for this exercise. Use manual logging.");
            return;
        }
        repCounter = new RepCounter(
                trackingDefinition.startAngle,
                trackingDefinition.targetAngle,
                trackingDefinition.lowerAngle,
                trackingDefinition.tolerance,
                trackingDefinition.holdMillis);
        targetThresholdView.setText(
                trackingDefinition.movementMetric
                        == PoseExerciseDefinition.MovementMetric.JOINT_ANGLE
                        ? String.format(
                        Locale.US,
                        "Target %.0f° · return below %.0f° · hold %.1f sec",
                        trackingDefinition.targetAngle,
                        trackingDefinition.lowerAngle,
                        trackingDefinition.holdMillis / 1000f)
                        : String.format(
                        Locale.US,
                        "Lift target +%.0f%% of torso · return below %.0f%% · hold %.1f sec",
                        trackingDefinition.targetAngle,
                        trackingDefinition.lowerAngle,
                        trackingDefinition.holdMillis / 1000f));
        loadAffectedSideFromProfile();
        initializeVoiceCues();
        requestCameraPermissionWithExplanation();
    }

    private void requestCameraPermissionWithExplanation() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED) {
            onCameraPermissionResult(true);
            return;
        }

        String message = "NeuroSync uses the live camera only to find body pose "
                + "landmarks on this phone. No video or photos are saved or uploaded. "
                + "Allow camera access to see the pose skeleton. You can use manual "
                + "logging instead.";
        new AlertDialog.Builder(this)
                .setTitle("Camera permission")
                .setMessage(message)
                .setPositiveButton("Continue", (dialog, which) ->
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA))
                .setNegativeButton("Use manual logging",
                        (dialog, which) -> returnToManualLogging())
                .setOnCancelListener(dialog -> returnToManualLogging())
                .show();
    }

    private void onCameraPermissionResult(Boolean granted) {
        hasCameraPermission = Boolean.TRUE.equals(granted);
        if (!hasCameraPermission) {
            showStatus("Camera permission was denied. Opening manual logging.");
            returnToManualLogging();
            return;
        }

        try {
            AccuratePoseDetectorOptions options =
                    new AccuratePoseDetectorOptions.Builder()
                            .setDetectorMode(PoseDetectorOptionsBase.STREAM_MODE)
                            .build();
            poseDetector = PoseDetection.getClient(options);
            startCamera();
        } catch (Exception error) {
            android.util.Log.e(TAG, "Could not initialize on-device pose detection.",
                    error);
            showStatus("Pose detection could not start. Use manual logging.");
        }
    }

    private void loadAffectedSideFromProfile() {
        updateAffectedSideButton();
        RepositoryProvider.auth().getAffectedSide(
                new AuthRepository.Callback<String>() {
                    @Override
                    public void onSuccess(String affectedSide) {
                        if (isFinishing() || isDestroyed()) return;
                        if (!sideManuallyChanged) {
                            boolean profileSideIsLeft =
                                    !"right".equalsIgnoreCase(affectedSide);
                            if (affectedSideLeft != profileSideIsLeft) {
                                affectedSideLeft = profileSideIsLeft;
                                resetTrackingForSideChange();
                            }
                        }
                        updateAffectedSideButton();
                        if (affectedSide == null
                                || (!"left".equalsIgnoreCase(affectedSide)
                                && !"right".equalsIgnoreCase(affectedSide))) {
                            Toast.makeText(
                                    CameraPosePreviewActivity.this,
                                    "Your profile has no left/right affected side. Left is selected; you can switch it.",
                                    Toast.LENGTH_LONG).show();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        if (isFinishing() || isDestroyed()) return;
                        updateAffectedSideButton();
                        Toast.makeText(
                                CameraPosePreviewActivity.this,
                                "Could not load the profile side. Left is selected; you can switch it.",
                                Toast.LENGTH_LONG).show();
                    }
                });
    }

    private void updateAffectedSideButton() {
        String side = affectedSideLeft ? "Left" : "Right";
        affectedSideButton.setText("Affected: " + side);
        affectedSideButton.setContentDescription(
                "Affected side is " + side.toLowerCase(Locale.US)
                        + ". Tap to switch sides.");
    }

    private void switchAffectedSide() {
        sideManuallyChanged = true;
        affectedSideLeft = !affectedSideLeft;
        resetTrackingForSideChange();
        updateAffectedSideButton();
        Toast.makeText(
                this,
                "Rep count reset for the selected side.",
                Toast.LENGTH_SHORT).show();
        updateCue("Tracking the " + (affectedSideLeft ? "left" : "right")
                + " side. Return to the starting position.");
    }

    private void resetTrackingForSideChange() {
        if (repCounter != null) {
            repCounter.resetAll();
            repCountView.setText("Reps: 0");
            targetProgress.setProgress(0);
        }
        angleSmoother.reset();
        movementSmoother.reset();
        kneeGapSmoother.reset();
        kneeCalibrationSamples.clear();
        kneeBaselineGap = 0f;
        poseReadySince = 0L;
        lastGoodPoseAt = 0L;
        smoothnessTracker.reset();
        confidenceTotal = 0d;
        confidenceSampleCount = 0;
        sessionAngleTotal = 0d;
        sessionAngleSampleCount = 0;
        sessionBestAngle = Float.NEGATIVE_INFINITY;
        compensationDetected = false;
        formFeedbackView.setText("Form check: keep your trunk upright.");
        kneeBaselineReady = trackingDefinition != null
                && trackingDefinition.movementMetric
                != PoseExerciseDefinition.MovementMetric.RELATIVE_KNEE_LIFT;
    }

    private void initializeVoiceCues() {
        textToSpeech = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int languageStatus = textToSpeech.setLanguage(Locale.US);
                if (languageStatus == TextToSpeech.LANG_MISSING_DATA
                        || languageStatus == TextToSpeech.LANG_NOT_SUPPORTED) {
                    textToSpeechReady(false);
                } else {
                    textToSpeechReady(true);
                }
            } else {
                textToSpeechReady(false);
            }
        });
        voiceMuted = false;
        muteVoiceButton.setText("Mute voice");
    }

    private void textToSpeechReady(boolean ready) {
        if (isFinishing() || isDestroyed()) return;
        voiceReady = ready;
        if (!ready) {
            Toast.makeText(
                    this,
                    "Voice cues are unavailable; on-screen cues still work.",
                    Toast.LENGTH_LONG).show();
            return;
        }
        lastSpokenCue = "";
        CharSequence currentCue = trackingCueView.getText();
        if (currentCue != null) {
            updateCue(currentCue.toString());
        }
    }

    private void toggleVoice() {
        voiceMuted = !voiceMuted;
        muteVoiceButton.setText(voiceMuted ? "Unmute voice" : "Mute voice");
        if (!voiceMuted) {
            lastSpokenCue = "";
            updateCue(trackingCueView.getText().toString());
        } else if (textToSpeech != null && voiceReady) {
            textToSpeech.stop();
        }
    }

    private void updateCue(String cue) {
        trackingCueView.setText(cue);
        if (voiceMuted || !voiceReady || textToSpeech == null
                || cue.equals(lastSpokenCue)) {
            return;
        }
        lastSpokenCue = cue;
        textToSpeech.speak(
                cue,
                TextToSpeech.QUEUE_FLUSH,
                null,
                "neurosync-pose-cue");
    }

    private void startCamera() {
        if (!hasCameraPermission || !activityStarted
                || isFinishing() || isDestroyed()) return;

        ListenableFuture<ProcessCameraProvider> providerFuture =
                ProcessCameraProvider.getInstance(this);
        providerFuture.addListener(() -> {
            if (isFinishing() || isDestroyed()) return;
            try {
                cameraProvider = providerFuture.get();
                bindCameraUseCases();
            } catch (ExecutionException error) {
                showCameraError(error.getCause());
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                showCameraError(error);
            } catch (Exception error) {
                showCameraError(error);
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void bindCameraUseCases() {
        if (cameraProvider == null || !hasCameraPermission) return;
        try {
            if (!cameraProvider.hasCamera(cameraSelector)) {
                pauseTrackingTimer();
                showStatus("This camera is unavailable. Try the other camera or use manual logging.");
                return;
            }

            if (imageAnalysis != null) {
                imageAnalysis.clearAnalyzer();
            }
            camera = null;
            cameraProvider.unbindAll();
            Preview preview = new Preview.Builder().build();
            preview.setSurfaceProvider(previewView.getSurfaceProvider());

            imageAnalysis = new ImageAnalysis.Builder()
                    .setTargetResolution(new Size(640, 480))
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build();
            imageAnalysis.setAnalyzer(analysisExecutor, this::analyzeFrame);
            camera = cameraProvider.bindToLifecycle(
                    this, cameraSelector, preview, imageAnalysis);
            if (trackingSegmentStartedAt == 0L) {
                trackingSegmentStartedAt = SystemClock.elapsedRealtime();
            }
            showStatus("Tap the preview to focus. Move fully into view.");
            schedulePoseFallback();
        } catch (Exception error) {
            showCameraError(error);
        }
    }

    private void focusAt(float x, float y) {
        if (camera == null || previewView == null || isFinishing()
                || isDestroyed()) {
            return;
        }
        try {
            MeteringPoint point =
                    previewView.getMeteringPointFactory().createPoint(x, y);
            FocusMeteringAction action =
                    new FocusMeteringAction.Builder(point)
                            .setAutoCancelDuration(3, TimeUnit.SECONDS)
                            .build();
            com.google.common.util.concurrent.ListenableFuture<FocusMeteringResult>
                    focusFuture =
                    camera.getCameraControl().startFocusAndMetering(action);
            focusFuture.addListener(() -> {
                try {
                    if (focusFuture.get().isFocusSuccessful()) {
                        showStatus("Focus adjusted. Keep the affected joints visible.");
                    } else {
                        showStatus("Could not focus there. Move the phone closer or improve lighting.");
                    }
                } catch (Exception error) {
                    showStatus("Could not focus there. Move the phone closer or improve lighting.");
                }
            }, ContextCompat.getMainExecutor(this));
        } catch (Exception error) {
            showStatus("Tap-to-focus is unavailable on this camera.");
        }
    }

    private void schedulePoseFallback() {
        mainHandler.removeCallbacks(poseFallbackRunnable);
        if (hasSeenConfidentPose || fallbackPromptShown) {
            return;
        }
        mainHandler.postDelayed(
                poseFallbackRunnable, POSE_FALLBACK_TIMEOUT_MILLIS);
    }

    private final Runnable poseFallbackRunnable = () -> {
        if (!activityStarted || isFinishing() || isDestroyed()
                || hasSeenConfidentPose || fallbackPromptShown) {
            return;
        }
        fallbackPromptShown = true;
        new AlertDialog.Builder(this)
                .setTitle("Pose not detected yet")
                .setMessage("Try brighter lighting, place the phone to your side, "
                        + "and keep your hip, joint, and limb in the frame. "
                        + "You can also use manual logging.")
                .setNegativeButton("Keep trying", (dialog, which) -> {
                    fallbackPromptShown = false;
                    schedulePoseFallback();
                })
                .setPositiveButton("Use manual logging", (dialog, which) ->
                        returnToManualLogging())
                .setOnCancelListener(dialog -> {
                    fallbackPromptShown = false;
                    schedulePoseFallback();
                })
                .show();
    };

    private void analyzeFrame(@NonNull ImageProxy imageProxy) {
        if (!processingFrame.compareAndSet(false, true)) {
            imageProxy.close();
            return;
        }

        Image mediaImage = imageProxy.getImage();
        if (mediaImage == null || poseDetector == null || isDestroyed()) {
            processingFrame.set(false);
            imageProxy.close();
            return;
        }

        final int rotation = imageProxy.getImageInfo().getRotationDegrees();
        final int width = imageProxy.getWidth();
        final int height = imageProxy.getHeight();
        final boolean lowLight = isLowLight(imageProxy);
        try {
            InputImage inputImage = InputImage.fromMediaImage(mediaImage, rotation);
            poseDetector.process(inputImage)
                    .addOnSuccessListener(ContextCompat.getMainExecutor(this),
                            pose -> renderPose(pose, width, height, rotation, lowLight))
                    .addOnFailureListener(ContextCompat.getMainExecutor(this),
                            this::showCameraError)
                    .addOnCompleteListener(ContextCompat.getMainExecutor(this),
                            task -> {
                                processingFrame.set(false);
                                imageProxy.close();
                            });
        } catch (Exception error) {
            processingFrame.set(false);
            imageProxy.close();
            runOnUiThread(() -> showCameraError(error));
        }
    }

    private void renderPose(Pose pose, int width, int height,
                            int rotation, boolean lowLight) {
        if (!activityStarted || isFinishing() || isDestroyed()) return;
        poseOverlay.setPose(
                pose, width, height, rotation, usingFrontCamera);

        if (lowLight) {
            poseReadySince = 0L;
            cancelCurrentMovement();
            showStatus("Find better lighting so your pose is easier to see.");
            updateCue("Find better lighting.");
            return;
        }

        PoseLandmark first = confidentLandmark(
                pose, trackingDefinition.jointA(affectedSideLeft));
        PoseLandmark vertex = confidentLandmark(
                pose, trackingDefinition.vertex(affectedSideLeft));
        PoseLandmark third = confidentLandmark(
                pose, trackingDefinition.jointC(affectedSideLeft));
        PoseLandmark hip = confidentLandmark(
                pose, trackingDefinition.hip(affectedSideLeft));
        PoseLandmark shoulder = confidentLandmark(
                pose, trackingDefinition.shoulder(affectedSideLeft));
        if (first == null || vertex == null || third == null
                || hip == null || shoulder == null) {
            poseReadySince = 0L;
            showMoveIntoView();
            return;
        }
        String framingMessage = getFramingMessage(
                first, vertex, third, hip, shoulder,
                width, height, rotation);
        if (framingMessage != null) {
            poseReadySince = 0L;
            lastGoodPoseAt = 0L;
            cancelCurrentMovement();
            jointAngleView.setText("Angle: --");
            targetProgress.setProgress(0);
            showStatus(framingMessage);
            updateCue(framingMessage);
            return;
        }
        hasSeenConfidentPose = true;
        mainHandler.removeCallbacks(poseFallbackRunnable);
        long now = SystemClock.elapsedRealtime();
        lastGoodPoseAt = now;
        if (poseReadySince == 0L) {
            poseReadySince = now;
        }
        long countdownRemaining =
                POSE_READY_COUNTDOWN_MILLIS - (now - poseReadySince);
        if (countdownRemaining > 0L) {
            showStatus(String.format(
                    Locale.US,
                    "Pose detected. Hold still; tracking starts in %d sec.",
                    (countdownRemaining + 999L) / 1000L));
            updateCue("Hold still while tracking starts.");
            return;
        }
        confidenceTotal += Math.min(
                Math.min(first.getInFrameLikelihood(),
                        vertex.getInFrameLikelihood()),
                Math.min(Math.min(third.getInFrameLikelihood(),
                                hip.getInFrameLikelihood()),
                        shoulder.getInFrameLikelihood()));
        confidenceSampleCount++;

        PointF firstPoint = first.getPosition();
        PointF vertexPoint = vertex.getPosition();
        PointF thirdPoint = third.getPosition();
        float rawAngle = PoseAngleCalculator.angleDegrees(
                firstPoint.x, firstPoint.y,
                vertexPoint.x, vertexPoint.y,
                thirdPoint.x, thirdPoint.y);
        if (!Float.isFinite(rawAngle)) {
            showMoveIntoView();
            return;
        }
        float smoothedAngle = angleSmoother.add(rawAngle);
        sessionBestAngle = Math.max(sessionBestAngle, smoothedAngle);
        sessionAngleTotal += smoothedAngle;
        sessionAngleSampleCount++;
        smoothnessTracker.add(rawAngle, smoothedAngle);
        jointAngleView.setText(String.format(
                Locale.US, "Angle: %.0f°", smoothedAngle));
        PointF hipPoint = hip.getPosition();
        PointF shoulderPoint = shoulder.getPosition();
        boolean torsoLeaning = FormCompensationDetector.isTorsoLeaning(
                hipPoint.x, hipPoint.y, shoulderPoint.x, shoulderPoint.y,
                25f);
        if (torsoLeaning) {
            compensationDetected = true;
            formFeedbackView.setText(
                    "Torso leaning detected. Return upright before continuing.");
        } else if (compensationDetected) {
            formFeedbackView.setText(
                    "Trunk lean was detected earlier. Keep your trunk upright.");
        } else {
            formFeedbackView.setText("Form check: keep your trunk upright.");
        }

        float movementValue;
        if (trackingDefinition.movementMetric
                == PoseExerciseDefinition.MovementMetric.RELATIVE_KNEE_LIFT) {
            float gap = PoseAngleCalculator.kneeGapPercentOfTorso(
                    shoulder.getPosition().x,
                    shoulder.getPosition().y,
                    hip.getPosition().x,
                    hip.getPosition().y,
                    vertexPoint.y);
            if (!Float.isFinite(gap)) {
                showMoveIntoView();
                return;
            }
            float smoothedGap = kneeGapSmoother.add(gap);
            if (!kneeBaselineReady) {
                collectKneeBaseline(smoothedGap, smoothedAngle);
                return;
            }
            movementValue = movementSmoother.add(kneeBaselineGap - smoothedGap);
            showStatus(String.format(
                    Locale.US, "Pose visible · knee lift %.0f%% of torso",
                    Math.max(0f, movementValue)));
        } else {
            movementValue = smoothedAngle;
            showStatus("Pose visible · shoulder flexion tracking");
        }

        RepCounter.Snapshot snapshot = repCounter.update(
                movementValue,
                smoothedAngle,
                SystemClock.elapsedRealtime());
        repCountView.setText(String.format(
                Locale.US, "Reps: %d", snapshot.reps));
        targetProgress.setProgress(snapshot.progressPercent);
        updateCue(snapshot.cue);
    }

    @Nullable
    private PoseLandmark confidentLandmark(Pose pose, int landmarkType) {
        PoseLandmark landmark = pose.getPoseLandmark(landmarkType);
        if (landmark == null
                || landmark.getInFrameLikelihood()
                < trackingDefinition.minimumLandmarkConfidence) {
            return null;
        }
        return landmark;
    }

    private void collectKneeBaseline(float smoothedGap, float smoothedAngle) {
        kneeCalibrationSamples.addLast(smoothedGap);
        jointAngleView.setText(String.format(
                Locale.US, "Angle: %.0f°", smoothedAngle));
        repCountView.setText(String.format(
                Locale.US, "Reps: %d", repCounter.getReps()));
        targetProgress.setProgress(0);

        if (kneeCalibrationSamples.size() < KNEE_CALIBRATION_FRAME_COUNT) {
            showStatus(String.format(
                    Locale.US,
                    "Calibrating start position (%d/%d). Keep your leg relaxed.",
                    kneeCalibrationSamples.size(),
                    KNEE_CALIBRATION_FRAME_COUNT));
            updateCue("Hold your starting position.");
            return;
        }

        float total = 0f;
        for (Float sample : kneeCalibrationSamples) {
            total += sample;
        }
        kneeBaselineGap = total / kneeCalibrationSamples.size();
        kneeBaselineReady = true;
        movementSmoother.reset();
        kneeCalibrationSamples.clear();
        showStatus("Starting position calibrated. Lift the affected knee toward your hip.");
        updateCue("Starting position set. Lift your knee when ready.");
    }

    private void showMoveIntoView() {
        cancelCurrentMovement();
        if (lastGoodPoseAt == 0L
                || SystemClock.elapsedRealtime() - lastGoodPoseAt
                > LAST_GOOD_POSE_HOLD_MILLIS) {
            jointAngleView.setText("Angle: --");
            targetProgress.setProgress(0);
        }
        showStatus("Move into view. Keep the affected hip, joint, and limb visible.");
        updateCue("Move into view.");
    }

    private void cancelCurrentMovement() {
        if (repCounter != null) {
            repCounter.cancelCurrentCycle();
        }
        angleSmoother.reset();
        movementSmoother.reset();
        kneeGapSmoother.reset();
        poseReadySince = 0L;
        if (!kneeBaselineReady) {
            kneeCalibrationSamples.clear();
        }
    }

    private boolean isLowLight(ImageProxy imageProxy) {
        ImageProxy.PlaneProxy[] planes = imageProxy.getPlanes();
        if (planes.length == 0) return false;
        ByteBuffer buffer = planes[0].getBuffer().duplicate();
        int bufferStart = buffer.position();
        int remaining = buffer.remaining();
        if (remaining == 0) return false;

        int sampleCount = Math.min(256, remaining);
        int step = Math.max(1, remaining / sampleCount);
        long total = 0;
        int count = 0;
        for (int index = 0; index < remaining && count < sampleCount; index += step) {
            total += buffer.get(bufferStart + index) & 0xFF;
            count++;
        }
        return count > 0 && total / count < LOW_LIGHT_LUMA_THRESHOLD;
    }

    private void switchCamera() {
        if (!hasCameraPermission) {
            requestCameraPermissionWithExplanation();
            return;
        }
        usingFrontCamera = !usingFrontCamera;
        cameraSelector = usingFrontCamera
                ? CameraSelector.DEFAULT_FRONT_CAMERA
                : CameraSelector.DEFAULT_BACK_CAMERA;
        switchCameraButton.setText(
                usingFrontCamera
                        ? "Switch to back camera"
                        : "Switch to front camera");
        switchCameraButton.setEnabled(false);
        bindCameraUseCases();
        switchCameraButton.setEnabled(true);
    }

    private void showCameraError(@Nullable Throwable error) {
        if (!activityStarted || isFinishing() || isDestroyed()) return;
        if (error != null) {
            android.util.Log.e(TAG, "Camera or pose analysis failed.", error);
        }
        pauseTrackingTimer();
        camera = null;
        poseOverlay.clearPose();
        jointAngleView.setText("Angle: --");
        targetProgress.setProgress(0);
        cancelCurrentMovement();
        showStatus("Camera unavailable. Close other camera apps, try the other camera, or use manual logging.");
    }

    @Nullable
    private String getFramingMessage(
            PoseLandmark first,
            PoseLandmark vertex,
            PoseLandmark third,
            PoseLandmark hip,
            PoseLandmark shoulder,
            int width,
            int height,
            int rotation) {
        float minY = Math.min(
                Math.min(first.getPosition().y, vertex.getPosition().y),
                Math.min(third.getPosition().y,
                        Math.min(hip.getPosition().y, shoulder.getPosition().y)));
        float maxY = Math.max(
                Math.max(first.getPosition().y, vertex.getPosition().y),
                Math.max(third.getPosition().y,
                        Math.max(hip.getPosition().y, shoulder.getPosition().y)));
        float orientedHeight = rotation == 90 || rotation == 270
                ? width : height;
        float occupiedHeight = maxY - minY;
        if (occupiedHeight < orientedHeight * 0.14f) {
            return "Move closer so the affected joints are easier to see.";
        }
        if (occupiedHeight > orientedHeight * 0.92f) {
            return "Move the phone back so the full affected limb fits in view.";
        }
        return null;
    }

    private void showStatus(String message) {
        if (statusView != null && !isFinishing() && !isDestroyed()) {
            statusView.setText(message);
        }
    }

    private void returnToManualLogging() {
        setResult(RESULT_CANCELED);
        finish();
    }

    private void confirmManualFallback() {
        if (repCounter == null || repCounter.getReps() == 0) {
            returnToManualLogging();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Switch to manual logging?")
                .setMessage("The camera-tracked reps shown here will be discarded. "
                        + "You can enter the session manually instead.")
                .setNegativeButton("Keep tracking", null)
                .setPositiveButton("Switch", (dialog, which) ->
                        returnToManualLogging())
                .show();
    }

    private void finishCameraSession() {
        if (repCounter == null || trackingDefinition == null) {
            returnToManualLogging();
            return;
        }
        if (endSessionDialog != null && endSessionDialog.isShowing()) {
            return;
        }
        pauseTrackingTimer();
        if (imageAnalysis != null) {
            imageAnalysis.clearAnalyzer();
        }
        mainHandler.removeCallbacks(poseFallbackRunnable);
        if (cameraProvider != null) {
            cameraProvider.unbindAll();
        }
        camera = null;
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        int horizontalPadding = (int) (24 * getResources()
                .getDisplayMetrics().density);
        content.setPadding(horizontalPadding, 0, horizontalPadding, 0);

        TextView painLabel = new TextView(this);
        painLabel.setText("Pain level: 2 / 10");
        content.addView(painLabel);
        SeekBar painSeek = new SeekBar(this);
        painSeek.setMax(9);
        painSeek.setProgress(1);
        painSeek.setContentDescription("Pain level, from 1 to 10");
        painSeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress,
                                          boolean fromUser) {
                painLabel.setText("Pain level: " + (progress + 1) + " / 10");
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });
        content.addView(painSeek);

        TextView fatigueLabel = new TextView(this);
        fatigueLabel.setText("Fatigue level: 2 / 10");
        content.addView(fatigueLabel);
        SeekBar fatigueSeek = new SeekBar(this);
        fatigueSeek.setMax(9);
        fatigueSeek.setProgress(1);
        fatigueSeek.setContentDescription("Fatigue level, from 1 to 10");
        fatigueSeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress,
                                          boolean fromUser) {
                fatigueLabel.setText(
                        "Fatigue level: " + (progress + 1) + " / 10");
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });
        content.addView(fatigueSeek);

        TextView safetyText = new TextView(this);
        safetyText.setText(
                "Do not push through pain. Measurements are estimates, not medical advice.");
        content.addView(safetyText);

        endSessionDialog = new AlertDialog.Builder(this)
                .setTitle("Finish camera-tracked session?")
                .setMessage("Your reps and movement measurements will be saved.")
                .setView(content)
                .setNegativeButton("Continue tracking", (dialog, which) ->
                        startCamera())
                .setPositiveButton("Save session", null)
                .setOnCancelListener(dialog -> startCamera())
                .create();
        endSessionDialog.setOnShowListener(dialog -> {
            Button saveButton = endSessionDialog.getButton(
                    AlertDialog.BUTTON_POSITIVE);
            saveButton.setOnClickListener(view -> saveCameraSession(
                    painSeek.getProgress() + 1,
                    fatigueSeek.getProgress() + 1,
                    endSessionDialog,
                    saveButton));
        });
        endSessionDialog.show();
    }

    private void saveCameraSession(int painLevel, int fatigueLevel,
                                   AlertDialog dialog, Button saveButton) {
        if (savingSession) {
            return;
        }
        String patientId = RepositoryProvider.auth().currentUserId();
        if (patientId == null) {
            showStatus("Could not save: sign in again before saving this session.");
            Toast.makeText(this, "Sign in again before saving.",
                    Toast.LENGTH_LONG).show();
            return;
        }

        List<RepCounter.RepRecord> records = repCounter.getRecords();
        List<SupabaseModels.ExerciseRomRep> reps = new ArrayList<>();
        float bestRom = Float.NEGATIVE_INFINITY;
        float totalRom = 0f;
        int romCount = 0;
        for (int index = 0; index < records.size(); index++) {
            RepCounter.RepRecord record = records.get(index);
            Float peakRom = Float.isFinite(record.peakRom)
                    ? record.peakRom : null;
            Float peakMovement = Float.isFinite(record.peakMovement)
                    ? record.peakMovement : null;
            reps.add(new SupabaseModels.ExerciseRomRep(
                    index + 1, peakRom, peakMovement, record.durationMillis));
            if (peakRom != null) {
                bestRom = Math.max(bestRom, peakRom);
                totalRom += peakRom;
                romCount++;
            }
        }
        Float bestRomValue = romCount > 0
                ? bestRom
                : sessionAngleSampleCount == 0
                ? null : sessionBestAngle;
        Float averageRomValue = romCount > 0
                ? totalRom / romCount
                : sessionAngleSampleCount == 0
                ? null
                : (float) (sessionAngleTotal / sessionAngleSampleCount);
        Float targetRomValue = trackingDefinition.movementMetric
                == PoseExerciseDefinition.MovementMetric.JOINT_ANGLE
                ? trackingDefinition.targetAngle : null;
        int repCount = repCounter.getReps();
        long durationSeconds = Math.max(0L,
                Math.round(getTrackingDurationMillis() / 1000d));
        SupabaseModels.CameraSessionRpcPayload payload =
                new SupabaseModels.CameraSessionRpcPayload();
        payload.clientRequestId = UUID.randomUUID().toString();
        payload.exerciseId = exerciseId;
        payload.reps = repCount;
        payload.durationSec = (int) Math.min(
                Integer.MAX_VALUE, durationSeconds);
        payload.painLevel = painLevel;
        payload.fatigueLevel = fatigueLevel;
        payload.setsCompleted = repCount > 0 ? 1 : 0;
        payload.stoppedEarly = false;
        payload.stopReason = null;
        payload.repsCounted = repCount;
        payload.bestAngleDeg = bestRomValue;
        payload.avgAngleDeg = averageRomValue;
        payload.targetAngleDeg = targetRomValue;
        payload.joint = trackingDefinition.movementMetric
                == PoseExerciseDefinition.MovementMetric.JOINT_ANGLE
                ? "shoulder_flexion" : "knee_flexion";
        payload.side = affectedSideLeft ? "left" : "right";
        payload.confidence = confidenceSampleCount == 0
                ? null
                : (float) (confidenceTotal / confidenceSampleCount);
        payload.compensationFlag = compensationDetected;
        payload.smoothnessScore = smoothnessTracker.score();
        payload.romPerRep = reps;
        payload.measuredAt = Instant.now().toString();
        SupabaseModels.CameraSessionRpcRequest request =
                new SupabaseModels.CameraSessionRpcRequest(payload);
        savingSession = true;
        saveButton.setEnabled(false);
        showStatus("Saving camera-tracked session...");
        RepositoryProvider.exerciseSessions().saveCameraSession(
                request,
                true,
                new ExerciseSessionRepository.Callback<SaveResult>() {
                    @Override
                    public void onSuccess(SaveResult result) {
                        if (isFinishing() || isDestroyed()) return;
                        savingSession = false;
                        dialog.dismiss();
                        setResult(RESULT_OK);
                        Toast.makeText(
                                CameraPosePreviewActivity.this,
                                result.offline
                                        ? "Not sent yet. Camera session is queued on this phone and will sync when online."
                                        : "Camera-tracked session saved.",
                                Toast.LENGTH_LONG).show();
                        if (painLevel >= 8) {
                            new AlertDialog.Builder(
                                    CameraPosePreviewActivity.this)
                                    .setTitle("Please pause and seek support")
                                    .setMessage("You reported high pain. Stop exercising "
                                            + "now and contact your therapist or clinician "
                                            + "before resuming.")
                                    .setCancelable(false)
                                    .setPositiveButton("Done", (alert, which) ->
                                            finish())
                                    .show();
                        } else {
                            finish();
                        }
                    }

                    @Override
                    public void onError(Exception error) {
                        if (isFinishing() || isDestroyed()) return;
                        savingSession = false;
                        saveButton.setEnabled(true);
                        String message = error.getLocalizedMessage();
                        if (message == null || message.trim().isEmpty()) {
                            message = error.getClass().getSimpleName();
                        }
                        showStatus("Could not save camera-tracked session: "
                                + message);
                        Toast.makeText(
                                CameraPosePreviewActivity.this,
                                "Could not save session: " + message,
                                Toast.LENGTH_LONG).show();
                    }
                });
    }

    private long getTrackingDurationMillis() {
        long activeSegment = trackingSegmentStartedAt == 0L
                ? 0L
                : Math.max(0L, SystemClock.elapsedRealtime()
                - trackingSegmentStartedAt);
        return accumulatedTrackingMillis + activeSegment;
    }

    private void pauseTrackingTimer() {
        if (trackingSegmentStartedAt != 0L) {
            accumulatedTrackingMillis += Math.max(
                    0L, SystemClock.elapsedRealtime() - trackingSegmentStartedAt);
            trackingSegmentStartedAt = 0L;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (!hasCameraPermission || trackingDefinition == null) {
            returnToManualLogging();
        } else {
            finishCameraSession();
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        activityStarted = true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (hasCameraPermission
                && (endSessionDialog == null || !endSessionDialog.isShowing())) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                startCamera();
            } else {
                hasCameraPermission = false;
                returnToManualLogging();
            }
        }
    }

    @Override
    protected void onStop() {
        activityStarted = false;
        pauseTrackingTimer();
        if (imageAnalysis != null) {
            imageAnalysis.clearAnalyzer();
        }
        if (cameraProvider != null) {
            cameraProvider.unbindAll();
        }
        camera = null;
        mainHandler.removeCallbacks(poseFallbackRunnable);
        if (poseOverlay != null) {
            poseOverlay.clearPose();
        }
        cancelCurrentMovement();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(poseFallbackRunnable);
        if (imageAnalysis != null) {
            imageAnalysis.clearAnalyzer();
        }
        if (cameraProvider != null) {
            cameraProvider.unbindAll();
        }
        if (poseDetector != null) {
            poseDetector.close();
            poseDetector = null;
        }
        if (textToSpeech != null) {
            textToSpeech.stop();
            textToSpeech.shutdown();
            textToSpeech = null;
        }
        voiceReady = false;
        analysisExecutor.shutdown();
        super.onDestroy();
    }
}
