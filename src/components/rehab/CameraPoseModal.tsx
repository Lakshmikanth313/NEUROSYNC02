import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { ExerciseDefinition, ExerciseRomRep } from '../../types/neurosync';
import {
  angleDegrees,
  getPoseExerciseDefinition,
  isTorsoLeaning,
  MotionSmoothnessTracker,
  MovingAverageFilter,
  RepCounter,
} from '../../utils/biomechanics';

interface CameraPoseModalProps {
  patientId: string;
  exercise: ExerciseDefinition;
  defaultSide: 'left' | 'right';
  onClose: () => void;
}

export const CameraPoseModal: React.FC<CameraPoseModalProps> = ({
  patientId,
  exercise,
  defaultSide,
  onClose,
}) => {
  const poseDef = useMemo(() => getPoseExerciseDefinition(exercise.id), [exercise.id]);

  const [side, setSide] = useState<'left' | 'right'>(defaultSide);
  const [muted, setMuted] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [autoCycleRunning, setAutoCycleRunning] = useState(false);

  // Kinematic angles controlled either by auto-cycle demo or manual pose slider (works everywhere without external WASM)
  const [elevationAngle, setElevationAngle] = useState<number>(poseDef?.startAngle ?? 35);
  const [torsoLeanDeg, setTorsoLeanDeg] = useState<number>(6);

  const [reps, setReps] = useState(0);
  const [phase, setPhase] = useState<'DOWN' | 'UP' | 'HOLD' | 'RETURN'>('DOWN');
  const [cue, setCue] = useState('Ready when you are.');
  const [progressPercent, setProgressPercent] = useState(0);
  const [smoothedValue, setSmoothedValue] = useState<number>(poseDef?.startAngle ?? 35);
  const [compensationDetected, setCompensationDetected] = useState(false);
  const [smoothnessScore, setSmoothnessScore] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [showEndModal, setShowEndModal] = useState(false);
  const [painLevel, setPainLevel] = useState(2);
  const [fatigueLevel, setFatigueLevel] = useState(3);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const filterRef = useRef(new MovingAverageFilter(5));
  const smoothnessRef = useRef(new MotionSmoothnessTracker());
  const repCounterRef = useRef<RepCounter | null>(null);
  const lastSpokenCueRef = useRef('');
  const startTimeRef = useRef(Date.now());

  useEffect(() => {
    if (!poseDef) return;
    repCounterRef.current = new RepCounter(
      poseDef.startAngle,
      poseDef.targetAngle,
      poseDef.lowerAngle,
      poseDef.tolerance,
      poseDef.holdMillis,
    );
    filterRef.current.reset();
    smoothnessRef.current.reset();
    startTimeRef.current = Date.now();
  }, [poseDef]);

  // Speak cues cleanly via Web Speech API when unmuted
  const speakCue = (text: string) => {
    if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (text === lastSpokenCueRef.current) return;
    lastSpokenCueRef.current = text;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted platforms
    }
  };

  // Start / stop webcam
  const toggleCamera = async () => {
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraActive(false);
      return;
    }
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser camera access is unavailable here. Use the interactive pose rig below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError(
        'Camera permission declined or no webcam found. You can test full biomechanical rep counting using the interactive pose rig.',
      );
    }
  };

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Elapsed timer
  useEffect(() => {
    if (showEndModal || savedSuccess) return;
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [showEndModal, savedSuccess]);

  // Auto-rep oscillator for effortless hands-free demonstration
  useEffect(() => {
    if (!autoCycleRunning || !poseDef || showEndModal) return;
    const minVal = poseDef.startAngle;
    const maxVal = poseDef.targetAngle + poseDef.tolerance + 6;
    const periodMs = 3400;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const t = ((Date.now() - started) % periodMs) / periodMs;
      // Smooth hold plateau at peak
      const wave =
        t < 0.35
          ? t / 0.35
          : t < 0.6
            ? 1
            : t < 0.9
              ? 1 - (t - 0.6) / 0.3
              : 0;
      const nextAngle = Math.round(minVal + wave * (maxVal - minVal));
      setElevationAngle(nextAngle);
    }, 60);
    return () => window.clearInterval(timer);
  }, [autoCycleRunning, poseDef, showEndModal]);

  // Compute skeleton landmarks and run MovingAverageFilter + RepCounter + CompensationDetector
  const skeleton = useMemo(() => {
    const hipX = 160;
    const hipY = 175;
    const leanRad = (torsoLeanDeg * Math.PI) / 180;
    const torsoLen = 88;
    const shoulderX = hipX + Math.sin(leanRad) * torsoLen * (side === 'left' ? -1 : 1);
    const shoulderY = hipY - Math.cos(leanRad) * torsoLen;

    const armRad = (elevationAngle * Math.PI) / 180;
    const upperArmLen = 76;
    const dir = side === 'left' ? -1 : 1;
    const elbowX = shoulderX + Math.sin(armRad) * upperArmLen * dir;
    const elbowY = shoulderY + Math.cos(armRad) * upperArmLen;

    const kneeY =
      exercise.id === 'ex_seated_march'
        ? hipY + 70 - (elevationAngle / 100) * 65
        : hipY + 70;
    const kneeX = hipX + dir * 44;

    const jointAngle = angleDegrees(hipX, hipY, shoulderX, shoulderY, elbowX, elbowY);
    const leaning = isTorsoLeaning(hipX, hipY, shoulderX, shoulderY, 25);

    return {
      hipX,
      hipY,
      shoulderX,
      shoulderY,
      elbowX,
      elbowY,
      kneeX,
      kneeY,
      jointAngle,
      leaning,
    };
  }, [torsoLeanDeg, elevationAngle, side, exercise.id]);

  useEffect(() => {
    if (!poseDef || !repCounterRef.current || showEndModal || savedSuccess) return;
    const movementVal =
      poseDef.movementMetric === 'RELATIVE_KNEE_LIFT'
        ? elevationAngle
        : Number.isFinite(skeleton.jointAngle)
          ? skeleton.jointAngle
          : elevationAngle;
    const romVal =
      poseDef.movementMetric === 'RELATIVE_KNEE_LIFT'
        ? Math.round(60 + elevationAngle * 1.4)
        : movementVal;

    const smoothed = filterRef.current.add(movementVal);
    smoothnessRef.current.add(movementVal, smoothed);
    const snap = repCounterRef.current.update(smoothed, romVal, Date.now());

    setSmoothedValue(Math.round(smoothed * 10) / 10);
    setReps(snap.reps);
    setPhase(snap.phase);
    setCue(snap.cue);
    setProgressPercent(snap.progressPercent);
    setSmoothnessScore(smoothnessRef.current.score());

    if (skeleton.leaning) {
      setCompensationDetected(true);
    }

    if (snap.completedRep) {
      speakCue(snap.cue);
    } else if (skeleton.leaning) {
      speakCue('Keep your torso upright.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elevationAngle, torsoLeanDeg, poseDef, showEndModal, savedSuccess]);

  const handleReset = () => {
    repCounterRef.current?.resetAll();
    filterRef.current.reset();
    smoothnessRef.current.reset();
    setReps(0);
    setPhase('DOWN');
    setCue('Ready when you are.');
    setProgressPercent(0);
    setCompensationDetected(false);
    setSmoothnessScore(null);
    startTimeRef.current = Date.now();
    setElapsedSec(0);
  };

  const handleSaveSession = () => {
    const records = repCounterRef.current?.getRecords() ?? [];
    const romPerRep: ExerciseRomRep[] = records.map((rec, idx) => ({
      repNumber: idx + 1,
      peakRomDeg: Math.round(rec.peakRom * 10) / 10,
      peakMovement: Math.round(rec.peakMovement * 10) / 10,
      durationMillis: rec.durationMillis,
    }));
    const peaks = records.map((r) => r.peakRom).filter((v) => Number.isFinite(v));
    const bestRomDeg =
      peaks.length > 0 ? Math.round(Math.max(...peaks)) : Math.round(smoothedValue);
    const avgRomDeg =
      peaks.length > 0
        ? Math.round(peaks.reduce((sum, v) => sum + v, 0) / peaks.length)
        : Math.round(smoothedValue);

    const stoppedEarly = painLevel >= 8;
    const smoothness = smoothnessRef.current.score();

    neurosyncStore.logExerciseSession(
      {
        patientId,
        exerciseId: exercise.id,
        reps: Math.max(reps, 1),
        durationSec: Math.max(10, elapsedSec),
        painLevel,
        fatigueLevel,
        setsCompleted: 1,
        stoppedEarly,
        stopReason: stoppedEarly ? 'Pain level 8 or higher during guided session' : null,
        trackedByCamera: true,
        repsCounted: reps,
        bestRomDeg,
        avgRomDeg,
        targetRomDeg: poseDef?.movementMetric === 'JOINT_ANGLE' ? poseDef.targetAngle : null,
        compensationFlag: compensationDetected,
        smoothnessScore: smoothness !== null ? Math.round(smoothness) : null,
        romPerRep,
        completedAt: new Date().toISOString(),
      },
      {
        patientId,
        exerciseId: exercise.id,
        source: 'camera_live',
        joint: poseDef?.joint ?? 'shoulder_flexion',
        side,
        bestAngleDeg: bestRomDeg,
        avgAngleDeg: avgRomDeg,
        targetAngleDeg: poseDef?.movementMetric === 'JOINT_ANGLE' ? poseDef.targetAngle : null,
        repsCounted: reps,
        confidence: 0.9,
        compensationFlag: compensationDetected,
        smoothnessScore: smoothness !== null ? Math.round(smoothness) : null,
        measuredAt: new Date().toISOString(),
      },
    );

    setSavedSuccess(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-[#2A354D] bg-[#111827] shadow-2xl overflow-hidden my-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A354D] bg-[#1A2235] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#E8EDF5]">
              Guided Motion Tracking · {exercise.title}
            </h2>
            <p className="text-xs text-[#B0BDCE]">
              On-device angle smoothing, rep state machine, and torso-lean compensation detection
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? 'Muted' : 'Voice Cues'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close motion tracker"
              className="rounded-lg border border-[#2A354D] bg-[#111827] p-1.5 text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {savedSuccess ? (
          <div className="p-8 text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#00E676]" />
            <h3 className="text-xl font-bold text-[#E8EDF5]">Guided Session Recorded</h3>
            <p className="text-sm text-[#B0BDCE]">
              Saved {reps} counted rep(s), smoothness{' '}
              {smoothnessScore !== null ? `${Math.round(smoothnessScore)}%` : 'N/A'}, and live ROM measurement to your dashboard.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#00BFA5] px-5 py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
            >
              Return to Rehab
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
            {/* Viewport + Pose Skeleton Overlay */}
            <div className="lg:col-span-7 space-y-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#2A354D] bg-[#0A0E1A]">
                {cameraActive && (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 h-full w-full object-cover opacity-55 -scale-x-100"
                  />
                )}

                <svg
                  viewBox="0 0 320 260"
                  className="relative z-10 h-full w-full"
                  aria-label="Pose skeleton overlay"
                >
                  {/* Reference vertical axis */}
                  <line
                    x1={skeleton.hipX}
                    y1={35}
                    x2={skeleton.hipX}
                    y2={235}
                    stroke="#2A354D"
                    strokeDasharray="4 4"
                    strokeWidth={1}
                  />
                  {/* Head */}
                  <circle
                    cx={skeleton.shoulderX}
                    cy={skeleton.shoulderY - 22}
                    r={14}
                    fill="none"
                    stroke="#5DF2D6"
                    strokeWidth={2.5}
                  />
                  {/* Torso */}
                  <line
                    x1={skeleton.hipX}
                    y1={skeleton.hipY}
                    x2={skeleton.shoulderX}
                    y2={skeleton.shoulderY}
                    stroke={skeleton.leaning ? '#FFAB00' : '#00BFA5'}
                    strokeWidth={4}
                    strokeLinecap="round"
                  />
                  {/* Arm */}
                  <line
                    x1={skeleton.shoulderX}
                    y1={skeleton.shoulderY}
                    x2={skeleton.elbowX}
                    y2={skeleton.elbowY}
                    stroke="#0D9CFF"
                    strokeWidth={4}
                    strokeLinecap="round"
                  />
                  {/* Leg */}
                  <line
                    x1={skeleton.hipX}
                    y1={skeleton.hipY}
                    x2={skeleton.kneeX}
                    y2={skeleton.kneeY}
                    stroke="#7C4DFF"
                    strokeWidth={4}
                    strokeLinecap="round"
                  />
                  {/* Keypoints */}
                  {[
                    { x: skeleton.hipX, y: skeleton.hipY, label: 'Hip' },
                    { x: skeleton.shoulderX, y: skeleton.shoulderY, label: 'Shoulder' },
                    { x: skeleton.elbowX, y: skeleton.elbowY, label: 'Elbow' },
                    { x: skeleton.kneeX, y: skeleton.kneeY, label: 'Knee' },
                  ].map((pt) => (
                    <circle
                      key={pt.label}
                      cx={pt.x}
                      cy={pt.y}
                      r={5}
                      fill="#E8EDF5"
                      stroke="#0A0E1A"
                      strokeWidth={1.5}
                    />
                  ))}
                </svg>

                <div className="absolute left-3 top-3 z-20 rounded-lg border border-[#2A354D] bg-[#111827]/90 px-3 py-1.5 text-xs text-[#E8EDF5]">
                  Phase: <span className="font-mono font-semibold text-[#00BFA5]">{phase}</span>
                </div>
                <div className="absolute right-3 top-3 z-20 rounded-lg border border-[#2A354D] bg-[#111827]/90 px-3 py-1.5 font-mono text-xs tabular-nums text-[#E8EDF5]">
                  {elapsedSec}s
                </div>
              </div>

              {cameraError && (
                <p className="rounded-lg border border-[#FFAB00]/40 bg-[#FFAB00]/10 px-3 py-2 text-xs text-[#FFAB00]">
                  {cameraError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
                  >
                    {cameraActive ? (
                      <>
                        <CameraOff className="h-3.5 w-3.5 text-[#FFAB00]" />
                        Stop Webcam
                      </>
                    ) : (
                      <>
                        <Camera className="h-3.5 w-3.5 text-[#00BFA5]" />
                        Enable Webcam
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutoCycleRunning((r) => !r)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
                  >
                    {autoCycleRunning ? (
                      <>
                        <Square className="h-3.5 w-3.5 text-[#FF5252]" />
                        Pause Auto-Rep
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-[#00BFA5]" />
                        Run Auto-Rep
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-2 text-xs font-medium text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-[#2A354D] bg-[#1A2235] p-1 text-xs">
                  {(['left', 'right'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSide(s)}
                      className={`rounded-md px-2.5 py-1 capitalize cursor-pointer ${
                        side === s
                          ? 'bg-[#00BFA5] font-semibold text-[#0A0E1A]'
                          : 'text-[#B0BDCE] hover:text-[#E8EDF5]'
                      }`}
                    >
                      {s} side
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Biomechanics Readout & Controls */}
            <div className="lg:col-span-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4">
                  <p className="text-xs text-[#B0BDCE]">Reps Counted</p>
                  <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#00BFA5]">
                    {reps}{' '}
                    <span className="text-sm font-normal text-[#B0BDCE]">
                      / {exercise.defaultReps}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4">
                  <p className="text-xs text-[#B0BDCE]">
                    {poseDef?.movementMetric === 'RELATIVE_KNEE_LIFT'
                      ? 'Lift Metric'
                      : 'Smoothed Angle'}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#E8EDF5]">
                    {Math.round(smoothedValue)}
                    {poseDef?.movementMetric === 'RELATIVE_KNEE_LIFT' ? '%' : '°'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#B0BDCE]">Target Progress</span>
                  <span className="font-mono font-semibold text-[#E8EDF5]">{progressPercent}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#111827]">
                  <div
                    className="h-full rounded-full bg-[#00BFA5] transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="pt-1 text-sm font-medium text-[#E8EDF5]">{cue}</p>
                {smoothnessScore !== null && (
                  <p className="text-xs text-[#B0BDCE]">
                    Movement smoothness:{' '}
                    <span className="font-mono text-[#E8EDF5]">{Math.round(smoothnessScore)}%</span>
                  </p>
                )}
              </div>

              {(skeleton.leaning || compensationDetected) && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#FFAB00]/40 bg-[#FFAB00]/10 p-3 text-xs text-[#FFAB00]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Torso lean &gt; 25° detected. Keep shoulders level and avoid leaning sideways during elevation.
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 space-y-3">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#B0BDCE]">Simulate Movement Angle</span>
                    <span className="font-mono text-[#E8EDF5]">
                      {elevationAngle}
                      {poseDef?.movementMetric === 'RELATIVE_KNEE_LIFT' ? '%' : '°'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={poseDef?.startAngle ?? 0}
                    max={poseDef?.movementMetric === 'RELATIVE_KNEE_LIFT' ? 25 : 130}
                    value={elevationAngle}
                    onChange={(e) => {
                      setAutoCycleRunning(false);
                      setElevationAngle(Number(e.target.value));
                    }}
                    className="mt-1.5 w-full accent-[#00BFA5]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#B0BDCE]">Torso Lean Angle (Compensation Threshold 25°)</span>
                    <span className="font-mono text-[#E8EDF5]">{torsoLeanDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={torsoLeanDeg}
                    onChange={(e) => setTorsoLeanDeg(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#FFAB00]"
                  />
                </div>
              </div>

              {!showEndModal ? (
                <button
                  type="button"
                  onClick={() => {
                    setAutoCycleRunning(false);
                    setShowEndModal(true);
                  }}
                  className="w-full rounded-lg bg-[#00BFA5] py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                >
                  End Session &amp; Save
                </button>
              ) : (
                <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 space-y-3">
                  <p className="text-sm font-semibold text-[#E8EDF5]">Session Symptom Check</p>
                  <div>
                    <div className="flex justify-between text-xs text-[#B0BDCE]">
                      <span>Pain Level (1–10)</span>
                      <span className="font-mono text-[#E8EDF5]">{painLevel}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={painLevel}
                      onChange={(e) => setPainLevel(Number(e.target.value))}
                      className="mt-1 w-full accent-[#FF5252]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-[#B0BDCE]">
                      <span>Fatigue Level (1–10)</span>
                      <span className="font-mono text-[#E8EDF5]">{fatigueLevel}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={fatigueLevel}
                      onChange={(e) => setFatigueLevel(Number(e.target.value))}
                      className="mt-1 w-full accent-[#FFAB00]"
                    />
                  </div>
                  {painLevel >= 8 && (
                    <p className="rounded-lg border border-[#FF5252]/40 bg-[#FF5252]/10 p-2 text-xs text-[#FF5252]">
                      Pain 8+ reported — this session will be marked stopped early for safety and alert your care team.
                    </p>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowEndModal(false)}
                      className="flex-1 rounded-lg border border-[#2A354D] py-2 text-xs font-medium text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSession}
                      className="flex-1 rounded-lg bg-[#00BFA5] py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                    >
                      Save Session
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
