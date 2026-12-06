import { GuidedFaceTarget, PuzzleFamily } from '../types/kubik';

export type TurnArrowGlyph = '←' | '→' | '↑' | '↓' | '↻' | '•';

export interface FaceTurnTransition {
  axis: 'x' | 'y';
  angleDeg: number;
  arrowGlyph: TurnArrowGlyph;
  shortDirection: string;
  directionLabel: string;
  instruction: string;
}

/**
 * Computes the slow 3D CSS rotation transition, directional arrow glyph, and user prompt
 * when Camera Mode advances from one guided puzzle face to the next.
 */
export function computeFaceTurnTransition(
  prevFace: GuidedFaceTarget | undefined,
  nextFace: GuidedFaceTarget | undefined,
  _family: PuzzleFamily
): FaceTurnTransition {
  if (!prevFace || !nextFace || prevFace.shortCode === nextFace.shortCode) {
    return {
      axis: 'y',
      angleDeg: 0,
      arrowGlyph: '•',
      shortDirection: 'Align Face',
      directionLabel: nextFace ? `${nextFace.label} (${nextFace.shortCode})` : 'Next Face',
      instruction: nextFace?.hint ?? 'Align puzzle face inside the grid.',
    };
  }

  const [px, py, pz] = prevFace.normal;
  const [nx, ny, nz] = nextFace.normal;

  const pLen = Math.hypot(px, py, pz) || 1;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const ux = px / pLen;
  const uy = py / pLen;
  const uz = pz / pLen;
  const vx = nx / nLen;
  const vy = ny / nLen;
  const vz = nz / nLen;

  const dot = ux * vx + uy * vy + uz * vz;
  // Cross product (prev x next) indicates rotation axis from prev normal to next normal
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;

  let axis: 'x' | 'y' = 'y';
  let angleDeg = 90;
  let arrowGlyph: TurnArrowGlyph = '←';
  let shortDirection = 'Rotate Left ←';
  let turnPhrase = `Turn puzzle left to show ${nextFace.label} (${nextFace.shortCode})`;

  if (dot < -0.75) {
    axis = Math.abs(vy) > 0.7 ? 'x' : 'y';
    angleDeg = 160;
    arrowGlyph = '↻';
    shortDirection = axis === 'x' ? 'Flip 180° Vertically ↻' : 'Rotate 180° Around ↻';
    turnPhrase =
      axis === 'x'
        ? `Flip vertically 180° to show ${nextFace.label} (${nextFace.shortCode})`
        : `Rotate 180° around to show ${nextFace.label} (${nextFace.shortCode})`;
  } else if (Math.abs(cy) > 0.05 && Math.abs(cy) >= Math.abs(cx)) {
    axis = 'y';
    // F(0,0,1) -> R(1,0,0) yields cy = 1: sweep grid toward the left so right face swings into view
    if (cy >= 0) {
      angleDeg = 85;
      arrowGlyph = '←';
      shortDirection = 'Turn Left ←';
      turnPhrase = `Slowly rotate puzzle LEFT ← to show ${nextFace.label} (${nextFace.shortCode})`;
    } else {
      angleDeg = -85;
      arrowGlyph = '→';
      shortDirection = 'Turn Right →';
      turnPhrase = `Slowly rotate puzzle RIGHT → to show ${nextFace.label} (${nextFace.shortCode})`;
    }
  } else if (
    Math.abs(cy) <= 0.05 &&
    Math.abs(vx) > 0.72 &&
    Math.abs(vx) > Math.abs(vy) * 1.5
  ) {
    axis = 'y';
    if (vx > 0) {
      angleDeg = 85;
      arrowGlyph = '←';
      shortDirection = 'Turn Left ←';
      turnPhrase = `Slowly rotate puzzle LEFT ← to show ${nextFace.label} (${nextFace.shortCode})`;
    } else {
      angleDeg = -85;
      arrowGlyph = '→';
      shortDirection = 'Turn Right →';
      turnPhrase = `Slowly rotate puzzle RIGHT → to show ${nextFace.label} (${nextFace.shortCode})`;
    }
  } else {
    axis = 'x';
    // L(-1,0,0) -> U(0,1,0) or F(0,0,1) -> U(0,1,0) pitches vertically
    if (vy > 0.65) {
      angleDeg = -85;
      arrowGlyph = '↓';
      shortDirection = 'Tilt Down ↓';
      turnPhrase = `Slowly tilt top face DOWN ↓ toward camera for ${nextFace.label} (${nextFace.shortCode})`;
    } else if (vy < -0.65) {
      angleDeg = 85;
      arrowGlyph = '↑';
      shortDirection = 'Tilt Up ↑';
      turnPhrase = `Slowly tilt bottom face UP ↑ toward camera for ${nextFace.label} (${nextFace.shortCode})`;
    } else if (cx >= 0) {
      angleDeg = -85;
      arrowGlyph = '↓';
      shortDirection = 'Tilt Down ↓';
      turnPhrase = `Slowly tilt puzzle vertically ↓ to show ${nextFace.label} (${nextFace.shortCode})`;
    } else {
      angleDeg = 85;
      arrowGlyph = '↑';
      shortDirection = 'Tilt Up ↑';
      turnPhrase = `Slowly tilt puzzle vertically ↑ to show ${nextFace.label} (${nextFace.shortCode})`;
    }
  }

  return {
    axis,
    angleDeg,
    arrowGlyph,
    shortDirection,
    directionLabel: `${prevFace.shortCode} ${arrowGlyph} ${nextFace.shortCode}`,
    instruction: turnPhrase,
  };
}

