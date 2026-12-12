import { Router } from 'express';
import { getAppointments, createAppointment, updateAppointmentStatus } from '../controllers/appointmentController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.get('/', getAppointments);
router.post('/', createAppointment);
router.put('/:id/status', updateAppointmentStatus);

export default router;
