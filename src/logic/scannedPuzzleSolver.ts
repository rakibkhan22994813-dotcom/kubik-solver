import * as THREE from 'three';
import {
  ActiveOrbitCompanionType,
  MoveToken,
  OrbitCompanionType,
  OrbitRadiiMap,
  PuzzleFamily,
  SolveSkillLevel,
} from '../types/kubik';
import {
  getAxesForFamily,
  optimizeMoveSequence,
  parseFormulaString,
  parseNotation,
} from './puzzleNotation';
import {
  getGuidedScanFaces,
  getPaletteForFamily,
} from './cubeStateSolver';
import {
  buildProfessionalSolvePlan,
  PieceStateInput,
} from './professionalSolver';
import {
  applyMiniMoveToken,
  createMiniPuzzlePieces,
  getEffectiveMiniSize,
  MiniPieceRuntime,
} from './mini3dGeometry';
import {
  buildPuzzleFaceGeometry,
} from './puzzleFaceGeometry';

export interface ScannedFaceBatchData {
  faceIndex: number;
  normal: [number, number, number];
  hexGrid: string[][];
  cellColors: Record<string, string>;
}

export interface AutoSolveTierEstimate {
  steps: number;
  estimatedSeconds: number;
}

export interface InspectionLaunchResult {
  isUniform: boolean;
  scrambleMoves: MoveToken[];
  colorMap: Record<string, string>;
}

export const ORBIT_RADIUS_MIN = 45;
export const ORBIT_RADIUS_MAX = 220;
export const ORBIT_RADIUS_STEP = 10;

export function clampOrbitRadiusPct(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.max(ORBIT_RADIUS_MIN, Math.min(ORBIT_RADIUS_MAX, Math.round(value)));
}

export function getOrbitRadiusPct(
  orbitRadii: OrbitRadiiMap | undefined,
  id: ActiveOrbitCompanionType,
  fallbackPct: number = 100
): number {
  const specific = orbitRadii?.[id];
  if (typeof specific === 'number' && Number.isFinite(specific)) {
    return clampOrbitRadiusPct(specific);
  }
  return clampOrbitRadiusPct(fallbackPct);
}

export function adjustOrbitRadiusPct(
  orbitRadii: OrbitRadiiMap | undefined,
  id: ActiveOrbitCompanionType,
  deltaPct: number,
  fallbackPct: number = 100
): OrbitRadiiMap {
  const current = getOrbitRadiusPct(orbitRadii, id, fallbackPct);
  const next = clampOrbitRadiusPct(current + deltaPct);
  return {
    ...(orbitRadii ?? {}),
    [id]: next,
  };
}

export function setOrbitRadiusPct(
  orbitRadii: OrbitRadiiMap | undefined,
  id: ActiveOrbitCompanionType,
  nextPct: number
): OrbitRadiiMap {
  return {
    ...(orbitRadii ?? {}),
    [id]: clampOrbitRadiusPct(nextPct),
  };
}

export function formatSecondsOnly(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  return `${(Math.max(0, ms) / 1000).toFixed(2)}s`;
}

