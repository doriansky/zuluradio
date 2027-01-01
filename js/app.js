// ── CONFIG ──────────────────────────────────────────────────────
const IS_ADMIN = new URLSearchParams(window.location.search).has('admin');
const CFG = window.ZULU_CONFIG || {};
const RECORDS_URL = 'data/records.json?v=4'; // raise the number when the file changes
const SHOW_DAY = 0;      // 0 = Sunday
const SHOW_HOUR_UTC = 20;
const PICKS = 6;         // records shown under the turntable while off air
const REQUEST_COST = 60; // shown to listeners; the real price is in supabase/points.sql
const CHAT_HISTORY = 50; // messages loaded when the page opens
const EMOJI_STICKERS = ['🎵','🎶','🎸','🎺','🎷','🥁','🎹','🎻','🎤','🎧',
                        '❤️','🔥','👏','🙌','💯','✨','🎉','😍','🤘','🕺'];
const IMAGE_STICKERS = []; // { src: 'img/stickers/x.png', alt: '...' } — only these may appear in chat
const ADJECTIVES = ['Velvet','Dusty','Groovy','Midnight','Amber','Cosmic','Hazy','Mellow','Deep','Smoky'];
const NOUNS      = ['Needle','Groove','Platter','Wax','Tone','Signal','Fader','Echo','Spin','Wave'];

// ── STATE ────────────────────────────────────────────────────────
let isLive = false;
let crateRecords = null;    // loaded when the page opens
let crateLoading = false;
let crateCovers = {};       // record id → Discogs picture address
let coversLoadedAt = 0;
let crateSize = '';
let pickedIds = [];         // the records shown under the turntable while off air
let isPlaying = false;
let streamUrl = null;
let stationTitle = '';   // metadata sent by BUTT, via AzuraCast
let stationArtist = '';
let showTitle = '';      // set by the admin, via Supabase
let showArtist = '';
let audioCtx = null;
let analyser = null;
let mediaSource = null;
let corsAudio = true;    // false once the stream turned out to lack CORS headers
let vuRaf = null;
let reconnectTries = 0;
let reconnectTimer = null;
let currentUser = null;
let isAdminUser = false;
let displayName = null;     // the member's saved name, or null for guests
let points = null;          // Zulu Points, or null when not a member
let requestsChannel = null; // live updates for the signed-in user's requests
let googleButtonState = '';  // '', 'loading' or 'ready'
let askedForName = false;   // open the "choose a name" form only once per visit

// ── SUPABASE ─────────────────────────────────────────────────────
const db = (CFG.SUPABASE_URL && CFG.SUPABASE_KEY && window.supabase)
  ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY)
  : null;
if (!db) console.warn('ZuluRadio: Supabase is not configured (js/config.js). Chat and admin are off.');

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
const nextShowTitle = document.getElementById('nextShowTitle');
const nextShowNote  = document.getElementById('nextShowNote');
const cdDays        = document.getElementById('cdDays');
const cdHours       = document.getElementById('cdHours');
const cdMinutes     = document.getElementById('cdMinutes');
const cdSeconds     = document.getElementById('cdSeconds');
const picksEl       = document.getElementById('picks');
const picksList     = document.getElementById('picksList');
const picksShuffleBtn = document.getElementById('picksShuffleBtn');
const statusMsg     = document.getElementById('statusMsg');
const volumeRow     = document.getElementById('volumeRow');
const volumeSlider  = document.getElementById('volumeSlider');
const remoteAudio   = document.getElementById('remoteAudio');
const adminPanel    = document.getElementById('adminPanel');
const adminSignedOut= document.getElementById('adminSignedOut');
const adminNotAdmin = document.getElementById('adminNotAdmin');
const adminSignedIn = document.getElementById('adminSignedIn');
const adminFooter   = document.getElementById('adminFooter');
const adminWho      = document.getElementById('adminWho');
const adminMsg      = document.getElementById('adminMsg');
const adminEmail    = document.getElementById('adminEmail');
const adminSignInBtn= document.getElementById('adminSignInBtn');
const adminSignOutBtn = document.getElementById('adminSignOutBtn');
const adminTitleEl  = document.getElementById('adminTitle');
const adminArtistEl = document.getElementById('adminArtist');
const nowPlayingBtn = document.getElementById('nowPlayingBtn');
const chatAccountBtn= document.getElementById('chatAccountBtn');
const accountSignedOut = document.getElementById('accountSignedOut');
const accountSignedIn  = document.getElementById('accountSignedIn');
const accountIntro  = document.getElementById('accountIntro');
const accountMsg    = document.getElementById('accountMsg');
const displayNameEl = document.getElementById('displayName');
const googleButton  = document.getElementById('googleButton');
const reloadHint    = document.getElementById('reloadHint');
const googleSignInBtn = document.getElementById('googleSignInBtn');
const pointsBtn     = document.getElementById('pointsBtn');
const pointsBlock   = document.getElementById('pointsBlock');
const pointsBalance = document.getElementById('pointsBalance');
const pointsHint    = document.getElementById('pointsHint');
const myRequests    = document.getElementById('myRequests');
const queueTitle    = document.getElementById('queueTitle');
const requestQueue  = document.getElementById('requestQueue');
const membersBox    = document.getElementById('membersBox');
const membersCount  = document.getElementById('membersCount');
const memberList    = document.getElementById('memberList');
const signOutBtn    = document.getElementById('signOutBtn');
const menuTrigger   = document.getElementById('menuTrigger');
const navOverlay    = document.getElementById('navOverlay');
const navClose      = document.getElementById('navClose');
const crateOpenBtn  = document.getElementById('crateOpenBtn');
const crateSearch   = document.getElementById('crateSearch');
const crateSizes    = document.querySelectorAll('.crate-size');
const crateLabel    = document.getElementById('crateLabel');
const crateCount    = document.getElementById('crateCount');
const crateList     = document.getElementById('crateList');
const navTabs       = document.querySelectorAll('.nav-tab');
const navSections   = document.querySelectorAll('.nav-section');
const navNextShowDateEl = document.getElementById('navNextShowDate');

