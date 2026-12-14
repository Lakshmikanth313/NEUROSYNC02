import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { getSupabaseClient } from '../lib/supabase';

type Assistance = 'independent' | 'minimal' | 'full';
type MetricName = 'mobility' | 'pain' | 'fatigue' | 'spasticity' | 'mood_focus';
type FormValues = {
  sleepHours: string;
  medicationTaken: boolean | null;
  mobility: number | null;
  pain: number | null;
  fatigue: number | null;
  spasticity: number | null;
  mood_focus: number | null;
  assistance: Assistance | null;
};
type CompleteFormValues = Omit<
  FormValues,
  'medicationTaken' | 'mobility' | 'pain' | 'fatigue' | 'spasticity' | 'mood_focus' | 'assistance'
> & {
  medicationTaken: boolean;
  mobility: number;
  pain: number;
  fatigue: number;
  spasticity: number;
  mood_focus: number;
  assistance: Assistance;
};
type FormErrors = Partial<Record<keyof FormValues, string>>;
type ConnectionState = 'connecting' | 'live' | 'reconnecting';

const EMPTY_FORM: FormValues = {
  sleepHours: '',
  medicationTaken: null,
  mobility: null,
  pain: null,
  fatigue: null,
  spasticity: null,
  mood_focus: null,
  assistance: null,
};

const METRICS: Array<{ key: MetricName; label: string }> = [
  { key: 'mobility', label: 'Mobility' },
  { key: 'pain', label: 'Pain' },
  { key: 'fatigue', label: 'Fatigue' },
  { key: 'spasticity', label: 'Spasticity' },
  { key: 'mood_focus', label: 'Mood & cognitive focus' },
];
const ASSISTANCE_LEVELS: Array<{ label: string; value: Assistance }> = [
  { label: 'Independent', value: 'independent' },
  { label: 'Minimal Help', value: 'minimal' },
  { label: 'Full Assistance', value: 'full' },
];

const FIELDS = 'id, patient_id, log_date, sleep_hours, medication_taken, mobility, pain, fatigue, spasticity, mood_focus, assistance, created_at, updated_at';
const inputClass = 'min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300';
const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-300 px-5 py-2.5 text-base font-bold text-slate-950 transition hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getErrorMessage(error: { code?: string; message?: string }, operation: string): string {
  console.error(`Daily check-in ${operation} failed:`, error);
  if (error.code === '42501') {
    return 'Supabase denied access. Check that health-data processing is enabled for this account.';
  }
  if (error.code === '23505') {
    return 'A check-in already exists for today. Reload today’s entry and edit it instead.';
  }
  if (error.code === '23514') {
    return 'One or more values are outside the allowed range. Review the form and try again.';
  }
  return `Could not ${operation} the check-in. Check your connection and try again.`;
}

function valuesFromRow(row: {
  sleep_hours: number;
  medication_taken: boolean;
  mobility: number;
  pain: number;
  fatigue: number;
  spasticity: number;
  mood_focus: number;
  assistance: Assistance;
}): FormValues {
  return {
    sleepHours: String(row.sleep_hours),
    medicationTaken: row.medication_taken,
    mobility: row.mobility,
    pain: row.pain,
    fatigue: row.fatigue,
    spasticity: row.spasticity,
    mood_focus: row.mood_focus,
    assistance: row.assistance,
  };
}

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  const sleep = Number(values.sleepHours);
  if (values.sleepHours.trim() === '' || !Number.isFinite(sleep) || sleep < 0 || sleep > 24) {
    errors.sleepHours = 'Enter sleep hours from 0 to 24.';
  }
  if (values.medicationTaken === null) errors.medicationTaken = 'Select whether medication was taken.';

  for (const metric of METRICS) {
    const value = values[metric.key];
    if (value === null || !Number.isInteger(value) || value < 1 || value > 10) {
      errors[metric.key] = `Choose a ${metric.label.toLowerCase()} score from 1 to 10.`;
    }
  }
  if (values.assistance === null) errors.assistance = 'Choose the level of caregiver assistance.';
  return errors;
}

function hasCompleteValues(values: FormValues): values is CompleteFormValues {
  return values.medicationTaken !== null
    && values.mobility !== null
    && values.pain !== null
    && values.fatigue !== null
    && values.spasticity !== null
    && values.mood_focus !== null
    && values.assistance !== null;
}

