import { Schema, model, Document } from 'mongoose';

export interface IDigitalTwin extends Document {
  patientId: string;
  neuralHealthIndex: number;
  motorSymmetry: number;
  cognitiveClarityScore: number;
  fatigueLevel: number;
  strokeRiskProbability: number;
  seizureRiskProbability: number;
  activeBrainRegions: string[];
  lastUpdated: number;
}

const digitalTwinSchema = new Schema<IDigitalTwin>({
  patientId: { type: String, required: true, unique: true, index: true },
  neuralHealthIndex: { type: Number, default: 85.5 },
  motorSymmetry: { type: Number, default: 92.0 },
  cognitiveClarityScore: { type: Number, default: 88.0 },
  fatigueLevel: { type: Number, default: 22.0 },
  strokeRiskProbability: { type: Number, default: 0.08 },
  seizureRiskProbability: { type: Number, default: 0.03 },
  activeBrainRegions: { type: [String], default: ['Motor Cortex', 'Frontal Lobe'] },
  lastUpdated: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const DigitalTwin = model<IDigitalTwin>('DigitalTwin', digitalTwinSchema);
