import { Schema, model, Document } from 'mongoose';

export interface IAppointment extends Document {
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  scheduledTime: number;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  notes: string;
  type: 'IN_PERSON' | 'TELEHEALTH';
}

const appointmentSchema = new Schema<IAppointment>({
  appointmentId: { type: String, required: true, unique: true, index: true },
  patientId: { type: String, required: true, index: true },
  patientName: { type: String, required: true },
  doctorId: { type: String, required: true, index: true },
  doctorName: { type: String, required: true },
  scheduledTime: { type: Number, required: true },
  status: { type: String, enum: ['SCHEDULED', 'COMPLETED', 'CANCELLED'], default: 'SCHEDULED' },
  notes: { type: String, default: '' },
  type: { type: String, enum: ['IN_PERSON', 'TELEHEALTH'], default: 'TELEHEALTH' }
}, { timestamps: true });

export const Appointment = model<IAppointment>('Appointment', appointmentSchema);
