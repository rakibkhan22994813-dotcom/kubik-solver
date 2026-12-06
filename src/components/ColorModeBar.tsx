import React, { useEffect } from 'react';
import { Check, Pipette, X } from 'lucide-react';
import { GuidedFaceTarget, PuzzleFamily } from '../types/kubik';
import { computeColorQuotaCounts } from '../logic/cubeStateSolver';
import { getSupportedSizesForFamily } from '../logic/puzzleNotation';

interface ColorModeBarProps {
  family: PuzzleFamily;
  size: number;
  selectedColor: string;
  tileMap: Record<string, string | null>;
  faceCellColors?: Record<string, string | null>;
  guidedFaces: GuidedFaceTarget[];
  activeFaceIndex: number;
  onChangeFamily: (family: PuzzleFamily) => void;
  onChangeSize: (size: number) => void;
  onSelectFaceIndex: (index: number) => void;
  onSelectColor: (hex: string) => void;
  onPaintDiagramCell?: (cellId: string) => void;
  onApplyAndPlay: (mode: 'manual' | 'auto' | 'step') => void;
  onAutoFillRemaining?: () => void;
  onResetBlank: () => void;
  onExit: () => void;
}

const COLOR_FAMILIES: Array<{ id: PuzzleFamily; label: string }> = [
  { id: 'cube', label: 'Cube' },
  { id: 'mirror', label: 'Mirror Cube' },
  { id: 'pyraminx', label: 'Pyraminx' },
  { id: 'megaminx', label: 'Megaminx' },
  { id: 'skewb', label: 'Skewb' },
  { id: 'axis', label: 'Axis Cube' },
];

