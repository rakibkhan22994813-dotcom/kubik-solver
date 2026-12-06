import React, { useEffect, useState } from 'react';
import { Camera, Eye, Mic, Palette, X } from 'lucide-react';
import { VoiceCommandPhase } from './VoiceCommandHud';
import {
  ActiveOrbitCompanionType,
  AppSettings,
  BackgroundPreset,
  GlassOccupantType,
  OrbitCompanionType,
  PlayerRankInfo,
  PuzzleFamily,
  PuzzleStyle,
  ScrambleIntensity,
  StreakState,
  UserProfile,
  FormulaEntry,
} from '../types/kubik';
import {
  GLASS_OCCUPANT_META,
  PUZZLE_STYLE_META,
  normalizePuzzleStyles,
  pickNextRandomGlassOccupant,
} from '../logic/glassOccupants';
import {
  getAvailableTurnButtons,
  getMaxSliceDepth,
  getSupportedSizesForFamily,
} from '../logic/puzzleNotation';
import { ViewerFaceMapping } from '../logic/cameraOrientation';
import {
  getOrbitRadiusPct,
  normalizeOrbitCompanions,
  ORBIT_RADIUS_MAX,
  ORBIT_RADIUS_MIN,
  ORBIT_RADIUS_STEP,
} from '../logic/scannedPuzzleSolver';
import {
  DeviceFormFactor,
  detectDeviceFormFactor,
  shouldShowFaceTurnControls,
} from '../logic/deviceAndPermissions';

export interface ActiveSolveStepInfo {
  stage: string;
  formulaName: string;
  reason: string;
  notation: string;
  stepIndex: number;
  totalSteps: number;
}

export interface GuidedSolveStepInfo {
  stage: string;
  formulaName: string;
  worldNotation: string;
  viewerNotation: string;
  stepIndex: number;
  totalSteps: number;
  frontLabel: string;
}

interface LiveSolveTimerProps {
  elapsedMs: number;
  timerRunning?: boolean;
  getLiveElapsedMs?: () => number;
  moveCount: number;
}

const LiveSolveTimer: React.FC<LiveSolveTimerProps> = React.memo(
  ({ elapsedMs, timerRunning = false, getLiveElapsedMs, moveCount }) => {
    const timerSpanRef = React.useRef<HTMLSpanElement | null>(null);
    const tpsSpanRef = React.useRef<HTMLSpanElement | null>(null);

    useEffect(() => {
      const renderValues = (ms: number) => {
        const sec = ms / 1000;
        const tps = sec > 0.2 ? (moveCount / sec).toFixed(1) : '0.0';
        if (timerSpanRef.current) {
          timerSpanRef.current.textContent = `${sec.toFixed(2)}s`;
        }
        if (tpsSpanRef.current) {
          tpsSpanRef.current.textContent = `${moveCount} moves · ${tps} TPS`;
        }
      };

      renderValues(timerRunning && getLiveElapsedMs ? getLiveElapsedMs() : elapsedMs);
      if (!timerRunning || !getLiveElapsedMs) return;

      const id = window.setInterval(() => {
        renderValues(getLiveElapsedMs());
      }, 50);
      return () => window.clearInterval(id);
    }, [elapsedMs, timerRunning, getLiveElapsedMs, moveCount]);

    const initialSec = elapsedMs / 1000;
    const initialTps = initialSec > 0.2 ? (moveCount / initialSec).toFixed(1) : '0.0';

    return (
      <div className="flex items-baseline gap-2.5 sm:gap-4">
        <span
          ref={timerSpanRef}
          data-testid="live-timer"
          className="text-lg sm:text-3xl font-bold font-mono-tabular text-slate-50 leading-tight drop-shadow-[0_0_14px_rgba(34,211,238,0.22)]"
        >
          {initialSec.toFixed(2)}s
        </span>
        <span
          ref={tpsSpanRef}
          className="text-[11px] sm:text-xs font-mono-tabular text-cyan-200/85 whitespace-nowrap leading-tight"
        >
          {moveCount} moves · {initialTps} TPS
        </span>
      </div>
    );
  }
);

interface HudOverlayProps {
  profile: UserProfile | null;
  family: PuzzleFamily;
  size: number;
  intensity: ScrambleIntensity;
  settings: AppSettings;
  isOnline: boolean;
  elapsedMs: number;
  timerRunning?: boolean;
  getLiveElapsedMs?: () => number;
  moveCount: number;
  scrambleStepCount: number;
  scrambleNotation: string[];
  practiceFormula?: FormulaEntry | null;
  onDismissPracticeFormula?: () => void;
  streaks: StreakState;
  rankInfo: PlayerRankInfo;
  webXrSupported?: boolean;
  webXrActive?: boolean;
  onToggleWebXr?: () => void;
  canSolveAssist: boolean;
  queueActivity: 'idle' | 'scramble' | 'auto' | 'demo';
  activeSolveStep: ActiveSolveStepInfo | null;
  guidedStepInfo?: GuidedSolveStepInfo | null;
  onExitGuidedSolve?: () => void;
  inspectionActive?: boolean;
  inspectionChoosingMode?: boolean;
  hasPendingScannedInspection?: boolean;
  onInspectPendingScannedPuzzle?: () => void;
  inspectionUsedColors?: Array<{ key: string; hex: string }>;
  inspectionColors?: Array<{ key: string; label: string; hex: string }>;
  selectedPaintColor?: string;
  onSelectPaintColor?: (hex: string) => void;
  onCompleteInspection?: () => void;
  onCancelInspection?: () => void;
  onChooseInspectionSolveMode?: (mode: 'auto' | 'guided' | 'self') => void;
  viewerMapping?: ViewerFaceMapping;
  onChangeFamily: (family: PuzzleFamily) => void;
  onChangeSize: (size: number) => void;
  onChangeIntensity: (intensity: ScrambleIntensity) => void;
  onChangeBackground: (bg: BackgroundPreset) => void;
  onChangePuzzleStyle?: (style: PuzzleStyle) => void;
  onTogglePuzzleStyle?: (style: PuzzleStyle) => void;
  onChangeGlassOccupant?: (occupant: GlassOccupantType) => void;
  onChangeOrbitCompanion?: (orbit: OrbitCompanionType) => void;
  onToggleOrbitCompanion?: (orbit: Exclude<OrbitCompanionType, 'none'>) => void;
  onChangeOrbitScale?: (orbitScale: number) => void;
  onSetOrbitRadius?: (orbId: ActiveOrbitCompanionType, nextPct: number) => void;
  canUndo?: boolean;
  onScramble: () => void;
  onAutoSolve: () => void;
  onStepSolve: () => void;
  onUndo: () => void;
  onReset: () => void;
  onManualTurn: (notation: string) => void;
  onToggleSmartCube: () => void;
  onToggleManualHands: () => void;
  onChangeSpeed: (speed: number) => void;
  onOpenCamera: () => void;
  onOpenColorMode: () => void;
  onOpenFormulas: () => void;
  onOpenHistory: () => void;
  onOpenStats: () => void;
  onOpenAiCoach: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onCameraPreset: (preset: 'iso' | 'front' | 'top') => void;
  touchOrbitMode?: boolean;
  onToggleTouchOrbitMode?: () => void;
  onZoomCamera?: (direction: 'in' | 'out') => void;
  voicePhase: VoiceCommandPhase;
  onVoicePointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onVoicePointerUp: () => void;
  onVoiceToggleFallback: () => void;
  controlsHidden?: boolean;
  onChangeControlsHidden?: (hidden: boolean) => void;
}

const FAMILIES: Array<{ id: PuzzleFamily; label: string }> = [
  { id: 'cube', label: 'Cube' },
  { id: 'mirror', label: 'Mirror Cube' },
  { id: 'pyraminx', label: 'Pyraminx' },
  { id: 'megaminx', label: 'Megaminx' },
  { id: 'skewb', label: 'Skewb' },
  { id: 'axis', label: 'Axis Cube' },
];

