package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface RomMeasurementRepository {

    void getLast100(
            String patientId,
            ExerciseSessionRepository.Callback<
                    List<SupabaseModels.RomMeasurementResponse>> callback);

    void savePhotoMeasurement(
            SupabaseModels.PhotoMeasurementRpcRequest request,
            boolean queueOnNetworkFailure,
            ExerciseSessionRepository.Callback<SaveResult> callback);

    RealtimeSubscription subscribe(
            String patientId,
            ExerciseSessionRepository.Callback<RealtimeChange> changeCallback,
            ExerciseSessionRepository.Callback<Exception> errorCallback);
}
