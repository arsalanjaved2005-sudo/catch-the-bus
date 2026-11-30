{
const ROUNDS = 5, ROUND_SECS = 40, PENALTY = 3;
const CLUE_AT = [0, 8, 16, 26]; // seconds into the round each clue unlocks
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

const ICON = {
  pin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>',
  dir: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7Z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="6" r="3"/><circle cx="12" cy="18" r="3"/><path d="M12 9v6"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 2h2v20H5zM8 3h11l-2.5 4L19 11H8z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0h6V8a3 3 0 0 0-6 0Z"/></svg>',
  bus: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12a3 3 0 0 1 3 3v10a2 2 0 0 1-1 1.7V20a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H7v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.3A2 2 0 0 1 3 16V6a3 3 0 0 1 3-3Zm0 3v5h12V6H6Zm1 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm10 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/></svg>'
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Map: Esri satellite imagery with street and place labels on top.
const map = L.map('map', { zoomControl: false, attributionControl: true, minZoom: 11, maxZoom: 20 }).setView([47.6062, -122.3321], 13);
const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
L.tileLayer(esri + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' }).addTo(map);
const labels = L.layerGroup([
  L.tileLayer(esri + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20 }),
  L.tileLayer(esri + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20 })
]).addTo(map);
map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');

let data = null, game = null, tick = null, layer = L.layerGroup().addTo(map);

const norm = s => String(s || '').toLowerCase().replace(/rapid\s*ride|route|line|\s|-/g, '').replace(/^0+(?=\d)/, '');
const minsAgo = t => Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
const clock = t => new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

async function load() {
  $('bPlay').disabled = true; $('bPlay').textContent = 'Loading buses…';
  try {
    const r = await fetch('data.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
    data.routeSet = new Set(data.routes.map(norm));
    const ago = minsAgo(data.feedTime), stale = ago > 30;
    $('live').querySelector('.dot').classList.toggle('stale', stale);
    $('liveText').textContent = `${data.buses.length} buses on Seattle streets, positions from ${clock(data.feedTime)} (${ago < 1 ? 'just now' : ago + ' min ago'})` + (stale ? '. The refresh job may be paused.' : '');
    $('bPlay').disabled = data.buses.length < 1;
    $('bPlay').textContent = 'Find the first bus';
  } catch (e) {
    $('liveText').textContent = "Couldn't load bus positions. Check your connection and reload.";
    $('bPlay').textContent = 'Try again'; $('bPlay').disabled = false; data = null;
  }
}

// Pick buses with different routes, spread around the city, that we can give good clues for.
function pickBuses() {
  const pool = data.buses.filter(b => b.stops.length >= 2 && b.heading != null);
  const list = (pool.length >= ROUNDS ? pool : data.buses).slice().sort(() => Math.random() - .5);
  const out = [], routes = new Set();
  for (const pass of [1200, 300, 0]) for (const b of list) {
    if (out.length === ROUNDS) break;
    if (out.includes(b) || (pass && routes.has(b.route))) continue;
    if (out.some(o => map.distance([o.lat, o.lon], [b.lat, b.lon]) < pass)) continue;
    out.push(b); routes.add(b.route);
  }
  return out;
}

function start() {
  if (!data) return load();
  const name = $('name').value.trim().slice(0, 16) || 'Player';
  store.set('ctb-name', name);
  game = { name, buses: pickBuses(), i: -1, score: 0, log: [] };
  $('hTotal').textContent = game.buses.length;
  $('start').hidden = true; $('end').hidden = true;
  $('hud').hidden = false; $('tools').hidden = false; $('sheet').hidden = false;
  next();
}

function clueText(b, n) {
  if (n === 0) return ['pin', 'This bus is right here, right now. Zoom in to read the streets.'];
  if (n === 1) return ['dir', `It's heading ${b.dir}.`];
  if (n === 2) return ['stop', `Next stop: ${b.stops[0][0]}` + (b.stops.length > 1 ? `, then ${b.stops[1][0]}.` : '.')];
  return ['flag', b.to ? `Its sign says: ${b.to}.` : (b.desc ? `It runs ${b.desc}.` : 'Last clue: look where the stops lead.')];
}

function renderClues(shown) {
  const b = game.bus;
  $('clues').innerHTML = CLUE_AT.map((at, n) => {
    if (n < shown) { const [ic, t] = clueText(b, n); return `<li class="${n === shown - 1 && n ? 'fresh' : ''}">${ICON[ic]}<span>${esc(t)}</span></li>`; }
    return `<li class="locked">${ICON.lock}<span>Clue unlocks at ${ROUND_SECS - at}s</span></li>`;
  }).join('');
}

function drawBus(showRoute) {
  const b = game.bus;
  layer.clearLayers();
  const html = `<div class="bus">${showRoute ? '' : '<div class="ring"></div>'}<div class="arrow" style="transform:rotate(${b.heading || 0}deg);${game.shown > 1 || showRoute ? '' : 'opacity:0'}"><i></i></div><div class="body">${showRoute ? `<span class="label">${esc(b.route)}</span>` : ICON.bus}</div></div>`;
  if (game.shown > 2 || showRoute) b.stops.forEach((s, k) => {
    L.marker([s[1], s[2]], { interactive: false, icon: L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: `<div class="stop">${k === 0 || showRoute ? `<b>${esc(s[0])}</b>` : ''}</div>` }) }).addTo(layer);
  });
  L.marker([b.lat, b.lon], { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html }) }).addTo(layer);
}

