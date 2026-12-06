import * as THREE from 'three';
import { MoveToken, PuzzleFamily } from '../types/kubik';
import {
  getAxesForFamily,
  getMaxSliceDepth,
  invertMoveSequence,
  normalizePuzzleSizeForFamily,
} from './puzzleNotation';
import { applyMoveTokenToRuntimePieces } from './runtimePieceMoves';
import {
  ConvexPoly,
  clipPolyhedronByHalfSpace,
  getMegaminxCutDistances,
  getMirrorCutPlanes,
  selectSlicePieceIndices,
  splitPolyhedronByPlane,
} from '../three/polyhedronSlicer';

export interface MiniStickerTemplate {
  faceIndex: number;
  colorHex: string;
  localNormal: THREE.Vector3;
  // Vertices in piece-local space (around origin of piece.center)
  localVerts: THREE.Vector3[];
}

export interface MiniPieceTemplate {
  center: THREE.Vector3;
  stickers: MiniStickerTemplate[];
}

export interface MiniPieceRuntime {
  solvedCenter: THREE.Vector3;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  stickers: MiniStickerTemplate[];
}

export interface ProjectedMiniFace {
  points: Array<[number, number]>;
  depth: number;
  fillHex: string;
  shade: number;
}

const CUBE_COLORS = [
  '#dc2626', // +X Red
  '#ea580c', // -X Orange
  '#f8fafc', // +Y White
  '#eab308', // -Y Yellow
  '#16a34a', // +Z Green
  '#2563eb', // -Z Blue
];

const MIRROR_COLORS = [
  '#d8dee9',
  '#cbd5e1',
  '#e2e8f0',
  '#bfc8d6',
  '#dbe2eb',
  '#c7d0dd',
];

const PYRAMINX_COLORS = [
  '#eab308', // opposite U (bottom)
  '#16a34a', // opposite L (right)
  '#dc2626', // opposite R (left)
  '#2563eb', // opposite B (front)
];

const MEGAMINX_COLORS = [
  '#f8fafc',
  '#64748b',
  '#16a34a',
  '#2563eb',
  '#dc2626',
  '#fde68a',
  '#9333ea',
  '#f97316',
  '#facc15',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
];

const templateCache = new Map<string, MiniPieceTemplate[]>();

function computeConvexCenter(poly: ConvexPoly): THREE.Vector3 {
  const c = new THREE.Vector3();
  let count = 0;
  for (const f of poly.faces) {
    for (const v of f.vertices) {
      c.add(v);
      count++;
    }
  }
  return count > 0 ? c.divideScalar(count) : c;
}

