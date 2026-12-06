import { DailyQuest, PlayerRankInfo, PuzzleFamily, SolveRecord, StreakState } from '../types/kubik';

export const PLAYER_RANK_TIERS: Array<{
  id: string;
  title: string;
  badgeCode: string;
  minXp: number;
  accentHex: string;
  perks: string;
}> = [
  {
    id: 'recruit',
    title: 'Cyber Recruit',
    badgeCode: 'TIER I',
    minXp: 0,
    accentHex: '#94a3b8',
    perks: 'Core telemetry & daily quest access',
  },
  {
    id: 'solver',
    title: 'Neon Solver',
    badgeCode: 'TIER II',
    minXp: 350,
    accentHex: '#22d3ee',
    perks: 'Unlocked Smart Cube telemetry sync',
  },
  {
    id: 'specialist',
    title: 'Flux Specialist',
    badgeCode: 'TIER III',
    minXp: 900,
    accentHex: '#34d399',
    perks: 'Advanced F2L & commutator analytics',
  },
  {
    id: 'tactician',
    title: 'Apex Tactician',
    badgeCode: 'TIER IV',
    minXp: 1800,
    accentHex: '#fbbf24',
    perks: 'Priority AI move prediction weight',
  },
  {
    id: 'grandmaster',
    title: 'Matrix Grandmaster',
    badgeCode: 'TIER V',
    minXp: 3200,
    accentHex: '#a78bfa',
    perks: 'Master prestige badge & big-cube prestige',
  },
  {
    id: 'sovereign',
    title: 'Quantum Sovereign',
    badgeCode: 'APEX',
    minXp: 5500,
    accentHex: '#f43f5e',
    perks: 'Highest KUBIK competitive distinction',
  },
];

export function getPlayerRankBadge(totalXp: number, solvesCount: number = 0): PlayerRankInfo {
  const effectiveXp = Math.max(0, totalXp + solvesCount * 10);
  let tierIdx = 0;
  for (let i = 0; i < PLAYER_RANK_TIERS.length; i++) {
    if (effectiveXp >= PLAYER_RANK_TIERS[i].minXp) {
      tierIdx = i;
    }
  }
  const current = PLAYER_RANK_TIERS[tierIdx];
  const next = PLAYER_RANK_TIERS[tierIdx + 1] ?? null;
  const span = next ? Math.max(1, next.minXp - current.minXp) : 1;
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((effectiveXp - current.minXp) / span) * 100)))
    : 100;

  return {
    id: current.id,
    title: current.title,
    badgeCode: current.badgeCode,
    minXp: current.minXp,
    nextXp: next ? next.minXp : null,
    progressPct,
    accentHex: current.accentHex,
    perks: current.perks,
  };
}

export function calculateSolveXpReward(solve: SolveRecord, dayStreak: number): number {
  const ratingBonus =
    solve.rating === 'S+'
      ? 140
      : solve.rating === 'S'
      ? 110
      : solve.rating === 'A'
      ? 85
      : solve.rating === 'B'
      ? 60
      : 40;
  const sizeBonus = (solve.size - 2) * 18;
  const streakMultiplier = 1 + Math.min(0.5, Math.max(0, dayStreak - 1) * 0.08);
  const assistFactor = solve.usedAiAssist ? 0.6 : 1;
  return Math.round((ratingBonus + sizeBonus) * streakMultiplier * assistFactor);
}

