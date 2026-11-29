import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type {Request, Response, NextFunction} from 'express';
import {repository} from './server/store.ts';
import {
  askGrowthCoach,
  generateContentCalendar,
  generateGrowthCoachReport,
  generateMonetizationStrategy,
  generateSeoPack,
  generateSmartAutoSchedule,
  generateVideoScript,
} from './server/gemini.ts';
import {fetchYouTubeChannelSnapshot, isYouTubeConfigured} from './server/youtube.ts';
import type {Channel, Language, UserProfile, WorkspaceState} from './src/types.ts';

// Load local overrides (.env.local) first, then .env; existing process.env secrets always win
try {
  dotenv.config({path: '.env.local'});
  dotenv.config();
} catch (envErr) {
  console.warn('[Server] Non-fatal .env load warning:', envErr instanceof Error ? envErr.message : String(envErr));
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Keep the server alive if a transient async rejection or socket error occurs
process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  console.error('[Server] Unhandled promise rejection:', sanitizeUpstreamMessage(msg));
});

process.on('uncaughtException', (err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[Server] Uncaught exception:', sanitizeUpstreamMessage(msg));
  const code = (err as NodeJS.ErrnoException)?.code;
  if (code === 'EADDRINUSE' || code === 'EACCES') {
    process.exit(1);
  }
});

interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  authToken?: string;
}

