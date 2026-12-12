package com.neurosync.app.utils;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import com.google.gson.Gson;
import com.google.gson.JsonParseException;
import com.google.gson.reflect.TypeToken;

import java.lang.reflect.Type;
import java.util.HashMap;
import java.util.Map;

public final class ClinicalAssessmentDraftStore {

    private static final String TAG = "NeuroSyncDraftStore";
    private static final String PREFS_NAME = "neurosync_clinical_assessment_drafts";
    private static final Gson GSON = new Gson();
    private static final Type DRAFT_TYPE = new TypeToken<Draft>(){}.getType();

    private ClinicalAssessmentDraftStore() {}

    public static void save(Context context, String scaleKey, Draft draft) {
        prefs(context).edit()
                .putString(scaleKey, GSON.toJson(draft))
                .apply();
    }

    public static Draft load(Context context, String scaleKey) {
        String json = prefs(context).getString(scaleKey, null);
        if (json == null || json.trim().isEmpty()) return null;
        try {
            return GSON.fromJson(json, DRAFT_TYPE);
        } catch (JsonParseException error) {
            Log.w(TAG, "Discarding invalid clinical assessment draft", error);
            clear(context, scaleKey);
            return null;
        }
    }

    public static void clear(Context context, String scaleKey) {
        prefs(context).edit().remove(scaleKey).apply();
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static final class Draft {
        public Map<String, Integer> itemScores = new HashMap<>();
        public int currentIndex;
        public String performedBy = "self";
        public long savedAt;
    }
}
