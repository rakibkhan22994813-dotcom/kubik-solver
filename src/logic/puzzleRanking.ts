import { MoveToken, PuzzleFamily, SolveRecord } from '../types/kubik';

export type SkillTierId =
  | 'learner'
  | 'beginner'
  | 'intermediate'
  | 'advanced'
  | 'expert'
  | 'master'
  | 'elite';

export type RankingAverageFormat = 'Ao5' | 'Mo3' | 'Mo3*';
export type BenchmarkStatus = 'WCA' | 'Custom';

export interface SkillTierMeta {
  id: SkillTierId;
  label: string;
  shortLabel: string;
  badgeCode: string;
  accentHex: string;
  points: number;
  description: string;
}

export const RANKING_SYSTEM_DISCLAIMER =
  'Custom Benchmark v1.0 · Event-isolated · Not Official WCA Grade';

export const SKILL_TIER_ORDER: SkillTierId[] = [
  'learner',
  'beginner',
  'intermediate',
  'advanced',
  'expert',
  'master',
  'elite',
];

export const SKILL_TIER_META: Record<SkillTierId, SkillTierMeta> = {
  learner: {
    id: 'learner',
    label: 'Learner',
    shortLabel: 'LRN',
    badgeCode: 'UNRANKED',
    accentHex: '#94a3b8',
    points: 0,
    description: 'Building foundational fluency toward Beginner benchmark cutoff.',
  },
  beginner: {
    id: 'beginner',
    label: 'Beginner',
    shortLabel: 'BEG',
    badgeCode: 'TIER I',
    accentHex: '#38bdf8',
    points: 100,
    description: 'Consistent layer-by-layer solves within Beginner event pace.',
  },
  intermediate: {
    id: 'intermediate',
    label: 'Intermediate',
    shortLabel: 'INT',
    badgeCode: 'TIER II',
    accentHex: '#34d399',
    points: 250,
    description: 'Clean F2L/pairing fundamentals with growing lookahead.',
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced',
    shortLabel: 'ADV',
    badgeCode: 'TIER III',
    accentHex: '#a3e635',
    points: 450,
    description: 'Two-look / full algorithm recognition with steady TPS.',
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    shortLabel: 'EXP',
    badgeCode: 'TIER IV',
    accentHex: '#fbbf24',
    points: 700,
    description: 'High-efficiency lookahead and rapid last-layer execution.',
  },
  master: {
    id: 'master',
    label: 'Master',
    shortLabel: 'MAS',
    badgeCode: 'TIER V',
    accentHex: '#f97316',
    points: 1000,
    description: 'Competition-grade TPS and minimal-pause execution.',
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    shortLabel: 'ELI',
    badgeCode: 'APEX',
    accentHex: '#f43f5e',
    points: 1400,
    description: 'World-class podium benchmark for this specific event.',
  },
};

export interface EventBenchmarkProfile {
  eventKey: string;
  family: PuzzleFamily;
  size: number;
  label: string;
  format: RankingAverageFormat;
  status: BenchmarkStatus;
  /** Max average time in seconds (inclusive) for [Beginner, Intermediate, Advanced, Expert, Master, Elite]. */
  cutoffsSec: [number, number, number, number, number, number];
  proMethods: string[];
  phases: string[];
}

