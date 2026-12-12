import { Router } from 'express';
import { getPatients, getPatientById, createOrUpdatePatient } from '../controllers/patientController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.get('/', getPatients);
router.get('/:id', getPatientById);
router.post('/', createOrUpdatePatient);
router.put('/:id', createOrUpdatePatient);

export default router;
