'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Channel, Comment, Playlist, Video } from '@/types';
import { INITIAL_VIDEOS, INITIAL_COMMENTS } from '@/data/videos';
import { INITIAL_CHANNELS } from '@/data/channels';
import { getStoredItem, setStoredItem } from '@/lib/indexedDB';

interface LibraryContextType {
  channels: Channel[];
  setChannels: React.Dispatch<React.SetStateAction<Channel[]>>;
  subscribedChannelIds: string[];
  setSubscribedChannelIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleSubscribe: (channelId: string, matchingVideo?: Video | null) => void;
  updateChannelInState: (updated: Channel) => void;

  likedVideoIds: string[];
  setLikedVideoIds: React.Dispatch<React.SetStateAction<string[]>>;
  dislikedVideoIds: string[];
  toggleLikeVideo: (videoId: string, videoObj?: Video) => void;
  toggleDislikeVideo: (videoId: string) => void;

  watchLaterIds: string[];
  setWatchLaterIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleWatchLater: (videoId: string, videoObj?: Video) => void;
  removeWatchLater: (videoId: string) => void;

  historyVideoIds: string[];
  setHistoryVideoIds: React.Dispatch<React.SetStateAction<string[]>>;
  recordHistoryItem: (video: Video) => void;
  removeHistoryItem: (videoId: string) => void;
  clearHistory: () => void;

  playlists: Playlist[];
  setPlaylists: React.Dispatch<React.SetStateAction<Playlist[]>>;
  createPlaylist: (title: string, description?: string, initialVideo?: Video) => Playlist | null;
  renamePlaylist: (playlistId: string, title: string, description?: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addVideoToPlaylist: (playlistId: string, video: Video) => void;
  removeVideoFromPlaylist: (playlistId: string, videoId: string) => void;
  playlistModalVideo: Video | null;
  setPlaylistModalVideo: (video: Video | null) => void;

  hiddenVideoIds: string[];
  hideVideo: (videoId: string) => void;
  unhideAllVideos: () => void;

  savedVideosMap: Record<string, Video>;
  setSavedVideosMap: React.Dispatch<React.SetStateAction<Record<string, Video>>>;
  cacheSavedVideo: (video: Video) => void;

  comments: Record<string, Comment[]>;
  addComment: (videoId: string, text: string, author?: { name: string; avatar: string }) => void;
  toggleCommentLike: (videoId: string, commentId: string) => void;

  searchHistory: string[];
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;

  clearAllLibraryData: () => void;
  isLibraryHydrated: boolean;
}

const LibraryContext = createContext<LibraryContextType | undefined>(undefined);

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [channels, setChannels] = useState<Channel[]>(INITIAL_CHANNELS);
  const [subscribedChannelIds, setSubscribedChannelIds] = useState<string[]>([
    'c-sebastian-tedy',
    'c-windah-basudara',
    'c-gadgetin',
    'c-kompas-tv',
  ]);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>([]);
  const [dislikedVideoIds, setDislikedVideoIds] = useState<string[]>([]);
  const [watchLaterIds, setWatchLaterIds] = useState<string[]>([]);
  const [historyVideoIds, setHistoryVideoIds] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [hiddenVideoIds, setHiddenVideoIds] = useState<string[]>([]);
  const [playlistModalVideo, setPlaylistModalVideo] = useState<Video | null>(null);
  const [savedVideosMap, setSavedVideosMap] = useState<Record<string, Video>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>(INITIAL_COMMENTS);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;

