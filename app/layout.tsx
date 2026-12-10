import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/context/AppContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { ToastProvider } from '@/components/common/Toast';
import { PWARegister } from '@/components/PWA/PWARegister';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#0F0F0F' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'NextTube - Modern Video Streaming Client',
  description:
    'NextTube is a fast, local-first video streaming client with SponsorBlock, DeArrow, Shorts, Interactive Transcripts, E2EE Device Sync, and installable PWA support.',
  manifest: '/manifest.json',
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    title: 'NextTube - Modern Video Streaming Client',
    description:
      'Privacy-first YouTube client with SponsorBlock, DeArrow, Shorts, Interactive Transcripts, and zero-account E2EE Device Sync.',
    siteName: 'NextTube',
  },
  twitter: {
    card: 'summary',
    title: 'NextTube - Modern Video Streaming Client',
    description:
      'Fast, local-first YouTube streaming client with SponsorBlock, DeArrow, Shorts, and PWA support.',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/icon-192.png'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NextTube',
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var mode = localStorage.getItem('nexttube_theme_mode');
    var legacy = localStorage.getItem('nexttube_dark_mode');
    var isDark = true;
    if (mode === 'light') {
      isDark = false;
    } else if (mode === 'system') {
      isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else if (mode === 'dark') {
      isDark = true;
    } else if (legacy === 'false') {
      isDark = false;
    }
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    var rawPref = localStorage.getItem('nexttube_personalization');
    if (rawPref) {
      var p = JSON.parse(rawPref);
      var accents = {
        red: ['#dc2626','#b91c1c','rgba(220,38,38,0.12)','#ef4444','#dc2626','rgba(239,68,68,0.18)'],
        blue: ['#2563eb','#1d4ed8','rgba(37,99,235,0.12)','#3b82f6','#2563eb','rgba(59,130,246,0.2)'],
        emerald: ['#059669','#047857','rgba(5,150,105,0.12)','#10b981','#059669','rgba(16,185,129,0.2)'],
        violet: ['#7c3aed','#6d28d9','rgba(124,58,237,0.12)','#8b5cf6','#7c3aed','rgba(139,92,246,0.2)'],
        amber: ['#d97706','#b45309','rgba(217,119,6,0.14)','#f59e0b','#d97706','rgba(245,158,11,0.2)'],
        rose: ['#e11d48','#be123c','rgba(225,29,72,0.12)','#f43f5e','#e11d48','rgba(244,63,94,0.2)']
      };
      var a = accents[p.accentColor] || accents.red;
      document.documentElement.style.setProperty('--accent', isDark ? a[3] : a[0]);
      document.documentElement.style.setProperty('--accent-hover', isDark ? a[4] : a[1]);
      document.documentElement.style.setProperty('--accent-soft', isDark ? a[5] : a[2]);
      if (p.density === 'compact' || p.density === 'comfortable') {
        document.documentElement.dataset.density = p.density;
      }
      if (p.reducedMotion === 'reduce') {
        document.documentElement.classList.add('reduce-motion');
      }
    }
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html className={`dark ${inter.variable}`} lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://www.youtube.com" />
        <link rel="preconnect" href="https://i.ytimg.com" />
        <link rel="preconnect" href="https://s.ytimg.com" />
        <link rel="dns-prefetch" href="https://www.youtube-nocookie.com" />
        <link rel="dns-prefetch" href="https://yt3.ggpht.com" />
        <link rel="dns-prefetch" href="https://yt3.googleusercontent.com" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-(--bg-main) text-(--text-primary) antialiased min-h-screen font-sans selection:bg-(--accent) selection:text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-black focus:text-white focus:text-xs focus:font-bold focus:shadow-lg"
        >
          Skip to main content
        </a>
        <LanguageProvider>
          <ToastProvider>
            <AppProvider>
              {children}
              <PWARegister />
            </AppProvider>
          </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
