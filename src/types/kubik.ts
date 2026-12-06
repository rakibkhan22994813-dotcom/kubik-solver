export type PuzzleFamily = 'cube' | 'mirror' | 'pyraminx' | 'megaminx' | 'skewb' | 'axis';

export type ScrambleIntensity = 'light' | 'medium' | 'hard';

export type ReligionType =
  | 'Islam'
  | 'Hinduism'
  | 'Buddhism'
  | 'Christianity'
  | 'Other';

export type ThemeId = 'obsidian-cyan' | 'solar-amber' | 'emerald-core' | 'crimson-pulse';

export type BackgroundPreset =
  | 'sci-fi-galaxy'
  | 'colliding-galaxies'
  | 'galaxy-cluster'
  | 'black-hole-singularity'
  | 'abnormal-ring-galaxy'
  | 'sci-fi-wormhole'
  | 'deep-space'
  | 'nebula-aurora'
  | 'cosmic'
  | 'universe'
  | 'cyber-grid'
  | 'studio-daylight'
  | 'midnight-dojo'
  | 'emerald-horizon';

export type GamePhase = 'onboarding' | 'intro' | 'title' | 'playing' | 'paused' | 'solved';

export type AssistMode = 'manual' | 'auto' | 'step' | 'guided';

export interface PuzzleSpec {
  family: PuzzleFamily;
  size: number; // 2..10
}

export interface MoveToken {
  notation: string;
  axis: 'x' | 'y' | 'z' | 't0' | 't1' | 't2' | 't3' | string;
  normal: [number, number, number];
  layerIndex: number; // 0 = outermost positive layer, 1 = 2nd slice, etc., or -1..-N for opposite
  depth: number; // 1 = outer face, 2 = 2nd slice (e.g. 2R), 3 = 3rd slice (3R)
  angle: number; // radians
  turns: 1 | -1 | 2;
  hand: 'L' | 'R' | 'BOTH';
  isInnerSlice: boolean;
}

export interface UserProfile {
  name: string;
  dob: string; // YYYY-MM-DD
  age: number;
  country: string;
  language: string; // e.g., 'English', 'Arabic', 'Bengali', 'Hindi', 'Urdu', 'Spanish', 'French', 'Indonesian', 'Turkish', 'Japanese'
  religion: ReligionType;
  createdAt: string;
}

export interface AiConnectionConfig {
  id: string;
  provider: AiProvider;
  label: string;
  model: string;
  endpointUrl?: string;
  enabled: boolean;
}

export type SmartCubeStyle = 'all-fusion' | 'cyber-circuit' | 'neon-wireframe' | 'titanium-led';

export type PuzzleStyle = 'classic' | 'soft-glow' | 'crystal-glass' | 'circuit' | 'smart-tech';

export type OrbitCompanionType =
  | 'none'
  | 'sun'
  | 'planet'
  | 'galaxy'
  | 'black-hole'
  | 'comet'
  | 'binary-star'
  | 'pulsar'
  | 'satellite'
  | 'asteroid-belt';

export type ActiveOrbitCompanionType = Exclude<OrbitCompanionType, 'none'>;

export type OrbitRadiiMap = Partial<Record<ActiveOrbitCompanionType, number>>;

export type GlassOccupantType = 'alien' | 'human' | 'snake' | 'elephant' | 'planet';

export type CustomBackgroundMode =
  | 'preset'
  | 'solid'
  | 'gradient'
  | 'scifi-grid'
  | 'photo'
  | 'video';

export interface CustomBackgroundConfig {
  mode: CustomBackgroundMode;
  solidColor: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  gridColor: string;
  photoDataUrl: string | null;
  videoUrl?: string | null;
  videoName?: string | null;
}

export interface AppSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  theme: ThemeId;
  background: BackgroundPreset;
  customBackground?: CustomBackgroundConfig;
  introEnabled: boolean;
  puzzleStyle?: PuzzleStyle;
  puzzleStyles?: PuzzleStyle[];
  smartCubeMode: boolean;
  smartCubeStyle?: SmartCubeStyle;
  orbitCompanion?: OrbitCompanionType;
  orbitCompanions?: OrbitCompanionType[];
  /** Orbit radius multiplier as a percentage (45..220, default 100). */
  orbitScale?: number;
  /** Per-companion independent orbit radius percentage overrides (45..220). */
  orbitRadii?: OrbitRadiiMap;
  glassOccupant?: GlassOccupantType;
  glassRandomPerRound?: boolean;
  solverSpeed: number; // 0.25 .. 5.0
  showHandsOnManual?: boolean;
  vrMode: boolean;
  aiConnections: AiConnectionConfig[];
}

