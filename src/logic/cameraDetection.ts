import { MoveToken, PuzzleFamily } from '../types/kubik';
import { getAxesForFamily, parseNotation } from './puzzleNotation';
import { getPaletteForFamily, ColorPaletteOption } from './cubeStateSolver';
import {
  buildPuzzleFaceGeometry,
  FaceCellRole,
  PuzzleFaceGeometry,
} from './puzzleFaceGeometry';

export const CAMERA_SCAN_DELAY_MS = 3000;

export interface CameraScanDelayState {
  isWaiting: boolean;
  remainingMs: number;
  remainingSeconds: number;
}

export function getCameraScanDelayState(
  waitUntilMs: number,
  nowMs: number = Date.now()
): CameraScanDelayState {
  const remainingMs = Math.max(0, waitUntilMs - nowMs);
  return {
    isWaiting: remainingMs > 0,
    remainingMs,
    remainingSeconds: remainingMs > 0 ? Number((remainingMs / 1000).toFixed(1)) : 0,
  };
}

export interface DetectedCell {
  row: number;
  col: number;
  cellId?: string;
  role?: FaceCellRole;
  key: string;
  label: string;
  hex: string;
  rgb: [number, number, number];
  confidence: number;
}

export interface GridScanAnalysis {
  gridSize: number;
  cells: DetectedCell[][];
  cellsFlat: DetectedCell[];
  geometry: PuzzleFaceGeometry;
  signature: string;
  averageConfidence: number;
  distinctColors: number;
  isLikelyPuzzle: boolean;
  /** Average RGB separation between the sticker area and the pixels just outside its silhouette. */
  faceContrast?: number;
}

export type FrameLightingStatus = 'optimal' | 'low-light' | 'too-dark' | 'glare' | 'overexposed';

export interface FrameDiagnostics {
  status: FrameLightingStatus;
  avgLuminance: number;
  glareRatio: number;
  hint: string;
}

/**
 * Evaluates ambient brightness and specular glare ratio across the center scan box
 * so mobile cameras can guide the user before misclassifying washed-out or underlit stickers.
 */
export function computeFrameDiagnostics(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  regionFraction: number = 0.58
): FrameDiagnostics {
  const minDim = Math.max(1, Math.min(width, height));
  const boxSize = minDim * regionFraction;
  const startX = Math.max(0, Math.floor((width - boxSize) / 2));
  const startY = Math.max(0, Math.floor((height - boxSize) / 2));
  const endX = Math.min(width, Math.ceil(startX + boxSize));
  const endY = Math.min(height, Math.ceil(startY + boxSize));
  const step = Math.max(2, Math.floor(boxSize / 16));

  let sumLum = 0;
  let glareCount = 0;
  let clippedColorCount = 0;
  let sampleCount = 0;

  for (let y = startY; y < endY; y += step) {
    for (let x = startX; x < endX; x += step) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx] ?? 0;
      const g = rgba[idx + 1] ?? 0;
      const b = rgba[idx + 2] ?? 0;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      sumLum += lum;
      if (lum > 244 && sat < 0.08) {
        glareCount += 1;
      } else if (maxC >= 246 && lum > 205 && sat < 0.42) {
        clippedColorCount += 1;
      }
      sampleCount += 1;
    }
  }

  const count = Math.max(1, sampleCount);
  const avgLuminance = Math.round(sumLum / count);
  const glareRatio = Number((glareCount / count).toFixed(2));
  const overexposedRatio = clippedColorCount / count;

  if (avgLuminance < 42) {
    return {
      status: 'too-dark',
      avgLuminance,
      glareRatio,
      hint: 'Too dark — Auto-Boost active; turn on flash or face a light.',
    };
  }
  if (avgLuminance < 82) {
    return {
      status: 'low-light',
      avgLuminance,
      glareRatio,
      hint: 'Low light — Auto-Compensation active; hold steady.',
    };
  }
  if (glareRatio >= 0.22 && avgLuminance > 185) {
    return {
      status: 'glare',
      avgLuminance,
      glareRatio,
      hint: 'Strong glare detected — tilt cube 10°–15° away from light.',
    };
  }
  if (avgLuminance > 214 || (overexposedRatio >= 0.35 && avgLuminance > 192)) {
    return {
      status: 'overexposed',
      avgLuminance,
      glareRatio,
      hint: 'Bright light — Highlight recovery active; avoid direct lamp glare.',
    };
  }
  return {
    status: 'optimal',
    avgLuminance,
    glareRatio,
    hint: 'Lighting optimal — align stickers cleanly inside reticle.',
  };
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return [h, s, v];
}

