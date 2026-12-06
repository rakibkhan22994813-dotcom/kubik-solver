import { ColorQuotaInfo, GuidedFaceTarget, MoveToken, PuzzleFamily } from '../types/kubik';
import { getAxesForFamily, invertMoveSequence, optimizeMoveSequence } from './puzzleNotation';

export type CubeColorKey = 'W' | 'Y' | 'R' | 'O' | 'B' | 'G' | 'P' | 'C' | 'M' | 'L' | 'K' | 'S' | 'T';

export interface ColorPaletteOption {
  key: CubeColorKey;
  label: string;
  hex: string;
}

export const PUZZLE_PALETTE: ColorPaletteOption[] = [
  { key: 'W', label: 'White', hex: '#f8fafc' },
  { key: 'Y', label: 'Yellow', hex: '#facc15' },
  { key: 'G', label: 'Green', hex: '#22c55e' },
  { key: 'B', label: 'Blue', hex: '#3b82f6' },
  { key: 'R', label: 'Red', hex: '#ef4444' },
  { key: 'O', label: 'Orange', hex: '#f97316' },
  { key: 'P', label: 'Purple', hex: '#a855f7' },
  { key: 'C', label: 'Cyan', hex: '#06b6d4' },
  { key: 'M', label: 'Magenta', hex: '#ec4899' },
  { key: 'L', label: 'Lime', hex: '#84cc16' },
  { key: 'K', label: 'Cream', hex: '#fde68a' },
  { key: 'S', label: 'Silver', hex: '#94a3b8' },
];

export const MIRROR_METALLIC_PALETTE: ColorPaletteOption[] = [
  { key: 'S', label: 'Brushed Silver', hex: '#d8dee9' },
  { key: 'C', label: 'Chrome', hex: '#e2e8f0' },
  { key: 'P', label: 'Platinum', hex: '#cbd5e1' },
  { key: 'T', label: 'Titanium', hex: '#94a3b8' },
  { key: 'G', label: 'Champagne Gold', hex: '#eab308' },
  { key: 'K', label: 'Graphite Steel', hex: '#64748b' },
];

export function getPaletteForFamily(family: PuzzleFamily): ColorPaletteOption[] {
  if (family === 'pyraminx') {
    return PUZZLE_PALETTE.slice(1, 5); // Y, G, B, R
  }
  if (family === 'megaminx') {
    return PUZZLE_PALETTE; // 12 distinct colors
  }
  if (family === 'mirror') {
    return MIRROR_METALLIC_PALETTE;
  }
  return PUZZLE_PALETTE.slice(0, 6); // W, Y, G, B, R, O (cube, skewb, axis)
}

/**
 * Returns the ordered sequence of faces for guided 3D face-by-face painting/scanning.
 * Sequence matches physical cube inspection: Front -> Right -> Back -> Left -> Top -> Bottom.
 */