// ── INIT ─────────────────────────────────────────────────────────
if (IS_ADMIN) adminPanel.style.display = 'flex';
buildVuMeter();
buildStickerPicker();
initNickname();
startCountdown();
loadCrate();
loadCovers();
setInterval(loadCovers, 61 * 60000); // pictures may be at most 6 hours old
pollNowPlaying();
subscribeToShowState();
subscribeToChat();
initAuth();
renderPoints();
startEarning();
bindEvents();
renderNavSchedule();

// ── COUNTDOWN ────────────────────────────────────────────────────
function nextShowDate() {
  const now = new Date();
  const next = new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
    SHOW_HOUR_UTC, 0, 0, 0
  ));
  const dayOfWeek = next.getUTCDay();
  const daysUntilShow = (SHOW_DAY - dayOfWeek + 7) % 7;
  next.setUTCDate(next.getUTCDate() + daysUntilShow);
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 7);
  }
  return next;
}

function startCountdown() {
  function tick() {
    if (isLive) return;
    const next = nextShowDate();
    const diff = next - Date.now();
    renderNextShow(next);
    cdDays.textContent = Math.floor(diff / 86400000);
    cdHours.textContent = Math.floor((diff % 86400000) / 3600000);
    cdMinutes.textContent = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    cdSeconds.textContent = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
  }
  tick();
  setInterval(tick, 1000);
}

// The day and time of the show on the visitor's own clock.
function renderNextShow(next) {
  const day = next.toLocaleDateString('en-GB', { weekday: 'long' });
  const date = next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const time = next.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  nextShowTitle.textContent = day + ', ' + time;
  nextShowNote.textContent = date + ', your local time (' + SHOW_HOUR_UTC + ':00 UTC)';
}

// ── LIVE STATE (AzuraCast) ───────────────────────────────────────
// The show is live when a DJ (BUTT) is connected to AzuraCast. If the
// broadcaster's computer crashes, AzuraCast notices and the page goes
// off air on the next poll — no stuck "ON AIR".
function pollNowPlaying() {
  if (!CFG.STATION_BASE_URL) {
    console.warn('ZuluRadio: STATION_BASE_URL is not set (js/config.js).');
    return;
  }
  var url = CFG.STATION_BASE_URL + '/api/nowplaying/' + encodeURIComponent(CFG.STATION_SHORTCODE);

  function poll() {
    fetch(url, { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(np) {
        var live = !!(np && np.live && np.live.is_live);
        streamUrl = (np && np.station && np.station.listen_url) || streamUrl;
        var song = (np && np.now_playing && np.now_playing.song) || {};
        stationTitle = song.title || '';
        stationArtist = song.artist || '';
        if (live) onAirOn(); else if (isLive) onAirOff();
        renderTrackInfo();
      })
      .catch(function(err) { console.warn('ZuluRadio: now-playing check failed', err); });
  }
  poll();
  setInterval(poll, CFG.NOWPLAYING_POLL_MS || 15000);
}

function onAirOn() {
  if (isLive) return;
  isLive = true;
  document.body.classList.remove('off-air');
  document.title = '● ZuluRadio — ON AIR';
  liveBadge.classList.add('visible');
  countdownEl.classList.add('hidden');
  startBtn.disabled = false;
  nowPlayingLbl.style.display = 'block';
  chatPanel.style.display = 'flex';
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function onAirOff() {
  isLive = false;
  document.body.classList.add('off-air');
  document.title = 'ZuluRadio';
  liveBadge.classList.remove('visible');
  countdownEl.classList.remove('hidden');
  startBtn.disabled = true;
  nowPlayingLbl.style.display = 'none';
  chatPanel.style.display = 'none';
  if (isPlaying) stopListening();
  renderTrackInfo();
}

function renderTrackInfo() {
  if (!isLive) {
    trackTitle.textContent = 'ZuluRadio';
    trackArtist.textContent = 'Sunday Sessions';
    return;
  }
  // The admin's text wins; otherwise whatever BUTT sends.
  trackTitle.textContent = showTitle || stationTitle || 'ZuluRadio';
  trackArtist.textContent = showTitle ? showArtist : (stationArtist || 'Live');
}

// ── NOW PLAYING TEXT (Supabase) ──────────────────────────────────
function subscribeToShowState() {
  if (!db) return;
  db.from('show_state').select('title, artist').eq('id', 1).maybeSingle()
    .then(function(res) { if (res.data) applyShowState(res.data); });
  db.channel('show_state')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'show_state' },
        function(payload) { applyShowState(payload.new); })
    .subscribe();
}

