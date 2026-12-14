import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { exerciseDisplayName } from '../data/exerciseCatalog';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';

export const HealthHistoryPage: React.FC = () => {
  const { user } = useAuth();
  const realtimeStatus = usePatientRealtime(user?.id);
  const { logsQuery, sessionsQuery } = usePatientDashboardQueries(user?.id);

  const logsDesc = useMemo(() => logsQuery.data ?? [], [logsQuery.data]);
  const logsAsc = useMemo(() => [...logsDesc].reverse(), [logsDesc]);
  const chartData = useMemo(
    () =>
      logsAsc.map((l) => ({
        date: l.log_date.slice(5),
        mobility: l.mobility,
        mood: l.mood_focus,
        pain: l.pain,
        fatigue: l.fatigue,
        spasticity: l.spasticity,
      })),
    [logsAsc],
  );

  const sessions = sessionsQuery.data ?? [];

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link to="/rehab" className="ns-btn-secondary ns-touch-target px-3 py-2 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back to Rehab
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-[#E8EDF5]">Health History</h1>
            <p className="text-xs text-[#B0BDCE]">Last 30 daily check-ins and exercise sessions</p>
          </div>
        </div>

        <div className="ns-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#E8EDF5]">Daily Symptom Trends (1–10)</h2>
          {chartData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-xl border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]">
              Not enough data yet
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#2A354D" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#B0BDCE" tick={{ fontSize: 11, fill: '#B0BDCE' }} />
                  <YAxis
                    domain={[0, 10]}
                    allowDecimals={false}
                    stroke="#B0BDCE"
                    tick={{ fontSize: 11, fill: '#B0BDCE' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      border: '1px solid #2A354D',
                      borderRadius: '10px',
                      color: '#E8EDF5',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="mobility" name="Mobility" stroke="#00BFA5" strokeWidth={2} />
                  <Line type="monotone" dataKey="mood" name="Mood/Focus" stroke="#0D9CFF" strokeWidth={2} />
                  <Line type="monotone" dataKey="pain" name="Pain" stroke="#FF5252" strokeWidth={2} />
                  <Line type="monotone" dataKey="fatigue" name="Fatigue" stroke="#FFAB00" strokeWidth={2} />
                  <Line type="monotone" dataKey="spasticity" name="Spasticity" stroke="#7C4DFF" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="ns-card overflow-hidden">
          <div className="border-b border-[#2A354D] px-5 py-3.5">
            <h2 className="text-base font-semibold text-[#E8EDF5]">Daily Check-In Logs</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2A354D] bg-[#111827] text-xs uppercase text-[#B0BDCE]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Sleep</th>
                  <th className="px-4 py-3">Meds</th>
                  <th className="px-4 py-3">Mobility</th>
                  <th className="px-4 py-3">Pain</th>
                  <th className="px-4 py-3">Fatigue</th>
                  <th className="px-4 py-3">Spasticity</th>
                  <th className="px-4 py-3">Mood</th>
                  <th className="px-4 py-3">Assistance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A354D]">
                {logsDesc.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-sm text-[#B0BDCE]">
                      No daily logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logsDesc.map((log) => (
                    <tr key={log.id} className="hover:bg-[#222D45]/40">
                      <td className="px-4 py-3 font-mono text-xs">{log.log_date}</td>
                      <td className="px-4 py-3 font-mono">{log.sleep_hours}h</td>
                      <td className="px-4 py-3 text-xs">
                        <span className={log.medication_taken ? 'text-[#00E676]' : 'text-[#FFAB00]'}>
                          {log.medication_taken ? 'Taken' : 'Missed'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#00BFA5]">{log.mobility}</td>
                      <td className="px-4 py-3 font-mono text-[#FF5252]">{log.pain}</td>
                      <td className="px-4 py-3 font-mono text-[#FFAB00]">{log.fatigue}</td>
                      <td className="px-4 py-3 font-mono text-[#7C4DFF]">{log.spasticity}</td>
                      <td className="px-4 py-3 font-mono text-[#0D9CFF]">{log.mood_focus}</td>
                      <td className="px-4 py-3 capitalize text-xs text-[#B0BDCE]">
                        {log.assistance}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ns-card overflow-hidden">
          <div className="border-b border-[#2A354D] px-5 py-3.5">
            <h2 className="text-base font-semibold text-[#E8EDF5]">Exercise Session History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2A354D] bg-[#111827] text-xs uppercase text-[#B0BDCE]">
                <tr>
                  <th className="px-4 py-3">Completed</th>
                  <th className="px-4 py-3">Exercise</th>
                  <th className="px-4 py-3">Sets × Reps</th>
                  <th className="px-4 py-3">Pain</th>
                  <th className="px-4 py-3">Best ROM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A354D]">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#B0BDCE]">
                      No exercise sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  sessions.slice(0, 30).map((s) => (
                    <tr key={s.id} className="hover:bg-[#222D45]/40">
                      <td className="px-4 py-3 font-mono text-xs">
                        {new Date(s.completed_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-medium">{exerciseDisplayName(s.exercise_id)}</td>
                      <td className="px-4 py-3 font-mono">
                        {s.sets_completed ?? 1} × {s.reps}
                      </td>
                      <td className="px-4 py-3 font-mono">{s.pain_level}/10</td>
                      <td className="px-4 py-3 font-mono text-[#00BFA5]">
                        {s.best_rom_deg != null ? `${Math.round(s.best_rom_deg)}°` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
};
