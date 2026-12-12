package com.neurosync.app.data.offline;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;

import com.google.gson.reflect.TypeToken;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

public final class OfflineQueue {

    private static final String PREFS_NAME = "neurosync_offline_queue";
    private static final String KEY_ITEMS = "items";
    private static final Type ITEM_LIST_TYPE =
            new TypeToken<List<OfflineItem>>(){}.getType();
    private final Context context;
    private final SharedPreferences preferences;

    public OfflineQueue(Context context) {
        this.context = context.getApplicationContext();
        preferences = this.context.getSharedPreferences(
                PREFS_NAME, Context.MODE_PRIVATE);
    }

    public void enqueueDailyLog(SupabaseModels.DailyLogRequest request) {
        enqueue(new OfflineItem(
                UUID.randomUUID().toString(),
                "daily_log",
                SupabaseClientProvider.gson().toJson(request)
        ));
    }

    public void enqueueExerciseSession(
            SupabaseModels.ExerciseSessionRequest request) {
        enqueue(new OfflineItem(
                UUID.randomUUID().toString(),
                "exercise_session",
                SupabaseClientProvider.gson().toJson(request)
        ));
    }

    public void enqueueCameraSession(
            SupabaseModels.CameraSessionRpcRequest request) {
        enqueue(new OfflineItem(
                UUID.randomUUID().toString(),
                "camera_session",
                SupabaseClientProvider.gson().toJson(request)
        ));
    }

    public void enqueuePhotoMeasurement(
            SupabaseModels.PhotoMeasurementRpcRequest request) {
        enqueue(new OfflineItem(
                UUID.randomUUID().toString(),
                "photo_measurement",
                SupabaseClientProvider.gson().toJson(request)
        ));
    }

    public void enqueueClinicalAssessment(
            SupabaseModels.ClinicalAssessmentRequest request) {
        enqueue(new OfflineItem(
                UUID.randomUUID().toString(),
                "clinical_assessment",
                SupabaseClientProvider.gson().toJson(request)
        ));
    }

    public synchronized List<OfflineItem> load() {
        String json = preferences.getString(KEY_ITEMS, "[]");
        try {
            List<OfflineItem> items =
                    SupabaseClientProvider.gson().fromJson(json, ITEM_LIST_TYPE);
            return items == null ? new ArrayList<>() : items;
        } catch (Exception error) {
            preferences.edit().remove(KEY_ITEMS).apply();
            return new ArrayList<>();
        }
    }

    public synchronized void remove(String itemId) {
        List<OfflineItem> items = load();
        List<OfflineItem> remaining = new ArrayList<>();
        for (OfflineItem item : items) {
            if (!item.id.equals(itemId)) remaining.add(item);
        }
        save(remaining);
    }

    public void scheduleSync() {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
        OneTimeWorkRequest request = new OneTimeWorkRequest.Builder(
                SyncWorker.class)
                .setConstraints(constraints)
                .setBackoffCriteria(
                        BackoffPolicy.EXPONENTIAL,
                        30,
                        TimeUnit.SECONDS
                )
                .build();
        WorkManager.getInstance(context).enqueueUniqueWork(
                "neurosync_supabase_sync",
                ExistingWorkPolicy.KEEP,
                request
        );
    }

    private synchronized void enqueue(OfflineItem item) {
        List<OfflineItem> items = load();
        items.add(item);
        save(items);
        scheduleSync();
    }

    private void save(List<OfflineItem> items) {
        preferences.edit()
                .putString(KEY_ITEMS,
                        SupabaseClientProvider.gson().toJson(items))
                .apply();
    }

    public static final class OfflineItem {
        public String id;
        public String type;
        public String payload;

        public OfflineItem() {}

        public OfflineItem(String id, String type, String payload) {
            this.id = id;
            this.type = type;
            this.payload = payload;
        }
    }
}
