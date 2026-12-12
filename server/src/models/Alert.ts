import { Schema, model, Document } from 'mongoose';

export interface IAlert extends Document {
  alertId: string;
  patientId: string;
  patientName: string;
  title: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  status: 'UNREAD' | 'READ' | 'RESOLVED';
  timestamp: number;
}

const alertSchema = new Schema<IAlert>({
  alertId: { type: String, required: true, unique: true, index: true },
  patientId: { type: String, required: true, index: true },
  patientName: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  severity: { type: String, enum: ['INFO', 'WARNING', 'CRITICAL'], default: 'INFO' },
  status: { type: String, enum: ['UNREAD', 'READ', 'RESOLVED'], default: 'UNREAD' },
  timestamp: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const Alert = model<IAlert>('Alert', alertSchema);
