# ZuluRadio Redesign — Design Document
_2026-03-30_

## Goal

Redesign `vinyl-stream.html` as a clean rewrite focused on the listener experience. Remove the broadcast/listen tab paradigm. Visitors connect to the live stream automatically — no session ID required. Admin (broadcaster) controls hidden behind `?admin` URL parameter.

---

## Architecture

**Stack:** Single HTML file, PeerJS v1.5.2 (WebRTC audio), Gun.js (chat + live state signaling).

### Live State Signaling via Gun.js

The key change that enables session-ID-free listening:

- Broadcaster goes live → publishes to `gun.get('zuluradio-state')`:
  ```json
  { "live": true, "sessionId": "<peerjs-id>", "title": "Track", "artist": "Artist" }
  ```
- Visitor page subscribes to `zuluradio-state` on load.
- When `live: true` arrives → START button activates.
- Visitor presses START → auto-connects to `sessionId` from Gun.js.
- Broadcaster stops → publishes `{ "live": false }` → all listeners disconnect.

---

## Visitor UI (default view)

### Off Air State
- Turntable in resting position: record static, tonearm parked.
- Countdown timer below record: "Next show in 2d 14h 32m" — auto-calculates to next Sunday 20:00 UTC.
- START button: greyed out, disabled, Technics-style.
- No chat panel.

### On Air State (triggered by Gun.js `live: true`)
- START button becomes enabled and lit.
- Visitor presses START:
  - Record begins spinning, tonearm drops onto record.
  - PeerJS connects to published `sessionId`.
  - Audio plays, VU meter activates.
  - Chat panel appears.
  - Countdown replaced by "ON AIR" badge.
- Volume slider visible during playback.

---

## Admin UI (`?admin` URL parameter)

Same turntable + chat UI, with an additional admin panel containing:
- Track title and artist input fields.
- "Go Live" button → requests mic, creates PeerJS peer, publishes state to Gun.js.
- "Stop" button → terminates broadcast, publishes `live: false` to Gun.js.
- Session recording controls (start/stop recording, status indicator).
- Host participates in chat via the same chat panel.

---

## Chat

- Available **only when `live: true`**.
- Powered by Gun.js (decentralized, no login).
- Auto-generated nicknames (adjective + noun pool).
- Supports text messages and emoji stickers.
- Messages include: nickname (amber), timestamp, content.

---

## Countdown Logic

- Target: next occurrence of Sunday 20:00 UTC.
- Recalculates every second.
- Format: `Xd Xh Xm Xs` — switches to "ON AIR" when live state detected.

---

## Visual Design

Retains the existing vinyl/retro aesthetic:
- Color palette: cream (`#f5f0e8`), amber (`#c8772a`), deep black (`#1a1510`).
- Fonts: Playfair Display (headings), IBM Plex Mono (controls).
- Animated spinning record + tonearm drop on play.
- Technics-style START button (round, tactile-looking).
- 20-bar VU meter (amber/red) active during playback.

---

## What's Removed

- Broadcast/Listen tab switcher.
- Session ID input field for listeners.
- Archive/recordings page (can be re-added later if needed).

---

## Future Considerations (out of scope now)

- Split into separate HTML/CSS/JS files for better maintainability.
- Password protection for the admin panel.
- Archive page for past recordings.