function buildCubeOrMirrorTemplate(
  family: 'cube' | 'mirror',
  n: number
): MiniPieceTemplate[] {
  const totalSize = 2.24;
  const half = totalSize / 2;
  const colors = family === 'mirror' ? MIRROR_COLORS : CUBE_COLORS;

  let xBands: Array<{ lo: number; hi: number; center: number }>;
  let yBands: Array<{ lo: number; hi: number; center: number }>;
  let zBands: Array<{ lo: number; hi: number; center: number }>;

  if (family === 'mirror') {
    // Match getMirrorCutPlanes & buildPuzzlePieces in polyhedronSlicer.ts 1:1
    const cuts = getMirrorCutPlanes(n);
    const scale = n === 2 ? 0.94 : Math.max(0.54, 1.0 - (n - 3) * 0.065);
    const firstCut = cuts[0];
    const lastCut = cuts[cuts.length - 1];
    const toBands = (bounds: number[]) =>
      Array.from({ length: n }, (_, i) => ({
        lo: bounds[i],
        hi: bounds[i + 1],
        center: (bounds[i] + bounds[i + 1]) / 2,
      }));
    xBands = toBands([firstCut - 0.28 * scale, ...cuts, lastCut + 0.8 * scale]);
    yBands = toBands([firstCut - 0.38 * scale, ...cuts, lastCut + 0.64 * scale]);
    zBands = toBands([firstCut - 0.33 * scale, ...cuts, lastCut + 0.88 * scale]);
  } else {
    const step = totalSize / n;
    const uniform = Array.from({ length: n }, (_, i) => {
      const lo = -half + i * step;
      const hi = lo + step;
      return { lo, hi, center: (lo + hi) / 2 };
    });
    xBands = uniform;
    yBands = uniform;
    zBands = uniform;
  }

  const xMinFace = xBands[0].lo;
  const xMaxFace = xBands[n - 1].hi;
  const yMinFace = yBands[0].lo;
  const yMaxFace = yBands[n - 1].hi;
  const zMinFace = zBands[0].lo;
  const zMaxFace = zBands[n - 1].hi;

  const out: MiniPieceTemplate[] = [];
  const inset = n >= 7 ? 0.065 : 0.085;

  for (let ix = 0; ix < n; ix++) {
    for (let iy = 0; iy < n; iy++) {
      for (let iz = 0; iz < n; iz++) {
        const isExt =
          ix === 0 || ix === n - 1 || iy === 0 || iy === n - 1 || iz === 0 || iz === n - 1;
        if (!isExt) continue;

        const bx = xBands[ix];
        const by = yBands[iy];
        const bz = zBands[iz];
        const cx = bx.center;
        const cy = by.center;
        const cz = bz.center;
        const center = new THREE.Vector3(cx, cy, cz);

        const padX = (bx.hi - bx.lo) * inset;
        const padY = (by.hi - by.lo) * inset;
        const padZ = (bz.hi - bz.lo) * inset;

        const x0 = bx.lo + padX - cx;
        const x1 = bx.hi - padX - cx;
        const y0 = by.lo + padY - cy;
        const y1 = by.hi - padY - cy;
        const z0 = bz.lo + padZ - cz;
        const z1 = bz.hi - padZ - cz;

        const fx1 = xMaxFace - cx;
        const fx0 = xMinFace - cx;
        const fy1 = yMaxFace - cy;
        const fy0 = yMinFace - cy;
        const fz1 = zMaxFace - cz;
        const fz0 = zMinFace - cz;

        const stickers: MiniStickerTemplate[] = [];
        if (ix === n - 1) {
          stickers.push({
            faceIndex: 0,
            colorHex: colors[0],
            localNormal: new THREE.Vector3(1, 0, 0),
            localVerts: [
              new THREE.Vector3(fx1, y0, z1),
              new THREE.Vector3(fx1, y0, z0),
              new THREE.Vector3(fx1, y1, z0),
              new THREE.Vector3(fx1, y1, z1),
            ],
          });
        }
        if (ix === 0) {
          stickers.push({
            faceIndex: 1,
            colorHex: colors[1],
            localNormal: new THREE.Vector3(-1, 0, 0),
            localVerts: [
              new THREE.Vector3(fx0, y0, z0),
              new THREE.Vector3(fx0, y0, z1),
              new THREE.Vector3(fx0, y1, z1),
              new THREE.Vector3(fx0, y1, z0),
            ],
          });
        }
        if (iy === n - 1) {
          stickers.push({
            faceIndex: 2,
            colorHex: colors[2],
            localNormal: new THREE.Vector3(0, 1, 0),
            localVerts: [
              new THREE.Vector3(x0, fy1, z1),
              new THREE.Vector3(x1, fy1, z1),
              new THREE.Vector3(x1, fy1, z0),
              new THREE.Vector3(x0, fy1, z0),
            ],
          });
        }
        if (iy === 0) {
          stickers.push({
            faceIndex: 3,
            colorHex: colors[3],
            localNormal: new THREE.Vector3(0, -1, 0),
            localVerts: [
              new THREE.Vector3(x0, fy0, z0),
              new THREE.Vector3(x1, fy0, z0),
              new THREE.Vector3(x1, fy0, z1),
              new THREE.Vector3(x0, fy0, z1),
            ],
          });
        }
        if (iz === n - 1) {
          stickers.push({
            faceIndex: 4,
            colorHex: colors[4],
            localNormal: new THREE.Vector3(0, 0, 1),
            localVerts: [
              new THREE.Vector3(x0, y0, fz1),
              new THREE.Vector3(x1, y0, fz1),
              new THREE.Vector3(x1, y1, fz1),
              new THREE.Vector3(x0, y1, fz1),
            ],
          });
        }
        if (iz === 0) {
          stickers.push({
            faceIndex: 5,
            colorHex: colors[5],
            localNormal: new THREE.Vector3(0, 0, -1),
            localVerts: [
              new THREE.Vector3(x1, y0, fz0),
              new THREE.Vector3(x0, y0, fz0),
              new THREE.Vector3(x0, y1, fz0),
              new THREE.Vector3(x1, y1, fz0),
            ],
          });
        }

        out.push({ center, stickers });
      }
    }
  }
  return out;
}

