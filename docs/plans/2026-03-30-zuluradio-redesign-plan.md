# ZuluRadio Redesign Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rewrite `vinyl-stream.html` as a clean listener-focused single-page app — no session ID input, auto-connect via Gun.js signaling, Technics-style START button, countdown timer, admin panel behind `?admin`.

**Architecture:** Gun.js publishes broadcaster's live state (sessionId + live flag) so listeners auto-connect. Visitor page subscribes on load and enables START only when `live: true`. Admin panel (broadcaster controls) hidden behind `?admin` URL param.

**Tech Stack:** Vanilla JS, PeerJS v1.5.2 (CDN), Gun.js (CDN), Google Fonts (Playfair Display + IBM Plex Mono).

---

## Task 1: HTML Skeleton

**Files:**
- Modify: `vinyl-stream.html` (full rewrite)

**Step 1: Replace the entire file with the new HTML skeleton**

The new HTML structure has no tabs, no session ID input. Two-column layout (stage left, chat right). Chat panel hidden by default. Admin panel hidden by default.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ZuluRadio</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=IBM+Plex+Mono:wght@300;400;500&display=swap" rel="stylesheet">
<script src="https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.2/peerjs.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gun/gun.js"></script>
<style>/* Task 2 */</style>
</head>
<body>

<!-- HEADER -->
<header>
  <div class="logo-block">
    <div class="logo">Zulu<span>Radio</span></div>
    <div class="tagline">Sunday Vinyl Sessions</div>
  </div>
  <div class="live-badge" id="liveBadge">
    <div class="live-dot"></div>
    ON AIR
  </div>
</header>

<!-- MAIN -->
<div class="main">

  <!-- STAGE (left) -->
  <div class="stage">

    <!-- Turntable -->
    <div class="record-container">
      <div class="record" id="record"></div>
      <div class="record-hole"></div>
      <div class="tonearm" id="tonearm"></div>
    </div>

    <!-- VU Meter -->
    <div class="vu-meter" id="vuMeter"></div>

    <!-- Track info -->
    <div class="track-info" id="trackInfo">
      <div class="now-playing" id="nowPlayingLabel" style="display:none">Now Playing</div>
      <div class="track-title" id="trackTitle">ZuluRadio</div>
      <div class="track-artist" id="trackArtist">Sunday Sessions</div>
    </div>

    <!-- Countdown -->
    <div class="countdown" id="countdown">
      <div class="countdown-label">Next show in</div>
      <div class="countdown-timer" id="countdownTimer">--d --h --m --s</div>
    </div>

    <!-- START button (Technics-style) -->
    <button class="start-btn" id="startBtn" disabled>
      <span class="start-btn-label">START</span>
    </button>

    <!-- Volume (hidden until playing) -->
    <div class="volume-row" id="volumeRow" style="display:none">
      <span class="volume-label">VOL</span>
      <input type="range" min="0" max="1" step="0.01" value="0.8" id="volumeSlider">
    </div>

    <!-- Status message -->
    <div class="status-msg" id="statusMsg"></div>

    <!-- ADMIN PANEL (hidden unless ?admin) -->
    <div class="admin-panel" id="adminPanel" style="display:none">
      <div class="admin-title">Broadcast Controls</div>
      <div class="admin-fields">
        <input type="text" id="adminTitle" placeholder="Track title" class="admin-input">
        <input type="text" id="adminArtist" placeholder="Artist" class="admin-input">
      </div>
      <div class="admin-buttons">
        <button class="btn-golive" id="goLiveBtn">Go Live</button>
        <button class="btn-stop" id="stopBtn" style="display:none">Stop</button>
      </div>
      <div class="admin-rec">
        <button class="btn-rec" id="recStartBtn" style="display:none">⏺ Record</button>
        <button class="btn-rec-stop" id="recStopBtn" style="display:none">⏹ Stop Rec</button>
        <span class="rec-status" id="recStatus"></span>
      </div>
    </div>

  </div><!-- /stage -->

  <!-- CHAT (right, hidden until on air) -->
  <div class="chat-panel" id="chatPanel" style="display:none">
    <div class="chat-header">
      <div class="chat-title">The Listening Room</div>
      <div class="chat-subtitle">Live chat — no login required</div>
    </div>
    <div class="chat-messages" id="chatMessages"></div>
    <div class="sticker-picker" id="stickerPicker" style="display:none">
      <!-- populated by JS -->
    </div>
    <div class="chat-input-area">
      <input type="text" id="chatNick" class="nick-input" maxlength="20" placeholder="Nickname">
      <div class="chat-row">
        <textarea id="chatMsg" class="msg-input" placeholder="Say something…" rows="1"></textarea>
        <button class="btn-sticker" id="stickerToggle" title="Stickers">🎵</button>
        <button class="btn-send" id="sendBtn" title="Send">➤</button>
      </div>
    </div>
  </div><!-- /chat -->

</div><!-- /main -->

<audio id="remoteAudio" autoplay></audio>
<script>/* Task 3+ */</script>
</body>
</html>
```

**Step 2: Open in browser and verify structure renders (no JS yet)**

Expected: Header with logo, turntable area, disabled START button, no chat visible.

**Step 3: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: new HTML skeleton — listener-focused layout"
```

