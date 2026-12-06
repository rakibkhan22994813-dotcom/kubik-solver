import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PuzzleFamily } from '../types/kubik';
import { getAxesForFamily } from '../logic/puzzleNotation';

export interface ConvexPoly {
  faces: Array<{
    vertices: THREE.Vector3[];
    normal: THREE.Vector3;
    faceIndex: number; // >= 0 if original exterior face, -1 if internal cut face
  }>;
}

export interface PuzzlePieceData {
  id: string;
  center: THREE.Vector3;
  solvedCenter: THREE.Vector3;
  bodyGeometry: THREE.BufferGeometry;
  stickerMeshes: Array<{
    tileId: string;
    geometry: THREE.BufferGeometry;
    faceIndex: number;
    solvedColorHex: string;
    localNormal: THREE.Vector3;
  }>;

}

const EPS = 1e-5;

const STANDARD_CUBE_COLORS = [
  '#dc2626', // +X Red
  '#ea580c', // -X Orange
  '#f1f5f9', // +Y White
  '#eab308', // -Y Yellow
  '#16a34a', // +Z Green
  '#2563eb', // -Z Blue
];

const MIRROR_CUBE_COLORS = [
  '#d8dee9', // +X Brushed Silver
  '#cbd5e1', // -X Cool Steel
  '#e2e8f0', // +Y Bright Silver
  '#bfc8d6', // -Y Slate Silver
  '#dbe2eb', // +Z Frost Aluminum
  '#c7d0dd', // -Z Titanium
];

const PYRAMINX_COLORS = [
  '#eab308', // Face 0 Yellow
  '#16a34a', // Face 1 Green
  '#dc2626', // Face 2 Red
  '#2563eb', // Face 3 Blue
];

const MEGAMINX_COLORS = [
  '#f8fafc', // U White
  '#64748b', // D Cool Grey
  '#16a34a', // F Green
  '#2563eb', // B Blue
  '#dc2626', // R Red
  '#fde68a', // DL Cream / Beige
  '#9333ea', // L Purple
  '#f97316', // DR Bright Orange
  '#facc15', // FR Yellow
  '#06b6d4', // BL Cyan
  '#ec4899', // FL Pink
  '#84cc16', // BR Lime
];

function computePolyBounds(poly: ConvexPoly): { center: THREE.Vector3; maxRadius: number } {
  const center = new THREE.Vector3();
  let count = 0;
  for (const f of poly.faces) {
    for (const v of f.vertices) {
      center.add(v);
      count++;
    }
  }
  if (count > 0) center.divideScalar(count);

  let maxR = 0;
  for (const f of poly.faces) {
    for (const v of f.vertices) {
      const r = v.length();
      if (r > maxR) maxR = r;
    }
  }
  return { center, maxRadius: maxR };
}

function sortPolygonVertices(pts: THREE.Vector3[], normal: THREE.Vector3): THREE.Vector3[] {
  if (pts.length < 3) return pts;
  const centroid = new THREE.Vector3();
  for (const p of pts) centroid.add(p);
  centroid.divideScalar(pts.length);

  const u = new THREE.Vector3().subVectors(pts[0], centroid).normalize();
  if (u.lengthSq() < 1e-8) return pts;
  const v = new THREE.Vector3().crossVectors(normal, u).normalize();

  return [...pts].sort((a, b) => {
    const da = new THREE.Vector3().subVectors(a, centroid);
    const db = new THREE.Vector3().subVectors(b, centroid);
    const aa = Math.atan2(da.dot(v), da.dot(u));
    const ab = Math.atan2(db.dot(v), db.dot(u));
    return aa - ab;
  });
}

function dedupePoints(pts: THREE.Vector3[]): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const p of pts) {
    if (!out.some((q) => q.distanceToSquared(p) < 1e-7)) {
      out.push(p);
    }
  }
  return out;
}

/**
 * Clips a convex polyhedron against the half-space dot(p, planeNormal) <= planeDist.
 * Returns null if completely outside, or the clipped ConvexPoly.
 */
