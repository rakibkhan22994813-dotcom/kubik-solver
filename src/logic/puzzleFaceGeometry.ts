import { PuzzleFamily } from '../types/kubik';

export type FaceCellRole = 'center' | 'edge' | 'corner' | 'triangle' | 'shard';

export interface FaceCellGeometry {
  id: string;
  row: number;
  col: number;
  /** Polygon vertices in normalized [0..100, 0..100] SVG space */
  points: Array<[number, number]>;
  /** Area-weighted geometric centroid in [0..100, 0..100] space */
  cx: number;
  cy: number;
  /** Fraction (0..0.5) of region width used for RGBA neighborhood sampling */
  sampleRadiusNorm: number;
  role: FaceCellRole;
}

export interface PuzzleFaceGeometry {
  family: PuzzleFamily;
  size: number;
  shapeLabel: string;
  /** Outer silhouette polygon in [0..100, 0..100] SVG space */
  outlinePolygon: Array<[number, number]>;
  cells: FaceCellGeometry[];
  rows: number;
  cols: number;
}

type Pt = [number, number];

function signedPolygonArea(pts: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum * 0.5;
}

function polygonArea(pts: Pt[]): number {
  return Math.abs(signedPolygonArea(pts));
}

/**
 * Area-weighted centroid so trapezoids, kites, triangles, and asymmetric shards
 * place dots and RGBA sampling kernels cleanly inside the interior instead of pulling
 * toward clustered corner vertices.
 */
export function polygonCentroid(pts: Array<[number, number]>): [number, number] {
  if (pts.length === 0) return [50, 50];
  const signedArea = signedPolygonArea(pts);
  if (Math.abs(signedArea) < 1e-4) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of pts) {
      sx += x;
      sy += y;
    }
    return [sx / pts.length, sy / pts.length];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    const cross = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  const factor = 1 / (6 * signedArea);
  return [cx * factor, cy * factor];
}

export function pointsToSvgString(pts: Array<[number, number]>): string {
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

function clipConvexByHalfPlane(
  poly: Pt[],
  nx: number,
  ny: number,
  keepLessOrEqual: boolean,
  rhs: number
): Pt[] {
  if (poly.length === 0) return [];
  const out: Pt[] = [];
  const evalPt = (p: Pt) =>
    keepLessOrEqual ? nx * p[0] + ny * p[1] - rhs : rhs - (nx * p[0] + ny * p[1]);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = evalPt(a);
    const db = evalPt(b);
    const inA = da <= 1e-6;
    const inB = db <= 1e-6;
    if (inA && inB) {
      out.push(b);
    } else if (inA && !inB) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    } else if (!inA && inB) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      out.push(b);
    }
  }
  const dedup: Pt[] = [];
  for (const p of out) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-3) {
      dedup.push(p);
    }
  }
  if (
    dedup.length > 1 &&
    Math.hypot(
      dedup[0][0] - dedup[dedup.length - 1][0],
      dedup[0][1] - dedup[dedup.length - 1][1]
    ) <= 1e-3
  ) {
    dedup.pop();
  }
  return dedup;
}

/**
 * Slices a list of convex polygons along parallel lines perpendicular to `normal`.
 */
function slicePolygonsAlongNormal(
  polys: Pt[][],
  normal: Pt,
  offsets: number[],
  origin: Pt,
  minArea: number = 1.5
): Pt[][] {
  const [nx, ny] = normal;
  const baseProj = nx * origin[0] + ny * origin[1];
  let current = polys;
  for (const offset of offsets) {
    const rhs = baseProj + offset;
    const next: Pt[][] = [];
    for (const p of current) {
      const inner = clipConvexByHalfPlane(p, nx, ny, true, rhs);
      const outer = clipConvexByHalfPlane(p, nx, ny, false, rhs);
      if (inner.length >= 3 && polygonArea(inner) > minArea) next.push(inner);
      if (outer.length >= 3 && polygonArea(outer) > minArea) next.push(outer);
    }
    current = next;
  }
  return current;
}

/**
 * Computes uniform parallel seam channel insets by shifting each edge's half-plane
 * inward by `gap`, falling back cleanly to centroid scaling on acute slivers.
 */