function applyShowState(row) {
  showTitle = (row && row.title) || '';
  showArtist = (row && row.artist) || '';
  if (IS_ADMIN && document.activeElement !== adminTitleEl && document.activeElement !== adminArtistEl) {
    adminTitleEl.value = showTitle;
    adminArtistEl.value = showArtist;
  }
  renderTrackInfo();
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
  if (name === 'crate') { loadCrate(); loadCovers(); }
  if (name === 'account') prepareGoogleButton();
}

// ── THE CRATE ────────────────────────────────────────────────────
function openCrate() {
  showNavSection('crate');
  openNav();
}

// Lower case, no accents, no punctuation: "Son nom c'est" matches "son nom cest"
function searchKey(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function loadCrate() {
  if (crateRecords || crateLoading) return;
  crateLoading = true;
  crateCount.textContent = 'Loading records…';
  fetch(RECORDS_URL)
    .then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function(records) {
      records.forEach(function(r) {
        r.key = searchKey([r.artist, r.a, r.b, r.label].join(' '));
      });
      records.sort(function(x, y) {
        return x.artist.localeCompare(y.artist) || x.a.localeCompare(y.a);
      });
      var labels = Array.from(new Set(records.map(function(r) { return r.label; })));
      labels.sort(function(x, y) { return x.localeCompare(y); });
      labels.forEach(function(label) { crateLabel.add(new Option(label, label)); });
      crateRecords = records;
      renderCrate();
      shufflePicks();
      loadRequests(); // requests only store the record's id
    })
    .catch(function(err) {
      console.warn('ZuluRadio: could not load the crate', err);
      crateCount.textContent = 'The records could not be loaded. Open this tab again to retry.';
    })
    .then(function() { crateLoading = false; });
}

// Pictures come from Discogs and may be at most 6 hours old, so the addresses
// are asked for again when the Crate is opened an hour or more later.
function loadCovers() {
  if (!db || Date.now() - coversLoadedAt < 3600000) return;
  coversLoadedAt = Date.now();
  db.from('covers').select('record_id, image_url').then(function(res) {
    if (res.error) { console.warn('ZuluRadio: no pictures', res.error); return; }
    crateCovers = {};
    res.data.forEach(function(c) { crateCovers[c.record_id] = c.image_url; });
    renderCrate();
    renderPicks();
  });
}

// The Discogs picture, or a drawn record when there is none.
function coverElement(r) {
  if (r.photo) return photoElement(r);
  var url = crateCovers[r.id];
  if (!url || !r.discogs) return drawnRecord(r);
  var link = document.createElement('a');
  link.className = 'crate-cover';
  link.href = discogsPage(r);
  link.target = '_blank';
  link.rel = 'noopener';
  var img = document.createElement('img');
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.alt = r.artist + ', ' + r.a + ' on Discogs';
  img.addEventListener('error', function() { link.replaceWith(drawnRecord(r)); });
  img.src = url;
  link.appendChild(img);
  return link;
}

function discogsPage(r) { return 'https://www.discogs.com/release/' + r.discogs; }

function photoElement(r) {
  var box = document.createElement('div');
  box.className = 'crate-cover';
  var img = document.createElement('img');
  img.loading = 'lazy';
  img.alt = r.artist + ', ' + r.a;
  img.addEventListener('error', function() { box.replaceWith(drawnRecord(r)); });
  img.src = r.photo;
  box.appendChild(img);
  return box;
}

function drawnRecord(r) {
  var disc = document.createElement('div');
  disc.className = 'crate-cover crate-disc size-' + r.size;
  disc.setAttribute('aria-hidden', 'true');
  var hash = 0;
  for (var i = 0; i < r.label.length; i++) hash = (hash * 31 + r.label.charCodeAt(i)) % 360;
  disc.style.setProperty('--label', 'hsl(' + hash + ', 45%, 42%)'); // same label, same colour
  return disc;
}

function renderCrate() {
  if (!crateRecords) return;
  var words = searchKey(crateSearch.value).split(' ');
  var found = crateRecords.filter(function(r) {
    return (!crateSize || r.size === crateSize) &&
           (!crateLabel.value || r.label === crateLabel.value) &&
           words.every(function(w) { return r.key.indexOf(w) !== -1; });
  });
  crateList.replaceChildren.apply(crateList, found.map(crateItem));
  crateCount.textContent = found.length
    ? found.length + (found.length === 1 ? ' record' : ' records')
    : 'No records match. Try a shorter search or another filter.';
}

function crateItem(r) {
  var li = document.createElement('li');
  li.className = 'crate-item';
  function add(cls, text) {
    var el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    li.appendChild(el);
  }
  li.appendChild(coverElement(r));
  add('crate-item-artist', r.artist);
  add('crate-item-side', r.b ? 'A: ' + r.a : r.a);
  if (r.b) add('crate-item-side', 'B: ' + r.b);
  add('crate-item-label', r.size + '" · ' + r.label);
  addDiscogsCredit(li, r);
  li.appendChild(requestControls(r));
  return li;
}

// Discogs asks for this link wherever one of its pictures is shown.
function addDiscogsCredit(li, r) {
  if (r.photo || !r.discogs || !crateCovers[r.id]) return;
  var credit = document.createElement('a');
  credit.className = 'crate-item-credit';
  credit.href = discogsPage(r);
  credit.target = '_blank';
  credit.rel = 'noopener';
  credit.textContent = 'Data provided by Discogs';
  li.appendChild(credit);
}

