import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface DomainBarDatum {
  name: string;
  score: number;
  fill: string;
}

export interface RecoveryHistoryDatum {
  label: string;
  score: number;
}

export interface ConsistencyDatum {
  day: string;
  sessions: number;
}

export interface RomChartDatum {
  label: string;
  cameraDeg: number | null;
  photoDeg: number | null;
}

const tooltipStyle = {
  backgroundColor: '#111827',
  border: '1px solid #2A354D',
  borderRadius: '10px',
  color: '#E8EDF5',
  fontSize: '12px',
};

export const DomainScoresBarChart: React.FC<{ data: DomainBarDatum[] }> = ({ data }) => {
  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]">
        Not enough data yet
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#2A354D" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" stroke="#B0BDCE" tick={{ fontSize: 11, fill: '#B0BDCE' }} />
          <YAxis
            domain={[0, 100]}
            allowDecimals={false}
            stroke="#B0BDCE"
            tick={{ fontSize: 11, fill: '#B0BDCE' }}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(val) => [`${Math.round(Number(val))}%`, 'Recovery']}
          />
          <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const RecoveryHistoryLineChart: React.FC<{ data: RecoveryHistoryDatum[] }> = ({ data }) => {
  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]">
        Not enough data yet
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#2A354D" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" stroke="#B0BDCE" tick={{ fontSize: 11, fill: '#B0BDCE' }} />
          <YAxis
            domain={[0, 100]}
            allowDecimals={false}
            stroke="#B0BDCE"
            tick={{ fontSize: 11, fill: '#B0BDCE' }}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(val) => [`${Math.round(Number(val))} / 100`, 'Recovery Index']}
          />
          <Line
            type="monotone"
            dataKey="score"
            stroke="#00BFA5"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#00BFA5', stroke: '#0A0E1A', strokeWidth: 2 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export const ConsistencyBarChart: React.FC<{ data: ConsistencyDatum[] }> = ({ data }) => {
  const hasAny = data.some((d) => d.sessions > 0);
  if (!hasAny) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]">
        Not enough data yet
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="#2A354D" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="day" stroke="#B0BDCE" tick={{ fontSize: 11, fill: '#B0BDCE' }} />
          <YAxis
            allowDecimals={false}
            stroke="#B0BDCE"
            tick={{ fontSize: 11, fill: '#B0BDCE' }}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(val) => [`${Math.round(Number(val))}`, 'Sessions']}
          />
          <Bar dataKey="sessions" fill="#00BFA5" radius={[6, 6, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const RomProgressChart: React.FC<{
  data: RomChartDatum[];
  targetAngle?: number;
}> = ({ data, targetAngle }) => {
  if (data.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center rounded-xl border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]">
        Not enough data yet
      </div>
    );
  }

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#2A354D" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" stroke="#B0BDCE" tick={{ fontSize: 11, fill: '#B0BDCE' }} />
          <YAxis
            domain={[0, 120]}
            allowDecimals={false}
            unit="°"
            stroke="#B0BDCE"
            tick={{ fontSize: 11, fill: '#B0BDCE' }}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(val, name) => [`${Math.round(Number(val))}°`, String(name)]}
          />
          <Legend wrapperStyle={{ fontSize: '12px', color: '#B0BDCE' }} />
          {targetAngle !== undefined && (
            <ReferenceLine
              y={targetAngle}
              stroke="#FF6B6B"
              strokeDasharray="6 4"
              label={{
                value: `Target ${Math.round(targetAngle)}°`,
                position: 'insideTopRight',
                fill: '#FF6B6B',
                fontSize: 11,
              }}
            />
          )}
          <Line
            type="monotone"
            dataKey="cameraDeg"
            name="Camera live"
            stroke="#5DF2D6"
            strokeWidth={2.5}
            connectNulls
            dot={{ r: 4, fill: '#5DF2D6' }}
          />
          <Scatter dataKey="photoDeg" name="Gallery photo" fill="#7C4DFF" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
