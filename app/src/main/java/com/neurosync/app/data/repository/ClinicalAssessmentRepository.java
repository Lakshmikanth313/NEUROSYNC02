package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface ClinicalAssessmentRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void insert(SupabaseModels.ClinicalAssessmentRequest request,
                Callback<SaveResult> callback);

    void getForScale(String patientId, String scale,
                     Callback<List<SupabaseModels.ClinicalAssessmentResponse>> callback);

    RealtimeSubscription subscribe(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);
}