---

## Task 2: CSS — Core Layout & Turntable

**Files:**
- Modify: `vinyl-stream.html` (replace `/* Task 2 */` placeholder in `<style>`)

**Step 1: Write the CSS**

Replace `/* Task 2 */` with the full stylesheet below:

```css
:root {
  --cream: #f5f0e8;
  --warm-white: #faf7f2;
  --black: #1a1510;
  --deep-brown: #2c2018;
  --amber: #c8772a;
  --amber-light: #e8943a;
  --amber-dim: #8a4f1a;
  --groove: #4a3728;
  --vinyl: #0d0b09;
  --red: #c0392b;
  --green: #27ae60;
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: 'IBM Plex Mono', monospace;
  background: var(--black);
  color: var(--cream);
  min-height: 100vh;
  overflow-x: hidden;
}

body::before {
  content: '';
  position: fixed;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
  pointer-events: none;
  z-index: 999;
  opacity: 0.4;
}

/* HEADER */
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 36px;
  border-bottom: 1px solid #2a2018;
  background: linear-gradient(180deg, #0f0c09 0%, transparent 100%);
  position: sticky;
  top: 0;
  z-index: 100;
  backdrop-filter: blur(8px);
}

.logo {
  font-family: 'Playfair Display', serif;
  font-size: 1.7rem;
  letter-spacing: 0.12em;
  color: var(--amber);
  text-shadow: 0 0 30px rgba(200,119,42,0.4);
}
.logo span { color: var(--cream); font-style: italic; }

.tagline {
  font-size: 0.62rem;
  letter-spacing: 0.25em;
  color: #7a6a55;
  text-transform: uppercase;
  margin-top: 3px;
}

.live-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.65rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--red);
  opacity: 0;
  transition: opacity 0.4s;
}
.live-badge.visible { opacity: 1; }

.live-dot {
  width: 7px; height: 7px;
  border-radius: 50%;
  background: var(--red);
  animation: pulse 1.4s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.7); }
}

/* MAIN LAYOUT */
.main {
  display: grid;
  grid-template-columns: 1fr 360px;
  min-height: calc(100vh - 65px);
}

/* STAGE */
.stage {
  padding: 40px 48px;
  border-right: 1px solid #2a2018;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 28px;
}

/* VINYL RECORD */
.record-container {
  position: relative;
  width: 300px;
  height: 300px;
}

.record {
  width: 300px; height: 300px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 50%,
    #1a1510 0%, #0f0c09 15%, #1a1510 16%, #0a0806 17%,
    #1c1812 30%, #0d0b09 31%, #1a1610 45%, #0c0a07 46%,
    #1a1510 55%, #0a0806 56%, #1c1812 70%, #0d0b09 71%,
    #1a1610 85%, #0c0a07 86%, #1a1510 100%
  );
  box-shadow: 0 0 0 2px #2a2018, 0 4px 40px rgba(0,0,0,0.8), inset 0 0 60px rgba(200,119,42,0.03);
}

.record.spinning { animation: spin 2.2s linear infinite; }

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.record::after {
  content: '';
  position: absolute;
  top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  width: 90px; height: 90px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--amber-dim) 0%, #5c3a1a 60%, #3a2410 100%);
  border: 2px solid #7a5020;
}

.record-hole {
  position: absolute;
  top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  width: 12px; height: 12px;
  border-radius: 50%;
  background: var(--black);
  border: 1px solid #3a2a18;
  z-index: 2;
  pointer-events: none;
}

/* TONEARM */
.tonearm {
  position: absolute;
  top: 20px; right: -10px;
  width: 120px; height: 8px;
  background: linear-gradient(90deg, #8a7060, #c0a080, #8a7060);
  border-radius: 4px;
  transform-origin: right center;
  transform: rotate(-28deg);
  transition: transform 1.2s cubic-bezier(0.4,0,0.2,1);
  box-shadow: 0 2px 8px rgba(0,0,0,0.6);
}
.tonearm.playing { transform: rotate(-18deg); }
.tonearm::after {
  content: '';
  position: absolute;
  left: -6px; top: -3px;
  width: 10px; height: 14px;
  background: #6a5040;
  border-radius: 2px 2px 4px 4px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.5);
}

/* VU METER */
.vu-meter {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 48px;
  padding: 0 8px;
}
.vu-bar {
  width: 6px;
  background: var(--groove);
  border-radius: 2px 2px 0 0;
  transition: height 0.08s ease-out, background 0.1s;
  min-height: 4px;
}
.vu-bar.active { background: var(--amber); }
.vu-bar.hot { background: var(--red); }

/* TRACK INFO */
.track-info { text-align: center; }
.now-playing {
  font-size: 0.6rem;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--amber);
  margin-bottom: 6px;
}
.track-title {
  font-family: 'Playfair Display', serif;
  font-size: 1.4rem;
  color: var(--cream);
  font-style: italic;
  margin-bottom: 4px;
}
.track-artist {
  font-size: 0.75rem;
  color: #7a6a55;
  letter-spacing: 0.15em;
}

/* COUNTDOWN */
.countdown { text-align: center; }
.countdown-label {
  font-size: 0.6rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: #7a6a55;
  margin-bottom: 6px;
}
.countdown-timer {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 1.1rem;
  color: var(--amber);
  letter-spacing: 0.1em;
}
.countdown.hidden { display: none !important; }

/* TECHNICS START BUTTON */
.start-btn {
  width: 90px; height: 90px;
  border-radius: 50%;
  border: 3px solid #3a3028;
  background: radial-gradient(circle at 40% 35%, #2e2820, #1a1510);
  box-shadow:
    0 6px 16px rgba(0,0,0,0.7),
    inset 0 1px 3px rgba(255,255,255,0.05),
    inset 0 -2px 4px rgba(0,0,0,0.5);
  color: #5a4a3a;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.6rem;
  font-weight: 500;
  letter-spacing: 0.2em;
  cursor: not-allowed;
  transition: all 0.2s;
  position: relative;
}

.start-btn:not(:disabled) {
  border-color: var(--amber-dim);
  color: var(--amber);
  cursor: pointer;
  box-shadow:
    0 6px 16px rgba(0,0,0,0.7),
    0 0 20px rgba(200,119,42,0.15),
    inset 0 1px 3px rgba(255,255,255,0.08),
    inset 0 -2px 4px rgba(0,0,0,0.5);
}

.start-btn:not(:disabled):hover {
  box-shadow:
    0 8px 20px rgba(0,0,0,0.8),
    0 0 30px rgba(200,119,42,0.3),
    inset 0 1px 3px rgba(255,255,255,0.1),
    inset 0 -2px 4px rgba(0,0,0,0.5);
  transform: translateY(-1px);
}

.start-btn:not(:disabled):active {
  transform: translateY(2px);
  box-shadow:
    0 2px 8px rgba(0,0,0,0.7),
    0 0 15px rgba(200,119,42,0.2),
    inset 0 2px 6px rgba(0,0,0,0.6);
}

.start-btn.playing {
  border-color: var(--red);
  color: var(--red);
  box-shadow:
    0 6px 16px rgba(0,0,0,0.7),
    0 0 20px rgba(192,57,43,0.2),
    inset 0 1px 3px rgba(255,255,255,0.05),
    inset 0 -2px 4px rgba(0,0,0,0.5);
}

/* VOLUME */
.volume-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 200px;
}
.volume-label {
  font-size: 0.6rem;
  letter-spacing: 0.25em;
  color: #7a6a55;
}
#volumeSlider {
  flex: 1;
  accent-color: var(--amber);
  height: 3px;
}

/* STATUS */
.status-msg {
  font-size: 0.7rem;
  color: #7a6a55;
  letter-spacing: 0.1em;
  min-height: 1.2em;
  text-align: center;
}

/* ADMIN PANEL */
.admin-panel {
  width: 100%;
  max-width: 400px;
  border: 1px solid #3a2a18;
  border-radius: 6px;
  padding: 20px;
  background: rgba(200,119,42,0.04);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.admin-title {
  font-size: 0.65rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: var(--amber-dim);
}
.admin-fields { display: flex; flex-direction: column; gap: 8px; }
.admin-input {
  background: #0f0c09;
  border: 1px solid #3a2a18;
  border-radius: 4px;
  color: var(--cream);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.8rem;
  padding: 8px 12px;
  outline: none;
}
.admin-input:focus { border-color: var(--amber-dim); }
.admin-buttons { display: flex; gap: 10px; }
.btn-golive {
  flex: 1;
  padding: 10px;
  background: var(--amber);
  color: var(--black);
  border: none;
  border-radius: 4px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: background 0.2s;
}
.btn-golive:hover { background: var(--amber-light); }
.btn-stop {
  flex: 1;
  padding: 10px;
  background: var(--red);
  color: #fff;
  border: none;
  border-radius: 4px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.1em;
  cursor: pointer;
}
.admin-rec { display: flex; align-items: center; gap: 10px; }
.btn-rec, .btn-rec-stop {
  padding: 6px 14px;
  background: none;
  border: 1px solid #3a2a18;
  border-radius: 4px;
  color: var(--cream);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.7rem;
  cursor: pointer;
}
.btn-rec:hover { border-color: var(--red); color: var(--red); }
.rec-status { font-size: 0.65rem; color: #7a6a55; }

/* CHAT PANEL */
.chat-panel {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 65px);
  background: #120f0b;
}
.chat-header {
  padding: 20px 20px 14px;
  border-bottom: 1px solid #2a2018;
}
.chat-title {
  font-family: 'Playfair Display', serif;
  font-size: 1rem;
  color: var(--cream);
  font-style: italic;
}
.chat-subtitle {
  font-size: 0.6rem;
  letter-spacing: 0.2em;
  color: #5a4a3a;
  margin-top: 3px;
  text-transform: uppercase;
}
.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  scrollbar-width: thin;
  scrollbar-color: #2a2018 transparent;
}
.chat-message { display: flex; flex-direction: column; gap: 2px; }
.msg-header { display: flex; align-items: baseline; gap: 8px; }
.msg-nick { font-size: 0.7rem; color: var(--amber); font-weight: 500; }
.msg-time { font-size: 0.6rem; color: #4a3a2a; }
.msg-body { font-size: 0.8rem; color: var(--cream); line-height: 1.5; }
.msg-system { font-size: 0.7rem; color: #5a4a3a; font-style: italic; }
.msg-sticker { font-size: 2rem; line-height: 1; }
.msg-sticker img { width: 64px; height: 64px; object-fit: cover; border-radius: 4px; }

/* STICKER PICKER */
.sticker-picker {
  padding: 10px 14px;
  border-top: 1px solid #2a2018;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sticker-btn {
  background: none;
  border: none;
  font-size: 1.4rem;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  transition: transform 0.1s;
  line-height: 1;
}
.sticker-btn:hover { transform: scale(1.2); background: rgba(200,119,42,0.1); }
.sticker-img-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 2px;
  border-radius: 4px;
  transition: transform 0.1s;
}
.sticker-img-btn:hover { transform: scale(1.15); }
.sticker-img-btn img { width: 36px; height: 36px; object-fit: cover; border-radius: 3px; }

/* CHAT INPUT */
.chat-input-area {
  padding: 12px 14px;
  border-top: 1px solid #2a2018;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.nick-input {
  background: #0f0c09;
  border: 1px solid #2a2018;
  border-radius: 4px;
  color: var(--amber);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.72rem;
  padding: 5px 10px;
  outline: none;
  width: 160px;
}
.nick-input:focus { border-color: var(--amber-dim); }
.chat-row { display: flex; gap: 6px; align-items: flex-end; }
.msg-input {
  flex: 1;
  background: #0f0c09;
  border: 1px solid #2a2018;
  border-radius: 4px;
  color: var(--cream);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.82rem;
  padding: 8px 10px;
  outline: none;
  resize: none;
  line-height: 1.4;
}
.msg-input:focus { border-color: #3a2a18; }
.btn-sticker, .btn-send {
  width: 36px; height: 36px;
  border-radius: 4px;
  border: 1px solid #2a2018;
  background: #0f0c09;
  color: var(--cream);
  font-size: 1rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s, color 0.15s;
  flex-shrink: 0;
}
.btn-send { background: var(--amber); color: var(--black); border-color: var(--amber); }
.btn-send:hover { background: var(--amber-light); }
.btn-sticker:hover { border-color: var(--amber-dim); color: var(--amber); }

/* RESPONSIVE */
@media (max-width: 768px) {
  .main { grid-template-columns: 1fr; }
  .stage { padding: 24px 20px; }
  .chat-panel { height: 400px; border-top: 1px solid #2a2018; }
}
```

