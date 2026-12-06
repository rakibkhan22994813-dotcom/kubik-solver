import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Flashlight,
  HelpCircle,
  RotateCcw,
  RotateCw,
  SwitchCamera,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { PuzzleFamily } from '../types/kubik';
import {
  computeFrameDiagnostics,
  DetectedCell,
  FrameDiagnostics,
  GridScanAnalysis,
  samplePuzzleGridFromRgba,
  stabilizeDetectedFaceFrames,
} from '../logic/cameraDetection';
import {
  getGuidedScanFaces,
  getPaletteForFamily,
  validateMultiFaceScan,
} from '../logic/cubeStateSolver';
import { getSupportedSizesForFamily } from '../logic/puzzleNotation';
import { buildPuzzleFaceGeometry, pointsToSvgString } from '../logic/puzzleFaceGeometry';
import {
  computeFaceTurnTransition,
  createFaceTurnGuard,
  evaluateTurnGuardForFrame,
  FACE_TURN_COOLDOWN_MS,
  FaceTurnGuardState,
  FaceTurnTransition,
  getGridAnimationClass,
  getNextGuidedFaceIndex,
  getTurnGuardCooldownState,
  isScanReadyForInlineConfirm,
} from '../logic/cameraScanTour';
import { PuzzleFaceGridSvg } from './PuzzleFaceGridSvg';
import { ScannerPuzzle3D } from './ScannerPuzzle3D';
import { buildSampleScannedFaces } from '../logic/scannedPuzzleSolver';
import {
  getMediaPermissionState,
  saveMediaPermissionState,
  shouldAutoOpenMediaPrompt,
} from '../logic/deviceAndPermissions';

export interface ScannedFaceBatchItem {
  faceIndex: number;
  normal: [number, number, number];
  hexGrid: string[][];
  cellColors: Record<string, string>;
}

interface CameraModeModalProps {
  family: PuzzleFamily;
  size: number;
  onChangeFamily: (family: PuzzleFamily) => void;
  onChangeSize: (size: number) => void;
  onClose: () => void;
  onLaunchScannedPuzzle?: (
    mode: 'manual' | 'auto' | 'step',
    suggestedMoves: string[],
    options?: { isUniform?: boolean; scannedFaces?: ScannedFaceBatchItem[] }
  ) => void;
  onApplyFaceToColorMode?: (hexGrid: string[][], cellColors?: Record<string, string>) => void;
  onApplyMultiFaceToColorMode?: (faces: ScannedFaceBatchItem[]) => void;
  onConfirmFullScan?: (faces: ScannedFaceBatchItem[]) => void;
  onStartInspection?: (faces: ScannedFaceBatchItem[]) => void;
  onSwitchToColorMode?: () => void;
}

const CAMERA_FAMILIES: Array<{ id: PuzzleFamily; label: string }> = [
  { id: 'cube', label: 'Cube' },
  { id: 'mirror', label: 'Mirror Cube' },
  { id: 'pyraminx', label: 'Pyraminx' },
  { id: 'megaminx', label: 'Megaminx' },
  { id: 'skewb', label: 'Skewb' },
  { id: 'axis', label: 'Axis Cube' },
];

