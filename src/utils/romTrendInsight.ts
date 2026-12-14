import type { RomMeasurementRow } from '../types/database';

export function buildRomTrendInsight(sessions: RomMeasurementRow[]): string {
  const tracked = sessions
    .filter(
      (measurement) =>
        measurement &&
        Number.isFinite(measurement.best_angle_deg) &&
        Boolean(measurement.measured_at) &&
        !Number.isNaN(Date.parse(measurement.measured_at)),
    )
    .sort((a, b) => Date.parse(a.measured_at) - Date.parse(b.measured_at));

  if (tracked.length < 2) {
    return 'Not enough data yet';
  }

  const first = tracked[0];
  const latest = tracked[tracked.length - 1];
  const firstRom = Math.round(first.best_angle_deg);
  const latestRom = Math.round(latest.best_angle_deg);

  let change: string;
  if (latestRom > firstRom) {
    change = `improved from ${firstRom}° to ${latestRom}° (+${latestRom - firstRom}° since the first measurement)`;
  } else if (latestRom < firstRom) {
    change = `decreased from ${firstRom}° to ${latestRom}° (${latestRom - firstRom}° since the first measurement)`;
  } else {
    change = `remained at ${latestRom}° since the first measurement`;
  }

  const elapsedMs = Math.max(0, Date.parse(latest.measured_at) - Date.parse(first.measured_at));
  const elapsedDays = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
  const elapsedWeeks = Math.floor(elapsedDays / 7);
  const period =
    elapsedWeeks > 0
      ? `over ${elapsedWeeks} ${elapsedWeeks === 1 ? 'week' : 'weeks'}`
      : 'since the first tracked session';

  return `Range of Motion ${change} ${period}.`;
}
