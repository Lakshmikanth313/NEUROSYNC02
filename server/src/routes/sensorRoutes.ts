import { Router } from 'express';
import { pushSensorData, getSensorData } from '../controllers/sensorController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.post('/', pushSensorData);
router.get('/:patientId?', getSensorData);

export default router;
