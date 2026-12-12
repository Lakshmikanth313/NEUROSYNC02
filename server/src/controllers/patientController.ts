import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient } from '../utils/patientAccess';

export const getPatients = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const where = user.role === 'PATIENT'
      ? { userId: user.uid }
      : user.role === 'ADMIN'
        ? {}
        : { assignedTherapistId: user.uid };
    
    const patients = await prisma.patient.findMany({
      where,
      include: {
        user: { select: { email: true, name: true } },
        digitalTwinData: true
      },
      orderBy: { updatedAt: 'desc' }
    });

    res.json({ success: true, count: patients.length, patients });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getPatientById = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    
    const patient = await resolvePatient(req, id);
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient profile not found' });
      return;
    }

    const patientWithDetails = await prisma.patient.findUnique({
      where: { id: patient.id },
      include: {
        user: { select: { email: true, name: true } },
        digitalTwinData: true,
        rehabSessions: { take: 10, orderBy: { sessionDate: 'desc' } }
      }
    });

    if (!patientWithDetails) {
      res.status(404).json({ success: false, message: 'Patient profile not found' });
      return;
    }

    res.json({ success: true, patient: patientWithDetails });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createOrUpdatePatient = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patientData = req.body;
    const user = req.user!;
    const requestedId = user.role === 'PATIENT' ? user.uid : patientData.userId;
    const existing = await resolvePatient(req, requestedId);
    const userId = existing?.userId || (user.role === 'PATIENT' ? user.uid : undefined);

    if (!userId) {
      res.status(404).json({ success: false, message: 'Patient profile not found or access denied' });
      return;
    }

    const patient = await prisma.patient.upsert({
      where: { userId },
      update: {
        name: patientData.name,
        age: patientData.age,
        gender: patientData.gender,
        strokeType: patientData.strokeType,
        strokeDate: patientData.strokeDate,
        severity: patientData.severity,
        affectedSide: patientData.affectedSide,
        conditionStatus: patientData.conditionStatus,
        riskScore: patientData.riskScore,
        emergencyContact: patientData.emergencyContact,
        assignedTherapistId: (patientData.assignedTherapistId || patientData.assignedDoctorId) as string | undefined
      },
      create: {
        userId,
        name: patientData.name || 'Patient',
        age: patientData.age || 0,
        gender: patientData.gender || 'Not specified',
        strokeType: patientData.strokeType || 'Ischemic',
        strokeDate: patientData.strokeDate || '',
        severity: patientData.severity || 'Moderate',
        affectedSide: patientData.affectedSide || 'Right',
        conditionStatus: patientData.conditionStatus || 'Stable',
        riskScore: patientData.riskScore || 15,
        emergencyContact: patientData.emergencyContact || '',
        assignedTherapistId: (patientData.assignedTherapistId || patientData.assignedDoctorId) as string | undefined
      }
    });

    res.json({ success: true, patient });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
