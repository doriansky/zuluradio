# ZuluRadio setup guide

This guide gets ZuluRadio on the internet for a real show. No web development
experience needed: every step is clicking in a website or copy-pasting a
command. Plan on one evening for steps 1–4 and half an hour for 5–7.

What you end up with:

| Piece | Where | Cost |
|---|---|---|
| Website | GitHub Pages, `https://doriansky.github.io/zuluradio/` | Free |
| Audio server | AzuraCast on a small Hetzner VPS | About €4–6/month |
| Server address | DuckDNS, e.g. `zuluradio.duckdns.org` | Free |
| Chat and admin sign-in | Supabase | Free |
| Broadcasting | BUTT on your Ubuntu machine | Free |

How it fits together:

```
record player → audio interface → Ubuntu (BUTT) ──► AzuraCast (VPS) ──► listeners' browsers
                                                        ▲  "is live?"          │
                                     website (GitHub Pages) ◄──────────────────┘
                                     chat + now playing (Supabase)
```

Keep a text file open while you go and paste every address, username and
password you create into it. You'll need several of them later.

---

## 1. Rent the server (Hetzner)

1. Create an account at <https://www.hetzner.com/cloud> (needs a card or PayPal).
2. In the Cloud Console, create a project called `zuluradio`, then **Add Server**:
   - **Location:** the one closest to you (e.g. Falkenstein or Helsinki).
   - **Image:** Ubuntu 24.04.
   - **Type:** the smallest with **at least 2 GB RAM** (AzuraCast's minimum), e.g. CPX12. If a Cost-Optimized plan (CX23, CAX11) is available, it's cheaper.
   - **Networking:** keep both Public IPv4 and IPv6 ticked. IPv4 is needed because many listeners' networks don't support IPv6 yet.
   - **SSH key:** if you have one (`cat ~/.ssh/id_ed25519.pub` on your machine), paste it.
     If not, skip it and Hetzner emails you a root password.
   - **Name:** `zuluradio`.
3. Click **Create & Buy now**. Copy the server's **IPv4 address** into your notes.

## 2. Give the server a name (DuckDNS)

Browsers need a name (not a bare IP) to get an HTTPS certificate, and the
website only plays HTTPS streams.

1. Go to <https://www.duckdns.org> and sign in (GitHub or Google works).
2. Type a subdomain, e.g. `zuluradio`, and click **add domain**.
3. In the **current ip** box next to it, paste the server's IPv4 address and click **update ip**.
4. Your server is now `zuluradio.duckdns.org` (with your chosen name). Note it down.

## 3. Install AzuraCast

1. On your Ubuntu machine open a terminal and connect to the server:
   ```bash
   ssh root@zuluradio.duckdns.org
   ```
   Type `yes` the first time, then the password from Hetzner's email if you didn't use a key.
2. On a 2 GB server, first add 2 GB of swap (spare memory on disk) so the
   installer never runs out of RAM. Paste these lines one at a time:
   ```bash
   fallocate -l 2G /swapfile && chmod 600 /swapfile
   mkswap /swapfile && swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   ```
3. Then install AzuraCast:
   ```bash
   mkdir -p /var/azuracast && cd /var/azuracast
   curl -fsSL https://raw.githubusercontent.com/AzuraCast/AzuraCast/main/docker.sh > docker.sh
   chmod a+x docker.sh
   ./docker.sh install
   ```
   Accept the defaults it suggests (press Enter). It takes 5–15 minutes.
   Official instructions, if anything looks different: <https://docs.azuracast.com/en/getting-started/installation/docker>
4. Open `http://zuluradio.duckdns.org` in your browser and create the admin account.
5. Turn on HTTPS: **Administration → System Settings**, find the **LetsEncrypt**
   section, enter your DuckDNS name and your email, save. After a minute,
   `https://zuluradio.duckdns.org` should load with a padlock.
6. Let the website read the "is live?" info: in **Administration → System
   Settings → Security & Privacy**, set **API "Access-Control-Allow-Origin" header** to `*`. Save.

## 4. Create the station and connect BUTT

### In AzuraCast

1. **Add Station**. Name it `ZuluRadio`. Under **Profile**, note the **URL stub**
   (short name); it should be `zuluradio`. If it's different, you'll put it in
   `js/config.js` later.
2. In the station's **Profile → Edit Profile**:
   - **Streamers/DJs** tab: turn on **Allow Streamers / DJs**, and turn on
     **Record Live Broadcasts** (this is your show archive).
   - **AutoDJ** tab: keep **Liquidsoap** selected. BUTT connects through it, so
     turning the AutoDJ off would block live shows.
   - **Mount Points / Broadcasting**: keep the default MP3 at 128 or 192 kbps.
3. **Streamers/DJs → Add Streamer**: pick a username and a strong password
   (e.g. `dorian`). Save.
4. On the same page open **Connection Information** and note the server,
   port (usually `8005`) and mount point (usually `/`).

5. **Media → Music Files**: upload one MP3, tick it, and add it to the
   **default** playlist. Then use **Restart Broadcasting**. AzuraCast needs at
   least one song: without it, its status page stays on "Station Offline" and the
   website never goes ON AIR. The song repeats on the stream between shows, but
   website visitors don't hear it, because START only works during a live show.

### On your Ubuntu machine

1. Install BUTT (Broadcast Using This Tool):
   ```bash
   sudo apt install butt
   ```
   If it crashes on start ("Segmentation fault"), reset its settings with
   `mv ~/.buttrc ~/.buttrc.old`, or use the Snap version instead:
   `sudo snap install butt && sudo snap connect butt:audio-record`.
2. Plug the record player (through its phono preamp or a USB audio interface)
   into the computer.
3. Open BUTT → **Settings → Main → Server → ADD**:
   - **Type:** Icecast
   - **Address:** `zuluradio.duckdns.org`
   - **Port:** the port from Connection Information (e.g. `8005`)
   - **Mountpoint:** `/`
   - **User:** your streamer username
   - **Password:** your streamer password
     (if your BUTT version has no User field, type `username:password` here instead)
   - Save.
4. **Settings → Audio**: choose the audio interface the turntable is plugged into.
   Set codec **MP3** and bitrate **192k**.
   **No turntable connected yet?** You can stream whatever the laptop plays:
   `sudo apt install pavucontrol`, start streaming in BUTT, then in pavucontrol's
   **Recording** tab set BUTT's input to **Monitor of Built-in Audio**.
5. Play a record, watch BUTT's meters move, then press **▶ (Play)** in BUTT.
   In AzuraCast the station dashboard shows a live DJ connected.

## 5. Set up Supabase (chat, now playing, admin sign-in)

1. Create a free account at <https://supabase.com> and **New project**.
   Name `zuluradio`, pick the region closest to you, save the database password in your notes.
2. When it's ready, open **SQL Editor → New query**. Open
   [`supabase/schema.sql`](../supabase/schema.sql) from this repo, copy all of it,
   paste it in, and click **Run**. It should say "Success".
3. **Authentication → URL Configuration**:
   - **Site URL:** `https://doriansky.github.io/zuluradio/vinyl-stream.html`
   - **Redirect URLs → Add URL:** `https://doriansky.github.io/zuluradio/**`
     and `http://localhost:8080/**` (for testing on your machine).
4. Click **Connect** (top bar) or **Project Settings → API** and note:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **Publishable key** (starts `sb_publishable_`; older projects call it the **anon** key).
     This one is meant to be public. Never copy the **secret** / `service_role` key into the site.

## 6. Fill in the settings and publish the website

1. Edit [`js/config.js`](../js/config.js) (on GitHub you can click the pencil icon):
   ```js
   STATION_BASE_URL: 'https://zuluradio.duckdns.org',
   STATION_SHORTCODE: 'zuluradio',
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_KEY: 'sb_publishable_...',
   ```
   Commit the change to `master`.
2. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch `master`, folder `/ (root)`. Save. After a minute or two the site is at
   `https://doriansky.github.io/zuluradio/`.
3. **Actions** tab: if GitHub asks, enable workflows. The **Keep Supabase awake**
   workflow pings Supabase every 3 days, because Supabase pauses free projects
   after 7 days with no activity.

## 7. Make yourself admin

1. Open `https://doriansky.github.io/zuluradio/vinyl-stream.html?admin`.
2. Type your email, click **Send sign-in link**, and click the link in the email.
3. The admin panel now says your account isn't an admin yet and shows your **user id**.
   Copy it.
4. In Supabase **SQL Editor**, run (with your id):
   ```sql
   insert into public.admins (user_id) values ('paste-your-user-id-here');
   ```
5. Reload the `?admin` page. You now see **Update now playing**, and a ✕ next to
   chat messages to delete them.

## 8. Listener accounts (Google sign-in)

Do steps 1–3 before publishing the version of the site that has the Account menu.

1. **Database:** in Supabase **SQL Editor → New query**, paste all of
   [`supabase/accounts.sql`](../supabase/accounts.sql) and click **Run**.
2. **Google:** open <https://console.cloud.google.com/auth/overview>, create a
   project called `ZuluRadio`, and click **Get started**:
   - **App name:** `ZuluRadio`. **Support email:** yours. **Audience:** External.
   - In **Audience**, click **Publish app**. Otherwise only test users you list
     by hand can sign in.
   - In **Clients → Create client**, choose **Web application** and fill in:
     - **Authorized JavaScript origins:** `https://doriansky.github.io`
     - **Authorized redirect URIs:** the callback URL shown on Supabase's Google
       provider page (`https://<your-project>.supabase.co/auth/v1/callback`)
   - Click **Create** and keep the **Client ID** and **Client secret** open.
3. **Supabase:** in **Authentication → Sign In / Providers → Google**, turn it on,
   paste the Client ID and Client secret, and save. The secret belongs only here:
   never put it in the website's code or in a chat.
4. **Website:** put the Client ID (not the secret) in `GOOGLE_CLIENT_ID` in
   `js/config.js`. Google then shows the website's address instead of the
   Supabase one.
5. **Test:** on the website open **☰ → Account → Sign in with Google**, choose a
   name, and send a chat message. Members have a ◉ before their name.

To delete a member's account, remove them in Supabase under **Authentication →
Users**. Their profile goes too; their old chat messages stay under the same name.

## 9. Zulu Points and song requests

1. In Supabase **SQL Editor → New query**, paste all of
   [`supabase/points.sql`](../supabase/points.sql) and click **Run**. Do this
   before publishing the version of the site that shows points.
2. Members start with 50 points and earn 1 for each minute they listen to a live
   show. A request from the Crate costs 60. To change the numbers, see the top of
   `points.sql`.
3. On your admin page, **Song requests** lists what listeners asked for, oldest
   first. **Played** closes a request; **Decline** closes it and returns the
   points. **Members** shows who has registered.

Points only count while AzuraCast says the show is live. The website's address for
AzuraCast is written in `points.sql` too, so change it there if it ever moves.

## 10. Pictures in the Crate (Discogs)

Do this after the new version of the site is published.

1. On Discogs, open <https://www.discogs.com/settings/developers> and click
   **Generate new token**. Keep it private.
2. In Supabase **SQL Editor → New query**, run this line with your token in it:
   `select vault.create_secret('YOUR-TOKEN', 'discogs_token');`
   Then delete that query, so the token isn't left in the editor.
3. In another new query, paste all of [`supabase/covers.sql`](../supabase/covers.sql)
   and click **Run**. The result says how many pictures are ready. The rest load
   by themselves, about 20 a minute.

To see how it is going, run `select public.refresh_covers();`. Records without a
picture on Discogs show a drawn record, unless they have a photo of your own in
`data/photos/`.

## Doing a show

1. Start BUTT streaming (step 4.5). Within about 15 seconds the website shows
   **ON AIR**, the START button lights up and the chat opens.
2. Optionally open `?admin` and type the track and artist for each record.
3. When you're done, stop BUTT. Listeners go back to the countdown within 15 seconds.
4. The recording is in AzuraCast under the station's **Streamers/DJs** (Broadcasts).

## If something doesn't work

| Symptom | Check |
|---|---|
| Site never shows ON AIR | Is BUTT connected (AzuraCast dashboard shows a live DJ)? Is `STATION_BASE_URL` exactly `https://…` with no trailing slash? Is the CORS header from step 3.6 set? Browser console (F12) shows `now-playing check failed` if not. |
| BUTT is connected but the site stays off air | Open `https://zuluradio.duckdns.org/api/nowplaying/zuluradio`. If it says "Station Offline", AzuraCast has no song on record: do step 5 of "In AzuraCast" (upload one MP3 to the default playlist and restart broadcasting). |
| START does nothing / no sound | Open `https://zuluradio.duckdns.org/listen/zuluradio/radio.mp3` directly; if that's silent, the problem is BUTT or AzuraCast, not the site. |
| VU meter stays flat but sound plays | The stream isn't sending CORS headers; harmless. |
| Chat or sign-in says "not configured" | `SUPABASE_URL` / `SUPABASE_KEY` in `js/config.js` are empty or wrong. |
| Sign-in link opens the wrong page | Redirect URLs in step 5.3. |
| Supabase project "paused" | Restore it from the Supabase dashboard, then check the Actions tab that the keep-awake workflow is running. |
