package com.neurosync.app.utils;

import com.google.mlkit.vision.pose.PoseLandmark;

public final class PoseExerciseDefinition {

    public enum MovementMetric {
        JOINT_ANGLE,
        RELATIVE_KNEE_LIFT
    }

    public final String exerciseId;
    public final String displayName;
    public final MovementMetric movementMetric;
    public final int leftJointA;
    public final int leftVertex;
    public final int leftJointC;
    public final int rightJointA;
    public final int rightVertex;
    public final int rightJointC;
    public final float startAngle;
    public final float targetAngle;
    public final float lowerAngle;
    public final float tolerance;
    public final long holdMillis;
    public final float minimumLandmarkConfidence;

    private PoseExerciseDefinition(
            String exerciseId,
            String displayName,
            MovementMetric movementMetric,
            int leftJointA,
            int leftVertex,
            int leftJointC,
            int rightJointA,
            int rightVertex,
            int rightJointC,
            float startAngle,
            float targetAngle,
            float lowerAngle,
            float tolerance,
            long holdMillis,
            float minimumLandmarkConfidence) {
        this.exerciseId = exerciseId;
        this.displayName = displayName;
        this.movementMetric = movementMetric;
        this.leftJointA = leftJointA;
        this.leftVertex = leftVertex;
        this.leftJointC = leftJointC;
        this.rightJointA = rightJointA;
        this.rightVertex = rightVertex;
        this.rightJointC = rightJointC;
        this.startAngle = startAngle;
        this.targetAngle = targetAngle;
        this.lowerAngle = lowerAngle;
        this.tolerance = tolerance;
        this.holdMillis = holdMillis;
        this.minimumLandmarkConfidence = minimumLandmarkConfidence;
    }

    public static PoseExerciseDefinition forExercise(String exerciseId) {
        if ("ex_shoulder_reach".equals(exerciseId)) {
            return new PoseExerciseDefinition(
                    exerciseId,
                    "Shoulder flexion",
                    MovementMetric.JOINT_ANGLE,
                    PoseLandmark.LEFT_HIP,
                    PoseLandmark.LEFT_SHOULDER,
                    PoseLandmark.LEFT_ELBOW,
                    PoseLandmark.RIGHT_HIP,
                    PoseLandmark.RIGHT_SHOULDER,
                    PoseLandmark.RIGHT_ELBOW,
                    35f,
                    80f,
                    35f,
                    8f,
                    500L,
                    0.55f
            );
        }
        if ("ex_seated_march".equals(exerciseId)) {
            return new PoseExerciseDefinition(
                    exerciseId,
                    "Seated knee lift",
                    MovementMetric.RELATIVE_KNEE_LIFT,
                    PoseLandmark.LEFT_HIP,
                    PoseLandmark.LEFT_KNEE,
                    PoseLandmark.LEFT_ANKLE,
                    PoseLandmark.RIGHT_HIP,
                    PoseLandmark.RIGHT_KNEE,
                    PoseLandmark.RIGHT_ANKLE,
                    0f,
                    12f,
                    5f,
                    2f,
                    500L,
                    0.55f
            );
        }
        return null;
    }

    public int jointA(boolean leftSide) {
        return leftSide ? leftJointA : rightJointA;
    }

    public int vertex(boolean leftSide) {
        return leftSide ? leftVertex : rightVertex;
    }

    public int jointC(boolean leftSide) {
        return leftSide ? leftJointC : rightJointC;
    }

    public int shoulder(boolean leftSide) {
        return leftSide ? PoseLandmark.LEFT_SHOULDER : PoseLandmark.RIGHT_SHOULDER;
    }

    public int hip(boolean leftSide) {
        return leftSide ? PoseLandmark.LEFT_HIP : PoseLandmark.RIGHT_HIP;
    }
}
