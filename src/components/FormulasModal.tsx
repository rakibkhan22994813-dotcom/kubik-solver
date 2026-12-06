import React, { useEffect, useMemo, useState } from 'react';
import { CloudDownload, FolderOpen, RefreshCw, Trash2, X } from 'lucide-react';
import { FormulaEntry, PuzzleFamily } from '../types/kubik';
import {
  FormulaSortKey,
  getFormulaSize,
  PUZZLE_FORMULAS,
  rankFormulas,
  sortFormulasBySize,
} from '../logic/formulaLibrary';
import { getSupportedSizesForFamily } from '../logic/puzzleNotation';
import { parseDriveFormulasContent } from '../logic/driveFormulaParser';
import {
  downloadDriveReferenceContent,
  DriveReferenceFile,
  getCachedDriveToken,
  listDriveReferenceFiles,
  signInWithGoogleDrive,
} from '../services/googleDriveSync';
import { FormulaMini3DModel } from './FormulaMini3DModel';

interface FormulasModalProps {
  activeFamily: PuzzleFamily;
  activeSize: number;
  isOnline?: boolean;
  hasDriveToken?: boolean;
  onDriveConnected?: () => void;
  onDemonstrate: (formula: FormulaEntry) => void;
  onClose: () => void;
}

const DRIVE_FORMULAS_STORAGE_KEY = 'kubik_drive_imported_formulas_v1';

const FAMILIES: Array<{ id: PuzzleFamily; label: string }> = [
  { id: 'cube', label: 'Cube' },
  { id: 'megaminx', label: 'Megaminx' },
  { id: 'mirror', label: 'Mirror Cube' },
  { id: 'pyraminx', label: 'Pyraminx' },
  { id: 'skewb', label: 'Skewb' },
  { id: 'axis', label: 'Axis Cube' },
];

