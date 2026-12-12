import { Schema, model, Document } from 'mongoose';

export interface IOtp extends Document {
  identifier: string; // Email or phone number
  code: string;
  expiresAt: number;
}

const otpSchema = new Schema<IOtp>({
  identifier: { type: String, required: true, index: true },
  code: { type: String, required: true },
  expiresAt: { type: Number, required: true }
}, { timestamps: true });

export const Otp = model<IOtp>('Otp', otpSchema);
