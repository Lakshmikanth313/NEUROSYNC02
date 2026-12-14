export interface ExerciseDefinition {
  id: string;
  title: string;
  category: string;
  description: string;
  defaultSets: number;
  defaultReps: number;
  defaultDurationSec: number;
  difficulty: 'easy' | 'medium' | 'hard';
  supportsPoseTracking: boolean;
}

export const DEFAULT_EXERCISES: ExerciseDefinition[] = [
  {
    id: 'ex_shoulder_reach',
    title: 'Guided Shoulder Reach',
    category: 'motor',
    description:
      'Slowly raise your affected arm forward to shoulder height and lower with control.',
    defaultSets: 3,
    defaultReps: 10,
    defaultDurationSec: 300,
    difficulty: 'easy',
    supportsPoseTracking: true,
  },
  {
    id: 'ex_grip_squeeze',
    title: 'Hand Grip & Release',
    category: 'motor',
    description:
      'Squeeze a soft ball or towel for 3 seconds, then open fingers wide.',
    defaultSets: 3,
    defaultReps: 12,
    defaultDurationSec: 240,
    difficulty: 'easy',
    supportsPoseTracking: false,
  },
  {
    id: 'ex_seated_march',
    title: 'Seated Knee Lift',
    category: 'motor',
    description:
      'While seated upright, alternate lifting each knee 10 cm off the floor.',
    defaultSets: 3,
    defaultReps: 15,
    defaultDurationSec: 360,
    difficulty: 'medium',
    supportsPoseTracking: true,
  },
];

export const POSE_EXERCISES: ExerciseDefinition[] = DEFAULT_EXERCISES.filter(
  (ex) => ex.supportsPoseTracking,
);

export function exerciseDisplayName(exerciseId: string): string {
  const match = DEFAULT_EXERCISES.find((ex) => ex.id === exerciseId);
  if (match) return match.title;
  return exerciseId.replace(/[_-]+/g, ' ');
}