const BACKGROUND_OPTIONS: Array<{ id: BackgroundPreset; label: string }> = [
  { id: 'sci-fi-galaxy', label: 'Sci-Fi Spiral Galaxy' },
  { id: 'colliding-galaxies', label: 'Colliding Galaxies' },
  { id: 'galaxy-cluster', label: 'Galaxy Cluster' },
  { id: 'black-hole-singularity', label: 'Black Hole Singularity' },
  { id: 'abnormal-ring-galaxy', label: 'Abnormal Ring Galaxy' },
  { id: 'sci-fi-wormhole', label: 'Sci-Fi Wormhole' },
  { id: 'deep-space', label: 'Deep Space' },
  { id: 'cosmic', label: 'Cosmic Nebula' },
  { id: 'universe', label: 'Deep Universe' },
  { id: 'nebula-aurora', label: 'Nebula Aurora' },
  { id: 'cyber-grid', label: 'Cyber Arena' },
  { id: 'studio-daylight', label: 'Studio Daylight' },
  { id: 'midnight-dojo', label: 'Midnight Dojo' },
  { id: 'emerald-horizon', label: 'Emerald Horizon' },
];

const PUZZLE_STYLE_OPTIONS: Array<{ id: PuzzleStyle; label: string }> =
  PUZZLE_STYLE_META.map((st) => ({ id: st.id, label: st.label }));

const ORBIT_COMPANION_OPTIONS: Array<{ id: OrbitCompanionType; label: string }> = [
  { id: 'none', label: 'No Orbit' },
  { id: 'sun', label: 'Sun' },
  { id: 'planet', label: 'Planet' },
  { id: 'galaxy', label: 'Galaxy' },
  { id: 'black-hole', label: 'Black Hole' },
  { id: 'comet', label: 'Comet' },
  { id: 'binary-star', label: 'Binary Star' },
  { id: 'pulsar', label: 'Pulsar' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'asteroid-belt', label: 'Asteroids' },
];

