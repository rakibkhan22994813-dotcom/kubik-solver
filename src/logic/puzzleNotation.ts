import { MoveToken, PuzzleFamily, ScrambleIntensity } from '../types/kubik';

interface BaseAxisDef {
  code: string;
  axisKey: string;
  normal: [number, number, number];
  stepAngle: number; // angle for 1 clockwise turn
  hand: 'L' | 'R' | 'BOTH';
  supportsDouble: boolean;
  supportsInnerSlices: boolean;
  sign: 1 | -1;
}

const CUBE_AXES: BaseAxisDef[] = [
  { code: 'R', axisKey: 'X', normal: [1, 0, 0], stepAngle: -Math.PI / 2, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'L', axisKey: 'X', normal: [-1, 0, 0], stepAngle: -Math.PI / 2, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'U', axisKey: 'Y', normal: [0, 1, 0], stepAngle: -Math.PI / 2, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'D', axisKey: 'Y', normal: [0, -1, 0], stepAngle: -Math.PI / 2, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'F', axisKey: 'Z', normal: [0, 0, 1], stepAngle: -Math.PI / 2, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'B', axisKey: 'Z', normal: [0, 0, -1], stepAngle: -Math.PI / 2, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
];

// Tetrahedral vertices for Pyraminx & Skewb
function norm3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

// Regular tetrahedron pointing +Y at top
const TETRA_V: Record<string, [number, number, number]> = {
  U: norm3(0, 1, 0),
  L: norm3(-Math.sqrt(8 / 9), -1 / 3, Math.sqrt(2 / 9) * -1),
  R: norm3(Math.sqrt(8 / 9), -1 / 3, Math.sqrt(2 / 9) * -1),
  B: norm3(0, -1 / 3, Math.sqrt(8 / 9)),
};

// Re-oriented tetrahedron with B at back (-Z) and L/R at front-left / front-right for intuitive front viewing
const PYRA_AXES: BaseAxisDef[] = [
  { code: 'U', axisKey: 'TU', normal: norm3(0, 1, 0), stepAngle: -(Math.PI * 2) / 3, hand: 'R', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
  { code: 'L', axisKey: 'TL', normal: norm3(-0.81649658, -0.33333333, 0.47140452), stepAngle: -(Math.PI * 2) / 3, hand: 'L', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
  { code: 'R', axisKey: 'TR', normal: norm3(0.81649658, -0.33333333, 0.47140452), stepAngle: -(Math.PI * 2) / 3, hand: 'R', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
  { code: 'B', axisKey: 'TB', normal: norm3(0, -0.33333333, -0.94280904), stepAngle: -(Math.PI * 2) / 3, hand: 'BOTH', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
];

const SKEWB_AXES: BaseAxisDef[] = [
  { code: 'R', axisKey: 'SR', normal: norm3(1, -1, -1), stepAngle: -(Math.PI * 2) / 3, hand: 'R', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
  { code: 'L', axisKey: 'SL', normal: norm3(-1, -1, 1), stepAngle: -(Math.PI * 2) / 3, hand: 'L', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
  { code: 'U', axisKey: 'SU', normal: norm3(-1, 1, -1), stepAngle: -(Math.PI * 2) / 3, hand: 'R', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
  { code: 'B', axisKey: 'SB', normal: norm3(1, 1, 1), stepAngle: -(Math.PI * 2) / 3, hand: 'L', supportsDouble: false, supportsInnerSlices: true, sign: 1 },
];

// Exact regular dodecahedron face normals:
// U = +Y, D = -Y, upper 5 faces at y = +1/sqrt(5) spaced 72 deg, lower 5 faces exact opposites at y = -1/sqrt(5)
const MEGA_COS = 1 / Math.sqrt(5); // ~0.4472136 (dihedral 63.435 deg)
const MEGA_RAD = 2 / Math.sqrt(5); // ~0.8944272
function megaRingNormal(deg: number, ySign: 1 | -1): [number, number, number] {
  const rad = (deg * Math.PI) / 180;
  return norm3(MEGA_RAD * Math.sin(rad), ySign * MEGA_COS, MEGA_RAD * Math.cos(rad));
}

const MEGA_AXES: BaseAxisDef[] = [
  { code: 'U', axisKey: 'M0', normal: [0, 1, 0], stepAngle: -(Math.PI * 2) / 5, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'D', axisKey: 'M0', normal: [0, -1, 0], stepAngle: -(Math.PI * 2) / 5, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'F', axisKey: 'M1', normal: megaRingNormal(0, 1), stepAngle: -(Math.PI * 2) / 5, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'B', axisKey: 'M1', normal: megaRingNormal(180, -1), stepAngle: -(Math.PI * 2) / 5, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'R', axisKey: 'M2', normal: megaRingNormal(72, 1), stepAngle: -(Math.PI * 2) / 5, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'DL', axisKey: 'M2', normal: megaRingNormal(-108, -1), stepAngle: -(Math.PI * 2) / 5, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'L', axisKey: 'M3', normal: megaRingNormal(-72, 1), stepAngle: -(Math.PI * 2) / 5, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'DR', axisKey: 'M3', normal: megaRingNormal(108, -1), stepAngle: -(Math.PI * 2) / 5, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'FR', axisKey: 'M4', normal: megaRingNormal(36, -1), stepAngle: -(Math.PI * 2) / 5, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'BL', axisKey: 'M4', normal: megaRingNormal(-144, 1), stepAngle: -(Math.PI * 2) / 5, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
  { code: 'FL', axisKey: 'M5', normal: megaRingNormal(-36, -1), stepAngle: -(Math.PI * 2) / 5, hand: 'L', supportsDouble: true, supportsInnerSlices: true, sign: 1 },
  { code: 'BR', axisKey: 'M5', normal: megaRingNormal(144, 1), stepAngle: -(Math.PI * 2) / 5, hand: 'R', supportsDouble: true, supportsInnerSlices: true, sign: -1 },
];

// Axis Cube cutting planes are rotated 45 deg around X and 45 deg around Z relative to the outer cube
function rotateVecXZ(v: [number, number, number], ax: number, az: number): [number, number, number] {
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  const y1 = v[1] * cx - v[2] * sx;
  const z1 = v[1] * sx + v[2] * cx;
  const x1 = v[0];
  const cz = Math.cos(az);
  const sz = Math.sin(az);
  const x2 = x1 * cz - y1 * sz;
  const y2 = x1 * sz + y1 * cz;
  return norm3(x2, y2, z1);
}

const AXIS_CUBE_AXES: BaseAxisDef[] = CUBE_AXES.map((def) => ({
  ...def,
  normal: rotateVecXZ(def.normal, Math.PI / 4, Math.PI / 4),
}));

const ALL_GRID_SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function getSupportedSizesForFamily(family: PuzzleFamily): number[] {
  return [...ALL_GRID_SIZES];
}

export function normalizePuzzleSizeForFamily(family: PuzzleFamily, size: number): number {
  return Math.max(2, Math.min(10, Math.round(size)));
}

export function getAxesForFamily(family: PuzzleFamily, _size: number = 3): BaseAxisDef[] {
  switch (family) {
    case 'cube':
    case 'mirror':
      return CUBE_AXES;
    case 'pyraminx':
      return PYRA_AXES;
    case 'megaminx':
      return MEGA_AXES;
    case 'skewb':
      return SKEWB_AXES;
    case 'axis':
      return AXIS_CUBE_AXES;
  }
}

export function getMaxSliceDepth(family: PuzzleFamily, size: number): number {
  const n = normalizePuzzleSizeForFamily(family, size);
  if (family === 'pyraminx') return Math.max(1, n - 1);
  if (family === 'skewb') return Math.max(1, n - 1);
  if (family === 'megaminx') return n <= 3 ? 1 : Math.min(3, Math.floor(n / 2));
  return Math.max(1, Math.ceil(n / 2));
}

export function buildMoveToken(
  family: PuzzleFamily,
  size: number,
  faceCode: string,
  depth: number = 1,
  turns: 1 | -1 | 2 = 1
): MoveToken {
  const effectiveSize = normalizePuzzleSizeForFamily(family, size);
  const axes = getAxesForFamily(family, effectiveSize);
  const def = axes.find((a) => a.code === faceCode) ?? axes[0];
  const maxDepth = getMaxSliceDepth(family, effectiveSize);
  const clampedDepth = Math.max(1, Math.min(maxDepth, depth));
  const effectiveTurns: 1 | -1 | 2 =
    !def.supportsDouble && turns === 2 ? -1 : turns;

  const prefix = clampedDepth > 1 ? String(clampedDepth) : '';
  const suffix = effectiveTurns === -1 ? "'" : effectiveTurns === 2 ? '2' : '';
  const notation = `${prefix}${def.code}${suffix}`;

  return {
    notation,
    axis: `${def.axisKey}:${def.code}:${clampedDepth}`,
    normal: def.normal,
    layerIndex: clampedDepth - 1,
    depth: clampedDepth,
    angle: def.stepAngle * effectiveTurns,
    turns: effectiveTurns,
    hand: def.hand,
    isInnerSlice: clampedDepth > 1,
  };
}

export function parseNotation(
  family: PuzzleFamily,
  size: number,
  notation: string
): MoveToken | null {
  const trimmed = notation.trim();
  if (!trimmed) return null;
  const match = /^(\d+)?([A-Za-z]+)('|2)?$/.exec(trimmed);
  if (!match) return null;

  const n = normalizePuzzleSizeForFamily(family, size);
  let depth = match[1] ? parseInt(match[1], 10) : 1;
  let code = match[2].toUpperCase();
  const mod = match[3] ?? '';

  // Support standard WCA middle-slice notation (M follows L, E follows D, S follows F) on odd cubic/axis/mirror grids
  const isOddCubicFamily =
    (family === 'cube' || family === 'mirror' || family === 'axis') &&
    n >= 3 &&
    n % 2 === 1;
  if (isOddCubicFamily && (code === 'M' || code === 'E' || code === 'S')) {
    depth = Math.ceil(n / 2);
    code = code === 'M' ? 'L' : code === 'E' ? 'D' : 'F';
  }
  const turns: 1 | -1 | 2 = mod === "'" ? -1 : mod === '2' ? 2 : 1;

  const axes = getAxesForFamily(family, n);
  const def = axes.find((a) => a.code === code);
  if (!def) return null;

  return buildMoveToken(family, n, def.code, depth, turns);
}

export function parseFormulaString(
  family: PuzzleFamily,
  size: number,
  formula: string
): MoveToken[] {
  const parts = formula
    .replace(/[()[\]]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const tokens: MoveToken[] = [];
  for (const part of parts) {
    const tok = parseNotation(family, size, part);
    if (tok) tokens.push(tok);
  }
  return tokens;
}

export function invertMoveToken(family: PuzzleFamily, size: number, token: MoveToken): MoveToken {
  const match = /^(\d+)?([A-Za-z]+)('|2)?$/.exec(token.notation);
  if (!match) return token;
  const depth = match[1] ? parseInt(match[1], 10) : token.depth;
  const code = match[2];
  const invertedTurns: 1 | -1 | 2 =
    token.turns === 2 ? 2 : token.turns === 1 ? -1 : 1;
  return buildMoveToken(family, size, code, depth, invertedTurns);
}

export function invertMoveSequence(
  family: PuzzleFamily,
  size: number,
  moves: MoveToken[]
): MoveToken[] {
  const out: MoveToken[] = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const token = moves[i];
    if (family === 'megaminx' && token.turns === 2) {
      const match = /^(\d+)?([A-Za-z]+)('|2)?$/.exec(token.notation);
      const depth = match?.[1] ? parseInt(match[1], 10) : token.depth;
      const code = match?.[2] ?? 'U';
      const singleInv = buildMoveToken(family, size, code, depth, -1);
      out.push(singleInv, { ...singleInv });
    } else {
      out.push(invertMoveToken(family, size, token));
    }
  }
  return out;
}

/**
 * Computes the dynamic scramble length based on puzzle family, grid size (2..10), and intensity.
 * Scales smoothly up to 140+ moves for larger grids (e.g., 10x10 Hard = 148 moves).
 */
export function getScrambleLength(
  family: PuzzleFamily,
  size: number,
  intensity: ScrambleIntensity
): number {
  const n = normalizePuzzleSizeForFamily(family, size);
  const familyFactor =
    family === 'megaminx'
      ? 1.25
      : family === 'pyraminx' || family === 'skewb'
      ? 0.85
      : 1.0;

  if (intensity === 'light') {
    return Math.round((4 + (n - 2) * 5.2) * familyFactor);
  }
  if (intensity === 'medium') {
    return Math.round((10 + (n - 2) * 10.5) * familyFactor);
  }
  // Hard: 2x2=16, 3x3=26, 4x4=46, 5x5=66, 6x6=86, 7x7=106, 8x8=126, 9x9=140, 10x10=152+
  const baseHard =
    n === 2
      ? 16
      : n === 3
      ? 26
      : 26 + (n - 3) * 18;
  return Math.max(12, Math.round(baseHard * familyFactor));
}

function getTurnOrderModulus(family: PuzzleFamily, _size: number = 3): number {
  if (family === 'pyraminx' || family === 'skewb') return 3;
  if (family === 'megaminx') return 5;
  return 4;
}

function getAxisSignature(token: MoveToken): { axisKey: string; faceCode: string; depth: number; signedLayer: number } {
  const [axisKey, faceCode, depthStr] = token.axis.split(':');
  const depth = parseInt(depthStr ?? '1', 10);
  // Used to detect same-plane parallel turns on the same axis
  return { axisKey, faceCode, depth, signedLayer: depth };
}

/**
 * Generates a puzzle-aware scramble sequence avoiding immediate redundant/inverse turns
 * and commuting duplicate plane moves, while incorporating inner slice turns (2L, 3R, 2U, etc.)
 * for larger grids.
 */
export function generateScramble(
  family: PuzzleFamily,
  size: number,
  intensity: ScrambleIntensity,
  rng: () => number = Math.random
): MoveToken[] {
  const n = normalizePuzzleSizeForFamily(family, size);
  const targetCount = getScrambleLength(family, n, intensity);
  const axes = getAxesForFamily(family, n);
  const maxDepth = getMaxSliceDepth(family, n);

  const moves: MoveToken[] = [];
  let prevFace = '';
  let prevDepth = -1;
  let prevAxisKey = '';
  let prevPrevFace = '';
  let prevPrevAxisKey = '';

  let safety = 0;
  while (moves.length < targetCount && safety < targetCount * 12) {
    safety++;
    const axisDef = axes[Math.floor(rng() * axes.length)];

    // Choose slice depth: bias outer turns slightly, include inner slices (2R, 3L, 2U) for size >= 4
    let depth = 1;
    if (maxDepth > 1) {
      const innerProb = intensity === 'light' ? 0.35 : intensity === 'medium' ? 0.55 : 0.68;
      if (rng() < innerProb) {
        depth = 1 + Math.floor(rng() * maxDepth);
      }
    }

    // Prevent immediate same face + same depth (eliminates R R, R R', R R2)
    if (axisDef.code === prevFace && depth === prevDepth) {
      continue;
    }

    // Prevent ABA' parallel-axis redundancy (e.g., R then L then R) when depth matches
    if (
      axisDef.axisKey === prevAxisKey &&
      axisDef.axisKey === prevPrevAxisKey &&
      axisDef.code === prevPrevFace
    ) {
      continue;
    }

    // Prevent selecting same face immediately after same face even at different depth too often in 2-move bursts
    if (axisDef.code === prevFace && rng() < 0.7) {
      continue;
    }

    const turnChoices: Array<1 | -1 | 2> = axisDef.supportsDouble ? [1, -1, 2] : [1, -1];
    const turns = turnChoices[Math.floor(rng() * turnChoices.length)];

    const token = buildMoveToken(family, n, axisDef.code, depth, turns);
    moves.push(token);

    prevPrevFace = prevFace;
    prevPrevAxisKey = prevAxisKey;
    prevFace = axisDef.code;
    prevDepth = depth;
    prevAxisKey = axisDef.axisKey;
  }

  return moves;
}

/**
 * Algebraically simplifies a move sequence by canceling inverse adjacent moves (R + R' -> nothing),
 * merging same-slice moves (R + R -> R2, R + R2 -> R'), and collapsing commutative parallel slices.
 */
export function optimizeMoveSequence(
  family: PuzzleFamily,
  size: number,
  rawMoves: MoveToken[]
): MoveToken[] {
  const effectiveSize = normalizePuzzleSizeForFamily(family, size);
  const baseMod = getTurnOrderModulus(family, effectiveSize);
  const getSliceMod = (_depth: number) => baseMod;
  const stack: Array<{ faceCode: string; depth: number; axisKey: string; power: number }> = [];

  const toPower = (turns: 1 | -1 | 2, mod: number): number => {
    if (turns === -1) return mod - 1;
    return turns;
  };

  const fromPower = (power: number, mod: number): 1 | -1 | 2 | null => {
    const p = ((power % mod) + mod) % mod;
    if (p === 0) return null;
    if (p === 1) return 1;
    if (p === mod - 1) return -1;
    if (p === 2 && (mod === 4 || mod === 5)) return 2;
    return 1;
  };

  for (const m of rawMoves) {
    const sig = getAxisSignature(m);
    const sliceMod = getSliceMod(sig.depth);
    const p = toPower(m.turns, sliceMod);

    // Check top of stack or commuting parallel moves on the exact same axisKey
    let merged = false;
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].axisKey !== sig.axisKey) break;
      if (stack[i].faceCode === sig.faceCode && stack[i].depth === sig.depth) {
        const nextPower = (stack[i].power + p) % sliceMod;
        if (nextPower === 0) {
          stack.splice(i, 1);
        } else {
          stack[i].power = nextPower;
        }
        merged = true;
        break;
      }
    }

    if (!merged) {
      stack.push({
        faceCode: sig.faceCode,
        depth: sig.depth,
        axisKey: sig.axisKey,
        power: p,
      });
    }
  }

  const out: MoveToken[] = [];
  for (const item of stack) {
    const sliceMod = getSliceMod(item.depth);
    if (family === 'megaminx' && item.power === 3) {
      out.push(buildMoveToken(family, size, item.faceCode, item.depth, -1));
      out.push(buildMoveToken(family, size, item.faceCode, item.depth, -1));
    } else {
      const t = fromPower(item.power, sliceMod);
      if (t !== null) {
        out.push(buildMoveToken(family, size, item.faceCode, item.depth, t));
      }
    }
  }
  return out;
}

export function getAvailableTurnButtons(family: PuzzleFamily, size: number): string[] {
  const axes = getAxesForFamily(family, size);
  const maxDepth = getMaxSliceDepth(family, size);
  const labels: string[] = [];

  for (const a of axes) {
    labels.push(a.code);
    labels.push(`${a.code}'`);
  }

  if (maxDepth >= 2) {
    const primarySliceFaces = axes.slice(0, Math.min(6, axes.length));
    for (let d = 2; d <= Math.min(5, maxDepth); d++) {
      for (const a of primarySliceFaces) {
        labels.push(`${d}${a.code}`);
      }
    }
  }
  return labels;
}
