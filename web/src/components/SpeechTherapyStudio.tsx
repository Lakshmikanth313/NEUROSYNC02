import React, { useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import type { RehabExercise } from '../types';

interface SpeechTherapyStudioProps {
  exercise: RehabExercise;
  onCompleteExercise: (reps: number, accuracy: number) => void;
}

export const SpeechTherapyStudio: React.FC<SpeechTherapyStudioProps> = ({
  exercise,
  onCompleteExercise
}) => {
  const recognitionRef = useRef<any>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [completedPhrases, setCompletedPhrases] = useState(0);
  const [currentPhraseIdx, setCurrentPhraseIdx] = useState(0);
  const [feedback, setFeedback] = useState('Use speech recognition to practice the phrase below.');

  const phrases = exercise.phrasesToPractice || [];
  const currentPhrase = phrases[currentPhraseIdx] || exercise.title;

  const handleToggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setFeedback('Recording stopped. No phrase match was recorded.');
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setFeedback('Speech recognition is not available in this browser. No score was recorded.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
    setTranscript('');
    setFeedback('Listening. Speak the phrase when you are ready.');
    setIsRecording(true);

    recognition.onresult = (event: any) => {
      let spokenText = '';
      for (let index = 0; index < event.results.length; index += 1) {
        spokenText += event.results[index][0].transcript;
      }
      setTranscript(spokenText.trim());

      const lastResult = event.results[event.results.length - 1];
      if (!lastResult?.isFinal) return;

      const expectedWords: string[] = currentPhrase.toLowerCase().match(/[a-z0-9']+/g) || [];
      const spokenWords: string[] = spokenText.toLowerCase().match(/[a-z0-9']+/g) || [];
      const matchedWords = expectedWords.filter((word) => spokenWords.includes(word)).length;
      const phraseMatch = expectedWords.length
        ? Math.round((matchedWords / expectedWords.length) * 100)
        : 0;
      const nextCompleted = completedPhrases + 1;
      setIsRecording(false);
      setCompletedPhrases(nextCompleted);

      if (nextCompleted >= phrases.length) {
        setFeedback(`Practice complete. Phrase match: ${phraseMatch}% (not a clinical speech measure).`);
        onCompleteExercise(nextCompleted, phraseMatch);
      } else {
        setCurrentPhraseIdx((index) => index + 1);
        setFeedback(`Phrase match: ${phraseMatch}% (not a clinical speech measure). Continue when ready.`);
      }
    };

    recognition.onerror = () => {
      setIsRecording(false);
      setFeedback('Speech recognition failed. Please try again; no score was recorded.');
    };
    recognition.onend = () => setIsRecording(false);

    try {
      recognition.start();
    } catch {
      setIsRecording(false);
      setFeedback('Microphone could not start. Check browser permissions and try again.');
    }
  };

  return (
    <div className="glass-card p-6 space-y-6 border border-cyan-500/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="pulse-dot" />
          <h3 className="font-extrabold text-base text-white">GUIDED SPEECH PRACTICE</h3>
        </div>
        <span className="text-xs text-slate-400">
          {completedPhrases} of {phrases.length || 1} phrases practiced
        </span>
      </div>

      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-purple-950/40 border border-slate-800 text-center space-y-3">
        <div className="text-xs uppercase font-extrabold font-mono tracking-widest text-slate-400">
          Practice phrase {Math.min(currentPhraseIdx + 1, phrases.length || 1)} of {phrases.length || 1}
        </div>
        <p className="text-xl sm:text-2xl font-bold text-white tracking-wide max-w-2xl mx-auto">
          “{currentPhrase}”
        </p>
        <p className="text-xs text-cyan-300 font-medium">{feedback}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
        <div className="md:col-span-2 glass-panel p-4 rounded-xl border border-slate-800 space-y-2">
          <div className="flex justify-between items-center text-xs text-slate-400">
            <span>Speech recognition transcript</span>
            <span className="font-mono text-cyan-400 font-bold">{isRecording ? 'LISTENING' : 'READY'}</span>
          </div>
          <div className="min-h-24 rounded-lg bg-slate-950/80 p-4 text-sm text-emerald-300">
            {transcript || 'Your recognized words will appear here.'}
          </div>
          <p className="text-[11px] text-slate-500">
            Phrase matching is a practice aid only; it does not assess speech quality or replace clinician guidance.
          </p>
        </div>

        <div className="space-y-4 text-center">
          <button
            type="button"
            onClick={handleToggleRecording}
            className={`w-24 h-24 rounded-full mx-auto flex flex-col items-center justify-center transition-all duration-300 shadow-xl ${
              isRecording
                ? 'bg-rose-500 text-white shadow-rose-500/50 animate-pulse scale-105'
                : 'bg-gradient-to-tr from-cyan-400 to-blue-500 text-slate-950 hover:scale-105 shadow-cyan-500/30'
            }`}
          >
            {isRecording ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
            <span className="text-[10px] font-extrabold uppercase mt-1">
              {isRecording ? 'Stop' : 'Speak'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