export function getGuidedScanFaces(family: PuzzleFamily): GuidedFaceTarget[] {
  if (family === 'pyraminx') {
    const axes = getAxesForFamily('pyraminx');
    // Pyraminx vertices in PUZZLE_AXES are U(0), L(1), R(2), B(3).
    // Each exterior triangle face is opposite its corresponding vertex, so its outward normal is -vertexNormal:
    // faceIndex 3 -> Front (-B), faceIndex 1 -> Right (-L), faceIndex 2 -> Left (-R), faceIndex 0 -> Bottom (-U).
    const neg = (idx: number): [number, number, number] => {
      const n = axes[idx]?.normal ?? [0, 0, 1];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      return [-n[0] / len, -n[1] / len, -n[2] / len];
    };
    return [
      {
        faceIndex: 3,
        label: 'Front',
        shortCode: 'F',
        normal: neg(3),
        hint: 'Hold your Pyraminx with one flat triangle facing the camera first.',
      },
      {
        faceIndex: 1,
        label: 'Right',
        shortCode: 'R',
        normal: neg(1),
        hint: 'Rotate left to scan the Right triangle face.',
      },
      {
        faceIndex: 2,
        label: 'Left',
        shortCode: 'L',
        normal: neg(2),
        hint: 'Rotate right to scan the Left triangle face.',
      },
      {
        faceIndex: 0,
        label: 'Bottom',
        shortCode: 'D',
        normal: neg(0),
        hint: 'Tilt upward to scan the Bottom base face.',
      },
    ];
  }

  if (family === 'megaminx') {
    const axes = getAxesForFamily('megaminx');
    // Side-by-side continuous Hamiltonian ring tour across all 12 pentagonal faces:
    // Upper ring (F -> R -> BR -> BL) -> Top (U) -> Upper Left (L) -> Lower ring (FL -> FR -> DR -> B -> DL) -> Bottom (D).
    // Every consecutive pair shares an edge (63.4 deg dihedral, dot = +0.447) — never an opposite 180 deg flip.
    const megaSideBySideOrder: Array<{ code: string; label: string }> = [
      { code: 'F', label: 'Front' },
      { code: 'R', label: 'Upper Right' },
      { code: 'BR', label: 'Back Right' },
      { code: 'BL', label: 'Back Left' },
      { code: 'U', label: 'Top' },
      { code: 'L', label: 'Upper Left' },
      { code: 'FL', label: 'Front Left' },
      { code: 'FR', label: 'Front Right' },
      { code: 'DR', label: 'Lower Right' },
      { code: 'B', label: 'Back' },
      { code: 'DL', label: 'Lower Left' },
      { code: 'D', label: 'Bottom' },
    ];
    return megaSideBySideOrder.map((entry, stepIdx) => {
      const axisIdx = axes.findIndex((a) => a.code === entry.code);
      const axis = axes[axisIdx] ?? axes[stepIdx];
      return {
        faceIndex: axisIdx >= 0 ? axisIdx : stepIdx,
        label: entry.label,
        shortCode: axis.code,
        normal: axis.normal,
        hint: `Rotate side-by-side to ${entry.label} (${axis.code}) face ${stepIdx + 1} of 12.`,
      };
    });
  }

  // Side-by-side 6-face tour: Front -> Right -> Back -> Top -> Left -> Bottom
  // Every consecutive pair is an exact 90 deg adjacent turn (dot === 0, never a 180 deg opposite flip).
  // Matching polyhedronSlicer faceIndex assignment: 0:R(+X), 1:L(-X), 2:U(+Y), 3:D(-Y), 4:F(+Z), 5:B(-Z)
  return [
    {
      faceIndex: 4,
      label: 'Front Face',
      shortCode: 'F',
      normal: [0, 0, 1],
      hint: 'Hold your physical cube comfortably and scan or paint the Front face first.',
    },
    {
      faceIndex: 0,
      label: 'Right Face',
      shortCode: 'R',
      normal: [1, 0, 0],
      hint: 'Turn 90° left side-by-side to the Right face.',
    },
    {
      faceIndex: 5,
      label: 'Back Face',
      shortCode: 'B',
      normal: [0, 0, -1],
      hint: 'Turn 90° left side-by-side to the Back face.',
    },
    {
      faceIndex: 2,
      label: 'Top Face',
      shortCode: 'U',
      normal: [0, 1, 0],
      hint: 'Tilt 90° forward side-by-side to the Top (Up) face.',
    },
    {
      faceIndex: 1,
      label: 'Left Face',
      shortCode: 'L',
      normal: [-1, 0, 0],
      hint: 'Turn 90° side-by-side to the Left face.',
    },
    {
      faceIndex: 3,
      label: 'Bottom Face',
      shortCode: 'D',
      normal: [0, -1, 0],
      hint: 'Tilt 90° up side-by-side to finish on the Bottom (Down) face.',
    },
  ];
}

/**
 * Computes remaining sticker quota per palette color (plus any user-defined custom colors)
 * so swatches can show live counts and checkmarks.
 */
