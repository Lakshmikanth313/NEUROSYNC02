import { prisma } from '../config/db';
import { AuthRequest } from '../middlewares/authMiddleware';

export const routeParam = (req: AuthRequest, key: string): string | undefined => {
  const value = req.params[key];
  return Array.isArray(value) ? value[0] : value;
};

export const resolvePatient = async (
  req: AuthRequest,
  requestedId?: string
) => {
  const user = req.user;
  if (!user) return null;

  if (user.role === 'PATIENT') {
    return prisma.patient.findUnique({ where: { userId: user.uid } });
  }

  if (user.role === 'ADMIN') {
    if (!requestedId) return null;
    return prisma.patient.findFirst({
      where: { OR: [{ id: requestedId }, { userId: requestedId }] }
    });
  }

  if (!requestedId) return null;
  return prisma.patient.findFirst({
    where: {
      assignedTherapistId: user.uid,
      OR: [{ id: requestedId }, { userId: requestedId }]
    }
  });
};

export const resolvePatientId = async (
  req: AuthRequest,
  requestedId?: string
): Promise<string | null> => {
  const patient = await resolvePatient(req, requestedId);
  return patient?.id ?? null;
};