**Step 2: Reload in browser — verify layout looks correct**

Expected: Dark background, turntable centered, disabled START button visible, no chat column yet (it's `display:none`).

**Step 3: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: add full CSS — retro vinyl aesthetic with Technics START button"
```

---

## Task 3: Countdown Timer & State Variables

**Files:**
- Modify: `vinyl-stream.html` (replace `/* Task 3+ */` in `<script>`)

**Step 1: Write the initial JS block — constants, state, countdown**

```javascript
// ── CONFIG ──────────────────────────────────────────────────────
const IS_ADMIN = new URLSearchParams(window.location.search).has('admin');
const GUN_STATE_KEY = 'zuluradio-state';
const GUN_CHAT_KEY  = 'zuluradio-chat';
const SHOW_DAY = 0;      // 0 = Sunday
const SHOW_HOUR_UTC = 20;

// ── STATE ────────────────────────────────────────────────────────
let isLive = false;
let currentSessionId = null;
let isPlaying = false;
let peer = null;          // broadcaster's Peer
let listenerPeer = null;  // listener's Peer
let localStream = null;
let remoteStream = null;
let audioCtx = null;
let analyser = null;
let vuRaf = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordingStartTime = null;
let connections = [];     // broadcaster's open connections

// ── GUN ──────────────────────────────────────────────────────────
const gun = Gun(['https://gun-manhattan.herokuapp.com/gun']);

// ── DOM REFS ─────────────────────────────────────────────────────
const recordEl      = document.getElementById('record');
const tonearmEl     = document.getElementById('tonearm');
const vuMeterEl     = document.getElementById('vuMeter');
const startBtn      = document.getElementById('startBtn');
const startBtnLabel = startBtn.querySelector('.start-btn-label');
const liveBadge     = document.getElementById('liveBadge');
const chatPanel     = document.getElementById('chatPanel');
const chatMessages  = document.getElementById('chatMessages');
const chatNick      = document.getElementById('chatNick');
const chatMsg       = document.getElementById('chatMsg');
const sendBtn       = document.getElementById('sendBtn');
const stickerToggle = document.getElementById('stickerToggle');
const stickerPicker = document.getElementById('stickerPicker');
const trackTitle    = document.getElementById('trackTitle');
const trackArtist   = document.getElementById('trackArtist');
const nowPlayingLbl = document.getElementById('nowPlayingLabel');
const countdownEl   = document.getElementById('countdown');
const countdownTimer= document.getElementById('countdownTimer');
const statusMsg     = document.getElementById('statusMsg');
const volumeRow     = document.getElementById('volumeRow');
const volumeSlider  = document.getElementById('volumeSlider');
const remoteAudio   = document.getElementById('remoteAudio');
const adminPanel    = document.getElementById('adminPanel');
// Admin-only refs
const goLiveBtn     = document.getElementById('goLiveBtn');
const stopBtn       = document.getElementById('stopBtn');
const adminTitleEl  = document.getElementById('adminTitle');
const adminArtistEl = document.getElementById('adminArtist');
const recStartBtn   = document.getElementById('recStartBtn');
const recStopBtn    = document.getElementById('recStopBtn');
const recStatus     = document.getElementById('recStatus');

// ── INIT ─────────────────────────────────────────────────────────
if (IS_ADMIN) adminPanel.style.display = 'flex';
buildVuMeter();
buildStickerPicker();
initNickname();
startCountdown();
subscribeToLiveState();
subscribeToChat();
bindEvents();

// ── COUNTDOWN ────────────────────────────────────────────────────
function nextShowDate() {
  const now = new Date();
  const d = new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
    SHOW_HOUR_UTC, 0, 0, 0
  ));
  const dayOfWeek = d.getUTCDay();
  const daysUntil = (SHOW_DAY - dayOfWeek + 7) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + daysUntil);
  // If today IS Sunday but show hasn't started yet
  if (dayOfWeek === SHOW_DAY && now.getUTCHours() < SHOW_HOUR_UTC) {
    d.setUTCDate(d.getUTCDate() - 7);
  }
  return d;
}

