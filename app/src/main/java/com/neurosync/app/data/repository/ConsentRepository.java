package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

public interface ConsentRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void get(Callback<SupabaseModels.ConsentResponse> callback);

    void update(String key, boolean value, Callback<Void> callback);

    RealtimeSubscription subscribe(
            Callback<SupabaseModels.ConsentResponse> changeCallback,
            Callback<Exception> errorCallback);
}
