import { Schema, model, Document } from 'mongoose';

export interface ISensorData extends Document {
  patientId: string;
  sensorType: string; // e.g. "ACCELEROMETER", "GYROSCOPE", "PPG"
  xValue?: number;
  yValue?: number;
  zValue?: number;
  rawSignal?: number;
  timestamp: number;
}

const sensorDataSchema = new Schema<ISensorData>({
  patientId: { type: String, required: true, index: true },
  sensorType: { type: String, required: true },
  xValue: { type: Number, default: 0 },
  yValue: { type: Number, default: 0 },
  zValue: { type: Number, default: 0 },
  rawSignal: { type: Number, default: 0 },
  timestamp: { type: Number, default: () => Date.now() }
}, { timestamps: true });

export const SensorData = model<ISensorData>('SensorData', sensorDataSchema);
