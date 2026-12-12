import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './config/db';
import { errorHandler } from './middlewares/errorMiddleware';

import authRoutes from './routes/authRoutes';
import patientRoutes from './routes/patientRoutes';
import vitalsRoutes from './routes/vitalsRoutes';
import sensorRoutes from './routes/sensorRoutes';
import digitalTwinRoutes from './routes/digitalTwinRoutes';
import predictionRoutes from './routes/predictionRoutes';
import rehabRoutes from './routes/rehabRoutes';
import appointmentRoutes from './routes/appointmentRoutes';
import alertRoutes from './routes/alertRoutes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Global Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'NeuroSync API Backend Server',
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/patients', patientRoutes);
app.use('/api/v1/vitals', vitalsRoutes);
app.use('/api/v1/sensors', sensorRoutes);
app.use('/api/v1/digital-twin', digitalTwinRoutes);
app.use('/api/v1/predictions', predictionRoutes);
app.use('/api/v1/rehabilitation', rehabRoutes);
app.use('/api/v1/appointments', appointmentRoutes);
app.use('/api/v1/alerts', alertRoutes);

// Error Middleware
app.use(errorHandler);

// Start Server
if (process.env.NODE_ENV !== 'test') {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log('==================================================');
        console.log(`NeuroSync Backend Server running on port ${PORT}`);
        console.log(`Health Check: http://localhost:${PORT}/health`);
        console.log(`API Endpoint: http://localhost:${PORT}/api/v1`);
        console.log('==================================================');
      });
    })
    .catch((error) => {
      console.error('[Server] Database connection failed; API was not started.', error);
      process.exitCode = 1;
    });
}

export default app;
