import type { ScaleKey } from '../types/neurosync';

export interface ScaleOption {
  label: string;
  score: number;
}

export interface ScaleItemDefinition {
  id: string;
  title: string;
  instruction: string;
  options: ScaleOption[];
}

export interface ScaleDefinition {
  key: ScaleKey;
  title: string;
  shortTitle: string;
  description: string;
  maxScore: number;
  mcid: number;
  items: ScaleItemDefinition[];
}

function item(
  id: string,
  title: string,
  instruction: string,
  options: ScaleOption[],
): ScaleItemDefinition {
  return { id, title, instruction, options };
}

function berg(
  id: string,
  title: string,
  instruction: string,
  score0: string,
  score1: string,
  score2: string,
  score3: string,
  score4: string,
): ScaleItemDefinition {
  return item(id, title, instruction, [
    { label: score0, score: 0 },
    { label: score1, score: 1 },
    { label: score2, score: 2 },
    { label: score3, score: 3 },
    { label: score4, score: 4 },
  ]);
}

function fma(id: string, title: string): ScaleItemDefinition {
  return item(
    id,
    title,
    'Score the movement using the published FMA-UE 0-2 criteria.',
    [
      { label: '0 - Cannot perform', score: 0 },
      { label: '1 - Performs partially', score: 1 },
      { label: '2 - Performs fully', score: 2 },
    ],
  );
}

const BARTHEL_DEFINITION: ScaleDefinition = {
  key: 'barthel',
  title: 'Barthel Index',
  shortTitle: 'Barthel',
  description: 'Daily living independence across 10 functional activities (0–100 points, MCID +10).',
  maxScore: 100,
  mcid: 10,
  items: [
    item('feeding', 'Feeding', "Observe or ask about the patient's usual feeding ability.", [
      { label: '0 - Unable', score: 0 },
      { label: '5 - Needs help cutting, spreading butter, or similar', score: 5 },
      { label: '10 - Independent', score: 10 },
    ]),
    item('bathing', 'Bathing', "Score the patient's usual bathing ability.", [
      { label: '0 - Dependent', score: 0 },
      { label: '5 - Independent', score: 5 },
    ]),
    item('grooming', 'Personal Grooming', 'Score washing face, combing hair, shaving, and brushing teeth.', [
      { label: '0 - Needs help', score: 0 },
      { label: '5 - Independent', score: 5 },
    ]),
    item('dressing', 'Dressing', "Score the patient's usual dressing ability.", [
      { label: '0 - Dependent', score: 0 },
      { label: '5 - Needs help', score: 5 },
      { label: '10 - Independent', score: 10 },
    ]),
    item('bowels', 'Bowels', 'Score bowel continence over the usual period.', [
      { label: '0 - Incontinent', score: 0 },
      { label: '5 - Occasional accident', score: 5 },
      { label: '10 - Continent', score: 10 },
    ]),
    item('bladder', 'Bladder', 'Score bladder continence over the usual period.', [
      { label: '0 - Incontinent or catheterized and unable to manage', score: 0 },
      { label: '5 - Occasional accident', score: 5 },
      { label: '10 - Continent', score: 10 },
    ]),
    item('toilet_use', 'Toilet Use', "Score the patient's usual toilet transfer and hygiene ability.", [
      { label: '0 - Dependent', score: 0 },
      { label: '5 - Needs help', score: 5 },
      { label: '10 - Independent', score: 10 },
    ]),
    item('transfers', 'Bed to Chair / Chair to Bed Transfer', "Score the patient's usual transfer ability.", [
      { label: '0 - Unable', score: 0 },
      { label: '5 - Major help', score: 5 },
      { label: '10 - Minor help', score: 10 },
      { label: '15 - Independent', score: 15 },
    ]),
    item('mobility', 'Mobility', "Score the patient's usual mobility on level surfaces.", [
      { label: '0 - Immobile', score: 0 },
      { label: '5 - Wheelchair independent', score: 5 },
      { label: '10 - Walks with help', score: 10 },
      { label: '15 - Independent', score: 15 },
    ]),
    item('stairs', 'Stairs', "Score the patient's usual ability to use stairs.", [
      { label: '0 - Unable', score: 0 },
      { label: '5 - Needs help', score: 5 },
      { label: '10 - Independent', score: 10 },
    ]),
  ],
};

