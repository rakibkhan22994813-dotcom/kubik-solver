import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Volume2, VolumeX, WifiOff, X } from 'lucide-react';
import {
  AiActionCommand,
  PlayerBehaviorModel,
  PuzzleFamily,
} from '../types/kubik';
import { detectInputLanguage, languageLabelToBcp47, sanitizeAiActionsForPrompt } from '../logic/aiRequestUtils';
import { LivePuzzleGuidanceSummary } from '../logic/puzzleStatus';
import { summarizePlayerBehavior } from '../logic/playerBehaviorTelemetry';
import {
  getMediaPermissionState,
  saveMediaPermissionState,
} from '../logic/deviceAndPermissions';
import { isFetchNetworkFailure, NO_INTERNET_MESSAGE } from '../logic/networkStatus';

export type VoiceCommandPhase = 'idle' | 'listening' | 'processing' | 'done' | 'error';

export interface VoiceCommandResultState {
  phase: VoiceCommandPhase;
  transcript: string;
  detectedLanguage: string;
  bcp47: string;
  reply: string;
  executedBadges: string[];
  errorMessage: string;
  screenAttached: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous?: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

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

function describeVoiceAction(action: AiActionCommand): string {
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

export interface UseVoiceCommandArgs {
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
}

export function useVoiceCommandController({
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
}: UseVoiceCommandArgs) {
  const [state, setState] = useState<VoiceCommandResultState>({
    phase: 'idle',
    transcript: '',
    detectedLanguage: language || 'English',
    bcp47: languageLabelToBcp47(language),
    reply: '',
    executedBadges: [],
    errorMessage: '',
    screenAttached: false,
  });
  const [speakReplies, setSpeakReplies] = useState(true);
  const [cardVisible, setCardVisible] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const bgSpeechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const liveSpeechTranscriptRef = useRef<string>('');
  const recordingKindRef = useRef<'none' | 'media' | 'speech'>('none');
  const canceledRecordingRef = useRef(false);

  // Press-and-hold timing & background screen snapshot captured on Voice start
  const pressStartMsRef = useRef<number>(0);
  const startedThisPressRef = useRef<boolean>(false);
  const isHoldingRef = useRef<boolean>(false);
  const shouldStopWhenReadyRef = useRef<boolean>(false);
  const autoTimeoutRef = useRef<number | null>(null);
  const screenImageRef = useRef<string | null>(null);
  const liveContextRef = useRef<LivePuzzleGuidanceSummary | null>(null);

  const speakOut = useCallback(
    (text: string, bcp47: string) => {
      if (!speakReplies || !text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = bcp47 || 'en-US';
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS availability errors
      }
    },
    [speakReplies]
  );

  const cleanupStreams = useCallback(() => {
    if (autoTimeoutRef.current !== null) {
      window.clearTimeout(autoTimeoutRef.current);
      autoTimeoutRef.current = null;
    }
    if (bgSpeechRecRef.current) {
      try {
        bgSpeechRecRef.current.stop();
      } catch {
        // ignore
      }
      bgSpeechRecRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      canceledRecordingRef.current = true;
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        bgSpeechRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupStreams();
    };
  }, [cleanupStreams]);

  const processTranscriptWithContext = useCallback(
    async (
      rawTranscript: string,
      audioDetectedLanguage?: string,
      audioBcp47?: string
    ) => {
      const cleanTranscript = rawTranscript.trim();
      if (!cleanTranscript) {
        setState((prev) => ({
          ...prev,
          phase: 'error',
          errorMessage: 'No speech detected. Hold the Mic button and speak clearly.',
        }));
        return;
      }

      if (!isOnline) {
        onOfflineAiAlert?.('Voice Command');
        return;
      }

      const textLang = detectInputLanguage(cleanTranscript, audioDetectedLanguage || language);
      const effectiveLanguage =
        audioDetectedLanguage && audioDetectedLanguage !== 'auto'
          ? audioDetectedLanguage
          : textLang.label;
      const effectiveBcp47 = audioBcp47 || textLang.bcp47;

      setCardVisible(true);
      setState((prev) => ({
        ...prev,
        phase: 'processing',
        transcript: cleanTranscript,
        detectedLanguage: effectiveLanguage,
        bcp47: effectiveBcp47,
        errorMessage: '',
      }));

      const behaviorSummary = summarizePlayerBehavior(behaviorModel);
      const capturedImg = screenImageRef.current ?? onCapturePuzzleSnapshot();
      const puzzleCtx = liveContextRef.current ?? onGetLivePuzzleContext();

      try {
        const res = await fetchWithTransientRetry('/api/ai/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: cleanTranscript,
            language,
            detectedLanguage: effectiveLanguage,
            family,
            size,
            behaviorSummary,
            screenImageBase64: capturedImg ?? undefined,
            puzzleContext: puzzleCtx,
          }),
        });
        onNetworkOnline?.();
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Voice AI service busy.');
        }

        const rawActions: AiActionCommand[] = Array.isArray(data.actions) ? data.actions : [];
        const sanitizedRemote = sanitizeAiActionsForPrompt(cleanTranscript, rawActions);
        const finalActions = sanitizedRemote;

        let feedback = '';
        if (finalActions.length > 0) {
          feedback = onExecuteActions(finalActions) || '';
        }

        const finalLang =
          typeof data.detectedLanguage === 'string' && data.detectedLanguage.trim()
            ? data.detectedLanguage
            : effectiveLanguage;
        const finalBcp47 =
          typeof data.replyBcp47 === 'string' && data.replyBcp47.trim()
            ? data.replyBcp47
            : languageLabelToBcp47(finalLang) || effectiveBcp47;

        const replyText = (feedback ? `${data.reply ? `${data.reply} ` : ''}${feedback}` : data.reply) ||
          (finalActions.length > 0 ? 'Command executed.' : '');
        if (!replyText.trim()) {
          throw new Error('The online AI returned an empty response. Please try again.');
        }

        const badges = finalActions.map(describeVoiceAction);

        setState({
          phase: 'done',
          transcript: cleanTranscript,
          detectedLanguage: finalLang,
          bcp47: finalBcp47,
          reply: replyText,
          executedBadges: badges,
          errorMessage: '',
          screenAttached: Boolean(capturedImg),
        });
        speakOut(replyText, finalBcp47);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI service unavailable. Please try again.';
        if ((typeof navigator !== 'undefined' && !navigator.onLine) || isFetchNetworkFailure(err)) {
          onNetworkOffline?.();
          onOfflineAiAlert?.('Voice Command');
          setState({
            phase: 'error',
            transcript: cleanTranscript,
            detectedLanguage: effectiveLanguage,
            bcp47: effectiveBcp47,
            reply: '',
            executedBadges: [],
            errorMessage: NO_INTERNET_MESSAGE,
            screenAttached: Boolean(capturedImg),
          });
        } else {
          setState({
            phase: 'error',
            transcript: cleanTranscript,
            detectedLanguage: effectiveLanguage,
            bcp47: effectiveBcp47,
            reply: '',
            executedBadges: [],
            errorMessage: message,
            screenAttached: Boolean(capturedImg),
          });
        }
      }
    },
    [
      behaviorModel,
      family,
      isOnline,
      language,
      onCapturePuzzleSnapshot,
      onExecuteActions,
      onGetLivePuzzleContext,
      onNetworkOffline,
      onNetworkOnline,
      onOfflineAiAlert,
      size,
      speakOut,
    ]
  );

  const startSpeechRecognitionFallback = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecCtor) {
      setState((prev) => ({
        ...prev,
        phase: 'error',
        errorMessage: 'Microphone permission blocked or unavailable in this browser.',
      }));
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = languageLabelToBcp47(language);
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      speechRecRef.current = rec;
      liveSpeechTranscriptRef.current = '';
      recordingKindRef.current = 'speech';

      rec.onresult = (ev) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i]?.[0]?.transcript ?? '';
        }
        const clean = combined.trim();
        liveSpeechTranscriptRef.current = clean;
        if (clean) {
          setState((prev) => ({ ...prev, transcript: clean }));
        }
      };

      rec.onerror = (ev) => {
        recordingKindRef.current = 'none';
        if (ev.error !== 'aborted') {
          setState((prev) => ({
            ...prev,
            phase: 'error',
            errorMessage: 'Allow microphone permission and hold the Mic button while speaking.',
          }));
        }
      };

      rec.onend = () => {
        recordingKindRef.current = 'none';
        if (canceledRecordingRef.current) return;
        const spoken = liveSpeechTranscriptRef.current.trim();
        if (spoken) {
          void processTranscriptWithContext(spoken);
        } else {
          setState((prev) => ({
            ...prev,
            phase: 'error',
            errorMessage: 'No speech detected. Hold the Mic button and speak clearly.',
          }));
        }
      };

      rec.start();
    } catch {
      recordingKindRef.current = 'none';
      setState((prev) => ({
        ...prev,
        phase: 'error',
        errorMessage: 'Unable to start voice recognition. Allow mic access and try again.',
      }));
    }
  }, [language, processTranscriptWithContext]);

  const finishAndProcessListening = useCallback(() => {
    if (recordingKindRef.current === 'media' && mediaRecorderRef.current) {
      const rec = mediaRecorderRef.current;
      if (rec.state === 'recording') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      return;
    }
    if (recordingKindRef.current === 'speech' && speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      return;
    }
    shouldStopWhenReadyRef.current = true;
  }, []);

  const startListeningSession = useCallback(async () => {
    if (!isOnline) {
      onOfflineAiAlert?.('Voice Command');
      return;
    }

    // Automatically & silently capture live 3D puzzle screen frame + puzzle context when Voice Command starts
    screenImageRef.current = onCapturePuzzleSnapshot();
    liveContextRef.current = onGetLivePuzzleContext();
    canceledRecordingRef.current = false;
    shouldStopWhenReadyRef.current = false;

    setCardVisible(true);
    setState((prev) => ({
      ...prev,
      phase: 'listening',
      transcript: '',
      reply: '',
      executedBadges: [],
      errorMessage: '',
      screenAttached: Boolean(screenImageRef.current),
    }));

    const permState = getMediaPermissionState();
    let micDenied = permState.micStatus === 'denied';
    if (navigator.permissions?.query) {
      try {
        const p = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        if (p.state === 'denied') micDenied = true;
        else if (p.state === 'granted') micDenied = false;
      } catch {
        // ignore unsupported permissions query
      }
    }

    if (!micDenied && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        saveMediaPermissionState({ initialPromptDone: true, micStatus: 'granted' });
        if (canceledRecordingRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        audioChunksRef.current = [];
        recordingKindRef.current = 'media';

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          recordingKindRef.current = 'none';
          const fallbackSpokenBeforeStop = liveSpeechTranscriptRef.current.trim();
          cleanupStreams();
          if (canceledRecordingRef.current) return;

          const fallbackSpoken = (
            liveSpeechTranscriptRef.current.trim() || fallbackSpokenBeforeStop
          ).trim();

          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          if (blob.size < 220) {
            if (fallbackSpoken) {
              void processTranscriptWithContext(fallbackSpoken);
              return;
            }
            setState((prev) => ({
              ...prev,
              phase: 'error',
              errorMessage: 'No clear audio caught. Tap Mic to speak again or type below.',
            }));
            return;
          }

          setState((prev) => ({ ...prev, phase: 'processing', errorMessage: '' }));

          const reader = new FileReader();
          reader.onloadend = async () => {
            const base64 = typeof reader.result === 'string' ? reader.result : '';
            if (!base64) {
              if (fallbackSpoken) {
                await processTranscriptWithContext(fallbackSpoken);
              }
              return;
            }
            try {
              const resp = await fetchWithTransientRetry('/api/ai/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64: base64,
                  mimeType: blob.type || 'audio/webm',
                  language: 'auto',
                }),
              });
              const data = await resp.json().catch(() => ({}));
              if (!resp.ok) {
                throw new Error(data.error || 'Transcription busy');
              }
              const transcript = String(data.transcript ?? '').trim();
              if (!transcript) {
                if (fallbackSpoken) {
                  await processTranscriptWithContext(fallbackSpoken);
                  return;
                }
                setState((prev) => ({
                  ...prev,
                  phase: 'error',
                  errorMessage: 'Could not hear words clearly. Tap Mic again or type your command below.',
                }));
                return;
              }
              await processTranscriptWithContext(
                transcript,
                typeof data.detectedLanguage === 'string' ? data.detectedLanguage : undefined,
                typeof data.bcp47 === 'string' ? data.bcp47 : undefined
              );
            } catch (err) {
              if ((typeof navigator !== 'undefined' && !navigator.onLine) || isFetchNetworkFailure(err)) {
                onNetworkOffline?.();
                onOfflineAiAlert?.('Voice Command');
                setState((prev) => ({
                  ...prev,
                  phase: 'error',
                  errorMessage: NO_INTERNET_MESSAGE,
                }));
                return;
              }
              const lateFallback = liveSpeechTranscriptRef.current.trim() || fallbackSpoken;
              if (lateFallback) {
                await processTranscriptWithContext(lateFallback);
                return;
              }
              setState((prev) => ({
                ...prev,
                phase: 'error',
                errorMessage: 'Mic transcription skipped — tap Mic again or type your command below.',
              }));
            }
          };
          reader.readAsDataURL(blob);
        };

        // Run browser SpeechRecognition silently alongside MediaRecorder as an instant zero-downtime fallback
        liveSpeechTranscriptRef.current = '';
        const win = window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionLike;
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        };
        const BgSpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (BgSpeechCtor) {
          try {
            const bgRec = new BgSpeechCtor();
            bgRec.lang = languageLabelToBcp47(language);
            bgRec.interimResults = true;
            bgRec.continuous = true;
            bgRec.maxAlternatives = 1;
            bgRec.onresult = (ev) => {
              let combined = '';
              for (let i = 0; i < ev.results.length; i++) {
                combined += ev.results[i]?.[0]?.transcript ?? '';
              }
              const clean = combined.trim();
              if (clean) {
                liveSpeechTranscriptRef.current = clean;
                setState((prev) =>
                  prev.phase === 'listening' ? { ...prev, transcript: clean } : prev
                );
              }
            };
            bgRec.onerror = () => {
              // Silent fallback only
            };
            bgSpeechRecRef.current = bgRec;
            bgRec.start();
          } catch {
            bgSpeechRecRef.current = null;
          }
        }

        recorder.start(200);
        if (shouldStopWhenReadyRef.current) {
          window.setTimeout(() => {
            if (recorder.state === 'recording') {
              recorder.stop();
            }
          }, 150);
          return;
        }
        // Safety cap (15s) if user tapped and forgot to release/tap again
        autoTimeoutRef.current = window.setTimeout(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
        }, 15000);
        return;
      } catch (err) {
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          saveMediaPermissionState({ initialPromptDone: true, micStatus: 'denied' });
          cleanupStreams();
          setState((prev) => ({
            ...prev,
            phase: 'error',
            errorMessage: 'Microphone access was declined earlier. Type your command below or allow Mic in browser settings.',
          }));
          return;
        }
        cleanupStreams();
      }
    }

    if (micDenied) {
      setState((prev) => ({
        ...prev,
        phase: 'error',
        errorMessage: 'Microphone permission is disabled. Type your command below or enable Mic access in browser settings.',
      }));
      return;
    }

    startSpeechRecognitionFallback();
  }, [
    cleanupStreams,
    isOnline,
    onCapturePuzzleSnapshot,
    onGetLivePuzzleContext,
    onOfflineAiAlert,
    processTranscriptWithContext,
    startSpeechRecognitionFallback,
  ]);

  const cancelListening = useCallback(() => {
    canceledRecordingRef.current = true;
    isHoldingRef.current = false;
    cleanupStreams();
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recordingKindRef.current = 'none';
    setState((prev) => ({ ...prev, phase: 'idle', errorMessage: '' }));
    setCardVisible(false);
  }, [cleanupStreams]);

  // Single-click (non-touch) & tap-to-speak (touchscreen) mic toggle
  const handleMicPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (state.phase === 'processing') return;

      isHoldingRef.current = false;
      pressStartMsRef.current = performance.now();

      if (state.phase === 'listening') {
        startedThisPressRef.current = false;
        finishAndProcessListening();
        return;
      }

      startedThisPressRef.current = true;
      void startListeningSession();
    },
    [finishAndProcessListening, startListeningSession, state.phase]
  );

  const handleMicPointerUp = useCallback(() => {
    isHoldingRef.current = false;
  }, []);

  return {
    voiceState: state,
    cardVisible,
    speakReplies,
    setSpeakReplies,
    setCardVisible,
    handleMicPointerDown,
    handleMicPointerUp,
    startListeningSession,
    finishAndProcessListening,
    cancelListening,
    processVoicePromptText: processTranscriptWithContext,
    replaySpeech: () => speakOut(state.reply, state.bcp47),
  };
}

