import { MoveToken, PuzzleFamily, PuzzleHistoryRecord } from '../types/kubik';
import { normalizePuzzleSizeForFamily, parseFormulaString } from './puzzleNotation';
import { formatSecondsOnly } from './scannedPuzzleSolver';

export const HISTORY_STORAGE_KEY = 'kubik_history_v1';
export const MAX_HISTORY_RECORDS = 200;

const FAMILY_LABELS: Record<PuzzleFamily, string> = {
  cube: 'Cube',
  mirror: 'Mirror Cube',
  pyraminx: 'Pyraminx',
  megaminx: 'Megaminx',
  skewb: 'Skewb',
  axis: 'Axis Cube',
};

export function formatPuzzleLabel(family: PuzzleFamily, size: number): string {
  const safeSize = normalizePuzzleSizeForFamily(family, size);
  const label = FAMILY_LABELS[family] ?? family;
  return `${safeSize}×${safeSize} ${label}`;
}

export function formatHistoryTimeSeconds(timeMs: number | null | undefined): string {
  if (typeof timeMs !== 'number' || !Number.isFinite(timeMs) || timeMs <= 0) {
    return '—';
  }
  return formatSecondsOnly(timeMs);
}

export function createScrambleHistoryEntry(input: {
  id?: string;
  timestamp?: string;
  family: PuzzleFamily;
  size: number;
  scrambleNotation: string[];
}): PuzzleHistoryRecord {
  const safeSize = normalizePuzzleSizeForFamily(input.family, input.size);
  const cleanScramble = input.scrambleNotation.map((s) => s.trim()).filter(Boolean);
  return {
    id: input.id ?? `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: input.timestamp ?? new Date().toISOString(),
    family: input.family,
    size: safeSize,
    puzzleLabel: formatPuzzleLabel(input.family, safeSize),
    scrambleNotation: cleanScramble,
    solveNotation: [],
    scrambleText: cleanScramble.length > 0 ? cleanScramble.join(' ') : '—',
    solveText: '—',
    steps: null,
    timeMs: null,
    status: 'scrambled',
  };
}

export function appendHistoryRecord(
  records: PuzzleHistoryRecord[],
  entry: PuzzleHistoryRecord
): PuzzleHistoryRecord[] {
  const filtered = records.filter((r) => r.id !== entry.id);
  return [entry, ...filtered].slice(0, MAX_HISTORY_RECORDS);
}

export function completeSolveHistoryEntry(
  records: PuzzleHistoryRecord[],
  activeHistoryId: string | null,
  input: {
    family: PuzzleFamily;
    size: number;
    scrambleNotation: string[];
    solveNotation: string[];
    steps?: number;
    timeMs: number;
  }
): PuzzleHistoryRecord[] {
  const cleanSolve = input.solveNotation.map((s) => s.trim()).filter(Boolean);
  const effectiveSteps = Math.max(
    1,
    typeof input.steps === 'number' && input.steps > 0 ? input.steps : cleanSolve.length
  );
  const cleanTimeMs = Math.max(100, Math.round(input.timeMs));
  const solveText = cleanSolve.length > 0 ? cleanSolve.join(' ') : `${effectiveSteps} moves`;

  if (activeHistoryId) {
    const idx = records.findIndex((r) => r.id === activeHistoryId);
    if (idx !== -1) {
      const existing = records[idx];
      const updated: PuzzleHistoryRecord = {
        ...existing,
        solveNotation: cleanSolve,
        solveText,
        steps: effectiveSteps,
        timeMs: cleanTimeMs,
        status: 'solved',
      };
      const copy = [...records];
      copy[idx] = updated;
      return copy;
    }
  }

  const safeSize = normalizePuzzleSizeForFamily(input.family, input.size);
  const cleanScramble = input.scrambleNotation.map((s) => s.trim()).filter(Boolean);
  const created: PuzzleHistoryRecord = {
    id: activeHistoryId ?? `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    family: input.family,
    size: safeSize,
    puzzleLabel: formatPuzzleLabel(input.family, safeSize),
    scrambleNotation: cleanScramble,
    solveNotation: cleanSolve,
    scrambleText: cleanScramble.length > 0 ? cleanScramble.join(' ') : 'Scanned / Manual',
    solveText,
    steps: effectiveSteps,
    timeMs: cleanTimeMs,
    status: 'solved',
  };
  return appendHistoryRecord(records, created);
}

/**
 * Undo is strictly blocked right after scrambling until the player manually
 * makes at least one piece move of their own.
 */
export function canUndoManualMoves(
  manualMoveCountAfterScramble: number,
  inspectionActive: boolean = false
): boolean {
  if (inspectionActive) return false;
  return manualMoveCountAfterScramble > 0;
}

export function parseHistoryScrambleTokens(record: PuzzleHistoryRecord): MoveToken[] {
  const safeSize = normalizePuzzleSizeForFamily(record.family, record.size);
  const source =
    record.scrambleNotation.length > 0
      ? record.scrambleNotation.join(' ')
      : record.scrambleText !== '—'
      ? record.scrambleText
      : '';
  if (!source.trim()) return [];
  return parseFormulaString(record.family, safeSize, source);
}

export function loadStoredHistoryRecords(): PuzzleHistoryRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_HISTORY_RECORDS) as PuzzleHistoryRecord[];
  } catch {
    return [];
  }
}

export function saveStoredHistoryRecords(records: PuzzleHistoryRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(records.slice(0, MAX_HISTORY_RECORDS))
    );
  } catch {
    // ignore quota errors
  }
}
