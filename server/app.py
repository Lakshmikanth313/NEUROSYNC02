"""
NeuroSync - Flask Python REST API Backend Server
Complete SQL Database Persistence & Comprehensive REST API Endpoints for NeuroSync Platform.
"""

import os
import time
import json
import math
import re
import uuid
import hashlib
import secrets
import smtplib
import bcrypt
import jwt
from datetime import datetime, timedelta
from email.message import EmailMessage
from functools import wraps
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash
from dotenv import load_dotenv
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from sqlalchemy.exc import IntegrityError

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, '.env'))

app = Flask(__name__)
cors_origins = [
    origin.strip()
    for origin in os.getenv(
        'CORS_ORIGINS',
        'http://localhost:5173,http://127.0.0.1:5173'
    ).split(',')
    if origin.strip()
]
if '*' in cors_origins:
    raise RuntimeError('CORS_ORIGINS must contain explicit origins when credentialed cookies are enabled.')
CORS(app, resources={r"/api/*": {"origins": cors_origins}}, supports_credentials=True)

# --- Configuration ---
configured_db_uri = os.getenv("FLASK_DATABASE_URL") or os.getenv("DATABASE_URL", "")
if configured_db_uri.startswith("file:") and not os.getenv("FLASK_DATABASE_URL"):
    configured_db_uri = ""
DB_URI = configured_db_uri or f"sqlite:///{os.path.join(BASE_DIR, 'neurosync.db')}"
if DB_URI.startswith("postgres://"):
    DB_URI = DB_URI.replace("postgres://", "postgresql://", 1)

if DB_URI.startswith("sqlite:///"):
    sqlite_path = DB_URI[len("sqlite:///"):]
    if sqlite_path and not os.path.isabs(sqlite_path):
        sqlite_path = os.path.abspath(os.path.join(BASE_DIR, sqlite_path))
        DB_URI = f"sqlite:///{sqlite_path}"

app.config['SQLALCHEMY_DATABASE_URI'] = DB_URI
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
configured_jwt_secret = os.getenv('JWT_SECRET', '').strip()
if os.getenv('FLASK_ENV') == 'production' and len(configured_jwt_secret) < 32:
    raise RuntimeError('Set JWT_SECRET to a random value of at least 32 characters in production.')
app.config['SECRET_KEY'] = configured_jwt_secret or os.urandom(32).hex()
app.config['AUTH_COOKIE_SECURE'] = os.getenv(
    'COOKIE_SECURE',
    'true' if os.getenv('FLASK_ENV') == 'production' else 'false'
).lower() == 'true'
app.config['AUTH_COOKIE_SAMESITE'] = os.getenv('COOKIE_SAMESITE', 'Lax').capitalize()
if app.config['AUTH_COOKIE_SAMESITE'] not in ('Lax', 'Strict', 'None'):
    raise RuntimeError('COOKIE_SAMESITE must be Lax, Strict, or None.')
if app.config['AUTH_COOKIE_SAMESITE'] == 'None' and not app.config['AUTH_COOKIE_SECURE']:
    raise RuntimeError('COOKIE_SECURE=true is required when COOKIE_SAMESITE=None.')

db = SQLAlchemy(app)
limiter = Limiter(
    get_remote_address,
    app=app,
    storage_uri=os.getenv('RATELIMIT_STORAGE_URI', 'memory://'),
    default_limits=[]
)

# --- Relational Database Models ---

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = db.Column(db.String(254), unique=True, nullable=False, index=True)
    password = db.Column(db.String(255), nullable=False)
    name = db.Column(db.String(120), nullable=False)
    role = db.Column(db.String(20), default='PATIENT') # PATIENT, THERAPIST, ADMIN
    specialization = db.Column(db.String(120), default='')
    license_number = db.Column(db.String(120), default='')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    patient_profile = db.relationship('Patient', backref='user', uselist=False, cascade="all, delete-orphan", foreign_keys='Patient.user_id')

class AuthSession(db.Model):
    __tablename__ = 'auth_sessions'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    refresh_token_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    revoked_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

class PasswordResetToken(db.Model):
    __tablename__ = 'password_reset_tokens'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    used_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

class Patient(db.Model):
    __tablename__ = 'patients'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='CASCADE'), unique=True, nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    age = db.Column(db.Integer, default=0)
    gender = db.Column(db.String(20), default='Not specified')
    stroke_type = db.Column(db.String(50), default='Ischemic')
    stroke_date = db.Column(db.String(50), default='')
    severity = db.Column(db.String(50), default='Moderate')
    affected_side = db.Column(db.String(50), default='Right')
    condition_status = db.Column(db.String(50), default='Stable')
    risk_score = db.Column(db.Integer, default=15)
    emergency_contact = db.Column(db.String(50), default='')
    assigned_therapist_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=True, index=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    rehab_sessions = db.relationship('RehabSession', backref='patient', cascade="all, delete-orphan")
    digital_twin_data = db.relationship('DigitalTwinData', backref='patient', uselist=False, cascade="all, delete-orphan")
    vitals_records = db.relationship('Vitals', backref='patient', cascade="all, delete-orphan")
    sensor_records = db.relationship('SensorData', backref='patient', cascade="all, delete-orphan")
    predictions = db.relationship('Prediction', backref='patient', cascade="all, delete-orphan")
    alerts = db.relationship('Alert', backref='patient', cascade="all, delete-orphan")

class RehabSession(db.Model):
    __tablename__ = 'rehab_sessions'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    session_date = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    duration_minutes = db.Column(db.Integer, default=0)
    performance_score = db.Column(db.Float, default=0.0)
    pain_level = db.Column(db.Integer, default=0)
    fatigue_level = db.Column(db.Integer, default=0)
    notes = db.Column(db.Text, default='')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    exercise_progress = db.relationship('ExerciseProgress', backref='session', cascade="all, delete-orphan")

class ExerciseProgress(db.Model):
    __tablename__ = 'exercise_progress'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    session_id = db.Column(db.String(36), db.ForeignKey('rehab_sessions.id', ondelete='CASCADE'), nullable=False, index=True)
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    exercise_name = db.Column(db.String(120), nullable=False)
    reps_target = db.Column(db.Integer, default=10)
    reps_completed = db.Column(db.Integer, default=0)
    accuracy_score = db.Column(db.Float, default=0.0)
    range_of_motion = db.Column(db.Float, default=0.0)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

