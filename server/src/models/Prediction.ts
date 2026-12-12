import { Schema, model, Document } from 'mongoose';

export interface IPrediction extends Document {
  patientId: string;
  conditionType: string; // e.g. "Stroke Risk", "Seizure Risk", "Parkinsons Progression"
  riskScore: number; // 0.0 - 1.0
  severityCategory: string; // "LOW", "MODERATE", "HIGH", "CRITICAL"
  contributingFactors: string[];
  recommendedActions: string[];
  timestamp: number;
}

const predictionSchema = new Schema<IPrediction>({
  patientId: { type: String, required: true, index: true },
  conditionType: { type: String, required: true },
  riskScore: { type: Number, required: true },
  severityCategory: { type: String, default: 'LOW' },
  contributingFactors: { type: [String], default: [] },
  recommendedActions: { type: [String], default: [] },
  timestamp: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const Prediction = model<IPrediction>('Prediction', predictionSchema);