function insetConvexPolygonUniform(poly: Pt[], gap: number): Pt[] {
  if (poly.length < 3 || gap <= 0) return poly;
  const origArea = polygonArea(poly);
  if (origArea < 2) return poly;

  const [cx, cy] = polygonCentroid(poly);
  let clipped = poly;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    // Outward normal pointing away from centroid
    let nx = dy / len;
    let ny = -dx / len;
    if (nx * (cx - a[0]) + ny * (cy - a[1]) > 0) {
      nx = -nx;
      ny = -ny;
    }
    const rhs = nx * a[0] + ny * a[1] - gap;
    clipped = clipConvexByHalfPlane(clipped, nx, ny, true, rhs);
    if (clipped.length < 3) break;
  }

  if (clipped.length >= 3 && polygonArea(clipped) >= origArea * 0.25) {
    return clipped;
  }

  const keepRatio = 0.88;
  return poly.map(([x, y]) => [cx + (x - cx) * keepRatio, cy + (y - cy) * keepRatio]);
}

/**
 * Computes minimum distance from centroid to polygon edges so RGBA sample kernels stay
 * strictly inside small edge/corner stickers without bleeding onto black seams.
 */
function computePolygonSampleRadiusNorm(poly: Pt[], cx: number, cy: number): number {
  let minEdgeDist = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    const dist = Math.abs(dx * (y1 - cy) - (x1 - cx) * dy) / len;
    if (dist < minEdgeDist) minEdgeDist = dist;
  }
  if (!Number.isFinite(minEdgeDist)) return 0.025;
  return Math.max(0.013, Math.min(0.048, (minEdgeDist / 100) * 0.56));
}

function getMirrorAxisWeights(n: number): { xBounds: number[]; yBounds: number[] } {
  const safeN = Math.max(2, Math.min(10, Math.round(n)));
  let cuts: number[] = [];
  if (safeN === 2) {
    cuts = [0];
  } else {
    const innerSpan = Math.min(0.76, 0.24 + (safeN - 3) * 0.085);
    for (let k = 0; k < safeN - 1; k++) {
      cuts.push(-innerSpan + (k / (safeN - 2)) * (innerSpan * 2));
    }
  }
  const scale = safeN === 2 ? 0.94 : Math.max(0.54, 1.0 - (safeN - 3) * 0.065);
  const firstCut = cuts[0];
  const lastCut = cuts[cuts.length - 1];

  const rawX = [firstCut - 0.28 * scale, ...cuts, lastCut + 0.8 * scale];
  const rawY = [firstCut - 0.38 * scale, ...cuts, lastCut + 0.64 * scale];

  const normalize = (arr: number[]) => {
    const min = arr[0];
    const span = Math.max(0.001, arr[arr.length - 1] - min);
    return arr.map((v) => 6 + ((v - min) / span) * 88);
  };

  return {
    xBounds: normalize(rawX),
    yBounds: normalize(rawY).reverse(), // top-to-bottom in SVG Y
  };
}

/**
 * Generates exact real-life 2D face geometry in [0..100] SVG space
 * for Cube, Mirror Cube, Pyraminx, Megaminx, Skewb, and Axis Cube.
 */
