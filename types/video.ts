export interface Video {
  id: string;
  youtubeId: string;
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  channelHandle?: string;
  channelUrl?: string;
  channelAvatar: string;
  subscriberCount: string;
  verified?: boolean;
  thumbnailUrl: string;
  views: number;
  likes: number;
  dislikes: number;
  uploadedAt: string;
  duration: string;
  category: string;
  tags: string[];
  commentsCount: number;
  isLive?: boolean;
}

export interface Comment {
  id: string;
  videoId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  likes: number;
  isLiked?: boolean;
  createdAt: string;
  pinned?: boolean;
}