export function computeColorQuotaCounts(
  family: PuzzleFamily,
  size: number,
  tileColors: Record<string, string | null>,
  customColors: string[] = []
): ColorQuotaInfo[] {
  const palette = getPaletteForFamily(family);
  const entries = Object.entries(tileColors);
  const expectedFaces = family === 'pyraminx' ? 4 : family === 'megaminx' ? 12 : 6;
  const fallbackPerFace =
    family === 'pyraminx'
      ? size * size
      : family === 'skewb'
      ? 5
      : family === 'megaminx'
      ? 11
      : size * size;
  const expectedPerFace =
    entries.length > 0 ? Math.max(1, Math.round(entries.length / expectedFaces)) : fallbackPerFace;

  const usageByHex = new Map<string, number>();
  for (const [, hex] of entries) {
    if (!hex) continue;
    const norm = hex.toLowerCase();
    usageByHex.set(norm, (usageByHex.get(norm) ?? 0) + 1);
  }

  const baseQuotas: ColorQuotaInfo[] = palette.map((opt) => {
    const used = usageByHex.get(opt.hex.toLowerCase()) ?? 0;
    const remaining = Math.max(0, expectedPerFace - used);
    return {
      key: opt.key,
      label: opt.label,
      hex: opt.hex,
      used,
      expected: expectedPerFace,
      remaining,
      complete: used === expectedPerFace && entries.length > 0,
    };
  });

  const seenHex = new Set(baseQuotas.map((q) => q.hex.toLowerCase()));
  customColors.forEach((rawHex, idx) => {
    const norm = rawHex.trim().toLowerCase();
    if (!norm || seenHex.has(norm)) return;
    seenHex.add(norm);
    const used = usageByHex.get(norm) ?? 0;
    const remaining = Math.max(0, expectedPerFace - used);
    baseQuotas.push({
      key: `CUSTOM_${idx + 1}`,
      label: `Custom`,
      hex: norm,
      used,
      expected: expectedPerFace,
      remaining,
      complete: used === expectedPerFace && entries.length > 0,
    });
  });

  return baseQuotas;
}

/**
 * Extracts the unique hex colors actually used in a scanned puzzle (preserving first-seen order),
 * checking both scanned faces and live painted tile states so the side swatch strip reflects real colors.
 */
export function extractUsedInspectionColors(
  scannedFaces: Array<{ hexGrid?: string[][]; cellColors?: Record<string, string> }>,
  liveTileMap?: Record<string, string | null>
): Array<{ key: string; hex: string }> {
  const seen = new Set<string>();
  const out: Array<{ key: string; hex: string }> = [];

  const pushHex = (raw?: string | null) => {
    if (!raw) return;
    const norm = raw.trim().toLowerCase();
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    out.push({ key: `c-${out.length + 1}`, hex: raw });
  };

  if (liveTileMap && Object.keys(liveTileMap).length > 0) {
    for (const val of Object.values(liveTileMap)) {
      pushHex(val);
    }
  }

  for (const face of scannedFaces) {
    if (face.cellColors) {
      for (const hex of Object.values(face.cellColors)) {
        pushHex(hex);
      }
    }
    if (face.hexGrid) {
      for (const row of face.hexGrid) {
        for (const hex of row) {
          pushHex(hex);
        }
      }
    }
  }

  return out;
}

/**
 * Validates whether all tiles in Color Mode have been painted and counts match balanced face expectations.
 */
