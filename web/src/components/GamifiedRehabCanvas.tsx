import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RefreshCw, Trophy, Zap, Target } from 'lucide-react';
import confetti from 'canvas-confetti';
import { RehabExercise } from '../types';

interface TargetNode {
  id: number;
  x: number;
  y: number;
  radius: number;
  color: string;
  lifetimeMs: number;
  createdAt: number;
}

interface GamifiedRehabCanvasProps {
  exercise: RehabExercise;
  onCompleteExercise: (score: number, accuracy: number) => void;
}

export const GamifiedRehabCanvas: React.FC<GamifiedRehabCanvasProps> = ({
  exercise,
  onCompleteExercise
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [hits, setHits] = useState<number>(0);
  const [misses, setMisses] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);

  const targetsRef = useRef<TargetNode[]>([]);
  const lastSpawnRef = useRef<number>(0);

  useEffect(() => {
    let animId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gameLoop = () => {
      animId = requestAnimationFrame(gameLoop);
      const now = Date.now();

      ctx.fillStyle = '#080C14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Grid Lines background
      ctx.strokeStyle = 'rgba(0, 242, 254, 0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      if (!isPlaying) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '16px Plus Jakarta Sans';
        ctx.textAlign = 'center';
        ctx.fillText('Click "Start Game" to spawn neural reflex targets', canvas.width / 2, canvas.height / 2);
        return;
      }

      // Spawn target nodes periodically
      if (now - lastSpawnRef.current > 1200 && targetsRef.current.length < 5) {
        lastSpawnRef.current = now;
        const newTarget: TargetNode = {
          id: Math.random(),
          x: Math.random() * (canvas.width - 100) + 50,
          y: Math.random() * (canvas.height - 100) + 50,
          radius: 28,
          color: Math.random() > 0.3 ? '#00F2FE' : '#00E676',
          lifetimeMs: 2500,
          createdAt: now
        };
        targetsRef.current.push(newTarget);
      }

      // Filter and render active targets
      targetsRef.current = targetsRef.current.filter((t) => {
        const age = now - t.createdAt;
        if (age > t.lifetimeMs) {
          setMisses((m) => m + 1);
          setCombo(0);
          return false;
        }

        const scale = Math.sin((age / t.lifetimeMs) * Math.PI);
        const radius = t.radius * Math.max(scale, 0.2);

        // Glow ring
        ctx.fillStyle = t.color;
        ctx.shadowColor = t.color;
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(t.x, t.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Inner Core
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(t.x, t.y, radius * 0.4, 0, Math.PI * 2);
        ctx.fill();

        return true;
      });
    };

    gameLoop();
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  // Click Handler for Targets
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isPlaying || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    let hitOccurred = false;

    targetsRef.current = targetsRef.current.filter((t) => {
      const dist = Math.hypot(clickX - t.x, clickY - t.y);
      if (dist <= t.radius + 10) {
        hitOccurred = true;
        setHits((h) => {
          const newHits = h + 1;
          if (newHits >= exercise.targetReps) {
            setIsPlaying(false);
            confetti({ particleCount: 150, spread: 90 });
            onCompleteExercise(score + 100, 95);
          }
          return newHits;
        });
        setScore((s) => s + 100 + combo * 20);
        setCombo((c) => c + 1);
        return false;
      }
      return true;
    });

    if (!hitOccurred) {
      setCombo(0);
    }
  };

  const handleStartGame = () => {
    setIsPlaying(true);
    setScore(0);
    setHits(0);
    setMisses(0);
    setCombo(0);
    targetsRef.current = [];
  };

  const totalShots = hits + misses;
  const accuracy = totalShots > 0 ? Math.round((hits / totalShots) * 100) : 100;

  return (
    <div className="glass-card p-6 space-y-4 border border-purple-500/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-400 animate-pulse" />
          <h3 className="font-extrabold text-base text-white">NEURAL REFLEX TARGET MATCHER</h3>
          <span className="badge-cyan text-[10px]">Cognitive Motor Arcade</span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="text-slate-400">Hits: <strong className="text-cyan-400">{hits}/{exercise.targetReps}</strong></span>
          <span className="text-slate-400">Combo: <strong className="text-amber-400">{combo}x</strong></span>
          <span className="text-slate-400">Score: <strong className="text-emerald-400">{score}</strong></span>
        </div>
      </div>

      <div className="relative w-full h-[360px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          onClick={handleCanvasClick}
          className="w-full h-full cursor-crosshair"
        />

        {/* Start Overlay Button */}
        {!isPlaying && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center space-y-4">
            <Target className="w-12 h-12 text-cyan-400 animate-bounce" />
            <h4 className="font-bold text-lg text-white">Train Motor Precision & Reflexes</h4>
            <p className="text-xs text-slate-400 max-w-sm text-center">
              Click glowing neural target nodes as quickly as possible before they shrink!
            </p>
            <button onClick={handleStartGame} className="btn-primary text-xs py-2.5 px-6">
              <Play className="w-4 h-4 fill-slate-950" />
              Start Target Challenge
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
