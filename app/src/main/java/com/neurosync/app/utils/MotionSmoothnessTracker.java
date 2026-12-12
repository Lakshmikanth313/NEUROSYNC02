package com.neurosync.app.utils;

public final class MotionSmoothnessTracker {

    private double totalAbsoluteFilterError;
    private int sampleCount;

    public void add(float rawAngle, float smoothedAngle) {
        if (!Float.isFinite(rawAngle) || !Float.isFinite(smoothedAngle)) {
            return;
        }
        totalAbsoluteFilterError += Math.abs(rawAngle - smoothedAngle);
        sampleCount++;
    }

    public Float score() {
        if (sampleCount == 0) {
            return null;
        }
        double meanFilterError = totalAbsoluteFilterError / sampleCount;
        return (float) Math.max(0, Math.min(100, 100 - meanFilterError * 5));
    }

    public void reset() {
        totalAbsoluteFilterError = 0;
        sampleCount = 0;
    }
}
