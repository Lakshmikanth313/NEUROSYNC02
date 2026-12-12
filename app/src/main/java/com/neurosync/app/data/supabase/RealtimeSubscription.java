package com.neurosync.app.data.supabase;

public interface RealtimeSubscription {

    interface Callback {
        void onChange(RealtimeChange change);
        void onError(Exception error);
    }

    void unsubscribe();
}
