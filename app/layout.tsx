import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/context/AppContext';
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
    'NextTube is a fast, local-first video streaming client with SponsorBlock, DeArrow, Shorts, Watch Later, Playlists, and installable PWA support.',
  manifest: '/manifest.json',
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
    var resolvedDark = true;
    if (mode === 'light') {
      resolvedDark = false;
    } else if (mode === 'system') {
      resolvedDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else if (mode === 'dark') {
      resolvedDark = true;
    } else if (legacy === 'false') {
      resolvedDark = false;
    }
    if (resolvedDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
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
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-[var(--bg-main)] text-[var(--text-primary)] antialiased min-h-screen font-sans selection:bg-[#FF0033] selection:text-white">
        <ToastProvider>
          <AppProvider>
            {children}
            <PWARegister />
          </AppProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