// ── FROM THE CRATE (under the turntable while off air) ───────────
function shufflePicks() {
  // Leave out the records on screen, so every click shows new ones.
  var pool = crateRecords.filter(function(r) { return pickedIds.indexOf(r.id) === -1; });
  pickedIds = [];
  while (pickedIds.length < PICKS && pool.length) {
    pickedIds.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id);
  }
  renderPicks();
}

function renderPicks() {
  if (!crateRecords) return;
  picksList.replaceChildren.apply(picksList, pickedIds.map(function(id) {
    return pickItem(crateRecords.find(function(r) { return r.id === id; }));
  }));
  picksEl.hidden = !pickedIds.length;
}

function pickItem(r) {
  var li = document.createElement('li');
  li.className = 'pick';
  var art = document.createElement('div');
  art.className = 'pick-art';
  art.appendChild(coverElement(r));
  var open = document.createElement('button');
  open.className = 'pick-open';
  open.append(r.artist);
  [r.a, r.size + '" · ' + r.label].forEach(function(text) {
    var line = document.createElement('span');
    line.textContent = text;
    open.appendChild(line);
  });
  open.addEventListener('click', function() { openRecord(r); });
  li.append(art, open);
  addDiscogsCredit(li, r);
  return li;
}

// Opens the Crate on one record, where it can be requested.
function openRecord(r) {
  crateSearch.value = r.artist + ' ' + r.a;
  crateLabel.value = '';
  setCrateSize('');
  openCrate();
}

