import type { Comment, Counts, Message, Notif, Post, Profile, ProfileWithFollow, Song, Store, Thread } from './types';
import { cleanUsername, colorFor, tasteMatch, uid, USERNAME_RE } from './util';

// Demo mode: everything is saved in this browser only. Used when Supabase is not set up.
type User = { profile: Profile; email?: string; phone?: string; pw: string };
type RawPost = { id: string; authorId: string; song: Song; caption: string; imageUrl?: string | null; tag?: string | null; createdAt: string };
type RawComment = { id: string; postId: string; authorId: string; text: string; createdAt: string };
type DB = {
  v: 1;
  session: string | null;
  users: User[];
  follows: [string, string][];
  posts: RawPost[];
  likes: [string, string][];
  saves: [string, string][];
  comments: RawComment[];
  messages: Message[];
};

const KEY = 'loots-demo-v1';
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const song = (title: string, artist: string, color: string): Song => ({ id: 'demo:' + title, title, artist, color, source: 'manual' });

function seed(): DB {
  const mk = (username: string, displayName: string, bio: string, color: string, np?: Song): User => ({
    profile: { id: 'u-' + username, username, displayName, bio, color, nowPlaying: np ?? null },
    pw: '',
  });
  const users = [
    mk('sam.beats', 'Sam', 'running playlists only', '#7CC4FF', song('Midnight Static', 'Neon Harbor', '#FF8A3D')),
    mk('lena', 'Lena', 'i found them first', '#FF6FA8', song('Glass Gardens', 'Ivy Lane', '#7CC4FF')),
    mk('kai.loops', 'Kai', 'albums > singles', '#C8F45A', song('Slow Weather', 'The Paper Coast', '#B49CFF')),
    mk('maya.wav', 'Maya', 'road trip dj', '#FF8A3D', song('Sunburn Club', 'Dela Rae', '#FF6FA8')),
    mk('ari.sounds', 'Ari', 'indie + bedroom pop', '#FF8A3D'),
    mk('theo.fm', 'Theo', 'house & UK garage', '#7CC4FF'),
    mk('nina.r', 'Nina', 'R&B forever', '#FF6FA8'),
  ];
  const posts: RawPost[] = [
    { id: 'p1', authorId: 'u-sam.beats', song: song('Midnight Static', 'Neon Harbor', '#FF8A3D'), caption: 'can’t stop playing this one. who else is obsessed?', tag: 'On repeat', createdAt: ago(12) },
    { id: 'p2', authorId: 'u-lena', song: song('Glass Gardens', 'Ivy Lane', '#7CC4FF'), caption: 'been listening since they had 200 monthly listeners.', tag: 'Early fan', createdAt: ago(65) },
    { id: 'p3', authorId: 'u-kai.loops', song: song('Slow Weather', 'The Paper Coast', '#B49CFF'), caption: 'whole album, start to finish, headphones on.', tag: 'Album', createdAt: ago(190) },
  ];
  const comments: RawComment[] = [
    { id: 'c1', postId: 'p1', authorId: 'u-maya.wav', text: 'this song got me through finals', createdAt: ago(10) },
    { id: 'c2', postId: 'p1', authorId: 'u-kai.loops', text: 'adding to my running playlist', createdAt: ago(8) },
    { id: 'c3', postId: 'p2', authorId: 'u-maya.wav', text: 'seeing them live in March!!', createdAt: ago(40) },
  ];
  return {
    v: 1,
    session: null,
    users,
    follows: [],
    posts,
    likes: [['u-lena', 'p1'], ['u-kai.loops', 'p1'], ['u-sam.beats', 'p2']],
    saves: [],
    comments,
    messages: [],
  };
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch {
    /* fall through */
  }
  return seed();
}

async function hash(pw: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('loots:' + pw));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}

const REPLIES = ['haha same', 'ok this is a vibe', 'adding it rn', 'WAIT play it again', 'no because why is this so good', 'sending you one back later'];

