'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar/Navbar';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import { BottomNav } from '@/components/Navbar/BottomNav';
import { CategoryBar } from '@/components/Feed/CategoryBar';
import { VideoGrid } from '@/components/Feed/VideoGrid';
import { OnboardingBanner } from '@/components/Onboarding/OnboardingBanner';
import { GlobalShortcuts } from '@/components/Shortcuts/GlobalShortcuts';
import { useApp } from '@/context/AppContext';

const ViewFallback = () => (
  <div className="flex items-center justify-center min-h-[60vh] text-[var(--text-secondary)] gap-2 text-xs font-medium">
    <Loader2 className="w-4 h-4 animate-spin accent-text" />
    <span>Loading view...</span>
  </div>
);

// Code-split non-initial full views so Home initial JS bundle stays lean
const WatchPage = dynamic(
  () => import('@/components/Watch/WatchPage').then((m) => m.WatchPage),
  { loading: ViewFallback }
);
const ShortsView = dynamic(
  () => import('@/components/Shorts/ShortsView').then((m) => m.ShortsView),
  { loading: ViewFallback }
);
const SubscriptionsView = dynamic(
  () => import('@/components/Subscriptions/SubscriptionsView').then((m) => m.SubscriptionsView),
  { loading: ViewFallback }
);
const LibraryView = dynamic(
  () => import('@/components/Library/LibraryView').then((m) => m.LibraryView),
  { loading: ViewFallback }
);
const SettingsView = dynamic(
  () => import('@/components/Settings/SettingsView').then((m) => m.SettingsView),
  { loading: ViewFallback }
);
const ChannelView = dynamic(
  () => import('@/components/Channel/ChannelView').then((m) => m.ChannelView),
  { loading: ViewFallback }
);

// Code-split modals and floating mini player — loaded strictly on demand
const FloatingMiniPlayer = dynamic(
  () => import('@/components/FloatingPlayer/FloatingMiniPlayer').then((m) => m.FloatingMiniPlayer),
  { ssr: false }
);
const AddToPlaylistModal = dynamic(
  () => import('@/components/Library/AddToPlaylistModal').then((m) => m.AddToPlaylistModal),
  { ssr: false }
);
const VoiceSearchModal = dynamic(
  () => import('@/components/Navbar/VoiceSearchModal').then((m) => m.VoiceSearchModal),
  { ssr: false }
);
const UploadModal = dynamic(
  () => import('@/components/Navbar/UploadModal').then((m) => m.UploadModal),
  { ssr: false }
);
const ShareModal = dynamic(
  () => import('@/components/Navbar/ShareModal').then((m) => m.ShareModal),
  { ssr: false }
);
const LoginModal = dynamic(
  () => import('@/components/Auth/LoginModal').then((m) => m.LoginModal),
  { ssr: false }
);

export default function Home() {
  const {
    activeVideo,
    currentView,
    isMiniPlayerDismissed,
    isVoiceModalOpen,
    isUploadModalOpen,
    shareModalVideo,
    isLoginModalOpen,
    playlistModalVideo,
  } = useApp();

  const isWatchMode = currentView === 'watch' && activeVideo !== null;
  const isShortsMode = currentView === 'shorts';
  const isSubscriptionsMode = currentView === 'subscriptions';
  const isLibraryMode = currentView === 'library' || currentView === 'playlists';
  const isSettingsMode = currentView === 'settings';
  const isChannelMode = currentView === 'channel';
  const showMiniPlayer = Boolean(activeVideo) && !isWatchMode && !isMiniPlayerDismissed;

  // Idle preload high-frequency view chunks so clicking a video, channel, or Shorts feels instant
  useEffect(() => {
    const preload = () => {
      void import('@/components/Watch/WatchPage');
      void import('@/components/Shorts/ShortsView');
      void import('@/components/Channel/ChannelView');
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(preload, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] selection:bg-[var(--accent)] selection:text-white">
      {/* Top Navigation Bar */}
      <Navbar />

      {/* Main Container */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar (Full / Mini on desktop, Drawer on mobile) */}
        <Sidebar />

        {/* Dynamic Content Body */}
        <main
          className={`flex-1 min-w-0 overscroll-y-contain ${
            isShortsMode
              ? 'overflow-hidden pb-13 md:pb-0 h-[calc(100dvh-3.5rem)]'
              : 'overflow-y-auto pb-16 md:pb-0'
          }`}
        >
          {isWatchMode ? (
            <div key={`view-watch-${activeVideo?.id}`} className="view-enter">
              <WatchPage />
            </div>
          ) : isShortsMode ? (
            <ShortsView />
          ) : isSubscriptionsMode ? (
            <div key="view-subscriptions" className="view-enter">
              <SubscriptionsView />
            </div>
          ) : isLibraryMode ? (
            <div key="view-library" className="view-enter">
              <LibraryView />
            </div>
          ) : isSettingsMode ? (
            <div key="view-settings" className="view-enter">
              <SettingsView />
            </div>
          ) : isChannelMode ? (
            <div key="view-channel" className="view-enter">
              <ChannelView />
            </div>
          ) : (
            <div key={`view-feed-${currentView}`} className="view-enter">
              {currentView === 'home' && <CategoryBar />}
              {currentView === 'home' && <OnboardingBanner />}
              <VideoGrid />
            </div>
          )}
        </main>
      </div>

      {/* Floating Miniplayer — only mounted/downloaded when actively floating */}
      {showMiniPlayer && <FloatingMiniPlayer key={activeVideo?.id || 'mini'} />}

      {/* Mobile Bottom Navigation Bar (hidden on desktop) */}
      <BottomNav />

      {/* Global Keyboard Shortcuts Listener & On-Demand Modals */}
      <GlobalShortcuts />
      {playlistModalVideo && <AddToPlaylistModal />}
      {isVoiceModalOpen && <VoiceSearchModal />}
      {isUploadModalOpen && <UploadModal />}
      {shareModalVideo && <ShareModal />}
      {isLoginModalOpen && <LoginModal />}
    </div>
  );
}