class DigitalTwinData(db.Model):
    __tablename__ = 'digital_twin_data'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), unique=True, nullable=False, index=True)
    motor_function_score = db.Column(db.Float, default=85.0)
    cognitive_function_score = db.Column(db.Float, default=88.0)
    overall_recovery_score = db.Column(db.Float, default=86.5)
    brain_activity_level = db.Column(db.Float, default=80.0)
    neuroplasticity_index = db.Column(db.Float, default=90.0)
    recovery_predictions = db.Column(db.Text, default='{}')
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Vitals(db.Model):
    __tablename__ = 'vitals'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    heart_rate = db.Column(db.Integer, default=72)
    systolic_bp = db.Column(db.Integer, default=120)
    diastolic_bp = db.Column(db.Integer, default=80)
    spo2 = db.Column(db.Integer, default=98)
    hrv = db.Column(db.Integer, default=65)
    respiration_rate = db.Column(db.Integer, default=16)
    body_temperature = db.Column(db.Float, default=36.6)
    stress_level = db.Column(db.Integer, default=20)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)

class SensorData(db.Model):
    __tablename__ = 'sensor_data'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    sensor_type = db.Column(db.String(50), default='ACCELEROMETER') # ACCELEROMETER, GYROSCOPE, EMG
    x_value = db.Column(db.Float, default=0.0)
    y_value = db.Column(db.Float, default=0.0)
    z_value = db.Column(db.Float, default=0.0)
    raw_signal = db.Column(db.Float, default=0.0)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)

class Prediction(db.Model):
    __tablename__ = 'predictions'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    condition_type = db.Column(db.String(100), default='Stroke Risk')
    risk_score = db.Column(db.Float, default=0.10)
    severity_category = db.Column(db.String(20), default='LOW') # LOW, MODERATE, HIGH, CRITICAL
    contributing_factors = db.Column(db.Text, default='[]')
    recommended_actions = db.Column(db.Text, default='[]')
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)

class Appointment(db.Model):
    __tablename__ = 'appointments'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    patient_name = db.Column(db.String(120), nullable=False)
    doctor_id = db.Column(db.String(36), nullable=False, index=True)
    doctor_name = db.Column(db.String(120), nullable=False)
    scheduled_time = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    status = db.Column(db.String(20), default='SCHEDULED') # SCHEDULED, COMPLETED, CANCELLED
    type = db.Column(db.String(50), default='TELEHEALTH')
    notes = db.Column(db.Text, default='')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class Alert(db.Model):
    __tablename__ = 'alerts'
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    patient_id = db.Column(db.String(36), db.ForeignKey('patients.id', ondelete='CASCADE'), nullable=False, index=True)
    patient_name = db.Column(db.String(120), nullable=False)
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    severity = db.Column(db.String(20), default='WARNING') # INFO, WARNING, CRITICAL
    status = db.Column(db.String(20), default='UNREAD') # UNREAD, READ, DISMISSED
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)


# --- Authentication Middleware ---

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            token = auth_header.split(' ', 1)[1]
        if not token:
            token = request.cookies.get('neurosync_access')
        
        if not token:
            return jsonify({'success': False, 'message': 'Authentication required'}), 401
        
        try:
            data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
        except (jwt.PyJWTError, TypeError, ValueError):
            return jsonify({'success': False, 'message': 'Authentication required'}), 401
        if not isinstance(data, dict) or not isinstance(data.get('uid'), str):
            return jsonify({'success': False, 'message': 'Authentication required'}), 401

        current_user = db.session.get(User, data['uid'])
        if not current_user:
            return jsonify({'success': False, 'message': 'Authentication required'}), 401
        session_id = data.get('sid')
        if session_id:
            auth_session = AuthSession.query.filter_by(
                id=session_id,
                user_id=current_user.id,
                revoked_at=None
            ).first()
            if not auth_session or auth_session.expires_at <= datetime.utcnow():
                return jsonify({'success': False, 'message': 'Authentication required'}), 401
            
        return f(current_user, *args, **kwargs)
    return decorated


