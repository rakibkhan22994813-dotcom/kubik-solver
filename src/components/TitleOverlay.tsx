import React, { useEffect } from 'react';
import { Settings, Play } from 'lucide-react';
import { PlayerRankInfo, StreakState, UserProfile } from '../types/kubik';
import { getReligiousGreeting } from '../logic/greetings';

interface TitleOverlayProps {
  profile: UserProfile | null;
  rankInfo?: PlayerRankInfo;
  streaks?: StreakState;
  onStart: () => void;
  onOpenSettings: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  profile,
  rankInfo,
  streaks,
  onStart,
  onOpenSettings,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  const greeting = profile
    ? getReligiousGreeting(profile.religion, profile.language, profile.name)
    : null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-8 lg:p-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {greeting && (
            <div
              data-testid="persistent-greeting"
              className="kubik-hud-panel kubik-sci-corners text-xs sm:text-sm font-medium text-cyan-200 rounded-xl px-3.5 py-2 flex items-center gap-2.5"
            >
              <span className="w-2 h-2 rotate-45 bg-cyan-400 shrink-0" aria-hidden="true" />
              <span>{greeting.fullGreeting}</span>
            </div>
          )}
          {rankInfo && (
            <div className="kubik-hud-panel kubik-sci-corners rounded-xl px-3 py-2 flex items-center gap-2 text-xs">
              <span
                className="px-1.5 py-0.5 rounded font-mono-tabular text-[10px] font-bold text-slate-950"
                style={{ backgroundColor: rankInfo.accentHex }}
              >
                {rankInfo.badgeCode}
              </span>
              <span className="font-semibold text-slate-100">{rankInfo.title}</span>
              {streaks && (
                <span className="font-mono-tabular text-cyan-300">
                  · {streaks.dayStreak}d / {streaks.weekStreak}w
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="pointer-events-auto min-h-[42px] px-4 py-2 rounded-xl kubik-hud-panel kubik-sci-corners hover:border-cyan-400/80 text-xs font-semibold tracking-wider uppercase text-cyan-100 hover:text-white transition-colors cursor-pointer inline-flex items-center gap-2"
        >
          <Settings className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
          <span>Settings</span>
        </button>
      </div>

      {/* Left-third negative space Hero Lockup (bottom on mobile so 3D cube stays visible above, left-third on desktop) */}
      <div className="max-w-md mt-auto mb-2 sm:my-auto pointer-events-auto kubik-hud-panel kubik-sci-corners rounded-2xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rotate-45 bg-cyan-400 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-mono-tabular font-semibold tracking-[0.22em] text-cyan-300 uppercase">
              3D Twisty Puzzle Arena
            </span>
          </div>
          <span className="text-[10px] font-mono-tabular tracking-[0.16em] text-slate-400 uppercase">
            60 FPS WebGL
          </span>
        </div>

        <svg viewBox="0 0 380 76" className="w-56 sm:w-80 h-auto mb-2.5" aria-label="KUBIK">
          <polygon
            points="38,6 66,22 66,54 38,70 10,54 10,22"
            fill="rgba(6,182,212,0.16)"
            stroke="#22d3ee"
            strokeWidth="2.4"
          />
          <polygon
            points="38,16 56,27 56,49 38,60 20,49 20,27"
            fill="rgba(16,185,129,0.14)"
            stroke="#34d399"
            strokeWidth="1.4"
          />
          <polyline
            points="10,22 38,38 66,22"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.8"
          />
          <line x1="38" y1="38" x2="38" y2="70" stroke="#38bdf8" strokeWidth="1.8" />
          <circle cx="38" cy="38" r="3" fill="#67e8f9" />
          <text
            x="84"
            y="51"
            fill="#f8fafc"
            fontFamily="Oxanium, sans-serif"
            fontWeight="800"
            fontSize="43"
            letterSpacing="5"
          >
            KUBIK
          </text>
        </svg>

        <p className="text-xs sm:text-sm text-slate-200 mb-4 leading-relaxed">
          Master 2×2 to 10×10 Cubes, Mirror, Pyraminx, Megaminx, Skewb &amp; Axis puzzles with real-time camera scan, hand tracking &amp; step-by-step solving.
        </p>

        {/* Compact Arena Capabilities Strip */}
        <div className="grid grid-cols-3 gap-1.5 mb-5">
          <div className="rounded-lg border border-cyan-500/25 bg-slate-950/85 px-2.5 py-2">
            <span className="block text-[9px] font-mono-tabular tracking-wider text-slate-400 uppercase">
              Puzzles
            </span>
            <span className="text-xs font-mono-tabular font-bold text-cyan-300">6 Families</span>
          </div>
          <div className="rounded-lg border border-cyan-500/25 bg-slate-950/85 px-2.5 py-2">
            <span className="block text-[9px] font-mono-tabular tracking-wider text-slate-400 uppercase">
              Grid Scale
            </span>
            <span className="text-xs font-mono-tabular font-bold text-emerald-300">2×2–10×10</span>
          </div>
          <div className="rounded-lg border border-cyan-500/25 bg-slate-950/85 px-2.5 py-2">
            <span className="block text-[9px] font-mono-tabular tracking-wider text-slate-400 uppercase">
              Vision &amp; Rig
            </span>
            <span className="text-xs font-mono-tabular font-bold text-sky-300">Cam + Hands</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="w-full sm:w-auto px-7 h-12 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-300 hover:from-cyan-300 hover:to-emerald-200 text-slate-950 font-extrabold text-sm tracking-wider uppercase transition-all cursor-pointer shadow-[0_0_28px_rgba(34,211,238,0.42)] inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
            <span>Start Practice</span>
          </button>
        </div>
      </div>

      {/* Bottom control hint */}
      <div className="text-center text-[11px] sm:text-xs text-cyan-100/80 font-mono-tabular tracking-wider">
        Drag background to orbit · Swipe tiles or press R U F L D B · Space to scramble · Enter to start
      </div>
    </div>
  );
};