// Exact PDF v1.0 thresholds (seconds): [Beginner, Intermediate, Advanced, Expert, Master, Elite]
const PDF_EVENT_PROFILES: EventBenchmarkProfile[] = [
  {
    eventKey: 'cube:2',
    family: 'cube',
    size: 2,
    label: '2×2 Cube',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [60, 30, 15, 8, 4, 2.5],
    proMethods: ['Ortega', 'CLL', 'EG-1 / EG-2'],
    phases: ['First Face', 'OLL', 'PBL / CLL'],
  },
  {
    eventKey: 'cube:3',
    family: 'cube',
    size: 3,
    label: '3×3 Cube',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [120, 60, 30, 15, 8, 5],
    proMethods: ['CFOP', 'Roux', 'ZZ', 'Beginner LBL'],
    phases: ['Cross', 'F2L (4 Pairs)', 'OLL', 'PLL'],
  },
  {
    eventKey: 'cube:4',
    family: 'cube',
    size: 4,
    label: '4×4 Cube',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [300, 180, 90, 45, 30, 20],
    proMethods: ['Yau', 'Hoya', 'Reduction'],
    phases: ['First 2 Centers', 'Cross Edges', 'Last 4 Centers', '3-2-3 Edges', '3×3 + Parity'],
  },
  {
    eventKey: 'cube:5',
    family: 'cube',
    size: 5,
    label: '5×5 Cube',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [600, 360, 180, 120, 75, 50],
    proMethods: ['Redux (Freeslice)', 'Yau5'],
    phases: ['6 Centers', 'Freeslice 12 Edges', '3×3 Stage'],
  },
  {
    eventKey: 'cube:6',
    family: 'cube',
    size: 6,
    label: '6×6 Cube',
    format: 'Mo3',
    status: 'WCA',
    cutoffsSec: [900, 600, 360, 240, 150, 100],
    proMethods: ['Reduction (Freeslice)', 'Yau'],
    phases: ['6 Centers', '12 Edge Quads', '3×3 + OLL/PLL Parity'],
  },
  {
    eventKey: 'cube:7',
    family: 'cube',
    size: 7,
    label: '7×7 Cube',
    format: 'Mo3',
    status: 'WCA',
    cutoffsSec: [1200, 900, 600, 420, 300, 210],
    proMethods: ['Reduction (Freeslice)', 'Oblique Center Commutators'],
    phases: ['6 Centers (5×5)', '12 Edge Quints', '3×3 Stage'],
  },
  {
    eventKey: 'cube:8',
    family: 'cube',
    size: 8,
    label: '8×8 Cube',
    format: 'Mo3*',
    status: 'Custom',
    cutoffsSec: [1800, 1200, 900, 600, 420, 300],
    proMethods: ['Freeslice Reduction', 'Commutator L2C'],
    phases: ['6 Centers (6×6)', 'Edge Sextuplets', '3×3 + Parity'],
  },
  {
    eventKey: 'cube:9',
    family: 'cube',
    size: 9,
    label: '9×9 Cube',
    format: 'Mo3*',
    status: 'Custom',
    cutoffsSec: [2400, 1800, 1200, 900, 600, 420],
    proMethods: ['Freeslice Reduction', 'Commutator L2C'],
    phases: ['6 Centers (7×7)', 'Edge Septuplets', '3×3 Stage'],
  },
  {
    eventKey: 'cube:10',
    family: 'cube',
    size: 10,
    label: '10×10 Cube',
    format: 'Mo3*',
    status: 'Custom',
    cutoffsSec: [3600, 2400, 1800, 1200, 900, 600],
    proMethods: ['Freeslice Reduction', 'Commutator L2C'],
    phases: ['6 Centers (8×8)', 'Edge Octuplets', '3×3 + Parity'],
  },
  {
    eventKey: 'pyraminx:3',
    family: 'pyraminx',
    size: 3,
    label: 'Pyraminx',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [60, 30, 15, 8, 5, 3],
    proMethods: ['L3E (V-First)', 'Keyhole', 'Oka', 'Nutella'],
    phases: ['Tips & V', 'First Layer / Block', 'L3E'],
  },
  {
    eventKey: 'skewb:3',
    family: 'skewb',
    size: 3,
    label: 'Skewb',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [60, 30, 15, 8, 5, 3],
    proMethods: ['Sarah Intermediate', 'Sarah Advanced (NS)'],
    phases: ['First Face', 'Top Center + Corners'],
  },
  {
    eventKey: 'megaminx:3',
    family: 'megaminx',
    size: 3,
    label: 'Megaminx',
    format: 'Ao5',
    status: 'WCA',
    cutoffsSec: [600, 360, 240, 150, 90, 60],
    proMethods: ['Westlund S2L', 'Balint S2L'],
    phases: ['Star & F2L', 'S2L (Remaining 5 Blocks)', '4-Look / 2-Look LL'],
  },
  {
    eventKey: 'axis:3',
    family: 'axis',
    size: 3,
    label: 'Axis Cube',
    format: 'Ao5',
    status: 'Custom',
    cutoffsSec: [600, 360, 240, 150, 90, 60],
    proMethods: ['3×3 Shape-Mod CFOP', 'Center Orientation Fix'],
    phases: ['Oriented Cross', 'Shape F2L', 'OLL + Center Twist', 'PLL'],
  },
  {
    eventKey: 'mirror:3',
    family: 'mirror',
    size: 3,
    label: 'Mirror Cube',
    format: 'Ao5',
    status: 'Custom',
    cutoffsSec: [600, 360, 240, 150, 90, 60],
    proMethods: ['Tactile CFOP', 'Height-Indexed LBL'],
    phases: ['Tallest/Thin Cross', 'Shape F2L', 'OLL', 'PLL'],
  },
];

