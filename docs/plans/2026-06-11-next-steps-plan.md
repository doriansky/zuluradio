# ZuluRadio — Next Steps Implementation Plan
_2026-06-11_

## Where things stand

The 2026-03-30 redesign plan (Tasks 1–12) is **fully implemented**, and the project
has moved past it:

- Code split into `vinyl-stream.html` + `css/style.css` + `js/app.js` (was a "future
  consideration" in the original design doc).
- Nav menu overlay added — Schedule / Past Shows / Contact / About — currently
  placeholder content (`vinyl-stream.html:110-174`).
- Admin audio-source picker added for capturing system / built-in audio
  (`js/app.js:85-106`, `populateAudioSources`).

**Outstanding from the old plan:** Task 13 — Gun.js relay. `js/app.js:30` is still
`const gun = Gun();` (localStorage only). This is the critical blocker.

The phases below are ordered so the app becomes *usable for a real show* first, then
*safe to run in public*, then *polished*.

---

## Phase 1 — Make it actually broadcast (blockers for the first real show)

### Task 1.1 — Gun.js relay  ⚠️ HARD BLOCKER
Without a shared relay, listeners on other devices never see `live: true`, so the
START button never enables for them. Today everything only works same-browser.

- **Files:** `js/app.js:30`
- **Change:** `const gun = Gun();` → `const gun = Gun({ peers: ['https://<relay>/gun'] });`
- **Relay options** (pick one):
  - **A — Free PaaS (recommended to start):** deploy the `gun` server to Render /
    Railway / Fly.io free tier. Lowest effort, fine for early shows.
  - **B — Self-hosted VPS:** `npm i gun` then a tiny `Gun.serve` HTTP server on a
    cheap droplet. Most reliable, small ongoing cost.
  - **C — Existing public relay:** fragile, dies often — only for throwaway testing.
- **Verify:** open `?admin` on one machine, listener page on a phone — go live, the
  phone's START button should light up.

### Task 1.2 — Cross-platform system-audio capture
The audio-source picker (`populateAudioSources`) relies on `getUserMedia` + a
device with a monitor/loopback input. That exists on Linux/PulseAudio ("works in
ubuntu" per the WIP commit) but **not on Windows or macOS**, which have no loopback
audioinput device by default.

- **Files:** `js/app.js` (`goLive`, audio source UI), `vinyl-stream.html` admin panel
- **Approach:** add a `getDisplayMedia({ audio: true })` path so the broadcaster can
  share a tab/screen's audio (works on Chrome/Edge Windows + macOS). Offer the admin
  a toggle: **Microphone / Device input** (current path) vs **System / tab audio**
  (`getDisplayMedia`). Strip/ignore the video track, keep the audio track.
- **Caveat to document:** macOS system-wide audio still needs a virtual device
  (BlackHole/Loopback); tab audio via `getDisplayMedia` is the no-install path.
- **Verify:** broadcast a track playing in another tab on Windows; confirm a remote
  listener hears it and the VU meter moves.

### Task 1.3 — Stale / crashed-broadcaster state
If the broadcaster closes the tab without clicking Stop, Gun keeps `live: true`
forever. There's an 8s listener-side timeout (`startListening`) but the badge,
countdown, and chat stay in the "on air" state for everyone.

- **Files:** `js/app.js` (`goLive`, `subscribeToLiveState`)
- **Approach:** broadcaster writes a heartbeat timestamp to the state key every ~10s;
  listeners treat state as stale if the heartbeat is older than ~30s and fall back to
  `onAirOff()`. Also add `window.beforeunload` → `setLiveState(false,...)` as a
  best-effort clean shutdown.
- **Verify:** go live, hard-close the admin tab; within ~30s listeners return to the
  countdown view.

---

## Phase 2 — Safe to run in public

### Task 2.1 — Admin authentication
Anyone who appends `?admin` can broadcast and overwrite live state. Listed as a
future item in the original design doc; needed before the URL is shared publicly.

- **Files:** `js/app.js` (gate `IS_ADMIN` actions), `vinyl-stream.html`
- **Approach (client-only, pragmatic):** require a shared secret — prompt for a
  passphrase on the admin panel and refuse `goLive`/`setLiveState` without it. Note
  this is obfuscation, not real security (it's a static site); a truly tamper-proof
  control plane would need a server. Document the tradeoff.
- **Stretch:** sign live-state writes so listeners ignore unsigned `live:true`.

### Task 2.2 — Listener scaling (P2P bandwidth)
Each listener pulls the stream directly from the broadcaster (PeerJS mesh —
`peer.on('call')` answers every caller with the same stream). Broadcaster upload
scales linearly with audience; a handful of listeners on a home connection will
saturate upstream.

- **Decision needed:** how big is the expected audience?
  - **< ~10 listeners:** current mesh is fine — no work, just confirm.
  - **Tens–hundreds:** move to an SFU / media server (e.g. mediasoup, Janus, or a
    hosted service like LiveKit) and restream, or push to an Icecast/HLS endpoint and
    keep this page as the player. This is a significant architecture change.
- **Recommendation:** ship Phase 1 on the mesh, measure a real show, only invest in an
  SFU if audience demands it.

### Task 2.3 — Recording → hosted archive
`saveRecording` downloads a `.webm` to the broadcaster's disk only. The "Past Shows"
menu is a hand-edited placeholder list.

- **Files:** `vinyl-stream.html` (Past Shows section), `js/app.js`
- **Approach:** decide on hosting for recordings (S3/R2 bucket, Bandcamp, or a static
  `/archive/` folder committed to the repo). Then either manually link recordings in
  the Past Shows `<li>` items (low-tech, already structured for it) or generate the
  list from a small JSON manifest.

---

## Phase 3 — Content & polish

### Task 3.1 — Replace placeholder copy
- About bio (`vinyl-stream.html:165-170`), Contact links — real email, Instagram,
  Bandcamp (`vinyl-stream.html:155-163`), and real Past Shows entries.

### Task 3.2 — Listener resilience
- Auto-reconnect if a listener's WebRTC connection drops mid-show (currently a
  dropped call just stops playback). Retry `startListening` a few times on
  `call.on('close')` while `isLive`.

### Task 3.3 — Mobile / cross-browser QA
- Verify the responsive layout (`@media max-width: 768px`) on a real phone, confirm
  autoplay/audio-unlock works on iOS Safari (often needs a user gesture — the START
  tap should satisfy this, but test it).

### Task 3.4 — Chat housekeeping
- Gun chat history grows unbounded and replays on load. Consider capping rendered
  history (e.g. last N messages) and/or expiring old messages.

---

## Suggested order

1. **1.1 relay** → unblocks everything.
2. **1.2 system audio** → so a Windows/Mac host can actually play records.
3. **1.3 stale state** → avoids a stuck "ON AIR" after the first show.
4. Do a **real test show** on the mesh, measure.
5. **2.1 admin auth** before sharing the link publicly.
6. Then 2.2 / 2.3 / Phase 3 as the show grows.
