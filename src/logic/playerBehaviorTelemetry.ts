import { PlayerBehaviorModel } from '../types/kubik';

export function createEmptyBehaviorModel(): PlayerBehaviorModel {
  return {
    totalObservedMoves: 0,
    lastObservedAt: null,
    recentMoves: [],
    moveCounts: {},
    faceBias: { R: 0, U: 0, L: 0, F: 0, D: 0, B: 0, OTHER: 0 },
    avgMoveDeltaMs: 650,
    hesitationCount: 0,
    undoCount: 0,
    preferredHand: 'Balanced',
    detectedStyle: 'Observing initial turns...',
  };
}

function getFaceBucket(notation: string): string {
  const clean = notation.replace(/[^A-Za-z]/g, '').toUpperCase();
  const base = clean.slice(-1);
  if (['R', 'U', 'L', 'F', 'D', 'B'].includes(base)) return base;
  return 'OTHER';
}

function classifyPlayerStyle(model: PlayerBehaviorModel): {
  preferredHand: PlayerBehaviorModel['preferredHand'];
  detectedStyle: string;
} {
  const rCount = (model.faceBias.R ?? 0) + (model.faceBias.U ?? 0);
  const lCount = (model.faceBias.L ?? 0) + (model.faceBias.D ?? 0);
  const preferredHand: PlayerBehaviorModel['preferredHand'] =
    rCount > lCount * 1.35 + 2
      ? 'Right-Dominant'
      : lCount > rCount * 1.35 + 2
      ? 'Left-Dominant'
      : 'Balanced';

  if (model.totalObservedMoves < 4) {
    return { preferredHand, detectedStyle: 'Calibrating solve rhythm' };
  }

  const tpsEstimate = 1000 / Math.max(180, model.avgMoveDeltaMs);
  const undoRate = model.undoCount / Math.max(1, model.totalObservedMoves);
  const topFaces = Object.entries(model.faceBias)
    .filter(([k, v]) => k !== 'OTHER' && v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => k)
    .join('/');

  if (tpsEstimate >= 2.2 && undoRate < 0.08) {
    return {
      preferredHand,
      detectedStyle: `Fast ${topFaces || 'RU'}-Trigger Flow (${tpsEstimate.toFixed(1)} TPS)`,
    };
  }
  if (undoRate >= 0.14) {
    return {
      preferredHand,
      detectedStyle: `Exploratory Lookahead (${topFaces || 'Multi-Face'} focus)`,
    };
  }
  if (model.hesitationCount / Math.max(1, model.totalObservedMoves) > 0.25) {
    return {
      preferredHand,
      detectedStyle: `Deliberate Methodical (${topFaces || 'Balanced'} inspection)`,
    };
  }
  return {
    preferredHand,
    detectedStyle: `Adaptive ${topFaces || 'Balanced'} Rhythm (${tpsEstimate.toFixed(1)} TPS)`,
  };
}

/**
 * Observes a single player move or undo event and updates move telemetry and solving cadence.
 */
export function observePlayerMove(
  current: PlayerBehaviorModel,
  notation: string,
  timestampMs: number = Date.now(),
  isUndo: boolean = false
): PlayerBehaviorModel {
  const cleanMove = notation.trim();
  if (!cleanMove) return current;

  const moveCounts = { ...current.moveCounts, [cleanMove]: (current.moveCounts[cleanMove] ?? 0) + 1 };
  const faceKey = getFaceBucket(cleanMove);
  const faceBias = { ...current.faceBias, [faceKey]: (current.faceBias[faceKey] ?? 0) + 1 };

  let avgMoveDeltaMs = current.avgMoveDeltaMs;
  let hesitationCount = current.hesitationCount;
  if (current.lastObservedAt !== null) {
    const delta = Math.max(80, timestampMs - current.lastObservedAt);
    if (delta <= 8000) {
      avgMoveDeltaMs = Math.round(current.avgMoveDeltaMs * 0.78 + delta * 0.22);
    }
    if (delta >= 2200 && delta <= 15000) {
      hesitationCount += 1;
    }
  }

  const recentMoves = [...current.recentMoves.slice(-23), cleanMove];
  const next: PlayerBehaviorModel = {
    ...current,
    totalObservedMoves: current.totalObservedMoves + 1,
    lastObservedAt: timestampMs,
    recentMoves,
    moveCounts,
    faceBias,
    avgMoveDeltaMs,
    hesitationCount,
    undoCount: current.undoCount + (isUndo ? 1 : 0),
  };

  const styleInfo = classifyPlayerStyle(next);
  next.preferredHand = styleInfo.preferredHand;
  next.detectedStyle = styleInfo.detectedStyle;

  return next;
}

export function summarizePlayerBehavior(model: PlayerBehaviorModel): string {
  const topMoves = Object.entries(model.moveCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([m, c]) => `${m}(${c})`)
    .join(', ');
  const recent = model.recentMoves.slice(-6).join(' ');
  const tps = (1000 / Math.max(180, model.avgMoveDeltaMs)).toFixed(2);
  return `ObservedMoves=${model.totalObservedMoves}, Hand=${model.preferredHand}, Style="${model.detectedStyle}", EstTPS=${tps}, Undos=${model.undoCount}, TopTurns=[${topMoves || 'none'}], RecentSeq="${recent || 'none'}"`;
}
