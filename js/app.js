// ── CONFIG ──────────────────────────────────────────────────────
const IS_ADMIN = new URLSearchParams(window.location.search).has('admin');
const GUN_STATE_KEY = 'zuluradio-state';
const GUN_CHAT_KEY  = 'zuluradio-chat';
const SHOW_DAY = 0;      // 0 = Sunday
const SHOW_HOUR_UTC = 20;
const EMOJI_STICKERS = ['🎵','🎶','🎸','🎺','🎷','🥁','🎹','🎻','🎤','🎧',
                        '❤️','🔥','👏','🙌','💯','✨','🎉','😍','🤘','🕺'];
const IMAGE_STICKERS = [];
const ADJECTIVES = ['Velvet','Dusty','Groovy','Midnight','Amber','Cosmic','Hazy','Mellow','Deep','Smoky'];
const NOUNS      = ['Needle','Groove','Platter','Wax','Tone','Signal','Fader','Echo','Spin','Wave'];

// ── STATE ────────────────────────────────────────────────────────
let isLive = false;
let currentSessionId = null;
let isPlaying = false;
let peer = null;
let listenerPeer = null;
let localStream = null;
let remoteStream = null;
let audioCtx = null;
let analyser = null;
let vuRaf = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordingStartTime = null;
let connections = [];

// ── GUN ──────────────────────────────────────────────────────────
const gun = Gun();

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
const goLiveBtn     = document.getElementById('goLiveBtn');
const stopBtn       = document.getElementById('stopBtn');
const adminTitleEl  = document.getElementById('adminTitle');
const adminArtistEl = document.getElementById('adminArtist');
const recStartBtn   = document.getElementById('recStartBtn');
const recStopBtn    = document.getElementById('recStopBtn');
const recStatus     = document.getElementById('recStatus');
const audioSourceEl = document.getElementById('audioSource');
const refreshSourcesBtn = document.getElementById('refreshSources');
const sourceHint    = document.getElementById('sourceHint');
const menuTrigger   = document.getElementById('menuTrigger');
const navOverlay    = document.getElementById('navOverlay');
const navClose      = document.getElementById('navClose');
const navTabs       = document.querySelectorAll('.nav-tab');
const navSections   = document.querySelectorAll('.nav-section');
const navNextShowDateEl = document.getElementById('navNextShowDate');

// ── INIT ─────────────────────────────────────────────────────────
if (IS_ADMIN) adminPanel.style.display = 'flex';
buildVuMeter();
buildStickerPicker();
initNickname();
startCountdown();
subscribeToLiveState();
subscribeToChat();
bindEvents();
renderNavSchedule();

// ── AUDIO SOURCE PICKER (admin) ──────────────────────────────────
function populateAudioSources() {
  // getUserMedia first so the browser fills in device labels
  navigator.mediaDevices.getUserMedia({ audio: true, video: false })
    .then(function(tempStream) {
      tempStream.getTracks().forEach(function(t) { t.stop(); });
      return navigator.mediaDevices.enumerateDevices();
    })
    .then(function(devices) {
      var inputs = devices.filter(function(d) { return d.kind === 'audioinput'; });
      audioSourceEl.innerHTML = '<option value="">— default microphone —</option>';
      inputs.forEach(function(d) {
        var opt = document.createElement('option');
        opt.value = d.deviceId;
        opt.textContent = d.label || ('Audio input ' + d.deviceId.slice(0, 6));
        audioSourceEl.appendChild(opt);
      });
      sourceHint.textContent = inputs.length + ' device(s) found — pick a monitor source for system audio';
    })
    .catch(function(err) {
      sourceHint.textContent = 'Permission denied: ' + (err.message || err.name);
    });
}

// ── COUNTDOWN ────────────────────────────────────────────────────
function nextShowDate() {
  const now = new Date();
  const next = new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
    SHOW_HOUR_UTC, 0, 0, 0
  ));
  const dayOfWeek = next.getUTCDay();
  const daysUntilSunday = (7 - dayOfWeek) % 7;
  next.setUTCDate(next.getUTCDate() + daysUntilSunday);
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 7);
  }
  return next;
}