export function getAllBenchmarkProfiles(): EventBenchmarkProfile[] {
  return PDF_EVENT_PROFILES;
}

export function getEventBenchmarkProfile(
  family: PuzzleFamily,
  size: number
): EventBenchmarkProfile {
  const normalizedSize = Math.max(2, Math.min(10, Math.round(size)));
  const exact = PDF_EVENT_PROFILES.find(
    (p) => p.family === family && p.size === normalizedSize
  );
  if (exact) return exact;

  // Fallback for non-standard sizes on non-cube families (e.g., 4x4 Mirror, 4x4 Pyraminx, 5x5 Megaminx)
  const baseCube =
    PDF_EVENT_PROFILES.find((p) => p.family === 'cube' && p.size === normalizedSize) ??
    PDF_EVENT_PROFILES[1];
  const mult =
    family === 'megaminx'
      ? 3.2
      : family === 'mirror' || family === 'axis'
      ? 1.5
      : family === 'pyraminx' || family === 'skewb'
      ? 0.9
      : 1.0;

  const cutoffsSec = baseCube.cutoffsSec.map((s) =>
    Math.round(s * mult)
  ) as [number, number, number, number, number, number];
  const format: RankingAverageFormat = normalizedSize >= 8 ? 'Mo3*' : normalizedSize >= 6 ? 'Mo3' : 'Ao5';
  const prettyName = family.charAt(0).toUpperCase() + family.slice(1);

  return {
    eventKey: `${family}:${normalizedSize}`,
    family,
    size: normalizedSize,
    label: `${normalizedSize}×${normalizedSize} ${prettyName}`,
    format,
    status: 'Custom',
    cutoffsSec,
    proMethods: ['Stage Reduction', 'Layer-by-Layer / Commutators'],
    phases: ['Center Alignment', 'Edge Pairing', 'Outer Layer Finish'],
  };
}

/** WCA Ao5: drop fastest & slowest of 5 solves, mean of middle 3. */
export function computeAo5Ms(timesMs: number[]): number | null {
  if (timesMs.length < 5) return null;
  const last5 = timesMs.slice(-5).sort((a, b) => a - b);
  return Math.round((last5[1] + last5[2] + last5[3]) / 3);
}

/** WCA Mo3: arithmetic mean of last 3 solves. */
export function computeMo3Ms(timesMs: number[]): number | null {
  if (timesMs.length < 3) return null;
  const last3 = timesMs.slice(-3);
  return Math.round((last3[0] + last3[1] + last3[2]) / 3);
}

export function classifyTimeToSkillTier(
  timeMs: number | null,
  cutoffsSec: [number, number, number, number, number, number]
): SkillTierId {
  if (timeMs === null || !Number.isFinite(timeMs) || timeMs <= 0) return 'learner';
  const sec = timeMs / 1000;
  // Ordered highest to lowest check: Elite <= c[5], Master <= c[4], Expert <= c[3], Adv <= c[2], Int <= c[1], Beg <= c[0]
  if (sec <= cutoffsSec[5]) return 'elite';
  if (sec <= cutoffsSec[4]) return 'master';
  if (sec <= cutoffsSec[3]) return 'expert';
  if (sec <= cutoffsSec[2]) return 'advanced';
  if (sec <= cutoffsSec[1]) return 'intermediate';
  if (sec <= cutoffsSec[0]) return 'beginner';
  return 'learner';
}

export interface EventRankResult {
  profile: EventBenchmarkProfile;
  verifiedSolveCount: number;
  assistedSolveCount: number;
  requiredForRank: number;
  solvesRemaining: number;
  singlePbMs: number | null;
  currentAvgMs: number | null;
  bestAvgMs: number | null;
  currentTier: SkillTierId;
  bestTier: SkillTierId;
  provisionalSingleTier: SkillTierId;
  nextTier: SkillTierId | null;
  nextTierCutoffMs: number | null;
  gapToNextTierMs: number | null;
  consistencyCvPct: number | null;
  avgObtmMoves: number | null;
  avgTps: number | null;
  tierProgressPct: number;
}