function createBaseCubeConvex(halfExtent: number): ConvexPoly {
  const s = halfExtent;
  const defs: Array<{ n: [number, number, number]; v: Array<[number, number, number]>; fi: number }> = [
    { n: [1, 0, 0], v: [[s, -s, s], [s, -s, -s], [s, s, -s], [s, s, s]], fi: 0 },
    { n: [-1, 0, 0], v: [[-s, -s, -s], [-s, -s, s], [-s, s, s], [-s, s, -s]], fi: 1 },
    { n: [0, 1, 0], v: [[-s, s, s], [s, s, s], [s, s, -s], [-s, s, -s]], fi: 2 },
    { n: [0, -1, 0], v: [[-s, -s, -s], [s, -s, -s], [s, -s, s], [-s, -s, s]], fi: 3 },
    { n: [0, 0, 1], v: [[-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]], fi: 4 },
    { n: [0, 0, -1], v: [[s, -s, -s], [-s, -s, -s], [-s, s, -s], [s, s, -s]], fi: 5 },
  ];
  return {
    faces: defs.map((d) => ({
      normal: new THREE.Vector3(...d.n),
      vertices: d.v.map((p) => new THREE.Vector3(...p)),
      faceIndex: d.fi,
    })),
  };
}

function createBaseTetraConvex(radius: number): ConvexPoly {
  const pyraAxes = getAxesForFamily('pyraminx');
  const verts = pyraAxes.map((a) => new THREE.Vector3(...a.normal).multiplyScalar(radius));
  const faceDefs = [
    { idx: [1, 2, 3], fi: 0 },
    { idx: [0, 3, 2], fi: 1 },
    { idx: [0, 1, 3], fi: 2 },
    { idx: [0, 2, 1], fi: 3 },
  ];
  return {
    faces: faceDefs.map((fd) => {
      const pts = fd.idx.map((i) => verts[i].clone());
      const e1 = new THREE.Vector3().subVectors(pts[1], pts[0]);
      const e2 = new THREE.Vector3().subVectors(pts[2], pts[0]);
      const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
      if (n.dot(pts[0]) < 0) {
        n.negate();
        pts.reverse();
      }
      return { vertices: pts, normal: n, faceIndex: fd.fi };
    }),
  };
}

function createBaseDodecaConvex(inradius: number): ConvexPoly {
  const megaAxes = getAxesForFamily('megaminx');
  let poly = createBaseCubeConvex(inradius * 2.5);
  poly.faces.forEach((f) => (f.faceIndex = -1));
  for (let i = 0; i < megaAxes.length; i++) {
    const n = new THREE.Vector3(...megaAxes[i].normal).normalize();
    const clipped = clipPolyhedronByHalfSpace(poly, n, inradius);
    if (clipped) {
      for (const f of clipped.faces) {
        if (f.faceIndex === -1 && f.normal.dot(n) > 0.999) {
          f.faceIndex = i;
        }
      }
      poly = clipped;
    }
  }
  return poly;
}

function polysToMiniTemplates(
  polys: ConvexPoly[],
  palette: string[],
  insetScale: number = 0.84
): MiniPieceTemplate[] {
  return polys
    .map((poly) => {
      const center = computeConvexCenter(poly);
      const stickers: MiniStickerTemplate[] = [];
      for (const face of poly.faces) {
        if (face.faceIndex < 0 || face.vertices.length < 3) continue;
        const faceCentroid = new THREE.Vector3();
        for (const v of face.vertices) faceCentroid.add(v);
        faceCentroid.divideScalar(face.vertices.length);
        const localVerts = face.vertices.map((v) => {
          const shrunk = faceCentroid
            .clone()
            .lerp(v, insetScale)
            .addScaledVector(face.normal, 0.01);
          return shrunk.sub(center);
        });
        stickers.push({
          faceIndex: face.faceIndex,
          colorHex: palette[face.faceIndex % palette.length],
          localNormal: face.normal.clone(),
          localVerts,
        });
      }
      return { center, stickers };
    })
    .filter((p) => p.stickers.length > 0);
}

