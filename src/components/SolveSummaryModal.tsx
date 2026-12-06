import React, { useMemo } from 'react';
import { Award, X } from 'lucide-react';
import { PlayerRankInfo, SolveRecord } from '../types/kubik';
import {
  classifyTimeToSkillTier,
  computeEventRank,
  computePersonalBestStatus,
  getEventBenchmarkProfile,
  RANKING_SYSTEM_DISCLAIMER,
  SKILL_TIER_META,
} from '../logic/puzzleRanking';

interface SolveSummaryModalProps {
  solve: SolveRecord;
  improvementPercent: number | null;
  timeDeltaMs: number | null;
  xpEarned?: number;
  rankInfo?: PlayerRankInfo;
  solves?: SolveRecord[];
  onPlayAgain: () => void;
  onClose: () => void;
}

function formatMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  return `${(Math.max(0, ms) / 1000).toFixed(2)}s`;
}

export const SolveSummaryModal: React.FC<SolveSummaryModalProps> = ({
  solve,
  improvementPercent,
  timeDeltaMs,
  xpEarned,
  rankInfo,
  solves,
  onPlayAgain,
  onClose,
}) => {
  const eventRank = useMemo(
    () => computeEventRank(solves && solves.length > 0 ? solves : [solve], solve.family, solve.size),
    [solves, solve]
  );
  const eventProfile = useMemo(
    () => getEventBenchmarkProfile(solve.family, solve.size),
    [solve.family, solve.size]
  );
  const singlePaceTier = SKILL_TIER_META[
    classifyTimeToSkillTier(solve.timeMs, eventProfile.cutoffsSec)
  ];
  const officialEventTier = SKILL_TIER_META[eventRank.currentTier];
  const pbStatus = useMemo(
    () => computePersonalBestStatus(solves ?? [solve], solve),
    [solves, solve]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solve-summary-title"
      className="fixed inset-0 z-40 flex items-start sm:items-center justify-center p-2 sm:p-4 bg-black/75 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll"
    >
      <div className="my-auto w-full max-w-xl rounded-2xl border border-slate-700/70 bg-[#0b1120] p-4 sm:p-6 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y kubik-scroll">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-xs font-mono-tabular text-cyan-400 uppercase mb-1">
              {eventProfile.label} · {solve.intensity} scramble · {solve.methodId ?? 'Solo'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="solve-summary-title" className="text-2xl font-bold text-slate-50">
                Puzzle Solved
              </h2>
              {pbStatus.isNewPb && (
                <span
                  data-testid="solve-new-pb-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-extrabold font-mono-tabular uppercase tracking-wider"
                >
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New PB</span>
                </span>
              )}
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right">
              <span className="block text-xs text-slate-400">Performance Rank</span>
              <span
                data-testid="solve-rating"
                className="text-3xl font-extrabold font-display text-cyan-400"
              >
                {solve.rating}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Solve Summary"
              title="Close"
              className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Core Mastery Metrics + OBTM/ETM Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <span className="block text-xs text-slate-400">Clear Time</span>
            <span className="text-lg font-bold font-mono-tabular text-slate-100">
              {formatMs(solve.timeMs)}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <span className="block text-xs text-slate-400">OBTM / ETM</span>
            <span className="text-lg font-bold font-mono-tabular text-slate-100">
              {solve.obtmMoveCount ?? solve.moveCount}/{solve.etmMoveCount ?? solve.moveCount}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <span className="block text-xs text-slate-400">Speed</span>
            <span className="text-lg font-bold font-mono-tabular text-slate-100">
              {solve.tps} TPS
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <span className="block text-xs text-slate-400">Score</span>
            <span className="text-lg font-bold font-mono-tabular text-cyan-300">
              {solve.score}
            </span>
          </div>
        </div>

        {/* Event-Isolated Benchmark Tier Card */}
        <div
          data-testid="solve-event-tier-card"
          className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 mb-3 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded font-mono-tabular text-[11px] font-extrabold text-slate-950"
                style={{ backgroundColor: singlePaceTier.accentHex }}
              >
                {singlePaceTier.label} Pace
              </span>
              <span className="text-slate-200 font-semibold">
                {eventProfile.format} Tier: {officialEventTier.label}
              </span>
            </div>
            <span className="font-mono-tabular text-cyan-300">
              {eventRank.currentAvgMs !== null
                ? `${eventProfile.format} ${formatMs(eventRank.currentAvgMs)}`
                : `${eventRank.solvesRemaining} more solve${eventRank.solvesRemaining === 1 ? '' : 's'} for ${eventProfile.format}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-tabular text-slate-400">
            <span>
              {RANKING_SYSTEM_DISCLAIMER} · Rotations: {solve.rotationCount ?? 0}
            </span>
            <span className="text-cyan-200 font-semibold">
              {pbStatus.isNewPb && pbStatus.deltaFromPreviousPbMs !== null
                ? `Event PB: ${formatMs(pbStatus.bestMs)} (${formatMs(Math.abs(pbStatus.deltaFromPreviousPbMs))} faster)`
                : `Event PB: ${formatMs(pbStatus.bestMs)}`}
            </span>
          </div>
        </div>

        {/* XP & Rank Badge Strip */}
        {(typeof xpEarned === 'number' || rankInfo) && (
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              {rankInfo && (
                <span
                  className="px-2 py-0.5 rounded font-mono-tabular text-[11px] font-extrabold text-slate-950"
                  style={{ backgroundColor: rankInfo.accentHex }}
                >
                  {rankInfo.badgeCode}
                </span>
              )}
              <span className="font-semibold text-slate-100">
                {rankInfo ? rankInfo.title : 'Solver Rank'}
              </span>
            </div>
            {typeof xpEarned === 'number' && (
              <span className="font-mono-tabular font-bold text-emerald-300">
                +{xpEarned} XP Earned
              </span>
            )}
          </div>
        )}

        {/* Improvement Delta */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 mb-5 flex items-center justify-between gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-200">
              Improvement vs Previous Attempts
            </span>
            <span className="text-xs text-slate-400">
              {improvementPercent === null
                ? 'First recorded solve for this puzzle — baseline established!'
                : improvementPercent >= 0
                ? `${improvementPercent}% faster than your historical average (${formatMs(Math.abs(timeDeltaMs ?? 0))} saved).`
                : `${Math.abs(improvementPercent)}% slower than your average — review faster formulas below.`}
            </span>
          </div>
          {improvementPercent !== null && (
            <span
              className={`text-base font-bold font-mono-tabular shrink-0 ${
                improvementPercent >= 0 ? 'text-emerald-400' : 'text-slate-300'
              }`}
            >
              {improvementPercent >= 0 ? `+${improvementPercent}%` : `${improvementPercent}%`}
            </span>
          )}
        </div>

        {/* Formula Optimization Feedback */}
        <div className="mb-6">
          <h3 className="text-sm font-bold text-slate-100 mb-2.5">
            Faster Formula Opportunities
          </h3>
          {solve.tips.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
              Clean execution! Zero redundant turn cancellations or slow repetitions detected.
            </div>
          ) : (
            <div className="space-y-2.5">
              {solve.tips.map((tip, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-cyan-300">
                      Steps {tip.stepRange[0]}–{tip.stepRange[1]} · {tip.formulaName}
                    </span>
                    <span className="text-xs font-mono-tabular text-emerald-400">
                      Save {tip.movesSaved} move{tip.movesSaved === 1 ? '' : 's'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mb-1.5">{tip.reason}</p>
                  <div className="text-xs font-mono-tabular text-slate-400">
                    Played: <span className="text-slate-300">{tip.yourMoves}</span> · Faster:{' '}
                    <span className="text-emerald-300">{tip.betterFormula}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Continue Inspecting
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 cursor-pointer"
          >
            New Scramble
          </button>
        </div>
      </div>
    </div>
  );
};