function startCountdown() {
  function tick() {
    if (isLive) return; // hide when on air
    const diff = nextShowDate() - Date.now();
    if (diff <= 0) { countdownTimer.textContent = 'Starting soon…'; return; }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    countdownTimer.textContent =
      `${d}d ${String(h).padStart(2,'0')}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`;
  }
  tick();
  setInterval(tick, 1000);
}
```

**Step 2: Reload in browser — verify countdown ticks every second**

Expected: Countdown showing "Xd XXh XXm XXs" updating each second.

**Step 3: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: add JS state, config, countdown timer to next Sunday 20:00 UTC"
```

---

## Task 4: Live State Signaling (Gun.js Pub/Sub)

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add `subscribeToLiveState()` and `setLiveState()` functions**

```javascript
// ── LIVE STATE ───────────────────────────────────────────────────

function subscribeToLiveState() {
  gun.get(GUN_STATE_KEY).on(data => {
    if (!data) return;
    if (data.live === true && data.sessionId) {
      currentSessionId = data.sessionId;
      if (data.title) trackTitle.textContent = data.title;
      if (data.artist) trackArtist.textContent = data.artist;
      onAirOn();
    } else if (data.live === false) {
      currentSessionId = null;
      onAirOff();
    }
  });
}

function setLiveState(live, sessionId, title, artist) {
  gun.get(GUN_STATE_KEY).put({ live, sessionId: sessionId || null, title: title || '', artist: artist || '' });
}

function onAirOn() {
  isLive = true;
  liveBadge.classList.add('visible');
  countdownEl.classList.add('hidden');
  startBtn.disabled = false;
  nowPlayingLbl.style.display = 'block';
  // Show chat
  chatPanel.style.display = 'flex';
}

function onAirOff() {
  isLive = false;
  liveBadge.classList.remove('visible');
  countdownEl.classList.remove('hidden');
  startBtn.disabled = true;
  startBtn.classList.remove('playing');
  startBtnLabel.textContent = 'START';
  nowPlayingLbl.style.display = 'none';
  trackTitle.textContent = 'ZuluRadio';
  trackArtist.textContent = 'Sunday Sessions';
  chatPanel.style.display = 'none';
  // Stop playback if listener was connected
  if (isPlaying) stopListening();
}
```

