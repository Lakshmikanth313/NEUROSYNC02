import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface ScorePoint {
  label: string;
  score: number;
}

export interface SessionPoint {
  day: string;
  sessions: number;
}

export interface RomPoint {
  exercise: string;
  angle: number;
  measurements: number;
}

function ChartPanel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card min-w-0 p-5 sm:p-6">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      {children}
    </section>
  );
}

function EmptyChart({ message }: { message: string }) {
  return <p className="mt-4 rounded-xl bg-slate-950/40 p-5 text-base text-slate-300">{message}</p>;
}

export function PatientDashboardCharts({
  domains,
  recovery,
  sessions,
  rom,
  romError,
}: {
  domains: ScorePoint[];
  recovery: ScorePoint[];
  sessions: SessionPoint[];
  rom: RomPoint[];
  romError: string | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartPanel title="Recovery domains">
        {domains.length === 0 ? (
          <EmptyChart message="Domain scores will appear when the Recovery Index has enough approved data." />
        ) : (
          <div className="mt-4 h-72 w-full" role="img" aria-label="Recovery scores by domain">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={domains} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 12 }} interval={0} />
                <YAxis domain={[0, 100]} tick={{ fill: '#cbd5e1', fontSize: 12 }} tickFormatter={(value) => String(Math.round(Number(value)))} />
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                  formatter={(value) => `${Math.round(Number(value))} / 100`}
                />
                <Bar dataKey="score" name="Score" fill="#00BFA5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartPanel>

      <ChartPanel title="Recovery Index over time">
        {recovery.length === 0 ? (
          <EmptyChart message="Recovery history will appear when the database has saved index snapshots." />
        ) : (
          <div className="mt-4 h-72 w-full" role="img" aria-label="Recovery Index history">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={recovery} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#cbd5e1', fontSize: 12 }} tickFormatter={(value) => String(Math.round(Number(value)))} />
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                  formatter={(value) => `${Math.round(Number(value))} / 100`}
                />
                <Line type="monotone" dataKey="score" name="Recovery Index" stroke="#5DF2D6" strokeWidth={3} dot={{ r: 4, fill: '#00BFA5' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartPanel>

      <ChartPanel title="Rehabilitation sessions · last 7 days">
        {sessions.length === 0 ? (
          <EmptyChart message="Session consistency will appear after your first saved rehabilitation session." />
        ) : (
          <div className="mt-4 h-72 w-full" role="img" aria-label="Rehabilitation sessions during the last seven days">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sessions} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#cbd5e1', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#cbd5e1', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                  formatter={(value) => `${Math.round(Number(value))} sessions`}
                />
                <Bar dataKey="sessions" name="Sessions" fill="#0D9CFF" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartPanel>

      <ChartPanel title="Range of motion by exercise">
        {romError ? (
          <p role="alert" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-950/30 p-4 text-base text-amber-100">{romError}</p>
        ) : rom.length === 0 ? (
          <EmptyChart message="ROM measurements will appear here after they are saved from a supported exercise." />
        ) : (
          <div className="mt-4 h-72 w-full" role="img" aria-label="Average recorded range of motion by exercise">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rom} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="exercise" tick={{ fill: '#cbd5e1', fontSize: 11 }} interval={0} />
                <YAxis tick={{ fill: '#cbd5e1', fontSize: 12 }} tickFormatter={(value) => `${Math.round(Number(value))}°`} />
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                  formatter={(value, _name, item) => [
                    `${Math.round(Number(value))}°`,
                    `${item.payload.measurements} measurement${item.payload.measurements === 1 ? '' : 's'}`,
                  ]}
                />
                <Bar dataKey="angle" name="Average angle" fill="#7C4DFF" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartPanel>
    </div>
  );
}
