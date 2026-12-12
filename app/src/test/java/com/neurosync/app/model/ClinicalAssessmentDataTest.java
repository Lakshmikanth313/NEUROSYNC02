package com.neurosync.app.model;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.HashMap;
import java.util.Map;

public class ClinicalAssessmentDataTest {

    @Test
    public void maximumScoresMatchPublishedScaleRanges() {
        assertMaximum(ClinicalAssessmentData.BARTHEL, 10, 100);
        assertMaximum(ClinicalAssessmentData.BERG, 14, 56);
        assertMaximum(ClinicalAssessmentData.FMA_UE, 33, 66);
    }

    @Test
    public void mcidThresholdIsInclusive() {
        ClinicalAssessmentData.ScaleDefinition barthel =
                ClinicalAssessmentData.getScale(ClinicalAssessmentData.BARTHEL);
        assertTrue(ClinicalAssessmentData.mcidReached(barthel, 50, 60));
        assertFalse(ClinicalAssessmentData.mcidReached(barthel, 50, 59));
    }

    @Test
    public void allItemsMustBeAnswered() {
        ClinicalAssessmentData.ScaleDefinition berg =
                ClinicalAssessmentData.getScale(ClinicalAssessmentData.BERG);
        Map<String, Integer> answers = new HashMap<>();
        assertFalse(ClinicalAssessmentData.allItemsAnswered(berg, answers));
        for (ClinicalAssessmentData.ItemDefinition item : berg.items) {
            answers.put(item.id, 4);
        }
        assertTrue(ClinicalAssessmentData.allItemsAnswered(berg, answers));
        assertEquals(56, ClinicalAssessmentData.calculateTotal(berg, answers));
    }

    private void assertMaximum(String scaleKey, int itemCount, int maxScore) {
        ClinicalAssessmentData.ScaleDefinition scale =
                ClinicalAssessmentData.getScale(scaleKey);
        assertEquals(itemCount, scale.items.size());
        assertEquals(maxScore, scale.maxScore);
        Map<String, Integer> answers = new HashMap<>();
        for (ClinicalAssessmentData.ItemDefinition item : scale.items) {
            int maximum = item.options.get(item.options.size() - 1).score;
            answers.put(item.id, maximum);
        }
        assertEquals(maxScore,
                ClinicalAssessmentData.calculateTotal(scale, answers));
    }
}
