import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AiActionCommand,
  PlayerBehaviorModel,
  PuzzleFamily,
} from '../types/kubik';
import { detectInputLanguage, languageLabelToBcp47, sanitizeAiActionsForPrompt } from '../logic/aiRequestUtils';
import { LivePuzzleGuidanceSummary } from '../logic/puzzleStatus';
import { summarizePlayerBehavior } from '../logic/playerBehaviorTelemetry';
import { isFetchNetworkFailure, NO_INTERNET_MESSAGE } from '../logic/networkStatus';

async function fetchWithTransientRetry(
  url: string,
  init: RequestInit,
  retries: number = 1
): Promise<Response> {
  let attempt = 0;
  while (true) {
    try {
      const res = await fetch(url, init);
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      throw err;
    }
  }
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  executedActions?: string[];
  suggestedMoves?: string[];
}

interface AiCoachDrawerProps {
  isOnline: boolean;
  language: string;
  family: PuzzleFamily;
  size: number;
  behaviorModel: PlayerBehaviorModel;
  onExecuteActions: (actions: AiActionCommand[]) => string | void;
  onCapturePuzzleSnapshot: () => string | null;
  onGetLivePuzzleContext: () => LivePuzzleGuidanceSummary;
  onOfflineAiAlert?: (featureName: string) => void;
  onNetworkOnline?: () => void;
  onNetworkOffline?: () => void;
  onClose: () => void;
}

function describeActionBadge(action: AiActionCommand): string {
  switch (action.type) {
    case 'switch_puzzle':
      return `Switch → ${action.size ? `${action.size}×${action.size} ` : ''}${action.family ?? ''}`.trim();
    case 'scramble':
      return `Scramble (${action.intensity ?? 'medium'})`;
    case 'apply_formula':
      return `Formula: ${action.formulaQuery ?? 'Demo'}`;
    case 'apply_moves':
      return `Moves: ${action.notation ?? ''}`;
    case 'auto_solve':
      return action.level ? `Auto-Solve (${action.level})` : 'Auto-Solve';
    case 'step_solve':
      return 'Step Solve';
    case 'undo':
      return 'Undo';
    case 'reset':
      return 'Reset Solved';
    case 'toggle_smart_cube':
      return `Smart Cube ${action.enabled === false ? 'OFF' : 'ON'}`;
    case 'set_speed':
      return `Speed ${action.speed ?? 1.25}×`;
    case 'set_background':
      return `Background: ${action.background}`;
    case 'open_view':
      return `Open ${action.view ?? 'view'}`;
    default:
      return String((action as { type: string }).type);
  }
}

