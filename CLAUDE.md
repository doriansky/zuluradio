# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the App

Serve via a local HTTP server — `getUserMedia` (microphone) requires a secure context and does not work on `file://` URLs:

```bash
python -m http.server 8080
# then open http://localhost:8080/vinyl-stream.html
```

Admin (broadcaster) panel: `http://localhost:8080/vinyl-stream.html?admin`

## Architecture

The entire app is a single file: `vinyl-stream.html`. No build step, no package manager. Structure: `<style>` block → HTML body → `<script>` block at the bottom.

### External Dependencies (CDN)

- **PeerJS v1.5.2** — WebRTC P2P audio streaming; uses `0.peerjs.com:443` as signaling server
- **Gun.js** — Decentralized realtime DB; initialized with `Gun()` (no relay — uses localStorage). For multi-device use a relay will need to be configured.
- **Google Fonts** — Playfair Display, IBM Plex Mono

### Key Design Decisions

**Listener auto-connect (no session ID):** Gun.js key `zuluradio-state` carries `{ live, sessionId, title, artist }`. The broadcaster writes to it on go-live; all listener tabs subscribe and auto-connect to the published `sessionId` via PeerJS. No session ID entry required from the visitor.

**Admin panel:** Hidden behind `?admin` URL parameter (`IS_ADMIN` flag). The same page serves both roles.

**Show schedule:** Sundays 20:00 UTC (`SHOW_DAY = 0`, `SHOW_HOUR_UTC = 20`). Countdown is computed by `nextShowDate()`.

**Chat visibility:** Chat panel is hidden (`display:none`) until `onAirOn()` fires. It hides again in `onAirOff()`.

### Data Flow

- **Audio:** Broadcaster mic → `getUserMedia` → PeerJS peer (random ID prefixed `zulu-`) → WebRTC → listeners
- **Live state:** Broadcaster → `gun.get('zuluradio-state').put(...)` → all listener tabs subscribe via `.on()`
- **Chat:** Any client → `gun.get('zuluradio-chat').get(id).put(msg)` → all clients via `.map().on()`

### All Constants Are Declared at the Top of the Script

`EMOJI_STICKERS`, `IMAGE_STICKERS`, `ADJECTIVES`, `NOUNS` must stay at the top of the `<script>` block — they are referenced by functions (`buildStickerPicker`, `initNickname`) that are called during `init` before the rest of the script body executes.

### Key Functions

| Function | What it does |
|---|---|
| `subscribeToLiveState()` | Watches Gun.js state key; calls `onAirOn` / `onAirOff` |
| `onAirOn()` / `onAirOff()` | Toggles all UI state (badge, countdown, chat, START button) |
| `startListening()` | Creates listener PeerJS peer, connects to `currentSessionId`, plays audio |
| `goLive()` | Requests mic, creates broadcaster PeerJS peer, publishes state to Gun.js |
| `startVuMeter(stream)` / `stopVuMeter()` | 20-bar Web Audio frequency visualizer |
| `nextShowDate()` | Returns next Sunday 20:00 UTC as a `Date` object |
