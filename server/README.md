# NeuroSync Flask Backend

Flask REST API for the NeuroSync web app. It provides JWT authentication and persistent patient, rehabilitation, vitals, appointment, and alert data. It does not seed demo accounts or clinical records.

The workspace also includes a separate Node/Prisma API with its own database schema and file. Data is not synchronized between the Flask and Node services. The Android app also uses Firebase for some features, so its data is not automatically shared with the web app.

## Requirements
- Python 3.9+
- Virtual environment (optional but recommended)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r server\requirements.txt
Copy-Item server\.env.example server\.env
```

Edit `server/.env` before deployment. Use a random `JWT_SECRET` of at least 32 characters, set `FLASK_ENV=production` and `COOKIE_SECURE=true`, and set `CORS_ORIGINS` to the exact web-app origin(s). Never commit `.env`. Development generates an ephemeral JWT secret if none is set, so sessions are invalidated when the server restarts.

From the workspace root, `npm run server` starts Flask on port 5000. To start Flask directly:

```bash
cd server
python app.py
```

In another terminal, run `npm run web` from the workspace root to start the React app at `http://localhost:5173`.

Run the auth/API checks from the workspace root:

```powershell
.\.venv\Scripts\python.exe -m unittest server.test_app -v
npm run web:build
```

The server creates the SQLite tables in `server/neurosync.db` when it starts. It does not create users or seed sample patient data. Set `FLASK_DATABASE_URL` to use another supported SQLAlchemy database.

Public registration is limited to patient accounts. Clinician accounts must be provisioned by an administrator. The web app uses this Flask service; the Node/Prisma service is a separate API and its users/data are not shared with Flask.

Authentication uses bcrypt password hashes, 15-minute JWT access cookies, rotating opaque refresh cookies, and revocable server-side sessions. Cookies are `HttpOnly`, `SameSite=Lax` by default, and secure when `COOKIE_SECURE=true`. The browser does not store access tokens in local storage. Existing PBKDF2 password hashes are upgraded to bcrypt after a successful login. `COOKIE_SAMESITE=None` is accepted only with secure cookies enabled.

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, and `FRONTEND_BASE_URL` to send password-reset emails. Reset links are single-use and expire after 30 minutes. Forgot-password requests return the same response whether or not an account exists. Without SMTP configuration, the endpoint responds with a setup error instead of pretending an email was sent.

Login, signup, reset, and refresh endpoints have Flask-Limiter request limits. The default `memory://` limiter storage is appropriate only for local development or a single process. Configure a shared Redis storage URI for multi-worker production deployments.

- **Base URL**: `http://localhost:5000`
- **Health Check**: `http://localhost:5000/health`
- **Legacy feature API Base URL**: `http://localhost:5000/api/v1`

---

## Authentication setup and endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/auth/signup` | Validate and create a patient account; does not sign in automatically |
| `POST` | `/api/auth/login` | Verify credentials and set access/refresh cookies |
| `POST` | `/api/auth/logout` | Revoke the current session and clear cookies |
| `GET` | `/api/auth/me` | Return the authenticated profile |
| `POST` | `/api/auth/refresh` | Rotate the refresh token and issue a new access cookie |
| `POST` | `/api/auth/forgot-password` | Email a one-time reset link |
| `POST` | `/api/auth/reset-password` | Set a new password and revoke active sessions |

Signup requires a valid email, full name, and a password of at least 8 characters containing an uppercase letter, a number, and a special character. Login failures use a generic credential message. Browser routes are protected by checking `/api/auth/me`; an expired access cookie is refreshed automatically.

The previous `/api/v1/auth/register`, `/login`, and `/me` bearer-token routes remain for existing non-browser clients.

## REST API Endpoints Overview

| Category | Method | Endpoint | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `GET` | `/health` | Server status check |
| **Auth** | `POST` | `/api/auth/signup` | Create patient account |
| | `POST` | `/api/auth/login` | Login and set secure cookies |
| | `POST` | `/api/auth/logout` | Revoke session and clear cookies |
| | `GET` | `/api/auth/me` | Fetch authenticated user |
| | `POST` | `/api/auth/forgot-password` | Send a one-time reset email |
| | `POST` | `/api/auth/reset-password` | Change password using a reset token |
| **Patients** | `GET` | `/api/v1/patients` | Fetch patient list |
| | `GET` | `/api/v1/patients/<id>` | Fetch patient profile by ID |
| | `POST` | `/api/v1/patients` | Create/update patient profile |
| **Vitals** | `POST` | `/api/v1/vitals` | Record patient vitals |
| | `GET` | `/api/v1/vitals/latest/<id>` | Get latest vitals for patient |
| | `GET` | `/api/v1/vitals/history/<id>` | Get vitals history for patient |
| **Digital Twin**| `GET` | `/api/v1/digital-twin/<id>` | Get patient digital twin model |
| | `POST` | `/api/v1/digital-twin` | Update digital twin parameters |
| **Sensors** | `POST` | `/api/v1/sensors` | Ingest sensor data |
| | `GET` | `/api/v1/sensors/<id>` | Get sensor readings for patient |
| **Predictions** | `GET` | `/api/v1/predictions/<id>` | Fetch saved risk estimates |
| | `POST` | `/api/v1/predictions` | Save a risk estimate |
| **Rehab** | `GET` | `/api/v1/rehabilitation/<id>` | Fetch rehab sessions |
| | `POST` | `/api/v1/rehabilitation` | Record rehab exercise session |
| **Appointments**| `GET` | `/api/v1/appointments` | Fetch appointments |
| | `POST` | `/api/v1/appointments` | Book appointment |
| **Alerts** | `GET` | `/api/v1/alerts` | Fetch alerts |
| | `POST` | `/api/v1/alerts` | Save an alert; does not dispatch emergency services |
