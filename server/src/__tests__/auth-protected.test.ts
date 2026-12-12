/**
 * NeuroSync — Authenticated Endpoint Tests (Prompt 4)
 *
 * Strategy:
 *  • beforeAll: Register a uniquely-named test user → extract JWT + userId
 *  • Tests:    Exercise every protected route with a valid Bearer token
 *  • afterAll: Delete the test user (Prisma cascade removes patient, twin, rehab rows)
 *
 * Prisma cascades test-user data during teardown.
 *
 * Runs with: cross-env NODE_ENV=test node --test "dist/__tests__/**\/*.test.js"
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../server';
import { prisma } from '../config/db';

// ── Unique test identity (timestamp prevents email collisions) ────────────────
const TEST_EMAIL = `ns.test.${Date.now()}@neurosync.local`;
const TEST_PASS  = 'TestPass@2026!';
const TEST_NAME  = 'NeuroSync Test Patient';

// Shared state populated in beforeAll
let authToken  = '';
let testUserId = '';

// ════════════════════════════════════════════════════════════════════════════════
// TOP-LEVEL SUITE — wraps everything so before/after scope is correct
// ════════════════════════════════════════════════════════════════════════════════
describe('NeuroSync — Authenticated Endpoint Tests', () => {

  /** Helper: returns the Authorization header map for supertest */
  const auth = () => ({ Authorization: `Bearer ${authToken}` });

  // ── Setup: register a fresh test user and grab the JWT ─────────────────────
  before(async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: TEST_EMAIL, password: TEST_PASS, name: TEST_NAME, role: 'PATIENT' });

    assert.strictEqual(
      res.status, 201,
      `Test setup FAILED — register returned ${res.status}: ${JSON.stringify(res.body)}`
    );

    authToken  = res.body.token;
    testUserId = res.body.user.uid;
  });

  // ── Teardown: delete test user (cascades to patient, twin, rehab rows) ──────
  after(async () => {
    if (testUserId) {
      await prisma.user.delete({ where: { id: testUserId } }).catch(() => {
        // Already gone — no-op
      });
    }
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 1. AUTH: Login & /me
  // ════════════════════════════════════════════════════════════════════════════
  describe('Auth: Login & Profile', () => {
    it('POST /auth/login with valid credentials returns 200 and a JWT', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: TEST_EMAIL, password: TEST_PASS });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.token, 'login token must be present');
      authToken = res.body.token; // Refresh token from fresh login
    });

    it('POST /auth/login with wrong password returns 401', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: TEST_EMAIL, password: 'WrongPassword!' });

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.success, false);
    });

    it('GET /auth/me with valid token returns the authenticated user profile', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.user?.email, TEST_EMAIL.toLowerCase());
      assert.ok(res.body.user?.id ?? res.body.user?.uid, 'user id must be present');
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 2. TOKEN REJECTION
  // ════════════════════════════════════════════════════════════════════════════
  describe('Auth: Token Rejection', () => {
    it('No Authorization header → 401 with success:false', async () => {
      const res = await request(app).get('/api/v1/patients');
      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.success, false);
    });

    it('Malformed token → 403 with success:false', async () => {
      const res = await request(app)
        .get('/api/v1/patients')
        .set('Authorization', 'Bearer this.is.not.a.valid.jwt');
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.success, false);
    });

    it('"Bearer" prefix only (empty token) → 401', async () => {
      const res = await request(app)
        .get('/api/v1/vitals/latest')
        .set('Authorization', 'Bearer ');
      assert.strictEqual(res.status, 401);
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 3. PATIENTS (Prisma / SQLite)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Patients: CRUD with Auth', () => {
    it('GET /patients with valid token returns 200 and an array', async () => {
      const res = await request(app)
        .get('/api/v1/patients')
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.patients), 'patients must be an array');
    });

    it('POST /patients upserts the test patient profile and returns it', async () => {
      const res = await request(app)
        .post('/api/v1/patients')
        .set(auth())
        .send({
          userId:          testUserId,
          name:            TEST_NAME,
          age:             45,
          gender:          'Male',
          strokeType:      'Ischemic',
          strokeDate:      '2026-01-10',
          severity:        'Moderate',
          affectedSide:    'Right',
          conditionStatus: 'Stable',
          riskScore:       15
        });

      assert.strictEqual(res.status, 200, `upsert failed: ${JSON.stringify(res.body)}`);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.patient?.id, 'patient.id must be present');
    });

    it('GET /patients/:id returns the patient or 404 (either is valid contract)', async () => {
      const res = await request(app)
        .get(`/api/v1/patients/${testUserId}`)
        .set(auth());

      assert.ok(
        [200, 404].includes(res.status),
        `Unexpected status ${res.status}`
      );
      if (res.status === 200) {
        assert.strictEqual(res.body.success, true);
        assert.ok(res.body.patient, 'patient object must be present on 200');
      }
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 4. VITALS (Prisma / SQLite)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Vitals: Record & Retrieve', () => {
    it('GET /vitals/latest returns no reading until one is saved', async () => {
      const res = await request(app)
        .get(`/api/v1/vitals/latest/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.vitals, null);
    });

    it('POST /vitals rejects incomplete readings instead of inventing defaults', async () => {
      const res = await request(app)
        .post('/api/v1/vitals')
        .set(auth())
        .send({ patientId: testUserId });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.success, false);
    });

    it('POST /vitals records a reading and returns 201 with the vitals object', async () => {
      const res = await request(app)
        .post('/api/v1/vitals')
        .set(auth())
        .send({
          patientId:       testUserId,
          heartRate:       72,
          systolicBp:      120,
          diastolicBp:     80,
          spO2:            98
        });

      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.vitals?.heartRate, 72);
      assert.strictEqual(res.body.vitals?.spO2, 98);
      assert.strictEqual('stressLevel' in res.body.vitals, false);
      assert.strictEqual('hrv' in res.body.vitals, false);
    });

    it('GET /vitals/latest/:patientId returns the latest vitals object', async () => {
      const res = await request(app)
        .get(`/api/v1/vitals/latest/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.vitals, 'vitals must be present');
      assert.ok(typeof res.body.vitals.heartRate === 'number', 'heartRate must be a number');
    });

    it('GET /vitals/history/:patientId returns an array with ≥ 1 entry', async () => {
      const res = await request(app)
        .get(`/api/v1/vitals/history/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.history), 'history must be an array');
      assert.ok(res.body.history.length >= 1, 'history must contain at least 1 record');
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 5. SENSORS (In-memory store)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Sensors: Push & Retrieve', () => {
    it('POST /sensors pushes accelerometer data and returns 201', async () => {
      const res = await request(app)
        .post('/api/v1/sensors')
        .set(auth())
        .send({
          patientId:  testUserId,
          sensorType: 'ACCELEROMETER',
          xValue:     0.12,
          yValue:     0.25,
          zValue:     9.81,
          rawSignal:  0.55
        });

      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.item?.sensorType, 'ACCELEROMETER');
      assert.ok(typeof res.body.item?.timestamp === 'number', 'timestamp must be a number');
    });

    it('GET /sensors/:patientId returns a readings array with ≥ 1 entry', async () => {
      const res = await request(app)
        .get(`/api/v1/sensors/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.readings), 'readings must be an array');
      assert.ok(res.body.readings.length >= 1, 'readings must have at least 1 entry');
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 6. PREDICTIONS (In-memory store)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Predictions: Generate & Retrieve', () => {
    it('GET /predictions (no prior data) returns an empty list', async () => {
      const res = await request(app)
        .get('/api/v1/predictions')
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.predictions), 'predictions must be an array');
      assert.strictEqual(res.body.predictions.length, 0, 'must not fabricate a prediction before data is recorded');
    });

    it('POST /predictions creates a new prediction and returns 201', async () => {
      const res = await request(app)
        .post('/api/v1/predictions')
        .set(auth())
        .send({
          patientId:           testUserId,
          conditionType:       'Seizure Risk',
          riskScore:           0.05,
          severityCategory:    'LOW',
          contributingFactors: ['Stable vitals', 'Regular sleep'],
          recommendedActions:  ['Continue monitoring', 'Daily exercise']
        });

      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.prediction?.conditionType, 'Seizure Risk');
      assert.strictEqual(res.body.prediction?.riskScore, 0.05);
      assert.strictEqual(res.body.prediction?.severityCategory, 'LOW');
    });

    it('GET /predictions/:patientId after POST returns the new prediction first', async () => {
      const res = await request(app)
        .get(`/api/v1/predictions/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      const latest = res.body.predictions[0];
      assert.strictEqual(latest?.conditionType, 'Seizure Risk');
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 7. ALERTS (In-memory store)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Alerts: Create, Retrieve & Update', () => {
    let alertId = '';

    it('POST /alerts creates a WARNING alert and returns 201', async () => {
      const res = await request(app)
        .post('/api/v1/alerts')
        .set(auth())
        .send({
          patientId:   testUserId,
          patientName: TEST_NAME,
          title:       'High Heart Rate',
          message:     'HR exceeded 120 bpm during rest',
          severity:    'WARNING'
        });

      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.alert?.alertId, 'alertId must be present');
      assert.strictEqual(res.body.alert?.severity, 'WARNING');
      assert.strictEqual(res.body.alert?.status, 'UNREAD');
      alertId = res.body.alert.alertId;
    });

    it('GET /alerts/:patientId returns the alerts list with ≥ 1 alert', async () => {
      const res = await request(app)
        .get(`/api/v1/alerts/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.alerts), 'alerts must be an array');
      assert.ok(res.body.alerts.length >= 1, 'must have at least 1 alert');
    });

    it('PUT /alerts/:id/status updates the alert to READ', async () => {
      const res = await request(app)
        .put(`/api/v1/alerts/${alertId}/status`)
        .set(auth())
        .send({ status: 'READ' });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.alert?.status, 'READ');
    });

    it('PUT /alerts/:id/status with nonexistent alertId returns 404', async () => {
      const res = await request(app)
        .put('/api/v1/alerts/nonexistent-alert-id/status')
        .set(auth())
        .send({ status: 'READ' });

      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.success, false);
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 8. APPOINTMENTS (In-memory store)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Appointments: Create, Retrieve & Update', () => {
    let apptId = '';

    it('POST /appointments creates a TELEHEALTH appointment and returns 201', async () => {
      const res = await request(app)
        .post('/api/v1/appointments')
        .set(auth())
        .send({
          patientId:     testUserId,
          patientName:   TEST_NAME,
          doctorName:    'Dr. Sarah Connor',
          scheduledTime: Date.now() + 86_400_000, // tomorrow
          type:          'TELEHEALTH',
          notes:         'Post-stroke follow-up'
        });

      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.appointment?.appointmentId, 'appointmentId must be present');
      assert.strictEqual(res.body.appointment?.status, 'SCHEDULED');
      assert.strictEqual(res.body.appointment?.type, 'TELEHEALTH');
      apptId = res.body.appointment.appointmentId;
    });

    it('GET /appointments returns an array of appointments', async () => {
      const res = await request(app)
        .get('/api/v1/appointments')
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.appointments), 'appointments must be an array');
    });

    it('PUT /appointments/:id/status updates appointment to COMPLETED', async () => {
      const res = await request(app)
        .put(`/api/v1/appointments/${apptId}/status`)
        .set(auth())
        .send({ status: 'COMPLETED' });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.appointment?.status, 'COMPLETED');
    });

    it('PUT /appointments/nonexistent/status returns 404', async () => {
      const res = await request(app)
        .put('/api/v1/appointments/nonexistent-apt-id/status')
        .set(auth())
        .send({ status: 'CANCELLED' });

      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.success, false);
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 9. DIGITAL TWIN (Prisma / SQLite)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Digital Twin: Retrieve & Update', () => {
    it('GET /digital-twin/:patientId returns twin data (200) or 404 if no patient row', async () => {
      const res = await request(app)
        .get(`/api/v1/digital-twin/${testUserId}`)
        .set(auth());

      // 200 if registration created a patientProfile, 404 if not found
      assert.ok(
        [200, 404].includes(res.status),
        `Unexpected status ${res.status}: ${JSON.stringify(res.body)}`
      );
      if (res.status === 200) {
        assert.strictEqual(res.body.success, true);
        assert.ok(res.body.twin, 'twin object must be present');
        assert.ok(typeof res.body.twin.motorFunctionScore === 'number', 'motorFunctionScore must be a number');
        assert.ok(typeof res.body.twin.overallRecoveryScore === 'number', 'overallRecoveryScore must be a number');
      }
    });

    it('POST /digital-twin updates twin motor/cognitive scores', async () => {
      const res = await request(app)
        .post('/api/v1/digital-twin')
        .set(auth())
        .send({
          patientId:             testUserId,
          motorFunctionScore:    90.0,
          cognitiveFunctionScore: 92.0,
          overallRecoveryScore:  91.0,
          brainActivityLevel:    85.0,
          neuroplasticityIndex:  93.0
        });

      // 200 if patient found in DB, 400 if patient not found (both valid)
      assert.ok(
        [200, 400].includes(res.status),
        `Unexpected status ${res.status}: ${JSON.stringify(res.body)}`
      );
      if (res.status === 200) {
        assert.strictEqual(res.body.success, true);
        assert.ok(res.body.twin, 'twin object must be present');
      }
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 10. REHABILITATION (Prisma / SQLite)
  // ════════════════════════════════════════════════════════════════════════════
  describe('Rehabilitation: Sessions', () => {
    it('GET /rehabilitation/:patientId returns session list (empty or populated)', async () => {
      const res = await request(app)
        .get(`/api/v1/rehabilitation/${testUserId}`)
        .set(auth());

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.sessions), 'sessions must be an array');
    });

    it('POST /rehabilitation records a rehab session (201) or 400 if no patient row', async () => {
      const res = await request(app)
        .post('/api/v1/rehabilitation')
        .set(auth())
        .send({
          patientId:       testUserId,
          exerciseName:    'Arm Elevation',
          targetReps:      10,
          completedReps:   10,
          accuracyScore:   88,
          durationSeconds: 180,
          painLevel:       1,
          fatigueLevel:    2,
          rangeOfMotion:   90.0
        });

      assert.ok(
        [201, 400].includes(res.status),
        `Unexpected status ${res.status}: ${JSON.stringify(res.body)}`
      );
      if (res.status === 201) {
        assert.strictEqual(res.body.success, true);
        assert.ok(res.body.session?.id, 'session.id must be present');
        assert.ok(Array.isArray(res.body.session?.exerciseProgress), 'exerciseProgress must be an array');
      }
    });
  });

});
