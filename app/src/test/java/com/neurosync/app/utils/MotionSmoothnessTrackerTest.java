package com.neurosync.app.utils;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import org.junit.Test;

public class MotionSmoothnessTrackerTest {

    @Test
    public void returnsNoScoreWithoutCameraSamples() {
        assertNull(new MotionSmoothnessTracker().score());
    }

    @Test
    public void scoreFallsAsRawPoseSignalDiffersFromSmoothedSignal() {
        MotionSmoothnessTracker tracker = new MotionSmoothnessTracker();
        tracker.add(45f, 45f);
        tracker.add(50f, 45f);

        assertEquals(87.5f, tracker.score(), 0.01f);
    }

    @Test
    public void ignoresNonFinitePoseSamples() {
        MotionSmoothnessTracker tracker = new MotionSmoothnessTracker();
        tracker.add(Float.NaN, 45f);

        assertNull(tracker.score());
    }
}