function setCrateSize(size) {
  crateSize = size;
  crateSizes.forEach(function(b) {
    b.classList.toggle('active', b.dataset.size === size);
    b.setAttribute('aria-pressed', String(b.dataset.size === size));
  });
  renderCrate();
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
  if (!isLive || !streamUrl) return;
  clearTimeout(reconnectTimer);
  setStatus('Connecting…');
  if (corsAudio) remoteAudio.crossOrigin = 'anonymous';
  else remoteAudio.removeAttribute('crossorigin');
  // A fresh URL each time so the browser doesn't replay buffered audio.
  remoteAudio.src = streamUrl + (streamUrl.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now();
  remoteAudio.volume = parseFloat(volumeSlider.value);
  isPlaying = true;
  var p = remoteAudio.play();
  if (p && p.catch) p.catch(function(err) {
    console.warn('ZuluRadio: play() failed', err);
  });
}

function onAudioPlaying() {
  if (!isPlaying) return;
  reconnectTries = 0;
  recordEl.classList.add('spinning');
  tonearmEl.classList.add('playing');
  startBtn.classList.add('playing');
  startBtnLabel.textContent = 'STOP';
  volumeRow.style.display = 'flex';
  setStatus('');
  startVuMeter();
}

function onAudioProblem() {
  if (!isPlaying) return;
  // First failure with CORS on: the stream may lack CORS headers. Retry
  // without them (audio plays, VU meter stays flat).
  if (corsAudio && !mediaSource) {
    corsAudio = false;
    startListening();
    return;
  }
  if (isLive && reconnectTries < 5) {
    reconnectTries++;
    setStatus('Reconnecting…');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(startListening, 3000);
  } else {
    stopListening();
    setStatus(isLive ? 'Connection lost. Press START to try again.' : '');
  }
}

function stopListening() {
  isPlaying = false;
  clearTimeout(reconnectTimer);
  reconnectTries = 0;
  remoteAudio.pause();
  remoteAudio.removeAttribute('src');
  remoteAudio.load();
  recordEl.classList.remove('spinning');
  tonearmEl.classList.remove('playing');
  startBtn.classList.remove('playing');
  startBtnLabel.textContent = 'START';
  volumeRow.style.display = 'none';
  stopVuMeter();
  setStatus('');
}

function setStatus(msg) { statusMsg.textContent = msg; }

// ── VU METER ─────────────────────────────────────────────────────
function buildVuMeter() {
  vuMeterEl.innerHTML = '';
  for (var i = 0; i < 20; i++) {
    var bar = document.createElement('div');
    bar.className = 'vu-bar';
    vuMeterEl.appendChild(bar);
  }
}

function startVuMeter() {
  if (!corsAudio) return; // cross-origin audio without CORS can't be analysed
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      // An <audio> element can only be wired into Web Audio once.
      mediaSource = audioCtx.createMediaElementSource(remoteAudio);
      mediaSource.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (err) {
    console.warn('ZuluRadio: VU meter unavailable', err);
    return;
  }
  if (vuRaf) cancelAnimationFrame(vuRaf);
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
  vuMeterEl.querySelectorAll('.vu-bar').forEach(function(b) {
    b.style.height = '4px';
    b.className = 'vu-bar';
  });
}

// ── CHAT (Supabase) ──────────────────────────────────────────────
function initNickname() {
  var saved = localStorage.getItem('zulu-nick');
  if (saved) { chatNick.value = saved; return; }
  if (!chatNick.value) {
    chatNick.value = ADJECTIVES[Math.floor(Math.random()*ADJECTIVES.length)]
                   + NOUNS[Math.floor(Math.random()*NOUNS.length)];
  }
}

function subscribeToChat() {
  if (!db) return;
  db.from('chat_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(CHAT_HISTORY)
    .then(function(res) {
      if (res.error) { console.warn('ZuluRadio: chat history failed', res.error); return; }
      res.data.slice().reverse().forEach(appendMessage);
    });

  db.channel('chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        function(payload) { appendMessage(payload.new); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' },
        function(payload) { removeMessage(payload.old && payload.old.id); })
    .subscribe();
}

// Built with DOM nodes and textContent only, so nothing a visitor types
// can turn into HTML or script on other listeners' pages.
function appendMessage(msg) {
  if (!msg || msg.id == null || !msg.nick) return;
  if (chatMessages.querySelector('[data-msg-id="' + msg.id + '"]')) return;

  var div = document.createElement('div');
  div.className = 'chat-message';
  div.dataset.msgId = msg.id;

  var header = document.createElement('div');
  header.className = 'msg-header';
  var nick = document.createElement('span');
  nick.className = 'msg-nick' + (msg.is_member ? ' member' : '');
  nick.textContent = msg.nick;
  if (msg.is_member) nick.title = 'Member';
  var time = document.createElement('span');
  time.className = 'msg-time';
  time.textContent = formatTime(msg.created_at);
  header.appendChild(nick);
  header.appendChild(time);
  if (isAdminUser) header.appendChild(makeDeleteButton(msg.id));
  div.appendChild(header);

  var sticker = msg.sticker ? stickerElement(msg.sticker) : null;
  if (sticker) {
    div.appendChild(sticker);
  } else if (msg.body) {
    var body = document.createElement('div');
    body.className = 'msg-body';
    body.textContent = msg.body;
    div.appendChild(body);
  } else {
    return; // unknown sticker and no text: nothing to show
  }

  var atBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 40;
  chatMessages.appendChild(div);
  if (atBottom) chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Only stickers from our own lists are shown; anything else is ignored.
function stickerElement(value) {
  var wrap = document.createElement('div');
  wrap.className = 'msg-sticker';
  var img = IMAGE_STICKERS.find(function(s) { return s.src === value; });
  if (img) {
    var el = document.createElement('img');
    el.src = img.src;
    el.alt = img.alt || 'sticker';
    wrap.appendChild(el);
    return wrap;
  }
  if (EMOJI_STICKERS.indexOf(value) >= 0) {
    wrap.textContent = value;
    return wrap;
  }
  return null;
}

function makeDeleteButton(id) {
  var btn = document.createElement('button');
  btn.className = 'msg-delete';
  btn.title = 'Delete message';
  btn.textContent = '✕';
  btn.addEventListener('click', function() {
    db.from('chat_messages').delete().eq('id', id).then(function(res) {
      if (res.error) console.warn('ZuluRadio: delete failed', res.error);
      else removeMessage(id);
    });
  });
  return btn;
}

function removeMessage(id) {
  if (id == null) return;
  var el = chatMessages.querySelector('[data-msg-id="' + id + '"]');
  if (el) el.remove();
}

function sendMessage(body, sticker) {
  if (!db) { setStatus('Chat is not set up yet.'); return; }
  var nick = (chatNick.value.trim() || 'Listener').slice(0, 20);
  if (!displayName) localStorage.setItem('zulu-nick', nick);
  db.from('chat_messages')
    .insert({ nick: nick, body: (body || '').slice(0, 500), sticker: sticker || null })
    .then(function(res) {
      if (!res.error) { setStatus(''); return; }
      console.warn('ZuluRadio: send failed', res.error);
      if (body && !chatMsg.value) chatMsg.value = body; // don't lose what they typed
      setStatus(/name_taken/.test(res.error.message)
        ? 'That nickname belongs to a member. Please pick another.'
        : 'Message not sent.');
    });
}

function sendSticker(value) {
  sendMessage('', value);
  stickerPicker.style.display = 'none';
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
    var img = document.createElement('img');
    img.src = s.src;
    img.alt = s.alt || '';
    btn.appendChild(img);
    btn.addEventListener('click', function() { sendSticker(s.src); });
    stickerPicker.appendChild(btn);
  });
}

// ── SIGN-IN (Supabase Auth) ──────────────────────────────────────
// Listeners sign in with Google; the admin can also use an email link.
// Only accounts listed in the `admins` table may change the now-playing
// text or delete chat messages. The database enforces this, not the page.
function initAuth() {
  if (!db) {
    if (IS_ADMIN) adminMsg.textContent = 'Supabase is not configured in js/config.js.';
    return;
  }
  showSignInError();
  // Fires once on load and again on every change. The timeout is needed
  // because supabase-js must not be called from inside this callback.
  db.auth.onAuthStateChange(function(_event, session) {
    setTimeout(function() { applySession(session); }, 0);
  });
}

// Google and Supabase report a failed sign-in in the page address.
function showSignInError() {
  var params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
  var error = params.get('error_description') || params.get('error');
  if (!error) return;
  accountMsg.textContent = 'Sign-in failed: ' + error;
  openAccount();
}