export const ColorModeBar: React.FC<ColorModeBarProps> = ({
  family,
  size,
  selectedColor,
  tileMap,
  guidedFaces,
  activeFaceIndex,
  onChangeFamily,
  onChangeSize,
  onSelectFaceIndex,
  onSelectColor,
  onApplyAndPlay,
  onAutoFillRemaining,
  onResetBlank,
  onExit,
}) => {
  const [customColors, setCustomColors] = React.useState<string[]>([]);
  const [showCustomPicker, setShowCustomPicker] = React.useState(false);
  const [customDraftHex, setCustomDraftHex] = React.useState('#10b981');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCustomPicker) {
          setShowCustomPicker(false);
        } else {
          onExit();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit, showCustomPicker]);

  const applyCustomHex = (raw: string) => {
    const cleaned = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
    if (!/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      setCustomDraftHex(raw);
      return;
    }
    const norm = cleaned.toLowerCase();
    setCustomDraftHex(norm);
    setCustomColors((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
    onSelectColor(norm);
  };

  const supportedSizes = getSupportedSizesForFamily(family);
  const quotas = computeColorQuotaCounts(family, size, tileMap, customColors);
  const paintedCount = Object.values(tileMap).filter(Boolean).length;
  const totalCount = Object.keys(tileMap).length;
  const currentFace = guidedFaces[activeFaceIndex] ?? guidedFaces[0];
  const isComplete = totalCount > 0 && paintedCount === totalCount;

  const handlePrevFace = () => {
    if (guidedFaces.length === 0) return;
    const prevIdx = (activeFaceIndex - 1 + guidedFaces.length) % guidedFaces.length;
    onSelectFaceIndex(prevIdx);
  };

  const handleNextFace = () => {
    if (guidedFaces.length === 0) return;
    const nextIdx = (activeFaceIndex + 1) % guidedFaces.length;
    onSelectFaceIndex(nextIdx);
  };

  return (
    <>
      {/* Slim Top Header: Puzzle selector + face rotation chips + neutral Close X */}
      <div
        data-testid="color-guided-header"
        className="fixed top-2 sm:top-3 left-2 right-2 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(640px,92vw)] z-30 rounded-2xl kubik-hud-panel px-2.5 py-2 sm:px-3.5 sm:py-2.5 pointer-events-auto"
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <select
              aria-label="Color Mode Puzzle Family"
              data-testid="color-family-select"
              value={family}
              onChange={(e) => onChangeFamily(e.target.value as PuzzleFamily)}
              className="h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {COLOR_FAMILIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Color Mode Puzzle Size"
              data-testid="color-size-select"
              value={size}
              onChange={(e) => onChangeSize(Number(e.target.value))}
              className="h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 font-mono-tabular text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {supportedSizes.map((s) => (
                <option key={s} value={s}>
                  {s}×{s}
                </option>
              ))}
            </select>
            <span className="text-[11px] font-mono-tabular text-cyan-300 whitespace-nowrap pl-0.5">
              {paintedCount}/{totalCount}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {currentFace && (
              <>
                <button
                  type="button"
                  data-testid="guided-prev-face"
                  aria-label="Previous Face"
                  onClick={handlePrevFace}
                  className="h-8 px-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  ←
                </button>
                <button
                  type="button"
                  data-testid="guided-next-face"
                  onClick={handleNextFace}
                  className="h-8 px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 cursor-pointer whitespace-nowrap"
                >
                  {currentFace.shortCode} →
                </button>
              </>
            )}
            <button
              type="button"
              data-testid="color-mode-close-btn"
              aria-label="Close Color Mode"
              title="Close Color Mode"
              onClick={onExit}
              className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {guidedFaces.length > 0 && (
          <div className="flex items-center gap-1 mt-1.5 overflow-x-auto kubik-scroll">
            {guidedFaces.map((gf, idx) => (
              <button
                key={`${gf.shortCode}-${idx}`}
                type="button"
                onClick={() => onSelectFaceIndex(idx)}
                className={`h-6 px-2 rounded-md border font-mono-tabular text-[10px] font-bold cursor-pointer shrink-0 ${
                  idx === activeFaceIndex
                    ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {gf.shortCode}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right-Side Vertical Color List (Pure Color Swatch Circles Only + Custom Color Icon at End) */}
      <div
        data-testid="color-right-palette"
        className="fixed right-2 sm:right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2 rounded-2xl kubik-hud-panel p-2 max-h-[56dvh] overflow-y-auto overscroll-contain kubik-scroll pointer-events-auto"
      >
        {quotas.map((q) => {
          const active = selectedColor.toLowerCase() === q.hex.toLowerCase();
          return (
            <button
              key={q.key}
              type="button"
              aria-label={q.label}
              title={q.label}
              data-testid={`color-swatch-${q.key}`}
              onClick={() => onSelectColor(q.hex)}
              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 border-2 transition-transform cursor-pointer ${
                active
                  ? 'border-cyan-300 scale-110 ring-2 ring-cyan-400/60 shadow-[0_0_14px_rgba(34,211,238,0.45)]'
                  : q.complete
                  ? 'border-emerald-400/80'
                  : 'border-slate-900/80 hover:scale-105'
              }`}
              style={{ backgroundColor: q.hex }}
            >
              {q.complete && (
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow">
                  <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}

        {/* Icon-Only Custom Color Picker Trigger at Bottom of Right-Side List */}
        <button
          type="button"
          data-testid="custom-color-btn"
          aria-label="Custom Color"
          title="Custom Color"
          onClick={() => setShowCustomPicker((v) => !v)}
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 border-2 flex items-center justify-center cursor-pointer transition-transform ${
            showCustomPicker ||
            customColors.some((c) => c.toLowerCase() === selectedColor.toLowerCase())
              ? 'border-cyan-300 ring-2 ring-cyan-400/60 scale-105 text-white'
              : 'border-dashed border-slate-500 hover:border-cyan-400 text-slate-100'
          }`}
          style={{
            background: customColors.some((c) => c.toLowerCase() === selectedColor.toLowerCase())
              ? selectedColor
              : 'conic-gradient(from 0deg, #38bdf8, #34d399, #818cf8, #f472b6, #38bdf8)',
          }}
        >
          <span className="w-6 h-6 rounded-full bg-slate-950/75 flex items-center justify-center">
            <Pipette className="w-3.5 h-3.5 text-white" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Floating Custom Color Popover beside Right-Side List */}
      {showCustomPicker && (
        <div
          data-testid="custom-color-picker-panel"
          className="fixed right-16 sm:right-20 top-1/2 -translate-y-1/2 z-40 flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-cyan-500/50 bg-[#0b1120]/96 shadow-2xl pointer-events-auto"
        >
          <input
            type="color"
            aria-label="Pick Custom Color"
            data-testid="custom-color-input"
            value={/^#[0-9a-fA-F]{6}$/.test(customDraftHex) ? customDraftHex : '#10b981'}
            onChange={(e) => applyCustomHex(e.target.value)}
            className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
          />
          <input
            type="text"
            aria-label="Custom Color Hex Code"
            data-testid="custom-color-hex-input"
            value={customDraftHex}
            onChange={(e) => applyCustomHex(e.target.value)}
            placeholder="#10b981"
            maxLength={7}
            className="w-20 h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            data-testid="custom-color-use-btn"
            onClick={() => {
              const validHex = /^#[0-9a-fA-F]{6}$/.test(customDraftHex.trim())
                ? customDraftHex.trim().toLowerCase()
                : '#10b981';
              applyCustomHex(validHex);
              setShowCustomPicker(false);
            }}
            className="h-8 px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 cursor-pointer"
          >
            Use
          </button>
          <button
            type="button"
            aria-label="Close Custom Color Picker"
            onClick={() => setShowCustomPicker(false)}
            className="w-7 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Minimal Bottom Action Dock */}
      <div
        data-testid="color-mode-bar"
        className="fixed bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(600px,95vw)] rounded-2xl kubik-hud-panel p-2 sm:px-3 sm:py-2.5 pointer-events-auto"
      >
        <div
          data-testid="color-mode-confirm-footer"
          className="flex flex-wrap items-center justify-center sm:justify-between gap-1.5"
        >
          <div className="flex items-center gap-1.5">
            {onAutoFillRemaining && totalCount > paintedCount && (
              <button
                type="button"
                data-testid="color-autofill-rest"
                onClick={onAutoFillRemaining}
                className="min-h-[36px] px-2.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap"
              >
                Auto-Fill
              </button>
            )}
            <button
              type="button"
              onClick={onResetBlank}
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="color-solve-myself-btn"
              disabled={!isComplete}
              onClick={() => onApplyAndPlay('manual')}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-slate-100 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              Solve Myself
            </button>
            <button
              type="button"
              data-testid="color-step-solve-btn"
              disabled={!isComplete}
              onClick={() => onApplyAndPlay('step')}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-cyan-500/20 border border-cyan-500/50 hover:bg-cyan-500/30 disabled:opacity-45 text-xs font-semibold text-cyan-200 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              Step
            </button>
            <button
              type="button"
              data-testid="color-auto-solve-btn"
              disabled={!isComplete}
              onClick={() => onApplyAndPlay('auto')}
              className="min-h-[36px] px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-xs font-bold text-slate-950 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              Auto-Solve
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