**Step 2: Verify in browser**

Open browser console. Manually run `gun.get('zuluradio-state').put({live:true, sessionId:'test123', title:'Blue', artist:'Miles Davis'})` in the console. Verify:
- START button becomes enabled (amber glow)
- Live badge appears
- Countdown hides
- Chat panel appears
- Track title/artist update

Then run `gun.get('zuluradio-state').put({live:false})` — verify everything reverses.

**Step 3: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: Gun.js live state pub/sub — auto-enable START when on air"
```

---

## Task 5: Listener Audio (PeerJS connect)

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add listener connect/disconnect functions**

```javascript
// ── LISTENER ─────────────────────────────────────────────────────

function startListening() {
  if (!currentSessionId) return;
  setStatus('Connecting…');

  listenerPeer = new Peer();

  listenerPeer.on('open', () => {
    const call = listenerPeer.call(currentSessionId, getDummyStream());
    call.on('stream', stream => {
      remoteStream = stream;
      remoteAudio.srcObject = stream;
      remoteAudio.volume = parseFloat(volumeSlider.value);
      isPlaying = true;
      recordEl.classList.add('spinning');
      tonearmEl.classList.add('playing');
      startBtn.classList.add('playing');
      startBtnLabel.textContent = 'STOP';
      volumeRow.style.display = 'flex';
      setStatus('');
      startVuMeter(stream);
    });
    call.on('close', () => stopListening());
    call.on('error', () => { setStatus('Connection lost.'); stopListening(); });
  });

  listenerPeer.on('error', err => {
    setStatus('Could not connect.');
    console.error(err);
    stopListening();
  });
}

