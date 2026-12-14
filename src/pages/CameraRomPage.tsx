import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DrawingUtils, FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImageUp,
  RotateCcw,
  Save,
  ShieldCheck,
  Video,
  VideoOff,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { POSE_EXERCISES } from '../data/exerciseCatalog';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';
import {
  assertRpcSuccess,
  formatHumanError,
  isMissingRpcFunctionError,
  refreshRecoveryIndex,
  requireSupabase,
} from '../lib/supabase';
import {
  angleDegrees,
  getPoseExerciseDefinition,
  isTorsoLeaning,
  kneeGapPercentOfTorso,
  MotionSmoothnessTracker,
  MovingAverageFilter,
  RepCounter,
  type RepPhase,
} from '../utils/biomechanics';

const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

type RomMode = 'camera' | 'photo';
type BodySide = 'left' | 'right';

interface LiveMetrics {
  currentAngleDeg: number | null;
  bestAngleDeg: number | null;
  avgAngleDeg: number | null;
  reps: number;
  phase: RepPhase;
  cue: string;
  progressPercent: number;
  compensationDetected: boolean;
  compensationCount: number;
  smoothnessScore: number | null;
  confidence: number | null;
  durationSec: number;
}

const INITIAL_METRICS: LiveMetrics = {
  currentAngleDeg: null,
  bestAngleDeg: null,
  avgAngleDeg: null,
  reps: 0,
  phase: 'DOWN',
  cue: 'Start your camera to begin tracking.',
  progressPercent: 0,
  compensationDetected: false,
  compensationCount: 0,
  smoothnessScore: null,
  confidence: null,
  durationSec: 0,
};

function getSideIndices(side: BodySide) {
  return side === 'left'
    ? { shoulder: 11, elbow: 13, hip: 23, knee: 25, ankle: 27 }
    : { shoulder: 12, elbow: 14, hip: 24, knee: 26, ankle: 28 };
}

