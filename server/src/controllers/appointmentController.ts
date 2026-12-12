import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient, routeParam } from '../utils/patientAccess';

const serializeAppointment = (appointment: {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  scheduledTime: Date;
  status: string;
  type: string;
  notes: string;
}) => ({
  appointmentId: appointment.id,
  patientId: appointment.patientId,
  patientName: appointment.patientName,
  doctorId: appointment.doctorId,
  doctorName: appointment.doctorName,
  scheduledTime: appointment.scheduledTime.getTime(),
  status: appointment.status,
  type: appointment.type,
  notes: appointment.notes
});

export const getAppointments = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    let where;
    if (user.role === 'ADMIN') {
      where = {};
    } else if (user.role === 'THERAPIST' || user.role === 'DOCTOR' || user.role === 'CLINICIAN') {
      where = { doctorId: user.uid };
    } else {
      const patient = await resolvePatient(req);
      if (!patient) {
        res.status(404).json({ success: false, message: 'Patient profile not found' });
        return;
      }
      where = { patientId: patient.id };
    }

    const appointments = await prisma.appointment.findMany({
      where,
      orderBy: { scheduledTime: 'asc' }
    });
    res.json({
      success: true,
      count: appointments.length,
      appointments: appointments.map(serializeAppointment)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createAppointment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, req.body.patientId);
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }
    const scheduledTime = req.body.scheduledTime
      ? new Date(Number(req.body.scheduledTime))
      : new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (Number.isNaN(scheduledTime.getTime())) {
      res.status(400).json({ success: false, message: 'A valid appointment date and time are required' });
      return;
    }

    const isClinician = ['THERAPIST', 'DOCTOR', 'CLINICIAN'].includes(req.user!.role);
    const doctorId = isClinician ? req.user!.uid : patient.assignedTherapistId || 'unassigned';
    const appointment = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        patientName: patient.name,
        doctorId,
        doctorName: isClinician ? 'Care team' : 'Care team',
        scheduledTime,
        status: 'SCHEDULED',
        type: req.body.type || 'TELEHEALTH',
        notes: req.body.notes || ''
      }
    });
    res.status(201).json({ success: true, appointment: serializeAppointment(appointment) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateAppointmentStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const status = String(req.body.status || '').toUpperCase();
    if (!['SCHEDULED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid appointment status' });
      return;
    }

    const id = routeParam(req, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'Appointment ID is required' });
      return;
    }
    const existing = await prisma.appointment.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Appointment not found' });
      return;
    }
    const hasPatientAccess = await resolvePatient(req, existing.patientId);
    if (req.user?.role !== 'ADMIN' && !hasPatientAccess && existing.doctorId !== req.user?.uid) {
      res.status(403).json({ success: false, message: 'Access denied' });
      return;
    }

    const appointment = await prisma.appointment.update({
      where: { id: existing.id },
      data: { status }
    });
    res.json({ success: true, appointment: serializeAppointment(appointment) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
