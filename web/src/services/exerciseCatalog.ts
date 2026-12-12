import type { RehabExercise } from '../types';

export const rehabExerciseCatalog: RehabExercise[] = [
  {
    id: 'shoulder-abduction',
    title: 'Shoulder Abduction & Range Test',
    category: 'Motor CV',
    description: 'Raise your arm laterally to shoulder height while maintaining a steady movement.',
    targetReps: 12,
    completedReps: 0,
    accuracy: 0,
    durationMinutes: 5,
    difficulty: 'Intermediate',
    thumbnail: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&auto=format&fit=crop',
    targetJoints: ['Shoulder', 'Elbow', 'Wrist']
  },
  {
    id: 'finger-tapping',
    title: 'Finger Tapping & Precision Motor Control',
    category: 'Motor CV',
    description: 'Tap your thumb to each fingertip to practice fine motor control and dexterity.',
    targetReps: 20,
    completedReps: 0,
    accuracy: 0,
    durationMinutes: 4,
    difficulty: 'Beginner',
    thumbnail: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?w=400&auto=format&fit=crop',
    targetJoints: ['Thumb', 'Index finger', 'Middle finger']
  },
  {
    id: 'speech-articulation',
    title: 'Vocal Resonance & Articulation',
    category: 'Speech Therapy',
    description: 'Practice sustained vowel sounds and clear, paced phrases.',
    targetReps: 10,
    completedReps: 0,
    accuracy: 0,
    durationMinutes: 8,
    difficulty: 'Intermediate',
    thumbnail: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=400&auto=format&fit=crop',
    phrasesToPractice: [
      'The quick brown fox jumps over the lazy dog',
      'Clear speech practice supports communication'
    ]
  },
  {
    id: 'neural-target-matcher',
    title: 'Neural Reflex Target Matcher',
    category: 'Gamified Arcade',
    description: 'Tap the targets as they appear to practice reaction time and coordination.',
    targetReps: 15,
    completedReps: 0,
    accuracy: 0,
    durationMinutes: 6,
    difficulty: 'Advanced',
    thumbnail: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=400&auto=format&fit=crop'
  },
  {
    id: 'muscle-biofeedback',
    title: 'Muscle Relaxation & Biofeedback',
    category: 'Biofeedback',
    description: 'Follow guided relaxation cues and record your session when complete.',
    targetReps: 1,
    completedReps: 0,
    accuracy: 0,
    durationMinutes: 10,
    difficulty: 'Beginner',
    thumbnail: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=400&auto=format&fit=crop'
  }
];
