package com.neurosync.app.model;

public class Exercise {
    public final String id;
    public final String title;
    public final String category; // "motor" | "cognitive" | "language"
    public final String description;
    public final int defaultSets;
    public final int defaultReps;
    public final int defaultDurationSec;
    public final String difficulty;

    public Exercise(String id, String title, String category, String description,
                    int defaultSets, int defaultReps, int defaultDurationSec, String difficulty) {
        this.id = id;
        this.title = title;
        this.category = category;
        this.description = description;
        this.defaultSets = defaultSets;
        this.defaultReps = defaultReps;
        this.defaultDurationSec = defaultDurationSec;
        this.difficulty = difficulty;
    }
}
