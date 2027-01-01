# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the App

Serve via a local HTTP server (Supabase sign-in redirects and module loading need http, not `file://`):

```bash
python -m http.server 8080
# then open http://localhost:8080/vinyl-stream.html
```

Admin (broadcaster) panel: `http://localhost:8080/vinyl-stream.html?admin`

## Architecture

No build step, no package manager. Hosted on GitHub Pages (`index.html` redirects to `vinyl-stream.html`).

- `vinyl-stream.html` — HTML structure only
- `css/style.css` — all styles
- `js/config.js` — station and Supabase settings (public values only)
- `js/app.js` — all application logic
- `data/records.json` — the record collection shown in the Crate; `id` is permanent, so never renumber or reuse one
- `supabase/schema.sql` — database tables, row-level security, realtime
- `supabase/accounts.sql` — member profiles and protected chat names (run after `schema.sql`)
- `supabase/points.sql` — Zulu Points, song requests, member list for the admin (run after `accounts.sql`)
- `supabase/covers.sql` — Discogs pictures for the Crate (run after `points.sql`)
- `docs/setup-guide.md` — step-by-step server setup for the owner

**When you change `css/style.css`, `js/config.js` or `js/app.js`, raise the `?v=` number on all three links in `vinyl-stream.html`.** GitHub Pages lets browsers cache files, so without this a returning visitor can get new HTML with an old script.

### External Services

- **AzuraCast** (Icecast) on a VPS — the audio stream. The broadcaster streams with BUTT from Ubuntu; the site never captures audio itself.
- **Supabase** — chat, now-playing text, admin sign-in (email magic link). Free plan; `.github/workflows/supabase-keepalive.yml` pings it every 3 days so it doesn't pause.
- **supabase-js v2** and Google Fonts from CDNs.

### Key Design Decisions

**Live detection:** listeners poll AzuraCast's `/api/nowplaying/{station}` every `NOWPLAYING_POLL_MS`. `live.is_live` (a DJ connected) drives `onAirOn` / `onAirOff`, and `station.listen_url` is the stream URL. A crashed broadcaster drops off air automatically.

**Admin panel:** shown with the `?admin` URL parameter, but powers come from the database: only users in `public.admins` can update `show_state` or delete chat messages (RLS via `public.is_admin()`).

**Listener accounts:** optional Google sign-in through Supabase Auth. With `GOOGLE_CLIENT_ID` set, `prepareGoogleButton()` shows Google's own button (popup, so the music keeps playing and Google shows this site's address); `signInWithGoogle()` is the redirect fallback; guests can still listen and chat. `profiles` holds only the public display name, readable by its owner. The `chat_set_author` trigger sets `nick`, `user_id`, `created_at` and `is_member` on every message, so the browser can't fake them, and rejects guests using a member's name (`name_taken`).

**The Crate:** a menu tab rather than a page of its own, so the music keeps playing while people browse. `loadCrate()` fetches `data/records.json` when the page loads; raise `?v=` in `RECORDS_URL` when that file changes.

**Crate pictures:** `discogs` in `data/records.json` is the Discogs release number. Discogs' API terms forbid showing its images more than 6 hours after fetching and require a link to the release, so never commit its images. `refresh_covers()` (pg_cron, every minute) renews the image addresses in `covers` every 3 hours and picks up new records from the published `records.json` every hour; the token is in Supabase Vault. A record with `photo` (a file in `data/photos/`, named by record id, 300 px square) shows the owner's own picture instead of the Discogs one. Records without a picture get a drawn disc (`drawnRecord()`).

**Zulu Points:** the database owns every balance. `wallets` and `song_requests` are read-only for the browser; changes go through `earn_points()`, `request_song()` and `handle_request()` (admin). `earn_points()` pays at most once per 55 seconds per member, and only if `show_is_live()` hears from AzuraCast (via the `http` extension, cached 30 seconds) that a DJ is connected. It can't know whether someone really listens; the page only calls it while the audio plays. Requests store the record's `id`, and the page looks up the title in `data/records.json`.

**Chat safety:** messages are rendered with `textContent` only. Stickers render only if they match `EMOJI_STICKERS` or an `IMAGE_STICKERS` src.

**Show schedule:** Sundays 20:00 UTC (`SHOW_DAY = 0`, `SHOW_HOUR_UTC = 20`). Countdown is computed by `nextShowDate()`.

**Off-air screen:** `<body class="off-air">` (set in the HTML, toggled by `onAirOn()` / `onAirOff()`) switches the layout in CSS: next show, countdown and a few random records from the Crate off air; player and chat on air. Records shown there need the Discogs link too (`addDiscogsCredit()`).

**Text:** use `--soft` and `--muted` for secondary text, and nothing smaller than 0.75rem, so it stays readable on the dark background.

**Chat visibility:** Chat panel is hidden until `onAirOn()` fires, hidden again in `onAirOff()`.

### Data Flow

- **Audio:** turntable → BUTT → AzuraCast → `<audio id="remoteAudio">` (Web Audio analyser for the VU meter when the stream sends CORS headers)
- **Live state:** AzuraCast now-playing API, polled
- **Now playing text:** admin → `show_state` row (id 1) → listeners via Supabase realtime; falls back to the metadata BUTT sends
- **Chat:** any client → insert into `chat_messages` → all clients via Supabase realtime (INSERT and DELETE)

### All Constants Are Declared at the Top of js/app.js

`EMOJI_STICKERS`, `IMAGE_STICKERS`, `ADJECTIVES`, `NOUNS` must stay at the top of `js/app.js` — they are referenced by functions (`buildStickerPicker`, `initNickname`) that are called during `init` before the rest of the script body executes.

### Key Functions

| Function | What it does |
|---|---|
| `pollNowPlaying()` | Polls AzuraCast; calls `onAirOn` / `onAirOff`, sets `streamUrl` |
| `onAirOn()` / `onAirOff()` | Toggles all UI state (badge, countdown, chat, START button) |
| `startListening()` / `stopListening()` | Plays / stops the Icecast stream; `onAudioProblem` retries up to 5 times |
| `subscribeToShowState()` | Loads and follows the admin's now-playing text |
| `subscribeToChat()` / `appendMessage()` | Chat history + realtime, safe DOM rendering |
| `initAuth()` / `applySession()` | Supabase sign-in state, admin check |
| `loadCrate()` / `renderCrate()` | Record collection: load once, then search and filter |
| `shufflePicks()` / `renderPicks()` | The random records on the off-air screen |
| `loadCovers()` / `coverElement()` | The owner's photo, the Discogs picture, or a drawn record |
| `renderAccount()` / `saveDisplayName()` | Account panel, member display name |
| `startEarning()` / `loadPoints()` / `requestControls()` | Points per minute, balance, requesting a record |
| `loadRequests()` / `loadMembers()` | Own requests, admin request queue and member list |
| `startVuMeter()` / `stopVuMeter()` | 20-bar Web Audio frequency visualizer |
| `nextShowDate()` | Returns next Sunday 20:00 UTC as a `Date` object |
