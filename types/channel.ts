export interface ChannelLink {
  title: string;
  url: string;
}

export interface Channel {
  id: string;
  title: string;
  avatar: string;
  banner?: string;
  handle?: string;
  subscribers: string;
  verified: boolean;
  isSubscribed?: boolean;
  videosCount: number;
  description: string;
  joinedDate?: string;
  viewsCount?: string;
  links?: ChannelLink[];
}
