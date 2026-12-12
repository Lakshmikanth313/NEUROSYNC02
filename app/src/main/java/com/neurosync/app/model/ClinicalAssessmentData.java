package com.neurosync.app.model;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Published clinical scale item lists and scoring rules:
 * - Barthel Index (Mahoney & Barthel, 1965)
 * - Berg Balance Scale (Berg et al., 1989)
 * - Fugl-Meyer Assessment Upper Extremity Motor Score (Fugl-Meyer et al., 1975)
 *
 * These definitions are for clinically supervised administration. They do not
 * replace the official assessment worksheet or a qualified clinician.
 */
public final class ClinicalAssessmentData {

    public static final String BARTHEL = "barthel";
    public static final String BERG = "berg";
    public static final String FMA_UE = "fma_ue";

    private static final ScaleDefinition BARTHEL_DEFINITION = buildBarthel();
    private static final ScaleDefinition BERG_DEFINITION = buildBerg();
    private static final ScaleDefinition FMA_DEFINITION = buildFma();

    private ClinicalAssessmentData() {}

    public static ScaleDefinition getScale(String key) {
        if (BARTHEL.equals(key)) return BARTHEL_DEFINITION;
        if (BERG.equals(key)) return BERG_DEFINITION;
        if (FMA_UE.equals(key)) return FMA_DEFINITION;
        return null;
    }

    public static int calculateTotal(ScaleDefinition scale, Map<String, Integer> itemScores) {
        int total = 0;
        for (ItemDefinition item : scale.items) {
            Integer score = itemScores.get(item.id);
            if (score != null) total += score;
        }
        return total;
    }

    public static boolean allItemsAnswered(ScaleDefinition scale,
                                           Map<String, Integer> itemScores) {
        for (ItemDefinition item : scale.items) {
            if (!itemScores.containsKey(item.id)) return false;
        }
        return true;
    }

    public static boolean mcidReached(ScaleDefinition scale,
                                      int baselineScore,
                                      int followUpScore) {
        return followUpScore - baselineScore >= scale.mcid;
    }

    public static final class ScaleDefinition {
        public final String key;
        public final String title;
        public final int maxScore;
        public final int mcid;
        public final List<ItemDefinition> items;

        private ScaleDefinition(String key, String title, int maxScore, int mcid,
                                List<ItemDefinition> items) {
            this.key = key;
            this.title = title;
            this.maxScore = maxScore;
            this.mcid = mcid;
            this.items = Collections.unmodifiableList(items);
        }
    }

    public static final class ItemDefinition {
        public final String id;
        public final String title;
        public final String instruction;
        public final List<Option> options;

        private ItemDefinition(String id, String title, String instruction,
                               List<Option> options) {
            this.id = id;
            this.title = title;
            this.instruction = instruction;
            this.options = Collections.unmodifiableList(options);
        }
    }

    public static final class Option {
        public final String label;
        public final int score;

        private Option(String label, int score) {
            this.label = label;
            this.score = score;
        }
    }

    private static ScaleDefinition buildBarthel() {
        List<ItemDefinition> items = Arrays.asList(
                item("feeding", "Feeding",
                        "Observe or ask about the patient's usual feeding ability.",
                        option("0 - Unable", 0),
                        option("5 - Needs help cutting, spreading butter, or similar", 5),
                        option("10 - Independent", 10)),
                item("bathing", "Bathing",
                        "Score the patient's usual bathing ability.",
                        option("0 - Dependent", 0),
                        option("5 - Independent", 5)),
                item("grooming", "Personal Grooming",
                        "Score washing face, combing hair, shaving, and brushing teeth.",
                        option("0 - Needs help", 0),
                        option("5 - Independent", 5)),
                item("dressing", "Dressing",
                        "Score the patient's usual dressing ability.",
                        option("0 - Dependent", 0),
                        option("5 - Needs help", 5),
                        option("10 - Independent", 10)),
                item("bowels", "Bowels",
                        "Score bowel continence over the usual period.",
                        option("0 - Incontinent", 0),
                        option("5 - Occasional accident", 5),
                        option("10 - Continent", 10)),
                item("bladder", "Bladder",
                        "Score bladder continence over the usual period.",
                        option("0 - Incontinent or catheterized and unable to manage", 0),
                        option("5 - Occasional accident", 5),
                        option("10 - Continent", 10)),
                item("toilet_use", "Toilet Use",
                        "Score the patient's usual toilet transfer and hygiene ability.",
                        option("0 - Dependent", 0),
                        option("5 - Needs help", 5),
                        option("10 - Independent", 10)),
                item("transfers", "Bed to Chair / Chair to Bed Transfer",
                        "Score the patient's usual transfer ability.",
                        option("0 - Unable", 0),
                        option("5 - Major help", 5),
                        option("10 - Minor help", 10),
                        option("15 - Independent", 15)),
                item("mobility", "Mobility",
                        "Score the patient's usual mobility on level surfaces.",
                        option("0 - Immobile", 0),
                        option("5 - Wheelchair independent", 5),
                        option("10 - Walks with help", 10),
                        option("15 - Independent", 15)),
                item("stairs", "Stairs",
                        "Score the patient's usual ability to use stairs.",
                        option("0 - Unable", 0),
                        option("5 - Needs help", 5),
                        option("10 - Independent", 10))
        );
        return new ScaleDefinition(BARTHEL, "Barthel Index", 100, 10, items);
    }

