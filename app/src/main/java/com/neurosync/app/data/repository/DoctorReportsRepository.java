package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface DoctorReportsRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void upload(byte[] bytes, String contentType, String doctorName,
                String reportDate, Callback<String> callback);

    void getReports(Callback<List<SupabaseModels.DoctorReportResponse>> callback);

    void getReport(String reportId,
                   Callback<SupabaseModels.DoctorReportResponse> callback);

    void updateReport(String reportId,
                      SupabaseModels.DoctorReportUpdateRequest request,
                      Callback<Void> callback);

    void createSignedUrl(String storagePath,
                         Callback<String> callback);

    RealtimeSubscription subscribe(
            Callback<com.neurosync.app.data.supabase.RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);
}