export const CameraModeModal: React.FC<CameraModeModalProps> = ({
  family,
  size,
  onChangeFamily,
  onChangeSize,
  onClose,
  onLaunchScannedPuzzle,
  onConfirmFullScan,
  onStartInspection,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reticleWrapRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSigRef = useRef<string>('');
  const stabilityRef = useRef<number>(0);
  const frameHistoryRef = useRef<GridScanAnalysis[]>([]);
  const appliedExposureCompRef = useRef<number | null>(null);
  const turnGuardRef = useRef<FaceTurnGuardState>(createFaceTurnGuard(''));

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);

  const [frameDiag, setFrameDiag] = useState<FrameDiagnostics | null>(null);
  const [stabilityPct, setStabilityPct] = useState(0);
  const [lockedFace, setLockedFace] = useState(false);
  const [waitingForCubeTurn, setWaitingForCubeTurn] = useState(false);
  const [turnCooldownSec, setTurnCooldownSec] = useState(0);
  const [detectedCells, setDetectedCells] = useState<DetectedCell[][] | null>(null);
  const [detectedFlat, setDetectedFlat] = useState<DetectedCell[] | null>(null);
  const [gridEditedManually, setGridEditedManually] = useState(false);
  const [localConfidence, setLocalConfidence] = useState<number>(0);
  const [scanError, setScanError] = useState('');
  const [showHelpTip, setShowHelpTip] = useState(false);

  const guidedFaces = useMemo(() => getGuidedScanFaces(family), [family]);
  const [scanFaceIdx, setScanFaceIdx] = useState(0);
  const [scannedFaces, setScannedFaces] = useState<
    Record<number, { hexGrid: string[][]; cellColors: Record<string, string> }>
  >({});
  const [turnTransition, setTurnTransition] = useState<FaceTurnTransition | null>(null);

  const palette = useMemo(() => getPaletteForFamily(family), [family]);
  const supportedSizes = useMemo(() => getSupportedSizesForFamily(family), [family]);
  const gridPreviewSize = Math.min(size, 6);

  // Close cleanly on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Reset scan state cleanly when family or size changes
  useEffect(() => {
    setScanFaceIdx(0);
    setScannedFaces({});
    setTurnTransition(null);
    setLockedFace(false);
    setWaitingForCubeTurn(false);
    setTurnCooldownSec(0);
    setDetectedCells(null);
    setDetectedFlat(null);
    setScanError('');
    setGridEditedManually(false);
    setLocalConfidence(0);
    setStabilityPct(0);
    stabilityRef.current = 0;
    lastSigRef.current = '';
    frameHistoryRef.current = [];
    turnGuardRef.current = createFaceTurnGuard('');
  }, [family, size]);

  // Smooth 3-second post-scan turn countdown ticker so UI stays accurate even between video frames
  useEffect(() => {
    if (!waitingForCubeTurn) {
      setTurnCooldownSec(0);
      return;
    }
    const updateTick = () => {
      const state = getTurnGuardCooldownState(turnGuardRef.current, Date.now());
      setTurnCooldownSec(state.remainingSeconds);
    };
    updateTick();
    const tickTimer = window.setInterval(updateTick, 100);
    return () => clearInterval(tickTimer);
  }, [waitingForCubeTurn, scanFaceIdx]);

  const getOffscreenCanvas = () => {
    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas');
      // Preserve enough source pixels for small stickers and high-order puzzles.
      // The previous 240px downscale could erase color detail before sampling.
      offscreenCanvasRef.current.width = 480;
      offscreenCanvasRef.current.height = 480;
    }
    return offscreenCanvasRef.current;
  };

  // Offline-first scanner: camera/photo pixels are read in a local canvas and
  // classified by cameraDetection.ts. This path does not upload images or call an API.
  const sampleFromSource = useCallback(
    (source: HTMLVideoElement | HTMLImageElement, srcW: number, srcH: number) => {
      const sampleCanvas = getOffscreenCanvas();
      const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (!sCtx || srcW <= 0 || srcH <= 0) return null;

      let sx = 0;
      let sy = 0;
      let sSide = Math.min(srcW, srcH);

      if (source instanceof HTMLVideoElement) {
        const videoRect = source.getBoundingClientRect();
        const reticleRect = reticleWrapRef.current?.getBoundingClientRect();
        if (
          videoRect.width > 20 &&
          videoRect.height > 20 &&
          reticleRect &&
          reticleRect.width > 16 &&
          reticleRect.height > 16
        ) {
          const coverScale = Math.max(videoRect.width / srcW, videoRect.height / srcH);
          const drawnW = srcW * coverScale;
          const drawnH = srcH * coverScale;
          const offsetX = (videoRect.width - drawnW) / 2;
          const offsetY = (videoRect.height - drawnH) / 2;
          const squareSide = Math.min(reticleRect.width, reticleRect.height);
          const relX =
            reticleRect.left + (reticleRect.width - squareSide) / 2 - videoRect.left;
          const relY =
            reticleRect.top + (reticleRect.height - squareSide) / 2 - videoRect.top;
          const rawSide = squareSide / coverScale;
          sSide = Math.max(24, Math.min(rawSide, srcW, srcH));
          sx = Math.max(0, Math.min(srcW - sSide, (relX - offsetX) / coverScale));
          sy = Math.max(0, Math.min(srcH - sSide, (relY - offsetY) / coverScale));
        } else {
          sSide = Math.min(srcW, srcH) * 0.74;
          sx = (srcW - sSide) / 2;
          sy = (srcH - sSide) / 2;
        }
      } else {
        sSide = Math.min(srcW, srcH) * 0.74;
        sx = (srcW - sSide) / 2;
        sy = (srcH - sSide) / 2;
      }

      sCtx.clearRect(0, 0, sampleCanvas.width, sampleCanvas.height);
      sCtx.drawImage(source, sx, sy, sSide, sSide, 0, 0, sampleCanvas.width, sampleCanvas.height);
      const imgData = sCtx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height);
      // Only live video frames should drive camera exposure compensation.
      // Uploaded/sample images are analyzed, but must not change the active camera.
      if (source instanceof HTMLVideoElement) {
        setFrameDiag(
          computeFrameDiagnostics(imgData.data, sampleCanvas.width, sampleCanvas.height, 1.0)
        );
      }
      return samplePuzzleGridFromRgba(
        imgData.data,
        sampleCanvas.width,
        sampleCanvas.height,
        size,
        family,
        1.0,
        undefined,
        true
      );
    },
    [family, size]
  );

  const startCamera = useCallback(
    async (
      forceManual: boolean = true,
      requestedFacing: 'environment' | 'user' = facingMode
    ) => {
      setCameraError('');
      setCameraReady(false);
      setTorchEnabled(false);
      setTorchSupported(false);
      streamRef.current?.getTracks().forEach((t) => t.stop());

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera unavailable in this browser. Upload a puzzle photo or tap Sample Face.'
        );
        return;
      }

      if (!forceManual) {
        let permStatus = getMediaPermissionState().cameraStatus;
        if (navigator.permissions?.query) {
          try {
            const p = await navigator.permissions.query({ name: 'camera' as PermissionName });
            if (p.state === 'denied') permStatus = 'denied';
            else if (p.state === 'granted') permStatus = 'granted';
          } catch {
            // ignore
          }
        }
        if (!shouldAutoOpenMediaPrompt(permStatus)) {
          setCameraError(
            'Camera access is blocked. Allow camera permission, upload a photo, or tap Sample Face.'
          );
          return;
        }
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        saveMediaPermissionState({ initialPromptDone: true, cameraStatus: 'granted' });
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        appliedExposureCompRef.current = null;
        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities() as MediaTrackCapabilities & {
              torch?: boolean;
              focusMode?: string[];
              exposureMode?: string[];
              whiteBalanceMode?: string[];
            };
            setTorchSupported(Boolean(caps?.torch));

            // Ask supported devices to keep focus, exposure and white balance continuous.
            // These are capability-gated, best-effort constraints: unsupported browsers
            // keep their native camera defaults and the scanner continues normally.
            const continuous: MediaTrackConstraintSet[] = [];
            if (caps.focusMode?.includes('continuous')) {
              continuous.push({ focusMode: { ideal: 'continuous' } } as MediaTrackConstraintSet);
            }
            if (caps.exposureMode?.includes('continuous')) {
              continuous.push({ exposureMode: { ideal: 'continuous' } } as MediaTrackConstraintSet);
            }
            if (caps.whiteBalanceMode?.includes('continuous')) {
              continuous.push({ whiteBalanceMode: { ideal: 'continuous' } } as MediaTrackConstraintSet);
            }
            if (continuous.length > 0) {
              void track.applyConstraints({ advanced: continuous }).catch(() => {});
            }
          } catch {
            setTorchSupported(false);
          }
        }
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = stream;
          await vid.play().catch(() => {});
          if (vid.videoWidth > 0) {
            setCameraReady(true);
          }
        }
      } catch (err) {
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          saveMediaPermissionState({ initialPromptDone: true, cameraStatus: 'denied' });
        }
        setCameraError(
          'No camera detected or permission denied. Upload a photo or tap Sample Face.'
        );
      }
    },
    [facingMode]
  );

  useEffect(() => {
    void startCamera(false, facingMode);
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [startCamera, facingMode]);

  // Nudge exposure only when the lighting state changes. This is optional and
  // capability-gated; it prevents very dark frames from relying entirely on digital lift.
  useEffect(() => {
    if (!cameraReady || !frameDiag) return;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return;

    try {
      const caps = track.getCapabilities() as MediaTrackCapabilities & {
        exposureCompensation?: { min?: number; max?: number; step?: number };
      };
      const range = caps.exposureCompensation;
      if (!range || typeof range.min !== 'number' || typeof range.max !== 'number') return;

      let target: number;
      if (frameDiag.status === 'too-dark') target = 1.5;
      else if (frameDiag.status === 'low-light') target = 0.75;
      else if (frameDiag.status === 'glare' || frameDiag.status === 'overexposed') target = -0.5;
      else if (frameDiag.avgLuminance >= 160) target = 0;
      else return; // Hysteresis: keep a helpful low-light boost instead of hunting around the threshold.
      target = Math.max(range.min, Math.min(range.max, target));
      if (appliedExposureCompRef.current !== null && Math.abs(appliedExposureCompRef.current - target) < 0.01) {
        return;
      }
      appliedExposureCompRef.current = target;
      void track.applyConstraints({
        advanced: [
          { exposureCompensation: { ideal: target } } as MediaTrackConstraintSet,
        ],
      }).catch(() => {
        appliedExposureCompRef.current = null;
      });
    } catch {
      // Exposure compensation is not exposed consistently across browsers.
    }
  }, [cameraReady, frameDiag?.status, frameDiag?.avgLuminance]);

  const handleToggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchEnabled;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchEnabled(next);
    } catch {
      setTorchSupported(false);
    }
  }, [torchEnabled]);

  // Immediate ASolver-style live scanning loop with post-NEXT face-turn guard
  useEffect(() => {
    if (!cameraReady || cameraError || lockedFace || gridEditedManually || stabilityPct >= 100) {
      return;
    }
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      const analysis = sampleFromSource(video, video.videoWidth, video.videoHeight);
      if (!analysis) return;

      const guardCheck = evaluateTurnGuardForFrame({
        guard: turnGuardRef.current,
        incomingSignature: analysis.signature,
        isLikelyPuzzle: analysis.isLikelyPuzzle,
      });
      turnGuardRef.current = guardCheck.nextGuard;

      if (guardCheck.waitingForTurn || !guardCheck.acceptFrame) {
        const cooldownState = getTurnGuardCooldownState(turnGuardRef.current, Date.now());
        stabilityRef.current = 0;
        lastSigRef.current = '';
        frameHistoryRef.current = [];
        setTurnCooldownSec(cooldownState.remainingSeconds);
        setWaitingForCubeTurn(guardCheck.waitingForTurn);
        setDetectedCells(null);
        setDetectedFlat(null);
        setLocalConfidence(0);
        setStabilityPct(0);
        return;
      }

      setTurnCooldownSec(0);
      setWaitingForCubeTurn(false);

      if (!analysis.isLikelyPuzzle) {
        stabilityRef.current = 0;
        lastSigRef.current = '';
        frameHistoryRef.current = [];
        setDetectedCells(null);
        setDetectedFlat(null);
        setLocalConfidence(0);
        setStabilityPct(0);
        return;
      }

      const stabilized = stabilizeDetectedFaceFrames(frameHistoryRef.current, analysis);
      frameHistoryRef.current = [...frameHistoryRef.current.slice(-4), analysis];

      setDetectedCells(stabilized.cells);
      setDetectedFlat(stabilized.cellsFlat);
      setLocalConfidence(stabilized.averageConfidence);

      if (stabilized.signature === lastSigRef.current || stabilized.matchRatio >= 0.72) {
        lastSigRef.current = stabilized.signature;
        stabilityRef.current = Math.min(3, stabilityRef.current + 1);
      } else {
        lastSigRef.current = stabilized.signature;
        stabilityRef.current = Math.max(1, stabilityRef.current);
      }

      const pct = Math.min(100, Math.round((stabilityRef.current / 3) * 100));
      setStabilityPct(pct);
      if (stabilityRef.current >= 3) {
        setLockedFace(true);
      }
    }, 190);

    return () => clearInterval(timer);
  }, [cameraError, cameraReady, gridEditedManually, lockedFace, sampleFromSource, stabilityPct]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setScanError('Camera frame not ready yet — upload a photo or tap Sample Face.');
      return;
    }
    const analysis = sampleFromSource(video, video.videoWidth, video.videoHeight);
    if (!analysis) return;
    turnGuardRef.current = createFaceTurnGuard('');
    setWaitingForCubeTurn(false);
    setTurnCooldownSec(0);
    setScanError('');
    setGridEditedManually(false);
    setDetectedCells(analysis.cells);
    setDetectedFlat(analysis.cellsFlat);
    setLocalConfidence(analysis.averageConfidence);
    stabilityRef.current = 3;
    setStabilityPct(100);
    setLockedFace(true);
  };

  const handleRetakeCurrentFace = () => {
    turnGuardRef.current = createFaceTurnGuard('');
    setWaitingForCubeTurn(false);
    setTurnCooldownSec(0);
    setLockedFace(false);
    setDetectedCells(null);
    setDetectedFlat(null);
    setScanError('');
    setGridEditedManually(false);
    setLocalConfidence(0);
    stabilityRef.current = 0;
    setStabilityPct(0);
    lastSigRef.current = '';
    frameHistoryRef.current = [];
  };

  const handleLoadSampleFace = () => {
    turnGuardRef.current = createFaceTurnGuard('');
    setWaitingForCubeTurn(false);
    setTurnCooldownSec(0);
    setScanError('');
    setGridEditedManually(false);
    const n = Math.max(2, Math.min(10, Math.round(size)));
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 480, 480);

    const box = 480 * 0.72;
    const start = (480 - box) / 2;
    const geom = buildPuzzleFaceGeometry(family, n);
    const activeFaceIndex = guidedFaces[scanFaceIdx]?.faceIndex ?? scanFaceIdx;
    const sampleSeed = buildSampleScannedFaces(family, n)[activeFaceIndex];
    geom.cells.forEach((cell, idx) => {
      const seededHex =
        sampleSeed?.cellColors[cell.id] ??
        sampleSeed?.hexGrid[cell.row]?.[cell.col] ??
        palette[(scanFaceIdx + idx) % palette.length].hex;
      ctx.beginPath();
      cell.points.forEach(([px, py], pIdx) => {
        const vx = start + ((px - 6) / 88) * box;
        const vy = start + ((py - 6) / 88) * box;
        if (pIdx === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();
      ctx.fillStyle = seededHex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
    });

    const imgData = ctx.getImageData(start, start, Math.round(box), Math.round(box));
    const analysis = samplePuzzleGridFromRgba(
      imgData.data,
      Math.round(box),
      Math.round(box),
      n,
      family,
      1.0,
      undefined,
      true
    );
    setDetectedCells(analysis.cells);
    setDetectedFlat(analysis.cellsFlat);
    setLocalConfidence(analysis.averageConfidence);
    setStabilityPct(100);
    stabilityRef.current = 3;
    setLockedFace(true);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const img = new Image();
        img.onload = () => {
          const analysis = sampleFromSource(img, img.width, img.height);
          if (!analysis) return;
          turnGuardRef.current = createFaceTurnGuard('');
          setWaitingForCubeTurn(false);
          setTurnCooldownSec(0);
          setScanError('');
          setGridEditedManually(false);
          setDetectedCells(analysis.cells);
          setDetectedFlat(analysis.cellsFlat);
          setLocalConfidence(analysis.averageConfidence);
          stabilityRef.current = 3;
          setStabilityPct(100);
          setLockedFace(true);
        };
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const buildDefaultDetectedForActiveFace = useCallback((): DetectedCell[][] => {
    const geom = buildPuzzleFaceGeometry(family, size);
    const defaultOpt = palette[scanFaceIdx % palette.length] ?? palette[0];
    const rowMap = new Map<number, DetectedCell[]>();
    for (const cell of geom.cells) {
      const dc: DetectedCell = {
        row: cell.row,
        col: cell.col,
        cellId: cell.id,
        role: cell.role,
        key: defaultOpt.key,
        label: defaultOpt.label,
        hex: defaultOpt.hex,
        rgb: [255, 255, 255],
        confidence: 1,
      };
      const b = rowMap.get(cell.row);
      if (b) b.push(dc);
      else rowMap.set(cell.row, [dc]);
    }
    return Array.from(rowMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, list]) => list.sort((a, b) => a.col - b.col));
  }, [family, palette, scanFaceIdx, size]);

  // Direct tap-to-cycle color right on the 3D puzzle
  const handleStickerTap = useCallback(
    (guidedIdx: number, row: number, col: number, cellId: string) => {
      if (guidedIdx === scanFaceIdx) {
        const sourceGrid = detectedCells ?? buildDefaultDetectedForActiveFace();
        setGridEditedManually(true);
        setLockedFace(true);
        setStabilityPct(100);
        const updatedGrid = sourceGrid.map((r) =>
          r.map((cell) => {
            const matches =
              (cellId && cell.cellId === cellId) || (cell.row === row && cell.col === col);
            if (!matches) return cell;
            const curIdx = palette.findIndex(
              (p) => p.key === cell.key || p.hex.toLowerCase() === cell.hex.toLowerCase()
            );
            const nextOption = palette[(curIdx + 1) % palette.length];
            return {
              ...cell,
              key: nextOption.key,
              label: nextOption.label,
              hex: nextOption.hex,
            };
          })
        );
        const updatedFlat = updatedGrid.flat();
        setDetectedCells(updatedGrid);
        setDetectedFlat(updatedFlat);

        if (scannedFaces[scanFaceIdx]) {
          const hexGrid = updatedGrid.map((r) => r.map((c) => c.hex));
          const snapshotColors: Record<string, string> = {};
          for (const c of updatedFlat) {
            if (c.cellId) snapshotColors[c.cellId] = c.hex;
            snapshotColors[`${c.row}-${c.col}`] = c.hex;
          }
          setScannedFaces((prev) => ({
            ...prev,
            [scanFaceIdx]: { hexGrid, cellColors: snapshotColors },
          }));
        }
        return;
      }

      // Allow editing any previously saved face directly by tapping it on the orbited 3D puzzle
      const saved = scannedFaces[guidedIdx];
      if (!saved) return;
      const geom = buildPuzzleFaceGeometry(family, size);
      const nextCellColors = { ...saved.cellColors };
      const nextHexGrid = saved.hexGrid.map((r) => [...r]);
      const targetCell = geom.cells.find(
        (c) => (cellId && c.id === cellId) || (c.row === row && c.col === col)
      );
      if (targetCell) {
        const curHex =
          nextCellColors[targetCell.id] ??
          nextCellColors[`${targetCell.row}-${targetCell.col}`] ??
          nextHexGrid[targetCell.row]?.[targetCell.col] ??
          palette[0].hex;
        const curIdx = palette.findIndex((p) => p.hex.toLowerCase() === curHex.toLowerCase());
        const nextOpt = palette[(curIdx + 1) % palette.length];
        nextCellColors[targetCell.id] = nextOpt.hex;
        nextCellColors[`${targetCell.row}-${targetCell.col}`] = nextOpt.hex;
        if (nextHexGrid[targetCell.row] && targetCell.col < nextHexGrid[targetCell.row].length) {
          nextHexGrid[targetCell.row][targetCell.col] = nextOpt.hex;
        }
        setScannedFaces((prev) => ({
          ...prev,
          [guidedIdx]: { hexGrid: nextHexGrid, cellColors: nextCellColors },
        }));
      }
    },
    [buildDefaultDetectedForActiveFace, detectedCells, family, palette, scanFaceIdx, scannedFaces, size]
  );

  const buildSavedFaceCellsFromBatch = useCallback(
    (saved: { hexGrid: string[][]; cellColors: Record<string, string> }): {
      cells: DetectedCell[][];
      flat: DetectedCell[];
    } => {
      const geom = buildPuzzleFaceGeometry(family, size);
      const rowMap = new Map<number, DetectedCell[]>();
      const flat: DetectedCell[] = [];
      for (const geoCell of geom.cells) {
        const hex =
          saved.cellColors[geoCell.id] ||
          saved.cellColors[`${geoCell.row}-${geoCell.col}`] ||
          saved.hexGrid[geoCell.row]?.[geoCell.col] ||
          palette[0].hex;
        const matched =
          palette.find((p) => p.hex.toLowerCase() === hex.toLowerCase()) ?? palette[0];
        const dc: DetectedCell = {
          row: geoCell.row,
          col: geoCell.col,
          cellId: geoCell.id,
          role: geoCell.role,
          key: matched.key,
          label: matched.label,
          hex: matched.hex,
          rgb: [255, 255, 255],
          confidence: 0.99,
        };
        flat.push(dc);
        const b = rowMap.get(geoCell.row);
        if (b) b.push(dc);
        else rowMap.set(geoCell.row, [dc]);
      }
      const cells = Array.from(rowMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, list]) => list.sort((a, b) => a.col - b.col));
      return { cells, flat };
    },
    [family, palette, size]
  );

  const navigateToFace = useCallback(
    (
      targetIdx: number,
      savedFacesMap: Record<number, { hexGrid: string[][]; cellColors: Record<string, string> }> = scannedFaces,
      sourceSignature?: string
    ) => {
      const prevFace = guidedFaces[scanFaceIdx];
      const nextFace = guidedFaces[targetIdx];
      const effectivePrevSig =
        sourceSignature ??
        detectedFlat?.map((c) => c.key).join('') ??
        detectedCells?.flat().map((c) => c.key).join('') ??
        '';

      setTurnTransition(computeFaceTurnTransition(prevFace, nextFace, family));
      setScanFaceIdx(targetIdx);
      setLockedFace(false);
      setScanError('');
      setGridEditedManually(false);
      stabilityRef.current = 0;
      setStabilityPct(0);
      lastSigRef.current = '';
      frameHistoryRef.current = [];

      const existingSaved = savedFacesMap[targetIdx];
      if (existingSaved) {
        turnGuardRef.current = createFaceTurnGuard('');
        setWaitingForCubeTurn(false);
        setTurnCooldownSec(0);
        const loaded = buildSavedFaceCellsFromBatch(existingSaved);
        setDetectedCells(loaded.cells);
        setDetectedFlat(loaded.flat);
        setLocalConfidence(0.99);
        setLockedFace(true);
        setStabilityPct(100);
      } else {
        const shouldGuardTurn = targetIdx !== scanFaceIdx && effectivePrevSig.length > 0;
        turnGuardRef.current = createFaceTurnGuard(
          shouldGuardTurn ? effectivePrevSig : '',
          Date.now(),
          FACE_TURN_COOLDOWN_MS
        );
        setWaitingForCubeTurn(shouldGuardTurn);
        setTurnCooldownSec(shouldGuardTurn ? FACE_TURN_COOLDOWN_MS / 1000 : 0);
        setDetectedCells(null);
        setDetectedFlat(null);
        setLocalConfidence(0);
      }
    },
    [buildSavedFaceCellsFromBatch, detectedCells, detectedFlat, family, guidedFaces, scanFaceIdx, scannedFaces]
  );

  const handleConfirmFaceAndNext = useCallback(() => {
    const activeCells = detectedCells;
    if (!activeCells) return;
    const hexGrid = activeCells.map((r) => r.map((c) => c.hex));
    const snapshotColors: Record<string, string> = {};
    const flatCells = activeCells.flat();
    for (const c of flatCells) {
      if (c.cellId) snapshotColors[c.cellId] = c.hex;
      snapshotColors[`${c.row}-${c.col}`] = c.hex;
    }
    const sourceSig =
      detectedFlat?.map((c) => c.key).join('') ?? flatCells.map((c) => c.key).join('');

    const updatedFaces = {
      ...scannedFaces,
      [scanFaceIdx]: { hexGrid, cellColors: snapshotColors },
    };
    setScannedFaces(updatedFaces);

    const savedIndices = new Set(Object.keys(updatedFaces).map((k) => Number(k)));
    if (savedIndices.size >= guidedFaces.length) {
      turnGuardRef.current = createFaceTurnGuard('');
      setWaitingForCubeTurn(false);
      setTurnCooldownSec(0);
      setLockedFace(true);
      setStabilityPct(100);
      return;
    }

    const nextIdx = getNextGuidedFaceIndex(scanFaceIdx, guidedFaces.length, savedIndices);
    navigateToFace(nextIdx, updatedFaces, sourceSig);
  }, [detectedCells, detectedFlat, guidedFaces.length, navigateToFace, scanFaceIdx, scannedFaces]);

  const buildScannedFaceBatch = useCallback((): ScannedFaceBatchItem[] => {
    const merged: Record<number, { hexGrid: string[][]; cellColors: Record<string, string> }> = {
      ...scannedFaces,
    };
    if (detectedCells && !merged[scanFaceIdx]) {
      const hexGrid = detectedCells.map((r) => r.map((c) => c.hex));
      const snapshotColors: Record<string, string> = {};
      for (const c of detectedCells.flat()) {
        if (c.cellId) snapshotColors[c.cellId] = c.hex;
        snapshotColors[`${c.row}-${c.col}`] = c.hex;
      }
      merged[scanFaceIdx] = { hexGrid, cellColors: snapshotColors };
    }
    return Object.entries(merged)
      .map(([idxStr, item]) => {
        const idx = Number(idxStr);
        const face = guidedFaces[idx];
        if (!face) return null;
        return {
          faceIndex: idx,
          normal: face.normal,
          hexGrid: item.hexGrid,
          cellColors: item.cellColors,
        };
      })
      .filter((x): x is ScannedFaceBatchItem => Boolean(x));
  }, [detectedCells, guidedFaces, scanFaceIdx, scannedFaces]);

  const savedBatchForValidation = useMemo(() => {
    return Object.entries(scannedFaces)
      .map(([idxStr, item]) => {
        const idx = Number(idxStr);
        const face = guidedFaces[idx];
        if (!face) return null;
        return {
          faceIndex: idx,
          shortCode: face.shortCode,
          label: face.label,
          normal: face.normal,
          hexGrid: item.hexGrid,
          cellColors: item.cellColors,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [guidedFaces, scannedFaces]);

  const scanValidation = useMemo(
    () => validateMultiFaceScan(family, size, savedBatchForValidation),
    [family, size, savedBatchForValidation]
  );

  const handleSolveFullScan = () => {
    const batch = buildScannedFaceBatch();
    if (batch.length === 0) return;
    if (onConfirmFullScan) {
      onConfirmFullScan(batch);
    } else if (onStartInspection) {
      onStartInspection(batch);
    } else if (onLaunchScannedPuzzle) {
      onLaunchScannedPuzzle('auto', [], { scannedFaces: batch });
    }
  };

  const handleRestartAll = () => {
    setScanFaceIdx(0);
    setScannedFaces({});
    setTurnTransition(null);
    handleRetakeCurrentFace();
  };

  const currentGuideFace = guidedFaces[scanFaceIdx] ?? guidedFaces[0];
  const savedFaceCount = Object.keys(scannedFaces).length;
  const allFacesConfirmed = guidedFaces.length > 0 && savedFaceCount >= guidedFaces.length;
  const inlineConfirmReady = isScanReadyForInlineConfirm({
    stabilityPct,
    hasCapturedFrame: lockedFace,
    hasDetectedCells: Boolean(detectedCells),
  });
  const canRestart = savedFaceCount > 0 || Boolean(detectedCells);
  const showSolveCta = allFacesConfirmed && scanValidation.valid;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-mode-title"
      className="fixed inset-0 z-40 flex items-center justify-center sm:p-4 bg-black/85"
    >
      <div className="w-full h-[100dvh] sm:h-[min(92dvh,760px)] sm:max-w-4xl sm:rounded-2xl border border-slate-800 bg-[#070b14] shadow-2xl flex flex-col overflow-hidden">
        {/* Clean Top Bar */}
        <header className="shrink-0 px-3 py-2 border-b border-slate-800/80 bg-[#0b1120] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to Puzzle"
              className="w-8 h-8 rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <h2 id="camera-mode-title" className="sr-only">
              Camera Scanner · {size}×{size} {family}
            </h2>
            <select
              aria-label="Camera Mode Puzzle Family"
              data-testid="camera-family-select"
              value={family}
              onChange={(e) => onChangeFamily(e.target.value as PuzzleFamily)}
              className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {CAMERA_FAMILIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Camera Mode Puzzle Size"
              data-testid="camera-size-select"
              value={size}
              onChange={(e) => onChangeSize(Number(e.target.value))}
              className="min-h-[34px] px-2 rounded-lg bg-slate-900 border border-slate-700 font-mono-tabular text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {supportedSizes.map((s) => (
                <option key={s} value={s}>
                  {s}×{s}
                </option>
              ))}
            </select>
            <span
              data-testid="camera-offline-badge"
              aria-label="Offline camera scan. Images are processed on this device and are not uploaded."
              title="Offline scan · camera frames are processed on this device and are not uploaded"
              className="h-7 px-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 inline-flex items-center gap-1.5 text-[9px] sm:text-[10px] font-extrabold tracking-wide whitespace-nowrap"
            >
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">OFFLINE SCAN</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!cameraError && (
              <button
                type="button"
                data-testid="camera-flip-btn"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  void startCamera(true, next);
                }}
                title="Switch Camera"
                className="h-8 px-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <SwitchCamera className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                <span className="hidden xs:inline">{facingMode === 'environment' ? 'Rear' : 'Front'}</span>
              </button>
            )}
            {!cameraError && torchSupported && (
              <button
                type="button"
                data-testid="camera-torch-btn"
                aria-pressed={torchEnabled}
                onClick={() => void handleToggleTorch()}
                title="Toggle Flashlight"
                className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                  torchEnabled
                    ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400'
                }`}
              >
                <Flashlight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Camera Scanner"
              className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* ASolver-Style Split Workspace: Camera Top/Left · Live 3D Puzzle Bottom/Right */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 grid-rows-[43%_57%] md:grid-rows-1 overflow-hidden">
          {/* Viewfinder Panel */}
          <section className="relative bg-black overflow-hidden flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-800/90">
            {cameraError ? (
              <div className="p-4 text-center space-y-2.5 max-w-xs z-10">
                <div className="mx-auto w-20 aspect-square">
                  <PuzzleFaceGridSvg
                    family={family}
                    size={gridPreviewSize}
                    variant="reticle"
                    locked={inlineConfirmReady}
                    testId="camera-alignment-reticle"
                  />
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">{cameraError}</p>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void startCamera(true)}
                    className="min-h-[34px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
                  >
                    Retry Camera
                  </button>
                  <button
                    type="button"
                    data-testid="camera-load-sample-btn"
                    onClick={handleLoadSampleFace}
                    className="min-h-[34px] px-3 rounded-lg bg-cyan-500/20 border border-cyan-400/50 hover:bg-cyan-500/30 text-xs font-semibold text-cyan-200 cursor-pointer"
                  >
                    Sample Face
                  </button>
                  <label className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Photo</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={() => setCameraReady(true)}
                  onCanPlay={() => setCameraReady(true)}
                  className="w-full h-full object-cover"
                />

                {/* Soft Frosted Mask + Shape-Matched Alignment Wireframe */}
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  style={{ containerType: 'size' }}
                  aria-hidden="true"
                >
                  <div
                    ref={reticleWrapRef}
                    data-testid="camera-alignment-reticle-wrap"
                    data-face-code={currentGuideFace?.shortCode}
                    data-puzzle-shape={family}
                    style={{ width: 'min(74cqw, 74cqh)', height: 'min(74cqw, 74cqh)' }}
                    className="relative shrink-0"
                  >
                    <svg
                      viewBox="0 0 100 100"
                      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                      aria-hidden="true"
                    >
                      <defs>
                        <mask id="kubik-asolver-mask">
                          <rect x="-400" y="-400" width="900" height="900" fill="white" />
                          <polygon
                            points={pointsToSvgString(
                              buildPuzzleFaceGeometry(family, gridPreviewSize).outlinePolygon
                            )}
                            fill="black"
                          />
                        </mask>
                      </defs>
                      <rect
                        x="-400"
                        y="-400"
                        width="900"
                        height="900"
                        fill="rgba(4, 8, 18, 0.5)"
                        mask="url(#kubik-asolver-mask)"
                      />
                    </svg>
                    <div
                      key={`reticle-${family}-${scanFaceIdx}`}
                      className={`w-full h-full ${getGridAnimationClass(turnTransition)}`}
                    >
                      <PuzzleFaceGridSvg
                        family={family}
                        size={gridPreviewSize}
                        variant="reticle"
                        locked={inlineConfirmReady}
                        testId="camera-alignment-reticle"
                      />
                    </div>
                  </div>
                </div>

              </>
            )}

            {/* Top-Left ? Help Button */}
            <button
              type="button"
              data-testid="camera-help-toggle"
              aria-expanded={showHelpTip}
              onClick={() => setShowHelpTip((v) => !v)}
              title="Scanning Help"
              className="absolute top-2.5 left-2.5 z-20 w-8 h-8 rounded-full bg-slate-950/80 border border-slate-700/80 hover:border-cyan-400 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            </button>

            {/* Top-Right RESTART ↻ */}
            {canRestart && (
              <button
                type="button"
                data-testid="camera-restart-btn"
                onClick={handleRestartAll}
                className="absolute top-2.5 right-2.5 z-20 h-8 px-3 rounded-lg bg-slate-950/85 border border-slate-700 hover:border-cyan-400 text-[11px] font-extrabold tracking-wider text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>RESTART</span>
                <RotateCcw className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
              </button>
            )}

            {/* Unified Bottom Viewfinder Bar (Prevents badge overlap on Megaminx & narrow viewports) */}
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="camera-active-face-label"
                  className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-700/90 text-[11px] font-bold text-white whitespace-nowrap"
                >
                  Face {scanFaceIdx + 1}/{guidedFaces.length} · {currentGuideFace?.label ?? 'Front'}
                </span>
                {inlineConfirmReady ? (
                  <span
                    data-testid="camera-locked-badge"
                    className="px-2 py-1 rounded-lg bg-emerald-500/90 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span>LOCKED</span>
                  </span>
                ) : waitingForCubeTurn && !cameraError ? (
                  <span
                    data-testid="camera-waiting-turn-badge"
                    className="px-2 py-1 rounded-lg bg-cyan-500/90 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <RotateCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {turnTransition && turnTransition.angleDeg !== 0
                        ? `${turnTransition.shortDirection} → ${currentGuideFace?.shortCode ?? ''}`
                        : `Show ${currentGuideFace?.label ?? 'Next Face'}`}
                      {turnCooldownSec > 0 ? ` · ${turnCooldownSec.toFixed(1)}s` : ''}
                    </span>
                  </span>
                ) : (
                  !cameraError &&
                  stabilityPct > 0 && (
                    <span
                      data-testid="camera-stability-pct"
                      className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-mono-tabular text-[11px] font-bold whitespace-nowrap"
                    >
                      {stabilityPct}%
                    </span>
                  )
                )}
              </div>

              {!cameraError && (
                <div className="pointer-events-auto flex items-center gap-1.5 ml-auto">
                  <label
                    title="Upload Puzzle Photo"
                    className="h-8 px-2.5 rounded-lg bg-slate-950/80 border border-slate-700/80 hover:border-cyan-400 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Photo</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    data-testid="camera-load-sample-btn"
                    onClick={handleLoadSampleFace}
                    title="Load Sample Face"
                    className="h-8 px-2.5 rounded-lg bg-slate-950/80 border border-slate-700/80 hover:border-cyan-400 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                  >
                    Sample
                  </button>
                </div>
              )}
            </div>

            {/* Optional Lighting Hint (shown only for dark or glaring conditions) */}
            {!cameraError &&
              frameDiag &&
              (frameDiag.status === 'too-dark' || frameDiag.status === 'low-light' || frameDiag.status === 'glare' || frameDiag.status === 'overexposed') && (
                <div
                  data-testid="camera-lighting-diag"
                  className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 z-10 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-amber-400/45 text-[11px] font-medium text-amber-200 whitespace-nowrap max-w-[90%] truncate"
                >
                  {frameDiag.hint}
                </div>
              )}

            {/* Help Tip Popover */}
            {showHelpTip && (
              <div className="absolute top-12 left-2.5 right-2.5 z-30 p-3 rounded-xl border border-cyan-400/45 bg-slate-950/95 text-xs text-slate-200 space-y-1.5 shadow-xl">
                <div className="flex items-center justify-between">
                  <strong className="text-cyan-200">How to Scan</strong>
                  <button
                    type="button"
                    onClick={() => setShowHelpTip(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Dismiss tip"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Align stickers inside the frame. Colors appear live on the 3D puzzle below. Tap
                  any 3D sticker to cycle/fix its color, then tap <strong>NEXT ↷</strong> to turn
                  to the next side.
                </p>
              </div>
            )}
          </section>

          {/* Interactive 3D ASolver Preview + Face Progress + Primary CTA */}
          <section className="flex flex-col min-h-0 bg-[#070b14]">
            {/* 3D Interactive Puzzle Canvas */}
            <div className="relative flex-1 min-h-0">
              <ScannerPuzzle3D
                family={family}
                size={size}
                guidedFaces={guidedFaces}
                activeFaceIdx={scanFaceIdx}
                scannedFaces={scannedFaces}
                liveCells={detectedCells}
                liveFlat={detectedFlat}
                locked={inlineConfirmReady}
                onStickerTap={handleStickerTap}
              />

              {/* Subtle Live Match / Edit Hint at Top-Right of 3D View */}
              <div className="pointer-events-none absolute top-2 right-2.5 left-2.5 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  {detectedCells
                    ? 'Tap any 3D sticker to fix color'
                    : waitingForCubeTurn
                    ? turnCooldownSec > 0
                      ? `Turn side-by-side to ${currentGuideFace?.label ?? 'next face'} (${currentGuideFace?.shortCode ?? ''}) · Ready in ${turnCooldownSec.toFixed(1)}s`
                      : `Rotate physical puzzle to ${currentGuideFace?.label ?? 'next face'} (${currentGuideFace?.shortCode ?? ''})`
                    : turnTransition?.instruction ?? 'Point camera at front face'}
                </span>
                {detectedCells && (
                  <span className="font-mono-tabular font-semibold text-cyan-300 shrink-0 ml-2">
                    {gridEditedManually ? 'Edited' : `${Math.round(localConfidence * 100)}%`}
                  </span>
                )}
              </div>
            </div>

            {/* Compact Face Chips Row */}
            <div className="shrink-0 px-2.5 pb-1.5 flex flex-wrap items-center justify-center gap-1">
              {guidedFaces.map((gf, idx) => {
                const isDone = Boolean(scannedFaces[idx]);
                const isCur = idx === scanFaceIdx;
                const hasIssue =
                  allFacesConfirmed &&
                  !scanValidation.valid &&
                  scanValidation.mistakes.some((m) => m.affectedFaceIndices.includes(idx));
                return (
                  <button
                    key={`${gf.shortCode}-${idx}`}
                    type="button"
                    data-testid={`camera-face-chip-${gf.shortCode}`}
                    onClick={() => navigateToFace(idx)}
                    className={`min-h-[24px] px-1.5 sm:px-2 rounded-md border font-mono-tabular text-[10px] sm:text-[11px] font-bold cursor-pointer shrink-0 ${
                      isCur
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : hasIssue
                        ? 'border-indigo-400/80 bg-indigo-500/20 text-indigo-200'
                        : isDone
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {gf.shortCode}
                    {hasIssue ? ' !' : isDone ? ' ✓' : ''}
                  </button>
                );
              })}
            </div>

            {/* Compact Validation Bar (only shown once all faces confirmed & mistakes exist, or all verified) */}
            {allFacesConfirmed && (
              <div
                data-testid="camera-all-confirmed-banner"
                className={`mx-3 mb-2 px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  scanValidation.valid
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-indigo-400/60 bg-indigo-950/45 text-indigo-100'
                }`}
              >
                {scanValidation.valid ? (
                  <span className="font-semibold flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                    <span>
                      All {guidedFaces.length}/{guidedFaces.length} faces verified!
                    </span>
                  </span>
                ) : (
                  <div
                    data-testid="camera-validation-mistakes"
                    className="flex items-center justify-between gap-2 w-full"
                  >
                    <span className="text-[11px] leading-snug truncate">
                      {scanValidation.mistakes[0]?.message}
                    </span>
                    {scanValidation.mistakes[0]?.affectedFaceIndices.length ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigateToFace(scanValidation.mistakes[0].affectedFaceIndices[0])
                        }
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[11px] font-bold text-cyan-100 cursor-pointer"
                      >
                        Fix{' '}
                        {guidedFaces[scanValidation.mistakes[0].affectedFaceIndices[0]]
                          ?.shortCode ?? 'Face'}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {scanError && (
              <p role="alert" className="px-3 pb-1 text-[11px] text-amber-300 text-center">
                {scanError}
              </p>
            )}

            {/* Pinned ASolver Bottom Action Bar */}
            <div className="shrink-0 px-3 py-2.5 border-t border-slate-800/80 bg-[#0b1120] flex items-center justify-between gap-2">
              {inlineConfirmReady ? (
                <button
                  type="button"
                  data-testid="camera-inline-retake"
                  onClick={handleRetakeCurrentFace}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retake</span>
                </button>
              ) : !cameraError ? (
                <button
                  type="button"
                  data-testid="camera-capture-btn"
                  onClick={handleCaptureFrame}
                  className="min-h-[42px] px-4 rounded-xl border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-bold text-cyan-200 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Capture</span>
                </button>
              ) : (
                <div className="text-[11px] text-slate-400 pl-1">
                  {savedFaceCount}/{guidedFaces.length} faces
                </div>
              )}

              {showSolveCta ? (
                <button
                  type="button"
                  data-testid="camera-confirm-full-scan-btn"
                  onClick={handleSolveFullScan}
                  className="flex-1 max-w-[230px] ml-auto min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-sm font-extrabold tracking-wide text-slate-950 cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-lg"
                >
                  <span>SOLVE</span>
                  <Check className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="camera-confirm-next-face"
                  disabled={!detectedCells}
                  onClick={handleConfirmFaceAndNext}
                  className="flex-1 max-w-[230px] ml-auto min-h-[44px] px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-sm font-extrabold tracking-wide text-slate-950 cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 shadow-lg transition-colors"
                >
                  <span>
                    {savedFaceCount >= guidedFaces.length - 1 && !scannedFaces[scanFaceIdx]
                      ? 'DONE'
                      : 'NEXT'}
                  </span>
                  <RotateCw className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