export function createDemoStore(): Store {
  let db = load();
  const authListeners = new Set<(p: Profile | null) => void>();
  const msgListeners = new Set<(m: Message) => void>();
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
    } catch {
      throw new Error('This device is out of space for LOOTS demo data. Try a smaller photo.');
    }
  };
  const meId = () => db.session;
  const user = (id: string) => db.users.find((u) => u.profile.id === id);
  const prof = (id: string): Profile => user(id)?.profile ?? { id, username: 'unknown', displayName: 'Unknown', bio: '', color: '#C8F45A' };
  const requireMe = () => {
    const id = meId();
    if (!id) throw new Error('Please log in first.');
    return id;
  };
  const emitAuth = () => authListeners.forEach((l) => l(meId() ? prof(meId()!) : null));
  const toPost = (p: RawPost): Post => {
    const me = meId();
    return {
      id: p.id,
      author: prof(p.authorId),
      song: p.song,
      caption: p.caption,
      imageUrl: p.imageUrl,
      tag: p.tag,
      createdAt: p.createdAt,
      likeCount: db.likes.filter((l) => l[1] === p.id).length,
      likedByMe: !!me && db.likes.some((l) => l[0] === me && l[1] === p.id),
      savedByMe: !!me && db.saves.some((l) => l[0] === me && l[1] === p.id),
      commentCount: db.comments.filter((c) => c.postId === p.id).length,
    };
  };
  const findUser = (identifier: string) => {
    const id = identifier.trim().toLowerCase();
    const digits = id.replace(/[^\d+]/g, '');
    return db.users.find(
      (u) => (u.email && u.email === id) || u.profile.username === cleanUsername(id) || (u.phone && digits.length > 5 && u.phone === digits),
    );
  };

  return {
    mode: 'demo',
    async me() {
      return meId() ? prof(meId()!) : null;
    },
    onAuthChange(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },
    async signIn(identifier, password) {
      const u = findUser(identifier);
      if (!u || !u.pw || u.pw !== (await hash(password))) throw new Error('That login or password doesn’t match an account.');
      db.session = u.profile.id;
      persist();
      emitAuth();
    },
    async signUp(identifier, password, username) {
      const name = cleanUsername(username);
      if (!USERNAME_RE.test(name)) throw new Error('Usernames use 3–24 letters, numbers, dots or underscores.');
      if (db.users.some((u) => u.profile.username === name)) throw new Error('That username is taken. Try another one.');
      const ident = identifier.trim().toLowerCase();
      const isEmail = ident.includes('@') && ident.includes('.');
      const phone = ident.replace(/[^\d+]/g, '');
      if (!isEmail && phone.length < 6) throw new Error('Enter an email address or phone number.');
      if (findUser(ident)) throw new Error('An account already uses that email or phone. Try logging in.');
      const id = 'u-' + uid();
      db.users.push({
        profile: { id, username: name, displayName: name, bio: '', color: colorFor(name), nowPlaying: null },
        email: isEmail ? ident : undefined,
        phone: isEmail ? undefined : phone,
        pw: await hash(password),
      });
      ['u-sam.beats', 'u-lena', 'u-kai.loops', 'u-maya.wav'].forEach((f) => db.follows.push([id, f]));
      db.follows.push(['u-lena', id]);
      db.messages.push({ id: uid(), fromId: 'u-lena', toId: id, text: 'welcome to LOOTS!! send me your current fav song', createdAt: new Date().toISOString() });
      db.session = id;
      persist();
      emitAuth();
    },
    async signInWithProvider() {
      throw new Error('Google and Apple sign-in work once the app is connected to Supabase. In demo mode, sign up with an email.');
    },
    async resetPassword(identifier) {
      return findUser(identifier)
        ? 'In the live app we’d send a reset link. Demo accounts can’t reset passwords, so create a new one if you forgot it.'
        : 'If an account matches, we’ll send a reset link to it.';
    },
    async signOut() {
      db.session = null;
      persist();
      emitAuth();
    },
    async deleteAccount() {
      const me = requireMe();
      db.users = db.users.filter((u) => u.profile.id !== me);
      const myPosts = new Set(db.posts.filter((p) => p.authorId === me).map((p) => p.id));
      db.posts = db.posts.filter((p) => p.authorId !== me);
      db.likes = db.likes.filter((l) => l[0] !== me && !myPosts.has(l[1]));
      db.saves = db.saves.filter((l) => l[0] !== me);
      db.comments = db.comments.filter((c) => c.authorId !== me && !myPosts.has(c.postId));
      db.follows = db.follows.filter((f) => f[0] !== me && f[1] !== me);
      db.messages = db.messages.filter((m) => m.fromId !== me && m.toId !== me);
      db.session = null;
      persist();
      emitAuth();
    },
    async updateProfile(patch) {
      const u = user(requireMe())!;
      Object.assign(u.profile, patch);
      persist();
      emitAuth();
    },
    async setNowPlaying(s) {
      const u = user(requireMe())!;
      u.profile.nowPlaying = s;
      persist();
    },
    async profileByUsername(username) {
      return db.users.find((u) => u.profile.username === cleanUsername(username))?.profile ?? null;
    },
    async counts(userId): Promise<Counts> {
      return {
        posts: db.posts.filter((p) => p.authorId === userId).length,
        followers: db.follows.filter((f) => f[1] === userId).length,
        following: db.follows.filter((f) => f[0] === userId).length,
      };
    },
    async searchProfiles(q): Promise<ProfileWithFollow[]> {
      const me = meId() || '';
      const t = q.trim().toLowerCase().replace(/^@/, '');
      return db.users
        .map((u) => u.profile)
        .filter((p) => p.id !== me && (!t || p.username.includes(t) || p.displayName.toLowerCase().includes(t) || p.bio.toLowerCase().includes(t)))
        .map((p) => ({ ...p, following: db.follows.some((f) => f[0] === me && f[1] === p.id), match: tasteMatch(me, p.id) }));
    },
    async follow(userId, on) {
      const me = requireMe();
      db.follows = db.follows.filter((f) => !(f[0] === me && f[1] === userId));
      if (on) db.follows.push([me, userId]);
      persist();
    },
    async isFollowing(userId) {
      const me = meId();
      return db.follows.some((f) => f[0] === me && f[1] === userId);
    },
    async feed() {
      return [...db.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toPost);
    },
    async postsBy(userId) {
      return db.posts.filter((p) => p.authorId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toPost);
    },
    async friendsNowPlaying() {
      const me = meId();
      const ids = new Set(db.follows.filter((f) => f[0] === me).map((f) => f[1]));
      return db.users.map((u) => u.profile).filter((p) => ids.has(p.id) && p.nowPlaying);
    },
    async createPost({ song: s, caption, image, tag }) {
      const me = requireMe();
      const imageUrl = image ? await blobToDataUrl(image) : null;
      db.posts.push({ id: uid(), authorId: me, song: s, caption, imageUrl, tag: tag ?? null, createdAt: new Date().toISOString() });
      persist();
    },
    async like(postId, on) {
      const me = requireMe();
      db.likes = db.likes.filter((l) => !(l[0] === me && l[1] === postId));
      if (on) db.likes.push([me, postId]);
      persist();
    },
    async save(postId, on) {
      const me = requireMe();
      db.saves = db.saves.filter((l) => !(l[0] === me && l[1] === postId));
      if (on) db.saves.push([me, postId]);
      persist();
    },
    async comments(postId): Promise<Comment[]> {
      return db.comments.filter((c) => c.postId === postId).map((c) => ({ id: c.id, postId, author: prof(c.authorId), text: c.text, createdAt: c.createdAt }));
    },
    async addComment(postId, text) {
      const me = requireMe();
      db.comments.push({ id: uid(), postId, authorId: me, text: text.trim(), createdAt: new Date().toISOString() });
      persist();
    },
    async threads(): Promise<Thread[]> {
      const me = meId();
      const last = new Map<string, Message>();
      db.messages
        .filter((m) => m.fromId === me || m.toId === me)
        .forEach((m) => {
          const other = m.fromId === me ? m.toId : m.fromId;
          const cur = last.get(other);
          if (!cur || cur.createdAt < m.createdAt) last.set(other, m);
        });
      const following = db.follows.filter((f) => f[0] === me).map((f) => f[1]);
      following.forEach((id) => {
        if (!last.has(id)) last.set(id, { id: 'empty-' + id, fromId: id, toId: me || '', text: null, createdAt: '' });
      });
      return [...last.entries()].map(([id, m]) => ({ other: prof(id), last: m })).sort((a, b) => b.last.createdAt.localeCompare(a.last.createdAt));
    },
    async messages(otherId) {
      const me = meId();
      return db.messages
        .filter((m) => (m.fromId === me && m.toId === otherId) || (m.fromId === otherId && m.toId === me))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async sendMessage(otherId, body) {
      const me = requireMe();
      const m: Message = { id: uid(), fromId: me, toId: otherId, text: body.text ?? null, song: body.song ?? null, createdAt: new Date().toISOString() };
      db.messages.push(m);
      persist();
      msgListeners.forEach((l) => l(m));
      // Demo friends answer so chat feels alive.
      if (user(otherId)?.pw === '') {
        setTimeout(() => {
          const r: Message = { id: uid(), fromId: otherId, toId: me, text: REPLIES[Math.floor(Math.random() * REPLIES.length)], createdAt: new Date().toISOString() };
          db = load();
          db.messages.push(r);
          persist();
          msgListeners.forEach((l) => l(r));
        }, 1600);
      }
    },
    subscribeMessages(cb) {
      msgListeners.add(cb);
      return () => { msgListeners.delete(cb); };
    },
    async notifications(): Promise<Notif[]> {
      const me = meId();
      if (!me) return [];
      const mine = new Map(db.posts.filter((p) => p.authorId === me).map((p) => [p.id, p]));
      const out: Notif[] = [];
      db.likes.filter((l) => mine.has(l[1]) && l[0] !== me).forEach((l) => out.push({ id: 'l' + l.join(), kind: 'like', actor: prof(l[0]), text: 'hearted your drop of ' + mine.get(l[1])!.song.title, createdAt: mine.get(l[1])!.createdAt }));
      db.comments.filter((c) => mine.has(c.postId) && c.authorId !== me).forEach((c) => out.push({ id: c.id, kind: 'comment', actor: prof(c.authorId), text: 'commented: ' + c.text, createdAt: c.createdAt }));
      db.follows.filter((f) => f[1] === me).forEach((f) => out.push({ id: 'f' + f.join(), kind: 'follow', actor: prof(f[0]), text: 'started following you', createdAt: ago(5) }));
      db.messages.filter((m) => m.toId === me).slice(-5).forEach((m) => out.push({ id: m.id, kind: 'message', actor: prof(m.fromId), text: m.song ? 'sent you a song' : 'sent you a message', createdAt: m.createdAt }));
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
    },
  };
}