export function buildPuzzleFaceGeometry(
  family: PuzzleFamily,
  size: number
): PuzzleFaceGeometry {
  const n = Math.max(2, Math.min(10, Math.round(size)));

  if (family === 'pyraminx') {
    const apex: [number, number] = [50, 7];
    const bl: [number, number] = [6, 89];
    const br: [number, number] = [94, 89];
    const cells: FaceCellGeometry[] = [];
    const lerpPt = (a: [number, number], b: [number, number], t: number): [number, number] => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ];
    const seamGap = n >= 7 ? 0.42 : n >= 5 ? 0.6 : 0.82;

    for (let r = 0; r < n; r++) {
      const tTop = r / n;
      const tBot = (r + 1) / n;
      const leftTop = lerpPt(apex, bl, tTop);
      const rightTop = lerpPt(apex, br, tTop);
      const leftBot = lerpPt(apex, bl, tBot);
      const rightBot = lerpPt(apex, br, tBot);

      const topCount = Math.max(1, r);
      const botCount = r + 1;
      const topPts: Array<[number, number]> = [];
      for (let i = 0; i <= r; i++) {
        topPts.push(r === 0 ? apex : lerpPt(leftTop, rightTop, i / topCount));
      }
      const botPts: Array<[number, number]> = [];
      for (let i = 0; i <= botCount; i++) {
        botPts.push(lerpPt(leftBot, rightBot, i / botCount));
      }

      const rowColCount = 2 * r + 1;
      for (let c = 0; c < rowColCount; c++) {
        let rawPoly: Array<[number, number]>;
        if (c % 2 === 0) {
          const k = c / 2;
          rawPoly = [topPts[k], botPts[k + 1], botPts[k]];
        } else {
          const k = (c - 1) / 2;
          rawPoly = [topPts[k], topPts[k + 1], botPts[k + 1]];
        }
        const poly = insetConvexPolygonUniform(rawPoly, seamGap);
        const [cx, cy] = polygonCentroid(poly);
        cells.push({
          id: `pyra-${r}-${c}`,
          row: r,
          col: c,
          points: poly,
          cx,
          cy,
          sampleRadiusNorm: computePolygonSampleRadiusNorm(poly, cx, cy),
          role: 'triangle',
        });
      }
    }

    return {
      family,
      size: n,
      shapeLabel: `${n}-Layer Triangle`,
      outlinePolygon: [apex, br, bl],
      cells,
      rows: n,
      cols: 2 * n - 1,
    };
  }

  if (family === 'megaminx') {
    const cx0 = 50;
    const cy0 = 52.2;
    const R = 45.2;
    const inR = R * Math.cos(Math.PI / 5);
    const pentVerts: Array<[number, number]> = [];
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      pentVerts.push([cx0 + Math.cos(a) * R, cy0 + Math.sin(a) * R]);
    }

    const midEdge = (k: number, frac = 0.5): [number, number] => {
      const a = pentVerts[k];
      const b = pentVerts[(k + 1) % 5];
      return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
    };

    if (n === 2) {
      // 2x2 Kilominx: 5 corner kites meeting cleanly along straight edge-midpoint rays
      const cells: FaceCellGeometry[] = [];
      for (let k = 0; k < 5; k++) {
        const mPrev = midEdge((k + 4) % 5, 0.5);
        const mNext = midEdge(k, 0.5);
        const rawPoly: Pt[] = [[cx0, cy0], mPrev, pentVerts[k], mNext];
        const poly = insetConvexPolygonUniform(rawPoly, 0.95);
        const [cx, cy] = polygonCentroid(poly);
        cells.push({
          id: `mega2-${k}`,
          row: k < 2 ? 0 : 1,
          col: k % 3,
          points: poly,
          cx,
          cy,
          sampleRadiusNorm: computePolygonSampleRadiusNorm(poly, cx, cy),
          role: 'corner',
        });
      }
      return {
        family,
        size: n,
        shapeLabel: '2-Layer Kilominx Pentagon',
        outlinePolygon: pentVerts,
        cells,
        rows: 2,
        cols: 3,
      };
    }

    // Real-life 3x3+ Megaminx / Gigaminx / Teraminx:
    // Straight parallel chord cuts across the pentagon parallel to all 5 outer edges.
    const edgeNormals: Pt[] = Array.from({ length: 5 }, (_, k) => {
      const a = -Math.PI / 2 + ((k + 0.5) * Math.PI * 2) / 5;
      return [Math.cos(a), Math.sin(a)];
    });

    const cutFracs =
      n >= 6
        ? [0.36, 0.58, 0.79] // 6x6+ Teraminx -> 61 pieces
        : n >= 4
        ? [0.36, 0.69] // 4x4/5x5 Master Kilominx & Gigaminx -> 31 pieces
        : [0.43]; // 3x3 classic Megaminx -> 11 pieces (1 center pentagon + 5 trapezoids + 5 corner kites)

    let rawPolys: Pt[][] = [pentVerts];
    for (let k = 0; k < 5; k++) {
      const offsets = cutFracs.map((f) => f * inR);
      rawPolys = slicePolygonsAlongNormal(rawPolys, edgeNormals[k], offsets, [cx0, cy0], 1.8);
    }

    // Order pieces deterministically top-to-bottom, left-to-right so row/col keys are unique & spatial
    const decorated = rawPolys.map((rawPoly) => {
      const [rawCx, rawCy] = polygonCentroid(rawPoly);
      const centerDist = Math.hypot(rawCx - cx0, rawCy - cy0);
      let touchedOuterEdges = 0;
      for (let k = 0; k < 5; k++) {
        const [nx, ny] = edgeNormals[k];
        const maxProj = Math.max(
          ...rawPoly.map(([px, py]) => nx * (px - cx0) + ny * (py - cy0))
        );
        if (Math.abs(maxProj - inR) <= 0.65) {
          touchedOuterEdges++;
        }
      }
      const role: FaceCellRole =
        centerDist < inR * 0.14
          ? 'center'
          : touchedOuterEdges >= 2
          ? 'corner'
          : 'edge';
      return { rawPoly, rawCx, rawCy, centerDist, role };
    });

    decorated.sort((a, b) => {
      if (Math.abs(a.rawCy - b.rawCy) > 2.2) return a.rawCy - b.rawCy;
      return a.rawCx - b.rawCx;
    });

    // Assign spatial rows cleanly via Y-clustering so interactive keyboard/row layouts stay intuitive
    const rowGroups: Array<typeof decorated> = [];
    for (const item of decorated) {
      const lastGroup = rowGroups[rowGroups.length - 1];
      if (!lastGroup || Math.abs(item.rawCy - lastGroup[0].rawCy) > 5.0) {
        rowGroups.push([item]);
      } else {
        lastGroup.push(item);
      }
    }

    const seamGap = n >= 6 ? 0.56 : n >= 4 ? 0.72 : 0.98;
    const cells: FaceCellGeometry[] = [];
    let maxCols = 1;
    let centerIdx = 0;
    let edgeIdx = 0;
    let cornerIdx = 0;

    rowGroups.forEach((group, rIdx) => {
      group.sort((a, b) => a.rawCx - b.rawCx);
      if (group.length > maxCols) maxCols = group.length;
      group.forEach((item, cIdx) => {
        const poly = insetConvexPolygonUniform(item.rawPoly, seamGap);
        const [cx, cy] = polygonCentroid(poly);
        const id =
          item.role === 'center'
            ? centerIdx++ === 0
              ? 'mega-center'
              : `mega-center-${centerIdx}`
            : item.role === 'corner'
            ? `mega-corner-${cornerIdx++}`
            : `mega-edge-${edgeIdx++}`;
        cells.push({
          id,
          row: rIdx,
          col: cIdx,
          points: poly,
          cx,
          cy,
          sampleRadiusNorm: computePolygonSampleRadiusNorm(poly, cx, cy),
          role: item.role,
        });
      });
    });

    return {
      family,
      size: n,
      shapeLabel: `${n}-Layer Real-Cut Pentagon`,
      outlinePolygon: pentVerts,
      cells,
      rows: rowGroups.length,
      cols: maxCols,
    };
  }

  if (family === 'skewb') {
    const min = 6;
    const max = 94;
    const mid = 50;
    const tl: Pt = [min, min];
    const tr: Pt = [max, min];
    const br: Pt = [max, max];
    const bl: Pt = [min, max];
    const topM: Pt = [mid, min];
    const rightM: Pt = [max, mid];
    const botM: Pt = [mid, max];
    const leftM: Pt = [min, mid];
    const squareOutline: Pt[] = [tl, tr, br, bl];

    const cells: FaceCellGeometry[] = [];
    if (n <= 3) {
      // Classic Skewb: rotated center diamond + 4 corner triangles with uniform diagonal seam channels
      const rawShapes: Array<{ id: string; rawPts: Pt[]; r: number; c: number; role: FaceCellRole }> = [
        { id: 'skewb-tl', rawPts: [tl, topM, leftM], r: 0, c: 0, role: 'corner' },
        { id: 'skewb-tr', rawPts: [topM, tr, rightM], r: 0, c: 2, role: 'corner' },
        { id: 'skewb-center', rawPts: [topM, rightM, botM, leftM], r: 1, c: 1, role: 'center' },
        { id: 'skewb-bl', rawPts: [leftM, botM, bl], r: 2, c: 0, role: 'corner' },
        { id: 'skewb-br', rawPts: [rightM, br, botM], r: 2, c: 2, role: 'corner' },
      ];
      for (const sh of rawShapes) {
        const poly = insetConvexPolygonUniform(sh.rawPts, 0.92);
        const [cx, cy] = polygonCentroid(poly);
        cells.push({
          id: sh.id,
          row: sh.r,
          col: sh.c,
          points: poly,
          cx,
          cy,
          sampleRadiusNorm: computePolygonSampleRadiusNorm(poly, cx, cy),
          role: sh.role,
        });
      }
      return {
        family,
        size: n,
        shapeLabel: 'Diamond Skewb Cut',
        outlinePolygon: squareOutline,
        cells,
        rows: 3,
        cols: 3,
      };
    } else {
      // Master Skewb (4x4+): parallel 45-deg diamond cuts -> inner diamond + 4 edge bands + 4 corner triangles
      const innerR = 24;
      const dInner: Pt[] = [
        [mid, mid - innerR],
        [mid + innerR, mid],
        [mid, mid + innerR],
        [mid - innerR, mid],
      ];
      const dOuter: Pt[] = [topM, rightM, botM, leftM];
      const masterShapes: Array<{ id: string; rawPts: Pt[]; r: number; c: number; role: FaceCellRole }> = [
        { id: 'skewb-tl', rawPts: [tl, topM, leftM], r: 0, c: 0, role: 'corner' },
        { id: 'skewb-band-3', rawPts: [dInner[3], dOuter[3], dOuter[0], dInner[0]], r: 0, c: 1, role: 'edge' },
        { id: 'skewb-tr', rawPts: [topM, tr, rightM], r: 0, c: 2, role: 'corner' },
        { id: 'skewb-band-0', rawPts: [dInner[0], dOuter[0], dOuter[1], dInner[1]], r: 1, c: 2, role: 'edge' },
        { id: 'skewb-center', rawPts: dInner, r: 1, c: 1, role: 'center' },
        { id: 'skewb-band-2', rawPts: [dInner[2], dOuter[2], dOuter[3], dInner[3]], r: 1, c: 0, role: 'edge' },
        { id: 'skewb-bl', rawPts: [leftM, botM, bl], r: 2, c: 0, role: 'corner' },
        { id: 'skewb-band-1', rawPts: [dInner[1], dOuter[1], dOuter[2], dInner[2]], r: 2, c: 1, role: 'edge' },
        { id: 'skewb-br', rawPts: [rightM, br, botM], r: 2, c: 2, role: 'corner' },
      ];
      for (const sh of masterShapes) {
        const poly = insetConvexPolygonUniform(sh.rawPts, 0.8);
        const [cx, cy] = polygonCentroid(poly);
        cells.push({
          id: sh.id,
          row: sh.r,
          col: sh.c,
          points: poly,
          cx,
          cy,
          sampleRadiusNorm: computePolygonSampleRadiusNorm(poly, cx, cy),
          role: sh.role,
        });
      }
      return {
        family,
        size: n,
        shapeLabel: 'Master Diamond Skewb Cut',
        outlinePolygon: squareOutline,
        cells,
        rows: 3,
        cols: 3,
      };
    }
  }

  if (family === 'axis') {
    // Real-life Axis Cube: straight parallel oblique cuts across a square face
    const min = 6;
    const max = 94;
    const sq: Pt[] = [
      [min, min],
      [max, min],
      [max, max],
      [min, max],
    ];
    const ang = (27 * Math.PI) / 180;
    const u1: Pt = [Math.cos(ang), Math.sin(ang)];
    const u2: Pt = [-Math.sin(ang), Math.cos(ang)];

    const offsets = n === 2 ? [0] : [-17.5, 17.5];
    let rawPolys: Pt[][] = [sq];
    rawPolys = slicePolygonsAlongNormal(rawPolys, u1, offsets, [50, 50], 2);
    rawPolys = slicePolygonsAlongNormal(rawPolys, u2, offsets, [50, 50], 2);

    const gridCols = n === 2 ? 2 : 3;
    const sorted = rawPolys
      .map((rawPoly) => {
        const [cx, cy] = polygonCentroid(rawPoly);
        return { rawPoly, cx, cy };
      })
      .sort((a, b) => a.cy - b.cy);

    const cells: FaceCellGeometry[] = [];
    for (let r = 0; r < gridCols; r++) {
      const rowSlice = sorted
        .slice(r * gridCols, (r + 1) * gridCols)
        .sort((a, b) => a.cx - b.cx);
      rowSlice.forEach((item, c) => {
        const poly = insetConvexPolygonUniform(item.rawPoly, 0.85);
        const [cx, cy] = polygonCentroid(poly);
        const isCenter = gridCols === 3 && r === 1 && c === 1;
        const isCorner =
          gridCols === 3 && (r === 0 || r === 2) && (c === 0 || c === 2);
        cells.push({
          id: `ax-${r}-${c}`,
          row: r,
          col: c,
          points: poly,
          cx,
          cy,
          sampleRadiusNorm: computePolygonSampleRadiusNorm(poly, cx, cy),
          role: n === 2 ? 'shard' : isCenter ? 'center' : isCorner ? 'corner' : 'edge',
        });
      });
    }

    return {
      family,
      size: n,
      shapeLabel: 'Oblique Axis Cut',
      outlinePolygon: sq,
      cells,
      rows: gridCols,
      cols: gridCols,
    };
  }

  if (family === 'mirror') {
    const { xBounds, yBounds } = getMirrorAxisWeights(n);
    const cells: FaceCellGeometry[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x0 = xBounds[c];
        const x1 = xBounds[c + 1];
        const y0 = yBounds[r];
        const y1 = yBounds[r + 1];
        const padX = Math.min(1.5, (x1 - x0) * 0.06);
        const padY = Math.min(1.5, (y1 - y0) * 0.06);
        const pts: Array<[number, number]> = [
          [x0 + padX, y0 + padY],
          [x1 - padX, y0 + padY],
          [x1 - padX, y1 - padY],
          [x0 + padX, y1 - padY],
        ];
        const [cx, cy] = polygonCentroid(pts);
        const minFrac = Math.min(x1 - x0, y1 - y0) / 100;
        cells.push({
          id: `mirror-${r}-${c}`,
          row: r,
          col: c,
          points: pts,
          cx,
          cy,
          sampleRadiusNorm: Math.max(0.015, minFrac * 0.2),
          role: r > 0 && r < n - 1 && c > 0 && c < n - 1 ? 'center' : 'edge',
        });
      }
    }

    return {
      family,
      size: n,
      shapeLabel: `${n}×${n} Asymmetric Mirror`,
      outlinePolygon: [[6, 6], [94, 6], [94, 94], [6, 94]],
      cells,
      rows: n,
      cols: n,
    };
  }

  // Standard Cube N x N square grid
  const step = 88 / n;
  const cells: FaceCellGeometry[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x0 = 6 + c * step + 0.8;
      const x1 = 6 + (c + 1) * step - 0.8;
      const y0 = 6 + r * step + 0.8;
      const y1 = 6 + (r + 1) * step - 0.8;
      const pts: Array<[number, number]> = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
      cells.push({
        id: `cube-${r}-${c}`,
        row: r,
        col: c,
        points: pts,
        cx: (x0 + x1) * 0.5,
        cy: (y0 + y1) * 0.5,
        sampleRadiusNorm: Math.max(0.016, (step / 100) * 0.18),
        role: r > 0 && r < n - 1 && c > 0 && c < n - 1 ? 'center' : 'edge',
      });
    }
  }
  return {
    family,
    size: n,
    shapeLabel: `${n}×${n} Square Grid`,
    outlinePolygon: [[6, 6], [94, 6], [94, 94], [6, 94]],
    cells,
    rows: n,
    cols: n,
  };
}
