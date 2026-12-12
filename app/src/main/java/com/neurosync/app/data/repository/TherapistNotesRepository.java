package com.neurosync.app.data.repository;

public interface TherapistNotesRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    void insert(String patientId, String note, Callback<Void> callback);
}
