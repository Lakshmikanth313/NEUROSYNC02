import { Router } from 'express';
import { recordVitals, getLatestVitals, getVitalsHistory } from '../controllers/vitalsController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.post('/', recordVitals);
router.get('/latest/:patientId?', getLatestVitals);
router.get('/history/:patientId?', getVitalsHistory);

export default router;
