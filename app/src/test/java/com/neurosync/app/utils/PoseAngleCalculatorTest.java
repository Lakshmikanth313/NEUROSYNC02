package com.neurosync.app.utils;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PoseAngleCalculatorTest {

    @Test
    public void calculatesRightAngleAndStraightAngle() {
        assertEquals(
                90f,
                PoseAngleCalculator.angleDegrees(
                        0f, 1f,
                        0f, 0f,
                        1f, 0f),
                0.01f);
        assertEquals(
                180f,
                PoseAngleCalculator.angleDegrees(
                        -1f, 0f,
                        0f, 0f,
                        1f, 0f),
                0.01f);
    }

    @Test
    public void returnsNaNForMissingSegmentLength() {
        assertTrue(Float.isNaN(PoseAngleCalculator.angleDegrees(
                1f, 1f,
                1f, 1f,
                2f, 2f)));
    }

    @Test
    public void normalizesKneeHeightByTorsoLength() {
        assertEquals(
                50f,
                PoseAngleCalculator.kneeGapPercentOfTorso(
                        0f, 0f,
                        0f, 10f,
                        15f),
                0.01f);
    }
}