def optional_token(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        current_user = None
        auth_header = request.headers.get('Authorization')
        token = auth_header.split(' ', 1)[1] if auth_header and auth_header.startswith('Bearer ') else request.cookies.get('neurosync_access')
        if token:
            try:
                data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
                current_user = db.session.get(User, data['uid'])
            except Exception:
                pass
        return f(current_user, *args, **kwargs)
    return decorated


def has_clinician_access(user):
    return user.role in ('THERAPIST', 'DOCTOR', 'CLINICIAN', 'ADMIN')


def patient_for_user(user, patient_id=None):
    if user.role == 'ADMIN':
        query = Patient.query
        if patient_id:
            return query.filter((Patient.id == patient_id) | (Patient.user_id == patient_id)).first()
        return query.first()

    if has_clinician_access(user):
        query = Patient.query.filter_by(assigned_therapist_id=user.id)
        if patient_id:
            return query.filter((Patient.id == patient_id) | (Patient.user_id == patient_id)).first()
        return query.order_by(Patient.updated_at.desc()).first()

    patient = user.patient_profile
    if patient and patient_id and patient_id not in (patient.id, patient.user_id):
        return None
    return patient


def public_user(user):
    patient_id = user.patient_profile.id if user.patient_profile else None
    return {
        'uid': user.id,
        'id': user.id,
        'email': user.email,
        'name': user.name,
        'role': user.role,
        'specialization': user.specialization or '',
        'licenseNumber': user.license_number or '',
        'patientId': patient_id
    }


ACCESS_COOKIE = 'neurosync_access'
REFRESH_COOKIE = 'neurosync_refresh'
ACCESS_TOKEN_SECONDS = 15 * 60
REFRESH_TOKEN_DAYS = 30
RESET_TOKEN_MINUTES = 30


def password_hash(password):
    prehashed = hashlib.sha256(password.encode('utf-8')).digest()
    return 'bcrypt-sha256$' + bcrypt.hashpw(prehashed, bcrypt.gensalt(rounds=12)).decode('ascii')


def verify_password(stored_hash, password):
    if stored_hash.startswith('bcrypt-sha256$'):
        encoded_hash = stored_hash.split('$', 1)[1].encode('ascii')
        prehashed = hashlib.sha256(password.encode('utf-8')).digest()
        try:
            return bcrypt.checkpw(prehashed, encoded_hash)
        except ValueError:
            return False

    return check_password_hash(stored_hash, password)


def valid_password(password):
    return (
        isinstance(password, str) and
        len(password) >= 8 and
        re.search(r'[A-Z]', password) is not None and
        re.search(r'\d', password) is not None and
        re.search(r'[^A-Za-z0-9]', password) is not None
    )


def hash_token(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


def create_auth_session(user, remember_me=False):
    now = datetime.utcnow()
    lifetime = timedelta(days=REFRESH_TOKEN_DAYS if remember_me else 1)
    refresh_token = secrets.token_urlsafe(48)
    auth_session = AuthSession(
        user_id=user.id,
        refresh_token_hash=hash_token(refresh_token),
        expires_at=now + lifetime
    )
    db.session.add(auth_session)
    db.session.flush()
    access_token = jwt.encode({
        'uid': user.id,
        'email': user.email,
        'role': user.role,
        'sid': auth_session.id,
        'iat': now,
        'exp': now + timedelta(seconds=ACCESS_TOKEN_SECONDS)
    }, app.config['SECRET_KEY'], algorithm='HS256')
    return access_token, refresh_token, auth_session, lifetime


def set_auth_cookies(response, access_token, refresh_token, lifetime, remember_me):
    response.set_cookie(
        ACCESS_COOKIE,
        access_token,
        max_age=ACCESS_TOKEN_SECONDS,
        httponly=True,
        secure=app.config['AUTH_COOKIE_SECURE'],
        samesite=app.config['AUTH_COOKIE_SAMESITE'],
        path='/'
    )
    response.set_cookie(
        REFRESH_COOKIE,
        refresh_token,
        max_age=int(lifetime.total_seconds()) if remember_me else None,
        httponly=True,
        secure=app.config['AUTH_COOKIE_SECURE'],
        samesite=app.config['AUTH_COOKIE_SAMESITE'],
        path='/api/auth'
    )
    return response


def clear_auth_cookies(response):
    response.delete_cookie(
        ACCESS_COOKIE,
        path='/',
        secure=app.config['AUTH_COOKIE_SECURE'],
        httponly=True,
        samesite=app.config['AUTH_COOKIE_SAMESITE']
    )
    response.delete_cookie(
        REFRESH_COOKIE,
        path='/api/auth',
        secure=app.config['AUTH_COOKIE_SECURE'],
        httponly=True,
        samesite=app.config['AUTH_COOKIE_SAMESITE']
    )
    return response


def auth_success_response(user, remember_me=False, include_legacy_token=False, status=200):
    access_token, refresh_token, _, lifetime = create_auth_session(user, remember_me)
    db.session.commit()
    response = jsonify({
        'success': True,
        'message': 'Authentication successful',
        'user': public_user(user),
        **({'token': access_token} if include_legacy_token else {})
    })
    response.status_code = status
    return set_auth_cookies(response, access_token, refresh_token, lifetime, remember_me)


def smtp_settings():
    host = os.getenv('SMTP_HOST', '').strip()
    sender = os.getenv('SMTP_FROM', '').strip() or os.getenv('SMTP_USERNAME', '').strip()
    if not host or not sender:
        return None
    try:
        port = int(os.getenv('SMTP_PORT', '587'))
    except ValueError:
        return None
    if not 1 <= port <= 65535:
        return None
    return {
        'host': host,
        'port': port,
        'username': os.getenv('SMTP_USERNAME', '').strip(),
        'password': os.getenv('SMTP_PASSWORD', ''),
        'sender': sender,
        'use_tls': os.getenv('SMTP_USE_TLS', 'true').lower() == 'true',
        'use_ssl': os.getenv('SMTP_USE_SSL', 'false').lower() == 'true'
    }


def send_password_reset_email(email, reset_link):
    settings = smtp_settings()
    if not settings:
        raise RuntimeError('SMTP is not configured')

    message = EmailMessage()
    message['Subject'] = 'Reset your NeuroSync password'
    message['From'] = settings['sender']
    message['To'] = email
    message.set_content(
        'We received a request to reset your NeuroSync password.\n\n'
        f'Use this one-time link within {RESET_TOKEN_MINUTES} minutes:\n{reset_link}\n\n'
        'If you did not request this, you can ignore this email.'
    )

    if settings['use_ssl']:
        smtp_client = smtplib.SMTP_SSL(settings['host'], settings['port'], timeout=10)
    else:
        smtp_client = smtplib.SMTP(settings['host'], settings['port'], timeout=10)
    with smtp_client as server:
        if settings['use_tls'] and not settings['use_ssl']:
            server.starttls()
        if settings['username']:
            server.login(settings['username'], settings['password'])
        server.send_message(message)

# --- REST API Endpoints ---

@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        "status": "OK",
        "service": "NeuroSync Flask Python Backend Server",
        "timestamp": datetime.utcnow().isoformat()
    })

@app.errorhandler(429)
def handle_rate_limit_exceeded(error):
    return jsonify({
        'success': False,
        'message': 'Too many attempts. Please wait a moment and try again.'
    }), 429

# --- Auth Routes ---