    private static ScaleDefinition buildBerg() {
        List<ItemDefinition> items = Arrays.asList(
                berg("sit_to_stand", "1. Sitting to Standing",
                        "Score the ability to rise from a chair.",
                        "0 - Needs moderate or maximal assistance",
                        "1 - Needs minimal assistance to stand or stabilize",
                        "2 - Able to stand using hands after several tries",
                        "3 - Able to stand independently using hands",
                        "4 - Able to stand independently without using hands"),
                berg("stand_unsupported", "2. Stand Unsupported",
                        "Score safe unsupported standing.",
                        "0 - Unable",
                        "1 - Able for 30 seconds with supervision",
                        "2 - Able for 30 seconds unsupported",
                        "3 - Able for 2 minutes unsupported",
                        "4 - Able for 2 minutes safely"),
                berg("sit_unsupported", "3. Sit Unsupported",
                        "Score safe unsupported sitting.",
                        "0 - Unable",
                        "1 - Able for 10 seconds",
                        "2 - Able for 30 seconds",
                        "3 - Able for 2 minutes under supervision",
                        "4 - Able for 2 minutes safely"),
                berg("stand_to_sit", "4. Stand to Sit",
                        "Score the ability to sit down from standing.",
                        "0 - Needs two-person assistance",
                        "1 - Needs one-person assistance",
                        "2 - Able to sit with supervision",
                        "3 - Able to sit independently but slowly",
                        "4 - Able to sit safely with minimal use of hands"),
                berg("transfers", "5. Transfers",
                        "Score the transfer between chair and bed.",
                        "0 - Needs two-person assistance",
                        "1 - Needs one-person assistance",
                        "2 - Able with verbal cues and/or supervision",
                        "3 - Able safely with minor use of hands",
                        "4 - Able safely with no hands"),
                berg("stand_eyes_closed", "6. Stand with Eyes Closed",
                        "Score standing safely with eyes closed.",
                        "0 - Unable",
                        "1 - Needs assistance to keep eyes closed",
                        "2 - Able for 10 seconds with supervision",
                        "3 - Able for 30 seconds",
                        "4 - Able for 30 seconds safely"),
                berg("feet_together", "7. Stand with Feet Together",
                        "Score standing with feet together.",
                        "0 - Unable",
                        "1 - Needs assistance",
                        "2 - Able for 30 seconds with supervision",
                        "3 - Able for 1 minute with supervision",
                        "4 - Able for 1 minute safely"),
                berg("reach_forward", "8. Reaching Forward with Outstretched Arm",
                        "Score forward reach while standing.",
                        "0 - Loses balance while trying",
                        "1 - Reaches forward but needs supervision",
                        "2 - Can reach forward more than 5 cm",
                        "3 - Can reach forward more than 12.5 cm",
                        "4 - Can reach forward more than 25 cm"),
                berg("retrieve_object", "9. Retrieve Object from Floor",
                        "Score retrieving an object from the floor.",
                        "0 - Unable",
                        "1 - Needs supervision",
                        "2 - Reaches 1 to 2 cm from the floor",
                        "3 - Reaches 5 cm from the floor",
                        "4 - Picks up the object safely"),
                berg("look_behind", "10. Turn to Look Behind",
                        "Score turning to look behind on both sides.",
                        "0 - Needs assistance",
                        "1 - Needs supervision",
                        "2 - Turns sideways but loses balance",
                        "3 - Turns sideways safely",
                        "4 - Looks behind both sides safely"),
                berg("turn_360", "11. Turn 360 Degrees",
                        "Score a full turn in both directions.",
                        "0 - Needs assistance",
                        "1 - Needs close supervision or verbal cues",
                        "2 - Turns 360 degrees safely but slowly",
                        "3 - Turns 360 degrees safely in 4 seconds or less",
                        "4 - Turns 360 degrees safely in 4 seconds or less in both directions"),
                berg("alternate_stool", "12. Place Alternate Foot on Stool",
                        "Score alternating feet on a stool.",
                        "0 - Unable",
                        "1 - Needs assistance",
                        "2 - Can place foot with supervision",
                        "3 - Can place foot independently",
                        "4 - Can place foot safely 8 times"),
                berg("tandem_stance", "13. Stand with One Foot in Front",
                        "Score tandem stance.",
                        "0 - Loses balance",
                        "1 - Needs assistance",
                        "2 - Able for 15 seconds with supervision",
                        "3 - Able for 30 seconds independently",
                        "4 - Able for 30 seconds safely"),
                berg("single_leg", "14. Stand on One Leg",
                        "Score single-leg standing.",
                        "0 - Unable",
                        "1 - Needs assistance",
                        "2 - Able for 10 seconds with supervision",
                        "3 - Able for 30 seconds independently",
                        "4 - Able for 30 seconds safely")
        );
        return new ScaleDefinition(BERG, "Berg Balance Scale", 56, 5, items);
    }

