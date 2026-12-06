import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ActiveOrbitCompanionType,
  AppSettings,
  BackgroundPreset,
  CloudSavePayload,
  CustomBackgroundConfig,
  CustomBackgroundMode,
  GlassOccupantType,
  OrbitCompanionType,
  PuzzleStyle,
  SmartCubeStyle,
  ThemeId,
  UserProfile,
} from '../types/kubik';
import {
  findExistingDriveBackup,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  uploadProgressToDrive,
  downloadProgressFromDrive,
} from '../services/googleDriveSync';
import {
  getOrbitRadiusPct,
  normalizeOrbitCompanions,
  ORBIT_RADIUS_MAX,
  ORBIT_RADIUS_MIN,
  ORBIT_RADIUS_STEP,
  setOrbitRadiusPct,
} from '../logic/scannedPuzzleSolver';
import {
  GLASS_OCCUPANT_META,
  PUZZLE_STYLE_META,
  normalizePuzzleStyles,
  togglePuzzleStyleInList,
} from '../logic/glassOccupants';
import { SUPPORTED_LANGUAGES } from '../logic/greetings';
import { X } from 'lucide-react';

interface SettingsModalProps {
  settings: AppSettings;
  profile: UserProfile | null;
  driveUser: User | null;
  hasDriveToken: boolean;
  isOnline: boolean;
  webXrSupported?: boolean;
  webXrActive?: boolean;
  onToggleWebXr?: () => void;
  onRequireOnline?: (featureName: string) => void;
  buildCloudPayload: () => CloudSavePayload;
  onRestoreCloudPayload: (payload: CloudSavePayload) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onChangeLanguage?: (language: string) => void;
  onEditProfile: () => void;
  onClose: () => void;
}

type SettingsCategoryTab = 'style' | 'arena' | 'controls' | 'ai';

const PUZZLE_STYLE_CARDS = PUZZLE_STYLE_META;

const MULTI_ORBIT_CARDS: Array<{
  id: ActiveOrbitCompanionType;
  name: string;
  desc: string;
  swatchStyle: string;
}> = [
  {
    id: 'sun',
    name: 'Solar Star (Sun)',
    desc: 'Radiant golden photosphere & coronal flare loops',
    swatchStyle: 'radial-gradient(circle, #fef08a 16%, #f97316 58%, #9a3412 86%, transparent 100%)',
  },
  {
    id: 'planet',
    name: 'Ringed Planet',
    desc: 'Banded ice-giant world with rings & twin moons',
    swatchStyle: 'radial-gradient(circle, #bae6fd 16%, #0284c7 56%, #1e3a8a 86%, transparent 100%)',
  },
  {
    id: 'galaxy',
    name: 'Spiral Galaxy',
    desc: '260-star swirling nebula vortex',
    swatchStyle: 'radial-gradient(circle, #fef08a 10%, #a855f7 45%, #38bdf8 75%, transparent 100%)',
  },
  {
    id: 'black-hole',
    name: 'Black Hole Singularity',
    desc: 'Event horizon void with golden accretion disk',
    swatchStyle: 'radial-gradient(circle, #020617 34%, #f97316 58%, #fbbf24 74%, transparent 100%)',
  },
  {
    id: 'comet',
    name: 'Ice Comet',
    desc: 'Luminous coma core with twin ion particle tails',
    swatchStyle: 'radial-gradient(circle, #f0f9ff 18%, #22d3ee 52%, #1d4ed8 82%, transparent 100%)',
  },
  {
    id: 'binary-star',
    name: 'Binary Star System',
    desc: 'Twin locked amber & cyan stars waltzing in orbit',
    swatchStyle: 'radial-gradient(circle at 35% 45%, #f59e0b 25%, #38bdf8 65%, transparent 100%)',
  },
  {
    id: 'pulsar',
    name: 'Neutron Pulsar',
    desc: 'Rapid-spinning magnetar with polar laser cones',
    swatchStyle: 'radial-gradient(circle, #e9d5ff 18%, #8b5cf6 52%, #06b6d4 82%, transparent 100%)',
  },
  {
    id: 'satellite',
    name: 'Orbital Satellite',
    desc: 'Gold-foil relay probe with solar wings & scan beacon',
    swatchStyle: 'radial-gradient(circle, #fef08a 18%, #0ea5e9 52%, #0f172a 88%, transparent 100%)',
  },
  {
    id: 'asteroid-belt',
    name: 'Asteroid Belt',
    desc: '44 tumbling metallic & crystalline space rocks',
    swatchStyle: 'radial-gradient(circle, #cbd5e1 18%, #64748b 54%, #1e293b 86%, transparent 100%)',
  },
];