function extractMoveTokensFromText(text: string): string[] {
  const matches = text.match(/\b([2-5]?[RLUDFBrludfb][w]?[2']?)\b/g);
  if (!matches) return [];
  const filtered = matches.filter((tok) => /[RLUDFBrludfb]/.test(tok));
  return filtered.slice(0, 8);
}

export const AiCoachDrawer: React.FC<AiCoachDrawerProps> = ({
  isOnline,
  language,
  family,
  size,
  behaviorModel,
  onExecuteActions,
  onCapturePuzzleSnapshot,
  onGetLivePuzzleContext,
  onOfflineAiAlert,
  onNetworkOnline,
  onNetworkOffline,
  onClose,
}) => {

  const [speakReplies, setSpeakReplies] = useState<boolean>(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: `Ask anything about your ${size}×${size} puzzle or type a command in ${language} or any language.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const speakText = (text: string, bcp47?: string) => {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = bcp47 || languageLabelToBcp47(language);
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors
    }
  };

  const handleCopyReply = async (text: string, idx: number) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        role: 'model',
        text: `Ready for your ${size}×${size} ${family} question or command.`,
      },
    ]);
  };

  const submitText = async (rawText: string) => {
    const userMsg = rawText.trim();
    if (!userMsg || loading) return;

    if (!isOnline) {
      setError(NO_INTERNET_MESSAGE);
      onOfflineAiAlert?.('AI Assistant');
      return;
    }

    setInput('');
    setError('');
    const nextHistory = [...messages, { role: 'user' as const, text: userMsg }];
    setMessages(nextHistory);

    const detected = detectInputLanguage(userMsg, language);
    const behaviorSummary = summarizePlayerBehavior(behaviorModel);
    const screenSnapshot = onCapturePuzzleSnapshot();
    const puzzleContext = onGetLivePuzzleContext();

    setLoading(true);
    try {
      const res = await fetchWithTransientRetry('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: userMsg,
          language,
          detectedLanguage: detected.label,
          family,
          size,
          behaviorSummary,
          screenImageBase64: screenSnapshot ?? undefined,
          puzzleContext,
        }),
      });
      onNetworkOnline?.();
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI service busy.');
      }
      const rawActions: AiActionCommand[] = Array.isArray(data.actions) ? data.actions : [];
      const sanitizedRemote = sanitizeAiActionsForPrompt(userMsg, rawActions);
      const finalActions = sanitizedRemote;

      let feedback = '';
      if (finalActions.length > 0) {
        feedback = onExecuteActions(finalActions) || '';
      }
      const replyText = (feedback ? `${data.reply ? `${data.reply} ` : ''}${feedback}` : data.reply) ||
        (finalActions.length > 0 ? 'Command executed.' : '');
      if (!replyText.trim()) {
        throw new Error('The online AI returned an empty response. Please try again.');
      }
      const replyLangBcp =
        typeof data.replyBcp47 === 'string' && data.replyBcp47.trim()
          ? data.replyBcp47
          : detected.bcp47;

      setMessages([
        ...nextHistory,
        {
          role: 'model',
          text: replyText,
          executedActions:
            finalActions.length > 0 ? finalActions.map(describeActionBadge) : undefined,
          suggestedMoves:
            finalActions.length === 0 ? extractMoveTokensFromText(replyText) : undefined,
        },
      ]);
      speakText(replyText, replyLangBcp);
    } catch (err) {
      if ((typeof navigator !== 'undefined' && !navigator.onLine) || isFetchNetworkFailure(err)) {
        onNetworkOffline?.();
        onOfflineAiAlert?.('AI Assistant');
        setError(NO_INTERNET_MESSAGE);
      } else {
        const message = err instanceof Error ? err.message : 'AI service unavailable. Please try again.';
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      data-testid="ai-command-drawer"
      aria-label="AI Assistant"
      className="fixed inset-x-2 top-2 bottom-2 sm:inset-x-auto sm:right-4 sm:top-16 sm:bottom-28 z-50 sm:w-[420px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-11rem)] rounded-2xl border border-cyan-400/40 bg-[#060b17] kubik-sci-corners shadow-[0_24px_64px_rgba(2,6,23,0.94)] flex flex-col overflow-hidden"
    >
      {/* Clean Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-cyan-500/25 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-50 truncate">AI Assistant</h2>
            {!isOnline && (
              <p className="text-[11px] text-indigo-300 flex items-center gap-1">
                <WifiOff className="w-3 h-3 text-indigo-400" aria-hidden="true" />
                <span>Offline</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOnline && (
            <>
              <button
                type="button"
                onClick={() => setSpeakReplies((v) => !v)}
                aria-label={speakReplies ? 'Mute spoken replies' : 'Speak replies aloud'}
                title={speakReplies ? 'Voice reply on' : 'Voice reply off'}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                  speakReplies
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-100'
                }`}
              >
                {speakReplies ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-100 hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="ai-drawer-close"
            onClick={onClose}
            aria-label="Close AI Assistant"
            title="Close"
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!isOnline ? (
        <div
          data-testid="ai-drawer-offline-blocker"
          className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4"
        >
          <div className="w-14 h-14 rounded-2xl border border-indigo-400/50 bg-indigo-500/15 flex items-center justify-center text-indigo-300">
            <WifiOff className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-xs">
            <h3 className="text-base font-bold text-slate-100">{NO_INTERNET_MESSAGE}</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Connect to the internet to use AI Assistant and Voice Command.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="w-10 h-10 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          {/* Simple Conversation Feed */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y kubik-scroll p-3.5 space-y-2.5">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-cyan-500/15 border border-cyan-500/30 text-cyan-50 ml-8'
                    : 'bg-slate-900/90 border border-slate-800 text-slate-200 mr-4'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-wrap flex-1 min-w-0">{m.text}</p>
                  {m.role === 'model' && (
                    <button
                      type="button"
                      onClick={() => handleCopyReply(m.text, idx)}
                      aria-label="Copy response"
                      title="Copy"
                      className="p-1 rounded text-slate-500 hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      {copiedIdx === idx ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {m.executedActions && m.executedActions.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {m.executedActions.map((badge, bi) => (
                      <span
                        key={bi}
                        className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 font-mono-tabular text-[10px] text-emerald-200"
                      >
                        ✓ {badge}
                      </span>
                    ))}
                  </div>
                )}

                {m.suggestedMoves && m.suggestedMoves.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    <button
                      type="button"
                      onClick={() =>
                        onExecuteActions([
                          { type: 'apply_moves', notation: m.suggestedMoves!.join(' ') },
                        ])
                      }
                      className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/30 cursor-pointer font-mono-tabular"
                    >
                      Run: {m.suggestedMoves.join(' ')}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="text-xs text-cyan-300 animate-pulse px-2">Thinking...</div>
            )}
            {error && <div className="text-xs text-indigo-300 px-2">{error}</div>}
          </div>

          {/* Simple Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitText(input);
            }}
            className="p-3 border-t border-slate-800/90 bg-slate-950/70 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              data-testid="ai-prompt-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question or give a command..."
              aria-label="Ask AI Assistant"
              className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              data-testid="ai-send-btn"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="w-[42px] h-[42px] rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </>
      )}
    </div>
  );
};
