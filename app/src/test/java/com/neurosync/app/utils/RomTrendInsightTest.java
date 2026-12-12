package com.neurosync.app.utils;

import static org.junit.Assert.assertEquals;

import com.neurosync.app.data.supabase.SupabaseModels;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

public class RomTrendInsightTest {

    @Test
    public void reportsImprovementAndChangeOverWholeWeeks() {
        assertEquals(
                "Range of Motion improved from 62° to 78° (+16° since the first measurement) over 3 weeks.",
                RomTrendInsight.fromMeasurements(Arrays.asList(
                        measurement("2026-01-01T10:00:00Z", 62f),
                        measurement("2026-01-22T10:00:00Z", 78f))));
    }

    @Test
    public void saysNotEnoughDataForOneOrNoSessions() {
        assertEquals("Not enough data yet",
                RomTrendInsight.fromMeasurements(Collections.singletonList(
                measurement("2026-01-01T10:00:00Z", 62f))));
        assertEquals("Not enough data yet",
                RomTrendInsight.fromMeasurements(Collections.emptyList()));
    }

    @Test
    public void reportsDecreaseWithoutCallingItAnImprovement() {
        assertEquals(
                "Range of Motion decreased from 78° to 62° (-16° since the first measurement) over 1 week.",
                RomTrendInsight.fromMeasurements(Arrays.asList(
                        measurement("2026-01-01T10:00:00Z", 78f),
                        measurement("2026-01-08T10:00:00Z", 62f))));
    }

    private SupabaseModels.RomMeasurementResponse measurement(
            String completedAt, float rom) {
        SupabaseModels.RomMeasurementResponse measurement =
                new SupabaseModels.RomMeasurementResponse();
        measurement.measuredAt = completedAt;
        measurement.bestAngleDeg = rom;
        return measurement;
    }
}
