package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface DailyLogRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void save(SupabaseModels.DailyLogRequest request,
              Callback<SaveResult> callback);

    void getLast30(Callback<List<SupabaseModels.DailyLogResponse>> callback);

    RealtimeSubscription subscribe(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);
}