@app.route('/api/v1/auth/register', methods=['POST'])
@app.route('/api/auth/signup', methods=['POST'])
@limiter.limit('5 per hour')
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'success': False, 'message': 'A JSON request body is required'}), 400
    email_value = data.get('email')
    password = data.get('password')
    name_value = data.get('fullName') or data.get('name')
    if not isinstance(email_value, str) or not isinstance(name_value, str):
        return jsonify({'success': False, 'message': 'Enter a valid email address and full name'}), 400
    email = email_value.strip().lower()
    name = name_value.strip()
    role = str(data.get('role') or 'PATIENT').strip().upper()

    if not email or len(email) > 254 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email):
        return jsonify({'success': False, 'message': 'Enter a valid email address'}), 400
    if not name or len(name) > 120:
        return jsonify({'success': False, 'message': 'Enter your full name (up to 120 characters)'}), 400
    if not valid_password(password):
        return jsonify({
            'success': False,
            'message': 'Password must be at least 8 characters and include an uppercase letter, a number, and a special character'
        }), 400

    if role != 'PATIENT':
        return jsonify({'success': False, 'message': 'Clinician accounts must be provisioned by an administrator'}), 403

    if User.query.filter_by(email=email).first():
        return jsonify({'success': False, 'message': 'Email already registered'}), 409

    user = User(
        email=email,
        password=password_hash(password),
        name=name,
        role=role
    )
    db.session.add(user)
    db.session.flush()

    if role == 'PATIENT':
        patient = Patient(
            user_id=user.id,
            name=name,
            stroke_type='Ischemic',
            condition_status='Stable',
            risk_score=15
        )
        db.session.add(patient)
        db.session.flush()

        twin = DigitalTwinData(
            patient_id=patient.id,
            motor_function_score=85.0,
            cognitive_function_score=88.0,
            overall_recovery_score=86.5,
            brain_activity_level=80.0,
            neuroplasticity_index=90.0,
            recovery_predictions=json.dumps({"strokeRisk": 0.08, "seizureRisk": 0.03})
        )
        db.session.add(twin)

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'success': False, 'message': 'Email already registered'}), 409
    except Exception:
        db.session.rollback()
        app.logger.exception('Unable to create NeuroSync account')
        return jsonify({'success': False, 'message': 'Unable to create account. Please try again.'}), 500

    if request.path.startswith('/api/v1/'):
        return auth_success_response(user, remember_me=True, include_legacy_token=True, status=201)
    return jsonify({
        'success': True,
        'message': 'Account created. Sign in to continue.',
        'user': public_user(user)
    }), 201

@app.route('/api/v1/auth/login', methods=['POST'])
@app.route('/api/auth/login', methods=['POST'])
@limiter.limit('5 per minute')
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'success': False, 'message': 'A JSON request body is required'}), 400
    email_value = data.get('email')
    password = data.get('password')

    if not isinstance(email_value, str):
        return jsonify({'success': False, 'message': 'Enter a valid email and password'}), 400
    email = email_value.strip().lower()
    if not email or len(email) > 254 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email) or not isinstance(password, str) or not password:
        return jsonify({'success': False, 'message': 'Enter a valid email and password'}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not verify_password(user.password, password):
        return jsonify({'success': False, 'message': 'Invalid email or password'}), 401

    if user.role == 'PATIENT' and not user.patient_profile:
        return jsonify({'success': False, 'message': 'Patient profile is missing. Contact support.'}), 500

    if not user.password.startswith('bcrypt-sha256$'):
        user.password = password_hash(password)
    remember_me = data.get('rememberMe') is True

    try:
        return auth_success_response(
            user,
            remember_me=remember_me or request.path.startswith('/api/v1/'),
            include_legacy_token=request.path.startswith('/api/v1/')
        )
    except Exception:
        db.session.rollback()
        app.logger.exception('Unable to start NeuroSync session')
        return jsonify({'success': False, 'message': 'Unable to sign in. Please try again.'}), 500

@app.route('/api/v1/auth/me', methods=['GET'])
@app.route('/api/auth/me', methods=['GET'])
@token_required
def get_current_user(current_user):
    return jsonify({'success': True, 'user': public_user(current_user)})

@app.route('/api/auth/refresh', methods=['POST'])
@limiter.limit('20 per minute')
def refresh_auth_session():
    refresh_token = request.cookies.get(REFRESH_COOKIE)
    if not refresh_token:
        return clear_auth_cookies(jsonify({'success': False, 'message': 'Session expired. Please sign in again.'})), 401

    auth_session = AuthSession.query.filter_by(refresh_token_hash=hash_token(refresh_token)).first()
    now = datetime.utcnow()
    if (
        not auth_session or auth_session.revoked_at or auth_session.expires_at <= now or
        not auth_session.user_id
    ):
        return clear_auth_cookies(jsonify({'success': False, 'message': 'Session expired. Please sign in again.'})), 401

    user = db.session.get(User, auth_session.user_id)
    if not user:
        auth_session.revoked_at = now
        db.session.commit()
        return clear_auth_cookies(jsonify({'success': False, 'message': 'Session expired. Please sign in again.'})), 401

    remember_me = auth_session.expires_at - auth_session.created_at > timedelta(days=1, seconds=1)
    auth_session.revoked_at = now
    access_token, new_refresh, _, lifetime = create_auth_session(user, remember_me)
    db.session.commit()
    response = jsonify({'success': True, 'user': public_user(user)})
    return set_auth_cookies(response, access_token, new_refresh, lifetime, remember_me)

@app.route('/api/v1/auth/logout', methods=['POST'])
@app.route('/api/auth/logout', methods=['POST'])
def logout():
    now = datetime.utcnow()
    access_token = request.cookies.get(ACCESS_COOKIE)
    auth_header = request.headers.get('Authorization')
    if not access_token and auth_header and auth_header.startswith('Bearer '):
        access_token = auth_header.split(' ', 1)[1]
    if access_token:
        try:
            data = jwt.decode(
                access_token,
                app.config['SECRET_KEY'],
                algorithms=['HS256'],
                options={'verify_exp': False}
            )
            if data.get('sid'):
                session = db.session.get(AuthSession, data['sid'])
                if session and not session.revoked_at:
                    session.revoked_at = now
        except jwt.PyJWTError:
            pass

    refresh_token = request.cookies.get(REFRESH_COOKIE)
    if refresh_token:
        session = AuthSession.query.filter_by(refresh_token_hash=hash_token(refresh_token)).first()
        if session and not session.revoked_at:
            session.revoked_at = now
    db.session.commit()
    return clear_auth_cookies(jsonify({'success': True, 'message': 'Signed out'}))

@app.route('/api/auth/forgot-password', methods=['POST'])
@limiter.limit('3 per hour')
def forgot_password():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'success': False, 'message': 'A JSON request body is required'}), 400
    email_value = data.get('email')
    if not isinstance(email_value, str):
        return jsonify({'success': False, 'message': 'Enter a valid email address'}), 400
    email = email_value.strip().lower()
    if not email or len(email) > 254 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email):
        return jsonify({'success': False, 'message': 'Enter a valid email address'}), 400

    if not smtp_settings():
        return jsonify({'success': False, 'message': 'Password reset email is not configured on this server.'}), 503

    user = User.query.filter_by(email=email).first()
    if user:
        raw_token = secrets.token_urlsafe(32)
        now = datetime.utcnow()
        PasswordResetToken.query.filter_by(user_id=user.id, used_at=None).update({'used_at': now})
        reset_record = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=now + timedelta(minutes=RESET_TOKEN_MINUTES)
        )
        db.session.add(reset_record)
        db.session.commit()

        frontend_url = os.getenv('FRONTEND_BASE_URL', 'http://localhost:5173').rstrip('/')
        reset_link = f'{frontend_url}/?resetToken={raw_token}'
        try:
            send_password_reset_email(user.email, reset_link)
        except Exception:
            reset_record.used_at = datetime.utcnow()
            db.session.commit()
            app.logger.exception('Unable to send password reset email')
            return jsonify({'success': False, 'message': 'Unable to send the reset email. Try again later.'}), 503

    return jsonify({
        'success': True,
        'message': 'If an account exists for that email, a reset link will be sent shortly.'
    })

