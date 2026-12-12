package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface AlertRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void getAlerts(Callback<List<SupabaseModels.AlertResponse>> callback);

    void acknowledge(String alertId, Callback<Void> callback);

    RealtimeSubscription subscribe(
            Callback<SupabaseModels.AlertResponse> changeCallback,
            Callback<Exception> errorCallback);
}
