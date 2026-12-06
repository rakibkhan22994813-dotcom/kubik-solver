import {
  MoveToken,
  OptimizationTip,
  PuzzleFamily,
  ScrambleIntensity,
  SolveRecord,
} from '../types/kubik';
import { optimizeMoveSequence } from './puzzleNotation';

export function detectMoveOptimizations(
  family: PuzzleFamily,
  size: number,
  playerMoves: MoveToken[]
): OptimizationTip[] {
  const tips: OptimizationTip[] = [];
  if (playerMoves.length === 0) return tips;

  // 1. Detect immediate inverse cancellations (e.g., R followed by R')
  for (let i = 0; i < playerMoves.length - 1; i++) {
    const a = playerMoves[i];
    const b = playerMoves[i + 1];
    if (a.axis === b.axis) {
      if ((a.turns === 1 && b.turns === -1) || (a.turns === -1 && b.turns === 1) || (a.turns === 2 && b.turns === 2)) {
        tips.push({
          stepRange: [i + 1, i + 2],
          yourMoves: `${a.notation} ${b.notation}`,
          betterFormula: '(Skip both moves)',
          formulaName: 'Inverse Cancellation',
          movesSaved: 2,
          reason: `Moves ${i + 1}–${i + 2} cancel each other out directly.`,
        });
      } else if (a.turns === b.turns && (family === 'cube' || family === 'axis')) {
        const base = a.notation.replace("'", '');
        tips.push({
          stepRange: [i + 1, i + 2],
          yourMoves: `${a.notation} ${b.notation}`,
          betterFormula: `${base}2`,
          formulaName: 'Double-Turn Flick',
          movesSaved: 1,
          reason: `Combine two consecutive ${a.notation} turns into a single ${base}2 wrist flick.`,
        });
      }
    }
  }

  // 2. Detect 3x same quarter turn (R R R -> R')
  for (let i = 0; i < playerMoves.length - 2; i++) {
    const a = playerMoves[i];
    const b = playerMoves[i + 1];
    const c = playerMoves[i + 2];
    if (a.axis === b.axis && b.axis === c.axis && a.turns === b.turns && b.turns === c.turns && Math.abs(a.turns) === 1) {
      const inv = a.turns === 1 ? `${a.notation}'` : a.notation.replace("'", '');
      tips.push({
        stepRange: [i + 1, i + 3],
        yourMoves: `${a.notation} ${b.notation} ${c.notation}`,
        betterFormula: inv,
        formulaName: 'Reverse Turn Shortcut',
        movesSaved: 2,
        reason: `Three ${a.notation} turns equal a single reverse ${inv} turn.`,
      });
    }
  }

  // 3. Detect repeated 4-move commutator (>2x Sexy Move or Sledgehammer)
  const notations = playerMoves.map((m) => m.notation);
  for (let i = 0; i <= notations.length - 12; i++) {
    const chunk = notations.slice(i, i + 4).join(' ');
    const nextChunk = notations.slice(i + 4, i + 8).join(' ');
    const thirdChunk = notations.slice(i + 8, i + 12).join(' ');
    if (chunk === nextChunk && nextChunk === thirdChunk) {
      tips.push({
        stepRange: [i + 1, i + 12],
        yourMoves: `${chunk} (×3)`,
        betterFormula: family === 'cube' ? "R U2 R' U' R U' R'" : "R' L R L'",
        formulaName: 'Direct Trigger Formula',
        movesSaved: 5,
        reason: 'Repeating a 4-move trigger 3+ times can be replaced with a single direct OLL/commutator formula.',
      });
      break;
    }
  }

  // 4. Overall algebraic optimization potential
  const optimized = optimizeMoveSequence(family, size, playerMoves);
  const totalAlgebraicSavings = playerMoves.length - optimized.length;
  if (totalAlgebraicSavings > 0 && tips.length === 0) {
    tips.push({
      stepRange: [1, playerMoves.length],
      yourMoves: `${playerMoves.length} raw turns`,
      betterFormula: `${optimized.length} reduced turns`,
      formulaName: 'Parallel Axis Simplification',
      movesSaved: totalAlgebraicSavings,
      reason: 'Commuting parallel slice turns lets you cancel hidden redundant moves.',
    });
  }

  return tips.slice(0, 5);
}