export function validatePaintedStickers(
  family: PuzzleFamily,
  size: number,
  tileColors: Record<string, string | null>
): { valid: boolean; missingCount: number; message: string } {
  const entries = Object.entries(tileColors);
  const missingCount = entries.filter(([, color]) => !color).length;
  if (entries.length === 0) {
    return { valid: false, missingCount: 0, message: 'No puzzle tiles found.' };
  }
  if (missingCount > 0) {
    return {
      valid: false,
      missingCount,
      message: `${missingCount} unpainted tile${missingCount === 1 ? '' : 's'} remaining. Paint every face before solving.`,
    };
  }

  // Check equal color counts per face on standard symmetric puzzles
  const counts = new Map<string, number>();
  for (const [, c] of entries) {
    if (!c) continue;
    const norm = c.toLowerCase();
    counts.set(norm, (counts.get(norm) ?? 0) + 1);
  }
  const expectedFaces = family === 'pyraminx' ? 4 : family === 'megaminx' ? 12 : 6;
  const expectedPerFace = Math.round(entries.length / expectedFaces);
  if (counts.size !== expectedFaces) {
    return {
      valid: false,
      missingCount: 0,
      message: `All tiles painted (${counts.size} colors). Balanced standard solves use ${expectedFaces} colors, or solve with your custom palette now.`,
    };
  }
  for (const [color, count] of counts.entries()) {
    if (count !== expectedPerFace) {
      return {
        valid: false,
        missingCount: 0,
        message: `Color ${color} appears ${count} times (expected ${expectedPerFace} for balanced ${size}×${size}), or launch directly.`,
      };
    }
  }

  return { valid: true, missingCount: 0, message: 'Puzzle state verified and ready.' };
}

/**
 * Computes the optimal solve sequence from the current puzzle history.
 * Applies inverse reversal followed by algebraic cancellation and parallel-slice reduction.
 */
export function computeSolveSequenceFromHistory(
  family: PuzzleFamily,
  size: number,
  appliedMoves: MoveToken[]
): MoveToken[] {
  if (appliedMoves.length === 0) return [];
  const simplifiedHistory = optimizeMoveSequence(family, size, appliedMoves);
  const reversed = invertMoveSequence(family, size, simplifiedHistory);
  return optimizeMoveSequence(family, size, reversed);
}

export interface ScanMistakeDetail {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  affectedFaceIndices: number[];
}

export interface MultiFaceScanValidation {
  complete: boolean;
  valid: boolean;
  expectedFaces: number;
  scannedCount: number;
  expectedPerColor: number;
  colorCounts: Record<string, number>;
  mistakes: ScanMistakeDetail[];
}

/**
 * Validates a full multi-face scan across all faces of a puzzle:
 * checks face completeness, color-count balance per face/color, distinct color count,
 * and duplicate center colors on fixed-center puzzles.
 */
