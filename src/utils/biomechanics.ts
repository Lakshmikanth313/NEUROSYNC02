export type MovementMetric = 'JOINT_ANGLE' | 'RELATIVE_KNEE_LIFT';

export interface PoseExerciseDefinition {
  exerciseId: string;
  displayName: string;
  movementMetric: MovementMetric;
  joint: 'shoulder_flexion' | 'knee_flexion';
  startAngle: number;
  targetAngle: number;
  lowerAngle: number;
  tolerance: number;
  holdMillis: number;
  minimumLandmarkConfidence: number;
}

export function getPoseExerciseDefinition(exerciseId: string): PoseExerciseDefinition | null {
  if (exerciseId === 'ex_shoulder_reach') {
    return {
      exerciseId,
      displayName: 'Shoulder flexion',
      movementMetric: 'JOINT_ANGLE',
      joint: 'shoulder_flexion',
      startAngle: 35,
      targetAngle: 80,
      lowerAngle: 35,
      tolerance: 8,
      holdMillis: 500,
      minimumLandmarkConfidence: 0.55,
    };
  }
  if (exerciseId === 'ex_seated_march') {
    return {
      exerciseId,
      displayName: 'Seated knee lift',
      movementMetric: 'RELATIVE_KNEE_LIFT',
      joint: 'knee_flexion',
      startAngle: 0,
      targetAngle: 12,
      lowerAngle: 5,
      tolerance: 2,
      holdMillis: 500,
      minimumLandmarkConfidence: 0.55,
    };
  }
  return null;
}

export function angleDegrees(
  firstX: number,
  firstY: number,
  vertexX: number,
  vertexY: number,
  thirdX: number,
  thirdY: number,
): number {
  const firstVectorX = firstX - vertexX;
  const firstVectorY = firstY - vertexY;
  const thirdVectorX = thirdX - vertexX;
  const thirdVectorY = thirdY - vertexY;
  const firstLength = Math.hypot(firstVectorX, firstVectorY);
  const thirdLength = Math.hypot(thirdVectorX, thirdVectorY);
  if (firstLength < 0.0001 || thirdLength < 0.0001) {
    return Number.NaN;
  }
  const cosine = Math.max(
    -1,
    Math.min(1, (firstVectorX * thirdVectorX + firstVectorY * thirdVectorY) / (firstLength * thirdLength)),
  );
  return (Math.acos(cosine) * 180) / Math.PI;
}

export function kneeGapPercentOfTorso(
  shoulderX: number,
  shoulderY: number,
  hipX: number,
  hipY: number,
  kneeY: number,
): number {
  const torsoLength = Math.hypot(shoulderX - hipX, shoulderY - hipY);
  if (torsoLength < 1) return Number.NaN;
  return ((kneeY - hipY) / torsoLength) * 100;
}

export function isTorsoLeaning(
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  thresholdDegrees = 25,
): boolean {
  if (
    !Number.isFinite(hipX) ||
    !Number.isFinite(hipY) ||
    !Number.isFinite(shoulderX) ||
    !Number.isFinite(shoulderY) ||
    thresholdDegrees < 0 ||
    thresholdDegrees >= 90
  ) {
    return false;
  }
  const horizontalOffset = Math.abs(shoulderX - hipX);
  const verticalOffset = Math.abs(shoulderY - hipY);
  if (verticalOffset < 1) return true;
  const leanDegrees = (Math.atan2(horizontalOffset, verticalOffset) * 180) / Math.PI;
  return leanDegrees > thresholdDegrees;
}

export class MovingAverageFilter {
  private readonly windowSize: number;
  private samples: number[] = [];

  constructor(windowSize = 5) {
    this.windowSize = Math.max(1, windowSize);
  }

  add(value: number): number {
    if (!Number.isFinite(value)) return value;
    this.samples.push(value);
    if (this.samples.length > this.windowSize) {
      this.samples.shift();
    }
    const sum = this.samples.reduce((acc, item) => acc + item, 0);
    return sum / this.samples.length;
  }

  reset(): void {
    this.samples = [];
  }
}

export class MotionSmoothnessTracker {
  private totalAbsoluteFilterError = 0;
  private sampleCount = 0;

  add(rawAngle: number, smoothedAngle: number): void {
    if (!Number.isFinite(rawAngle) || !Number.isFinite(smoothedAngle)) return;
    this.totalAbsoluteFilterError += Math.abs(rawAngle - smoothedAngle);
    this.sampleCount += 1;
  }

  score(): number | null {
    if (this.sampleCount === 0) return null;
    const meanFilterError = this.totalAbsoluteFilterError / this.sampleCount;
    return Math.max(0, Math.min(100, 100 - meanFilterError * 5));
  }

  reset(): void {
    this.totalAbsoluteFilterError = 0;
    this.sampleCount = 0;
  }
}