interface VoiceCommandHudCardProps {
  isOnline: boolean;
  voiceState: VoiceCommandResultState;
  cardVisible: boolean;
  speakReplies: boolean;
  onToggleSpeakReplies: () => void;
  onFinishListening: () => void;
  onCancelListening: () => void;
  onDismiss: () => void;
  onReplaySpeech: () => void;
  onSubmitTextPrompt?: (text: string) => void;
}

export const VoiceCommandHudCard: React.FC<VoiceCommandHudCardProps> = ({
  isOnline,
  voiceState,
  cardVisible,
  speakReplies,
  onToggleSpeakReplies,
  onFinishListening,
  onCancelListening,
  onDismiss,
  onReplaySpeech,
  onSubmitTextPrompt,
}) => {
  const [typedCmd, setTypedCmd] = useState('');

  if (!cardVisible && voiceState.phase !== 'listening' && voiceState.phase !== 'processing') {
    return null;
  }

  const isListening = voiceState.phase === 'listening';
  const isProcessing = voiceState.phase === 'processing';
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0);

  return (
    <div
      data-testid="voice-command-card"
      role="status"
      aria-live="polite"
      className={`pointer-events-auto fixed right-2 sm:right-5 top-[234px] sm:top-[258px] z-30 w-[min(310px,calc(100vw-1rem))] rounded-2xl border p-3 shadow-2xl space-y-2 ${
        isListening
          ? 'border-cyan-400/80 bg-[#0b1120]/96'
          : isProcessing
          ? 'border-cyan-400/70 bg-[#0b1120]/96'
          : 'border-slate-700/85 bg-[#0b1120]/96'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isListening
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/70'
                : isProcessing
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/35'
            }`}
          >
            {isOnline ? <Mic className="w-4 h-4" aria-hidden="true" /> : <WifiOff className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100 truncate">
              {isListening
                ? isTouchDevice
                  ? 'Listening · Tap & Speak'
                  : 'Listening · Speak Now'
                : isProcessing
                ? 'Processing Voice & Screen...'
                : voiceState.phase === 'error'
                ? 'Voice Notice'
                : `Voice Reply · ${voiceState.detectedLanguage}`}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {isListening
                ? isTouchDevice
                  ? 'Any language · Tap Mic or Done when finished'
                  : 'Any language · Click Mic or Done when finished'
                : voiceState.screenAttached
                ? 'Live puzzle screen synced'
                : 'Multilingual voice assistant'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSpeakReplies}
            aria-label={speakReplies ? 'Mute voice reply' : 'Unmute voice reply'}
            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            {speakReplies ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            data-testid="voice-card-close"
            onClick={isListening ? onCancelListening : onDismiss}
            aria-label="Close voice panel"
            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isListening && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <p className="text-[11px] text-cyan-200 leading-snug">
            {voiceState.transcript
              ? `“${voiceState.transcript}”`
              : isTouchDevice
              ? 'Speak now, then tap Mic or Done to send.'
              : 'Speak now, then click Mic or Done to send.'}
          </p>
          <button
            type="button"
            data-testid="voice-stop-process-btn"
            onClick={onFinishListening}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[11px] font-bold text-slate-950 shrink-0 cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {voiceState.transcript && !isListening && (
        <p
          data-testid="voice-heard-text"
          className="text-[11px] text-cyan-200 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5"
        >
          “{voiceState.transcript}”
        </p>
      )}

      {voiceState.executedBadges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {voiceState.executedBadges.map((b, i) => (
            <span
              key={i}
              className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-semibold text-emerald-300"
            >
              ✓ {b}
            </span>
          ))}
        </div>
      )}

      {voiceState.reply && !isListening && !isProcessing && (
        <div className="space-y-1.5">
          <p
            data-testid="voice-reply-text"
            className="text-xs text-slate-100 leading-relaxed whitespace-pre-line"
          >
            {voiceState.reply}
          </p>
          <button
            type="button"
            onClick={onReplaySpeech}
            className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            Speak Reply Again
          </button>
        </div>
      )}

      {voiceState.errorMessage && (
        <p data-testid="voice-error-text" className="text-[11px] text-indigo-300 leading-snug">
          {voiceState.errorMessage}
        </p>
      )}

      {onSubmitTextPrompt && !isListening && !isProcessing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = typedCmd.trim();
            if (!q) return;
            setTypedCmd('');
            onSubmitTextPrompt(q);
          }}
          className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80"
        >
          <input
            type="text"
            value={typedCmd}
            onChange={(e) => setTypedCmd(e.target.value)}
            placeholder="Type voice command..."
            aria-label="Type voice command fallback"
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="h-8 px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[11px] font-bold text-slate-950 shrink-0 cursor-pointer"
          >
            Send
          </button>
        </form>
      )}
    </div>
  );
};