export const CameraRomPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const realtimeStatus = usePatientRealtime(user?.id);
  const { patientProfileQuery } = usePatientDashboardQueries(user?.id);

  const initialExercise = useMemo(() => {
    const param = searchParams.get('exercise');
    return POSE_EXERCISES.some((e) => e.id === param) ? param! : 'ex_shoulder_reach';
  }, [searchParams]);

  const [mode, setMode] = useState<RomMode>('camera');
  const [exerciseId, setExerciseId] = useState<string>(initialExercise);
  const [side, setSide] = useState<BodySide>('right');
  const [sideInitialized, setSideInitialized] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [painLevel, setPainLevel] = useState(1);
  const [fatigueLevel, setFatigueLevel] = useState(2);
  const [metrics, setMetrics] = useState<LiveMetrics>(INITIAL_METRICS);

  // Photo state
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoAnalyzing, setPhotoAnalyzing] = useState(false);
  const [photoAngleDeg, setPhotoAngleDeg] = useState<number | null>(null);
  const [photoConfidence, setPhotoConfidence] = useState<number | null>(null);
  const [photoCompensation, setPhotoCompensation] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const videoLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const imageLandmarkerRef = useRef<PoseLandmarker | null>(null);

  // Biomechanics trackers
  const angleFilterRef = useRef(new MovingAverageFilter(5));
  const moveFilterRef = useRef(new MovingAverageFilter(5));
  const smoothnessRef = useRef(new MotionSmoothnessTracker());
  const repCounterRef = useRef<RepCounter | null>(null);
  const sessionStartMsRef = useRef<number | null>(null);
  const angleSamplesRef = useRef<number[]>([]);
  const bestAngleRef = useRef<number | null>(null);
  const compFramesRef = useRef(0);
  const lastRepCompsRef = useRef(0);
  const seatedBaselineGapRef = useRef<number | null>(null);

  const exerciseDef = useMemo(
    () => getPoseExerciseDefinition(exerciseId) ?? getPoseExerciseDefinition('ex_shoulder_reach')!,
    [exerciseId],
  );

  useEffect(() => {
    const affected = patientProfileQuery.data?.affected_side;
    if (!sideInitialized && (affected === 'left' || affected === 'right')) {
      setSide(affected);
      setSideInitialized(true);
    }
  }, [patientProfileQuery.data?.affected_side, sideInitialized]);

  const resetTrackingSession = useCallback(() => {
    angleFilterRef.current.reset();
    moveFilterRef.current.reset();
    smoothnessRef.current.reset();
    repCounterRef.current = new RepCounter(
      exerciseDef.startAngle,
      exerciseDef.targetAngle,
      exerciseDef.lowerAngle,
      exerciseDef.tolerance,
      exerciseDef.holdMillis,
    );
    sessionStartMsRef.current = null;
    angleSamplesRef.current = [];
    bestAngleRef.current = null;
    compFramesRef.current = 0;
    lastRepCompsRef.current = 0;
    seatedBaselineGapRef.current = null;
    setMetrics(INITIAL_METRICS);
  }, [exerciseDef]);

  useEffect(() => {
    resetTrackingSession();
  }, [exerciseId, side, resetTrackingSession]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      videoLandmarkerRef.current?.close();
      imageLandmarkerRef.current?.close();
      videoLandmarkerRef.current = null;
      imageLandmarkerRef.current = null;
    };
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const getVideoLandmarker = async (): Promise<PoseLandmarker> => {
    if (videoLandmarkerRef.current) return videoLandmarkerRef.current;
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    const landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
    videoLandmarkerRef.current = landmarker;
    return landmarker;
  };

  const getImageLandmarker = async (): Promise<PoseLandmarker> => {
    if (imageLandmarkerRef.current) return imageLandmarkerRef.current;
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    const landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'GPU' },
      runningMode: 'IMAGE',
      numPoses: 1,
    });
    imageLandmarkerRef.current = landmarker;
    return landmarker;
  };

  const startCamera = async () => {
    setCameraError(null);
    setSaveNotice(null);
    setSaveError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Webcam access is not supported in this browser. Switch to Photo Upload mode below.',
      );
      return;
    }

    setModelLoading(true);
    try {
      const [landmarker, stream] = await Promise.all([
        getVideoLandmarker(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
      ]);

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Video preview unavailable.');
      video.srcObject = stream;
      await video.play();

      resetTrackingSession();
      sessionStartMsRef.current = performance.now();
      setCameraActive(true);
      setModelLoading(false);

      let lastVideoTime = -1;
      const idx = getSideIndices(side);

      const renderLoop = () => {
        if (!streamRef.current || !videoRef.current || !videoCanvasRef.current) return;
        const vid = videoRef.current;
        const canvas = videoCanvasRef.current;

        if (vid.readyState >= 2 && vid.currentTime !== lastVideoTime) {
          lastVideoTime = vid.currentTime;
          if (canvas.width !== vid.videoWidth || canvas.height !== vid.videoHeight) {
            canvas.width = vid.videoWidth || 640;
            canvas.height = vid.videoHeight || 480;
          }

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const nowMs = performance.now();
            const result = landmarker.detectForVideo(vid, nowMs);
            const landmarks = result.landmarks?.[0];

            if (landmarks && landmarks.length >= 29) {
              const drawer = new DrawingUtils(ctx);
              drawer.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
                color: '#00BFA5',
                lineWidth: 3,
              });
              drawer.drawLandmarks(landmarks, {
                color: '#E8EDF5',
                fillColor: '#00E676',
                radius: 4,
              });

              const shoulder = landmarks[idx.shoulder];
              const elbow = landmarks[idx.elbow];
              const hip = landmarks[idx.hip];
              const knee = landmarks[idx.knee];

              const needed =
                exerciseDef.exerciseId === 'ex_shoulder_reach'
                  ? [shoulder, elbow, hip]
                  : [shoulder, hip, knee];
              const minConf = Math.min(...needed.map((lm) => lm.visibility ?? 0));

              if (minConf >= exerciseDef.minimumLandmarkConfidence) {
                let rawRom = Number.NaN;
                let rawMove = Number.NaN;

                if (exerciseDef.exerciseId === 'ex_shoulder_reach') {
                  rawRom = angleDegrees(hip.x, hip.y, shoulder.x, shoulder.y, elbow.x, elbow.y);
                  rawMove = rawRom;
                } else {
                  const hipFlex = angleDegrees(
                    shoulder.x,
                    shoulder.y,
                    hip.x,
                    hip.y,
                    knee.x,
                    knee.y,
                  );
                  rawRom = Number.isFinite(hipFlex) ? Math.max(0, 180 - hipFlex) : Number.NaN;
                  const gap = kneeGapPercentOfTorso(
                    shoulder.x,
                    shoulder.y,
                    hip.x,
                    hip.y,
                    knee.y,
                  );
                  if (Number.isFinite(gap)) {
                    if (
                      seatedBaselineGapRef.current === null ||
                      gap > seatedBaselineGapRef.current
                    ) {
                      seatedBaselineGapRef.current = gap;
                    }
                    rawMove = Math.max(0, seatedBaselineGapRef.current - gap);
                  }
                }

                if (Number.isFinite(rawRom) && Number.isFinite(rawMove)) {
                  const smoothRom = angleFilterRef.current.add(rawRom);
                  const smoothMove = moveFilterRef.current.add(rawMove);
                  smoothnessRef.current.add(rawRom, smoothRom);

                  const leaning = isTorsoLeaning(hip.x, hip.y, shoulder.x, shoulder.y);
                  if (leaning) compFramesRef.current += 1;

                  const repSnap = repCounterRef.current?.update(smoothMove, smoothRom, nowMs);
                  if (repSnap?.completedRep && leaning) {
                    lastRepCompsRef.current += 1;
                  }

                  angleSamplesRef.current.push(smoothRom);
                  bestAngleRef.current =
                    bestAngleRef.current === null
                      ? smoothRom
                      : Math.max(bestAngleRef.current, smoothRom);

                  const avg =
                    angleSamplesRef.current.reduce((s, a) => s + a, 0) /
                    angleSamplesRef.current.length;
                  const elapsed = sessionStartMsRef.current
                    ? Math.max(1, Math.round((nowMs - sessionStartMsRef.current) / 1000))
                    : 0;

                  setMetrics({
                    currentAngleDeg: Math.round(smoothRom),
                    bestAngleDeg: Math.round(bestAngleRef.current),
                    avgAngleDeg: Math.round(avg),
                    reps: repSnap?.reps ?? 0,
                    phase: repSnap?.phase ?? 'DOWN',
                    cue: leaning
                      ? 'Keep your torso upright — avoid leaning.'
                      : repSnap?.cue ?? 'Ready.',
                    progressPercent: repSnap?.progressPercent ?? 0,
                    compensationDetected: leaning,
                    compensationCount: lastRepCompsRef.current,
                    smoothnessScore: smoothnessRef.current.score(),
                    confidence: Number(minConf.toFixed(2)),
                    durationSec: elapsed,
                  });
                }
              } else {
                repCounterRef.current?.cancelCurrentCycle();
                setMetrics((prev) => ({
                  ...prev,
                  cue: 'Step back slightly so shoulder, hip, and limb stay visible.',
                  confidence: Number(minConf.toFixed(2)),
                }));
              }
            } else {
              repCounterRef.current?.cancelCurrentCycle();
              setMetrics((prev) => ({
                ...prev,
                cue: 'No full pose detected yet — adjust lighting or framing.',
              }));
            }
          }
        }

        rafRef.current = window.requestAnimationFrame(renderLoop);
      };

      rafRef.current = window.requestAnimationFrame(renderLoop);
    } catch (err) {
      stopCamera();
      setModelLoading(false);
      setCameraError(
        formatHumanError(
          err,
          'Could not start webcam or load MediaPipe Pose model. Check camera permissions or use Photo Upload.',
        ),
      );
    }
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    setCameraError(null);
    setSaveNotice(null);
    setSaveError(null);
    setPhotoAngleDeg(null);
    setPhotoConfidence(null);
    setPhotoCompensation(false);

    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    const url = URL.createObjectURL(file);
    setPhotoPreviewUrl(url);
    setPhotoAnalyzing(true);

    try {
      const img = new Image();
      img.src = url;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not decode selected image.'));
      });

      const landmarker = await getImageLandmarker();
      const result = landmarker.detect(img);
      const landmarks = result.landmarks?.[0];

      const canvas = photoCanvasRef.current;
      if (canvas) {
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          if (landmarks) {
            const drawer = new DrawingUtils(ctx);
            drawer.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
              color: '#00BFA5',
              lineWidth: Math.max(3, Math.round(canvas.width / 180)),
            });
            drawer.drawLandmarks(landmarks, {
              color: '#E8EDF5',
              fillColor: '#00E676',
              radius: Math.max(4, Math.round(canvas.width / 140)),
            });
          }
        }
      }

      if (!landmarks || landmarks.length < 29) {
        setCameraError('No clear body landmarks found in this photo. Try a well-lit side-view image.');
        return;
      }

      const idx = getSideIndices(side);
      const shoulder = landmarks[idx.shoulder];
      const elbow = landmarks[idx.elbow];
      const hip = landmarks[idx.hip];
      const knee = landmarks[idx.knee];

      const angle =
        exerciseDef.exerciseId === 'ex_shoulder_reach'
          ? angleDegrees(hip.x, hip.y, shoulder.x, shoulder.y, elbow.x, elbow.y)
          : Math.max(0, 180 - angleDegrees(shoulder.x, shoulder.y, hip.x, hip.y, knee.x, knee.y));

      const minConf = Math.min(
        shoulder.visibility ?? 0,
        hip.visibility ?? 0,
        (exerciseDef.exerciseId === 'ex_shoulder_reach' ? elbow.visibility : knee.visibility) ?? 0,
      );

      if (!Number.isFinite(angle)) {
        setCameraError('Could not measure joint angle from detected landmarks.');
        return;
      }

      setPhotoAngleDeg(Math.round(angle));
      setPhotoConfidence(Number(minConf.toFixed(2)));
      setPhotoCompensation(isTorsoLeaning(hip.x, hip.y, shoulder.x, shoulder.y));
    } catch (err) {
      setCameraError(formatHumanError(err, 'Unable to analyze photo with MediaPipe Pose.'));
    } finally {
      setPhotoAnalyzing(false);
    }
  };

  const handleSaveCameraSession = async () => {
    if (!user || saving) return;
    if (metrics.bestAngleDeg === null) {
      setSaveError('Capture at least one pose measurement before saving.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    try {
      const client = requireSupabase();
      const requestId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const repsCount = Math.max(1, metrics.reps);
      const repRecords = repCounterRef.current?.getRecords() ?? [];
      const romPerRep = repRecords.map((r) => Math.round(r.peakRom));
      const compFlag = metrics.compensationCount > 0 || compFramesRef.current > 15;
      const smoothness =
        metrics.smoothnessScore !== null ? Math.round(metrics.smoothnessScore) : null;

      const rpcPayload = {
        client_request_id: requestId,
        exercise_id: exerciseDef.exerciseId,
        joint: exerciseDef.joint,
        side,
        reps: repsCount,
        reps_counted: repsCount,
        sets_completed: 1,
        duration_sec: Math.max(10, metrics.durationSec),
        pain_level: painLevel,
        fatigue_level: fatigueLevel,
        stopped_early: painLevel >= 8,
        stop_reason: painLevel >= 8 ? 'Pain level 8+ reported during camera ROM' : null,
        best_rom_deg: metrics.bestAngleDeg,
        avg_rom_deg: metrics.avgAngleDeg ?? metrics.bestAngleDeg,
        target_rom_deg: exerciseDef.targetAngle,
        compensation_flag: compFlag,
        smoothness_score: smoothness,
        confidence: metrics.confidence ?? 0.85,
        rom_per_rep: romPerRep,
        completed_at: nowIso,
      };

      const { data: sessionResult, error: rpcError } = await client.rpc('save_camera_session', {
        p_payload: rpcPayload,
      });

      if (rpcError && isMissingRpcFunctionError(rpcError)) {
        console.warn('[NeuroSync] save_camera_session RPC unavailable; using table fallback:', rpcError);
        const { data: sessRow, error: sessError } = await client
          .from('exercise_sessions')
          .insert({
            patient_id: user.id,
            exercise_id: exerciseDef.exerciseId,
            reps: repsCount,
            sets_completed: 1,
            duration_sec: Math.max(10, metrics.durationSec),
            pain_level: painLevel,
            fatigue_level: fatigueLevel,
            stopped_early: painLevel >= 8,
            stop_reason: painLevel >= 8 ? 'Pain level 8+ reported during camera ROM' : null,
            tracked_by_camera: true,
            reps_counted: repsCount,
            best_rom_deg: metrics.bestAngleDeg,
            avg_rom_deg: metrics.avgAngleDeg ?? metrics.bestAngleDeg,
            target_rom_deg: exerciseDef.targetAngle,
            compensation_flag: compFlag,
            smoothness_score: smoothness,
            rom_per_rep: romPerRep,
            completed_at: nowIso,
          })
          .select('id')
          .single();

        if (sessError) throw new Error(formatHumanError(sessError));

        const { error: romError } = await client.from('rom_measurements').insert({
          patient_id: user.id,
          session_id: sessRow?.id ?? null,
          client_request_id: requestId,
          exercise_id: exerciseDef.exerciseId,
          source: 'camera_live',
          joint: exerciseDef.joint,
          side,
          best_angle_deg: metrics.bestAngleDeg,
          avg_angle_deg: metrics.avgAngleDeg ?? metrics.bestAngleDeg,
          target_angle_deg: exerciseDef.targetAngle,
          reps_counted: repsCount,
          confidence: metrics.confidence ?? 0.85,
          compensation_flag: compFlag,
          smoothness_score: smoothness,
          measured_at: nowIso,
        });
        if (romError) throw new Error(formatHumanError(romError));
      } else {
        assertRpcSuccess(sessionResult, rpcError);
      }

      const recoveryWarning = await refreshRecoveryIndex(client, user.id);
      void queryClient.invalidateQueries({ queryKey: ['patient', user.id] });
      stopCamera();
      setSaveNotice(
        `Camera session saved (${repsCount} reps, peak ${metrics.bestAngleDeg}°). Synced to dashboard.${recoveryWarning ? ` ${recoveryWarning}` : ''}`,
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save camera session.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePhotoRom = async () => {
    if (!user || saving || photoAngleDeg === null) return;
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    try {
      const client = requireSupabase();
      const requestId = crypto.randomUUID();
      const nowIso = new Date().toISOString();

      const photoPayload = {
        client_request_id: requestId,
        exercise_id: exerciseDef.exerciseId,
        joint: exerciseDef.joint,
        side,
        best_angle_deg: photoAngleDeg,
        avg_angle_deg: photoAngleDeg,
        target_angle_deg: exerciseDef.targetAngle,
        confidence: photoConfidence ?? 0.8,
        compensation_flag: photoCompensation,
        measured_at: nowIso,
      };

      const { data: photoResult, error: rpcError } = await client.rpc('save_photo_measurement', {
        p_payload: photoPayload,
      });

      if (rpcError && isMissingRpcFunctionError(rpcError)) {
        console.warn('[NeuroSync] save_photo_measurement RPC unavailable; using table fallback:', rpcError);
        const { error: insError } = await client.from('rom_measurements').insert({
          patient_id: user.id,
          client_request_id: requestId,
          exercise_id: exerciseDef.exerciseId,
          source: 'gallery_photo',
          joint: exerciseDef.joint,
          side,
          best_angle_deg: photoAngleDeg,
          avg_angle_deg: photoAngleDeg,
          target_angle_deg: exerciseDef.targetAngle,
          reps_counted: 1,
          confidence: photoConfidence ?? 0.8,
          compensation_flag: photoCompensation,
          measured_at: nowIso,
        });
        if (insError) throw new Error(formatHumanError(insError));
      } else {
        assertRpcSuccess(photoResult, rpcError);
      }

      void queryClient.invalidateQueries({ queryKey: ['patient', user.id, 'rom_measurements'] });
      setSaveNotice(`Photo measurement (${photoAngleDeg}°) saved and synced.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save photo measurement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/rehab"
              className="ns-btn-secondary ns-touch-target px-3 py-2 text-xs"
              aria-label="Back to Rehab"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-[#E8EDF5]">Camera &amp; Photo Range of Motion</h1>
              <p className="mt-0.5 text-xs text-[#B0BDCE]">
                On-device MediaPipe Pose tracking for stroke rehabilitation exercises.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#00BFA5]/35 bg-[#00BFA5]/10 px-3.5 py-2 text-xs text-[#5DF2D6]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Video &amp; photos stay in your browser — never uploaded.</span>
          </div>
        </div>

        {/* Exercise + Side + Mode Controls */}
        <div className="ns-card p-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="rom-exercise" className="block text-xs font-medium text-[#B0BDCE]">
              Exercise
            </label>
            <select
              id="rom-exercise"
              value={exerciseId}
              onChange={(e) => setExerciseId(e.target.value)}
              className="ns-input ns-touch-target mt-1"
            >
              {POSE_EXERCISES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#B0BDCE]">Tracked Side</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(['left', 'right'] as BodySide[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSide(s)}
                  className={`ns-touch-target rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                    side === s
                      ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#5DF2D6]'
                      : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE]'
                  }`}
                >
                  {s} Side
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#B0BDCE]">Measurement Mode</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('camera');
                  setCameraError(null);
                }}
                className={`ns-touch-target inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  mode === 'camera'
                    ? 'border-[#00BFA5] bg-[#00BFA5] text-[#06211D]'
                    : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE]'
                }`}
              >
                <Camera className="h-4 w-4" />
                Live Camera
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('photo');
                  setCameraError(null);
                }}
                className={`ns-touch-target inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  mode === 'photo'
                    ? 'border-[#00BFA5] bg-[#00BFA5] text-[#06211D]'
                    : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE]'
                }`}
              >
                <ImageUp className="h-4 w-4" />
                Upload Photo
              </button>
            </div>
          </div>
        </div>

        {cameraError && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-xs text-[#FF8A8A]"
          >
            {cameraError}
          </div>
        )}

        {saveError && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-xs text-[#FF8A8A]"
          >
            {saveError}
          </div>
        )}

        {saveNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 px-4 py-3 text-xs text-[#00E676]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveNotice}</span>
          </div>
        )}

        {mode === 'camera' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Webcam + Skeleton Canvas */}
            <div className="lg:col-span-7 ns-card p-4 space-y-4">
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#2A354D] bg-[#0A0E1A]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                <canvas
                  ref={videoCanvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0A0E1A]/85 p-6 text-center">
                    <Video className="h-10 w-10 text-[#00BFA5]" />
                    <p className="text-sm font-medium text-[#E8EDF5]">
                      Position yourself 5–6 feet from your webcam with your {side} side clearly visible.
                    </p>
                    <button
                      type="button"
                      disabled={modelLoading}
                      onClick={() => void startCamera()}
                      className="ns-btn-primary ns-touch-target text-xs"
                    >
                      {modelLoading ? 'Loading Pose Model...' : 'Start Camera Tracking'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="ns-btn-danger ns-touch-target text-xs"
                    >
                      <VideoOff className="h-4 w-4" />
                      Stop Camera
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={modelLoading}
                      onClick={() => void startCamera()}
                      className="ns-btn-primary ns-touch-target text-xs"
                    >
                      <Video className="h-4 w-4" />
                      {modelLoading ? 'Loading...' : 'Start Camera'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetTrackingSession}
                    className="ns-btn-secondary ns-touch-target text-xs"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset Reps
                  </button>
                </div>

                <span className="text-xs text-[#B0BDCE]">
                  {metrics.confidence !== null
                    ? `Landmark confidence: ${Math.round(metrics.confidence * 100)}%`
                    : 'Waiting for pose landmarks'}
                </span>
              </div>
            </div>

            {/* Live Biomechanics HUD + Save */}
            <div className="lg:col-span-5 ns-card p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-3">
                  <p className="text-[11px] uppercase text-[#B0BDCE]">Live Angle</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#00BFA5]">
                    {metrics.currentAngleDeg !== null ? `${metrics.currentAngleDeg}°` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-3">
                  <p className="text-[11px] uppercase text-[#B0BDCE]">Peak ROM</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#E8EDF5]">
                    {metrics.bestAngleDeg !== null ? `${metrics.bestAngleDeg}°` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-3">
                  <p className="text-[11px] uppercase text-[#B0BDCE]">Reps</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#00E676]">{metrics.reps}</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#B0BDCE]">Phase: {metrics.phase}</span>
                  <span className="font-mono text-[#00BFA5]">{metrics.progressPercent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#1A2235]">
                  <div
                    className="h-full bg-[#00BFA5] transition-all"
                    style={{ width: `${metrics.progressPercent}%` }}
                  />
                </div>
                <p className="text-xs font-medium text-[#E8EDF5]">{metrics.cue}</p>
              </div>

              {metrics.compensationDetected && (
                <div className="flex items-center gap-2 rounded-xl border border-[#FFAB00]/40 bg-[#FFAB00]/10 p-3 text-xs text-[#FFAB00]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Torso-lean compensation detected — try keeping shoulders level.</span>
                </div>
              )}

              <div className="space-y-3 border-t border-[#2A354D] pt-3">
                <div>
                  <div className="flex justify-between text-xs text-[#B0BDCE]">
                    <span>Pain during session (0–10)</span>
                    <span className="font-mono text-[#E8EDF5]">{painLevel} / 10</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={painLevel}
                    onChange={(e) => setPainLevel(Number(e.target.value))}
                    className="mt-1 w-full min-h-[44px] accent-[#FF5252]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-[#B0BDCE]">
                    <span>Fatigue (1–10)</span>
                    <span className="font-mono text-[#E8EDF5]">{fatigueLevel} / 10</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={fatigueLevel}
                    onChange={(e) => setFatigueLevel(Number(e.target.value))}
                    className="mt-1 w-full min-h-[44px] accent-[#00BFA5]"
                  />
                </div>

                <button
                  type="button"
                  disabled={saving || metrics.bestAngleDeg === null}
                  onClick={() => void handleSaveCameraSession()}
                  className="ns-btn-primary ns-touch-target w-full text-xs"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving Session...' : 'Save Camera Session'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Photo Upload Mode */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 ns-card p-5 space-y-4">
              <label
                htmlFor="rom-photo-input"
                className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#2A354D] bg-[#111827] p-6 text-center hover:border-[#00BFA5]"
              >
                <ImageUp className="h-8 w-8 text-[#00BFA5]" />
                <span className="text-sm font-medium text-[#E8EDF5]">
                  {photoAnalyzing ? 'Analyzing photo landmarks...' : 'Select a photo to measure joint angle'}
                </span>
                <span className="text-xs text-[#B0BDCE]">
                  JPEG or PNG · Analyzed locally using MediaPipe Pose
                </span>
                <input
                  id="rom-photo-input"
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>

              {photoPreviewUrl && (
                <canvas
                  ref={photoCanvasRef}
                  className="max-h-[420px] w-full rounded-xl border border-[#2A354D] object-contain bg-[#0A0E1A]"
                />
              )}
            </div>

            <div className="lg:col-span-5 ns-card p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#E8EDF5]">Photo ROM Result</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-3">
                  <p className="text-[11px] uppercase text-[#B0BDCE]">Measured Angle</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#00BFA5]">
                    {photoAngleDeg !== null ? `${photoAngleDeg}°` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-3">
                  <p className="text-[11px] uppercase text-[#B0BDCE]">Confidence</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#E8EDF5]">
                    {photoConfidence !== null ? `${Math.round(photoConfidence * 100)}%` : '—'}
                  </p>
                </div>
              </div>

              {photoCompensation && (
                <div className="flex items-center gap-2 rounded-xl border border-[#FFAB00]/40 bg-[#FFAB00]/10 p-3 text-xs text-[#FFAB00]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Torso-lean compensation detected in photo.</span>
                </div>
              )}

              <button
                type="button"
                disabled={saving || photoAngleDeg === null}
                onClick={() => void handleSavePhotoRom()}
                className="ns-btn-primary ns-touch-target w-full text-xs"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Photo Measurement'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};