function applySession(session) {
  var user = session ? session.user : null;
  var changed = !user || !currentUser || user.id !== currentUser.id;
  if (changed) {
    isAdminUser = false;
    displayName = null;
    points = null;
  }
  currentUser = user;
  if (changed) followRequests();
  renderAccount();
  renderAdmin();
  if (!user) return;

  db.from('profiles').select('display_name').eq('user_id', user.id).maybeSingle()
    .then(function(res) {
      if (!currentUser || currentUser.id !== user.id) return; // signed out meanwhile
      if (res.error) {
        console.warn('ZuluRadio: could not load the profile', res.error);
        accountMsg.textContent = 'Could not load your account. Please reload the page.';
        return;
      }
      displayName = res.data ? res.data.display_name : null;
      renderAccount();
      loadPoints();
      if (!displayName && !askedForName && !IS_ADMIN) { askedForName = true; openAccount(); }
    });

  db.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
    .then(function(res) {
      if (!currentUser || currentUser.id !== user.id) return;
      var wasAdmin = isAdminUser;
      isAdminUser = !!res.data;
      renderAdmin();
      if (isAdminUser && !wasAdmin) {
        addDeleteButtons();
        if (IS_ADMIN) { loadRequests(); loadMembers(); }
      }
    });
}

// ── LISTENER ACCOUNT ─────────────────────────────────────────────
function openAccount() {
  showNavSection('account');
  openNav();
}

function renderAccount() {
  accountSignedOut.style.display = currentUser ? 'none' : 'flex';
  accountSignedIn.style.display = currentUser ? 'flex' : 'none';
  chatAccountBtn.textContent = currentUser ? 'Account' : 'Sign in';
  accountIntro.textContent = displayName
    ? 'You are signed in as ' + displayName + '.'
    : 'Welcome! Choose the name other listeners will see.';
  if (document.activeElement !== displayNameEl) displayNameEl.value = displayName || '';

  if (displayName) {
    chatNick.value = displayName;
  } else if (chatNick.readOnly) { // just signed out: back to a guest name
    chatNick.value = '';
    initNickname();
  }
  chatNick.readOnly = !!displayName;
  renderPoints();
  if (document.getElementById('navSection-account').classList.contains('active')) prepareGoogleButton();
}

// Google's own button signs in through a small window: Google shows this
// site's address instead of Supabase's, and the music keeps playing. If it
// can't load, our button below stays and uses the redirect instead.
function prepareGoogleButton() {
  if (!db || !CFG.GOOGLE_CLIENT_ID || currentUser || googleButtonState) return;
  googleButtonState = 'loading';
  var nonce = crypto.randomUUID();
  Promise.all([loadGoogleScript(), sha256Hex(nonce)])
    .then(function(results) {
      google.accounts.id.initialize({
        client_id: CFG.GOOGLE_CLIENT_ID,
        nonce: results[1], // Google gets the hash, Supabase checks it against the original
        callback: function(response) { finishGoogleSignIn(response.credential, nonce); }
      });
      googleButton.replaceChildren();
      google.accounts.id.renderButton(googleButton, { theme: 'filled_black', size: 'large', text: 'signin_with' });
      googleSignInBtn.style.display = 'none';
      reloadHint.style.display = 'none';
      googleButtonState = 'ready';
    })
    .catch(function(err) {
      console.warn('ZuluRadio: Google button unavailable, using the redirect', err);
      googleButtonState = '';
    });
}

function loadGoogleScript() {
  if (window.google && google.accounts) return Promise.resolve();
  return new Promise(function(resolve, reject) {
    var script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = resolve;
    script.onerror = function() { reject(new Error('script blocked')); };
    document.head.appendChild(script);
  });
}

function sha256Hex(text) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function(buf) {
    return Array.from(new Uint8Array(buf)).map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
  });
}

function finishGoogleSignIn(token, nonce) {
  accountMsg.textContent = 'Signing in…';
  googleButtonState = ''; // the next sign-in needs a fresh nonce
  db.auth.signInWithIdToken({ provider: 'google', token: token, nonce: nonce }).then(function(res) {
    accountMsg.textContent = res.error ? 'Sign-in failed: ' + res.error.message : '';
    if (res.error) prepareGoogleButton();
  });
}

function signInWithGoogle() {
  if (!db) { accountMsg.textContent = 'Sign-in is not set up yet.'; return; }
  accountMsg.textContent = 'Opening Google…';
  db.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname + (IS_ADMIN ? '?admin' : '') }
  }).then(function(res) {
    if (res.error) accountMsg.textContent = 'Sign-in failed: ' + res.error.message;
  });
}

function saveDisplayName(e) {
  e.preventDefault();
  if (!currentUser) return;
  var user = currentUser;
  var name = displayNameEl.value.trim();
  if (name.length < 2) { accountMsg.textContent = 'Please use at least 2 characters.'; return; }
  accountMsg.textContent = 'Saving…';
  var query = displayName
    ? db.from('profiles').update({ display_name: name }).eq('user_id', user.id)
    : db.from('profiles').insert({ user_id: user.id, display_name: name });
  query.select('display_name').single().then(function(res) {
    if (!currentUser || currentUser.id !== user.id) return;
    if (res.error) {
      accountMsg.textContent = res.error.code === '23505'
        ? 'That name is already taken. Please try another.'
        : 'Not saved: ' + res.error.message;
      return;
    }
    displayName = res.data.display_name;
    renderAccount();
    accountMsg.textContent = 'Saved.';
    loadPoints();
  });
}

function signOut() {
  accountMsg.textContent = '';
  db.auth.signOut();
}

function addDeleteButtons() {
  chatMessages.querySelectorAll('.chat-message').forEach(function(div) {
    var header = div.querySelector('.msg-header');
    if (header && !header.querySelector('.msg-delete')) header.appendChild(makeDeleteButton(div.dataset.msgId));
  });
}