export const FormulasModal: React.FC<FormulasModalProps> = ({
  activeFamily,
  activeSize,
  isOnline = true,
  hasDriveToken = false,
  onDriveConnected,
  onDemonstrate,
  onClose,
}) => {
  const [selectedFamily, setSelectedFamily] = useState<PuzzleFamily>(activeFamily);
  const [selectedSize, setSelectedSize] = useState<number | 'ALL'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<FormulaSortKey>('rank');
  const [query, setQuery] = useState('');

  // Google Drive Formula Library Importer state
  const [showDrivePanel, setShowDrivePanel] = useState(false);
  const [driveAuthed, setDriveAuthed] = useState(
    () => Boolean(hasDriveToken || getCachedDriveToken())
  );
  const [driveSearch, setDriveSearch] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveReferenceFile[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveStatus, setDriveStatus] = useState('');
  const [importedFormulas, setImportedFormulas] = useState<FormulaEntry[]>(() => {
    try {
      const raw = localStorage.getItem(DRIVE_FORMULAS_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as FormulaEntry[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (hasDriveToken || getCachedDriveToken()) {
      setDriveAuthed(true);
    }
  }, [hasDriveToken]);

  useEffect(() => {
    try {
      localStorage.setItem(DRIVE_FORMULAS_STORAGE_KEY, JSON.stringify(importedFormulas));
    } catch {
      // ignore storage quota
    }
  }, [importedFormulas]);

  const allFormulas = useMemo(
    () => [...importedFormulas, ...PUZZLE_FORMULAS],
    [importedFormulas]
  );

  const supportedSizes = useMemo(
    () => getSupportedSizesForFamily(selectedFamily),
    [selectedFamily]
  );

  const familyFormulas = useMemo(
    () => sortFormulasBySize(allFormulas.filter((f) => f.family === selectedFamily)),
    [allFormulas, selectedFamily]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const f of familyFormulas) {
      set.add(f.category);
    }
    return ['ALL', ...Array.from(set)];
  }, [familyFormulas]);

  const countsByFamily = useMemo(() => {
    const map: Record<PuzzleFamily, number> = {
      cube: 0,
      mirror: 0,
      pyraminx: 0,
      megaminx: 0,
      skewb: 0,
      axis: 0,
    };
    for (const f of allFormulas) {
      map[f.family] += 1;
    }
    return map;
  }, [allFormulas]);

  const rankedFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = familyFormulas.filter((f) => {
      if (selectedSize !== 'ALL') {
        if (f.targetSize) {
          if (f.targetSize !== selectedSize) return false;
        } else if (f.minSize > selectedSize) {
          return false;
        }
      }
      if (selectedCategory !== 'ALL' && f.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.notation.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
      );
    });
    return rankFormulas(matches, sortBy);
  }, [familyFormulas, selectedSize, selectedCategory, query, sortBy]);

  const loadDriveFiles = async (term: string = driveSearch) => {
    if (!isOnline) {
      setDriveStatus('Offline — connect to the internet to browse your Google Drive formulas.');
      return;
    }
    setDriveLoading(true);
    setDriveStatus('');
    try {
      const files = await listDriveReferenceFiles(term);
      setDriveFiles(files);
      if (files.length === 0) {
        setDriveStatus('No formula files (.txt, .html, .pdf, Google Docs) matched in Google Drive.');
      }
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Failed to list Google Drive files.');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleDriveSignIn = async () => {
    if (!isOnline) {
      setDriveStatus('Offline — turn on internet connection to sign in with Google.');
      return;
    }
    setDriveLoading(true);
    setDriveStatus('');
    try {
      await signInWithGoogleDrive();
      setDriveAuthed(true);
      onDriveConnected?.();
      await loadDriveFiles(driveSearch);
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Google Sign-In failed.');
      setDriveLoading(false);
    }
  };

  const handleImportDriveFile = async (file: DriveReferenceFile) => {
    setDriveLoading(true);
    setDriveStatus(`Reading "${file.name}" from Google Drive...`);
    try {
      const res = await downloadDriveReferenceContent(file);
      if (res.textContent) {
        const extracted = parseDriveFormulasContent(
          res.textContent,
          file.name,
          selectedFamily
        );
        if (extracted.length > 0) {
          setImportedFormulas((prev) => {
            const existingKeys = new Set(prev.map((x) => `${x.family}:${x.notation}`));
            const fresh = extracted.filter(
              (x) => !existingKeys.has(`${x.family}:${x.notation}`)
            );
            return [...fresh, ...prev];
          });
          const firstFam = extracted[0].family;
          setSelectedFamily(firstFam);
          setSelectedSize('ALL');
          setSelectedCategory('ALL');
          setDriveStatus(
            `Imported ${extracted.length} formula${extracted.length === 1 ? '' : 's'} from "${file.name}" with 3D rotatable models.`
          );
        } else {
          setDriveStatus(
            `Opened "${file.name}", but no standard Cube/Pyraminx move notation lines (e.g. R U R' U') were detected.`
          );
        }
      } else if (res.objectUrl) {
        setDriveStatus(
          `"${file.name}" is a PDF file — export or save formula text in a Google Doc, HTML, or TXT file to auto-import algorithms.`
        );
        URL.revokeObjectURL(res.objectUrl);
      }
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Could not import Google Drive file.');
    } finally {
      setDriveLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="formulas-modal-title"
      className="fixed inset-0 z-40 flex items-start sm:items-center justify-center p-2 sm:p-4 bg-black/75 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll"
    >
      <div className="my-auto w-full max-w-5xl rounded-2xl border border-slate-700/70 bg-[#0b1120] p-3.5 sm:p-6 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-3 shrink-0">
          <div className="min-w-0">
            <h2 id="formulas-modal-title" className="text-base sm:text-lg font-bold text-slate-100">
              Complete Puzzle Formula Library ({allFormulas.length} Algorithms)
            </h2>
            <p className="text-xs text-slate-400">
              Each 3D model shows the scrambled case before solving—drag 360° or play live. Ranked by popularity, speed, move count &amp; ease.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="formulas-drive-toggle-btn"
              onClick={() => {
                setShowDrivePanel((v) => {
                  const next = !v;
                  if (next && driveAuthed && driveFiles.length === 0) {
                    void loadDriveFiles(driveSearch);
                  }
                  return next;
                });
              }}
              className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showDrivePanel
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-slate-900 hover:border-cyan-400/60 text-slate-200'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Google Drive Formulas</span>
              <span className="sm:hidden">Drive</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Formulas"
              title="Close"
              className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Collapsible Google Drive Formula File Importer */}
        {showDrivePanel && (
          <div
            data-testid="formulas-drive-panel"
            className="mb-3 p-3 rounded-xl border border-cyan-500/35 bg-slate-900/90 space-y-2.5 shrink-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-cyan-200">
                  Import Formulas from Google Drive (Cube, Pyraminx &amp; Docs/HTML/TXT)
                </span>
                <p className="text-[11px] text-slate-400">
                  Reads Rubik&apos;s Cube &amp; Pyraminx formulas from your Drive files and pairs each with an interactive 3D rotatable model.
                </p>
              </div>
              {!driveAuthed ? (
                <button
                  type="button"
                  disabled={driveLoading || !isOnline}
                  onClick={handleDriveSignIn}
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
                <div className="flex items-center gap-1.5">
                  <input
                    type="search"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="Filter Drive files (e.g. cube, pyramix)"
                    aria-label="Filter Google Drive formula files"
                    className="h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400 w-44 sm:w-56"
                  />
                  <button
                    type="button"
                    disabled={driveLoading}
                    onClick={() => void loadDriveFiles(driveSearch)}
                    className="h-8 px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-xs font-bold text-slate-950 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${driveLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>Refresh</span>
                  </button>
                  {importedFormulas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setImportedFormulas([])}
                      title="Clear imported Drive formulas"
                      className="h-8 px-2.5 rounded-lg border border-slate-600 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Clear Imported</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {driveStatus && (
              <p className="text-[11px] text-cyan-200">{driveStatus}</p>
            )}

            {driveAuthed && driveFiles.length > 0 && (
              <div className="max-h-32 overflow-y-auto kubik-scroll space-y-1.5 pr-1">
                {driveFiles.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-950/80 text-xs"
                  >
                    <span className="text-slate-200 truncate">{file.name}</span>
                    <button
                      type="button"
                      disabled={driveLoading}
                      onClick={() => void handleImportDriveFile(file)}
                      className="shrink-0 px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/50 hover:bg-emerald-500/30 text-[11px] font-semibold text-emerald-200 flex items-center gap-1 cursor-pointer"
                    >
                      <CloudDownload className="w-3 h-3" aria-hidden="true" />
                      <span>Import</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Category Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            {FAMILIES.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setSelectedFamily(f.id);
                  setSelectedSize('ALL');
                  setSelectedCategory('ALL');
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedFamily === f.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {f.label} ({countsByFamily[f.id]})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Sort formulas by rank criteria"
              data-testid="formulas-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as FormulaSortKey)}
              className="h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-cyan-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="rank">Sort: Overall Rank</option>
              <option value="popularity">Sort: Popularity</option>
              <option value="speed">Sort: Speed Efficiency</option>
              <option value="moves">Sort: Lowest Moves</option>
              <option value="ease">Sort: Ease of Learning</option>
              <option value="size">Sort: Size (2×2 → 10×10)</option>
            </select>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search formula or notation..."
              aria-label="Search formulas"
              className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400 flex-1 sm:w-48"
            />
          </div>
        </div>

        {/* Size Filter (2x2 through 10x10) */}
        <div
          data-testid="formulas-size-filter"
          className="flex items-center gap-1 overflow-x-auto kubik-scroll pb-1 mb-2.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => setSelectedSize('ALL')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              selectedSize === 'ALL'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            All Sizes (2×2–10×10)
          </button>
          {supportedSizes.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSelectedSize(sz)}
              className={`px-2.5 py-1 rounded-md font-mono-tabular text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                selectedSize === sz
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              {sz}×{sz}
            </button>
          ))}
        </div>

        {/* Sub-category Chips */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3 shrink-0">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-700 text-white border border-cyan-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {cat === 'ALL' ? `All (${familyFormulas.length})` : cat}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll space-y-2.5 pr-0.5">
          {rankedFiltered.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No formulas match your filter. Clear the search or select All sizes.
            </p>
          ) : (
            rankedFiltered.map(({ formula, rank, metrics }) => {
              const displaySize = getFormulaSize(formula);
              const previewSize =
                formula.targetSize ??
                (selectedSize !== 'ALL'
                  ? Math.max(selectedSize, formula.minSize)
                  : formula.category.includes('2x2')
                  ? 2
                  : formula.family === activeFamily && activeSize >= formula.minSize
                  ? activeSize
                  : Math.max(3, formula.minSize));
              const targetSize = formula.targetSize ?? Math.max(activeSize, formula.minSize);
              const compatible =
                formula.family === activeFamily &&
                (formula.targetSize ? activeSize === formula.targetSize : activeSize >= formula.minSize);
              const isDriveImported = formula.id.startsWith('drive-');
              return (
                <div
                  key={formula.id}
                  data-testid="formula-card"
                  data-formula-rank={rank}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 mb-1">
                      <span
                        data-testid="formula-rank-badge"
                        className={`px-1.5 py-0.5 rounded font-mono-tabular text-[11px] font-extrabold border ${
                          rank <= 3
                            ? 'bg-cyan-400/20 border-cyan-400/60 text-cyan-200'
                            : 'bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        #{rank}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 font-mono-tabular text-[11px] font-semibold text-cyan-300">
                        {formula.targetSize
                          ? `${displaySize}×${displaySize}`
                          : previewSize !== formula.minSize
                          ? `${previewSize}×${previewSize} (Min ${formula.minSize}×${formula.minSize})`
                          : `${previewSize}×${previewSize}`}
                      </span>
                      {isDriveImported && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
                          Google Drive
                        </span>
                      )}
                      <span>{formula.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>Saves ~{formula.movesSavedEstimate} moves</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-100 mb-1">{formula.name}</h3>
                    <p className="font-mono-tabular text-xs sm:text-sm text-cyan-300 mb-1.5 break-words">
                      {formula.notation}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-tabular mb-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-slate-800 text-cyan-200">
                        Pop {metrics.popularity}%
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-slate-800 text-emerald-200">
                        Speed {metrics.speedEfficiency}%
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-slate-800 text-indigo-200">
                        {metrics.moveCount} Moves
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-slate-800 text-purple-200">
                        Ease {metrics.easeOfLearning}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-2.5">{formula.description}</p>
                    <button
                      type="button"
                      onClick={() => onDemonstrate(formula)}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/50 hover:bg-cyan-500/30 text-xs font-semibold text-cyan-200 cursor-pointer whitespace-nowrap"
                    >
                      {compatible ? 'Demonstrate on Puzzle' : `Load ${targetSize}×${targetSize} & Demo`}
                    </button>
                  </div>

                  {/* Interactive 360-degree Rotatable 3D Puzzle Model directly beside each formula */}
                  <FormulaMini3DModel
                    family={formula.family}
                    size={previewSize}
                    notation={formula.notation}
                    formulaName={formula.name}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