export function computeEventRank(
  solves: SolveRecord[],
  family: PuzzleFamily,
  size: number
): EventRankResult {
  const profile = getEventBenchmarkProfile(family, size);
  const matching = solves.filter(
    (s) => s.family === profile.family && s.size === profile.size
  );
  const verified = matching.filter((s) => !s.usedAiAssist && s.verification !== 'assisted');
  const assistedCount = matching.length - verified.length;

  const requiredForRank = profile.format === 'Ao5' ? 5 : 3;
  const solvesRemaining = Math.max(0, requiredForRank - verified.length);

  const times = verified.map((s) => s.timeMs);
  const singlePbMs = times.length > 0 ? Math.min(...times) : null;
  const provisionalSingleTier = classifyTimeToSkillTier(singlePbMs, profile.cutoffsSec);

  const currentAvgMs =
    profile.format === 'Ao5' ? computeAo5Ms(times) : computeMo3Ms(times);

  // Best sliding window Ao5 / Mo3 achieved
  let bestAvgMs: number | null = null;
  if (times.length >= requiredForRank) {
    for (let i = requiredForRank; i <= times.length; i++) {
      const windowSlice = times.slice(i - requiredForRank, i);
      const val =
        profile.format === 'Ao5' ? computeAo5Ms(windowSlice) : computeMo3Ms(windowSlice);
      if (val !== null && (bestAvgMs === null || val < bestAvgMs)) {
        bestAvgMs = val;
      }
    }
  }

  const currentTier = classifyTimeToSkillTier(currentAvgMs, profile.cutoffsSec);
  const bestTier = classifyTimeToSkillTier(bestAvgMs, profile.cutoffsSec);

  const referenceTierForProgress =
    currentAvgMs !== null ? currentTier : 'learner';
  const curIdx = SKILL_TIER_ORDER.indexOf(referenceTierForProgress);
  const nextTier: SkillTierId | null =
    curIdx >= 0 && curIdx < SKILL_TIER_ORDER.length - 1
      ? SKILL_TIER_ORDER[curIdx + 1]
      : null;

  // Cutoff index for nextTier in cutoffsSec: beginner->0, int->1, adv->2, exp->3, mas->4, eli->5
  const nextTierCutoffMs =
    nextTier !== null
      ? Math.round(profile.cutoffsSec[SKILL_TIER_ORDER.indexOf(nextTier) - 1] * 1000)
      : null;

  const activeMetricMs = currentAvgMs ?? singlePbMs;
  const gapToNextTierMs =
    activeMetricMs !== null && nextTierCutoffMs !== null
      ? Math.max(0, activeMetricMs - nextTierCutoffMs)
      : null;

  let tierProgressPct = 0;
  if (currentAvgMs !== null && nextTier === null) {
    tierProgressPct = 100;
  } else if (activeMetricMs !== null && nextTierCutoffMs !== null) {
    const upperBoundMs =
      curIdx === 0
        ? nextTierCutoffMs * 2
        : Math.round(profile.cutoffsSec[curIdx - 1] * 1000);
    const span = Math.max(100, upperBoundMs - nextTierCutoffMs);
    tierProgressPct = Math.round(
      Math.max(0, Math.min(100, ((upperBoundMs - activeMetricMs) / span) * 100))
    );
  }

  let consistencyCvPct: number | null = null;
  if (times.length >= 3) {
    const recent = times.slice(-Math.min(12, times.length));
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance =
      recent.reduce((acc, t) => acc + (t - mean) * (t - mean), 0) / recent.length;
    const sd = Math.sqrt(variance);
    consistencyCvPct = Number(((sd / Math.max(1, mean)) * 100).toFixed(1));
  }

  const avgObtmMoves =
    verified.length > 0
      ? Number(
          (
            verified.reduce((a, s) => a + (s.obtmMoveCount ?? s.moveCount), 0) /
            verified.length
          ).toFixed(1)
        )
      : null;
  const avgTps =
    verified.length > 0
      ? Number((verified.reduce((a, s) => a + s.tps, 0) / verified.length).toFixed(2))
      : null;

  return {
    profile,
    verifiedSolveCount: verified.length,
    assistedSolveCount: assistedCount,
    requiredForRank,
    solvesRemaining,
    singlePbMs,
    currentAvgMs,
    bestAvgMs,
    currentTier,
    bestTier,
    provisionalSingleTier,
    nextTier,
    nextTierCutoffMs,
    gapToNextTierMs,
    consistencyCvPct,
    avgObtmMoves,
    avgTps,
    tierProgressPct,
  };
}

