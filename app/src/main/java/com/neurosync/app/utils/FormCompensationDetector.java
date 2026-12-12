package com.neurosync.app.utils;

public final class FormCompensationDetector {

    private FormCompensationDetector() {
    }

    public static boolean isTorsoLeaning(float hipX, float hipY,
                                         float shoulderX, float shoulderY,
                                         float thresholdDegrees) {
        if (!Float.isFinite(hipX) || !Float.isFinite(hipY)
                || !Float.isFinite(shoulderX) || !Float.isFinite(shoulderY)
                || thresholdDegrees < 0f || thresholdDegrees >= 90f) {
            return false;
        }
        float horizontalOffset = Math.abs(shoulderX - hipX);
        float verticalOffset = Math.abs(shoulderY - hipY);
        if (verticalOffset < 1f) {
            return true;
        }
        double leanDegrees = Math.toDegrees(
                Math.atan2(horizontalOffset, verticalOffset));
        return leanDegrees > thresholdDegrees;
    }
}
