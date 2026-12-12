import { randomBytes } from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const configuredSecret = process.env.JWT_SECRET?.trim();
if (process.env.NODE_ENV === 'production' && !configuredSecret) {
  throw new Error('JWT_SECRET must be configured in production.');
}

export const jwtSecret = configuredSecret || randomBytes(32).toString('hex');