const BERG_DEFINITION: ScaleDefinition = {
  key: 'berg',
  title: 'Berg Balance Scale',
  shortTitle: 'Berg',
  description: 'Static and dynamic balance across 14 tasks (0–56 points, MCID +5).',
  maxScore: 56,
  mcid: 5,
  items: [
    berg(
      'sit_to_stand',
      '1. Sitting to Standing',
      'Score the ability to rise from a chair.',
      '0 - Needs moderate or maximal assistance',
      '1 - Needs minimal assistance to stand or stabilize',
      '2 - Able to stand using hands after several tries',
      '3 - Able to stand independently using hands',
      '4 - Able to stand independently without using hands',
    ),
    berg(
      'stand_unsupported',
      '2. Stand Unsupported',
      'Score safe unsupported standing.',
      '0 - Unable',
      '1 - Able for 30 seconds with supervision',
      '2 - Able for 30 seconds unsupported',
      '3 - Able for 2 minutes unsupported',
      '4 - Able for 2 minutes safely',
    ),
    berg(
      'sit_unsupported',
      '3. Sit Unsupported',
      'Score safe unsupported sitting.',
      '0 - Unable',
      '1 - Able for 10 seconds',
      '2 - Able for 30 seconds',
      '3 - Able for 2 minutes under supervision',
      '4 - Able for 2 minutes safely',
    ),
    berg(
      'stand_to_sit',
      '4. Stand to Sit',
      'Score the ability to sit down from standing.',
      '0 - Needs two-person assistance',
      '1 - Needs one-person assistance',
      '2 - Able to sit with supervision',
      '3 - Able to sit independently but slowly',
      '4 - Able to sit safely with minimal use of hands',
    ),
    berg(
      'transfers',
      '5. Transfers',
      'Score the transfer between chair and bed.',
      '0 - Needs two-person assistance',
      '1 - Needs one-person assistance',
      '2 - Able with verbal cues and/or supervision',
      '3 - Able safely with minor use of hands',
      '4 - Able safely with no hands',
    ),
    berg(
      'stand_eyes_closed',
      '6. Stand with Eyes Closed',
      'Score standing safely with eyes closed.',
      '0 - Unable',
      '1 - Needs assistance to keep eyes closed',
      '2 - Able for 10 seconds with supervision',
      '3 - Able for 30 seconds',
      '4 - Able for 30 seconds safely',
    ),
    berg(
      'feet_together',
      '7. Stand with Feet Together',
      'Score standing with feet together.',
      '0 - Unable',
      '1 - Needs assistance',
      '2 - Able for 30 seconds with supervision',
      '3 - Able for 1 minute with supervision',
      '4 - Able for 1 minute safely',
    ),
    berg(
      'reach_forward',
      '8. Reaching Forward with Outstretched Arm',
      'Score forward reach while standing.',
      '0 - Loses balance while trying',
      '1 - Reaches forward but needs supervision',
      '2 - Can reach forward more than 5 cm',
      '3 - Can reach forward more than 12.5 cm',
      '4 - Can reach forward more than 25 cm',
    ),
    berg(
      'retrieve_object',
      '9. Retrieve Object from Floor',
      'Score retrieving an object from the floor.',
      '0 - Unable',
      '1 - Needs supervision',
      '2 - Reaches 1 to 2 cm from the floor',
      '3 - Reaches 5 cm from the floor',
      '4 - Picks up the object safely',
    ),
    berg(
      'look_behind',
      '10. Turn to Look Behind',
      'Score turning to look behind on both sides.',
      '0 - Needs assistance',
      '1 - Needs supervision',
      '2 - Turns sideways but loses balance',
      '3 - Turns sideways safely',
      '4 - Looks behind both sides safely',
    ),
    berg(
      'turn_360',
      '11. Turn 360 Degrees',
      'Score a full turn in both directions.',
      '0 - Needs assistance',
      '1 - Needs close supervision or verbal cues',
      '2 - Turns 360 degrees safely but slowly',
      '3 - Turns 360 degrees safely in 4 seconds or less',
      '4 - Turns 360 degrees safely in 4 seconds or less in both directions',
    ),
    berg(
      'alternate_stool',
      '12. Place Alternate Foot on Stool',
      'Score alternating feet on a stool.',
      '0 - Unable',
      '1 - Needs assistance',
      '2 - Can place foot with supervision',
      '3 - Can place foot independently',
      '4 - Can place foot safely 8 times',
    ),
    berg(
      'tandem_stance',
      '13. Stand with One Foot in Front',
      'Score tandem stance.',
      '0 - Loses balance',
      '1 - Needs assistance',
      '2 - Able for 15 seconds with supervision',
      '3 - Able for 30 seconds independently',
      '4 - Able for 30 seconds safely',
    ),
    berg(
      'single_leg',
      '14. Stand on One Leg',
      'Score single-leg standing.',
      '0 - Unable',
      '1 - Needs assistance',
      '2 - Able for 10 seconds with supervision',
      '3 - Able for 30 seconds independently',
      '4 - Able for 30 seconds safely',
    ),
  ],
};

