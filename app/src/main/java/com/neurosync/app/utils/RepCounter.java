package com.neurosync.app.utils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class RepCounter {

    public enum Phase {
        DOWN,
        UP,
        HOLD,
        RETURN
    }

    public static final class RepRecord {
        public final float peakRom;
        public final float peakMovement;
        public final long durationMillis;

        RepRecord(float peakRom, float peakMovement, long durationMillis) {
            this.peakRom = peakRom;
            this.peakMovement = peakMovement;
            this.durationMillis = durationMillis;
        }
    }

    public static final class Snapshot {
        public final int reps;
        public final Phase phase;
        public final String cue;
        public final int progressPercent;
        @androidx.annotation.Nullable
        public final RepRecord completedRep;

        Snapshot(int reps, Phase phase, String cue, int progressPercent,
                 @androidx.annotation.Nullable RepRecord completedRep) {
            this.reps = reps;
            this.phase = phase;
            this.cue = cue;
            this.progressPercent = progressPercent;
            this.completedRep = completedRep;
        }
    }

    private final float startAngle;
    private final float targetAngle;
    private final float lowerAngle;
    private final float tolerance;
    private final long holdMillis;
    private final List<RepRecord> records = new ArrayList<>();

    private Phase phase = Phase.DOWN;
    private long movementStartedAt;
    private long holdStartedAt;
    private float peakRom;
    private float peakMovement;
    private int reps;
    private String cue = "Ready when you are.";

    public RepCounter(float startAngle, float targetAngle, float lowerAngle,
                      float tolerance, long holdMillis) {
        if (targetAngle <= lowerAngle || lowerAngle < startAngle
                || tolerance < 0f || holdMillis < 0L) {
            throw new IllegalArgumentException("Invalid rep-counter thresholds.");
        }
        this.startAngle = startAngle;
        this.targetAngle = targetAngle;
        this.lowerAngle = lowerAngle;
        this.tolerance = tolerance;
        this.holdMillis = holdMillis;
    }

    public Snapshot update(float movementValue, float romValue, long nowMillis) {
        if (Float.isNaN(movementValue) || Float.isInfinite(movementValue)
                || Float.isNaN(romValue) || Float.isInfinite(romValue)) {
            cancelCurrentCycle();
            return snapshot(movementValue, null);
        }

        RepRecord completed = null;
        switch (phase) {
            case DOWN:
                cue = "Ready when you are.";
                if (movementValue > lowerAngle + tolerance) {
                    phase = Phase.UP;
                    movementStartedAt = nowMillis;
                    peakRom = romValue;
                    peakMovement = movementValue;
                    cue = "Raise a little higher.";
                }
                break;
            case UP:
                peakRom = Math.max(peakRom, romValue);
                peakMovement = Math.max(peakMovement, movementValue);
                if (movementValue >= targetAngle - tolerance) {
                    phase = Phase.HOLD;
                    holdStartedAt = nowMillis;
                    cue = "Hold steady.";
                } else if (movementValue <= lowerAngle + tolerance) {
                    resetCycle();
                    cue = "Ready when you are.";
                }
                break;
            case HOLD:
                peakRom = Math.max(peakRom, romValue);
                peakMovement = Math.max(peakMovement, movementValue);
                if (movementValue < targetAngle - tolerance) {
                    phase = Phase.UP;
                    cue = "Raise a little higher.";
                } else if (nowMillis - holdStartedAt >= holdMillis) {
                    phase = Phase.RETURN;
                    cue = "Slow down and return to the start.";
                }
                break;
            case RETURN:
                peakRom = Math.max(peakRom, romValue);
                peakMovement = Math.max(peakMovement, movementValue);
                if (movementValue <= lowerAngle + tolerance) {
                    long duration = Math.max(0L, nowMillis - movementStartedAt);
                    completed = new RepRecord(peakRom, peakMovement, duration);
                    records.add(completed);
                    reps++;
                    resetCycle();
                    cue = duration < 900L
                            ? "Good rep. Slow down next time."
                            : "Good rep.";
                }
                break;
        }
        return snapshot(movementValue, completed);
    }

    public void cancelCurrentCycle() {
        resetCycle();
        cue = "Move into view, then start again.";
    }

    public void resetAll() {
        resetCycle();
        records.clear();
        reps = 0;
        cue = "Ready when you are.";
    }

    public int getReps() {
        return reps;
    }

    public Phase getPhase() {
        return phase;
    }

    public List<RepRecord> getRecords() {
        return Collections.unmodifiableList(new ArrayList<>(records));
    }

    private Snapshot snapshot(float movementValue,
                             @androidx.annotation.Nullable RepRecord completed) {
        float range = targetAngle - startAngle;
        int progress = Float.isFinite(movementValue)
                ? Math.max(0, Math.min(100,
                Math.round(((movementValue - startAngle) / range) * 100f)))
                : 0;
        return new Snapshot(reps, phase, cue, progress, completed);
    }

    private void resetCycle() {
        phase = Phase.DOWN;
        movementStartedAt = 0L;
        holdStartedAt = 0L;
        peakRom = Float.NEGATIVE_INFINITY;
        peakMovement = Float.NEGATIVE_INFINITY;
    }
}
