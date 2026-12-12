import { Router } from 'express';
import { getAlerts, createAlert, updateAlertStatus } from '../controllers/alertController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.get('/:patientId?', getAlerts);
router.post('/', createAlert);
router.put('/:id/status', updateAlertStatus);

export default router;
