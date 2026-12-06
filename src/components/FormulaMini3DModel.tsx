import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Play, RotateCcw } from 'lucide-react';
import { PuzzleFamily } from '../types/kubik';
import { parseFormulaString } from '../logic/puzzleNotation';
import {
  applyMiniMoveToken,
  createPreCaseMiniPuzzlePieces,
  getEffectiveMiniSize,
  MiniPieceRuntime,
  projectMiniPiecesToFaces,
} from '../logic/mini3dGeometry';

interface FormulaMini3DModelProps {
  family: PuzzleFamily;
  size: number;
  notation: string;
  formulaName?: string;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

export const FormulaMini3DModel: React.FC<FormulaMini3DModelProps> = ({
  family,
  size,
  notation,
  formulaName,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effSize = useMemo(() => getEffectiveMiniSize(family, size), [family, size]);
  const tokens = useMemo(
    () => parseFormulaString(family, effSize, notation),
    [family, effSize, notation]
  );

  // Default pleasant 3/4 isometric camera quaternion
  const initialQuat = useMemo(() => {
    const qY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.58);
    const qX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.42);
    return qX.multiply(qY).normalize();
  }, []);

  const viewQuatRef = useRef<THREE.Quaternion>(initialQuat.clone());
  const piecesRef = useRef<MiniPieceRuntime[]>(
    createPreCaseMiniPuzzlePieces(family, size, tokens)
  );
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [orientationTick, setOrientationTick] = useState(0);

  // Reset puzzle pieces to the pre-case scrambled pattern when family/size/notation changes
  useEffect(() => {
    piecesRef.current = createPreCaseMiniPuzzlePieces(family, size, tokens);
    setStepIndex(0);
    setIsPlaying(false);
    setOrientationTick((t) => t + 1);
  }, [family, size, tokens]);

  // Step through formula moves forward to solve from the scrambled case
  useEffect(() => {
    if (!isPlaying || tokens.length === 0) return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= tokens.length) {
          piecesRef.current = createPreCaseMiniPuzzlePieces(family, size, tokens);
          setOrientationTick((t) => t + 1);
          return 0;
        }
        applyMiniMoveToken(piecesRef.current, family, size, tokens[prev]);
        setOrientationTick((t) => t + 1);
        const next = prev + 1;
        if (next >= tokens.length) {
          setIsPlaying(false);
        }
        return next;
      });
    }, 480);
    return () => window.clearInterval(timer);
  }, [family, isPlaying, size, tokens]);

  // Draw 3D projected model on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const cssW = 112;
    const cssH = 112;
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Subtle dark radial backing behind the floating 3D puzzle
    const bg = ctx.createRadialGradient(cssW / 2, cssH / 2, 8, cssW / 2, cssH / 2, 54);
    bg.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
    bg.addColorStop(1, 'rgba(2, 6, 23, 0.0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const faces = projectMiniPiecesToFaces(
      piecesRef.current,
      viewQuatRef.current,
      cssW,
      cssH,
      family
    );

    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.25;
    for (const face of faces) {
      if (face.points.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(face.points[0][0], face.points[0][1]);
      for (let i = 1; i < face.points.length; i++) {
        ctx.lineTo(face.points[i][0], face.points[i][1]);
      }
      ctx.closePath();
      ctx.fillStyle = shadeHex(face.fillHex, face.shade);
      ctx.fill();
      ctx.strokeStyle = '#070b14';
      ctx.stroke();
    }
    ctx.restore();
  }, [family, size, stepIndex, orientationTick]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;

    const qYaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      dx * 0.018
    );
    const qPitch = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      dy * 0.018
    );
    viewQuatRef.current.premultiply(qYaw).premultiply(qPitch).normalize();
    setOrientationTick((t) => t + 1);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleResetModel = () => {
    setIsPlaying(false);
    setStepIndex(0);
    viewQuatRef.current.copy(initialQuat);
    piecesRef.current = createPreCaseMiniPuzzlePieces(family, size, tokens);
    setOrientationTick((t) => t + 1);
  };

  const handleTogglePlay = () => {
    if (tokens.length === 0) return;
    if (stepIndex >= tokens.length) {
      piecesRef.current = createPreCaseMiniPuzzlePieces(family, size, tokens);
      setStepIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const euler = useMemo(() => {
    const e = new THREE.Euler().setFromQuaternion(viewQuatRef.current);
    return `${Math.round((e.x * 180) / Math.PI)},${Math.round((e.y * 180) / Math.PI)}`;
  }, [orientationTick]);

  return (
    <div
      data-testid="formula-mini-3d-card"
      data-family={family}
      data-mini-size={effSize}
      data-rotation-deg={euler}
      data-pre-scrambled={tokens.length > 0 ? 'true' : 'false'}
      data-step-progress={`${stepIndex}/${tokens.length}`}
      className="shrink-0 flex flex-col items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-950/80 p-1.5"
    >
      <canvas
        ref={canvasRef}
        aria-label={`Interactive 3D rotatable model for ${formulaName ?? family}`}
        data-testid="formula-mini-3d-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-[104px] h-[104px] sm:w-[112px] sm:h-[112px] cursor-grab active:cursor-grabbing touch-none select-none rounded-lg"
        title="Drag to rotate 3D puzzle 360°"
      />
      <div className="flex items-center justify-between gap-1 w-full px-0.5">
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isPlaying ? 'Pause formula preview' : 'Play formula preview'}
          title={isPlaying ? 'Pause' : 'Animate formula'}
          className="flex-1 h-6 px-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-[10px] font-semibold text-cyan-200 flex items-center justify-center gap-1 cursor-pointer"
        >
          <Play className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
          <span className="font-mono-tabular">
            {isPlaying ? `${stepIndex}/${tokens.length}` : stepIndex > 0 ? `${stepIndex}/${tokens.length}` : '3D'}
          </span>
        </button>
        <button
          type="button"
          onClick={handleResetModel}
          aria-label="Reset 3D model rotation and state"
          title="Reset 3D View"
          className="w-6 h-6 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