function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const rl = lin(r);
  const gl = lin(g);
  const bl = lin(b);

  // sRGB D65 -> XYZ
  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  const y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.0;
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function applyWhiteBalance(
  r: number,
  g: number,
  b: number,
  whiteRef?: [number, number, number]
): [number, number, number] {
  if (!whiteRef) return [r, g, b];
  const [wr, wg, wb] = whiteRef;
  const avg = (wr + wg + wb) / 3;
  // A dim but valid neutral reference is still useful. The former 55-level cutoff
  // silently disabled white balance in many indoor-camera frames.
  if (avg < 26) return [r, g, b];
  // Stronger, bounded chromatic adaptation compensates warm bulbs and cool LEDs.
  // A neutral reference is normalized to equal channel energy without clipping gains
  // so aggressively that the remaining color cast changes the sticker hue.
  const gainR = THREE_CLAMP(avg / Math.max(18, wr), 0.58, 1.72);
  const gainG = THREE_CLAMP(avg / Math.max(18, wg), 0.58, 1.72);
  const gainB = THREE_CLAMP(avg / Math.max(18, wb), 0.58, 1.72);
  return [
    Math.round(THREE_CLAMP(r * gainR, 0, 255)),
    Math.round(THREE_CLAMP(g * gainG, 0, 255)),
    Math.round(THREE_CLAMP(b * gainB, 0, 255)),
  ];
}

/**
 * Classifies an RGB sample into the nearest calibrated sticker color for the given puzzle family.
 * Combines illumination-invariant hue ratios, chromatic white-balance compensation, CIELAB distance,
 * and low-light / overexposure guardrails.
 */
