import { PuzzleFamily, SolveStageStep } from '../types/kubik';

export interface PieceTransformSnapshot {
  solvedCenter: [number, number, number];
  center: [number, number, number];
  quat: [number, number, number, number];
}

export interface LivePuzzleGuidanceSummary {
  family: PuzzleFamily;
  size: number;
  isSolved: boolean;
  solvedPieces: number;
  totalPieces: number;
  completionPct: number;
  appliedMoveCount: number;
  recentMoves: string[];
  currentStage: string;
  puzzleState: string;
  solveGuide: string;
  nextMoves: string[];
}

export function isPieceAligned(p: PieceTransformSnapshot): boolean {
  const dx = p.center[0] - p.solvedCenter[0];
  const dy = p.center[1] - p.solvedCenter[1];
  const dz = p.center[2] - p.solvedCenter[2];
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq > 0.08 * 0.08) return false;
  return Math.abs(p.quat[3]) > 0.985;
}

export function summarizeLivePuzzleState(params: {
  family: PuzzleFamily;
  size: number;
  pieces: PieceTransformSnapshot[];
  appliedMoves: string[];
  solvePlan: SolveStageStep[];
  language?: string;
}): LivePuzzleGuidanceSummary {
  const { family, size, pieces, appliedMoves, solvePlan, language = 'English' } = params;
  const totalPieces = pieces.length;
  const solvedPieces = totalPieces > 0 ? pieces.filter(isPieceAligned).length : 0;
  const completionPct =
    totalPieces > 0
      ? Math.round((solvedPieces / totalPieces) * 100)
      : appliedMoves.length === 0
      ? 100
      : 0;
  const isSolved =
    totalPieces > 0 ? solvedPieces === totalPieces : appliedMoves.length === 0;

  const isBengali =
    language.toLowerCase().includes('bengali') || language.toLowerCase().includes('bangla');

  const firstStep = solvePlan[0];
  const nextMoves = solvePlan.slice(0, 8).map((s) => s.move.notation);
  const currentStage = isSolved
    ? 'Solved'
    : firstStep?.stage || (appliedMoves.length > 0 ? 'Scrambled' : 'Ready');

  let puzzleState = '';
  let solveGuide = '';

  if (isSolved) {
    puzzleState = isBengali
      ? `${size}×${size} ${family.toUpperCase()} এখন সম্পূর্ণ Solved অবস্থায় আছে (${solvedPieces}/${totalPieces} পিস ঠিক জায়গায়, 100%)।`
      : `${size}×${size} ${family.toUpperCase()} is currently SOLVED (${solvedPieces}/${totalPieces} pieces aligned, 100%).`;
    solveGuide = isBengali
      ? `কোনো মুভ বাকি নেই! অনুশীলন শুরু করতে Scramble বাটনে ট্যাপ করুন অথবা Formulas থেকে অ্যালগরিদম শিখুন।`
      : `No moves needed right now. Tap Scramble to practice a fresh solve or explore Formulas from the Menu sidebar.`;
  } else {
    const movePreview = nextMoves.join(' → ');
    const stageSummary = firstStep
      ? `${firstStep.stage} (${firstStep.formulaName})`
      : 'Recovery Sequence';
    puzzleState = isBengali
      ? `${size}×${size} ${family.toUpperCase()} এখন Scrambled অবস্থায় আছে: ${solvedPieces}/${totalPieces} পিস (${completionPct}%) মিলেছে। বর্তমান ধাপ: ${stageSummary}, মোট ${solvePlan.length} ধাপে সমাধানযোগ্য।`
      : `${size}×${size} ${family.toUpperCase()} is SCRAMBLED: ${solvedPieces}/${totalPieces} pieces aligned (${completionPct}%). Active stage: ${stageSummary} (${solvePlan.length} steps remaining).`;

    if (firstStep) {
      solveGuide = isBengali
        ? `১) প্রথম ধাপ (${firstStep.stage}): ${firstStep.move.notation} চাল দিন — ${firstStep.reason}। ২) পরবর্তী ক্রম: ${movePreview}। চাইলে নিচের "Step Solve" বা "Auto-Solve Now" বাটনে ক্লিক করে সরাসরি সমাধান দেখতে পারেন।`
        : `1) Start with ${firstStep.stage}: turn ${firstStep.move.notation} (${firstStep.formulaName}) — ${firstStep.reason}. 2) Next sequence: ${movePreview}. Use "Apply Next Move" or "Auto-Solve Now" below to execute step-by-step.`;
    } else {
      solveGuide = isBengali
        ? `উল্টো মুভ অনুসরণ করে সমাধান করুন: ${movePreview || 'Undo বা Auto-Solve ব্যবহার করুন'}।`
        : `Follow the recovery sequence: ${movePreview || 'Use Step Solve or Auto-Solve Now below.'}`;
    }
  }

  return {
    family,
    size,
    isSolved,
    solvedPieces,
    totalPieces,
    completionPct,
    appliedMoveCount: appliedMoves.length,
    recentMoves: appliedMoves.slice(-10),
    currentStage,
    puzzleState,
    solveGuide,
    nextMoves,
  };
}
