import os
import sys
import tempfile
import unittest
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch

SERVER_DIR = os.path.abspath(os.path.dirname(__file__))
sys.path.insert(0, SERVER_DIR)
TEST_DIR = tempfile.TemporaryDirectory(prefix='neurosync-api-test-')
os.environ['FLASK_DATABASE_URL'] = f"sqlite:///{os.path.join(TEST_DIR.name, 'test.db')}"

import app as backend


class NeuroSyncApiTests(unittest.TestCase):
    def setUp(self):
        backend.limiter.enabled = False
        with backend.app.app_context():
            backend.db.drop_all()
            backend.db.create_all()
        self.client = backend.app.test_client()

    def register_patient(self, email='person@example.test'):
        response = self.client.post('/api/v1/auth/register', json={
            'name': 'Test Patient',
            'email': email,
            'password': 'StrongPass123!'
        })
        self.assertEqual(response.status_code, 201, response.get_json())
        return response.get_json()

    def auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def test_login_does_not_create_unknown_accounts(self):
        response = self.client.post('/api/v1/auth/login', json={
            'email': 'unknown@example.test',
            'password': 'StrongPass123'
        })
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.get_json()['message'], 'Invalid email or password')
        with backend.app.app_context():
            self.assertIsNone(backend.User.query.filter_by(email='unknown@example.test').first())

    def test_signup_login_and_current_user_use_persisted_account(self):
        created = self.register_patient()
        token = created['token']
        patient_id = created['user']['patientId']

        rejected = self.client.post('/api/v1/auth/login', json={
            'email': 'person@example.test',
            'password': 'WrongPass123!'
        })
        self.assertEqual(rejected.status_code, 401)

        logged_in = self.client.post('/api/v1/auth/login', json={
            'email': 'PERSON@example.test',
            'password': 'StrongPass123!'
        })
        self.assertEqual(logged_in.status_code, 200)
        self.assertEqual(logged_in.get_json()['user']['patientId'], patient_id)

        current = self.client.get('/api/v1/auth/me', headers=self.auth_headers(token))
        self.assertEqual(current.status_code, 200)
        self.assertEqual(current.get_json()['user']['email'], 'person@example.test')

    def test_browser_auth_uses_rotating_http_only_cookies_and_logout_revokes_session(self):
        created = self.client.post('/api/auth/signup', json={
            'fullName': 'Cookie Patient',
            'email': 'cookie@example.test',
            'password': 'StrongPass123!'
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        self.assertNotIn('token', created.get_json())
        self.assertNotIn('password', created.get_json()['user'])
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)

        with backend.app.app_context():
            saved_user = backend.User.query.filter_by(email='cookie@example.test').first()
            self.assertTrue(saved_user.password.startswith('bcrypt-sha256$$2b$'))

        duplicate = self.client.post('/api/auth/signup', json={
            'fullName': 'Cookie Patient',
            'email': 'COOKIE@example.test',
            'password': 'StrongPass123!'
        })
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(duplicate.get_json()['message'], 'Email already registered')

        invalid_login = self.client.post('/api/auth/login', json={
            'email': 'cookie@example.test',
            'password': 'WrongPass123!'
        })
        self.assertEqual(invalid_login.status_code, 401)
        self.assertEqual(invalid_login.get_json()['message'], 'Invalid email or password')

        login = self.client.post('/api/auth/login', json={
            'email': 'cookie@example.test',
            'password': 'StrongPass123!',
            'rememberMe': True
        })
        self.assertEqual(login.status_code, 200, login.get_json())
        self.assertNotIn('token', login.get_json())
        self.assertTrue(any('HttpOnly' in cookie and 'neurosync_access=' in cookie for cookie in login.headers.getlist('Set-Cookie')))
        self.assertTrue(any('Max-Age=900' in cookie and 'neurosync_access=' in cookie for cookie in login.headers.getlist('Set-Cookie')))
        self.assertTrue(any('HttpOnly' in cookie and 'Path=/api/auth' in cookie and 'neurosync_refresh=' in cookie for cookie in login.headers.getlist('Set-Cookie')))
        current = self.client.get('/api/auth/me')
        self.assertEqual(current.status_code, 200)
        self.assertEqual(current.get_json()['user']['email'], 'cookie@example.test')

        old_refresh_cookie = self.client.get_cookie('neurosync_refresh', path='/api/auth')
        refreshed = self.client.post('/api/auth/refresh')
        self.assertEqual(refreshed.status_code, 200)
        self.assertNotEqual(
            old_refresh_cookie.value,
            self.client.get_cookie('neurosync_refresh', path='/api/auth').value
        )
        self.assertEqual(self.client.get('/api/auth/me').status_code, 200)
        access_cookie = self.client.get_cookie('neurosync_access')
        access_claims = backend.jwt.decode(
            access_cookie.value,
            backend.app.config['SECRET_KEY'],
            algorithms=['HS256'],
            options={'verify_exp': False}
        )

        logged_out = self.client.post('/api/auth/logout')
        self.assertEqual(logged_out.status_code, 200)
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)
        with backend.app.app_context():
            saved_session = backend.db.session.get(backend.AuthSession, access_claims['sid'])
            self.assertIsNotNone(saved_session.revoked_at)

    def test_cors_allows_configured_frontend_with_credentials(self):
        response = self.client.options('/api/auth/login', headers={
            'Origin': 'http://localhost:5173',
            'Access-Control-Request-Method': 'POST'
        })
        self.assertEqual(response.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173')
        self.assertEqual(response.headers.get('Access-Control-Allow-Credentials'), 'true')

    def test_signup_server_validation_enforces_password_complexity(self):
        response = self.client.post('/api/auth/signup', json={
            'fullName': 'Test Patient',
            'email': 'weak@example.test',
            'password': 'weakpassword'
        })
        self.assertEqual(response.status_code, 400)

    def test_login_rate_limit_returns_json_error(self):
        backend.limiter.reset()
        backend.limiter.enabled = True
        try:
            for attempt in range(5):
                response = self.client.post('/api/auth/login', json={
                    'email': f'unknown-{attempt}@example.test',
                    'password': 'WrongPass123!'
                })
                self.assertEqual(response.status_code, 401)

            limited = self.client.post('/api/auth/login', json={
                'email': 'unknown@example.test',
                'password': 'WrongPass123!'
            })
            self.assertEqual(limited.status_code, 429)
            self.assertEqual(limited.get_json()['success'], False)
        finally:
            backend.limiter.enabled = False

    def test_forgot_password_emails_one_time_reset_link_and_changes_password(self):
        signup = self.client.post('/api/auth/signup', json={
            'fullName': 'Reset Patient',
            'email': 'reset@example.test',
            'password': 'StrongPass123!'
        })
        self.assertEqual(signup.status_code, 201)
        sent_links = []

        with patch.dict(os.environ, {
            'SMTP_HOST': 'smtp.example.test',
            'SMTP_FROM': 'no-reply@example.test'
        }), patch.object(
            backend,
            'send_password_reset_email',
            side_effect=lambda email, link: sent_links.append((email, link))
        ):
            forgot = self.client.post('/api/auth/forgot-password', json={'email': 'reset@example.test'})
            self.assertEqual(forgot.status_code, 200)
            self.assertEqual(
                forgot.get_json()['message'],
                'If an account exists for that email, a reset link will be sent shortly.'
            )
            self.assertEqual(len(sent_links), 1)

            reset_token = parse_qs(urlparse(sent_links[0][1]).query)['resetToken'][0]
            reset = self.client.post('/api/auth/reset-password', json={
                'token': reset_token,
                'password': 'NewStrongPass456!'
            })
            self.assertEqual(reset.status_code, 200)

            replay = self.client.post('/api/auth/reset-password', json={
                'token': reset_token,
                'password': 'AnotherStrong789!'
            })
            self.assertEqual(replay.status_code, 400)

        old_password = self.client.post('/api/auth/login', json={
            'email': 'reset@example.test',
            'password': 'StrongPass123!'
        })
        self.assertEqual(old_password.status_code, 401)
        new_password = self.client.post('/api/auth/login', json={
            'email': 'reset@example.test',
            'password': 'NewStrongPass456!'
        })
        self.assertEqual(new_password.status_code, 200)

    def test_patient_data_requires_auth_and_is_scoped_to_account(self):
        first = self.register_patient('first@example.test')
        second = self.register_patient('second@example.test')
        first_token = first['token']
        second_patient_id = second['user']['patientId']

        unauthorized = backend.app.test_client().get(f'/api/v1/patients/{second_patient_id}')
        self.assertEqual(unauthorized.status_code, 401)

        forbidden = self.client.get(
            f'/api/v1/patients/{second_patient_id}',
            headers=self.auth_headers(first_token)
        )
        self.assertEqual(forbidden.status_code, 404)

        saved = self.client.post('/api/v1/vitals', headers=self.auth_headers(first_token), json={
            'patientId': first['user']['patientId'],
            'heartRate': 81,
            'systolicBp': 122,
            'diastolicBp': 82,
            'spO2': 97
        })
        self.assertEqual(saved.status_code, 201, saved.get_json())
        self.assertEqual(saved.get_json()['vitals']['heartRate'], 81)
        self.assertNotIn('stressLevel', saved.get_json()['vitals'])
        self.assertNotIn('hrv', saved.get_json()['vitals'])

        history = self.client.get(
            f"/api/v1/vitals/history/{first['user']['patientId']}",
            headers=self.auth_headers(first_token)
        )
        self.assertEqual(history.status_code, 200)
        self.assertEqual(len(history.get_json()['history']), 1)

    def test_vitals_are_empty_until_a_reading_is_saved(self):
        registration = self.register_patient()
        patient_id = registration['user']['patientId']
        response = self.client.get(
            f'/api/v1/vitals/latest/{patient_id}',
            headers=self.auth_headers(registration['token'])
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.get_json()['vitals'])

    def test_vitals_reject_incomplete_readings(self):
        registration = self.register_patient()
        response = self.client.post(
            '/api/v1/vitals',
            headers=self.auth_headers(registration['token']),
            json={'patientId': registration['user']['patientId']}
        )

        self.assertEqual(response.status_code, 400)

    def test_public_signup_cannot_create_clinician_accounts(self):
        response = self.client.post('/api/v1/auth/register', json={
            'name': 'Unverified Clinician',
            'email': 'clinician@example.test',
            'password': 'StrongPass123!',
            'role': 'CLINICIAN'
        })
        self.assertEqual(response.status_code, 403)


def tearDownModule():
    with backend.app.app_context():
        backend.db.session.remove()
        backend.db.engine.dispose()
    TEST_DIR.cleanup()


if __name__ == '__main__':
    unittest.main()