@app.route('/api/auth/reset-password', methods=['POST'])
@limiter.limit('5 per minute')
def reset_password():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'success': False, 'message': 'A JSON request body is required'}), 400
    raw_token = data.get('token')
    new_password = data.get('password')
    if not isinstance(raw_token, str) or not raw_token or not valid_password(new_password):
        return jsonify({
            'success': False,
            'message': 'Use a valid reset link and a password with at least 8 characters, an uppercase letter, a number, and a special character'
        }), 400

    now = datetime.utcnow()
    reset_record = PasswordResetToken.query.filter_by(token_hash=hash_token(raw_token)).first()
    if not reset_record or reset_record.used_at or reset_record.expires_at <= now:
        return jsonify({'success': False, 'message': 'This reset link is invalid or expired. Request a new one.'}), 400

    user = db.session.get(User, reset_record.user_id)
    if not user:
        return jsonify({'success': False, 'message': 'This reset link is invalid or expired. Request a new one.'}), 400

    user.password = password_hash(new_password)
    reset_record.used_at = now
    AuthSession.query.filter_by(user_id=user.id, revoked_at=None).update({'revoked_at': now})
    db.session.commit()
    return clear_auth_cookies(jsonify({'success': True, 'message': 'Password reset successfully. Sign in with your new password.'}))

# --- Patient Routes ---

def format_patient(p):
    return {
        'id': p.id,
        'patientId': p.id,
        'userId': p.user_id,
        'name': p.name,
        'email': p.user.email if p.user else '',
        'age': p.age,
        'gender': p.gender,
        'strokeType': p.stroke_type,
        'strokeDate': p.stroke_date,
        'severity': p.severity,
        'affectedSide': p.affected_side,
        'conditionStatus': p.condition_status,
        'riskScore': p.risk_score,
        'emergencyContact': p.emergency_contact,
        'assignedDoctorId': p.assigned_therapist_id or '',
        'assignedTherapistId': p.assigned_therapist_id or ''
    }

@app.route('/api/v1/patients', methods=['GET'])
@app.route('/api/v1/clinician/patients', methods=['GET'])
@token_required
def get_patients(current_user):
    query = Patient.query
    if current_user.role == 'PATIENT':
        query = query.filter_by(user_id=current_user.id)
    elif current_user.role != 'ADMIN':
        query = query.filter_by(assigned_therapist_id=current_user.id)
    patients = query.order_by(Patient.updated_at.desc()).all()

    result = [format_patient(p) for p in patients]
    return jsonify({'success': True, 'count': len(result), 'patients': result})

