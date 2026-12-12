package com.neurosync.app.data.supabase;

import java.util.Map;

public final class RealtimeChange {

    public final String eventType;
    public final Map<String, Object> record;
    public final Map<String, Object> oldRecord;

    public RealtimeChange(String eventType,
                          Map<String, Object> record,
                          Map<String, Object> oldRecord) {
        this.eventType = eventType;
        this.record = record;
        this.oldRecord = oldRecord;
    }
}
