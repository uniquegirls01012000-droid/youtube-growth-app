import React, {useState} from 'react';
import {Download, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';
import type {Language} from '../types';
import {translations} from '../i18n';

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({lang, compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const t = translations[lang];

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs font-medium' : 'w-full px-3.5 py-2 text-xs font-medium'
        }`}
      >
        <Download className="h-3.5 w-3.5 text-rose-400 shrink-0" />
        <span>{isIOS ? t.common.installIos : t.common.installApp}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-5 w-5 text-rose-400 shrink-0" />
                <h3 className="text-base font-semibold text-white">
                  {lang === 'bn'
                    ? 'মোবাইল বা ডেস্কটপে অ্যাপ ইনস্টল করুন'
                    : 'Install YouTube Growth Assistant'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono-tabular text-rose-400 font-semibold">1.</span>
                  <span>
                    {lang === 'bn' ? (
                      <>
                        Safari ব্রাউজারের নিচে <strong>Share</strong> (<Share className="inline h-3.5 w-3.5" />) বাটনে ট্যাপ করুন।
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong> (<Share className="inline h-3.5 w-3.5" />) icon in the Safari toolbar.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-tabular text-rose-400 font-semibold">2.</span>
                  <span>
                    {lang === 'bn'
                      ? 'নিচে স্ক্রল করে "Add to Home Screen" সিলেক্ট করুন এবং "Add" চাপুন।'
                      : 'Scroll down, tap "Add to Home Screen", then tap "Add".'}
                  </span>
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-300 leading-relaxed">
                <p>
                  {lang === 'bn'
                    ? 'এই অ্যাপটি একটি পূর্ণাঙ্গ Progressive Web App (PWA)। Chrome, Edge বা Android ব্রাউজারের অ্যাড্রেস বারের ইনস্টল আইকন অথবা মেনু থেকে "Install App" / "Add to Home Screen" বেছে নিলেই এটি সাধারণ অ্যাপের মতো চলবে।'
                    : 'This app is a full Progressive Web App (PWA). Open your browser menu or address bar install icon in Chrome, Edge, or Android and choose "Install App" or "Add to Home Screen".'}
                </p>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500 transition-colors cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{lang: Language}> = ({lang}) => {
  const isOnline = useOnlineStatus();
  const t = translations[lang];

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
      <span>{t.common.offlineBanner}</span>
    </div>
  );
};
