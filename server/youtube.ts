import type {VideoMetric} from '../src/types.ts';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YOUTUBE_TIMEOUT_MS = 15_000;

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

interface TaggedYouTubeError extends Error {
  status?: number;
  code?: string;
}

function createYouTubeError(
  message: string,
  status: number,
  code: string,
): TaggedYouTubeError {
  const err = new Error(message) as TaggedYouTubeError;
  err.status = status;
  err.code = code;
  return err;
}

function redactKey(text: string): string {
  return text.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]').slice(0, 280);
}

function resolveYouTubeApiKey(): string | null {
  const ytKey = process.env.YOUTUBE_API_KEY?.trim();
  if (ytKey && ytKey !== 'MY_YOUTUBE_API_KEY') {
    return ytKey;
  }
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return geminiKey;
  }
  return null;
}

export function isYouTubeConfigured(): boolean {
  return Boolean(resolveYouTubeApiKey());
}

function getYouTubeApiKey(): string {
  const key = resolveYouTubeApiKey();
  if (!key) {
    throw createYouTubeError(
      'YouTube API key is not configured. Add YOUTUBE_API_KEY in Settings > Secrets to enable free public channel sync.',
      412,
      'MISSING_YOUTUBE_API_KEY',
    );
  }
  return key;
}

async function fetchYouTubeJson<T>(
  endpoint: 'channels' | 'search' | 'playlistItems' | 'videos',
  params: Record<string, string>,
): Promise<T> {
  const apiKey = getYouTubeApiKey();
  const url = new URL(`${YOUTUBE_API_BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set('key', apiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), YOUTUBE_TIMEOUT_MS);

  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {Accept: 'application/json'},
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const apiErrObj = parsed?.error as
        | {message?: string; errors?: {reason?: string}[]}
        | undefined;
      const reason = apiErrObj?.errors?.[0]?.reason || '';
      const rawMsg = redactKey(apiErrObj?.message || rawText || `YouTube API HTTP ${res.status}`);
      const usingFallbackGeminiKey =
        !process.env.YOUTUBE_API_KEY?.trim() ||
        process.env.YOUTUBE_API_KEY?.trim() === 'MY_YOUTUBE_API_KEY';

      if (reason === 'quotaExceeded' || res.status === 429) {
        throw createYouTubeError(
          'YouTube Data API v3 daily free quota exceeded. Please try again tomorrow or use another Google Cloud project key.',
          429,
          'YOUTUBE_QUOTA_EXCEEDED',
        );
      }
      if (
        usingFallbackGeminiKey &&
        (res.status === 401 ||
          res.status === 403 ||
          /API keys are not supported|Expected OAuth2|API key not valid/i.test(rawMsg))
      ) {
        throw createYouTubeError(
          'YOUTUBE_API_KEY is not configured in Settings > Secrets yet (the default Gemini key cannot call YouTube Data API v3). Add YOUTUBE_API_KEY in Settings > Secrets to enable free public channel sync.',
          412,
          'MISSING_YOUTUBE_API_KEY',
        );
      }
      if (
        reason === 'accessNotConfigured' ||
        /has not been used in project|is disabled|API has not been enabled/i.test(rawMsg)
      ) {
        throw createYouTubeError(
          'YouTube Data API v3 is not enabled for your Google Cloud API key. Enable "YouTube Data API v3" in Google Cloud Console (APIs & Services > Library) and ensure YOUTUBE_API_KEY is saved in Settings > Secrets.',
          403,
          'YOUTUBE_API_NOT_ENABLED',
        );
      }
      if (reason === 'keyInvalid' || /API key not valid/i.test(rawMsg)) {
        throw createYouTubeError(
          'The configured YOUTUBE_API_KEY is invalid. Please verify YOUTUBE_API_KEY in Settings > Secrets.',
          403,
          'YOUTUBE_KEY_INVALID',
        );
      }
      throw createYouTubeError(
        `YouTube Data API v3 error (HTTP ${res.status}): ${rawMsg}`,
        res.status >= 500 ? 422 : res.status,
        'YOUTUBE_API_ERROR',
      );
    }

    if (!parsed) {
      throw createYouTubeError(
        'YouTube Data API v3 returned a non-JSON response.',
        422,
        'INVALID_YOUTUBE_RESPONSE',
      );
    }

    return parsed as T;
  } catch (err) {
    if ((err as TaggedYouTubeError)?.code) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw createYouTubeError(
        'YouTube Data API v3 request timed out. Please try again.',
        408,
        'YOUTUBE_TIMEOUT',
      );
    }
    const detail = redactKey(err instanceof Error ? err.message : String(err));
    throw createYouTubeError(
      `Failed to contact YouTube Data API v3 (${detail}).`,
      422,
      'YOUTUBE_NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseIsoDurationToSeconds(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function formatSeconds(totalSeconds: number): string {
  if (totalSeconds <= 0) return '—';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function sanitizeHttpsUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function parseChannelLookup(rawInput: string):
  | {kind: 'id'; value: string}
  | {kind: 'handle'; value: string}
  | {kind: 'search'; value: string} {
  const trimmed = rawInput.trim();

  // Direct channel ID (e.g. UCxxxxxxxxxxxxxxxxxxxxxx)
  if (/^UC[A-Za-z0-9_-]{22}$/.test(trimmed)) {
    return {kind: 'id', value: trimmed};
  }

  // Handle format (@username)
  if (/^@[A-Za-z0-9._-]{2,60}$/.test(trimmed)) {
    return {kind: 'handle', value: trimmed};
  }

  // Full or scheme-less YouTube URL (e.g. https://youtube.com/@handle or youtube.com/@handle)
  const urlCandidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(trimmed)
      ? `https://${trimmed}`
      : null;

  if (urlCandidate) {
    try {
      const parsed = new URL(urlCandidate);
      const host = parsed.hostname.toLowerCase();
      if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
        const channelIdMatch = parsed.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})/);
        if (channelIdMatch) {
          return {kind: 'id', value: channelIdMatch[1]};
        }
        const handleMatch = parsed.pathname.match(/^\/(@[A-Za-z0-9._-]{2,60})/);
        if (handleMatch) {
          return {kind: 'handle', value: handleMatch[1]};
        }
        const customMatch = parsed.pathname.match(/^\/(?:c|user)\/([A-Za-z0-9._-]{2,60})/);
        if (customMatch) {
          return {kind: 'search', value: customMatch[1]};
        }
      }
    } catch {
      // Fall through to search
    }
  }

  return {kind: 'search', value: trimmed};
}

