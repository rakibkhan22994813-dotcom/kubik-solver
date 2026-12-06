import { GlassOccupantType, PuzzleStyle } from '../types/kubik';

export interface GlassOccupantMeta {
  id: GlassOccupantType;
  name: string;
  shortLabel: string;
  desc: string;
}

export const GLASS_OCCUPANT_META: GlassOccupantMeta[] = [
  {
    id: 'alien',
    name: 'Alien (Sci-Fi Gun)',
    shortLabel: 'Alien',
    desc: 'Draws sci-fi blaster from pocket, ricochets laser off glass walls, falls & ponders escape',
  },
  {
    id: 'human',
    name: 'Human Explorer',
    shortLabel: 'Human',
    desc: 'Punches with hands and kicks with feet desperately at inner glass walls',
  },
  {
    id: 'snake',
    name: 'Trapped Serpent',
    shortLabel: 'Snake',
    desc: 'Coils inside glass cube and whips its tail sharply at the walls',
  },
  {
    id: 'elephant',
    name: 'Baby Elephant',
    shortLabel: 'Elephant',
    desc: 'Charges & stomps inner glass enclosure in helpless panic',
  },
  {
    id: 'planet',
    name: 'Ringed Planet',
    shortLabel: 'Planet',
    desc: 'Spinning ringed world with twin moons pulsing against the glass shell',
  },
];

export const ALL_GLASS_OCCUPANTS: GlassOccupantType[] = GLASS_OCCUPANT_META.map(
  (m) => m.id
);

export interface PuzzleStyleMeta {
  id: PuzzleStyle;
  label: string;
  name: string;
  desc: string;
  swatch: string;
}

export const PUZZLE_STYLE_META: PuzzleStyleMeta[] = [
  {
    id: 'classic',
    label: 'Classic',
    name: 'Classic Matte',
    desc: 'Tournament contrast stickers',
    swatch: 'linear-gradient(135deg,#0f172a,#22d3ee)',
  },
  {
    id: 'soft-glow',
    label: 'Soft Glow',
    name: 'Soft Glow',
    desc: 'Calm low-medium pulse glow',
    swatch: 'linear-gradient(135deg,#0891b2,#67e8f9)',
  },
  {
    id: 'crystal-glass',
    label: 'Crystal Glass',
    name: 'Crystal Glass',
    desc: 'Transparent glass with live trapped characters inside',
    swatch: 'linear-gradient(135deg,#1e3a8a,#38bdf8)',
  },
  {
    id: 'circuit',
    label: 'Circuit',
    name: 'Circuit Board',
    desc: 'Etched PCB traces, gold vias & glowing microchips',
    swatch: 'linear-gradient(135deg,#022c22,#f59e0b)',
  },
  {
    id: 'smart-tech',
    label: 'Smart Tech',
    name: 'Smart Tech',
    desc: 'Telemetry sensors, neon & titanium LEDs',
    swatch: 'linear-gradient(135deg,#020617,#06b6d4)',
  },
];

export function normalizeGlassOccupant(raw?: string | null): GlassOccupantType {
  if (raw && (ALL_GLASS_OCCUPANTS as string[]).includes(raw)) {
    return raw as GlassOccupantType;
  }
  return 'alien';
}

export function normalizePuzzleStyle(
  raw?: string | null,
  smartCubeMode?: boolean
): PuzzleStyle {
  if (raw && PUZZLE_STYLE_META.some((s) => s.id === raw)) {
    return raw as PuzzleStyle;
  }
  return smartCubeMode ? 'smart-tech' : 'classic';
}

const VALID_PUZZLE_STYLES = new Set<string>(PUZZLE_STYLE_META.map((s) => s.id));

/**
 * Normalizes single or multi-select puzzle visual styles so users can combine
 * styles like Classic + Soft Glow + Circuit simultaneously.
 */
export function normalizePuzzleStyles(
  rawSingle?: string | null,
  rawList?: unknown,
  smartCubeMode?: boolean
): PuzzleStyle[] {
  const seen = new Set<PuzzleStyle>();
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (typeof item === 'string' && VALID_PUZZLE_STYLES.has(item)) {
        seen.add(item as PuzzleStyle);
      }
    }
  }
  if (seen.size === 0 && rawSingle && VALID_PUZZLE_STYLES.has(rawSingle)) {
    seen.add(rawSingle as PuzzleStyle);
  }
  if (smartCubeMode && !seen.has('smart-tech')) {
    if (seen.size === 0) {
      seen.add('smart-tech');
    }
  }
  if (seen.size === 0) {
    seen.add('classic');
  }
  return Array.from(seen);
}

/**
 * Toggles a style inside an active multi-select style list, always preserving
 * at least one active style.
 */
export function togglePuzzleStyleInList(
  current: PuzzleStyle[],
  target: PuzzleStyle
): PuzzleStyle[] {
  const normalized = normalizePuzzleStyles(undefined, current, false);
  if (normalized.includes(target)) {
    if (normalized.length <= 1) return normalized;
    return normalized.filter((s) => s !== target);
  }
  return [...normalized, target];
}

/**
 * Selects a random interior character for the Crystal Glass puzzle, avoiding
 * repeating the immediate previous character so every new round feels fresh.
 */
export function pickNextRandomGlassOccupant(
  current?: GlassOccupantType | null,
  rng: () => number = Math.random
): GlassOccupantType {
  const pool = current
    ? ALL_GLASS_OCCUPANTS.filter((o) => o !== current)
    : ALL_GLASS_OCCUPANTS;
  const candidates = pool.length > 0 ? pool : ALL_GLASS_OCCUPANTS;
  const clamped = Math.min(0.999999, Math.max(0, rng()));
  const idx = Math.floor(clamped * candidates.length);
  return candidates[idx];
}

/**
 * Crystal Glass only breaks & vanishes its occupant when a genuinely scrambled
 * round is solved (manually or via auto/step solve), never from pre-scramble free-play.
 */
export function shouldTriggerCrystalGlassBreak(
  isCrystalGlassStyle: boolean,
  wasScrambledRound: boolean
): boolean {
  return Boolean(isCrystalGlassStyle && wasScrambledRound);
}
