'use client';

import { useApp } from '@/context/AppContext';
import { usePlayerPlayback } from '@/context/PlayerPlaybackContext';

/**
 * Focused domain hooks providing modular slices over AppContext so feature modules
 * depend only on their bounded domain contract (Player, Library, Feed, Settings).
 */

export function usePlayerDomain() {
  const app = useApp();
  const playback = usePlayerPlayback();
  return {
    activeVideo: app.activeVideo,
    setActiveVideo: app.setActiveVideo,
    playVideoById: app.playVideoById,
    playDirectYouTubeVideo: app.playDirectYouTubeVideo,
    isPlayerPlaying: playback.isPlayerPlaying,
    setIsPlayerPlaying: playback.setIsPlayerPlaying,
    togglePlayerPlay: playback.togglePlayerPlay,
    playerCurrentTime: playback.playerCurrentTime,
    setPlayerCurrentTime: playback.setPlayerCurrentTime,
    livePlayerTimeRef: playback.livePlayerTimeRef,
    playerDuration: playback.playerDuration,
    setPlayerDuration: playback.setPlayerDuration,
    isMiniPlayerDismissed: app.isMiniPlayerDismissed,
    dismissMiniPlayer: app.dismissMiniPlayer,
    restoreWatchPage: app.restoreWatchPage,
    playbackPreferences: app.playbackPreferences,
    updatePlaybackPreferences: app.updatePlaybackPreferences,
    resetPlaybackPreferences: app.resetPlaybackPreferences,
    dispatchPlayerCommand: app.dispatchPlayerCommand,
    queueVideoIds: app.queueVideoIds,
    addToQueue: app.addToQueue,
    playNextInQueue: app.playNextInQueue,
    removeFromQueue: app.removeFromQueue,
    reorderQueue: app.reorderQueue,
    clearQueue: app.clearQueue,
    consumeNextInQueue: app.consumeNextInQueue,
    watchProgressMap: app.watchProgressMap,
    updateWatchProgress: app.updateWatchProgress,
  };
}

export function useLibraryDomain() {
  const app = useApp();
  return {
    savedVideosMap: app.savedVideosMap,
    historyVideoIds: app.historyVideoIds,
    watchLaterIds: app.watchLaterIds,
    likedVideoIds: app.likedVideoIds,
    dislikedVideoIds: app.dislikedVideoIds,
    playlists: app.playlists,
    playlistFolders: app.playlistFolders,
    createFolder: app.createFolder,
    renameFolder: app.renameFolder,
    deleteFolder: app.deleteFolder,
    createPlaylist: app.createPlaylist,
    updatePlaylist: app.updatePlaylist,
    deletePlaylist: app.deletePlaylist,
    addVideoToPlaylist: app.addVideoToPlaylist,
    removeVideoFromPlaylist: app.removeVideoFromPlaylist,
    toggleWatchLater: app.toggleWatchLater,
    toggleLikeVideo: app.toggleLikeVideo,
    clearHistory: app.clearHistory,
    deduplicateLibrary: app.deduplicateLibrary,
    pruneUnusedSavedVideos: app.pruneUnusedSavedVideos,
    exportFullBackup: app.exportFullBackup,
    importValidatedBackup: app.importValidatedBackup,
    importSubscriptions: app.importSubscriptions,
  };
}

export function useFeedDomain() {
  const app = useApp();
  return {
    videos: app.videos,
    shorts: app.shorts,
    searchResults: app.searchResults,
    searchQuery: app.searchQuery,
    setSearchQuery: app.setSearchQuery,
    selectedCategory: app.selectedCategory,
    setSelectedCategory: app.setSelectedCategory,
    currentView: app.currentView,
    setCurrentView: app.setCurrentView,
    isLoadingVideos: app.isLoadingVideos,
    isFetchingMore: app.isFetchingMore,
    feedError: app.feedError,
    isOnline: app.isOnline,
    searchYouTube: app.searchYouTube,
    fetchTrendingVideos: app.fetchTrendingVideos,
    fetchShorts: app.fetchShorts,
    loadMoreVideos: app.loadMoreVideos,
    retryCurrentFeed: app.retryCurrentFeed,
  };
}

export function useSettingsDomain() {
  const app = useApp();
  return {
    isDarkMode: app.isDarkMode,
    toggleDarkMode: app.toggleDarkMode,
    personalization: app.personalization,
    updatePersonalization: app.updatePersonalization,
    updateSidebarConfig: app.updateSidebarConfig,
    updateCategoryPreferences: app.updateCategoryPreferences,
    updateHomepageSections: app.updateHomepageSections,
    resetPersonalization: app.resetPersonalization,
    sponsorBlockSettings: app.sponsorBlockSettings,
    updateSponsorBlockSettings: app.updateSponsorBlockSettings,
    toggleSponsorCategory: app.toggleSponsorCategory,
    deArrowSettings: app.deArrowSettings,
    updateDeArrowSettings: app.updateDeArrowSettings,
    resetDeArrowSettings: app.resetDeArrowSettings,
  };
}
