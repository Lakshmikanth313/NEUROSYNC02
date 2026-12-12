package com.neurosync.app.utils;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class RepCounterTest {

    @Test
    public void countsTenCompletedSlowRepsExactlyOnceEach() {
        RepCounter counter = new RepCounter(35f, 80f, 35f, 8f, 500L);
        long time = 0L;

        for (int rep = 0; rep < 10; rep++) {
            counter.update(20f, 20f, time);
            counter.update(50f, 50f, time + 200L);
            counter.update(82f, 82f, time + 400L);
            counter.update(82f, 84f, time + 950L);
            counter.update(20f, 84f, time + 1_500L);
            time += 2_000L;
        }

        assertEquals(10, counter.getReps());
        assertEquals(10, counter.getRecords().size());
        assertEquals(1_300L, counter.getRecords().get(0).durationMillis);
        assertEquals(84f, counter.getRecords().get(0).peakRom, 0.01f);
        assertEquals(82f, counter.getRecords().get(0).peakMovement, 0.01f);
    }

    @Test
    public void doesNotCountWithoutHoldingAtTargetAndReturningDown() {
        RepCounter counter = new RepCounter(35f, 80f, 35f, 8f, 500L);
        counter.update(20f, 20f, 0L);
        counter.update(82f, 82f, 100L);
        counter.update(20f, 82f, 300L);
        assertEquals(0, counter.getReps());
    }

    @Test
    public void cancelsIncompleteMovementWhenLandmarksAreLost() {
        RepCounter counter = new RepCounter(35f, 80f, 35f, 8f, 500L);
        counter.update(20f, 20f, 0L);
        counter.update(50f, 50f, 100L);
        counter.cancelCurrentCycle();
        RepCounter.Snapshot snapshot = counter.update(20f, 20f, 200L);
        assertEquals(0, snapshot.reps);
        assertEquals(RepCounter.Phase.DOWN, snapshot.phase);
        assertNull(snapshot.completedRep);
    }

    @Test
    public void exposesCompletedRepOnlyOnTheReturnToStart() {
        RepCounter counter = new RepCounter(35f, 80f, 35f, 8f, 500L);
        counter.update(50f, 50f, 100L);
        counter.update(82f, 82f, 200L);
        RepCounter.Snapshot held = counter.update(82f, 82f, 800L);
        assertNull(held.completedRep);
        RepCounter.Snapshot returned = counter.update(20f, 82f, 1_000L);
        assertNotNull(returned.completedRep);
    }

    @Test
    public void countsKneeLiftUsingCalibratedRelativeHeight() {
        RepCounter counter = new RepCounter(0f, 12f, 5f, 2f, 500L);
        counter.update(0f, 90f, 0L);
        counter.update(8f, 92f, 100L);
        counter.update(13f, 95f, 200L);
        counter.update(13f, 96f, 750L);
        RepCounter.Snapshot completed = counter.update(0f, 91f, 1_200L);
        assertEquals(1, completed.reps);
        assertNotNull(completed.completedRep);
        assertEquals(96f, completed.completedRep.peakRom, 0.01f);
    }
}