function renderAdmin() {
  if (!IS_ADMIN) return;
  adminSignedOut.style.display = currentUser ? 'none' : 'flex';
  adminNotAdmin.style.display = currentUser && !isAdminUser ? 'flex' : 'none';
  adminSignedIn.style.display = isAdminUser ? 'flex' : 'none';
  adminFooter.style.display = currentUser ? 'flex' : 'none';
  adminWho.textContent = currentUser ? 'Signed in as ' + currentUser.email : '';
  if (currentUser && !isAdminUser) {
    adminNotAdmin.querySelector('.admin-hint').textContent =
      'This account isn\'t an admin yet. In Supabase, add this user id to the admins table: ' + currentUser.id;
  }
}

function sendSignInLink() {
  var email = adminEmail.value.trim();
  if (!email) return;
  adminMsg.textContent = 'Sending…';
  var redirect = window.location.origin + window.location.pathname + '?admin';
  db.auth.signInWithOtp({ email: email, options: { emailRedirectTo: redirect, shouldCreateUser: true } })
    .then(function(res) {
      adminMsg.textContent = res.error ? ('Error: ' + res.error.message) : 'Check your inbox for the sign-in link.';
    });
}

function updateNowPlaying() {
  adminMsg.textContent = 'Saving…';
  db.from('show_state')
    .update({ title: adminTitleEl.value.trim(), artist: adminArtistEl.value.trim(), updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select()
    .then(function(res) {
      if (res.error || !res.data || !res.data.length) {
        adminMsg.textContent = 'Not saved: ' + (res.error ? res.error.message : 'no permission');
      } else {
        adminMsg.textContent = 'Now playing updated.';
        applyShowState(res.data[0]);
        setTimeout(function() { adminMsg.textContent = ''; }, 3000);
      }
    });
}

// ── ZULU POINTS AND SONG REQUESTS ────────────────────────────────
// The database counts, spends and refunds points (supabase/points.sql).
// The page only asks and shows the result.
function loadPoints() {
  if (!displayName) return;
  var user = currentUser;
  db.from('wallets').select('points').eq('user_id', user.id).maybeSingle()
    .then(function(res) {
      if (!currentUser || currentUser.id !== user.id) return;
      if (res.error) { console.warn('ZuluRadio: could not load points', res.error); return; }
      setPoints(res.data ? res.data.points : null);
      loadRequests();
    });
}

function setPoints(value) {
  points = value;
  renderPoints();
}

function renderPoints() {
  pointsBtn.style.display = db && (!currentUser || points !== null) ? '' : 'none';
  pointsBtn.textContent = points === null ? 'Sign in to collect Zulu Points' : points + ' Zulu Points';
  pointsBlock.style.display = points === null ? 'none' : 'flex';
  pointsBalance.textContent = points === null ? '' : points;
  pointsHint.textContent = 'You earn 1 point for every minute you listen to a live show. ' +
    'A song request from the Crate costs ' + REQUEST_COST + '.';
}

function startEarning() {
  setInterval(function() {
    if (!isLive || !isPlaying || remoteAudio.paused || points === null) return;
    var user = currentUser;
    db.rpc('earn_points').then(function(res) {
      if (!currentUser || currentUser.id !== user.id) return;
      if (res.error) { console.warn('ZuluRadio: no point this minute', res.error); return; }
      if (res.data !== null) setPoints(res.data);
    });
  }, 60000);
}

function requestButton(text, onClick) {
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'request-btn';
  btn.textContent = text;
  btn.addEventListener('click', onClick);
  return btn;
}

// The "Request" button under a record. The second click, on a side, confirms.
function requestControls(r) {
  var box = document.createElement('div');
  box.className = 'request-actions';
  function showNote(text) {
    var note = document.createElement('span');
    note.className = 'request-note';
    note.setAttribute('role', 'status');
    note.textContent = text;
    box.replaceChildren(note);
  }
  function send(side) {
    showNote('Sending…');
    var user = currentUser;
    db.rpc('request_song', { p_record_id: r.id, p_side: side }).then(function(res) {
      if (!currentUser || currentUser.id !== user.id) return;
      if (res.error) {
        showNote(res.error.message === 'not_enough_points' ? 'You don\'t have enough points yet.'
          : res.error.code === '23505' ? 'You already requested this one. It\'s waiting for the DJ.'
          : 'Not sent: ' + res.error.message);
        return;
      }
      setPoints(res.data);
      showNote('Requested! You can follow it under Account.');
      loadRequests();
    });
  }
  function reset() { box.replaceChildren(requestButton('Request', ask)); }
  function ask() {
    if (points === null) {
      accountMsg.textContent = currentUser ? 'Choose a name first, then you can request songs.'
                                           : 'Sign in first, then you can request songs.';
      openAccount();
      return;
    }
    if (points < REQUEST_COST) {
      showNote('A request costs ' + REQUEST_COST + ' points. You have ' + points + '.');
      return;
    }
    var price = ' for ' + REQUEST_COST + ' points';
    var choices = r.b
      ? [requestButton('Side A' + price, function() { send('A'); }),
         requestButton('Side B' + price, function() { send('B'); })]
      : [requestButton('Request' + price, function() { send(''); })];
    box.replaceChildren.apply(box, choices.concat(requestButton('Cancel', reset)));
  }
  reset();
  return box;
}

function followRequests() {
  if (requestsChannel) { db.removeChannel(requestsChannel); requestsChannel = null; }
  myRequests.replaceChildren();
  requestQueue.replaceChildren();
  memberList.replaceChildren();
  if (!currentUser) return;
  requestsChannel = db.channel('song_requests')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'song_requests' },
        function() { loadPoints(); if (IS_ADMIN && isAdminUser) loadRequests(); })
    .subscribe();
}