function next() {
  game.i++;
  if (game.i >= game.buses.length) return finish();
  const b = game.bus = game.buses[game.i];
  game.left = ROUND_SECS; game.shown = 1; game.done = false; game.tries = [];
  $('hRound').textContent = game.i + 1; $('hScore').textContent = game.score;
  $('play').hidden = false; $('after').hidden = true;
  $('guess').value = ''; setMsg('Drag and zoom the map to read the streets.');
  renderClues(1); drawBus(false); measure();
  focusBus(17, .9);
  setTimeout(() => { try { $('guess').focus({ preventScroll: true }); } catch {} }, 950);
  clearInterval(tick); tick = setInterval(step, 250); game.last = performance.now(); paint();
}

function step() {
  const now = performance.now();
  game.left -= (now - game.last) / 1000; game.last = now;
  const el = ROUND_SECS - game.left;
  const shown = CLUE_AT.filter(a => el >= a).length;
  if (shown !== game.shown) { game.shown = shown; renderClues(shown); drawBus(false); measure(); }
  if (game.left <= 0) { game.left = 0; end(false); }
  paint();
}

function paint() {
  const f = Math.max(0, game.left / ROUND_SECS);
  $('clockArc').style.strokeDashoffset = (150.8 * (1 - f)).toFixed(1);
  $('clockArc').style.stroke = game.left <= 10 ? '#ff6f59' : '#ffd23f';
  $('clockNum').textContent = Math.ceil(game.left);
  $('clock').classList.toggle('low', game.left <= 10);
}

function setMsg(t, cls = '') { const m = $('msg'); m.textContent = t; m.className = 'msg ' + cls; }

function guess(e) {
  e.preventDefault();
  if (!game || game.done) return;
  const raw = $('guess').value.trim(), g = norm(raw);
  if (!g) return setMsg('Type a route number first.', 'bad');
  if (g === norm(game.bus.route)) return end(true, raw);
  if (!data.routeSet.has(g)) { setMsg(`Metro has no route "${raw.toUpperCase()}". Try again.`, 'bad'); return; }
  game.tries.push(raw.toUpperCase());
  game.left = Math.max(0, game.left - PENALTY);
  setMsg(`Not the ${raw.toUpperCase()}. Minus ${PENALTY} seconds.`, 'bad');
  $('form').classList.remove('shake'); void $('form').offsetWidth; $('form').classList.add('shake');
  $('guess').select();
  if (game.left <= 0) end(false);
}