function stopListening() {
  if (listenerPeer) { listenerPeer.destroy(); listenerPeer = null; }
  remoteAudio.srcObject = null;
  isPlaying = false;
  recordEl.classList.remove('spinning');
  tonearmEl.classList.remove('playing');
  startBtn.classList.remove('playing');
  startBtnLabel.textContent = 'START';
  volumeRow.style.display = 'none';
  stopVuMeter();
  setStatus('');
}

// PeerJS requires we send a stream to make a call — send silence
function getDummyStream() {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  return dest.stream;
}

function setStatus(msg) { statusMsg.textContent = msg; }
```

**Step 2: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: listener PeerJS connect/disconnect with turntable animation"
```

---

## Task 6: Broadcaster Admin (PeerJS host)

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add broadcaster go-live / stop functions**

```javascript
// ── BROADCASTER (admin only) ──────────────────────────────────────

function goLive() {
  navigator.mediaDevices.getUserMedia({ audio: true, video: false })
    .then(stream => {
      localStream = stream;
      const sessionId = 'zulu-' + Math.random().toString(36).slice(2, 9);
      peer = new Peer(sessionId);

      peer.on('open', id => {
        const title = adminTitleEl.value.trim() || 'ZuluRadio';
        const artist = adminArtistEl.value.trim() || '';
        setLiveState(true, id, title, artist);

        // Broadcaster's own turntable spins
        recordEl.classList.add('spinning');
        tonearmEl.classList.add('playing');
        liveBadge.classList.add('visible');
        goLiveBtn.style.display = 'none';
        stopBtn.style.display = 'block';
        recStartBtn.style.display = 'inline-block';
        setStatus('');
        startVuMeter(stream);
      });

      peer.on('call', call => {
        call.answer(stream);
        connections.push(call);
        call.on('close', () => {
          connections = connections.filter(c => c !== call);
        });
      });

      peer.on('error', err => {
        setStatus('Broadcast error: ' + err.type);
        console.error(err);
      });
    })
    .catch(err => {
      setStatus('Microphone access denied.');
      console.error(err);
    });
}

function stopBroadcast() {
  if (peer) { peer.destroy(); peer = null; }
  if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
  connections = [];
  setLiveState(false, null, '', '');
  recordEl.classList.remove('spinning');
  tonearmEl.classList.remove('playing');
  liveBadge.classList.remove('visible');
  goLiveBtn.style.display = 'block';
  stopBtn.style.display = 'none';
  recStartBtn.style.display = 'none';
  recStopBtn.style.display = 'none';
  recStatus.textContent = '';
  stopVuMeter();
  setStatus('');
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
}
```

**Step 2: Test end-to-end**

1. Open `vinyl-stream.html?admin` in Tab A (broadcaster)
2. Open `vinyl-stream.html` in Tab B (listener)
3. In Tab A: fill track title/artist, click Go Live — grant mic permission
4. In Tab B: verify START button activates, click START — verify audio plays and turntable spins
5. In Tab A: click Stop — verify Tab B turntable stops

**Step 3: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: broadcaster admin panel — go live publishes to Gun.js, listeners auto-connect"
```

---

## Task 7: VU Meter

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add VU meter functions**

```javascript
// ── VU METER ─────────────────────────────────────────────────────

function buildVuMeter() {
  vuMeterEl.innerHTML = '';
  for (let i = 0; i < 20; i++) {
    const bar = document.createElement('div');
    bar.className = 'vu-bar';
    vuMeterEl.appendChild(bar);
  }
}

function startVuMeter(stream) {
  stopVuMeter();
  audioCtx = new AudioContext();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const src = audioCtx.createMediaStreamSource(stream);
  src.connect(analyser);
  const buf = new Uint8Array(analyser.frequencyBinCount);
  const bars = vuMeterEl.querySelectorAll('.vu-bar');

  function draw() {
    vuRaf = requestAnimationFrame(draw);
    analyser.getByteFrequencyData(buf);
    bars.forEach((bar, i) => {
      const val = buf[Math.floor(i * buf.length / bars.length)] / 255;
      const h = Math.max(4, val * 44);
      bar.style.height = h + 'px';
      bar.className = 'vu-bar' + (val > 0.7 ? ' hot' : val > 0.05 ? ' active' : '');
    });
  }
  draw();
}

function stopVuMeter() {
  if (vuRaf) { cancelAnimationFrame(vuRaf); vuRaf = null; }
  if (audioCtx) { audioCtx.close(); audioCtx = null; }
  analyser = null;
  vuMeterEl.querySelectorAll('.vu-bar').forEach(b => {
    b.style.height = '4px';
    b.className = 'vu-bar';
  });
}
```

**Step 2: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: VU meter — 20 bars animated from audio stream frequency data"
```

---

## Task 8: Chat

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add nickname init, chat subscribe, and send functions**

