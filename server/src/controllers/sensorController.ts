import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient, routeParam } from '../utils/patientAccess';

const serializeSensor = (item: {
  id: string;
  patientId: string;
  sensorType: string;
  xValue: number;
  yValue: number;
  zValue: number;
  rawSignal: number;
  timestamp: Date;
}) => ({ ...item, timestamp: item.timestamp.getTime() });

export const pushSensorData = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, req.body.patientId);
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const item = await prisma.sensorData.create({
      data: {
        patientId: patient.id,
        sensorType: req.body.sensorType || 'ACCELEROMETER',
        xValue: req.body.xValue ?? 0,
        yValue: req.body.yValue ?? 0,
        zValue: req.body.zValue ?? 0,
        rawSignal: req.body.rawSignal ?? 0
      }
    });
    res.status(201).json({ success: true, item: serializeSensor(item) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getSensorData = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, routeParam(req, 'patientId'));
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const requestedLimit = Number.parseInt(req.query.limit as string, 10);
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 500) : 100;
    const readings = await prisma.sensorData.findMany({
      where: { patientId: patient.id },
      orderBy: { timestamp: 'desc' },
      take: limit
    });
    res.json({ success: true, count: readings.length, readings: readings.map(serializeSensor) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