const GLASS_OCCUPANT_CARDS = GLASS_OCCUPANT_META;

const SMART_CUBE_STYLES: Array<{ id: SmartCubeStyle; name: string; desc: string }> = [
  { id: 'all-fusion', name: 'All Tech Fusion', desc: 'Circuits + Neon Edges + Titanium Core' },
  { id: 'cyber-circuit', name: 'Cyber Circuit', desc: 'Microchip trace inlays & glowing core' },
  { id: 'neon-wireframe', name: 'Neon Wireframe', desc: 'Holographic edge grid & laser lines' },
  { id: 'titanium-led', name: 'Titanium LED', desc: 'Brushed alloy plates & corner status LEDs' },
];

const DEFAULT_CUSTOM_BG: CustomBackgroundConfig = {
  mode: 'preset',
  solidColor: '#091224',
  gradientFrom: '#050b18',
  gradientTo: '#16294a',
  gradientAngle: 145,
  gridColor: '#22d3ee',
  photoDataUrl: null,
  videoUrl: null,
  videoName: null,
};

const THEMES: Array<{ id: ThemeId; name: string; swatch: string }> = [
  { id: 'obsidian-cyan', name: 'Obsidian Cyan', swatch: '#06b6d4' },
  { id: 'solar-amber', name: 'Solar Amber', swatch: '#f59e0b' },
  { id: 'emerald-core', name: 'Emerald Core', swatch: '#10b981' },
  { id: 'crimson-pulse', name: 'Crimson Pulse', swatch: '#f43f5e' },
];

