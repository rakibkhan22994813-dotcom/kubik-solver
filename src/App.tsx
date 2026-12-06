import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ActiveOrbitCompanionType,
  AiActionCommand,
  AppSettings,
  CloudSavePayload,
  DailyQuest,
  FormulaEntry,
  GamePhase,
  MoveToken,
  OrbitCompanionType,
  OrbitRadiiMap,
  PlayerBehaviorModel,
  PuzzleFamily,
  PuzzleHistoryRecord,
  PuzzleStyle,
  ScrambleIntensity,
  SolveRecord,
  SolveSkillLevel,
  SolveStageStep,
  StreakState,
  UserProfile,
} from './types/kubik';
import { KubikScene, KubikSceneHandle } from './three/KubikScene';
import { soundEngine } from './three/soundEngine';
import {
  generateScramble,
  invertMoveSequence,
  normalizePuzzleSizeForFamily,
  optimizeMoveSequence,
  parseFormulaString,
  parseNotation,
} from './logic/puzzleNotation';
import {
  extractUsedInspectionColors,
  getGuidedScanFaces,
  getPaletteForFamily,
  validatePaintedStickers,
} from './logic/cubeStateSolver';
import { buildProfessionalSolvePlan } from './logic/professionalSolver';
import { findBestFormulaMatch } from './logic/aiRequestUtils';
import {
  resolveViewerFaceMapping,
  translateViewerNotation,
  translateViewerSequence,
  ViewerFaceMapping,
  worldToViewerNotation,
} from './logic/cameraOrientation';
import {
  buildInspectionScrambleAndPlan,
  clampOrbitRadiusPct,
  estimateAutoSolveTiers,
  normalizeOrbitCompanions,
  setOrbitRadiusPct,
} from './logic/scannedPuzzleSolver';
import {
  normalizeGlassOccupant,
  normalizePuzzleStyle,
  normalizePuzzleStyles,
  pickNextRandomGlassOccupant,
  togglePuzzleStyleInList,
} from './logic/glassOccupants';
import { summarizeLivePuzzleState } from './logic/puzzleStatus';
import { classifySolveMethod, computeMoveMetrics } from './logic/puzzleRanking';
import { detectMoveOptimizations, scoreAndRateSolve } from './logic/solveAnalyzer';
import {
  advanceQuestsOnEvent,
  calculateSolveXpReward,
  generateDailyQuests,
  getDateKey,
  getPlayerRankBadge,
  updateStreaksForActivity,
} from './logic/questsAndStreaks';
import {
  createEmptyBehaviorModel,
  observePlayerMove,
} from './logic/playerBehaviorTelemetry';
import {
  getMediaPermissionState,
  hasPlayedIntroThisSession,
  markIntroPlayedThisSession,
  resolveInitialGamePhase,
  saveMediaPermissionState,
  shouldRequestInitialMediaPrompt,
} from './logic/deviceAndPermissions';
import { getCachedDriveToken, initDriveAuth } from './services/googleDriveSync';
import { OnboardingModal } from './components/OnboardingModal';
import { IntroCinematic } from './components/IntroCinematic';
import { TitleOverlay } from './components/TitleOverlay';
import { ActiveSolveStepInfo, GuidedSolveStepInfo, HudOverlay } from './components/HudOverlay';
import { ColorModeBar } from './components/ColorModeBar';
import { CameraModeModal, ScannedFaceBatchItem } from './components/CameraModeModal';
import { SolveSummaryModal } from './components/SolveSummaryModal';
import { FormulasModal } from './components/FormulasModal';
import { StatsQuestsModal } from './components/StatsQuestsModal';
import { SettingsModal } from './components/SettingsModal';
import { AiCoachDrawer } from './components/AiCoachDrawer';
import { AutoSolveModal } from './components/AutoSolveModal';
import { NoInternetToast } from './components/NoInternetToast';
import { HistoryModal } from './components/HistoryModal';
import { AppGuideModal } from './components/AppGuideModal';
import { VoiceCommandHudCard, useVoiceCommandController } from './components/VoiceCommandHud';
import {
  appendHistoryRecord,
  canUndoManualMoves,
  completeSolveHistoryEntry,
  createScrambleHistoryEntry,
  loadStoredHistoryRecords,
  parseHistoryScrambleTokens,
  saveStoredHistoryRecords,
} from './logic/historyRecords';
import {
  isLoopbackHostname,
  probeRemoteHealth,
  shouldProbeServerForOnlineStatus,
} from './logic/networkStatus';
import { resolveKeyboardShortcut } from './logic/keyboardShortcuts';

const STORAGE_KEY = 'kubik_save_v1';
const APP_GUIDE_SEEN_KEY = 'kubik_app_guide_seen_v1';

const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  theme: 'obsidian-cyan',
  background: 'sci-fi-galaxy',
  customBackground: {
    mode: 'preset',
    solidColor: '#091224',
    gradientFrom: '#050b18',
    gradientTo: '#16294a',
    gradientAngle: 145,
    gridColor: '#22d3ee',
    photoDataUrl: null,
    videoUrl: null,
    videoName: null,
  },
  introEnabled: true,
  smartCubeMode: false,
  smartCubeStyle: 'all-fusion',
  puzzleStyle: 'classic',
  puzzleStyles: ['classic'],
  orbitCompanion: 'none',
  orbitCompanions: [],
  orbitScale: 100,
  orbitRadii: {},
  glassOccupant: 'alien',
  glassRandomPerRound: true,
  solverSpeed: 1.25,
  vrMode: false,
  showHandsOnManual: false,
  aiConnections: [
    {
      id: 'conn-default-assistant',
      provider: 'gemini',
      label: 'Default AI',
      model: 'kubik-assistant',
      enabled: true,
    },
  ],
};

const DEFAULT_STREAKS: StreakState = {
  dayStreak: 0,
  weekStreak: 0,
  lastActiveDate: '',
  lastActiveWeek: '',
  totalXp: 0,
};

