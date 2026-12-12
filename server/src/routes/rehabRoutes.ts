import { Router } from 'express';
import { getRehabSessions, recordRehabSession } from '../controllers/rehabController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.get('/:patientId?', getRehabSessions);
router.post('/', recordRehabSession);

export default router;