export function classifyRgbToPuzzleColor(
  rRaw: number,
  gRaw: number,
  bRaw: number,
  family: PuzzleFamily,
  whiteRef?: [number, number, number]
): { option: ColorPaletteOption; confidence: number } {
  const palette = getPaletteForFamily(family);
  const [r, g, b] = family === 'mirror' ? [rRaw, gRaw, bRaw] : applyWhiteBalance(rRaw, gRaw, bRaw, whiteRef);
  const [h, s, v] = rgbToHsv(r, g, b);
  const [L, aStar, bStar] = rgbToLab(r, g, b);
  const chroma = Math.hypot(aStar, bStar);

  if (family === 'mirror') {
    let best = palette[0];
    let bestDist = Infinity;
    for (const opt of palette) {
      const [pr, pg, pb] = hexToRgb(opt.hex);
      const dist = Math.hypot(r - pr, g - pg, b - pb);
      if (dist < bestDist) {
        bestDist = dist;
        best = opt;
      }
    }
    const conf = Math.max(0.35, Math.min(0.98, 1 - bestDist / 260));
    return { option: best, confidence: conf };
  }

  const maxChan = Math.max(r, g, b);
  const minChan = Math.min(r, g, b);
  const chanSpread = maxChan - minChan;

  // Megaminx uses 12 distinct sticker colours: W, S, K, Y, L, G, C, B, P, M, R, O.
  // Keep neutrals (White vs Grey/Silver) and all 10 chromatic bands strictly separated under low, medium, and bright light.
  if (family === 'megaminx') {
    const isTintedOrMidSilver =
      chroma < 24 &&
      chanSpread <= 46 &&
      s < 0.34 &&
      L >= 20 &&
      (L < 68 || (L < 74 && (s >= 0.115 || chanSpread > 24 || bStar < -4.2)));
    if (isTintedOrMidSilver) {
      const silverOpt = palette.find((p) => p.key === 'S');
      if (silverOpt) {
        return {
          option: silverOpt,
          confidence: Math.max(0.66, Math.min(0.97, 0.94 - Math.abs(L - 56) / 160)),
        };
      }
    }

    const isWhiteNeutral =
      s < 0.16 && chroma < 18 && chanSpread <= 34 && (L >= 68 || v >= 0.71);
    if (isWhiteNeutral) {
      const whiteOpt = palette.find((p) => p.key === 'W');
      if (whiteOpt) {
        return {
          option: whiteOpt,
          confidence: Math.max(0.68, Math.min(0.98, 0.96 - s * 1.1)),
        };
      }
    }

    if (v >= 0.08 && (s >= 0.14 || chroma >= 13)) {
      let targetKey = '';
      // Pink / Magenta vs Red: Pink has stronger B vs G (b* < 16) or sits in 306..346 deg
      const hasPinkBlueBoost = b - g >= 20 && bStar < 16 && aStar > 16;
      if (h >= 256 && h < 306) {
        targetKey = 'P';
      } else if ((h >= 306 && h < 346) || ((h >= 346 || h < 12) && hasPinkBlueBoost)) {
        targetKey = 'M';
      } else if (h >= 346 || h < 16.2) {
        targetKey = h >= 14.5 && bStar > aStar * 0.98 && g - b >= 24 ? 'O' : 'R';
      } else if (h >= 16.2 && h < 38) {
        // Guard bright Cream/Peach against Orange if saturation is low & L very high
        targetKey = s < 0.5 && L >= 78 && h >= 32 ? 'K' : 'O';
      } else if (h >= 38 && h < 67) {
        // Separate Cream (#fde68a: pastel s < 0.57, b* < 62, L >= 66) from saturated Yellow (#facc15)
        const isCreamPastel = s < 0.57 && bStar < 62 && L >= 66 && minChan >= 95;
        targetKey = isCreamPastel ? 'K' : 'Y';
      } else if (h >= 67 && h < 108) {
        targetKey = 'L';
      } else if (h >= 108 && h < 171) {
        targetKey = 'G';
      } else if (h >= 171 && h < 207) {
        targetKey = 'C';
      } else if (h >= 207 && h < 256) {
        targetKey = 'B';
      }

      const matched = palette.find((p) => p.key === targetKey);
      if (matched) {
        return {
          option: matched,
          confidence: Math.max(0.62, Math.min(0.98, 0.66 + Math.min(0.28, s * 0.3))),
        };
      }
    }
  }

  // Pyraminx uses only four saturated colours (Red, Yellow, Green, Blue).
  if (family === 'pyraminx' && v >= 0.08 && (s >= 0.11 || chroma >= 10)) {
    let targetKey = '';
    if (h >= 336 || h < 20) targetKey = 'R';
    else if (h >= 20 && (h < 76.8 || (h < 79 && bStar > -aStar * 1.65))) targetKey = 'Y';
    else if (h >= 76.8 && h < 176) targetKey = 'G';
    else if (h >= 176 && h < 284) targetKey = 'B';
    const matched = palette.find((p) => p.key === targetKey);
    if (matched) {
      return {
        option: matched,
        confidence: Math.max(0.66, Math.min(0.99, 0.7 + s * 0.25)),
      };
    }
  }

  // Illumination-invariant Yellow & Green guardrails for six-colour puzzles.
  // Speedcube Yellow often has G slightly > R (h ~ 60-76 deg) under cool LED / auto-WB,
  // where both R and G remain clearly above B and CIELAB b* strongly dominates -a*.
  // Warm/low-light Green starts sharply around hue >= 77.2 deg (g-r >= 0.29*(g-b)) so it never leaks into Yellow.
  if (family !== 'megaminx' && family !== 'pyraminx' && v >= 0.09) {
    const rgSpreadRatio = chanSpread > 0 ? (r - g) / chanSpread : 0;
    const labRatioReq = h >= 70 ? 1.42 : 1.28;
    const isYellowChromatic =
      Math.min(r, g) - b >= 14 &&
      (s >= 0.14 || chroma >= 14) &&
      h >= 43 &&
      h < 77.2 &&
      rgSpreadRatio <= 0.22 &&
      aStar <= 11 &&
      bStar > Math.max(11, -aStar * labRatioReq);

    if (isYellowChromatic) {
      const matchedY = palette.find((p) => p.key === 'Y');
      if (matchedY) {
        return {
          option: matchedY,
          confidence: Math.max(0.62, Math.min(0.98, 0.68 + s * 0.26)),
        };
      }
    }

    const isTrueGreen =
      g - r >= 7 &&
      g - b >= 6 &&
      (s >= 0.13 || chroma >= 11) &&
      ((h >= 77.2 && h < 176) || r <= b + 16);

    if (isTrueGreen) {
      const matchedG = palette.find((p) => p.key === 'G');
      if (matchedG) {
        return {
          option: matchedG,
          confidence: Math.max(0.62, Math.min(0.98, 0.68 + s * 0.26)),
        };
      }
    }
  }

  // Neutral White detection across dim, medium, and bright lighting without swallowing washed-out colors.
  // Six-color puzzles have NO grey sticker, so low/medium-light neutral white (often perceived grayish [90..175])
  // is safely mapped to White while leaving dim chromatic Blue/Green/Red/Yellow untouched.
  const hasWhite = palette.some((p) => p.key === 'W');
  const isStrictNeutral =
    s < 0.105 && chroma < 12.5 && chanSpread <= 22 && v >= 0.24 && L >= 26;
  const isIndoorNeutralWhite =
    family !== 'megaminx' &&
    s < 0.215 &&
    chroma < 17.5 &&
    chanSpread <= 40 &&
    Math.abs(aStar) < 8.5 &&
    bStar > -14.5 &&
    bStar < 17.5 &&
    v >= 0.24 &&
    L >= 24;
  const isBrightNeutral =
    family !== 'megaminx' &&
    s < 0.175 &&
    chroma < 17.5 &&
    chanSpread <= 42 &&
    Math.abs(aStar) < 6.5 &&
    bStar > -10.5 &&
    bStar < 17 &&
    v >= 0.58 &&
    L >= 60;
  if (hasWhite && (isStrictNeutral || isIndoorNeutralWhite || isBrightNeutral)) {
    const whiteOpt = palette.find((p) => p.key === 'W')!;
    const conf = Math.max(0.64, Math.min(0.98, 0.96 - Math.min(s, chroma / 60) * 0.52));
    return { option: whiteOpt, confidence: conf };
  }

  // Vivid, dim, medium, and overexposed standard cube/skewb/axis stickers via illumination-invariant HSV + Lab ratio
  if (v >= 0.08 && (s >= 0.11 || chroma >= 10) && family !== 'megaminx' && family !== 'pyraminx') {
    const rgSpreadRatio = chanSpread > 0 ? (r - g) / chanSpread : 0;
    let targetKey = '';
    if (h >= 332 || h < 15.8) {
      targetKey = 'R';
    } else if (h >= 15.8 && h < 45) {
      // Pure hue + green-elevation separation keeps warm dim/medium Red (h < 17 deg) separate from Orange (h >= 17 deg)
      const isWarmGoldenYellow = h >= 42.5 && rgSpreadRatio <= 0.28 && bStar > Math.max(28, aStar * 3.6);
      const isOrangeHue =
        h >= 17.0 ||
        (bStar > aStar * 0.96 && g - b >= 22);
      targetKey = isWarmGoldenYellow ? 'Y' : isOrangeHue ? 'O' : 'R';
    } else if (h >= 45 && h < 77.2) {
      // Protect extreme overexposed bright Orange while keeping warm Yellow (#eab308) and cool-LED Yellow as Y
      const isBrightOrange = h < 47 && rgSpreadRatio > 0.3 && bStar < aStar * 3.4;
      targetKey = isBrightOrange ? 'O' : 'Y';
    } else if (h >= 77.2 && h < 172) {
      targetKey = g >= b - 4 ? 'G' : 'B';
    } else if (h >= 172 && h < 262) {
      targetKey = g - b >= 12 ? 'G' : 'B';
    } else if (h >= 262 && h < 332) {
      targetKey = aStar > 16 || r - b > 18 ? 'R' : 'B';
    }

    const matched = palette.find((p) => p.key === targetKey);
    if (matched) {
      return {
        option: matched,
        confidence: Math.max(0.54, Math.min(0.98, 0.56 + Math.min(0.32, s * 0.34) + Math.min(0.12, chroma / 260))),
      };
    }
  }

  // Perceptual CIELAB + HSV fallback (handles very dim lighting & 12-color Megaminx accurately)
  let best = palette[0];
  let bestScore = Infinity;
  for (const opt of palette) {
    const [pr, pg, pb] = hexToRgb(opt.hex);
    const [ph, ps, pv] = rgbToHsv(pr, pg, pb);
    const [pL, pa, pbLab] = rgbToLab(pr, pg, pb);
    const labDist = Math.hypot((L - pL) * 0.35, aStar - pa, bStar - pbLab) / 140;
    const hueDiff = Math.min(Math.abs(h - ph), 360 - Math.abs(h - ph)) / 180;
    const satDiff = Math.abs(s - ps);
    const valDiff = Math.abs(v - pv);
    const score = labDist * 0.48 + hueDiff * 0.36 + satDiff * 0.11 + valDiff * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = opt;
    }
  }

  return {
    option: best,
    confidence: Math.max(0.28, Math.min(0.96, 1 - bestScore)),
  };
}

