import React, { useEffect, useState } from 'react';
import { PoseExerciseCanvas } from '../components/PoseExerciseCanvas';
import { SpeechTherapyStudio } from '../components/SpeechTherapyStudio';
import { GamifiedRehabCanvas } from '../components/GamifiedRehabCanvas';
import type { RehabExercise } from '../types';
import { Heart } from 'lucide-react';

interface RehabSuiteViewProps {
  exercises: RehabExercise[];
  onCompleteExercise: (exerciseId: string, reps: number, accuracy: number) => void;
}

export const RehabSuiteView: React.FC<RehabSuiteViewProps> = ({
  exercises,
  onCompleteExercise
}) => {
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(exercises[0]?.id || '');
  const [activeFilter, setActiveFilter] = useState<string>('All');

  useEffect(() => {
    if (!exercises.some((exercise) => exercise.id === selectedExerciseId)) {
      setSelectedExerciseId(exercises[0]?.id || '');
    }
  }, [exercises, selectedExerciseId]);

  const selectedExercise = exercises.find((e) => e.id === selectedExerciseId) || exercises[0];

  const categories = ['All', 'Motor CV', 'Speech Therapy', 'Gamified Arcade', 'Biofeedback'];
  const filteredExercises = activeFilter === 'All'
    ? exercises
    : exercises.filter((e) => e.category === activeFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 glass-card border border-purple-500/20">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-cyan text-[10px] font-mono">NEUROLOGICAL REHAB STUDIO</span>
            <span className="pulse-dot" />
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            GUIDED REHABILITATION <span className="gradient-text">EXERCISES</span>
          </h2>
          <p className="text-xs text-slate-400">
            Practice movement, speech, and coordination exercises at your own pace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveFilter(cat)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                activeFilter === cat
                  ? 'bg-gradient-to-r from-purple-500 to-cyan-500 text-slate-950 font-bold shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {selectedExercise && (
        <div className="space-y-4">
          {selectedExercise.category === 'Motor CV' && (
            <PoseExerciseCanvas
              exercise={selectedExercise}
              onCompleteExercise={(reps, accuracy) => onCompleteExercise(selectedExercise.id, reps, accuracy)}
            />
          )}

          {selectedExercise.category === 'Speech Therapy' && (
            <SpeechTherapyStudio
              exercise={selectedExercise}
              onCompleteExercise={(reps, accuracy) => onCompleteExercise(selectedExercise.id, reps, accuracy)}
            />
          )}

          {selectedExercise.category === 'Gamified Arcade' && (
            <GamifiedRehabCanvas
              exercise={selectedExercise}
              onCompleteExercise={(reps, accuracy) => onCompleteExercise(selectedExercise.id, reps, accuracy)}
            />
          )}

          {selectedExercise.category === 'Biofeedback' && (
            <div className="glass-card p-6 border border-emerald-500/20 text-center space-y-4">
              <Heart className="w-12 h-12 text-emerald-400 mx-auto animate-pulse" />
              <h3 className="font-extrabold text-lg text-white">GUIDED BREATHING PRACTICE</h3>
              <p className="text-xs text-slate-300 max-w-md mx-auto">
                Inhale for 4 seconds, hold for 4 seconds, then exhale for 6 seconds. No biometric measurement is recorded in this exercise.
              </p>
              <button
                onClick={() => onCompleteExercise(selectedExercise.id, 1, 0)}
                className="btn-primary text-xs py-2 px-6 mx-auto"
              >
                Log Completed Biofeedback Session
              </button>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="font-bold text-sm text-slate-300 uppercase font-mono tracking-wider">
          PRESCRIBED REHABILITATION MODULES ({filteredExercises.length})
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredExercises.map((ex) => {
            const isSelected = ex.id === selectedExerciseId;
            return (
              <div
                key={ex.id}
                onClick={() => setSelectedExerciseId(ex.id)}
                className={`glass-card p-4 rounded-xl cursor-pointer transition-all duration-200 flex flex-col justify-between space-y-3 ${
                  isSelected
                    ? 'border-cyan-400 bg-slate-900/90 shadow-lg shadow-cyan-500/10'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="badge-cyan text-[9px]">{ex.category}</span>
                    <span className="text-[10px] font-mono text-slate-400">{ex.durationMinutes} mins</span>
                  </div>

                  <h4 className="font-extrabold text-sm text-white">{ex.title}</h4>
                  <p className="text-xs text-slate-400 line-clamp-2">{ex.description}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs font-mono">
                  <span className="text-slate-400">
                    Completed: <strong className="text-cyan-400">{ex.completedReps}/{ex.targetReps}</strong>
                  </span>
                  <span className="text-slate-400">{ex.difficulty}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
