import {
  AiActionCommand,
  BackgroundPreset,
  PuzzleFamily,
  ScrambleIntensity,
} from '../types/kubik';
import { PUZZLE_FORMULAS } from './formulaLibrary';
import { SUPPORTED_LANGUAGES } from './greetings';

const FAMILY_ALIASES: Array<{ family: PuzzleFamily; patterns: RegExp[] }> = [
  { family: 'mirror', patterns: [/\bmirror\s*(?:cube)?\b/i, /\bmirrorcube\b/i, /\bmiror\b/i, /\bsilver\s*cube\b/i, /মিরর/] },
  { family: 'pyraminx', patterns: [/\bpyraminx\b/i, /\bpyramix\b/i, /\bpyramid\b/i, /\btetra\b/i, /পিরামিড|পিরামিনক্স/] },
  { family: 'megaminx', patterns: [/\bmegaminx\b/i, /\bmegamix\b/i, /\bkilominx\b/i, /\bdodeca\b/i, /মেগামিনক্স/] },
  { family: 'skewb', patterns: [/\bskewb\b/i, /\bskweb\b/i, /স্কিউব/] },
  { family: 'axis', patterns: [/\baxis\b/i, /অ্যাক্সিস/] },
  { family: 'cube', patterns: [/\brubik'?s?\b/i, /\bspeedcube\b/i, /\bstandard\s+cube\b/i, /\bcube\b/i, /কিউব/] },
];


const GREETING_OR_SMALLTALK_RE =
  /^(?:hi+|hello+|hey+|helo+|hii+|yo+|sup|hola|bonjour|namaste|namaskar|salaam|assalamu\s*alaikum|as-salamu\s*alaykum|kemon\s*ach[eo]|kemon\s*ason|how\s*are\s*you|how\s*r\s*u|good\s*(?:morning|afternoon|evening|night)|thanks?|thank\s*you|dhonnobad|shukriya|bye|goodbye|ok(?:ay)?|nice|cool|awesome|great|hi\s+kubik|hello\s+kubik|hey\s+kubik)[!?.~,\s]*$/i;

const ACTION_VERB_RE =
  /\b(?:open|switch|go|select|choose|change|set|load|scramble|mix|shuffle|solve|milao|milaw|thik|step|undo|reset|clear|apply|make|build|show|turn|rotate|toggle|enable|disable|start|run|jaw|jao|koro|kor|dao|daw|chalao|khulo|kholo|banao|banaw|ghurao|mishao)\b|করো|দাও|খোলো|যাও|সাজাও|মিলাও|সমাধান|সলভ/i;

const QUESTION_FRAMING_RE =
  /^(?:how\s+(?:do|to|can|should|would|does|am\s+i)|what\s+(?:is|are|does|will\s+my)|why\s+(?:is|does|do)|when\s+(?:do|should)|where\s+|who\s+|predict\b|analyze\b|observe\b|explain\b|tell\s+me\s+(?:about|how|what|my)|give\s+(?:me\s+)?(?:a\s+)?hint\b|kivabe\b|কিভাবে)/i;

const EXPLICIT_EXEC_RE =
  /\b(?:open|switch\s+to|auto[\s-]*solve|run\s+command|scramble\s+(?:it|now|the\s+cube)|milao|solve\s+(?:it|now|koro|kor|dao|daw))\b|মিলাও|সমাধান\s*করো/i;

const EXPLICIT_COMMAND_NOUN_RE =
  /\b(?:scramble|auto[\s-]*solve|step[\s-]*solve|undo|reset|formula|smart\s*cube|camera|color\s*mode|settings|speed|faster|slower)\b/i;

function normalizeNumerals(text: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return text.replace(/[০-৯٠-٩]/g, (ch) => {
    const bi = bn.indexOf(ch);
    if (bi >= 0) return String(bi);
    const ai = ar.indexOf(ch);
    if (ai >= 0) return String(ai);
    return ch;
  });
}

export interface DetectedLanguageInfo {
  label: string;
  bcp47: string;
}

const EXTRA_BCP47_MAP: Record<string, string> = {
  banglish: 'bn-BD',
  bengali: 'bn-BD',
  bangla: 'bn-BD',
  hindi: 'hi-IN',
  urdu: 'ur-PK',
  arabic: 'ar-SA',
  spanish: 'es-ES',
  french: 'fr-FR',
  japanese: 'ja-JP',
  korean: 'ko-KR',
  russian: 'ru-RU',
  german: 'de-DE',
  italian: 'it-IT',
  portuguese: 'pt-BR',
  turkish: 'tr-TR',
  malay: 'ms-MY',
  indonesian: 'id-ID',
  persian: 'fa-IR',
  farsi: 'fa-IR',
  pashto: 'ps-AF',
  punjabi: 'pa-IN',
  tamil: 'ta-IN',
  telugu: 'te-IN',
  marathi: 'mr-IN',
  gujarati: 'gu-IN',
  nepali: 'ne-NP',
  sinhala: 'si-LK',
  thai: 'th-TH',
  vietnamese: 'vi-VN',
  filipino: 'fil-PH',
  tagalog: 'fil-PH',
  swahili: 'sw-KE',
  dutch: 'nl-NL',
  polish: 'pl-PL',
  ukrainian: 'uk-UA',
  greek: 'el-GR',
  swedish: 'sv-SE',
  norwegian: 'nb-NO',
  danish: 'da-DK',
  finnish: 'fi-FI',
  hebrew: 'he-IL',
  sylheti: 'bn-BD',
  chittagonian: 'bn-BD',
  bhojpuri: 'hi-IN',
  maithili: 'hi-IN',
  sanskrit: 'sa-IN',
  kashmiri: 'ks-IN',
  haitian: 'ht-HT',
  esperanto: 'eo',
};

export function languageLabelToBcp47(language: string): string {
  const low = (language || '').trim().toLowerCase();
  if (!low) return 'en-US';
  if (low.includes('chinese') && low.includes('traditional')) return 'zh-TW';
  if (low.includes('chinese')) return 'zh-CN';
  for (const [k, code] of Object.entries(EXTRA_BCP47_MAP)) {
    if (low.includes(k)) return code;
  }
  const found = SUPPORTED_LANGUAGES.find(
    (l) => l.name.toLowerCase() === low || l.code.toLowerCase() === low
  );
  if (found) {
    return found.code === 'en' ? 'en-US' : found.code;
  }
  return 'en-US';
}

export function detectInputLanguage(
  text: string,
  fallbackLanguage: string = 'English'
): DetectedLanguageInfo {
  const clean = text.trim();
  if (!clean) {
    return { label: fallbackLanguage || 'English', bcp47: languageLabelToBcp47(fallbackLanguage) };
  }
  if (/[\u0980-\u09FF]/.test(clean)) {
    return { label: 'Bengali', bcp47: 'bn-BD' };
  }
  if (/[\u0900-\u097F]/.test(clean)) {
    return { label: 'Hindi', bcp47: 'hi-IN' };
  }
  if (/[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(clean)) {
    return { label: 'Urdu', bcp47: 'ur-PK' };
  }
  if (/[\u0600-\u06FF]/.test(clean)) {
    return { label: 'Arabic', bcp47: 'ar-SA' };
  }
  if (/[\u3040-\u30FF\u4E00-\u9FAF]/.test(clean)) {
    return { label: 'Japanese', bcp47: 'ja-JP' };
  }
  if (/[\uAC00-\uD7AF]/.test(clean)) {
    return { label: 'Korean', bcp47: 'ko-KR' };
  }
  if (/[\u0400-\u04FF]/.test(clean)) {
    return { label: 'Russian', bcp47: 'ru-RU' };
  }

  // Transliterated Banglish / Hinglish / European Latin language detection
  if (
    /\b(?:kemon|ach[eo]|koro|korbo|korte|dao|daw|jaw|jao|milao|milaw|kivabe|amar|tumi|tomar|ami|porer|elomelo|mishao|banao|thik|chai|dhonnobad)\b/i.test(
      clean
    )
  ) {
    return { label: 'Bengali', bcp47: 'bn-BD' };
  }
  if (/\b(?:kaise|karo|bhai|kya|mera|batao|hal\s*karo|shukriya)\b/i.test(clean)) {
    return { label: 'Hindi', bcp47: 'hi-IN' };
  }
  if (/\b(?:hola|como|cómo|mezcla|resuelve|cubo|ayuda|gracias|siguiente)\b/i.test(clean)) {
    return { label: 'Spanish', bcp47: 'es-ES' };
  }
  if (/\b(?:bonjour|salut|merci|comment|résoudre|mélange)\b/i.test(clean)) {
    return { label: 'French', bcp47: 'fr-FR' };
  }
  if (/\b(?:merhaba|nasıl|karıştır|çöz|teşekkür)\b/i.test(clean)) {
    return { label: 'Turkish', bcp47: 'tr-TR' };
  }
  if (/\b(?:bagaimana|tolong|acak|selesaikan|terima\s+kasih)\b/i.test(clean)) {
    return { label: 'Indonesian', bcp47: 'id-ID' };
  }

  return { label: 'English', bcp47: 'en-US' };
}

export function isConversationalGreeting(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (GREETING_OR_SMALLTALK_RE.test(clean)) return true;
  if (/\b(?:predict|next\s+move|solve\s+style|my\s+habit|behavior|hint)\b/i.test(clean) && !EXPLICIT_EXEC_RE.test(clean)) {
    return true;
  }
  if (QUESTION_FRAMING_RE.test(clean) && !EXPLICIT_EXEC_RE.test(clean)) {
    return true;
  }
  // Pure question without any imperative action verbs or explicit puzzle command keywords
  if (/\?$/.test(clean) && !ACTION_VERB_RE.test(clean) && !EXPLICIT_COMMAND_NOUN_RE.test(clean)) {
    return true;
  }
  return false;
}

export function detectPuzzleFamilyFromText(text: string): PuzzleFamily | null {
  for (const entry of FAMILY_ALIASES) {
    if (entry.patterns.some((re) => re.test(text))) {
      return entry.family;
    }
  }
  return null;
}

export function detectGridSizeFromText(text: string): number | null {
  const norm = normalizeNumerals(text);
  const m = /\b(10|[2-9])\s*(?:x|×|\*|by)\s*(10|[2-9])(?:\s*(?:x|×|\*|by)\s*(10|[2-9]))?\b/i.exec(norm);
  if (m) return Math.min(10, Math.max(2, parseInt(m[1], 10)));
  const single = /\b(?:size\s*(10|[2-9])|(10|[2-9])\s*(?:layer|grid|x\b))/i.exec(norm);
  if (single) {
    const val = single[1] ?? single[2];
    if (val) return Math.min(10, Math.max(2, parseInt(val, 10)));
  }
  return null;
}

export function findBestFormulaMatch(query: string, preferredFamily?: PuzzleFamily) {
  const q = query.toLowerCase().trim();
  if (!q || q.length < 3) return null;
  const candidates = PUZZLE_FORMULAS.filter((f) => {
    const nameLow = f.name.toLowerCase();
    if (nameLow === q || q.includes(nameLow)) return true;
    const shortName = nameLow.split('(')[0].trim();
    if (shortName.length >= 4 && q.includes(shortName)) return true;
    return false;
  });
  if (candidates.length === 0) return null;
  if (preferredFamily) {
    const exactFam = candidates.find((c) => c.family === preferredFamily);
    if (exactFam) return exactFam;
  }
  return candidates[0];
}

const VALID_FAMILIES = new Set<PuzzleFamily>([
  'cube',
  'mirror',
  'pyraminx',
  'megaminx',
  'skewb',
  'axis',
]);

const VALID_BACKGROUNDS = new Set<BackgroundPreset>([
  'sci-fi-galaxy',
  'colliding-galaxies',
  'galaxy-cluster',
  'black-hole-singularity',
  'abnormal-ring-galaxy',
  'sci-fi-wormhole',
  'deep-space',
  'nebula-aurora',
  'cosmic',
  'universe',
  'cyber-grid',
  'studio-daylight',
  'midnight-dojo',
  'emerald-horizon',
]);

const VALID_VIEWS = new Set(['camera', 'color', 'formulas', 'stats', 'settings']);

/**
 * Validates and clamps LLM action outputs cleanly without discarding legitimate
 * natural-language / multilingual commands.
 */
export function sanitizeAiActionsForPrompt(
  promptText: string,
  candidateActions: AiActionCommand[]
): AiActionCommand[] {
  if (!Array.isArray(candidateActions) || candidateActions.length === 0) return [];
  if (isConversationalGreeting(promptText)) return [];

  const text = normalizeNumerals(promptText.trim());
  const hasPuzzleCue =
    detectPuzzleFamilyFromText(text) !== null ||
    detectGridSizeFromText(text) !== null ||
    /\b(?:puzzle|cube|twist|minx|pyra|skewb|mirror|axis|size)\b|কিউব|পাজল/i.test(text);

  const sanitized: AiActionCommand[] = [];
  for (const act of candidateActions) {
    if (!act || typeof act !== 'object' || typeof act.type !== 'string') continue;

    switch (act.type) {
      case 'switch_puzzle': {
        if (!hasPuzzleCue) continue;
        const fam = act.family && VALID_FAMILIES.has(act.family) ? act.family : undefined;
        const sz =
          typeof act.size === 'number' && Number.isFinite(act.size)
            ? Math.min(10, Math.max(2, Math.round(act.size)))
            : undefined;
        if (!fam && !sz) continue;
        sanitized.push({ type: 'switch_puzzle', family: fam, size: sz });
        break;
      }
      case 'scramble': {
        const intensity: ScrambleIntensity =
          act.intensity === 'light' || act.intensity === 'hard' ? act.intensity : 'medium';
        sanitized.push({ type: 'scramble', intensity });
        break;
      }
      case 'auto_solve': {
        const lvl =
          act.level === 'beginner' || act.level === 'medium' || act.level === 'advance'
            ? act.level
            : undefined;
        sanitized.push(lvl ? { type: 'auto_solve', level: lvl } : { type: 'auto_solve' });
        break;
      }
      case 'step_solve':
      case 'undo':
      case 'reset':
        sanitized.push({ type: act.type });
        break;
      case 'apply_formula':
        sanitized.push({ type: 'apply_formula', formulaQuery: String(act.formulaQuery ?? '') });
        break;
      case 'apply_moves':
        if (typeof act.notation === 'string' && act.notation.trim()) {
          sanitized.push({ type: 'apply_moves', notation: act.notation.trim() });
        }
        break;
      case 'toggle_smart_cube':
        sanitized.push({ type: 'toggle_smart_cube', enabled: Boolean(act.enabled) });
        break;
      case 'set_speed':
        if (typeof act.speed === 'number' && Number.isFinite(act.speed)) {
          sanitized.push({
            type: 'set_speed',
            speed: Math.min(5, Math.max(0.25, act.speed)),
          });
        }
        break;
      case 'set_background':
        if (VALID_BACKGROUNDS.has(act.background)) {
          sanitized.push({ type: 'set_background', background: act.background });
        }
        break;
      case 'open_view':
        if (VALID_VIEWS.has(act.view)) {
          sanitized.push({ type: 'open_view', view: act.view });
        }
        break;
      default:
        break;
    }
  }
  return sanitized;
}
