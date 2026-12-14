import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { getSupabaseClient } from '../lib/supabase';

type DailyLog = {
  log_date: string;
  sleep_hours: number;
  mobility: number;
  pain: number;
  fatigue: number;
};
type ExerciseRow = {
  exercise_id: string;
  reps: number;
  duration_sec: number;
  pain_level: number;
  completed_at: string;
};
type ReportRow = {
  id: string;
  doctor_name: string | null;
  report_date: string | null;
  extraction_status: string;
  created_at: string;
};

export function HealthHistoryPage() {
  const { user, consent } = useAuth();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [sessions, setSessions] = useState<ExerciseRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user || !consent?.health_data) {
      setIsLoading(false);
      return;
    }
    let active = true;
    const client = getSupabaseClient();
    void Promise.all([
      client.from('daily_logs').select('log_date,sleep_hours,mobility,pain,fatigue').eq('patient_id', user.id).order('log_date', { ascending: false }).limit(30),
      client.from('exercise_sessions').select('exercise_id,reps,duration_sec,pain_level,completed_at').eq('patient_id', user.id).order('completed_at', { ascending: false }).limit(30),
    ]).then(([logResult, sessionResult]) => {
      if (!active) return;
      if (logResult.error || sessionResult.error) {
        setError('Could not load your health history. Check your connection and try again.');
        return;
      }
      setLogs((logResult.data ?? []) as DailyLog[]);
      setSessions((sessionResult.data ?? []) as ExerciseRow[]);
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [consent?.health_data, user]);

  if (!consent?.health_data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center px-5">
        <section className="glass-card w-full space-y-4 p-6">
          <h1 className="text-2xl font-bold text-white">Health-data processing is off</h1>
          <Link className="btn-primary min-h-11" to="/patient/profile">Open Care &amp; Privacy</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <Link className="text-sm font-bold text-teal-200" to="/patient/rehab">← Back to rehab</Link>
        <h1 className="mt-3 text-3xl font-bold text-white">Health History</h1>
      </header>
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-rose-100">{error}</p>}
      {isLoading ? <p role="status" className="text-teal-100">Loading your history…</p> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="glass-card space-y-3 p-5">
            <h2 className="text-xl font-bold text-white">Daily check-ins</h2>
            {logs.length === 0 ? <p className="text-sm text-slate-400">No check-ins saved yet.</p> : (
              <ul className="space-y-2">
                {logs.map((log) => (
                  <li key={log.log_date} className="rounded-xl bg-slate-950/40 p-3">
                    <p className="font-semibold text-white">{log.log_date}</p>
                    <p className="text-sm text-slate-300">Sleep {log.sleep_hours} h • Mobility {log.mobility} • Pain {log.pain} • Fatigue {log.fatigue}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="glass-card space-y-3 p-5">
            <h2 className="text-xl font-bold text-white">Exercise sessions</h2>
            {sessions.length === 0 ? <p className="text-sm text-slate-400">No exercise sessions saved yet.</p> : (
              <ul className="space-y-2">
                {sessions.map((session) => (
                  <li key={`${session.exercise_id}-${session.completed_at}`} className="rounded-xl bg-slate-950/40 p-3">
                    <p className="font-semibold text-white">{session.exercise_id.replaceAll('_', ' ')}</p>
                    <p className="text-sm text-slate-300">{session.reps} reps • {Math.ceil(session.duration_sec / 60)} min • Pain {session.pain_level}</p>
                    <p className="text-xs text-slate-500">{new Date(session.completed_at).toLocaleString()}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export function DoctorReportsPage() {
  const { user, consent } = useAuth();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const loadReports = useCallback(async () => {
    if (!user) return;
    const client = getSupabaseClient();
    const { data, error: loadError } = await client
      .from('doctor_reports')
      .select('id,doctor_name,report_date,extraction_status,created_at')
      .eq('patient_id', user.id)
      .order('created_at', { ascending: false });
    if (loadError) {
      setError('Could not load doctor reports. Check your connection and try again.');
      return;
    }
    setReports((data ?? []) as ReportRow[]);
  }, [user]);

  useEffect(() => {
    if (user && consent?.health_data) void loadReports();
  }, [consent?.health_data, loadReports, user]);

  const uploadReport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setError('Choose a PDF, JPEG, PNG, or WebP report.');
      return;
    }
    setIsUploading(true);
    setError(null);
    setMessage(null);
    try {
      const client = getSupabaseClient();
      const storagePath = `${user.id}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await client.storage
        .from('reports')
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await client.from('doctor_reports').insert({
        patient_id: user.id,
        storage_path: storagePath,
        file_type: file.type as 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp',
        extraction_status: 'uploaded',
      });
      if (insertError) throw insertError;
      setMessage('Report uploaded.');
      await loadReports();
    } catch (uploadFailure) {
      console.error('Could not upload doctor report:', uploadFailure);
      setError('Could not upload the report. Check the file type and connection.');
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  if (!consent?.health_data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center px-5">
        <section className="glass-card w-full space-y-4 p-6">
          <h1 className="text-2xl font-bold text-white">Health-data processing is off</h1>
          <Link className="btn-primary min-h-11" to="/patient/profile">Open Care &amp; Privacy</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <Link className="text-sm font-bold text-teal-200" to="/patient/rehab">← Back to rehab</Link>
        <h1 className="mt-3 text-3xl font-bold text-white">Doctor Reports</h1>
      </header>
      {message && <p role="status" className="rounded-xl border border-teal-300/30 bg-teal-950/30 p-4 text-teal-100">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-rose-100">{error}</p>}
      <label className="btn-primary min-h-11 w-full cursor-pointer">
        {isUploading ? 'Uploading…' : 'Upload private report'}
        <input className="sr-only" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={isUploading} onChange={(event) => void uploadReport(event)} />
      </label>
      <section className="glass-card space-y-3 p-5">
        <h2 className="text-xl font-bold text-white">Report timeline</h2>
        {reports.length === 0 ? <p className="text-sm text-slate-400">No reports uploaded yet.</p> : (
          <ul className="space-y-2">
            {reports.map((report) => (
              <li key={report.id} className="rounded-xl bg-slate-950/40 p-3">
                <p className="font-semibold text-white">{report.doctor_name || 'Doctor report'}</p>
                <p className="text-sm text-slate-300">{report.report_date || 'Date not entered'} • {report.extraction_status}</p>
                <p className="text-xs text-slate-500">{new Date(report.created_at).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function RehabToolsPage({
  page,
}: {
  page: 'health-history' | 'doctor-reports';
}) {
  return page === 'health-history'
    ? <HealthHistoryPage />
    : <DoctorReportsPage />;
}
