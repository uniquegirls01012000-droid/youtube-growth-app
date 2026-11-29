import {createClient} from '@supabase/supabase-js';

declare global {
  interface Window {
    __SUPABASE_CONFIG__?: {
      url?: string;
      publishableKey?: string;
    };
  }
}

declare const __SUPABASE_URL__: string | undefined;
declare const __SUPABASE_PUBLISHABLE_KEY__: string | undefined;

function isSafeClientPublishableKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (/^sb_secret_/i.test(trimmed) || /service_role/i.test(trimmed)) return false;
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    try {
      const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
      const decoded = atob(padded);
      const payload = JSON.parse(decoded) as {role?: string};
      if (payload?.role && payload.role.toLowerCase() === 'service_role') {
        return false;
      }
    } catch {
      // Non-JWT publishable key (e.g. sb_publishable_...) is valid
    }
  }
  return true;
}

function isValidSupabaseHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function resolveSupabaseConfig(): {url: string; publishableKey: string; configured: boolean} {
  const runtimeCfg =
    typeof window !== 'undefined' && window.__SUPABASE_CONFIG__
      ? window.__SUPABASE_CONFIG__
      : undefined;

  const viteDefinedUrl = typeof __SUPABASE_URL__ === 'string' ? __SUPABASE_URL__ : '';
  const viteDefinedKey =
    typeof __SUPABASE_PUBLISHABLE_KEY__ === 'string' ? __SUPABASE_PUBLISHABLE_KEY__ : '';

  const rawUrl =
    runtimeCfg?.url?.trim() ||
    viteDefinedUrl.trim() ||
    (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
    '';

  const rawKey =
    runtimeCfg?.publishableKey?.trim() ||
    viteDefinedKey.trim() ||
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
    '';

  const urlValid = isValidSupabaseHttpUrl(rawUrl);
  const keyValid = isSafeClientPublishableKey(rawKey);
  const configured = urlValid && keyValid;

  return {
    url: urlValid ? rawUrl.replace(/\/+$/, '') : '',
    publishableKey: keyValid ? rawKey : '',
    configured,
  };
}

const resolved = resolveSupabaseConfig();

export const supabaseUrl = resolved.url;
export const supabasePublishableKey = resolved.publishableKey;
export const isSupabaseConfigured = resolved.configured;

// Use a non-routable placeholder only if env vars are unset so createClient never crashes the UI shell;
// all auth & DB helpers check isSupabaseConfigured and surface a clear setup message.
export const supabase = createClient(
  supabaseUrl || 'https://unconfigured.supabase.invalid',
  supabasePublishableKey || 'unconfigured-publishable-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function sanitizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
