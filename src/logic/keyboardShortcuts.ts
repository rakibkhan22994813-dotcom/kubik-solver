import { PuzzleFamily } from '../types/kubik';

export type KeyboardShortcutAction =
  | { type: 'move'; notation: string }
  | { type: 'undo' }
  | { type: 'scramble' }
  | { type: 'toggle_controls' }
  | { type: 'camera_iso' };

export interface KeyboardShortcutContext {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  family: PuzzleFamily;
  size: number;
  isPlaying: boolean;
  isModalOpen: boolean;
  isColorMode: boolean;
  isInspectionMode: boolean;
  activeTagName: string;
}

const FACE_KEYS = new Set(['R', 'U', 'F', 'L', 'D', 'B']);
const SLICE_KEYS = new Set(['M', 'E', 'S']);

/**
 * Resolves a keyboard event into a deterministic cubing or HUD shortcut action.
 * Returns null when focus is inside a form field, a modal is open, or modifiers conflict.
 */
export function resolveKeyboardShortcut(
  ctx: KeyboardShortcutContext
): KeyboardShortcutAction | null {
  if (!ctx.isPlaying || ctx.isModalOpen || ctx.isColorMode) {
    return null;
  }

  const tag = ctx.activeTagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'OPTION') {
    return null;
  }

  if (ctx.altKey) return null;

  const rawKey = ctx.key;
  const upper = rawKey.toUpperCase();

  // Ctrl+Z / Cmd+Z or plain Z -> Undo (blocked during inspection)
  if ((ctx.ctrlKey || ctx.metaKey) && upper === 'Z') {
    return ctx.isInspectionMode ? null : { type: 'undo' };
  }

  // Ignore other browser/OS shortcuts with Ctrl or Meta held
  if (ctx.ctrlKey || ctx.metaKey) {
    return null;
  }

  if (upper === 'H') {
    return { type: 'toggle_controls' };
  }

  if (upper === 'V') {
    return { type: 'camera_iso' };
  }

  if (rawKey === ' ' || ctx.key === 'Spacebar') {
    if (ctx.isInspectionMode) return null;
    // Avoid double-triggering focused interactive buttons/links
    if (tag === 'BUTTON' || tag === 'A') return null;
    return { type: 'scramble' };
  }

  if (ctx.isInspectionMode) {
    return null;
  }

  if (upper === 'Z') {
    return { type: 'undo' };
  }

  if (FACE_KEYS.has(upper)) {
    return {
      type: 'move',
      notation: ctx.shiftKey ? `${upper}'` : upper,
    };
  }

  const isOddCubicFamily =
    (ctx.family === 'cube' || ctx.family === 'mirror' || ctx.family === 'axis') &&
    ctx.size >= 3 &&
    ctx.size % 2 === 1;
  if (isOddCubicFamily && SLICE_KEYS.has(upper)) {
    return {
      type: 'move',
      notation: ctx.shiftKey ? `${upper}'` : upper,
    };
  }

  return null;
}