function end(won, raw) {
  if (game.done) return;
  game.done = true; clearInterval(tick);
  const b = game.bus;
  const pts = won ? 100 + Math.round(900 * game.left / ROUND_SECS) : 0;
  game.score += pts;
  game.log.push({ route: b.route, to: b.to, answer: won ? raw.toUpperCase() : (game.tries.at(-1) || '—'), pts });
  $('hScore').textContent = game.score;
  game.shown = 4; drawBus(true);
  $('rPlate').textContent = b.route; $('rPlate').classList.toggle('missed', !won);
  $('rTitle').textContent = won ? (game.left > 25 ? 'Lightning fast!' : 'You caught it!') : (game.left <= 0 ? 'It got away' : 'Skipped');
  $('rSub').textContent = `Route ${b.route}${b.to ? ' to ' + b.to : ''}, near ${b.stops[0][0]}.`;
  $('rPts').textContent = '+' + pts; $('rPts').classList.toggle('zero', !pts);
  $('bNext').textContent = game.i + 1 >= game.buses.length ? 'See my score' : 'Next bus';
  $('play').hidden = true; $('after').hidden = false; measure();
  const pts2 = [[b.lat, b.lon], ...b.stops.map(s => [s[1], s[2]])];
  map.flyToBounds(pts2, { paddingTopLeft: [50, 90], paddingBottomRight: [50, sheetH() + 30], maxZoom: 17, duration: .8 });
  setTimeout(() => $('bNext').focus({ preventScroll: true }), 300);
}

function finish() {
  clearInterval(tick);
  $('hud').hidden = true; $('tools').hidden = true; $('sheet').hidden = true; layer.clearLayers();
  map.flyTo([47.6062, -122.3321], 12, { duration: 1 });
  const right = game.log.filter(r => r.pts).length;
  $('eScore').textContent = game.score.toLocaleString();
  $('eLine').textContent = `${game.name}, you caught ${right} of ${game.log.length} buses.` + (right === game.log.length ? ' Every single one. You might work for Metro.' : right ? ' Ride more routes and come back.' : ' Seattle has a lot of routes. Try again!');
  $('eRounds').innerHTML = game.log.map(r => `<tr><td><b>${esc(r.route)}</b>${r.to ? ` <span style="color:var(--dim)">to ${esc(r.to)}</span>` : ''}</td><td>${esc(r.answer)}</td><td class="r">${r.pts}</td></tr>`).join('');
  const board = store.get('ctb-board', []);
  const me = { n: game.name, s: game.score, t: Date.now() };
  board.push(me); board.sort((a, b) => b.s - a.s); board.splice(10);
  store.set('ctb-board', board);
  $('eBoard').innerHTML = board.map((r, k) => `<tr class="${r.t === me.t ? 'me' : ''}"><td>${k + 1}</td><td>${esc(r.n)}</td><td class="r">${Number(r.s).toLocaleString()}</td></tr>`).join('');
  $('end').hidden = false; $('end').scrollTop = 0;
}

// Center the bus in the part of the map that the bottom sheet doesn't cover.
function focusBus(z, duration) {
  const b = game.bus, shift = (sheetH() - 70) / 2;
  const c = map.unproject(map.project([b.lat, b.lon], z).add([0, shift]), z);
  map.flyTo(c, z, { duration });
}
const sheetH = () => $('sheet').hidden ? 0 : $('sheet').offsetHeight;
function measure() { document.documentElement.style.setProperty('--sheetH', sheetH() + 'px'); }

$('name').value = store.get('ctb-name', '');
$('bPlay').addEventListener('click', start);
$('bAgain').addEventListener('click', async () => { $('end').hidden = true; $('start').hidden = false; await load(); });
$('form').addEventListener('submit', guess);
$('bSkip').addEventListener('click', () => end(false));
$('bNext').addEventListener('click', next);
$('bCenter').addEventListener('click', () => game && focusBus(Math.max(map.getZoom(), 16), .6));
$('bLabels').addEventListener('click', e => {
  const on = !map.hasLayer(labels);
  on ? labels.addTo(map) : map.removeLayer(labels);
  e.currentTarget.setAttribute('aria-pressed', on);
});
addEventListener('resize', measure);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && game && game.done && !$('after').hidden && document.activeElement !== $('bNext')) next(); });
load();
}