function loadRequests() {
  if (!currentUser) return;
  var user = currentUser;
  if (points !== null) {
    db.from('song_requests').select('*').eq('user_id', user.id)
      .order('created_at', { ascending: false }).limit(10)
      .then(function(res) {
        if (res.error || !currentUser || currentUser.id !== user.id) return;
        showRequests(myRequests, res.data, myRequestItem);
      });
  }
  if (IS_ADMIN && isAdminUser) {
    db.from('song_requests').select('*').eq('status', 'pending')
      .order('created_at', { ascending: true })
      .then(function(res) {
        if (!currentUser || currentUser.id !== user.id) return;
        if (res.error) {
          queueTitle.textContent = 'Song requests are not set up yet';
          return;
        }
        queueTitle.textContent = 'Song requests (' + res.data.length + ')';
        showRequests(requestQueue, res.data, queueItem);
      });
  }
}

function showRequests(list, requests, makeItem) {
  if (requests.length && !crateRecords) loadCrate(); // calls loadRequests() again when ready
  list.replaceChildren.apply(list, requests.map(makeItem));
}

function requestTitle(req) {
  var r = (crateRecords || []).find(function(rec) { return rec.id === req.record_id; });
  if (!r) return 'Record no. ' + req.record_id + (req.side ? ', side ' + req.side : '');
  return r.artist + ': ' + r.a + (r.b ? ' / ' + r.b : '') +
    ' (' + r.label + ', ' + r.size + '"' + (req.side ? ', side ' + req.side : '') + ')';
}

function listItem(text, note) {
  var li = document.createElement('li');
  li.className = 'request-item';
  var main = document.createElement('span');
  main.className = 'request-text';
  main.textContent = text;
  var small = document.createElement('span');
  small.className = 'request-note';
  small.textContent = note;
  li.append(main, small);
  return li;
}

function myRequestItem(req) {
  return listItem(requestTitle(req),
    { pending: 'Waiting', played: 'Played', declined: 'Declined, points returned' }[req.status]);
}

function queueItem(req) {
  var li = listItem(requestTitle(req), 'from ' + req.display_name);
  var actions = document.createElement('div');
  actions.className = 'request-actions';
  function handle(status) {
    actions.querySelectorAll('button').forEach(function(b) { b.disabled = true; });
    db.rpc('handle_request', { p_id: req.id, p_status: status }).then(function(res) {
      adminMsg.textContent = res.error && res.error.message !== 'already_handled'
        ? 'Not saved: ' + res.error.message : '';
      loadPoints();
      loadRequests();
    });
  }
  actions.append(requestButton('Played', function() { handle('played'); }),
                 requestButton('Decline', function() { handle('declined'); }));
  li.appendChild(actions);
  return li;
}

function loadMembers() {
  var user = currentUser;
  db.rpc('admin_members').then(function(res) {
    if (res.error || !currentUser || currentUser.id !== user.id) return;
    membersCount.textContent = 'Members (' + res.data.length + ')';
    memberList.replaceChildren.apply(memberList, res.data.map(function(m) {
      return listItem(m.display_name, 'joined ' + new Date(m.joined_at).toLocaleDateString() +
        ', ' + (m.points === null ? 0 : m.points) + ' points');
    }));
  });
}

// ── EVENT BINDINGS ────────────────────────────────────────────────
function bindEvents() {
  startBtn.addEventListener('click', function() {
    if (!isLive) return;
    if (isPlaying) stopListening();
    else startListening();
  });

  remoteAudio.addEventListener('playing', onAudioPlaying);
  remoteAudio.addEventListener('error', onAudioProblem);
  remoteAudio.addEventListener('ended', onAudioProblem);

  volumeSlider.addEventListener('input', function() {
    remoteAudio.volume = parseFloat(volumeSlider.value);
  });

  crateOpenBtn.addEventListener('click', openCrate);
  crateSearch.addEventListener('input', renderCrate);
  crateLabel.addEventListener('change', renderCrate);
  crateSizes.forEach(function(btn) {
    btn.addEventListener('click', function() { setCrateSize(btn.dataset.size); });
  });
  picksShuffleBtn.addEventListener('click', shufflePicks);

  chatAccountBtn.addEventListener('click', openAccount);
  pointsBtn.addEventListener('click', openAccount);
  googleSignInBtn.addEventListener('click', signInWithGoogle);
  accountSignedIn.addEventListener('submit', saveDisplayName);
  signOutBtn.addEventListener('click', signOut);

  if (IS_ADMIN && db) {
    adminSignInBtn.addEventListener('click', sendSignInLink);
    adminSignOutBtn.addEventListener('click', signOut);
    nowPlayingBtn.addEventListener('click', updateNowPlaying);
    membersBox.addEventListener('toggle', function() { if (membersBox.open && isAdminUser) loadMembers(); });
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