export function getSolveParBaselines(
  family: PuzzleFamily,
  size: number,
  intensity: ScrambleIntensity,
  scrambleLength: number
): { parMoves: number; parTimeMs: number } {
  const intensityFactor =
    intensity === 'hard' ? 1.15 : intensity === 'light' ? 0.72 : 1.0;

  let baseMoves = 54;
  let baseTimeSec = 28;

  if (family === 'pyraminx') {
    baseMoves = 12 + (size - 2) * 10;
    baseTimeSec = 9 + (size - 2) * 8;
  } else if (family === 'skewb') {
    baseMoves = 14 + (size - 2) * 8;
    baseTimeSec = 10 + (size - 2) * 7;
  } else if (family === 'megaminx') {
    baseMoves = 85 + (size - 3) * 45;
    baseTimeSec = 65 + (size - 3) * 40;
  } else if (family === 'axis') {
    baseMoves = 52 + (size - 3) * 28;
    baseTimeSec = 34 + (size - 3) * 22;
  } else {
    // Cube / Mirror: calibrated human CFOP/reduction par moves & time
    if (size <= 2) {
      baseMoves = 14;
      baseTimeSec = 8;
    } else if (size === 3) {
      baseMoves = 56;
      baseTimeSec = 28;
    } else {
      baseMoves = 56 + (size - 3) * 44;
      baseTimeSec = 28 + (size - 3) * 32;
    }
  }

  // Respect very short/custom scrambles while giving realistic CFOP headroom
  const scrambleAdjustedMoves = Math.max(
    6,
    Math.round(Math.min(baseMoves, Math.max(scrambleLength * 2.8, scrambleLength + 12)) * intensityFactor)
  );
  const parMoves =
    scrambleLength > 0 && scrambleLength <= 8
      ? Math.max(6, Math.round(scrambleLength * 2.1))
      : Math.max(10, scrambleAdjustedMoves);

  const parTimeMs = Math.max(
    4500,
    Math.round(baseTimeSec * 1000 * intensityFactor * (scrambleLength > 0 && scrambleLength <= 6 ? 0.65 : 1))
  );

  return { parMoves, parTimeMs };
}

export function scoreAndRateSolve(params: {
  family: PuzzleFamily;
  size: number;
  intensity: ScrambleIntensity;
  timeMs: number;
  moveCount: number;
  scrambleLength: number;
  usedAiAssist: boolean;
  previousSolves: SolveRecord[];
}): {
  score: number;
  rating: 'S+' | 'S' | 'A' | 'B' | 'C';
  tps: number;
  improvementPercent: number | null;
  timeDeltaMs: number | null;
} {
  const safeTimeMs = Math.max(400, params.timeMs);
  const safeTimeSec = safeTimeMs / 1000;
  const safeMoves = Math.max(1, params.moveCount);
  const tps = Number((safeMoves / safeTimeSec).toFixed(2));

  const sizeMultiplier = 1 + (params.size - 2) * 0.45;
  const intensityMultiplier =
    params.intensity === 'hard' ? 1.35 : params.intensity === 'medium' ? 1.15 : 1.0;

  const { parMoves, parTimeMs } = getSolveParBaselines(
    params.family,
    params.size,
    params.intensity,
    params.scrambleLength
  );

  // Speed ratio (>1.0 when faster than parTimeMs)
  const speedRatio = Math.min(2.2, parTimeMs / safeTimeMs);
  // Efficiency ratio (>1.0 when fewer moves than human parMoves)
  const efficiencyRatio = Math.min(1.8, parMoves / safeMoves);
  // Fluency normalized against ~3.2 TPS target
  const tpsRatio = Math.min(1.6, tps / 2.6);

  // Weighted performance index: Speed 50%, Move Efficiency 30%, TPS Fluency 20%
  const performanceIndex = speedRatio * 0.5 + efficiencyRatio * 0.3 + tpsRatio * 0.2;

  const rawScore =
    (360 * speedRatio + 280 * efficiencyRatio + 210 * tpsRatio) *
    sizeMultiplier *
    intensityMultiplier;
  const score = Math.round(params.usedAiAssist ? rawScore * 0.72 : rawScore);

  let rating: 'S+' | 'S' | 'A' | 'B' | 'C' = 'C';
  if (params.usedAiAssist) {
    // AI-assisted solves cap at A max unless super clean
    if (performanceIndex >= 1.1) rating = 'A';
    else if (performanceIndex >= 0.75) rating = 'B';
    else rating = 'C';
  } else {
    if (performanceIndex >= 1.28 || (speedRatio >= 1.45 && tps >= 1.6)) rating = 'S+';
    else if (performanceIndex >= 0.98 || (speedRatio >= 1.1 && efficiencyRatio >= 0.65)) rating = 'S';
    else if (performanceIndex >= 0.76 || speedRatio >= 0.85) rating = 'A';
    else if (performanceIndex >= 0.52) rating = 'B';
    else rating = 'C';
  }

  const matchingPrev = params.previousSolves.filter(
    (s) => s.family === params.family && s.size === params.size
  );

  let improvementPercent: number | null = null;
  let timeDeltaMs: number | null = null;

  if (matchingPrev.length > 0) {
    const avgPrevTime =
      matchingPrev.reduce((acc, s) => acc + s.timeMs, 0) / matchingPrev.length;
    timeDeltaMs = Math.round(avgPrevTime - params.timeMs);
    improvementPercent = Number(
      (((avgPrevTime - params.timeMs) / Math.max(1, avgPrevTime)) * 100).toFixed(1)
    );
  }

  return {
    score,
    rating,
    tps,
    improvementPercent,
    timeDeltaMs,
  };
}