export interface OptimizationTip {
  stepRange: [number, number];
  yourMoves: string;
  betterFormula: string;
  formulaName: string;
  movesSaved: number;
  reason: string;
}

export interface SolveRecord {
  id: string;
  timestamp: string;
  family: PuzzleFamily;
  size: number;
  intensity: ScrambleIntensity;
  timeMs: number;
  moveCount: number;
  obtmMoveCount?: number;
  etmMoveCount?: number;
  rotationCount?: number;
  methodId?: string;
  verification?: 'verified' | 'assisted';
  tps: number;
  score: number;
  rating: 'S+' | 'S' | 'A' | 'B' | 'C';
  usedAiAssist: boolean;
  mode: 'standard' | 'camera' | 'color';
  tips: OptimizationTip[];
}

export interface DailyQuest {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  xpReward: number;
  completed: boolean;
  category: 'solve' | 'scramble' | 'formula' | 'color' | 'bigcube';
}

export interface StreakState {
  dayStreak: number;
  weekStreak: number;
  lastActiveDate: string; // YYYY-MM-DD
  lastActiveWeek: string; // YYYY-Www
  totalXp: number;
}

export interface PlayerRankInfo {
  id: string;
  title: string;
  badgeCode: string;
  minXp: number;
  nextXp: number | null;
  progressPct: number;
  accentHex: string;
  perks: string;
}

export interface PlayerBehaviorModel {
  totalObservedMoves: number;
  lastObservedAt: number | null;
  recentMoves: string[];
  moveCounts: Record<string, number>;
  faceBias: Record<string, number>;
  avgMoveDeltaMs: number;
  hesitationCount: number;
  undoCount: number;
  preferredHand: 'Right-Dominant' | 'Left-Dominant' | 'Balanced';
  detectedStyle: string;
}


export interface GuidedFaceTarget {
  faceIndex: number;
  label: string;
  shortCode: string;
  normal: [number, number, number];
  hint: string;
}

export interface ColorQuotaInfo {
  key: string;
  label: string;
  hex: string;
  used: number;
  expected: number;
  remaining: number;
  complete: boolean;
}

export interface FormulaEntry {
  id: string;
  family: PuzzleFamily;
  category: string;
  name: string;
  notation: string;
  description: string;
  movesSavedEstimate: number;
  minSize: number;
  targetSize?: number;
}

export type AiProvider = 'gemini';

export interface SolveStageStep {
  move: MoveToken;
  stage: string;
  formulaName: string;
  reason: string;
}

export type SolveSkillLevel = 'beginner' | 'medium' | 'advance';

export type AiActionCommand =
  | { type: 'switch_puzzle'; family?: PuzzleFamily; size?: number }
  | { type: 'scramble'; intensity?: ScrambleIntensity }
  | { type: 'apply_formula'; formulaQuery: string }
  | { type: 'apply_moves'; notation: string }
  | { type: 'auto_solve'; level?: SolveSkillLevel }
  | { type: 'step_solve' }
  | { type: 'undo' }
  | { type: 'reset' }
  | { type: 'toggle_smart_cube'; enabled?: boolean; style?: SmartCubeStyle }
  | { type: 'set_speed'; speed: number }
  | { type: 'set_background'; background: BackgroundPreset }
  | { type: 'open_view'; view: 'camera' | 'color' | 'formulas' | 'stats' | 'settings' };

export interface PuzzleHistoryRecord {
  id: string;
  timestamp: string;
  family: PuzzleFamily;
  size: number;
  puzzleLabel: string;
  scrambleNotation: string[];
  solveNotation: string[];
  scrambleText: string;
  solveText: string;
  steps: number | null;
  timeMs: number | null;
  status: 'scrambled' | 'solved';
}

export interface CloudSavePayload {
  version: number;
  updatedAt: string;
  profile: UserProfile | null;
  settings: AppSettings;
  solves: SolveRecord[];
  historyRecords?: PuzzleHistoryRecord[];
  questsDate: string;
  quests: DailyQuest[];
  streaks: StreakState;
  behaviorModel?: PlayerBehaviorModel;
}
