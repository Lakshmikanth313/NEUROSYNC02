import { Router } from 'express';
import { getPredictions, createPrediction } from '../controllers/predictionController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.get('/:patientId?', getPredictions);
router.post('/', createPrediction);

export default router;
