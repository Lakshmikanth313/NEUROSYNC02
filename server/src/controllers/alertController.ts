import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient, routeParam } from '../utils/patientAccess';

const serializeAlert = (alert: {
  id: string;
  patientId: string;
  patientName: string;
  title: string;
  message: string;
  severity: string;
  status: string;
  timestamp: Date;
}) => ({
  alertId: alert.id,
  patientId: alert.patientId,
  patientName: alert.patientName,
  title: alert.title,
  message: alert.message,
  severity: alert.severity,
  status: alert.status,
  timestamp: alert.timestamp.getTime()
});

export const getAlerts = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, routeParam(req, 'patientId'));
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const alerts = await prisma.alert.findMany({
      where: { patientId: patient.id },
      orderBy: { timestamp: 'desc' }
    });
    res.json({ success: true, count: alerts.length, alerts: alerts.map(serializeAlert) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createAlert = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, req.body.patientId);
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const alert = await prisma.alert.create({
      data: {
        patientId: patient.id,
        patientName: patient.name,
        title: req.body.title || 'Emergency Notification',
        message: req.body.message || 'Alert created by the care team',
        severity: req.body.severity || 'WARNING',
        status: 'UNREAD'
      }
    });
    res.status(201).json({ success: true, alert: serializeAlert(alert) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateAlertStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const status = String(req.body.status || '').toUpperCase();
    if (!['UNREAD', 'READ', 'DISMISSED'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid alert status' });
      return;
    }

    const id = routeParam(req, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'Alert ID is required' });
      return;
    }
    const existing = await prisma.alert.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Alert not found' });
      return;
    }
    if (req.user?.role !== 'ADMIN' && !(await resolvePatient(req, existing.patientId))) {
      res.status(403).json({ success: false, message: 'Access denied' });
      return;
    }

    const alert = await prisma.alert.update({
      where: { id: existing.id },
      data: { status }
    });
    res.json({ success: true, alert: serializeAlert(alert) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