export type RepPhase = 'DOWN' | 'UP' | 'HOLD' | 'RETURN';

export interface RepRecord {
  peakRom: number;
  peakMovement: number;
  durationMillis: number;
}

export interface RepSnapshot {
  reps: number;
  phase: RepPhase;
  cue: string;
  progressPercent: number;
  completedRep: RepRecord | null;
}

export class RepCounter {
  private readonly startAngle: number;
  private readonly targetAngle: number;
  private readonly lowerAngle: number;
  private readonly tolerance: number;
  private readonly holdMillis: number;
  private records: RepRecord[] = [];
  private phase: RepPhase = 'DOWN';
  private movementStartedAt = 0;
  private holdStartedAt = 0;
  private peakRom = Number.NEGATIVE_INFINITY;
  private peakMovement = Number.NEGATIVE_INFINITY;
  private reps = 0;
  private cue = 'Ready when you are.';

  constructor(
    startAngle: number,
    targetAngle: number,
    lowerAngle: number,
    tolerance: number,
    holdMillis: number,
  ) {
    this.startAngle = startAngle;
    this.targetAngle = targetAngle;
    this.lowerAngle = lowerAngle;
    this.tolerance = tolerance;
    this.holdMillis = holdMillis;
  }

  update(movementValue: number, romValue: number, nowMillis: number): RepSnapshot {
    if (!Number.isFinite(movementValue) || !Number.isFinite(romValue)) {
      this.cancelCurrentCycle();
      return this.snapshot(movementValue, null);
    }

    let completed: RepRecord | null = null;
    switch (this.phase) {
      case 'DOWN':
        this.cue = 'Ready when you are.';
        if (movementValue > this.lowerAngle + this.tolerance) {
          this.phase = 'UP';
          this.movementStartedAt = nowMillis;
          this.peakRom = romValue;
          this.peakMovement = movementValue;
          this.cue = 'Raise a little higher.';
        }
        break;
      case 'UP':
        this.peakRom = Math.max(this.peakRom, romValue);
        this.peakMovement = Math.max(this.peakMovement, movementValue);
        if (movementValue >= this.targetAngle - this.tolerance) {
          this.phase = 'HOLD';
          this.holdStartedAt = nowMillis;
          this.cue = 'Hold steady.';
        } else if (movementValue <= this.lowerAngle + this.tolerance) {
          this.resetCycle();
          this.cue = 'Ready when you are.';
        }
        break;
      case 'HOLD':
        this.peakRom = Math.max(this.peakRom, romValue);
        this.peakMovement = Math.max(this.peakMovement, movementValue);
        if (movementValue < this.targetAngle - this.tolerance) {
          this.phase = 'UP';
          this.cue = 'Raise a little higher.';
        } else if (nowMillis - this.holdStartedAt >= this.holdMillis) {
          this.phase = 'RETURN';
          this.cue = 'Slow down and return to the start.';
        }
        break;
      case 'RETURN':
        this.peakRom = Math.max(this.peakRom, romValue);
        this.peakMovement = Math.max(this.peakMovement, movementValue);
        if (movementValue <= this.lowerAngle + this.tolerance) {
          const durationMillis = Math.max(0, nowMillis - this.movementStartedAt);
          completed = {
            peakRom: this.peakRom,
            peakMovement: this.peakMovement,
            durationMillis,
          };
          this.records.push(completed);
          this.reps += 1;
          this.resetCycle();
          this.cue =
            durationMillis < 900 ? 'Good rep. Slow down next time.' : 'Good rep.';
        }
        break;
    }

    return this.snapshot(movementValue, completed);
  }

  cancelCurrentCycle(): void {
    this.resetCycle();
    this.cue = 'Move into view, then start again.';
  }

  resetAll(): void {
    this.resetCycle();
    this.records = [];
    this.reps = 0;
    this.cue = 'Ready when you are.';
  }

  getReps(): number {
    return this.reps;
  }

  getRecords(): RepRecord[] {
    return [...this.records];
  }

  private resetCycle(): void {
    this.phase = 'DOWN';
    this.movementStartedAt = 0;
    this.holdStartedAt = 0;
    this.peakRom = Number.NEGATIVE_INFINITY;
    this.peakMovement = Number.NEGATIVE_INFINITY;
  }

  private snapshot(movementValue: number, completedRep: RepRecord | null): RepSnapshot {
    const range = this.targetAngle - this.startAngle;
    const progressPercent = Number.isFinite(movementValue) && range > 0
      ? Math.max(0, Math.min(100, Math.round(((movementValue - this.startAngle) / range) * 100)))
      : 0;
    return {
      reps: this.reps,
      phase: this.phase,
      cue: this.cue,
      progressPercent,
      completedRep,
    };
  }
}
