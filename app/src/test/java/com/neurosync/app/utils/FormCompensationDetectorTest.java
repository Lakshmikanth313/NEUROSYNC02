package com.neurosync.app.utils;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class FormCompensationDetectorTest {

    @Test
    public void detectsTorsoLeanBeyondThreshold() {
        assertTrue(FormCompensationDetector.isTorsoLeaning(
                0f, 0f, 50f, 50f, 25f));
    }

    @Test
    public void doesNotFlagUprightTorsoOrInvalidCoordinates() {
        assertFalse(FormCompensationDetector.isTorsoLeaning(
                20f, 0f, 20f, 100f, 25f));
        assertFalse(FormCompensationDetector.isTorsoLeaning(
                Float.NaN, 0f, 20f, 100f, 25f));
    }
}
