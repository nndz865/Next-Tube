'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar/Navbar';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import { BottomNav } from '@/components/Navbar/BottomNav';
import { CategoryBar } from '@/components/Feed/CategoryBar';
import { VideoGrid } from '@/components/Feed/VideoGrid';
import { OnboardingBanner } from '@/components/Onboarding/OnboardingBanner';
import { GlobalShortcuts } from '@/components/Shortcuts/GlobalShortcuts';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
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
const CommandPalette = dynamic(
  () => import('@/components/CommandPalette/CommandPalette').then((m) => m.CommandPalette),
  { ssr: false }
);

export default function Home() {
  const {
    activeVideo,
    currentView,
    setCurrentView,
    setActiveVideo,
    setSearchQuery,
    isMiniPlayerDismissed,
    isVoiceModalOpen,
    isUploadModalOpen,
    shareModalVideo,
    isLoginModalOpen,
    playlistModalVideo,
  } = useApp();

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Global Ctrl+K / Cmd+K and custom event trigger for Command Palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    const handleCustomOpen = () => setIsCommandPaletteOpen(true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('nexttube-open-command-palette', handleCustomOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('nexttube-open-command-palette', handleCustomOpen);
    };
  }, []);

  const handleReturnHome = () => {
    setSearchQuery('');
    setActiveVideo(null);
    setCurrentView('home');
  };

  const isWatchMode = currentView === 'watch' && activeVideo !== null;
  const isShortsMode = currentView === 'shorts';
  const isSubscriptionsMode = currentView === 'subscriptions';
  const isLibraryMode = currentView === 'library' || currentView === 'playlists';
  const isSettingsMode = currentView === 'settings';
  const isChannelMode = currentView === 'channel';
  const showMiniPlayer = Boolean(activeVideo) && !isWatchMode && !isShortsMode && !isMiniPlayerDismissed;

  // Idle preload high-frequency view chunks so clicking a video, channel, or Shorts feels instant
  useEffect(() => {
    const preload = () => {
      void import('@/components/Watch/WatchPage').catch(() => {});
      void import('@/components/Shorts/ShortsView').catch(() => {});
      void import('@/components/Channel/ChannelView').catch(() => {});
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
      <div className="flex flex-1 min-w-0">
        {/* Sidebar (Full / Mini on desktop, Drawer on mobile) */}
        <Sidebar />

        {/* Dynamic Content Body */}
        <main
          id="main-content"
          tabIndex={-1}
          className={`flex-1 min-w-0 focus:outline-none ${
            isShortsMode
              ? 'overflow-hidden pb-13 md:pb-0 h-[calc(100dvh-3.5rem)]'
              : 'pb-16 md:pb-0'
          }`}
        >
          {isWatchMode ? (
            <FeatureErrorBoundary
              featureName="Watch Player"
              resetKey={`watch-${activeVideo?.id}`}
              onGoHome={handleReturnHome}
            >
              <div key={`view-watch-${activeVideo?.id}`} className="view-enter">
                <WatchPage />
              </div>
            </FeatureErrorBoundary>
          ) : isShortsMode ? (
            <FeatureErrorBoundary
              featureName="Shorts"
              resetKey="shorts"
              onGoHome={handleReturnHome}
            >
              <ShortsView />
            </FeatureErrorBoundary>
          ) : isSubscriptionsMode ? (
            <FeatureErrorBoundary
              featureName="Subscriptions"
              resetKey="subscriptions"
              onGoHome={handleReturnHome}
            >
              <div key="view-subscriptions" className="view-enter">
                <SubscriptionsView />
              </div>
            </FeatureErrorBoundary>
          ) : isLibraryMode ? (
            <FeatureErrorBoundary
              featureName="Library"
              resetKey="library"
              onGoHome={handleReturnHome}
            >
              <div key="view-library" className="view-enter">
                <LibraryView />
              </div>
            </FeatureErrorBoundary>
          ) : isSettingsMode ? (
            <FeatureErrorBoundary
              featureName="Settings"
              resetKey="settings"
              onGoHome={handleReturnHome}
            >
              <div key="view-settings" className="view-enter">
                <SettingsView />
              </div>
            </FeatureErrorBoundary>
          ) : isChannelMode ? (
            <FeatureErrorBoundary
              featureName="Channel"
              resetKey="channel"
              onGoHome={handleReturnHome}
            >
              <div key="view-channel" className="view-enter">
                <ChannelView />
              </div>
            </FeatureErrorBoundary>
          ) : (
            <FeatureErrorBoundary
              featureName="Video Feed"
              resetKey={`feed-${currentView}`}
              onGoHome={handleReturnHome}
            >
              <div key={`view-feed-${currentView}`} className="view-enter">
                {currentView === 'home' && <CategoryBar />}
                {currentView === 'home' && <OnboardingBanner />}
                <VideoGrid />
              </div>
            </FeatureErrorBoundary>
          )}
        </main>
      </div>

      {/* Floating Miniplayer — only mounted/downloaded when actively floating */}
      {showMiniPlayer && (
        <FeatureErrorBoundary featureName="MiniPlayer" resetKey={activeVideo?.id || 'mini'}>
          <FloatingMiniPlayer key={activeVideo?.id || 'mini'} />
        </FeatureErrorBoundary>
      )}

      {/* Mobile Bottom Navigation Bar (hidden on desktop) */}
      <BottomNav />

      {/* Global Keyboard Shortcuts Listener & On-Demand Modals */}
      <GlobalShortcuts />
      {playlistModalVideo && <AddToPlaylistModal />}
      {isVoiceModalOpen && <VoiceSearchModal />}
      {isUploadModalOpen && <UploadModal />}
      {shareModalVideo && <ShareModal />}
      {isLoginModalOpen && <LoginModal />}
      {isCommandPaletteOpen && (
        <CommandPalette onClose={() => setIsCommandPaletteOpen(false)} />
      )}
    </div>
  );
}
