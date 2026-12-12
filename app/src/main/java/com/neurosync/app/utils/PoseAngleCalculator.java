package com.neurosync.app.utils;

public final class PoseAngleCalculator {

    private PoseAngleCalculator() {}

    public static float angleDegrees(
            float firstX, float firstY,
            float vertexX, float vertexY,
            float thirdX, float thirdY) {
        double firstVectorX = firstX - vertexX;
        double firstVectorY = firstY - vertexY;
        double thirdVectorX = thirdX - vertexX;
        double thirdVectorY = thirdY - vertexY;
        double firstLength = Math.hypot(firstVectorX, firstVectorY);
        double thirdLength = Math.hypot(thirdVectorX, thirdVectorY);
        if (firstLength < 0.0001d || thirdLength < 0.0001d) {
            return Float.NaN;
        }

        double cosine = (firstVectorX * thirdVectorX
                + firstVectorY * thirdVectorY) / (firstLength * thirdLength);
        cosine = Math.max(-1d, Math.min(1d, cosine));
        return (float) Math.toDegrees(Math.acos(cosine));
    }

    public static float kneeGapPercentOfTorso(
            float shoulderX, float shoulderY,
            float hipX, float hipY,
            float kneeY) {
        double torsoLength = Math.hypot(shoulderX - hipX, shoulderY - hipY);
        if (torsoLength < 1d) return Float.NaN;
        return (float) (((kneeY - hipY) / torsoLength) * 100d);
    }
}
