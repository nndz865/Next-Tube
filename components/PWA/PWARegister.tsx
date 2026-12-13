'use client';

import { useEffect, useState, useCallback, useRef, useSyncExternalStore } from 'react';
import {
  Download,
  X,
  Share,
  PlusSquare,
  Smartphone,
  Laptop,
  CheckCircle2,
  RefreshCw,
  WifiOff,
  Wifi,
  Info,
} from 'lucide-react';

type PlatformKind =
  | 'ios-safari'
  | 'ios-other'
  | 'android-chromium'
  | 'desktop-chromium'
  | 'desktop-safari'
  | 'firefox'
  | 'other';

function detectPlatform(): PlatformKind {
  if (typeof window === 'undefined') return 'other';
  const ua = window.navigator.userAgent;
  const lower = ua.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(lower) && !(window as unknown as { MSStream?: unknown }).MSStream;

  if (isIOS) {
    const isCriOS = /crios|fxios|edgios|opios/.test(lower);
    return isCriOS ? 'ios-other' : 'ios-safari';
  }
  if (/firefox/.test(lower)) {
    return 'firefox';
  }
  if (/android/.test(lower)) {
    return 'android-chromium';
  }
  if (/safari/.test(lower) && !/chrome|chromium|edg/.test(lower)) {
    return 'desktop-safari';
  }
  if (/chrome|chromium|edg|brave|opr/.test(lower)) {
    return 'desktop-chromium';
  }
  return 'other';
}

const emptySubscribe = () => () => {};
const getServerStandaloneSnapshot = () => false;
const getClientStandaloneSnapshot = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
  document.referrer.includes('android-app://');
const getServerPlatformSnapshot = (): PlatformKind => 'other';