/**
 * Determines whether the inline Confirm action should be prominently displayed
 * directly inside/at the live scanning frame.
 */
export function isScanReadyForInlineConfirm(params: {
  stabilityPct: number;
  hasCapturedFrame: boolean;
  hasDetectedCells: boolean;
}): boolean {
  const { stabilityPct, hasCapturedFrame, hasDetectedCells } = params;
  if (!hasDetectedCells) return false;
  return stabilityPct >= 100 || hasCapturedFrame;
}

/**
 * Advances sequentially to the next un-scanned face if available,
 * otherwise wraps to the next index in the tour.
 */
export function getNextGuidedFaceIndex(
  currentIdx: number,
  totalFaces: number,
  alreadySavedIndices: Set<number>
): number {
  const count = Math.max(1, totalFaces);
  for (let offset = 1; offset <= count; offset++) {
    const candidate = (currentIdx + offset) % count;
    if (!alreadySavedIndices.has(candidate)) {
      return candidate;
    }
  }
  return (currentIdx + 1) % count;
}

export function getGridAnimationClass(transition: FaceTurnTransition | null): string {
  if (!transition || transition.angleDeg === 0) return '';
  if (Math.abs(transition.angleDeg) >= 140) return 'kubik-grid-flip-180';
  if (transition.axis === 'x') {
    return transition.angleDeg >= 0 ? 'kubik-grid-turn-x-pos' : 'kubik-grid-turn-x-neg';
  }
  return transition.angleDeg >= 0 ? 'kubik-grid-turn-y-pos' : 'kubik-grid-turn-y-neg';
}

export const FACE_TURN_COOLDOWN_MS = 3000;

export interface FaceTurnGuardState {
  previousSignature: string;
  cooldownUntilMs: number;
  sawMovementOrNewFace: boolean;
}

export function getTurnGuardCooldownState(
  guard: FaceTurnGuardState,
  nowMs: number = Date.now()
): { isCoolingDown: boolean; remainingMs: number; remainingSeconds: number } {
  const remainingMs = Math.max(0, guard.cooldownUntilMs - nowMs);
  return {
    isCoolingDown: remainingMs > 0,
    remainingMs,
    remainingSeconds: remainingMs > 0 ? Number((remainingMs / 1000).toFixed(1)) : 0,
  };
}

export function createFaceTurnGuard(
  previousSignature: string,
  nowMs: number = Date.now(),
  cooldownMs: number = FACE_TURN_COOLDOWN_MS
): FaceTurnGuardState {
  return {
    previousSignature,
    cooldownUntilMs: previousSignature ? nowMs + cooldownMs : 0,
    sawMovementOrNewFace: !previousSignature,
  };
}

export function computeGridSignatureSimilarity(sigA: string, sigB: string): number {
  if (!sigA || !sigB || sigA.length !== sigB.length) return 0;
  let matches = 0;
  for (let i = 0; i < sigA.length; i++) {
    if (sigA[i] === sigB[i]) matches += 1;
  }
  return matches / sigA.length;
}

export function evaluateTurnGuardForFrame(params: {
  guard: FaceTurnGuardState;
  incomingSignature: string;
  isLikelyPuzzle: boolean;
  nowMs?: number;
}): {
  acceptFrame: boolean;
  waitingForTurn: boolean;
  inCooldown: boolean;
  nextGuard: FaceTurnGuardState;
} {
  const { guard, incomingSignature, isLikelyPuzzle, nowMs = Date.now() } = params;

  if (!guard.previousSignature || guard.sawMovementOrNewFace) {
    const inCooldown = nowMs < guard.cooldownUntilMs;
    return {
      acceptFrame: !inCooldown,
      waitingForTurn: inCooldown,
      inCooldown,
      nextGuard: guard,
    };
  }

  // Observe whether the puzzle has moved or rotated even while cooldown finishes.
  // Require substantial change (< 56% match) or loss of puzzle lock so 1-2 noisy cells
  // on a stationary face never falsely satisfy the turn guard.
  const similarity = isLikelyPuzzle
    ? computeGridSignatureSimilarity(guard.previousSignature, incomingSignature)
    : 0;
  const clearlyDifferent = !isLikelyPuzzle || similarity < 0.56;
  const inCooldown = nowMs < guard.cooldownUntilMs;

  if (clearlyDifferent) {
    const updated: FaceTurnGuardState = {
      ...guard,
      sawMovementOrNewFace: true,
    };
    return {
      acceptFrame: !inCooldown && isLikelyPuzzle,
      waitingForTurn: inCooldown,
      inCooldown,
      nextGuard: updated,
    };
  }

  // Same sticker layout is still stationary in front of camera right after NEXT -> block stale lock
  return {
    acceptFrame: false,
    waitingForTurn: true,
    inCooldown,
    nextGuard: guard,
  };
}

