package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface RecoveryIndexRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void getCurrent(String patientId,
                    Callback<SupabaseModels.RecoveryIndexResponse> callback);

    void getHistory(String patientId,
                    Callback<List<SupabaseModels.RecoveryHistoryResponse>> callback);

    RealtimeSubscription subscribeCurrent(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);

    RealtimeSubscription subscribeHistory(
            String patientId,
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);
}
