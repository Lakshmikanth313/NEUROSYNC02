import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { jwtSecret } from '../config/jwt';
import { AuthRequest } from '../middlewares/authMiddleware';

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, name, role = 'PATIENT', specialization = '', licenseNumber = '' } = req.body;
    
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
        typeof password !== 'string' || password.length < 8 || !normalizedName) {
      res.status(400).json({ success: false, message: 'Enter a valid email, name, and password of at least 8 characters' });
      return;
    }

    const normalizedRole = role.toUpperCase();
    if (normalizedRole !== 'PATIENT') {
      res.status(403).json({ success: false, message: 'Clinician accounts must be provisioned by an administrator' });
      return;
    }

    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      res.status(400).json({ success: false, message: 'User with this email already exists' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        password: hashedPassword,
        name: normalizedName,
        role: normalizedRole,
        specialization,
        licenseNumber,
        ...(normalizedRole === 'PATIENT' && {
          patientProfile: {
            create: {
              name: normalizedName,
              strokeType: 'Ischemic',
              conditionStatus: 'Stable',
              riskScore: 15,
              digitalTwinData: {
                create: {
                  motorFunctionScore: 85.0,
                  cognitiveFunctionScore: 88.0,
                  overallRecoveryScore: 86.5,
                  brainActivityLevel: 80.0,
                  neuroplasticityIndex: 90.0,
                  recoveryPredictions: JSON.stringify({ strokeRisk: 0.08, seizureRisk: 0.03 })
                }
              }
            }
          }
        })
      },
      include: {
        patientProfile: true
      }
    });

    const token = jwt.sign({ uid: user.id, email: user.email, role: user.role }, jwtSecret, { expiresIn: '30d' });

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: {
        uid: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        specialization: user.specialization,
        licenseNumber: user.licenseNumber,
        patientId: user.patientProfile?.id || user.id
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!normalizedEmail || typeof password !== 'string' || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { patientProfile: true }
    });

    if (!user || !user.password) {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
      return;
    }

    const token = jwt.sign({ uid: user.id, email: user.email, role: user.role }, jwtSecret, { expiresIn: '30d' });

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        uid: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        specialization: user.specialization,
        licenseNumber: user.licenseNumber,
        patientId: user.patientProfile?.id || user.id
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getCurrentUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const uid = req.user?.uid;
    const user = await prisma.user.findUnique({
      where: { id: uid },
      include: { patientProfile: true }
    });

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const { password: _, ...userWithoutPassword } = user;
    res.json({ success: true, user: userWithoutPassword });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};


