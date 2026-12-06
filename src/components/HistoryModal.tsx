import React from 'react';
import { History, RotateCcw, Trash2, X } from 'lucide-react';
import { PuzzleHistoryRecord } from '../types/kubik';
import { formatHistoryTimeSeconds } from '../logic/historyRecords';

interface HistoryModalProps {
  records: PuzzleHistoryRecord[];
  onReplayScramble: (record: PuzzleHistoryRecord) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  records,
  onReplayScramble,
  onClearHistory,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      data-testid="history-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/75 overflow-hidden"
    >
      <div className="w-full max-w-4xl rounded-2xl border border-slate-700/75 bg-[#0b1120] shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden">
        <div className="shrink-0 flex items-start sm:items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
              <h2
                id="history-modal-title"
                className="text-base sm:text-lg font-bold tracking-wider uppercase text-slate-100"
              >
                HISTORY
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Double-click any row to replay that exact scramble on the 3D puzzle. Times are recorded in seconds.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {records.length > 0 && (
              <button
                type="button"
                data-testid="history-clear-btn"
                onClick={onClearHistory}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-rose-400/70 hover:text-rose-200 text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="button"
              data-testid="history-close-btn"
              onClick={onClose}
              aria-label="Close History"
              title="Close"
              className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto overscroll-contain kubik-scroll p-3 sm:p-5">
          {records.length === 0 ? (
            <div
              data-testid="history-empty-state"
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-8 text-center space-y-2"
            >
              <p className="text-sm font-semibold text-slate-200">
                No scramble or solve history yet
              </p>
              <p className="text-xs text-slate-400">
                Scramble and solve any puzzle to log its Scramble, Solve moves, Steps, and Time here.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 overflow-x-auto bg-slate-950/75">
              <table
                data-testid="history-spreadsheet-table"
                className="w-full text-left border-collapse text-xs"
              >
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase tracking-wider text-cyan-300">
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">#</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Puzzle</th>
                    <th className="py-2.5 px-3 font-bold min-w-[200px]">Scramble</th>
                    <th className="py-2.5 px-3 font-bold min-w-[200px]">Solve</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap text-right">Steps</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap text-right">Time</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap text-center">Replay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {records.map((rec, idx) => (
                    <tr
                      key={rec.id}
                      data-testid={`history-row-${idx}`}
                      tabIndex={0}
                      title="Double-click to replay this scramble"
                      onDoubleClick={() => onReplayScramble(rec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          onReplayScramble(rec);
                        }
                      }}
                      className="hover:bg-cyan-500/12 focus:bg-cyan-500/15 focus:outline-none cursor-pointer transition-colors select-none"
                    >
                      <td className="py-2.5 px-3 font-mono-tabular text-slate-400 whitespace-nowrap">
                        {records.length - idx}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-100 whitespace-nowrap">
                        <div>{rec.puzzleLabel}</div>
                        <span
                          className={`inline-block mt-0.5 text-[10px] font-mono-tabular uppercase ${
                            rec.status === 'solved' ? 'text-emerald-300' : 'text-cyan-300'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-slate-200 break-words max-w-[260px]">
                        {rec.scrambleText || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-emerald-200/90 break-words max-w-[260px]">
                        {rec.solveText || (rec.status === 'solved' ? 'Solved' : 'In Progress')}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-right text-slate-100 whitespace-nowrap">
                        {typeof rec.steps === 'number' && rec.steps > 0
                          ? rec.steps
                          : rec.scrambleNotation.length}
                      </td>
                      <td
                        data-testid={`history-time-${idx}`}
                        className="py-2.5 px-3 font-mono-tabular font-bold text-right text-cyan-300 whitespace-nowrap"
                      >
                        {formatHistoryTimeSeconds(rec.timeMs)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReplayScramble(rec);
                          }}
                          className="px-2 py-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-[11px] font-semibold text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                          title="Replay this scramble"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Replay</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
