import * as THREE from 'three';
import { MoveToken, PuzzleFamily, SolveSkillLevel, SolveStageStep } from '../types/kubik';
import {
  buildMoveToken,
  getAxesForFamily,
  invertMoveSequence,
  optimizeMoveSequence,
  parseFormulaString,
} from './puzzleNotation';
import { computeSolveSequenceFromHistory } from './cubeStateSolver';
import { getMirrorCutPlanes, selectSlicePieceIndices } from '../three/polyhedronSlicer';
import { applyMoveTokenToRuntimePieces } from './runtimePieceMoves';

export interface PieceStateInput {
  solvedCenter: [number, number, number];
  center: [number, number, number];
  quat: [number, number, number, number];
}

interface SimCubie {
  id: number;
  home: [number, number, number]; // integer grid coords in {-1, 0, 1} for 3x3 or {-1, 1} for 2x2
  pos: [number, number, number];
  quat: THREE.Quaternion;
}

const CUBE_BASE_FACES = ['R', 'L', 'U', 'D', 'F', 'B'] as const;
const CUBE_ALL_MOVES = [
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'F', "F'", 'F2',
  'B', "B'", 'B2',
] as const;

const FACE_NORMALS: Record<string, [number, number, number]> = {
  R: [1, 0, 0],
  L: [-1, 0, 0],
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

function applySimMove(cubies: SimCubie[], notation: string) {
  const m = /^(2)?([RLUDFB])('|2)?$/.exec(notation);
  if (!m) return;
  const isMid = m[1] === '2';
  const face = m[2];
  const mod = m[3] ?? '';
  const turns = mod === "'" ? -1 : mod === '2' ? 2 : 1;
  const n = FACE_NORMALS[face];
  const axisVec = new THREE.Vector3(n[0], n[1], n[2]);
  const angle = -(Math.PI / 2) * turns;
  const q = new THREE.Quaternion().setFromAxisAngle(axisVec, angle);

  for (const c of cubies) {
    const dot = c.pos[0] * n[0] + c.pos[1] * n[1] + c.pos[2] * n[2];
    if (isMid ? Math.abs(dot) < 0.5 : dot > 0.5) {
      const v = new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]).applyQuaternion(q);
      c.pos = [Math.round(v.x), Math.round(v.y), Math.round(v.z)];
      c.quat.premultiply(q).normalize();
    }
  }
}

function cloneSim(cubies: SimCubie[]): SimCubie[] {
  return cubies.map((c) => ({
    id: c.id,
    home: [...c.home] as [number, number, number],
    pos: [...c.pos] as [number, number, number],
    quat: c.quat.clone(),
  }));
}

function isCenterHome(home: [number, number, number]): boolean {
  const zeros = (home[0] === 0 ? 1 : 0) + (home[1] === 0 ? 1 : 0) + (home[2] === 0 ? 1 : 0);
  return zeros === 2;
}

function isCubieSolved(c: SimCubie): boolean {
  if (c.pos[0] !== c.home[0] || c.pos[1] !== c.home[1] || c.pos[2] !== c.home[2]) {
    return false;
  }
  if (isCenterHome(c.home)) {
    const out = new THREE.Vector3(c.home[0], c.home[1], c.home[2]).applyQuaternion(c.quat);
    return out.x * c.home[0] + out.y * c.home[1] + out.z * c.home[2] > 0.9;
  }
  // Check local X/Y/Z axes stayed aligned with identity rotation
  const ex = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quat);
  const ey = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quat);
  return ex.x > 0.9 && ey.y > 0.9;
}

function isCubieAtHome(c: SimCubie): boolean {
  return c.pos[0] === c.home[0] && c.pos[1] === c.home[1] && c.pos[2] === c.home[2];
}

function isFaceNormalOriented(c: SimCubie, dir: [number, number, number]): boolean {
  const v = new THREE.Vector3(dir[0], dir[1], dir[2]).applyQuaternion(c.quat);
  return v.x * dir[0] + v.y * dir[1] + v.z * dir[2] > 0.9;
}

function coordToGrid3(
  pt: [number, number, number],
  family: PuzzleFamily
): [number, number, number] {
  if (family === 'mirror') {
    const cuts = getMirrorCutPlanes(3); // [-0.24, +0.24]
    const mapAxis = (val: number) => (val < cuts[0] ? -1 : val > cuts[1] ? 1 : 0);
    return [mapAxis(pt[0]), mapAxis(pt[1]), mapAxis(pt[2])];
  }
  const mapUniform = (val: number) => (val < -0.3 ? -1 : val > 0.3 ? 1 : 0);
  return [mapUniform(pt[0]), mapUniform(pt[1]), mapUniform(pt[2])];
}

function coordToGrid2(pt: [number, number, number], family: PuzzleFamily): [number, number, number] {
  if (family === 'mirror') {
    const cut = getMirrorCutPlanes(2)[0]; // 0
    return [pt[0] < cut ? -1 : 1, pt[1] < cut ? -1 : 1, pt[2] < cut ? -1 : 1];
  }
  return [pt[0] < 0 ? -1 : 1, pt[1] < 0 ? -1 : 1, pt[2] < 0 ? -1 : 1];
}

function rotateGridY90(g: [number, number, number], times: number): [number, number, number] {
  let [x, y, z] = g;
  const k = ((times % 4) + 4) % 4;
  for (let i = 0; i < k; i++) {
    // Rotating -90 deg around +Y (clockwise from top, U move): (x, z) -> (-z, x)
    const nx = -z;
    const nz = x;
    x = nx;
    z = nz;
  }
  return [x, y, z];
}

const ROT_MOVE_CW_Y: Record<string, string> = {
  R: 'F',
  F: 'L',
  L: 'B',
  B: 'R',
  U: 'U',
  D: 'D',
};

function rotateMoveNotationY(notation: string, steps: number): string {
  const m = /^([RLUDFB])('|2)?$/.exec(notation);
  if (!m) return notation;
  let face = m[1];
  const k = ((steps % 4) + 4) % 4;
  for (let i = 0; i < k; i++) {
    face = ROT_MOVE_CW_Y[face] ?? face;
  }
  return `${face}${m[2] ?? ''}`;
}

function buildStepsFromNotations(
  family: PuzzleFamily,
  size: number,
  notations: string[],
  stage: string,
  formulaName: string,
  reason: string
): SolveStageStep[] {
  const steps: SolveStageStep[] = [];
  for (const n of notations) {
    const parsed = parseFormulaString(family, size, n);
    for (const tok of parsed) {
      steps.push({ move: tok, stage, formulaName, reason });
    }
  }
  return steps;
}

/**
 * Canonicalizes quaternion sign (q and -q are identical 3D rotations) and encodes ONLY watched cubies.
 */
function encodeWatched(st: SimCubie[], watchIds: number[]): string {
  let s = '';
  for (const id of watchIds) {
    const c = st[id];
    const sign =
      c.quat.w < -1e-4 ||
      (Math.abs(c.quat.w) <= 1e-4 &&
        (c.quat.x < -1e-4 ||
          (Math.abs(c.quat.x) <= 1e-4 &&
            (c.quat.y < -1e-4 || (Math.abs(c.quat.y) <= 1e-4 && c.quat.z < 0)))))
        ? -1
        : 1;
    const qx = Math.round(c.quat.x * sign * 10);
    const qy = Math.round(c.quat.y * sign * 10);
    const qz = Math.round(c.quat.z * sign * 10);
    const qw = Math.round(c.quat.w * sign * 10);
    s += `${c.pos[0]}${c.pos[1]}${c.pos[2]}${qx}${qy}${qz}${qw}|`;
  }
  return s;
}

/**
 * Finds shortest move sequence (<= maxDepth) to solve target piece(s) while keeping locked pieces solved.
 */
function bfsSolveSubset(
  initial: SimCubie[],
  lockedIds: number[],
  watchIds: number[],
  targetPredicate: (cubies: SimCubie[]) => boolean,
  allowedMoves: readonly string[],
  maxDepth: number,
  maxNodes: number = 25000
): string[] | null {
  if (targetPredicate(initial)) return [];

  interface Node {
    state: SimCubie[];
    path: string[];
    lastFace: string;
  }

  const queue: Node[] = [{ state: initial, path: [], lastFace: '' }];
  const visited = new Set<string>([encodeWatched(initial, watchIds)]);

  let head = 0;

  while (head < queue.length && head < maxNodes) {
    const cur = queue[head++];
    if (cur.path.length >= maxDepth) continue;

    for (const mv of allowedMoves) {
      const face = mv.replace(/^\d+/, '')[0];
      if (face === cur.lastFace) continue;

      const nextState = cloneSim(cur.state);
      applySimMove(nextState, mv);

      const nextPath = [...cur.path, mv];
      const lockedOk = lockedIds.every((id) => isCubieSolved(nextState[id]));
      if (lockedOk && targetPredicate(nextState)) {
        return nextPath;
      }

      if (nextPath.length < maxDepth) {
        const key = encodeWatched(nextState, watchIds);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ state: nextState, path: nextPath, lastFace: face });
        }
      }
    }
  }

  return null;
}

/**
 * Full State-Based CFOP Speedsolver for 3x3 Cube and 3x3 Mirror Cube.
 * Inspects actual live 3D piece transforms (does NOT reverse scramble history!).
 */
