import {Capacitor} from '@capacitor/core';
import {SplashScreen} from '@capacitor/splash-screen';
import {StatusBar, Style} from '@capacitor/status-bar';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {resolveApiUrl} from './lib/api.ts';
import './index.css';

// Ignore uncaught errors injected solely by third-party browser extensions
// (e.g., extensions attempting to overwrite a read-only window.fetch getter)
window.addEventListener(
  'error',
  (event) => {
    const src = event.filename || '';
    if (
      src.startsWith('chrome-extension://') ||
      src.startsWith('moz-extension://') ||
      src.startsWith('safari-extension://')
    ) {
      event.preventDefault();
    }
  },
  true,
);

const isNative = Capacitor.isNativePlatform();

// Register PWA service worker only on web browsers (never inside Capacitor native WebView)
if (!isNative) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Service worker registration may be restricted in sandboxed iframes
      },
    });
  } catch {
    // Ignore SW registration failure in unsupported environments
  }
}

async function bootstrapNativeEnvironment(): Promise<void> {
  if (!isNative) return;

  try {
    await StatusBar.setStyle({style: Style.Dark});
    await StatusBar.setBackgroundColor({color: '#0B0F17'});
  } catch {
    // Ignore if StatusBar plugin is unavailable on current platform
  }

  // Load public Supabase client configuration over HTTPS from the backend at runtime
  // so zero API keys are embedded inside the Android APK binary.
  if (!window.__SUPABASE_CONFIG__?.url || !window.__SUPABASE_CONFIG__?.publishableKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(resolveApiUrl('/api/supabase/config'), {
        headers: {Accept: 'application/json'},
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const cfg = (await res.json()) as {url?: string; publishableKey?: string};
        if (cfg.url && cfg.publishableKey) {
          window.__SUPABASE_CONFIG__ = {
            url: cfg.url,
            publishableKey: cfg.publishableKey,
          };
        }
      }
    } catch {
      // Allow UI to render cleanly and display connectivity notice if offline
    }
  }
}

async function mountApp(): Promise<void> {
  await bootstrapNativeEnvironment();
  const {default: App} = await import('./App.tsx');

  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );

  if (isNative) {
    SplashScreen.hide().catch(() => {});
  }
}

void mountApp();