const FMA_DEFINITION: ScaleDefinition = {
  key: 'fma_ue',
  title: 'Fugl-Meyer Upper Extremity Motor',
  shortTitle: 'FMA-UE',
  description: 'Upper extremity motor recovery across 33 movement items (0–66 points, MCID +5).',
  maxScore: 66,
  mcid: 5,
  items: [
    fma('reflexes', 'Reflexes: biceps and triceps'),
    fma('flex_shoulder_elevation', 'Flexor synergy: shoulder elevation'),
    fma('flex_shoulder_retraction', 'Flexor synergy: shoulder retraction'),
    fma('flex_shoulder_abduction', 'Flexor synergy: shoulder abduction'),
    fma('flex_external_rotation', 'Flexor synergy: external rotation'),
    fma('flex_elbow_flexion', 'Flexor synergy: elbow flexion'),
    fma('flex_forearm_supination', 'Flexor synergy: forearm supination'),
    fma('ext_shoulder_adduction_rotation', 'Extensor synergy: shoulder adduction/internal rotation'),
    fma('ext_elbow_extension', 'Extensor synergy: elbow extension'),
    fma('ext_forearm_pronation', 'Extensor synergy: forearm pronation'),
    fma('comb_hand_to_lumbar', 'Combining synergies: hand to lumbar region'),
    fma('comb_shoulder_flexion_0_90', 'Combining synergies: shoulder flexion 0-90 degrees'),
    fma('comb_pronation_supination_90', 'Combining synergies: pronation/supination with elbow at 90 degrees'),
    fma('comb_shoulder_abduction_0_90', 'Combining synergies: shoulder abduction 0-90 degrees'),
    fma('comb_shoulder_flexion_90_180', 'Combining synergies: shoulder flexion 90-180 degrees'),
    fma('comb_pronation_supination_0', 'Combining synergies: pronation/supination with elbow at 0 degrees'),
    fma('out_shoulder_abduction_90', 'Out of synergy: shoulder abduction to 90 degrees'),
    fma('out_shoulder_flexion_90_180', 'Out of synergy: shoulder flexion 90-180 degrees'),
    fma('out_pronation_supination_0', 'Out of synergy: pronation/supination with elbow at 0 degrees'),
    fma('wrist_stability_90', 'Wrist: stability with elbow at 90 degrees'),
    fma('wrist_flex_ext_90', 'Wrist: flexion/extension with elbow at 90 degrees'),
    fma('wrist_stability_0', 'Wrist: stability with elbow at 0 degrees'),
    fma('wrist_flex_ext_0', 'Wrist: flexion/extension with elbow at 0 degrees'),
    fma('wrist_circumduction', 'Wrist: circumduction'),
    fma('hand_mass_flexion', 'Hand: mass flexion'),
    fma('hand_mass_extension', 'Hand: mass extension'),
    fma('hand_hook_grasp', 'Hand: hook grasp'),
    fma('hand_lateral_prehension', 'Hand: lateral prehension'),
    fma('hand_spherical_grasp', 'Hand: spherical grasp'),
    fma('hand_cylinder_grasp', 'Hand: cylinder grasp'),
    fma('coord_tremor', 'Coordination/speed: tremor'),
    fma('coord_dysmetria', 'Coordination/speed: dysmetria'),
    fma('coord_speed', 'Coordination/speed: speed'),
  ],
};

export const CLINICAL_SCALES: Record<ScaleKey, ScaleDefinition> = {
  barthel: BARTHEL_DEFINITION,
  berg: BERG_DEFINITION,
  fma_ue: FMA_DEFINITION,
};

export function getScaleDefinition(key: ScaleKey): ScaleDefinition {
  return CLINICAL_SCALES[key];
}

export function calculateScaleTotal(
  scale: ScaleDefinition,
  itemScores: Record<string, number>,
): number {
  return scale.items.reduce((sum, entry) => sum + (itemScores[entry.id] ?? 0), 0);
}

export function allItemsAnswered(
  scale: ScaleDefinition,
  itemScores: Record<string, number>,
): boolean {
  return scale.items.every((entry) => typeof itemScores[entry.id] === 'number');
}
