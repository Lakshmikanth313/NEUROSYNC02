import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient } from '../utils/patientAccess';

export const getDigitalTwin = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patientId = (req.params.patientId || req.user?.uid) as string;

    if (!patientId) {
      res.status(400).json({ success: false, message: 'Patient ID required' });
      return;
    }

    const resolvedPatient = await resolvePatient(req, patientId);

    if (!resolvedPatient) {
      res.status(404).json({ success: false, message: 'Patient not found' });
      return;
    }

    let twin = await prisma.digitalTwinData.findUnique({ where: { patientId: resolvedPatient.id } });
    if (!twin) {
      twin = await prisma.digitalTwinData.create({
        data: {
          patientId: resolvedPatient.id,
          motorFunctionScore: 85.0,
          cognitiveFunctionScore: 88.0,
          overallRecoveryScore: 86.5,
          brainActivityLevel: 80.0,
          neuroplasticityIndex: 90.0,
          recoveryPredictions: JSON.stringify({ strokeRisk: 0.08, seizureRisk: 0.03 })
        }
      });
    }

    res.json({ success: true, twin });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateDigitalTwin = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { patientId, motorFunctionScore, cognitiveFunctionScore, overallRecoveryScore, brainActivityLevel, neuroplasticityIndex, recoveryPredictions } = req.body;
    const patient = await resolvePatient(req, patientId);

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const twin = await prisma.digitalTwinData.upsert({
      where: { patientId: patient.id },
      update: {
        ...(motorFunctionScore !== undefined && { motorFunctionScore }),
        ...(cognitiveFunctionScore !== undefined && { cognitiveFunctionScore }),
        ...(overallRecoveryScore !== undefined && { overallRecoveryScore }),
        ...(brainActivityLevel !== undefined && { brainActivityLevel }),
        ...(neuroplasticityIndex !== undefined && { neuroplasticityIndex }),
        ...(recoveryPredictions && { recoveryPredictions: typeof recoveryPredictions === 'string' ? recoveryPredictions : JSON.stringify(recoveryPredictions) })
      },
      create: {
        patientId: patient.id,
        motorFunctionScore: motorFunctionScore ?? 85.0,
        cognitiveFunctionScore: cognitiveFunctionScore ?? 88.0,
        overallRecoveryScore: overallRecoveryScore ?? 86.5,
        brainActivityLevel: brainActivityLevel ?? 80.0,
        neuroplasticityIndex: neuroplasticityIndex ?? 90.0,
        recoveryPredictions: recoveryPredictions ? (typeof recoveryPredictions === 'string' ? recoveryPredictions : JSON.stringify(recoveryPredictions)) : "{}"
      }
    });

    res.json({ success: true, twin });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
