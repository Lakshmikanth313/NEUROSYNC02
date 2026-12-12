package com.neurosync.app.utils;

import java.util.ArrayDeque;
import java.util.Deque;

public final class MovingAverageFilter {

    private final int windowSize;
    private final Deque<Float> values = new ArrayDeque<>();
    private float sum;

    public MovingAverageFilter(int windowSize) {
        if (windowSize < 1) {
            throw new IllegalArgumentException("windowSize must be positive.");
        }
        this.windowSize = windowSize;
    }

    public float add(float value) {
        values.addLast(value);
        sum += value;
        if (values.size() > windowSize) {
            sum -= values.removeFirst();
        }
        return average();
    }

    public float average() {
        if (values.isEmpty()) return Float.NaN;
        return sum / values.size();
    }

    public boolean hasValues() {
        return !values.isEmpty();
    }

    public void reset() {
        values.clear();
        sum = 0f;
    }
}