export interface PersonalBestStatus {
  isFirstSolve: boolean;
  isNewPb: boolean;
  previousPbMs: number | null;
  bestMs: number;
  deltaFromPreviousPbMs: number | null;
}

export function computePersonalBestStatus(
  solves: SolveRecord[],
  currentSolve: SolveRecord
): PersonalBestStatus {
  const priorVerified = solves.filter(
    (s) =>
      s.id !== currentSolve.id &&
      s.family === currentSolve.family &&
      s.size === currentSolve.size &&
      !s.usedAiAssist &&
      s.verification !== 'assisted'
  );
  if (priorVerified.length === 0) {
    return {
      isFirstSolve: true,
      isNewPb: !currentSolve.usedAiAssist && currentSolve.verification !== 'assisted',
      previousPbMs: null,
      bestMs: currentSolve.timeMs,
      deltaFromPreviousPbMs: null,
    };
  }
  const previousPbMs = Math.min(...priorVerified.map((s) => s.timeMs));
  const currentAssisted = Boolean(currentSolve.usedAiAssist || currentSolve.verification === 'assisted');
  const isNewPb = !currentAssisted && currentSolve.timeMs < previousPbMs;
  const bestMs = currentAssisted ? previousPbMs : Math.min(previousPbMs, currentSolve.timeMs);
  return {
    isFirstSolve: false,
    isNewPb,
    previousPbMs,
    bestMs,
    deltaFromPreviousPbMs: currentSolve.timeMs - previousPbMs,
  };
}

export interface MoveMetrics {
  obtmMoves: number;
  etmMoves: number;
  rotationCount: number;
  tipTurns: number;
  halfTurnCount: number;
  innerSliceCount: number;
  metricLabel: string;
}

/**
 * Separates OBTM (Outer Block Turn Metric — standard layer & slice moves) from
 * ETM (Execution Turn Metric — includes whole-puzzle x/y/z rotations and Pyraminx tips).
 */
