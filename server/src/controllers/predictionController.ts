import { Response } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';
import { resolvePatient, routeParam } from '../utils/patientAccess';

const serializePrediction = (prediction: {
  id: string;
  patientId: string;
  conditionType: string;
  riskScore: number;
  severityCategory: string;
  contributingFactors: string;
  recommendedActions: string;
  timestamp: Date;
}) => ({
  id: prediction.id,
  patientId: prediction.patientId,
  conditionType: prediction.conditionType,
  riskScore: prediction.riskScore,
  severityCategory: prediction.severityCategory,
  contributingFactors: JSON.parse(prediction.contributingFactors),
  recommendedActions: JSON.parse(prediction.recommendedActions),
  timestamp: prediction.timestamp.getTime()
});

export const getPredictions = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, routeParam(req, 'patientId'));
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }

    const predictions = await prisma.prediction.findMany({
      where: { patientId: patient.id },
      orderBy: { timestamp: 'desc' }
    });
    res.json({
      success: true,
      count: predictions.length,
      predictions: predictions.map(serializePrediction)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createPrediction = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const patient = await resolvePatient(req, req.body.patientId);
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found or access denied' });
      return;
    }
    const riskScore = Number(req.body.riskScore);
    if (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 1) {
      res.status(400).json({ success: false, message: 'riskScore must be between 0 and 1' });
      return;
    }

    const prediction = await prisma.prediction.create({
      data: {
        patientId: patient.id,
        conditionType: req.body.conditionType || 'Stroke Risk',
        riskScore,
        severityCategory: req.body.severityCategory || 'LOW',
        contributingFactors: JSON.stringify(req.body.contributingFactors || []),
        recommendedActions: JSON.stringify(req.body.recommendedActions || [])
      }
    });
    res.status(201).json({ success: true, prediction: serializePrediction(prediction) });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
