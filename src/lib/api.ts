import {Capacitor} from '@capacitor/core';
import type {
  AiAutoScheduleResponse,
  AutoSchedulePreferences,
  CalendarItem,
  Channel,
  CoachChatMessage,
  GeneratedScript,
  GrowthCoachReport,
  Language,
  MonetizationStrategy,
  SeoResult,
  UserProfile,
  VideoMetric,
  WorkspaceState,
} from '../types';

declare const __API_BASE_URL__: string | undefined;

export function getApiBaseUrl(): string {
  if (!Capacitor.isNativePlatform()) {
    return '';
  }
  const configured = (
    (typeof __API_BASE_URL__ === 'string' ? __API_BASE_URL__ : '') ||
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  if (!configured) return '';
  try {
    const parsed = new URL(configured);
    // Require HTTPS for remote endpoints in Android APK (allow http only for local emulator/dev loopback)
    const isLoopback =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '10.0.2.2';
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLoopback)) {
      return parsed.origin;
    }
  } catch {
    return '';
  }
  return '';
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export interface YouTubeChannelSnapshot {
  youtubeChannelId: string;
  channelTitle: string;
  name: string;
  handle: string;
  description: string;
  channelIconUrl?: string;
  avatarUrl?: string;
  subscribers: number;
  totalViews: number;
  videoCount: number;
  uploads90d: number;
  recentVideos: VideoMetric[];
}

export type ApiErrorCode =
  | 'MISSING_API_KEY'
  | 'API_KEY_INVALID'
  | 'QUOTA_EXHAUSTED'
  | 'MODEL_NOT_FOUND'
  | 'AI_TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_AI_RESPONSE'
  | 'SERVER_STARTING'
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'HTTP_ERROR'
  | 'AI_REQUEST_FAILED';

export class ApiError extends Error {
  code: ApiErrorCode | string;
  status?: number;
  details?: string;

  constructor(
    message: string,
    opts?: {code?: ApiErrorCode | string; status?: number; details?: string},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = opts?.code ?? 'AI_REQUEST_FAILED';
    this.status = opts?.status;
    this.details = opts?.details;
  }
}

function summarizeNonJsonBody(rawText: string): string {
  const cleaned = rawText
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 180);
}

