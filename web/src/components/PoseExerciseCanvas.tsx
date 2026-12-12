import React, { useState } from 'react';
import { CheckCircle2, Play, RefreshCw, Square, Trophy } from 'lucide-react';
import { RehabExercise } from '../types';

interface PoseExerciseCanvasProps {
  exercise: RehabExercise;
  onCompleteExercise: (reps: number, accuracy: number) => void;
}

export const PoseExerciseCanvas: React.FC<PoseExerciseCanvasProps> = ({
  exercise,
  onCompleteExercise
}) => {
  const [repsCompleted, setRepsCompleted] = useState(0);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [feedback, setFeedback] = useState('Start when you are ready.');
  const targetJoints = exercise.targetJoints || [];

  const startSession = () => {
    setRepsCompleted(0);
    setFeedback("Follow your care team's instructions, then record each completed repetition.");
    setIsSessionActive(true);
  };

  const recordRepetition = () => {
    if (!isSessionActive) return;
    const nextCount = repsCompleted + 1;
    setRepsCompleted(nextCount);

    if (nextCount >= exercise.targetReps) {
      setIsSessionActive(false);
      setFeedback('Practice complete. No movement or form score was measured.');
      onCompleteExercise(nextCount, 0);
    } else {
      setFeedback(`${nextCount} repetition${nextCount === 1 ? '' : 's'} recorded.`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 glass-card p-6 space-y-5 border border-purple-500/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="font-extrabold text-base text-white">GUIDED MOVEMENT PRACTICE</h3>
            <span className="badge-cyan text-[10px]">{exercise.category}</span>
          </div>
          <span className="text-xs text-slate-400">Self-recorded · no camera tracking</span>
        </div>

        <div className="min-h-64 rounded-xl border border-slate-800 bg-slate-950/80 flex flex-col items-center justify-center gap-5 p-6 text-center">
          <Trophy className="w-10 h-10 text-cyan-400" />
          <p aria-live="polite" className="text-sm text-slate-200">{feedback}</p>
          <div className="text-2xl font-bold font-mono text-cyan-300">
            {repsCompleted} / {exercise.targetReps} repetitions
          </div>
          {!isSessionActive ? (
            <button onClick={startSession} className="btn-primary text-xs py-2 px-5">
              <Play className="w-4 h-4" />
              Start practice
            </button>
          ) : (
            <div className="flex flex-wrap justify-center gap-3">
              <button onClick={recordRepetition} className="btn-primary text-xs py-2 px-5">
                <CheckCircle2 className="w-4 h-4" />
                Record repetition
              </button>
              <button
                onClick={() => {
                  setIsSessionActive(false);
                  setFeedback('Practice paused. No movement or form score was measured.');
                }}
                className="btn-secondary text-xs py-2 px-4"
              >
                <Square className="w-4 h-4" />
                Pause
              </button>
            </div>
          )}
          <button
            onClick={() => {
              setRepsCompleted(0);
              setIsSessionActive(false);
              setFeedback('Start when you are ready.');
            }}
            className="btn-secondary text-xs py-2 px-3"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <p className="text-xs text-amber-300">
          This tool records repetitions you report. It does not assess movement, form, safety, or clinical progress.
        </p>
      </div>

      <div className="space-y-4">
        <div className="glass-card p-5 space-y-4 border border-slate-800">
          <h4 className="font-bold text-sm text-white">Practice details</h4>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
              <span className="text-slate-400">Target repetitions</span>
              <span className="font-mono font-bold text-cyan-400">{exercise.targetReps}</span>
            </div>
            <div className="flex justify-between items-center p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
              <span className="text-slate-400">Estimated duration</span>
              <span className="font-mono font-bold text-slate-200">{exercise.durationMinutes} min</span>
            </div>
            {targetJoints.length > 0 && (
              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-2">
                <span className="text-slate-400 block text-[11px]">Exercise catalogue tags</span>
                <div className="flex flex-wrap gap-1.5">
                  {targetJoints.map((joint) => (
                    <span key={joint} className="badge-cyan text-[10px]">{joint}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="glass-card p-5 space-y-3 border border-slate-800 text-xs">
          <h4 className="font-bold text-slate-200">Safety</h4>
          <p className="text-slate-300 leading-relaxed">
            Only do exercises recommended for you by your clinician. Stop if you feel unwell or experience pain, and contact your care team.
          </p>
        </div>
      </div>
    </div>
  );
};