export function getDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIsoWeekKey(date: Date = new Date()): string {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function generateDailyQuests(dateKey: string): DailyQuest[] {
  const seed = dateKey.split('-').reduce((acc, v) => acc + parseInt(v, 10), 0);
  const familyPool: PuzzleFamily[] = ['cube', 'mirror', 'pyraminx', 'megaminx', 'skewb', 'axis'];
  const featured = familyPool[seed % familyPool.length];
  const featuredLabel =
    featured === 'cube'
      ? '3x3 Cube'
      : featured === 'mirror'
      ? 'Mirror Cube'
      : featured.charAt(0).toUpperCase() + featured.slice(1);

  return [
    {
      id: `quest-solve-any-${dateKey}`,
      title: 'Daily Warmup',
      description: 'Complete 2 puzzle solves in any mode.',
      target: 2,
      progress: 0,
      xpReward: 150,
      completed: false,
      category: 'solve',
    },
    {
      id: `quest-featured-${dateKey}`,
      title: `${featuredLabel} Specialist`,
      description: `Solve a ${featuredLabel} puzzle with Medium or Hard scramble.`,
      target: 1,
      progress: 0,
      xpReward: 220,
      completed: false,
      category: 'scramble',
    },
    {
      id: `quest-formula-or-color-${dateKey}`,
      title: 'Precision Mastery',
      description: 'Practice 1 Formula Demo or complete a Color/Camera Mode solve.',
      target: 1,
      progress: 0,
      xpReward: 180,
      completed: false,
      category: 'formula',
    },
  ];
}

export function updateStreaksForActivity(
  current: StreakState,
  now: Date = new Date(),
  xpEarned: number = 0
): StreakState {
  const today = getDateKey(now);
  const thisWeek = getIsoWeekKey(now);

  let dayStreak = current.dayStreak;
  if (!current.lastActiveDate) {
    dayStreak = 1;
  } else if (current.lastActiveDate !== today) {
    const prevDate = new Date(`${current.lastActiveDate}T00:00:00`);
    const todayDate = new Date(`${today}T00:00:00`);
    const diffDays = Math.round((todayDate.getTime() - prevDate.getTime()) / 86400000);
    dayStreak = diffDays === 1 ? current.dayStreak + 1 : 1;
  }

  let weekStreak = current.weekStreak;
  if (!current.lastActiveWeek) {
    weekStreak = 1;
  } else if (current.lastActiveWeek !== thisWeek) {
    const [py, pw] = current.lastActiveWeek.split('-W').map(Number);
    const [cy, cw] = thisWeek.split('-W').map(Number);
    const isConsecutive = (cy === py && cw === pw + 1) || (cy === py + 1 && pw >= 52 && cw === 1);
    weekStreak = isConsecutive ? current.weekStreak + 1 : 1;
  }

  return {
    dayStreak,
    weekStreak,
    lastActiveDate: today,
    lastActiveWeek: thisWeek,
    totalXp: current.totalXp + xpEarned,
  };
}

export function advanceQuestsOnEvent(
  quests: DailyQuest[],
  event:
    | { type: 'solve'; solve: SolveRecord }
    | { type: 'formula-demo' }
): { quests: DailyQuest[]; xpGained: number } {
  let xpGained = 0;
  const next = quests.map((q) => {
    if (q.completed) return q;
    let inc = 0;
    if (event.type === 'solve') {
      if (q.category === 'solve') inc = 1;
      if (q.category === 'scramble' && event.solve.intensity !== 'light') inc = 1;
      if (q.category === 'formula' && (event.solve.mode === 'color' || event.solve.mode === 'camera')) inc = 1;
    } else if (event.type === 'formula-demo' && q.category === 'formula') {
      inc = 1;
    }
    if (inc === 0) return q;
    const progress = Math.min(q.target, q.progress + inc);
    const completed = progress >= q.target;
    if (completed) xpGained += q.xpReward;
    return { ...q, progress, completed };
  });

  return { quests: next, xpGained };
}

export function computePuzzleStats(solves: SolveRecord[], family?: PuzzleFamily, size?: number) {
  const filtered = solves.filter(
    (s) => (!family || s.family === family) && (!size || s.size === size)
  );
  if (filtered.length === 0) {
    return { count: 0, bestMs: null, avgMs: null, ao5Ms: null, mo3Ms: null, avgScore: 0 };
  }
  const bestMs = Math.min(...filtered.map((s) => s.timeMs));
  const avgMs = Math.round(filtered.reduce((a, s) => a + s.timeMs, 0) / filtered.length);
  const avgScore = Math.round(filtered.reduce((a, s) => a + s.score, 0) / filtered.length);

  let ao5Ms: number | null = null;
  if (filtered.length >= 5) {
    const last5 = filtered.slice(-5).map((s) => s.timeMs).sort((a, b) => a - b);
    const trimmed = last5.slice(1, 4);
    ao5Ms = Math.round(trimmed.reduce((a, b) => a + b, 0) / 3);
  }

  let mo3Ms: number | null = null;
  if (filtered.length >= 3) {
    const last3 = filtered.slice(-3).map((s) => s.timeMs);
    mo3Ms = Math.round((last3[0] + last3[1] + last3[2]) / 3);
  }

  return { count: filtered.length, bestMs, avgMs, ao5Ms, mo3Ms, avgScore };
}
