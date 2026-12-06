import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  DailyQuest,
  PlayerBehaviorModel,
  PlayerRankInfo,
  PuzzleFamily,
  SolveRecord,
  StreakState,
} from '../types/kubik';
import { computePuzzleStats } from '../logic/questsAndStreaks';
import {
  computeEventRank,
  computeMethodMasteryBadges,
  computeMultiEventSummary,
  RANKING_SYSTEM_DISCLAIMER,
  SKILL_TIER_META,
} from '../logic/puzzleRanking';

interface StatsQuestsModalProps {
  activeFamily: PuzzleFamily;
  activeSize: number;
  solves: SolveRecord[];
  quests: DailyQuest[];
  streaks: StreakState;
  rankInfo: PlayerRankInfo;
  behaviorModel?: PlayerBehaviorModel;
  onClose: () => void;
}

function formatMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  return `${(Math.max(0, ms) / 1000).toFixed(2)}s`;
}

export const StatsQuestsModal: React.FC<StatsQuestsModalProps> = ({
  activeFamily,
  activeSize,
  solves,
  quests,
  streaks,
  rankInfo,
  behaviorModel,
  onClose,
}) => {
  const activeStats = computePuzzleStats(solves, activeFamily, activeSize);
  const activeEventRank = useMemo(
    () => computeEventRank(solves, activeFamily, activeSize),
    [solves, activeFamily, activeSize]
  );
  const multiEvent = useMemo(() => computeMultiEventSummary(solves), [solves]);
  const masteryBadges = useMemo(() => computeMethodMasteryBadges(solves), [solves]);

  const activeTierMeta = SKILL_TIER_META[activeEventRank.currentTier];
  const bestTierMeta = SKILL_TIER_META[activeEventRank.bestTier];
  const nextTierMeta = activeEventRank.nextTier
    ? SKILL_TIER_META[activeEventRank.nextTier]
    : null;

  const recentSolves = solves.slice(-12);
  const orderedHistory = solves.slice().reverse();

  // SVG Improvement Chart points
  const chartW = 540;
  const chartH = 120;
  const maxTime =
    recentSolves.length > 0 ? Math.max(...recentSolves.map((s) => s.timeMs), 1000) : 1000;
  const minTime = recentSolves.length > 0 ? Math.min(...recentSolves.map((s) => s.timeMs)) : 0;
  const span = Math.max(500, maxTime - minTime);

  const polyPoints = recentSolves
    .map((s, idx) => {
      const x =
        recentSolves.length === 1
          ? chartW / 2
          : 20 + (idx / (recentSolves.length - 1)) * (chartW - 40);
      const y = chartH - 18 - ((s.timeMs - minTime) / span) * (chartH - 36);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-quests-title"
      className="fixed inset-0 z-40 flex items-start sm:items-center justify-center p-2 sm:p-4 bg-black/75 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll"
    >
      <div className="my-auto w-full max-w-3xl rounded-2xl border border-slate-700/70 bg-[#0b1120] p-4 sm:p-6 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[88vh] overflow-y-auto overscroll-contain touch-pan-y kubik-scroll">
        <div className="flex items-start sm:items-center justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h2 id="stats-quests-title" className="text-base sm:text-lg font-bold text-slate-100">
              Event Skill Ranking, Quests &amp; Improvement List
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Active Event: {activeEventRank.profile.label} ({activeEventRank.profile.format}) · Total XP {streaks.totalXp}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quests and Stats"
            title="Close"
            className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Benchmark Isolation Disclaimer */}
        <div
          data-testid="ranking-disclaimer-banner"
          className="mb-4 px-3 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-[11px] font-mono-tabular text-cyan-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{RANKING_SYSTEM_DISCLAIMER}</span>
          <span className="text-slate-300">
            Ranked Events: {multiEvent.rankedEventCount}/{multiEvent.totalEventsTracked} · All-Rounder {multiEvent.allRounderPoints} pts
          </span>
        </div>

        {/* Event-Isolated Speed Tier Ranking Card (PDF v1.0) */}
        <div
          data-testid="event-rank-card"
          className="rounded-xl border border-cyan-500/40 bg-slate-900/85 p-4 mb-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="event-rank-tier-badge"
                  className="px-2.5 py-0.5 rounded-md font-mono-tabular text-xs font-extrabold text-slate-950"
                  style={{ backgroundColor: activeTierMeta.accentHex }}
                >
                  {activeTierMeta.label.toUpperCase()} ({activeTierMeta.badgeCode})
                </span>
                <span className="px-2 py-0.5 rounded border border-slate-700 bg-slate-950 text-[10px] font-mono-tabular text-slate-300">
                  {activeEventRank.profile.status} · {activeEventRank.profile.format}
                </span>
                {activeEventRank.bestTier !== activeEventRank.currentTier && (
                  <span className="text-[11px] font-semibold text-cyan-300">
                    Peak: {bestTierMeta.label}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300">{activeTierMeta.description}</p>
            </div>

            <div className="text-right font-mono-tabular">
              <span className="block text-sm font-bold text-cyan-300">
                {activeEventRank.profile.format}: {formatMs(activeEventRank.currentAvgMs)}
              </span>
              <span className="block text-[11px] text-slate-400">
                {activeEventRank.solvesRemaining > 0
                  ? `${activeEventRank.solvesRemaining} more verified solve${activeEventRank.solvesRemaining === 1 ? '' : 's'} to unlock ${activeEventRank.profile.format}`
                  : nextTierMeta && activeEventRank.gapToNextTierMs !== null
                  ? `-${formatMs(activeEventRank.gapToNextTierMs)} to ${nextTierMeta.label} (≤${formatMs(activeEventRank.nextTierCutoffMs)})`
                  : 'Elite Event Tier Reached'}
              </span>
            </div>
          </div>

          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: `${activeEventRank.tierProgressPct}%`,
                backgroundColor: activeTierMeta.accentHex,
              }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
              <span className="block text-[10px] text-slate-400">Single PB</span>
              <span className="font-mono-tabular font-bold text-emerald-300">
                {formatMs(activeEventRank.singlePbMs ?? activeStats.bestMs)}
              </span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
              <span className="block text-[10px] text-slate-400">
                Best {activeEventRank.profile.format}
              </span>
              <span className="font-mono-tabular font-bold text-cyan-300">
                {formatMs(activeEventRank.bestAvgMs)}
              </span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
              <span className="block text-[10px] text-slate-400">Avg OBTM</span>
              <span className="font-mono-tabular font-bold text-slate-100">
                {activeEventRank.avgObtmMoves !== null ? `${activeEventRank.avgObtmMoves}m` : '—'}
              </span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
              <span className="block text-[10px] text-slate-400">Avg TPS</span>
              <span className="font-mono-tabular font-bold text-slate-100">
                {activeEventRank.avgTps !== null ? `${activeEventRank.avgTps}` : '—'}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-800 bg-slate-950/70 p-2">
              <span className="block text-[10px] text-slate-400">Consistency CV</span>
              <span className="font-mono-tabular font-bold text-slate-100">
                {activeEventRank.consistencyCvPct !== null
                  ? `${activeEventRank.consistencyCvPct}%`
                  : '—'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              Pro Methods:{' '}
              <strong className="text-slate-200">
                {activeEventRank.profile.proMethods.join(' · ')}
              </strong>
            </span>
            {activeEventRank.assistedSolveCount > 0 && (
              <span className="text-indigo-300/90">
                {activeEventRank.assistedSolveCount} AI-assisted solve excluded from verified tier
              </span>
            )}
          </div>
        </div>

        {/* Player Overall XP Rank Card */}
        <div
          data-testid="player-rank-card"
          className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 mb-4 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="px-2 py-0.5 rounded-md font-mono-tabular text-[11px] font-extrabold text-slate-950"
                style={{ backgroundColor: rankInfo.accentHex }}
              >
                {rankInfo.badgeCode}
              </span>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-50">{rankInfo.title}</h3>
                <p className="text-[11px] text-slate-400">
                  {rankInfo.perks} · Streak {streaks.dayStreak}d / {streaks.weekStreak}w
                </p>
              </div>
            </div>
            <div className="text-right font-mono-tabular">
              <span className="text-xs sm:text-sm font-bold text-cyan-300">{streaks.totalXp} XP</span>
              <span className="block text-[10px] text-slate-400">
                {rankInfo.nextXp !== null ? `Next XP rank at ${rankInfo.nextXp}` : 'Max XP Rank'}
              </span>
            </div>
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full transition-all"
              style={{ width: `${rankInfo.progressPct}%`, backgroundColor: rankInfo.accentHex }}
            />
          </div>
        </div>

        {/* Method Mastery Badges & Event-Isolated Benchmark Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Method &amp; Efficiency Badges
            </h3>
            <div className="grid grid-cols-1 gap-1.5">
              {masteryBadges.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                    b.unlocked
                      ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-100'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="block font-bold truncate">{b.label}</span>
                    <span className="block text-[10px] text-slate-400 truncate">
                      {b.requirement}
                    </span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10px] font-bold shrink-0 ${
                      b.unlocked
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {b.unlocked ? 'EARNED' : b.category}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Event-Isolated Skill Matrix (2×2–10×10 &amp; Shapes)
            </h3>
            <div
              data-testid="event-isolated-matrix"
              className="max-h-60 overflow-y-auto kubik-scroll rounded-xl border border-slate-800 bg-slate-950/75 divide-y divide-slate-800/80"
            >
              {multiEvent.events.map((ev) => {
                const tMeta = SKILL_TIER_META[ev.currentTier];
                const isCurrent = ev.profile.family === activeFamily && ev.profile.size === activeSize;
                return (
                  <div
                    key={ev.profile.eventKey}
                    className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                      isCurrent ? 'bg-cyan-500/12' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-100 truncate block">
                        {ev.profile.label}{' '}
                        <span className="text-[10px] font-mono-tabular text-slate-400">
                          ({ev.profile.format})
                        </span>
                      </span>
                      <span className="text-[10px] font-mono-tabular text-slate-400">
                        PB {formatMs(ev.singlePbMs)} · {ev.profile.format}{' '}
                        {formatMs(ev.currentAvgMs)}
                      </span>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded font-mono-tabular text-[10px] font-extrabold shrink-0 text-slate-950"
                      style={{ backgroundColor: tMeta.accentHex }}
                    >
                      {tMeta.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Adaptive AI Behavior Profile Summary */}
        {behaviorModel && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                AI Learned Solving Style
              </span>
              <span className="text-xs font-semibold text-slate-100">
                {behaviorModel.detectedStyle} · {behaviorModel.preferredHand}
              </span>
            </div>
            <span className="font-mono-tabular text-xs text-slate-300">
              {behaviorModel.totalObservedMoves} turns observed · Avg {behaviorModel.avgMoveDeltaMs}ms/turn
            </span>
          </div>
        )}

        {/* Daily Quests */}
        <h3 className="text-sm font-bold text-slate-100 mb-2.5">Daily Quests</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {quests.map((q) => {
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-slate-100">{q.title}</span>
                    <span className="font-mono-tabular text-cyan-300">+{q.xpReward} XP</span>
                  </div>
                  <p className="text-xs text-slate-400 mb-3">{q.description}</p>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-300 mb-1">
                    <span>{q.completed ? 'Completed' : 'In Progress'}</span>
                    <span>
                      {q.progress}/{q.target}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        q.completed ? 'bg-emerald-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Improvement History Chart */}
        <h3 className="text-sm font-bold text-slate-100 mb-2.5">
          Solve Time Improvement Curve (Last {recentSolves.length} Solves)
        </h3>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 mb-5">
          {recentSolves.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              Complete a puzzle solve to plot your speed and efficiency improvement curve.
            </p>
          ) : (
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-32">
              <line x1="20" y1={chartH - 18} x2={chartW - 20} y2={chartH - 18} stroke="#1e293b" strokeWidth="1" />
              <line x1="20" y1="18" x2={chartW - 20} y2="18" stroke="#1e293b" strokeWidth="1" strokeDasharray="4 4" />
              {recentSolves.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polyPoints}
                />
              )}
              {recentSolves.map((s, idx) => {
                const x =
                  recentSolves.length === 1
                    ? chartW / 2
                    : 20 + (idx / (recentSolves.length - 1)) * (chartW - 40);
                const y = chartH - 18 - ((s.timeMs - minTime) / span) * (chartH - 36);
                return (
                  <g key={s.id}>
                    <circle cx={x} cy={y} r="4" fill="#38bdf8" />
                    <text
                      x={x}
                      y={y - 8}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {(s.timeMs / 1000).toFixed(1)}s
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* Detailed Player Improvement List */}
        <h3 className="text-sm font-bold text-slate-100 mb-2">
          Player Improvement List ({orderedHistory.length} Recorded Solves)
        </h3>
        {orderedHistory.length === 0 ? (
          <p className="text-xs text-slate-500">No solves recorded yet.</p>
        ) : (
          <div
            data-testid="player-improvement-list"
            className="max-h-56 overflow-y-auto kubik-scroll space-y-1.5 pr-1"
          >
            {orderedHistory.map((s, idx) => {
              const prevSamePuzzle = orderedHistory
                .slice(idx + 1)
                .find((p) => p.family === s.family && p.size === s.size);
              const deltaMs = prevSamePuzzle ? s.timeMs - prevSamePuzzle.timeMs : null;
              return (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs px-3 py-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 font-mono-tabular text-[11px] font-bold text-cyan-200">
                      {s.rating}
                    </span>
                    <span className="text-slate-100 font-semibold truncate">
                      {s.size}×{s.size} {s.family.toUpperCase()} · {s.methodId ?? s.intensity}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] sm:text-xs">
                    <span className="text-slate-200 font-semibold">{formatMs(s.timeMs)}</span>
                    {deltaMs !== null && (
                      <span className={deltaMs <= 0 ? 'text-emerald-400' : 'text-slate-400'}>
                        ({deltaMs <= 0 ? `${(deltaMs / 1000).toFixed(2)}s faster` : `+${(deltaMs / 1000).toFixed(2)}s`})
                      </span>
                    )}
                    <span className="text-slate-400">
                      · {s.obtmMoveCount ?? s.moveCount} OBTM · {s.tps} TPS
                      {s.usedAiAssist ? ' · AI' : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
