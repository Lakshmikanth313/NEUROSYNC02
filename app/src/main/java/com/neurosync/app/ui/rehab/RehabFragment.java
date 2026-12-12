package com.neurosync.app.ui.rehab;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.fragment.app.Fragment;

import com.neurosync.app.R;
import com.neurosync.app.data.repository.ExerciseSessionRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.SaveResult;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.model.ClinicalAssessmentData;
import com.neurosync.app.model.Exercise;
import com.neurosync.app.utils.ExerciseCatalog;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

public class RehabFragment extends Fragment {

    private static final String TAG = "NeuroSyncRehab";
    private LinearLayout llExerciseList;
    private ActivityResultLauncher<Intent> cameraPreviewLauncher;
    private Exercise pendingCameraExercise;

    @Override
    public void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        cameraPreviewLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    Exercise exercise = pendingCameraExercise;
                    pendingCameraExercise = null;
                    if (result.getResultCode() == Activity.RESULT_CANCELED
                            && exercise != null && isAdded()) {
                        showLogDialog(exercise);
                    }
                });
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater,
                             @Nullable ViewGroup container,
                             @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_rehab, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view,
                              @Nullable Bundle savedInstanceState) {
        llExerciseList = view.findViewById(R.id.llExerciseList);

        view.findViewById(R.id.btnDailyCheckin).setOnClickListener(v ->
                startActivity(new Intent(requireContext(),
                        PredictHealthDataActivity.class)));
        view.findViewById(R.id.btnHealthHistory).setOnClickListener(v ->
                startActivity(new Intent(requireContext(),
                        HealthHistoryActivity.class)));
        view.findViewById(R.id.btnDoctorReports).setOnClickListener(v ->
                startActivity(new Intent(requireContext(),
                        DoctorReportsActivity.class)));
        view.findViewById(R.id.btnRunTests).setOnClickListener(v -> {
            Intent intent = new Intent(
                    requireContext(), ClinicalAssessmentActivity.class);
            intent.putExtra(
                    ClinicalAssessmentActivity.EXTRA_SCALE_KEY,
                    ClinicalAssessmentData.BARTHEL);
            startActivity(intent);
        });

        renderExercises(ExerciseCatalog.getDefaultExercises());
    }

    private void renderExercises(List<Exercise> exercises) {
        if (!isAdded()) return;
        llExerciseList.removeAllViews();
        LayoutInflater inflater = LayoutInflater.from(requireContext());

        for (Exercise exercise : exercises) {
            View card = inflater.inflate(
                    R.layout.item_exercise, llExerciseList, false);
            TextView title = card.findViewById(R.id.tvExerciseTitle);
            TextView badge = card.findViewById(R.id.tvCategoryBadge);
            TextView description = card.findViewById(R.id.tvExerciseDesc);
            TextView meta = card.findViewById(R.id.tvExerciseMeta);

            title.setText(exercise.title);
            badge.setText(exercise.category.toUpperCase(Locale.US));
            description.setText(exercise.description);
            meta.setText(String.format(
                    Locale.US,
                    "%d sets • %d reps • %d min",
                    exercise.defaultSets,
                    exercise.defaultReps,
                    Math.max(1, exercise.defaultDurationSec / 60)
            ));
            card.findViewById(R.id.btnLogExercise).setOnClickListener(
                    v -> showLogDialog(exercise));
            View cameraButton = card.findViewById(R.id.btnTrackWithCamera);
            View photoButton = card.findViewById(R.id.btnAnalyzePhoto);
            if (supportsCameraPosePreview(exercise)) {
                cameraButton.setVisibility(View.VISIBLE);
                cameraButton.setOnClickListener(v -> launchCameraPreview(exercise));
                photoButton.setVisibility(View.VISIBLE);
                photoButton.setOnClickListener(v -> launchPhotoAnalysis(exercise));
            }
            llExerciseList.addView(card);
        }
    }

    private boolean supportsCameraPosePreview(Exercise exercise) {
        return "ex_shoulder_reach".equals(exercise.id)
                || "ex_seated_march".equals(exercise.id);
    }

    private void launchCameraPreview(Exercise exercise) {
        pendingCameraExercise = exercise;
        Intent intent = new Intent(
                requireContext(), CameraPosePreviewActivity.class);
        intent.putExtra(CameraPosePreviewActivity.EXTRA_EXERCISE_ID, exercise.id);
        intent.putExtra(CameraPosePreviewActivity.EXTRA_EXERCISE_NAME, exercise.title);
        cameraPreviewLauncher.launch(intent);
    }

    private void launchPhotoAnalysis(Exercise exercise) {
        Intent intent = new Intent(
                requireContext(), PhotoRomAnalysisActivity.class);
        intent.putExtra(
                PhotoRomAnalysisActivity.EXTRA_EXERCISE_ID, exercise.id);
        intent.putExtra(
                PhotoRomAnalysisActivity.EXTRA_EXERCISE_NAME, exercise.title);
        startActivity(intent);
    }

    private void showLogDialog(Exercise exercise) {
        LinearLayout layout = new LinearLayout(requireContext());
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(48, 24, 48, 12);

        EditText repsEdit = new EditText(requireContext());
        repsEdit.setHint("Repetitions completed");
        repsEdit.setText(String.valueOf(exercise.defaultReps));
        repsEdit.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        layout.addView(repsEdit);

        EditText durationEdit = new EditText(requireContext());
        durationEdit.setHint("Duration (seconds)");
        durationEdit.setText(String.valueOf(exercise.defaultDurationSec));
        durationEdit.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        layout.addView(durationEdit);

        TextView painLabel = new TextView(requireContext());
        painLabel.setText("Pain Level: 2 / 10");
        layout.addView(painLabel);

        SeekBar painSeek = new SeekBar(requireContext());
        painSeek.setMax(10);
        painSeek.setProgress(2);
        painSeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress,
                                          boolean fromUser) {
                painLabel.setText("Pain Level: " + progress + " / 10");
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });
        layout.addView(painSeek);

        new AlertDialog.Builder(requireContext())
                .setTitle("Log: " + exercise.title)
                .setView(layout)
                .setPositiveButton("Save Session", (dialog, which) -> {
                    String patientId =
                            RepositoryProvider.auth().currentUserId();
                    if (patientId == null) {
                        Toast.makeText(requireContext(),
                                "Sign in again.", Toast.LENGTH_LONG).show();
                        return;
                    }
                    int reps = parseInt(
                            repsEdit.getText().toString(), exercise.defaultReps);
                    int duration = parseInt(
                            durationEdit.getText().toString(),
                            exercise.defaultDurationSec);

                    SupabaseModels.ExerciseSessionRequest request =
                            new SupabaseModels.ExerciseSessionRequest(
                                    patientId,
                                    exercise.id,
                                    reps,
                                    duration,
                                    painSeek.getProgress(),
                                    Instant.now().toString()
                            );
                    RepositoryProvider.exerciseSessions().insert(
                            request,
                            new ExerciseSessionRepository.Callback<SaveResult>() {
                                @Override
                                public void onSuccess(SaveResult result) {
                                    if (isAdded()) {
                                        Toast.makeText(
                                                requireContext(),
                                                result.offline
                                                        ? "Exercise saved offline. It will sync when online."
                                                        : "Exercise session saved.",
                                                Toast.LENGTH_SHORT).show();
                                    }
                                }

                                @Override
                                public void onError(Exception error) {
                                    Log.e(TAG, "Could not save exercise session",
                                            error);
                                    if (isAdded()) {
                                        Toast.makeText(
                                                requireContext(),
                                                "Could not save exercise: "
                                                        + error.getLocalizedMessage(),
                                                Toast.LENGTH_LONG).show();
                                    }
                                }
                            }
                    );
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private int parseInt(String value, int fallback) {
        try {
            return Math.max(0, Integer.parseInt(value.trim()));
        } catch (Exception error) {
            return fallback;
        }
    }
}
