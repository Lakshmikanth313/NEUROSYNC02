import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient, routeParam } from '../utils/patientAccess';

const serializeVitals = (vitals: {
  id: string;
  patientId: string;
  heartRate: number;
  systolicBp: number;
  diastolicBp: number;
  spO2: number;
  timestamp: Date;
}) => ({
  id: vitals.id,
  patientId: vitals.patientId,
  heartRate: vitals.heartRate,
  systolicBp: vitals.systolicBp,
  diastolicBp: vitals.diastolicBp,
  spO2: vitals.spO2,
  timestamp: vitals.timestamp.getTime()
});

export const recordVitals = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, req.body.patientId);
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const readings = [
      [req.body.heartRate, 25, 250],
      [req.body.systolicBp, 50, 260],
      [req.body.diastolicBp, 30, 180],
      [req.body.spO2, 50, 100]
    ];
    if (readings.some(([value, minimum, maximum]) =>
      typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum
    )) {
      res.status(400).json({
        success: false,
        message: 'Enter valid heart rate, blood pressure, and oxygen readings'
      });
      return;
    }

    const vitals = await prisma.vitals.create({
      data: {
        patientId: patient.id,
        heartRate: req.body.heartRate,
        systolicBp: req.body.systolicBp,
        diastolicBp: req.body.diastolicBp,
        spO2: req.body.spO2
      }
    });
    res.status(201).json({ success: true, vitals: serializeVitals(vitals) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getLatestVitals = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, routeParam(req, 'patientId'));
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }
    const latest = await prisma.vitals.findFirst({
      where: { patientId: patient.id },
      orderBy: { timestamp: 'desc' }
    });

    res.json({ success: true, vitals: latest ? serializeVitals(latest) : null });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getVitalsHistory = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, routeParam(req, 'patientId'));
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }
    const requestedLimit = Number.parseInt(req.query.limit as string, 10);
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 200) : 50;
    const history = await prisma.vitals.findMany({
      where: { patientId: patient.id },
      orderBy: { timestamp: 'desc' },
      take: limit
    });
    res.json({ success: true, count: history.length, history: history.map(serializeVitals) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