function MetricSlider({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  error?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/30 p-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-base font-semibold text-slate-100">{label}</label>
        <output htmlFor={id} className="min-w-20 text-right text-base font-bold text-teal-100">
          {value === null ? 'Not set' : `${value} / 10`}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={1}
        max={10}
        step={1}
        value={value ?? 5}
        aria-valuetext={value === null ? 'Not set' : `${value} out of 10`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 w-full cursor-pointer accent-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-rose-200">{error}</p>
      ) : (
        <p id={`${id}-hint`} className="text-sm text-slate-400">
          {value === null ? 'Move the slider to record a value.' : '1 is lowest; 10 is highest.'}
        </p>
      )}
    </div>
  );
}

export default function DailyCheckInPage() {
  const { user, consent } = useAuth();
  const patientId = user?.id ?? '';
  const today = localDateKey(new Date());
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasEntry, setHasEntry] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [hasRemoteChange, setHasRemoteChange] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [pageError, setPageError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);

  const loadTodayEntry = useCallback(async (force = false) => {
    if (!patientId || !consent?.health_data) return;
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('daily_logs')
      .select(FIELDS)
      .eq('patient_id', patientId)
      .eq('log_date', today)
      .maybeSingle();

    if (error) {
      setPageError(getErrorMessage(error, 'load'));
      return;
    }

    if (dirtyRef.current && !force) {
      setHasRemoteChange(true);
      return;
    }

    setValues(data ? valuesFromRow(data) : EMPTY_FORM);
    setHasEntry(Boolean(data));
    dirtyRef.current = false;
    setIsDirty(false);
    setHasRemoteChange(false);
    setPageError(null);
  }, [consent?.health_data, patientId, today]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    void loadTodayEntry()
      .catch((error: unknown) => {
        console.error('Unexpected daily check-in load failure:', error);
        if (active) setPageError('Could not load today’s check-in. Please try again.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadTodayEntry]);

  useEffect(() => {
    if (!patientId || !consent?.health_data) {
      setConnection('reconnecting');
      return;
    }

    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const client = getSupabaseClient();
    const channel = client
      .channel(`daily-check-in:${patientId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_logs',
          filter: `patient_id=eq.${patientId}`,
        },
        () => {
          if (!active) return;
          setConnection('live');
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            if (active) {
              void loadTodayEntry().catch((error: unknown) => {
                console.error('Could not refresh today’s check-in after a realtime update:', error);
                if (active) setPageError('A live update arrived, but today’s entry could not be refreshed.');
              });
            }
          }, 120);
        },
      );

    setConnection('connecting');
    channel.subscribe((status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        setConnection('live');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setConnection('reconnecting');
      }
    });

    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      void client.removeChannel(channel);
    };
  }, [consent?.health_data, loadTodayEntry, patientId]);

  const changeField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    dirtyRef.current = true;
    setIsDirty(true);
    setHasRemoteChange(false);
    setSuccess(null);
    setPageError(null);
    setErrors((current) => ({ ...current, [key]: undefined }));
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    setSuccess(null);
    setPageError(null);
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (!hasCompleteValues(values)) return;
    if (!patientId) {
      setPageError('Sign in before saving a daily check-in.');
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      const { data, error } = await getSupabaseClient()
        .from('daily_logs')
        .upsert(
          {
            patient_id: patientId,
            log_date: today,
            sleep_hours: Number(values.sleepHours),
            medication_taken: values.medicationTaken,
            mobility: values.mobility,
            pain: values.pain,
            fatigue: values.fatigue,
            spasticity: values.spasticity,
            mood_focus: values.mood_focus,
            assistance: values.assistance,
          },
          { onConflict: 'patient_id,log_date' },
        )
        .select(FIELDS)
        .single();

      if (error) {
        setPageError(getErrorMessage(error, 'save'));
        return;
      }
      if (!data) {
        setPageError('Supabase accepted no check-in row. Reload today’s entry and try again.');
        return;
      }

      setValues(valuesFromRow(data));
      setHasEntry(true);
      setIsDirty(false);
      dirtyRef.current = false;
      setHasRemoteChange(false);
      setSuccess('Today’s check-in is saved. You can edit it again today.');
    } catch (error) {
      console.error('Unexpected daily check-in save failure:', error);
      setPageError('Could not save today’s check-in. Check your connection and try again.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  if (!consent?.health_data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-5 px-5 py-10">
        <section className="glass-card space-y-4 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-white">Health-data processing is off</h1>
          <p className="text-base text-slate-300">The existing database policies require health-data processing to be enabled before a check-in can be read or saved.</p>
          <Link className={buttonClass} to="/consent">Review privacy choices</Link>
        </section>
      </main>
    );
  }

  if (isLoading) {
    return <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-5"><p role="status" className="text-lg text-teal-100">Loading today’s check-in…</p></main>;
  }

  const connectionLabel = connection === 'live' ? 'Live' : connection === 'connecting' ? 'Connecting…' : 'Reconnecting…';

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-200">NeuroSync · Daily check-in</p>
          <h1 className="mt-2 text-3xl font-bold text-white">How are you today?</h1>
          <p className="mt-1 text-base text-slate-300">{today}{hasEntry ? ' · Saved for today; you can edit it.' : ' · No check-in saved yet.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-teal-300/30 bg-teal-950/40 px-4 text-base font-semibold text-teal-100" role="status" aria-live="polite">
            <span className={connection === 'live' ? 'pulse-dot' : 'h-2 w-2 rounded-full bg-amber-300'} aria-hidden="true" />
            {connectionLabel}
          </span>
          <Link className="btn-secondary min-h-11" to="/patient">Back to dashboard</Link>
        </div>
      </header>

      {pageError && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-base text-rose-100">{pageError}</p>}
      {success && <p role="status" className="rounded-xl border border-teal-300/30 bg-teal-950/30 p-4 text-base text-teal-100">{success}</p>}
      {hasRemoteChange && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-950/30 p-4 sm:flex-row sm:items-center">
          <p role="status" className="text-base text-amber-100">Today’s entry changed on another device. Reload it to avoid overwriting newer values.</p>
          <button type="button" className="btn-secondary min-h-11" onClick={() => void loadTodayEntry(true)}>Load latest entry</button>
        </div>
      )}

      <form className="space-y-5" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <section className="glass-card space-y-5 p-5 sm:p-7" aria-labelledby="daily-check-in-fields">
          <h2 id="daily-check-in-fields" className="text-xl font-bold text-white">Daily wellbeing</h2>

          <div className="space-y-2">
            <label htmlFor="sleep-hours" className="block text-base font-semibold text-slate-100">Sleep last night (hours)</label>
            <input
              id="sleep-hours"
              name="sleep_hours"
              type="number"
              min="0"
              max="24"
              step="0.1"
              inputMode="decimal"
              value={values.sleepHours}
              onChange={(event) => changeField('sleepHours', event.target.value)}
              aria-invalid={Boolean(errors.sleepHours)}
              aria-describedby={errors.sleepHours ? 'sleep-hours-error' : 'sleep-hours-hint'}
              className={inputClass}
              required
            />
            {errors.sleepHours
              ? <p id="sleep-hours-error" role="alert" className="text-sm text-rose-200">{errors.sleepHours}</p>
              : <p id="sleep-hours-hint" className="text-sm text-slate-400">Enter a value from 0 to 24.</p>}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-base font-semibold text-slate-100">Did you take your medication today?</legend>
            <div className="flex flex-wrap gap-3">
              {[
                { label: 'Yes', value: true },
                { label: 'No', value: false },
              ].map((option) => (
                <label key={option.label} className="inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-slate-950/40 px-4 text-base text-slate-100">
                  <input
                    type="radio"
                    name="medication-taken"
                    checked={values.medicationTaken === option.value}
                    onChange={() => changeField('medicationTaken', option.value)}
                    className="h-5 w-5 accent-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {errors.medicationTaken && <p role="alert" className="text-sm text-rose-200">{errors.medicationTaken}</p>}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            {METRICS.map((metric) => (
              <MetricSlider
                key={metric.key}
                id={`daily-${metric.key}`}
                label={metric.label}
                value={values[metric.key]}
                error={errors[metric.key]}
                onChange={(value) => changeField(metric.key, value)}
              />
            ))}
          </div>
          <p className="text-sm text-slate-400">The existing database stores mood and cognitive focus together as one `mood_focus` score.</p>

          <fieldset className="space-y-2">
            <legend className="text-base font-semibold text-slate-100">Caregiver assistance</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {ASSISTANCE_LEVELS.map((option) => (
                <label key={option.value} className="inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-slate-950/40 px-4 text-base text-slate-100">
                  <input
                    type="radio"
                    name="assistance"
                    value={option.value}
                    checked={values.assistance === option.value}
                    onChange={() => changeField('assistance', option.value)}
                    className="h-5 w-5 accent-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {errors.assistance && <p role="alert" className="text-sm text-rose-200">{errors.assistance}</p>}
          </fieldset>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button className={buttonClass} type="submit" disabled={isSaving || hasRemoteChange || (hasEntry && !isDirty)}>
            {isSaving ? 'Saving…' : hasEntry ? 'Save today’s changes' : 'Save today’s check-in'}
          </button>
          {hasEntry && !isDirty && <p className="text-sm text-slate-400">Change a value to enable saving today’s edit.</p>}
        </div>
      </form>
    </main>
  );
}
