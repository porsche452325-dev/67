# LOOTS

A social music app. Share what you're listening to, drop songs with Strava-style stats stickers, follow friends, comment and chat.

It's a web app you can install on a phone (PWA). It runs in two modes:

- **Demo mode** (default). No setup needed. Everything is saved in your browser, and there are sample people to follow and chat with.
- **Live mode**. Real accounts, shared between everyone, using [Supabase](https://supabase.com). It turns on as soon as you add the Supabase keys.

## Run it

```bash
cd loots-app
npm install
npm run dev        # open http://localhost:5173
```

`npm run build` makes a production build in `dist/`. `npm run typecheck` checks the code.

## Go live with Supabase

1. Create a free project at supabase.com.
2. In **SQL Editor**, paste and run `supabase/schema.sql`. This creates the tables, security rules, realtime chat and the `posts` photo bucket.
3. In **Project Settings → API**, copy the project URL and the `anon` public key.
4. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Optional: to turn on "Continue with Google / Apple", go to **Authentication → Providers** and add your site URL under **URL Configuration**.

## Connect Spotify (optional)

1. Create an app at developer.spotify.com/dashboard.
2. Add the redirect URI `https://YOUR-SITE/callback` (and `http://localhost:5173/callback` for testing).
3. Put the Client ID in `VITE_SPOTIFY_CLIENT_ID`.

New Spotify apps run in Development Mode: only 5 named users can connect, and the app owner needs Spotify Premium. Wider access needs Spotify's approval. Song search and 30-second previews use Apple's iTunes Search API, so they work without Spotify.

## Deploy

`netlify.toml` is included: connect the repo on Netlify, set the base directory to `loots-app`, and add the same `VITE_…` variables under Site settings → Environment variables.

## Before a public launch

- Logging in by phone number needs an SMS provider in Supabase.
- Deleting an account needs a server function (Supabase Edge Function using the service key).
- Add rate limiting to the `email_for_login` function (username login).
- Replace the draft Terms and Privacy Policy with reviewed ones.
- Privacy and notification preferences are only saved on the device for now.
