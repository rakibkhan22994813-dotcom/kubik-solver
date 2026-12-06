import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { ViteDevServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientAiError(err: unknown): { transient: boolean; status?: number; message: string } {
  const message = err instanceof Error ? err.message : String(err ?? 'AI request failed');
  const lower = message.toLowerCase();
  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;
  const transient =
    status === 503 ||
    status === 429 ||
    status === 502 ||
    status === 504 ||
    lower.includes('503') ||
    lower.includes('429') ||
    lower.includes('unavailable') ||
    lower.includes('resource_exhausted') ||
    lower.includes('high demand') ||
    lower.includes('overload') ||
    lower.includes('temporarily') ||
    lower.includes('try again') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout');
  return { transient, status, message };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateGeminiWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  modelChain: string[]
) {
  let lastErr: unknown;
  const attempts: Array<{ model: string; delayMs: number }> = [];
  modelChain.forEach((model, idx) => {
    attempts.push({ model, delayMs: idx === 0 ? 0 : idx === 1 ? 250 : 650 });
  });
  // One final quick retry on the lightweight fallback model if all primary models were transiently busy
  if (modelChain.length > 0) {
    attempts.push({ model: modelChain[modelChain.length - 1], delayMs: 850 });
  }

  for (const step of attempts) {
    if (step.delayMs > 0) {
      await sleep(step.delayMs);
    }
    try {
      const response = await ai.models.generateContent({
        ...params,
        model: step.model,
      });
      return { response, usedModel: step.model };
    } catch (err) {
      lastErr = err;
      const info = isTransientAiError(err);
      const isAuthFailure =
        info.status === 401 ||
        info.status === 403 ||
        /api[_\s]?key.*invalid|permission_denied/i.test(info.message);
      if (isAuthFailure) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Gemini model temporarily unavailable.');
}

function parseBase64Payload(
  raw: unknown,
  fallbackMime: string
): { mimeType: string; data: string } | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const match = /^data:([^;]+);base64,(.+)$/i.exec(trimmed);
  if (match) {
    return { mimeType: match[1] || fallbackMime, data: match[2] };
  }
  return { mimeType: fallbackMime, data: trimmed };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // Online-only AI Command Router (Voice & Prompt -> Structured Puzzle Actions)
  app.post('/api/ai/command', async (req, res) => {
    try {
      const {
        prompt,
        language = 'English',
        detectedLanguage,
        family = 'cube',
        size = 3,
        behaviorSummary = '',
        screenImageBase64,
        puzzleContext,
      } = req.body ?? {};

      const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
      if (!cleanPrompt) {
        res.status(400).json({ error: 'Prompt text is required.' });
        return;
      }

      const langHint =
        typeof detectedLanguage === 'string' && detectedLanguage.trim()
          ? detectedLanguage.trim()
          : '';

      const systemPrompt = [
        'You are KUBIK AI, a multilingual twisty-puzzle voice & strategy assistant.',
        `CRITICAL LANGUAGE RULE: Detect the language used in the user's prompt${langHint ? ` (audio hint: ${langHint})` : ''}. Respond STRICTLY in that exact same language and script (e.g., Bengali in Bengali script, Banglish in natural Banglish/Bengali, Hindi in Hindi, Arabic in Arabic, Spanish in Spanish, English in English, etc.). Only fall back to ${String(language)} if the language is completely ambiguous.`,
        `Current puzzle: ${Number(size)}x${Number(size)} ${String(family)}.`,
        puzzleContext ? `Live puzzle state: ${JSON.stringify(puzzleContext).slice(0, 1200)}` : '',
        behaviorSummary ? `Player telemetry: ${String(behaviorSummary)}` : '',
        'Understand BOTH what the user asked AND any actions needed on the 3D puzzle. If a live screen image of the puzzle is attached, examine it carefully when answering questions or giving solve advice.',
        'Allowed action types: switch_puzzle(family,size), scramble(intensity), apply_formula(formulaQuery), apply_moves(notation), auto_solve(level), step_solve(), undo(), reset(), toggle_smart_cube(enabled,style), set_speed(speed), set_background(background), open_view(view).',
        'Supported puzzle families: cube, mirror, pyraminx, megaminx, skewb, axis (sizes 2..10).',
        'Return strictly valid JSON: {"reply": string, "detectedLanguage": string, "replyBcp47": string, "actions": Array<object>}.',
      ]
        .filter(Boolean)
        .join('\n');

      const ai = getGeminiClient();
      const parsedScreenImg = parseBase64Payload(screenImageBase64, 'image/jpeg');
      const commandContents = parsedScreenImg
        ? [
            {
              role: 'user',
              parts: [
                { text: cleanPrompt },
                {
                  inlineData: {
                    mimeType: parsedScreenImg.mimeType,
                    data: parsedScreenImg.data,
                  },
                },
              ],
            },
          ]
        : cleanPrompt;

      const { response } = await generateGeminiWithFallback(
        ai,
        {
          contents: commandContents,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: { type: Type.STRING, description: 'Concise reply strictly in the detected input language' },
                detectedLanguage: { type: Type.STRING, description: 'Language of the user prompt and reply' },
                replyBcp47: { type: Type.STRING, description: 'BCP-47 locale tag matching detectedLanguage, e.g. bn-BD or en-US' },
                actions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING },
                      family: { type: Type.STRING },
                      size: { type: Type.NUMBER },
                      intensity: { type: Type.STRING },
                      formulaQuery: { type: Type.STRING },
                      notation: { type: Type.STRING },
                      level: { type: Type.STRING },
                      enabled: { type: Type.BOOLEAN },
                      style: { type: Type.STRING },
                      speed: { type: Type.NUMBER },
                      background: { type: Type.STRING },
                      view: { type: Type.STRING },
                    },
                    required: ['type'],
                  },
                },
              },
              required: ['reply', 'actions'],
            },
          },
        },
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
        reply: String(parsed.reply || ''),
        detectedLanguage: typeof parsed.detectedLanguage === 'string' ? parsed.detectedLanguage : undefined,
        replyBcp47: typeof parsed.replyBcp47 === 'string' ? parsed.replyBcp47 : undefined,
        provider: 'gemini',
      });
    } catch (err) {
      const info = isTransientAiError(err);
      res.status(info.transient ? 503 : 500).json({
        error: info.message || 'AI command request failed.',
        retryable: info.transient,
      });
    }
  });

  // Online-only AI Coach Chat (Persona + Live Puzzle Context + Optional Canvas Vision)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const {
        message,
        language = 'English',
        family = 'cube',
        size = 3,
        moveCount = 0,
        behaviorSummary = '',
        coachPersona = 'speedrun',
        puzzleContext,
        screenImageBase64,
        history = [],
      } = req.body ?? {};

      const cleanMessage = typeof message === 'string' ? message.trim() : '';
      if (!cleanMessage) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      const personaDirective =
        coachPersona === 'beginner'
          ? 'Coach Persona: Beginner Guide — explain concepts warmly step-by-step without overwhelming jargon.'
          : coachPersona === 'algorithm'
          ? 'Coach Persona: Algorithm Tutor — emphasize exact WCA triggers (sexy move, sledgehammer, OLL/PLL/commutators) and pattern recognition.'
          : coachPersona === 'explorer'
          ? 'Coach Persona: Puzzle Explorer — teach how different cube geometries (Mirror, Pyraminx, Megaminx, Skewb, Axis) relate to 3x3 logic.'
          : 'Coach Persona: Speedrun Pro — emphasize TPS efficiency, ergonomic fingertricks, lookahead, and move-count reduction.';

      const systemPrompt = [
        `You are KUBIK AI Speedcubing Coach. Detect the exact language used in the user's message (defaulting to ${String(language)} only if unclear) and reply clearly in THAT SAME language.`,
        personaDirective,
        `Active puzzle: ${Number(size)}x${Number(size)} ${String(family)} (${Number(moveCount)} moves applied).`,
        puzzleContext ? `Live puzzle state: ${JSON.stringify(puzzleContext).slice(0, 1000)}` : '',
        behaviorSummary ? `Observed style: ${String(behaviorSummary)}` : '',
        'Include concrete WCA move tokens when helpful and keep guidance crisp, practical, and accurate.',
      ]
        .filter(Boolean)
        .join('\n');

      const trimmedHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .map((h: { role?: string; text?: string }) => ({
              role: h?.role === 'user' ? ('user' as const) : ('assistant' as const),
              content: String(h?.text ?? '').slice(0, 1200),
            }))
            .filter((h) => h.content.length > 0)
        : [];

      const ai = getGeminiClient();
      const parsedChatImg = parseBase64Payload(screenImageBase64, 'image/jpeg');
      const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        { text: cleanMessage },
      ];
      if (parsedChatImg) {
        userParts.push({
          inlineData: {
            mimeType: parsedChatImg.mimeType,
            data: parsedChatImg.data,
          },
        });
      }
      const contents = [
        ...trimmedHistory.map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }],
        })),
        { role: 'user', parts: userParts },
      ];
      const { response } = await generateGeminiWithFallback(
        ai,
        {
          contents,
          config: {
            systemInstruction: systemPrompt,
          },
        },
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
      );
      res.json({ reply: response.text ?? '', provider: 'gemini' });
    } catch (err) {
      const info = isTransientAiError(err);
      res.status(info.transient ? 503 : 500).json({
        error: info.message || 'AI chat request failed.',
        retryable: info.transient,
      });
    }
  });

  // Online-only AI Voice Transcription (Automatic any-language detection)
  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm', language = 'auto' } = req.body ?? {};
      const parsedAudio = parseBase64Payload(audioBase64, String(mimeType));
      if (!parsedAudio) {
        res.status(400).json({ error: 'Audio payload is required.' });
        return;
      }
      const ai = getGeminiClient();
      const cleanMime = (parsedAudio.mimeType.split(';')[0] || 'audio/webm').trim();
      const audioContents = [
        {
          role: 'user',
          parts: [
            {
              text: [
                'Transcribe the spoken twisty-puzzle voice command or question verbatim.',
                `The speaker may speak ANY language (English, Bengali, Hindi, Arabic, Urdu, Spanish, French, Japanese, etc.; profile hint: ${String(language)}).`,
                'Preserve the exact spoken language/script without translating it.',
                'Return strictly valid JSON: {"transcript": string, "detectedLanguage": string, "bcp47": string}.',
              ].join('\n'),
            },
            {
              inlineData: {
                mimeType: cleanMime,
                data: parsedAudio.data,
              },
            },
          ],
        },
      ];

      let responseText = '';
      try {
        const { response } = await generateGeminiWithFallback(
          ai,
          {
            contents: audioContents,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  transcript: { type: Type.STRING },
                  detectedLanguage: { type: Type.STRING },
                  bcp47: { type: Type.STRING },
                },
                required: ['transcript', 'detectedLanguage', 'bcp47'],
              },
            },
          },
          ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-3.5-transcribe']
        );
        responseText = (response.text ?? '').trim();
      } catch {
        const { response } = await generateGeminiWithFallback(
          ai,
          { contents: audioContents },
          ['gemini-3.5-transcribe', 'gemini-3.1-flash-lite']
        );
        responseText = (response.text ?? '').trim();
      }

      const rawText = responseText.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
      try {
        const parsed = JSON.parse(rawText);
        res.json({
          transcript: String(parsed.transcript ?? '').trim(),
          detectedLanguage: String(parsed.detectedLanguage ?? 'English'),
          bcp47: String(parsed.bcp47 ?? 'en-US'),
        });
      } catch {
        res.json({ transcript: rawText, detectedLanguage: 'English', bcp47: 'en-US' });
      }
    } catch (err) {
      const info = isTransientAiError(err);
      res.status(info.transient ? 503 : 500).json({
        error: info.message || 'Voice transcription failed.',
        retryable: info.transient,
      });
    }
  });

  // Online-only AI Live Screen Analysis
  app.post('/api/ai/analyze-screen', async (req, res) => {
    try {
      const {
        imageBase64,
        language = 'English',
        family = 'cube',
        size = 3,
        puzzleContext = {},
      } = req.body ?? {};
      const parsedImg = parseBase64Payload(imageBase64, 'image/jpeg');
      if (!parsedImg) {
        res.status(400).json({ error: 'Screen frame image is required.' });
        return;
      }

      const ai = getGeminiClient();
      const { response } = await generateGeminiWithFallback(
        ai,
        {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: [
                    `Analyze this ${Number(size)}x${Number(size)} ${String(family)} twisty puzzle view and reply in ${String(language)}.`,
                    `Live telemetry: ${JSON.stringify(puzzleContext).slice(0, 1200)}`,
                    'Describe the current puzzle condition and provide concise next solving steps and valid WCA move tokens.',
                  ].join('\n'),
                },
                {
                  inlineData: {
                    mimeType: parsedImg.mimeType,
                    data: parsedImg.data,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                puzzleState: { type: Type.STRING },
                solveGuide: { type: Type.STRING },
                suggestedMoves: { type: Type.ARRAY, items: { type: Type.STRING } },
                confidence: { type: Type.NUMBER },
              },
              required: ['puzzleState', 'solveGuide', 'suggestedMoves', 'confidence'],
            },
          },
        },
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const info = isTransientAiError(err);
      res.status(info.transient ? 503 : 500).json({
        error: info.message || 'Screen analysis failed.',
        retryable: info.transient,
      });
    }
  });

  // Online-only AI Speedcubing Coach & Fingertrick Analyzer
  app.post('/api/ai/coach', async (req, res) => {
    try {
      const { cubeSize, mode, moveCount, upcomingMoves, currentStage } = req.body ?? {};
      const ai = getGeminiClient();

      const prompt = [
        `Puzzle: ${cubeSize === 2 ? '2x2x2 Pocket Cube' : '3x3x3 Classic Cube'}`,
        `Mode: ${String(mode || 'SOLVER')}`,
        `Moves applied so far: ${Number(moveCount || 0)}`,
        `Current solver stage: ${String(currentStage || 'Scramble Inspection')}`,
        `Next planned solver moves: ${Array.isArray(upcomingMoves) && upcomingMoves.length > 0 ? upcomingMoves.slice(0, 12).join(' ') : 'None (already solved or awaiting scramble)'}`,
      ].join('\n');

      const { response } = await generateGeminiWithFallback(
        ai,
        {
          contents: prompt,
          config: {
            systemInstruction:
              'You are KUBIK AI Coach, an expert WCA speedcubing instructor. Give concise, practical fingertrick and lookahead coaching for the user puzzle state. Keep every field crisp and actionable.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING, description: 'Short 4-7 word coaching focus' },
                fingertrickTip: {
                  type: Type.STRING,
                  description: 'Specific finger/wrist execution tip for the next moves (1-2 sentences)',
                },
                lookaheadAdvice: {
                  type: Type.STRING,
                  description: 'What pieces or stage to watch next (1-2 sentences)',
                },
                recommendedDrill: {
                  type: Type.STRING,
                  description: 'Short 1-sentence practice drill to build speed',
                },
              },
              required: ['headline', 'fingertrickTip', 'lookaheadAdvice', 'recommendedDrill'],
            },
          },
        },
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ ok: true, coaching: parsed });
    } catch (err) {
      const info = isTransientAiError(err);
      res.status(info.transient ? 503 : 500).json({
        ok: false,
        error: info.message || 'AI Coach request failed.',
        retryable: info.transient,
      });
    }
  });

  const httpServer = http.createServer(app);
  let viteServer: ViteDevServer | null = null;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.on('error', (err) => {
    console.error('KUBIK server failed to bind:', err);
    process.exit(1);
  });

  const shutdown = async () => {
    try {
      if (viteServer) {
        await viteServer.close();
      }
    } catch {
      // ignore close errors during shutdown
    }
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGTERM', () => {
    void shutdown();
  });
  process.once('SIGINT', () => {
    void shutdown();
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`KUBIK server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal KUBIK server startup error:', err);
  process.exit(1);
});
