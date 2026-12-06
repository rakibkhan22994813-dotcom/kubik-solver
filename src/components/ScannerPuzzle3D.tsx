import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GuidedFaceTarget, PuzzleFamily } from '../types/kubik';
import { DetectedCell } from '../logic/cameraDetection';
import { buildPuzzleFaceGeometry } from '../logic/puzzleFaceGeometry';
import {
  buildStickerCellBindings,
  computeViewQuaternionForNormal,
  createMiniPuzzlePieces,
  getEffectiveMiniSize,
  ProjectedScannerFace,
  projectScannerPiecesToFaces,
} from '../logic/mini3dGeometry';

interface ScannerPuzzle3DProps {
  family: PuzzleFamily;
  size: number;
  guidedFaces: GuidedFaceTarget[];
  activeFaceIdx: number;
  scannedFaces: Record<number, { hexGrid: string[][]; cellColors: Record<string, string> }>;
  liveCells?: DetectedCell[][] | null;
  liveFlat?: DetectedCell[] | null;
  locked?: boolean;
  onStickerTap?: (guidedIdx: number, row: number, col: number, cellId: string) => void;
}

const UNSCANNED_HEX = '#2a2f3d';

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function pointInPolygon(x: number, y: number, pts: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-7) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export const ScannerPuzzle3D: React.FC<ScannerPuzzle3DProps> = ({
  family,
  size,
  guidedFaces,
  activeFaceIdx,
  scannedFaces,
  liveCells,
  liveFlat,
  locked = false,
  onStickerTap,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastProjectedRef = useRef<ProjectedScannerFace[]>([]);

  const effSize = useMemo(() => getEffectiveMiniSize(family, size), [family, size]);
  const pieces = useMemo(() => createMiniPuzzlePieces(family, effSize), [family, effSize]);
  const faceGeom = useMemo(() => buildPuzzleFaceGeometry(family, effSize), [family, effSize]);
  const bindings = useMemo(
    () => buildStickerCellBindings(pieces, guidedFaces, faceGeom.cells),
    [pieces, guidedFaces, faceGeom.cells]
  );

  const activeNormal = guidedFaces[activeFaceIdx]?.normal ?? guidedFaces[0]?.normal ?? [0, 0, 1];
  const initialQuat = useMemo(
    () => computeViewQuaternionForNormal(activeNormal, 0.2, -0.22),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [family, effSize]
  );

  const viewQuatRef = useRef<THREE.Quaternion>(initialQuat.clone());
  const targetQuatRef = useRef<THREE.Quaternion>(initialQuat.clone());
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const [renderTick, setRenderTick] = useState(0);
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 280, h: 240 });

  // Reset orientation cleanly when puzzle family or size changes
  useEffect(() => {
    const q = computeViewQuaternionForNormal(
      guidedFaces[0]?.normal ?? [0, 0, 1],
      0.2,
      -0.22
    );
    viewQuatRef.current.copy(q);
    targetQuatRef.current.copy(q);
    setRenderTick((t) => t + 1);
  }, [family, effSize, guidedFaces]);

  // Smooth quaternion slerp toward the newly selected/next guided face
  useEffect(() => {
    const targetNormal = guidedFaces[activeFaceIdx]?.normal ?? [0, 0, 1];
    targetQuatRef.current.copy(computeViewQuaternionForNormal(targetNormal, 0.2, -0.22));

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const step = () => {
      const dist = viewQuatRef.current.angleTo(targetQuatRef.current);
      if (dist <= 0.008) {
        viewQuatRef.current.copy(targetQuatRef.current);
        setRenderTick((t) => t + 1);
        rafRef.current = null;
        return;
      }
      viewQuatRef.current.slerp(targetQuatRef.current, 0.22).normalize();
      setRenderTick((t) => t + 1);
      rafRef.current = requestAnimationFrame(step);
    };

    if (viewQuatRef.current.angleTo(targetQuatRef.current) > 0.008) {
      rafRef.current = requestAnimationFrame(step);
    } else {
      setRenderTick((t) => t + 1);
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeFaceIdx, guidedFaces]);

  // Track responsive container size cleanly
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setDims({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Build quick lookup for live active face colors
  const liveColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (liveFlat && liveFlat.length > 0) {
      for (const c of liveFlat) {
        if (c.cellId) map[c.cellId] = c.hex;
        map[`${c.row}-${c.col}`] = c.hex;
      }
    } else if (liveCells) {
      liveCells.forEach((rowArr, r) => {
        rowArr.forEach((c, cIdx) => {
          if (c.cellId) map[c.cellId] = c.hex;
          map[`${r}-${cIdx}`] = c.hex;
        });
      });
    }
    return map;
  }, [liveCells, liveFlat]);

  // Render HiDPI interactive 3D model on Canvas2D
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const cssW = dims.w;
    const cssH = dims.h;
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Soft radial focus behind 3D model
    const grad = ctx.createRadialGradient(
      cssW / 2,
      cssH / 2,
      10,
      cssW / 2,
      cssH / 2,
      Math.max(cssW, cssH) * 0.48
    );
    grad.addColorStop(0, locked ? 'rgba(16, 185, 129, 0.14)' : 'rgba(34, 211, 238, 0.12)');
    grad.addColorStop(1, 'rgba(6, 9, 19, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cssW, cssH);

    const resolveHex = (binding: {
      guidedIndex: number;
      cellId: string;
      row: number;
      col: number;
    }): string => {
      if (binding.guidedIndex === activeFaceIdx && Object.keys(liveColorMap).length > 0) {
        return (
          liveColorMap[binding.cellId] ??
          liveColorMap[`${binding.row}-${binding.col}`] ??
          UNSCANNED_HEX
        );
      }
      const saved = scannedFaces[binding.guidedIndex];
      if (saved) {
        return (
          saved.cellColors[binding.cellId] ??
          saved.cellColors[`${binding.row}-${binding.col}`] ??
          saved.hexGrid[Math.min(saved.hexGrid.length - 1, Math.max(0, binding.row))]?.[
            Math.min((saved.hexGrid[0]?.length ?? 1) - 1, Math.max(0, binding.col))
          ] ??
          UNSCANNED_HEX
        );
      }
      return UNSCANNED_HEX;
    };

    const faces = projectScannerPiecesToFaces(
      pieces,
      bindings,
      viewQuatRef.current,
      cssW,
      cssH,
      family,
      resolveHex
    );
    lastProjectedRef.current = faces;

    ctx.lineJoin = 'round';
    for (const face of faces) {
      if (face.points.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(face.points[0][0], face.points[0][1]);
      for (let i = 1; i < face.points.length; i++) {
        ctx.lineTo(face.points[i][0], face.points[i][1]);
      }
      ctx.closePath();

      const isActive = face.guidedIndex === activeFaceIdx;
      const isUnscanned = face.baseHex === UNSCANNED_HEX;
      ctx.fillStyle = shadeHex(face.baseHex, isUnscanned ? face.shade * 0.85 : face.shade);
      ctx.fill();

      if (isActive) {
        ctx.lineWidth = locked ? 2.1 : 1.75;
        ctx.strokeStyle = locked
          ? 'rgba(52, 211, 153, 0.92)'
          : 'rgba(34, 211, 238, 0.85)';
      } else {
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = '#070b14';
      }
      ctx.stroke();
    }

    ctx.restore();
  }, [
    activeFaceIdx,
    bindings,
    dims.h,
    dims.w,
    family,
    liveColorMap,
    locked,
    pieces,
    renderTick,
    scannedFaces,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Cancel any active face-turn slerp if user grabs the 3D puzzle directly
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    const totalDist = Math.hypot(
      e.clientX - dragRef.current.startX,
      e.clientY - dragRef.current.startY
    );
    if (totalDist >= 6) {
      dragRef.current.moved = true;
    }
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;

    const qYaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      dx * 0.014
    );
    const qPitch = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      dy * 0.014
    );
    viewQuatRef.current.premultiply(qYaw).premultiply(qPitch).normalize();
    setRenderTick((t) => t + 1);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    const wasActive = dragRef.current.active;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (!wasActive || wasMoved || !onStickerTap) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Hit-test front-to-back (reverse painter order)
    const projected = lastProjectedRef.current;
    for (let i = projected.length - 1; i >= 0; i--) {
      const f = projected[i];
      if (pointInPolygon(x, y, f.points)) {
        onStickerTap(f.guidedIndex, f.row, f.col, f.cellId);
        break;
      }
    }
  };

  const activeShortCode = guidedFaces[activeFaceIdx]?.shortCode ?? 'F';

  return (
    <div
      ref={wrapRef}
      data-testid="scanner-3d-wrap"
      className="relative w-full h-full min-h-[160px] flex items-center justify-center select-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="scanner-3d-canvas"
        data-family={family}
        data-size={effSize}
        data-active-face={activeShortCode}
        data-locked={locked ? 'true' : 'false'}
        aria-label={`Interactive 3D ${family} scanner preview showing ${
          guidedFaces[activeFaceIdx]?.label ?? 'Front'
        } face`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      />
    </div>
  );
};
