import React from 'react';
import { X } from 'lucide-react';
import { SolveSkillLevel } from '../types/kubik';

export interface SolveTierEstimate {
  steps: number;
  estimatedSeconds: number;
}

interface AutoSolveModalProps {
  estimates: Record<SolveSkillLevel, SolveTierEstimate>;
  solverSpeed: number;
  onSelectLevel: (level: SolveSkillLevel) => void;
  onClose: () => void;
}

const LEVELS: Array<{
  id: SolveSkillLevel;
  title: string;
  accentClass: string;
}> = [
  {
    id: 'beginner',
    title: 'Beginner',
    accentClass: 'border-emerald-400/50 hover:border-emerald-300 bg-emerald-500/10 text-emerald-200',
  },
  {
    id: 'medium',
    title: 'Medium',
    accentClass: 'border-cyan-400/55 hover:border-cyan-300 bg-cyan-500/10 text-cyan-200',
  },
  {
    id: 'advance',
    title: 'Advance',
    accentClass: 'border-indigo-400/55 hover:border-indigo-300 bg-indigo-500/10 text-indigo-200',
  },
];

export const AutoSolveModal: React.FC<AutoSolveModalProps> = ({
  estimates,
  solverSpeed,
  onSelectLevel,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      data-testid="auto-solve-level-modal"
      aria-label="Choose Auto-Solve Skill Level"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/75 p-2.5 sm:p-4 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll"
    >
      <div className="my-auto w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0b1120] p-4 sm:p-6 shadow-2xl space-y-4 max-h-[calc(100dvh-1.25rem)] overflow-y-auto overscroll-contain touch-pan-y kubik-scroll">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-100">Auto-Solve Options</h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
              Active Speed: {solverSpeed.toFixed(1)}×
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Auto-Solve Options"
            title="Close"
            className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5">
          {LEVELS.map((lvl) => {
            const est = estimates[lvl.id];
            return (
              <button
                key={lvl.id}
                type="button"
                data-testid={`solve-level-${lvl.id}`}
                onClick={() => onSelectLevel(lvl.id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${lvl.accentClass}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-base font-bold text-slate-100">{lvl.title}</span>
                  <span className="text-xs font-mono-tabular text-slate-200 font-semibold">
                    ~{est.steps} steps
                  </span>
                </div>
                <p className="text-[11px] font-mono-tabular text-slate-300/90 mt-1">
                  Estimated time at {solverSpeed.toFixed(1)}× speed: ~{est.estimatedSeconds.toFixed(1)}s
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