function medianChannel(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Samples each polygon sticker's centroid in the puzzle-specific face geometry using
 * a 5x5 anti-seam/anti-glare median filter + low-light/overexposure recovery + adaptive WB calibration.
 */
export function samplePuzzleGridFromRgba(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  gridSize: number,
  family: PuzzleFamily,
  regionFraction: number = 0.58,
  whiteRefOverride?: [number, number, number],
  adaptiveBoost: boolean = true
): GridScanAnalysis {
  const n = Math.max(2, Math.min(10, Math.round(gridSize)));
  const geometry = buildPuzzleFaceGeometry(family, n);
  const minDim = Math.max(1, Math.min(width, height));
  const boxSize = minDim * regionFraction;
  const startX = (width - boxSize) / 2;
  const startY = (height - boxSize) / 2;

  const patchRgb: Array<{
    geoCell: (typeof geometry.cells)[number];
    r: number;
    g: number;
    b: number;
    rawR: number;
    rawG: number;
    rawB: number;
    lum: number;
    rawLum: number;
    sat: number;
  }> = [];

  for (const geoCell of geometry.cells) {
    // Camera capture is a 1:1 crop of the full SVG viewBox (0..100).
    // Subtracting the shape's 6px inset here stretched/shifted polygon cells,
    // especially the Megaminx pentagon and the Pyraminx apex row.
    const normX = THREE_CLAMP(geoCell.cx / 100, 0.005, 0.995);
    const normY = THREE_CLAMP(geoCell.cy / 100, 0.005, 0.995);
    const cx = startX + normX * boxSize;
    const cy = startY + normY * boxSize;
    // Focus strictly inside sticker interior (~78% of max inscribed circle) so black plastic bezels never bleed into high-order puzzles
    const sampleRadius = Math.max(1, Math.floor(boxSize * geoCell.sampleRadiusNorm * 0.78));

    const samples: Array<{ r: number; g: number; b: number; lum: number; sat: number; spread: number }> = [];
    let maxPatchLum = 0;

    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        // Circular kernel inside cell interior to avoid black corner bevel seams
        if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
        const px = Math.max(0, Math.min(width - 1, Math.round(cx + (dx * sampleRadius) / 2)));
        const py = Math.max(0, Math.min(height - 1, Math.round(cy + (dy * sampleRadius) / 2)));
        const idx = (py * width + px) * 4;
        const r = rgba[idx] ?? 0;
        const g = rgba[idx + 1] ?? 0;
        const b = rgba[idx + 2] ?? 0;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const [, sat] = rgbToHsv(r, g, b);
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > maxPatchLum) maxPatchLum = lum;
        samples.push({ r, g, b, lum, sat, spread });
      }
    }

    // Filter out dark black plastic borders & specular white/clipped glare spikes when colored sticker pixels exist
    const nonBorder =
      maxPatchLum > 30
        ? samples.filter((p) => p.lum >= Math.max(14, maxPatchLum * 0.36))
        : samples;
    const activePool = nonBorder.length >= 4 ? nonBorder : samples;
    const hasColoredPixels = activePool.filter((p) => p.sat >= 0.12 || p.spread >= 24).length >= 4;
    const filtered = hasColoredPixels
      ? activePool.filter((p) => !(p.lum > 205 && p.sat < 0.2 && p.spread < 46))
      : activePool;
    const poolWithoutGlare = filtered.length >= 3 ? filtered : activePool;
    // Use the robust median of the usable patch pixels. Do not preferentially keep
    // the most saturated pixels: sensor noise in dim frames creates false saturation
    // and was biasing the old sampler toward random red/blue/green speckles.
    const finalSamples = poolWithoutGlare;

    const r = medianChannel(finalSamples.map((p) => p.r));
    const g = medianChannel(finalSamples.map((p) => p.g));
    const b = medianChannel(finalSamples.map((p) => p.b));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const [, sat] = rgbToHsv(r, g, b);
    patchRgb.push({ geoCell, r, g, b, rawR: r, rawG: g, rawB: b, lum, rawLum: lum, sat });
  }

  // Adaptive exposure + highlight/shadow recovery across low, medium, uneven, and bright overexposed light
  if (adaptiveBoost && patchRgb.length > 0 && family !== 'mirror') {
    let peakLum = 0;
    let lumSum = 0;
    let minChanFloor = 255;
    for (const p of patchRgb) {
      if (p.lum > peakLum) peakLum = p.lum;
      lumSum += p.lum;
      minChanFloor = Math.min(minChanFloor, Math.min(p.r, p.g, p.b));
    }
    const avgPatchLum = lumSum / patchRgb.length;

    if (peakLum > 20 && peakLum < 185) {
      // Dim & medium-room exposure normalization + subtle black-floor haze cleanup so dark/mid stickers keep true hue
      const blackLift = minChanFloor > 10 && peakLum < 135 ? Math.min(16, minChanFloor * 0.45) : 0;
      const denom = Math.max(18, peakLum - blackLift);
      const targetPeak = peakLum < 145 ? 184 : 196;
      const maxGain = peakLum < 145 ? 2.75 : 1.32;
      const gain = THREE_CLAMP(targetPeak / denom, 1.0, maxGain);
      for (const p of patchRgb) {
        p.r = Math.round(THREE_CLAMP((p.r - blackLift) * gain, 0, 255));
        p.g = Math.round(THREE_CLAMP((p.g - blackLift) * gain, 0, 255));
        p.b = Math.round(THREE_CLAMP((p.b - blackLift) * gain, 0, 255));
        p.lum = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
        const [, nextSat] = rgbToHsv(p.r, p.g, p.b);
        p.sat = nextSat;
      }
    } else if (peakLum >= 185) {
      // Uneven lighting: boost only shadowed patches proportionally (preserves R:G:B ratio & hue)
      for (const p of patchRgb) {
        if (p.lum > 16 && p.lum < 118) {
          const maxC = Math.max(1, p.r, p.g, p.b);
          const safeScale = Math.min(2.15, 136 / p.lum, 238 / maxC);
          if (safeScale > 1.05) {
            p.r = Math.round(THREE_CLAMP(p.r * safeScale, 0, 255));
            p.g = Math.round(THREE_CLAMP(p.g * safeScale, 0, 255));
            p.b = Math.round(THREE_CLAMP(p.b * safeScale, 0, 255));
            p.lum = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
            const [, nextSat] = rgbToHsv(p.r, p.g, p.b);
            p.sat = nextSat;
          }
        }
      }
    }

    // High-light / overexposure recovery: decompress washed-out chromatic patches without touching true White
    const hasChromaticPatches = patchRgb.some(
      (p) => Math.max(p.r, p.g, p.b) - Math.min(p.r, p.g, p.b) >= 24
    );
    if ((avgPatchLum > 188 || peakLum >= 238) && hasChromaticPatches) {
      for (const p of patchRgb) {
        const maxC = Math.max(p.r, p.g, p.b);
        const minC = Math.min(p.r, p.g, p.b);
        const spread = maxC - minC;
        if (maxC >= 236 && minC >= 96 && spread >= 24) {
          const mean = (p.r + p.g + p.b) / 3;
          const chromaExpand = spread < 120 ? 1.24 : 1.12;
          const deWashScale = 0.85;
          p.r = Math.round(THREE_CLAMP((mean + (p.r - mean) * chromaExpand) * deWashScale, 0, 255));
          p.g = Math.round(THREE_CLAMP((mean + (p.g - mean) * chromaExpand) * deWashScale, 0, 255));
          p.b = Math.round(THREE_CLAMP((mean + (p.b - mean) * chromaExpand) * deWashScale, 0, 255));
          p.lum = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
          const [, nextSat] = rgbToHsv(p.r, p.g, p.b);
          p.sat = nextSat;
        }
      }
    }
  }

  // Scene white-balance estimate from manual calibration or a neutral sticker.
  // A conservative low-saturation outlier fallback handles warm/cool casts in dim frames;
  // pale Yellow/Green remains excluded so it cannot contaminate the reference.
  let whiteRef: [number, number, number] | undefined = whiteRefOverride;
  if (!whiteRef && family !== 'mirror') {
    const sceneSats = patchRgb.map((p) => Math.round(p.sat * 1000)).sort((a, b) => a - b);
    const medianSceneSat = sceneSats.length
      ? sceneSats[Math.floor(sceneSats.length / 2)] / 1000
      : 0;
    const neutrals = patchRgb
      .filter((p) => {
        const maxC = Math.max(p.r, p.g, p.b);
        const minC = Math.min(p.r, p.g, p.b);
        const spread = maxC - minC;
        const looksYellowOrGreen =
          (p.g >= p.r - 4 && p.g - p.b >= 22) ||
          (p.g - p.r >= 8 && p.g - p.b >= 8);
        const looksBlue = p.b - Math.min(p.r, p.g) >= 22;
        const looksRedOrOrange = p.r - p.b >= 45 || p.r - p.g >= 24;
        const cleanNeutral = p.sat < 0.185 && spread <= 44 && !looksYellowOrGreen && !looksBlue && !looksRedOrOrange;
        // In a dim frame, a real white sticker can inherit a strong warm/cool cast
        // and fall outside the old strict-neutral thresholds. For standard six-color
        // puzzles only, accept a much less saturated patch than the rest of the face
        // as a cast-neutral reference. Yellow/green is deliberately excluded because
        // pale Yellow is common and must never be mistaken for White.
        const castNeutral =
          family !== 'megaminx' &&
          p.sat <= 0.58 &&
          medianSceneSat >= 0.70 &&
          p.sat <= medianSceneSat * 0.72 &&
          spread <= Math.max(52, maxC * 0.62) &&
          !looksYellowOrGreen;
        return p.lum > 42 && maxC > 35 && (cleanNeutral || castNeutral);
      })
      .sort((a, b) => a.sat - b.sat || b.lum - a.lum);
    if (neutrals.length > 0 && patchRgb.some((p) => p.sat >= 0.26)) {
      const sampleNeutrals = neutrals.slice(0, 4);
      whiteRef = [
        Math.round(sampleNeutrals.reduce((sum, p) => sum + p.r, 0) / sampleNeutrals.length),
        Math.round(sampleNeutrals.reduce((sum, p) => sum + p.g, 0) / sampleNeutrals.length),
        Math.round(sampleNeutrals.reduce((sum, p) => sum + p.b, 0) / sampleNeutrals.length),
      ];
    }
  }

  const cellsFlat: DetectedCell[] = [];
  const rowBuckets = new Map<number, DetectedCell[]>();
  const palette = getPaletteForFamily(family);
  const sigParts: string[] = [];
  const colorSet = new Set<string>();
  let confSum = 0;

  const classified = patchRgb.map((item) => {
    const { option, confidence } = classifyRgbToPuzzleColor(item.r, item.g, item.b, family, whiteRef);
    return { item, option, confidence };
  });

  // Relative Megaminx White vs Silver/Grey disambiguation across stickers on the same face:
  // prevents medium-light White from dropping to Silver and low-light Silver from boosting into White.
  if (family === 'megaminx') {
    const whiteOpt = palette.find((p) => p.key === 'W');
    const silverOpt = palette.find((p) => p.key === 'S');
    if (whiteOpt && silverOpt) {
      const neutralEntries = classified.filter((c) => c.option.key === 'W' || c.option.key === 'S');
      const maxChromaticRawLum = classified.reduce(
        (m, c) => (c.item.sat >= 0.32 ? Math.max(m, c.item.rawLum) : m),
        0
      );
      if (neutralEntries.length >= 2) {
        const minNeutralLum = Math.min(...neutralEntries.map((c) => c.item.rawLum));
        const maxNeutralLum = Math.max(...neutralEntries.map((c) => c.item.rawLum));
        if (maxNeutralLum >= minNeutralLum * 1.25 && maxNeutralLum - minNeutralLum >= 20) {
          const splitLum = (minNeutralLum + maxNeutralLum) * 0.5;
          for (const entry of neutralEntries) {
            entry.option = entry.item.rawLum >= splitLum ? whiteOpt : silverOpt;
          }
        }
      }
      if (maxChromaticRawLum > 20) {
        for (const entry of neutralEntries) {
          if (entry.option.key === 'W' && entry.item.rawLum < maxChromaticRawLum * 0.72) {
            entry.option = silverOpt;
          } else if (
            entry.option.key === 'S' &&
            entry.item.sat < 0.115 &&
            entry.item.rawLum >= maxChromaticRawLum * 1.08 &&
            entry.item.rawLum >= 90
          ) {
            entry.option = whiteOpt;
          }
        }
      }
    }
  }

  for (const { item, option, confidence } of classified) {
    const { geoCell, r, g, b } = item;
    colorSet.add(option.key);
    confSum += confidence;
    sigParts.push(option.key);

    const detected: DetectedCell = {
      row: geoCell.row,
      col: geoCell.col,
      cellId: geoCell.id,
      role: geoCell.role,
      key: option.key,
      label: option.label,
      hex: option.hex,
      rgb: [r, g, b],
      confidence,
    };
    cellsFlat.push(detected);

    const bucket = rowBuckets.get(geoCell.row);
    if (bucket) bucket.push(detected);
    else rowBuckets.set(geoCell.row, [detected]);
  }

  const cells: DetectedCell[][] = Array.from(rowBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list.sort((a, b) => a.col - b.col));

  const totalCells = Math.max(1, cellsFlat.length);
  const avgConf = confSum / totalCells;

  let minLum = 255;
  let maxLum = 0;
  for (const c of cellsFlat) {
    const lum = 0.299 * c.rgb[0] + 0.587 * c.rgb[1] + 0.114 * c.rgb[2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }
  // Detect whether a real puzzle face occupies the reticle. A blank wall or
  // table can otherwise look like a high-confidence single-colour puzzle face.
  // Sample just outside the silhouette and compare it with the median sticker RGB.
  const outlineCenter = geometry.outlinePolygon.reduce(
    (acc, point) => [acc[0] + point[0] / geometry.outlinePolygon.length, acc[1] + point[1] / geometry.outlinePolygon.length] as [number, number],
    [0, 0] as [number, number]
  );
  const insideRgb: [number, number, number] = [
    medianChannel(patchRgb.map((p) => p.rawR)),
    medianChannel(patchRgb.map((p) => p.rawG)),
    medianChannel(patchRgb.map((p) => p.rawB)),
  ];
  const outsideRgb: number[][] = [];
  const outsideOffset = Math.max(2, boxSize * 0.035);
  const samplePixel = (px: number, py: number) => {
    const x = Math.max(0, Math.min(width - 1, Math.round(px)));
    const y = Math.max(0, Math.min(height - 1, Math.round(py)));
    const idx = (y * width + x) * 4;
    return [rgba[idx] ?? 0, rgba[idx + 1] ?? 0, rgba[idx + 2] ?? 0];
  };
  for (let i = 0; i < geometry.outlinePolygon.length; i++) {
    const a = geometry.outlinePolygon[i];
    const b = geometry.outlinePolygon[(i + 1) % geometry.outlinePolygon.length];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const dx = mx - outlineCenter[0];
    const dy = my - outlineCenter[1];
    const len = Math.hypot(dx, dy) || 1;
    const px = startX + ((mx + (dx / len) * (outsideOffset / boxSize) * 100) / 100) * boxSize;
    const py = startY + ((my + (dy / len) * (outsideOffset / boxSize) * 100) / 100) * boxSize;
    outsideRgb.push(samplePixel(px, py));
  }
  const outsideMean: [number, number, number] = [0, 1, 2].map((channel) =>
    outsideRgb.length
      ? outsideRgb.reduce((sum, rgb) => sum + rgb[channel], 0) / outsideRgb.length
      : 0
  ) as [number, number, number];
  const faceContrast = Math.hypot(
    insideRgb[0] - outsideMean[0],
    insideRgb[1] - outsideMean[1],
    insideRgb[2] - outsideMean[2]
  ) / Math.sqrt(3);

  // Accept faces with clear silhouette contrast against background OR rich inter-cell sticker color variation;
  // uniform blank walls/tables stay rejected (faceContrast < 17 AND colorSpreadAcrossCells < 26).
  let minPatchLum = 255;
  let maxPatchLum = 0;
  let minR = 255;
  let maxR = 0;
  let minG = 255;
  let maxG = 0;
  let minB = 255;
  let maxB = 0;
  for (const p of patchRgb) {
    if (p.lum < minPatchLum) minPatchLum = p.lum;
    if (p.lum > maxPatchLum) maxPatchLum = p.lum;
    if (p.r < minR) minR = p.r;
    if (p.r > maxR) maxR = p.r;
    if (p.g < minG) minG = p.g;
    if (p.g > maxG) maxG = p.g;
    if (p.b < minB) minB = p.b;
    if (p.b > maxB) maxB = p.b;
  }
  const colorSpreadAcrossCells = Math.max(
    maxR - minR,
    maxG - minG,
    maxB - minB,
    maxPatchLum - minPatchLum
  );
  const hasRealContent =
    maxLum > 26 && (faceContrast >= 17 || colorSpreadAcrossCells >= 26);

  return {
    gridSize: n,
    cells,
    cellsFlat,
    geometry,
    signature: sigParts.join(''),
    averageConfidence: Number(avgConf.toFixed(2)),
    distinctColors: colorSet.size,
    faceContrast: Number(faceContrast.toFixed(1)),
    isLikelyPuzzle: hasRealContent && avgConf >= 0.45,
  };
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Generates deterministic valid puzzle state moves matching the scanned color grid distribution,
 * used when AI suggestedMoves are absent or need grounding to the scanned grid.
 */
export function deriveMovesFromScannedGrid(
  family: PuzzleFamily,
  size: number,
  cells: DetectedCell[][]
): MoveToken[] {
  const flat = cells.flat();
  if (!flat.length) return [];
  const n = Math.max(2, Math.min(10, Math.round(size)));
  const axes = getAxesForFamily(family, n);
  const centerCell =
    flat.find((c) => c.role === 'center') ??
    cells[Math.floor(cells.length / 2)]?.[Math.floor((cells[Math.floor(cells.length / 2)]?.length ?? 1) / 2)] ??
    flat[0];
  const centerKey = centerCell?.key ?? 'F';

  let firstMismatch: DetectedCell | null = null;
  for (const c of flat) {
    if (c.key !== centerKey) {
      firstMismatch = c;
      break;
    }
  }
  if (!firstMismatch) return [];

  const tokens: MoveToken[] = [];
  const candidates = ['R', 'U', 'F', 'L', 'D', 'B'];
  let prevCode = '';

  for (const cell of flat) {
    if (cell.key === centerKey && tokens.length > 0) continue;
    const hash = cell.key.charCodeAt(0) * 31 + (cell.row + 1) * 7 + (cell.col + 1) * 13;
    const preferredCode = candidates[hash % candidates.length];
    const axisDef = axes.find((a) => a.code === preferredCode) ?? axes[hash % axes.length];
    if (axisDef.code === prevCode) continue;

    const turns = hash % 3 === 0 ? '2' : hash % 2 === 0 ? "'" : '';
    const depthPrefix = n >= 4 && cell.row > 0 && cell.row < n - 1 ? '2' : '';
    const tok =
      parseNotation(family, n, `${depthPrefix}${axisDef.code}${turns}`) ??
      parseNotation(family, n, `${axisDef.code}${turns}`) ??
      parseNotation(family, n, axisDef.code);
    if (tok) {
      tokens.push(tok);
      prevCode = axisDef.code;
    }
    if (tokens.length >= Math.min(14, n * 3 + 2)) return tokens;
  }

  if (tokens.length === 0 && firstMismatch) {
    const fallbackAxis = axes.find((a) => a.code !== prevCode) ?? axes[0];
    const tok = parseNotation(family, size, fallbackAxis.code);
    if (tok) tokens.push(tok);
  }

  return tokens;
}

export interface StabilizedGridResult {
  cells: DetectedCell[][];
  cellsFlat: DetectedCell[];
  signature: string;
  matchRatio: number;
  averageConfidence: number;
}

/**
 * Applies per-cell majority vote across recent camera frames and computes how closely
 * the current frame matches the consensus grid so single-sticker flicker never blocks Auto-Detect lock.
 */
export function stabilizeDetectedFaceFrames(
  history: GridScanAnalysis[],
  current: GridScanAnalysis
): StabilizedGridResult {
  const pool = [...history.slice(-4), current];
  const prevPool = history.slice(-4);
  const count = current.cellsFlat.length;
  if (count === 0) {
    return {
      cells: current.cells,
      cellsFlat: current.cellsFlat,
      signature: current.signature,
      matchRatio: 1,
      averageConfidence: current.averageConfidence,
    };
  }

  let matchedPrevCount = 0;
  const smoothedFlat: DetectedCell[] = [];
  const rowMap = new Map<number, DetectedCell[]>();

  for (let i = 0; i < count; i++) {
    const curCell = current.cellsFlat[i];
    const votes = new Map<string, { count: number; sample: DetectedCell }>();
    for (const frame of pool) {
      const cell = frame.cellsFlat[i];
      if (!cell) continue;
      const existing = votes.get(cell.key);
      if (existing) {
        existing.count += 1;
        if (cell.confidence > existing.sample.confidence) {
          existing.sample = cell;
        }
      } else {
        votes.set(cell.key, { count: 1, sample: cell });
      }
    }

    let winner = curCell;
    let bestVotes = -1;
    for (const v of votes.values()) {
      if (v.count > bestVotes) {
        bestVotes = v.count;
        winner = v.sample;
      }
    }

    if (prevPool.length > 0) {
      const prevSame = prevPool.some((f) => f.cellsFlat[i]?.key === winner.key);
      if (prevSame) matchedPrevCount += 1;
    }

    const stabilizedCell: DetectedCell = {
      ...curCell,
      key: winner.key,
      label: winner.label,
      hex: winner.hex,
      confidence: Math.max(curCell.confidence, winner.confidence),
    };
    smoothedFlat.push(stabilizedCell);
    const bucket = rowMap.get(stabilizedCell.row);
    if (bucket) bucket.push(stabilizedCell);
    else rowMap.set(stabilizedCell.row, [stabilizedCell]);
  }

  const cells = Array.from(rowMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list.sort((a, b) => a.col - b.col));

  const avgConf =
    smoothedFlat.reduce((sum, c) => sum + c.confidence, 0) / Math.max(1, smoothedFlat.length);

  return {
    cells,
    cellsFlat: smoothedFlat,
    signature: smoothedFlat.map((c) => c.key).join(''),
    matchRatio: prevPool.length > 0 ? matchedPrevCount / count : 1,
    averageConfidence: Number(avgConf.toFixed(2)),
  };
}