```javascript
// ── CHAT ─────────────────────────────────────────────────────────

const ADJECTIVES = ['Velvet','Dusty','Groovy','Midnight','Amber','Cosmic','Hazy','Mellow','Deep','Smoky'];
const NOUNS      = ['Needle','Groove','Platter','Wax','Tone','Signal','Fader','Echo','Spin','Wave'];

function initNickname() {
  if (!chatNick.value) {
    const nick = ADJECTIVES[Math.floor(Math.random()*ADJECTIVES.length)]
               + NOUNS[Math.floor(Math.random()*NOUNS.length)];
    chatNick.value = nick;
  }
}

function subscribeToChat() {
  gun.get(GUN_CHAT_KEY).map().on(msg => {
    if (!msg || !msg.id || !msg.nick) return;
    if (document.querySelector(`[data-msg-id="${msg.id}"]`)) return; // dedupe
    appendMessage(msg);
  });
}

function appendMessage(msg) {
  const div = document.createElement('div');
  div.dataset.msgId = msg.id;

  if (msg.system) {
    div.className = 'chat-message';
    div.innerHTML = `<span class="msg-system">${escHtml(msg.body)}</span>`;
  } else if (msg.sticker) {
    div.className = 'chat-message';
    const isUrl = msg.sticker.startsWith('data:') || msg.sticker.startsWith('http');
    div.innerHTML = `
      <div class="msg-header">
        <span class="msg-nick">${escHtml(msg.nick)}</span>
        <span class="msg-time">${formatTime(msg.ts)}</span>
      </div>
      ${isUrl
        ? `<div class="msg-sticker"><img src="${msg.sticker}" alt="sticker"></div>`
        : `<div class="msg-sticker">${msg.sticker}</div>`}`;
  } else {
    div.className = 'chat-message';
    div.innerHTML = `
      <div class="msg-header">
        <span class="msg-nick">${escHtml(msg.nick)}</span>
        <span class="msg-time">${formatTime(msg.ts)}</span>
      </div>
      <div class="msg-body">${escHtml(msg.body)}</div>`;
  }

  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendMessage(body, sticker) {
  const nick = chatNick.value.trim() || 'Listener';
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
  const msg = { id, nick, body: body || '', sticker: sticker || null, ts: Date.now(), system: false };
  gun.get(GUN_CHAT_KEY).get(id).put(msg);
}

function sendSticker(value) {
  sendMessage('', value);
  stickerPicker.style.display = 'none';
}

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
```

**Step 2: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: Gun.js chat — auto-generated nicknames, real-time messages, sticker support"
```

---

## Task 9: Sticker Picker

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add sticker builder**

```javascript
// ── STICKER PICKER ───────────────────────────────────────────────

const EMOJI_STICKERS = ['🎵','🎶','🎸','🎺','🎷','🥁','🎹','🎻','🎤','🎧',
                        '❤️','🔥','👏','🙌','💯','✨','🎉','😍','🤘','🕺'];

// Custom image stickers — add base64 or hosted image URLs here
const IMAGE_STICKERS = [];
// Example: { src: 'data:image/jpeg;base64,...', alt: 'cool sticker' }

function buildStickerPicker() {
  stickerPicker.innerHTML = '';
  EMOJI_STICKERS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.className = 'sticker-btn';
    btn.textContent = emoji;
    btn.addEventListener('click', () => sendSticker(emoji));
    stickerPicker.appendChild(btn);
  });
  IMAGE_STICKERS.forEach(s => {
    const btn = document.createElement('button');
    btn.className = 'sticker-img-btn';
    btn.innerHTML = `<img src="${s.src}" alt="${s.alt || ''}">`;
    btn.addEventListener('click', () => sendSticker(s.src));
    stickerPicker.appendChild(btn);
  });
}
```

**Step 2: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: sticker picker — emoji grid + extensible custom image stickers"
```

---

## Task 10: Recording (Admin Only)

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add recording functions**

```javascript
// ── RECORDING (admin) ─────────────────────────────────────────────

function startRecording() {
  if (!localStream) return;
  const mime = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/webm']
    .find(m => MediaRecorder.isTypeSupported(m)) || '';
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(localStream, mime ? { mimeType: mime } : {});
  mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
  mediaRecorder.onstop = saveRecording;
  mediaRecorder.start(1000);
  recordingStartTime = Date.now();
  recStartBtn.style.display = 'none';
  recStopBtn.style.display = 'inline-block';
  recStatus.textContent = '⏺ Recording…';
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  recStopBtn.style.display = 'none';
  recStartBtn.style.display = 'inline-block';
  recStatus.textContent = 'Saving…';
}

function saveRecording() {
  const blob = new Blob(recordedChunks, { type: recordedChunks[0]?.type || 'audio/webm' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zuluradio-${new Date().toISOString().slice(0,10)}.webm`;
  a.click();
  URL.revokeObjectURL(url);
  recStatus.textContent = 'Saved.';
  setTimeout(() => { recStatus.textContent = ''; }, 3000);
}
```

**Step 2: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: broadcast recording — captures mic stream, auto-downloads on stop"
```

---

## Task 11: Event Bindings

**Files:**
- Modify: `vinyl-stream.html` (continue adding to `<script>`)