export function clipPolyhedronByHalfSpace(
  poly: ConvexPoly,
  planeNormal: THREE.Vector3,
  planeDist: number
): ConvexPoly | null {
  const newFaces: ConvexPoly['faces'] = [];
  const capPoints: THREE.Vector3[] = [];

  for (const face of poly.faces) {
    const verts = face.vertices;
    if (verts.length < 3) continue;

    const dists = verts.map((v) => v.dot(planeNormal) - planeDist);
    const allIn = dists.every((d) => d <= EPS);
    const allOut = dists.every((d) => d >= -EPS);

    if (allOut && dists.some((d) => d > EPS)) {
      continue;
    }
    if (allIn) {
      newFaces.push({
        vertices: verts.map((v) => v.clone()),
        normal: face.normal.clone(),
        faceIndex: face.faceIndex,
      });
      // Collect points lying right on the plane for the cap
      for (let i = 0; i < verts.length; i++) {
        if (Math.abs(dists[i]) <= EPS) {
          capPoints.push(verts[i].clone());
        }
      }
      continue;
    }

    const clipped: THREE.Vector3[] = [];
    for (let i = 0; i < verts.length; i++) {
      const curr = verts[i];
      const next = verts[(i + 1) % verts.length];
      const dc = dists[i];
      const dn = dists[(i + 1) % verts.length];

      const currIn = dc <= EPS;
      const nextIn = dn <= EPS;

      if (currIn) clipped.push(curr.clone());

      if ((dc > EPS && dn < -EPS) || (dc < -EPS && dn > EPS)) {
        const t = dc / (dc - dn);
        const inter = new THREE.Vector3().lerpVectors(curr, next, t);
        clipped.push(inter);
        capPoints.push(inter.clone());
      } else if (Math.abs(dc) <= EPS) {
        capPoints.push(curr.clone());
      }
      if (!currIn && nextIn && Math.abs(dn) <= EPS) {
        capPoints.push(next.clone());
      }
    }

    const deduped = dedupePoints(clipped);
    if (deduped.length >= 3) {
      newFaces.push({
        vertices: deduped,
        normal: face.normal.clone(),
        faceIndex: face.faceIndex,
      });
    }
  }

  if (newFaces.length === 0) return null;

  const uniqueCap = dedupePoints(capPoints);
  if (uniqueCap.length >= 3) {
    const sortedCap = sortPolygonVertices(uniqueCap, planeNormal);
    newFaces.push({
      vertices: sortedCap,
      normal: planeNormal.clone(),
      faceIndex: -1,
    });
  }

  if (newFaces.length < 4) return null;
  return { faces: newFaces };
}

