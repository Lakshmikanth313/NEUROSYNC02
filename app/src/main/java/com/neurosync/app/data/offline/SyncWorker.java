package com.neurosync.app.data.offline;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import com.neurosync.app.data.repository.ClinicalAssessmentRepository;
import com.neurosync.app.data.repository.DailyLogRepository;
import com.neurosync.app.data.repository.ExerciseSessionRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.repository.SaveResult;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public final class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context context,
                      @NonNull WorkerParameters parameters) {
        super(context, parameters);
    }

    @NonNull
    @Override
    public Result doWork() {
        RepositoryProvider.init(getApplicationContext());
        OfflineQueue queue = new OfflineQueue(getApplicationContext());
        List<OfflineQueue.OfflineItem> items = queue.load();
        boolean retry = false;

        for (OfflineQueue.OfflineItem item : items) {
            boolean success = syncItem(item);
            if (success) {
                queue.remove(item.id);
            } else {
                retry = true;
            }
        }
        return retry ? Result.retry() : Result.success();
    }

    private boolean syncItem(OfflineQueue.OfflineItem item) {
        CountDownLatch latch = new CountDownLatch(1);
        final boolean[] success = {false};
        final boolean[] retry = {false};

        if ("daily_log".equals(item.type)) {
            SupabaseModels.DailyLogRequest request =
                    SupabaseClientProvider.gson().fromJson(
                            item.payload,
                            SupabaseModels.DailyLogRequest.class
                    );
            RepositoryProvider.dailyLogs().save(
                    request,
                    new DailyLogRepository.Callback<SaveResult>() {
                        @Override
                        public void onSuccess(SaveResult result) {
                            success[0] = !result.offline;
                            retry[0] = result.offline;
                            latch.countDown();
                        }

                        @Override
                        public void onError(Exception error) {
                            retry[0] = isNetworkError(error);
                            latch.countDown();
                        }
                    }
            );
        } else if ("exercise_session".equals(item.type)) {
            SupabaseModels.ExerciseSessionRequest request =
                    SupabaseClientProvider.gson().fromJson(
                            item.payload,
                            SupabaseModels.ExerciseSessionRequest.class
                    );
            RepositoryProvider.exerciseSessions().insert(
                    request,
                    new ExerciseSessionRepository.Callback<SaveResult>() {
                        @Override
                        public void onSuccess(SaveResult result) {
                            success[0] = !result.offline;
                            retry[0] = result.offline;
                            latch.countDown();
                        }

                        @Override
                        public void onError(Exception error) {
                            retry[0] = isNetworkError(error);
                            latch.countDown();
                        }
                    }
            );
        } else if ("camera_session".equals(item.type)) {
            SupabaseModels.CameraSessionRpcRequest request =
                    SupabaseClientProvider.gson().fromJson(
                            item.payload,
                            SupabaseModels.CameraSessionRpcRequest.class);
            RepositoryProvider.exerciseSessions().saveCameraSession(
                    request,
                    false,
                    new ExerciseSessionRepository.Callback<SaveResult>() {
                        @Override
                        public void onSuccess(SaveResult result) {
                            success[0] = !result.offline;
                            retry[0] = result.offline;
                            latch.countDown();
                        }

                        @Override
                        public void onError(Exception error) {
                            retry[0] = isNetworkError(error);
                            latch.countDown();
                        }
                    });
        } else if ("photo_measurement".equals(item.type)) {
            SupabaseModels.PhotoMeasurementRpcRequest request =
                    SupabaseClientProvider.gson().fromJson(
                            item.payload,
                            SupabaseModels.PhotoMeasurementRpcRequest.class);
            RepositoryProvider.romMeasurements().savePhotoMeasurement(
                    request,
                    false,
                    new ExerciseSessionRepository.Callback<SaveResult>() {
                        @Override
                        public void onSuccess(SaveResult result) {
                            success[0] = !result.offline;
                            retry[0] = result.offline;
                            latch.countDown();
                        }

                        @Override
                        public void onError(Exception error) {
                            retry[0] = isNetworkError(error);
                            latch.countDown();
                        }
                    });
        } else if ("clinical_assessment".equals(item.type)) {
            SupabaseModels.ClinicalAssessmentRequest request =
                    SupabaseClientProvider.gson().fromJson(
                            item.payload,
                            SupabaseModels.ClinicalAssessmentRequest.class
                    );
            RepositoryProvider.clinicalAssessments().insert(
                    request,
                    new ClinicalAssessmentRepository.Callback<SaveResult>() {
                        @Override
                        public void onSuccess(SaveResult result) {
                            success[0] = !result.offline;
                            retry[0] = result.offline;
                            latch.countDown();
                        }

                        @Override
                        public void onError(Exception error) {
                            retry[0] = isNetworkError(error);
                            latch.countDown();
                        }
                    }
            );
        } else {
            return true;
        }

        try {
            latch.await(30, TimeUnit.SECONDS);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            return false;
        }
        return success[0] && !retry[0];
    }

    private boolean isNetworkError(Exception error) {
        return error instanceof SupabaseAuthException
                && ((SupabaseAuthException) error).getStatusCode() == 0;
    }
}
