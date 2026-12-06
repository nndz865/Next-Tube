export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  handle: string;
  createdAt?: string;
}

export type LocalProfile = User;