export const HudOverlay: React.FC<HudOverlayProps> = ({
  profile: _profile,
  family,
  size,
  intensity,
  settings,
  isOnline,
  elapsedMs,
  timerRunning = false,
  getLiveElapsedMs,
  moveCount,
  scrambleStepCount,
  scrambleNotation,
  practiceFormula = null,
  onDismissPracticeFormula,
  streaks,
  rankInfo,
  webXrSupported = false,
  webXrActive = false,
  onToggleWebXr,
  canSolveAssist,
  queueActivity,
  activeSolveStep,
  guidedStepInfo = null,
  onExitGuidedSolve,
  inspectionActive = false,
  inspectionChoosingMode = false,
  hasPendingScannedInspection = false,
  onInspectPendingScannedPuzzle,
  inspectionUsedColors = [],
  inspectionColors = [],
  selectedPaintColor,
  onSelectPaintColor,
  onCompleteInspection,
  onCancelInspection,
  onChooseInspectionSolveMode,
  viewerMapping: _viewerMapping,
  onChangeFamily,
  onChangeSize,
  onChangeIntensity,
  onChangeBackground,
  onChangePuzzleStyle,
  onTogglePuzzleStyle,
  onChangeGlassOccupant,
  onChangeOrbitCompanion,
  onToggleOrbitCompanion,
  onChangeOrbitScale,
  onSetOrbitRadius,
  canUndo = false,
  onScramble,
  onAutoSolve,
  onStepSolve,
  onUndo,
  onReset,
  onManualTurn,
  onToggleSmartCube,
  onToggleManualHands,
  onChangeSpeed,
  onOpenCamera,
  onOpenColorMode,
  onOpenFormulas,
  onOpenHistory,
  onOpenStats,
  onOpenAiCoach,
  onOpenSettings,
  onOpenGuide,
  onCameraPreset,
  touchOrbitMode = false,
  onToggleTouchOrbitMode,
  onZoomCamera,
  voicePhase,
  onVoicePointerDown,
  onVoicePointerUp,
  onVoiceToggleFallback,
  controlsHidden,
  onChangeControlsHidden,
}) => {
  const [internalDockCollapsed, setInternalDockCollapsed] = useState(false);
  const dockCollapsed = controlsHidden ?? internalDockCollapsed;
  const setDockCollapsed = (next: boolean) => {
    if (onChangeControlsHidden) {
      onChangeControlsHidden(next);
    } else {
      setInternalDockCollapsed(next);
    }
  };
  const [openPopover, setOpenPopover] = useState<'look' | 'tools' | null>(null);
  const handsOn = settings.showHandsOnManual ?? false;
  const activePuzzleStyles = normalizePuzzleStyles(
    settings.puzzleStyle,
    settings.puzzleStyles,
    settings.smartCubeMode
  );
  const activeOrbits = normalizeOrbitCompanions(
    settings.orbitCompanion,
    settings.orbitCompanions
  ).filter((id): id is ActiveOrbitCompanionType => id !== 'none');
  const activeOrbit: OrbitCompanionType = activeOrbits[0] ?? 'none';
  const [sliceDepth, setSliceDepth] = useState(1);
  const [mobileTab, setMobileTab] = useState<'play' | 'puzzle' | 'arena'>('play');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showScrambleSeq, setShowScrambleSeq] = useState(false);
  const readDeviceFormFactor = (): DeviceFormFactor => {
    if (typeof window === 'undefined') return 'desktop';
    return detectDeviceFormFactor({
      width: window.innerWidth,
      height: window.innerHeight,
      maxTouchPoints: navigator.maxTouchPoints ?? 0,
      userAgent: navigator.userAgent ?? '',
      isCoarsePointer: window.matchMedia?.('(pointer: coarse)')?.matches ?? false,
    });
  };
  const [deviceFormFactor, setDeviceFormFactor] = useState<DeviceFormFactor>(() =>
    readDeviceFormFactor()
  );
  useEffect(() => {
    const onResize = () => setDeviceFormFactor(readDeviceFormFactor());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const showFaceTurns = shouldShowFaceTurnControls(deviceFormFactor);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0);

  useEffect(() => {
    if (!sidebarOpen && !openPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setOpenPopover(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen, openPopover]);

  useEffect(() => {
    if (dockCollapsed) {
      setOpenPopover(null);
    }
  }, [dockCollapsed]);

  const supportedSizes = getSupportedSizesForFamily(family);
  const maxDepth = getMaxSliceDepth(family, size);
  const activeDepth = Math.min(sliceDepth, maxDepth);
  const hasExactMiddleSlice =
    (family === 'cube' ||
      family === 'mirror' ||
      family === 'axis') &&
    size >= 3 &&
    size % 2 === 1;
  const middleDepthValue = Math.ceil(size / 2);
  const getSliceDepthLabel = (d: number, compact: boolean = false) => {
    if (d === 1) return 'Outer';
    if (hasExactMiddleSlice && d === middleDepthValue) {
      return compact ? `Mid (${d})` : `Middle (${d})`;
    }
    return `Slice ${d}`;
  };
  const baseTurns = getAvailableTurnButtons(family, size)
    .filter((b) => !/^\d/.test(b))
    .slice(0, 12);
  const turnButtons =
    activeDepth > 1 ? baseTurns.map((b) => `${activeDepth}${b}`) : baseTurns;
  const activeFamilyLabel = FAMILIES.find((f) => f.id === family)?.label ?? family;
  const clampedOrbitScale = Math.round(Math.max(45, Math.min(220, settings.orbitScale ?? 100)));

  const sideInspectionSwatches =
    inspectionUsedColors.length > 0
      ? inspectionUsedColors
      : inspectionColors.map((c) => ({ key: c.key, hex: c.hex }));

  const sidebarItems = [
    {
      id: 'formulas',
      label: 'Formulas',
      desc: 'Sorted 2×2–10×10 OLL, PLL & Megaminx moves',
      accent: 'border-slate-700/80 bg-slate-900/90 text-slate-100',
      onClick: onOpenFormulas,
    },
    {
      id: 'history',
      label: 'History',
      desc: 'Spreadsheet log of scrambles, solves, steps & times (double-click to replay)',
      accent: 'border-cyan-500/40 bg-slate-900/90 text-slate-100',
      onClick: onOpenHistory,
    },
    {
      id: 'quests',
      label: 'Quests & Stats',
      desc: 'Daily quests, XP streaks, Ao5 & speed records',
      accent: 'border-slate-700/80 bg-slate-900/90 text-slate-100',
      onClick: onOpenStats,
    },
    {
      id: 'settings',
      label: 'Settings',
      desc: 'Audio, themes, arena backgrounds & Google Drive sync',
      accent: 'border-slate-700/80 bg-slate-900/90 text-slate-100',
      onClick: onOpenSettings,
    },
    {
      id: 'guide',
      label: 'App Guide',
      desc: 'Step-by-step tour of every main screen, tool and setting',
      accent: 'border-cyan-500/40 bg-cyan-950/45 text-cyan-100',
      onClick: onOpenGuide,
    },
  ] as const;

  return (
    <div
      data-device-form-factor={deviceFormFactor}
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2 sm:p-4"
    >
      {/* Top-Center Prompt after Confirming Full Camera Scan */}
      {!dockCollapsed &&
        hasPendingScannedInspection &&
        !inspectionActive &&
        onInspectPendingScannedPuzzle && (
        <div className="pointer-events-auto fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            data-testid="inspect-scanned-puzzle-top-btn"
            onClick={onInspectPendingScannedPuzzle}
            className="min-h-[42px] px-4 sm:px-5 py-2 rounded-xl border border-cyan-200/80 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs sm:text-sm shadow-[0_0_24px_rgba(34,211,238,0.45)] cursor-pointer flex items-center gap-2 whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Inspect the Scanned Puzzle</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          TOP BAR: LEFT COMPACT TELEMETRY + RIGHT 3-BAR MENU & AI BUTTON BELOW
          ===================================================================== */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Compact Live Timer, Moves, TPS, Rank Badge & Streaks */}
        <div className="pointer-events-auto kubik-hud-panel kubik-sci-corners rounded-xl px-2.5 py-2 sm:px-4 sm:py-2.5 min-w-0 max-w-[calc(100vw-96px)] sm:max-w-[70vw]">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-xs text-slate-400 mb-0.5">
            <span className="font-semibold text-slate-100">
              {size}×{size} {activeFamilyLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{isOnline ? 'Online' : 'Offline'}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-mono-tabular font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
              title="Open Rank Badges, Streaks & Quests"
            >
              <span
                className="px-1.5 py-0.2 rounded text-[9px] font-extrabold text-slate-950"
                style={{ backgroundColor: rankInfo.accentHex }}
              >
                {rankInfo.badgeCode}
              </span>
              <span>{streaks.dayStreak}d</span>
              <span>·</span>
              <span>{streaks.weekStreak}w</span>
              <span>·</span>
              <span className="text-cyan-300">{streaks.totalXp} XP</span>
            </button>
          </div>
          <LiveSolveTimer
            elapsedMs={elapsedMs}
            timerRunning={timerRunning}
            getLiveElapsedMs={getLiveElapsedMs}
            moveCount={moveCount}
          />
        </div>

        {/* Top-Right Stack: Uniform sorted action column (Menu -> Cam -> Color -> AI) */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 w-[74px] sm:w-auto shrink-0">
          <button
            type="button"
            data-testid="hud-menu-btn"
            aria-label="Open Navigation Menu"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
            className="min-h-[40px] sm:min-h-[42px] w-full px-3 sm:px-3.5 rounded-xl kubik-hud-panel kubik-sci-corners hover:border-cyan-400/80 text-xs font-semibold text-slate-100 shadow-lg flex items-center justify-center sm:justify-start gap-2 cursor-pointer whitespace-nowrap transition-colors"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 text-cyan-300 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
            <span className="hidden sm:inline">Menu</span>
          </button>

          {!dockCollapsed && (
            <>
          <button
            type="button"
            data-testid="hud-camera-btn"
            aria-label="Open Camera Mode"
            onClick={() => {
              setSidebarOpen(false);
              onOpenCamera();
            }}
            className="min-h-[38px] sm:min-h-[40px] w-full px-3 sm:px-3.5 rounded-xl kubik-hud-panel hover:border-cyan-400/80 text-xs font-semibold text-slate-100 shadow-lg flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Camera className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Cam</span>
            <span className="hidden sm:inline">Camera Mode</span>
          </button>

          <button
            type="button"
            data-testid="hud-color-btn"
            aria-label="Open Color Mode"
            onClick={() => {
              setSidebarOpen(false);
              onOpenColorMode();
            }}
            className="min-h-[38px] sm:min-h-[40px] w-full px-3 sm:px-3.5 rounded-xl kubik-hud-panel hover:border-cyan-400/80 text-xs font-semibold text-slate-100 shadow-lg flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Palette className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Color</span>
            <span className="hidden sm:inline">Color Mode</span>
          </button>

          <button
            type="button"
            data-testid="hud-ai-btn"
            aria-label={
              isOnline
                ? 'Open AI Prompt and Coach'
                : 'AI Assistant — Internet is unavailable'
            }
            onClick={() => {
              setSidebarOpen(false);
              onOpenAiCoach();
            }}
            className="min-h-[38px] sm:min-h-[40px] w-full px-3 sm:px-3.5 rounded-xl border border-cyan-400/75 bg-[#0b1120]/95 hover:bg-cyan-500/20 text-cyan-200 text-xs font-bold shadow-lg flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 text-cyan-300 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z" />
              <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
            </svg>
            <span>AI</span>
          </button>

          {/* Voice Command Mic Symbol directly below AI (Single-click on desktop, Tap on touchscreens) */}
          <button
            type="button"
            data-testid="hud-voice-btn"
            title={isTouchDevice ? 'Tap & speak in any language' : 'Click to speak in any language'}
            aria-label={
              voicePhase === 'listening'
                ? isTouchDevice
                  ? 'Listening — tap Mic again to process voice command'
                  : 'Listening — click Mic again to process voice command'
                : voicePhase === 'processing'
                ? 'Processing voice command'
                : isTouchDevice
                ? 'Voice Command — tap to speak in any language'
                : 'Voice Command — click to speak in any language'
            }
            aria-pressed={voicePhase === 'listening'}
            onPointerDown={(e) => {
              setSidebarOpen(false);
              onVoicePointerDown(e);
            }}
            onPointerUp={onVoicePointerUp}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSidebarOpen(false);
                onVoiceToggleFallback();
              }
            }}
            className={`w-11 h-11 sm:w-12 sm:h-12 self-end rounded-full border shadow-lg flex items-center justify-center cursor-pointer select-none touch-none transition-colors ${
              voicePhase === 'listening'
                ? 'border-cyan-300 ring-2 ring-cyan-400/70 bg-cyan-500/25 text-cyan-100'
                : voicePhase === 'processing'
                ? 'border-cyan-300 ring-2 ring-cyan-400/40 bg-cyan-500/25 text-cyan-100'
                : isOnline
                ? 'border-cyan-400/80 bg-[#0b1120]/95 hover:bg-cyan-500/20 text-cyan-200'
                : 'border-indigo-500/50 bg-[#0b1120]/95 text-indigo-200'
            }`}
          >
            <Mic
              className={`w-5 h-5 shrink-0 ${
                voicePhase === 'listening'
                  ? 'text-cyan-200 animate-pulse'
                  : voicePhase === 'processing'
                  ? 'text-cyan-200 animate-pulse'
                  : isOnline
                  ? 'text-cyan-300'
                  : 'text-indigo-300'
              }`}
              aria-hidden="true"
            />
          </button>

          {webXrSupported && onToggleWebXr && (
            <button
              type="button"
              data-testid="hud-webxr-btn"
              onClick={onToggleWebXr}
              className={`min-h-[36px] w-full px-3 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                webXrActive
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700/80 bg-[#0b1120]/95 text-cyan-300 hover:border-cyan-400/70'
              }`}
            >
              {webXrActive ? 'Exit VR' : 'VR Headset'}
            </button>
          )}
            </>
          )}
        </div>
      </div>

      {/* =====================================================================
          SLIDE-OVER SIDEBAR (Triggered by Top-Right 3-Bar Menu Button)
          ===================================================================== */}
      {sidebarOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex justify-end">
          <div
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/65"
          />
          <aside
            data-testid="hud-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="KUBIK Navigation Sidebar"
            className="relative z-50 h-[100dvh] w-[min(330px,86vw)] border-l border-cyan-500/35 bg-[#070c19] shadow-2xl flex flex-col kubik-sci-corners"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-cyan-500/20 shrink-0">
              <div>
                <h2 className="text-sm sm:text-base font-bold tracking-wide text-slate-100">
                  KUBIK Arena
                </h2>
                <p className="text-[11px] text-slate-400">
                  {size}×{size} {activeFamilyLabel} · {isOnline ? 'Online' : 'Offline'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close Sidebar"
                title="Close"
                className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll p-3.5 space-y-2.5">
              {/* Navigation Tools */}
              <div className="space-y-2">
                {sidebarItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`sidebar-item-${item.id}`}
                    onClick={() => {
                      setSidebarOpen(false);
                      item.onClick();
                    }}
                    className={`w-full min-h-[54px] text-left rounded-xl border px-3.5 py-2.5 transition-colors hover:border-cyan-400/70 cursor-pointer ${item.accent}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{item.label}</span>
                      <span className="text-xs text-slate-400">Open →</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{item.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* =====================================================================
          SCANNED PUZZLE SOLVE MODE CHOICE MODAL (AUTO SOLVE vs SELF SOLVE)
          ===================================================================== */}
      {inspectionChoosingMode && onChooseInspectionSolveMode && (
        <div
          role="dialog"
          data-testid="inspection-mode-choice-modal"
          aria-label="Choose Solving Mode"
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-cyan-500/45 bg-[#0b1120] p-5 shadow-2xl space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-100">
                  Choose Solve Mode
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Auto Solve runs Beginner, Medium, or Advance speed; Self Solve unlocks piece turns for manual solving.
                </p>
              </div>
              {onCancelInspection && (
                <button
                  type="button"
                  onClick={onCancelInspection}
                  className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                data-testid="inspection-choice-auto"
                onClick={() => onChooseInspectionSolveMode('auto')}
                className="w-full text-left rounded-xl border border-cyan-400/60 bg-cyan-500/15 hover:bg-cyan-500/25 p-3.5 cursor-pointer"
              >
                <span className="block text-sm font-bold text-cyan-100">Auto Solve</span>
                <span className="block text-[11px] text-slate-300 mt-0.5">
                  Choose Beginner, Medium, or Advance auto-solve speed &amp; animated hand solver.
                </span>
              </button>

              <button
                type="button"
                data-testid="inspection-choice-self"
                onClick={() => onChooseInspectionSolveMode('self')}
                className="w-full text-left rounded-xl border border-emerald-400/60 bg-emerald-500/15 hover:bg-emerald-500/25 p-3.5 cursor-pointer"
              >
                <span className="block text-sm font-bold text-emerald-100">Self Solve</span>
                <span className="block text-[11px] text-slate-300 mt-0.5">
                  Unlock piece moves and solve the scanned puzzle yourself (timer starts on first move).
                </span>
              </button>

              <button
                type="button"
                data-testid="inspection-choice-guided"
                onClick={() => onChooseInspectionSolveMode('guided')}
                className="w-full text-left rounded-xl border border-slate-700 bg-slate-900/90 hover:border-slate-500 p-3 cursor-pointer"
              >
                <span className="block text-sm font-bold text-slate-100">Guided Solve</span>
                <span className="block text-[11px] text-slate-300 mt-0.5">
                  Follow live move prompts dynamically adjusted as you rotate the puzzle.
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          BOTTOM SECTION: COLLAPSED SHOW BUTTON OR SPLIT BOTTOM CONTROLS
          ===================================================================== */}
      {dockCollapsed ? (
        <div className="flex justify-end w-full pointer-events-none">
          <button
            type="button"
            data-testid="hud-toggle-controls-btn"
            aria-label="Show Controls"
            title="Show Controls (H)"
            onClick={() => setDockCollapsed(false)}
            className="pointer-events-auto h-8 sm:h-9 px-3 sm:px-3.5 rounded-xl kubik-hud-panel kubik-sci-corners hover:border-cyan-400/80 text-xs font-semibold text-cyan-200 hover:text-white shadow-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
            <span>Show</span>
          </button>
        </div>
      ) : (() => {
        const showMiddleMoves =
          !inspectionActive &&
          (Boolean(activeSolveStep) ||
            Boolean(guidedStepInfo) ||
            scrambleStepCount > 0 ||
            queueActivity === 'scramble' ||
            Boolean(practiceFormula));

        const middleDownMovesCard = showMiddleMoves ? (
          <div
            data-testid="bottom-center-moves"
            className="pointer-events-auto w-full max-w-[660px] mx-auto space-y-1"
          >
            {practiceFormula && (
              <div
                data-testid="formula-practice-hud"
                className="kubik-hud-panel-cyan kubik-sci-corners rounded-xl border border-cyan-400/55 px-3 py-2 shadow-xl"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 text-[9px] uppercase tracking-[0.14em] font-extrabold shrink-0">
                      {queueActivity === 'scramble'
                        ? `Scrambling Case · ${scrambleStepCount} moves`
                        : 'Solve Formula · Active'}
                    </span>
                    <span className="text-[11px] font-bold text-white truncate">
                      {practiceFormula.name}
                    </span>
                  </div>
                  {onDismissPracticeFormula && (
                    <button
                      type="button"
                      aria-label="Close formula practice"
                      onClick={onDismissPracticeFormula}
                      className="shrink-0 w-6 h-6 rounded-md border border-slate-600 bg-slate-900/80 text-slate-300 hover:text-white cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
                <p
                  data-testid="formula-practice-notation"
                  className="text-xs sm:text-sm font-mono-tabular font-extrabold text-cyan-100 bg-slate-950/75 border border-cyan-500/30 rounded-lg px-2.5 py-1.5 leading-relaxed break-words max-h-[60px] overflow-y-auto kubik-scroll"
                >
                  {practiceFormula.notation}
                </p>
                <p className="text-[10px] text-slate-300 mt-1">
                  {queueActivity === 'scramble'
                    ? 'Setting up puzzle case — use this formula left to right to solve.'
                    : 'Follow this solve formula from left to right to solve the puzzle.'}
                </p>
              </div>
            )}
            {/* Auto-Solve Live Step & Notation */}
            {activeSolveStep && (
              <div
                data-testid="solve-formula-banner"
                className="kubik-hud-panel-emerald kubik-sci-corners rounded-xl px-2 py-1.5 md:px-3.5 md:py-2 flex items-center justify-between gap-1.5 md:gap-2.5 shadow-xl max-h-[86px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-x-1.5 text-[10px] md:text-[11px] font-semibold text-emerald-300 min-w-0">
                    <span className="truncate min-w-0">{activeSolveStep.stage}</span>
                    <span aria-hidden="true" className="shrink-0">·</span>
                    <span className="font-mono-tabular text-slate-300 whitespace-nowrap shrink-0">
                      <span className="hidden md:inline">Step </span>
                      {activeSolveStep.stepIndex + 1}/{activeSolveStep.totalSteps}
                    </span>
                    <span aria-hidden="true" className="hidden lg:inline shrink-0">·</span>
                    <span className="text-slate-100 font-bold truncate hidden lg:inline">
                      {activeSolveStep.formulaName}
                    </span>
                  </div>
                  <p className="text-[10px] md:text-[11px] text-slate-200 md:text-slate-300 truncate mt-0.5">
                    <span className="lg:hidden font-semibold text-slate-100 mr-1">
                      {activeSolveStep.formulaName}:
                    </span>
                    {activeSolveStep.reason}
                  </p>
                </div>
                <span className="px-2 md:px-2.5 py-0.5 md:py-1 rounded-lg bg-emerald-400 text-slate-950 font-mono-tabular text-xs md:text-sm font-extrabold shrink-0 shadow">
                  {activeSolveStep.notation}
                </span>
              </div>
            )}

            {/* AI Guided Solve Live Next Move */}
            {guidedStepInfo && !activeSolveStep && (
              <div
                data-testid="guided-solve-hud"
                className="kubik-hud-panel-emerald rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2.5 shadow-xl max-h-[86px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                      Guided Solve · Step {guidedStepInfo.stepIndex + 1}/{guidedStepInfo.totalSteps}
                    </span>
                    {onExitGuidedSolve && (
                      <button
                        type="button"
                        onClick={onExitGuidedSolve}
                        className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-semibold text-slate-300 hover:text-white cursor-pointer shrink-0"
                      >
                        Exit
                      </button>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-100 truncate mt-0.5">
                    {guidedStepInfo.stage}{' '}
                    <span className="text-[11px] font-normal text-emerald-200/90">
                      · Facing {guidedStepInfo.frontLabel}
                    </span>
                  </p>
                </div>
                <span
                  data-testid="guided-next-move-badge"
                  className="px-2.5 py-1 rounded-lg bg-emerald-400 text-slate-950 font-mono-tabular text-sm font-extrabold shrink-0 shadow"
                >
                  {guidedStepInfo.viewerNotation}
                </span>
              </div>
            )}

            {/* Scramble Moves Feed at Middle-Down (hidden while Demonstrate Solve Formula banner is shown) */}
            {(scrambleStepCount > 0 || queueActivity === 'scramble') &&
              !activeSolveStep &&
              !guidedStepInfo &&
              !practiceFormula && (
                <div
                  data-testid="scramble-steps-hud"
                  className="kubik-hud-panel kubik-sci-corners rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-1.5 space-y-1 shadow-xl max-h-[86px] flex flex-col justify-center"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-cyan-300 truncate">
                      {queueActivity === 'scramble' ? 'Scrambling' : 'Scramble'}:{' '}
                      <span className="font-mono-tabular text-white">{scrambleStepCount}</span> moves
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono-tabular uppercase text-slate-400 hidden md:inline">
                        {intensity}
                      </span>
                      {scrambleNotation.length > 0 && queueActivity !== 'scramble' && (
                        <button
                          type="button"
                          onClick={() => setShowScrambleSeq((v) => !v)}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-cyan-400/40 text-[10px] font-semibold text-cyan-200 cursor-pointer"
                        >
                          {showScrambleSeq ? 'Hide' : 'Moves'}
                        </button>
                      )}
                    </div>
                  </div>
                  {(queueActivity === 'scramble' || showScrambleSeq) &&
                    scrambleNotation.length > 0 && (
                      <p className="text-[10px] sm:text-[11px] font-mono-tabular text-slate-100 leading-snug break-words text-center max-h-[42px] overflow-y-auto kubik-scroll">
                        {scrambleNotation.join(' ')}
                      </p>
                    )}
                </div>
              )}
          </div>
        ) : null;

        return (
          <div className="flex flex-col items-center gap-1.5 w-full">
            {inspectionActive && (
              <div
                data-testid="inspection-mode-hud"
                className="pointer-events-auto w-full max-w-[660px] rounded-2xl border border-cyan-400/55 bg-[#0b1120]/94 px-3.5 py-2 shadow-2xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-cyan-200">
                      3D Scanned Preview · Rotate Only
                    </span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      Drag 360° to inspect. Piece turns are locked until you click Solve.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onCancelInspection && (
                      <button
                        type="button"
                        data-testid="inspection-cancel-btn"
                        onClick={onCancelInspection}
                        className="min-h-[34px] px-3 rounded-lg border border-slate-700 bg-slate-900 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                      >
                        Exit
                      </button>
                    )}
                    {onCompleteInspection && (
                      <button
                        type="button"
                        data-testid="inspection-complete-btn"
                        onClick={onCompleteInspection}
                        className="min-h-[34px] px-4 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-xs font-bold text-slate-950 cursor-pointer shadow"
                      >
                        Solve
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Mobile Middle-Down Move Feed (directly above Mobile Thumb Dock) */}
            {middleDownMovesCard && !showFaceTurns && (
              <div className="w-full">{middleDownMovesCard}</div>
            )}

            {/* Mobile Camera & Gesture Bar: 360° Touch Rotate toggle + Zoom In/Out + Reset Iso */}
            {!showFaceTurns && !inspectionActive && (
              <div
                data-testid="mobile-camera-bar"
                className="pointer-events-auto w-full flex items-center justify-between gap-1.5 rounded-xl kubik-hud-panel px-2 py-1"
              >
                {onToggleTouchOrbitMode && (
                  <button
                    type="button"
                    data-testid="mobile-touch-mode-btn"
                    aria-pressed={touchOrbitMode}
                    onClick={onToggleTouchOrbitMode}
                    className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      touchOrbitMode
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-700 bg-slate-900 text-slate-200'
                    }`}
                  >
                    {touchOrbitMode ? 'Drag: Rotate 360°' : 'Drag: Twist · Pinch Zoom'}
                  </button>
                )}
                <div className="flex items-center gap-1 ml-auto shrink-0">
                  {onZoomCamera && (
                    <>
                      <button
                        type="button"
                        data-testid="mobile-zoom-out-btn"
                        aria-label="Zoom Out"
                        onClick={() => onZoomCamera('out')}
                        className="w-8 h-[30px] rounded-lg border border-slate-700 bg-slate-900 text-sm font-bold text-slate-200 cursor-pointer flex items-center justify-center"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        data-testid="mobile-zoom-in-btn"
                        aria-label="Zoom In"
                        onClick={() => onZoomCamera('in')}
                        className="w-8 h-[30px] rounded-lg border border-slate-700 bg-slate-900 text-sm font-bold text-slate-200 cursor-pointer flex items-center justify-center"
                      >
                        +
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    data-testid="mobile-camera-iso-btn"
                    aria-label="Reset Camera View"
                    onClick={() => onCameraPreset('iso')}
                    className="h-[30px] px-2 rounded-lg border border-slate-700 bg-slate-900 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                  >
                    Iso
                  </button>
                </div>
              </div>
            )}

            {!dockCollapsed && (
              !showFaceTurns ? (
                /* ---------------------------------------------------------------
                   MOBILE 3-TAB THUMB DOCK (Face Turns completely removed on mobile)
                   --------------------------------------------------------------- */
                <div
                  data-testid="mobile-thumb-dock"
                  className={`pointer-events-auto w-full rounded-2xl kubik-hud-panel kubik-sci-corners shadow-2xl flex flex-col-reverse overflow-hidden ${
                    showMiddleMoves ? 'max-h-[26dvh]' : 'max-h-[31dvh]'
                  }`}
                >
                  <div className="shrink-0 p-1.5 border-t border-slate-800/90 bg-slate-950/60 flex items-center gap-1.5">
                    <div className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
                      {(
                        [
                          { id: 'play', label: 'Play' },
                          { id: 'puzzle', label: 'Puzzle' },
                          { id: 'arena', label: 'Arena' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          data-testid={`mobile-tab-${t.id}`}
                          onClick={() => setMobileTab(t.id)}
                          className={`min-h-[30px] rounded-lg text-[11px] font-semibold cursor-pointer ${
                            mobileTab === t.id
                              ? 'bg-cyan-500 text-slate-950 font-bold'
                              : 'text-slate-300'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      data-testid="hud-toggle-controls-btn"
                      onClick={() => setDockCollapsed(true)}
                      aria-label="Hide Controls"
                      title="Hide Controls (H)"
                      className="px-2.5 h-8 rounded-lg border border-slate-700 bg-slate-900 text-[10px] font-semibold text-slate-300 cursor-pointer shrink-0"
                    >
                      Hide
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll p-2.5 space-y-2.5">
                    {mobileTab === 'play' && (
                      <div className="space-y-2">
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Actions
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              disabled={inspectionActive}
                              onClick={onScramble}
                              className="min-h-[40px] rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-800 disabled:text-slate-500 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                            >
                              Scramble
                            </button>
                            <button
                              type="button"
                              disabled={!canSolveAssist && !inspectionActive}
                              onClick={() =>
                                inspectionActive && onCompleteInspection
                                  ? onCompleteInspection()
                                  : onAutoSolve()
                              }
                              className="min-h-[40px] rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-xs font-bold text-slate-950 cursor-pointer"
                            >
                              {queueActivity === 'auto' ? 'Solving' : 'Solve'}
                            </button>
                            <button
                              type="button"
                              disabled={!canSolveAssist || inspectionActive}
                              onClick={onStepSolve}
                              className="min-h-[40px] rounded-xl bg-cyan-500/20 border border-cyan-500/45 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 text-xs font-semibold text-cyan-200 cursor-pointer disabled:cursor-not-allowed"
                            >
                              Step
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              data-testid="mobile-undo-btn"
                              disabled={inspectionActive || !canUndo}
                              onClick={onUndo}
                              className="min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 disabled:opacity-45 text-xs font-semibold text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                            >
                              Undo
                            </button>
                            <button
                              type="button"
                              onClick={onReset}
                              className="min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 text-xs font-semibold text-slate-200 cursor-pointer"
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Scramble Intensity
                          </span>
                          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-900 border border-slate-800">
                            {(['light', 'medium', 'hard'] as ScrambleIntensity[]).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => onChangeIntensity(lvl)}
                                className={`min-h-[32px] rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                                  intensity === lvl ? 'bg-slate-700 text-white' : 'text-slate-400'
                                }`}
                              >
                                {lvl}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {mobileTab === 'puzzle' && (
                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Puzzle Type &amp; Size
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              aria-label="Puzzle Family"
                              value={family}
                              onChange={(e) => onChangeFamily(e.target.value as PuzzleFamily)}
                              className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100"
                            >
                              {FAMILIES.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Puzzle Grid Size"
                              value={size}
                              onChange={(e) => onChangeSize(Number(e.target.value))}
                              className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono-tabular font-semibold text-slate-100"
                            >
                              {supportedSizes.map((s) => (
                                <option key={s} value={s}>
                                  {s}×{s}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Cube Visual Style (Multi-Select)
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            {PUZZLE_STYLE_OPTIONS.map((st) => {
                              const isSelected = activePuzzleStyles.includes(st.id);
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  data-testid={`mobile-style-chip-${st.id}`}
                                  aria-pressed={isSelected}
                                  onClick={() =>
                                    onTogglePuzzleStyle
                                      ? onTogglePuzzleStyle(st.id)
                                      : onChangePuzzleStyle?.(st.id)
                                  }
                                  className={`min-h-[34px] px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer truncate ${
                                    isSelected
                                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                                      : 'border-slate-700 bg-slate-900 text-slate-300'
                                  }`}
                                >
                                  {st.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {activePuzzleStyles.includes('crystal-glass') && onChangeGlassOccupant && (
                          <div className="space-y-1">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Inside Glass Character
                            </span>
                            <div className="flex items-center gap-1.5">
                              <select
                                aria-label="Glass Occupant Mobile"
                                value={settings.glassOccupant ?? 'alien'}
                                onChange={(e) =>
                                  onChangeGlassOccupant(e.target.value as GlassOccupantType)
                                }
                                className="flex-1 min-h-[34px] px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-cyan-100"
                              >
                                {GLASS_OCCUPANT_META.map((occ) => (
                                  <option key={occ.id} value={occ.id}>
                                    {occ.shortLabel} — {occ.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeGlassOccupant(
                                    pickNextRandomGlassOccupant(settings.glassOccupant)
                                  )
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 text-[11px] font-semibold text-cyan-200 cursor-pointer shrink-0"
                              >
                                Random
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            3D Orbit Companions (Multi · 9 Orbits)
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            {ORBIT_COMPANION_OPTIONS.map((orb) => {
                              const isSelected =
                                orb.id === 'none'
                                  ? activeOrbits.length === 0
                                  : activeOrbits.includes(orb.id);
                              return (
                                <button
                                  key={orb.id}
                                  type="button"
                                  onClick={() => {
                                    if (orb.id === 'none') {
                                      onChangeOrbitCompanion?.('none');
                                    } else if (onToggleOrbitCompanion) {
                                      onToggleOrbitCompanion(orb.id);
                                    } else {
                                      onChangeOrbitCompanion?.(orb.id);
                                    }
                                  }}
                                  className={`min-h-[34px] px-1 rounded-lg border text-[10px] font-semibold cursor-pointer truncate ${
                                    isSelected
                                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                                      : 'border-slate-700 bg-slate-900 text-slate-300'
                                  }`}
                                >
                                  {orb.label}
                                </button>
                              );
                            })}
                          </div>
                          {activeOrbits.length > 0 && onSetOrbitRadius && (
                            <div className="pt-1.5 space-y-1">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Orbit Radius Sliders
                              </span>
                              <div className="space-y-1.5">
                                {activeOrbits.map((orbId) => {
                                  const label =
                                    ORBIT_COMPANION_OPTIONS.find((o) => o.id === orbId)?.label ?? orbId;
                                  const pct = getOrbitRadiusPct(
                                    settings.orbitRadii,
                                    orbId,
                                    clampedOrbitScale
                                  );
                                  return (
                                    <label
                                      key={orbId}
                                      className="flex items-center gap-2 rounded-lg bg-slate-900/90 border border-slate-800 px-2 py-1.5 text-[11px]"
                                    >
                                      <span className="text-slate-200 font-semibold truncate w-20 shrink-0">
                                        {label}
                                      </span>
                                      <input
                                        type="range"
                                        min={ORBIT_RADIUS_MIN}
                                        max={ORBIT_RADIUS_MAX}
                                        step={ORBIT_RADIUS_STEP}
                                        data-testid={`mobile-orbit-slider-${orbId}`}
                                        aria-label={`${label} orbit radius`}
                                        value={pct}
                                        onChange={(e) =>
                                          onSetOrbitRadius(orbId, Number(e.target.value))
                                        }
                                        className="flex-1 min-w-0 accent-cyan-400 cursor-pointer"
                                      />
                                      <span
                                        data-testid={`mobile-orbit-val-${orbId}`}
                                        className="w-10 text-right font-mono-tabular text-cyan-300 font-bold shrink-0"
                                      >
                                        {pct}%
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          {activeOrbits.length > 0 && !onSetOrbitRadius && onChangeOrbitScale && (
                            <label className="flex items-center gap-2 pt-1.5 text-[11px] text-slate-300">
                              <span className="shrink-0">Radius</span>
                              <input
                                type="range"
                                min="45"
                                max="220"
                                step="5"
                                aria-label="Orbit Radius Mobile"
                                data-testid="mobile-orbit-scale-slider"
                                value={clampedOrbitScale}
                                onChange={(e) => onChangeOrbitScale(Number(e.target.value))}
                                className="flex-1 min-w-0 accent-cyan-400"
                              />
                              <span className="font-mono-tabular text-cyan-300 w-10 text-right shrink-0">
                                {clampedOrbitScale}%
                              </span>
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {mobileTab === 'arena' && (
                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Background &amp; Camera
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              aria-label="Scene Background Mobile"
                              value={settings.background}
                              onChange={(e) =>
                                onChangeBackground(e.target.value as BackgroundPreset)
                              }
                              className="min-h-[36px] px-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200"
                            >
                              {BACKGROUND_OPTIONS.map((bg) => (
                                <option key={bg.id} value={bg.id}>
                                  {bg.label}
                                </option>
                              ))}
                            </select>
                            <div className="grid grid-cols-3 gap-1">
                              {(['iso', 'front', 'top'] as const).map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => onCameraPreset(preset)}
                                  className="min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 text-[11px] capitalize text-slate-200 cursor-pointer"
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Hands &amp; Assists
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              data-testid="mobile-hands-toggle"
                              onClick={onToggleManualHands}
                              className={`min-h-[36px] px-2 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                handsOn
                                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                  : 'border-slate-700 bg-slate-900 text-slate-300'
                              }`}
                            >
                              {handsOn ? 'Hands: ON' : 'Hands: OFF'}
                            </button>
                            <button
                              type="button"
                              onClick={onToggleSmartCube}
                              className={`min-h-[36px] px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                                settings.smartCubeMode
                                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                  : 'border-slate-700 bg-slate-900 text-slate-300'
                              }`}
                            >
                              {settings.smartCubeMode ? 'Smart: ON' : 'Smart: OFF'}
                            </button>
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-slate-300 pt-0.5">
                          <span>Speed</span>
                          <input
                            type="range"
                            min="0.25"
                            max="5"
                            step="0.25"
                            aria-label="Solver Speed"
                            value={settings.solverSpeed}
                            onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                            className="flex-1 min-w-0 accent-cyan-400"
                          />
                          <span className="font-mono-tabular text-cyan-300 w-9 text-right">
                            {settings.solverSpeed.toFixed(1)}×
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* ---------------------------------------------------------------
                   TABLET & DESKTOP SPLIT DOCK (shows Face Turns on Tablet & Computer)
                   --------------------------------------------------------------- */
                <div
                  data-testid="desktop-control-dock"
                  className="flex flex-nowrap items-end justify-between gap-2 w-full"
                >
                  {/* BOTTOM-LEFT: Sorted & Stacked Puzzle Type, Size, Look ▾ Popover, Slice + Turn Pad */}
                  <div
                    data-testid="bottom-left-controls"
                    className="pointer-events-auto relative w-[216px] md:w-[258px] lg:w-[292px] xl:w-[314px] shrink-0 rounded-2xl kubik-hud-panel kubik-sci-corners px-2 lg:px-2.5 py-2 space-y-1.5"
                  >
                    {/* Upward Look Popover (Style, Glass Occupant, Arena Background, 3D Orbits) */}
                    {openPopover === 'look' && (
                      <div
                        data-testid="hud-look-popover"
                        className="absolute bottom-full left-0 mb-2 w-[346px] max-h-[68vh] overflow-y-auto overscroll-contain kubik-scroll rounded-2xl border border-cyan-400/50 bg-[#060b17] kubik-sci-corners p-3 shadow-2xl space-y-2.5 z-40"
                      >
                        <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                            Style, Arena &amp; Orbits
                          </span>
                          <button
                            type="button"
                            onClick={() => setOpenPopover(null)}
                            aria-label="Close Look Options"
                            className="w-6 h-6 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {(onTogglePuzzleStyle || onChangePuzzleStyle) && (
                          <div className="space-y-1">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Cube Visual Style (Multi-Select)
                            </span>
                            <div
                              data-testid="hud-style-multi-chips"
                              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-700"
                            >
                              {PUZZLE_STYLE_OPTIONS.map((st) => {
                                const active = activePuzzleStyles.includes(st.id);
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    data-testid={`hud-style-chip-${st.id}`}
                                    aria-pressed={active}
                                    onClick={() =>
                                      onTogglePuzzleStyle
                                        ? onTogglePuzzleStyle(st.id)
                                        : onChangePuzzleStyle?.(st.id)
                                    }
                                    className={`px-1.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer truncate ${
                                      active
                                        ? 'bg-cyan-500/25 border border-cyan-400/60 text-cyan-100'
                                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {activePuzzleStyles.includes('crystal-glass') && onChangeGlassOccupant && (
                          <div className="space-y-1">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Inside Glass Character
                            </span>
                            <div className="flex items-center gap-1.5">
                              <select
                                aria-label="Glass Occupant"
                                data-testid="hud-glass-occupant-select"
                                value={settings.glassOccupant ?? 'alien'}
                                onChange={(e) =>
                                  onChangeGlassOccupant(e.target.value as GlassOccupantType)
                                }
                                className="flex-1 h-8 px-2 rounded-lg bg-slate-900 border border-cyan-500/45 text-xs font-semibold text-cyan-100 focus:outline-none focus:border-cyan-400"
                              >
                                {GLASS_OCCUPANT_META.map((occ) => (
                                  <option key={occ.id} value={occ.id}>
                                    Inside: {occ.shortLabel}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                data-testid="hud-glass-random-btn"
                                title="Pick another random character inside the glass cube"
                                onClick={() =>
                                  onChangeGlassOccupant(
                                    pickNextRandomGlassOccupant(settings.glassOccupant)
                                  )
                                }
                                className="h-8 px-2.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-[11px] font-semibold text-cyan-200 cursor-pointer whitespace-nowrap"
                              >
                                Random
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="space-y-1">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Arena Background
                          </span>
                          <select
                            aria-label="Scene Background"
                            data-testid="hud-bg-select"
                            value={settings.background}
                            onChange={(e) => onChangeBackground(e.target.value as BackgroundPreset)}
                            className="w-full h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-cyan-400"
                          >
                            {BACKGROUND_OPTIONS.map((bg) => (
                              <option key={bg.id} value={bg.id}>
                                {bg.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            3D Orbit Companions
                          </span>
                          {onToggleOrbitCompanion ? (
                            <div
                              data-testid="hud-orbit-multi-chips"
                              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-700"
                            >
                              {ORBIT_COMPANION_OPTIONS.filter((o) => o.id !== 'none').map((orb) => {
                                const orbId = orb.id as Exclude<OrbitCompanionType, 'none'>;
                                const active = activeOrbits.includes(orbId);
                                return (
                                  <button
                                    key={orb.id}
                                    type="button"
                                    data-testid={`hud-orbit-chip-${orb.id}`}
                                    onClick={() => onToggleOrbitCompanion(orbId)}
                                    className={`px-1.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer truncate ${
                                      active
                                        ? 'bg-cyan-500/25 border border-cyan-400/60 text-cyan-100'
                                        : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    {orb.label}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            onChangeOrbitCompanion && (
                              <select
                                aria-label="Orbit Companion"
                                data-testid="hud-orbit-select"
                                value={activeOrbit}
                                onChange={(e) =>
                                  onChangeOrbitCompanion(e.target.value as OrbitCompanionType)
                                }
                                className="w-full h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-cyan-200 focus:outline-none focus:border-cyan-400"
                              >
                                {ORBIT_COMPANION_OPTIONS.map((orb) => (
                                  <option key={orb.id} value={orb.id}>
                                    Orbit: {orb.label}
                                  </option>
                                ))}
                              </select>
                            )
                          )}
                          {activeOrbits.length > 0 && onSetOrbitRadius && (
                            <div className="pt-1.5 space-y-1">
                              <span className="block text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                                Orbit Radius Sliders
                              </span>
                              <div className="space-y-1.5">
                                {activeOrbits.map((orbId) => {
                                  const label =
                                    ORBIT_COMPANION_OPTIONS.find((o) => o.id === orbId)?.label ?? orbId;
                                  const pct = getOrbitRadiusPct(
                                    settings.orbitRadii,
                                    orbId,
                                    clampedOrbitScale
                                  );
                                  return (
                                    <label
                                      key={orbId}
                                      className="flex items-center gap-2 rounded-lg bg-slate-900/90 border border-slate-800 px-2 py-1.5 text-[11px]"
                                    >
                                      <span className="text-slate-200 font-semibold truncate w-20 shrink-0">
                                        {label}
                                      </span>
                                      <input
                                        type="range"
                                        min={ORBIT_RADIUS_MIN}
                                        max={ORBIT_RADIUS_MAX}
                                        step={ORBIT_RADIUS_STEP}
                                        data-testid={`hud-orbit-slider-${orbId}`}
                                        aria-label={`${label} orbit radius`}
                                        value={pct}
                                        onChange={(e) =>
                                          onSetOrbitRadius(orbId, Number(e.target.value))
                                        }
                                        className="flex-1 min-w-0 accent-cyan-400 cursor-pointer"
                                      />
                                      <span
                                        data-testid={`hud-orbit-val-${orbId}`}
                                        className="w-10 text-right font-mono-tabular text-cyan-300 font-bold shrink-0"
                                      >
                                        {pct}%
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          {activeOrbits.length > 0 && !onSetOrbitRadius && onChangeOrbitScale && (
                            <div className="pt-1.5 space-y-1">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-slate-400 font-semibold uppercase tracking-wider">
                                  Orbit Radius
                                </span>
                                <span className="font-mono-tabular text-cyan-300 font-bold">
                                  {clampedOrbitScale}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min="45"
                                max="220"
                                step="5"
                                aria-label="Orbit Radius"
                                data-testid="hud-orbit-scale-slider"
                                value={clampedOrbitScale}
                                onChange={(e) => onChangeOrbitScale(Number(e.target.value))}
                                className="w-full accent-cyan-400 cursor-pointer"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Row 1: Puzzle Family, Size & Stacked Look ▾ Popover */}
                    <div className="flex items-center gap-1">
                      <select
                        aria-label="Puzzle Family"
                        value={family}
                        onChange={(e) => onChangeFamily(e.target.value as PuzzleFamily)}
                        className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
                      >
                        {FAMILIES.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Puzzle Grid Size"
                        value={size}
                        onChange={(e) => onChangeSize(Number(e.target.value))}
                        className="w-[54px] md:w-[62px] shrink-0 h-8 px-1 md:px-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tabular font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
                      >
                        {supportedSizes.map((s) => (
                          <option key={s} value={s}>
                            {s}×{s}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        data-testid="hud-look-popover-btn"
                        aria-expanded={openPopover === 'look'}
                        onClick={() => setOpenPopover((p) => (p === 'look' ? null : 'look'))}
                        className={`h-8 px-2 md:px-2.5 shrink-0 rounded-lg border text-[11px] md:text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          openPopover === 'look'
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-slate-900 hover:border-cyan-400/60 text-cyan-200'
                        }`}
                      >
                        Look ▾
                      </button>
                    </div>

                    {/* Row 2: Compact Slice Depth + Sorted 6-Col Turn Pad */}
                    <div className="pt-1 border-t border-slate-800/80 space-y-1">
                      {maxDepth > 1 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Turns
                          </span>
                          <select
                            aria-label="Slice Depth"
                            value={activeDepth}
                            onChange={(e) => setSliceDepth(Number(e.target.value))}
                            className="h-6 px-2 rounded-md border border-cyan-500/40 bg-slate-900 font-mono-tabular text-[11px] font-semibold text-cyan-300 focus:outline-none"
                          >
                            {Array.from({ length: maxDepth }, (_, i) => i + 1).map((d) => (
                              <option key={d} value={d}>
                                {getSliceDepthLabel(d)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div
                        className={`grid gap-1 ${
                          turnButtons.length <= 8 ? 'grid-cols-4' : 'grid-cols-6'
                        }`}
                      >
                        {turnButtons.map((btn) => (
                          <button
                            key={btn}
                            type="button"
                            disabled={inspectionActive}
                            onClick={() => onManualTurn(btn)}
                            className="h-6 px-1 rounded border border-slate-700/80 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 disabled:opacity-40 disabled:cursor-not-allowed font-mono-tabular text-[11px] font-semibold text-slate-200 cursor-pointer"
                          >
                            {btn}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* MIDDLE-DOWN: Active Scramble / Auto-Solve / AI Guided Solve Moves strictly in bottom-middle gap */}
                  <div className="flex-1 min-w-0 flex items-end justify-center self-end">
                    {middleDownMovesCard}
                  </div>

                  {/* BOTTOM-RIGHT: Sorted & Stacked Scramble, Auto-Solve, Step/Undo/Reset, Tools ▾ & Hide */}
                  <div
                    data-testid="bottom-right-controls"
                    className="pointer-events-auto relative w-[228px] md:w-[272px] lg:w-[298px] xl:w-[320px] shrink-0 rounded-2xl kubik-hud-panel kubik-sci-corners px-2 lg:px-2.5 py-2 space-y-1.5"
                  >
                    {/* Upward Tools & Camera Popover (Smart Cube, 3D Hands, Speed, Camera Views) */}
                    {openPopover === 'tools' && (
                      <div
                        data-testid="hud-tools-popover"
                        className="absolute bottom-full right-0 mb-2 w-[300px] rounded-2xl border border-cyan-400/50 bg-[#060b17] kubik-sci-corners p-3 shadow-2xl space-y-2.5 z-40"
                      >
                        <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                            Hands, Speed &amp; Camera
                          </span>
                          <button
                            type="button"
                            onClick={() => setOpenPopover(null)}
                            aria-label="Close Tools"
                            className="w-6 h-6 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={onToggleSmartCube}
                            className={`h-8 px-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer truncate ${
                              settings.smartCubeMode
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-700 bg-slate-900 text-slate-300'
                            }`}
                          >
                            Smart Cube
                          </button>
                          <button
                            type="button"
                            data-testid="hud-hands-toggle"
                            onClick={onToggleManualHands}
                            className={`h-8 px-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer truncate ${
                              handsOn
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-700 bg-slate-900 text-slate-300'
                            }`}
                          >
                            {handsOn ? 'Hands: ON' : 'Hands: OFF'}
                          </button>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-slate-300">
                          <span className="shrink-0">Speed</span>
                          <input
                            type="range"
                            min="0.25"
                            max="5"
                            step="0.25"
                            aria-label="Solver Speed"
                            value={settings.solverSpeed}
                            onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                            className="flex-1 min-w-0 accent-cyan-400"
                          />
                          <span className="font-mono-tabular text-cyan-300 w-9 text-right shrink-0">
                            {settings.solverSpeed.toFixed(1)}×
                          </span>
                        </label>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Camera Angle
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['iso', 'front', 'top'] as const).map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => onCameraPreset(preset)}
                                className="h-7 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] capitalize text-slate-200 cursor-pointer"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Row 1: Scramble Intensity + Scramble + Auto-Solve */}
                    <div className="flex items-center gap-1">
                      <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 shrink-0">
                        {(['light', 'medium', 'hard'] as ScrambleIntensity[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => onChangeIntensity(lvl)}
                            className={`px-1 lg:px-1.5 py-1 rounded-md text-[9px] lg:text-[10px] font-semibold capitalize cursor-pointer ${
                              intensity === lvl
                                ? 'bg-slate-700 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {lvl === 'medium' ? 'Med' : lvl}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={inspectionActive}
                        onClick={onScramble}
                        className="flex-1 min-w-0 h-8 px-1 md:px-1.5 lg:px-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-800 disabled:text-slate-500 text-[10px] md:text-[11px] lg:text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Scramble
                      </button>
                      <button
                        type="button"
                        disabled={!canSolveAssist && !inspectionActive}
                        onClick={() =>
                          inspectionActive && onCompleteInspection
                            ? onCompleteInspection()
                            : onAutoSolve()
                        }
                        className="flex-1 min-w-0 h-8 px-1 md:px-1.5 lg:px-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 disabled:border disabled:border-slate-700 text-[10px] md:text-[11px] lg:text-xs font-bold text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        {queueActivity === 'auto' ? 'Solving…' : 'Auto-Solve'}
                      </button>
                    </div>

                    {/* Row 2: Step, Undo, Reset, Tools ▾ & Hide */}
                    <div className="flex items-center gap-0.5 md:gap-1 pt-1 border-t border-slate-800/80">
                      <button
                        type="button"
                        disabled={!canSolveAssist || inspectionActive}
                        onClick={onStepSolve}
                        className="h-7 px-1.5 lg:px-2 rounded-md bg-cyan-500/20 border border-cyan-500/40 hover:bg-cyan-500/30 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 text-[10px] lg:text-[11px] font-semibold text-cyan-200 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Step
                      </button>
                      <button
                        type="button"
                        data-testid="desktop-undo-btn"
                        disabled={inspectionActive || !canUndo}
                        onClick={onUndo}
                        className="h-7 px-1.5 lg:px-2 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] lg:text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        Undo
                      </button>
                      <button
                        type="button"
                        onClick={onReset}
                        className="h-7 px-1.5 lg:px-2 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[10px] lg:text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        data-testid="hud-tools-popover-btn"
                        aria-expanded={openPopover === 'tools'}
                        onClick={() => setOpenPopover((p) => (p === 'tools' ? null : 'tools'))}
                        className={`flex-1 min-w-0 h-7 px-1 md:px-1.5 lg:px-2 rounded-md border text-[10px] lg:text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          openPopover === 'tools' || handsOn
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-slate-900 hover:border-cyan-400/60 text-cyan-200'
                        }`}
                      >
                        Tools ▾
                      </button>
                      <button
                        type="button"
                        data-testid="hud-toggle-controls-btn"
                        aria-label="Hide Controls"
                        title="Hide Controls (H)"
                        onClick={() => setDockCollapsed(true)}
                        className="h-7 px-1.5 lg:px-2 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[10px] lg:text-[11px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap"
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        );
      })()}
    </div>
  );
};
