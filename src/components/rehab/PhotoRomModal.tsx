import React, { useMemo, useState } from 'react';
import { CheckCircle2, ImagePlus, RotateCcw, X } from 'lucide-react';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { ExerciseDefinition } from '../../types/neurosync';
import { angleDegrees, getPoseExerciseDefinition } from '../../utils/biomechanics';

interface PhotoRomModalProps {
  patientId: string;
  exercise: ExerciseDefinition;
  defaultSide: 'left' | 'right';
  onClose: () => void;
}

interface LandmarkPoint {
  x: number;
  y: number;
  label: string;
}

export const PhotoRomModal: React.FC<PhotoRomModalProps> = ({
  patientId,
  exercise,
  defaultSide,
  onClose,
}) => {
  const poseDef = useMemo(() => getPoseExerciseDefinition(exercise.id), [exercise.id]);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [side, setSide] = useState<'left' | 'right'>(defaultSide);
  const [measuredDate, setMeasuredDate] = useState(todayStr);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [points, setPoints] = useState<LandmarkPoint[]>([
    { x: 160, y: 195, label: 'Hip' },
    { x: 160, y: 112, label: 'Joint Vertex' },
    { x: 96, y: 65, label: 'Distal Limb' },
  ]);
  const [savedNotice, setSavedNotice] = useState(false);

  const calculatedAngle = useMemo(() => {
    if (points.length < 3) return null;
    const deg = angleDegrees(
      points[0].x,
      points[0].y,
      points[1].x,
      points[1].y,
      points[2].x,
      points[2].y,
    );
    return Number.isFinite(deg) ? Math.round(deg) : null;
  }, [points]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 5);
    if (files.length === 0) return;
    const readers = files.map(
      (file) =>
        new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.readAsDataURL(file);
        }),
    );
    Promise.all(readers).then((urls) => {
      const valid = urls.filter(Boolean);
      setPhotoUrls(valid);
      setActivePhotoIndex(0);
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 320;
    const y = ((e.clientY - rect.top) / rect.height) * 240;

    setPoints((prev) => {
      if (prev.length >= 3) {
        return [{ x, y, label: 'Hip' }];
      }
      const labels = ['Hip', 'Joint Vertex', 'Distal Limb'];
      return [...prev, { x, y, label: labels[prev.length] }];
    });
  };

  const handleSave = () => {
    if (calculatedAngle === null) return;
    neurosyncStore.savePhotoRomMeasurement({
      patientId,
      sessionId: null,
      exerciseId: exercise.id,
      source: 'gallery_photo',
      joint: poseDef?.joint ?? 'shoulder_flexion',
      side,
      bestAngleDeg: calculatedAngle,
      avgAngleDeg: calculatedAngle,
      targetAngleDeg: poseDef?.movementMetric === 'JOINT_ANGLE' ? poseDef.targetAngle : null,
      confidence: 0.92,
      compensationFlag: false,
      measuredAt: new Date(`${measuredDate}T12:00:00`).toISOString(),
    });
    setSavedNotice(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-[#2A354D] bg-[#111827] shadow-2xl overflow-hidden my-4">
        <div className="flex items-center justify-between border-b border-[#2A354D] bg-[#1A2235] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#E8EDF5]">
              Photo ROM Caliper · {exercise.title}
            </h2>
            <p className="text-xs text-[#B0BDCE]">
              Photos stay on your device — only the measured angle is stored
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo ROM analysis"
            className="rounded-lg border border-[#2A354D] bg-[#111827] p-1.5 text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {savedNotice ? (
          <div className="p-8 text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#00E676]" />
            <h3 className="text-xl font-bold text-[#E8EDF5]">Photo ROM Saved</h3>
            <p className="text-sm text-[#B0BDCE]">
              Recorded <span className="font-mono text-[#E8EDF5]">{calculatedAngle}°</span> ({side} side) for{' '}
              {measuredDate} on your Range of Motion chart.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#00BFA5] px-5 py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#2A354D] bg-[#0A0E1A]">
                {photoUrls[activePhotoIndex] ? (
                  <img
                    src={photoUrls[activePhotoIndex]}
                    alt="Uploaded posture reference"
                    className="absolute inset-0 h-full w-full object-contain opacity-85"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-[#B0BDCE]/70 pointer-events-none">
                    Click 3 points on the canvas (Hip → Joint → Limb) or upload 1–5 photos
                  </div>
                )}

                <svg
                  viewBox="0 0 320 240"
                  onClick={handleCanvasClick}
                  className="relative z-10 h-full w-full cursor-crosshair"
                >
                  {points.length >= 2 && (
                    <line
                      x1={points[0].x}
                      y1={points[0].y}
                      x2={points[1].x}
                      y2={points[1].y}
                      stroke="#00BFA5"
                      strokeWidth={3}
                    />
                  )}
                  {points.length === 3 && (
                    <line
                      x1={points[1].x}
                      y1={points[1].y}
                      x2={points[2].x}
                      y2={points[2].y}
                      stroke="#7C4DFF"
                      strokeWidth={3}
                    />
                  )}
                  {points.map((pt, idx) => (
                    <g key={idx}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={6}
                        fill={idx === 1 ? '#00BFA5' : '#E8EDF5'}
                        stroke="#0A0E1A"
                        strokeWidth={2}
                      />
                      <text
                        x={pt.x + 9}
                        y={pt.y - 6}
                        fill="#E8EDF5"
                        fontSize="10"
                        className="font-mono"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer">
                  <ImagePlus className="h-4 w-4 text-[#00BFA5]" />
                  Upload Photos (max 5)
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setPoints([])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-2 text-xs text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Points
                </button>
              </div>

              {photoUrls.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pt-1">
                  {photoUrls.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`h-12 w-12 overflow-hidden rounded-lg border-2 cursor-pointer ${
                        idx === activePhotoIndex ? 'border-[#00BFA5]' : 'border-[#2A354D]'
                      }`}
                    >
                      <img src={url} alt={`Photo ${idx + 1}`} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4">
                <p className="text-xs text-[#B0BDCE]">Measured Joint Angle</p>
                <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-[#7C4DFF]">
                  {calculatedAngle !== null ? `${calculatedAngle}°` : '—'}
                </p>
                <p className="mt-1 text-xs text-[#B0BDCE]">
                  {points.length < 3
                    ? `Click ${3 - points.length} more landmark(s) on the image.`
                    : 'Angle computed locally via 3-point vector geometry.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 space-y-3">
                <div>
                  <label className="block text-xs text-[#B0BDCE]">Affected Side</label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(['left', 'right'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSide(s)}
                        className={`rounded-lg border py-2 text-xs capitalize cursor-pointer ${
                          side === s
                            ? 'border-[#00BFA5] bg-[#00BFA5]/15 font-semibold text-[#5DF2D6]'
                            : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#B0BDCE]" htmlFor="photo-rom-date">
                    Measurement Date
                  </label>
                  <input
                    id="photo-rom-date"
                    type="date"
                    max={todayStr}
                    value={measuredDate}
                    onChange={(e) => setMeasuredDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={calculatedAngle === null}
                onClick={handleSave}
                className="w-full rounded-lg bg-[#00BFA5] py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] disabled:opacity-40 cursor-pointer"
              >
                Save Photo ROM Measurement
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
