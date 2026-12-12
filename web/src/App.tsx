import React, { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar, ViewTab } from './components/Sidebar';
import { SosModal } from './components/SosModal';

import { DigitalTwinView } from './views/DigitalTwinView';
import { RehabSuiteView } from './views/RehabSuiteView';
import { PredictionView } from './views/PredictionView';
import { VitalsDashboardView } from './views/VitalsDashboardView';
import { SymptomsTrackerView } from './views/SymptomsTrackerView';
import { ClinicianPortalView } from './views/ClinicianPortalView';
import { AppointmentsView } from './views/AppointmentsView';

import { LoginView } from './views/LoginView';
import { apiService } from './services/api';
import type {
  PatientProfile,
  DigitalTwinData,
  VitalsTelemetry,
  RehabExercise,
  SymptomLog,
  RiskPrediction,
  RiskExplorerInputs,
  Appointment,
  Role,
  UserProfile
} from './types';

export function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [currentRole, setCurrentRole] = useState<Role>('PATIENT');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [currentTab, setCurrentTab] = useState<ViewTab>('digital-twin');
  const [isBackendConnected, setIsBackendConnected] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isDataLoading, setIsDataLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loadRevision, setLoadRevision] = useState<number>(0);

  // State data
  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [patientsList, setPatientsList] = useState<PatientProfile[]>([]);
  const [digitalTwin, setDigitalTwin] = useState<DigitalTwinData | null>(null);
  const [vitals, setVitals] = useState<VitalsTelemetry | null>(null);
  const [exercises, setExercises] = useState<RehabExercise[]>([]);
  const [symptomLogs, setSymptomLogs] = useState<SymptomLog[]>([]);
  const [riskPrediction, setRiskPrediction] = useState<RiskPrediction | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  // Modals
  const [isSosOpen, setIsSosOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      setIsBackendConnected(await apiService.checkHealth());
      if (new URLSearchParams(window.location.search).has('resetToken')) {
        if (active) setIsAuthLoading(false);
        return;
      }
      try {
        const user = await apiService.getCurrentUser();
        if (!active) return;
        setCurrentUser(user);
        setCurrentRole(user.role);
        setIsAuthenticated(true);
      } catch {
        apiService.clearToken();
      } finally {
        if (active) setIsAuthLoading(false);
      }
    };

    void restoreSession();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;
    let active = true;
    const loadPatientData = async () => {
      setIsDataLoading(true);
      setLoadError(null);
      try {
        const connected = await apiService.checkHealth();
        setIsBackendConnected(connected);
        if (!connected) throw new Error('The NeuroSync backend is offline. Start the server and retry.');

        const patients = await apiService.getAllPatients();
        const activePatient = currentUser.role === 'CLINICIAN'
          ? patients[0]
          : await apiService.getPatient(currentUser.patientId || currentUser.id);
        if (!activePatient) {
          throw new Error('No patient is assigned to this clinician account yet.');
        }

        const [twin, latestVitals, exerciseList, logs, appointmentList, rehabSessions] = await Promise.all([
          apiService.getDigitalTwin(activePatient.id),
          apiService.getVitals(activePatient.id),
          apiService.getRehabExercises(),
          apiService.getSymptomLogs(activePatient.id),
          apiService.getAppointments(),
          apiService.getRehabSessions(activePatient.id)
        ]);
        const exercisesWithProgress = exerciseList.map((exercise) => {
          const records = rehabSessions.flatMap((session) =>
            session.exercises.filter((entry) => entry.exerciseName === exercise.title)
          );
          return {
            ...exercise,
            completedReps: Math.min(
              exercise.targetReps,
              records.reduce((total, record) => total + record.repsCompleted, 0)
            ),
            accuracy: records.length
              ? Math.round(records.reduce((total, record) => total + record.accuracyScore, 0) / records.length)
              : 0
          };
        });
        const prediction = latestVitals
          ? await apiService.calculateRiskPrediction(latestVitals)
          : null;
        if (!active) return;
        setPatient(activePatient);
        setPatientsList(patients);
        setDigitalTwin(twin);
        setVitals(latestVitals);
        setExercises(exercisesWithProgress);
        setSymptomLogs(logs);
        setRiskPrediction(prediction);
        setAppointments(appointmentList);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load your rehabilitation data.');
      } finally {
        if (active) setIsDataLoading(false);
      }
    };

    void loadPatientData();
    return () => { active = false; };
  }, [isAuthenticated, currentUser, loadRevision]);

  const handleLoginSuccess = (role: Role, user: UserProfile) => {
    setCurrentUser(user);
    setCurrentRole(role);
    setLogoutError(null);
    if (role === 'CLINICIAN' || role === 'ADMIN') {
      setCurrentTab('clinician-portal');
    } else {
      setCurrentTab('digital-twin');
    }
    setIsAuthenticated(true);
    setIsAuthLoading(false);
  };

  const handleLogout = async () => {
    try {
      await apiService.logout();
    } catch {
      setLogoutError('Unable to sign out because the server could not be reached. Please try again.');
      return;
    }
    apiService.clearToken();
    setLogoutError(null);
    setCurrentUser(null);
    setIsAuthenticated(false);
    setCurrentRole('PATIENT');
    setCurrentTab('digital-twin');
    setPatient(null);
    setPatientsList([]);
    setDigitalTwin(null);
    setVitals(null);
    setExercises([]);
    setSymptomLogs([]);
    setRiskPrediction(null);
    setAppointments([]);
    setLoadError(null);
  };

  if (isAuthLoading) {
    return <div className="min-h-screen bg-[#080C14] flex items-center justify-center text-cyan-400">Restoring your NeuroSync session...</div>;
  }

  if (!isAuthenticated) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  if (isDataLoading || !patient || !digitalTwin) {
    return (
      <div className="min-h-screen bg-[#080C14] flex flex-col items-center justify-center gap-4 p-6 text-center font-sans">
        {loadError ? (
          <>
            <h2 className="text-xl font-bold text-white">Unable to load your account</h2>
            <p className="max-w-lg text-sm text-rose-300">{loadError}</p>
            <div className="flex gap-3">
              <button className="btn-primary px-4 py-2" onClick={() => setLoadRevision((value) => value + 1)}>Retry</button>
              <button className="btn-secondary px-4 py-2" onClick={handleLogout}>Sign out</button>
            </div>
          </>
        ) : (
          <p className="text-cyan-400">Loading your rehabilitation dashboard...</p>
        )}
      </div>
    );
  }

  const handleCompleteExercise = async (exerciseId: string, reps: number, accuracy: number) => {
    const exObj = exercises.find((e) => e.id === exerciseId);
    const exerciseName = exObj ? exObj.title : 'Arm Elevation';

    await apiService.recordRehabSession({
      patientId: patient.id,
      exerciseName,
      targetReps: exObj?.targetReps || 10,
      completedReps: reps,
      accuracyScore: accuracy,
      durationSeconds: (exObj?.durationMinutes || 3) * 60
    });

    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              completedReps: Math.min(ex.completedReps + reps, ex.targetReps),
              accuracy: Math.round((ex.accuracy + accuracy) / 2)
            }
          : ex
      )
    );

  };

  const handleRecalculateRisk = async (inputs: Partial<RiskExplorerInputs>) => {
    const updated = await apiService.calculateRiskPrediction(inputs);
    setRiskPrediction(updated);
    return updated;
  };

  const handleAddSymptomLog = async (log: Omit<SymptomLog, 'id'>) => {
    const newLog = await apiService.addSymptomLog({ ...log, patientId: patient.id });
    setSymptomLogs((prev) => [newLog, ...prev]);
    return newLog;
  };

  const handleEmergencyAlert = async () => {
    await apiService.createEmergencyAlert(patient.id, vitals);
  };

  const handleVitalsSaved = async (savedVitals: VitalsTelemetry) => {
    setVitals(savedVitals);
    setRiskPrediction(await apiService.calculateRiskPrediction(savedVitals));
  };

  if (!patient || !digitalTwin) {
    return (
      <div className="min-h-screen bg-[#080C14] flex flex-col items-center justify-center space-y-4 font-sans text-cyan-400">
        <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center animate-pulse">
          <div className="w-6 h-6 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
        </div>
        <h2 className="font-extrabold text-lg text-white tracking-wide font-sans">
          NEURO<span className="text-cyan-400">SYNC</span> LOADING REHABILITATION DATA...
        </h2>
        <p className="text-xs text-slate-400 font-mono">Loading your saved rehabilitation records</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#080C14] text-slate-100 font-sans antialiased selection:bg-cyan-500 selection:text-slate-950">
      <Navbar
        currentRole={currentRole}
        activePatient={patient}
        currentUser={currentUser}
        onOpenSos={() => setIsSosOpen(true)}
        isBackendConnected={isBackendConnected}
        onLogout={handleLogout}
      />
      {logoutError && <p role="alert" className="px-6 py-2 text-sm text-rose-300">{logoutError}</p>}

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={(tab) => setCurrentTab(tab)}
          currentRole={currentRole}
          digitalTwin={digitalTwin}
        />

        <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto max-w-7xl mx-auto space-y-6 w-full">
          {currentTab === 'digital-twin' && (
            <DigitalTwinView digitalTwin={digitalTwin} patient={patient} />
          )}

          {currentTab === 'rehab-suite' && (
            <RehabSuiteView exercises={exercises} onCompleteExercise={handleCompleteExercise} />
          )}

          {currentTab === 'risk-prediction' && (
            vitals && riskPrediction ? (
              <PredictionView
                initialPrediction={riskPrediction}
                vitals={vitals}
                onRecalculate={handleRecalculateRisk}
              />
            ) : (
              <div className="glass-card p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Record vitals first</h2>
                <p className="text-sm text-slate-300">No reading is available for an illustrative what-if calculation.</p>
                <button className="btn-primary px-4 py-2" onClick={() => setCurrentTab('vitals-dashboard')}>Record vitals</button>
              </div>
            )
          )}

          {currentTab === 'vitals-dashboard' && (
            <VitalsDashboardView patientId={patient.id} vitals={vitals} onVitalsSaved={handleVitalsSaved} />
          )}

          {currentTab === 'symptoms' && (
            <SymptomsTrackerView patientId={patient.id} logs={symptomLogs} onAddLog={handleAddSymptomLog} />
          )}

          {currentTab === 'clinician-portal' && (
            <ClinicianPortalView
              patients={patientsList}
              onSelectPatient={(p) => setPatient(p)}
              selectedPatient={patient}
              digitalTwin={digitalTwin}
            />
          )}

          {currentTab === 'appointments' && (
            <AppointmentsView
              appointments={appointments}
              patientId={patient.id}
              patientName={patient.name}
              doctorName={patient.therapistName || 'Care team'}
            />
          )}
        </main>
      </div>

      <SosModal
        isOpen={isSosOpen}
        onClose={() => setIsSosOpen(false)}
        patient={patient}
        vitals={vitals}
        onTrigger={handleEmergencyAlert}
      />
    </div>
  );
}

export default App;
