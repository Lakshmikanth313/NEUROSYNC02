import type { RomMeasurement } from '../types/neurosync';

export function buildRomTrendInsight(sessions: RomMeasurement[]): string {
  const tracked = sessions
    .filter(
      (measurement) =>
        measurement &&
        Number.isFinite(measurement.bestAngleDeg) &&
        Boolean(measurement.measuredAt) &&
        !Number.isNaN(Date.parse(measurement.measuredAt)),
    )
    .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt));

  if (tracked.length < 2) {
    return 'Not enough data yet';
  }

  const first = tracked[0];
  const latest = tracked[tracked.length - 1];
  const firstRom = Math.round(first.bestAngleDeg);
  const latestRom = Math.round(latest.bestAngleDeg);

  let change: string;
  if (latestRom > firstRom) {
    change = `improved from ${firstRom}° to ${latestRom}° (+${latestRom - firstRom}° since the first measurement)`;
  } else if (latestRom < firstRom) {
    change = `decreased from ${firstRom}° to ${latestRom}° (${latestRom - firstRom}° since the first measurement)`;
  } else {
    change = `remained at ${latestRom}° since the first measurement`;
  }

  const elapsedMs = Math.max(0, Date.parse(latest.measuredAt) - Date.parse(first.measuredAt));
  const elapsedDays = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
  const elapsedWeeks = Math.floor(elapsedDays / 7);
  const period =
    elapsedWeeks > 0
      ? `over ${elapsedWeeks} ${elapsedWeeks === 1 ? 'week' : 'weeks'}`
      : 'since the first tracked session';

  return `Range of Motion ${change} ${period}.`;
}