async function requestJson<T>(
  url: string,
  options: RequestInit & {timeoutMs?: number} = {},
): Promise<T> {
  const {timeoutMs = 25_000, ...fetchOptions} = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const targetUrl = resolveApiUrl(url);
  let res: Response;
  try {
    res = await fetch(targetUrl, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(fetchOptions.headers ?? {}),
      },
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s before the server responded.`,
        {code: 'AI_TIMEOUT', status: 504},
      );
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ApiError(
      offline
        ? 'You appear to be offline. Reconnect to the internet and try again.'
        : `Network error: could not reach the server (${err instanceof Error ? err.message : 'connection failed'}).`,
      {code: 'NETWORK_ERROR'},
    );
  } finally {
    clearTimeout(timer);
  }

  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text().catch(() => '');
  let body: Record<string, unknown> | null = null;
  if (rawText.trim()) {
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      body = null;
    }
  }

  if (!body && /starting server\.\.\./i.test(rawText)) {
    const preview = summarizeNonJsonBody(rawText);
    console.error(
      `[API Server Starting] ${fetchOptions.method || 'GET'} ${url} -> HTTP ${res.status} (${contentType || 'no content-type'})`,
      preview,
    );
    throw new ApiError(
      'Backend server is still starting or failed to boot—check server logs and retry in a few seconds.',
      {
        code: 'SERVER_STARTING',
        status: res.status,
        details: preview,
      },
    );
  }

  if (!res.ok) {
    const serverMsg =
      body && typeof body.error === 'string' && body.error.trim() ? body.error.trim() : null;
    const serverCode =
      body && typeof body.code === 'string' && body.code.trim()
        ? body.code.trim()
        : res.status === 408 || res.status === 504
          ? 'AI_TIMEOUT'
          : res.status === 412 || res.status === 503
            ? 'MISSING_API_KEY'
            : res.status === 429
              ? 'QUOTA_EXHAUSTED'
              : 'HTTP_ERROR';
    const nonJsonPreview = !body && rawText.trim() ? summarizeNonJsonBody(rawText) : '';
    const serverDetails =
      body && typeof body.details === 'string' && body.details.trim()
        ? body.details.trim()
        : nonJsonPreview || undefined;

    if (!body) {
      console.error(
        `[API Non-JSON Error] ${fetchOptions.method || 'GET'} ${url} -> HTTP ${res.status} (${contentType || 'no content-type'})`,
        nonJsonPreview || '(empty body)',
      );
    }

    const fallbackMsg =
      res.status === 504
        ? 'Gateway timeout (HTTP 504): the server took too long to respond.'
        : res.status === 502 || res.status === 503
          ? `Service unavailable (HTTP ${res.status})${nonJsonPreview ? `: ${nonJsonPreview}` : ': the AI backend could not complete this request.'}`
          : `Server returned HTTP ${res.status}${res.statusText ? ` (${res.statusText})` : ''}${nonJsonPreview ? `: ${nonJsonPreview}` : '.'}`;

    throw new ApiError(serverMsg || fallbackMsg, {
      code: serverCode,
      status: res.status,
      details: serverDetails,
    });
  }

  if (!body) {
    const preview = summarizeNonJsonBody(rawText);
    console.error(
      `[API Invalid JSON] ${fetchOptions.method || 'GET'} ${url} -> HTTP ${res.status} (${contentType || 'no content-type'})`,
      preview || '(empty body)',
    );
    throw new ApiError(
      `Server returned a non-JSON response (HTTP ${res.status}${contentType ? `, ${contentType.split(';')[0]}` : ''})${preview ? `: ${preview}` : ': empty response body.'}`,
      {
        code: 'INVALID_AI_RESPONSE',
        status: res.status,
        details: preview || `HTTP ${res.status} (${contentType || 'empty body'})`,
      },
    );
  }

  return body as T;
}

export const api = {
  register(payload: {
    name: string;
    email: string;
    password: string;
    initialWorkspace?: WorkspaceState;
  }) {
    return requestJson<{user: UserProfile; token: string}>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: {email: string; password: string}) {
    return requestJson<{user: UserProfile; token: string; workspace: WorkspaceState | null}>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  logout(token: string) {
    return requestJson<{ok: boolean}>('/api/auth/logout', {
      method: 'POST',
      headers: {Authorization: `Bearer ${token}`},
    });
  },

  saveWorkspace(token: string, workspace: WorkspaceState) {
    return requestJson<{ok: boolean; savedAt: string}>('/api/workspace', {
      method: 'PUT',
      headers: {Authorization: `Bearer ${token}`},
      body: JSON.stringify({workspace}),
    });
  },

  getHealth() {
    return requestJson<{
      status: string;
      aiConfigured: boolean;
      youtubeConfigured?: boolean;
      timestamp: string;
    }>('/api/health', {
      timeoutMs: 10_000,
    });
  },

  async fetchYouTubeChannel(query: string) {
    const res = await requestJson<{channel?: YouTubeChannelSnapshot}>('/api/youtube/channel', {
      method: 'POST',
      body: JSON.stringify({query}),
      timeoutMs: 25_000,
    });
    if (!res.channel || !res.channel.youtubeChannelId) {
      throw new ApiError('Invalid response received from YouTube lookup endpoint.', {
        code: 'INVALID_AI_RESPONSE',
      });
    }
    return {channel: res.channel};
  },

  async generateSeo(payload: {
    channel: Channel;
    topic: string;
    channelNiche?: string;
    audience: string;
    format: 'long' | 'short';
    outputLanguage: string;
    draftTitle?: string;
  }) {
    const res = await requestJson<{data?: Omit<SeoResult, 'id' | 'channelId' | 'createdAt'>}>(
      '/api/ai/seo',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 95_000,
      },
    );
    if (
      !res.data ||
      !Array.isArray(res.data.titles) ||
      res.data.titles.length === 0 ||
      typeof res.data.description !== 'string' ||
      !res.data.description.trim()
    ) {
      throw new ApiError(
        'Invalid AI response: SEO pack did not include generated titles or description.',
        {code: 'INVALID_AI_RESPONSE'},
      );
    }
    return {data: res.data};
  },

  async generateContentPlan(payload: {
    channel: Channel;
    niche?: string;
    goal: string;
    uiLanguage: Language;
  }) {
    const res = await requestJson<{items?: Omit<CalendarItem, 'id' | 'channelId'>[]}>(
      '/api/ai/content-plan',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 95_000,
      },
    );
    if (!Array.isArray(res.items) || res.items.length === 0) {
      throw new ApiError(
        'Invalid AI response: 30-day calendar did not contain any schedule entries.',
        {code: 'INVALID_AI_RESPONSE'},
      );
    }
    return {items: res.items};
  },

  async generateScript(payload: {
    channel: Channel;
    topic: string;
    format: 'short' | 'long';
    tone: string;
    uiLanguage: Language;
  }) {
    const res = await requestJson<{script?: GeneratedScript}>('/api/ai/script', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 95_000,
    });
    if (!res.script || !Array.isArray(res.script.sections)) {
      throw new ApiError('Invalid AI response: generated script is missing sections.', {
        code: 'INVALID_AI_RESPONSE',
      });
    }
    return {script: res.script};
  },

  async generateMonetizationStrategy(payload: {channel: Channel; uiLanguage: Language}) {
    const res = await requestJson<{
      strategy?: Omit<MonetizationStrategy, 'channelId' | 'generatedAt'>;
    }>('/api/ai/monetization-strategy', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 95_000,
    });
    if (!res.strategy || typeof res.strategy.summary !== 'string') {
      throw new ApiError('Invalid AI response: monetization strategy payload is incomplete.', {
        code: 'INVALID_AI_RESPONSE',
      });
    }
    return {strategy: res.strategy};
  },

  async generateGrowthCoach(payload: {
    channel: Channel;
    focusQuestion?: string;
    uiLanguage: Language;
  }) {
    const res = await requestJson<{
      report?: Omit<GrowthCoachReport, 'channelId' | 'generatedAt'>;
    }>('/api/ai/growth-coach', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 95_000,
    });
    if (!res.report || typeof res.report.headline !== 'string') {
      throw new ApiError('Invalid AI response: growth coach report payload is incomplete.', {
        code: 'INVALID_AI_RESPONSE',
      });
    }
    return {report: res.report};
  },

  async askCoachChat(payload: {
    channel: Channel;
    question: string;
    history: Pick<CoachChatMessage, 'role' | 'text'>[];
    uiLanguage: Language;
  }) {
    const res = await requestJson<{reply?: string}>('/api/ai/coach-chat', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 95_000,
    });
    if (typeof res.reply !== 'string' || !res.reply.trim()) {
      throw new ApiError('Invalid AI response: coach chat reply was empty.', {
        code: 'INVALID_AI_RESPONSE',
      });
    }
    return {reply: res.reply};
  },

  async generateSmartSchedule(payload: {
    channel: Channel;
    calendarPlans: {
      title: string;
      format: string;
      topic?: string;
      hook?: string;
      status?: string;
      scheduledDate?: string;
    }[];
    videoIdeas: {
      title: string;
      format?: string;
      priority?: string;
      hook?: string;
    }[];
    existingTaskTitles: string[];
    preferences: AutoSchedulePreferences;
    startDate: string;
    timezoneOffsetMinutes: number;
    uiLanguage: Language;
  }) {
    const res = await requestJson<{schedule?: AiAutoScheduleResponse}>('/api/ai/smart-schedule', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 95_000,
    });
    if (!res.schedule || !Array.isArray(res.schedule.tasks) || res.schedule.tasks.length === 0) {
      throw new ApiError(
        'Invalid AI response: smart schedule did not contain any scheduled tasks.',
        {code: 'INVALID_AI_RESPONSE'},
      );
    }
    return {schedule: res.schedule};
  },
};
