import { Schema, model, Document } from 'mongoose';

export interface IUser extends Document {
  uid: string;
  email: string;
  password?: string;
  name: string;
  role: 'patient' | 'doctor' | 'caregiver' | 'admin';
  specialization?: string;
  licenseNumber?: string;
  phoneNumber?: string;
  createdAt: number;
  lastLoginAt: number;
}

const userSchema = new Schema<IUser>({
  uid: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, enum: ['patient', 'doctor', 'caregiver', 'admin'], default: 'patient' },
  specialization: { type: String, default: '' },
  licenseNumber: { type: String, default: '' },
  phoneNumber: { type: String, default: '' },
  createdAt: { type: Number, default: () => Date.now() },
  lastLoginAt: { type: Number, default: () => Date.now() }
}, {
  timestamps: true
});

export const User = model<IUser>('User', userSchema);