function stripLegacyOfflinePredictionData(model?: PlayerBehaviorModel | null): PlayerBehaviorModel {
  if (!model) return createEmptyBehaviorModel();
  const cleaned = {
    ...(model as PlayerBehaviorModel & { bigramCounts?: unknown; trigramCounts?: unknown }),
  };
  delete cleaned.bigramCounts;
  delete cleaned.trigramCounts;
  return cleaned;
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<CloudSavePayload>;
  } catch {
    return null;
  }
}

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const saved = useMemo(() => loadInitialState(), []);
  const todayKey = getDateKey();

  const [profile, setProfile] = useState<UserProfile | null>(
    saved?.profile ??
      (autostart
        ? {
            name: 'Guest Pilot',
            dob: '2000-01-01',
            age: 26,
            country: 'Bangladesh',
            language: 'English',
            religion: 'Islam',
            createdAt: new Date().toISOString(),
          }
        : null)
  );
  const [settings, setSettings] = useState<AppSettings>(() => {
    const rawSaved = saved?.settings;
    const resolvedStyle: PuzzleStyle = normalizePuzzleStyle(
      rawSaved?.puzzleStyle,
      rawSaved?.smartCubeMode
    );
    const resolvedStyles: PuzzleStyle[] = normalizePuzzleStyles(
      resolvedStyle,
      rawSaved?.puzzleStyles,
      rawSaved?.smartCubeMode
    );
    const rawBg = {
      ...DEFAULT_SETTINGS.customBackground!,
      ...(rawSaved?.customBackground ?? {}),
    };
    const safeCustomBg =
      rawBg.mode === 'video'
        ? { ...rawBg, mode: 'preset' as const, videoUrl: null, videoName: null }
        : rawBg;

    const sanitizedConnections = [
      {
        id: 'conn-default-assistant',
        provider: 'gemini' as const,
        label: 'Default AI',
        model: 'kubik-assistant',
        enabled: true,
      },
    ];

    const normalizedOrbits = normalizeOrbitCompanions(
      rawSaved?.orbitCompanion,
      rawSaved?.orbitCompanions
    );
    const sanitizedOrbitRadii: OrbitRadiiMap = {};
    if (rawSaved?.orbitRadii && typeof rawSaved.orbitRadii === 'object') {
      const allowedRadiusKeys = new Set<ActiveOrbitCompanionType>([
        'sun',
        'planet',
        'galaxy',
        'black-hole',
        'comet',
        'binary-star',
        'pulsar',
        'satellite',
        'asteroid-belt',
      ]);
      for (const [key, val] of Object.entries(rawSaved.orbitRadii)) {
        if (allowedRadiusKeys.has(key as ActiveOrbitCompanionType) && typeof val === 'number') {
          sanitizedOrbitRadii[key as ActiveOrbitCompanionType] = clampOrbitRadiusPct(val);
        }
      }
    }

    return {
      ...DEFAULT_SETTINGS,
      ...(rawSaved ?? {}),
      background: rawSaved?.background ?? DEFAULT_SETTINGS.background,
      customBackground: safeCustomBg,
      smartCubeStyle: rawSaved?.smartCubeStyle ?? DEFAULT_SETTINGS.smartCubeStyle,
      puzzleStyle: resolvedStyles[0] ?? resolvedStyle,
      puzzleStyles: resolvedStyles,
      smartCubeMode: resolvedStyles.includes('smart-tech'),
      orbitCompanion: normalizedOrbits[0] ?? 'none',
      orbitCompanions: normalizedOrbits,
      orbitRadii: sanitizedOrbitRadii,
      glassOccupant: normalizeGlassOccupant(rawSaved?.glassOccupant),
      glassRandomPerRound: rawSaved?.glassRandomPerRound ?? true,
      showHandsOnManual: rawSaved?.showHandsOnManual ?? false,
      aiConnections: sanitizedConnections,
    };
  });
  const [solves, setSolves] = useState<SolveRecord[]>(saved?.solves ?? []);
  const [historyRecords, setHistoryRecords] = useState<PuzzleHistoryRecord[]>(() =>
    Array.isArray(saved?.historyRecords) && saved.historyRecords.length > 0
      ? saved.historyRecords
      : loadStoredHistoryRecords()
  );
  const [quests, setQuests] = useState<DailyQuest[]>(
    saved?.questsDate === todayKey && saved.quests?.length
      ? saved.quests
      : generateDailyQuests(todayKey)
  );
  const [streaks, setStreaks] = useState<StreakState>(saved?.streaks ?? DEFAULT_STREAKS);
  const [behaviorModel, setBehaviorModel] = useState<PlayerBehaviorModel>(() =>
    stripLegacyOfflinePredictionData(saved?.behaviorModel)
  );

  const [phase, setPhase] = useState<GamePhase>(() =>
    resolveInitialGamePhase({
      autostart,
      hasProfile: Boolean(saved?.profile),
      introPlayedThisSession: hasPlayedIntroThisSession(),
    })
  );
  const [touchOrbitMode, setTouchOrbitMode] = useState(false);

  // Mark intro as played for this session as soon as intro phase renders so reloads/edits never replay it twice
  useEffect(() => {
    if (phase === 'intro') {
      markIntroPlayedThisSession();
    }
  }, [phase]);

  // Request Camera & Microphone access ONLY ONCE on the user's very first app startup (never on subsequent launches)
  useEffect(() => {
    if (autostart || phase === 'onboarding' || phase === 'intro') return;
    const current = getMediaPermissionState();
    if (!shouldRequestInitialMediaPrompt(current, autostart)) return;

    saveMediaPermissionState({
      initialPromptDone: true,
      requestedAt: new Date().toISOString(),
    });

    const requestInitialPermissions = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        stream.getTracks().forEach((t) => t.stop());
        saveMediaPermissionState({
          initialPromptDone: true,
          cameraStatus: 'granted',
          micStatus: 'granted',
        });
      } catch {
        // Fallback probe separately in case user granted only one or denied both
        let cam: 'granted' | 'denied' = 'denied';
        let mic: 'granted' | 'denied' = 'denied';
        try {
          const vs = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          vs.getTracks().forEach((t) => t.stop());
          cam = 'granted';
        } catch {
          cam = 'denied';
        }
        try {
          const as = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          as.getTracks().forEach((t) => t.stop());
          mic = 'granted';
        } catch {
          mic = 'denied';
        }
        saveMediaPermissionState({
          initialPromptDone: true,
          cameraStatus: cam,
          micStatus: mic,
        });
      }
    };

    void requestInitialPermissions();
  }, [autostart, phase]);

  // Puzzle state
  const [family, setFamily] = useState<PuzzleFamily>('cube');
  const [size, setSize] = useState<number>(3);
  const [intensity, setIntensity] = useState<ScrambleIntensity>('medium');
  const [queueActivity, setQueueActivity] = useState<'idle' | 'scramble' | 'auto' | 'demo'>('idle');
  const [scrambleStepCount, setScrambleStepCount] = useState<number>(0);
  const [scrambleNotation, setScrambleNotation] = useState<string[]>([]);
  const [webXrSupported, setWebXrSupported] = useState<boolean>(false);
  const [webXrActive, setWebXrActive] = useState<boolean>(false);

  // Move history & timer
  const appliedMovesRef = useRef<MoveToken[]>([]);
  const playerMovesRef = useRef<MoveToken[]>([]);
  const userUndoStackRef = useRef<MoveToken[]>([]);
  const isUndoTriggerRef = useRef<boolean>(false);
  const roundSolveMovesRef = useRef<string[]>([]);
  const activeHistoryIdRef = useRef<string | null>(null);
  const scrambleLenRef = useRef<number>(0);
  const isScrambledRef = useRef<boolean>(false);
  const solveModeRef = useRef<'standard' | 'camera' | 'color'>('standard');
  const usedAiAssistRef = useRef<boolean>(false);
  const solvePlanRef = useRef<SolveStageStep[]>([]);
  const solveStepCursorRef = useRef<number>(0);

  const [moveCount, setMoveCount] = useState(0);
  const [undoDepth, setUndoDepth] = useState(0);
  const [hasAppliedMoves, setHasAppliedMoves] = useState(false);
  const [isScrambledState, setIsScrambledState] = useState(false);
  const [userInteractedAfterScramble, setUserInteractedAfterScramble] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [activeSolveStep, setActiveSolveStep] = useState<ActiveSolveStepInfo | null>(null);
  const [viewerMapping, setViewerMapping] = useState<ViewerFaceMapping>(() =>
    resolveViewerFaceMapping('cube', [5.1, 4.05, 5.95], [0, 1, 0], [0, 0, 0])
  );
  const timerStartRef = useRef<number | null>(null);

  // Modals / Drawers
  const [colorModeActive, setColorModeActive] = useState(false);
  const [guidedFaceIndex, setGuidedFaceIndex] = useState(0);
  const [selectedPaintColor, setSelectedPaintColor] = useState(
    getPaletteForFamily('cube')[0].hex
  );
  const [tileMap, setTileMap] = useState<Record<string, string | null>>({});

  const [showCameraModal, setShowCameraModal] = useState(false);
  const [pendingInspectionFaces, setPendingInspectionFaces] = useState<
    ScannedFaceBatchItem[] | null
  >(null);
  const [inspectionPhase, setInspectionPhase] = useState<'none' | 'inspecting' | 'choosing'>('none');
  const [inspectionFaces, setInspectionFaces] = useState<ScannedFaceBatchItem[]>([]);
  const [guidedModeActive, setGuidedModeActive] = useState(false);
  const [guidedCursor, setGuidedCursor] = useState(0);
  const [showFormulasModal, setShowFormulasModal] = useState(false);
  const [practiceFormula, setPracticeFormula] = useState<FormulaEntry | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAutoSolveModal, setShowAutoSolveModal] = useState(false);
  const [showAiCoach, setShowAiCoach] = useState(false);
  const [showAppGuide, setShowAppGuide] = useState(false);
  const [controlsHidden, setControlsHidden] = useState(false);
  const [noInternetNotice, setNoInternetNotice] = useState<{
    featureName: string;
    triggerId: number;
  } | null>(null);

  // Interactive App Guide remains available on-demand from Menu → App Guide.

  const closeAppGuide = useCallback(() => {
    setShowAppGuide(false);
    try {
      localStorage.setItem(APP_GUIDE_SEEN_KEY, '1');
    } catch {
      // The guide can still be reopened from Menu during this session.
    }
  }, []);
  const [lastSolveResult, setLastSolveResult] = useState<{
    solve: SolveRecord;
    improvementPercent: number | null;
    timeDeltaMs: number | null;
    xpEarned: number;
  } | null>(null);

  // Network & Google Drive auth state
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const isOnline = browserOnline;
  const showNoInternetNotice = useCallback((featureName: string = 'AI') => {
    setNoInternetNotice({ featureName, triggerId: Date.now() });
  }, []);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [hasDriveToken, setHasDriveToken] = useState(false);

  const sceneRef = useRef<KubikSceneHandle | null>(null);
  const solveModalDelayTimerRef = useRef<number | null>(null);

  const clearPendingSolveModalTimer = useCallback(() => {
    if (solveModalDelayTimerRef.current !== null) {
      window.clearTimeout(solveModalDelayTimerRef.current);
      solveModalDelayTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingSolveModalTimer();
    };
  }, [clearPendingSolveModalTimer]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, ...patch };
      if (patch.puzzleStyles !== undefined) {
        const norm = normalizePuzzleStyles(patch.puzzleStyle, patch.puzzleStyles, patch.smartCubeMode);
        next.puzzleStyles = norm;
        next.puzzleStyle = norm[0];
        next.smartCubeMode = norm.includes('smart-tech');
      } else if (patch.puzzleStyle !== undefined && patch.smartCubeMode === undefined) {
        next.puzzleStyles = [patch.puzzleStyle];
        next.smartCubeMode = patch.puzzleStyle === 'smart-tech';
      } else if (patch.smartCubeMode !== undefined && patch.puzzleStyle === undefined) {
        const currentStyles = normalizePuzzleStyles(
          prev.puzzleStyle,
          prev.puzzleStyles,
          prev.smartCubeMode
        );
        const nextStyles = patch.smartCubeMode
          ? currentStyles.includes('smart-tech')
            ? currentStyles
            : [...currentStyles, 'smart-tech' as PuzzleStyle]
          : currentStyles.filter((s) => s !== 'smart-tech');
        const safeStyles: PuzzleStyle[] = nextStyles.length > 0 ? nextStyles : ['classic'];
        next.puzzleStyles = safeStyles;
        next.puzzleStyle = safeStyles[0];
      }
      return next;
    });
  }, []);

  const handleTogglePuzzleStyle = useCallback((style: PuzzleStyle) => {
    setSettings((prev) => {
      const current = normalizePuzzleStyles(
        prev.puzzleStyle,
        prev.puzzleStyles,
        prev.smartCubeMode
      );
      const nextStyles = togglePuzzleStyleInList(current, style);
      return {
        ...prev,
        puzzleStyles: nextStyles,
        puzzleStyle: nextStyles[0],
        smartCubeMode: nextStyles.includes('smart-tech'),
      };
    });
  }, []);

  const handleToggleOrbitCompanion = useCallback(
    (orbId: ActiveOrbitCompanionType) => {
      setSettings((prev) => {
        const current = normalizeOrbitCompanions(prev.orbitCompanion, prev.orbitCompanions);
        const exists = current.includes(orbId);
        const nextList = exists ? current.filter((o) => o !== orbId) : [...current, orbId];
        return {
          ...prev,
          orbitCompanions: nextList,
          orbitCompanion: nextList[0] ?? 'none',
        };
      });
    },
    []
  );

  const handleSetOrbitRadius = useCallback(
    (orbId: ActiveOrbitCompanionType, nextPct: number) => {
      setSettings((prev) => ({
        ...prev,
        orbitRadii: setOrbitRadiusPct(prev.orbitRadii, orbId, nextPct),
      }));
    },
    []
  );

  // Sync body dataset state & root theme tokens for testability & UI theme skins
  useEffect(() => {
    document.body.dataset.state =
      phase === 'solved' ? 'gameover' : phase;
  }, [phase]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  // Configure procedural audio & haptics
  useEffect(() => {
    soundEngine.configure(settings.soundEnabled, settings.vibrationEnabled);
  }, [settings.soundEnabled, settings.vibrationEnabled]);

  // Browser online/offline listener + active server reachability verification on remote hosts
  useEffect(() => {
    let cancelled = false;
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

    const syncConnectivity = async () => {
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (navOnline) {
        if (!cancelled) {
          setBrowserOnline(true);
          setNoInternetNotice(null);
        }
        return;
      }

      if (shouldProbeServerForOnlineStatus({ hostname, navigatorOnLine: navOnline })) {
        const reachable = await probeRemoteHealth();
        if (!cancelled) {
          setBrowserOnline(reachable);
          if (reachable) setNoInternetNotice(null);
        }
        return;
      }

      if (!cancelled) {
        setBrowserOnline(false);
      }
    };

    const onOnline = () => {
      setBrowserOnline(true);
      setNoInternetNotice(null);
    };
    const onOffline = () => {
      setBrowserOnline(false);
      if (shouldProbeServerForOnlineStatus({ hostname, navigatorOnLine: false })) {
        void syncConnectivity();
      }
    };
    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void syncConnectivity();
      }
    };

    void syncConnectivity();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const recoverTimer = !isLoopbackHostname(hostname)
      ? window.setInterval(() => {
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            void syncConnectivity();
          }
        }, 6000)
      : null;

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (recoverTimer !== null) {
        window.clearInterval(recoverTimer);
      }
    };
  }, []);

  // Firebase Auth listener for Google Drive sync
  useEffect(() => {
    return initDriveAuth(
      (user) => {
        setDriveUser(user);
        setHasDriveToken(Boolean(getCachedDriveToken()));
      },
      (user) => {
        setDriveUser(user);
        setHasDriveToken(Boolean(getCachedDriveToken()));
      }
    );
  }, []);

  // Persist dedicated history spreadsheet storage
  useEffect(() => {
    saveStoredHistoryRecords(historyRecords);
  }, [historyRecords]);

  // Persist local save (debounced to prevent main-thread JSON lag during rapid moves)
  const latestPayloadStrRef = useRef<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const payload: CloudSavePayload = {
          version: 1,
          updatedAt: new Date().toISOString(),
          profile,
          settings,
          solves,
          historyRecords,
          questsDate: todayKey,
          quests,
          streaks,
          behaviorModel,
        };
        const serialized = JSON.stringify(payload);
        latestPayloadStrRef.current = serialized;
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch {
        // ignore storage quota errors
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [profile, settings, solves, historyRecords, quests, streaks, behaviorModel, todayKey]);

  useEffect(() => {
    const flushSave = () => {
      try {
        const payload: CloudSavePayload = {
          version: 1,
          updatedAt: new Date().toISOString(),
          profile,
          settings,
          solves,
          historyRecords,
          questsDate: todayKey,
          quests,
          streaks,
          behaviorModel,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore storage quota errors
      }
    };
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('beforeunload', flushSave);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      window.removeEventListener('beforeunload', flushSave);
    };
  }, [profile, settings, solves, historyRecords, quests, streaks, behaviorModel, todayKey]);

  const rankInfo = useMemo(
    () => getPlayerRankBadge(streaks.totalXp, solves.length),
    [streaks.totalXp, solves.length]
  );

  const guidedFaces = useMemo(() => getGuidedScanFaces(family), [family]);
  const activeGuidedFace = guidedFaces[guidedFaceIndex] ?? guidedFaces[0];
  const activeFaceCellColors = useMemo(() => {
    if (!colorModeActive || !activeGuidedFace) return {};
    return sceneRef.current?.getFaceCellColors(activeGuidedFace.normal) ?? {};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorModeActive, activeGuidedFace, tileMap, family, size]);

  const getLiveElapsedMs = useCallback(() => {
    if (phase === 'playing' && timerRunning && timerStartRef.current !== null) {
      return Math.max(0, performance.now() - timerStartRef.current);
    }
    return elapsedMs;
  }, [phase, timerRunning, elapsedMs]);

  const toSolveStepInfo = useCallback(
    (plan: SolveStageStep[], index: number): ActiveSolveStepInfo | null => {
      const step = plan[index];
      if (!step) return null;
      return {
        stage: step.stage,
        formulaName: step.formulaName,
        reason: step.reason,
        notation: step.move.notation,
        stepIndex: index,
        totalSteps: plan.length,
      };
    },
    []
  );

  const guidedStepInfo = useMemo<GuidedSolveStepInfo | null>(() => {
    if (!guidedModeActive || colorModeActive || inspectionPhase !== 'none') return null;
    const step = solvePlanRef.current[guidedCursor];
    if (!step) return null;
    const viewerNotation = worldToViewerNotation(step.move.notation, viewerMapping);
    return {
      stage: step.stage,
      formulaName: step.formulaName,
      worldNotation: step.move.notation,
      viewerNotation,
      stepIndex: guidedCursor,
      totalSteps: solvePlanRef.current.length,
      frontLabel: viewerMapping.frontLabel,
    };
  }, [guidedModeActive, colorModeActive, inspectionPhase, guidedCursor, viewerMapping, moveCount]);

  const autoSolveEstimates = useMemo(() => {
    if (!showAutoSolveModal) {
      return {
        beginner: { steps: 0, estimatedSeconds: 0 },
        medium: { steps: 0, estimatedSeconds: 0 },
        advance: { steps: 0, estimatedSeconds: 0 },
      };
    }
    return estimateAutoSolveTiers(
      family,
      size,
      appliedMovesRef.current,
      queueActivity === 'idle' ? sceneRef.current?.getPieceStatesSnapshot() : undefined,
      settings.solverSpeed
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAutoSolveModal, family, size, settings.solverSpeed, moveCount, hasAppliedMoves, queueActivity]);

  const resetTracking = useCallback(() => {
    clearPendingSolveModalTimer();
    userUndoStackRef.current = [];
    isUndoTriggerRef.current = false;
    roundSolveMovesRef.current = [];
    activeHistoryIdRef.current = null;
    appliedMovesRef.current = [];
    playerMovesRef.current = [];
    solvePlanRef.current = [];
    solveStepCursorRef.current = 0;
    scrambleLenRef.current = 0;
    isScrambledRef.current = false;
    setIsScrambledState(false);
    setGuidedModeActive(false);
    setGuidedCursor(0);
    setUserInteractedAfterScramble(false);
    timerStartRef.current = null;
    usedAiAssistRef.current = false;
    setActiveSolveStep(null);
    setMoveCount(0);
    setUndoDepth(0);
    setScrambleStepCount(0);
    setScrambleNotation([]);
    setHasAppliedMoves(false);
    setElapsedMs(0);
    setTimerRunning(false);
  }, [clearPendingSolveModalTimer]);

  const runScrambleForPuzzle = useCallback(
    (targetFamily: PuzzleFamily, targetSize: number, targetIntensity: ScrambleIntensity) => {
      clearPendingSolveModalTimer();
      userUndoStackRef.current = [];
      isUndoTriggerRef.current = false;
      roundSolveMovesRef.current = [];
      setLastSolveResult(null);
      setPracticeFormula(null);
      setColorModeActive(false);
      setActiveSolveStep(null);
      sceneRef.current?.flushPendingForNewScramble();

      // Spawn a fresh random character inside every scrambled puzzle round
      setSettings((prev) => {
        if (prev.glassRandomPerRound === false) {
          return prev;
        }
        return {
          ...prev,
          glassOccupant: pickNextRandomGlassOccupant(prev.glassOccupant),
        };
      });

      const priorMoves = appliedMovesRef.current;
      playerMovesRef.current = [];
      solvePlanRef.current = [];
      solveStepCursorRef.current = 0;
      usedAiAssistRef.current = false;
      isScrambledRef.current = true;
      setIsScrambledState(true);
      setUserInteractedAfterScramble(false);
      timerStartRef.current = null;
      setTimerRunning(false);
      setMoveCount(0);
      setUndoDepth(0);
      setElapsedMs(0);

      const scrambleMoves = generateScramble(targetFamily, targetSize, targetIntensity);
      const scrambleStrings = scrambleMoves.map((m) => m.notation);
      scrambleLenRef.current = scrambleMoves.length;
      setScrambleStepCount(scrambleMoves.length);
      setScrambleNotation(scrambleStrings);
      appliedMovesRef.current = optimizeMoveSequence(targetFamily, targetSize, [
        ...priorMoves,
        ...scrambleMoves,
      ]);
      solveModeRef.current = 'standard';
      setHasAppliedMoves(appliedMovesRef.current.length > 0);

      const histEntry = createScrambleHistoryEntry({
        family: targetFamily,
        size: targetSize,
        scrambleNotation: scrambleStrings,
      });
      activeHistoryIdRef.current = histEntry.id;
      setHistoryRecords((prev) => appendHistoryRecord(prev, histEntry));

      sceneRef.current?.enqueueMoves(scrambleMoves, 'scramble', {
        animate: true,
        showHands: true,
      });
    },
    [clearPendingSolveModalTimer]
  );

  const handleScramble = useCallback(() => {
    runScrambleForPuzzle(family, size, intensity);
  }, [family, size, intensity, runScrambleForPuzzle]);

  const handleAutoSolve = useCallback(
    (
      skillLevel: SolveSkillLevel = 'advance',
      overrideFamily?: PuzzleFamily,
      overrideSize?: number
    ) => {
      if (queueActivity === 'auto') return;
      if (queueActivity === 'scramble' || queueActivity === 'demo') {
        sceneRef.current?.flushScrambleInstant();
      }
      if (appliedMovesRef.current.length === 0 && !isScrambledRef.current) return;
      userUndoStackRef.current = [];
      isUndoTriggerRef.current = false;
      setUndoDepth(0);
      usedAiAssistRef.current = true;
      setUserInteractedAfterScramble(false);
      const targetFam = overrideFamily ?? family;
      const targetSz = overrideSize ?? size;
      const plan = buildProfessionalSolvePlan(
        targetFam,
        targetSz,
        appliedMovesRef.current,
        sceneRef.current?.getPieceStatesSnapshot(),
        skillLevel
      );
      if (plan.length === 0) return;
      solvePlanRef.current = plan;
      solveStepCursorRef.current = 0;
      setActiveSolveStep(toSolveStepInfo(plan, 0));

      if (isScrambledRef.current && timerStartRef.current === null) {
        timerStartRef.current = performance.now();
        setTimerRunning(true);
      }
      const speedMultiplier =
        skillLevel === 'beginner' ? 0.72 : skillLevel === 'medium' ? 1.0 : 1.55;

      sceneRef.current?.enqueueMoves(
        plan.map((s) => s.move),
        'auto',
        {
          animate: true,
          showHands: true,
          speedMultiplier,
        }
      );
    },
    [family, size, queueActivity, toSolveStepInfo]
  );

  const handleStepSolve = useCallback(
    (overrideFamily?: PuzzleFamily, overrideSize?: number) => {
      if (queueActivity === 'scramble' || queueActivity === 'demo') {
        sceneRef.current?.flushScrambleInstant();
      }
      if (appliedMovesRef.current.length === 0 && !isScrambledRef.current) return;
      userUndoStackRef.current = [];
      isUndoTriggerRef.current = false;
      setUndoDepth(0);
      usedAiAssistRef.current = true;
      setUserInteractedAfterScramble(false);
      const targetFam = overrideFamily ?? family;
      const targetSz = overrideSize ?? size;

      if (
        solvePlanRef.current.length === 0 ||
        solveStepCursorRef.current >= solvePlanRef.current.length
      ) {
        const plan = buildProfessionalSolvePlan(
          targetFam,
          targetSz,
          appliedMovesRef.current,
          sceneRef.current?.getPieceStatesSnapshot()
        );
        solvePlanRef.current = plan;
        solveStepCursorRef.current = 0;
      }

      const step = solvePlanRef.current[solveStepCursorRef.current];
      if (step) {
        setActiveSolveStep(toSolveStepInfo(solvePlanRef.current, solveStepCursorRef.current));
        if (isScrambledRef.current && timerStartRef.current === null) {
          timerStartRef.current = performance.now();
          setTimerRunning(true);
        }
        sceneRef.current?.enqueueMoves([step.move], 'auto', {
          animate: true,
          showHands: true,
        });
      }
    },
    [family, size, queueActivity, toSolveStepInfo]
  );

  const handleUndo = useCallback(
    (overrideFamily?: PuzzleFamily, overrideSize?: number) => {
      if (userUndoStackRef.current.length === 0) return;
      const last = userUndoStackRef.current.pop();
      if (!last) return;
      setUndoDepth(userUndoStackRef.current.length);
      isUndoTriggerRef.current = true;
      const invSeq = invertMoveSequence(overrideFamily ?? family, overrideSize ?? size, [last]);
      sceneRef.current?.enqueueMoves(invSeq, 'manual', {
        animate: true,
        showHands: settings.showHandsOnManual ?? false,
      });
    },
    [family, size, settings.showHandsOnManual]
  );

  const handleReset = useCallback(() => {
    setPracticeFormula(null);
    setColorModeActive(false);
    resetTracking();
    sceneRef.current?.resetSolved();
  }, [resetTracking]);

  // Unified desktop cubing & HUD keyboard shortcuts (R/U/F/L/D/B, M/E/S, Z Undo, Space Scramble, V Camera, H Hide/Show)
  useEffect(() => {
    const isAnyModalOpen =
      showCameraModal ||
      showFormulasModal ||
      showHistoryModal ||
      showStatsModal ||
      showSettingsModal ||
      showAutoSolveModal ||
      showAiCoach ||
      showAppGuide;

    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveKeyboardShortcut({
        key: e.key,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        family,
        size,
        isPlaying: phase === 'playing',
        isModalOpen: isAnyModalOpen,
        isColorMode: colorModeActive,
        isInspectionMode: inspectionPhase !== 'none',
        activeTagName: document.activeElement?.tagName ?? '',
      });
      if (!action) return;

      if (action.type === 'toggle_controls') {
        e.preventDefault();
        setControlsHidden((prev) => !prev);
        return;
      }
      if (action.type === 'camera_iso') {
        e.preventDefault();
        sceneRef.current?.setCameraPreset('iso');
        return;
      }
      if (action.type === 'undo') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (action.type === 'scramble') {
        e.preventDefault();
        if (queueActivity !== 'auto' && queueActivity !== 'scramble') {
          handleScramble();
        }
        return;
      }
      if (action.type === 'move') {
        const activeMap = sceneRef.current?.getViewerFaceMapping() ?? viewerMapping;
        const translated = translateViewerNotation(action.notation, activeMap);
        const tok = parseNotation(family, size, translated);
        if (tok) {
          sceneRef.current?.enqueueMoves([tok], 'manual', {
            animate: true,
            showHands: settings.showHandsOnManual ?? false,
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    colorModeActive,
    inspectionPhase,
    family,
    size,
    viewerMapping,
    settings.showHandsOnManual,
    showCameraModal,
    showFormulasModal,
    showHistoryModal,
    showStatsModal,
    showSettingsModal,
    showAutoSolveModal,
    showAiCoach,
    showAppGuide,
    queueActivity,
    handleUndo,
    handleScramble,
  ]);

  const handleMoveExecuted = useCallback(
    (move: MoveToken, source: 'manual' | 'scramble' | 'auto' | 'demo') => {
      if (source === 'manual' || source === 'auto' || source === 'demo') {
        appliedMovesRef.current = optimizeMoveSequence(family, size, [
          ...appliedMovesRef.current,
          move,
        ]);
        setHasAppliedMoves(appliedMovesRef.current.length > 0);
        if (isScrambledRef.current && (source === 'manual' || source === 'auto')) {
          roundSolveMovesRef.current.push(move.notation);
        }
        // Start solving timer ONLY if the puzzle has been scrambled first AND a piece move occurs
        if (
          isScrambledRef.current &&
          (source === 'manual' || source === 'auto') &&
          timerStartRef.current === null
        ) {
          timerStartRef.current = performance.now();
          setTimerRunning(true);
        }
        if (source === 'auto') {
          userUndoStackRef.current = [];
          isUndoTriggerRef.current = false;
          setUndoDepth(0);
          const nextIdx = solveStepCursorRef.current + 1;
          solveStepCursorRef.current = nextIdx;
          if (nextIdx < solvePlanRef.current.length) {
            setActiveSolveStep(toSolveStepInfo(solvePlanRef.current, nextIdx));
          } else {
            setActiveSolveStep(null);
          }
        }
        if (source === 'manual' || source === 'demo') {
          if (source === 'manual') {
            playerMovesRef.current.push(move);
            if (isScrambledRef.current) {
              setUserInteractedAfterScramble(true);
            }
            const wasUndo = isUndoTriggerRef.current;
            if (wasUndo) {
              isUndoTriggerRef.current = false;
            } else {
              userUndoStackRef.current.push(move);
              setUndoDepth(userUndoStackRef.current.length);
            }
            setBehaviorModel((prev) =>
              observePlayerMove(prev, move.notation, Date.now(), wasUndo)
            );
          } else {
            setUserInteractedAfterScramble(false);
          }

          if (source === 'manual' && guidedModeActive && solvePlanRef.current.length > 0) {
            const expectedStep = solvePlanRef.current[solveStepCursorRef.current];
            if (expectedStep && expectedStep.move.notation === move.notation) {
              const nextCursor = solveStepCursorRef.current + 1;
              solveStepCursorRef.current = nextCursor;
              setGuidedCursor(nextCursor);
              if (nextCursor >= solvePlanRef.current.length) {
                setGuidedModeActive(false);
              }
            } else {
              const updatedPlan = buildProfessionalSolvePlan(
                family,
                size,
                appliedMovesRef.current,
                sceneRef.current?.getPieceStatesSnapshot(),
                'advance'
              );
              solvePlanRef.current = updatedPlan;
              solveStepCursorRef.current = 0;
              setGuidedCursor(0);
              if (updatedPlan.length === 0) {
                setGuidedModeActive(false);
              }
            }
          } else {
            solvePlanRef.current = [];
            solveStepCursorRef.current = 0;
            setGuidedModeActive(false);
            setGuidedCursor(0);
            setActiveSolveStep(null);
          }
        } else if (source === 'auto') {
          setUserInteractedAfterScramble(false);
        }
        if (source !== 'demo' && isScrambledRef.current) {
          setMoveCount((c) => c + 1);
        }
      }
    },
    [family, guidedModeActive, size, toSolveStepInfo]
  );

  const handleUserCubeInteract = useCallback(() => {
    if (
      isScrambledRef.current &&
      queueActivity === 'idle' &&
      !activeSolveStep &&
      !colorModeActive
    ) {
      setUserInteractedAfterScramble(true);
    }
  }, [queueActivity, activeSolveStep, colorModeActive]);

  const handlePuzzleSolved = useCallback(() => {
    if (!isScrambledRef.current) {
      // Unscrambled free-play returned to solved: clear move tracking cleanly without scoring a fake solve
      resetTracking();
      return;
    }

    const finalTimeMs =
      timerStartRef.current !== null
        ? Math.max(400, Math.round(performance.now() - timerStartRef.current))
        : 1000;
    timerStartRef.current = null;
    isScrambledRef.current = false;
    setIsScrambledState(false);
    setUserInteractedAfterScramble(false);
    setTimerRunning(false);
    setElapsedMs(finalTimeMs);

    const playerMoves = playerMovesRef.current;
    const completedSolveMoves =
      roundSolveMovesRef.current.length > 0
        ? [...roundSolveMovesRef.current]
        : playerMoves.map((m) => m.notation);
    const activeScrambleMoves =
      scrambleNotation.length > 0
        ? scrambleNotation
        : appliedMovesRef.current.map((m) => m.notation);

    const effectiveMoveCount = Math.max(completedSolveMoves.length, playerMoves.length, moveCount, 1);
    const moveMetrics = computeMoveMetrics(family, playerMoves);
    const detectedMethod = classifySolveMethod(family, size, playerMoves, usedAiAssistRef.current);
    const tips = detectMoveOptimizations(family, size, playerMoves);
    const statsRes = scoreAndRateSolve({
      family,
      size,
      intensity,
      timeMs: finalTimeMs,
      moveCount: effectiveMoveCount,
      scrambleLength: Math.max(10, scrambleLenRef.current),
      usedAiAssist: usedAiAssistRef.current,
      previousSolves: solves,
    });

    const newSolve: SolveRecord = {
      id: `solve-${Date.now()}`,
      timestamp: new Date().toISOString(),
      family,
      size,
      intensity,
      timeMs: finalTimeMs,
      moveCount: effectiveMoveCount,
      obtmMoveCount: moveMetrics.obtmMoves > 0 ? moveMetrics.obtmMoves : effectiveMoveCount,
      etmMoveCount: moveMetrics.etmMoves > 0 ? moveMetrics.etmMoves : effectiveMoveCount,
      rotationCount: moveMetrics.rotationCount,
      methodId: detectedMethod,
      verification: usedAiAssistRef.current ? 'assisted' : 'verified',
      tps: statsRes.tps,
      score: statsRes.score,
      rating: statsRes.rating,
      usedAiAssist: usedAiAssistRef.current,
      mode: solveModeRef.current,
      tips,
    };

    setSolves((prev) => [...prev, newSolve]);

    const historyTargetId = activeHistoryIdRef.current;
    activeHistoryIdRef.current = null;
    setHistoryRecords((prev) =>
      completeSolveHistoryEntry(prev, historyTargetId, {
        family,
        size,
        scrambleNotation: activeScrambleMoves,
        solveNotation: completedSolveMoves,
        steps: effectiveMoveCount,
        timeMs: finalTimeMs,
      })
    );

    const qRes = advanceQuestsOnEvent(quests, { type: 'solve', solve: newSolve });
    setQuests(qRes.quests);
    const solveXp = calculateSolveXpReward(newSolve, streaks.dayStreak);
    const totalXpGain = solveXp + statsRes.score + qRes.xpGained;
    setStreaks((prev) => updateStreaksForActivity(prev, new Date(), totalXpGain));

    // Reset active move history now that puzzle is solved so Auto-Solve resets cleanly
    userUndoStackRef.current = [];
    isUndoTriggerRef.current = false;
    roundSolveMovesRef.current = [];
    setUndoDepth(0);
    appliedMovesRef.current = [];
    playerMovesRef.current = [];
    solvePlanRef.current = [];
    solveStepCursorRef.current = 0;
    setActiveSolveStep(null);
    setHasAppliedMoves(false);
    setScrambleStepCount(0);
    setScrambleNotation([]);

    const solveResultPayload = {
      solve: newSolve,
      improvementPercent: statsRes.improvementPercent,
      timeDeltaMs: statsRes.timeDeltaMs,
      xpEarned: totalXpGain,
    };

    const activeStylesNow = normalizePuzzleStyles(
      settings.puzzleStyle,
      settings.puzzleStyles,
      settings.smartCubeMode
    );
    const modalDelayMs = activeStylesNow.includes('crystal-glass') ? 1650 : 650;

    // Let crystal-glass puzzles break apart and fade the interior occupant cleanly before showing summary
    clearPendingSolveModalTimer();
    solveModalDelayTimerRef.current = window.setTimeout(() => {
      solveModalDelayTimerRef.current = null;
      setLastSolveResult(solveResultPayload);
      setPhase('solved');
    }, modalDelayMs);
  }, [
    family,
    size,
    intensity,
    moveCount,
    scrambleNotation,
    settings.puzzleStyle,
    settings.puzzleStyles,
    settings.smartCubeMode,
    solves,
    quests,
    streaks.dayStreak,
    resetTracking,
    clearPendingSolveModalTimer,
  ]);

  const handleDemonstrateFormula = useCallback(
    (formula: FormulaEntry) => {
      setShowFormulasModal(false);
      setColorModeActive(false);
      setLastSolveResult(null);
      const targetSize = normalizePuzzleSizeForFamily(
        formula.family,
        formula.targetSize ?? Math.max(size, formula.minSize)
      );
      const solveTokens = parseFormulaString(formula.family, targetSize, formula.notation);
      if (solveTokens.length === 0) return;

      // A formula listed as a solution is inverted to create its matching scramble.
      // The live puzzle is scrambled first; the learner then performs the displayed
      // original formula manually rather than watching the answer execute for them.
      const setupMoves = invertMoveSequence(formula.family, targetSize, solveTokens);
      if (setupMoves.length === 0) return;

      resetTracking();
      sceneRef.current?.flushPendingForNewScramble();
      setPracticeFormula(formula);
      setPhase('playing');
      if (formula.family !== family) setFamily(formula.family);
      if (targetSize !== size) setSize(targetSize);

      window.setTimeout(() => {
        sceneRef.current?.flushPendingForNewScramble();
        sceneRef.current?.resetSolved();

        userUndoStackRef.current = [];
        isUndoTriggerRef.current = false;
        roundSolveMovesRef.current = [];
        playerMovesRef.current = [];
        solvePlanRef.current = [];
        solveStepCursorRef.current = 0;
        usedAiAssistRef.current = false;
        isScrambledRef.current = true;
        setIsScrambledState(true);
        setUserInteractedAfterScramble(false);
        timerStartRef.current = null;
        setTimerRunning(false);
        setElapsedMs(0);
        setMoveCount(0);
        setUndoDepth(0);
        setActiveSolveStep(null);
        scrambleLenRef.current = setupMoves.length;
        setScrambleStepCount(setupMoves.length);
        setScrambleNotation(setupMoves.map((move) => move.notation));
        appliedMovesRef.current = optimizeMoveSequence(formula.family, targetSize, setupMoves);
        setHasAppliedMoves(appliedMovesRef.current.length > 0);
        solveModeRef.current = 'standard';

        const histEntry = createScrambleHistoryEntry({
          family: formula.family,
          size: targetSize,
          scrambleNotation: setupMoves.map((move) => move.notation),
        });
        activeHistoryIdRef.current = histEntry.id;
        setHistoryRecords((prev) => appendHistoryRecord(prev, histEntry));

        sceneRef.current?.enqueueMoves(setupMoves, 'scramble', {
          animate: true,
          showHands: true,
        });

        const qRes = advanceQuestsOnEvent(quests, { type: 'formula-demo' });
        setQuests(qRes.quests);
        if (qRes.xpGained > 0) {
          setStreaks((prev) => updateStreaksForActivity(prev, new Date(), qRes.xpGained));
        }
      }, 260);
    },
    [family, size, quests, resetTracking]
  );

  const handleEnterColorMode = useCallback(() => {
    setShowCameraModal(false);
    resetTracking();
    setColorModeActive(true);
    setGuidedFaceIndex(0);
    setSelectedPaintColor(getPaletteForFamily(family)[0].hex);
    sceneRef.current?.enterColorModeBlank();
    const firstFace = getGuidedScanFaces(family)[0];
    if (firstFace) {
      window.setTimeout(() => {
        sceneRef.current?.focusFaceNormal(firstFace.normal);
      }, 60);
    }
  }, [family, resetTracking]);

  const handleSelectGuidedFace = useCallback(
    (index: number) => {
      const target = guidedFaces[index];
      setGuidedFaceIndex(index);
      if (target) {
        sceneRef.current?.focusFaceNormal(target.normal);
      }
    },
    [guidedFaces]
  );

  const handleApplyMultiFaceToColorMode = useCallback(
    (batch: ScannedFaceBatchItem[]) => {
      const wasActive = colorModeActive;
      const faces = getGuidedScanFaces(family);
      setShowCameraModal(false);
      if (!wasActive) {
        resetTracking();
        setColorModeActive(true);
        setGuidedFaceIndex(0);
        setSelectedPaintColor(getPaletteForFamily(family)[0].hex);
        sceneRef.current?.enterColorModeBlank();
      }
      window.setTimeout(() => {
        let lastIdx = guidedFaceIndex;
        for (const item of batch) {
          sceneRef.current?.paintFaceByNormal(item.normal, item.hexGrid, item.cellColors);
          lastIdx = item.faceIndex;
        }
        const nextIdx = (lastIdx + 1) % Math.max(1, faces.length);
        setGuidedFaceIndex(nextIdx);
        if (faces[nextIdx]) {
          window.setTimeout(() => {
            sceneRef.current?.focusFaceNormal(faces[nextIdx].normal);
          }, 180);
        }
      }, wasActive ? 20 : 80);
    },
    [colorModeActive, family, guidedFaceIndex, resetTracking]
  );

  const handleAutoFillRemainingColorMode = useCallback(() => {
    const faces = getGuidedScanFaces(family);
    const palette = getPaletteForFamily(family);
    const currentMap = sceneRef.current?.getTileColorMap() ?? tileMap;
    const usedCounts = new Map<string, number>();
    for (const val of Object.values(currentMap)) {
      if (val) {
        const key = val.toLowerCase();
        usedCounts.set(key, (usedCounts.get(key) ?? 0) + 1);
      }
    }

    const totalTiles = Object.keys(currentMap).length;
    const perFace = Math.max(1, Math.round(totalTiles / Math.max(1, faces.length)));

    faces.forEach((face, idx) => {
      const cellMap = sceneRef.current?.getFaceCellColors(face.normal) ?? {};
      const entries = Object.entries(cellMap);
      const missingIds = entries.filter(([, hex]) => !hex).map(([id]) => id);
      if (missingIds.length === 0) return;

      // Pick the least-used color from palette so counts stay balanced
      let chosenHex = palette[idx % palette.length].hex;
      for (const opt of palette) {
        if ((usedCounts.get(opt.hex.toLowerCase()) ?? 0) < perFace) {
          chosenHex = opt.hex;
          break;
        }
      }

      for (const cellId of missingIds) {
        sceneRef.current?.paintCellByFaceNormal(face.normal, cellId, chosenHex);
        usedCounts.set(chosenHex.toLowerCase(), (usedCounts.get(chosenHex.toLowerCase()) ?? 0) + 1);
      }
    });
  }, [family, tileMap]);

  const handleApplyColorMode = useCallback(
    (mode: 'manual' | 'auto' | 'step') => {
      const currentMap = sceneRef.current?.getTileColorMap() ?? tileMap;
      const val = validatePaintedStickers(family, size, currentMap);
      if (!val.valid && val.missingCount > 0) {
        return;
      }
      const cleanMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(currentMap)) {
        if (v) cleanMap[k] = v;
      }

      const colorFaces: ScannedFaceBatchItem[] = guidedFaces.map((f, idx) => {
        const faceCells = sceneRef.current?.getFaceCellColors(f.normal) ?? {};
        const cleanedCells: Record<string, string> = {};
        for (const [k, v] of Object.entries(faceCells)) {
          if (v) cleanedCells[k] = v;
        }
        return {
          faceIndex: idx,
          normal: f.normal,
          hexGrid: [],
          cellColors: cleanedCells,
        };
      });

      setColorModeActive(false);
      solveModeRef.current = 'color';
      solvePlanRef.current = [];
      solveStepCursorRef.current = 0;
      userUndoStackRef.current = [];
      isUndoTriggerRef.current = false;
      roundSolveMovesRef.current = [];
      setUndoDepth(0);
      setActiveSolveStep(null);

      const res = sceneRef.current?.applyExactStickerState({ colorMap: cleanMap });
      if (!res || res.alreadySolved) {
        resetTracking();
        return;
      }

      const applyMovesAndExecute = (
        scrambleMoves: MoveToken[],
        piecesSnapshot?: ReturnType<KubikSceneHandle['getPieceStatesSnapshot']>
      ) => {
        const scrambleStrings = scrambleMoves.map((m) => m.notation);
        appliedMovesRef.current = scrambleMoves;
        scrambleLenRef.current = scrambleMoves.length;
        setScrambleStepCount(scrambleMoves.length);
        setScrambleNotation(scrambleStrings);
        isScrambledRef.current = true;
        setIsScrambledState(true);
        setUserInteractedAfterScramble(false);
        setHasAppliedMoves(scrambleMoves.length > 0);

        const histEntry = createScrambleHistoryEntry({
          family,
          size,
          scrambleNotation: scrambleStrings,
        });
        activeHistoryIdRef.current = histEntry.id;
        setHistoryRecords((prev) => appendHistoryRecord(prev, histEntry));

        const plan = buildProfessionalSolvePlan(
          family,
          size,
          scrambleMoves,
          piecesSnapshot,
          'advance'
        );

        if (mode === 'auto' && plan.length > 0) {
          usedAiAssistRef.current = true;
          timerStartRef.current = performance.now();
          setTimerRunning(true);
          solvePlanRef.current = plan;
          solveStepCursorRef.current = 0;
          setActiveSolveStep(toSolveStepInfo(plan, 0));
          sceneRef.current?.enqueueMoves(
            plan.map((s) => s.move),
            'auto',
            { animate: true, showHands: true }
          );
        } else if (mode === 'step' && plan[0]) {
          usedAiAssistRef.current = true;
          timerStartRef.current = performance.now();
          setTimerRunning(true);
          solvePlanRef.current = plan;
          solveStepCursorRef.current = 0;
          setActiveSolveStep(toSolveStepInfo(plan, 0));
          sceneRef.current?.enqueueMoves([plan[0].move], 'auto', {
            animate: true,
            showHands: true,
          });
        } else {
          timerStartRef.current = null;
          setTimerRunning(false);
          setElapsedMs(0);
        }
      };

      if (res.reconstructed) {
        const planAdvance = buildProfessionalSolvePlan(
          family,
          size,
          [],
          res.piecesSnapshot,
          'advance'
        );
        const impliedScramble = invertMoveSequence(
          family,
          size,
          planAdvance.map((s) => s.move)
        );
        applyMovesAndExecute(impliedScramble, res.piecesSnapshot);
        return;
      }

      const fallbackPlan = buildInspectionScrambleAndPlan(family, size, colorFaces);
      if (fallbackPlan.isUniform || fallbackPlan.scrambleMoves.length === 0) {
        resetTracking();
        sceneRef.current?.resetSolved();
        return;
      }
      sceneRef.current?.exitInspectionWithMoves(fallbackPlan.scrambleMoves);
      applyMovesAndExecute(
        fallbackPlan.scrambleMoves,
        sceneRef.current?.getPieceStatesSnapshot()
      );
    },
    [family, guidedFaces, resetTracking, size, tileMap, toSolveStepInfo]
  );

  const handleStartInspection = useCallback(
    (faces: ScannedFaceBatchItem[]) => {
      setShowCameraModal(false);
      setPendingInspectionFaces(null);
      setColorModeActive(false);
      resetTracking();
      setInspectionFaces(faces);
      setInspectionPhase('inspecting');
      const used = extractUsedInspectionColors(faces);
      setSelectedPaintColor(used[0]?.hex ?? getPaletteForFamily(family)[0].hex);
      window.setTimeout(() => {
        sceneRef.current?.previewInspectionFaces(faces);
      }, 40);
    },
    [family, resetTracking]
  );

  const handleConfirmFullCameraScan = useCallback(
    (faces: ScannedFaceBatchItem[]) => {
      // Immediately render and simulate the full scanned puzzle on the 3D viewport
      handleStartInspection(faces);
    },
    [handleStartInspection]
  );

  const inspectionUsedColors = useMemo(() => {
    if (inspectionPhase === 'none') return [];
    return extractUsedInspectionColors(inspectionFaces, tileMap);
  }, [inspectionPhase, inspectionFaces, tileMap]);

  const handleCancelInspection = useCallback(() => {
    setInspectionPhase('none');
    setInspectionFaces([]);
    handleReset();
  }, [handleReset]);

  const handleCompleteInspection = useCallback(() => {
    setInspectionPhase('choosing');
  }, []);

  const handleChooseInspectionSolveMode = useCallback(
    (mode: 'auto' | 'guided' | 'self') => {
      setInspectionPhase('none');
      solveModeRef.current = 'camera';
      userUndoStackRef.current = [];
      isUndoTriggerRef.current = false;
      roundSolveMovesRef.current = [];
      setUndoDepth(0);

      const res = sceneRef.current?.applyExactStickerState({
        scannedFaces: inspectionFaces,
      });

      if (!res || res.alreadySolved) {
        resetTracking();
        return;
      }

      const startSolvedMode = (
        scrambleMoves: MoveToken[],
        piecesSnapshot?: ReturnType<KubikSceneHandle['getPieceStatesSnapshot']>
      ) => {
        const scrambleStrings = scrambleMoves.map((m) => m.notation);
        appliedMovesRef.current = scrambleMoves;
        scrambleLenRef.current = scrambleMoves.length;
        setScrambleStepCount(scrambleMoves.length);
        setScrambleNotation(scrambleStrings);
        isScrambledRef.current = true;
        setIsScrambledState(true);
        setUserInteractedAfterScramble(false);
        setHasAppliedMoves(scrambleMoves.length > 0);

        const histEntry = createScrambleHistoryEntry({
          family,
          size,
          scrambleNotation: scrambleStrings,
        });
        activeHistoryIdRef.current = histEntry.id;
        setHistoryRecords((prev) => appendHistoryRecord(prev, histEntry));

        if (mode === 'auto') {
          setGuidedModeActive(false);
          setShowAutoSolveModal(true);
        } else if (mode === 'guided') {
          const planAdvance = buildProfessionalSolvePlan(
            family,
            size,
            scrambleMoves,
            piecesSnapshot,
            'advance'
          );
          solvePlanRef.current = planAdvance;
          solveStepCursorRef.current = 0;
          setGuidedCursor(0);
          setGuidedModeActive(planAdvance.length > 0);
          if (planAdvance.length > 0) {
            timerStartRef.current = performance.now();
            setTimerRunning(true);
          }
        } else {
          setGuidedModeActive(false);
          setMoveCount(0);
          timerStartRef.current = null;
          setTimerRunning(false);
          setElapsedMs(0);
        }
      };

      if (res.reconstructed) {
        const planAdvance = buildProfessionalSolvePlan(
          family,
          size,
          [],
          res.piecesSnapshot,
          'advance'
        );
        const impliedScramble = invertMoveSequence(
          family,
          size,
          planAdvance.map((s) => s.move)
        );
        startSolvedMode(impliedScramble, res.piecesSnapshot);
        return;
      }

      const fallbackPlan = buildInspectionScrambleAndPlan(family, size, inspectionFaces);
      if (fallbackPlan.isUniform || fallbackPlan.scrambleMoves.length === 0) {
        resetTracking();
        sceneRef.current?.resetSolved();
        return;
      }
      sceneRef.current?.exitInspectionWithMoves(fallbackPlan.scrambleMoves);
      startSolvedMode(
        fallbackPlan.scrambleMoves,
        sceneRef.current?.getPieceStatesSnapshot()
      );
    },
    [family, inspectionFaces, resetTracking, size]
  );

  const handleLaunchCameraScanned = useCallback(
    (
      mode: 'manual' | 'auto' | 'step',
      suggestedMoves: string[],
      options?: { isUniform?: boolean; scannedFaces?: ScannedFaceBatchItem[] }
    ) => {
      setShowCameraModal(false);
      setColorModeActive(false);
      setInspectionPhase('none');
      setInspectionFaces([]);
      setPendingInspectionFaces(null);
      resetTracking();
      solveModeRef.current = 'camera';

      const applyScrambleMovesAndRun = (
        scrambleMoves: MoveToken[],
        piecesSnapshot?: ReturnType<KubikSceneHandle['getPieceStatesSnapshot']>
      ) => {
        const scrambleStrings = scrambleMoves.map((m) => m.notation);
        appliedMovesRef.current = [...scrambleMoves];
        scrambleLenRef.current = scrambleMoves.length;
        setScrambleStepCount(scrambleMoves.length);
        setScrambleNotation(scrambleStrings);
        isScrambledRef.current = true;
        setIsScrambledState(true);
        setUserInteractedAfterScramble(false);
        setHasAppliedMoves(scrambleMoves.length > 0);

        const histEntry = createScrambleHistoryEntry({
          family,
          size,
          scrambleNotation: scrambleStrings,
        });
        activeHistoryIdRef.current = histEntry.id;
        setHistoryRecords((prev) => appendHistoryRecord(prev, histEntry));

        const plan = buildProfessionalSolvePlan(
          family,
          size,
          scrambleMoves,
          piecesSnapshot,
          'advance'
        );

        if (mode === 'auto' && plan.length > 0) {
          usedAiAssistRef.current = true;
          timerStartRef.current = performance.now();
          setTimerRunning(true);
          solvePlanRef.current = plan;
          solveStepCursorRef.current = 0;
          setActiveSolveStep(toSolveStepInfo(plan, 0));
          sceneRef.current?.enqueueMoves(
            plan.map((s) => s.move),
            'auto',
            { animate: true, showHands: true }
          );
        } else if (mode === 'step' && plan[0]) {
          usedAiAssistRef.current = true;
          timerStartRef.current = performance.now();
          setTimerRunning(true);
          solvePlanRef.current = plan;
          solveStepCursorRef.current = 0;
          setActiveSolveStep(toSolveStepInfo(plan, 0));
          sceneRef.current?.enqueueMoves([plan[0].move], 'auto', {
            animate: true,
            showHands: true,
          });
        } else {
          timerStartRef.current = null;
          setTimerRunning(false);
          setElapsedMs(0);
        }
      };

      if (options?.scannedFaces && options.scannedFaces.length > 0) {
        const res = sceneRef.current?.applyExactStickerState({
          scannedFaces: options.scannedFaces,
        });
        if (!res || res.alreadySolved) {
          resetTracking();
          return;
        }
        if (res.reconstructed) {
          const planAdvance = buildProfessionalSolvePlan(
            family,
            size,
            [],
            res.piecesSnapshot,
            'advance'
          );
          const impliedScramble = invertMoveSequence(
            family,
            size,
            planAdvance.map((s) => s.move)
          );
          applyScrambleMovesAndRun(impliedScramble, res.piecesSnapshot);
          return;
        }

        const fallbackPlan = buildInspectionScrambleAndPlan(
          family,
          size,
          options.scannedFaces
        );
        if (fallbackPlan.isUniform || fallbackPlan.scrambleMoves.length === 0) {
          resetTracking();
          sceneRef.current?.resetSolved();
          return;
        }
        sceneRef.current?.exitInspectionWithMoves(fallbackPlan.scrambleMoves);
        applyScrambleMovesAndRun(
          fallbackPlan.scrambleMoves,
          sceneRef.current?.getPieceStatesSnapshot()
        );
        return;
      }

      const parsed = suggestedMoves
        .map((m) => parseNotation(family, size, m))
        .filter((x): x is MoveToken => Boolean(x));

      if (options?.isUniform && parsed.length === 0) {
        sceneRef.current?.resetSolved();
        sceneRef.current?.setCameraPreset('iso');
        return;
      }

      const stateMoves = parsed.length > 0 ? parsed : generateScramble(family, size, 'light');
      sceneRef.current?.resetSolved();
      sceneRef.current?.applyScrambleFast(stateMoves);
      sceneRef.current?.setCameraPreset('iso');
      applyScrambleMovesAndRun(stateMoves);
    },
    [family, resetTracking, size, toSolveStepInfo]
  );

  const handleExecuteAiActions = useCallback(
    (actions: AiActionCommand[]): string | void => {
      if (!Array.isArray(actions) || actions.length === 0) return;

      let targetFamily = family;
      let targetSize = size;
      let switched = false;

      for (const act of actions) {
        if (act.type === 'switch_puzzle') {
          const validFam = act.family ?? targetFamily;
          const requestedSize =
            typeof act.size === 'number'
              ? Math.min(10, Math.max(2, Math.round(act.size)))
              : targetSize;
          const validSize = normalizePuzzleSizeForFamily(validFam, requestedSize);
          if (validFam !== targetFamily || validSize !== targetSize) {
            switched = true;
          }
          targetFamily = validFam;
          targetSize = validSize;
        }
      }

      if (switched) {
        resetTracking();
        setFamily(targetFamily);
        setSize(targetSize);
        setSelectedPaintColor(getPaletteForFamily(targetFamily)[0].hex);
      }

      let feedbackMsg = '';
      const hasScrambleInBatch = actions.some((a) => a.type === 'scramble');
      const hasSolveInBatch = actions.some((a) => a.type === 'auto_solve' || a.type === 'step_solve');
      if (!hasScrambleInBatch && hasSolveInBatch && (switched || appliedMovesRef.current.length === 0)) {
        feedbackMsg = 'Puzzle is currently solved — say "scramble and solve" or scramble first.';
      }

      const runFollowUps = () => {
        let didScrambleInChain = false;
        for (const act of actions) {
          switch (act.type) {
            case 'switch_puzzle':
              break;
            case 'scramble': {
              const lvl = act.intensity ?? intensity;
              setIntensity(lvl);
              runScrambleForPuzzle(targetFamily, targetSize, lvl);
              didScrambleInChain = true;
              break;
            }
            case 'apply_formula': {
              const form = findBestFormulaMatch(act.formulaQuery ?? '', targetFamily);
              if (form) handleDemonstrateFormula(form);
              break;
            }
            case 'apply_moves': {
              const activeMap = sceneRef.current?.getViewerFaceMapping() ?? viewerMapping;
              const translatedSeq = translateViewerSequence(act.notation ?? '', activeMap);
              const toks = parseFormulaString(targetFamily, targetSize, translatedSeq);
              if (toks.length > 0) {
                sceneRef.current?.enqueueMoves(toks, 'manual', { animate: true, showHands: true });
              }
              break;
            }
            case 'auto_solve': {
              const solveLevel: SolveSkillLevel = act.level ?? 'advance';
              if (didScrambleInChain) {
                window.setTimeout(() => {
                  sceneRef.current?.flushScrambleInstant();
                  handleAutoSolve(solveLevel, targetFamily, targetSize);
                }, 80);
              } else if (appliedMovesRef.current.length > 0) {
                handleAutoSolve(solveLevel, targetFamily, targetSize);
              }
              break;
            }
            case 'step_solve':
              if (didScrambleInChain) {
                window.setTimeout(() => {
                  sceneRef.current?.flushScrambleInstant();
                  handleStepSolve(targetFamily, targetSize);
                }, 80);
              } else {
                handleStepSolve(targetFamily, targetSize);
              }
              break;
            case 'undo':
              handleUndo(targetFamily, targetSize);
              break;
            case 'reset':
              handleReset();
              break;
            case 'toggle_smart_cube':
              handleUpdateSettings({
                smartCubeMode: act.enabled ?? !settings.smartCubeMode,
              });
              break;
            case 'set_speed':
              if (typeof act.speed === 'number' && act.speed >= 0.25 && act.speed <= 5) {
                setSettings((prev) => ({ ...prev, solverSpeed: act.speed as number }));
              }
              break;
            case 'set_background':
              setSettings((prev) => ({
                ...prev,
                background: act.background,
              }));
              break;
            case 'open_view':
              if (act.view === 'camera') setShowCameraModal(true);
              else if (act.view === 'color') handleEnterColorMode();
              else if (act.view === 'formulas') setShowFormulasModal(true);
              else if (act.view === 'stats') setShowStatsModal(true);
              else if (act.view === 'settings') setShowSettingsModal(true);
              break;
            default:
              break;
          }
        }
      };

      if (switched) {
        window.setTimeout(runFollowUps, 200);
      } else {
        runFollowUps();
      }
      return feedbackMsg || undefined;
    },
    [
      family,
      size,
      intensity,
      resetTracking,
      runScrambleForPuzzle,
      handleDemonstrateFormula,
      handleAutoSolve,
      handleStepSolve,
      handleUndo,
      handleReset,
      handleEnterColorMode,
      viewerMapping,
    ]
  );

  const handleReplayHistoryScramble = useCallback(
    (record: PuzzleHistoryRecord) => {
      setShowHistoryModal(false);
      setLastSolveResult(null);
      setColorModeActive(false);
      setInspectionPhase('none');
      setPhase('playing');

      const targetFamily = record.family;
      const targetSize = normalizePuzzleSizeForFamily(targetFamily, record.size);
      const tokens = parseHistoryScrambleTokens(record);
      const familyOrSizeChanged = targetFamily !== family || targetSize !== size;

      resetTracking();
      if (familyOrSizeChanged) {
        setFamily(targetFamily);
        setSize(targetSize);
        setSelectedPaintColor(getPaletteForFamily(targetFamily)[0].hex);
      }

      const startReplay = () => {
        sceneRef.current?.resetSolved();
        if (tokens.length === 0) return;
        const entry = createScrambleHistoryEntry({
          family: targetFamily,
          size: targetSize,
          scrambleNotation: tokens.map((m) => m.notation),
        });
        activeHistoryIdRef.current = entry.id;
        setHistoryRecords((prev) => appendHistoryRecord(prev, entry));
        appliedMovesRef.current = [...tokens];
        scrambleLenRef.current = tokens.length;
        setScrambleStepCount(tokens.length);
        setScrambleNotation(tokens.map((m) => m.notation));
        isScrambledRef.current = true;
        setIsScrambledState(true);
        setHasAppliedMoves(true);
        solveModeRef.current = 'standard';
        sceneRef.current?.enqueueMoves(tokens, 'scramble', {
          animate: true,
          showHands: true,
        });
      };

      if (familyOrSizeChanged) {
        window.setTimeout(startReplay, 140);
      } else {
        startReplay();
      }
    },
    [family, resetTracking, size]
  );

  const buildCloudPayload = useCallback((): CloudSavePayload => {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      profile,
      settings,
      solves,
      historyRecords,
      questsDate: todayKey,
      quests,
      streaks,
      behaviorModel,
    };
  }, [profile, settings, solves, historyRecords, todayKey, quests, streaks, behaviorModel]);

  const handleRestoreCloudPayload = useCallback((payload: CloudSavePayload) => {
    if (payload.profile) setProfile(payload.profile);
    if (payload.settings) setSettings((prev) => ({ ...prev, ...payload.settings }));
    if (Array.isArray(payload.solves)) setSolves(payload.solves);
    if (Array.isArray(payload.historyRecords)) setHistoryRecords(payload.historyRecords);
    if (Array.isArray(payload.quests) && payload.quests.length > 0) setQuests(payload.quests);
    if (payload.streaks) setStreaks(payload.streaks);
    if (payload.behaviorModel) setBehaviorModel(stripLegacyOfflinePredictionData(payload.behaviorModel));
  }, []);

  const handleToggleWebXr = useCallback(() => {
    if (webXrActive) {
      void sceneRef.current?.exitWebXrVr();
    } else {
      void sceneRef.current?.enterWebXrVr();
    }
  }, [webXrActive]);

  const getLivePuzzleContext = useCallback(() => {
    const pieces = sceneRef.current?.getPieceStatesSnapshot() ?? [];
    const applied = appliedMovesRef.current;
    const plan =
      applied.length > 0
        ? buildProfessionalSolvePlan(family, size, applied, pieces, 'advance')
        : [];
    return summarizeLivePuzzleState({
      family,
      size,
      pieces,
      appliedMoves: applied.map((m) => m.notation),
      solvePlan: plan,
      language: profile?.language ?? 'English',
    });
  }, [family, size, profile?.language]);

  const handleOnboardingComplete = useCallback((newProfile: UserProfile) => {
    setProfile(newProfile);
    setStreaks((prev) => updateStreaksForActivity(prev, new Date(), 0));
    if (hasPlayedIntroThisSession()) {
      setPhase('playing');
    } else {
      markIntroPlayedThisSession();
      setPhase('intro');
    }
  }, []);

  const handleIntroFinish = useCallback(() => {
    markIntroPlayedThisSession();
    setPhase('title');
  }, []);

  const handleChangeLanguage = useCallback((language: string) => {
    setProfile((prev) => {
      if (prev) {
        return { ...prev, language };
      }
      return {
        name: 'Solver',
        dob: '2000-01-01',
        age: 26,
        country: 'Bangladesh',
        language,
        religion: 'Islam',
        createdAt: new Date().toISOString(),
      };
    });
  }, []);

  const memoPuzzleStyles = useMemo(
    () =>
      normalizePuzzleStyles(
        settings.puzzleStyle,
        settings.puzzleStyles,
        settings.smartCubeMode
      ),
    [settings.puzzleStyle, settings.puzzleStyles, settings.smartCubeMode]
  );

  const memoOrbitCompanions = useMemo(
    () => normalizeOrbitCompanions(settings.orbitCompanion, settings.orbitCompanions),
    [settings.orbitCompanion, settings.orbitCompanions]
  );

  const memoGuidedNormal = useMemo(
    () => (colorModeActive ? (activeGuidedFace?.normal ?? null) : null),
    [colorModeActive, activeGuidedFace]
  );

  const handleQueueStateChange = useCallback((_len: number, act: 'idle' | 'scramble' | 'auto' | 'demo') => {
    setQueueActivity(act);
  }, []);

  const handleTilePainted = useCallback((map: Record<string, string | null>) => {
    setTileMap(map);
  }, []);

  const handleWebXrStateChange = useCallback((supported: boolean, active: boolean) => {
    setWebXrSupported(supported);
    setWebXrActive(active);
  }, []);

  const handleCaptureSnapshot = useCallback(
    () => sceneRef.current?.captureSnapshotDataUrl() ?? null,
    []
  );

  const voiceCtrl = useVoiceCommandController({
    isOnline,
    language: profile?.language ?? 'English',
    family,
    size,
    behaviorModel,
    onExecuteActions: handleExecuteAiActions,
    onCapturePuzzleSnapshot: handleCaptureSnapshot,
    onGetLivePuzzleContext: getLivePuzzleContext,
    onOfflineAiAlert: showNoInternetNotice,
    onNetworkOnline: () => {
      setBrowserOnline(true);
      setNoInternetNotice(null);
    },
    onNetworkOffline: () => setBrowserOnline(false),
  });

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#060913]">
      {/* Isolated Full-Bleed Three.js 3D Viewport (Deferred during onboarding & 3D intro to keep a single active WebGL context) */}
      {phase !== 'onboarding' && phase !== 'intro' ? (
        <KubikScene
          ref={sceneRef}
          family={family}
          size={size}
          smartCubeMode={settings.smartCubeMode}
          smartCubeStyle={settings.smartCubeStyle ?? 'all-fusion'}
          puzzleStyle={settings.puzzleStyle ?? (settings.smartCubeMode ? 'smart-tech' : 'classic')}
          puzzleStyles={memoPuzzleStyles}
          orbitCompanion={settings.orbitCompanion ?? 'none'}
          orbitCompanions={memoOrbitCompanions}
          orbitScale={settings.orbitScale ?? 100}
          orbitRadii={settings.orbitRadii}
          glassOccupant={settings.glassOccupant ?? 'alien'}
          theme={settings.theme}
          background={settings.background}
          customBackground={settings.customBackground}
          solverSpeed={settings.solverSpeed}
          vrMode={settings.vrMode}
          colorModeActive={colorModeActive}
          inspectionMode={inspectionPhase === 'inspecting'}
          isPuzzleScrambled={isScrambledState}
          selectedPaintColor={selectedPaintColor}
          guidedFaceNormal={memoGuidedNormal}
          showHandsOnManual={settings.showHandsOnManual ?? false}
          touchOrbitMode={touchOrbitMode}
          isTitleMode={phase === 'title'}
          onMoveExecuted={handleMoveExecuted}
          onPuzzleSolved={handlePuzzleSolved}
          onQueueStateChange={handleQueueStateChange}
          onTilePainted={handleTilePainted}
          onViewerOrientationChange={setViewerMapping}
          onUserCubeInteract={handleUserCubeInteract}
          onWebXrStateChange={handleWebXrStateChange}
        />
      ) : (
        <div
          className="fixed inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(14,116,144,0.22),#060913_70%)]"
          aria-hidden="true"
        />
      )}

      {/* Phase 1: Onboarding */}
      {phase === 'onboarding' && (
        <OnboardingModal
          initialProfile={profile}
          onComplete={handleOnboardingComplete}
        />
      )}

      {/* Phase 2: Intro Cinematic Video/Canvas Animation */}
      {phase === 'intro' && profile && (
        <IntroCinematic
          profile={profile}
          showWelcomeIntro={settings.introEnabled}
          onFinish={handleIntroFinish}
        />
      )}

      {/* Phase 3: Title Showcase */}
      {phase === 'title' && (
        <TitleOverlay
          profile={profile}
          rankInfo={rankInfo}
          streaks={streaks}
          onStart={() => setPhase('playing')}
          onOpenSettings={() => setShowSettingsModal(true)}
        />
      )}

      {/* Phase 4: Active Playing HUD */}
      {(phase === 'playing' || phase === 'solved') && !colorModeActive && (
        <HudOverlay
          profile={profile}
          family={family}
          size={size}
          intensity={intensity}
          settings={settings}
          isOnline={isOnline}
          elapsedMs={elapsedMs}
          timerRunning={phase === 'playing' && timerRunning}
          getLiveElapsedMs={getLiveElapsedMs}
          moveCount={moveCount}
          scrambleStepCount={scrambleStepCount}
          scrambleNotation={scrambleNotation}
          practiceFormula={practiceFormula}
          onDismissPracticeFormula={() => setPracticeFormula(null)}
          streaks={streaks}
          rankInfo={rankInfo}
          webXrSupported={webXrSupported}
          webXrActive={webXrActive}
          onToggleWebXr={handleToggleWebXr}
          canSolveAssist={hasAppliedMoves}
          queueActivity={queueActivity}
          activeSolveStep={activeSolveStep}
          guidedStepInfo={guidedStepInfo}
          onExitGuidedSolve={() => setGuidedModeActive(false)}
          inspectionActive={inspectionPhase === 'inspecting'}
          inspectionChoosingMode={inspectionPhase === 'choosing'}
          hasPendingScannedInspection={Boolean(
            pendingInspectionFaces && pendingInspectionFaces.length > 0
          )}
          onInspectPendingScannedPuzzle={() => {
            if (pendingInspectionFaces && pendingInspectionFaces.length > 0) {
              handleStartInspection(pendingInspectionFaces);
            }
          }}
          inspectionUsedColors={inspectionUsedColors}
          inspectionColors={getPaletteForFamily(family)}
          selectedPaintColor={selectedPaintColor}
          onSelectPaintColor={setSelectedPaintColor}
          onCompleteInspection={handleCompleteInspection}
          onCancelInspection={handleCancelInspection}
          onChooseInspectionSolveMode={handleChooseInspectionSolveMode}
          viewerMapping={viewerMapping}
          onChangeFamily={(f) => {
            setPracticeFormula(null);
            resetTracking();
            setPendingInspectionFaces(null);
            setFamily(f);
            setSize((prev) => normalizePuzzleSizeForFamily(f, prev));
            setSelectedPaintColor(getPaletteForFamily(f)[0].hex);
          }}
          onChangeSize={(s) => {
            setPracticeFormula(null);
            resetTracking();
            setPendingInspectionFaces(null);
            setSize(normalizePuzzleSizeForFamily(family, s));
          }}
          onChangeIntensity={setIntensity}
          onChangeBackground={(bg) =>
            setSettings((prev) => ({
              ...prev,
              background: bg,
              customBackground: {
                ...(prev.customBackground ?? DEFAULT_SETTINGS.customBackground!),
                mode: 'preset',
              },
            }))
          }
          onChangePuzzleStyle={(puzzleStyle: PuzzleStyle) =>
            handleUpdateSettings({ puzzleStyle, puzzleStyles: [puzzleStyle] })
          }
          onTogglePuzzleStyle={handleTogglePuzzleStyle}
          onChangeGlassOccupant={(glassOccupant) =>
            handleUpdateSettings({
              glassOccupant,
            })
          }
          onChangeOrbitCompanion={(orbitCompanion: OrbitCompanionType) =>
            handleUpdateSettings({
              orbitCompanion,
              orbitCompanions: orbitCompanion === 'none' ? [] : [orbitCompanion],
            })
          }
          onToggleOrbitCompanion={handleToggleOrbitCompanion}
          onChangeOrbitScale={(orbitScale: number) => handleUpdateSettings({ orbitScale })}
          onSetOrbitRadius={handleSetOrbitRadius}
          canUndo={canUndoManualMoves(undoDepth, inspectionPhase !== 'none')}
          onScramble={handleScramble}
          onAutoSolve={() => {
            if (inspectionPhase === 'inspecting') {
              setInspectionPhase('choosing');
              return;
            }
            if (inspectionPhase !== 'none') return;
            if ((appliedMovesRef.current.length > 0 || isScrambledRef.current) && queueActivity !== 'auto') {
              if (queueActivity === 'scramble' || queueActivity === 'demo') {
                sceneRef.current?.flushScrambleInstant();
              }
              setShowAutoSolveModal(true);
            }
          }}
          onStepSolve={() => {
            if (inspectionPhase !== 'none') return;
            handleStepSolve();
          }}
          onUndo={() => {
            if (inspectionPhase !== 'none') return;
            handleUndo();
          }}
          onReset={handleReset}
          onManualTurn={(notation) => {
            if (inspectionPhase !== 'none') return;
            const activeMap = sceneRef.current?.getViewerFaceMapping() ?? viewerMapping;
            const translated = translateViewerNotation(notation, activeMap);
            const tok = parseNotation(family, size, translated);
            if (tok) {
              sceneRef.current?.enqueueMoves([tok], 'manual', {
                animate: true,
                showHands: settings.showHandsOnManual ?? false,
              });
            }
          }}
          onToggleSmartCube={() =>
            handleUpdateSettings({ smartCubeMode: !settings.smartCubeMode })
          }
          onToggleManualHands={() =>
            setSettings((prev) => ({
              ...prev,
              showHandsOnManual: !(prev.showHandsOnManual ?? false),
            }))
          }
          onChangeSpeed={(spd) => setSettings((prev) => ({ ...prev, solverSpeed: spd }))}
          onOpenCamera={() => setShowCameraModal(true)}
          onOpenColorMode={handleEnterColorMode}
          onOpenFormulas={() => setShowFormulasModal(true)}
          onOpenHistory={() => setShowHistoryModal(true)}
          onOpenStats={() => setShowStatsModal(true)}
          onOpenAiCoach={() => {
            if (!isOnline) {
              showNoInternetNotice('AI Assistant');
              return;
            }
            setShowAiCoach((v) => !v);
          }}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenGuide={() => setShowAppGuide(true)}
          onCameraPreset={(p) => sceneRef.current?.setCameraPreset(p)}
          touchOrbitMode={touchOrbitMode}
          onToggleTouchOrbitMode={() => setTouchOrbitMode((v) => !v)}
          onZoomCamera={(dir) =>
            sceneRef.current?.applyHandZoom(dir === 'in' ? 1.2 : 0.82)
          }
          voicePhase={voiceCtrl.voiceState.phase}
          onVoicePointerDown={voiceCtrl.handleMicPointerDown}
          onVoicePointerUp={voiceCtrl.handleMicPointerUp}
          onVoiceToggleFallback={() => {
            if (voiceCtrl.voiceState.phase === 'listening') {
              voiceCtrl.finishAndProcessListening();
            } else {
              void voiceCtrl.startListeningSession();
            }
          }}
          controlsHidden={controlsHidden}
          onChangeControlsHidden={setControlsHidden}
        />
      )}

      {/* External Voice Command Status & Reply Card (with silent screen watch) */}
      {(phase === 'playing' || phase === 'solved') && !colorModeActive && (
        <VoiceCommandHudCard
          isOnline={isOnline}
          voiceState={voiceCtrl.voiceState}
          cardVisible={voiceCtrl.cardVisible}
          speakReplies={voiceCtrl.speakReplies}
          onToggleSpeakReplies={() => voiceCtrl.setSpeakReplies((s) => !s)}
          onFinishListening={voiceCtrl.finishAndProcessListening}
          onCancelListening={voiceCtrl.cancelListening}
          onDismiss={() => voiceCtrl.setCardVisible(false)}
          onReplaySpeech={voiceCtrl.replaySpeech}
          onSubmitTextPrompt={(txt) => void voiceCtrl.processVoicePromptText(txt)}
        />
      )}

      {/* Color Mode Painter Bar */}
      {colorModeActive && (
        <ColorModeBar
          family={family}
          size={size}
          selectedColor={selectedPaintColor}
          tileMap={tileMap}
          faceCellColors={activeFaceCellColors}
          guidedFaces={guidedFaces}
          activeFaceIndex={guidedFaceIndex}
          onChangeFamily={(nextFamily) => {
            resetTracking();
            setFamily(nextFamily);
            setSize((prev) => normalizePuzzleSizeForFamily(nextFamily, prev));
            setGuidedFaceIndex(0);
            setSelectedPaintColor(getPaletteForFamily(nextFamily)[0].hex);
            setTileMap({});
            const nextFirstFace = getGuidedScanFaces(nextFamily)[0];
            window.setTimeout(() => {
              sceneRef.current?.enterColorModeBlank();
              if (nextFirstFace) {
                sceneRef.current?.focusFaceNormal(nextFirstFace.normal);
              }
            }, 40);
          }}
          onChangeSize={(nextSize) => {
            resetTracking();
            setSize(normalizePuzzleSizeForFamily(family, nextSize));
            setGuidedFaceIndex(0);
            setTileMap({});
            window.setTimeout(() => {
              sceneRef.current?.enterColorModeBlank();
              if (guidedFaces[0]) {
                sceneRef.current?.focusFaceNormal(guidedFaces[0].normal);
              }
            }, 40);
          }}
          onSelectFaceIndex={handleSelectGuidedFace}
          onSelectColor={setSelectedPaintColor}
          onPaintDiagramCell={(cellId) => {
            if (activeGuidedFace) {
              sceneRef.current?.paintCellByFaceNormal(
                activeGuidedFace.normal,
                cellId,
                selectedPaintColor
              );
            }
          }}
          onApplyAndPlay={handleApplyColorMode}
          onAutoFillRemaining={handleAutoFillRemainingColorMode}
          onResetBlank={() => {
            setGuidedFaceIndex(0);
            sceneRef.current?.enterColorModeBlank();
            if (guidedFaces[0]) {
              window.setTimeout(() => sceneRef.current?.focusFaceNormal(guidedFaces[0].normal), 40);
            }
          }}
          onExit={() => {
            setColorModeActive(false);
            sceneRef.current?.resetSolved();
          }}
        />
      )}

      {/* Modals & Drawers */}
      {showCameraModal && (
        <CameraModeModal
          family={family}
          size={size}
          onChangeFamily={(nextFamily) => {
            resetTracking();
            setPendingInspectionFaces(null);
            setFamily(nextFamily);
            setSize((prev) => normalizePuzzleSizeForFamily(nextFamily, prev));
            setGuidedFaceIndex(0);
            setSelectedPaintColor(getPaletteForFamily(nextFamily)[0].hex);
          }}
          onChangeSize={(nextSize) => {
            resetTracking();
            setPendingInspectionFaces(null);
            setSize(normalizePuzzleSizeForFamily(family, nextSize));
            setGuidedFaceIndex(0);
          }}
          onClose={() => setShowCameraModal(false)}
          onLaunchScannedPuzzle={handleLaunchCameraScanned}
          onApplyFaceToColorMode={(hexGrid, cellColors) => {
            const targetIdx = colorModeActive ? guidedFaceIndex : 0;
            const face = guidedFaces[targetIdx] ?? guidedFaces[0];
            if (face) {
              handleApplyMultiFaceToColorMode([
                {
                  faceIndex: targetIdx,
                  normal: face.normal,
                  hexGrid,
                  cellColors: cellColors ?? {},
                },
              ]);
            }
          }}
          onApplyMultiFaceToColorMode={handleApplyMultiFaceToColorMode}
          onConfirmFullScan={handleConfirmFullCameraScan}
          onStartInspection={handleStartInspection}
          onSwitchToColorMode={handleEnterColorMode}
        />
      )}

      {showFormulasModal && (
        <FormulasModal
          activeFamily={family}
          activeSize={size}
          isOnline={isOnline}
          hasDriveToken={hasDriveToken}
          onDriveConnected={() => setHasDriveToken(true)}
          onDemonstrate={handleDemonstrateFormula}
          onClose={() => setShowFormulasModal(false)}
        />
      )}

      {showHistoryModal && (
        <HistoryModal
          records={historyRecords}
          onReplayScramble={handleReplayHistoryScramble}
          onClearHistory={() => {
            setHistoryRecords([]);
            activeHistoryIdRef.current = null;
          }}
          onClose={() => setShowHistoryModal(false)}
        />
      )}

      {showStatsModal && (
        <StatsQuestsModal
          activeFamily={family}
          activeSize={size}
          solves={solves}
          quests={quests}
          streaks={streaks}
          rankInfo={rankInfo}
          behaviorModel={behaviorModel}
          onClose={() => setShowStatsModal(false)}
        />
      )}

      {showAutoSolveModal && (
        <AutoSolveModal
          estimates={autoSolveEstimates}
          solverSpeed={settings.solverSpeed}
          onSelectLevel={(level) => {
            setShowAutoSolveModal(false);
            handleAutoSolve(level);
          }}
          onClose={() => setShowAutoSolveModal(false)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          profile={profile}
          driveUser={driveUser}
          hasDriveToken={hasDriveToken}
          isOnline={isOnline}
          webXrSupported={webXrSupported}
          webXrActive={webXrActive}
          onToggleWebXr={handleToggleWebXr}
          onRequireOnline={showNoInternetNotice}
          buildCloudPayload={buildCloudPayload}
          onRestoreCloudPayload={handleRestoreCloudPayload}
          onUpdateSettings={handleUpdateSettings}
          onChangeLanguage={handleChangeLanguage}
          onEditProfile={() => {
            setShowSettingsModal(false);
            setPhase('onboarding');
          }}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showAiCoach && (
        <AiCoachDrawer
          isOnline={isOnline}
          language={profile?.language ?? 'English'}
          family={family}
          size={size}
          behaviorModel={behaviorModel}
          onExecuteActions={handleExecuteAiActions}
          onCapturePuzzleSnapshot={() => sceneRef.current?.captureSnapshotDataUrl() ?? null}
          onGetLivePuzzleContext={getLivePuzzleContext}
          onOfflineAiAlert={showNoInternetNotice}
          onNetworkOnline={() => {
            setBrowserOnline(true);
            setNoInternetNotice(null);
          }}
          onNetworkOffline={() => setBrowserOnline(false)}
          onClose={() => setShowAiCoach(false)}
        />
      )}

      {noInternetNotice && (
        <NoInternetToast
          key={noInternetNotice.triggerId}
          featureName={noInternetNotice.featureName}
          triggerId={noInternetNotice.triggerId}
          onClose={() => setNoInternetNotice(null)}
        />
      )}

      {showAppGuide && <AppGuideModal onClose={closeAppGuide} />}

      {phase === 'solved' && lastSolveResult && (
        <SolveSummaryModal
          solve={lastSolveResult.solve}
          improvementPercent={lastSolveResult.improvementPercent}
          timeDeltaMs={lastSolveResult.timeDeltaMs}
          xpEarned={lastSolveResult.xpEarned}
          rankInfo={rankInfo}
          solves={solves}
          onPlayAgain={() => {
            setPhase('playing');
            handleScramble();
          }}
          onClose={() => {
            setLastSolveResult(null);
            setPhase('playing');
            sceneRef.current?.resetSolved();
          }}
        />
      )}
    </main>
  );
}