**Step 1: Add `bindEvents()` function**

```javascript
// ── EVENT BINDINGS ────────────────────────────────────────────────

function bindEvents() {
  // START / STOP button (listener)
  startBtn.addEventListener('click', () => {
    if (!isLive) return;
    if (isPlaying) stopListening();
    else startListening();
  });

  // Volume
  volumeSlider.addEventListener('input', () => {
    if (remoteAudio) remoteAudio.volume = parseFloat(volumeSlider.value);
  });

  // Admin: Go Live / Stop
  if (IS_ADMIN) {
    goLiveBtn.addEventListener('click', goLive);
    stopBtn.addEventListener('click', stopBroadcast);
    recStartBtn.addEventListener('click', startRecording);
    recStopBtn.addEventListener('click', stopRecording);
  }

  // Chat: Send on Enter (not shift+enter)
  chatMsg.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const txt = chatMsg.value.trim();
      if (txt) { sendMessage(txt); chatMsg.value = ''; }
    }
  });

  sendBtn.addEventListener('click', () => {
    const txt = chatMsg.value.trim();
    if (txt) { sendMessage(txt); chatMsg.value = ''; }
  });

  stickerToggle.addEventListener('click', () => {
    stickerPicker.style.display = stickerPicker.style.display === 'none' ? 'flex' : 'none';
  });
}
```

**Step 2: Full end-to-end test**

1. Open `vinyl-stream.html` in browser (visitor mode) — verify:
   - Countdown ticking
   - START button disabled
   - No chat
2. Open `vinyl-stream.html?admin` in second tab — click Go Live (grant mic)
3. Back in visitor tab:
   - START button activates
   - Chat appears
   - Click START — turntable spins, audio plays
   - Type a chat message — appears in both tabs
   - Send a sticker — appears in both tabs
4. In admin tab: click Stop
   - Visitor tab turntable stops, chat hides, countdown returns

**Step 3: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: wire all event bindings — full app functional"
```

---

## Task 12: Final Polish

**Files:**
- Modify: `vinyl-stream.html`

**Step 1: Add page title update when on air**

In `onAirOn()` add: `document.title = '● ZuluRadio — ON AIR';`
In `onAirOff()` add: `document.title = 'ZuluRadio';`

**Step 2: Handle Gun.js stale state on page load**

Gun.js `.on()` fires immediately with whatever is stored. If the broadcaster left `live: true` from a previous session, listeners will see the START button enabled but no one broadcasting. Add a connection timeout in `startListening()`:

```javascript
// After listenerPeer.on('open', ...) — add a timeout:
const connectTimeout = setTimeout(() => {
  if (!isPlaying) {
    setStatus('Not broadcasting right now.');
    stopListening();
  }
}, 8000); // 8 seconds

// Clear it inside call.on('stream', ...) :
clearTimeout(connectTimeout);
```

**Step 3: Verify on mobile (768px)**

Resize browser to mobile width — verify single column layout works, chat appears below stage.

**Step 4: Final commit**

```bash
git add vinyl-stream.html
git commit -m "feat: polish — page title on air, connection timeout for stale Gun.js state"
```

---

## Task 13: Gun.js Relay for Cross-Device Broadcasting ⚠️ REQUIRED BEFORE FIRST REAL SHOW

> **Context:** Currently `Gun()` is initialized with no arguments, which falls back to localStorage. This means live state (the broadcaster's sessionId) is only shared within the same browser on the same machine. Listeners on other devices will never see `live: true` and the START button will never activate for them.

**Why this matters:** Without a relay, the app cannot actually be used as a radio — it only works for same-browser local testing.

**Files:**
- Modify: `vinyl-stream.html` (one-line change in Gun.js init)

**Options (pick one):**

### Option A — Self-hosted relay (recommended for reliability)
Requires a small VPS (e.g. a cheap DigitalOcean/Hetzner droplet) or any machine with Node.js accessible from the internet.

```bash
npm install gun
node -e "var Gun = require('gun'); var http = require('http'); var server = http.createServer(Gun.serve); server.listen(8765);"
```

Then in `vinyl-stream.html`, change:
```javascript
const gun = Gun();
```
to:
```javascript
const gun = Gun({ peers: ['https://your-relay-url:8765/gun'] });
```

### Option B — Relay on Railway / Render / Fly.io (free tier)
Deploy the official [`gundb/gun`](https://github.com/amark/gun) repo to a free hosting platform. Follow their README. Replace the URL in the same one-line change above.

### Option C — Use an existing public relay (fragile, not recommended)
Public relays die frequently (all Heroku ones are gone). Check `https://github.com/amark/gun#gun-available-peers` for current options, but don't rely on them for production.

**Step 1:** Set up a relay using one of the options above.

**Step 2:** Replace `Gun()` with `Gun({ peers: ['YOUR_RELAY_URL'] })` in `vinyl-stream.html`.

**Step 3:** Test cross-device: open `?admin` on one machine, open the listener page on a phone or second computer, go live — listener's START button should activate.

**Step 4: Commit**

```bash
git add vinyl-stream.html
git commit -m "feat: configure Gun.js relay for cross-device live state signaling"
```
