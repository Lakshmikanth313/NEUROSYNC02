package com.neurosync.app.data.supabase;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.neurosync.app.data.supabase.SupabaseModels.ExerciseRomRep;
import com.neurosync.app.data.supabase.SupabaseModels.ExerciseSessionRequest;

import org.junit.Test;

import java.util.Collections;

public class ExerciseSessionRequestSerializationTest {

    @Test
    public void cameraMetricsAndRepRecordsSurviveOfflineQueueSerialization() {
        ExerciseSessionRequest request = new ExerciseSessionRequest(
                "patient",
                "guided-shoulder-reach",
                1,
                38,
                2,
                "2026-03-01T10:00:00Z",
                1,
                false,
                null,
                3,
                true,
                1,
                91f,
                91f,
                80f,
                true,
                84.5f,
                Collections.singletonList(
                        new ExerciseRomRep(1, 91f, 91f, 2100L)));

        JsonObject json = JsonParser.parseString(
                SupabaseClientProvider.gson().toJson(request)).getAsJsonObject();
        ExerciseSessionRequest restored = SupabaseClientProvider.gson()
                .fromJson(json, ExerciseSessionRequest.class);

        assertTrue(json.get("tracked_by_camera").getAsBoolean());
        assertEquals(1, json.get("reps_counted").getAsInt());
        assertEquals(91f, json.get("best_rom_deg").getAsFloat(), 0.01f);
        assertEquals(84.5f, json.get("smoothness_score").getAsFloat(), 0.01f);
        assertTrue(json.get("compensation_flag").getAsBoolean());
        assertEquals(1, json.getAsJsonArray("rom_per_rep").size());
        assertEquals(2100L, json.getAsJsonArray("rom_per_rep")
                .get(0).getAsJsonObject().get("duration_millis").getAsLong());
        assertEquals(3, restored.fatigueLevel.intValue());
        assertEquals(91f, restored.romPerRep.get(0).peakRomDeg, 0.01f);
    }

    @Test
    public void existingManualSessionRequestsRemainUntracked() {
        ExerciseSessionRequest request = new ExerciseSessionRequest(
                "patient", "seated-knee-lift", 8, 60, 2,
                "2026-03-01T10:00:00Z");
        JsonObject json = JsonParser.parseString(
                SupabaseClientProvider.gson().toJson(request)).getAsJsonObject();

        assertFalse(json.get("tracked_by_camera").getAsBoolean());
        assertEquals(8, json.get("reps_counted").getAsInt());
    }
}