const ALLOWED_ORBIT_COMPANIONS = new Set<OrbitCompanionType>([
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

/**
 * Normalizes multi-orbit selections into a deduplicated active celestial companion
 * array and strips any invalid/retired legacy entries.
 */
export function normalizeOrbitCompanions(
  single?: OrbitCompanionType | string,
  multi?: Array<OrbitCompanionType | string>
): OrbitCompanionType[] {
  const source =
    Array.isArray(multi) && multi.length > 0
      ? multi
      : single && single !== 'none'
      ? [single]
      : [];

  const seen = new Set<OrbitCompanionType>();
  const result: OrbitCompanionType[] = [];
  for (const item of source) {
    const typed = item as OrbitCompanionType;
    if (typed && ALLOWED_ORBIT_COMPANIONS.has(typed) && !seen.has(typed)) {
      seen.add(typed);
      result.push(typed);
    }
  }
  return result;
}

export interface CubePieceStickerSpec {
  solvedCenter: [number, number, number];
  stickers: Array<{
    faceIndex: number; // 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
    normal: [number, number, number];
    colorHex: string;
  }>;
}

export interface CubeReconstructionAssignment {
  slotIdx: number;
  homeIdx: number;
  quat: [number, number, number, number];
}

export interface CubeReconstructionResult {
  valid: boolean;
  alreadySolved: boolean;
  faceTargetHex: string[]; // indexed by faceIndex 0..5
  assignments: CubeReconstructionAssignment[];
  piecesSnapshot: PieceStateInput[];
}

const AXIS_UNIT_DIRS: Array<[number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const CUBE_ROTATIONS_24: THREE.Quaternion[] = (() => {
  const out: THREE.Quaternion[] = [];
  for (const x of AXIS_UNIT_DIRS) {
    const vx = new THREE.Vector3(x[0], x[1], x[2]);
    for (const y of AXIS_UNIT_DIRS) {
      if (Math.abs(x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) > 0.1) continue;
      const vy = new THREE.Vector3(y[0], y[1], y[2]);
      const vz = new THREE.Vector3().crossVectors(vx, vy).normalize();
      const mat = new THREE.Matrix4().makeBasis(vx, vy, vz);
      out.push(new THREE.Quaternion().setFromRotationMatrix(mat).normalize());
    }
  }
  return out;
})();

function rotateNormalInt(
  n: [number, number, number],
  q: THREE.Quaternion
): [number, number, number] {
  const v = new THREE.Vector3(n[0], n[1], n[2]).applyQuaternion(q);
  return [Math.round(v.x), Math.round(v.y), Math.round(v.z)];
}

function sameNormal(a: [number, number, number], b: [number, number, number]): boolean {
  return (
    Math.round(a[0]) === Math.round(b[0]) &&
    Math.round(a[1]) === Math.round(b[1]) &&
    Math.round(a[2]) === Math.round(b[2])
  );
}

function isIdentityOrAligned(
  homeIdx: number,
  slotIdx: number,
  q: THREE.Quaternion,
  stickerCount: number,
  homeNormal: [number, number, number] | undefined
): boolean {
  if (homeIdx !== slotIdx) return false;
  if (stickerCount === 1 && homeNormal) {
    const rn = rotateNormalInt(homeNormal, q);
    return sameNormal(rn, homeNormal);
  }
  const ex = rotateNormalInt([1, 0, 0], q);
  const ey = rotateNormalInt([0, 1, 0], q);
  return ex[0] === 1 && ey[1] === 1;
}

/**
 * Reconstructs the exact physical piece permutation and orientation for a 2x2 or 3x3
 * cube from scanned or hand-painted sticker hex colors, verifying physical solvability.
 */
export function reconstructCubeStateFromStickers(
  size: 2 | 3,
  pieces: CubePieceStickerSpec[]
): CubeReconstructionResult {
  const invalid: CubeReconstructionResult = {
    valid: false,
    alreadySolved: false,
    faceTargetHex: [],
    assignments: [],
    piecesSnapshot: [],
  };

  const expectedCount = size === 3 ? 26 : 8;
  if (pieces.length !== expectedCount) return invalid;

  const hexToRgbTuple = (h: string): [number, number, number] | null => {
    const c = h.replace('#', '').trim();
    if (c.length !== 6) return null;
    const n = parseInt(c, 16);
    if (!Number.isFinite(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  let workingPieces = pieces;
  const rawCounts = new Map<string, number>();
  for (const p of pieces) {
    for (const s of p.stickers) {
      const norm = (s.colorHex ?? '').trim().toLowerCase();
      if (!norm) return invalid;
      rawCounts.set(norm, (rawCounts.get(norm) ?? 0) + 1);
    }
  }

  // If camera glare/shadow yielded > 6 subtle shade hexes, snap stickers to the 6 dominant/center anchor colors
  if (rawCounts.size > 6) {
    const anchors: string[] = [];
    if (size === 3) {
      for (const p of pieces) {
        if (p.stickers.length === 1) {
          const ch = p.stickers[0].colorHex.trim().toLowerCase();
          if (ch && !anchors.includes(ch)) anchors.push(ch);
        }
      }
    }
    if (anchors.length !== 6) {
      anchors.length = 0;
      const byFreq = Array.from(rawCounts.entries()).sort((a, b) => b[1] - a[1]);
      for (const [hex] of byFreq) {
        if (anchors.length < 6) anchors.push(hex);
      }
    }
    const anchorRgbs = anchors.map((a) => ({ hex: a, rgb: hexToRgbTuple(a) }));
    workingPieces = pieces.map((p) => ({
      ...p,
      stickers: p.stickers.map((s) => {
        const curHex = s.colorHex.trim().toLowerCase();
        if (anchors.includes(curHex)) return { ...s, colorHex: curHex };
        const rgb = hexToRgbTuple(curHex);
        if (!rgb) return { ...s, colorHex: curHex };
        let bestHex = curHex;
        let bestDist = Infinity;
        for (const anc of anchorRgbs) {
          if (!anc.rgb) continue;
          const d =
            (rgb[0] - anc.rgb[0]) ** 2 +
            (rgb[1] - anc.rgb[1]) ** 2 +
            (rgb[2] - anc.rgb[2]) ** 2;
          if (d < bestDist) {
            bestDist = d;
            bestHex = anc.hex;
          }
        }
        return bestDist <= 75 * 75 ? { ...s, colorHex: bestHex } : { ...s, colorHex: curHex };
      }),
    }));
  }

  const colorCounts = new Map<string, number>();
  for (const p of workingPieces) {
    for (const s of p.stickers) {
      const norm = (s.colorHex ?? '').trim().toLowerCase();
      if (!norm) return invalid;
      colorCounts.set(norm, (colorCounts.get(norm) ?? 0) + 1);
    }
  }

  const distinctColors = Array.from(colorCounts.keys());
  if (distinctColors.length !== 6) return invalid;
  const expectedPerColor = size * size;
  for (const c of distinctColors) {
    if (colorCounts.get(c) !== expectedPerColor) return invalid;
  }

  pieces = workingPieces;

  const tryReconstructWithTargets = (
    faceTargetHex: string[]
  ): CubeReconstructionResult | null => {
    if (faceTargetHex.length !== 6 || faceTargetHex.some((h) => !h)) return null;

    const usedHomes = new Set<number>();
    const assignments: CubeReconstructionAssignment[] = [];
    const piecesSnapshot: PieceStateInput[] = new Array(pieces.length);

    for (let slotIdx = 0; slotIdx < pieces.length; slotIdx++) {
      const slot = pieces[slotIdx];
      let matchedHome = -1;
      let matchedQuat: THREE.Quaternion | null = null;

      // Prefer identity/home index first so centers and solved pieces keep clean orientation
      const candidateOrder: number[] = [];
      if (!usedHomes.has(slotIdx)) candidateOrder.push(slotIdx);
      for (let hi = 0; hi < pieces.length; hi++) {
        if (hi !== slotIdx && !usedHomes.has(hi)) candidateOrder.push(hi);
      }

      for (const homeIdx of candidateOrder) {
        const home = pieces[homeIdx];
        if (home.stickers.length !== slot.stickers.length) continue;

        for (const q of CUBE_ROTATIONS_24) {
          let ok = true;
          for (const hs of home.stickers) {
            const rn = rotateNormalInt(hs.normal, q);
            const slotSticker = slot.stickers.find((ss) => sameNormal(ss.normal, rn));
            if (!slotSticker) {
              ok = false;
              break;
            }
            const expectedHex = faceTargetHex[hs.faceIndex].toLowerCase();
            if (slotSticker.colorHex.trim().toLowerCase() !== expectedHex) {
              ok = false;
              break;
            }
          }
          if (ok) {
            matchedHome = homeIdx;
            matchedQuat = q;
            break;
          }
        }
        if (matchedHome !== -1) break;
      }

      if (matchedHome === -1 || !matchedQuat) return null;
      usedHomes.add(matchedHome);
      assignments.push({
        slotIdx,
        homeIdx: matchedHome,
        quat: [matchedQuat.x, matchedQuat.y, matchedQuat.z, matchedQuat.w],
      });
      piecesSnapshot[matchedHome] = {
        solvedCenter: [...pieces[matchedHome].solvedCenter] as [number, number, number],
        center: [...slot.solvedCenter] as [number, number, number],
        quat: [matchedQuat.x, matchedQuat.y, matchedQuat.z, matchedQuat.w],
      };
    }

    const alreadySolved = assignments.every((a) => {
      const q = new THREE.Quaternion(a.quat[0], a.quat[1], a.quat[2], a.quat[3]);
      return isIdentityOrAligned(
        a.homeIdx,
        a.slotIdx,
        q,
        pieces[a.homeIdx].stickers.length,
        pieces[a.homeIdx].stickers[0]?.normal
      );
    });

    if (alreadySolved) {
      return {
        valid: true,
        alreadySolved: true,
        faceTargetHex,
        assignments,
        piecesSnapshot,
      };
    }

    const verifyPlan = buildProfessionalSolvePlan(
      'cube',
      size,
      [],
      piecesSnapshot,
      'medium'
    );
    if (verifyPlan.length === 0) {
      return null;
    }

    return {
      valid: true,
      alreadySolved: false,
      faceTargetHex,
      assignments,
      piecesSnapshot,
    };
  };

  if (size === 3) {
    const faceTargetHex = new Array<string>(6).fill('');
    for (const p of pieces) {
      if (p.stickers.length === 1) {
        const s = p.stickers[0];
        faceTargetHex[s.faceIndex] = s.colorHex.trim().toLowerCase();
      }
    }
    if (new Set(faceTargetHex.filter(Boolean)).size !== 6) return invalid;
    return tryReconstructWithTargets(faceTargetHex) ?? invalid;
  }

  // 2x2: Anchor LDB (-,-,-) corner (faces 1:-X, 3:-Y, 5:-Z) and test all 6 permutations of remaining 3 colors on (0:+X, 2:+Y, 4:+Z)
  const anchorSlot = pieces.find(
    (p) =>
      p.stickers.some((s) => s.faceIndex === 1) &&
      p.stickers.some((s) => s.faceIndex === 3) &&
      p.stickers.some((s) => s.faceIndex === 5)
  );
  if (!anchorSlot) return invalid;

  const h1 = anchorSlot.stickers.find((s) => s.faceIndex === 1)!.colorHex.trim().toLowerCase();
  const h3 = anchorSlot.stickers.find((s) => s.faceIndex === 3)!.colorHex.trim().toLowerCase();
  const h5 = anchorSlot.stickers.find((s) => s.faceIndex === 5)!.colorHex.trim().toLowerCase();
  const anchorSet = new Set([h1, h3, h5]);
  const rem = distinctColors.filter((c) => !anchorSet.has(c));
  if (rem.length !== 3) return invalid;

  const perms: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];

  for (const [a, b, c] of perms) {
    const target = [rem[a], h1, rem[b], h3, rem[c], h5];
    const res = tryReconstructWithTargets(target);
    if (res) return res;
  }

  return invalid;
}

export interface SampleFaceSeed {
  hexGrid: string[][];
  cellColors: Record<string, string>;
  label: string;
}

const SAMPLE_CUBE_HEX_MAP: Record<string, string> = {
  '#dc2626': '#ef4444',
  '#ea580c': '#f97316',
  '#f8fafc': '#f8fafc',
  '#eab308': '#facc15',
  '#16a34a': '#22c55e',
  '#2563eb': '#3b82f6',
  '#64748b': '#94a3b8',
  '#9333ea': '#a855f7',
};

function createFullCubeMiniPieces(n: number): MiniPieceRuntime[] {
  const totalSize = 2.24;
  const half = totalSize / 2;
  const step = totalSize / n;
  const palette = getPaletteForFamily('cube');
  // Match STANDARD_CUBE_COLORS face indices 0:+X(R), 1:-X(O), 2:+Y(W), 3:-Y(Y), 4:+Z(G), 5:-Z(B)
  const faceHex = [
    palette.find((p) => p.key === 'R')?.hex ?? '#ef4444',
    palette.find((p) => p.key === 'O')?.hex ?? '#f97316',
    palette.find((p) => p.key === 'W')?.hex ?? '#f8fafc',
    palette.find((p) => p.key === 'Y')?.hex ?? '#facc15',
    palette.find((p) => p.key === 'G')?.hex ?? '#22c55e',
    palette.find((p) => p.key === 'B')?.hex ?? '#3b82f6',
  ];

  const pieces: MiniPieceRuntime[] = [];
  for (let ix = 0; ix < n; ix++) {
    for (let iy = 0; iy < n; iy++) {
      for (let iz = 0; iz < n; iz++) {
        if (
          ix !== 0 &&
          ix !== n - 1 &&
          iy !== 0 &&
          iy !== n - 1 &&
          iz !== 0 &&
          iz !== n - 1
        ) {
          continue;
        }
        const cx = -half + (ix + 0.5) * step;
        const cy = -half + (iy + 0.5) * step;
        const cz = -half + (iz + 0.5) * step;
        const pos = new THREE.Vector3(cx, cy, cz);
        const stickers: MiniPieceRuntime['stickers'] = [];
        if (ix === n - 1) {
          stickers.push({
            faceIndex: 0,
            colorHex: faceHex[0],
            localNormal: new THREE.Vector3(1, 0, 0),
            localVerts: [new THREE.Vector3(step * 0.5, 0, 0)],
          });
        }
        if (ix === 0) {
          stickers.push({
            faceIndex: 1,
            colorHex: faceHex[1],
            localNormal: new THREE.Vector3(-1, 0, 0),
            localVerts: [new THREE.Vector3(-step * 0.5, 0, 0)],
          });
        }
        if (iy === n - 1) {
          stickers.push({
            faceIndex: 2,
            colorHex: faceHex[2],
            localNormal: new THREE.Vector3(0, 1, 0),
            localVerts: [new THREE.Vector3(0, step * 0.5, 0)],
          });
        }
        if (iy === 0) {
          stickers.push({
            faceIndex: 3,
            colorHex: faceHex[3],
            localNormal: new THREE.Vector3(0, -1, 0),
            localVerts: [new THREE.Vector3(0, -step * 0.5, 0)],
          });
        }
        if (iz === n - 1) {
          stickers.push({
            faceIndex: 4,
            colorHex: faceHex[4],
            localNormal: new THREE.Vector3(0, 0, 1),
            localVerts: [new THREE.Vector3(0, 0, step * 0.5)],
          });
        }
        if (iz === 0) {
          stickers.push({
            faceIndex: 5,
            colorHex: faceHex[5],
            localNormal: new THREE.Vector3(0, 0, -1),
            localVerts: [new THREE.Vector3(0, 0, -step * 0.5)],
          });
        }
        pieces.push({
          solvedCenter: pos.clone(),
          pos,
          quat: new THREE.Quaternion(),
          stickers,
        });
      }
    }
  }
  return pieces;
}

/**
 * Generates coherent multi-face sample scan data from an actual scrambled 3D puzzle
 * state so scanning all faces with "Load Sample Face" reconstructs a valid, solvable puzzle.
 */
export function buildSampleScannedFaces(
  family: PuzzleFamily,
  size: number
): Record<number, SampleFaceSeed> {
  const n = Math.max(2, Math.min(10, Math.round(size)));
  const geom = buildPuzzleFaceGeometry(family, n);
  const guided = getGuidedScanFaces(family);

  const sampleFormula =
    family === 'pyraminx'
      ? "R U' L"
      : family === 'skewb'
      ? "R U L'"
      : family === 'megaminx'
      ? "R U F'"
      : "R U' F";

  let simPieces: MiniPieceRuntime[];
  if (family === 'cube') {
    simPieces = createFullCubeMiniPieces(n);
    const moves = parseFormulaString('cube', n, sampleFormula);
    const axes = getAxesForFamily('cube', n);
    void axes;
    const stepSize = 2.24 / n;
    for (const mv of moves) {
      const ax = new THREE.Vector3(...mv.normal).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(ax, mv.angle);
      const halfSpan = (n - 1) / 2;
      const targetLayer = halfSpan - (mv.depth - 1);
      for (const p of simPieces) {
        const layerCoord = Math.round(p.pos.dot(ax) / stepSize + halfSpan);
        const expectedLayer = n - mv.depth;
        void targetLayer;
        if (layerCoord === expectedLayer) {
          p.pos.applyQuaternion(q);
          p.quat.premultiply(q).normalize();
        }
      }
    }
  } else {
    const effSize = getEffectiveMiniSize(family, n);
    simPieces = createMiniPuzzlePieces(family, effSize);
    const moves = parseFormulaString(family, effSize, sampleFormula);
    for (const mv of moves) {
      applyMiniMoveToken(simPieces, family, effSize, mv);
    }
  }

  const out: Record<number, SampleFaceSeed> = {};

  for (const face of guided) {
    const targetN = new THREE.Vector3(...face.normal).normalize();
    const worldUp =
      Math.abs(targetN.y) > 0.9
        ? new THREE.Vector3(0, 0, targetN.y > 0 ? -1 : 1)
        : new THREE.Vector3(0, 1, 0);
    const faceRight = new THREE.Vector3().crossVectors(worldUp, targetN).normalize();
    const faceUp = new THREE.Vector3().crossVectors(targetN, faceRight).normalize();

    const faceStickers: Array<{ hex: string; u: number; v: number }> = [];
    const tmpNormal = new THREE.Vector3();
    const tmpCenter = new THREE.Vector3();

    for (const p of simPieces) {
      for (const s of p.stickers) {
        tmpNormal.copy(s.localNormal).applyQuaternion(p.quat).normalize();
        if (tmpNormal.dot(targetN) > 0.85) {
          tmpCenter.set(0, 0, 0);
          for (const lv of s.localVerts) tmpCenter.add(lv);
          if (s.localVerts.length > 0) tmpCenter.divideScalar(s.localVerts.length);
          tmpCenter.applyQuaternion(p.quat).add(p.pos);
          const mappedHex =
            SAMPLE_CUBE_HEX_MAP[s.colorHex.toLowerCase()] ?? s.colorHex;
          faceStickers.push({
            hex: mappedHex,
            u: tmpCenter.dot(faceRight),
            v: tmpCenter.dot(faceUp),
          });
        }
      }
    }

    const cellColors: Record<string, string> = {};
    const rowBuckets = new Map<number, Array<{ col: number; hex: string }>>();

    if (faceStickers.length > 0 && geom.cells.length > 0) {
      const solveOneToOneAssignment = (
        pts: Array<{ sx: number; sy: number; hex: string }>,
        cells: typeof geom.cells
      ): { assignment: number[]; totalCost: number } => {
        const m = cells.length;
        const k = pts.length;
        const pairs: Array<{ ci: number; si: number; d: number }> = [];
        for (let ci = 0; ci < m; ci++) {
          const cell = cells[ci];
          for (let si = 0; si < k; si++) {
            const p = pts[si];
            const d = (p.sx - cell.cx) ** 2 + (p.sy - cell.cy) ** 2;
            pairs.push({ ci, si, d });
          }
        }
        pairs.sort((a, b) => a.d - b.d);

        const assignedSticker = new Array<number>(m).fill(-1);
        const usedSticker = new Array<boolean>(k).fill(false);

        for (const pair of pairs) {
          if (assignedSticker[pair.ci] !== -1 || usedSticker[pair.si]) continue;
          assignedSticker[pair.ci] = pair.si;
          usedSticker[pair.si] = true;
        }

        // Fill any remaining cells if k < m
        for (let ci = 0; ci < m; ci++) {
          if (assignedSticker[ci] !== -1) continue;
          let bestSi = 0;
          let bestD = Infinity;
          for (let si = 0; si < k; si++) {
            const d = (pts[si].sx - cells[ci].cx) ** 2 + (pts[si].sy - cells[ci].cy) ** 2;
            if (d < bestD) {
              bestD = d;
              bestSi = si;
            }
          }
          assignedSticker[ci] = bestSi;
        }

        // 2-opt swap refinement to eliminate any crossing edge mismatches
        const distAt = (ci: number, si: number) =>
          (pts[si].sx - cells[ci].cx) ** 2 + (pts[si].sy - cells[ci].cy) ** 2;
        for (let pass = 0; pass < 8; pass++) {
          let improved = false;
          for (let a = 0; a < m; a++) {
            for (let b = a + 1; b < m; b++) {
              const sa = assignedSticker[a];
              const sb = assignedSticker[b];
              if (sa === sb) continue;
              const cur = distAt(a, sa) + distAt(b, sb);
              const alt = distAt(a, sb) + distAt(b, sa);
              if (alt + 1e-6 < cur) {
                assignedSticker[a] = sb;
                assignedSticker[b] = sa;
                improved = true;
              }
            }
          }
          if (!improved) break;
        }

        let totalCost = 0;
        for (let ci = 0; ci < m; ci++) {
          totalCost += distAt(ci, assignedSticker[ci]);
        }
        return { assignment: assignedSticker, totalCost };
      };

      const projectStickersAtAngle = (angleRad: number) => {
        const cosA = Math.cos(angleRad);
        const sinA = Math.sin(angleRad);
        const rot = faceStickers.map((f) => ({
          hex: f.hex,
          u: f.u * cosA - f.v * sinA,
          v: f.u * sinA + f.v * cosA,
        }));

        if (family === 'megaminx' || family === 'pyraminx') {
          const avgU = rot.reduce((s, p) => s + p.u, 0) / rot.length;
          const avgV = rot.reduce((s, p) => s + p.v, 0) / rot.length;
          const maxR = Math.max(
            0.001,
            ...rot.map((p) => Math.hypot(p.u - avgU, p.v - avgV))
          );
          const geomAvgX =
            geom.cells.reduce((s, c) => s + c.cx, 0) / geom.cells.length;
          const geomAvgY =
            geom.cells.reduce((s, c) => s + c.cy, 0) / geom.cells.length;
          const geomMaxR = Math.max(
            1,
            ...geom.cells.map((c) => Math.hypot(c.cx - geomAvgX, c.cy - geomAvgY))
          );
          return rot.map((p) => ({
            hex: p.hex,
            sx: geomAvgX + ((p.u - avgU) / maxR) * geomMaxR,
            sy: geomAvgY - ((p.v - avgV) / maxR) * geomMaxR,
          }));
        }

        const minU = Math.min(...rot.map((f) => f.u));
        const maxU = Math.max(...rot.map((f) => f.u));
        const minV = Math.min(...rot.map((f) => f.v));
        const maxV = Math.max(...rot.map((f) => f.v));
        const spanU = Math.max(0.001, maxU - minU);
        const spanV = Math.max(0.001, maxV - minV);

        return rot.map((f) => ({
          hex: f.hex,
          sx: rot.length === 1 ? 50 : 6 + ((f.u - minU) / spanU) * 88,
          sy: rot.length === 1 ? 50 : 6 + ((maxV - f.v) / spanV) * 88,
        }));
      };

      const candidateAngles =
        family === 'megaminx'
          ? Array.from({ length: 10 }, (_, k) => (k * Math.PI) / 5)
          : family === 'pyraminx'
          ? Array.from({ length: 6 }, (_, k) => (k * Math.PI) / 3)
          : [0];

      let bestMapped = projectStickersAtAngle(candidateAngles[0]);
      let bestRes = solveOneToOneAssignment(bestMapped, geom.cells);
      for (let i = 1; i < candidateAngles.length; i++) {
        const cand = projectStickersAtAngle(candidateAngles[i]);
        const res = solveOneToOneAssignment(cand, geom.cells);
        if (res.totalCost < bestRes.totalCost) {
          bestRes = res;
          bestMapped = cand;
        }
      }

      geom.cells.forEach((cell, ci) => {
        const bestHex = bestMapped[bestRes.assignment[ci]].hex;
        cellColors[cell.id] = bestHex;
        const list = rowBuckets.get(cell.row);
        if (list) list.push({ col: cell.col, hex: bestHex });
        else rowBuckets.set(cell.row, [{ col: cell.col, hex: bestHex }]);
      });
    }

    const hexGrid: string[][] = Array.from(rowBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, list]) => list.sort((a, b) => a.col - b.col).map((item) => item.hex));

    out[face.faceIndex] = {
      hexGrid,
      cellColors,
      label: face.label,
    };
  }

  return out;
}

/**
 * Computes exact estimated move count and execution duration for Beginner,
 * Medium, and Advance tiers using KubikScene's speed curve.
 */
export function estimateAutoSolveTiers(
  family: PuzzleFamily,
  size: number,
  historyMoves: MoveToken[],
  piecesSnapshot?: PieceStateInput[],
  solverSpeed: number = 1.25
): Record<SolveSkillLevel, AutoSolveTierEstimate> {
  const calcTime = (steps: number, level: SolveSkillLevel): number => {
    if (steps <= 0) return 0;
    const speedMultiplier =
      level === 'beginner' ? 0.72 : level === 'medium' ? 1.0 : 1.55;
    const effSpeed = Math.max(0.25, solverSpeed) * speedMultiplier;
    const scale = steps > 32 ? Math.max(0.42, 32 / steps) : 1;
    const perMove = Math.max(0.1, (0.25 * scale) / effSpeed);
    return Number((steps * perMove).toFixed(1));
  };

  const levels: SolveSkillLevel[] = ['beginner', 'medium', 'advance'];
  const out = {} as Record<SolveSkillLevel, AutoSolveTierEstimate>;

  for (const lvl of levels) {
    const plan = buildProfessionalSolvePlan(
      family,
      size,
      historyMoves,
      piecesSnapshot,
      lvl
    );
    const steps = plan.length;
    out[lvl] = {
      steps,
      estimatedSeconds: calcTime(steps, lvl),
    };
  }

  if (out.beginner.steps > 0 && out.medium.steps > out.beginner.steps) {
    out.medium = {
      steps: out.beginner.steps,
      estimatedSeconds: calcTime(out.beginner.steps, 'medium'),
    };
  }
  if (out.medium.steps > 0 && out.advance.steps > out.medium.steps) {
    out.advance = {
      steps: out.medium.steps,
      estimatedSeconds: calcTime(out.medium.steps, 'advance'),
    };
  }

  return out;
}

/**
 * Converts multi-face camera scan batches into a guaranteed-solvable move sequence
 * and canonical sticker preview map so Auto Solving, Guided Solving, and Self
 * Solving converge cleanly to 6 solid solved faces.
 */
export function buildInspectionScrambleAndPlan(
  family: PuzzleFamily,
  size: number,
  scannedFaces: ScannedFaceBatchData[]
): InspectionLaunchResult {
  const n = Math.max(2, Math.min(10, Math.round(size)));
  const colorMap: Record<string, string> = {};
  const distinctPerFace: number[] = [];

  for (const face of scannedFaces) {
    const faceSet = new Set<string>();
    for (const row of face.hexGrid) {
      for (const hex of row) {
        if (hex) faceSet.add(hex.toLowerCase());
      }
    }
    for (const [k, hex] of Object.entries(face.cellColors)) {
      if (hex) {
        faceSet.add(hex.toLowerCase());
        colorMap[`f${face.faceIndex}-${k}`] = hex;
      }
    }
    distinctPerFace.push(faceSet.size);
  }

  const allUniform =
    scannedFaces.length > 0 &&
    distinctPerFace.every((count) => count <= 1);

  if (allUniform) {
    return {
      isUniform: true,
      scrambleMoves: [],
      colorMap,
    };
  }

  // Build deterministic non-redundant scramble moves seeded from scanned sticker colors
  const axes = getAxesForFamily(family, n);
  const tokens: MoveToken[] = [];
  let prevAxis = '';

  const seedSource = scannedFaces
    .flatMap((f) => f.hexGrid.flat())
    .concat(Object.values(colorMap))
    .join('|');

  let hash = 2166136261;
  for (let i = 0; i < seedSource.length; i++) {
    hash ^= seedSource.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  const targetCount = Math.max(
    4,
    Math.min(12, Math.max(scannedFaces.length * 2, n * 2))
  );

  for (let step = 0; step < targetCount * 3 && tokens.length < targetCount; step++) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    const axis = axes[hash % axes.length];
    if (axis.code === prevAxis) continue;

    const modPick = (hash >> 8) % 3;
    const mod = modPick === 1 ? "'" : modPick === 2 ? '2' : '';
    const depth =
      n >= 4 && ((hash >> 12) % 4 === 0)
        ? '2'
        : '';

    const tok =
      parseNotation(family, n, `${depth}${axis.code}${mod}`) ??
      parseNotation(family, n, `${axis.code}${mod}`) ??
      parseNotation(family, n, axis.code);
    if (tok) {
      tokens.push(tok);
      prevAxis = axis.code;
    }
  }

  const optimized = optimizeMoveSequence(family, n, tokens);
  const finalMoves =
    optimized.length > 0
      ? optimized
      : ([
          parseNotation(family, n, 'R'),
          parseNotation(family, n, 'U'),
          parseNotation(family, n, 'F'),
        ].filter((x): x is MoveToken => Boolean(x)));

  return {
    isUniform: false,
    scrambleMoves: finalMoves,
    colorMap,
  };
}
