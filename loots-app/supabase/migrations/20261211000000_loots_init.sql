-- LOOTS database setup for Supabase.
-- Runs automatically through the Supabase GitHub integration, or paste it into the SQL Editor and press Run.
-- Safe to run more than once.

create extension if not exists pgcrypto;

-- Profiles: one per signed-up user.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._]{3,24}$'),
  display_name text not null default '',
  bio text not null default '',
  color text not null default '#C8F45A',
  avatar_url text,
  now_playing jsonb,
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  song jsonb not null,
  caption text not null default '' check (char_length(caption) <= 500),
  image_url text,
  tag text,
  created_at timestamptz not null default now()
);

create table if not exists public.likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  text text check (char_length(text) <= 2000),
  song jsonb,
  created_at timestamptz not null default now(),
  check (text is not null or song is not null)
);

create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists comments_post_idx on public.comments (post_id, created_at);
create index if not exists messages_pair_idx on public.messages (from_id, to_id, created_at);
create index if not exists messages_to_idx on public.messages (to_id, created_at);

-- Row level security: who may read and write what.
alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.comments enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles readable by signed-in users" on public.profiles;
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
drop policy if exists "users edit own profile" on public.profiles;
create policy "users edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "users create own profile" on public.profiles;
create policy "users create own profile" on public.profiles for insert to authenticated with check (id = auth.uid());

drop policy if exists "follows readable" on public.follows;
create policy "follows readable" on public.follows for select to authenticated using (true);
drop policy if exists "follow as yourself" on public.follows;
create policy "follow as yourself" on public.follows for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists "unfollow as yourself" on public.follows;
create policy "unfollow as yourself" on public.follows for delete to authenticated using (follower_id = auth.uid());

-- Posts of private accounts are visible only to the author and their followers.
drop policy if exists "posts visible" on public.posts;
create policy "posts visible" on public.posts for select to authenticated using (
  author_id = auth.uid()
  or not (select p.is_private from public.profiles p where p.id = author_id)
  or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = author_id)
);
drop policy if exists "post as yourself" on public.posts;
create policy "post as yourself" on public.posts for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "delete own posts" on public.posts;
create policy "delete own posts" on public.posts for delete to authenticated using (author_id = auth.uid());

drop policy if exists "likes readable" on public.likes;
create policy "likes readable" on public.likes for select to authenticated using (true);
drop policy if exists "like as yourself" on public.likes;
create policy "like as yourself" on public.likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "unlike as yourself" on public.likes;
create policy "unlike as yourself" on public.likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "own saves" on public.saves;
create policy "own saves" on public.saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "comments readable" on public.comments;
create policy "comments readable" on public.comments for select to authenticated using (true);
drop policy if exists "comment as yourself" on public.comments;
create policy "comment as yourself" on public.comments for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "delete own comments" on public.comments;
create policy "delete own comments" on public.comments for delete to authenticated using (author_id = auth.uid());

drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());
drop policy if exists "send as yourself" on public.messages;
create policy "send as yourself" on public.messages for insert to authenticated with check (from_id = auth.uid());

-- Log in with a username: returns the account's email only when the password is right.
-- Note: add rate limiting (for example with an Edge Function) before a public launch.
create or replace function public.email_for_login(p_username text, p_password text)
returns text
language sql
security definer
set search_path = public, auth, extensions
as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where p.username = lower(p_username)
    and u.encrypted_password = crypt(p_password, u.encrypted_password)
  limit 1;
$$;
revoke all on function public.email_for_login(text, text) from public;
grant execute on function public.email_for_login(text, text) to anon, authenticated;

-- Live chat: send new messages to the app as they arrive.
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

-- Picture storage for photo posts.
insert into storage.buckets (id, name, public) values ('posts', 'posts', true)
on conflict (id) do nothing;
drop policy if exists "post images readable" on storage.objects;
create policy "post images readable" on storage.objects for select using (bucket_id = 'posts');
drop policy if exists "upload own post images" on storage.objects;
create policy "upload own post images" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Sign-up: lets the app check whether a username is free before the account exists.
create or replace function public.username_available(p_username text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select not exists (select 1 from public.profiles where username = lower(p_username));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
