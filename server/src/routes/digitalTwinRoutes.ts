import { Router } from 'express';
import { getDigitalTwin, updateDigitalTwin } from '../controllers/digitalTwinController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.get('/:patientId?', getDigitalTwin);
router.post('/', updateDigitalTwin);

export default router;
