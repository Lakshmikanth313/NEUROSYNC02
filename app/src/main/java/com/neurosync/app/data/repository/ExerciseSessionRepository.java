package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface ExerciseSessionRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void insert(SupabaseModels.ExerciseSessionRequest request,
                Callback<SaveResult> callback);

    void saveCameraSession(
            SupabaseModels.CameraSessionRpcRequest request,
            boolean queueOnNetworkFailure,
            Callback<SaveResult> callback);

    void getLast60(String patientId,
                   Callback<List<SupabaseModels.ExerciseSessionResponse>> callback);

    RealtimeSubscription subscribe(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);
}
