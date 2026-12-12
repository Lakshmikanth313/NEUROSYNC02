import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
});

export const connectDB = async (): Promise<void> => {
  try {
    await prisma.$connect();
    console.log('[SQL Database] Successfully connected via Prisma ORM!');
  } catch (error) {
    console.error('[SQL Database] Connection error:', error);
    throw error;
  }
};