@app.route('/api/v1/patients/<id>', methods=['GET'])
@token_required
def get_patient_by_id(current_user, id):
    patient = patient_for_user(current_user, id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient profile not found'}), 404

    return jsonify({'success': True, 'patient': format_patient(patient)})

@app.route('/api/v1/patient/profile', methods=['GET'])
@token_required
def get_patient_profile_query(current_user):
    patient_id = request.args.get('patientId')
    patient = patient_for_user(current_user, patient_id)
    
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found'}), 404
        
    return jsonify({'success': True, 'patient': format_patient(patient)})

@app.route('/api/v1/patients', methods=['POST'])
@app.route('/api/v1/patients/<id>', methods=['PUT'])
@token_required
def create_or_update_patient(current_user, id=None):
    data = request.get_json() or {}
    requested_id = data.get('userId') or id
    patient = patient_for_user(current_user, requested_id)
    if not patient:
        if current_user.role != 'PATIENT' or requested_id:
            return jsonify({'success': False, 'message': 'Patient profile not found or access denied'}), 404
        patient = Patient(user_id=current_user.id, name=data.get('name', current_user.name))
        db.session.add(patient)

    patient.name = data.get('name', patient.name)
    patient.age = data.get('age', patient.age)
    patient.gender = data.get('gender', patient.gender)
    patient.stroke_type = data.get('strokeType', patient.stroke_type)
    patient.stroke_date = data.get('strokeDate', patient.stroke_date)
    patient.severity = data.get('severity', patient.severity)
    patient.affected_side = data.get('affectedSide', patient.affected_side)
    patient.condition_status = data.get('conditionStatus', patient.condition_status)
    patient.risk_score = data.get('riskScore', patient.risk_score)
    patient.emergency_contact = data.get('emergencyContact', patient.emergency_contact)
    patient.assigned_therapist_id = data.get('assignedTherapistId') or data.get('assignedDoctorId') or patient.assigned_therapist_id

    db.session.commit()

    return jsonify({'success': True, 'patient': format_patient(patient)})

# --- Vitals & Telemetry Routes ---

def format_vitals(v):
    return {
        'id': v.id,
        'patientId': v.patient_id,
        'heartRate': v.heart_rate,
        'systolicBp': v.systolic_bp,
        'diastolicBp': v.diastolic_bp,
        'spO2': v.spo2,
        'timestamp': int(v.timestamp.timestamp() * 1000) if v.timestamp else int(time.time() * 1000)
    }

@app.route('/api/v1/vitals', methods=['POST'])
@token_required
def record_vitals(current_user):
    data = request.get_json() or {}
    patient_id = data.get('patientId')
    patient = patient_for_user(current_user, patient_id)

    if not patient:
        return jsonify({'success': False, 'message': 'Patient profile required'}), 400

    readings = {
        'heartRate': (data.get('heartRate'), 25, 250),
        'systolicBp': (data.get('systolicBp'), 50, 260),
        'diastolicBp': (data.get('diastolicBp'), 30, 180),
        'spO2': (data.get('spO2'), 50, 100)
    }
    if any(
        not isinstance(value, (int, float)) or isinstance(value, bool) or
        not math.isfinite(value) or value < minimum or value > maximum
        for value, minimum, maximum in readings.values()
    ):
        return jsonify({'success': False, 'message': 'Enter valid heart rate, blood pressure, and oxygen readings'}), 400

    v = Vitals(
        patient_id=patient.id,
        heart_rate=data['heartRate'],
        systolic_bp=data['systolicBp'],
        diastolic_bp=data['diastolicBp'],
        spo2=data['spO2']
    )
    db.session.add(v)
    db.session.commit()

    return jsonify({'success': True, 'vitals': format_vitals(v)}), 201

@app.route('/api/v1/vitals/latest/<patient_id>', methods=['GET'])
@app.route('/api/v1/vitals/<patient_id>', methods=['GET'])
@token_required
def get_latest_vitals(current_user, patient_id):
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
    target_id = patient.id
    
    v = Vitals.query.filter_by(patient_id=target_id).order_by(Vitals.timestamp.desc()).first()
    if not v:
        return jsonify({'success': True, 'vitals': None})
    return jsonify({'success': True, 'vitals': format_vitals(v)})

@app.route('/api/v1/vitals/history/<patient_id>', methods=['GET'])
@token_required
def get_vitals_history(current_user, patient_id):
    limit = request.args.get('limit', 50, type=int)
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
    target_id = patient.id

    records = Vitals.query.filter_by(patient_id=target_id).order_by(Vitals.timestamp.desc()).limit(limit).all()
    history = [format_vitals(r) for r in records]
    return jsonify({'success': True, 'count': len(history), 'history': history})

# --- Rehabilitation Routes ---

@app.route('/api/v1/rehabilitation/<patient_id>', methods=['GET'])
@token_required
def get_rehab_sessions(current_user, patient_id):
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': True, 'count': 0, 'sessions': []})

    sessions = RehabSession.query.filter_by(patient_id=patient.id).order_by(RehabSession.session_date.desc()).all()
    result = []
    for s in sessions:
        prog = s.exercise_progress[0] if s.exercise_progress else None
        result.append({
            'sessionId': s.id,
            'patientId': s.patient_id,
            'exerciseName': prog.exercise_name if prog else 'Arm Elevation',
            'targetReps': prog.reps_target if prog else 10,
            'completedReps': prog.reps_completed if prog else 10,
            'accuracyScore': int(s.performance_score),
            'durationSeconds': s.duration_minutes * 60,
            'timestamp': int(s.session_date.timestamp() * 1000)
        })
    return jsonify({'success': True, 'count': len(result), 'sessions': result})

@app.route('/api/v1/rehabilitation', methods=['POST'])
@token_required
def record_rehab_session(current_user):
    data = request.get_json() or {}
    patient_id = data.get('patientId')
    patient = patient_for_user(current_user, patient_id)

    if not patient:
        return jsonify({'success': False, 'message': 'Valid patient required'}), 400

    duration_secs = data.get('durationSeconds', 180)
    session = RehabSession(
        patient_id=patient.id,
        duration_minutes=int(duration_secs // 60),
        performance_score=float(data.get('accuracyScore', 85.0)),
        pain_level=int(data.get('painLevel', 0)),
        fatigue_level=int(data.get('fatigueLevel', 0))
    )
    db.session.add(session)
    db.session.flush()

    progress = ExerciseProgress(
        session_id=session.id,
        patient_id=patient.id,
        exercise_name=data.get('exerciseName', 'Arm Elevation'),
        reps_target=data.get('targetReps', 10),
        reps_completed=data.get('completedReps', 10),
        accuracy_score=float(data.get('accuracyScore', 85.0)),
        range_of_motion=float(data.get('rangeOfMotion', 90.0))
    )
    db.session.add(progress)
    db.session.commit()

    return jsonify({'success': True, 'sessionId': session.id, 'session': {
        'sessionId': session.id,
        'patientId': session.patient_id,
        'exerciseName': progress.exercise_name,
        'targetReps': progress.reps_target,
        'completedReps': progress.reps_completed,
        'accuracyScore': session.performance_score
    }}), 201

# --- Digital Twin Routes ---

@app.route('/api/v1/digital-twin/<patient_id>', methods=['GET'])
@token_required
def get_digital_twin(current_user, patient_id):
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found'}), 404

    twin = patient.digital_twin_data
    if not twin:
        twin = DigitalTwinData(
            patient_id=patient.id,
            motor_function_score=85.0,
            cognitive_function_score=88.0,
            overall_recovery_score=86.5,
            brain_activity_level=80.0,
            neuroplasticity_index=90.0,
            recovery_predictions=json.dumps({"strokeRisk": 0.08, "seizureRisk": 0.03})
        )
        db.session.add(twin)
        db.session.commit()

    digital_twin_res = {
        'patientId': patient.id,
        'neuralHealthIndex': twin.overall_recovery_score,
        'motorSymmetry': twin.motor_function_score,
        'cognitiveClarityScore': twin.cognitive_function_score,
        'fatigueLevel': 20.0,
        'strokeRiskProbability': 0.08,
        'seizureRiskProbability': 0.03,
        'brainActivityLevel': twin.brain_activity_level,
        'neuroplasticityIndex': twin.neuroplasticity_index
    }

    return jsonify({
        'success': True,
        'twin': digital_twin_res,
        'digitalTwin': digital_twin_res
    })

@app.route('/api/v1/digital-twin', methods=['POST', 'PUT'])
@token_required
def update_digital_twin(current_user):
    data = request.get_json() or {}
    patient_id = data.get('patientId')
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found'}), 404

    twin = patient.digital_twin_data
    if not twin:
        twin = DigitalTwinData(patient_id=patient.id)
        db.session.add(twin)

    twin.motor_function_score = data.get('motorSymmetry', data.get('motorFunctionScore', twin.motor_function_score))
    twin.cognitive_function_score = data.get('cognitiveClarityScore', data.get('cognitiveFunctionScore', twin.cognitive_function_score))
    twin.overall_recovery_score = data.get('neuralHealthIndex', data.get('overallRecoveryScore', twin.overall_recovery_score))

    db.session.commit()
    return jsonify({'success': True, 'message': 'Digital twin updated successfully'})

# --- Sensor Routes ---

@app.route('/api/v1/sensors', methods=['POST'])
@token_required
def push_sensor_data(current_user):
    data = request.get_json() or {}
    patient_id = data.get('patientId')
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404

    sensor = SensorData(
        patient_id=patient.id,
        sensor_type=data.get('sensorType', 'ACCELEROMETER'),
        x_value=data.get('xValue', 0.0),
        y_value=data.get('yValue', 0.0),
        z_value=data.get('zValue', 0.0),
        raw_signal=data.get('rawSignal', 0.0)
    )
    db.session.add(sensor)
    db.session.commit()

    return jsonify({
        'success': True,
        'item': {
            'id': sensor.id,
            'patientId': sensor.patient_id,
            'sensorType': sensor.sensor_type,
            'xValue': sensor.x_value,
            'yValue': sensor.y_value,
            'zValue': sensor.z_value,
            'rawSignal': sensor.raw_signal,
            'timestamp': int(sensor.timestamp.timestamp() * 1000)
        }
    }), 201

@app.route('/api/v1/sensors', methods=['GET'])
@app.route('/api/v1/sensors/<patient_id>', methods=['GET'])
@token_required
def get_sensor_data(current_user, patient_id=None):
    limit = request.args.get('limit', 100, type=int)
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
    query = SensorData.query.filter_by(patient_id=patient.id)
        
    readings = query.order_by(SensorData.timestamp.desc()).limit(limit).all()
    result = [{
        'id': s.id,
        'patientId': s.patient_id,
        'sensorType': s.sensor_type,
        'xValue': s.x_value,
        'yValue': s.y_value,
        'zValue': s.z_value,
        'rawSignal': s.raw_signal,
        'timestamp': int(s.timestamp.timestamp() * 1000)
    } for s in readings]

    return jsonify({'success': True, 'count': len(result), 'readings': result})

# --- ML Prediction Routes ---

@app.route('/api/v1/predictions', methods=['GET'])
@app.route('/api/v1/predictions/<patient_id>', methods=['GET'])
@token_required
def get_predictions(current_user, patient_id=None):
    patient = patient_for_user(current_user, patient_id)
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
    query = Prediction.query.filter_by(patient_id=patient.id)
        
    preds = query.order_by(Prediction.timestamp.desc()).all()
    if not preds:
        return jsonify({
            'success': True,
            'predictions': []
        })

    result = [{
        'id': p.id,
        'patientId': p.patient_id,
        'conditionType': p.condition_type,
        'riskScore': p.risk_score,
        'severityCategory': p.severity_category,
        'contributingFactors': json.loads(p.contributing_factors),
        'recommendedActions': json.loads(p.recommended_actions),
        'timestamp': int(p.timestamp.timestamp() * 1000)
    } for p in preds]

    return jsonify({'success': True, 'count': len(result), 'predictions': result})

@app.route('/api/v1/predictions', methods=['POST'])
@token_required
def create_prediction(current_user):
    data = request.get_json() or {}
    patient = patient_for_user(current_user, data.get('patientId'))
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
    
    pred = Prediction(
        patient_id=patient.id,
        condition_type=data.get('conditionType', 'Stroke Risk'),
        risk_score=data.get('riskScore', 0.10),
        severity_category=data.get('severityCategory', 'LOW'),
        contributing_factors=json.dumps(data.get('contributingFactors', [])),
        recommended_actions=json.dumps(data.get('recommendedActions', []))
    )
    db.session.add(pred)
    db.session.commit()

    return jsonify({
        'success': True,
        'prediction': {
            'id': pred.id,
            'patientId': pred.patient_id,
            'conditionType': pred.condition_type,
            'riskScore': pred.risk_score,
            'severityCategory': pred.severity_category,
            'contributingFactors': json.loads(pred.contributing_factors),
            'recommendedActions': json.loads(pred.recommended_actions),
            'timestamp': int(pred.timestamp.timestamp() * 1000)
        }
    }), 201

# --- Appointments Routes ---

@app.route('/api/v1/appointments', methods=['GET'])
@token_required
def get_appointments(current_user):
    query = Appointment.query
    if current_user.role == 'ADMIN':
        pass
    elif has_clinician_access(current_user):
        query = query.filter_by(doctor_id=current_user.id)
    else:
        patient = patient_for_user(current_user)
        if not patient:
            return jsonify({'success': False, 'message': 'Patient profile not found'}), 404
        query = query.filter_by(patient_id=patient.id)
            
    appts = query.order_by(Appointment.scheduled_time.asc()).all()
    result = [{
        'appointmentId': a.id,
        'patientId': a.patient_id,
        'patientName': a.patient_name,
        'doctorId': a.doctor_id,
        'doctorName': a.doctor_name,
        'scheduledTime': int(a.scheduled_time.timestamp() * 1000),
        'status': a.status,
        'type': a.type,
        'notes': a.notes
    } for a in appts]

    return jsonify({'success': True, 'count': len(result), 'appointments': result})

@app.route('/api/v1/appointments', methods=['POST'])
@token_required
def create_appointment(current_user):
    data = request.get_json() or {}
    patient = patient_for_user(current_user, data.get('patientId'))
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404

    patient_name = patient.name
    doctor_id = current_user.id if has_clinician_access(current_user) else (patient.assigned_therapist_id or 'unassigned')
    doctor = User.query.get(doctor_id) if doctor_id != 'unassigned' else None
    doctor_name = doctor.name if doctor else 'Care team'
    
    sched_ms = data.get('scheduledTime')
    try:
        sched_dt = datetime.fromtimestamp(float(sched_ms) / 1000.0) if sched_ms else datetime.utcnow() + timedelta(days=1)
    except (TypeError, ValueError, OverflowError):
        return jsonify({'success': False, 'message': 'A valid appointment date and time are required'}), 400

    appt = Appointment(
        patient_id=patient.id if patient else patient_id,
        patient_name=patient_name,
        doctor_id=doctor_id,
        doctor_name=doctor_name,
        scheduled_time=sched_dt,
        status='SCHEDULED',
        type=data.get('type', 'TELEHEALTH'),
        notes=data.get('notes', '')
    )
    db.session.add(appt)
    db.session.commit()

    return jsonify({
        'success': True,
        'appointment': {
            'appointmentId': appt.id,
            'patientId': appt.patient_id,
            'patientName': appt.patient_name,
            'doctorId': appt.doctor_id,
            'doctorName': appt.doctor_name,
            'scheduledTime': int(appt.scheduled_time.timestamp() * 1000),
            'status': appt.status,
            'type': appt.type,
            'notes': appt.notes
        }
    }), 201

@app.route('/api/v1/appointments/<id>/status', methods=['PUT'])
@token_required
def update_appointment_status(current_user, id):
    data = request.get_json() or {}
    status = str(data.get('status') or '').upper()
    if status not in ('SCHEDULED', 'COMPLETED', 'CANCELLED'):
        return jsonify({'success': False, 'message': 'Invalid appointment status'}), 400
    appt = Appointment.query.get(id)
    if not appt:
        return jsonify({'success': False, 'message': 'Appointment not found'}), 404
    if not patient_for_user(current_user, appt.patient_id) and current_user.role != 'ADMIN' and appt.doctor_id != current_user.id:
        return jsonify({'success': False, 'message': 'Access denied'}), 403

    appt.status = status
    db.session.commit()
    return jsonify({'success': True, 'appointment': {
        'appointmentId': appt.id,
        'status': appt.status
    }})

# --- Alerts Routes ---

@app.route('/api/v1/alerts', methods=['GET'])
@app.route('/api/v1/alerts/<patient_id>', methods=['GET'])
@token_required
def get_alerts(current_user, patient_id=None):
    query = Alert.query
    if patient_id:
        patient = patient_for_user(current_user, patient_id)
        if not patient:
            return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
        query = query.filter_by(patient_id=patient.id)
    elif current_user.role == 'PATIENT':
        patient = patient_for_user(current_user)
        if not patient:
            return jsonify({'success': False, 'message': 'Patient profile not found'}), 404
        query = query.filter_by(patient_id=patient.id)
    elif has_clinician_access(current_user):
        assigned_ids = [
            item.id for item in Patient.query.filter_by(assigned_therapist_id=current_user.id).all()
        ]
        query = query.filter(Alert.patient_id.in_(assigned_ids))
        
    records = query.order_by(Alert.timestamp.desc()).all()
    result = [{
        'alertId': a.id,
        'patientId': a.patient_id,
        'patientName': a.patient_name,
        'title': a.title,
        'message': a.message,
        'severity': a.severity,
        'status': a.status,
        'timestamp': int(a.timestamp.timestamp() * 1000)
    } for a in records]

    return jsonify({'success': True, 'count': len(result), 'alerts': result})

@app.route('/api/v1/alerts', methods=['POST'])
@token_required
def create_alert(current_user):
    data = request.get_json() or {}
    patient = patient_for_user(current_user, data.get('patientId'))
    if not patient:
        return jsonify({'success': False, 'message': 'Patient not found or access denied'}), 404
    
    alert = Alert(
        patient_id=patient.id,
        patient_name=patient.name,
        title=data.get('title', 'Emergency Notification'),
        message=data.get('message', 'Unusual vitals anomaly detected'),
        severity=data.get('severity', 'WARNING'),
        status='UNREAD'
    )
    db.session.add(alert)
    db.session.commit()

    return jsonify({
        'success': True,
        'alert': {
            'alertId': alert.id,
            'patientId': alert.patient_id,
            'patientName': alert.patient_name,
            'title': alert.title,
            'message': alert.message,
            'severity': alert.severity,
            'status': alert.status,
            'timestamp': int(alert.timestamp.timestamp() * 1000)
        }
    }), 201

@app.route('/api/v1/alerts/<id>/status', methods=['PUT'])
@token_required
def update_alert_status(current_user, id):
    data = request.get_json() or {}
    status = str(data.get('status') or '').upper()
    if status not in ('UNREAD', 'READ', 'DISMISSED'):
        return jsonify({'success': False, 'message': 'Invalid alert status'}), 400
    alert = Alert.query.get(id)
    if not alert:
        return jsonify({'success': False, 'message': 'Alert not found'}), 404
    if current_user.role != 'ADMIN' and not patient_for_user(current_user, alert.patient_id):
        return jsonify({'success': False, 'message': 'Access denied'}), 403

    alert.status = status
    db.session.commit()
    return jsonify({'success': True, 'alert': {
        'alertId': alert.id,
        'status': alert.status
    }})

# --- Main Entry Point ---

if __name__ == '__main__':
    with app.app_context():
        db.create_all()

    port = int(os.getenv('PORT', 5000))
    print('==================================================')
    print(f'NeuroSync Python Flask Backend running on port {port}')
    print(f'   Health Check: http://localhost:{port}/health')
    print(f'   API Base URL: http://localhost:{port}/api/v1/')
    print('==================================================')
    app.run(host='0.0.0.0', port=port, debug=os.getenv('FLASK_DEBUG', '').lower() == 'true')
