package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.SupabaseModels;

public interface ExportRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void exportData(Callback<SupabaseModels.ExportResponse> callback);
}
