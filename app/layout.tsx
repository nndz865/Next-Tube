import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProvider } from '@/context/AppContext';
import { PWARegister } from '@/components/PWA/PWARegister';

export const viewport: Viewport = {
  themeColor: '#0f0f0f',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const metadata: Metadata = {
  title: 'NextTube - Modern Video Sharing & Streaming Platform',
  description: 'NextTube is a modern YouTube client with SponsorBlock, DeArrow, Picture-in-Picture, real channel profiles, and progressive web app capabilities.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/nexttube-logo.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: ['/icon.svg'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NextTube',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html className="dark" lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                const dark = localStorage.getItem('nexttube_dark_mode');
                const isDark = dark !== 'false';
                if (!isDark) {
                  document.documentElement.classList.remove('dark');
                } else {
                  document.documentElement.classList.add('dark');
                }
                const rawPref = localStorage.getItem('nexttube_personalization');
                if (rawPref) {
                  const p = JSON.parse(rawPref);
                  const accents = {
                    red: ['#dc2626','#b91c1c','rgba(220,38,38,0.12)','#ef4444','#dc2626','rgba(239,68,68,0.18)'],
                    blue: ['#2563eb','#1d4ed8','rgba(37,99,235,0.12)','#3b82f6','#2563eb','rgba(59,130,246,0.2)'],
                    emerald: ['#059669','#047857','rgba(5,150,105,0.12)','#10b981','#059669','rgba(16,185,129,0.2)'],
                    violet: ['#7c3aed','#6d28d9','rgba(124,58,237,0.12)','#8b5cf6','#7c3aed','rgba(139,92,246,0.2)'],
                    amber: ['#d97706','#b45309','rgba(217,119,6,0.14)','#f59e0b','#d97706','rgba(245,158,11,0.2)'],
                    rose: ['#e11d48','#be123c','rgba(225,29,72,0.12)','#f43f5e','#e11d48','rgba(244,63,94,0.2)'],
                  };
                  const a = accents[p.accentColor] || accents.red;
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
            `,
          }}
        />
      </head>
      <body className="bg-white dark:bg-[#0f0f0f] text-gray-900 dark:text-gray-100 antialiased min-h-screen transition-colors font-sans selection:bg-red-500 selection:text-white">
        <AppProvider>
          {children}
          <PWARegister />
        </AppProvider>
      </body>
    </html>
  );
}

