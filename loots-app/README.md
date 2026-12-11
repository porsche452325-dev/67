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

## Go live with Supabase (shared accounts)

The database setup lives in `supabase/migrations/`. Supabase can run it for you from GitHub:
- **From GitHub (recommended):** in your Supabase project open **Project Settings → Integrations → GitHub**, connect this repository, set **Supabase directory** to `loots-app/supabase`, **Production branch** to `main`, and turn on **Deploy to production**. Every change merged into `main` then updates the database.
- **By hand:** paste `supabase/migrations/20261211000000_loots_init.sql` into the SQL Editor and press Run. It's safe to run again.

Steps:

1. Create a free account at supabase.com and a **New project** (any name, e.g. `loots`; pick the region closest to your users).
2. Set up the database, from GitHub or by hand (see above). It creates the tables, security rules, live chat and photo storage.
3. **Authentication → Sign In / Providers → Email**: turn off **Confirm email**, so new users can log in straight away. (Supabase's free email sending only allows a few emails an hour.)
4. **Authentication → URL Configuration**: set **Site URL** to your site address, and add `https://YOUR-SITE/**` under **Redirect URLs**.
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key. Never use the `service_role` key in the app.
6. Put them in `config.js` (in the site's root folder after building, or `public/config.js` before):
   ```js
   window.LOOTS_CONFIG = { supabaseUrl: 'https://xxxx.supabase.co', supabaseAnonKey: 'eyJ…', spotifyClientId: '' };
   ```
   No rebuild is needed: re-upload the site with the edited `config.js`. (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` still work too.)

When it's live, the login page no longer says "Demo mode". Demo accounts made earlier stay on the device that made them and don't move to the shared database.

## Connect Spotify (optional)

1. Create an app at developer.spotify.com/dashboard.
2. Add the redirect URI `https://YOUR-SITE/callback` (and `http://localhost:5173/callback` for testing).
3. Put the Client ID in `VITE_SPOTIFY_CLIENT_ID`.

New Spotify apps run in Development Mode: only 5 named users can connect, and the app owner needs Spotify Premium. Wider access needs Spotify's approval. Song search and 30-second previews use Apple's iTunes Search API, so they work without Spotify.

## Host on Manus (or any static host)

LOOTS is a static site: after `npm run build`, everything is in `dist/`. `npm run zip` packs it as `loots-site.zip`.

**Option A: upload the ZIP.** Give Manus `loots-site.zip` and ask:

> Host this static website. Unzip it and serve the files as they are, with index.html as the home page. It's a single-page app: any address that isn't a file (like /explore or /u/lena) must serve index.html. Don't change or rebuild the files.

**Option B: from GitHub.** Give Manus this repository and ask:

> Deploy the web app in the loots-app folder. Run `npm install` and `npm run build`, then serve the `dist` folder as a static site. Any address that isn't a file must serve index.html. Set these environment variables before building: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_SPOTIFY_CLIENT_ID (leave them out to run in demo mode).

The build includes `404.html` and `_redirects`, so links like `/explore` still work on hosts that can't be told about single-page apps.

The ZIP runs in demo mode until you fill in `config.js` with your Supabase keys (see above). You can edit that one file and re-upload; nothing else needs rebuilding.

After hosting, add your new address in two places:
- Supabase: Authentication → URL Configuration → Site URL.
- Spotify developer app: redirect URI `https://YOUR-ADDRESS/callback`.

## Deploy on Netlify

`netlify.toml` is included: connect the repo on Netlify, set the base directory to `loots-app`, and add the same `VITE_…` variables under Site settings → Environment variables.

## Before a public launch

- Logging in by phone number needs an SMS provider in Supabase.
- Deleting an account needs a server function (Supabase Edge Function using the service key).
- Add rate limiting to the `email_for_login` function (username login).
- Replace the draft Terms and Privacy Policy with reviewed ones.
- Privacy and notification preferences are only saved on the device for now.
