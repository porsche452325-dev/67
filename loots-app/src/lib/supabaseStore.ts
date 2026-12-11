import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Comment, Message, Notif, Post, Profile, ProfileWithFollow, Store, Thread } from './types';
import { cleanUsername, colorFor, tasteMatch, USERNAME_RE } from './util';

type ProfileRow = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  color: string;
  avatar_url: string | null;
  now_playing: Profile['nowPlaying'];
  is_private: boolean;
};

const toProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name || r.username,
  bio: r.bio,
  color: r.color,
  avatarUrl: r.avatar_url,
  nowPlaying: r.now_playing,
  isPrivate: r.is_private,
});

const toMessage = (r: { id: string; from_id: string; to_id: string; text: string | null; song: Message['song']; created_at: string }): Message => ({
  id: r.id,
  fromId: r.from_id,
  toId: r.to_id,
  text: r.text,
  song: r.song,
  createdAt: r.created_at,
});

function fail(e: { message: string } | null) {
  if (e) throw new Error(e.message);
}

export function createSupabaseStore(url: string, key: string): Store {
  const sb: SupabaseClient = createClient(url, key);
  let current: Profile | null = null;

  async function uidOrThrow() {
    const { data } = await sb.auth.getUser();
    if (!data.user) throw new Error('Please log in first.');
    return data.user.id;
  }

  async function loadProfile(id: string): Promise<Profile | null> {
    const { data } = await sb.from('profiles').select('*').eq('id', id).maybeSingle();
    return data ? toProfile(data as ProfileRow) : null;
  }

  // Creates the profile row on first login (also covers Google/Apple sign-ups).
  async function ensureProfile(user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) {
    const existing = await loadProfile(user.id);
    if (existing) return existing;
    let base = cleanUsername(String(user.user_metadata?.username || user.email?.split('@')[0] || 'listener')).replace(/[^a-z0-9._]/g, '');
    if (base.length < 3) base = base + 'fan';
    let name = base.slice(0, 20);
    for (let i = 0; i < 5; i++) {
      const { error } = await sb.from('profiles').insert({ id: user.id, username: name, display_name: name, color: colorFor(name) });
      if (!error) break;
      name = base.slice(0, 18) + Math.floor(Math.random() * 999);
    }
    return loadProfile(user.id);
  }

  async function hydratePosts(rows: { id: string; author_id: string; song: Post['song']; caption: string; image_url: string | null; tag: string | null; created_at: string; author: ProfileRow; likes: { count: number }[]; comments: { count: number }[] }[]): Promise<Post[]> {
    const me = (await sb.auth.getUser()).data.user?.id;
    const ids = rows.map((r) => r.id);
    let liked = new Set<string>();
    let saved = new Set<string>();
    if (me && ids.length) {
      const [l, s] = await Promise.all([
        sb.from('likes').select('post_id').eq('user_id', me).in('post_id', ids),
        sb.from('saves').select('post_id').eq('user_id', me).in('post_id', ids),
      ]);
      liked = new Set((l.data || []).map((x) => x.post_id));
      saved = new Set((s.data || []).map((x) => x.post_id));
    }
    return rows.map((r) => ({
      id: r.id,
      author: toProfile(r.author),
      song: r.song,
      caption: r.caption,
      imageUrl: r.image_url,
      tag: r.tag,
      createdAt: r.created_at,
      likeCount: r.likes[0]?.count ?? 0,
      commentCount: r.comments[0]?.count ?? 0,
      likedByMe: liked.has(r.id),
      savedByMe: saved.has(r.id),
    }));
  }

  const POST_SELECT = '*, author:profiles!posts_author_id_fkey(*), likes(count), comments(count)';

  return {
    mode: 'live',
    async me() {
      const { data } = await sb.auth.getUser();
      current = data.user ? await ensureProfile(data.user) : null;
      return current;
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => {
        setTimeout(async () => {
          current = session?.user ? await ensureProfile(session.user) : null;
          cb(current);
        }, 0);
      });
      return () => data.subscription.unsubscribe();
    },
    async signIn(identifier, password) {
      const id = identifier.trim();
      let email = id;
      if (!id.includes('@') || id.startsWith('@')) {
        if (/^\+?[\d\s()-]{6,}$/.test(id)) throw new Error('Phone login needs SMS set up in Supabase. Use your email or username for now.');
        const { data, error } = await sb.rpc('email_for_login', { p_username: cleanUsername(id), p_password: password });
        if (error || !data) throw new Error('That login or password doesn’t match an account.');
        email = data as string;
      }
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error('That login or password doesn’t match an account.');
    },
    async signUp(identifier, password, username) {
      const name = cleanUsername(username);
      if (!USERNAME_RE.test(name)) throw new Error('Usernames use 3–24 letters, numbers, dots or underscores.');
      const { data: free, error: checkError } = await sb.rpc('username_available', { p_username: name });
      if (!checkError && free === false) throw new Error('That username is taken. Try another one.');
      const email = identifier.trim().toLowerCase();
      if (!email.includes('@')) throw new Error('Sign up with an email address. Phone sign-up needs SMS set up first.');
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username: name } } });
      fail(error);
      if (!data.session) throw new Error('Check your email to confirm your account, then log in.');
    },
    async signInWithProvider(provider) {
      const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });
      fail(error);
    },
    async resetPassword(identifier) {
      const id = identifier.trim();
      if (id.includes('@')) await sb.auth.resetPasswordForEmail(id, { redirectTo: window.location.origin + '/settings' });
      return 'If an account matches, we’ll send a reset link to its email.';
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async deleteAccount() {
      throw new Error('Account deletion needs a small server function in Supabase. Until then, ask support to delete it.');
    },
    async updateProfile(patch) {
      const me = await uidOrThrow();
      const row: Record<string, unknown> = {};
      if (patch.displayName !== undefined) row.display_name = patch.displayName;
      if (patch.bio !== undefined) row.bio = patch.bio;
      if (patch.color !== undefined) row.color = patch.color;
      if (patch.isPrivate !== undefined) row.is_private = patch.isPrivate;
      const { error } = await sb.from('profiles').update(row).eq('id', me);
      fail(error);
    },
    async setNowPlaying(song) {
      const me = await uidOrThrow();
      await sb.from('profiles').update({ now_playing: song }).eq('id', me);
    },
    async profileByUsername(username) {
      const { data } = await sb.from('profiles').select('*').eq('username', cleanUsername(username)).maybeSingle();
      return data ? toProfile(data as ProfileRow) : null;
    },
    async counts(userId) {
      const [p, f1, f2] = await Promise.all([
        sb.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', userId),
        sb.from('follows').select('follower_id', { count: 'exact', head: true }).eq('followee_id', userId),
        sb.from('follows').select('followee_id', { count: 'exact', head: true }).eq('follower_id', userId),
      ]);
      return { posts: p.count ?? 0, followers: f1.count ?? 0, following: f2.count ?? 0 };
    },
    async searchProfiles(q): Promise<ProfileWithFollow[]> {
      const me = await uidOrThrow();
      const t = q.trim().replace(/^@/, '').replace(/[%_,()]/g, '');
      let query = sb.from('profiles').select('*').neq('id', me).limit(20);
      if (t) query = query.or(`username.ilike.%${t}%,display_name.ilike.%${t}%,bio.ilike.%${t}%`);
      const { data } = await query;
      const { data: f } = await sb.from('follows').select('followee_id').eq('follower_id', me);
      const following = new Set((f || []).map((x) => x.followee_id));
      return (data || []).map((r) => ({ ...toProfile(r as ProfileRow), following: following.has(r.id), match: tasteMatch(me, r.id) }));
    },
    async follow(userId, on) {
      const me = await uidOrThrow();
      const { error } = on
        ? await sb.from('follows').upsert({ follower_id: me, followee_id: userId })
        : await sb.from('follows').delete().eq('follower_id', me).eq('followee_id', userId);
      fail(error);
    },
    async isFollowing(userId) {
      const me = await uidOrThrow();
      const { data } = await sb.from('follows').select('followee_id').eq('follower_id', me).eq('followee_id', userId).maybeSingle();
      return !!data;
    },
    async feed() {
      const { data, error } = await sb.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(50);
      fail(error);
      return hydratePosts((data || []) as never);
    },
    async postsBy(userId) {
      const { data, error } = await sb.from('posts').select(POST_SELECT).eq('author_id', userId).order('created_at', { ascending: false }).limit(60);
      fail(error);
      return hydratePosts((data || []) as never);
    },
    async friendsNowPlaying() {
      const me = await uidOrThrow();
      const { data: f } = await sb.from('follows').select('followee_id').eq('follower_id', me);
      const ids = (f || []).map((x) => x.followee_id);
      if (!ids.length) return [];
      const { data } = await sb.from('profiles').select('*').in('id', ids).not('now_playing', 'is', null);
      return (data || []).map((r) => toProfile(r as ProfileRow));
    },
    async createPost({ song, caption, image, tag }) {
      const me = await uidOrThrow();
      let image_url: string | null = null;
      if (image) {
        const path = `${me}/${Date.now()}.jpg`;
        const up = await sb.storage.from('posts').upload(path, image, { contentType: 'image/jpeg' });
        fail(up.error);
        image_url = sb.storage.from('posts').getPublicUrl(path).data.publicUrl;
      }
      const { error } = await sb.from('posts').insert({ author_id: me, song, caption, image_url, tag: tag ?? null });
      fail(error);
    },
    async like(postId, on) {
      const me = await uidOrThrow();
      const { error } = on ? await sb.from('likes').upsert({ user_id: me, post_id: postId }) : await sb.from('likes').delete().eq('user_id', me).eq('post_id', postId);
      fail(error);
    },
    async save(postId, on) {
      const me = await uidOrThrow();
      const { error } = on ? await sb.from('saves').upsert({ user_id: me, post_id: postId }) : await sb.from('saves').delete().eq('user_id', me).eq('post_id', postId);
      fail(error);
    },
    async comments(postId): Promise<Comment[]> {
      const { data, error } = await sb.from('comments').select('*, author:profiles(*)').eq('post_id', postId).order('created_at');
      fail(error);
      return (data || []).map((c) => ({ id: c.id, postId, author: toProfile(c.author), text: c.text, createdAt: c.created_at }));
    },
    async addComment(postId, text) {
      const me = await uidOrThrow();
      const { error } = await sb.from('comments').insert({ post_id: postId, author_id: me, text: text.trim() });
      fail(error);
    },
    async threads(): Promise<Thread[]> {
      const me = await uidOrThrow();
      const { data, error } = await sb.from('messages').select('*').or(`from_id.eq.${me},to_id.eq.${me}`).order('created_at', { ascending: false }).limit(300);
      fail(error);
      const last = new Map<string, Message>();
      (data || []).forEach((r) => {
        const m = toMessage(r);
        const other = m.fromId === me ? m.toId : m.fromId;
        if (!last.has(other)) last.set(other, m);
      });
      const { data: f } = await sb.from('follows').select('followee_id').eq('follower_id', me);
      (f || []).forEach((x) => {
        if (!last.has(x.followee_id)) last.set(x.followee_id, { id: 'empty-' + x.followee_id, fromId: x.followee_id, toId: me, text: null, createdAt: '' });
      });
      const ids = [...last.keys()];
      if (!ids.length) return [];
      const { data: profs } = await sb.from('profiles').select('*').in('id', ids);
      const byId = new Map((profs || []).map((p) => [p.id, toProfile(p as ProfileRow)]));
      return ids.filter((id) => byId.has(id)).map((id) => ({ other: byId.get(id)!, last: last.get(id)! }));
    },
    async messages(otherId) {
      const me = await uidOrThrow();
      const { data, error } = await sb
        .from('messages')
        .select('*')
        .or(`and(from_id.eq.${me},to_id.eq.${otherId}),and(from_id.eq.${otherId},to_id.eq.${me})`)
        .order('created_at')
        .limit(500);
      fail(error);
      return (data || []).map(toMessage);
    },
    async sendMessage(otherId, body) {
      const me = await uidOrThrow();
      const { error } = await sb.from('messages').insert({ from_id: me, to_id: otherId, text: body.text ?? null, song: body.song ?? null });
      fail(error);
    },
    subscribeMessages(cb) {
      const ch = sb
        .channel('messages-' + Math.random().toString(36).slice(2))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => cb(toMessage(payload.new as never)))
        .subscribe();
      return () => {
        sb.removeChannel(ch);
      };
    },
    async notifications(): Promise<Notif[]> {
      const me = await uidOrThrow();
      const { data: myPosts } = await sb.from('posts').select('id, song').eq('author_id', me).limit(100);
      const postIds = (myPosts || []).map((p) => p.id);
      const songOf = new Map((myPosts || []).map((p) => [p.id, p.song?.title as string]));
      const [likes, comments, follows, msgs] = await Promise.all([
        postIds.length ? sb.from('likes').select('*, actor:profiles(*)').in('post_id', postIds).neq('user_id', me).order('created_at', { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
        postIds.length ? sb.from('comments').select('*, actor:profiles(*)').in('post_id', postIds).neq('author_id', me).order('created_at', { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
        sb.from('follows').select('*, actor:profiles!follows_follower_id_fkey(*)').eq('followee_id', me).order('created_at', { ascending: false }).limit(20),
        sb.from('messages').select('*, actor:profiles!messages_from_id_fkey(*)').eq('to_id', me).order('created_at', { ascending: false }).limit(10),
      ]);
      const out: Notif[] = [];
      (likes.data || []).forEach((l: any) => out.push({ id: 'l' + l.user_id + l.post_id, kind: 'like', actor: toProfile(l.actor), text: 'hearted your drop of ' + (songOf.get(l.post_id) || 'a song'), createdAt: l.created_at }));
      (comments.data || []).forEach((c: any) => out.push({ id: c.id, kind: 'comment', actor: toProfile(c.actor), text: 'commented: ' + c.text, createdAt: c.created_at }));
      (follows.data || []).forEach((f: any) => out.push({ id: 'f' + f.follower_id, kind: 'follow', actor: toProfile(f.actor), text: 'started following you', createdAt: f.created_at }));
      (msgs.data || []).forEach((m: any) => out.push({ id: m.id, kind: 'message', actor: toProfile(m.actor), text: m.song ? 'sent you a song' : 'sent you a message', createdAt: m.created_at }));
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 25);
    },
  };
}