// Simple in-memory rate limiter for auth & AI endpoints
const rateBuckets = new Map<string, {count: number; resetAt: number}>();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, {count: 1, resetAt: now + windowMs});
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length >= 32 ? token : null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({error: 'Authentication required.', code: 'UNAUTHORIZED'});
      return;
    }
    const user = repository.verifySession(token);
    if (!user) {
      res.status(401).json({error: 'Session expired or invalid.', code: 'INVALID_SESSION'});
      return;
    }
    req.user = user;
    req.authToken = token;
    next();
  } catch (err) {
    console.error('[Auth requireAuth]', err instanceof Error ? err.message : String(err));
    if (!res.headersSent) {
      res.status(500).json({error: 'Authentication verification failed.', code: 'AUTH_ERROR'});
    }
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isValidChannelPayload(channel: unknown): channel is Channel {
  if (!channel || typeof channel !== 'object') return false;
  const c = channel as Partial<Channel>;
  return (
    typeof c.id === 'string' &&
    typeof c.name === 'string' &&
    typeof c.niche === 'string' &&
    c.stats !== undefined &&
    typeof c.stats === 'object'
  );
}

function sanitizeUpstreamMessage(raw: string): string {
  // Strip any accidental key-like tokens and keep message concise
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

// Avoid 502/503/504 on API JSON responses because reverse proxies intercept them with an HTML splash page
function safeApiErrorStatus(status: number | undefined): number {
  if (!status || status < 400 || status >= 600) return 500;
  if (status === 503) return 412;
  if (status === 504) return 408;
  if (status === 502) return 422;
  return status;
}

function formatAiError(err: unknown): {
  status: number;
  message: string;
  code: string;
  details?: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const typed = err as {status?: number; code?: string; name?: string};
  const cleanDetail = sanitizeUpstreamMessage(raw);

  if (typed.code === 'MISSING_API_KEY') {
    return {
      status: 412,
      code: 'MISSING_API_KEY',
      message:
        'Missing AI API configuration: GEMINI_API_KEY is not set on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      details: cleanDetail,
    };
  }
  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid') ||
    typed.status === 401 ||
    typed.status === 403 ||
    raw.includes('403')
  ) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'Invalid or unauthorized Gemini API key. Please verify GEMINI_API_KEY in Settings > Secrets.',
      details: cleanDetail,
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || typed.status === 429 || raw.includes('429')) {
    return {
      status: 429,
      code: 'QUOTA_EXHAUSTED',
      message:
        'Gemini API quota or rate limit exceeded. Please wait briefly or check your API key billing tier.',
      details: cleanDetail,
    };
  }
  if (raw.includes('NOT_FOUND') || typed.status === 404 || raw.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `Requested AI model is currently unavailable (${cleanDetail}).`,
      details: cleanDetail,
    };
  }
  if (
    typed.code === 'AI_TIMEOUT' ||
    typed.name === 'AbortError' ||
    /timeout|timed out|ETIMEDOUT/i.test(raw)
  ) {
    return {
      status: 408,
      code: 'AI_TIMEOUT',
      message: 'AI request timed out before the model responded. Please try again.',
      details: cleanDetail,
    };
  }
  if (
    /fetch failed|ECONNREFUSED|ENOTFOUND|ECONNRESET|socket hang up|network/i.test(raw)
  ) {
    return {
      status: 422,
      code: 'NETWORK_ERROR',
      message: `Network error while contacting the AI service (${cleanDetail}). Please check connectivity and try again.`,
      details: cleanDetail,
    };
  }
  if (
    typed.code === 'INVALID_AI_RESPONSE' ||
    err instanceof SyntaxError ||
    /Empty response|invalid JSON|incomplete SEO/i.test(raw)
  ) {
    return {
      status: 422,
      code: 'INVALID_AI_RESPONSE',
      message: cleanDetail || 'The AI service returned an invalid or incomplete response.',
      details: cleanDetail,
    };
  }
  if (raw.includes('INVALID_ARGUMENT') || typed.status === 400) {
    return {
      status: 400,
      code: 'BAD_REQUEST',
      message: `AI request rejected as invalid: ${cleanDetail}`,
      details: cleanDetail,
    };
  }
  return {
    status: safeApiErrorStatus(typed.status),
    code: 'AI_REQUEST_FAILED',
    message: cleanDetail
      ? `AI generation failed: ${cleanDetail}`
      : 'AI generation failed due to an unexpected server error.',
    details: cleanDetail,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '2mb'}));

  // Security headers compatible with AI Studio iframe preview & Capacitor Android WebView
  const allowedCorsOrigins = new Set<string>([
    'https://localhost',
    'capacitor://localhost',
    'http://localhost',
    'http://localhost:3000',
  ]);
  for (const candidate of [process.env.APP_URL, process.env.SHARED_APP_URL]) {
    if (candidate) {
      try {
        allowedCorsOrigins.add(new URL(candidate).origin);
      } catch {
        // ignore invalid env URL
      }
    }
  }

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    if (origin && req.path.startsWith('/api/') && allowedCorsOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  const isSafeSupabasePublishableKey = (key: string): boolean => {
    const trimmed = key.trim();
    if (!trimmed) return false;
    if (/^sb_secret_/i.test(trimmed) || /service_role/i.test(trimmed)) return false;
    const parts = trimmed.split('.');
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
          role?: string;
        };
        if (payload?.role && payload.role.toLowerCase() === 'service_role') {
          return false;
        }
      } catch {
        // Non-JWT publishable key (e.g. sb_publishable_...)
      }
    }
    return true;
  };

  const getPublicSupabaseConfig = (): {
    url: string;
    publishableKey: string;
    configured: boolean;
  } => {
    const rawUrl = (
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      ''
    ).trim();
    const rawKey = (
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim();

    let url = '';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          url = parsed.toString().replace(/\/+$/, '');
        }
      } catch {
        url = '';
      }
    }
    const publishableKey = isSafeSupabasePublishableKey(rawKey) ? rawKey : '';
    return {
      url,
      publishableKey,
      configured: Boolean(url && publishableKey),
    };
  };

  // Runtime public Supabase config bridge (exposes ONLY public SUPABASE_URL & SUPABASE_PUBLISHABLE_KEY, never secret keys)
  app.get('/api/supabase-config.js', (_req, res) => {
    const cfg = getPublicSupabaseConfig();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const serialized = JSON.stringify({
      url: cfg.url,
      publishableKey: cfg.publishableKey,
    });
    res.send(`window.__SUPABASE_CONFIG__ = ${serialized};\n`);
  });

  // JSON variant for Capacitor Android native app runtime bootstrap (no keys baked into APK)
  app.get('/api/supabase/config', (_req, res) => {
    const cfg = getPublicSupabaseConfig();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.json({
      url: cfg.url,
      publishableKey: cfg.publishableKey,
      configured: cfg.configured,
    });
  });

  // Downloadable verified Android release APK (stored outside dist/ so Capacitor never bundles it recursively)
  app.get('/api/download/android-apk', (_req, res) => {
    const releasesDir = path.resolve(process.cwd(), 'releases');
    const apkPath = path.resolve(releasesDir, 'YouTube-Growth-Assistant-release.apk');
    if (!apkPath.startsWith(releasesDir + path.sep) || !fs.existsSync(apkPath)) {
      res.status(404).json({
        error: 'Release APK file is not available on the server.',
        code: 'APK_NOT_FOUND',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="YouTube-Growth-Assistant-release.apk"',
    );
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(apkPath);
  });

  // Live Supabase connectivity check for Auth + all 8 PostgREST tables (returns status only, never keys)
  app.get('/api/supabase/health', async (_req, res) => {
    const cfg = getPublicSupabaseConfig();
    if (!cfg.configured) {
      res.status(412).json({
        configured: false,
        error:
          'SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are not configured on the server. Add them in Settings > Secrets.',
      });
      return;
    }

    const tables = [
      'profiles',
      'seo_projects',
      'thumbnail_projects',
      'keyword_research_project',
      'video_ideas',
      'competitor_analysis',
      'content_calendar',
      'user_activity',
    ] as const;

    try {
      const headers = {
        apikey: cfg.publishableKey,
        Authorization: `Bearer ${cfg.publishableKey}`,
        Accept: 'application/json',
      };
      const [authRes, ...tableResults] = await Promise.all([
        fetch(`${cfg.url}/auth/v1/settings`, {headers}).then(
          (r) => ({ok: r.ok, status: r.status}),
          (err) => ({ok: false, status: 0, error: err instanceof Error ? err.message : String(err)}),
        ),
        ...tables.map(async (table) => {
          try {
            const r = await fetch(`${cfg.url}/rest/v1/${table}?select=*&limit=0`, {headers});
            return {table, reachable: r.ok, status: r.status};
          } catch (err) {
            return {
              table,
              reachable: false,
              status: 0,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        }),
      ]);

      res.json({
        configured: true,
        host: new URL(cfg.url).host,
        auth: authRes,
        tables: tableResults,
        allTablesReachable: tableResults.every((t) => t.reachable),
      });
    } catch (err) {
      res.status(422).json({
        configured: true,
        error: sanitizeUpstreamMessage(
          err instanceof Error ? err.message : 'Failed to reach Supabase project.',
        ),
      });
    }
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    const hasGeminiKey =
      Boolean(process.env.GEMINI_API_KEY?.trim()) &&
      process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY';
    const supa = getPublicSupabaseConfig();
    res.json({
      status: 'ok',
      aiConfigured: hasGeminiKey,
      youtubeConfigured: isYouTubeConfigured(),
      supabaseConfigured: supa.configured,
      timestamp: new Date().toISOString(),
    });
  });

  // Auth routes
  const authLimiter = createRateLimiter(25, 60_000);

  app.post('/api/auth/register', authLimiter, (req, res) => {
    try {
      const {name, email, password, initialWorkspace} = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
        res.status(400).json({error: 'Name must be between 2 and 80 characters.'});
        return;
      }
      if (typeof email !== 'string' || !isValidEmail(email.trim())) {
        res.status(400).json({error: 'Please enter a valid email address.'});
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({error: 'Password must be at least 8 characters long.'});
        return;
      }

      const safeWorkspace =
        initialWorkspace &&
        typeof initialWorkspace === 'object' &&
        Array.isArray((initialWorkspace as WorkspaceState).channels)
          ? (initialWorkspace as WorkspaceState)
          : undefined;

      const result = repository.registerUser(name, email, password, safeWorkspace);
      if ('error' in result) {
        res.status(409).json({error: 'An account with this email already exists.', code: result.error});
        return;
      }
      res.status(201).json({user: result.user, token: result.token});
    } catch (err) {
      console.error('[Auth /api/auth/register]', err instanceof Error ? err.message : String(err));
      if (!res.headersSent) {
        res.status(500).json({error: 'Account registration failed.', code: 'AUTH_ERROR'});
      }
    }
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    try {
      const {email, password} = req.body ?? {};
      if (typeof email !== 'string' || !isValidEmail(email.trim()) || typeof password !== 'string') {
        res.status(400).json({error: 'Please provide a valid email and password.'});
        return;
      }
      const result = repository.loginUser(email, password);
      if ('error' in result) {
        res.status(401).json({error: 'Invalid email or password.', code: result.error});
        return;
      }
      const workspace = repository.getWorkspace(result.user.id);
      res.json({user: result.user, token: result.token, workspace});
    } catch (err) {
      console.error('[Auth /api/auth/login]', err instanceof Error ? err.message : String(err));
      if (!res.headersSent) {
        res.status(500).json({error: 'Sign in failed due to a server error.', code: 'AUTH_ERROR'});
      }
    }
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      if (req.authToken) {
        repository.revokeSession(req.authToken);
      }
      res.json({ok: true});
    } catch (err) {
      console.error('[Auth /api/auth/logout]', err instanceof Error ? err.message : String(err));
      if (!res.headersSent) {
        res.status(500).json({error: 'Logout failed.', code: 'AUTH_ERROR'});
      }
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({user: req.user});
  });

  // Protected user workspace persistence
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const workspace = repository.getWorkspace(req.user!.id);
      res.json({workspace});
    } catch (err) {
      console.error('[Workspace GET]', err instanceof Error ? err.message : String(err));
      if (!res.headersSent) {
        res.status(500).json({error: 'Failed to load workspace.', code: 'WORKSPACE_ERROR'});
      }
    }
  });

  app.put('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const {workspace} = req.body ?? {};
      if (
        !workspace ||
        typeof workspace !== 'object' ||
        !Array.isArray(workspace.channels) ||
        typeof workspace.activeChannelId !== 'string'
      ) {
        res.status(400).json({error: 'Invalid workspace payload.'});
        return;
      }
      repository.saveWorkspace(req.user!.id, workspace as WorkspaceState);
      res.json({ok: true, savedAt: new Date().toISOString()});
    } catch (err) {
      console.error('[Workspace PUT]', err instanceof Error ? err.message : String(err));
      if (!res.headersSent) {
        res.status(500).json({error: 'Failed to save workspace.', code: 'WORKSPACE_ERROR'});
      }
    }
  });

  // Server-side AI routes (Gemini 4 Hydrogen)
  const aiLimiter = createRateLimiter(20, 60_000);

  app.post('/api/ai/seo', aiLimiter, async (req, res) => {
    try {
      const {channel, topic, channelNiche, audience, format, outputLanguage, draftTitle} =
        req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.'});
        return;
      }
      if (typeof topic !== 'string' || topic.trim().length < 3 || topic.length > 300) {
        res.status(400).json({error: 'Please enter a video topic (3-300 characters).'});
        return;
      }
      const data = await generateSeoPack({
        channel,
        topic: topic.trim(),
        channelNiche:
          typeof channelNiche === 'string' && channelNiche.trim()
            ? channelNiche.trim().slice(0, 140)
            : undefined,
        audience: typeof audience === 'string' ? audience.trim().slice(0, 200) : '',
        format: format === 'short' ? 'short' : 'long',
        outputLanguage: typeof outputLanguage === 'string' ? outputLanguage : 'bn',
        draftTitle: typeof draftTitle === 'string' ? draftTitle.trim().slice(0, 140) : undefined,
      });
      res.json({data});
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/seo]', formatted.code, formatted.details || formatted.message);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        details: formatted.details,
      });
    }
  });

  app.post('/api/ai/content-plan', aiLimiter, async (req, res) => {
    try {
      const {channel, niche, goal, uiLanguage} = req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.', code: 'BAD_REQUEST'});
        return;
      }
      const lang: Language = uiLanguage === 'en' ? 'en' : 'bn';
      const items = await generateContentCalendar({
        channel,
        niche:
          typeof niche === 'string' && niche.trim() ? niche.trim().slice(0, 140) : undefined,
        goal: typeof goal === 'string' ? goal.trim().slice(0, 240) : '',
        uiLanguage: lang,
      });
      res.json({items});
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/content-plan]', formatted.code, formatted.details || formatted.message);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        details: formatted.details,
      });
    }
  });

  app.post('/api/ai/script', aiLimiter, async (req, res) => {
    try {
      const {channel, topic, format, tone, uiLanguage} = req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.', code: 'BAD_REQUEST'});
        return;
      }
      if (typeof topic !== 'string' || topic.trim().length < 3 || topic.length > 300) {
        res.status(400).json({error: 'Please enter a video topic for the script.', code: 'BAD_REQUEST'});
        return;
      }
      const lang: Language = uiLanguage === 'en' ? 'en' : 'bn';
      const script = await generateVideoScript({
        channel,
        topic: topic.trim(),
        format: format === 'short' ? 'short' : 'long',
        tone: typeof tone === 'string' ? tone.trim().slice(0, 120) : '',
        uiLanguage: lang,
      });
      res.json({script});
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/script]', formatted.code, formatted.details || formatted.message);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        details: formatted.details,
      });
    }
  });

  app.post('/api/ai/monetization-strategy', aiLimiter, async (req, res) => {
    try {
      const {channel, uiLanguage} = req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.', code: 'BAD_REQUEST'});
        return;
      }
      const lang: Language = uiLanguage === 'en' ? 'en' : 'bn';
      const strategy = await generateMonetizationStrategy({
        channel,
        uiLanguage: lang,
      });
      res.json({strategy});
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/monetization-strategy]', formatted.code, formatted.details || formatted.message);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        details: formatted.details,
      });
    }
  });

  app.post('/api/ai/growth-coach', aiLimiter, async (req, res) => {
    try {
      const {channel, focusQuestion, uiLanguage} = req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.', code: 'BAD_REQUEST'});
        return;
      }
      const lang: Language = uiLanguage === 'en' ? 'en' : 'bn';
      const report = await generateGrowthCoachReport({
        channel,
        focusQuestion:
          typeof focusQuestion === 'string' ? focusQuestion.trim().slice(0, 300) : undefined,
        uiLanguage: lang,
      });
      res.json({report});
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/growth-coach]', formatted.code, formatted.details || formatted.message);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        details: formatted.details,
      });
    }
  });

  app.post('/api/ai/coach-chat', aiLimiter, async (req, res) => {
    try {
      const {channel, question, history, uiLanguage} = req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.', code: 'BAD_REQUEST'});
        return;
      }
      if (typeof question !== 'string' || question.trim().length < 2 || question.length > 600) {
        res.status(400).json({error: 'Please enter a valid question.', code: 'BAD_REQUEST'});
        return;
      }
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (m): m is {role: 'user' | 'coach'; text: string} =>
                Boolean(m) &&
                (m.role === 'user' || m.role === 'coach') &&
                typeof m.text === 'string',
            )
            .slice(-6)
        : [];
      const lang: Language = uiLanguage === 'en' ? 'en' : 'bn';
      const reply = await askGrowthCoach({
        channel,
        question: question.trim(),
        history: safeHistory,
        uiLanguage: lang,
      });
      res.json({reply});
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/coach-chat]', formatted.code, formatted.details || formatted.message);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        details: formatted.details,
      });
    }
  });

  app.post('/api/ai/smart-schedule', aiLimiter, async (req, res) => {
    try {
      const {
        channel,
        calendarPlans,
        videoIdeas,
        existingTaskTitles,
        preferences,
        startDate,
        timezoneOffsetMinutes,
        uiLanguage,
      } = req.body ?? {};
      if (!isValidChannelPayload(channel)) {
        res.status(400).json({error: 'Valid channel context is required.', code: 'BAD_REQUEST'});
        return;
      }

      const prefs = preferences && typeof preferences === 'object' ? preferences : {};
      const activeDays = Array.isArray(prefs.activeDays)
        ? prefs.activeDays
            .map(Number)
            .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
        : [0, 1, 2, 3, 4, 5, 6];

      const safePlans = Array.isArray(calendarPlans)
        ? calendarPlans
            .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
            .slice(0, 30)
            .map((c) => ({
              title: typeof c.title === 'string' ? c.title.trim().slice(0, 140) : '',
              format: typeof c.format === 'string' ? c.format.trim().slice(0, 24) : 'long',
              topic: typeof c.topic === 'string' ? c.topic.trim().slice(0, 160) : undefined,
              hook: typeof c.hook === 'string' ? c.hook.trim().slice(0, 160) : undefined,
              status: typeof c.status === 'string' ? c.status.trim().slice(0, 32) : undefined,
              scheduledDate:
                typeof c.scheduledDate === 'string' ? c.scheduledDate.trim().slice(0, 32) : undefined,
            }))
            .filter((c) => c.title.length > 0)
        : [];

      const safeIdeas = Array.isArray(videoIdeas)
        ? videoIdeas
            .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object')
            .slice(0, 15)
            .map((i) => ({
              title: typeof i.title === 'string' ? i.title.trim().slice(0, 140) : '',
              format: typeof i.format === 'string' ? i.format.trim().slice(0, 24) : undefined,
              priority: typeof i.priority === 'string' ? i.priority.trim().slice(0, 24) : undefined,
              hook: typeof i.hook === 'string' ? i.hook.trim().slice(0, 160) : undefined,
            }))
            .filter((i) => i.title.length > 0)
        : [];

      const safeExisting = Array.isArray(existingTaskTitles)
        ? existingTaskTitles
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .slice(0, 20)
            .map((t) => t.trim().slice(0, 120))
        : [];

      const safeStartDate =
        typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
          ? startDate
          : new Date().toISOString().slice(0, 10);

      const lang: Language = uiLanguage === 'en' ? 'en' : 'bn';
      const schedule = await generateSmartAutoSchedule({
        channel,
        calendarPlans: safePlans,
        videoIdeas: safeIdeas,
        existingTaskTitles: safeExisting,
        preferences: {
          timeWindow:
            prefs.timeWindow === 'morning' ||
            prefs.timeWindow === 'afternoon' ||
            prefs.timeWindow === 'evening' ||
            prefs.timeWindow === 'night' ||
            prefs.timeWindow === 'flexible'
              ? prefs.timeWindow
              : 'evening',
          activeDays: activeDays.length > 0 ? activeDays : [1, 2, 3, 4, 5, 6],
          maxTasksPerDay: Math.max(1, Math.min(4, Number(prefs.maxTasksPerDay) || 2)),
          horizonDays: Math.max(5, Math.min(14, Number(prefs.horizonDays) || 7)),
          lookbackMonths:
            prefs.lookbackMonths === 1 ? 1 : prefs.lookbackMonths === 2 ? 2 : 3,
          createReminders: prefs.createReminders !== false,
        },
        startDate: safeStartDate,
        timezoneOffsetMinutes:
          typeof timezoneOffsetMinutes === 'number' && Number.isFinite(timezoneOffsetMinutes)
            ? timezoneOffsetMinutes
            : 0,
        uiLanguage: lang,
      });

      if (!res.headersSent) {
        res.json({schedule});
      }
    } catch (err) {
      const formatted = formatAiError(err);
      console.error('[AI /api/ai/smart-schedule]', formatted.code, formatted.details || formatted.message);
      if (!res.headersSent) {
        res.status(formatted.status).json({
          error: formatted.message,
          code: formatted.code,
          details: formatted.details,
        });
      }
    }
  });

  // Server-side YouTube Data API v3 proxy route (reads process.env.YOUTUBE_API_KEY, falling back to GEMINI_API_KEY only if unset)
  const handleYouTubeChannelLookup = async (req: Request, res: Response): Promise<void> => {
    try {
      const source = req.method === 'GET' ? req.query : req.body ?? {};
      const pickString = (val: unknown): string =>
        typeof val === 'string' ? val : Array.isArray(val) && typeof val[0] === 'string' ? val[0] : '';

      const rawQuery =
        pickString((source as Record<string, unknown>).query) ||
        pickString((source as Record<string, unknown>).handle) ||
        pickString((source as Record<string, unknown>).url) ||
        pickString((source as Record<string, unknown>).channelId);

      const trimmed = rawQuery.trim();
      if (trimmed.length < 2 || trimmed.length > 200) {
        res.status(400).json({
          error: 'Please enter a valid YouTube @handle, channel URL, or Channel ID.',
          code: 'BAD_REQUEST',
        });
        return;
      }

      const channel = await fetchYouTubeChannelSnapshot(trimmed);
      if (!res.headersSent) {
        res.json({channel});
      }
    } catch (err) {
      const typed = err as {status?: number; code?: string; message?: string};
      const status = safeApiErrorStatus(typed.status);
      const code = typed.code || 'YOUTUBE_API_ERROR';
      const message = sanitizeUpstreamMessage(
        err instanceof Error ? err.message : 'Failed to fetch YouTube channel data.',
      );
      console.error('[YouTube /api/youtube/channel]', code, message);
      if (!res.headersSent) {
        res.status(status).json({
          error: message,
          code,
        });
      }
    }
  };

  app.post('/api/youtube/channel', aiLimiter, (req, res) => {
    void handleYouTubeChannelLookup(req, res);
  });
  app.get('/api/youtube/channel', aiLimiter, (req, res) => {
    void handleYouTubeChannelLookup(req, res);
  });

  // Catch-all for unknown /api/* routes so they ALWAYS return JSON instead of SPA HTML
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'NOT_FOUND',
    });
  });

  // Global JSON error handler for /api/* (e.g., malformed JSON request body, payload too large, unexpected errors)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    if (res.headersSent) {
      next(err);
      return;
    }
    const typed = err as {status?: number; statusCode?: number; type?: string; message?: string};
    const isBodyParseErr =
      typed?.type === 'entity.parse.failed' ||
      (err instanceof SyntaxError && (typed?.status === 400 || typed?.statusCode === 400));
    const isPayloadTooLarge = typed?.type === 'entity.too.large' || typed?.status === 413;

    if (isBodyParseErr) {
      res.status(400).json({
        error: 'Malformed JSON request payload sent to the API.',
        code: 'BAD_REQUEST',
      });
      return;
    }
    if (isPayloadTooLarge) {
      res.status(413).json({
        error: 'Request payload is too large.',
        code: 'BAD_REQUEST',
      });
      return;
    }

    const formatted = formatAiError(err);
    console.error(`[API Error ${req.method} ${req.path}]`, formatted.code, formatted.details || formatted.message);
    res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
      details: formatted.details,
    });
  });

  // Frontend serving (Vite dev middleware in dev, dist in prod)
  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';

    // Serve a zero-WebSocket @vite/client shim so CSS injection and dev modules
    // work cleanly without attempting unreachable HMR WebSocket connections.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const {search, hash} = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Start Vite middleware setup concurrently so port 3000 binds immediately for health & API routes,
    // while frontend requests cleanly await Vite readiness.
    const viteReady = (async () => {
      const {createServer: createViteServer} = await import('vite');
      return createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
        },
        appType: 'spa',
      });
    })();

    viteReady.catch((viteErr) => {
      console.error(
        '[Server] Vite dev middleware initialization failed:',
        viteErr instanceof Error ? viteErr.message : String(viteErr),
      );
    });

    app.use((req, res, next) => {
      viteReady
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch((err) => {
          if (req.path.startsWith('/api/')) {
            next(err);
            return;
          }
          if (!res.headersSent) {
            res.status(503).send('Development frontend bundler is initializing. Please refresh in a moment.');
          }
        });
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`YouTube Growth Assistant server listening on http://0.0.0.0:${PORT}`);
  });
  httpServer.on('error', (err) => {
    console.error('[Server] HTTP server error:', err instanceof Error ? err.message : String(err));
  });
  httpServer.requestTimeout = 120_000;
  httpServer.headersTimeout = 125_000;
  httpServer.keepAliveTimeout = 65_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
