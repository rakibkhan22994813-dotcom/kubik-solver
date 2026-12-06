import React, { useEffect, useMemo, useState } from 'react';
import { ReligionType, UserProfile } from '../types/kubik';
import {
  buildIsoDateFromParts,
  calculateAgeFromDob,
  COUNTRIES,
  MONTH_NAMES,
  parseDdMmYyyyParts,
  SUPPORTED_LANGUAGES,
} from '../logic/greetings';

interface OnboardingModalProps {
  initialProfile?: UserProfile | null;
  onComplete: (profile: UserProfile) => void;
}

const DRAFT_STORAGE_KEY = 'kubik_onboarding_draft_v1';

interface OnboardingDraft {
  name?: string;
  dob?: string;
  dobDay?: string;
  dobMonth?: string;
  dobYear?: string;
  country?: string;
  language?: string;
  religion?: ReligionType;
}

function loadDraft(): OnboardingDraft {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as OnboardingDraft;
  } catch {
    return {};
  }
}

const RELIGIONS: ReligionType[] = [
  'Islam',
  'Hinduism',
  'Buddhism',
  'Christianity',
  'Other',
];

const DAYS_1_TO_31 = Array.from({ length: 31 }, (_, i) => i + 1);

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialProfile,
  onComplete,
}) => {
  const [draft] = useState<OnboardingDraft>(() => (initialProfile?.name ? {} : loadDraft()));
  const initialParts = useMemo(
    () => parseDdMmYyyyParts(initialProfile?.dob ?? draft.dob ?? ''),
    [initialProfile?.dob, draft.dob]
  );

  const [name, setName] = useState(initialProfile?.name ?? draft.name ?? '');
  const [dobDay, setDobDay] = useState(
    initialParts.day || draft.dobDay || ''
  );
  const [dobMonth, setDobMonth] = useState(
    initialParts.month || draft.dobMonth || ''
  );
  const [dobYear, setDobYear] = useState(
    initialParts.year || draft.dobYear || ''
  );
  const [country, setCountry] = useState(initialProfile?.country ?? draft.country ?? 'Bangladesh');
  const [language, setLanguage] = useState(initialProfile?.language ?? draft.language ?? 'English');
  const [langSearch, setLangSearch] = useState('');
  const [religion, setReligion] = useState<ReligionType>(
    initialProfile?.religion ?? draft.religion ?? 'Islam'
  );
  const [error, setError] = useState('');

  const dobResult = useMemo(
    () => buildIsoDateFromParts(dobDay, dobMonth, dobYear),
    [dobDay, dobMonth, dobYear]
  );

  const validIsoDob = dobResult.iso ?? '';

  useEffect(() => {
    if (initialProfile?.name) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          name,
          dob: validIsoDob,
          dobDay,
          dobMonth,
          dobYear,
          country,
          language,
          religion,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    initialProfile?.name,
    name,
    validIsoDob,
    dobDay,
    dobMonth,
    dobYear,
    country,
    language,
    religion,
  ]);

  const computedAge = validIsoDob ? calculateAgeFromDob(validIsoDob) : null;

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    const matched = SUPPORTED_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
    if (!matched.some((l) => l.name === language)) {
      const active = SUPPORTED_LANGUAGES.find((l) => l.name === language);
      return active ? [active, ...matched] : matched;
    }
    return matched;
  }, [langSearch, language]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name to continue.');
      return;
    }
    if (!dobDay || !dobMonth || dobYear.trim().length !== 4) {
      setError('Please select Day (1–31), Month (Jan–Dec), and type a 4-digit Year.');
      return;
    }
    if (!dobResult.iso) {
      setError(dobResult.error || 'Please enter a valid date of birth.');
      return;
    }
    const age = calculateAgeFromDob(dobResult.iso);
    if (age <= 0 || age > 120) {
      setError('Please enter a valid date of birth.');
      return;
    }
    setError('');
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    onComplete({
      name: trimmed,
      dob: dobResult.iso,
      age,
      country,
      language,
      religion,
      createdAt: initialProfile?.createdAt ?? new Date().toISOString(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kubik-onboarding-title"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-[#040712]/92 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll"
    >
      <div className="my-auto w-full max-w-lg rounded-2xl kubik-hud-panel kubik-sci-corners p-4 sm:p-7 shadow-2xl max-h-[calc(100dvh-1.25rem)] overflow-y-auto overscroll-contain touch-pan-y kubik-scroll">
        <div className="mb-5">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded border border-cyan-400/35 bg-cyan-500/10 text-[10px] font-mono-tabular tracking-[0.2em] text-cyan-300 uppercase mb-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span>ARENA ACCESS // PILOT INITIALIZATION</span>
          </div>
          <div className="flex items-center gap-3 mb-2">
            <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
              <polygon
                points="18,2 33,10 33,26 18,34 3,26 3,10"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="2.2"
              />
              <polygon
                points="18,7 28,13 28,23 18,29 8,23 8,13"
                fill="rgba(6,182,212,0.18)"
                stroke="#34d399"
                strokeWidth="1.2"
              />
              <line x1="18" y1="2" x2="18" y2="18" stroke="#22d3ee" strokeWidth="1.5" />
              <line x1="3" y1="10" x2="18" y2="18" stroke="#22d3ee" strokeWidth="1.5" />
              <line x1="33" y1="10" x2="18" y2="18" stroke="#22d3ee" strokeWidth="1.5" />
            </svg>
            <h1
              id="kubik-onboarding-title"
              className="text-xl sm:text-2xl font-bold tracking-tight text-slate-50"
            >
              KUBIK Pilot Registration
            </h1>
          </div>
          <p className="text-sm text-slate-300">
            Configure your holographic greeting, preferred AI language, and cross-platform solver profile.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="kubik-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Player Name
            </label>
            <input
              id="kubik-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              className="w-full h-11 px-3.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Mobile-Friendly DD / MM / YYYY Birth Date Entry + Live Age */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-semibold text-slate-300">
                Date of Birth (DD / MM / YYYY)
              </span>
              <span
                data-testid="calculated-age"
                className="text-xs font-mono-tabular font-semibold text-cyan-300"
              >
                {computedAge !== null ? `Age: ${computedAge} years` : 'Age: —'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="kubik-dob-day"
                  className="block text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400 mb-1"
                >
                  DD (1–31)
                </label>
                <select
                  id="kubik-dob-day"
                  data-testid="dob-day-select"
                  aria-label="Birth Day"
                  value={dobDay}
                  onChange={(e) => setDobDay(e.target.value)}
                  className="w-full h-11 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm font-mono-tabular focus:outline-none focus:border-cyan-400"
                >
                  <option value="">DD</option>
                  {DAYS_1_TO_31.map((d) => (
                    <option key={d} value={String(d)}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="kubik-dob-month"
                  className="block text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400 mb-1"
                >
                  MM (Month)
                </label>
                <select
                  id="kubik-dob-month"
                  data-testid="dob-month-select"
                  aria-label="Birth Month"
                  value={dobMonth}
                  onChange={(e) => setDobMonth(e.target.value)}
                  className="w-full h-11 px-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm focus:outline-none focus:border-cyan-400"
                >
                  <option value="">MM</option>
                  {MONTH_NAMES.map((m) => (
                    <option key={m.value} value={String(m.value)}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="kubik-dob-year"
                  className="block text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400 mb-1"
                >
                  YYYY (Type)
                </label>
                <input
                  id="kubik-dob-year"
                  data-testid="dob-year-input"
                  aria-label="Birth Year"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  placeholder="YYYY"
                  value={dobYear}
                  onChange={(e) => setDobYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full h-11 px-3 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm font-mono-tabular focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            {dobDay && dobMonth && dobYear.length === 4 && dobResult.error && (
              <p className="text-[11px] text-indigo-300 font-medium">{dobResult.error}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="kubik-country" className="block text-xs font-semibold text-slate-300 mb-1.5">
                Country
              </label>
              <select
                id="kubik-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full h-11 px-3 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm focus:outline-none focus:border-cyan-400"
              >
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="kubik-religion" className="block text-xs font-semibold text-slate-300 mb-1.5">
                Faith / Greeting Tradition
              </label>
              <select
                id="kubik-religion"
                value={religion}
                onChange={(e) => setReligion(e.target.value as ReligionType)}
                className="w-full h-11 px-3 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm focus:outline-none focus:border-cyan-400"
              >
                {RELIGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Searchable Multi-Language Selector */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="kubik-language" className="block text-xs font-semibold text-slate-300">
                Preferred Language ({SUPPORTED_LANGUAGES.length} World Languages)
              </label>
              <input
                type="search"
                aria-label="Filter languages"
                data-testid="onboarding-language-search"
                value={langSearch}
                onChange={(e) => setLangSearch(e.target.value)}
                placeholder="Search language..."
                className="h-8 w-40 sm:w-48 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <select
              id="kubik-language"
              data-testid="onboarding-language-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-base sm:text-sm focus:outline-none focus:border-cyan-400"
            >
              {filteredLanguages.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>

          {/* Live Personalized Greeting Preview */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Greeting Preview:{' '}
              <strong className="text-white">
                {religion === 'Islam'
                  ? 'Assalamu Alaikum'
                  : religion === 'Hinduism' || religion === 'Buddhism'
                  ? 'Namaskar'
                  : 'Hello'}
                , {name.trim() || 'Solver'}
              </strong>
            </span>
            <span className="font-mono-tabular text-[11px] text-cyan-300">
              {country} · {language}
              {computedAge !== null && computedAge > 0 ? ` · ${computedAge}y` : ''}
            </span>
          </div>

          {error && (
            <p role="alert" className="text-xs text-indigo-300 font-medium">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="submit"
              className="w-full sm:w-auto px-7 h-11 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-300 hover:from-cyan-300 hover:to-emerald-200 text-slate-950 font-extrabold text-sm tracking-wide uppercase transition-all cursor-pointer whitespace-nowrap shadow-[0_0_24px_rgba(34,211,238,0.35)]"
            >
              Enter KUBIK Arena
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