    const hydrate = async () => {
      try {
        const [
          savedSubs,
          savedCustomChannels,
          savedLikes,
          savedDislikes,
          savedWatchLater,
          savedHistory,
          savedSavedVideos,
          savedSearchHist,
          savedPlaylists,
          savedHidden,
          savedComments,
        ] = await Promise.all([
          getStoredItem<string[]>('subscribedChannelIds', []),
          getStoredItem<Channel[]>('channels', INITIAL_CHANNELS),
          getStoredItem<string[]>('likedVideoIds', []),
          getStoredItem<string[]>('dislikedVideoIds', []),
          getStoredItem<string[]>('watchLaterIds', []),
          getStoredItem<string[]>('historyVideoIds', []),
          getStoredItem<Record<string, Video>>('savedVideosMap', {}),
          getStoredItem<string[]>('searchHistory', []),
          getStoredItem<Playlist[]>('playlists', []),
          getStoredItem<string[]>('hiddenVideoIds', []),
          getStoredItem<Record<string, Comment[]>>('userComments', INITIAL_COMMENTS),
        ]);

        if (isCancelled) return;

        const subs = Array.isArray(savedSubs) ? savedSubs : [];
        setSubscribedChannelIds(subs);

        const channelMap = new Map<string, Channel>();
        INITIAL_CHANNELS.forEach((c) => channelMap.set(c.id, { ...c, isSubscribed: subs.includes(c.id) }));
        if (Array.isArray(savedCustomChannels)) {
          savedCustomChannels.forEach((c) => {
            if (c && c.id) {
              const isDummy =
                c.subscribers === '120K+' ||
                c.subscribers === '100K+' ||
                Boolean(c.banner && c.banner.includes('photo-1618005182384'));
              channelMap.set(c.id, {
                ...c,
                banner: isDummy ? '' : c.banner,
                subscribers: isDummy ? '' : c.subscribers,
                description: isDummy ? '' : c.description,
                isSubscribed: subs.includes(c.id),
              });
            }
          });
        }
        const mergedChannels = Array.from(channelMap.values());
        setChannels(mergedChannels);

        if (subs.length > 0) {
          subs.forEach((subId) => {
            const matched = mergedChannels.find(
              (c) => c.id === subId || c.title.toLowerCase() === subId.toLowerCase()
            );
            const query = matched?.title || subId.replace(/^c-/, '');
            if (query && (!matched?.subscribers || matched.subscribers === '120K+' || !matched?.banner)) {
              fetch(`/api/youtube/channel?q=${encodeURIComponent(query)}`)
                .then((res) => res.json())
                .then((data) => {
                  if (data?.channel && !isCancelled) {
                    setChannels((curr) => {
                      const idx = curr.findIndex(
                        (item) =>
                          item.id === subId ||
                          item.id === data.channel.id ||
                          item.title.toLowerCase() === data.channel.title.toLowerCase()
                      );
                      if (idx >= 0) {
                        const updated = [...curr];
                        updated[idx] = { ...updated[idx], ...data.channel, isSubscribed: true };
                        return updated;
                      }
                      return [{ ...data.channel, isSubscribed: true }, ...curr];
                    });
                  }
                })
                .catch(() => {});
            }
          });
        }

        if (Array.isArray(savedLikes)) setLikedVideoIds(savedLikes);
        if (Array.isArray(savedDislikes)) setDislikedVideoIds(savedDislikes);
        if (Array.isArray(savedWatchLater)) setWatchLaterIds(savedWatchLater);
        if (Array.isArray(savedHistory)) setHistoryVideoIds(savedHistory);
        if (savedSavedVideos && typeof savedSavedVideos === 'object') setSavedVideosMap(savedSavedVideos);
        if (Array.isArray(savedPlaylists)) setPlaylists(savedPlaylists);
        if (Array.isArray(savedHidden)) setHiddenVideoIds(savedHidden);
        if (savedComments && typeof savedComments === 'object') setComments(savedComments);

        if (Array.isArray(savedSearchHist)) {
          const cleaned = savedSearchHist.filter(
            (item) =>
              typeof item === 'string' &&
              item.trim().length > 0 &&
              item !== 'Next.js 15 Full Course' &&
              item !== 'React Hooks' &&
              item !== 'CS50 AI' &&
              item !== 'TypeScript Crash Course'
          );
          setSearchHistory(cleaned);
        }

        setIsHydrated(true);
      } catch (e) {
        console.warn('Library IndexedDB hydrate note:', e);
        if (!isCancelled) setIsHydrated(true);
      }
    };