export function validateMultiFaceScan(
  family: PuzzleFamily,
  size: number,
  scannedFaces: Array<{
    faceIndex: number;
    shortCode?: string;
    label?: string;
    hexGrid: string[][];
    cellColors: Record<string, string>;
  }>
): MultiFaceScanValidation {
  const n = Math.max(2, Math.min(10, Math.round(size)));
  const expectedFaces = family === 'pyraminx' ? 4 : family === 'megaminx' ? 12 : 6;
  const guided = getGuidedScanFaces(family);
  const palette = getPaletteForFamily(family);
  const hexToLabel = new Map<string, string>();
  for (const opt of palette) {
    hexToLabel.set(opt.hex.toLowerCase(), opt.label);
  }

  const mistakes: ScanMistakeDetail[] = [];
  const scannedSet = new Set(scannedFaces.map((f) => f.faceIndex));
  const missingFaces = guided
    .map((gf, idx) => ({ gf, idx }))
    .filter(({ idx }) => !scannedSet.has(idx));

  if (missingFaces.length > 0) {
    mistakes.push({
      id: 'missing-faces',
      severity: 'error',
      message: `${missingFaces.length} face${missingFaces.length === 1 ? '' : 's'} left to scan (${missingFaces
        .map((m) => m.gf.shortCode)
        .join(', ')}).`,
      affectedFaceIndices: missingFaces.map((m) => m.idx),
    });
  }

  // Count stickers per color across all scanned faces (deduped cleanly via hexGrid)
  const colorCounts: Record<string, number> = {};
  const colorFaceMap = new Map<string, Set<number>>();
  let totalStickers = 0;

  // Fixed-center check (odd-order cubes/mirror/axis, skewb, megaminx)
  const hasFixedCenter =
    family === 'skewb' ||
    family === 'megaminx' ||
    ((family === 'cube' || family === 'mirror' || family === 'axis') &&
      n % 2 === 1);
  const centerByColor = new Map<string, number[]>();

  for (const face of scannedFaces) {
    const flatHexes = face.hexGrid.flat().filter(Boolean);
    totalStickers += flatHexes.length;
    for (const rawHex of flatHexes) {
      const hex = rawHex.toLowerCase();
      colorCounts[hex] = (colorCounts[hex] ?? 0) + 1;
      const fSet = colorFaceMap.get(hex) ?? new Set<number>();
      fSet.add(face.faceIndex);
      colorFaceMap.set(hex, fSet);
    }

    if (hasFixedCenter && face.hexGrid.length > 0) {
      const midRow = face.hexGrid[Math.floor(face.hexGrid.length / 2)] ?? [];
      const centerHex =
        face.cellColors?.['mega-center'] ||
        face.cellColors?.['skewb-center'] ||
        face.cellColors?.center ||
        midRow[Math.floor(midRow.length / 2)] ||
        '';
      if (centerHex) {
        const normCenter = centerHex.toLowerCase();
        const arr = centerByColor.get(normCenter) ?? [];
        arr.push(face.faceIndex);
        centerByColor.set(normCenter, arr);
      }
    }
  }

  const expectedPerColor =
    scannedFaces.length > 0
      ? Math.max(
          1,
          Math.round(totalStickers / Math.max(1, scannedFaces.length))
        )
      : family === 'skewb'
      ? 5
      : family === 'megaminx'
      ? 11
      : n * n;

  const complete = missingFaces.length === 0 && scannedFaces.length >= expectedFaces;

  if (complete) {
    // Check duplicate centers on fixed-center puzzles
    for (const [cHex, faceIndices] of centerByColor.entries()) {
      if (faceIndices.length > 1) {
        const cName = hexToLabel.get(cHex) ?? cHex;
        const codes = faceIndices
          .map((i) => guided[i]?.shortCode ?? `#${i + 1}`)
          .join(' & ');
        mistakes.push({
          id: `dup-center-${cHex}`,
          severity: 'error',
          message: `Duplicate ${cName} center detected on faces ${codes}. Each face must have a unique center color.`,
          affectedFaceIndices: faceIndices,
        });
      }
    }

    const distinctColors = Object.keys(colorCounts);
    if (distinctColors.length !== expectedFaces) {
      mistakes.push({
        id: 'distinct-color-count',
        severity: 'error',
        message: `Detected ${distinctColors.length} colors across ${expectedFaces} faces (expected ${expectedFaces} unique colors).`,
        affectedFaceIndices: Array.from(
          new Set(distinctColors.flatMap((c) => Array.from(colorFaceMap.get(c) ?? [])))
        ),
      });
    }

    for (const [cHex, count] of Object.entries(colorCounts)) {
      if (count !== expectedPerColor) {
        const cName = hexToLabel.get(cHex) ?? cHex;
        const diff = count - expectedPerColor;
        const diffText =
          diff > 0 ? `+${diff} extra` : `${Math.abs(diff)} missing`;
        mistakes.push({
          id: `count-${cHex}`,
          severity: 'error',
          message: `${cName}: ${count}/${expectedPerColor} stickers (${diffText}). Tap any face chip & cell to fix.`,
          affectedFaceIndices: Array.from(colorFaceMap.get(cHex) ?? []),
        });
      }
    }
  }

  return {
    complete,
    valid: complete && mistakes.length === 0,
    expectedFaces,
    scannedCount: scannedFaces.length,
    expectedPerColor,
    colorCounts,
    mistakes,
  };
}

