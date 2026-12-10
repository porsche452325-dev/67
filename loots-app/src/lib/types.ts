export type Song = {
  id: string;
  title: string;
  artist: string;
  artwork?: string;
  previewUrl?: string;
  color?: string;
  url?: string;
  source?: 'itunes' | 'spotify' | 'manual';
};

export type Profile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  color: string;
  avatarUrl?: string | null;
  nowPlaying?: Song | null;
  isPrivate?: boolean;
};

export type Post = {
  id: string;
  author: Profile;
  song: Song;
  caption: string;
  imageUrl?: string | null;
  tag?: string | null;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  commentCount: number;
};

export type Comment = { id: string; postId: string; author: Profile; text: string; createdAt: string };

export type Message = { id: string; fromId: string; toId: string; text?: string | null; song?: Song | null; createdAt: string };

export type Thread = { other: Profile; last: Message };

export type Notif = {
  id: string;
  kind: 'like' | 'comment' | 'follow' | 'message';
  actor: Profile;
  text: string;
  createdAt: string;
};

export type ProfileWithFollow = Profile & { following: boolean; match?: number };

export type Counts = { posts: number; followers: number; following: number };

export interface Store {
  mode: 'demo' | 'live';
  me(): Promise<Profile | null>;
  onAuthChange(cb: (p: Profile | null) => void): () => void;
  signIn(identifier: string, password: string): Promise<void>;
  signUp(identifier: string, password: string, username: string): Promise<void>;
  signInWithProvider(provider: 'google' | 'apple'): Promise<void>;
  resetPassword(identifier: string): Promise<string>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
  updateProfile(patch: Partial<Pick<Profile, 'displayName' | 'bio' | 'color' | 'isPrivate'>>): Promise<void>;
  setNowPlaying(song: Song | null): Promise<void>;
  profileByUsername(username: string): Promise<Profile | null>;
  counts(userId: string): Promise<Counts>;
  searchProfiles(q: string): Promise<ProfileWithFollow[]>;
  follow(userId: string, on: boolean): Promise<void>;
  isFollowing(userId: string): Promise<boolean>;
  feed(): Promise<Post[]>;
  postsBy(userId: string): Promise<Post[]>;
  friendsNowPlaying(): Promise<Profile[]>;
  createPost(input: { song: Song; caption: string; image?: Blob | null; tag?: string | null }): Promise<void>;
  like(postId: string, on: boolean): Promise<void>;
  save(postId: string, on: boolean): Promise<void>;
  comments(postId: string): Promise<Comment[]>;
  addComment(postId: string, text: string): Promise<void>;
  threads(): Promise<Thread[]>;
  messages(otherId: string): Promise<Message[]>;
  sendMessage(otherId: string, body: { text?: string; song?: Song }): Promise<void>;
  subscribeMessages(cb: (m: Message) => void): () => void;
  notifications(): Promise<Notif[]>;
}