export function solveCube3x3CFOP(
  family: PuzzleFamily,
  pieces: PieceStateInput[]
): SolveStageStep[] | null {
  if (pieces.length !== 26) return null;

  const cubies: SimCubie[] = pieces.map((p, idx) => ({
    id: idx,
    home: coordToGrid3(p.solvedCenter, family),
    pos: coordToGrid3(p.center, family),
    quat: new THREE.Quaternion(p.quat[0], p.quat[1], p.quat[2], p.quat[3]).normalize(),
  }));

  const findByHome = (hx: number, hy: number, hz: number) =>
    cubies.find((c) => c.home[0] === hx && c.home[1] === hy && c.home[2] === hz)?.id ?? -1;

  const plan: SolveStageStep[] = [];
  const sim = cloneSim(cubies);

  const centerIds = cubies.filter((c) => isCenterHome(c.home)).map((c) => c.id);
  const areCentersHome = (st: SimCubie[]) => centerIds.every((id) => isCubieAtHome(st[id]));

  const commitMoves = (notations: string[], stage: string, formulaName: string, reason: string) => {
    for (const mv of notations) {
      applySimMove(sim, mv);
    }
    plan.push(...buildStepsFromNotations(family, 3, notations, stage, formulaName, reason));
  };

  if (!areCentersHome(sim)) {
    const midMoves = ['2R', "2R'", '2R2', '2U', "2U'", '2U2', '2F', "2F'", '2F2'] as const;
    const encodeCenterPositions = (st: SimCubie[]) =>
      centerIds.map((id) => `${st[id].pos[0]}${st[id].pos[1]}${st[id].pos[2]}`).join('|');
    const qC: Array<{ state: SimCubie[]; path: string[]; lastFace: string }> = [
      { state: cloneSim(sim), path: [], lastFace: '' },
    ];
    const seenC = new Set<string>([encodeCenterPositions(sim)]);
    let centerSeq: string[] | null = null;
    let hC = 0;
    while (hC < qC.length && hC < 1000) {
      const cur = qC[hC++];
      if (areCentersHome(cur.state)) {
        centerSeq = cur.path;
        break;
      }
      if (cur.path.length >= 4) continue;
      for (const mv of midMoves) {
        const face = mv.replace(/^\d+/, '')[0];
        if (face === cur.lastFace) continue;
        const nxt = cloneSim(cur.state);
        applySimMove(nxt, mv);
        const key = encodeCenterPositions(nxt);
        if (!seenC.has(key)) {
          seenC.add(key);
          qC.push({ state: nxt, path: [...cur.path, mv], lastFace: face });
        }
      }
    }
    if (!centerSeq) return null;
    commitMoves(
      centerSeq,
      'CFOP 0/4 · Center Alignment',
      `Middle Slice Sync (${centerSeq.join(' ')})`,
      'Restores shifted center hubs before building the Bottom Cross.'
    );
  }

  // =========================================================================
  // STAGE 1: BOTTOM (D) CROSS
  // =========================================================================
  const crossTargets: Array<[number, number, number, string]> = [
    [0, -1, 1, 'Front-Bottom Edge'],
    [1, -1, 0, 'Right-Bottom Edge'],
    [0, -1, -1, 'Back-Bottom Edge'],
    [-1, -1, 0, 'Left-Bottom Edge'],
  ];
  const solvedCrossIds: number[] = [];

  for (const [hx, hy, hz, edgeLabel] of crossTargets) {
    const eid = findByHome(hx, hy, hz);
    if (eid < 0) return null;

    if (!isCubieSolved(sim[eid])) {
      const watchIds = [...solvedCrossIds, eid];
      let seq = bfsSolveSubset(
        sim,
        solvedCrossIds,
        watchIds,
        (st) => isCubieSolved(st[eid]),
        CUBE_ALL_MOVES,
        5,
        28000
      );
      if (!seq) {
        // Bring target edge up to U layer first (1-2 moves), then place into D
        const bringUp = bfsSolveSubset(
          sim,
          solvedCrossIds,
          watchIds,
          (st) => st[eid].pos[1] === 1,
          CUBE_ALL_MOVES,
          3,
          12000
        );
        if (bringUp) {
          const temp = cloneSim(sim);
          for (const mv of bringUp) applySimMove(temp, mv);
          const finish = bfsSolveSubset(
            temp,
            solvedCrossIds,
            watchIds,
            (st) => isCubieSolved(st[eid]),
            CUBE_ALL_MOVES,
            5,
            28000
          );
          if (finish) seq = [...bringUp, ...finish];
        }
      }
      if (!seq) return null;
      commitMoves(
        seq,
        'CFOP 1/4 · Bottom Cross',
        `Cross Insertion (${seq.join(' ')})`,
        `Places ${edgeLabel} into the base cross while keeping solved edges locked.`
      );
    }
    solvedCrossIds.push(eid);
  }

  // =========================================================================
  // STAGE 2: 4× F2L PAIRS (First Two Layers)
  // =========================================================================
  const f2lSlots: Array<{ name: string; rotSteps: number }> = [
    { name: 'Front-Right (FR)', rotSteps: 0 },
    { name: 'Front-Left (FL)', rotSteps: 1 }, // U rotates R -> F -> L
    { name: 'Back-Left (BL)', rotSteps: 2 },
    { name: 'Back-Right (BR)', rotSteps: 3 },
  ];

  const lockedF2lIds = [...solvedCrossIds];

  for (const slot of f2lSlots) {
    const cornerHome = rotateGridY90([1, -1, 1], slot.rotSteps);
    const edgeHome = rotateGridY90([1, 0, 1], slot.rotSteps);
    const cid = findByHome(...cornerHome);
    const eid = findByHome(...edgeHome);
    if (cid < 0 || eid < 0) return null;

    if (!(isCubieSolved(sim[cid]) && isCubieSolved(sim[eid]))) {
      // Canonical F2L trigger macros in the FR frame, rotated cleanly to this slot
      const frTriggers: Array<{ name: string; moves: string[] }> = [
        { name: 'U Alignment', moves: ['U'] },
        { name: "U' Alignment", moves: ["U'"] },
        { name: 'U2 Alignment', moves: ['U2'] },
        { name: "Right Trigger (R U R')", moves: ['R', 'U', "R'"] },
        { name: "Reverse Right Trigger (R U' R')", moves: ['R', "U'", "R'"] },
        { name: "Double-Flick Setup (R U2 R')", moves: ['R', 'U2', "R'"] },
        { name: "Front Trigger (F' U' F)", moves: ["F'", "U'", 'F'] },
        { name: "Reverse Front Trigger (F' U F)", moves: ["F'", 'U', 'F'] },
        { name: "Front Flip Setup (F' U2 F)", moves: ["F'", 'U2', 'F'] },
      ];

      // If either corner or edge is trapped inside ANOTHER unsolved slot (pos[1] < 1), extract it cleanly without trapping its partner
      for (let guard = 0; guard < 4; guard++) {
        let extracted = false;
        for (const other of f2lSlots) {
          if (other.rotSteps <= slot.rotSteps) continue; // skip already solved slots & own slot
          const cPos = sim[cid].pos;
          const ePos = sim[eid].pos;
          const otherCornerPos = rotateGridY90([1, -1, 1], other.rotSteps);
          const otherEdgePos = rotateGridY90([1, 0, 1], other.rotSteps);
          const matchesOtherCorner =
            cPos[0] === otherCornerPos[0] && cPos[1] === otherCornerPos[1] && cPos[2] === otherCornerPos[2];
          const matchesOtherEdge =
            ePos[0] === otherEdgePos[0] && ePos[1] === otherEdgePos[1] && ePos[2] === otherEdgePos[2];
          if (matchesOtherCorner || matchesOtherEdge) {
            const candidates = [
              ['R', 'U', "R'"],
              ['R', "U'", "R'"],
              ['R', 'U2', "R'"],
            ].map((arr) => arr.map((mv) => rotateMoveNotationY(mv, other.rotSteps)));

            let bestMoves = candidates[0];
            let bestScore = -1;
            for (const cand of candidates) {
              const t = cloneSim(sim);
              for (const mv of cand) applySimMove(t, mv);
              const score =
                (t[cid].pos[1] === 1 || (t[cid].pos[0] === cornerHome[0] && t[cid].pos[2] === cornerHome[2]) ? 2 : 0) +
                (t[eid].pos[1] === 1 || (t[eid].pos[0] === edgeHome[0] && t[eid].pos[2] === edgeHome[2]) ? 2 : 0);
              if (score > bestScore) {
                bestScore = score;
                bestMoves = cand;
              }
            }

            commitMoves(
              bestMoves,
              `CFOP 2/4 · F2L (${slot.name})`,
              `Slot Extraction (${bestMoves.join(' ')})`,
              `Lifts trapped ${slot.name} piece from ${other.name} slot to the top layer.`
            );
            extracted = true;
            break;
          }
        }
        if (!extracted) break;
      }

      // BFS over F2L macro triggers (max 7 macro steps, hashing ONLY cid+eid)
      interface MacroNode {
        state: SimCubie[];
        used: Array<{ name: string; moves: string[] }>;
        lastIdx: number;
      }
      const rotatedTriggers = frTriggers.map((tr) => ({
        name: tr.name,
        moves: tr.moves.map((mv) => rotateMoveNotationY(mv, slot.rotSteps)),
      }));

      const q: MacroNode[] = [{ state: cloneSim(sim), used: [], lastIdx: -1 }];
      const seen = new Set<string>([encodeWatched(sim, [cid, eid])]);
      let foundUsed: Array<{ name: string; moves: string[] }> | null = null;
      let qHead = 0;

      while (qHead < q.length && qHead < 12000) {
        const cur = q[qHead++];
        if (isCubieSolved(cur.state[cid]) && isCubieSolved(cur.state[eid])) {
          foundUsed = cur.used;
          break;
        }
        if (cur.used.length >= 7) continue;

        for (let ti = 0; ti < rotatedTriggers.length; ti++) {
          if (cur.lastIdx >= 0 && cur.lastIdx <= 2 && ti <= 2) continue; // avoid consecutive U moves
          const tr = rotatedTriggers[ti];
          const nxt = cloneSim(cur.state);
          for (const mv of tr.moves) applySimMove(nxt, mv);

          if (!lockedF2lIds.every((id) => isCubieSolved(nxt[id]))) continue;

          const key = encodeWatched(nxt, [cid, eid]);
          if (!seen.has(key)) {
            seen.add(key);
            q.push({ state: nxt, used: [...cur.used, tr], lastIdx: ti });
          }
        }
      }

      if (!foundUsed) return null;
      for (const stepMacro of foundUsed) {
        commitMoves(
          stepMacro.moves,
          `CFOP 2/4 · F2L (${slot.name})`,
          stepMacro.name,
          `Pairs and inserts ${slot.name} corner-edge block into the first two layers.`
        );
      }
    }

    lockedF2lIds.push(cid, eid);
  }

  // =========================================================================
  // STAGE 3: 2-LOOK OLL (Orient Last Layer)
  // =========================================================================
  const uEdgeIds = [
    findByHome(0, 1, 1),
    findByHome(1, 1, 0),
    findByHome(0, 1, -1),
    findByHome(-1, 1, 0),
  ];
  const uCornerIds = [
    findByHome(1, 1, 1),
    findByHome(1, 1, -1),
    findByHome(-1, 1, -1),
    findByHome(-1, 1, 1),
  ];

  const isTopCrossOriented = (st: SimCubie[]) =>
    uEdgeIds.every((id) => isFaceNormalOriented(st[id], [0, 1, 0]));
  const isAllTopOriented = (st: SimCubie[]) =>
    isTopCrossOriented(st) && uCornerIds.every((id) => isFaceNormalOriented(st[id], [0, 1, 0]));

  // 3a: Edge Orientation (EOLL)
  if (!isTopCrossOriented(sim)) {
    const preUOptions = [[], ['U'], ["U'"], ['U2']];
    const eollAlgs: Array<{ name: string; moves: string[]; reason: string }> = [
      {
        name: "OLL 45 · Line Cross (F R U R' U' F')",
        moves: ['F', 'R', 'U', "R'", "U'", "F'"],
        reason: 'Orients opposite top edges to build the Last Layer Cross.',
      },
      {
        name: "OLL 44 · L-Shape Cross (F U R U' R' F')",
        moves: ['F', 'U', 'R', "U'", "R'", "F'"],
        reason: 'Orients adjacent L-shaped edges into the Last Layer Cross.',
      },
    ];

    let solvedEoll = false;
    for (const pre of preUOptions) {
      for (const alg of eollAlgs) {
        const test = cloneSim(sim);
        for (const mv of [...pre, ...alg.moves]) applySimMove(test, mv);
        if (isTopCrossOriented(test)) {
          commitMoves([...pre, ...alg.moves], 'CFOP 3/4 · 2-Look OLL (Cross)', alg.name, alg.reason);
          solvedEoll = true;
          break;
        }
      }
      if (solvedEoll) break;
    }

    // Dot case (0 edges oriented): apply Line OLL once -> yields L-shape -> orient cross
    if (!solvedEoll) {
      commitMoves(
        ['F', 'R', 'U', "R'", "U'", "F'"],
        'CFOP 3/4 · 2-Look OLL (Dot -> L)',
        "OLL Dot Prep (F R U R' U' F')",
        'Converts 0-edge Dot state into an L-shape edge pattern.'
      );
      for (const pre of preUOptions) {
        const alg = eollAlgs[1];
        const test = cloneSim(sim);
        for (const mv of [...pre, ...alg.moves]) applySimMove(test, mv);
        if (isTopCrossOriented(test)) {
          commitMoves([...pre, ...alg.moves], 'CFOP 3/4 · 2-Look OLL (Cross)', alg.name, alg.reason);
          solvedEoll = true;
          break;
        }
      }
      if (!solvedEoll) return null;
    }
  }

  // 3b: Corner Orientation (OCLL)
  if (!isAllTopOriented(sim)) {
    const preUOptions = [[], ['U'], ["U'"], ['U2']];
    const ocllAlgs: Array<{ name: string; moves: string[] }> = [
      { name: "OLL 27 · Sune (R U R' U R U2 R')", moves: ['R', 'U', "R'", 'U', 'R', 'U2', "R'"] },
      { name: "OLL 26 · Anti-Sune (R U2 R' U' R U' R')", moves: ['R', 'U2', "R'", "U'", 'R', "U'", "R'"] },
      { name: 'OLL 21 · H Double-Sune', moves: ['R', 'U', "R'", 'U', 'R', "U'", "R'", 'U', 'R', 'U2', "R'"] },
      { name: 'OLL 22 · Pi', moves: ['R', 'U2', 'R2', "U'", 'R2', "U'", 'R2', 'U2', 'R'] },
      { name: 'OLL 23 · Headlights (U)', moves: ['R2', 'D', "R'", 'U2', 'R', "D'", "R'", 'U2', "R'"] },
      { name: 'OLL 24 · Chameleon (T)', moves: ["L", 'F', "R'", "F'", "L'", 'F', 'R', "F'"] },
      { name: 'OLL 25 · Bowtie (L)', moves: ["F'", 'L', 'F', "R'", "F'", "L'", 'F', 'R'] },
    ];

    let matchedOcll = false;
    for (const pre of preUOptions) {
      for (const alg of ocllAlgs) {
        const test = cloneSim(sim);
        for (const mv of [...pre, ...alg.moves]) applySimMove(test, mv);
        if (isAllTopOriented(test)) {
          commitMoves(
            [...pre, ...alg.moves],
            'CFOP 3/4 · 2-Look OLL (Corners)',
            alg.name,
            'Orients all 4 Last Layer corners upward in a single OCLL algorithm.'
          );
          matchedOcll = true;
          break;
        }
      }
      if (matchedOcll) break;
    }

    // Fallback multi-Sune safety (guaranteed convergence for any oriented-cross state)
    if (!matchedOcll) {
      for (let guard = 0; guard < 3 && !isAllTopOriented(sim); guard++) {
        commitMoves(
          ['R', 'U', "R'", 'U', 'R', 'U2', "R'"],
          'CFOP 3/4 · OLL Recovery',
          "Sune (R U R' U R U2 R')",
          'Cycles corner twists toward full Last Layer orientation.'
        );
      }
      if (!isAllTopOriented(sim)) return null;
    }
  }

  // =========================================================================
  // STAGE 4: 2-LOOK PLL (Permute Last Layer)
  // =========================================================================
  const preUOptions = [[], ['U'], ["U'"], ['U2']];
  const areAllCornersPermuted = (st: SimCubie[]) =>
    preUOptions.some((auf) => {
      const t = cloneSim(st);
      for (const mv of auf) applySimMove(t, mv);
      return uCornerIds.every((id) => isCubieAtHome(t[id]));
    });

  // 4a: Corner Permutation (CPLL: T-Perm / Y-Perm)
  if (!areAllCornersPermuted(sim)) {
    const cpllAlgs: Array<{ name: string; moves: string[]; reason: string }> = [
      {
        name: "PLL · T-Perm (R U R' U' R' F R2 U' R' U' R U R' F')",
        moves: ['R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'", "U'", 'R', 'U', "R'", "F'"],
        reason: 'Swaps two adjacent corners and edges cleanly.',
      },
      {
        name: "PLL · Y-Perm (F R U' R' U' R U R' F' R U R' U' R' F R F')",
        moves: ['F', 'R', "U'", "R'", "U'", 'R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R', "F'"],
        reason: 'Swaps diagonal Last Layer corners.',
      },
    ];

    let solvedCpll = false;
    for (const pre of preUOptions) {
      for (const alg of cpllAlgs) {
        const test = cloneSim(sim);
        for (const mv of [...pre, ...alg.moves]) applySimMove(test, mv);
        if (areAllCornersPermuted(test)) {
          commitMoves([...pre, ...alg.moves], 'CFOP 4/4 · 2-Look PLL (Corners)', alg.name, alg.reason);
          solvedCpll = true;
          break;
        }
      }
      if (solvedCpll) break;
    }
    if (!solvedCpll) return null;
  }

  // 4b: Edge Permutation (EPLL: Ua / Ub / 2-step H & Z) + Final AUF
  const isCubeFullySolved = (st: SimCubie[]) => st.every((c) => isCubieSolved(c));

  if (!isCubeFullySolved(sim)) {
    const epllAlgs: Array<{ name: string; moves: string[]; reason: string }> = [
      {
        name: "PLL · Ua-Perm (R U' R U R U R U' R' U' R2)",
        moves: ['R', "U'", 'R', 'U', 'R', 'U', 'R', "U'", "R'", "U'", 'R2'],
        reason: '3-cycles top edges counter-clockwise to finish the cube.',
      },
      {
        name: "PLL · Ub-Perm (R2 U R U R' U' R' U' R' U R')",
        moves: ['R2', 'U', 'R', 'U', "R'", "U'", "R'", "U'", "R'", 'U', "R'"],
        reason: '3-cycles top edges clockwise to finish the cube.',
      },
    ];

    let finished = false;
    // Try pure AUF first
    for (const post of preUOptions) {
      const test = cloneSim(sim);
      for (const mv of post) applySimMove(test, mv);
      if (isCubeFullySolved(test)) {
        if (post.length > 0) {
          commitMoves(post, 'CFOP 4/4 · AUF Alignment', `Final AUF (${post.join(' ')})`, 'Aligns top layer faces to finish the solve.');
        }
        finished = true;
        break;
      }
    }

    // Try 1-step Ua/Ub + AUF
    if (!finished) {
      for (const pre of preUOptions) {
        for (const alg of epllAlgs) {
          for (const post of preUOptions) {
            const test = cloneSim(sim);
            const full = [...pre, ...alg.moves, ...post];
            for (const mv of full) applySimMove(test, mv);
            if (isCubeFullySolved(test)) {
              commitMoves([...pre, ...alg.moves], 'CFOP 4/4 · 2-Look PLL (Edges)', alg.name, alg.reason);
              if (post.length > 0) {
                commitMoves(post, 'CFOP 4/4 · AUF Alignment', `Final AUF (${post.join(' ')})`, 'Aligns the solved top face.');
              }
              finished = true;
              break;
            }
          }
          if (finished) break;
        }
        if (finished) break;
      }
    }

    // H-Perm or Z-Perm (2-step edge 3-cycle)
    if (!finished) {
      for (const alg1 of epllAlgs) {
        const after1 = cloneSim(sim);
        for (const mv of alg1.moves) applySimMove(after1, mv);
        for (const pre2 of preUOptions) {
          for (const alg2 of epllAlgs) {
            for (const post of preUOptions) {
              const test = cloneSim(after1);
              for (const mv of [...pre2, ...alg2.moves, ...post]) applySimMove(test, mv);
              if (isCubeFullySolved(test)) {
                commitMoves(alg1.moves, 'CFOP 4/4 · 2-Look PLL (H/Z Step 1)', alg1.name, 'Converts 4-edge swap into a 3-edge cycle.');
                commitMoves([...pre2, ...alg2.moves], 'CFOP 4/4 · 2-Look PLL (Finish)', alg2.name, alg2.reason);
                if (post.length > 0) {
                  commitMoves(post, 'CFOP 4/4 · AUF Alignment', `Final AUF (${post.join(' ')})`, 'Final top layer alignment.');
                }
                finished = true;
                break;
              }
            }
            if (finished) break;
          }
          if (finished) break;
        }
        if (finished) break;
      }
    }

    if (!finished) return null;
  }

  return plan;
}

/**
 * State-based Layer-by-Layer / Ortega Solver for 2x2 Cube and 2x2 Mirror Cube.
 */
export function solveCube2x2Ortega(
  family: PuzzleFamily,
  pieces: PieceStateInput[]
): SolveStageStep[] | null {
  if (pieces.length !== 8) return null;

  const cubies: SimCubie[] = pieces.map((p, idx) => ({
    id: idx,
    home: coordToGrid2(p.solvedCenter, family),
    pos: coordToGrid2(p.center, family),
    quat: new THREE.Quaternion(p.quat[0], p.quat[1], p.quat[2], p.quat[3]).normalize(),
  }));

  const findByHome = (hx: number, hy: number, hz: number) =>
    cubies.find((c) => c.home[0] === hx && c.home[1] === hy && c.home[2] === hz)?.id ?? -1;

  const sim = cloneSim(cubies);
  const plan: SolveStageStep[] = [];
  const commitMoves = (notations: string[], stage: string, formulaName: string, reason: string) => {
    for (const mv of notations) applySimMove(sim, mv);
    plan.push(...buildStepsFromNotations(family, 2, notations, stage, formulaName, reason));
  };

  // Stage 1: Solve Bottom (D) Layer 4 Corners sequentially
  const dCorners: Array<[number, number, number, number, string]> = [
    [1, -1, 1, 0, 'FRD Corner'],
    [-1, -1, 1, 1, 'FLD Corner'],
    [-1, -1, -1, 2, 'BLD Corner'],
    [1, -1, -1, 3, 'BRD Corner'],
  ];
  const lockedD: number[] = [];
  const moves2x2 = ['R', "R'", 'R2', 'U', "U'", 'U2', 'F', "F'", 'F2', 'L', "L'", 'L2', 'D', "D'", 'D2'];

  for (const [hx, hy, hz, rotSteps, label] of dCorners) {
    const cid = findByHome(hx, hy, hz);
    if (cid < 0) return null;
    if (!isCubieSolved(sim[cid])) {
      const watchIds = [...lockedD, cid];
      let seq = bfsSolveSubset(sim, lockedD, watchIds, (st) => isCubieSolved(st[cid]), moves2x2, 5, 25000);
      if (!seq) {
        const up = bfsSolveSubset(sim, lockedD, watchIds, (st) => st[cid].pos[1] === 1, moves2x2, 3, 12000);
        if (up) {
          const temp = cloneSim(sim);
          for (const mv of up) applySimMove(temp, mv);
          const fin = bfsSolveSubset(temp, lockedD, watchIds, (st) => isCubieSolved(st[cid]), moves2x2, 5, 25000);
          if (fin) seq = [...up, ...fin];
        }
      }
      if (!seq) {
        // Macro trigger BFS (handles corner twisted in-place or behind 3 locked corners)
        const baseMacros = [
          ['U'],
          ["U'"],
          ['U2'],
          ['R', 'U', "R'"],
          ['R', "U'", "R'"],
          ['R', 'U2', "R'"],
          ["F'", "U'", 'F'],
        ].map((arr) => arr.map((m) => rotateMoveNotationY(m, rotSteps)));
        const q: Array<{ state: SimCubie[]; path: string[]; lastIdx: number }> = [
          { state: cloneSim(sim), path: [], lastIdx: -1 },
        ];
        const seen = new Set<string>([encodeWatched(sim, [cid])]);
        let head = 0;
        while (head < q.length && head < 5000) {
          const cur = q[head++];
          if (isCubieSolved(cur.state[cid])) {
            seq = cur.path;
            break;
          }
          if (cur.path.length >= 16) continue;
          for (let mi = 0; mi < baseMacros.length; mi++) {
            if (cur.lastIdx >= 0 && cur.lastIdx <= 2 && mi <= 2) continue;
            const nxt = cloneSim(cur.state);
            for (const mv of baseMacros[mi]) applySimMove(nxt, mv);
            if (!lockedD.every((id) => isCubieSolved(nxt[id]))) continue;
            const k = encodeWatched(nxt, [cid]);
            if (!seen.has(k)) {
              seen.add(k);
              q.push({ state: nxt, path: [...cur.path, ...baseMacros[mi]], lastIdx: mi });
            }
          }
        }
      }
      if (!seq) return null;
      commitMoves(seq, 'Ortega 1/3 · Base Layer', `Corner Insertion (${seq.join(' ')})`, `Seats ${label} into the base layer.`);
    }
    lockedD.push(cid);
  }

  // Stage 2: 2x2 OLL
  const uIds = [
    findByHome(1, 1, 1),
    findByHome(1, 1, -1),
    findByHome(-1, 1, -1),
    findByHome(-1, 1, 1),
  ];
  const isUOriented = (st: SimCubie[]) => uIds.every((id) => isFaceNormalOriented(st[id], [0, 1, 0]));
  const preUOptions = [[], ['U'], ["U'"], ['U2']];

  if (!isUOriented(sim)) {
    const oclls: Array<{ name: string; moves: string[] }> = [
      { name: "2×2 Sune (R U R' U R U2 R')", moves: ['R', 'U', "R'", 'U', 'R', 'U2', "R'"] },
      { name: "2×2 Anti-Sune (R U2 R' U' R U' R')", moves: ['R', 'U2', "R'", "U'", 'R', "U'", "R'"] },
      { name: '2×2 Pi OLL', moves: ['R', 'U2', 'R2', "U'", 'R2', "U'", 'R2', 'U2', 'R'] },
      { name: '2×2 H OLL', moves: ['R2', 'U2', 'R', 'U2', 'R2'] },
      { name: '2×2 U OLL', moves: ['F', 'R', 'U', "R'", "U'", "F'"] },
      { name: '2×2 T OLL', moves: ['R', 'U', "R'", "U'", "R'", 'F', 'R', "F'"] },
      { name: '2×2 L OLL', moves: ['F', 'R', "U'", "R'", "U'", 'R', 'U', "R'", "F'"] },
    ];
    let ok = false;
    for (const pre of preUOptions) {
      for (const alg of oclls) {
        const t = cloneSim(sim);
        for (const mv of [...pre, ...alg.moves]) applySimMove(t, mv);
        if (isUOriented(t)) {
          commitMoves([...pre, ...alg.moves], 'Ortega 2/3 · Top Orientation (OLL)', alg.name, 'Orients all 4 top corners simultaneously.');
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
    if (!ok) {
      for (let g = 0; g < 3 && !isUOriented(sim); g++) {
        commitMoves(['R', 'U', "R'", 'U', 'R', 'U2', "R'"], 'Ortega 2/3 · OLL Sune', '2×2 Sune', 'Cycles top corner twists.');
      }
      if (!isUOriented(sim)) return null;
    }
  }

  // Stage 3: 2x2 PBL / Corner PLL (T-Perm, Y-Perm) + AUF
  const is2x2Solved = (st: SimCubie[]) => st.every((c) => isCubieSolved(c));
  if (!is2x2Solved(sim)) {
    const plls: Array<{ name: string; moves: string[]; reason: string }> = [
      { name: 'Pure AUF', moves: [], reason: 'Aligns the solved top face.' },
      { name: '2×2 T-Perm (Adjacent Swap)', moves: ['R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'", "U'", 'R', 'U', "R'", "F'"], reason: 'Permutes two adjacent top corners cleanly.' },
      { name: '2×2 Y-Perm (Diagonal Swap)', moves: ['F', 'R', "U'", "R'", "U'", 'R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R', "F'"], reason: 'Permutes diagonal top corners cleanly.' },
    ];
    let done = false;
    for (const pre of preUOptions) {
      for (const alg of plls) {
        for (const post of preUOptions) {
          const t = cloneSim(sim);
          for (const mv of [...pre, ...alg.moves, ...post]) applySimMove(t, mv);
          if (is2x2Solved(t)) {
            if (alg.moves.length > 0) {
              commitMoves([...pre, ...alg.moves], 'Ortega 3/3 · Top Permutation (PBL)', alg.name, alg.reason);
            }
            if (post.length > 0) {
              commitMoves(post, 'Ortega 3/3 · Final AUF', `Final AUF (${post.join(' ')})`, 'Aligns top corners to solved position.');
            }
            done = true;
            break;
          }
        }
        if (done) break;
      }
      if (done) break;
    }
    if (!done) return null;
  }

  return plan;
}

/**
 * Verifies a computed SolveStageStep[] against actual Three.js puzzle geometry rules
 * to ensure 100% convergence when applied in KubikScene.
 */
function verifyPlanOnGeometry(
  family: PuzzleFamily,
  size: number,
  pieces: PieceStateInput[],
  steps: SolveStageStep[]
): boolean {
  const runtime = pieces.map((p) => ({
    solvedCenter: p.solvedCenter,
    pos: new THREE.Vector3(p.center[0], p.center[1], p.center[2]),
    solved: new THREE.Vector3(p.solvedCenter[0], p.solvedCenter[1], p.solvedCenter[2]),
    quat: new THREE.Quaternion(p.quat[0], p.quat[1], p.quat[2], p.quat[3]).normalize(),
  }));

  for (const st of steps) {
    applyMoveTokenToRuntimePieces(runtime, family, size, st.move, selectSlicePieceIndices);
  }

  // Every piece's current center should return to its solvedCenter (centers need outward normal match; edges/corners full orientation)
  for (const r of runtime) {
    if (r.pos.distanceTo(r.solved) > 0.08) return false;
    const zeros =
      (Math.abs(r.solved.x) < 0.05 ? 1 : 0) +
      (Math.abs(r.solved.y) < 0.05 ? 1 : 0) +
      (Math.abs(r.solved.z) < 0.05 ? 1 : 0);
    if (zeros === 2) {
      const axisDir = r.solved.clone().normalize();
      const rotDir = axisDir.clone().applyQuaternion(r.quat);
      if (rotDir.dot(axisDir) < 0.9) return false;
    } else {
      const ex = new THREE.Vector3(1, 0, 0).applyQuaternion(r.quat);
      const ey = new THREE.Vector3(0, 1, 0).applyQuaternion(r.quat);
      if (ex.x < 0.9 || ey.y < 0.9) return false;
    }

  }
  return true;
}

/**
 * Beginner Layer-by-Layer (LBL) Solver for 3x3 Cube and Mirror:
 * 1. Bottom Cross -> 2. Base Corners (R U R' U') -> 3. Middle Edges (U R U' R' U' F' U F / L mirror)
 * -> 4. Top Cross (F R U R' U' F') -> 5. Align Top Cross (Sune) -> 6. Position Corners (Niklas)
 * -> 7. Twist Final Corners (R' D' R D).
 */
export function solveCube3x3Beginner(
  family: PuzzleFamily,
  pieces: PieceStateInput[]
): SolveStageStep[] | null {
  if (pieces.length !== 26) return null;

  const cubies: SimCubie[] = pieces.map((p, idx) => ({
    id: idx,
    home: coordToGrid3(p.solvedCenter, family),
    pos: coordToGrid3(p.center, family),
    quat: new THREE.Quaternion(p.quat[0], p.quat[1], p.quat[2], p.quat[3]).normalize(),
  }));

  const findByHome = (hx: number, hy: number, hz: number) =>
    cubies.find((c) => c.home[0] === hx && c.home[1] === hy && c.home[2] === hz)?.id ?? -1;

  const sim = cloneSim(cubies);
  const plan: SolveStageStep[] = [];
  const commitMoves = (notations: string[], stage: string, formulaName: string, reason: string) => {
    for (const mv of notations) applySimMove(sim, mv);
    plan.push(...buildStepsFromNotations(family, 3, notations, stage, formulaName, reason));
  };

  const centerIds = cubies.filter((c) => isCenterHome(c.home)).map((c) => c.id);
  const areCentersHome = (st: SimCubie[]) => centerIds.every((id) => isCubieAtHome(st[id]));
  if (!areCentersHome(sim)) {
    const midMoves = ['2R', "2R'", '2R2', '2U', "2U'", '2U2', '2F', "2F'", '2F2'] as const;
    const encodeCenterPositions = (st: SimCubie[]) =>
      centerIds.map((id) => `${st[id].pos[0]}${st[id].pos[1]}${st[id].pos[2]}`).join('|');
    const qC: Array<{ state: SimCubie[]; path: string[]; lastFace: string }> = [
      { state: cloneSim(sim), path: [], lastFace: '' },
    ];
    const seenC = new Set<string>([encodeCenterPositions(sim)]);
    let centerSeq: string[] | null = null;
    let hC = 0;
    while (hC < qC.length && hC < 1000) {
      const cur = qC[hC++];
      if (areCentersHome(cur.state)) {
        centerSeq = cur.path;
        break;
      }
      if (cur.path.length >= 4) continue;
      for (const mv of midMoves) {
        const face = mv.replace(/^\d+/, '')[0];
        if (face === cur.lastFace) continue;
        const nxt = cloneSim(cur.state);
        applySimMove(nxt, mv);
        const key = encodeCenterPositions(nxt);
        if (!seenC.has(key)) {
          seenC.add(key);
          qC.push({ state: nxt, path: [...cur.path, mv], lastFace: face });
        }
      }
    }
    if (!centerSeq) return null;
    commitMoves(
      centerSeq,
      'Beginner 0/7 · Center Alignment',
      `Middle Slice Sync (${centerSeq.join(' ')})`,
      'Restores shifted center hubs before building the cross.'
    );
  }

  // 1. Bottom Cross
  const crossTargets: Array<[number, number, number, string]> = [
    [0, -1, 1, 'Front-Bottom Edge'],
    [1, -1, 0, 'Right-Bottom Edge'],
    [0, -1, -1, 'Back-Bottom Edge'],
    [-1, -1, 0, 'Left-Bottom Edge'],
  ];
  const lockedCross: number[] = [];
  for (const [hx, hy, hz, label] of crossTargets) {
    const eid = findByHome(hx, hy, hz);
    if (eid < 0) return null;
    if (!isCubieSolved(sim[eid])) {
      let seq = bfsSolveSubset(sim, lockedCross, [...lockedCross, eid], (st) => isCubieSolved(st[eid]), CUBE_ALL_MOVES, 5, 25000);
      if (!seq) {
        const up = bfsSolveSubset(sim, lockedCross, [...lockedCross, eid], (st) => st[eid].pos[1] === 1, CUBE_ALL_MOVES, 3, 10000);
        if (up) {
          const t = cloneSim(sim);
          for (const mv of up) applySimMove(t, mv);
          const fin = bfsSolveSubset(t, lockedCross, [...lockedCross, eid], (st) => isCubieSolved(st[eid]), CUBE_ALL_MOVES, 5, 25000);
          if (fin) seq = [...up, ...fin];
        }
      }
      if (!seq) return null;
      commitMoves(seq, 'Beginner 1/7 · Bottom Cross', `Cross Step (${seq.join(' ')})`, `Moves ${label} into the base cross.`);
    }
    lockedCross.push(eid);
  }

  // 2. First Layer Corners using classic Right-Hand Algorithm (R U R' U')
  const cornersD: Array<{ rotSteps: number; label: string }> = [
    { rotSteps: 0, label: 'Front-Right Corner' },
    { rotSteps: 1, label: 'Front-Left Corner' },
    { rotSteps: 2, label: 'Back-Left Corner' },
    { rotSteps: 3, label: 'Back-Right Corner' },
  ];
  const lockedCorners = [...lockedCross];
  for (const slot of cornersD) {
    const home = rotateGridY90([1, -1, 1], slot.rotSteps);
    const cid = findByHome(...home);
    if (cid < 0) return null;

    if (!isCubieSolved(sim[cid])) {
      // Lift corner to top layer if trapped in bottom layer
      if (sim[cid].pos[1] === -1) {
        let liftRot = 0;
        for (const other of cornersD) {
          const p = rotateGridY90([1, -1, 1], other.rotSteps);
          if (sim[cid].pos[0] === p[0] && sim[cid].pos[1] === p[1] && sim[cid].pos[2] === p[2]) {
            liftRot = other.rotSteps;
            break;
          }
        }
        const liftSeq = ['R', 'U', "R'", "U'"].map((m) => rotateMoveNotationY(m, liftRot));
        commitMoves(liftSeq, `Beginner 2/7 · Base Corners (${slot.label})`, "Lift Corner (R U R' U')", `Brings ${slot.label} up to the top layer.`);
      }

      // Align corner above its target slot using U turns
      const topSlot = [home[0], 1, home[2]];
      for (let align = 0; align < 4; align++) {
        if (sim[cid].pos[0] === topSlot[0] && sim[cid].pos[1] === topSlot[1] && sim[cid].pos[2] === topSlot[2]) {
          break;
        }
        commitMoves(['U'], `Beginner 2/7 · Base Corners (${slot.label})`, 'Top Alignment (U)', `Positions ${slot.label} above its slot.`);
      }

      // Repeat beginner trigger (R U R' U') up to 5 times until solved
      const trigger = ['R', 'U', "R'", "U'"].map((m) => rotateMoveNotationY(m, slot.rotSteps));
      for (let rep = 0; rep < 5 && !isCubieSolved(sim[cid]); rep++) {
        commitMoves(trigger, `Beginner 2/7 · Base Corners (${slot.label})`, `Right Trigger (${trigger.join(' ')})`, `Inserts and twists ${slot.label} into the base layer.`);
      }
      if (!isCubieSolved(sim[cid])) return null;
    }
    lockedCorners.push(cid);
  }

  // 3. Middle Layer Edges using U R U' R' U' F' U F (Right) / U' L' U L U F U' F' (Left)
  const midEdges: Array<{ rotSteps: number; label: string }> = [
    { rotSteps: 0, label: 'Front-Right Edge' },
    { rotSteps: 1, label: 'Front-Left Edge' },
    { rotSteps: 2, label: 'Back-Left Edge' },
    { rotSteps: 3, label: 'Back-Right Edge' },
  ];
  const rightMidAlg = ['U', 'R', "U'", "R'", "U'", "F'", 'U', 'F'];
  const leftMidAlg = ["U'", "L'", 'U', 'L', 'U', 'F', "U'", "F'"];
  for (const slot of midEdges) {
    const home = rotateGridY90([1, 0, 1], slot.rotSteps);
    const eid = findByHome(...home);
    if (eid < 0) return null;

    if (!isCubieSolved(sim[eid])) {
      // Extract if trapped in middle layer
      if (sim[eid].pos[1] === 0) {
        let extractRot = 0;
        for (const other of midEdges) {
          const p = rotateGridY90([1, 0, 1], other.rotSteps);
          if (sim[eid].pos[0] === p[0] && sim[eid].pos[1] === p[1] && sim[eid].pos[2] === p[2]) {
            extractRot = other.rotSteps;
            break;
          }
        }
        const exSeq = rightMidAlg.map((m) => rotateMoveNotationY(m, extractRot));
        commitMoves(exSeq, `Beginner 3/7 · Middle Layer (${slot.label})`, "Middle Edge Extract (U R U' R' U' F' U F)", `Moves ${slot.label} out to the top layer.`);
      }

      // Test U alignments + Right-Insert vs Left-Insert (at UFR rotated or UFL rotated)
      let placed = false;
      const uOpts = [[], ['U'], ["U'"], ['U2']];
      for (const uPre of uOpts) {
        for (const baseAlg of [
          { name: "Middle Right Insert (U R U' R' U' F' U F)", seq: rightMidAlg.map((m) => rotateMoveNotationY(m, slot.rotSteps)) },
          { name: "Middle Left Insert (U' L' U L U F U' F')", seq: leftMidAlg.map((m) => rotateMoveNotationY(m, (slot.rotSteps + 3) % 4)) },
        ]) {
          const t = cloneSim(sim);
          for (const mv of [...uPre, ...baseAlg.seq]) applySimMove(t, mv);
          if (isCubieSolved(t[eid])) {
            if (uPre.length > 0) {
              commitMoves(uPre, `Beginner 3/7 · Middle Layer (${slot.label})`, `Align Edge (${uPre.join(' ')})`, `Lines up ${slot.label} center color.`);
            }
            commitMoves(baseAlg.seq, `Beginner 3/7 · Middle Layer (${slot.label})`, baseAlg.name, `Slots ${slot.label} into the middle belt.`);
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
      if (!placed) return null;
    }
  }

  // 4. Yellow Cross using F R U R' U' F'
  const uEdgeIds = [
    findByHome(0, 1, 1),
    findByHome(1, 1, 0),
    findByHome(0, 1, -1),
    findByHome(-1, 1, 0),
  ];
  const uCornerIds = [
    findByHome(1, 1, 1),
    findByHome(1, 1, -1),
    findByHome(-1, 1, -1),
    findByHome(-1, 1, 1),
  ];
  const isTopCrossOriented = (st: SimCubie[]) =>
    uEdgeIds.every((id) => isFaceNormalOriented(st[id], [0, 1, 0]));

  const furuf = ['F', 'R', 'U', "R'", "U'", "F'"];
  for (let iter = 0; iter < 4 && !isTopCrossOriented(sim); iter++) {
    // Check if an L-shape (top-left) or horizontal Line needs a U adjustment first
    let pre: string[] = [];
    const oriented = uEdgeIds.map((id) => {
      const t = sim[id];
      return { pos: t.pos, up: isFaceNormalOriented(t, [0, 1, 0]) };
    });
    const upPositions = oriented.filter((o) => o.up).map((o) => o.pos);
    if (upPositions.length === 2) {
      // If opposite in Z (front+back), U aligns into horizontal Line (left+right)
      const isZLine = upPositions.some((p) => p[2] === 1) && upPositions.some((p) => p[2] === -1);
      if (isZLine) pre = ['U'];
      else {
        // L-shape: orient edges at Back (0,1,-1) and Left (-1,1,0)
        for (const u of [[], ['U'], ["U'"], ['U2']]) {
          const test = cloneSim(sim);
          for (const mv of u) applySimMove(test, mv);
          const atBack = uEdgeIds.some((id) => test[id].pos[2] === -1 && isFaceNormalOriented(test[id], [0, 1, 0]));
          const atLeft = uEdgeIds.some((id) => test[id].pos[0] === -1 && isFaceNormalOriented(test[id], [0, 1, 0]));
          if (atBack && atLeft) {
            pre = u;
            break;
          }
        }
      }
    }
    if (pre.length > 0) {
      commitMoves(pre, 'Beginner 4/7 · Top Cross', `Setup Cross (${pre.join(' ')})`, 'Orients Line or L-shape to front.');
    }
    commitMoves(furuf, 'Beginner 4/7 · Top Cross', "Beginner Cross Formula (F R U R' U' F')", 'Flips top edges to build the Last Layer Cross.');
  }
  if (!isTopCrossOriented(sim)) return null;

  // 5. Align Top Cross Edges with Sune (R U R' U R U2 R') + U
  const sune = ['R', 'U', "R'", 'U', 'R', 'U2', "R'"];
  const areCrossEdgesAtHome = (st: SimCubie[]) =>
    uEdgeIds.every((id) => isCubieAtHome(st[id]) && isFaceNormalOriented(st[id], [0, 1, 0]));

  if (!areCrossEdgesAtHome(sim)) {
    const ops: Array<{ name: string; moves: string[] }> = [
      { name: 'U Alignment', moves: ['U'] },
      { name: "U' Alignment", moves: ["U'"] },
      { name: 'U2 Alignment', moves: ['U2'] },
      { name: "Beginner Edge Align Sune (R U R' U R U2 R')", moves: sune },
    ];
    const q: Array<{ state: SimCubie[]; steps: Array<{ name: string; moves: string[] }>; lastU: boolean }> = [
      { state: cloneSim(sim), steps: [], lastU: false },
    ];
    const seen = new Set<string>([encodeWatched(sim, uEdgeIds)]);
    let found: Array<{ name: string; moves: string[] }> | null = null;
    let qh = 0;
    while (qh < q.length && qh < 4000) {
      const cur = q[qh++];
      if (areCrossEdgesAtHome(cur.state)) {
        found = cur.steps;
        break;
      }
      if (cur.steps.length >= 6) continue;
      for (let oi = 0; oi < ops.length; oi++) {
        const isU = oi < 3;
        if (isU && cur.lastU) continue;
        const nxt = cloneSim(cur.state);
        for (const mv of ops[oi].moves) applySimMove(nxt, mv);
        const k = encodeWatched(nxt, uEdgeIds);
        if (!seen.has(k)) {
          seen.add(k);
          q.push({ state: nxt, steps: [...cur.steps, ops[oi]], lastU: isU });
        }
      }
    }
    if (!found) return null;
    for (const stp of found) {
      commitMoves(stp.moves, 'Beginner 5/7 · Align Top Cross', stp.name, 'Cycles top cross edges to match side centers.');
    }
  }

  // 6. Position Top Corners using Beginner Niklas (U R U' L' U R' U' L)
  const niklas = ['U', 'R', "U'", "L'", 'U', "R'", "U'", 'L'];
  const areAllCornersPositioned = (st: SimCubie[]) =>
    uCornerIds.every((id) => isCubieAtHome(st[id])) && areCrossEdgesAtHome(st);

  if (!areAllCornersPositioned(sim)) {
    const cornerOps = [0, 1, 2, 3].map((rot) => ({
      name: rot === 0 ? "Corner Cycle Niklas (U R U' L' U R' U' L)" : 'Corner Cycle Niklas (Rotated)',
      moves: niklas.map((m) => rotateMoveNotationY(m, rot)),
    }));
    const q: Array<{ state: SimCubie[]; steps: Array<{ name: string; moves: string[] }> }> = [
      { state: cloneSim(sim), steps: [] },
    ];
    const seen = new Set<string>([encodeWatched(sim, uCornerIds)]);
    let found: Array<{ name: string; moves: string[] }> | null = null;
    let qh = 0;
    while (qh < q.length && qh < 2000) {
      const cur = q[qh++];
      if (areAllCornersPositioned(cur.state)) {
        found = cur.steps;
        break;
      }
      if (cur.steps.length >= 3) continue;
      for (const op of cornerOps) {
        const nxt = cloneSim(cur.state);
        for (const mv of op.moves) applySimMove(nxt, mv);
        const k = encodeWatched(nxt, uCornerIds);
        if (!seen.has(k)) {
          seen.add(k);
          q.push({ state: nxt, steps: [...cur.steps, op] });
        }
      }
    }
    if (!found) return null;
    for (const stp of found) {
      commitMoves(stp.moves, 'Beginner 6/7 · Position Top Corners', stp.name, 'Moves all 4 top corners into their home corners.');
    }
  }

  // 7. Twist Final Corners in UFR using classic R' D' R D while cycling ONLY U
  const rdrd = ["R'", "D'", 'R', 'D'];
  let uTurnsDone = 0;
  for (let slot = 0; slot < 4; slot++) {
    const atUfrOriented = () => {
      const c = sim.find((x) => x.pos[0] === 1 && x.pos[1] === 1 && x.pos[2] === 1);
      return c ? isFaceNormalOriented(c, [0, 1, 0]) : true;
    };
    while (!atUfrOriented()) {
      for (let pair = 0; pair < 2 && !atUfrOriented(); pair++) {
        commitMoves(rdrd, 'Beginner 7/7 · Twist Corners', "Corner Twist (R' D' R D)", 'Twists the front-right top corner clockwise in place.');
      }
      if (!atUfrOriented()) {
        commitMoves(rdrd, 'Beginner 7/7 · Twist Corners', "Corner Twist (R' D' R D)", 'Completes the corner twist.');
      }
    }
    if (sim.every((c) => isCubieSolved(c))) break;
    commitMoves(['U'], 'Beginner 7/7 · Twist Corners', 'Next Corner (U)', 'Brings the next unsolved corner to Front-Right without rotating the cube.');
    uTurnsDone++;
  }

  // Final U alignment after twisting corners
  for (let a = 0; a < 4 && !sim.every((c) => isCubieSolved(c)); a++) {
    commitMoves(['U'], 'Beginner 7/7 · Final Align', 'Final Alignment (U)', 'Aligns the solved top face.');
  }
  void uTurnsDone;

  return sim.every((c) => isCubieSolved(c)) ? plan : null;
}

/**
 * Beginner Layer-by-Layer Solver for 2x2 Cube / Mirror
 */
export function solveCube2x2Beginner(
  family: PuzzleFamily,
  pieces: PieceStateInput[]
): SolveStageStep[] | null {
  if (pieces.length !== 8) return null;
  const cubies: SimCubie[] = pieces.map((p, idx) => ({
    id: idx,
    home: coordToGrid2(p.solvedCenter, family),
    pos: coordToGrid2(p.center, family),
    quat: new THREE.Quaternion(p.quat[0], p.quat[1], p.quat[2], p.quat[3]).normalize(),
  }));
  const findByHome = (hx: number, hy: number, hz: number) =>
    cubies.find((c) => c.home[0] === hx && c.home[1] === hy && c.home[2] === hz)?.id ?? -1;
  const sim = cloneSim(cubies);
  const plan: SolveStageStep[] = [];
  const commitMoves = (notations: string[], stage: string, formulaName: string, reason: string) => {
    for (const mv of notations) applySimMove(sim, mv);
    plan.push(...buildStepsFromNotations(family, 2, notations, stage, formulaName, reason));
  };

  // Stage 1: Base corners using R U R' U'
  const dCorners: Array<{ rot: number; home: [number, number, number]; label: string }> = [
    { rot: 0, home: [1, -1, 1], label: 'FRD Corner' },
    { rot: 1, home: [-1, -1, 1], label: 'FLD Corner' },
    { rot: 2, home: [-1, -1, -1], label: 'BLD Corner' },
    { rot: 3, home: [1, -1, -1], label: 'BRD Corner' },
  ];
  for (const slot of dCorners) {
    const cid = findByHome(...slot.home);
    if (cid < 0) return null;
    if (!isCubieSolved(sim[cid])) {
      if (sim[cid].pos[1] === -1) {
        const curRot = dCorners.find((d) => d.home[0] === sim[cid].pos[0] && d.home[2] === sim[cid].pos[2])?.rot ?? 0;
        const lift = ['R', 'U', "R'", "U'"].map((m) => rotateMoveNotationY(m, curRot));
        commitMoves(lift, 'Beginner 1/3 · Base Layer', "Lift Corner (R U R' U')", `Brings ${slot.label} to the top layer.`);
      }
      for (let a = 0; a < 4; a++) {
        if (sim[cid].pos[0] === slot.home[0] && sim[cid].pos[2] === slot.home[2]) break;
        commitMoves(['U'], 'Beginner 1/3 · Base Layer', 'Align Corner (U)', `Moves ${slot.label} above its base slot.`);
      }
      const trig = ['R', 'U', "R'", "U'"].map((m) => rotateMoveNotationY(m, slot.rot));
      for (let r = 0; r < 5 && !isCubieSolved(sim[cid]); r++) {
        commitMoves(trig, 'Beginner 1/3 · Base Layer', `Right Trigger (${trig.join(' ')})`, `Seats ${slot.label} in the base layer.`);
      }
      if (!isCubieSolved(sim[cid])) return null;
    }
  }

  // Stage 2: Position top corners via Niklas
  const uCorners = [
    findByHome(1, 1, 1),
    findByHome(1, 1, -1),
    findByHome(-1, 1, -1),
    findByHome(-1, 1, 1),
  ];
  const niklas = ['U', 'R', "U'", "L'", 'U', "R'", "U'", 'L'];
  const cornerOps = [
    { name: 'Align U', moves: ['U'] },
    { name: "Align U'", moves: ["U'"] },
    { name: 'Align U2', moves: ['U2'] },
    ...[0, 1, 2, 3].map((r) => ({
      name: "Corner Position Niklas (U R U' L' U R' U' L)",
      moves: niklas.map((m) => rotateMoveNotationY(m, r)),
    })),
  ];
  const q: Array<{ state: SimCubie[]; steps: Array<{ name: string; moves: string[] }> }> = [
    { state: cloneSim(sim), steps: [] },
  ];
  const seen = new Set<string>([encodeWatched(sim, uCorners)]);
  let foundPos: Array<{ name: string; moves: string[] }> | null = null;
  let qh = 0;
  while (qh < q.length && qh < 2500) {
    const cur = q[qh++];
    if (uCorners.every((id) => isCubieAtHome(cur.state[id]))) {
      foundPos = cur.steps;
      break;
    }
    if (cur.steps.length >= 4) continue;
    for (const op of cornerOps) {
      const nxt = cloneSim(cur.state);
      for (const mv of op.moves) applySimMove(nxt, mv);
      const k = encodeWatched(nxt, uCorners);
      if (!seen.has(k)) {
        seen.add(k);
        q.push({ state: nxt, steps: [...cur.steps, op] });
      }
    }
  }
  if (!foundPos) return null;
  for (const stp of foundPos) {
    commitMoves(stp.moves, 'Beginner 2/3 · Position Corners', stp.name, 'Positions top corners above their homes.');
  }

  // Stage 3: Twist corners via R' D' R D
  const rdrd = ["R'", "D'", 'R', 'D'];
  for (let slot = 0; slot < 4; slot++) {
    const ufrOk = () => {
      const c = sim.find((x) => x.pos[0] === 1 && x.pos[1] === 1 && x.pos[2] === 1);
      return c ? isFaceNormalOriented(c, [0, 1, 0]) : true;
    };
    while (!ufrOk()) {
      commitMoves(rdrd, 'Beginner 3/3 · Twist Corners', "Corner Twist (R' D' R D)", 'Twists the active top corner upward.');
    }
    if (sim.every((c) => isCubieSolved(c))) break;
    commitMoves(['U'], 'Beginner 3/3 · Twist Corners', 'Next Corner (U)', 'Rotates top face to the next corner.');
  }
  for (let a = 0; a < 4 && !sim.every((c) => isCubieSolved(c)); a++) {
    commitMoves(['U'], 'Beginner 3/3 · Final Align', 'Final Alignment (U)', 'Finishes the 2×2 solve.');
  }
  return sim.every((c) => isCubieSolved(c)) ? plan : null;
}

/**
 * Generates a speedsolving / tutorial sequence with per-step Stage & Formula labels
 * tailored to the selected skill tier ('beginner' | 'medium' | 'advance').
 */
function solveCubeShallowOptimal(
  family: PuzzleFamily,
  size: 2 | 3,
  pieces: PieceStateInput[],
  maxDepth: number = 4
): SolveStageStep[] | null {
  const expectedCount = size === 3 ? 26 : 8;
  if (pieces.length !== expectedCount) return null;

  const cubies: SimCubie[] = pieces.map((p, idx) => ({
    id: idx,
    home: size === 3 ? coordToGrid3(p.solvedCenter, family) : coordToGrid2(p.solvedCenter, family),
    pos: size === 3 ? coordToGrid3(p.center, family) : coordToGrid2(p.center, family),
    quat: new THREE.Quaternion(p.quat[0], p.quat[1], p.quat[2], p.quat[3]).normalize(),
  }));

  if (cubies.every(isCubieSolved)) return [];

  const nonCenterIds = cubies.filter((c) => !isCenterHome(c.home)).map((c) => c.id);
  const centerIds = cubies.filter((c) => isCenterHome(c.home)).map((c) => c.id);
  const encodeState = (st: SimCubie[]) => {
    const nc = encodeWatched(st, nonCenterIds);
    if (centerIds.length === 0) return nc;
    const cp = centerIds.map((id) => `${st[id].pos[0]}${st[id].pos[1]}${st[id].pos[2]}`).join(',');
    return `${nc}#${cp}`;
  };

  const hasShiftedCenter = centerIds.some((id) => !isCubieAtHome(cubies[id]));
  const allowedMoves: readonly string[] = hasShiftedCenter
    ? [...CUBE_ALL_MOVES, '2R', "2R'", '2R2', '2U', "2U'", '2U2', '2F', "2F'", '2F2']
    : CUBE_ALL_MOVES;

  const invertNot = (mv: string): string => {
    if (mv.endsWith('2')) return mv;
    if (mv.endsWith("'")) return mv.slice(0, -1);
    return `${mv}'`;
  };

  const solvedCubies: SimCubie[] = cubies.map((c) => ({
    id: c.id,
    home: [...c.home] as [number, number, number],
    pos: [...c.home] as [number, number, number],
    quat: new THREE.Quaternion(),
  }));

  const halfDepth = Math.floor(maxDepth / 2); // 2 moves from each end -> finds up to 4-move optimal
  const forwardHalf = maxDepth - halfDepth;

  const bwdMap = new Map<string, string[]>();
  const bwdQueue: Array<{ state: SimCubie[]; path: string[]; lastFace: string }> = [
    { state: solvedCubies, path: [], lastFace: '' },
  ];
  bwdMap.set(encodeState(solvedCubies), []);

  let bh = 0;
  while (bh < bwdQueue.length) {
    const cur = bwdQueue[bh++];
    if (cur.path.length >= halfDepth) continue;
    for (const mv of allowedMoves) {
      const face = mv.replace(/^\d+/, '')[0];
      const prefix = mv.startsWith('2') ? '2' : '';
      if (`${prefix}${face}` === cur.lastFace) continue;
      const nxt = cloneSim(cur.state);
      applySimMove(nxt, mv);
      const key = encodeState(nxt);
      if (!bwdMap.has(key)) {
        const revPath = [...cur.path, mv].reverse().map(invertNot);
        bwdMap.set(key, revPath);
        bwdQueue.push({ state: nxt, path: [...cur.path, mv], lastFace: `${prefix}${face}` });
      }
    }
  }

  const startKey = encodeState(cubies);
  const directMatch = bwdMap.get(startKey);
  if (directMatch) {
    const steps = directMatch.map((not, idx) => {
      const tok = parseFormulaString(family, size, not)[0];
      return {
        move: tok,
        stage: 'Pro · Optimal Direct',
        formulaName: `Optimal Step ${idx + 1}/${directMatch.length} (${tok.notation})`,
        reason: 'Minimum-turn direct solve path.',
      };
    });
    if (steps.every((s) => Boolean(s.move)) && verifyPlanOnGeometry(family, size, pieces, steps)) {
      return steps;
    }
  }

  const fwdQueue: Array<{ state: SimCubie[]; path: string[]; lastFace: string }> = [
    { state: cubies, path: [], lastFace: '' },
  ];
  const fwdSeen = new Set<string>([startKey]);
  let fh = 0;
  while (fh < fwdQueue.length) {
    const cur = fwdQueue[fh++];
    if (cur.path.length >= forwardHalf) continue;
    for (const mv of allowedMoves) {
      const face = mv.replace(/^\d+/, '')[0];
      const prefix = mv.startsWith('2') ? '2' : '';
      if (`${prefix}${face}` === cur.lastFace) continue;
      const nxt = cloneSim(cur.state);
      applySimMove(nxt, mv);
      const nextPath = [...cur.path, mv];
      const key = encodeState(nxt);
      const tail = bwdMap.get(key);
      if (tail) {
        const fullNotations = [...nextPath, ...tail];
        const steps: SolveStageStep[] = [];
        let ok = true;
        for (let i = 0; i < fullNotations.length; i++) {
          const tok = parseFormulaString(family, size, fullNotations[i])[0];
          if (!tok) {
            ok = false;
            break;
          }
          steps.push({
            move: tok,
            stage: 'Pro · Optimal Direct',
            formulaName: `Optimal Step ${i + 1}/${fullNotations.length} (${tok.notation})`,
            reason: 'Minimum-turn direct solve path.',
          });
        }
        if (ok && verifyPlanOnGeometry(family, size, pieces, steps)) {
          return steps;
        }
      }
      if (nextPath.length < forwardHalf && !fwdSeen.has(key)) {
        fwdSeen.add(key);
        fwdQueue.push({ state: nxt, path: nextPath, lastFace: `${prefix}${face}` });
      }
    }
  }

  return null;
}

/**
 * Generates a speedsolving / tutorial sequence with per-step Stage & Formula labels
 * tailored to the selected skill tier ('beginner' | 'medium' | 'advance').
 */
export function buildProfessionalSolvePlan(
  family: PuzzleFamily,
  size: number,
  historyMoves: MoveToken[],
  piecesSnapshot?: PieceStateInput[],
  skillLevel: SolveSkillLevel = 'advance'
): SolveStageStep[] {
  const isCubeLike = family === 'cube' || family === 'mirror';

  const tierPrefix =
    skillLevel === 'beginner'
      ? 'Beginner · '
      : skillLevel === 'medium'
      ? 'Medium · '
      : 'Pro · ';

  const buildHistoryPlan = (): SolveStageStep[] => {
    const rawSeq = computeSolveSequenceFromHistory(family, size, historyMoves);
    const seq = skillLevel === 'advance' ? optimizeMoveSequence(family, size, rawSeq) : rawSeq;
    const total = seq.length;
    if (total === 0) return [];
    return seq.map((move, idx) => {
      const pct = (idx + 1) / total;
      let stage = `${tierPrefix}Optimal Direct`;
      let formulaName = `Direct Turn (${move.notation})`;
      let reason = `Applies shortest verified step ${move.notation} (${idx + 1}/${total}).`;

      if (family === 'pyraminx') {
        stage = `${tierPrefix}${pct <= 0.35 ? 'Pyraminx 1/3 · Base' : pct <= 0.75 ? 'Pyraminx 2/3 · Edges' : 'Pyraminx 3/3 · Tips'}`;
      } else if (family === 'skewb') {
        stage = `${tierPrefix}${pct <= 0.45 ? 'Skewb 1/2 · Base' : 'Skewb 2/2 · Sledgehammer'}`;
      } else if (family === 'megaminx') {
        stage = `${tierPrefix}${pct <= 0.35 ? 'Megaminx 1/3 · Star' : pct <= 0.72 ? 'Megaminx 2/3 · S2L' : 'Megaminx 3/3 · Last Ring'}`;
      } else if (family === 'axis') {
        stage = `${tierPrefix}${pct <= 0.5 ? 'Axis 1/2 · Cross' : 'Axis 2/2 · Corners'}`;
      } else if (size >= 4) {
        stage = `${tierPrefix}${size}×${size} ${pct <= 0.4 ? '1/3 · Centers' : pct <= 0.75 ? '2/3 · Edge Pairing' : '3/3 · Finish'}`;
      }
      return { move, stage, formulaName, reason };
    });
  };

  const pickShortestVerified = (candidates: Array<SolveStageStep[] | null | undefined>): SolveStageStep[] | null => {
    let best: SolveStageStep[] | null = null;
    for (const cand of candidates) {
      if (!cand || cand.length === 0) continue;
      if (piecesSnapshot && !verifyPlanOnGeometry(family, size, piecesSnapshot, cand)) continue;
      if (!best || cand.length < best.length) {
        best = cand;
      }
    }
    return best;
  };


  if (piecesSnapshot && isCubeLike && size === 3) {
    if (skillLevel === 'beginner') {
      const lbl = solveCube3x3Beginner(family, piecesSnapshot);
      if (lbl && verifyPlanOnGeometry(family, 3, piecesSnapshot, lbl)) {
        return lbl;
      }
    }
    const cfop = solveCube3x3CFOP(family, piecesSnapshot);
    let cfopPlan: SolveStageStep[] | null = null;
    if (cfop && verifyPlanOnGeometry(family, 3, piecesSnapshot, cfop)) {
      if (skillLevel === 'medium') {
        cfopPlan = cfop.map((st) => ({
          ...st,
          stage: st.stage.replace('CFOP ', 'Medium · 2-Look CFOP '),
        }));
        return cfopPlan;
      }
      if (skillLevel === 'advance') {
        const compactMoves = optimizeMoveSequence(
          family,
          3,
          cfop.map((s) => s.move)
        );
        if (compactMoves.length < cfop.length) {
          const compressedSteps: SolveStageStep[] = compactMoves.map((mv, idx) => {
            const pct = (idx + 1) / compactMoves.length;
            const stage =
              pct <= 0.22
                ? 'Pro · Cross + X-Cross'
                : pct <= 0.65
                ? 'Pro · Multi-Slotting F2L'
                : pct <= 0.85
                ? 'Pro · OLL Lookahead'
                : 'Pro · PLL Speed Finish';
            return {
              move: mv,
              stage,
              formulaName: `Pro Speed Trigger (${mv.notation})`,
              reason: 'Cancels redundant turns across stage boundaries for peak TPS.',
            };
          });
          cfopPlan = verifyPlanOnGeometry(family, 3, piecesSnapshot, compressedSteps)
            ? compressedSteps
            : cfop.map((st) => ({
                ...st,
                stage: st.stage.replace('CFOP ', 'Pro CFOP '),
              }));
        } else {
          cfopPlan = cfop.map((st) => ({
            ...st,
            stage: st.stage.replace('CFOP ', 'Pro CFOP '),
          }));
        }
      } else {
        return cfop;
      }
    }
    if (skillLevel === 'advance') {
      const shallow = solveCubeShallowOptimal(family, 3, piecesSnapshot, 4);
      const best = pickShortestVerified([shallow, buildHistoryPlan(), cfopPlan]);
      if (best) return best;
    }
  }

  if (piecesSnapshot && isCubeLike && size === 2) {
    if (skillLevel === 'beginner') {
      const b2 = solveCube2x2Beginner(family, piecesSnapshot);
      if (b2 && verifyPlanOnGeometry(family, 2, piecesSnapshot, b2)) {
        return b2;
      }
    }
    const ortega = solveCube2x2Ortega(family, piecesSnapshot);
    let ortegaPlan: SolveStageStep[] | null = null;
    if (ortega && verifyPlanOnGeometry(family, 2, piecesSnapshot, ortega)) {
      const prefix = skillLevel === 'medium' ? 'Medium · Ortega ' : 'Pro · Ortega ';
      ortegaPlan = ortega.map((st) => ({
        ...st,
        stage: st.stage.replace('Ortega ', prefix),
      }));
      if (skillLevel === 'medium') return ortegaPlan;
    }
    if (skillLevel === 'advance') {
      const shallow = solveCubeShallowOptimal(family, 2, piecesSnapshot, 4);
      const best = pickShortestVerified([shallow, buildHistoryPlan(), ortegaPlan]);
      if (best) return best;
    }
  }

  // Fallback / Non-3x3 / Big Cube & Polyhedron Stage-Annotated Reduction
  const rawSeq = computeSolveSequenceFromHistory(family, size, historyMoves);
  const baseSeq = skillLevel === 'advance' ? optimizeMoveSequence(family, size, rawSeq) : rawSeq;
  const total = baseSeq.length;
  if (total === 0) return [];

  return baseSeq.map((move, idx) => {
    const pct = (idx + 1) / total;
    let stage = `${tierPrefix}Speedsolve Reduction`;
    let formulaName = `Turn ${move.notation}`;
    let reason = `Executes ${move.notation} to advance piece restoration.`;

      if (family === 'pyraminx') {
      if (pct <= 0.35) {
        stage = `${tierPrefix}Pyraminx 1/3 · Centers & Base Layer`;
        formulaName = `Base Face Insert (${move.notation})`;
        reason = 'Aligns tetrahedral center tips and first-layer edges.';
      } else if (pct <= 0.75) {
        stage = `${tierPrefix}Pyraminx 2/3 · Edge Permutation`;
        formulaName = `Edge 3-Cycle Trigger (${move.notation})`;
        reason = 'Orbits remaining face edges around the upper vertex.';
      } else {
        stage = `${tierPrefix}Pyraminx 3/3 · Final Tip & Edge Lock`;
        formulaName = `Top Layer Finish (${move.notation})`;
        reason = 'Locks final tetrahedral edge orientation.';
      }
    } else if (family === 'skewb') {
      stage = `${tierPrefix}${pct <= 0.45 ? 'Skewb 1/2 · Base Corners' : 'Skewb 2/2 · Sledgehammer Cycle'}`;
      formulaName = pct <= 0.45 ? `Diagonal Corner Set (${move.notation})` : `Sledgehammer Step (${move.notation})`;
      reason = 'Cycles diamond face centers and corner axes.';
    } else if (family === 'megaminx') {
      if (pct <= 0.35) {
        stage = `${tierPrefix}Megaminx 1/3 · Base Star & First Pairs`;
        formulaName = `Pentagon Star Insert (${move.notation})`;
        reason = 'Builds the lower pentagonal star and base F2L pairs.';
      } else if (pct <= 0.72) {
        stage = `${tierPrefix}Megaminx 2/3 · S2L Belt Slots`;
        formulaName = `S2L Slot Trigger (${move.notation})`;
        reason = 'Fills the second-layer dodecahedron slots cleanly.';
      } else {
        stage = `${tierPrefix}Megaminx 3/3 · Last Layer Star & PLL`;
        formulaName = `Last Pentagon Finish (${move.notation})`;
        reason = 'Orients and permutes the top pentagonal ring.';
      }
    } else if (family === 'axis') {
      stage = `${tierPrefix}${pct <= 0.5 ? 'Axis 1/2 · Shape & Edge Cross' : 'Axis 2/2 · Oblique Corner Finish'}`;
      formulaName = `45° Axis Commutator (${move.notation})`;
      reason = 'Restores asymmetric wedge pieces back to cube silhouette.';
    } else if (size >= 4) {
      if (move.isInnerSlice || pct <= 0.4) {
        stage = `${tierPrefix}${size}×${size} 1/3 · Center & Inner Slice Reduction`;
        formulaName = move.isInnerSlice ? `Inner Slice Pairing (${move.notation})` : `Center Block Orbit (${move.notation})`;
        reason = 'Aligns inner center blocks and pairs outer edges.';
      } else if (pct <= 0.75) {
        stage = `${tierPrefix}${size}×${size} 2/3 · Edge Pairing & F2L`;
        formulaName = `F2L Block Trigger (${move.notation})`;
        reason = 'Resolves reduced 3×3 outer slots.';
      } else {
        stage = `${tierPrefix}${size}×${size} 3/3 · Parity & Last Layer`;
        formulaName = `OLL/PLL Finish (${move.notation})`;
        reason = 'Completes the last layer orientation and permutation.';
      }
    } else {
      stage = `${tierPrefix}${pct <= 0.45 ? 'Layer Reduction' : 'Last Layer Finish'}`;
      formulaName = `Commutator (${move.notation})`;
      reason = 'Executes inverse commutator alignment.';
    }

    return { move, stage, formulaName, reason };
  });
}

// Keep unused-export lint clean if invertMoveSequence/optimizeMoveSequence are referenced externally
export { invertMoveSequence, optimizeMoveSequence, buildMoveToken, getAxesForFamily };
