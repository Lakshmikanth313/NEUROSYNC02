import { Schema, model, Document } from 'mongoose';

export interface IPatient extends Document {
  patientId: string;
  name: string;
  email: string;
  age: number;
  gender: string;
  bloodGroup: string;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  conditionStatus: string; // e.g. "Stable", "Critical", "In Recovery"
  riskScore: number; // 0-100
  notes: string;
  emergencyContact: string;
  createdAt: number;
  updatedAt: number;
}

const patientSchema = new Schema<IPatient>({
  patientId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  age: { type: Number, default: 0 },
  gender: { type: String, default: 'Not specified' },
  bloodGroup: { type: String, default: 'O+' },
  assignedDoctorId: { type: String, default: '' },
  assignedDoctorName: { type: String, default: '' },
  conditionStatus: { type: String, default: 'Stable' },
  riskScore: { type: Number, default: 15 },
  notes: { type: String, default: '' },
  emergencyContact: { type: String, default: '' },
  createdAt: { type: Number, default: () => Date.now() },
  updatedAt: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const Patient = model<IPatient>('Patient', patientSchema);