    hydrate();
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('subscribedChannelIds', subscribedChannelIds);
  }, [subscribedChannelIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('channels', channels);
  }, [channels, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('likedVideoIds', likedVideoIds);
  }, [likedVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('dislikedVideoIds', dislikedVideoIds);
  }, [dislikedVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('watchLaterIds', watchLaterIds);
  }, [watchLaterIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('historyVideoIds', historyVideoIds);
  }, [historyVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('savedVideosMap', savedVideosMap);
  }, [savedVideosMap, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('searchHistory', searchHistory);
  }, [searchHistory, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('playlists', playlists);
  }, [playlists, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('hiddenVideoIds', hiddenVideoIds);
  }, [hiddenVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('userComments', comments);
  }, [comments, isHydrated]);

  const cacheSavedVideo = useCallback((video: Video) => {
    if (!video || !video.id) return;
    setSavedVideosMap((prev) => ({ ...prev, [video.id]: video }));
  }, []);

  const addSearchHistory = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchHistory((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
      return [trimmed, ...filtered].slice(0, 20);
    });
  }, []);

  const removeSearchHistory = useCallback((query: string) => {
    setSearchHistory((prev) => prev.filter((item) => item.toLowerCase() !== query.toLowerCase()));
  }, []);

  const clearSearchHistory = useCallback(() => {
    setSearchHistory([]);
  }, []);

  const updateChannelInState = useCallback((updated: Channel) => {
    if (!updated || !updated.id) return;
    setChannels((prev) => {
      const index = prev.findIndex(
        (c) => c.id === updated.id || c.title.toLowerCase() === updated.title.toLowerCase()
      );
      if (index >= 0) {
        const next = [...prev];
        next[index] = { ...next[index], ...updated };
        return next;
      }
      return [updated, ...prev];
    });
  }, []);

  const toggleSubscribe = useCallback((channelId: string, matchingVideo?: Video | null) => {
    if (!channelId) return;

    setSubscribedChannelIds((prev) => {
      const exists = prev.includes(channelId);
      const next = exists ? prev.filter((id) => id !== channelId) : [...prev, channelId];
      try {
        localStorage.setItem('nexttube_subscribedChannelIds', JSON.stringify(next));
      } catch {}
      setStoredItem('subscribedChannelIds', next);
      return next;
    });

    setChannels((prev) => {
      const idx = prev.findIndex(
        (c) => c.id === channelId || c.title.toLowerCase() === channelId.toLowerCase()
      );
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, isSubscribed: !c.isSubscribed } : c));
      }

      const cleanTitle = matchingVideo?.channelTitle || channelId.replace(/^c-/, '');
      const newChannel: Channel = {
        id: channelId,
        title: cleanTitle,
        avatar: matchingVideo?.channelAvatar || '',
        banner: '',
        handle: `@${cleanTitle.replace(/\s+/g, '').toLowerCase()}`,
        subscribers: matchingVideo?.subscriberCount || '',
        verified: matchingVideo?.verified ?? false,
        isSubscribed: true,
        videosCount: 0,
        description: '',
        joinedDate: '',
        viewsCount: '',
      };

      fetch(`/api/youtube/channel?q=${encodeURIComponent(cleanTitle || channelId)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.channel) {
            setChannels((curr) => {
              const i = curr.findIndex(
                (item) =>
                  item.id === channelId ||
                  item.id === data.channel.id ||
                  item.title.toLowerCase() === data.channel.title.toLowerCase()
              );
              if (i >= 0) {
                const updated = [...curr];
                updated[i] = { ...updated[i], ...data.channel, isSubscribed: true };
                return updated;
              }
              return [{ ...data.channel, isSubscribed: true }, ...curr];
            });
          }
        })
        .catch(() => {});

      return [newChannel, ...prev];
    });
  }, []);

  const toggleLikeVideo = useCallback((videoId: string, videoObj?: Video) => {
    setLikedVideoIds((prev) => {
      const isLiked = prev.includes(videoId);
      if (isLiked) {
        return prev.filter((id) => id !== videoId);
      }
      setDislikedVideoIds((d) => d.filter((id) => id !== videoId));
      return [videoId, ...prev.filter((id) => id !== videoId)];
    });
    if (videoObj) {
      cacheSavedVideo(videoObj);
    }
  }, [cacheSavedVideo]);

  const toggleDislikeVideo = useCallback((videoId: string) => {
    setDislikedVideoIds((prev) => {
      const isDisliked = prev.includes(videoId);
      if (isDisliked) return prev.filter((id) => id !== videoId);
      setLikedVideoIds((l) => l.filter((id) => id !== videoId));
      return [...prev, videoId];
    });
  }, []);

  const toggleWatchLater = useCallback(
    (videoId: string, videoObj?: Video) => {
      setWatchLaterIds((prev) =>
        prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [videoId, ...prev]
      );
      if (videoObj) {
        cacheSavedVideo(videoObj);
      }
    },
    [cacheSavedVideo]
  );

  const removeWatchLater = useCallback((videoId: string) => {
    setWatchLaterIds((prev) => prev.filter((id) => id !== videoId));
  }, []);

  const recordHistoryItem = useCallback(
    (video: Video) => {
      if (!video?.id) return;
      cacheSavedVideo(video);
      setHistoryVideoIds((prev) => [video.id, ...prev.filter((id) => id !== video.id)].slice(0, 300));
    },
    [cacheSavedVideo]
  );

  const removeHistoryItem = useCallback((videoId: string) => {
    setHistoryVideoIds((prev) => prev.filter((id) => id !== videoId));
  }, []);

  const clearHistory = useCallback(() => {
    setHistoryVideoIds([]);
  }, []);

  const createPlaylist = useCallback(
    (title: string, description?: string, initialVideo?: Video): Playlist | null => {
      const trimmed = title.trim();
      if (!trimmed) return null;
      const now = new Date().toISOString();
      const videoIds = initialVideo ? [initialVideo.id] : [];
      if (initialVideo) {
        cacheSavedVideo(initialVideo);
      }
      const pl: Playlist = {
        id: `pl-${Date.now()}`,
        title: trimmed.slice(0, 100),
        description: description?.trim().slice(0, 300),
        thumbnailUrl: initialVideo?.thumbnailUrl || '',
        videoCount: videoIds.length,
        videoIds,
        channelTitle: 'Local Library',
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => [pl, ...prev]);
      return pl;
    },
    [cacheSavedVideo]
  );

  const renamePlaylist = useCallback((playlistId: string, title: string, description?: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlistId
          ? {
              ...p,
              title: trimmed.slice(0, 100),
              description: description !== undefined ? description.trim().slice(0, 300) : p.description,
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const addVideoToPlaylist = useCallback(
    (playlistId: string, video: Video) => {
      cacheSavedVideo(video);
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          const currentIds = p.videoIds || [];
          if (currentIds.includes(video.id)) return p;
          const nextIds = [video.id, ...currentIds];
          return {
            ...p,
            videoIds: nextIds,
            videoCount: nextIds.length,
            thumbnailUrl: p.thumbnailUrl || video.thumbnailUrl,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [cacheSavedVideo]
  );

  const removeVideoFromPlaylist = useCallback((playlistId: string, videoId: string) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const nextIds = (p.videoIds || []).filter((id) => id !== videoId);
        return {
          ...p,
          videoIds: nextIds,
          videoCount: nextIds.length,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  }, []);

  const hideVideo = useCallback((videoId: string) => {
    setHiddenVideoIds((prev) => (prev.includes(videoId) ? prev : [...prev, videoId]));
  }, []);

  const unhideAllVideos = useCallback(() => {
    setHiddenVideoIds([]);
  }, []);

  const addComment = useCallback(
    (videoId: string, text: string, author?: { name: string; avatar: string }) => {
      if (!text.trim()) return;
      const newComment: Comment = {
        id: `comm-${Date.now()}`,
        videoId,
        authorName: author?.name || 'Local Viewer',
        authorAvatar: author?.avatar || '/friends/saddam.jpg',
        text: text.trim(),
        likes: 0,
        createdAt: 'Just now',
      };
      setComments((prev) => ({
        ...prev,
        [videoId]: [newComment, ...(prev[videoId] || [])],
      }));
    },
    []
  );

  const toggleCommentLike = useCallback((videoId: string, commentId: string) => {
    setComments((prev) => {
      const vidComments = prev[videoId] || [];
      const updated = vidComments.map((c) => {
        if (c.id !== commentId) return c;
        const isLiked = c.isLiked;
        return {
          ...c,
          isLiked: !isLiked,
          likes: isLiked ? Math.max(0, c.likes - 1) : c.likes + 1,
        };
      });
      return { ...prev, [videoId]: updated };
    });
  }, []);

  const clearAllLibraryData = useCallback(() => {
    setSubscribedChannelIds([]);
    setChannels(INITIAL_CHANNELS.map((c) => ({ ...c, isSubscribed: false })));
    setLikedVideoIds([]);
    setDislikedVideoIds([]);
    setWatchLaterIds([]);
    setHistoryVideoIds([]);
    setPlaylists([]);
    setHiddenVideoIds([]);
    setSavedVideosMap({});
    setSearchHistory([]);
    setComments(INITIAL_COMMENTS);
  }, []);

  return (
    <LibraryContext.Provider
      value={{
        channels,
        setChannels,
        subscribedChannelIds,
        setSubscribedChannelIds,
        toggleSubscribe,
        updateChannelInState,
        likedVideoIds,
        setLikedVideoIds,
        dislikedVideoIds,
        toggleLikeVideo,
        toggleDislikeVideo,
        watchLaterIds,
        setWatchLaterIds,
        toggleWatchLater,
        removeWatchLater,
        historyVideoIds,
        setHistoryVideoIds,
        recordHistoryItem,
        removeHistoryItem,
        clearHistory,
        playlists,
        setPlaylists,
        createPlaylist,
        renamePlaylist,
        deletePlaylist,
        addVideoToPlaylist,
        removeVideoFromPlaylist,
        playlistModalVideo,
        setPlaylistModalVideo,
        hiddenVideoIds,
        hideVideo,
        unhideAllVideos,
        savedVideosMap,
        setSavedVideosMap,
        cacheSavedVideo,
        comments,
        addComment,
        toggleCommentLike,
        searchHistory,
        addSearchHistory,
        removeSearchHistory,
        clearSearchHistory,
        clearAllLibraryData,
        isLibraryHydrated: isHydrated,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export const useLibrary = () => {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return ctx;
};