interface YtChannelItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    customUrl?: string;
    thumbnails?: {
      high?: {url?: string};
      medium?: {url?: string};
      default?: {url?: string};
    };
  };
  statistics?: {
    subscriberCount?: string;
    viewCount?: string;
    videoCount?: string;
  };
  contentDetails?: {
    relatedPlaylists?: {
      uploads?: string;
    };
  };
}

async function searchChannelByQuery(query: string): Promise<YtChannelItem | undefined> {
  const searchRes = await fetchYouTubeJson<{items?: {id?: {channelId?: string}}[]}>('search', {
    part: 'snippet',
    type: 'channel',
    maxResults: '1',
    q: query,
  });
  const foundId = searchRes.items?.[0]?.id?.channelId;
  if (!foundId) return undefined;

  const chRes = await fetchYouTubeJson<{items?: YtChannelItem[]}>('channels', {
    part: 'snippet,statistics,contentDetails',
    id: foundId,
  });
  return chRes.items?.[0];
}

export async function fetchYouTubeChannelSnapshot(rawQuery: string): Promise<YouTubeChannelSnapshot> {
  const lookup = parseChannelLookup(rawQuery);
  let channelItem: YtChannelItem | undefined;

  if (lookup.kind === 'id') {
    const res = await fetchYouTubeJson<{items?: YtChannelItem[]}>('channels', {
      part: 'snippet,statistics,contentDetails',
      id: lookup.value,
    });
    channelItem = res.items?.[0];
  } else if (lookup.kind === 'handle') {
    const handleWithoutAt = lookup.value.replace(/^@/, '');
    const res = await fetchYouTubeJson<{items?: YtChannelItem[]}>('channels', {
      part: 'snippet,statistics,contentDetails',
      forHandle: handleWithoutAt,
    });
    channelItem = res.items?.[0];
    // Fallback to channel search if forHandle returns empty (legacy custom URLs or handle mismatch)
    if (!channelItem) {
      channelItem = await searchChannelByQuery(lookup.value);
    }
  } else {
    channelItem = await searchChannelByQuery(lookup.value);
  }

  if (!channelItem) {
    throw createYouTubeError(
      'No public YouTube channel matched that @handle, URL, or Channel ID.',
      404,
      'YOUTUBE_CHANNEL_NOT_FOUND',
    );
  }

  const uploadsPlaylistId = channelItem.contentDetails?.relatedPlaylists?.uploads;
  let recentVideos: VideoMetric[] = [];
  let uploads90d = 0;

  if (uploadsPlaylistId) {
    // Channels with 0 public uploads can return 404 playlistNotFound; treat recent videos as non-fatal
    try {
      const playlistRes = await fetchYouTubeJson<{
        items?: {contentDetails?: {videoId?: string; videoPublishedAt?: string}}[];
      }>('playlistItems', {
        part: 'contentDetails',
        playlistId: uploadsPlaylistId,
        maxResults: '25',
      });

      const videoIds = (playlistRes.items ?? [])
        .map((i) => i.contentDetails?.videoId)
        .filter((id): id is string => Boolean(id));

      if (videoIds.length > 0) {
        const videosRes = await fetchYouTubeJson<{
          items?: {
            id: string;
            snippet?: {
              title?: string;
              description?: string;
              tags?: string[];
              publishedAt?: string;
              thumbnails?: {
                medium?: {url?: string};
                high?: {url?: string};
                default?: {url?: string};
              };
            };
            statistics?: {viewCount?: string; likeCount?: string};
            contentDetails?: {duration?: string};
          }[];
        }>('videos', {
          part: 'snippet,statistics,contentDetails',
          id: videoIds.join(','),
        });

        const cutoff90d = Date.now() - 90 * 24 * 60 * 60 * 1000;
        const items = videosRes.items ?? [];

        for (const v of items) {
          const publishedIso = v.snippet?.publishedAt || '';
          const publishedMs = publishedIso ? Date.parse(publishedIso) : NaN;
          if (!Number.isNaN(publishedMs) && publishedMs >= cutoff90d) {
            uploads90d += 1;
          }
        }

        recentVideos = items.slice(0, 20).map((v) => {
          const durationSec = parseIsoDurationToSeconds(v.contentDetails?.duration);
          const isShort = durationSec > 0 && durationSec <= 61;
          const publishedIso = v.snippet?.publishedAt || '';
          const publishedDate = publishedIso ? publishedIso.slice(0, 10) : '';
          const thumbUrl = sanitizeHttpsUrl(
            v.snippet?.thumbnails?.medium?.url ||
              v.snippet?.thumbnails?.high?.url ||
              v.snippet?.thumbnails?.default?.url,
          );
          const cleanTags = Array.isArray(v.snippet?.tags)
            ? v.snippet.tags
                .filter((tg): tg is string => typeof tg === 'string' && tg.trim().length > 0)
                .slice(0, 15)
            : [];
          return {
            id: v.id,
            title: v.snippet?.title?.trim() || 'Untitled Video',
            description: (v.snippet?.description || '').trim().slice(0, 320),
            tags: cleanTags,
            thumbnailUrl: thumbUrl,
            publishedAt: publishedDate,
            publishedAtIso: publishedIso || undefined,
            type: isShort ? 'short' : 'long',
            views: Math.max(0, Number(v.statistics?.viewCount) || 0),
            likes: Math.max(0, Number(v.statistics?.likeCount) || 0),
            ctr: 0,
            avgViewDuration: formatSeconds(durationSec),
            watchHours: 0,
            trend: 'steady',
          };
        });
      }
    } catch (videoErr) {
      const code = (videoErr as TaggedYouTubeError)?.code;
      const status = (videoErr as TaggedYouTubeError)?.status;
      if (status !== 404) {
        console.warn('[YouTube] Non-fatal recent videos fetch warning:', code || status);
      }
    }
  }

  const rawHandle = channelItem.snippet?.customUrl?.trim() || '';
  const formattedHandle = rawHandle
    ? rawHandle.startsWith('@')
      ? rawHandle
      : `@${rawHandle}`
    : '';

  const channelIconUrl = sanitizeHttpsUrl(
    channelItem.snippet?.thumbnails?.high?.url ||
      channelItem.snippet?.thumbnails?.medium?.url ||
      channelItem.snippet?.thumbnails?.default?.url,
  );

  const channelTitle = channelItem.snippet?.title?.trim() || 'YouTube Channel';

  return {
    youtubeChannelId: channelItem.id,
    channelTitle,
    name: channelTitle,
    handle: formattedHandle,
    description: (channelItem.snippet?.description || '').trim().slice(0, 300),
    channelIconUrl,
    avatarUrl: channelIconUrl,
    subscribers: Math.max(0, Number(channelItem.statistics?.subscriberCount) || 0),
    totalViews: Math.max(0, Number(channelItem.statistics?.viewCount) || 0),
    videoCount: Math.max(0, Number(channelItem.statistics?.videoCount) || 0),
    uploads90d,
    recentVideos,
  };
}
