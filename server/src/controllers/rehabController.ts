import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient } from '../utils/patientAccess';

export const getRehabSessions = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patientId = (req.params.patientId || req.user?.uid) as string;
    const patient = await resolvePatient(req, patientId);

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const sessions = await prisma.rehabSession.findMany({
      where: { patientId: patient.id },
      include: { exerciseProgress: true },
      orderBy: { sessionDate: 'desc' }
    });

    res.json({ success: true, count: sessions.length, sessions });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const recordRehabSession = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { patientId, exerciseName = 'Arm Elevation', targetReps = 10, completedReps = 10, accuracyScore = 85, durationSeconds = 180, painLevel = 0, fatigueLevel = 0, rangeOfMotion = 90.0 } = req.body;
    const patient = await resolvePatient(req, patientId);

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const session = await prisma.rehabSession.create({
      data: {
        patientId: patient.id,
        durationMinutes: Math.ceil(durationSeconds / 60),
        performanceScore: accuracyScore,
        painLevel,
        fatigueLevel,
        exerciseProgress: {
          create: {
            patientId: patient.id,
            exerciseName,
            repsTarget: targetReps,
            repsCompleted: completedReps,
            accuracyScore,
            rangeOfMotion
          }
        }
      },
      include: {
        exerciseProgress: true
      }
    });

    res.status(201).json({ success: true, session });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