function buildSlicingTemplate(family: PuzzleFamily, rawSize: number): MiniPieceTemplate[] {
  const n = normalizePuzzleSizeForFamily(family, rawSize);
  if (family === 'cube' || family === 'mirror') {
    return buildCubeOrMirrorTemplate(family, n);
  }

  if (family === 'pyraminx') {
    const R = 1.75;
    let polys: ConvexPoly[] = [createBaseTetraConvex(R)];
    const pyraAxes = getAxesForFamily('pyraminx');
    const minD = -R / 3;
    const maxD = R;
    for (const ax of pyraAxes) {
      const normal = new THREE.Vector3(...ax.normal).normalize();
      for (let k = 1; k < n; k++) {
        const d = maxD - (k / n) * (maxD - minD);
        const nextPolys: ConvexPoly[] = [];
        for (const p of polys) {
          const [neg, pos] = splitPolyhedronByPlane(p, normal, d);
          if (neg && neg.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(neg);
          if (pos && pos.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(pos);
        }
        polys = nextPolys;
      }
    }
    return polysToMiniTemplates(polys, PYRAMINX_COLORS, 0.86);
  }

  if (family === 'skewb') {
    let polys: ConvexPoly[] = [createBaseCubeConvex(1.06)];
    const skewbAxes = getAxesForFamily('skewb');
    const maxD = Math.sqrt(3) * 1.06;
    for (const ax of skewbAxes) {
      const normal = new THREE.Vector3(...ax.normal).normalize();
      for (let k = 1; k < n; k++) {
        const d = maxD - (k / n) * (maxD * 2);
        const nextPolys: ConvexPoly[] = [];
        for (const p of polys) {
          const [neg, pos] = splitPolyhedronByPlane(p, normal, d);
          if (neg && neg.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(neg);
          if (pos && pos.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(pos);
        }
        polys = nextPolys;
      }
    }
    return polysToMiniTemplates(polys, CUBE_COLORS, 0.84);
  }

  if (family === 'axis') {
    let polys: ConvexPoly[] = [createBaseCubeConvex(1.06)];
    const allAxis = getAxesForFamily('axis');
    // Match polyhedronSlicer.ts: 3 mutually orthogonal rotated axes (R, U, F)
    const axisPlanes = [allAxis[0], allAxis[2], allAxis[4]];
    for (const ax of axisPlanes) {
      const normal = new THREE.Vector3(...ax.normal).normalize();
      const maxExtent = 1.06 * (Math.abs(normal.x) + Math.abs(normal.y) + Math.abs(normal.z));
      for (let k = 1; k < n; k++) {
        const d = maxExtent - (k / n) * (maxExtent * 2);
        const nextPolys: ConvexPoly[] = [];
        for (const p of polys) {
          const [neg, pos] = splitPolyhedronByPlane(p, normal, d);
          if (neg && neg.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(neg);
          if (pos && pos.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(pos);
        }
        polys = nextPolys;
      }
    }
    return polysToMiniTemplates(polys, CUBE_COLORS, 0.84);
  }

  // Megaminx: match polyhedronSlicer.ts exact concentric cut distances (visualN 2..6 covers all 1..3 slice rings identically to 7..10)
  const visualN = Math.min(n, 6);
  const inR = 1.24;
  let polys: ConvexPoly[] = [createBaseDodecaConvex(inR)];
  const megaAxes = getAxesForFamily('megaminx');
  const cutDists = getMegaminxCutDistances(visualN, inR);
  for (const ax of megaAxes) {
    const normal = new THREE.Vector3(...ax.normal).normalize();
    for (const d of cutDists) {
      const nextPolys: ConvexPoly[] = [];
      for (const p of polys) {
        const [neg, pos] = splitPolyhedronByPlane(p, normal, d);
        if (neg && neg.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(neg);
        if (pos && pos.faces.some((f) => f.faceIndex >= 0)) nextPolys.push(pos);
      }
      polys = nextPolys;
    }
  }
  return polysToMiniTemplates(polys, MEGAMINX_COLORS, 0.86);
}

export function getEffectiveMiniSize(family: PuzzleFamily, size: number): number {
  const n = normalizePuzzleSizeForFamily(family, size);
  if (family === 'megaminx') return Math.min(n, 6);
  return n;
}

export function createMiniPuzzlePieces(
  family: PuzzleFamily,
  size: number
): MiniPieceRuntime[] {
  const effSize = getEffectiveMiniSize(family, size);
  const key = `${family}:${effSize}`;
  let tpl = templateCache.get(key);
  if (!tpl) {
    tpl = buildSlicingTemplate(family, effSize);
    templateCache.set(key, tpl);
  }
  return tpl.map((p) => ({
    solvedCenter: p.center.clone(),
    pos: p.center.clone(),
    quat: new THREE.Quaternion(),
    stickers: p.stickers,
  }));
}

export function applyMiniMoveToken(
  pieces: MiniPieceRuntime[],
  family: PuzzleFamily,
  size: number,
  move: MoveToken
): void {
  const effSize = getEffectiveMiniSize(family, size);
  const maxDepth = getMaxSliceDepth(family, effSize);
  const clampedMove =
    move.depth <= maxDepth ? move : { ...move, depth: maxDepth };
  applyMoveTokenToRuntimePieces(
    pieces,
    family,
    effSize,
    clampedMove,
    selectSlicePieceIndices
  );
}

/**
 * Creates a mini 3D puzzle pre-scrambled with the exact inverse of `formulaTokens`
 * so the 3D preview shows the scrambled case that executing the formula solves.
 */
export function createPreCaseMiniPuzzlePieces(
  family: PuzzleFamily,
  size: number,
  formulaTokens: MoveToken[]
): MiniPieceRuntime[] {
  const pieces = createMiniPuzzlePieces(family, size);
  if (formulaTokens.length === 0) return pieces;
  const effSize = getEffectiveMiniSize(family, size);
  const setupTokens = invertMoveSequence(family, effSize, formulaTokens);
  for (const tok of setupTokens) {
    applyMiniMoveToken(pieces, family, effSize, tok);
  }
  return pieces;
}

export function projectMiniPiecesToFaces(
  pieces: MiniPieceRuntime[],
  viewQuat: THREE.Quaternion,
  width: number,
  height: number,
  family: PuzzleFamily
): ProjectedMiniFace[] {
  const faces: ProjectedMiniFace[] = [];
  const scaleBase =
    family === 'pyraminx'
      ? Math.min(width, height) * 0.34
      : family === 'mirror'
      ? Math.min(width, height) * 0.28
      : Math.min(width, height) * 0.31;
  const cx = width / 2;
  const cy = height / 2;
  const camDist = 6.2;

  const lightDir = new THREE.Vector3(0.42, 0.72, 0.56).normalize();
  const worldPos = new THREE.Vector3();
  const worldNormal = new THREE.Vector3();

  for (const p of pieces) {
    for (const s of p.stickers) {
      worldNormal
        .copy(s.localNormal)
        .applyQuaternion(p.quat)
        .applyQuaternion(viewQuat)
        .normalize();

      // Backface cull relative to camera at +Z
      if (worldNormal.z <= 0.02) continue;

      const pts: Array<[number, number]> = [];
      let sumZ = 0;
      for (const lv of s.localVerts) {
        worldPos
          .copy(lv)
          .applyQuaternion(p.quat)
          .add(p.pos)
          .applyQuaternion(viewQuat);

        const persp = camDist / Math.max(1.5, camDist - worldPos.z);
        pts.push([cx + worldPos.x * scaleBase * persp, cy - worldPos.y * scaleBase * persp]);
        sumZ += worldPos.z;
      }

      const avgZ = sumZ / s.localVerts.length;
      const ndotl = Math.max(0, worldNormal.dot(lightDir));
      const shade = 0.68 + ndotl * 0.36;

      faces.push({
        points: pts,
        depth: avgZ,
        fillHex: s.colorHex,
        shade,
      });
    }
  }

  faces.sort((a, b) => a.depth - b.depth);
  return faces;
}

export interface StickerCellBinding {
  guidedIndex: number;
  cellId: string;
  row: number;
  col: number;
}

export interface ProjectedScannerFace {
  points: Array<[number, number]>;
  depth: number;
  baseHex: string;
  shade: number;
  guidedIndex: number;
  cellId: string;
  row: number;
  col: number;
}

/**
 * Computes the view quaternion that aims `normal` toward the camera (+Z) with a slight
 * ASolver-style 3/4 tilt so the target face stays squarely centered while showing 3D depth.
 */
export function computeViewQuaternionForNormal(
  normal: [number, number, number],
  tiltX: number = 0.2,
  tiltY: number = -0.22
): THREE.Quaternion {
  const targetN = new THREE.Vector3(...normal).normalize();
  const worldUp =
    Math.abs(targetN.y) > 0.9
      ? new THREE.Vector3(0, 0, targetN.y > 0 ? -1 : 1)
      : new THREE.Vector3(0, 1, 0);
  const faceRight = new THREE.Vector3().crossVectors(worldUp, targetN).normalize();
  const faceUp = new THREE.Vector3().crossVectors(targetN, faceRight).normalize();

  const basisMat = new THREE.Matrix4().makeBasis(faceRight, faceUp, targetN);
  const qFaceToCam = new THREE.Quaternion().setFromRotationMatrix(basisMat).invert().normalize();

  const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tiltX);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tiltY);
  return qPitch.multiply(qYaw).multiply(qFaceToCam).normalize();
}

/**
 * Maps every physical 3D sticker in a solved `MiniPieceRuntime[]` to its corresponding
 * guided face index and 2D diagram cell (`cellId`, `row`, `col`), matching KubikScene's
 * exact face tangent-plane projection across all 6 puzzle families.
 */
export function buildStickerCellBindings(
  pieces: MiniPieceRuntime[],
  guidedFaces: Array<{ normal: [number, number, number] }>,
  cells: Array<{ id: string; row: number; col: number; cx: number; cy: number }>
): Map<string, StickerCellBinding> {
  const bindings = new Map<string, StickerCellBinding>();
  if (pieces.length === 0 || guidedFaces.length === 0 || cells.length === 0) {
    return bindings;
  }

  const tmpNormal = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3();

  guidedFaces.forEach((gf, gIdx) => {
    const targetN = new THREE.Vector3(...gf.normal).normalize();
    const worldUp =
      Math.abs(targetN.y) > 0.9
        ? new THREE.Vector3(0, 0, targetN.y > 0 ? -1 : 1)
        : new THREE.Vector3(0, 1, 0);
    const faceRight = new THREE.Vector3().crossVectors(worldUp, targetN).normalize();
    const faceUp = new THREE.Vector3().crossVectors(targetN, faceRight).normalize();

    const faceStickers: Array<{
      pIdx: number;
      sIdx: number;
      u: number;
      v: number;
    }> = [];

    for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
      const p = pieces[pIdx];
      for (let sIdx = 0; sIdx < p.stickers.length; sIdx++) {
        const s = p.stickers[sIdx];
        tmpNormal.copy(s.localNormal).applyQuaternion(p.quat).normalize();
        if (tmpNormal.dot(targetN) > 0.85) {
          tmpCenter.set(0, 0, 0);
          for (const lv of s.localVerts) tmpCenter.add(lv);
          if (s.localVerts.length > 0) tmpCenter.divideScalar(s.localVerts.length);
          tmpCenter.applyQuaternion(p.quat).add(p.pos);
          faceStickers.push({
            pIdx,
            sIdx,
            u: tmpCenter.dot(faceRight),
            v: tmpCenter.dot(faceUp),
          });
        }
      }
    }

    if (faceStickers.length === 0) return;

    const minU = Math.min(...faceStickers.map((f) => f.u));
    const maxU = Math.max(...faceStickers.map((f) => f.u));
    const minV = Math.min(...faceStickers.map((f) => f.v));
    const maxV = Math.max(...faceStickers.map((f) => f.v));
    const spanU = Math.max(0.001, maxU - minU);
    const spanV = Math.max(0.001, maxV - minV);

    const mappedStickers = faceStickers.map((f) => ({
      ...f,
      sx: faceStickers.length === 1 ? 50 : 6 + ((f.u - minU) / spanU) * 88,
      sy: faceStickers.length === 1 ? 50 : 6 + ((maxV - f.v) / spanV) * 88,
    }));

    const candidates: Array<{ msIdx: number; cIdx: number; dist: number }> = [];
    for (let mi = 0; mi < mappedStickers.length; mi++) {
      const ms = mappedStickers[mi];
      for (let ci = 0; ci < cells.length; ci++) {
        const cell = cells[ci];
        const dx = ms.sx - cell.cx;
        const dy = ms.sy - cell.cy;
        candidates.push({ msIdx: mi, cIdx: ci, dist: dx * dx + dy * dy });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);

    const usedMs = new Set<number>();
    const usedCells = new Set<number>();
    for (const cand of candidates) {
      if (usedMs.has(cand.msIdx) || usedCells.has(cand.cIdx)) continue;
      usedMs.add(cand.msIdx);
      usedCells.add(cand.cIdx);
      const ms = mappedStickers[cand.msIdx];
      const cell = cells[cand.cIdx];
      bindings.set(`${ms.pIdx}:${ms.sIdx}`, {
        guidedIndex: gIdx,
        cellId: cell.id,
        row: cell.row,
        col: cell.col,
      });
    }

    for (let mi = 0; mi < mappedStickers.length; mi++) {
      if (usedMs.has(mi)) continue;
      const ms = mappedStickers[mi];
      let bestCell = cells[0];
      let bestDist = Infinity;
      for (const cell of cells) {
        const d = (ms.sx - cell.cx) ** 2 + (ms.sy - cell.cy) ** 2;
        if (d < bestDist) {
          bestDist = d;
          bestCell = cell;
        }
      }
      bindings.set(`${ms.pIdx}:${ms.sIdx}`, {
        guidedIndex: gIdx,
        cellId: bestCell.id,
        row: bestCell.row,
        col: bestCell.col,
      });
    }
  });

  return bindings;
}

export function projectScannerPiecesToFaces(
  pieces: MiniPieceRuntime[],
  bindings: Map<string, StickerCellBinding>,
  viewQuat: THREE.Quaternion,
  width: number,
  height: number,
  family: PuzzleFamily,
  resolveColorHex: (binding: StickerCellBinding) => string
): ProjectedScannerFace[] {
  const faces: ProjectedScannerFace[] = [];
  const scaleBase =
    family === 'pyraminx'
      ? Math.min(width, height) * 0.29
      : family === 'mirror'
      ? Math.min(width, height) * 0.25
      : family === 'megaminx'
      ? Math.min(width, height) * 0.25
      : Math.min(width, height) * 0.27;
  const cx = width / 2;
  const cy = height / 2;
  const camDist = 6.4;

  const lightDir = new THREE.Vector3(0.32, 0.52, 0.78).normalize();
  const worldPos = new THREE.Vector3();
  const worldNormal = new THREE.Vector3();

  for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
    const p = pieces[pIdx];
    for (let sIdx = 0; sIdx < p.stickers.length; sIdx++) {
      const s = p.stickers[sIdx];
      worldNormal
        .copy(s.localNormal)
        .applyQuaternion(p.quat)
        .applyQuaternion(viewQuat)
        .normalize();

      if (worldNormal.z <= 0.015) continue;

      const pts: Array<[number, number]> = [];
      let sumZ = 0;
      for (const lv of s.localVerts) {
        worldPos
          .copy(lv)
          .applyQuaternion(p.quat)
          .add(p.pos)
          .applyQuaternion(viewQuat);

        const persp = camDist / Math.max(1.5, camDist - worldPos.z);
        pts.push([cx + worldPos.x * scaleBase * persp, cy - worldPos.y * scaleBase * persp]);
        sumZ += worldPos.z;
      }

      const avgZ = sumZ / Math.max(1, s.localVerts.length);
      const ndotl = Math.max(0, worldNormal.dot(lightDir));
      const shade = 0.74 + ndotl * 0.28;
      const binding = bindings.get(`${pIdx}:${sIdx}`) ?? {
        guidedIndex: s.faceIndex,
        cellId: `f-${s.faceIndex}`,
        row: 0,
        col: 0,
      };

      faces.push({
        points: pts,
        depth: avgZ,
        baseHex: resolveColorHex(binding),
        shade,
        guidedIndex: binding.guidedIndex,
        cellId: binding.cellId,
        row: binding.row,
        col: binding.col,
      });
    }
  }

  faces.sort((a, b) => a.depth - b.depth);
  return faces;
}