export const PWARegister = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [isUpdatingSW, setIsUpdatingSW] = useState(false);
  const [networkToast, setNetworkToast] = useState<'offline' | 'online' | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);

  const detectedStandalone = useSyncExternalStore(
    emptySubscribe,
    getClientStandaloneSnapshot,
    getServerStandaloneSnapshot
  );
  const [installedOverride, setInstalledOverride] = useState(false);
  const isStandalone = installedOverride || detectedStandalone;

  const platform = useSyncExternalStore(
    emptySubscribe,
    detectPlatform,
    getServerPlatformSnapshot
  );
  const refreshingRef = useRef(false);
  const installedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerNativeInstall = useCallback(
    async (promptToUse?: any) => {
      const prompt =
        promptToUse ||
        deferredPrompt ||
        (typeof window !== 'undefined' && (window as any).__pwaDeferredPrompt);
      if (prompt) {
        try {
          prompt.prompt();
          const { outcome } = await prompt.userChoice;
          if (outcome === 'accepted') {
            setShowInstallBanner(false);
            setShowInstallModal(false);
          }
        } catch {}
        setDeferredPrompt(null);
        if (typeof window !== 'undefined') {
          (window as any).__pwaDeferredPrompt = null;
        }
      } else {
        setShowInstallModal(true);
      }
    },
    [deferredPrompt]
  );

  const applyServiceWorkerUpdate = useCallback(() => {
    if (!waitingWorker) return;
    setIsUpdatingSW(true);
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [waitingWorker]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Service Worker registration + update detection UX
    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      const onControllerChange = () => {
        // Only reload when upgrading from an existing SW controller, never on first-time SW install/claim
        if (!hadController || refreshingRef.current) return;
        refreshingRef.current = true;
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

      const registerSW = () => {
        navigator.serviceWorker
          .register('/sw.js', { scope: '/' })
          .then((registration) => {
            if (registration.waiting && navigator.serviceWorker.controller) {
              setWaitingWorker(registration.waiting);
            }

            registration.addEventListener('updatefound', () => {
              const newWorker = registration.installing;
              if (!newWorker) return;
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  setWaitingWorker(newWorker);
                }
              });
            });
          })
          .catch((error) => {
            console.warn('NextTube PWA ServiceWorker registration notice:', error);
          });
      };

      if (document.readyState === 'complete') {
        registerSW();
      } else {
        window.addEventListener('load', registerSW, { once: true });
      }

      return () => {
        window.removeEventListener('load', registerSW);
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      };
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      (window as any).__pwaDeferredPrompt = e;

      const dismissed = sessionStorage.getItem('pwa_banner_dismissed');
      if (!isStandalone && !dismissed) {
        setShowInstallBanner(true);
      }
    };

    const handleAppInstalled = () => {
      setInstalledOverride(true);
      setShowInstallBanner(false);
      setShowInstallModal(false);
      setDeferredPrompt(null);
      (window as any).__pwaDeferredPrompt = null;
      setJustInstalled(true);
      if (installedTimerRef.current) clearTimeout(installedTimerRef.current);
      installedTimerRef.current = setTimeout(() => setJustInstalled(false), 4500);
    };

    const handleOpenInstall = () => {
      const prompt = deferredPrompt || (window as any).__pwaDeferredPrompt;
      if (prompt) {
        triggerNativeInstall(prompt);
      } else {
        setShowInstallModal(true);
      }
    };

    const handleOffline = () => {
      if (onlineTimerRef.current) clearTimeout(onlineTimerRef.current);
      setNetworkToast('offline');
    };
    const handleOnline = () => {
      setNetworkToast('online');
      if (onlineTimerRef.current) clearTimeout(onlineTimerRef.current);
      onlineTimerRef.current = setTimeout(() => setNetworkToast(null), 3000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('open-pwa-install', handleOpenInstall);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      if (installedTimerRef.current) clearTimeout(installedTimerRef.current);
      if (onlineTimerRef.current) clearTimeout(onlineTimerRef.current);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('open-pwa-install', handleOpenInstall);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [isStandalone, triggerNativeInstall, deferredPrompt]);

  const dismissBanner = () => {
    setShowInstallBanner(false);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('pwa_banner_dismissed', 'true');
    }
  };

  const hasNativePrompt = Boolean(
    deferredPrompt || (typeof window !== 'undefined' && (window as any).__pwaDeferredPrompt)
  );

  return (
    <>
      {/* 0. SERVICE WORKER UPDATE TOAST */}
      {waitingWorker && (
        <div
          id="pwa-update-toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-50 max-w-sm bg-[var(--bg-main)]/95 backdrop-blur-md p-3.5 rounded-[var(--radius-card)] shadow-2xl border border-[var(--accent)] flex items-center justify-between gap-3 animate-in slide-in-from-bottom duration-200"
        >
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-gray-900 dark:text-white">
              Update Available
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              A newer version of NextTube is ready to activate.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="pwa-apply-update-btn"
              type="button"
              onClick={applyServiceWorkerUpdate}
              disabled={isUpdatingSW}
              className="px-3 py-1.5 rounded-full text-xs font-semibold text-white accent-bg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingSW ? 'animate-spin' : ''}`} />
              <span>{isUpdatingSW ? 'Updating...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => setWaitingWorker(null)}
              aria-label="Dismiss update notification"
              className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 0B. OFFLINE / ONLINE STATUS TOAST */}
      {networkToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-semibold shadow-xl border flex items-center gap-2 animate-in fade-in duration-150 ${
            networkToast === 'offline'
              ? 'bg-neutral-900 text-amber-300 border-amber-500/40'
              : 'bg-emerald-950 text-emerald-300 border-emerald-500/40'
          }`}
        >
          {networkToast === 'offline' ? (
            <>
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline — Local Library &amp; cached app shell active</span>
              <button
                type="button"
                onClick={() => setNetworkToast(null)}
                className="ml-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <Wifi className="w-3.5 h-3.5" />
              <span>Back online</span>
            </>
          )}
        </div>
      )}

      {/* 0C. INSTALLED CONFIRMATION TOAST */}
      {justInstalled && (
        <div
          role="status"
          className="fixed bottom-20 sm:bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-xl flex items-center gap-2 animate-in fade-in duration-200"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>NextTube installed successfully!</span>
        </div>
      )}

      {/* 1. FLOATING INSTALL BANNER */}
      {!isStandalone && showInstallBanner && !waitingWorker && (
        <div
          id="pwa-install-banner"
          className="fixed bottom-20 sm:bottom-4 left-3 right-3 sm:left-auto sm:right-4 z-50 max-w-sm bg-[var(--bg-main)]/95 backdrop-blur-md p-3 rounded-[var(--radius-card)] shadow-2xl border border-[var(--border-default)] flex items-center justify-between gap-3 animate-in slide-in-from-bottom duration-300"
        >
          <div className="flex items-center gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="NextTube App Icon"
              className="w-9 h-9 shrink-0 object-contain rounded-xl shadow-xs"
            />
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">
                Install NextTube App
              </h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Standalone window, shortcuts &amp; offline library
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="pwa-banner-install-btn"
              onClick={() => triggerNativeInstall()}
              className="px-3 py-1.5 accent-bg active:scale-95 text-white rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
            <button
              id="pwa-banner-close-btn"
              onClick={dismissBanner}
              className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-[#282828] transition-colors cursor-pointer"
              aria-label="Dismiss install prompt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. PLATFORM-SPECIFIC PWA INSTALLATION MODAL */}
      {showInstallModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setShowInstallModal(false)}
        >
          <div
            className="bg-[var(--bg-main)] border border-[var(--border-default)] rounded-[var(--radius-card)] max-w-md w-full p-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-default)]">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon-192.png" alt="NextTube" className="w-10 h-10 object-contain rounded-2xl shadow-xs" />
                <div>
                  <h3 id="pwa-install-modal-title" className="font-bold text-gray-900 dark:text-white text-base">
                    Install NextTube
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Progressive Web App (PWA)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowInstallModal(false)}
                aria-label="Close install guide"
                className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="py-4 space-y-4">
              {isStandalone ? (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>NextTube is already running in installed standalone mode!</span>
                </div>
              ) : (
                <>
                  <div className="space-y-2 text-xs text-gray-700 dark:text-gray-300">
                    <div className="flex items-center gap-2 p-2 rounded-xl bg-[var(--bg-secondary)]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Launches in a distraction-free standalone window</span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded-xl bg-[var(--bg-secondary)]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Local-first library, playlists &amp; offline app shell</span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded-xl bg-[var(--bg-secondary)]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Quick app shortcuts for Trending, Shorts &amp; Library</span>
                    </div>
                  </div>

                  {/* Accurate Platform-Specific Instructions */}
                  {platform === 'ios-safari' ? (
                    <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 rounded-2xl space-y-2">
                      <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 font-semibold text-xs">
                        <Smartphone className="w-4 h-4" />
                        <span>iPhone / iPad (Safari):</span>
                      </div>
                      <ol className="text-xs text-blue-800 dark:text-blue-200 space-y-1.5 list-decimal list-inside leading-relaxed">
                        <li>
                          Tap the <span className="font-semibold inline-flex items-center gap-1 bg-white/70 dark:bg-black/40 px-1 rounded"><Share className="w-3 h-3" /> Share</span> button in Safari&apos;s toolbar.
                        </li>
                        <li>
                          Scroll down and tap <span className="font-semibold inline-flex items-center gap-1 bg-white/70 dark:bg-black/40 px-1 rounded"><PlusSquare className="w-3 h-3" /> Add to Home Screen</span>.
                        </li>
                        <li>Tap <b>Add</b> in the top-right corner.</li>
                      </ol>
                    </div>
                  ) : platform === 'ios-other' ? (
                    <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 rounded-2xl space-y-1.5">
                      <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-xs">
                        <Info className="w-4 h-4" />
                        <span>iOS Browser Notice:</span>
                      </div>
                      <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                        On iOS, full Home Screen app installation works best in <b>Safari</b>. Open this URL in Safari, tap <b>Share</b>, then choose <b>Add to Home Screen</b>.
                      </p>
                    </div>
                  ) : platform === 'desktop-safari' ? (
                    <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 rounded-2xl space-y-1.5">
                      <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 font-semibold text-xs">
                        <Laptop className="w-4 h-4" />
                        <span>macOS Safari (Sonoma or newer):</span>
                      </div>
                      <p className="text-xs text-blue-800 dark:text-blue-200 leading-relaxed">
                        Open <b>File &rarr; Add to Dock...</b> (or click the Share button in the toolbar and choose <b>Add to Dock</b>).
                      </p>
                    </div>
                  ) : platform === 'firefox' ? (
                    <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl space-y-1.5">
                      <div className="flex items-center gap-2 text-gray-800 dark:text-gray-200 font-semibold text-xs">
                        <Info className="w-4 h-4 accent-text" />
                        <span>Firefox Notice:</span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                        Desktop Firefox does not currently provide a built-in PWA install prompt. You can pin this tab or install NextTube using Chrome, Edge, or Brave on desktop (or Firefox on Android via Menu &rarr; Install).
                      </p>
                    </div>
                  ) : platform === 'android-chromium' ? (
                    <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl space-y-1.5">
                      <div className="flex items-center gap-2 text-gray-800 dark:text-gray-200 font-semibold text-xs">
                        <Smartphone className="w-4 h-4 accent-text" />
                        <span>Android (Chrome / Edge / Brave):</span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                        Tap <b>Install Now</b> below if available, or open the browser menu (&vellip;) and select <b>Install app</b> / <b>Add to Home screen</b>.
                      </p>
                    </div>
                  ) : (
                    <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl space-y-1.5">
                      <div className="flex items-center gap-2 text-gray-800 dark:text-gray-200 font-semibold text-xs">
                        <Laptop className="w-4 h-4 accent-text" />
                        <span>Desktop (Chrome / Edge / Brave):</span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                        Click the <b>Install</b> icon in the right side of your address bar, or open the browser menu &rarr; <b>Save and Share</b> &rarr; <b>Install NextTube</b>.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-default)]">
              <button
                onClick={() => setShowInstallModal(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-xl hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                Close
              </button>
              {!isStandalone && hasNativePrompt && (
                <button
                  onClick={() => triggerNativeInstall()}
                  className="px-4 py-2 accent-bg text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install Now</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
