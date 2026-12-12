package com.neurosync.app.utils;

import com.neurosync.app.model.Exercise;

import java.util.Arrays;
import java.util.List;

public final class ExerciseCatalog {

    private ExerciseCatalog() {}

    public static List<Exercise> getDefaultExercises() {
        return Arrays.asList(
                new Exercise(
                        "ex_shoulder_reach",
                        "Guided Shoulder Reach",
                        "motor",
                        "Slowly raise your affected arm forward to shoulder height and lower with control.",
                        3, 10, 300, "easy"
                ),
                new Exercise(
                        "ex_grip_squeeze",
                        "Hand Grip & Release",
                        "motor",
                        "Squeeze a soft ball or towel for 3 seconds, then open fingers wide.",
                        3, 12, 240, "easy"
                ),
                new Exercise(
                        "ex_seated_march",
                        "Seated Knee Lift",
                        "motor",
                        "While seated upright, alternate lifting each knee 10 cm off the floor.",
                        3, 15, 360, "medium"
                )
        );
    }
}
