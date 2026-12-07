export interface Playlist {
  id: string;
  title: string;
  description?: string;
  thumbnailUrl: string;
  videoCount: number;
  videoIds?: string[];
  channelTitle: string;
  channelId?: string;
  createdAt?: string;
  updatedAt?: string;
}
