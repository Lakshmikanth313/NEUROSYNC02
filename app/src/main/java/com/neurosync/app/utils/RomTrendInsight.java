package com.neurosync.app.utils;

import com.neurosync.app.data.supabase.SupabaseModels;

import java.time.Duration;
import java.time.DateTimeException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

public final class RomTrendInsight {

    private RomTrendInsight() {
    }

    public static String fromMeasurements(
            List<SupabaseModels.RomMeasurementResponse> sessions) {
        List<SupabaseModels.RomMeasurementResponse> tracked =
                new ArrayList<>();
        for (SupabaseModels.RomMeasurementResponse measurement : sessions) {
            if (measurement == null
                    || measurement.bestAngleDeg == null
                    || measurement.measuredAt == null) {
                continue;
            }
            try {
                Instant.parse(measurement.measuredAt);
                tracked.add(measurement);
            } catch (DateTimeException ignored) {
                // Invalid timestamps cannot contribute to a time-based trend.
            }
        }
        Collections.sort(tracked, Comparator.comparing(
                measurement -> Instant.parse(measurement.measuredAt)));
        if (tracked.size() < 2) {
            return "Not enough data yet";
        }

        SupabaseModels.RomMeasurementResponse first = tracked.get(0);
        SupabaseModels.RomMeasurementResponse latest =
                tracked.get(tracked.size() - 1);
        int firstRom = Math.round(first.bestAngleDeg);
        int latestRom = Math.round(latest.bestAngleDeg);
        String change;
        if (latestRom > firstRom) {
            change = "improved from " + firstRom + "° to "
                    + latestRom + "° (+" + (latestRom - firstRom)
                    + "° since the first measurement)";
        } else if (latestRom < firstRom) {
            change = "decreased from " + firstRom + "° to "
                    + latestRom + "° (" + (latestRom - firstRom)
                    + "° since the first measurement)";
        } else {
            change = "remained at " + latestRom
                    + "° since the first measurement";
        }

        long elapsedDays = Math.max(0L, Duration.between(
                Instant.parse(first.measuredAt),
                Instant.parse(latest.measuredAt)).toDays());
        long elapsedWeeks = elapsedDays / 7L;
        String period = elapsedWeeks > 0
                ? "over " + elapsedWeeks + (elapsedWeeks == 1 ? " week" : " weeks")
                : "since the first tracked session";
        return String.format(Locale.US, "Range of Motion %s %s.",
                change, period);
    }
}