function startCountdown() {
  function tick() {
    if (isLive) return;
    const diff = nextShowDate() - Date.now();
    if (diff <= 0) { countdownTimer.textContent = 'Starting soon…'; return; }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    countdownTimer.textContent =
      d + 'd ' + String(h).padStart(2,'0') + 'h ' + String(m).padStart(2,'0') + 'm ' + String(s).padStart(2,'0') + 's';
  }
  tick();
  setInterval(tick, 1000);
}

// ── LIVE STATE ───────────────────────────────────────────────────
function subscribeToLiveState() {
  gun.get(GUN_STATE_KEY).on(function(data) {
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
  gun.get(GUN_STATE_KEY).put({ live: live, sessionId: sessionId || null, title: title || '', artist: artist || '' });
}

function onAirOn() {
  isLive = true;
  document.title = '● ZuluRadio — ON AIR';
  liveBadge.classList.add('visible');
  countdownEl.classList.add('hidden');
  if (!IS_ADMIN) startBtn.disabled = false;
  nowPlayingLbl.style.display = 'block';
  chatPanel.style.display = 'flex';
}

function onAirOff() {
  isLive = false;
  document.title = 'ZuluRadio';
  liveBadge.classList.remove('visible');
  countdownEl.classList.remove('hidden');
  startBtn.disabled = true;
  startBtn.classList.remove('playing');
  startBtnLabel.textContent = 'START';
  nowPlayingLbl.style.display = 'none';
  trackTitle.textContent = 'ZuluRadio';
  trackArtist.textContent = 'Sunday Sessions';
  chatPanel.style.display = 'none';
  if (isPlaying) stopListening();
}

// ── NAV MENU ─────────────────────────────────────────────────────
function openNav() {
  navOverlay.classList.add('open');
  navOverlay.setAttribute('aria-hidden', 'false');
  menuTrigger.setAttribute('aria-expanded', 'true');
}

function closeNav() {
  navOverlay.classList.remove('open');
  navOverlay.setAttribute('aria-hidden', 'true');
  menuTrigger.setAttribute('aria-expanded', 'false');
}

function showNavSection(name) {
  navSections.forEach(function(sec) {
    sec.classList.toggle('active', sec.id === 'navSection-' + name);
  });
  navTabs.forEach(function(tab) {
    tab.classList.toggle('active', tab.dataset.section === name);
  });
}

function renderNavSchedule() {
  if (!navNextShowDateEl) return;
  var d = nextShowDate();
  var weekday = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  var day = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  var hour = String(d.getUTCHours()).padStart(2, '0');
  navNextShowDateEl.textContent = weekday + ', ' + day + ', ' + hour + ':00 UTC';
}

// ── LISTENER ─────────────────────────────────────────────────────
function startListening() {
  if (!currentSessionId) return;
  setStatus('Connecting…');

  listenerPeer = new Peer();
  var connectTimeout = setTimeout(function() {
    if (!isPlaying) {
      setStatus('Not broadcasting right now.');
      stopListening();
    }
  }, 8000);

  listenerPeer.on('open', function() {
    var call = listenerPeer.call(currentSessionId, getDummyStream());
    call.on('stream', function(stream) {
      clearTimeout(connectTimeout);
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
    call.on('close', function() { stopListening(); });
    call.on('error', function() { setStatus('Connection lost.'); stopListening(); });
  });

  listenerPeer.on('error', function(err) {
    clearTimeout(connectTimeout);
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

function getDummyStream() {
  var ctx = new AudioContext();
  var dest = ctx.createMediaStreamDestination();
  return dest.stream;
}

function setStatus(msg) { statusMsg.textContent = msg; }

// ── BROADCASTER (admin only) ──────────────────────────────────────
function goLive() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus('Microphone not available. Open via localhost or HTTPS (not file://).');
    return;
  }
  var selectedDeviceId = audioSourceEl ? audioSourceEl.value : '';
  var audioConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    sampleRate: 48000,
    channelCount: 2
  };
  if (selectedDeviceId) audioConstraints.deviceId = { exact: selectedDeviceId };
  setStatus('Requesting audio…');
  navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false })
    .then(function(stream) {
      localStream = stream;
      var sessionId = 'zulu-' + Math.random().toString(36).slice(2, 9);
      peer = new Peer(sessionId);

      peer.on('open', function(id) {
        var title = adminTitleEl.value.trim() || 'ZuluRadio';
        var artist = adminArtistEl.value.trim() || '';
        setLiveState(true, id, title, artist);
        recordEl.classList.add('spinning');
        tonearmEl.classList.add('playing');
        liveBadge.classList.add('visible');
        document.title = '● ZuluRadio — ON AIR';
        goLiveBtn.style.display = 'none';
        stopBtn.style.display = 'block';
        recStartBtn.style.display = 'inline-block';
        setStatus('');
        startVuMeter(stream);
      });

      peer.on('call', function(call) {
        call.answer(stream);
        connections.push(call);
        call.on('close', function() {
          connections = connections.filter(function(c) { return c !== call; });
        });
      });

      peer.on('error', function(err) {
        setStatus('Broadcast error: ' + err.type);
        console.error(err);
      });
    })
    .catch(function(err) {
      setStatus('Error: ' + (err.message || err.name || 'Microphone access denied.'));
      console.error(err);
    });
}

function stopBroadcast() {
  if (peer) { peer.destroy(); peer = null; }
  if (localStream) { localStream.getTracks().forEach(function(t) { t.stop(); }); localStream = null; }
  connections = [];
  setLiveState(false, null, '', '');
  recordEl.classList.remove('spinning');
  tonearmEl.classList.remove('playing');
  liveBadge.classList.remove('visible');
  document.title = 'ZuluRadio';
  goLiveBtn.style.display = 'block';
  stopBtn.style.display = 'none';
  recStartBtn.style.display = 'none';
  recStopBtn.style.display = 'none';
  recStatus.textContent = '';
  stopVuMeter();
  setStatus('');
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
}

// ── VU METER ─────────────────────────────────────────────────────
function buildVuMeter() {
  vuMeterEl.innerHTML = '';
  for (var i = 0; i < 20; i++) {
    var bar = document.createElement('div');
    bar.className = 'vu-bar';
    vuMeterEl.appendChild(bar);
  }
}

function startVuMeter(stream) {
  stopVuMeter();
  audioCtx = new AudioContext();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  var src = audioCtx.createMediaStreamSource(stream);
  src.connect(analyser);
  var buf = new Uint8Array(analyser.frequencyBinCount);
  var bars = vuMeterEl.querySelectorAll('.vu-bar');

  function draw() {
    vuRaf = requestAnimationFrame(draw);
    analyser.getByteFrequencyData(buf);
    bars.forEach(function(bar, i) {
      var val = buf[Math.floor(i * buf.length / bars.length)] / 255;
      var h = Math.max(4, val * 44);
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
  vuMeterEl.querySelectorAll('.vu-bar').forEach(function(b) {
    b.style.height = '4px';
    b.className = 'vu-bar';
  });
}

// ── CHAT ─────────────────────────────────────────────────────────
function initNickname() {
  if (!chatNick.value) {
    var nick = ADJECTIVES[Math.floor(Math.random()*ADJECTIVES.length)]
             + NOUNS[Math.floor(Math.random()*NOUNS.length)];
    chatNick.value = nick;
  }
}

function subscribeToChat() {
  gun.get(GUN_CHAT_KEY).map().on(function(msg) {
    if (!msg || !msg.id || !msg.nick) return;
    if (document.querySelector('[data-msg-id="' + msg.id + '"]')) return;
    appendMessage(msg);
  });
}

function appendMessage(msg) {
  var div = document.createElement('div');
  div.dataset.msgId = msg.id;

  if (msg.system) {
    div.className = 'chat-message';
    div.innerHTML = '<span class="msg-system">' + escHtml(msg.body) + '</span>';
  } else if (msg.sticker) {
    var isUrl = msg.sticker.startsWith('data:') || msg.sticker.startsWith('http');
    div.className = 'chat-message';
    div.innerHTML =
      '<div class="msg-header">' +
        '<span class="msg-nick">' + escHtml(msg.nick) + '</span>' +
        '<span class="msg-time">' + formatTime(msg.ts) + '</span>' +
      '</div>' +
      (isUrl
        ? '<div class="msg-sticker"><img src="' + msg.sticker + '" alt="sticker"></div>'
        : '<div class="msg-sticker">' + msg.sticker + '</div>');
  } else {
    div.className = 'chat-message';
    div.innerHTML =
      '<div class="msg-header">' +
        '<span class="msg-nick">' + escHtml(msg.nick) + '</span>' +
        '<span class="msg-time">' + formatTime(msg.ts) + '</span>' +
      '</div>' +
      '<div class="msg-body">' + escHtml(msg.body) + '</div>';
  }

  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendMessage(body, sticker) {
  var nick = chatNick.value.trim() || 'Listener';
  var id = Date.now().toString(36) + Math.random().toString(36).slice(2);
  var msg = { id: id, nick: nick, body: body || '', sticker: sticker || null, ts: Date.now(), system: false };
  gun.get(GUN_CHAT_KEY).get(id).put(msg);
}

function sendSticker(value) {
  sendMessage('', value);
  stickerPicker.style.display = 'none';
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── STICKER PICKER ───────────────────────────────────────────────
function buildStickerPicker() {
  stickerPicker.innerHTML = '';
  EMOJI_STICKERS.forEach(function(emoji) {
    var btn = document.createElement('button');
    btn.className = 'sticker-btn';
    btn.textContent = emoji;
    btn.addEventListener('click', function() { sendSticker(emoji); });
    stickerPicker.appendChild(btn);
  });
  IMAGE_STICKERS.forEach(function(s) {
    var btn = document.createElement('button');
    btn.className = 'sticker-img-btn';
    btn.innerHTML = '<img src="' + s.src + '" alt="' + (s.alt || '') + '">';
    btn.addEventListener('click', function() { sendSticker(s.src); });
    stickerPicker.appendChild(btn);
  });
}

// ── RECORDING (admin) ─────────────────────────────────────────────
function startRecording() {
  if (!localStream) return;
  var mime = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/webm']
    .find(function(m) { return MediaRecorder.isTypeSupported(m); }) || '';
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(localStream, mime ? { mimeType: mime, audioBitsPerSecond: 192000 } : { audioBitsPerSecond: 192000 });
  mediaRecorder.ondataavailable = function(e) { if (e.data.size > 0) recordedChunks.push(e.data); };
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
  var blob = new Blob(recordedChunks, { type: (recordedChunks[0] && recordedChunks[0].type) || 'audio/webm' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'zuluradio-' + new Date().toISOString().slice(0,10) + '.webm';
  a.click();
  URL.revokeObjectURL(url);
  recStatus.textContent = 'Saved.';
  setTimeout(function() { recStatus.textContent = ''; }, 3000);
}

// ── EVENT BINDINGS ────────────────────────────────────────────────
function bindEvents() {
  startBtn.addEventListener('click', function() {
    if (!isLive) return;
    if (isPlaying) stopListening();
    else startListening();
  });

  volumeSlider.addEventListener('input', function() {
    if (remoteAudio) remoteAudio.volume = parseFloat(volumeSlider.value);
  });

  if (IS_ADMIN) {
    goLiveBtn.addEventListener('click', goLive);
    stopBtn.addEventListener('click', stopBroadcast);
    recStartBtn.addEventListener('click', startRecording);
    recStopBtn.addEventListener('click', stopRecording);
    refreshSourcesBtn.addEventListener('click', populateAudioSources);
  }

  chatMsg.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      var txt = chatMsg.value.trim();
      if (txt) { sendMessage(txt); chatMsg.value = ''; }
    }
  });

  sendBtn.addEventListener('click', function() {
    var txt = chatMsg.value.trim();
    if (txt) { sendMessage(txt); chatMsg.value = ''; }
  });

  stickerToggle.addEventListener('click', function() {
    stickerPicker.style.display = stickerPicker.style.display === 'none' ? 'flex' : 'none';
  });

  menuTrigger.addEventListener('click', function() {
    if (navOverlay.classList.contains('open')) closeNav(); else openNav();
  });
  navClose.addEventListener('click', closeNav);
  navTabs.forEach(function(tab) {
    tab.addEventListener('click', function() { showNavSection(tab.dataset.section); });
  });
  navOverlay.addEventListener('click', function(e) {
    if (e.target === navOverlay) closeNav();
  });
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && navOverlay.classList.contains('open')) closeNav();
  });
}
