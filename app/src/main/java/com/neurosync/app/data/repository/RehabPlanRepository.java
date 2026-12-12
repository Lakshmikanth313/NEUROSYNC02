package com.neurosync.app.data.repository;

public interface RehabPlanRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void insert(String patientId, String title, int reps,
                String notes, int prescribedSessionsPerWeek,
                Callback<Void> callback);
}