export const BACKGROUND_PRESETS: Array<{
  id: BackgroundPreset;
  name: string;
  swatch: string;
}> = [
  { id: 'sci-fi-galaxy', name: 'Sci-Fi Spiral Galaxy', swatch: '#0ea5e9' },
  { id: 'colliding-galaxies', name: 'Colliding Galaxies', swatch: '#ec4899' },
  { id: 'galaxy-cluster', name: 'Galaxy Cluster', swatch: '#6366f1' },
  { id: 'black-hole-singularity', name: 'Black Hole Singularity', swatch: '#f97316' },
  { id: 'abnormal-ring-galaxy', name: 'Abnormal Ring Galaxy', swatch: '#14b8a6' },
  { id: 'sci-fi-wormhole', name: 'Sci-Fi Wormhole', swatch: '#22d3ee' },
  { id: 'deep-space', name: 'Deep Space', swatch: '#091224' },
  { id: 'nebula-aurora', name: 'Nebula Aurora', swatch: '#2e1065' },
  { id: 'cosmic', name: 'Cosmic Nebula', swatch: '#701a75' },
  { id: 'universe', name: 'Deep Universe', swatch: '#020617' },
  { id: 'cyber-grid', name: 'Cyber Arena', swatch: '#0c2747' },
  { id: 'studio-daylight', name: 'Studio Daylight', swatch: '#cbd5e1' },
  { id: 'midnight-dojo', name: 'Midnight Dojo', swatch: '#3b1812' },
  { id: 'emerald-horizon', name: 'Emerald Horizon', swatch: '#064e3b' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  profile,
  driveUser,
  hasDriveToken,
  isOnline,
  webXrSupported = false,
  webXrActive = false,
  onToggleWebXr,
  onRequireOnline,
  buildCloudPayload,
  onRestoreCloudPayload,
  onUpdateSettings,
  onChangeLanguage,
  onEditProfile,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryTab>('style');
  const [syncStatus, setSyncStatus] = useState('');
  const [langQuery, setLangQuery] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState<{
    fileId: string;
    modifiedTime?: string;
  } | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const activePuzzleStyles = normalizePuzzleStyles(
    settings.puzzleStyle,
    settings.puzzleStyles,
    settings.smartCubeMode
  );
  const activeOrbits = normalizeOrbitCompanions(
    settings.orbitCompanion,
    settings.orbitCompanions
  );
  const activeGlassOccupant: GlassOccupantType = settings.glassOccupant ?? 'alien';

  const toggleOrbitCompanion = (orbId: ActiveOrbitCompanionType) => {
    const exists = activeOrbits.includes(orbId);
    const nextList = exists
      ? activeOrbits.filter((o) => o !== orbId)
      : [...activeOrbits, orbId];
    onUpdateSettings({
      orbitCompanions: nextList,
      orbitCompanion: nextList[0] ?? 'none',
    });
  };

  const setSingleOrbitRadius = (orbId: ActiveOrbitCompanionType, nextPct: number) => {
    onUpdateSettings({
      orbitRadii: setOrbitRadiusPct(settings.orbitRadii, orbId, nextPct),
    });
  };

  const customBg: CustomBackgroundConfig = {
    ...DEFAULT_CUSTOM_BG,
    ...(settings.customBackground ?? {}),
  };

  const updateCustomBg = (patch: Partial<CustomBackgroundConfig>) => {
    onUpdateSettings({
      customBackground: {
        ...customBg,
        ...patch,
      },
    });
  };

  const handleBackgroundMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name);

    if (isVideo) {
      if (activeBlobUrlRef.current && activeBlobUrlRef.current !== customBg.videoUrl) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(file);
      activeBlobUrlRef.current = objectUrl;
      updateCustomBg({
        mode: 'video',
        videoUrl: objectUrl,
        videoName: file.name,
      });
      setSyncStatus(`Custom background video "${file.name}" applied.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const compactDataUrl = canvas.toDataURL('image/jpeg', 0.78);
          updateCustomBg({ mode: 'photo', photoDataUrl: compactDataUrl });
          setSyncStatus(`Custom background photo "${file.name}" applied.`);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleGoogleSignIn = async () => {
    setSyncBusy(true);
    setSyncStatus('');
    try {
      await signInWithGoogleDrive();
      setSyncStatus('Connected to Google Drive.');
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setSyncStatus('Signed out from Google Drive.');
  };

  const handleInitiateCloudSync = async () => {
    if (!isOnline) {
      setSyncStatus('Cannot sync to Google Drive while offline.');
      return;
    }
    setSyncBusy(true);
    setSyncStatus('');
    try {
      const existing = await findExistingDriveBackup();
      if (existing) {
        setConfirmOverwrite({ fileId: existing.id, modifiedTime: existing.modifiedTime });
        setSyncBusy(false);
        return;
      }
      const res = await uploadProgressToDrive(buildCloudPayload());
      setSyncStatus(`Synced new cloud backup at ${new Date(res.updatedAt).toLocaleTimeString()}.`);
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!confirmOverwrite) return;
    setSyncBusy(true);
    try {
      const res = await uploadProgressToDrive(buildCloudPayload(), confirmOverwrite.fileId);
      setSyncStatus(`Cloud backup updated at ${new Date(res.updatedAt).toLocaleTimeString()}.`);
      setConfirmOverwrite(null);
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Cloud update failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    if (!isOnline) {
      setSyncStatus('Cannot restore from Google Drive while offline.');
      return;
    }
    setSyncBusy(true);
    setSyncStatus('');
    try {
      const payload = await downloadProgressFromDrive();
      if (!payload) {
        setSyncStatus('No existing KUBIK backup found in your Google Drive.');
      } else {
        onRestoreCloudPayload(payload);
        setSyncStatus(`Restored backup from ${new Date(payload.updatedAt).toLocaleString()}.`);
      }
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const isMediaBgActive = customBg.mode === 'photo' || customBg.mode === 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/75 overflow-hidden"
    >
      {/* Non-scrolling outer Settings interface: Header + Category Tabs stay pinned; ONLY inner body scrolls */}
      <div
        data-testid="settings-modal-card"
        className="w-full max-w-2xl rounded-2xl border border-slate-700/70 bg-[#0b1120] shadow-2xl flex flex-col max-h-[90dvh] sm:max-h-[86dvh] overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="shrink-0 flex items-start sm:items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 border-b border-slate-800/80">
          <div className="min-w-0">
            <h2 id="settings-modal-title" className="text-base sm:text-lg font-bold text-slate-100">
              Settings &amp; Customization
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Categorized cube styles, 3D orbit companions, media backgrounds, controls &amp; cloud sync.
            </p>
          </div>
          <button
            type="button"
            data-testid="settings-close-btn"
            aria-label="Close Settings"
            title="Close"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Fixed Category Tabs */}
        <div className="shrink-0 px-3 py-2 sm:px-6 sm:py-2.5 border-b border-slate-800/80 bg-slate-950/60">
          <div
            role="tablist"
            aria-label="Settings Categories"
            className="grid grid-cols-4 gap-1 sm:gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800"
          >
            {(
              [
                { id: 'style', label: 'Style & Orbit', mobileLabel: 'Styles' },
                { id: 'arena', label: 'Arena & Media', mobileLabel: 'Arena' },
                { id: 'controls', label: 'Controls & VR', mobileLabel: 'Controls' },
                { id: 'ai', label: 'Profile & Sync', mobileLabel: 'Sync' },
              ] as Array<{ id: SettingsCategoryTab; label: string; mobileLabel: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                data-testid={`settings-tab-${cat.id}`}
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[34px] px-1 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  activeCategory === cat.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <span className="sm:hidden">{cat.mobileLabel}</span>
                <span className="hidden sm:inline">{cat.label}</span>
              </button>
            ))}
          </div>
          {/* Quick-Access World Language Switcher (Always visible without hunting tabs) */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <label
              htmlFor="settings-quick-language-select"
              className="text-[11px] font-semibold text-cyan-200 shrink-0"
            >
              Language ({SUPPORTED_LANGUAGES.length})
            </label>
            <div className="flex items-center gap-1.5 flex-1 min-w-[200px] justify-end">
              <input
                type="search"
                aria-label="Quick filter world languages"
                value={langQuery}
                onChange={(e) => setLangQuery(e.target.value)}
                placeholder="Search..."
                className="h-7 w-28 sm:w-36 px-2 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-100 focus:outline-none focus:border-cyan-400"
              />
              <select
                id="settings-quick-language-select"
                data-testid="settings-quick-language-select"
                value={profile?.language ?? 'English'}
                onChange={(e) => onChangeLanguage?.(e.target.value)}
                className="h-7 max-w-[210px] flex-1 px-2 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
              >
                {SUPPORTED_LANGUAGES.filter((lang) => {
                  const q = langQuery.trim().toLowerCase();
                  if (!q || lang.name === (profile?.language ?? 'English')) return true;
                  return (
                    lang.name.toLowerCase().includes(q) ||
                    lang.nativeName.toLowerCase().includes(q) ||
                    lang.code.toLowerCase().includes(q)
                  );
                }).map((lang) => (
                  <option key={lang.name} value={lang.name}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Independently Scrollable Inner Body */}
        <div
          data-testid="settings-scroll-body"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll p-4 sm:p-6 space-y-5"
        >
          {/* =================================================================
              CATEGORY 1: STYLE & ORBIT
              ================================================================= */}
          {activeCategory === 'style' && (
            <div className="space-y-5">
              {/* Puzzle Visual Style Selection */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-bold text-slate-100">
                      Puzzle Visual Styles (Multi-Select)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Combine Classic, Soft Glow, Circuit Board, Crystal Glass, or Smart Tech together.
                    </span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-cyan-300 uppercase">
                    {activePuzzleStyles.join(' + ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PUZZLE_STYLE_CARDS.map((card) => {
                    const selected = activePuzzleStyles.includes(card.id);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        data-testid={`puzzle-style-${card.id}`}
                        aria-pressed={selected}
                        onClick={() => {
                          const nextStyles = togglePuzzleStyleInList(activePuzzleStyles, card.id);
                          onUpdateSettings({
                            puzzleStyles: nextStyles,
                            puzzleStyle: nextStyles[0],
                            smartCubeMode: nextStyles.includes('smart-tech'),
                          });
                        }}
                        className={`flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                          selected
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-lg border border-white/25 shrink-0"
                          style={{ background: card.swatch }}
                        />
                        <div className="min-w-0">
                          <span className="block text-xs font-bold truncate">{card.name}</span>
                          <span className="block text-[11px] text-slate-400 truncate">
                            {card.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Crystal Glass Interior Occupant Selection */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-xs font-semibold text-slate-100">
                        Crystal Glass Interior Character
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Visible inside transparent glass cubies — tries to escape when scrambled &amp; shatters free on solve
                      </span>
                    </div>
                    <span className="text-[10px] font-mono-tabular text-cyan-300 uppercase">
                      {activeGlassOccupant}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {GLASS_OCCUPANT_CARDS.map((occ) => {
                      const selected = activeGlassOccupant === occ.id;
                      return (
                        <button
                          key={occ.id}
                          type="button"
                          data-testid={`glass-occupant-${occ.id}`}
                          onClick={() => {
                            const nextStyles = activePuzzleStyles.includes('crystal-glass')
                              ? activePuzzleStyles
                              : [...activePuzzleStyles, 'crystal-glass' as PuzzleStyle];
                            onUpdateSettings({
                              glassOccupant: occ.id,
                              puzzleStyles: nextStyles,
                              puzzleStyle: nextStyles[0],
                              smartCubeMode: nextStyles.includes('smart-tech'),
                            });
                          }}
                          className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                            selected && activePuzzleStyles.includes('crystal-glass')
                              ? 'border-cyan-400 bg-cyan-500/15 text-white'
                              : selected
                              ? 'border-cyan-500/45 bg-slate-950/90 text-slate-100'
                              : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <span className="block text-xs font-bold">{occ.name}</span>
                          <span className="block text-[10px] text-slate-400 mt-0.5">{occ.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <div>
                      <span className="block text-xs font-semibold text-slate-200">
                        Random Character Every Round
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Automatically spawns a different character inside Crystal Glass on each scramble
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="toggle-glass-random"
                      checked={settings.glassRandomPerRound ?? true}
                      onChange={(e) =>
                        onUpdateSettings({ glassRandomPerRound: e.target.checked })
                      }
                      className="w-4 h-4 accent-cyan-400"
                    />
                  </label>
                </div>

                {/* Smart Cube Mode toggle & Sub-Styles */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="block text-xs font-semibold text-slate-100">
                        Smart Tech Overlay Mode
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Enable microchip circuits, wireframe edges &amp; titanium LEDs
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="toggle-smart-cube"
                      checked={settings.smartCubeMode}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        const nextStyles = enabled
                          ? activePuzzleStyles.includes('smart-tech')
                            ? activePuzzleStyles
                            : [...activePuzzleStyles, 'smart-tech' as PuzzleStyle]
                          : activePuzzleStyles.filter((s) => s !== 'smart-tech');
                        const safeStyles: PuzzleStyle[] =
                          nextStyles.length > 0 ? nextStyles : ['classic'];
                        onUpdateSettings({
                          smartCubeMode: enabled,
                          puzzleStyles: safeStyles,
                          puzzleStyle: safeStyles[0],
                        });
                      }}
                      className="w-4 h-4 accent-cyan-400"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SMART_CUBE_STYLES.map((st) => {
                      const activeStyle = (settings.smartCubeStyle ?? 'all-fusion') === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          data-testid={`smart-style-${st.id}`}
                          onClick={() => {
                            const nextStyles = activePuzzleStyles.includes('smart-tech')
                              ? activePuzzleStyles
                              : [...activePuzzleStyles, 'smart-tech' as PuzzleStyle];
                            onUpdateSettings({
                              smartCubeMode: true,
                              puzzleStyles: nextStyles,
                              puzzleStyle: nextStyles[0],
                              smartCubeStyle: st.id,
                            });
                          }}
                          className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                            activeStyle && settings.smartCubeMode
                              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                              : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <span className="block font-semibold truncate">{st.name}</span>
                          <span className="block text-[10px] text-slate-400 truncate">
                            {st.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3D Orbit Ring & Multi-Companion Selection */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-bold text-slate-100">
                      3D Multiple Orbit Companions
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Enable one or multiple orbital rings around the puzzle simultaneously.
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="orbit-companion-none"
                    onClick={() =>
                      onUpdateSettings({ orbitCompanions: [], orbitCompanion: 'none' })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-950 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer shrink-0"
                  >
                    {activeOrbits.length === 0 ? 'None Active' : `Clear (${activeOrbits.length})`}
                  </button>
                </div>

                <div className="rounded-lg border border-cyan-900/60 bg-slate-950/70 px-3 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <label htmlFor="settings-orbit-scale" className="block text-xs font-semibold text-slate-100">
                        Orbit Radius / Size
                      </label>
                      <span className="block text-[10px] text-slate-400">
                        Move all selected companions closer to or farther from the puzzle (45%–220%).
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono-tabular font-bold text-cyan-300">
                        {Math.round(Math.max(45, Math.min(220, settings.orbitScale ?? 100)))}%
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ orbitScale: 100 })}
                        className="px-2 py-1 rounded-md border border-slate-700 text-[10px] text-slate-300 hover:text-white hover:border-cyan-500 cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                  <input
                    id="settings-orbit-scale"
                    data-testid="orbit-scale-slider"
                    type="range"
                    min="45"
                    max="220"
                    step="5"
                    value={Math.round(Math.max(45, Math.min(220, settings.orbitScale ?? 100)))}
                    onChange={(e) => onUpdateSettings({ orbitScale: Number(e.target.value) })}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span>Closer · 45%</span>
                    <div className="flex items-center gap-1">
                      {[60, 100, 150, 200].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onUpdateSettings({ orbitScale: preset })}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular cursor-pointer ${
                            Math.round(settings.orbitScale ?? 100) === preset
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-300'
                          }`}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                    <span>Wider · 220%</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {MULTI_ORBIT_CARDS.map((orb) => {
                    const selected = activeOrbits.includes(orb.id);
                    const orbRadius = getOrbitRadiusPct(
                      settings.orbitRadii,
                      orb.id,
                      settings.orbitScale ?? 100
                    );
                    return (
                      <div
                        key={orb.id}
                        className={`p-2.5 rounded-xl border transition-colors flex flex-col gap-2 ${
                          selected
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          data-testid={`orbit-companion-${orb.id}`}
                          onClick={() => toggleOrbitCompanion(orb.id)}
                          className="w-full text-left cursor-pointer flex flex-col gap-2"
                        >
                          <div className="w-full h-20 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center relative">
                            <div
                              className="w-12 h-12 rounded-full"
                              style={{ background: orb.swatchStyle }}
                            />
                            {orb.id === 'planet' && (
                              <span
                                aria-hidden="true"
                                className="w-20 h-4 rounded-full border-2 border-cyan-300/75 rotate-[-18deg] absolute"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold truncate">{orb.name}</span>
                              <span className="text-[10px] font-mono-tabular text-cyan-300">
                                {selected ? 'ON' : 'OFF'}
                              </span>
                            </div>
                            <span className="block text-[10px] text-slate-400 mt-0.5 leading-snug">
                              {orb.desc}
                            </span>
                          </div>
                        </button>

                        {/* Independent per-orbit radius slider control */}
                        <div className="space-y-1 pt-1.5 border-t border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-slate-400 font-semibold">Radius</span>
                            <span
                              data-testid={`settings-orbit-val-${orb.id}`}
                              className="font-mono-tabular font-bold text-cyan-300"
                            >
                              {orbRadius}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={ORBIT_RADIUS_MIN}
                            max={ORBIT_RADIUS_MAX}
                            step={ORBIT_RADIUS_STEP}
                            data-testid={`settings-orbit-slider-${orb.id}`}
                            aria-label={`${orb.name} orbit radius`}
                            value={orbRadius}
                            onChange={(e) =>
                              setSingleOrbitRadius(orb.id, Number(e.target.value))
                            }
                            className="w-full accent-cyan-400 cursor-pointer"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom UI Themes */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 space-y-2.5">
                <span className="block text-xs font-bold text-slate-100">
                  Custom Sci-Fi UI Theme
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {THEMES.map((t) => {
                    const active = settings.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onUpdateSettings({ theme: t.id })}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'border-cyan-400 bg-slate-800 text-white'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: t.swatch }}
                        />
                        <span className="truncate">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              CATEGORY 2: ARENA & MEDIA (Backgrounds + Photo & Video Upload)
              ================================================================= */}
          {activeCategory === 'arena' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100">
                    Custom 3D Arena Background Studio
                  </span>
                  <span className="text-[11px] font-mono-tabular text-cyan-300 uppercase">
                    Mode: {customBg.mode}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'preset', label: 'Presets' },
                      { id: 'solid', label: 'Solid Color' },
                      { id: 'gradient', label: 'Gradient' },
                      { id: 'scifi-grid', label: 'Sci-Fi Grid' },
                      { id: 'photo', label: 'Photo & Video' },
                    ] as Array<{ id: CustomBackgroundMode; label: string }>
                  ).map((tab) => {
                    const isTabActive =
                      tab.id === 'photo' ? isMediaBgActive : customBg.mode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`bg-mode-${tab.id}`}
                        onClick={() => updateCustomBg({ mode: tab.id })}
                        className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                          isTabActive
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {customBg.mode === 'preset' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BACKGROUND_PRESETS.map((bg) => {
                      const active = settings.background === bg.id;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          data-testid={`bg-preset-${bg.id}`}
                          onClick={() => {
                            onUpdateSettings({
                              background: bg.id,
                              customBackground: { ...customBg, mode: 'preset' },
                            });
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                            active
                              ? 'border-cyan-400 bg-slate-800 text-white'
                              : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-md border border-slate-500/60 shrink-0"
                            style={{ backgroundColor: bg.swatch }}
                          />
                          <span className="truncate">{bg.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {customBg.mode === 'solid' && (
                  <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <span>Pick Color</span>
                      <input
                        type="color"
                        data-testid="bg-solid-picker"
                        value={customBg.solidColor}
                        onChange={(e) => updateCustomBg({ mode: 'solid', solidColor: e.target.value })}
                        className="w-10 h-9 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                    </label>
                    <span className="font-mono-tabular text-xs text-cyan-300">{customBg.solidColor}</span>
                  </div>
                )}

                {customBg.mode === 'gradient' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
                      <span>Start Color</span>
                      <input
                        type="color"
                        value={customBg.gradientFrom}
                        onChange={(e) =>
                          updateCustomBg({ mode: 'gradient', gradientFrom: e.target.value })
                        }
                        className="w-10 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
                      <span>End Color</span>
                      <input
                        type="color"
                        value={customBg.gradientTo}
                        onChange={(e) =>
                          updateCustomBg({ mode: 'gradient', gradientTo: e.target.value })
                        }
                        className="w-10 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-200">
                      <span>{customBg.gradientAngle}°</span>
                      <input
                        type="range"
                        min="0"
                        max="360"
                        value={customBg.gradientAngle}
                        onChange={(e) =>
                          updateCustomBg({
                            mode: 'gradient',
                            gradientAngle: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-cyan-400"
                      />
                    </label>
                  </div>
                )}

                {customBg.mode === 'scifi-grid' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <span>Holo-Grid Laser Color</span>
                      <input
                        type="color"
                        value={customBg.gridColor}
                        onChange={(e) =>
                          updateCustomBg({ mode: 'scifi-grid', gridColor: e.target.value })
                        }
                        className="w-10 h-9 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                    </label>
                    <span className="text-[11px] text-cyan-300 font-mono-tabular">
                      3D Cyber Horizon Active ({customBg.gridColor})
                    </span>
                  </div>
                )}

                {isMediaBgActive && (
                  <div className="space-y-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="min-h-[38px] inline-flex items-center px-3.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 cursor-pointer">
                          Upload Image or Video
                          <input
                            type="file"
                            data-testid="bg-photo-upload"
                            accept="image/*,video/*"
                            onChange={handleBackgroundMediaUpload}
                            className="hidden"
                          />
                        </label>
                        {(customBg.photoDataUrl || customBg.videoUrl) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (activeBlobUrlRef.current) {
                                URL.revokeObjectURL(activeBlobUrlRef.current);
                                activeBlobUrlRef.current = null;
                              }
                              updateCustomBg({
                                mode: 'preset',
                                photoDataUrl: null,
                                videoUrl: null,
                                videoName: null,
                              });
                            }}
                            className="min-h-[38px] px-3 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-cyan-300 cursor-pointer"
                          >
                            Clear Media
                          </button>
                        )}
                      </div>

                      {customBg.mode === 'video' && customBg.videoUrl ? (
                        <div className="flex items-center gap-2">
                          <video
                            src={customBg.videoUrl}
                            muted
                            loop
                            autoPlay
                            playsInline
                            className="w-20 h-12 rounded-md object-cover border border-cyan-500/40"
                          />
                          <span className="text-[11px] text-cyan-300 truncate max-w-[140px]">
                            {customBg.videoName || 'Looping Video'}
                          </span>
                        </div>
                      ) : customBg.photoDataUrl ? (
                        <img
                          src={customBg.photoDataUrl}
                          alt="Custom background preview"
                          className="w-20 h-12 rounded-md object-cover border border-cyan-500/40"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Supports PNG/JPG/WebP photos &amp; MP4/WebM videos
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =================================================================
              CATEGORY 3: CONTROLS, HANDS & VR
              ================================================================= */}
          {activeCategory === 'controls' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 cursor-pointer">
                  <div>
                    <span className="block text-xs font-semibold text-slate-100">Sound Effects</span>
                    <span className="text-[11px] text-slate-400">Mechanical click &amp; solve chimes</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.soundEnabled}
                    onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                    className="w-4 h-4 accent-cyan-400"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 cursor-pointer">
                  <div>
                    <span className="block text-xs font-semibold text-slate-100">
                      Vibration Haptics
                    </span>
                    <span className="text-[11px] text-slate-400">Tactile pulse on mobile &amp; tablets</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.vibrationEnabled}
                    onChange={(e) => onUpdateSettings({ vibrationEnabled: e.target.checked })}
                    className="w-4 h-4 accent-cyan-400"
                  />
                </label>

                <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label htmlFor="settings-language-select" className="block text-xs font-semibold text-slate-100">
                        Language ({SUPPORTED_LANGUAGES.length} World Languages)
                      </label>
                      <span className="text-[11px] text-slate-400">
                        Updates arena greeting, religious salutation, and AI voice language
                      </span>
                    </div>
                    <input
                      type="search"
                      aria-label="Filter world languages"
                      data-testid="settings-language-search"
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder="Search language..."
                      className="h-8 w-44 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <select
                    id="settings-language-select"
                    data-testid="settings-language-select"
                    value={profile?.language ?? 'English'}
                    onChange={(e) => onChangeLanguage?.(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {SUPPORTED_LANGUAGES.filter((lang) => {
                      const q = langQuery.trim().toLowerCase();
                      if (!q || lang.name === (profile?.language ?? 'English')) return true;
                      return (
                        lang.name.toLowerCase().includes(q) ||
                        lang.nativeName.toLowerCase().includes(q) ||
                        lang.code.toLowerCase().includes(q)
                      );
                    }).map((lang) => (
                      <option key={lang.name} value={lang.name}>
                        {lang.name} ({lang.nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 space-y-2 sm:col-span-2">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="block text-xs font-semibold text-slate-100">
                        Intro Welcome Animation
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Turns OFF Welcome intro while keeping greetings active
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="toggle-intro-enabled"
                      checked={settings.introEnabled}
                      onChange={(e) => onUpdateSettings({ introEnabled: e.target.checked })}
                      className="w-4 h-4 accent-cyan-400"
                    />
                  </label>
                  <p
                    data-testid="intro-greeting-notice"
                    className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                      !settings.introEnabled
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 font-medium'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400'
                    }`}
                  >
                    Notice: Turning Intro OFF stops the &ldquo;Welcome&rdquo; animation, but Salam / Nomoskar / Hello greetings will NOT stop and will continue on launch.
                  </p>
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 cursor-pointer">
                  <div>
                    <span className="block text-xs font-semibold text-slate-100">
                      3D Hands on Manual Moves
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Show two-handed fingertricks on turns
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="toggle-manual-hands"
                    checked={settings.showHandsOnManual ?? false}
                    onChange={(e) => onUpdateSettings({ showHandsOnManual: e.target.checked })}
                    className="w-4 h-4 accent-cyan-400"
                  />
                </label>

                <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 space-y-2 sm:col-span-2">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="block text-xs font-semibold text-slate-100">
                        VR Stereoscopic View
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Dual-eye side-by-side headset optics
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.vrMode}
                      onChange={(e) => onUpdateSettings({ vrMode: e.target.checked })}
                      className="w-4 h-4 accent-cyan-400"
                    />
                  </label>
                  {onToggleWebXr && (
                    <button
                      type="button"
                      disabled={!webXrSupported}
                      onClick={onToggleWebXr}
                      className="w-full min-h-[34px] px-3 rounded-lg border border-cyan-500/40 bg-cyan-500/15 disabled:opacity-45 hover:bg-cyan-500/25 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                    >
                      {webXrActive
                        ? 'Exit WebXR Headset Session'
                        : webXrSupported
                        ? 'Launch Immersive WebXR Headset'
                        : 'WebXR Headset Ready on VR Browsers'}
                    </button>
                  )}
                </div>
              </div>

              {/* Solver Speed */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70">
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="settings-speed" className="text-xs font-semibold text-slate-100">
                    Two-Handed Auto-Solver &amp; Scrambler Speed
                  </label>
                  <span className="text-xs font-mono-tabular text-cyan-300">
                    {settings.solverSpeed.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="settings-speed"
                  type="range"
                  min="0.25"
                  max="5"
                  step="0.25"
                  value={settings.solverSpeed}
                  onChange={(e) => onUpdateSettings({ solverSpeed: parseFloat(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          )}

          {/* =================================================================
              CATEGORY 4: PROFILE & GOOGLE DRIVE SYNC
              ================================================================= */}
          {activeCategory === 'ai' && (
            <div className="space-y-4">
              {/* Profile Info */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-100">
                    Player Profile
                  </span>
                  <span className="text-xs text-slate-400">
                    {profile
                      ? `${profile.name} (${profile.age}y) · ${profile.country} · ${profile.language} · ${profile.religion}`
                      : 'No profile configured yet.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  Edit Profile
                </button>
              </div>

              {/* Google Drive Cloud Sync */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-bold text-slate-100">
                      Google Drive Cloud Sync
                    </span>
                    <span className="text-xs text-slate-400">
                      {driveUser && hasDriveToken
                        ? `Signed in as ${driveUser.email ?? driveUser.displayName}`
                        : 'Sign in with Google to sync cross-platform progress, quests, and streaks.'}
                    </span>
                  </div>

                  {!hasDriveToken ? (
                    <button
                      type="button"
                      disabled={syncBusy || !isOnline}
                      onClick={handleGoogleSignIn}
                      className="gsi-material-button disabled:opacity-50"
                    >
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
                            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">Sign in with Google</span>
                      </div>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={syncBusy || !isOnline}
                        onClick={handleInitiateCloudSync}
                        className="px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-xs font-bold text-slate-950 cursor-pointer"
                      >
                        Sync to Drive
                      </button>
                      <button
                        type="button"
                        disabled={syncBusy || !isOnline}
                        onClick={handleRestoreFromDrive}
                        className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-slate-100 cursor-pointer"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="px-3 py-2 rounded-lg border border-slate-700 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>

                {confirmOverwrite && (
                  <div className="p-3 rounded-lg border border-cyan-500/50 bg-cyan-500/10 space-y-2">
                    <p className="text-xs text-cyan-200">
                      Update your existing Google Drive cloud save (`kubik_cloud_progress.json`)? This will overwrite the previous backup.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={handleConfirmOverwrite}
                        className="px-3 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-xs font-bold text-slate-950 cursor-pointer"
                      >
                        Confirm Overwrite
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmOverwrite(null)}
                        className="px-3 py-1.5 rounded-md border border-slate-700 text-xs text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {syncStatus && <p className="text-xs text-cyan-300">{syncStatus}</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