export function computeMoveMetrics(
  family: PuzzleFamily,
  moves: MoveToken[]
): MoveMetrics {
  let obtmMoves = 0;
  let etmMoves = 0;
  let rotationCount = 0;
  let tipTurns = 0;
  let halfTurnCount = 0;
  let innerSliceCount = 0;

  for (const m of moves) {
    etmMoves += 1;
    const clean = m.notation.trim();
    const isWholeRotation = /^[xyz]/i.test(clean);
    const isPyraTip = family === 'pyraminx' && /^[ulrb](?:'|2)?$/.test(clean);

    if (isWholeRotation) {
      rotationCount += 1;
      continue;
    }
    if (isPyraTip) {
      tipTurns += 1;
    }
    obtmMoves += 1;
    if (Math.abs(m.turns) === 2) halfTurnCount += 1;
    if (m.isInnerSlice) innerSliceCount += 1;
  }

  return {
    obtmMoves,
    etmMoves,
    rotationCount,
    tipTurns,
    halfTurnCount,
    innerSliceCount,
    metricLabel:
      family === 'pyraminx' || family === 'skewb'
        ? 'OBTM (Tips Separate)'
        : 'OBTM / ETM',
  };
}

export function classifySolveMethod(
  family: PuzzleFamily,
  size: number,
  moves: MoveToken[],
  usedAiAssist: boolean
): string {
  if (usedAiAssist) return 'AI Assisted Reference';
  const mCount = moves.filter((m) => !/^[xyz]/i.test(m.notation)).length;
  const usesInnerM = moves.some((m) => /^M/i.test(m.notation) || m.isInnerSlice);

  if (family === 'cube' && size === 2) {
    return mCount <= 12 ? 'EG / CLL Sprint' : mCount <= 22 ? 'Ortega' : 'Layer-by-Layer';
  }
  if (family === 'cube' && size === 3) {
    if (usesInnerM && mCount <= 58) return 'Roux / M-Slice CFOP';
    if (mCount <= 62) return 'CFOP';
    return 'Beginner LBL';
  }
  if (family === 'cube' && size >= 4) {
    return size === 4 ? 'Yau / Reduction' : 'Freeslice Reduction';
  }
  if (family === 'pyraminx') return mCount <= 12 ? 'V-First / L3E' : 'Layer-by-Layer';
  if (family === 'skewb') return mCount <= 14 ? 'Sarah Intermediate+' : 'Beginner Skewb';
  if (family === 'megaminx') return 'Westlund S2L';
  if (family === 'mirror' || family === 'axis') return 'Shape-Mod CFOP';
  return 'Freeform';
}

export interface MethodMasteryBadge {
  id: string;
  label: string;
  category: string;
  unlocked: boolean;
  requirement: string;
}

export function computeMethodMasteryBadges(solves: SolveRecord[]): MethodMasteryBadge[] {
  const verified = solves.filter((s) => !s.usedAiAssist);
  const cube3 = computeEventRank(solves, 'cube', 3);
  const cube2 = computeEventRank(solves, 'cube', 2);
  const bigCube = solves.some((s) => s.family === 'cube' && s.size >= 4 && !s.usedAiAssist);
  const multiEventRanked = getAllBenchmarkProfiles().filter(
    (p) => computeEventRank(solves, p.family, p.size).currentTier !== 'learner'
  ).length;
  const sub60Move3x3 = verified.some(
    (s) => s.family === 'cube' && s.size === 3 && (s.obtmMoveCount ?? s.moveCount) <= 60
  );

  return [
    {
      id: 'badge-first-verified',
      label: 'Clean Solo Solver',
      category: 'Verification',
      unlocked: verified.length >= 1,
      requirement: 'Complete 1 verified unassisted solve',
    },
    {
      id: 'badge-cfop-efficiency',
      label: 'CFOP Sub-60 OBTM',
      category: 'Move Efficiency',
      unlocked: sub60Move3x3,
      requirement: 'Solve 3×3 Cube in ≤ 60 OBTM turns',
    },
    {
      id: 'badge-3x3-ao5',
      label: '3×3 Official Ao5',
      category: '3×3 Cube',
      unlocked: cube3.currentAvgMs !== null,
      requirement: 'Complete 5 verified 3×3 solves for Ao5',
    },
    {
      id: 'badge-2x2-sprint',
      label: '2×2 Ortega/CLL Pace',
      category: '2×2 Cube',
      unlocked:
        SKILL_TIER_ORDER.indexOf(cube2.bestTier) >= SKILL_TIER_ORDER.indexOf('advanced'),
      requirement: 'Reach Advanced (≤15s Ao5) on 2×2 Cube',
    },
    {
      id: 'badge-big-cube-redux',
      label: 'Big Cube Reduction',
      category: '4×4–10×10',
      unlocked: bigCube,
      requirement: 'Complete a verified solve on 4×4 or larger Cube',
    },
    {
      id: 'badge-all-rounder',
      label: 'Multi-Event Tactician',
      category: 'All Events',
      unlocked: multiEventRanked >= 2,
      requirement: 'Earn Beginner+ rank in 2 or more separate events',
    },
  ];
}

export interface MultiEventSummary {
  rankedEventCount: number;
  totalEventsTracked: number;
  allRounderPoints: number;
  highestTierAcrossEvents: SkillTierId;
  events: EventRankResult[];
}

/** Computes event-isolated ranking overview across all PDF benchmark events (never merges raw solve times across events). */
export function computeMultiEventSummary(solves: SolveRecord[]): MultiEventSummary {
  const events = PDF_EVENT_PROFILES.map((p) => computeEventRank(solves, p.family, p.size));
  let rankedEventCount = 0;
  let allRounderPoints = 0;
  let highestIdx = 0;

  for (const ev of events) {
    const tierIdx = SKILL_TIER_ORDER.indexOf(ev.bestTier);
    if (tierIdx > 0) {
      rankedEventCount += 1;
      allRounderPoints += SKILL_TIER_META[ev.bestTier].points;
    }
    if (tierIdx > highestIdx) {
      highestIdx = tierIdx;
    }
  }

  return {
    rankedEventCount,
    totalEventsTracked: events.length,
    allRounderPoints,
    highestTierAcrossEvents: SKILL_TIER_ORDER[highestIdx] ?? 'learner',
    events,
  };
}
