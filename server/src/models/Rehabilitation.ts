import { Schema, model, Document } from 'mongoose';

export interface IRehabilitationSession extends Document {
  patientId: string;
  exerciseName: string; // e.g. "Arm Elevation", "Finger Tapping", "Gait Balance"
  targetReps: number;
  completedReps: number;
  accuracyScore: number; // 0-100%
  durationSeconds: number;
  jointAngles: number[];
  timestamp: number;
}

const rehabilitationSchema = new Schema<IRehabilitationSession>({
  patientId: { type: String, required: true, index: true },
  exerciseName: { type: String, required: true },
  targetReps: { type: Number, default: 10 },
  completedReps: { type: Number, default: 0 },
  accuracyScore: { type: Number, default: 0 },
  durationSeconds: { type: Number, default: 0 },
  jointAngles: { type: [Number], default: [] },
  timestamp: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const RehabilitationSession = model<IRehabilitationSession>('RehabilitationSession', rehabilitationSchema);