    private static ScaleDefinition buildFma() {
        List<ItemDefinition> items = Arrays.asList(
                fma("reflexes", "Reflexes: biceps and triceps"),
                fma("flex_shoulder_elevation", "Flexor synergy: shoulder elevation"),
                fma("flex_shoulder_retraction", "Flexor synergy: shoulder retraction"),
                fma("flex_shoulder_abduction", "Flexor synergy: shoulder abduction"),
                fma("flex_external_rotation", "Flexor synergy: external rotation"),
                fma("flex_elbow_flexion", "Flexor synergy: elbow flexion"),
                fma("flex_forearm_supination", "Flexor synergy: forearm supination"),
                fma("ext_shoulder_adduction_rotation", "Extensor synergy: shoulder adduction/internal rotation"),
                fma("ext_elbow_extension", "Extensor synergy: elbow extension"),
                fma("ext_forearm_pronation", "Extensor synergy: forearm pronation"),
                fma("comb_hand_to_lumbar", "Combining synergies: hand to lumbar region"),
                fma("comb_shoulder_flexion_0_90", "Combining synergies: shoulder flexion 0-90 degrees"),
                fma("comb_pronation_supination_90", "Combining synergies: pronation/supination with elbow at 90 degrees"),
                fma("comb_shoulder_abduction_0_90", "Combining synergies: shoulder abduction 0-90 degrees"),
                fma("comb_shoulder_flexion_90_180", "Combining synergies: shoulder flexion 90-180 degrees"),
                fma("comb_pronation_supination_0", "Combining synergies: pronation/supination with elbow at 0 degrees"),
                fma("out_shoulder_abduction_90", "Out of synergy: shoulder abduction to 90 degrees"),
                fma("out_shoulder_flexion_90_180", "Out of synergy: shoulder flexion 90-180 degrees"),
                fma("out_pronation_supination_0", "Out of synergy: pronation/supination with elbow at 0 degrees"),
                fma("wrist_stability_90", "Wrist: stability with elbow at 90 degrees"),
                fma("wrist_flex_ext_90", "Wrist: flexion/extension with elbow at 90 degrees"),
                fma("wrist_stability_0", "Wrist: stability with elbow at 0 degrees"),
                fma("wrist_flex_ext_0", "Wrist: flexion/extension with elbow at 0 degrees"),
                fma("wrist_circumduction", "Wrist: circumduction"),
                fma("hand_mass_flexion", "Hand: mass flexion"),
                fma("hand_mass_extension", "Hand: mass extension"),
                fma("hand_hook_grasp", "Hand: hook grasp"),
                fma("hand_lateral_prehension", "Hand: lateral prehension"),
                fma("hand_spherical_grasp", "Hand: spherical grasp"),
                fma("hand_cylinder_grasp", "Hand: cylinder grasp"),
                fma("coord_tremor", "Coordination/speed: tremor"),
                fma("coord_dysmetria", "Coordination/speed: dysmetria"),
                fma("coord_speed", "Coordination/speed: speed")
        );
        return new ScaleDefinition(FMA_UE, "Fugl-Meyer Upper Extremity Motor", 66, 5, items);
    }

    private static ItemDefinition berg(String id, String title, String instruction,
                                       String score0, String score1, String score2,
                                       String score3, String score4) {
        return item(id, title, instruction,
                option(score0, 0), option(score1, 1), option(score2, 2),
                option(score3, 3), option(score4, 4));
    }

    private static ItemDefinition fma(String id, String title) {
        return item(id, title,
                "Score the movement using the published FMA-UE 0-2 criteria.",
                option("0 - Cannot perform", 0),
                option("1 - Performs partially", 1),
                option("2 - Performs fully", 2));
    }

    private static ItemDefinition item(String id, String title, String instruction,
                                       Option... options) {
        return new ItemDefinition(id, title, instruction, Arrays.asList(options));
    }

    private static Option option(String label, int score) {
        return new Option(label, score);
    }
}
