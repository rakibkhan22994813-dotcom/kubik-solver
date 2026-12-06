import { FormulaEntry, PuzzleFamily } from '../types/kubik';
import { getAxesForFamily, normalizePuzzleSizeForFamily, parseFormulaString } from './puzzleNotation';

export function extractTextFromDriveHtml(raw: string): string {
  if (!raw) return '';
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n');

  const withLineBreaks = withoutScripts
    .replace(/<\/(p|div|li|tr|h1|h2|h3|h4|h5|h6|br|section|article)\s*>/gi, '\n')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<td[^>]*>/gi, ' : ')
    .replace(/<[^>]+>/g, ' ');

  return withLineBreaks
    .replace(/&apos;|&#39;|&#x27;|’|‘/g, "'")
    .replace(/&quot;|&#34;|&ldquo;|&rdquo;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function inferFamilyHint(text: string, fallback: PuzzleFamily): PuzzleFamily {
  const low = text.toLowerCase();
  if (/\b(pyraminx|pyramix|oyramix|l3e|l4e|oka|nutella|tetrahedr)\b/.test(low)) return 'pyraminx';
  if (/\b(megaminx|megamix|gigaminx|teraminx|kilominx)\b/.test(low)) return 'megaminx';
  if (/\b(skewb|sarah)\b/.test(low)) return 'skewb';
  if (/\b(axis cube|axis)\b/.test(low)) return 'axis';
  if (/\b(mirror cube|mirror)\b/.test(low)) return 'mirror';
  if (/\b(rubik|cube|oll|pll|f2l|cfop|ortega|2x2|3x3|4x4|5x5)\b/.test(low)) return 'cube';
  return fallback;
}

function inferSizeFromNotationAndContext(
  family: PuzzleFamily,
  notation: string,
  context: string
): { minSize: number; targetSize?: number } {
  const sizeMatch = /\b(10|[2-9])\s*[x×]\s*(10|[2-9])\b/i.exec(context);
  const sliceNums = Array.from(notation.matchAll(/\b(\d+)[A-Za-z]/g)).map((m) =>
    parseInt(m[1], 10)
  );
  const maxSlice = sliceNums.length > 0 ? Math.max(...sliceNums) : 1;
  const sliceMinSize = maxSlice >= 2 ? Math.min(10, maxSlice * 2) : 2;
  if (sizeMatch) {
    const parsedSize = normalizePuzzleSizeForFamily(family, parseInt(sizeMatch[1], 10));
    return {
      minSize: Math.max(parsedSize, sliceMinSize),
      targetSize: parsedSize >= sliceMinSize ? parsedSize : undefined,
    };
  }
  const hasMeso = /\b[MES]\b/i.test(notation) || /\b[DF]\b/i.test(notation);
  const baseMin = maxSlice >= 2 ? sliceMinSize : hasMeso && family === 'cube' ? 3 : 2;
  return { minSize: baseMin };
}

function isValidMoveSequenceCandidate(
  family: PuzzleFamily,
  size: number,
  candidateRaw: string
): { valid: boolean; normalizedNotation: string } {
  const cleaned = candidateRaw
    .replace(/[()[\],;]/g, ' ')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return { valid: false, normalizedNotation: '' };

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length < 2 || parts.length > 48) {
    return { valid: false, normalizedNotation: '' };
  }

  const allowedCodes = new Set(getAxesForFamily(family, size).map((a) => a.code));
  if (family === 'cube' || family === 'mirror' || family === 'axis') {
    allowedCodes.add('M');
    allowedCodes.add('E');
    allowedCodes.add('S');
  }

  for (const part of parts) {
    const m = /^(\d+)?([A-Za-z]+)('|2)?$/.exec(part);
    if (!m) return { valid: false, normalizedNotation: '' };
    if (!allowedCodes.has(m[2].toUpperCase())) {
      return { valid: false, normalizedNotation: '' };
    }
  }

  const tokens = parseFormulaString(family, size, cleaned);
  if (tokens.length !== parts.length) {
    return { valid: false, normalizedNotation: '' };
  }
  return {
    valid: true,
    normalizedNotation: tokens.map((t) => t.notation).join(' '),
  };
}

export function parseDriveFormulasContent(
  rawContent: string,
  fileName: string,
  defaultFamily: PuzzleFamily = 'cube'
): FormulaEntry[] {
  const trimmed = rawContent.trim();
  if (!trimmed) return [];

  // 1) Try JSON format if it looks like JSON array or object with formulas
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { formulas?: unknown[] }).formulas)
        ? (parsed as { formulas: unknown[] }).formulas
        : [];
      const out: FormulaEntry[] = [];
      arr.forEach((item, idx) => {
        if (!item || typeof item !== 'object') return;
        const rec = item as Record<string, unknown>;
        const notation = typeof rec.notation === 'string' ? rec.notation.trim() : '';
        const name = typeof rec.name === 'string' ? rec.name.trim() : `Drive Formula ${idx + 1}`;
        const famRaw = typeof rec.family === 'string' ? rec.family : '';
        const fam = inferFamilyHint(`${famRaw} ${name} ${fileName}`, defaultFamily);
        const { minSize, targetSize } = inferSizeFromNotationAndContext(fam, notation, name);
        const check = isValidMoveSequenceCandidate(fam, Math.max(minSize, 4), notation);
        if (!check.valid) return;
        out.push({
          id: `drive-${idx}-${Date.now()}`,
          family: fam,
          category: typeof rec.category === 'string' && rec.category ? rec.category : `Google Drive · ${fileName}`,
          name,
          notation: check.normalizedNotation,
          description:
            typeof rec.description === 'string' && rec.description
              ? rec.description
              : `Imported from ${fileName}`,
          movesSavedEstimate: Math.max(3, Math.round(check.normalizedNotation.split(' ').length / 2)),
          minSize,
          ...(targetSize ? { targetSize } : {}),
        });
      });
      if (out.length > 0) return out;
    } catch {
      // fall through to text/HTML line parser
    }
  }

  const plainText = /<[a-z][\s\S]*>/i.test(trimmed)
    ? extractTextFromDriveHtml(trimmed)
    : trimmed.replace(/’/g, "'");

  let activeFamily = inferFamilyHint(fileName, defaultFamily);
  let lastHeading = '';
  const results: FormulaEntry[] = [];
  const seenNotations = new Set<string>();

  const lines = plainText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/^[-*•\d.)\s]+/, (m) => (/[A-Za-z]['2]?/.test(m) ? m : '')).trim();
    if (!line) continue;

    // Detect section headers switching between Cube / Pyraminx
    if (
      line.length <= 70 &&
      !isValidMoveSequenceCandidate(activeFamily, 6, line).valid &&
      !/[:=–—]|\s+-\s+/.test(line)
    ) {
      const maybeFam = inferFamilyHint(line, activeFamily);
      if (maybeFam !== activeFamily && /(cube|pyramin|pyramix|oyramix|megaminx|skewb|axis|mirror)/i.test(line)) {
        activeFamily = maybeFam;
      }
      lastHeading = line.replace(/^#+\s*/, '').trim();
      continue;
    }

    // Format A: "Name : R U R' U'" or "Name - R U R' U'" or "Name = R U R' U'"
    const splitMatch = /^(.{2,64}?)\s*(?:[:=–—]|\s+-\s+)\s*(.+)$/.exec(line);
    let candidateName = lastHeading;
    let candidateSeq = line;
    if (splitMatch) {
      const left = splitMatch[1].trim();
      const right = splitMatch[2].trim();
      candidateName = left;
      candidateSeq = right;
      const lineFamHint = inferFamilyHint(`${left} ${lastHeading}`, activeFamily);
      if (/(pyramin|pyramix|oyramix|l3e|l4e|oka|nutella)/i.test(left)) {
        activeFamily = 'pyraminx';
      } else if (/(rubik|cube|oll|pll|f2l)/i.test(left)) {
        activeFamily = lineFamHint;
      }
    }

    // Check if candidateSeq is pure move notation (even if parenthetical notes follow)
    const seqOnly = candidateSeq.replace(/\([^)]*[a-z]{3,}[^)]*\)/gi, '').trim();
    let fam = inferFamilyHint(`${candidateName} ${lastHeading}`, activeFamily);
    // Avoid picking impossible moves for Pyraminx (Pyraminx only has U, L, R, B)
    let { minSize, targetSize } = inferSizeFromNotationAndContext(
      fam,
      seqOnly,
      `${candidateName} ${lastHeading} ${fileName}`
    );
    const hasOddSliceToken = /(?:^|\s)[MES](?:['2])?(?=\s|$)/i.test(seqOnly);
    const getValidationSize = (m: number) => {
      const base = Math.max(m, hasOddSliceToken ? 3 : 6);
      return hasOddSliceToken && base % 2 === 0 ? Math.min(9, base + 1) : base;
    };
    let validation = isValidMoveSequenceCandidate(fam, getValidationSize(minSize), seqOnly);

    if (!validation.valid && fam === 'pyraminx') {
      const cubeValidation = isValidMoveSequenceCandidate('cube', getValidationSize(minSize), seqOnly);
      if (cubeValidation.valid) {
        fam = 'cube';
        validation = cubeValidation;
        ({ minSize, targetSize } = inferSizeFromNotationAndContext(
          fam,
          seqOnly,
          `${candidateName} ${lastHeading} ${fileName}`
        ));
      }
    }

    if (validation.valid) {
      const dedupeKey = `${fam}:${validation.normalizedNotation}`;
      if (seenNotations.has(dedupeKey)) continue;
      seenNotations.add(dedupeKey);

      const moveCount = validation.normalizedNotation.split(' ').length;
      const cleanTitle =
        candidateName && candidateName.length >= 2
          ? candidateName
          : `${fam === 'pyraminx' ? 'Pyraminx' : 'Cube'} Drive Algorithm ${results.length + 1}`;

      results.push({
        id: `drive-${fam}-${results.length + 1}`,
        family: fam,
        category: `Google Drive · ${fileName}`,
        name: cleanTitle,
        notation: validation.normalizedNotation,
        description: `Imported from Google Drive (${fileName})`,
        movesSavedEstimate: Math.max(3, Math.round(moveCount * 0.55)),
        minSize,
        ...(targetSize ? { targetSize } : {}),
      });
    } else if (line.length <= 70) {
      lastHeading = line.replace(/^#+\s*/, '').trim();
    }
  }

  return results;
}
