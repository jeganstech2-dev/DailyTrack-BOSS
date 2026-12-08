import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId for ID token verification (no IAM required)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (typeof raw.projectId === 'string' && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch {
  // Handled gracefully below
}

const adminApp =
  firebaseProjectId
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

interface AuthenticatedRequest extends Request {
  uid?: string;
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!adminApp) {
    res.status(503).json({ error: 'Firebase authentication is not configured on this server.' });
    return;
  }
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty ID token.' });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

interface HabitSummary {
  title: string;
  category: string;
  targetValue: number;
  targetUnit: string;
  scheduledTime?: string;
}

interface DayLogSummary {
  dateKey: string;
  completionPct: number;
  completedCount: number;
  totalCount: number;
  completedTitles: string[];
  missedTitles: string[];
}

interface HabitContextPayload {
  fullName?: string;
  username?: string;
  currentDateKey?: string;
  currentStreak?: number;
  todayCompletionPct?: number;
  todayCompletedCount?: number;
  todayTotalCount?: number;
  completedTodayTitles?: string[];
  pendingTodayTitles?: string[];
  habits?: HabitSummary[];
  recentLogs?: DayLogSummary[];
  goals?: {
    personalGoals?: string;
    dailyWaterTargetLiters?: number;
    screenTimeLimitHours?: number;
    wakeUpTime?: string;
    sleepTime?: string;
  };
}

function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/assistant', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      mode?: string;
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      habitContext?: HabitContextPayload;
    };

    const mode = sanitizeString(body.mode, 40) || 'chat';
    const userMessage = sanitizeString(body.message, 2000);
    const ctx: HabitContextPayload = body.habitContext && typeof body.habitContext === 'object' ? body.habitContext : {};

    if (mode === 'chat' && !userMessage) {
      res.status(400).json({ error: 'Please enter a message for your AI habit coach.' });
      return;
    }

    const safeContext = {
      name: sanitizeString(ctx.fullName, 80),
      username: sanitizeString(ctx.username, 30),
      todayDate: sanitizeString(ctx.currentDateKey, 10),
      currentStreakDays: typeof ctx.currentStreak === 'number' ? ctx.currentStreak : 0,
      today: {
        completionPct: typeof ctx.todayCompletionPct === 'number' ? ctx.todayCompletionPct : 0,
        completedCount: typeof ctx.todayCompletedCount === 'number' ? ctx.todayCompletedCount : 0,
        totalCount: typeof ctx.todayTotalCount === 'number' ? ctx.todayTotalCount : 0,
        completedToday: Array.isArray(ctx.completedTodayTitles) ? ctx.completedTodayTitles.slice(0, 30) : [],
        pendingToday: Array.isArray(ctx.pendingTodayTitles) ? ctx.pendingTodayTitles.slice(0, 30) : [],
      },
      activeHabits: Array.isArray(ctx.habits) ? ctx.habits.slice(0, 30) : [],
      recentDailyLogs: Array.isArray(ctx.recentLogs) ? ctx.recentLogs.slice(0, 31) : [],
      personalGoals: ctx.goals || {},
    };

    const modePrompts: Record<string, string> = {
      weekly_summary:
        'Generate a concise, grounded weekly progress summary based strictly on the recorded recentDailyLogs and today stats. Highlight consistency trends, best-performing habits, and realistic next steps.',
      missed_habits:
        'Analyze the recorded recentDailyLogs and pendingToday habits to identify which habits are most frequently missed or pending, and give practical, low-friction ways to complete them consistently.',
      routine_builder:
        'Using the user activeHabits and wakeUpTime/sleepTime goals, organize a realistic, time-blocked morning-to-evening daily routine that feels sustainable.',
      screen_time:
        'Provide practical, evidence-based strategies to help the user stay within their screenTimeLimitHours goal, anchored to their existing habits and evening wind-down.',
      chat: userMessage,
    };

    const promptText = modePrompts[mode] || userMessage;

    const systemInstruction = [
      'You are the DailyTrack AI Personal Habit & Productivity Coach.',
      'STRICT GROUNDING RULE: You MUST NEVER fabricate, invent, or guess habit history, dates, streaks, or completion numbers.',
      'Only cite facts, dates, habit names, and percentages present in the USER DATA CONTEXT JSON below.',
      'If the user has few or zero logged past days, clearly say so and focus on today and building momentum.',
      'Be warm, encouraging, direct, and practical. Format responses cleanly with short paragraphs and concise bullet points.',
      '',
      'USER DATA CONTEXT (Actual Stored Data):',
      JSON.stringify(safeContext, null, 2),
    ].join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      if (mode === 'chat' && Array.isArray(body.history)) {
        for (const item of body.history.slice(-10)) {
          if ((item.role === 'user' || item.role === 'model') && typeof item.text === 'string' && item.text.trim()) {
            contents.push({
              role: item.role,
              parts: [{ text: item.text.slice(0, 2000) }],
            });
          }
        }
      }
      contents.push({ role: 'user', parts: [{ text: promptText }] });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'The AI assistant returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI coaching response.';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DailyTrack AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
