import { Schema, model, Document } from 'mongoose';

export interface IVitals extends Document {
  patientId: string;
  heartRate: number;
  systolicBp: number;
  diastolicBp: number;
  spO2: number;
  hrv: number;
  respirationRate: number;
  bodyTemperature: number;
  stressLevel: number;
  timestamp: number;
}

const vitalsSchema = new Schema<IVitals>({
  patientId: { type: String, required: true, index: true },
  heartRate: { type: Number, required: true },
  systolicBp: { type: Number, default: 120 },
  diastolicBp: { type: Number, default: 80 },
  spO2: { type: Number, default: 98 },
  hrv: { type: Number, default: 65 },
  respirationRate: { type: Number, default: 16 },
  bodyTemperature: { type: Number, default: 36.6 },
  stressLevel: { type: Number, default: 20 },
  timestamp: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const Vitals = model<IVitals>('Vitals', vitalsSchema);
