import React, { useState } from 'react';

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  values: Array<number | null>;
  pointsOnly?: boolean;
}

interface LineSeriesChartProps {
  labels: string[];
  series: LineSeries[];
  height?: number;
  yMin?: number;
  yMax?: number;
  ySuffix?: string;
  targetLine?: { value: number; label: string; color?: string };
  emptyMessage?: string;
}

export const LineSeriesChart: React.FC<LineSeriesChartProps> = ({
  labels,
  series,
  height = 220,
  yMin = 0,
  yMax,
  ySuffix = '',
  targetLine,
  emptyMessage = 'Waiting for data...',
}) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const allValues = series.flatMap((s) => s.values.filter((v): v is number => v !== null && Number.isFinite(v)));
  if (labels.length === 0 || allValues.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const width = 640;
  const padLeft = 44;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const computedMax = Math.max(
    yMax ?? 0,
    ...allValues,
    targetLine ? targetLine.value : 0,
    yMin + 10,
  );
  const effectiveMax = yMax ?? Math.ceil(computedMax / 10) * 10;
  const range = Math.max(1, effectiveMax - yMin);

  const xForIndex = (idx: number) => {
    if (labels.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (labels.length - 1)) * plotW;
  };
  const yForValue = (val: number) => padTop + plotH - ((val - yMin) / range) * plotH;

  const yTicks = [yMin, yMin + range * 0.5, effectiveMax];

  return (
    <div className="space-y-2">
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label="Trend line chart"
        >
          {yTicks.map((tick) => {
            const y = yForValue(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#2A354D"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#B0BDCE"
                  fontSize="11"
                  className="font-mono"
                >
                  {Math.round(tick)}
                  {ySuffix}
                </text>
              </g>
            );
          })}

          {targetLine && (
            <g>
              <line
                x1={padLeft}
                y1={yForValue(targetLine.value)}
                x2={width - padRight}
                y2={yForValue(targetLine.value)}
                stroke={targetLine.color ?? '#FF6B6B'}
                strokeDasharray="6 4"
                strokeWidth={1.5}
              />
              <text
                x={width - padRight}
                y={yForValue(targetLine.value) - 5}
                textAnchor="end"
                fill={targetLine.color ?? '#FF6B6B'}
                fontSize="11"
                fontWeight="600"
              >
                {targetLine.label} ({Math.round(targetLine.value)}
                {ySuffix})
              </text>
            </g>
          )}

          {series.map((s) => {
            const coords = s.values
              .map((val, idx) => (val === null ? null : { idx, x: xForIndex(idx), y: yForValue(val), val }))
              .filter((p): p is { idx: number; x: number; y: number; val: number } => p !== null);

            const pathData =
              !s.pointsOnly && coords.length > 1
                ? coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
                : null;

            return (
              <g key={s.id}>
                {pathData && (
                  <path
                    d={pathData}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {coords.map((p) => (
                  <circle
                    key={`${s.id}_${p.idx}`}
                    cx={p.x}
                    cy={p.y}
                    r={hoverIndex === p.idx ? 6 : s.pointsOnly ? 5 : 4}
                    fill={s.pointsOnly ? '#121B2A' : s.color}
                    stroke={s.color}
                    strokeWidth={2}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIndex(p.idx)}
                    onMouseLeave={() => setHoverIndex(null)}
                  />
                ))}
              </g>
            );
          })}

          {labels.map((lbl, idx) => {
            const step = Math.max(1, Math.ceil(labels.length / 7));
            if (idx % step !== 0 && idx !== labels.length - 1) return null;
            return (
              <text
                key={`${lbl}_${idx}`}
                x={xForIndex(idx)}
                y={height - 8}
                textAnchor="middle"
                fill="#B0BDCE"
                fontSize="11"
                className="font-mono"
              >
                {lbl}
              </text>
            );
          })}

          {hoverIndex !== null && (
            <line
              x1={xForIndex(hoverIndex)}
              y1={padTop}
              x2={xForIndex(hoverIndex)}
              y2={padTop + plotH}
              stroke="#5DF2D6"
              strokeOpacity={0.35}
              strokeWidth={1}
            />
          )}
        </svg>

        {hoverIndex !== null && (
          <div className="mt-2 flex flex-wrap items-center gap-4 rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-1.5 text-xs text-[#E8EDF5]">
            <span className="font-mono text-[#B0BDCE]">{labels[hoverIndex]}</span>
            {series.map((s) => {
              const val = s.values[hoverIndex];
              if (val === null || val === undefined) return null;
              return (
                <span key={s.id} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}: {Math.round(val * 10) / 10}
                  {ySuffix}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-[#B0BDCE]">
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
};

export interface BarDatum {
  label: string;
  value: number;
  color: string;
}

interface BarSeriesChartProps {
  data: BarDatum[];
  height?: number;
  maxVal?: number;
  valueSuffix?: string;
  emptyMessage?: string;
}

export const BarSeriesChart: React.FC<BarSeriesChartProps> = ({
  data,
  height = 200,
  maxVal,
  valueSuffix = '',
  emptyMessage = 'No data yet.',
}) => {
  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-[#2A354D] bg-[#111827] text-sm text-[#B0BDCE]"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const width = 560;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const effectiveMax = maxVal ?? Math.max(5, ...data.map((d) => d.value));
  const barSlot = plotW / data.length;
  const barWidth = Math.min(48, barSlot * 0.56);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto overflow-visible select-none"
      role="img"
      aria-label="Bar chart"
    >
      {[0, effectiveMax * 0.5, effectiveMax].map((tick) => {
        const y = padTop + plotH - (tick / effectiveMax) * plotH;
        return (
          <g key={tick}>
            <line
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="#2A354D"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <text
              x={padLeft - 6}
              y={y + 4}
              textAnchor="end"
              fill="#B0BDCE"
              fontSize="11"
              className="font-mono"
            >
              {Math.round(tick)}
            </text>
          </g>
        );
      })}

      {data.map((item, idx) => {
        const clamped = Math.max(0, Math.min(effectiveMax, item.value));
        const barH = (clamped / effectiveMax) * plotH;
        const x = padLeft + idx * barSlot + (barSlot - barWidth) / 2;
        const y = padTop + plotH - barH;
        return (
          <g key={item.label}>
            <rect x={x} y={y} width={barWidth} height={barH} rx={5} fill={item.color} />
            <text
              x={x + barWidth / 2}
              y={y - 6}
              textAnchor="middle"
              fill="#E8EDF5"
              fontSize="11"
              fontWeight="600"
              className="font-mono"
            >
              {Math.round(item.value)}
              {valueSuffix}
            </text>
            <text
              x={x + barWidth / 2}
              y={height - 10}
              textAnchor="middle"
              fill="#B0BDCE"
              fontSize="11"
            >
              {item.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