export function splitPolyhedronByPlane(
  poly: ConvexPoly,
  planeNormal: THREE.Vector3,
  planeDist: number
): [ConvexPoly | null, ConvexPoly | null] {
  let minD = Infinity;
  let maxD = -Infinity;
  for (const f of poly.faces) {
    for (const v of f.vertices) {
      const d = v.dot(planeNormal);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
  }
  if (maxD <= planeDist + EPS) return [poly, null];
  if (minD >= planeDist - EPS) return [null, poly];

  const neg = clipPolyhedronByHalfSpace(poly, planeNormal, planeDist);
  const pos = clipPolyhedronByHalfSpace(poly, planeNormal.clone().negate(), -planeDist);
  return [neg, pos];
}

function createBaseCubePoly(halfExtent: number): ConvexPoly {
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

function createBaseTetraPoly(radius: number): ConvexPoly {
  // Vertices aligned with PYRA_AXES normals
  const pyraAxes = getAxesForFamily('pyraminx');
  const verts = pyraAxes.map((a) => new THREE.Vector3(...a.normal).multiplyScalar(radius));
  // Each face is opposite vertex i: indices of other 3 vertices oriented outward
  const faceDefs = [
    { idx: [1, 2, 3], fi: 0 }, // opposite U
    { idx: [0, 3, 2], fi: 1 }, // opposite L
    { idx: [0, 1, 3], fi: 2 }, // opposite R
    { idx: [0, 2, 1], fi: 3 }, // opposite B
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

function createBaseDodecaPoly(inradius: number): ConvexPoly {
  const megaAxes = getAxesForFamily('megaminx');
  let poly = createBaseCubePoly(inradius * 2.5);
  // Reset faceIndex on cube bounds so only dodecahedron cuts get 0..11
  poly.faces.forEach((f) => (f.faceIndex = -1));

  for (let i = 0; i < megaAxes.length; i++) {
    const n = new THREE.Vector3(...megaAxes[i].normal).normalize();
    const clipped = clipPolyhedronByHalfSpace(poly, n, inradius);
    if (clipped) {
      // Tag the newly created cap face with faceIndex = i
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

function buildBufferGeometryFromPoly(poly: ConvexPoly, centerOffset: THREE.Vector3, shrinkScale: number = 0.965): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];

  for (const face of poly.faces) {
    if (face.vertices.length < 3) continue;
    const v0 = face.vertices[0].clone().sub(centerOffset).multiplyScalar(shrinkScale);
    for (let i = 1; i < face.vertices.length - 1; i++) {
      const v1 = face.vertices[i].clone().sub(centerOffset).multiplyScalar(shrinkScale);
      const v2 = face.vertices[i + 1].clone().sub(centerOffset).multiplyScalar(shrinkScale);
      positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
      normals.push(
        face.normal.x, face.normal.y, face.normal.z,
        face.normal.x, face.normal.y, face.normal.z,
        face.normal.x, face.normal.y, face.normal.z
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  return geo;
}

function buildStickerGeometryFromFace(
  face: ConvexPoly['faces'][number],
  centerOffset: THREE.Vector3,
  insetScale: number = 0.84,
  lift: number = 0.014
): THREE.BufferGeometry | null {
  if (face.vertices.length < 3) return null;
  const faceCentroid = new THREE.Vector3();
  for (const v of face.vertices) faceCentroid.add(v);
  faceCentroid.divideScalar(face.vertices.length);

  const shrunkVerts = face.vertices.map((v) =>
    v.clone().lerp(faceCentroid, 1 - insetScale).sub(centerOffset).addScaledVector(face.normal, lift)
  );

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  // Local tangent frame for procedural smart-cube UVs
  const uAxis = new THREE.Vector3().subVectors(shrunkVerts[1], shrunkVerts[0]).normalize();
  const vAxis = new THREE.Vector3().crossVectors(face.normal, uAxis).normalize();

  const localCenter = faceCentroid.clone().sub(centerOffset);
  let maxExtent = 0.01;
  for (const sv of shrunkVerts) {
    const d = sv.distanceTo(localCenter);
    if (d > maxExtent) maxExtent = d;
  }

  const getUv = (p: THREE.Vector3): [number, number] => {
    const rel = p.clone().sub(localCenter);
    return [0.5 + (rel.dot(uAxis) / (maxExtent * 2)), 0.5 + (rel.dot(vAxis) / (maxExtent * 2))];
  };

  const p0 = shrunkVerts[0];
  const uv0 = getUv(p0);
  for (let i = 1; i < shrunkVerts.length - 1; i++) {
    const p1 = shrunkVerts[i];
    const p2 = shrunkVerts[i + 1];
    const uv1 = getUv(p1);
    const uv2 = getUv(p2);

    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    normals.push(
      face.normal.x, face.normal.y, face.normal.z,
      face.normal.x, face.normal.y, face.normal.z,
      face.normal.x, face.normal.y, face.normal.z
    );
    uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

function convertPolysToPieces(
  polys: ConvexPoly[],
  colors: string[],
  family: PuzzleFamily,
  size: number
): PuzzlePieceData[] {
  const pieces: PuzzlePieceData[] = [];
  const gapShrink = family === 'megaminx' ? (size >= 6 ? 0.975 : 0.962) : size >= 7 ? 0.975 : 0.955;
  const stickerInset = family === 'megaminx' ? (size >= 6 ? 0.87 : 0.85) : size >= 7 ? 0.87 : 0.83;

  for (let idx = 0; idx < polys.length; idx++) {
    const poly = polys[idx];
    const exteriorFaces = poly.faces.filter((f) => f.faceIndex >= 0);
    if (exteriorFaces.length === 0) continue; // skip hidden interior pieces

    const { center } = computePolyBounds(poly);
    const bodyGeometry = buildBufferGeometryFromPoly(poly, center, gapShrink);

    const stickerMeshes: PuzzlePieceData['stickerMeshes'] = [];
    for (let fIdx = 0; fIdx < exteriorFaces.length; fIdx++) {
      const f = exteriorFaces[fIdx];
      const sGeo = buildStickerGeometryFromFace(f, center, stickerInset, 0.012);
      if (!sGeo) continue;
      stickerMeshes.push({
        tileId: `${family}-${size}-${idx}-${fIdx}`,
        geometry: sGeo,
        faceIndex: f.faceIndex,
        solvedColorHex: colors[f.faceIndex % colors.length],
        localNormal: f.normal.clone(),
      });
    }

    pieces.push({
      id: `piece-${idx}`,
      center: center.clone(),
      solvedCenter: center.clone(),
      bodyGeometry,
      stickerMeshes,
    });
  }
  return pieces;
}

export function getMirrorCutPlanes(size: number): number[] {
  const n = Math.max(2, Math.min(10, Math.round(size)));
  if (n === 2) return [0];
  const innerSpan = Math.min(0.76, 0.24 + (n - 3) * 0.085);
  const cuts: number[] = [];
  for (let k = 0; k < n - 1; k++) {
    cuts.push(-innerSpan + (k / (n - 2)) * (innerSpan * 2));
  }
  return cuts;
}

export function getMegaminxCutDistances(size: number, inR: number = 1.24): number[] {
  const n = Math.max(2, Math.min(10, Math.round(size)));
  if (n === 2) return [inR * 0.59];
  if (n === 3) return [inR * 0.745];
  const sliceCount = Math.min(3, Math.floor(n / 2));
  const outerD = inR * 0.86;
  const innerD = inR * 0.655;
  const cuts: number[] = [];
  for (let k = 0; k < sliceCount; k++) {
    const t = sliceCount === 1 ? 0.5 : k / (sliceCount - 1);
    cuts.push(outerD - t * (outerD - innerD));
  }
  return cuts;
}

/**
 * Generates exact 3D outer-shell pieces for any puzzle family and size (2..10).
 * Cube and Mirror Cube use grid cubies (with asymmetric slabs for Mirror);
 * Pyraminx, Skewb, Axis, and Megaminx use exact half-space polyhedron slicing.
 */
export function buildPuzzlePieces(family: PuzzleFamily, size: number): PuzzlePieceData[] {
  const n = Math.max(2, Math.min(10, Math.round(size)));

  if (family === 'mirror') {
    const cuts = getMirrorCutPlanes(n);
    const scale = n === 2 ? 0.94 : Math.max(0.54, 1.0 - (n - 3) * 0.065);
    const firstCut = cuts[0];
    const lastCut = cuts[cuts.length - 1];

    const xBounds = [firstCut - 0.28 * scale, ...cuts, lastCut + 0.80 * scale];
    const yBounds = [firstCut - 0.38 * scale, ...cuts, lastCut + 0.64 * scale];
    const zBounds = [firstCut - 0.33 * scale, ...cuts, lastCut + 0.88 * scale];

    const gapRatio = n >= 7 ? 0.945 : 0.925;
    const insetRatio = n >= 7 ? 0.86 : 0.83;
    const pieces: PuzzlePieceData[] = [];

    const faceSpecs: Array<{
      cond: (ix: number, iy: number, iz: number) => boolean;
      faceIndex: number;
      normal: THREE.Vector3;
      rot: [number, number, number];
      dims: (bw: number, bh: number, bd: number) => [number, number, number];
    }> = [
      { cond: (ix) => ix === n - 1, faceIndex: 0, normal: new THREE.Vector3(1, 0, 0), rot: [0, Math.PI / 2, 0], dims: (bw, bh, bd) => [bd, bh, bw] },
      { cond: (ix) => ix === 0, faceIndex: 1, normal: new THREE.Vector3(-1, 0, 0), rot: [0, -Math.PI / 2, 0], dims: (bw, bh, bd) => [bd, bh, bw] },
      { cond: (_ix, iy) => iy === n - 1, faceIndex: 2, normal: new THREE.Vector3(0, 1, 0), rot: [-Math.PI / 2, 0, 0], dims: (bw, bh, bd) => [bw, bd, bh] },
      { cond: (_ix, iy) => iy === 0, faceIndex: 3, normal: new THREE.Vector3(0, -1, 0), rot: [Math.PI / 2, 0, 0], dims: (bw, bh, bd) => [bw, bd, bh] },
      { cond: (_ix, _iy, iz) => iz === n - 1, faceIndex: 4, normal: new THREE.Vector3(0, 0, 1), rot: [0, 0, 0], dims: (bw, bh, bd) => [bw, bh, bd] },
      { cond: (_ix, _iy, iz) => iz === 0, faceIndex: 5, normal: new THREE.Vector3(0, 0, -1), rot: [0, Math.PI, 0], dims: (bw, bh, bd) => [bw, bh, bd] },
    ];

    let idx = 0;
    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        for (let iz = 0; iz < n; iz++) {
          const isOuter = ix === 0 || ix === n - 1 || iy === 0 || iy === n - 1 || iz === 0 || iz === n - 1;
          if (!isOuter) continue;

          const x0 = xBounds[ix];
          const x1 = xBounds[ix + 1];
          const y0 = yBounds[iy];
          const y1 = yBounds[iy + 1];
          const z0 = zBounds[iz];
          const z1 = zBounds[iz + 1];

          const center = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
          const bw = Math.max(0.06, (x1 - x0) * gapRatio);
          const bh = Math.max(0.06, (y1 - y0) * gapRatio);
          const bd = Math.max(0.06, (z1 - z0) * gapRatio);

          const minDim = Math.min(bw, bh, bd);
          const bodyGeometry = new RoundedBoxGeometry(bw, bh, bd, 2, Math.min(0.028, minDim * 0.12));
          const stickerMeshes: PuzzlePieceData['stickerMeshes'] = [];

          for (const fs of faceSpecs) {
            if (!fs.cond(ix, iy, iz)) continue;
            const [sw, sh, depthHalfSrc] = fs.dims(bw, bh, bd);
            const sg = new THREE.PlaneGeometry(sw * insetRatio, sh * insetRatio);
            const euler = new THREE.Euler(...fs.rot);
            sg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler));
            sg.translate(
              fs.normal.x * (depthHalfSrc / 2 + 0.008),
              fs.normal.y * (depthHalfSrc / 2 + 0.008),
              fs.normal.z * (depthHalfSrc / 2 + 0.008)
            );
            stickerMeshes.push({
              tileId: `mirror-${n}-${idx}-${fs.faceIndex}`,
              geometry: sg,
              faceIndex: fs.faceIndex,
              solvedColorHex: MIRROR_CUBE_COLORS[fs.faceIndex],
              localNormal: fs.normal.clone(),
            });
          }

          pieces.push({
            id: `mirror-piece-${idx}`,
            center: center.clone(),
            solvedCenter: center.clone(),
            bodyGeometry,
            stickerMeshes,
          });
          idx++;
        }
      }
    }
    return pieces;
  }

  if (family === 'cube') {
    const totalSize = 2.24;
    const step = totalSize / n;
    const halfSpan = (n - 1) / 2;
    const bodySize = step * (n >= 7 ? 0.95 : 0.925);
    const cornerRadius = bodySize * 0.095;
    const cubeStickerSize = bodySize * (n >= 7 ? 0.86 : 0.83);

    const sharedBodyGeo = new RoundedBoxGeometry(bodySize, bodySize, bodySize, 2, cornerRadius);
    const sharedStickerGeo = new THREE.PlaneGeometry(cubeStickerSize, cubeStickerSize);
    const pieces: PuzzlePieceData[] = [];

    const faceSpecs: Array<{
      cond: (ix: number, iy: number, iz: number) => boolean;
      faceIndex: number;
      normal: THREE.Vector3;
      rot: [number, number, number];
    }> = [
      { cond: (ix) => ix === n - 1, faceIndex: 0, normal: new THREE.Vector3(1, 0, 0), rot: [0, Math.PI / 2, 0] },
      { cond: (ix) => ix === 0, faceIndex: 1, normal: new THREE.Vector3(-1, 0, 0), rot: [0, -Math.PI / 2, 0] },
      { cond: (_ix, iy) => iy === n - 1, faceIndex: 2, normal: new THREE.Vector3(0, 1, 0), rot: [-Math.PI / 2, 0, 0] },
      { cond: (_ix, iy) => iy === 0, faceIndex: 3, normal: new THREE.Vector3(0, -1, 0), rot: [Math.PI / 2, 0, 0] },
      { cond: (_ix, _iy, iz) => iz === n - 1, faceIndex: 4, normal: new THREE.Vector3(0, 0, 1), rot: [0, 0, 0] },
      { cond: (_ix, _iy, iz) => iz === 0, faceIndex: 5, normal: new THREE.Vector3(0, 0, -1), rot: [0, Math.PI, 0] },
    ];

    let idx = 0;
    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        for (let iz = 0; iz < n; iz++) {
          const isOuter = ix === 0 || ix === n - 1 || iy === 0 || iy === n - 1 || iz === 0 || iz === n - 1;
          if (!isOuter) continue;

          const center = new THREE.Vector3(
            (ix - halfSpan) * step,
            (iy - halfSpan) * step,
            (iz - halfSpan) * step
          );
          const activeSpecs = faceSpecs.filter((fs) => fs.cond(ix, iy, iz));
          const stickerMeshes: PuzzlePieceData['stickerMeshes'] = [];

          for (const fs of activeSpecs) {
            const geometry = sharedStickerGeo.clone();
            geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...fs.rot)));
            geometry.translate(
              fs.normal.x * (bodySize / 2 + 0.008),
              fs.normal.y * (bodySize / 2 + 0.008),
              fs.normal.z * (bodySize / 2 + 0.008)
            );
            stickerMeshes.push({
              tileId: `cube-${n}-${idx}-${fs.faceIndex}`,
              geometry,
              faceIndex: fs.faceIndex,
              solvedColorHex: STANDARD_CUBE_COLORS[fs.faceIndex],
              localNormal: fs.normal.clone(),
            });
          }

          pieces.push({
            id: `cube-piece-${idx}`,
            center: center.clone(),
            solvedCenter: center.clone(),
            bodyGeometry: sharedBodyGeo,
            stickerMeshes,
          });
          idx++;
        }
      }
    }
    return pieces;
  }

  if (family === 'pyraminx') {
    let polys: ConvexPoly[] = [createBaseTetraPoly(1.75)];
    const axes = getAxesForFamily('pyraminx');
    // For a tetrahedron of circumradius R, face inradius = R/3, vertex height = R, total height = 4R/3
    const R = 1.75;
    const minD = -R / 3;
    const maxD = R;

    for (const ax of axes) {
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
    return convertPolysToPieces(polys, PYRAMINX_COLORS, family, n);
  }

  if (family === 'skewb') {
    let polys: ConvexPoly[] = [createBaseCubePoly(1.06)];
    const axes = getAxesForFamily('skewb');
    // Distance from origin to cube vertices along tetrahedral (1,1,1)/sqrt(3) is sqrt(3) * 1.06
    const maxD = Math.sqrt(3) * 1.06;
    const minD = -maxD;

    for (const ax of axes) {
      const normal = new THREE.Vector3(...ax.normal).normalize();
      for (let k = 1; k < n; k++) {
        // Classic Skewb (n=2) cuts right through 0; higher n distributes parallel diagonal cuts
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
    return convertPolysToPieces(polys, STANDARD_CUBE_COLORS, family, n);
  }

  if (family === 'axis') {
    let polys: ConvexPoly[] = [createBaseCubePoly(1.06)];
    const allAxis = getAxesForFamily('axis');
    const axes = [allAxis[0], allAxis[2], allAxis[4]]; // 3 mutually orthogonal rotated axes (R, U, F)
    // Max projection of a cube [-1.06, 1.06]^3 onto rotated axis
    for (const ax of axes) {
      const normal = new THREE.Vector3(...ax.normal).normalize();
      const maxExtent =
        1.06 * (Math.abs(normal.x) + Math.abs(normal.y) + Math.abs(normal.z));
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
    return convertPolysToPieces(polys, STANDARD_CUBE_COLORS, family, n);
  }

  // Megaminx: true regular dodecahedron sliced symmetrically along its 12 face normals
  const inR = 1.24;
  let polys: ConvexPoly[] = [createBaseDodecaPoly(inR)];
  const megaAxes = getAxesForFamily('megaminx');
  const cutDists = getMegaminxCutDistances(n, inR);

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
  return convertPolysToPieces(polys, MEGAMINX_COLORS, family, n);
}

/**
 * Selects which pieces belong to a given MoveToken slice based on their current center projections
 * along the move's rotation normal.
 */
export function selectSlicePieceIndices(
  centers: THREE.Vector3[],
  family: PuzzleFamily,
  size: number,
  normal: THREE.Vector3,
  depth: number
): number[] {
  const n = Math.max(2, Math.min(10, Math.round(size)));

  if (family === 'mirror') {
    const cuts = getMirrorCutPlanes(n);
    const eps = 1e-4;
    const minIdx = cuts.length - depth;
    const minProj =
      depth === 1
        ? cuts[cuts.length - 1] + eps
        : minIdx >= 0
        ? cuts[minIdx] + eps
        : -Infinity;
    const maxProj =
      depth === 1 ? Infinity : cuts[cuts.length - depth + 1] - eps;
    const selected: number[] = [];
    for (let i = 0; i < centers.length; i++) {
      const val = centers[i].dot(normal);
      if (val >= minProj && val <= maxProj) {
        selected.push(i);
      }
    }
    return selected;
  }

  if (family === 'cube') {
    const totalSize = 2.24;
    const step = totalSize / n;
    const halfSpan = (n - 1) / 2;
    const targetCoord = (halfSpan - (depth - 1)) * step;
    const tol = step * 0.42;
    const selected: number[] = [];
    for (let i = 0; i < centers.length; i++) {
      if (Math.abs(centers[i].dot(normal) - targetCoord) <= tol) {
        selected.push(i);
      }
    }
    return selected;
  }

  if (family === 'axis') {
    const maxExtent =
      1.06 * (Math.abs(normal.x) + Math.abs(normal.y) + Math.abs(normal.z));
    const upper = maxExtent - ((depth - 1) / n) * (maxExtent * 2);
    const lower = maxExtent - (depth / n) * (maxExtent * 2);
    const eps = 1e-3;
    const selected: number[] = [];
    for (let i = 0; i < centers.length; i++) {
      const val = centers[i].dot(normal);
      if (val <= upper + eps && val >= lower - eps) {
        selected.push(i);
      }
    }
    return selected;
  }

  if (family === 'pyraminx') {
    const R = 1.75;
    const minD = -R / 3;
    const maxD = R;
    const upper = maxD - ((depth - 1) / n) * (maxD - minD);
    const lower = maxD - (depth / n) * (maxD - minD);
    const eps = 1e-3;
    const selected: number[] = [];
    for (let i = 0; i < centers.length; i++) {
      const val = centers[i].dot(normal);
      if (val <= upper + eps && val >= lower - eps) {
        selected.push(i);
      }
    }
    return selected;
  }

  if (family === 'skewb') {
    const maxD = Math.sqrt(3) * 1.06;
    const upper = maxD - ((depth - 1) / n) * (maxD * 2);
    const lower = maxD - (depth / n) * (maxD * 2);
    const eps = 1e-3;
    const selected: number[] = [];
    for (let i = 0; i < centers.length; i++) {
      const val = centers[i].dot(normal);
      if (val <= upper + eps && val >= lower - eps) {
        selected.push(i);
      }
    }
    return selected;
  }

  // Megaminx exact concentric cut thresholds
  const inR = 1.24;
  const cutDists = getMegaminxCutDistances(n, inR);
  const effIdx = Math.max(0, Math.min(cutDists.length - 1, depth - 1));
  const upper = effIdx === 0 ? inR + 0.6 : cutDists[effIdx - 1];
  const lower = cutDists[effIdx];
  const eps = 1e-3;
  const selected: number[] = [];
  for (let i = 0; i < centers.length; i++) {
    const val = centers[i].dot(normal);
    if (val <= upper + eps && val >= lower - eps) {
      selected.push(i);
    }
  }
  return selected;
}
