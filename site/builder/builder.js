// App Builder (preview): build a phone app one section at a time by saying what goes in each section.
// The AI helper (worker/ in this repo) turns plain words into changes. When it is off or out of turns,
// requests are matched to ready-made sections with simple phrase rules instead.
'use strict'; // turn mistakes into visible errors
const $ = id => document.getElementById(id); // find a page element by id
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); // make typed text safe to show (blocks HTML in names)
const uid = () => Math.random().toString(36).slice(2, 9); // random 7-letter id for every app, page and box
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); // keep a number between a and b (box sizes)
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s; // "home" → "Home"
const coarse = matchMedia('(pointer:coarse)').matches; // true on touch screens
const TAP = coarse ? 'Tap' : 'Click'; // right word in tips
const KEY = 'sb-apps-v3', OLDKEY = 'sb-app-v2'; // where apps are saved; old spot gets moved once

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="2" fill="currentColor"/><path d="m4 18 5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  dot: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
};
const NAME = { empty: 'Empty box', hero: 'Title', card: 'Info card', check: 'Checklist', poll: 'Vote', sticker: 'Sticker', space: 'Space', text: 'Text', map: 'Map', list: 'Bus list', quiz: 'Guess game', timer: 'Timer', score: 'Score', stat: 'Live count', button: 'Button', image: 'Photo', rule: 'Smart box', ask: 'Ask AI' };
const CARD = new Set(['map', 'list', 'quiz', 'timer', 'score', 'stat', 'image', 'hero', 'card', 'check', 'poll', 'rule', 'ask']);
// Each page is a grid 4 squares wide. w = squares across, ht = rows tall. Some boxes need room.
const MINW = { map: 2, list: 2, quiz: 4, check: 2, poll: 2, hero: 2, ask: 2 };
if (window.GAMES) for (const t in GAMES.types) MINW[t] = (GAMES.info[t] && GAMES.info[t].minCols) || 4; // most world games need the full width; small data boxes can be 2 wide
Object.assign(MINW, { weather: 2, chart: 2 });
const SMALL = new Set(['timer', 'score', 'stat', 'sticker']);
const SIZES = [['Small', 1, 1], ['Wide', 2, 1], ['Long', 3, 1], ['Full row', 4, 1], ['Tall', 1, 2], ['Big', 2, 2], ['Huge', 4, 2]];
const wOf = x => Math.min(4, Math.max(x.w || 4, MINW[x.type] || 1)), hOf = x => Math.min(3, Math.max(x.ht || 1, 1));
const glow = new Set();

// ---------- Project state ----------
let state = null, sel = null, undoStack = []; // your whole app; the selected box; saved copies for undo
const justAdded = new Set(); // new boxes, so they pop in and scroll into view
const scrById = id => state.screens.find(s => s.id === id); // find a page by its id
const cur = () => scrById(state.cur) || state.screens[0]; // the page you're looking at
const home = () => state.screens[0]; // the first page
const findSec = id => { for (const s of state.screens) { const x = s.sections.find(x => x.id === id); if (x) return x; } return null; }; // find a box by id, on any page
const emptySec = () => ({ id: uid(), type: 'empty' }); // a new empty box

// a new page: a name and 2 empty boxes
function blankScreen(title) { return { id: uid(), title: cap(title || 'Screen ' + (state.screens.length + 1)), sections: [emptySec(), emptySec()] }; }
let saveT = null; // the save timer
// save your app in this browser; waits 300 ms so fast typing saves once
function save(now) {
  clearTimeout(saveT);
  const go = () => {
    if (shared) return; // a shared link you're just viewing never saves
    try { const all = allApps(); state.id = state.id || uid(); state.at = Date.now(); all[state.id] = state; localStorage.setItem(KEY, JSON.stringify(all)); $('saved').textContent = state.room ? 'Building together' : 'Saved on this device'; window.Together && Together.changed(); }
    catch { // storage full (usually big photos): warn instead of failing quietly
      $('saved').textContent = 'Not saved: too big'; toast('This app is too big to save on this device. Try a smaller photo.'); }
  };
  now ? go() : (saveT = setTimeout(go, 300));
}
// read every saved app; moves an app from the old spot once
function allApps() {
  let all = {}; try { all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  try { const old = JSON.parse(localStorage.getItem(OLDKEY)); if (old && old.v === 2) { old.id = old.id || uid(); all[old.id] = old; localStorage.setItem(KEY, JSON.stringify(all)); localStorage.removeItem(OLDKEY); } } catch {}
  return all;
}
const recentApps = () => Object.values(allApps()).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 4); // newest 4, for "Keep building"
// before a change, keep a full copy of the app (last 60 only)
function checkpoint() { undoStack.push(JSON.stringify(state)); if (undoStack.length > 60) undoStack.shift(); }
// put the last copy back; the chat and step list stay as they are
function undo() {
  if (!undoStack.length) { toast('Nothing to undo yet.'); return false; }
  const chat = state.chat, steps = state.steps; state = JSON.parse(undoStack.pop()); state.chat = chat; state.steps = steps;
  if (sel && !findSec(sel)) sel = null; // the selected box is gone? select nothing
  editor.reset(); render(); save(); return true;
}

// ---------- Live bus data (published by this repo's GitHub job) ----------
// live buses for every box that needs them
const Live = {
  data: null, err: false, subs: new Set(), timer: null,
  // a box signs up; the first one starts loading, then every 2 min
  sub(fn) { this.subs.add(fn); if (!this.timer) { this.load(); this.timer = setInterval(() => this.load(), 120000); } else if (this.data || this.err) setTimeout(fn); return () => this.subs.delete(fn); },
  // fetch data.json (made by a GitHub job), then tell every box to redraw
  async load() {
    try { const r = await fetch('../data.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; this.data = await r.json(); this.err = false; }
    catch { this.err = true; }
    this.subs.forEach(fn => fn());
  },
  // how old the data is: "just now", "3 min ago"
  ago() { return this.data ? Math.max(0, Math.round((Date.now() / 1000 - this.data.feedTime) / 60)) : null; },
  agoText() { const a = this.ago(); return a == null ? '' : a < 1 ? 'just now' : a + ' min ago'; },
  buses(route) { const all = this.data ? this.data.buses : []; return route ? all.filter(b => normRoute(b.route) === normRoute(route)) : all; },
  // all buses, or just one route (above); the busiest route now, 44 if none (below)
  topRoute() { const n = {}; for (const b of this.buses()) n[b.route] = (n[b.route] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || '44'; }
};
// "Route 044", "44", "rapid ride 44" all match
const normRoute = s => String(s || '').toLowerCase().replace(/rapid\s*ride|route|line|\s|-/g, '').replace(/^0+(?=\d)/, '');
const DOWNTOWN = [47.6062, -122.3321]; // used when we don't know where you are
// distance between two map points
function meters(a, b) { const R = 6371e3, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
// "350 m" or "1.2 mi"
const distText = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1609).toFixed(1) + ' mi';
// black or white text, whichever reads better on that colour
function textOn(hex) { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); if (!m) return '#fff'; const [r, g, b] = m.slice(1).map(x => parseInt(x, 16)); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff'; }

// ---------- Map tiles ----------
const TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const MAPSTYLE = {
  satellite: () => [L.tileLayer(TILE + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20, attribution: 'Imagery &copy; Esri, Maxar' }),
    L.tileLayer(TILE + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20 }),
    L.tileLayer(TILE + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20 })],
  streets: () => [L.tileLayer(TILE + 'World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20, attribution: 'Map &copy; Esri' })],
  dark: () => [L.tileLayer(TILE + 'Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 20, attribution: 'Map &copy; Esri' }),
    L.tileLayer(TILE + 'Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 20 })]
};
const HEIGHTS = [180, 240, 300, 380, 460];
const busIcon = (bus, x, on) => {
  const h = Math.round(22 * (x.busSize || 1)), label = h >= 16, w = label ? Math.max(h, Math.round(bus.route.length * h * .42 + h * .6)) : h, c = x.busColor || '#ffd23f';
  return L.divIcon({ className: '', iconSize: [w, h], iconAnchor: [w / 2, h / 2], html: `<div class="busDot${on ? ' on' : ''}" style="--bc:${esc(c)};color:${textOn(c)};font-size:${Math.round(h * .5)}px">${label ? esc(bus.route) : ''}</div>` });
};

// ---------- Colour themes ----------
const PALVARS = ['--accent', '--aInk', '--sBg', '--gbg', '--card', '--sInk', '--sDim', '--hBg', '--hInk', '--cLine'];
const PALS = {
  classic: { name: 'Classic', sw: ['#2f5bea', '#ff5d8f', '#ffd166'] },
  ocean: { name: 'Ocean', sw: ['#0077b6', '#90e0ef', '#eaf6fb'], '--accent': '#0077b6', '--sBg': '#eaf6fb', '--hBg': '#0077b6', '--hInk': '#fff' },
  forest: { name: 'Forest', sw: ['#2d6a4f', '#95d5b2', '#eef6f0'], '--accent': '#2d6a4f', '--sBg': '#eef6f0', '--hBg': '#2d6a4f', '--hInk': '#fff' },
  candy: { name: 'Candy', sw: ['#ff5d8f', '#c77dff', '#fff0f6'], '--accent': '#d6336c', '--sBg': '#fff0f6', '--hBg': '#c77dff', '--hInk': '#fff' },
  sunset: { name: 'Sunset', sw: ['#f77f00', '#ffba08', '#fff3e6'], '--accent': '#e85d04', '--sBg': '#fff3e6', '--hBg': '#f77f00', '--hInk': '#fff' },
  night: { name: 'Night', sw: ['#10131c', '#8b5cf6', '#1b2030'], '--accent': '#8b5cf6', '--sBg': '#10131c', '--card': '#1b2030', '--sInk': '#f1f3f8', '--sDim': '#a3abc2', '--hBg': '#1b2030', '--hInk': '#fff', '--cLine': '#2c3347' }
};
// Looks (styles). Dark (pulse) comes first: every new app starts dark. Light (serious) and Bubbly (goofy) use the colours above;
// Dark, Bright and Glass have their own colour sets (see looks.css).
const LOOKS = [['pulse', '🖤', 'Dark'], ['glass', '🫧', 'Glass'], ['bright', '🎨', 'Bright'], ['goofy', '🎈', 'Bubbly'], ['serious', '☀️', 'Light']];
const DARK = '#0b0d12';
const LOOK_PALS = {
  // Pulse: dark mode, one calm accent colour
  pulse: {
    mono: { name: 'Mono', sw: [DARK, '#e8ebf2', '#5b6375'], '--accent': '#e8ebf2', '--aInk': DARK },
    mint: { name: 'Mint', sw: [DARK, '#3ddc97', '#1b2a24'], '--accent': '#3ddc97', '--aInk': DARK },
    ice: { name: 'Ice', sw: [DARK, '#5ac8fa', '#17242e'], '--accent': '#5ac8fa', '--aInk': DARK },
    violet: { name: 'Violet', sw: [DARK, '#a99bff', '#211d33'], '--accent': '#a99bff', '--aInk': DARK },
    ember: { name: 'Ember', sw: [DARK, '#ff8a5b', '#2e1d16'], '--accent': '#ff8a5b', '--aInk': DARK },
    lime: { name: 'Lime', sw: [DARK, '#c6f432', '#252c12'], '--accent': '#c6f432', '--aInk': DARK },
    gold: { name: 'Gold', sw: [DARK, '#f2c94c', '#2b2614'], '--accent': '#f2c94c', '--aInk': DARK },
    oled: { name: 'Pure black', sw: ['#000', '#ffffff', '#111'], '--accent': '#ffffff', '--aInk': '#000', '--sBg': '#000', '--hBg': '#000', '--card': '#0d0d0f', '--cLine': '#1f1f24' }
  },
  // Bright: bold, cartoony, chunky
  bright: {
    pop: { name: 'Pop', sw: ['#fff7e8', '#ff5d8f', '#58cc02'], '--accent': '#ff5d8f' },
    grass: { name: 'Grass', sw: ['#f2fbe8', '#58cc02', '#1cb0f6'], '--accent': '#58cc02', '--sBg': '#f2fbe8' },
    sky: { name: 'Sky', sw: ['#eaf6ff', '#1cb0f6', '#ffc800'], '--accent': '#1cb0f6', '--sBg': '#eaf6ff' },
    grape: { name: 'Grape', sw: ['#f5efff', '#8b5cf6', '#ff9600'], '--accent': '#8b5cf6', '--sBg': '#f5efff' },
    dark: { name: 'Dark', sw: ['#131f24', '#58cc02', '#37464f'], '--accent': '#58cc02', '--sBg': '#131f24', '--card': '#1c2b33', '--sInk': '#f1f7fb', '--sDim': '#9fb3bf', '--hBg': '#131f24', '--hInk': '#fff', '--cLine': '#000' }
  },
  // Glass: see-through cards on a colourful sky
  glass: {
    sky: { name: 'Sky', sw: ['#7ec8ff', '#a78bfa', '#f9a8d4'], '--gbg': 'linear-gradient(170deg,#7ec8ff 0%,#a78bfa 55%,#f9a8d4 100%)', '--accent': '#5b3fd6' },
    sunset: { name: 'Sunset', sw: ['#ffb36b', '#ff6f91', '#845ec2'], '--gbg': 'linear-gradient(170deg,#ffb36b 0%,#ff6f91 50%,#845ec2 100%)', '--accent': '#c2185b' },
    aurora: { name: 'Aurora', sw: ['#43e97b', '#38f9d7', '#4361ee'], '--gbg': 'linear-gradient(170deg,#43e97b 0%,#38c9d7 45%,#4361ee 100%)', '--accent': '#1c4fd8' },
    night: { name: 'Night', sw: ['#0f1535', '#3a2f7a', '#0b0d12'], '--gbg': 'linear-gradient(170deg,#0f1535 0%,#2a2366 55%,#0b0d12 100%)', '--accent': '#a99bff' },
    deep: { name: 'Deep sea', sw: ['#04161f', '#0b4f6c', '#01a7c2'], '--gbg': 'linear-gradient(170deg,#01303f 0%,#0b4f6c 50%,#04161f 100%)', '--accent': '#38d6f0' }
  }
};
const palsFor = theme => LOOK_PALS[theme] || PALS;
const palOf = (theme, pal) => { const P = palsFor(theme); return P[pal] || P[Object.keys(P)[0]]; };

// ---------- Section types ----------
const FILL = { 'Map with live buses': 'Make this a map with live buses', 'Bus list': 'Make this a list of buses near me', 'Button': 'Make this a button that goes to a new page', 'Text': 'Make this text', 'Live count': 'Make this a live count of buses', 'Guess game': 'Make this a guess the bus game', 'Score': 'Make this a score', 'Timer': 'Make this a 30 second timer' };
const TYPES = {
  empty: {
    mount(el, x, scr) {
      return {
        update() {
          if (el.dataset.k === state.theme) return; el.dataset.k = state.theme;
          const opts = state.theme === 'goofy' ? ['Guess game', 'Map with live buses', 'Score', 'Timer', 'Button'] : ['Map with live buses', 'Bus list', 'Button', 'Text', 'Live count'];
          el.innerHTML = `<p><b>Empty box</b><span>${TAP} here and tell me what goes in it, or pick one:</span></p><div class="fillChips">${opts.map(o => `<button type="button">${o}</button>`).join('')}</div>`;
          el.querySelectorAll('.fillChips button').forEach(b => b.onclick = e => { e.stopPropagation(); sel = x.id; run(FILL[b.textContent]); });
        }
      };
    }
  },
  hero: {
    mount(el, x, scr) {
      el.innerHTML = `<div class="emo"></div><h2 data-ph="${TAP} to name your app"></h2><p data-ph="Say what it does in one line"></p>`;
      const emo = el.querySelector('.emo'), h = el.querySelector('h2'), p = el.querySelector('p');
      editable(h, x.id, 'title', scr); editable(p, x.id, 'text', scr);
      return { update(x) { emo.textContent = x.emoji || ''; emo.hidden = !x.emoji; setText(h, x.title); setText(p, x.text); el.style.background = x.color || ''; el.style.color = x.color ? textOn(x.color) : ''; } };
    }
  },
  text: {
    mount(el, x, scr) {
      el.dataset.ph = `${TAP} to write something`; editable(el, x.id, 'text', scr);
      return { update(x) { setText(el, x.text); el.style.setProperty('--sz', x.sz || 1); x.color ? el.style.setProperty('--tc', x.color) : el.style.removeProperty('--tc'); el.style.textAlign = x.align || ''; } };
    }
  },
  map: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="mapEl"></div><div class="liveChip" hidden></div><button class="mapBtn" type="button">Near me</button>';
      const mapEl = el.firstChild, chip = el.querySelector('.liveChip');
      const map = L.map(mapEl, { zoomControl: false, attributionControl: true, maxZoom: 20 }).setView([x.lat, x.lon], x.zoom);
      map.attributionControl.setPrefix(false);
      const layer = L.layerGroup().addTo(map);
      let tiles = [], style = null, last = {}, unsub = null, sheet = null, focus = null, me = null;
      const ro = new ResizeObserver(() => map.invalidateSize()); ro.observe(mapEl);
      map.on('moveend', () => {
        scr.emit('mapmove');
        const xx = findSec(x.id); if (!xx || scr.mode !== 'edit') return;
        const c = map.getCenter(); xx.lat = +c.lat.toFixed(5); xx.lon = +c.lng.toFixed(5); xx.zoom = map.getZoom(); last.view = xx.lat + ',' + xx.lon + ',' + xx.zoom; save();
      });
      map.on('click', () => closeSheet());
      const closeSheet = () => { if (sheet) sheet.remove(); sheet = null; if (focus) { focus = null; draw(); } };
      const openSheet = bus => {
        focus = bus.id; draw();
        if (!sheet) { sheet = document.createElement('div'); sheet.className = 'sheet'; el.append(sheet); }
        sheet.innerHTML = `<div class="plate" style="background:${esc((findSec(x.id) || x).busColor || '#ffd23f')}">${esc(bus.route)}</div><div class="info"><b>Route ${esc(bus.route)}${bus.to ? ' to ' + esc(bus.to) : ''}</b>${bus.dir ? 'Heading ' + esc(bus.dir) + '. ' : ''}${bus.stops[0] ? 'Next stop: ' + esc(bus.stops[0][0]) + '.' : ''}</div><button class="x" type="button" aria-label="Close">${ICON.x}</button>`;
        sheet.querySelector('.x').onclick = e => { e.stopPropagation(); closeSheet(); };
      };
      const draw = () => {
        const xx = findSec(x.id) || x;
        layer.clearLayers();
        if (!xx.buses) { chip.hidden = true; return; }
        chip.hidden = false;
        if (!Live.data) { chip.className = 'liveChip stale'; chip.innerHTML = '<i></i>' + (Live.err ? "Couldn't load live buses" : 'Loading live buses…'); return; }
        const list = Live.buses(xx.route);
        chip.className = 'liveChip' + (Live.ago() > 30 ? ' stale' : '');
        chip.innerHTML = `<i></i>${list.length ? `${list.length} ${xx.route ? 'route ' + esc(xx.route) + ' ' : ''}buses live` : `No ${xx.route ? 'route ' + esc(xx.route) + ' ' : ''}buses right now`} · ${Live.agoText()}`;
        for (const bus of list) {
          const m = L.marker([bus.lat, bus.lon], { icon: busIcon(bus, xx, bus.id === focus), zIndexOffset: bus.id === focus ? 1000 : 0 }).addTo(layer);
          m.on('click', e => { L.DomEvent.stopPropagation(e); openSheet(bus); markDid('map'); });
        }
      };
      el.querySelector('.mapBtn').onclick = e => {
        e.stopPropagation();
        locate(pos => { if (me) me.remove(); me = L.circleMarker(pos, { radius: 8, color: '#fff', weight: 3, fillColor: '#2f7bff', fillOpacity: 1 }).addTo(map); map.setView(pos, 15); });
      };
      const api = {
        update(x) {
          el.style.setProperty('--mh', HEIGHTS[x.h ?? 2] + 'px');
          const st = MAPSTYLE[x.style] ? x.style : 'satellite';
          if (st !== style) { tiles.forEach(t => map.removeLayer(t)); tiles = MAPSTYLE[st](); tiles.forEach(t => t.addTo(map)); style = st; }
          const view = x.lat + ',' + x.lon + ',' + x.zoom;
          if (last.view !== view) { map.setView([x.lat, x.lon], x.zoom); last.view = view; }
          const bk = [x.buses, x.busSize, x.busColor, x.route].join('|');
          if (bk !== last.bus) { last.bus = bk; if (x.buses && !unsub) unsub = Live.sub(draw); draw(); }
        },
        center() { const c = map.getCenter(); return [c.lat, c.lng]; },
        show(bus) { const xx = findSec(x.id) || x; if (!xx.buses) { xx.buses = true; api.update(xx); } map.setView([bus.lat, bus.lon], Math.max(map.getZoom(), 15)); openSheet(bus); el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); },
        destroy() { ro.disconnect(); unsub && unsub(); map.remove(); }
      };
      return api;
    }
  },
  list: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="lh"><span class="lt"></span><small></small></div><div class="rows"></div>';
      const rows = el.querySelector('.rows'), lt = el.querySelector('.lt'), small = el.querySelector('small');
      const paint = () => {
        const xx = findSec(x.id) || x, route = xx.route || null, limit = xx.limit || 5;
        const mapI = scr.firstOf('map'), ref = scr.userLoc || (mapI ? mapI.center() : DOWNTOWN);
        lt.textContent = xx.label || (route ? `Route ${route} buses near you` : 'Buses near you');
        small.textContent = Live.data ? Live.agoText() : '';
        if (!Live.data) { rows.innerHTML = `<div class="empty">${Live.err ? "Couldn't load live buses." : 'Loading live buses…'}</div>`; return; }
        const list = Live.buses(route).map(b => [b, meters(ref, [b.lat, b.lon])]).sort((a, b) => a[1] - b[1]).slice(0, limit);
        if (!list.length) { rows.innerHTML = `<div class="empty">No ${route ? 'route ' + esc(route) + ' ' : ''}buses running right now.</div>`; return; }
        rows.innerHTML = list.map(([b, d]) => `<button class="row" type="button" data-id="${esc(b.id)}"><span class="plate">${esc(b.route)}</span><span class="ri"><b>${b.to ? 'To ' + esc(b.to) : 'Route ' + esc(b.route)}</b><span>${b.stops[0] ? 'Next stop: ' + esc(b.stops[0][0]) : ''}</span></span><span class="dist">${distText(d)}</span></button>`).join('');
        rows.querySelectorAll('.row').forEach(r => r.onclick = e => {
          const bus = Live.buses().find(b => b.id === r.dataset.id); if (!bus) return;
          markDid('list'); const m = scr.firstOf('map');
          if (m) { e.stopPropagation(); m.show(bus); } else toast(`Route ${bus.route}${bus.to ? ' to ' + bus.to : ''}: ${bus.stops.map(s => s[0]).slice(0, 3).join(' → ')}`);
        });
      };
      const unsub = Live.sub(paint), off = scr.on('mapmove', paint), off2 = scr.on('located', paint);
      let key = null;
      return { update(x) { const k = [x.route, x.limit, x.label].join('|'); if (k !== key) { key = k; paint(); } }, destroy() { unsub(); off(); off2(); } };
    }
  },
  quiz: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="qHead"><span>Guess the bus</span><small></small></div><div class="qMap"><div class="mapEl"></div></div><div class="qBody"></div>';
      const mapEl = el.querySelector('.mapEl'), head = el.querySelector('small'), body = el.querySelector('.qBody');
      const map = L.map(mapEl, { zoomControl: false, attributionControl: true, maxZoom: 20 }).setView(DOWNTOWN, 16);
      map.attributionControl.setPrefix(false);
      MAPSTYLE.satellite().forEach(t => t.addTo(map));
      const ro = new ResizeObserver(() => map.invalidateSize()); ro.observe(mapEl);
      const layer = L.layerGroup().addTo(map), ROUNDS = 5;
      let g = null;
      const newGame = () => {
        const pool = Live.buses().filter(b => b.stops && b.stops.length).sort(() => Math.random() - .5), used = new Set(), picks = [];
        for (const b of pool) { if (picks.length === ROUNDS) break; if (!used.has(b.route)) { used.add(b.route); picks.push(b); } }
        g = { picks, i: 0, right: 0 }; round();
      };
      const round = () => {
        layer.clearLayers();
        if (!g.picks.length) { body.innerHTML = `<div class="qEnd"><p>${Live.err ? "Couldn't load live buses." : 'Loading live buses…'}</p></div>`; return; }
        if (g.i >= g.picks.length) {
          head.textContent = '';
          body.innerHTML = `<div class="qEnd"><div class="big">${g.right} / ${g.picks.length}</div><p>${g.right === g.picks.length ? 'Perfect! You know your buses.' : g.right ? 'Nice spotting.' : 'Tricky one. Try again?'}</p><button class="qNext" type="button">Play again</button></div>`;
          body.querySelector('.qNext').onclick = e => { e.stopPropagation(); newGame(); }; return;
        }
        const bus = g.picks[g.i];
        const opts = [...new Set(Live.buses().map(b => b.route))].filter(r => r !== bus.route).sort(() => Math.random() - .5).slice(0, 3).concat(bus.route).sort(() => Math.random() - .5);
        head.textContent = `Round ${g.i + 1} of ${g.picks.length} · ${g.right} right`;
        map.setView([bus.lat, bus.lon], 16);
        L.marker([bus.lat, bus.lon], { icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: '<div class="busDot" style="--bc:#ffd23f"></div>' }) }).addTo(layer);
        body.innerHTML = `<div class="qAsk">A real bus on the road right now${bus.dir ? ', heading ' + esc(bus.dir) : ''}${bus.stops[0] ? '. Next stop: ' + esc(bus.stops[0][0]) : ''}. Which route is it?</div><div class="opts">${opts.map(o => `<button type="button">${esc(o)}</button>`).join('')}</div>`;
        let answered = false;
        body.querySelectorAll('.opts button').forEach(b => b.onclick = e => {
          e.stopPropagation(); if (answered) return; answered = true;
          const ok = b.textContent === bus.route;
          b.classList.add(ok ? 'right' : 'wrong');
          body.querySelectorAll('.opts button').forEach(o => { if (o.textContent === bus.route) o.classList.add('right'); });
          if (ok) { g.right++; scr.emit('point', 1); } markDid('quiz');
          const nx = document.createElement('button'); nx.className = 'qNext'; nx.type = 'button'; nx.textContent = g.i + 1 < g.picks.length ? 'Next bus' : 'See my score';
          nx.onclick = ev => { ev.stopPropagation(); g.i++; round(); }; body.append(nx);
        });
      };
      const unsub = Live.sub(() => { if (!g || !g.picks.length) newGame(); });
      return { update() {}, destroy() { unsub(); ro.disconnect(); map.remove(); } };
    }
  },
  timer: {
    mount(el, x, scr) {
      el.innerHTML = '<svg class="tRing" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><circle cx="24" cy="24" r="20" class="on" pathLength="100"/></svg><div class="tl"><span class="lbl"></span><span class="big"></span><div class="bar"><i></i></div></div><div class="ctrls"><button class="go" type="button"></button><button class="soft rs" type="button">Reset</button></div>';
      const num = el.querySelector('.big'), bar = el.querySelector('.bar i'), go = el.querySelector('.go'), ring = el.querySelector('.tRing .on');
      let secs = x.secs, left = x.secs, iv = null;
      const paint = () => {
        num.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
        bar.style.transform = `scaleX(${secs ? left / secs : 0})`; ring.style.strokeDashoffset = 100 - (secs ? left / secs * 100 : 0);
        go.textContent = iv ? 'Pause' : left === secs ? 'Start' : left ? 'Go' : 'Again';
        el.classList.toggle('done', left === 0);
      };
      const stop = () => { clearInterval(iv); iv = null; };
      go.onclick = e => { e.stopPropagation(); markDid('timer'); if (iv) { stop(); return paint(); } if (!left) left = secs; iv = setInterval(() => { left = Math.max(0, left - 1); if (!left) stop(); paint(); }, 1000); paint(); };
      el.querySelector('.rs').onclick = e => { e.stopPropagation(); stop(); left = secs; paint(); };
      return {
        update(x) { el.querySelector('.lbl').textContent = x.label || 'Timer'; el.style.setProperty('--bcol', x.color || ''); el.style.setProperty('--sz', x.sz || 1); if (x.secs !== secs) { stop(); secs = left = x.secs; } paint(); },
        start() { if (!iv) go.click(); }, left: () => left, destroy: stop
      };
    }
  },
  score: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="tl"><span class="lbl"></span><span class="big">0</span></div><div class="ctrls"><button class="soft dn" type="button" aria-label="Minus one">−1</button><button class="up" type="button" aria-label="Plus one">+1</button></div>';
      const num = el.querySelector('.big'); let v = 0;
      const step = () => (findSec(x.id) || x).step || 1;
      const set = d => { v = Math.max(0, v + d); scr.emit('scored'); num.textContent = v; num.classList.remove('bump'); void num.offsetWidth; num.classList.add('bump'); };
      el.querySelector('.up').onclick = e => { e.stopPropagation(); set(step()); markDid('score'); };
      el.querySelector('.dn').onclick = e => { e.stopPropagation(); set(-step()); };
      const off = scr.on('point', n => set(n * step()));
      return { update(x) { el.querySelector('.lbl').textContent = x.label || 'Score'; el.style.setProperty('--bcol', x.color || ''); el.style.setProperty('--sz', x.sz || 1); }, value: () => v, destroy: off };
    }
  },
  stat: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="tl"><span class="lbl"></span><span class="big">…</span><span class="sub"></span></div>';
      const num = el.querySelector('.big'), sub = el.querySelector('.sub'); let route = null;
      const paint = () => {
        if (!Live.data) { num.textContent = '…'; sub.textContent = Live.err ? "Couldn't load live data" : 'Loading live data'; return; }
        num.textContent = Live.buses(route).length; sub.textContent = 'King County Metro · ' + Live.agoText();
      };
      const unsub = Live.sub(paint);
      return { update(x) { route = x.route || null; el.querySelector('.lbl').textContent = x.label || (route ? `Route ${route} buses running now` : 'Buses running in Seattle now'); el.style.setProperty('--bcol', x.color || ''); el.style.setProperty('--sz', x.sz || 1); paint(); }, destroy: unsub };
    }
  },
  button: {
    mount(el, x, scr) {
      const btn = document.createElement('button'); btn.className = 'appBtn'; btn.type = 'button'; el.append(btn);
      btn.addEventListener('click', e => { if (scr.mode === 'edit' && scr.preSel !== x.id) return; e.stopPropagation(); markDid('button'); scr.follow((findSec(x.id) || x).to); });
      return { update(x) { btn.innerHTML = (x.to === 'back' ? ICON.back : '') + `<span>${esc(x.label || 'Next')}</span>` + (x.to === 'back' ? '' : ICON.arrow); btn.style.setProperty('--bcol', x.color || ''); btn.style.setProperty('--btxt', x.color ? textOn(x.color) : ''); btn.style.setProperty('--sz', x.sz || 1); } };
    }
  },
  card: {
    mount(el, x, scr) {
      el.innerHTML = `<div class="emo"></div><h3 data-ph="${TAP} to write a title"></h3><p data-ph="Write something here"></p>`;
      const emo = el.querySelector('.emo'), h = el.querySelector('h3'), p = el.querySelector('p');
      editable(h, x.id, 'title', scr); editable(p, x.id, 'text', scr);
      return { update(x) { emo.textContent = x.emoji || ''; emo.hidden = !x.emoji; setText(h, x.title); setText(p, x.text); el.classList.toggle('tinted', !!x.color); el.style.setProperty('--bcol', x.color || ''); el.style.setProperty('--btxt', x.color ? textOn(x.color) : ''); } };
    }
  },
  check: {
    mount(el, x, scr) {
      el.innerHTML = `<h3 data-ph="${TAP} to name your list"></h3><div class="items"></div><button class="addItem" type="button">＋ Add a thing</button>`;
      const h = el.querySelector('h3'), items = el.querySelector('.items'), ticked = new Set(); let key = null;
      editable(h, x.id, 'title', scr);
      el.querySelector('.addItem').onclick = e => { e.stopPropagation(); const xx = findSec(x.id); checkpoint(); xx.items.push(''); save(); key = null; draw(xx); items.querySelector('.ci:last-child .it').focus(); };
      const draw = xx => {
        const k = xx.items.length + scr.mode; if (k === key && items.contains(document.activeElement)) return; key = k;
        items.innerHTML = xx.items.map((t, i) => `<div class="ci${ticked.has(i) ? ' on' : ''}"><button class="box" type="button" aria-label="Tick"></button><span class="it" data-ph="Something to do">${esc(t)}</span><button class="del" type="button" aria-label="Remove">✕</button></div>`).join('');
        items.querySelectorAll('.ci').forEach((row, i) => {
          row.querySelector('.box').onclick = e => { e.stopPropagation(); ticked.has(i) ? ticked.delete(i) : ticked.add(i); row.classList.toggle('on'); markDid('check'); if (ticked.size === xx.items.length && xx.items.length) toast('All done! 🎉'); };
          const it = row.querySelector('.it');
          if (scr.mode === 'edit') {
            it.contentEditable = 'true';
            it.oninput = () => { const y = findSec(x.id); y.items[i] = it.innerText.trim(); save(); };
            it.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); el.querySelector('.addItem').click(); } };
          }
          row.querySelector('.del').onclick = e => { e.stopPropagation(); const y = findSec(x.id); checkpoint(); y.items.splice(i, 1); ticked.clear(); save(); key = null; draw(y); };
        });
      };
      return { update(xx) { setText(h, xx.title); el.style.setProperty('--bcol', xx.color || ''); draw(xx); } };
    }
  },
  poll: {
    mount(el, x, scr) {
      el.innerHTML = `<h3 data-ph="${TAP} to write your question"></h3><div class="opts2"></div><button class="addItem" type="button">＋ Add a choice</button><p class="pollNote">Tap a choice to vote. Votes count on this phone.</p>`;
      const h = el.querySelector('h3'), box = el.querySelector('.opts2'); let votes = [], mine = -1, key = null;
      editable(h, x.id, 'question', scr);
      el.querySelector('.addItem').onclick = e => { e.stopPropagation(); const xx = findSec(x.id); checkpoint(); xx.options.push(''); save(); key = null; draw(xx); box.querySelector('.opt:last-child .ot').focus(); };
      const bars = () => { const tot = votes.reduce((a, b) => a + b, 0); box.querySelectorAll('.opt').forEach((o, i) => { const pc = tot ? Math.round(votes[i] / tot * 100) : 0; o.querySelector('.fill').style.width = pc + '%'; o.querySelector('.pc').textContent = tot ? `${votes[i]} · ${pc}%` : ''; o.classList.toggle('mine', i === mine); }); };
      const draw = xx => {
        while (votes.length < xx.options.length) votes.push(0);
        const k = xx.options.length + scr.mode; if (k === key && box.contains(document.activeElement)) return; key = k;
        box.innerHTML = xx.options.map(o => `<div class="opt" role="button" tabindex="0"><span class="fill"></span><span class="ot" data-ph="A choice">${esc(o)}</span><span class="pc"></span></div>`).join('');
        box.querySelectorAll('.opt').forEach((o, i) => {
          const ot = o.querySelector('.ot');
          if (scr.mode === 'edit') { ot.contentEditable = 'true'; ot.oninput = () => { findSec(x.id).options[i] = ot.innerText.trim(); save(); }; ot.onkeydown = e => e.stopPropagation(); ot.onclick = e => e.stopPropagation(); }
          o.onclick = e => { e.stopPropagation(); votes[i]++; mine = i; bars(); markDid('poll'); };
        });
        bars();
      };
      return { update(xx) { setText(h, xx.question); el.style.setProperty('--bcol', xx.color || ''); draw(xx); } };
    }
  },
  sticker: {
    mount(el, x, scr) {
      el.onclick = () => { el.classList.remove('boing'); void el.offsetWidth; el.classList.add('boing'); markDid('sticker'); };
      return { update(x) { el.textContent = x.emoji || '⭐'; el.style.setProperty('--sz', x.sz || 1); } };
    }
  },
  space: { mount(el) { el.innerHTML = '<i></i>'; return { update() {} }; } },
  // Smart box: watches live data (or a score or timer) and shows a different message for each case.
  rule: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="rEmo"></div><div class="rSay"></div><div class="rVal"></div>';
      const emo = el.querySelector('.rEmo'), sayEl = el.querySelector('.rSay'), val = el.querySelector('.rVal');
      const read = xx => {
        const src = xx.source || 'count', route = xx.route || null, rt = route ? `route ${route} ` : '';
        if (src === 'hour') { const d = new Date(); return [d.getHours(), 'Time: ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })]; }
        if (src === 'score') { const t = scr.firstOf('score'); return t ? [t.value(), 'Score: ' + t.value()] : [null, 'Put a score on this page']; }
        if (src === 'timer') { const t = scr.firstOf('timer'); return t ? [t.left(), t.left() + ' seconds left'] : [null, 'Put a timer on this page']; }
        if (window.LIVEDATA && LIVEDATA.has(src)) return LIVEDATA.peek(src, xx.place, xx.units);
        if (!Live.data) return [null, Live.err ? "Couldn't load live buses" : 'Loading live buses…'];
        const list = Live.buses(route);
        if (src === 'count') return [list.length, `${list.length} ${rt}buses running`];
        const mapI = scr.firstOf('map'), ref = scr.userLoc || (mapI ? mapI.center() : DOWNTOWN);
        const near = list.map(b => [b, meters(ref, [b.lat, b.lon])]).sort((a, b) => a[1] - b[1]);
        if (!near.length) return [null, `No ${rt}buses running right now`];
        if (src === 'distance') return [Math.round(near[0][1]), `Nearest ${rt}bus: ${distText(near[0][1])}`];
        const b = near.find(([b]) => b.late != null); if (!b) return [null, 'Metro has no late times right now'];
        const m = b[0].late; return [m, `Route ${b[0].route}: ${m > 0 ? m + ' min late' : m < 0 ? -m + ' min early' : 'on time'}`];
      };
      const test = (v, c) => { const n = +c.value; return c.op === '>' ? v > n : c.op === '>=' ? v >= n : c.op === '<' ? v < n : c.op === '<=' ? v <= n : v === n; };
      const paint = () => {
        const xx = findSec(x.id) || x, [v, line] = read(xx);
        const hit = v == null ? null : (xx.cases || []).find(c => test(v, c)) || xx.otherwise || null;
        const show = hit || { say: xx.title || 'Smart box', emoji: '🧠' };
        emo.textContent = show.emoji || ''; emo.hidden = !show.emoji; sayEl.textContent = show.say || '';
        val.textContent = line;
        el.classList.toggle('lit', !!(hit && hit.color)); el.style.setProperty('--rc', (hit && hit.color) || ''); el.style.setProperty('--rt', hit && hit.color ? textOn(hit.color) : '');
      };
      const unsub = Live.sub(paint), iv = setInterval(paint, 1000), off = scr.on('scored', () => setTimeout(paint)), off2 = scr.on('located', paint);
      return { update() { paint(); }, destroy() { unsub(); clearInterval(iv); off(); off2(); } };
    }
  },
  // Ask AI: people using the app type something, and the AI answers, doing the job the student gave it.
  ask: {
    mount(el, x, scr) {
      el.innerHTML = `<div class="askHead"><span class="emo"></span><h3></h3></div><p class="askJob" data-ph="Tell the AI its job here"></p><form class="askF" autocomplete="off"><input maxlength="300" aria-label="Your question"><button type="submit"></button></form><div class="askOut" aria-live="polite"></div>`;
      const f = el.querySelector('form'), inp = f.querySelector('input'), btn = f.querySelector('button'), out = el.querySelector('.askOut'), h3 = el.querySelector('h3'), emo = el.querySelector('.emo'), job = el.querySelector('.askJob');
      editable(h3, x.id, 'title', scr); editable(job, x.id, 'prompt', scr);
      inp.addEventListener('keydown', e => e.stopPropagation());
      f.onsubmit = async e => {
        e.preventDefault(); e.stopPropagation(); const q = inp.value.trim(); if (!q || btn.disabled) return;
        out.className = 'askOut wait'; out.textContent = '✨ Thinking…'; btn.disabled = true;
        const r = await AI.ask((findSec(x.id) || x).prompt, q);
        btn.disabled = false; out.className = 'askOut'; out.textContent = r; markDid('ask');
      };
      return { update(xx) { setText(h3, xx.title); emo.textContent = xx.emoji || '🤖'; setText(job, xx.prompt); job.hidden = scr.mode !== 'edit'; inp.placeholder = xx.placeholder || 'Type here…'; btn.textContent = xx.button || 'Ask'; el.style.setProperty('--bcol', xx.color || ''); } };
    }
  },
  image: {
    mount(el, x, scr) {
      return {
        update(x) {
          el.style.setProperty('--mh', HEIGHTS[x.h ?? 1] + 'px');
          const k = (x.src || '') + scr.mode + (x.credit || ''); if (el.dataset.k === k) return; el.dataset.k = k;
          el.innerHTML = x.src ? `<img alt="" src="${esc(x.src)}"${x.alt ? ` data-alt="${esc(x.alt)}"` : ''}>${x.credit ? `<small class="imgBy">📷 ${esc(x.credit)}</small>` : ''}` : `<div class="imgPh">${ICON.image}<span>${scr.mode === 'edit' ? TAP + ' to insert a photo' : 'Photo'}</span></div>`;
        },
        click() { if (scr.mode === 'edit' && !(findSec(x.id) || x).src) pickImage(x.id); }
      };
    }
  }
};

// Ready-made world games and real-data helpers live in games.js
const isGame = t => !!(window.GAMES && GAMES.types[t]);
if (window.GAMES) { Object.assign(TYPES, GAMES.types); for (const [k, v] of Object.entries(GAMES.info)) { NAME[k] = v.name; CARD.add(k); } }
// More widgets (widgets.js): your own numbers, fun tools, photos
if (window.WIDGETS) { Object.assign(TYPES, WIDGETS.types); for (const [k, v] of Object.entries(WIDGETS.info)) { NAME[k] = v.name; CARD.add(k); MINW[k] = v.minCols; } }
// Live weather, charts and more (live.js)
if (window.LIVEDATA) { Object.assign(TYPES, LIVEDATA.types); Object.assign(NAME, LIVEDATA.names); for (const k in LIVEDATA.types) CARD.add(k); }

function setText(node, v) { if (document.activeElement !== node && node.innerText !== (v || '')) node.innerText = v || ''; }
function editable(node, id, key, scr) {
  if (scr.mode !== 'edit') return;
  node.contentEditable = 'true'; node.spellcheck = false;
  node.addEventListener('focus', () => checkpoint());
  node.addEventListener('input', () => { const x = findSec(id); if (x) { x[key] = node.innerText.replace(/\n$/, ''); if (key === 'title' && cur() === home() && x.type === 'hero') { state.name = x[key]; $('projName').value = state.name; } save(); } });
  node.addEventListener('keydown', e => { if (e.key === 'Enter' && node.tagName === 'H2') { e.preventDefault(); node.blur(); } if (e.key === 'Escape') node.blur(); e.stopPropagation(); });
}
function locate(cb) {
  if (!navigator.geolocation) return toast("This device can't share its location.");
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition(p => { const pos = [p.coords.latitude, p.coords.longitude]; for (const s of [editor, previewer]) { s.userLoc = pos; s.emit('located'); } cb(pos); },
    () => toast("Couldn't get your location. Showing Seattle instead."), { timeout: 8000, maximumAge: 60000 });
}

const FULLDESK = new Set(['hero', 'space']); // in computer view these stay full width; other boxes sit side by side
// Put it anywhere: every box keeps its own spot, x.at on the phone and x.atd on a computer,
// as { x, y, w, h } in pixels on a 360-wide phone page or a 1280-wide computer page, so it scales with the screen.
const FREE_REF = { at: 360, atd: 1280 };
const viewKey = scr => scr.el.closest('.desk') ? 'atd' : 'at';
// Forget the spots on a page, so its boxes line up again in list order (used after "move it up", AI moves and ready layouts).
// shortcut: this also forgets spots the student dragged on that page; swap two boxes' spots instead if that bothers people.
const unpin = pg => pg.sections.forEach(x => { delete x.at; delete x.atd; });
// ---------- Screen renderer: one app screen; keeps live sections (maps, timers, games) alive between updates ----------
class Screen {
  constructor(el, mode) { this.el = el; this.mode = mode; this.inst = new Map(); this.id = null; this.preSel = null; this.ev = {}; this.userLoc = null; this.hist = []; }
  on(n, fn) { (this.ev[n] = this.ev[n] || new Set()).add(fn); return () => this.ev[n].delete(fn); }
  emit(n, v) { (this.ev[n] || []).forEach(fn => fn(v)); }
  firstOf(type) { const s = scrById(this.id); const x = s && s.sections.find(x => x.type === type); return x ? this.inst.get(x.id) : null; }
  reset() { for (const i of this.inst.values()) { i.destroy && i.destroy(); i.wrap.remove(); } this.inst.clear(); this.id = null; }
  show(id) {
    if (id !== this.id) {
      this.reset(); this.id = id;
      this.el.innerHTML = `<div class="bgfx"></div><header class="appHead"><button class="hb back" type="button" aria-label="Back">${ICON.back}</button><h1></h1></header><div class="appBody"><div class="appGrid"></div></div><nav class="tabBar"></nav>`;
      this.body = this.el.querySelector('.appGrid');
      this.el.querySelector('.back').onclick = () => this.follow('back');
      const h1 = this.el.querySelector('h1');
      if (this.mode === 'edit') {
        h1.contentEditable = 'true'; h1.spellcheck = false;
        h1.addEventListener('focus', checkpoint);
        h1.addEventListener('input', () => { cur().title = h1.innerText.trim() || 'Untitled'; renderScreens(); save(); });
        h1.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); h1.blur(); } e.stopPropagation(); });
      }
    }
    this.refresh();
  }
  refresh() {
    const s = scrById(this.id); if (!s) return;
    this.el.className = `screen t-${state.theme} mode-${this.mode}${s.sections.some(y => y.type === 'custom' && y.full) ? ' fullPage' : ''}`;
    const pal = palOf(state.theme, state.pal); for (const v of PALVARS) pal[v] ? this.el.style.setProperty(v, pal[v]) : this.el.style.removeProperty(v);
    this.el.querySelector('.bgfx').innerHTML = (state.theme === 'goofy' ? '<i class="blob a"></i><i class="blob b"></i><i class="blob c"></i>' : '') + (s.sketch && typeof Sketch !== 'undefined' ? Sketch.svg(s.sketch, 'pageSk') : '');
    const h1 = this.el.querySelector('h1'); if (document.activeElement !== h1) h1.textContent = s.title;
    this.el.querySelector('.back').hidden = !this.hist.length;
    const tabs = this.el.querySelector('.tabBar');
    const main = state.screens.filter(t => !t.own);
    tabs.hidden = main.length < 2 || !!s.own;
    tabs.innerHTML = main.slice(0, 5).map((t, k) => `<button class="tab" type="button" data-id="${t.id}" aria-current="${t.id === s.id}">${k === 0 ? ICON.home : ICON.dot}<span>${esc(t.title)}</span></button>`).join('');
    tabs.querySelectorAll('.tab').forEach(b => b.onclick = () => this.go(b.dataset.id, true));
    const seen = new Set(); let k = 0;
    for (const x of s.sections) {
      if (x.type === 'empty') continue; // no empty boxes: a blank page says what to do instead
      seen.add(x.id);
      let i = this.inst.get(x.id);
      if (i && i.type !== x.type) { i.destroy && i.destroy(); i.wrap.remove(); this.inst.delete(x.id); i = null; }
      if (!i) { i = this.make(x); this.inst.set(x.id, i); }
      if (this.body.children[k] !== i.wrap) this.body.insertBefore(i.wrap, this.body.children[k] || null);
      i.wrap.classList.toggle('sel', this.mode === 'edit' && sel === x.id);
      const w = wOf(x), h = hOf(x);
      i.wrap.style.gridColumn = 'span ' + (w === 4 && (FULLDESK.has(x.type) || x.full) && this.el.closest('.desk') ? 8 : w); i.wrap.style.gridRow = h > 1 ? 'span ' + h : ''; i.wrap.dataset.w = w;
      if (glow.has(x.id)) { glow.delete(x.id); i.wrap.classList.remove('glow'); void i.wrap.offsetWidth; i.wrap.classList.add('glow'); }
      i.update(x); k++; Style.apply(i.wrap, x, this);
      for (const n of i.chrome || []) if (n.parentNode !== i.wrap) i.wrap.append(n); // keep the edit tools if a box redrew itself
    }
    for (const [id, i] of this.inst) if (!seen.has(id)) { i.destroy && i.destroy(); i.wrap.remove(); this.inst.delete(id); }
    let hint = this.body.querySelector(':scope>.blankHint');
    const bare = ![...seen].some(id => findSec(id)?.type !== 'hero');
    if (this.mode === 'edit' && bare && !hint) { hint = document.createElement('button'); hint.type = 'button'; hint.className = 'blankHint'; hint.innerHTML = '<b>Tap anywhere to add something</b><span>or tell the AI helper what you want</span>'; hint.onclick = () => document.querySelector('[data-m=add]')?.click(); this.body.prepend(hint); }
    else if (hint && !bare) hint.remove();
    this.place(s);
    if (this.mode === 'edit') { const half = this.body.clientWidth / 2; for (const i of this.inst.values()) i.wrap.classList.toggle('lefty', i.wrap.offsetLeft + i.wrap.offsetWidth / 2 < half && i.wrap.offsetWidth < half * 1.4); }
  }
  // Puts every box on its spot. A box with no spot yet (an old app, a new box) first takes the spot
  // the old 4-across grid would give it, below the boxes that already have one, and then keeps it.
  // Boxes are at least as tall as their spot, and grow if what's inside needs more room, so nothing is cut off.
  place(s) {
    const g = this.body; if (!s || !g) return;
    if (!this._ro && window.ResizeObserver) { this._ro = new ResizeObserver(() => { cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => this.place(scrById(this.id))); }); this._ro.observe(this.el); } // the screen or a box changed size
    const v = viewKey(this), R = FREE_REF[v], W = g.clientWidth;
    if (!W || this.el.classList.contains('fullPage')) { g.classList.remove('freeLay'); g.style.height = ''; return; } // an AI-made whole page fills the screen by itself
    const k = W / R, list = s.sections.filter(x => this.inst.has(x.id)), todo = list.filter(x => !x[v]);
    if (todo.length) {
      g.classList.remove('freeLay'); g.style.height = '';
      const done = list.filter(x => x[v]), below = done.length ? Math.max(...done.map(x => x[v].y + x[v].h)) + 10 : 0;
      for (const x of list) Object.assign(this.inst.get(x.id).wrap.style, { left: '', top: '', width: '', minHeight: '', display: x[v] ? 'none' : '' });
      const top0 = Math.min(...todo.map(x => this.inst.get(x.id).wrap.offsetTop));
      for (const x of todo) { const w = this.inst.get(x.id).wrap; x[v] = { x: w.offsetLeft / k, y: (done.length ? w.offsetTop - top0 : w.offsetTop) / k + below, w: w.offsetWidth / k, h: w.offsetHeight / k }; }
      for (const x of done) this.inst.get(x.id).wrap.style.display = '';
      if (this.mode === 'edit') save();
    }
    g.classList.add('freeLay');
    for (const x of list) {
      const L = x[v], w = this.inst.get(x.id).wrap;
      Object.assign(w.style, { left: L.x * k + 'px', top: L.y * k + 'px', width: L.w * k + 'px', minHeight: L.h * k + 'px' });
      w.style.setProperty('--bh', L.h * k + 'px'); w.dataset.w = clamp(Math.round(L.w / (R / (v === 'atd' ? 8 : 4))), 1, 4); // small boxes use their compact look
      if (this._ro && !w._ro) { w._ro = true; this._ro.observe(w); }
    }
    // A box whose insides grew (news came in, a list got longer) pushes the boxes under it down, so nothing covers anything.
    if (!this.dragging) {
      const byY = list.slice().sort((a, b) => a[v].y - b[v].y); let pushed = false;
      for (const a of byY) {
        const A = a[v], ah = this.inst.get(a.id).wrap.offsetHeight / k; if (ah <= A.h + 1) continue;
        for (const b of byY) { const B = b[v]; if (b !== a && B.y >= A.y + A.h - 2 && B.x < A.x + A.w && B.x + B.w > A.x) { B.y += ah - A.h; pushed = true; } }
        A.h = ah;
      }
      if (pushed) { for (const x of list) this.inst.get(x.id).wrap.style.top = x[v].y * k + 'px'; if (this.mode === 'edit') save(); }
    }
    const bottom = Math.max(0, ...list.map(x => { const w = this.inst.get(x.id).wrap; return w.offsetTop + w.offsetHeight; })), hint = g.querySelector(':scope>.blankHint');
    if (hint) hint.style.top = bottom + 'px'; // the "tap anywhere" words sit under the title
    g.style.height = Math.ceil(bottom + (hint ? 300 : 16)) + 'px';
  }
  make(x) {
    const wrap = document.createElement('div');
    wrap.className = `sec s-${x.type}${CARD.has(x.type) ? ' card' : ''}${['timer', 'score', 'stat'].includes(x.type) ? ' s-tile' : ''}`; wrap.dataset.id = x.id;
    this.body.append(wrap); // in the page before mounting, so maps can measure themselves
    const i = TYPES[x.type].mount(wrap, x, this);
    if (this.mode === 'edit') {
      const tools = document.createElement('div'); tools.className = 'secTools';
      const canColor = !isGame(x.type) && !['quiz', 'list', 'image', 'space', 'empty'].includes(x.type), canSize = !isGame(x.type) && !['quiz', 'list', 'space', 'empty', 'check', 'poll', 'card'].includes(x.type);
      tools.innerHTML = `<button class="nm" tabindex="-1">${NAME[x.type]}</button>${x.type !== 'empty' ? '<button class="ed" type="button" aria-label="Edit">✏️</button>' : ''}${canColor ? `<button class="sw" type="button" aria-label="${x.type === 'sticker' ? 'Change sticker' : 'Colour'}">${x.type === 'sticker' ? '😀' : '🎨'}</button>` : ''}${canSize ? '<button class="sm" type="button" aria-label="Smaller">A−</button><button class="bg" type="button" aria-label="Bigger">A+</button>' : ''}<button class="rm" type="button" aria-label="Remove">${ICON.x}</button>`;
      tools.querySelector('.ed')?.addEventListener('click', e => { e.stopPropagation(); EditPanel.open(x.id); });
      tools.querySelector('.rm').onclick = e => { e.stopPropagation(); removeSec(x.id); };
      wrap.append(tools); wrap._chrome = [tools];
      // corner grip to resize; drag the name chip, or a picked box anywhere that isn't a button, text or map, to move it
      wrap.addEventListener('pointerdown', e => { if (sel === x.id && !e.target.closest('input,textarea,select,button,a,[contenteditable="true"],.mapEl,.qMap,iframe,.grip,.swatches,.secTools')) moveDrag(e, x.id, wrap, this); });
      const grip = document.createElement('div'); grip.className = 'grip'; grip.title = 'Drag to change the size'; wrap.append(grip); wrap._chrome.push(grip);
      grip.addEventListener('pointerdown', e => resizeDrag(e, x.id, wrap, this));
      const nm = tools.querySelector('.nm'); nm.title = 'Drag to move'; nm.addEventListener('pointerdown', e => moveDrag(e, x.id, wrap, this));
      if (canSize) { tools.querySelector('.sm').onclick = e => { e.stopPropagation(); resizeSec(x.id, -1); }; tools.querySelector('.bg').onclick = e => { e.stopPropagation(); resizeSec(x.id, 1); }; }
      if (canColor) {
        const sw = document.createElement('div'); sw.className = 'swatches'; wrap.append(sw); wrap._chrome.push(sw);
        sw.innerHTML = x.type === 'sticker' ? STICKERS.map(e => `<button type="button" style="font-size:20px;background:#fff">${e}</button>`).join('')
          : `<button class="none" type="button" data-c="">✕</button>` + SWATCH.map(c => `<button type="button" data-c="${c}" style="background:${c}" aria-label="Colour"></button>`).join('');
        sw.onclick = e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); colorSec(x.id, x.type === 'sticker' ? b.textContent : b.dataset.c); sw.classList.remove('on'); };
        tools.querySelector('.sw').onclick = e => { e.stopPropagation(); sw.classList.toggle('on'); };
      }
    }
    if (justAdded.has(x.id)) { wrap.classList.add('pop'); justAdded.delete(x.id); if (this.mode === 'edit') setTimeout(() => wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60); }
    wrap.addEventListener('click', e => { if (this.preSel === x.id || this.mode !== 'edit') i.click && i.click(); if (this.mode !== 'edit') Tap.run(e, findSec(x.id) || x, this, wrap); });
    i.wrap = wrap; i.type = x.type; i.chrome = wrap._chrome; return i;
  }
  go(id, isTab) {
    if (id === this.id) return;
    if (isTab) this.hist = []; else this.hist.push(this.id);
    if (this.mode === 'edit') { state.cur = id; sel = null; save(); }
    this.show(id); this.body.parentNode.scrollTop = 0; Swipe.slide(this, this._dir || 0); this._dir = 0;
    if (this.mode === 'edit') { renderScreens(); suggest(); }
  }
  follow(to) {
    if (to === 'back') {
      const p = this.hist.pop();
      if (p && scrById(p)) { if (this.mode === 'edit') { state.cur = p; sel = null; } this.show(p); if (this.mode === 'edit') { renderScreens(); suggest(); } }
      else toast('Back goes to the page you came from.');
      return;
    }
    if (!to || !scrById(to)) return toast("This button doesn't go anywhere yet. Say “make it go to a new page”.");
    this.go(to);
  }
}

// ---------- Editor ----------
const editor = new Screen($('screen'), 'edit');
function render() { editor.show(cur().id); renderScreens(); if (document.activeElement !== $('projName')) $('projName').value = state.name; }
function renderScreens() {
  $('screens').innerHTML = state.screens.map(s => `<button class="scrBtn${s.own ? ' own' : ''}" type="button" data-id="${s.id}" aria-current="${s.id === cur().id}"><i class="ic"></i><span>${s.own ? '🔒 ' : ''}${esc(s.title)}</span></button>`).join('') + '<button class="addScr" id="bAddScr" type="button">+ Page</button>';
  $('screens').querySelectorAll('.scrBtn').forEach(b => b.onclick = () => editor.go(b.dataset.id, true));
  $('bAddScr').onclick = () => run('Add a new page');
}
function select(id) { sel = id; editor.refresh(); suggest(); }
function removeSec(id) {
  const s = cur(), x = s.sections.find(x => x.id === id); if (!x) return;
  checkpoint(); s.sections = s.sections.filter(y => y !== x); if (sel === id) sel = null;
  editor.refresh(); save(); say(`Removed the ${NAME[x.type].toLowerCase()}. Say “undo” to bring it back.`); suggest();
}
const SWATCH = ['#e5383b', '#fb8500', '#ffd23f', '#2a9d8f', '#8ac926', '#2f5bea', '#1d2a44', '#7b2cbf', '#ff5d8f', '#1c1b19', '#8d99ae', '#8d5a3b'];
const STICKERS = ['⭐', '🚌', '🎉', '🚀', '🌈', '🐶', '🐱', '🍕', '⚡', '❤️', '🏆', '😎', '👋', '🌟', '🔥', '🎯'];
function colorSec(id, c) {
  const x = findSec(id); if (!x) return; checkpoint();
  if (x.type === 'sticker') x.emoji = c; else if (x.type === 'map') { x.busColor = c || null; x.buses = true; } else x.color = c || null;
  editor.refresh(); save(); markDid('color');
}
function resizeSec(id, d) {
  const x = findSec(id); if (!x) return; checkpoint();
  if (x.type === 'map' || x.type === 'image') x.h = clamp((x.h ?? (x.type === 'map' ? 2 : 1)) + d, 0, HEIGHTS.length - 1);
  else x.sz = +clamp((x.sz || 1) * (d > 0 ? 1.2 : 1 / 1.2), .6, 2.6).toFixed(2);
  editor.refresh(); save();
}
// The AI asks for sizes in squares (4 across): turn that into a width on the free page. The height follows what's inside.
function fitSize(x) {
  for (const [v, R] of Object.entries(FREE_REF)) if (x[v]) { const L = x[v]; L.w = Math.min(R, wOf(x) * R / 4); L.x = Math.min(L.x, R - L.w); L.h = hOf(x) > 1 ? hOf(x) * 120 : ['map', 'image'].includes(x.type) ? L.h : 0; }
}
function setSize(id, w, h) {
  const x = findSec(id); if (!x) return; checkpoint();
  x.w = Math.max(w, MINW[x.type] || 1); x.ht = h; fitSize(x); editor.refresh(); save(); markDid('size');
}
// Pink lines: while you drag, a box's edges and middle snap to the page's edges and middle and to the other boxes' edges.
function snapLines(scr, L, others, R, moving) {
  const k = scr.body.clientWidth / R, tol = 6 / k, xs = [0, R / 2, R], ys = [];
  for (const o of others) { xs.push(o.x, o.x + o.w, o.x + o.w / 2); ys.push(o.y, o.y + o.h); }
  const near = (vals, lines) => { let best = null; for (const [v, d] of vals) for (const l of lines) if (Math.abs(v - l) < tol && (!best || Math.abs(v - l) < Math.abs(best.d))) best = { d: l - v, l, at: d }; return best; };
  const bx = near(moving ? [[L.x, 0], [L.x + L.w / 2, .5], [L.x + L.w, 1]] : [[L.x + L.w, 1]], xs), by = near(moving ? [[L.y, 0], [L.y + L.h, 1]] : [[L.y + L.h, 1]], ys);
  if (bx) { if (moving) L.x += bx.d; else L.w += bx.d; } if (by) { if (moving) L.y += by.d; else L.h += by.d; }
  let gv = scr.body.querySelector(':scope>.snapG.v'), gh = scr.body.querySelector(':scope>.snapG.h');
  if (!gv) { gv = Object.assign(document.createElement('i'), { className: 'snapG v' }); gh = Object.assign(document.createElement('i'), { className: 'snapG h' }); scr.body.append(gv, gh); }
  gv.hidden = !bx; gh.hidden = !by; if (bx) gv.style.left = bx.l * k + 'px'; if (by) gh.style.top = by.l * k + 'px';
}
const hideSnap = scr => scr.body.querySelectorAll(':scope>.snapG').forEach(g => { g.hidden = true; });
// Drag the corner of a box to make it any size.
function resizeDrag(e, id, wrap, scr) {
  e.preventDefault(); e.stopPropagation();
  const x = findSec(id), v = viewKey(scr); if (!x || !x[v]) return;
  const R = FREE_REF[v], k = scr.body.clientWidth / R, L0 = { ...x[v], h: wrap.offsetHeight / k }, x0 = e.clientX, y0 = e.clientY, others = cur().sections.filter(y => y !== x && y[v]).map(y => y[v]);
  let moved = false;
  const mv = ev => {
    if (!moved) { moved = true; checkpoint(); scr.dragging = true; }
    const L = { ...L0, w: clamp(L0.w + (ev.clientX - x0) / k, 40, R - L0.x), h: Math.max(30, L0.h + (ev.clientY - y0) / k) };
    snapLines(scr, L, others, R, false); x[v] = L; scr.place(cur());
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); hideSnap(scr); scr.dragging = false; if (moved) { x[v].h = wrap.offsetHeight / k; save(); markDid('size'); scr.refresh(); } }; // a box can't be shorter than what's inside it
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
// Drag a box anywhere on the page. It starts moving once your finger has gone a few pixels, so a tap is still a tap.
function moveDrag(e, id, wrap, scr) {
  const x = findSec(id), v = viewKey(scr); if (!x || !x[v] || e.button > 0) return;
  const R = FREE_REF[v], k = scr.body.clientWidth / R, L0 = { ...x[v] }, x0 = e.clientX, y0 = e.clientY, others = cur().sections.filter(y => y !== x && y[v]).map(y => y[v]);
  e.preventDefault(); if (e.target.closest('.nm')) e.stopPropagation(); // no text gets highlighted while you drag
  let moved = false;
  const mv = ev => {
    const dx = (ev.clientX - x0) / k, dy = (ev.clientY - y0) / k;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 5 / k) return;
    if (!moved) { moved = true; checkpoint(); wrap.classList.add('dragging'); scr.dragging = true; }
    const L = { ...L0, x: clamp(L0.x + dx, 0, R - L0.w), y: Math.max(0, L0.y + dy) };
    snapLines(scr, L, others, R, true); L.x = clamp(L.x, 0, R - L.w); x[v] = L; scr.place(cur());
  };
  const up = () => { wrap.classList.remove('dragging'); hideSnap(scr); scr.dragging = false; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) { save(); markDid('size'); scr.refresh(); } };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
// Ready layouts: give every box on a page a size that makes a pattern.
const LAYOUTS = { bigsmall: [[2, 2], [2, 1], [2, 1], [4, 1]], mosaic: [[2, 2], [2, 1], [1, 1], [1, 1], [1, 2], [3, 1], [2, 1], [2, 1], [4, 1]] };
const LAYOUT_LIST = [['stack', '▤', 'Stack', 'Everything full width'], ['four', '▦', 'Four in a row', 'Small boxes side by side'], ['bigsmall', '◧', 'Big + small', 'One big box, small ones beside it'], ['mosaic', '▚', 'Mosaic', 'Mixed sizes, criss-cross'], ['dashboard', '▥', 'Dashboard', 'Lots of numbers at a glance'], ['gallery', '▩', 'Gallery', 'Two by two squares']];
function applyLayout(s, preset) {
  let k = 0; const BIG = new Set(['map', 'quiz', 'image', 'list', 'ask', 'check', 'poll']);
  for (const x of s.sections) {
    let w = 4, h = 1;
    if (x.type === 'hero' || x.type === 'space') { x.w = 4; x.ht = 1; continue; }
    if (preset === 'four') w = SMALL.has(x.type) || x.type === 'button' ? 1 : BIG.has(x.type) ? 4 : 2;
    else if (preset === 'gallery') { w = 2; h = BIG.has(x.type) && (MINW[x.type] || 1) > 2 ? 1 : 2; }
    else if (preset === 'dashboard') { if (BIG.has(x.type)) h = x.type === 'map' ? 2 : 1; else w = SMALL.has(x.type) ? 1 : 2; }
    else if (LAYOUTS[preset]) [w, h] = LAYOUTS[preset][k++ % LAYOUTS[preset].length];
    x.w = Math.max(w, MINW[x.type] || 1); x.ht = h;
  }
  unpin(s);
}
$('screen').addEventListener('pointerdown', e => {
  editor.preSel = sel;
  const sec = e.target.closest('.sec');
  if (!sec) { if (sel && !e.target.closest('.appHead,.tabBar')) { sel = null; editor.refresh(); suggest(); } return; }
  if (sec.dataset.id !== sel) select(sec.dataset.id);
}, true);
addEventListener('keydown', e => {
  if (!$('preview').hidden) { if (e.key === 'Escape') exitPreview(); return; }
  if ($('app').hidden) return;
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (undo()) toast('Undone.'); }
  if (typing) return;
  if (e.key === 'Escape' && sel) { sel = null; editor.refresh(); suggest(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); removeSec(sel); }
});

let pickFor = null;
function pickImage(id) { PhotoPick.open(id, 'set'); }
function pickFile(id, camera) { pickFor = id; $('filePick').value = ''; camera ? $('filePick').setAttribute('capture', 'environment') : $('filePick').removeAttribute('capture'); $('filePick').click(); }
$('filePick').addEventListener('change', () => {
  const f = $('filePick').files[0]; if (!f || !pickFor) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    if (typeof pickFor === 'function') return pickFor(c.toDataURL('image/jpeg', .8));
    const x = findSec(pickFor); if (!x) return;
    checkpoint(); PhotoPick.put(x, c.toDataURL('image/jpeg', .8), ''); editor.refresh(); save(true); markDid('image');
  };
  img.src = url;
});

// ---------- Talk to build: plain words -> sections ----------
const COLORS = { red: '#e5383b', orange: '#fb8500', yellow: '#ffd23f', gold: '#f4b400', green: '#2a9d8f', lime: '#8ac926', teal: '#14b8a6', blue: '#2f5bea', navy: '#1d2a44', purple: '#7b2cbf', violet: '#7b2cbf', pink: '#ff5d8f', black: '#1c1b19', white: '#ffffff', gray: '#8d99ae', grey: '#8d99ae', brown: '#8d5a3b' };
const PLACES = [
  [/pike place/, 47.6094, -122.3422, 17], [/space needle|seattle center/, 47.6205, -122.3493, 16],
  [/\buw\b|university of washington|u ?district|university district|husky/, 47.6553, -122.3035, 15],
  [/capitol hill/, 47.6231, -122.3196, 15], [/ballard/, 47.6687, -122.3846, 15], [/fremont/, 47.651, -122.3506, 15],
  [/queen anne/, 47.6372, -122.3571, 15], [/south lake union|\bslu\b/, 47.6256, -122.3344, 15], [/west seattle/, 47.5666, -122.3866, 14],
  [/beacon hill/, 47.5678, -122.3105, 15], [/columbia city/, 47.5594, -122.2925, 15], [/rainier/, 47.547, -122.281, 14],
  [/northgate/, 47.706, -122.326, 15], [/green lake/, 47.6801, -122.3285, 15], [/sodo|stadium/, 47.5804, -122.3346, 15],
  [/international district|chinatown/, 47.5986, -122.3245, 16], [/wallingford/, 47.6615, -122.3347, 15], [/georgetown/, 47.5476, -122.3218, 15],
  [/lake union/, 47.639, -122.334, 14], [/downtown/, 47.6062, -122.3321, 15], [/whole city|all of seattle|seattle/, 47.6205, -122.3321, 12]
];
const NOUN = [
  ['check', /check ?list|to ?-?do|list of things|things to do/], ['poll', /\bpoll|\bvote|voting|survey/], ['sticker', /sticker|big emoji/], ['card', /\b(info |fact |tip )?cards?\b|\bfacts?\b/],
  ['quiz', /\bgame|quiz|guess|trivia/], ['list', /\blist|nearby|near me|closest|nearest|feed/], ['stat', /how many|number of|count of|live count|\bcount\b/],
  ['map', /\bmaps?\b|satellite|street view/], ['bus', /\bbus(es|ses)?\b|transit|metro/], ['timer', /\btimer|countdown|stopwatch|clock\b/],
  ['score', /\bscore|points?\b|counter|scoreboard/], ['button', /\bbutton|link\b/], ['image', /\bimage|photo|picture|pic\b|logo/],
  ['hero', /\bheader|banner|hero|intro|welcome/], ['text', /\btext|words|sentence|paragraph|description|caption|title|heading\b/],
  ['empty', /\b(empty|blank) (section|space|slot|box|part)|\bnew (section|box)\b|\ba (section|box)\b/], ['space', /\b(space|divider|gap|line)\b/]
];
const WORDNUM = { one: 1, two: 2, three: 3, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, 'forty five': 45, forty: 40, fifty: 50, sixty: 60, ninety: 90, a: 1 };
function parseSecs(t) {
  const m = t.match(/(\d+(?:\.\d+)?|one|two|three|five|ten|fifteen|twenty|thirty|forty five|forty|fifty|sixty|ninety|a)\s*(?:-\s*)?(seconds?|secs?|s\b|minutes?|mins?|m\b)/);
  if (!m) return null; const n = isNaN(m[1]) ? WORDNUM[m[1]] : parseFloat(m[1]);
  return Math.round(clamp(/^m/.test(m[2]) ? n * 60 : n, 1, 5999));
}
const fmtSecs = s => s % 60 === 0 ? `${s / 60} minute` : s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} second`;
function quoted(raw) { const m = raw.match(/["“]([^"”]{1,80})["”]/); return m ? m[1].trim() : null; }
function sayText(raw) {
  const q = quoted(raw); if (q) return q;
  const m = raw.match(/\b(?:that|which|to)?\s*(?:says?|saying|reads?|with the words|with the text)\s*:?\s*(.+)$/i) || raw.match(/^write\s+(.+)$/i);
  return m ? m[1].trim().replace(/[.!]$/, '') : null;
}
const nounsIn = t => NOUN.filter(([, re]) => re.test(t)).map(([n]) => n);
const colorIn = t => { for (const [n, h] of Object.entries(COLORS)) if (new RegExp('\\b' + n + '\\b').test(t)) return [n, h]; return null; };
const routeIn = t => { const m = t.match(/\broute\s*([a-z]?\d+[a-z]?|[a-h] line)\b/) || t.match(/\b([a-h]) line\b/) || t.match(/\b(?:only|just)\b.*?\b(?:the\s+)?(\d{1,3}[a-z]?)\b/); return m ? m[1].toUpperCase().replace(/ LINE$/, ' Line') : null; };

function defaults(type) {
  return {
    empty: {}, hero: { title: '', text: '', emoji: '' }, text: { text: '', sz: 1 }, map: { style: 'satellite', lat: 47.6145, lon: -122.333, zoom: 13, buses: false, busSize: 1, h: 0 },
    list: { limit: 5 }, quiz: {}, card: { emoji: '✨', title: '', text: '' }, check: { title: 'My list', items: ['', ''] }, poll: { question: '', options: ['', ''] }, sticker: { emoji: '⭐', sz: 1 }, space: {}, timer: { secs: 30 }, score: { label: 'Score' }, stat: {}, button: { label: 'Next', to: null }, image: { src: '', h: 1 },
    rule: { title: 'Smart box', source: 'count', route: null, cases: [{ op: '>', value: 300, say: 'Lots of buses out!', emoji: '🚌', color: '#2a9d8f' }], otherwise: { say: 'Not many buses right now', emoji: '😴', color: '' } },
    weather: { place: 'Seattle', view: 'now' }, chart: { data: 'temp', range: 'past', place: 'Seattle' },
    ask: { title: 'Ask me anything', prompt: 'Answer questions about this app in a fun, friendly way.', placeholder: 'Type a question…', button: 'Ask', emoji: '🤖' }
  }[type] || (window.WIDGETS && WIDGETS.defaults[type] ? JSON.parse(JSON.stringify(WIDGETS.defaults[type])) : undefined) || (window.GAMES && GAMES.defaults ? GAMES.defaults(type) : undefined);
}
function bySec(t) {
  const s = cur(), selX = s.sections.find(x => x.id === sel);
  for (const n of nounsIn(t)) {
    const type = n === 'bus' ? 'map' : n;
    const list = s.sections.filter(x => x.type === type);
    if (selX && list.includes(selX)) return selX;
    if (list.length) return list[list.length - 1];
  }
  return null;
}
// A new section goes into the chosen empty slot, else the first empty slot, else right after the chosen section.
function put(type, props = {}, convertSel) {
  const s = cur(), selX = s.sections.find(x => x.id === sel);
  let slot = selX && (selX.type === 'empty' || convertSel) ? selX : s.sections.find(x => x.type === 'empty');
  if (slot) { const id = slot.id, w = slot.w, ht = slot.ht; for (const k of Object.keys(slot)) delete slot[k]; Object.assign(slot, { id, type }, w ? { w, ht } : SMALL.has(type) ? { w: 2 } : {}, defaults(type), props); }
  else { slot = Object.assign({ id: uid(), type }, SMALL.has(type) ? { w: 2 } : {}, defaults(type), props); const k = selX ? s.sections.indexOf(selX) + 1 : s.sections.length; s.sections.splice(k, 0, slot); }
  justAdded.add(slot.id); sel = slot.id; return slot;
}
function screenNamed(name) {
  if (!name) return null; const n = name.toLowerCase().trim();
  if (/^(home|start|first|main)( screen| page)?$/.test(n)) return home();
  return state.screens.find(s => s.title.toLowerCase() === n) || null;
}
function buttonTarget(t, raw) {
  if (/\bback\b|previous/.test(t)) return { to: 'back' };
  const m = raw.match(/\b(?:called|named)\s+["“]?([^"”.,!]+?)["”]?\s*(?:screen|page|slide)?\s*$/i)
    || raw.match(/\b(?:go(?:es)?|takes? (?:you|me|people)|leads?|links?|opens?|jumps?)\s+(?:to|into)\s+([^"”.,!]+?)\s*(?:screen|page|slide)?\s*$/i);
  const name = m ? m[1].trim().replace(/^(?:(?:a|an|the|new|another|next)\s+)+/i, '').replace(/^(?:a|an|the|new|another|next)$/i, '').replace(/\s*(screen|page|slide)$/i, '').trim() || null : null;
  const ex = screenNamed(name);
  return ex ? { to: ex.id } : { create: true, name };
}
function addScreen(name) { const s = blankScreen(name); state.screens.push(s); return s; }

function interpretOne(raw) {
  let t = raw.toLowerCase().replace(/[’‘]/g, "'").replace(/["“][^"”]*["”]/g, ' "…" ').replace(/\s+/g, ' ').replace(/[?!.]+$/, '').trim();
  if (!t) return null;
  const s = cur(), selX = s.sections.find(x => x.id === sel);

  if (/^(try it|test it|run it|play it|open the app|preview)( out)?$/.test(t)) { setTimeout(startPreview, 300); return 'Opening your app. Tap Edit to come back.'; }
  if (/^(hi|hello|hey|yo)\b/.test(t) && t.split(' ').length < 4) return `Hi! ${TAP} an empty section and tell me what goes there. For example: “make this a map with live buses”.`;
  if (/^(help|what can you do|\?)/.test(t)) return 'I can fill a box with: a map with live Seattle buses, a list of buses near you, a guess-the-bus game, a timer, a score, a live bus count, text, a photo, or a button to another page. I can also add live weather (now, last 7 days, next 7 days) and live charts of rain, air and earthquakes. And I have ready-made world games: Spot the Place, Country Clues, Tap the Map, Mystery Place, Hotter or Colder, Quake Watch, Space Station and Air Check. Then you can change it: bigger, colours, move up, rename.';
  if (window.LIVEDATA && /\b(weather|forecast|temperature|rain|sunny|umbrella)\b/.test(t) && !/\b(hotter|colder|game|bigger|smaller|colou?r|move|delete|remove)\b/.test(t) && /\b(add|make|put|want|need|give|show|create|build|live|what)\b/.test(t)) {
    const view = /\b(last|past|trend|week|7 days|history)\b/.test(t) ? (/\b(next|coming|forecast|will)\b/.test(t) ? 'next' : 'past') : /\b(next|forecast|coming)\b/.test(t) ? 'next' : 'now';
    const pm = t.match(/\bin ([a-z][a-z .'-]{2,30}?)(?:\s+(?:for|from|over|this|today|now|last|next)\b|$)/), place = pm ? pm[1].replace(/\b\w/g, c => c.toUpperCase()) : 'Seattle';
    put('weather', { place, view, ...(view === 'now' ? {} : { w: 4 }) }, /\b(this|it)\b/.test(t));
    return `Here's the live weather in ${place}${view === 'past' ? ' with the last 7 days' : view === 'next' ? ' with the next 7 days' : ''}. It updates by itself!`;
  }
  const pic = raw.match(/\b(?:photo|picture|pic|image)s?\s+of\s+(?:an?\s+|the\s+|my\s+)?([^.!?,]{2,60})/i);
  if (pic && /\b(add|make|put|want|need|give|show|insert|find|get)\b/.test(t)) { const x = put('image', { q: pic[1].trim(), h: 1 }); setTimeout(() => PhotoPick.fill(findSec(x.id)), 0); return `Finding a photo of ${pic[1].trim()}… You can also ${TAP.toLowerCase()} it to take a photo or pick your own.`; }
  const WWORDS = [['ring', /\b(ring|gauge|progress bar|percent(age)?)\b/], ['streak', /\bstreak\b/], ['level', /\b(xp|level up|levels?)\b/], ['leader', /\bleader ?board\b/], ['spin', /\b(spin(ner)?|wheel)\b/], ['dice', /\b(dice|die)\b/], ['coin', /\bcoin\b/], ['mood', /\b(mood|feelings?)\b/], ['flash', /\bflash ?cards?\b/], ['quote', /\bquote\b/], ['clock', /\b(world )?clock\b/], ['carousel', /\b(swipe|carousel|slideshow|photos)\b/], ['sketch', /\b(draw(ing)?|sketch|doodle)\b/]];
  const wk = window.WIDGETS && (/\b(add|make|put|want|need|give|create|build)\b/.test(t) || /^\s*(let me |i want to )?(draw|sketch|doodle)\b/.test(t)) && !/\b(bigger|smaller|colou?r|move|delete|remove|hide|rename)\b/.test(t) && (WWORDS.find(([, re]) => re.test(t)) || [])[0];
  if (wk) { const x = put(wk, wk === 'carousel' ? {} : {}); if (wk === 'carousel') setTimeout(() => PhotoPick.open(x.id, 'add'), 300); if (wk === 'sketch') { setTimeout(() => drawBox(x.id), 300); return 'Draw anything you like! Tap Done when you finish.'; } return `Added ${WIDGETS.info[wk].e} ${WIDGETS.info[wk].name}. ${TAP} it, then ✏️ to change the words, colour, size and what a tap does.`; }
  const gk = window.GAMES && GAMES.match(t);
  if (gk && /\b(add|make|put|want|need|give|show|create|build|turn|play)\b/.test(t) && !/\b(bigger|smaller|colou?r|move|delete|remove|hide|rename)\b/.test(t)) {
    const v = GAMES.info[gk]; put(gk, {}, /\b(this|it)\b/.test(t)); return `Here's ${v.e} ${v.name}. It's ready to play with real data. Try it!`;
  }

  // Screens
  if (/\b(delete|remove)\b.*\b(this|the) (screen|page)\b/.test(t)) {
    if (s === home()) return "This is your Home page, so I'll keep it.";
    state.screens = state.screens.filter(x => x !== s);
    for (const x of state.screens) for (const y of x.sections) if (y.to === s.id) y.to = null;
    state.cur = home().id; editor.hist = []; sel = null; return `Deleted the “${s.title}” page.`;
  }
  let m = raw.match(/\b(?:call|name|rename)\s+(?:this|the)\s+(?:screen|page|tab)\s+(?:to\s+)?(.+)$/i);
  if (m) { s.title = cap(m[1].replace(/["“”]/g, '').trim()); return `This page is now called “${s.title}”.`; }
  m = raw.match(/\b(?:call|name|rename)\s+(?:the|my)\s+(?:app|game)\s+(?:to\s+)?(.+)$/i);
  if (m) { state.name = cap(m[1].replace(/["“”]/g, '').trim()); const h = home().sections.find(x => x.type === 'hero'); if (h) h.title = state.name; return `Your app is now called “${state.name}”.`; }
  if (!/\bbutton\b/.test(t) && /\b(add|new|make|create|another)\b.*\b(screen|page|tab)\b/.test(t)) {
    const nm = (raw.match(/\b(?:called|named)\s+["“]?([^"”.!]+)["”]?/i) || [])[1];
    const ns = addScreen(nm && nm.trim()); editor.hist.push(s.id); state.cur = ns.id; sel = null;
    return `Here's a new page${nm ? ` called “${ns.title}”` : ''}. Its button is at the bottom of the app. ${TAP} a box to fill it.`;
  }

  // Remove / hide
  if (/\b(delete|remove|get rid of|take away|hide|turn off|no more)\b/.test(t)) {
    if (/\bbus/.test(t) && !/\bmap\b/.test(t)) { const mp = bySec('buses'); if (mp && mp.type === 'map' && mp.buses) { mp.buses = false; return 'The live buses are hidden. The map stays.'; } }
    const x = /\b(this|it|that)\b/.test(t) && selX ? selX : bySec(t) || selX;
    if (!x) return `${TAP} a box first, then say “remove it”.`;
    s.sections = s.sections.filter(y => y !== x); if (sel === x.id) sel = null;
    return `Removed the ${NAME[x.type].toLowerCase()}. Say “undo” to bring it back.`;
  }

  // Change the words on something that exists
  const rn = raw.match(/\b(?:rename|relabel)\s+(?:it|this|that|the \w+)?\s*(?:to|as)?\s*(.+)$/i)
    || raw.match(/\b(?:change|set)\s+(?:the\s+)?(?:\w+\s+)?(?:text|title|label|words|name|wording)\s+to\s+(.+)$/i)
    || raw.match(/\b(?:call|label)\s+(?:it|this|that|the \w+)\s+(.+)$/i)
    || raw.match(/\b(?:make|have)\s+(?:it|this|that|the \w+)\s+say\s+(.+)$/i)
    || (!/\b(add|put|insert|create|new|make)\b/.test(t) && raw.match(/^(?:it\s+)?(?:should\s+)?say\s+(.+)$/i));
  if (rn) {
    const words = rn[1].replace(/^["“]|["”]$/g, '').replace(/[.!]$/, '').trim(), x = bySec(t) || selX;
    if (!x) return null;
    if (x.type === 'text') x.text = words; else if (x.type === 'hero' || x.type === 'card' || x.type === 'check') x.title = words; else if (x.type === 'poll') x.question = words;
    else if (['button', 'timer', 'score', 'stat', 'list'].includes(x.type)) x.label = words;
    else return `A ${NAME[x.type].toLowerCase()} doesn't have words to change. Pick the title, some text or a button first.`;
    sel = x.id; markDid(x.type); return `Changed it to “${words}”.`;
  }

  // Words the student wants written ("that says ...") are content, not instructions.
  t = t.replace(/\b(?:that|which)?\s*(?:says?|saying|reads?|with the words|with the text)\b.*$/, ' "…"').replace(/^write\b.*$/, 'add text "…"');
  const ns = nounsIn(t);
  const retarget = /\b(make|change|set|have)\s+(the|it|this|that)\b.*\b(go|goes|lead|link|take|open)\b/.test(t) && selX && selX.type === 'button';
  const thisPart = /\b(make|turn|change|what if|could|should|put)\b.*\b(this|that|it|here)\b/.test(t);
  const create = !retarget && (/\b(add|insert|create|put|place|include|need|want|give me|let'?s have|show me|can (we|you|i) (have|get|add|see)|what if|there should be|new|make (this|that|it)|turn (this|that|it)|fill)\b/.test(t) || /^(a|an)\s+\w+/.test(t));
  const conv = thisPart && selX && selX.type !== 'hero';
  const mk = (type, props) => put(type, props, conv);

  if (create && ns[0] === 'empty') return 'Tell me what you want instead, like “add a timer”, or tap ➕ Add.';
  if (create && ns[0] === 'check') { const w = sayText(raw); mk('check', w ? { title: w } : {}); return `Added a checklist. ${TAP} a line to write a thing to do, then tick it.`; }
  if (create && ns[0] === 'poll') { const w = sayText(raw); mk('poll', w ? { question: w } : {}); return `Added a vote. Write your question and the choices right on it.`; }
  if (create && ns[0] === 'sticker') { const e = raw.match(/\p{Extended_Pictographic}/u); mk('sticker', e ? { emoji: e[0] } : {}); return 'Added a big sticker. Tap it to make it bounce!'; }
  if (create && ns[0] === 'card') { const w = sayText(raw); mk('card', w ? { title: w } : {}); return `Added an info card. Type a title and some words right on it.`; }
  if (create && ns[0] === 'space') { mk('space'); return 'Added some space.'; }
  if (create && ns.includes('quiz')) { mk('quiz'); return `Added a guess-the-bus game: a real bus on the road right now, 4 routes to pick from, 5 rounds.${s.sections.some(x => x.type === 'score') ? ' Right answers add to your score.' : ' Add a score and it counts right answers too.'}`; }
  if (create && ns.includes('list') && !ns.includes('map')) {
    const r = routeIn(t); mk('list', r ? { route: r } : {});
    return `Added a live list of the ${r ? 'route ' + r + ' ' : ''}buses closest to you. ${s.sections.some(x => x.type === 'map') ? 'Tap one and the map jumps to it.' : 'Add a map too and tapping a bus will show it on the map.'}`;
  }
  if (ns.includes('stat') && /\bbus/.test(t)) { const r = routeIn(t); const x = mk('stat', r ? { route: r } : {}); return `Added a live count of ${x.route ? 'route ' + x.route : 'Seattle'} buses. It updates by itself.`; }
  if (ns.includes('bus') && (create || /\bshow|see|display|live|real|track|where\b/.test(t)) && !/\b(bigger|larger|smaller|tinier|only)\b/.test(t) && !colorIn(t)) {
    const r = routeIn(t);
    let mp = ns.includes('map') && (conv || (selX && selX.type === 'empty')) ? null : (selX && selX.type === 'map' ? selX : s.sections.find(x => x.type === 'map'));
    let made = false; if (!mp) { mp = mk('map', {}); made = true; }
    mp.buses = true; if (r) mp.route = r; sel = mp.id;
    const n = Live.data ? Live.buses(mp.route).length : null;
    return `${made ? 'Added a map with' : 'The map now shows'} live King County Metro buses${mp.route ? ' on route ' + mp.route : ''}${n != null ? ` (${n} on the road right now)` : ''}. Tap a bus to see where it's going.`;
  }
  if (create && ns.length) {
    const n = ns[0];
    if (n === 'map') {
      const p = PLACES.find(([re]) => re.test(t)); const props = /street/.test(t) ? { style: 'streets' } : /dark/.test(t) ? { style: 'dark' } : {};
      if (p) Object.assign(props, { lat: p[1], lon: p[2], zoom: p[3] });
      mk('map', props); return `Here's a map${p ? ' centred there' : ' of Seattle'}. Drag and zoom it right in the app. Want live buses on it?`;
    }
    if (n === 'timer') { const secs = parseSecs(t) || 30; mk('timer', { secs }); return `Added a ${fmtSecs(secs)} timer. Press Start to try it.`; }
    if (n === 'score') { mk('score', {}); return `Added a score. ${s.sections.some(x => x.type === 'quiz') ? 'Right answers in the game add to it.' : 'Tap +1 to try it.'}`; }
    if (n === 'image') { mk('image', {}); return `Added a photo box. ${TAP} it to choose a picture from your device.`; }
    if (n === 'hero') { mk('hero', { title: sayText(raw) || '' }); return 'Added a header. Type right on it.'; }
    if (n === 'button') {
      const tg = buttonTarget(t, raw); let to = tg.to, made = null;
      if (tg.create) { made = addScreen(tg.name); to = made.id; }
      const label = sayText(raw.replace(/\b(?:called|named)\b.*$/i, '')) || (to === 'back' ? 'Back' : tg.name ? cap(tg.name) : made ? 'Next' : scrById(to).title);
      mk('button', { label, to });
      if (to === 'back') return 'Added a back button. It returns to whichever page you came from.';
      return `Added a “${label}” button that opens ${made ? 'a new page called' : 'the page'} “${scrById(to).title}”. ${TAP} it twice to follow it.`;
    }
    if (n === 'text') { const words = sayText(raw); mk('text', { text: words || '' }); return words ? 'Added the text.' : 'Added a text box. Type right on it.'; }
  }

  // Change something that exists
  const x = bySec(t) || selX;
  if (!x || x.type === 'empty') return null;
  const done = [];
  if (x.type === 'map') {
    const p = PLACES.find(([re]) => re.test(t));
    if (p && /\b(cent(er|re)|zoom|show|go|move|focus|over|on|to)\b/.test(t)) { x.lat = p[1]; x.lon = p[2]; x.zoom = p[3]; done.push('moved the map there'); }
    if (/zoom(ed)? in|closer/.test(t)) { x.zoom = Math.min(19, x.zoom + 2); done.push('zoomed in'); }
    if (/zoom(ed)? out|farther|further/.test(t)) { x.zoom = Math.max(10, x.zoom - 2); done.push('zoomed out'); }
    if (/satellite|aerial/.test(t)) { x.style = 'satellite'; done.push('switched to satellite'); }
    else if (/street|normal map|regular/.test(t)) { x.style = 'streets'; done.push('switched to the street map'); }
    else if (/\bdark\b|night/.test(t)) { x.style = 'dark'; done.push('switched to the dark map'); }
    const r = routeIn(t); if (r) { x.buses = true; x.route = r; done.push(`now only route ${r} buses show`); }
    if (/\ball (the )?(buses|routes)|every (bus|route)/.test(t)) { x.route = null; x.buses = true; done.push('all buses show again'); }
    if (/\bbus/.test(t)) {
      if (/\b(bigger|larger|huge|easier to see)\b/.test(t)) { x.busSize = +Math.min(2.6, (x.busSize || 1) * 1.35).toFixed(2); done.push('the buses are bigger'); }
      else if (/\b(smaller|tiny|tinier)\b/.test(t)) { x.busSize = +Math.max(.5, (x.busSize || 1) / 1.35).toFixed(2); done.push('the buses are smaller'); }
      const c = colorIn(t); if (c) { x.busColor = c[1]; done.push(`the buses are ${c[0]}`); }
    }
  } else if (x.type === 'list') {
    const r = routeIn(t); if (r) { x.route = r; done.push(`it lists only route ${r} now`); }
    if (/\ball (the )?(buses|routes)/.test(t)) { x.route = null; done.push('it lists all buses again'); }
    const n = t.match(/\b(\d{1,2})\b/); if (n && /\b(show|list|top)\b/.test(t) && !r) { x.limit = clamp(+n[1], 1, 20); done.push(`it shows ${x.limit} buses`); }
    if (/\b(more|longer)\b/.test(t)) { x.limit = Math.min(20, (x.limit || 5) + 5); done.push(`it shows ${x.limit} buses`); }
    if (/\b(fewer|shorter|less)\b/.test(t)) { x.limit = Math.max(1, (x.limit || 5) - 2); done.push(`it shows ${x.limit} buses`); }
  } else if (x.type === 'timer') {
    const secs = parseSecs(t); if (secs) { x.secs = secs; done.push(`it counts down from ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} now`); }
    if (/^(start|go|begin)/.test(t)) { editor.inst.get(x.id)?.start(); done.push('started the timer'); }
  } else if (x.type === 'button' && /\b(go(es)?|take|lead|link|open)\b/.test(t)) {
    const tg = buttonTarget(t, raw); let to = tg.to; if (tg.create) to = addScreen(tg.name).id;
    x.to = to; done.push(to === 'back' ? 'it goes back now' : `it opens “${scrById(to).title}”`);
  } else if (x.type === 'stat' && routeIn(t)) { x.route = routeIn(t); done.push(`it counts route ${x.route} now`);
  } else if (x.type === 'score' && /\b(by|plus)\s*(\d+)/.test(t)) { x.step = +t.match(/\b(by|plus)\s*(\d+)/)[2]; done.push(`each point adds ${x.step}`); }
  else if ((x.type === 'sticker') && /\p{Extended_Pictographic}/u.test(raw)) { x.emoji = raw.match(/\p{Extended_Pictographic}/u)[0]; done.push('changed the sticker'); }
  else if ((x.type === 'hero' || x.type === 'card') && /\bemoji\b|\bicon\b/.test(t)) { const e = raw.match(/\p{Extended_Pictographic}/u); x.emoji = e ? e[0] : (x.emoji ? '' : '✨'); done.push(x.emoji ? 'changed the emoji' : 'removed the emoji'); }

  if (!done.some(d => /bigger|smaller/.test(d))) {
    const big = /\b(bigger|larger|huge|grow|taller)\b/.test(t), small = /\b(smaller|tiny|tinier|shrink|shorter)\b/.test(t);
    if (big || small) {
      if (x.type === 'map' || x.type === 'image') x.h = clamp((x.h ?? (x.type === 'map' ? 2 : 1)) + (big ? 1 : -1), 0, HEIGHTS.length - 1);
      else x.sz = +clamp((x.sz || 1) * (big ? 1.2 : 1 / 1.2), .6, 2.4).toFixed(2);
      done.push(big ? 'made it bigger' : 'made it smaller');
    }
  }
  if (!['map', 'image', 'quiz', 'list'].includes(x.type)) { const c = colorIn(t); if (c) { x.color = c[1]; done.push(`it's ${c[0]} now`); } }
  if (x.type === 'text' && /\b(cent(er|re)|middle)\b/.test(t)) { x.align = 'center'; done.push('centred the words'); }
  const a = s.sections, k = a.indexOf(x);
  if (/\b(move|put)\b/.test(t) && /\b(to the top|first)\b/.test(t)) { a.splice(k, 1); a.unshift(x); done.push('moved it to the top'); }
  else if (/\b(move|put)\b/.test(t) && /\b(to the bottom|last)\b/.test(t)) { a.splice(k, 1); a.push(x); done.push('moved it to the bottom'); }
  else if ((/\b(move|put|shift)\b.*\bup\b|\bhigher\b|^up$/.test(t)) && k > 0) { [a[k - 1], a[k]] = [a[k], a[k - 1]]; done.push('moved it up'); }
  else if ((/\b(move|put|shift)\b.*\bdown\b|\blower\b|^down$/.test(t)) && k < a.length - 1) { [a[k + 1], a[k]] = [a[k], a[k + 1]]; done.push('moved it down'); }
  if (done.some(d => d.startsWith('moved'))) unpin(s);
  if (!done.length) return null;
  sel = x.id; markDid(x.type); return cap(done.join(', ')) + '.';
}

function run(raw, echo = true) {
  raw = raw.trim(); if (!raw) return;
  if (echo) say(raw, 'me');
  if (/^(undo|undo that|go back a step)[.!]?$/i.test(raw)) { if (undo()) say('Undone. That last change is gone.'); suggest(); return; }
  checkpoint(); const before = undoStack[undoStack.length - 1];
  const parts = raw.split(/\s*(?:,?\s+and then\s+|,?\s+then\s+|;\s*|\.\s+|,?\s+and\s+(?=(?:add|make|show|put|change|turn|give|set|move|delete|remove|center|centre|zoom|only|rename|call)\b))/i).filter(Boolean);
  const replies = []; let miss = false;
  for (const p of parts) { const r = interpretOne(p); if (r === null) miss = true; else if (r) replies.push(r); }
  if (JSON.stringify(state) === before) undoStack.pop();
  render(); save(); checkEmpty();
  if (replies.length) say(replies.join(' '));
  if (miss) say(replies.length ? "I didn't catch the rest of that. Try saying it as its own request."
    : 'I can\'t build that yet. Right now a box can be: a map with live Seattle buses, a list of buses near you, a guess-the-bus game, a timer, a score, a live bus count, text, a photo, a button to another page, or a world game (geography, weather, earthquakes, space station, air). Which is closest?', 'bot miss');
  suggest();
}
function say(text, who = 'bot', extra) { const m = Object.assign({ who, text }, extra); state.chat.push(m); if (state.chat.length > 80) state.chat.shift(); drawMsg(m); save(); }
// A helper message can carry buttons (Try it / Undo / Change it) or tap answers to a question. Only the newest one shows them.
function drawMsg({ who, text, btns, choices }) {
  const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text;
  if (btns || (choices && choices.length)) {
    const row = document.createElement('div'); row.className = 'mBtns';
    row.innerHTML = btns ? `<button type="button" class="go" data-a="try">▶ Try it</button><button type="button" data-a="undo">↶ Undo</button><button type="button" data-a="change">Change it</button>`
      : choices.map(c => `<button type="button" data-c="${esc(c)}">${esc(c)}</button>`).join('');
    row.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.c) return talk(b.dataset.c);
      if (b.dataset.a === 'try') { openPanel('aiSide', false); startPreview(); }
      if (b.dataset.a === 'undo') { if (undo()) { say('Undone. Tell me again in different words?'); suggest(); } }
      if (b.dataset.a === 'change') { $('askInput').placeholder = 'What should I change?'; $('askInput').focus(); }
    };
    d.append(row);
  }
  $('msgs').append(d); $('msgs').scrollTop = $('msgs').scrollHeight; return d;
}

// ---------- The AI helper: plain words in, changes to the app out ----------
const clip = (v, n) => String(v ?? '').slice(0, n);
const AI = {
  url: String(window.AI_URL || '').replace(/\/+$/, ''), off: false, left: null,
  device: (() => { try { let d = localStorage.getItem('sb-device'); if (!d) { d = uid() + uid(); localStorage.setItem('sb-device', d); } return d; } catch { return 'anon'; } })(),
  get on() { return !!this.url && !this.off; },
  async post(path, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
    try {
      const r = await fetch(this.url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: this.device, ...body }), signal: ctl.signal });
      let d = {}; try { d = await r.json(); } catch {}
      if (!r.ok) throw Object.assign(new Error(d.error || 'http'), { code: d.error || 'http' });
      if (typeof d.left === 'number') this.left = d.left;
      return d;
    } catch (e) { if (!e.code) e.code = 'offline'; throw e; } finally { clearTimeout(t); }
  },
  async ask(prompt, input) {
    if (!this.url) return "This box needs the AI helper, which isn't switched on yet.";
    try { return (await this.post('/ask', { prompt, input, appName: state ? state.name : '' })).answer; }
    catch (e) { return e.code === 'limit' ? 'The AI is resting until tomorrow. Try again then!' : "I couldn't reach the AI right now. Try again in a minute."; }
  },
  status() {
    $('honest').textContent = this.on ? "I'm an AI, so I can get things wrong. Every change I make can be undone." : "I'm a simple helper right now. Short words work best, like “add a timer”.";
    $('aiLeft').textContent = this.on && this.left != null && this.left <= 10 ? `${this.left} AI turns left today` : '';
    $('aiSide').classList.toggle('isAI', this.on);
  }
};
// What the AI sees: the app without photos, each box with its size.
function compactApp() {
  const box = x => { const o = {}; for (const [k, v] of Object.entries(x)) { if (k === 'src') { if (v) o.photo = 'chosen'; continue; } if (k === 'pics') { o.photos = (v || []).length; continue; } if (k === 'alt' || k === 'credit' || k === 'versions' || k === 'web') continue; if (k === 'html') { o.ownCode = v ? 'yes (a box the AI made: see what)' : 'still being made'; continue; } if (k === 'strokes') { o.drawing = (v || []).length ? 'drawn by the student' : 'empty'; continue; } if (k === 'w' || k === 'ht' || v === '' || v == null) continue; o[k] = v; } o.w = wOf(x); o.rows = hOf(x); return o; };
  return { name: state.name, theme: state.theme, pal: state.pal || 'classic', currentPage: cur().id, selectedBox: sel || null, pages: state.screens.map(s => ({ id: s.id, title: s.title, boxes: s.sections.map(box) })) };
}
const PROPKEYS = { hero: ['title', 'text', 'emoji', 'color'], text: ['text', 'sz', 'align', 'color'], card: ['emoji', 'title', 'text', 'color'], check: ['title', 'items', 'color'], poll: ['question', 'options', 'color'], sticker: ['emoji', 'sz'], space: [], image: ['h'], map: ['style', 'buses', 'route', 'busColor', 'busSize', 'lat', 'lon', 'zoom', 'h'], list: ['route', 'limit', 'label'], stat: ['route', 'label', 'color', 'sz'], quiz: [], timer: ['secs', 'label', 'color', 'sz'], score: ['label', 'step', 'color', 'sz'], button: ['label', 'to', 'color', 'sz'], rule: ['title', 'source', 'route', 'place', 'units', 'cases', 'otherwise'], weather: ['title', 'place', 'view', 'units', 'color'], chart: ['title', 'data', 'range', 'place', 'units', 'color'], ask: ['title', 'prompt', 'placeholder', 'button', 'emoji', 'color'], due: ['title'], news: ['topic', 'title'], today: ['title', 'place'], countdown: ['label', 'emoji', 'date'], empty: [],
  ring: ['shape', 'label', 'value', 'max', 'unit', 'sub', 'emoji'], streak: ['title', 'emoji', 'button', 'unit', 'start'], level: ['title', 'rank', 'max', 'step', 'xp', 'emoji'], leader: ['title', 'items'], spin: ['title', 'options'], dice: ['title', 'sides'], coin: ['title', 'heads', 'tails'], mood: ['title', 'options'], flash: ['title', 'items'], quote: ['text', 'by', 'title', 'emoji'], clock: ['title', 'items'], carousel: ['title', 'q'] };
PROPKEYS.image.push('q');
if (window.WIDGETS) for (const [k, v] of Object.entries(WIDGETS.info)) if (!PROPKEYS[k] && v.fields) PROPKEYS[k] = v.fields.map(f => f[0]); // newer widgets: their settings are their fields
const ANYKEYS = ['color', 'st', 'pad', 'rad', 'anim', 'tap']; // every box can have these
const hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v : (COLORS[String(v || '').toLowerCase()] || '');
const looks = o => o && typeof o === 'object' ? { say: clip(o.say, 60), emoji: clip(o.emoji, 8), color: hex(o.color) } : null;
// Only known settings get through, each checked and kept in range.
function cleanProps(type, p, ref) {
  const out = {};
  for (const k of new Set([...(PROPKEYS[type] || []), ...ANYKEYS])) {
    if (!(k in p)) continue; let v = p[k];
    if (k === 'color' || k === 'busColor') v = hex(v) || null;
    else if (k === 'sz' || k === 'busSize') v = clamp(+v || 1, .6, 2.6);
    else if (k === 'secs') v = clamp(Math.round(+v || 30), 1, 5999);
    else if (k === 'limit') v = clamp(Math.round(+v || 5), 1, 10);
    else if (k === 'step') v = clamp(Math.round(+v || 1), 1, 100);
    else if (k === 'zoom') v = clamp(+v || 13, 10, 19);
    else if (k === 'lat') v = clamp(+v || 47.6145, 47.2, 47.95);
    else if (k === 'lon') v = clamp(+v || -122.333, -122.6, -121.8);
    else if (k === 'h') v = clamp(Math.round(+v || 0), 0, 4);
    else if (k === 'buses') v = !!v;
    else if (k === 'style') v = MAPSTYLE[v] ? v : 'satellite';
    else if (k === 'align') v = v === 'center' ? 'center' : '';
    else if (k === 'items' || k === 'options') v = (Array.isArray(v) ? v : []).slice(0, 12).map(t => clip(t, 80));
    else if (k === 'to') v = v === 'back' ? 'back' : ref[v] || (scrById(v) ? v : (state.screens.find(q => q.title.toLowerCase() === String(v).toLowerCase()) || {}).id || null);
    else if (k === 'source') v = ['late', 'count', 'distance', 'hour', 'score', 'timer', ...(window.LIVEDATA ? LIVEDATA.sources : [])].includes(v) ? v : 'count';
    else if (k === 'view') v = ['now', 'past', 'next'].includes(v) ? v : 'now';
    else if (k === 'range') v = ['past', 'next', 'both'].includes(v) ? v : 'past';
    else if (k === 'data') v = window.LIVEDATA && LIVEDATA.kinds.includes(v) ? v : 'temp';
    else if (k === 'units') v = String(v).toUpperCase() === 'C' ? 'C' : 'F';
    else if (k === 'place') v = clip(v, 60) || 'Seattle';
    else if (k === 'topic') v = ['humanity', 'world', 'us', 'tech', 'science', 'climate', 'health', 'uw'].includes(v) ? v : 'humanity';
    else if (k === 'date') v = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    else if (k === 'cases') v = (Array.isArray(v) ? v : []).slice(0, 6).map(c => ({ op: ['>', '>=', '<', '<=', '='].includes(c && c.op) ? c.op : '>', value: +(c && c.value) || 0, ...looks(c) }));
    else if (k === 'otherwise') v = looks(v);
    else if (k === 'route') v = v ? clip(v, 12) : null;
    else if (k === 'st') v = ['solid', 'glass', 'grad', 'outline'].includes(v) ? v : '';
    else if (k === 'pad') v = ['tight', 'roomy'].includes(v) ? v : '';
    else if (k === 'rad') v = ['sq', 'round'].includes(v) ? v : '';
    else if (k === 'anim') v = ['pop', 'bounce', 'glow', 'float'].includes(v) ? v : '';
    else if (k === 'shape') v = ['ring', 'bar', 'gauge', 'number'].includes(v) ? v : 'ring';
    else if (['value', 'max', 'start', 'xp', 'sides'].includes(k)) v = Number.isFinite(+v) ? +v : 0;
    else if (k === 'tap') { const d = v && typeof v === 'object' ? v : {}; const what = ['page', 'own', 'full', 'pop', 'link'].includes(d.do) ? d.do : ''; v = what ? { do: what, to: what === 'page' ? (ref[d.to] || (scrById(d.to) ? d.to : (state.screens.find(q => q.title.toLowerCase() === String(d.to || '').toLowerCase()) || {}).id || null)) : null, text: clip(d.text, 300), title: clip(d.title, 60), url: /^https:\/\//i.test(d.url || '') ? clip(d.url, 300) : '' } : null; }
    else v = clip(v, k === 'prompt' ? 600 : k === 'text' ? 500 : 120);
    out[k] = v;
  }
  return out;
}
function applyOps(ops) {
  checkpoint(); const before = undoStack[undoStack.length - 1], ref = {};
  const parse = t => { if (!t) return {}; try { const o = JSON.parse(t); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const pageOf = p => p ? scrById(ref[p] || p) || state.screens.find(q => q.title.toLowerCase() === String(p).toLowerCase()) || null : cur();
  const boxOf = id => id ? findSec(ref[id] || id) : null;
  const where = id => state.screens.find(q => q.sections.some(y => y.id === id));
  const size = (x, o) => { if (o.w) x.w = clamp(Math.round(o.w), MINW[x.type] || 1, 4); if (o.h) x.ht = clamp(Math.round(o.h), 1, 3); if (o.w || o.h) fitSize(x); };
  let goTo = null, tryIt = false, themed = false;
  for (const o of ops) {
    try {
      if (o.op === 'add' && TYPES[o.type]) {
        const pg = pageOf(o.page) || cur(), a = pg.sections, x = mkSec(o.type, cleanProps(o.type, parse(o.props), ref)); size(x, o);
        const into = boxOf(o.into), after = o.after === 'start' ? 'start' : boxOf(o.after), selX = pg === cur() ? a.find(y => y.id === sel) : null;
        if (into && into.type === 'empty' && a.includes(into)) { if (!o.w && into.w) x.w = Math.max(into.w, MINW[x.type] || 1); a.splice(a.indexOf(into), 1, x); }
        else if (after === 'start') a.unshift(x);
        else if (after && a.includes(after)) a.splice(a.indexOf(after) + 1, 0, x);
        else if (selX && selX.type === 'empty') a.splice(a.indexOf(selX), 1, x);
        else if (selX) a.splice(a.indexOf(selX) + 1, 0, x);
        else { const e = a.find(y => y.type === 'empty'); if (e && o.type !== 'empty') a.splice(a.indexOf(e), 1, x); else a.push(x); }
        if (o.id) ref[o.id] = x.id; justAdded.add(x.id); glow.add(x.id); if (pg === cur()) sel = x.id;
      } else if (o.op === 'change') {
        const x = boxOf(o.id); if (!x) continue;
        Object.assign(x, cleanProps(x.type, parse(o.props), ref)); size(x, o); glow.add(x.id);
      } else if (o.op === 'remove') {
        const x = boxOf(o.id), pg = x && where(x.id); if (pg) { pg.sections = pg.sections.filter(y => y !== x); if (sel === x.id) sel = null; }
      } else if (o.op === 'move') {
        const x = boxOf(o.id), pg = x && where(x.id); if (!pg) continue;
        pg.sections = pg.sections.filter(y => y !== x); const after = boxOf(o.after);
        if (o.after === 'start' || !after || !pg.sections.includes(after)) pg.sections.unshift(x); else pg.sections.splice(pg.sections.indexOf(after) + 1, 0, x);
        unpin(pg);
        glow.add(x.id);
      } else if (o.op === 'addPage') {
        const ns = addScreen(clip(o.name, 30) || undefined); ref[o.id || o.name] = ns.id; if (o.name) ref[o.name] = ns.id;
      } else if (o.op === 'addReadyPage') {
        const ns = makeReadyPage(o.kind, { place: o.place || undefined, teams: o.teams ? String(o.teams).split(/[,\s]+/).filter(Boolean) : undefined, symbols: o.symbols ? String(o.symbols).toUpperCase().split(/[,\s]+/).filter(Boolean) : undefined, q: o.topic || undefined, topic: o.topic || undefined }, clip(o.name, 30) || undefined);
        if (ns) { ref[o.id || o.kind] = ns.id; goTo = ns.id; }
      } else if (o.op === 'renamePage') { const pg = pageOf(o.page); if (pg && o.name) pg.title = cap(clip(o.name, 30)); }
      else if (o.op === 'removePage') {
        const pg = pageOf(o.page); if (!pg || pg === home()) continue;
        state.screens = state.screens.filter(q => q !== pg); for (const q of state.screens) for (const y of q.sections) if (y.to === pg.id) y.to = null;
        if (state.cur === pg.id) state.cur = home().id;
      } else if (o.op === 'goPage') { const pg = pageOf(o.page); if (pg) goTo = pg.id; }
      else if (o.op === 'look') { if (LOOKS.some(l => l[0] === o.theme) && o.theme !== state.theme) { state.theme = o.theme; themed = true; if (!palsFor(state.theme)[state.pal]) state.pal = Object.keys(palsFor(state.theme))[0]; } if (palsFor(state.theme)[o.pal]) state.pal = o.pal; }
      else if (o.op === 'name' && o.name) { state.name = clip(o.name, 30); const h = home().sections.find(y => y.type === 'hero'); if (h) h.title = state.name; }
      else if (o.op === 'layout' && o.preset) { const pg = pageOf(o.page); if (pg) applyLayout(pg, o.preset); }
      else if (o.op === 'try') tryIt = true;
    } catch (err) { console.warn('Skipped a change', o, err); }
  }
  for (const q of state.screens.slice()) for (const y of q.sections) { if (y.tap && y.tap.do === 'own' && !(y.tap.own && scrById(y.tap.own))) EditPanel.setTap(y, 'own'); if (y.q) PhotoPick.fill(y); }
  if (goTo && goTo !== state.cur) { editor.hist = []; state.cur = goTo; sel = null; }
  const changed = JSON.stringify(state) !== before;
  if (!changed) undoStack.pop();
  if (themed) editor.reset();
  render(); save(); checkEmpty(); suggest();
  if (changed) markDid('ai');
  if (tryIt) setTimeout(() => { openPanel('aiSide', false); startPreview(); }, 700);
  return changed || tryIt;
}
let busy = false;
// Every typed request comes here: the AI when it is on, the simple word helper when it is not.
async function talk(raw, sketch) {
  raw = String(raw || '').trim(); if (!raw || busy) return;
  $('askInput').placeholder = 'Tell me your idea, in any words';
  if (!sketch && !AI.on || /^(undo|undo that|go back a step|try it|test it|preview)[.!]?$/i.test(raw)) return run(raw);
  // The AI's own boxes and pages (custom.js): change the selected one, or make a new one if the person picked that.
  if (window.Custom && !sketch) {
    const how = Custom.how, selX = sel && findSec(sel);
    if (selX && selX.type === 'custom' && how !== 'boxes' && !(how === 'page' && !selX.full)) { say(raw, 'me'); busy = true; try { await Custom.make({ id: selX.id, change: raw }); } finally { busy = false; } return; }
    if (how === 'box' || how === 'page') { say(raw, 'me'); busy = true; try { await Custom.make({ mode: how, what: raw }); } finally { busy = false; } return; }
  }
  say(raw, 'me'); busy = true;
  const wait = drawMsg({ who: 'bot wait', text: 'Building…' });
  $('phoneFrame').classList.add('building'); $('ask').classList.add('busy');
  const done = () => { wait.remove(); busy = false; $('phoneFrame').classList.remove('building'); $('ask').classList.remove('busy'); AI.status(); };
  try {
    const d = await AI.post('/build', { message: raw, how: window.Custom ? Custom.how : undefined, sketch: sketch || undefined, app: compactApp(), history: state.chat.slice(-7, -1).map(m => ({ who: m.who.split(' ')[0], text: m.text })) });
    done();
    if (d.question && !(d.ops && d.ops.length)) return say(d.question, 'bot', { choices: d.choices || [] });
    const own = (d.ops || []).filter(o => o.op === 'custom' || o.op === 'customPage');
    const changed = applyOps((d.ops || []).filter(o => !own.includes(o)));
    if (own.length && window.Custom) { if (d.reply) say(d.reply, 'bot'); busy = true; try { await Custom.fromOps(own); } finally { busy = false; } return; }
    say(d.reply || (changed ? 'Done!' : "Hmm, I'm not sure what to change. Try saying it another way."), 'bot', changed ? { btns: true } : null);
  } catch (e) {
    done();
    if (e.code === 'limit') { AI.left = 0; say('Your AI helper is resting until tomorrow. I can still add things with simple words, and everything in ➕ Add still works.', 'bot miss'); }
    else if (e.code === 'not_set_up') { AI.off = true; AI.status(); }
    else say(`${e.code === 'busy' ? 'Lots of people are using the AI right now' : 'The AI is slow or can’t be reached right now'}, so I’m using my simple helper. Try again in a minute, or use short words like “add a timer”.`, 'bot miss');
    run(raw, false);
  }
}
function suggest() {
  const s = cur(), x = s.sections.find(y => y.id === sel), has = t => s.sections.some(y => y.type === t), goofy = state.theme === 'goofy';
  let c;
  if (x && x.type === 'empty') c = goofy ? ['Make this a guess the bus game', 'Make this a score', 'Make this a 30 second timer', 'Make this a map with live buses'] : ['Make this a map with live buses', 'Make this a list of buses near me', 'Make this a button that goes to a new page', 'Make this a live count of buses'];
  else if (x && x.type === 'map') c = x.buses ? ['Make the buses bigger', `Only show route ${Live.topRoute()}`, 'Make the map bigger', has('list') ? 'Move it up' : 'Add a list of buses near me'] : ['Show live buses on it', 'Switch to the street map', 'Zoom in on downtown', 'Make it bigger'];
  else if (x && x.type === 'list') c = [`Only route ${Live.topRoute()}`, 'Show 10 buses', 'Move it up', has('map') ? 'Add a 30 second timer' : 'Add a map with live buses'];
  else if (x && x.type === 'quiz') c = has('score') ? ['Add a 30 second timer', 'Move it up', 'Add a button that goes to a new page'] : ['Add a score', 'Add a 30 second timer', 'Move it up'];
  else if (x && x.type === 'timer') c = ['Make it 60 seconds', 'Make it red', 'Move it up', has('score') ? 'Try it' : 'Add a score'];
  else if (x && x.type === 'score') c = ['Make it green', 'Rename it to "Points"', 'Move it up', has('quiz') ? 'Try it' : 'Add a 30 second timer'];
  else if (x && x.type === 'button') c = [`Rename it to "Let's go"`, 'Make it purple', 'Make it bigger', 'Move it to the bottom'];
  else if (x && x.type === 'hero') c = goofy ? ['Change the emoji to 🚌', 'Make it pink', 'Rename the app to Bus Buddy'] : ['Make it navy', 'Rename the app to Bus Buddy', 'Add a timer'];
  else if (x) c = ['Make it bigger', 'Make it blue', 'Move it up', 'Add a timer'];
  else if (s !== home() && !has('button')) c = ['Add a back button', 'Add a map with live buses', 'Add a score'];
  else c = has('empty') ? (goofy ? ['Add a guess the bus game', 'Add a score', 'Add a new page called Results'] : ['Add a map with live buses', 'Add a list of buses near me', 'Add a new page called Results']) : ['Add a map with live buses', 'Add a new page called Results', 'Try it'];
  $('chips').innerHTML = c.map(v => `<button class="chip" type="button">${esc(v)}</button>`).join('');
  $('chips').querySelectorAll('.chip').forEach(ch => ch.onclick = () => ch.textContent === 'Try it' ? (say('Try it', 'me'), startPreview()) : run(ch.textContent));
}

$('ask').addEventListener('submit', e => { e.preventDefault(); if (busy) return; const v = $('askInput').value; $('askInput').value = ''; talk(v); if (coarse) $('askInput').blur(); });
// Talk instead of typing, where the browser can listen.
{
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    $('micBtn').hidden = false; let rec = null;
    $('micBtn').onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true;
      rec.onresult = e => { $('askInput').value = [...e.results].map(r => r[0].transcript).join(' '); if (e.results[e.results.length - 1].isFinal) { rec.stop(); $('ask').requestSubmit(); } };
      rec.onend = () => { rec = null; $('micBtn').classList.remove('on'); };
      rec.onerror = () => toast("I couldn't hear you. You can type instead.");
      $('micBtn').classList.add('on'); rec.start();
    };
  }
}
$('bUndo').onclick = () => { if (undo()) toast('Undone.'); };
$('projName').addEventListener('input', () => { state.name = $('projName').value; save(); });

// ---------- Try the app ----------
const previewer = new Screen($('pScreen'), 'preview');
function startPreview() {
  sel = null; editor.refresh();
  $('preview').hidden = false; $('preview').classList.toggle('goofy', state.theme === 'goofy');
  previewer.hist = []; previewer.show(cur().id); markDid('try');
}
function exitPreview() {
  previewer.reset(); $('preview').hidden = true;
  if (shared) { window.AppMode && AppMode.leave(); shared = false; $('preview').classList.remove('shared'); $('pExit').innerHTML = ICON.back + 'Edit'; history.replaceState(null, '', location.pathname); state.name = state.name + ' (my copy)'; state.steps = null; openEditor(); say(`This is your own copy of “${state.name.replace(' (my copy)', '')}”. Change anything you like!`); return; }
  render();
}
$('pExit').onclick = exitPreview;
$('bPreview').onclick = startPreview;

let toastT = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); }


// ---------- Side tools: Add / Look / Help ----------
// ---------- Toolbar: every tool, one tap each ----------
const TOOLS = [
  ...(window.WIDGETS ? WIDGETS.tools.slice(0, 1) : []),
  { e: '✏️', l: 'Words', items: [
    { e: '🏷️', l: 'Big title', d: 'Big words, like a sign', t: 'hero', p: { title: 'My title', text: '' } },
    { e: '📝', l: 'Words', d: 'A sentence or two', t: 'text' },
    { e: '📣', l: 'Big message', d: 'Large words in the middle', t: 'text', p: { text: 'Big news!', sz: 1.7, align: 'center' } },
    { e: '🃏', l: 'Fact card', d: 'A box with a fact', t: 'card', p: { emoji: '🌍', title: 'Did you know?' } },
    { e: '💡', l: 'Tip card', d: 'A helpful tip', t: 'card', p: { emoji: '💡', title: 'Tip' } },
    { e: '⚠️', l: 'Warning card', d: 'Something to watch out for', t: 'card', p: { emoji: '⚠️', title: 'Watch out!', color: '#e5383b' } }] },
  { e: '🖼️', l: 'Pictures', items: [
    { e: '📷', l: 'Insert photo', d: 'Camera, your device, or search pictures', t: 'image', pick: true },
    { e: '🖼️', l: 'Swipe photos', d: 'Photos you swipe through', t: 'carousel', pick: true },
    { e: '🖼️', l: 'Big photo', d: 'A tall picture', t: 'image', p: { h: 2 } },
    { e: '😎', l: 'Sticker', d: 'A big emoji that bounces', t: 'sticker' },
    { e: '🚀', l: 'Rocket sticker', d: 'Zoom!', t: 'sticker', p: { emoji: '🚀' } },
    { e: '🏆', l: 'Trophy sticker', d: 'For winners', t: 'sticker', p: { emoji: '🏆' } }] },
  { e: '🚌', l: 'Buses & maps', items: [
    { e: '🗺️', l: 'Live bus map', d: 'Real buses moving now', t: 'map', p: { buses: true } },
    { e: '🛰️', l: 'Satellite map', d: 'Photos from space', t: 'map' },
    { e: '🛣️', l: 'Street map', d: 'Streets and names', t: 'map', p: { style: 'streets' } },
    { e: '🌙', l: 'Night map', d: 'A dark map', t: 'map', p: { style: 'dark', buses: true } },
    { e: '🚏', l: 'Buses near me', d: 'Closest buses to you', t: 'list' },
    { e: '🔢', l: 'Bus count', d: 'How many buses are out', t: 'stat' }] },
  { e: '🎮', l: 'Game', items: [
    { e: '🎯', l: 'Guess the bus', d: 'A guessing game', t: 'quiz' },
    { e: '⭐', l: 'Score', d: 'Keeps points', t: 'score' },
    { e: '🔴', l: 'Team score', d: 'A score for a team', t: 'score', p: { label: 'Team Red', color: '#e5383b' } },
    { e: '⚡', l: '10 sec timer', d: 'Super fast', t: 'timer', p: { secs: 10 } },
    { e: '⏱️', l: '30 sec timer', d: 'Hurry up!', t: 'timer', p: { secs: 30 } },
    { e: '⏳', l: '1 min timer', d: 'A full minute', t: 'timer', p: { secs: 60 } }] },
  ...(window.WIDGETS ? WIDGETS.tools.slice(1) : []),
  { e: '🙋', l: 'Class', items: [
    { e: '🗳️', l: 'Vote', d: 'Everyone picks an answer', t: 'poll', p: { question: 'What do you like best?', options: ['', '', ''] } },
    { e: '👍', l: 'Yes or no', d: 'A quick vote', t: 'poll', p: { question: 'Do you agree?', options: ['Yes', 'No'] } },
    { e: '✅', l: 'Checklist', d: 'Things to tick off', t: 'check' },
    { e: '🎒', l: 'What to bring', d: 'A packing list', t: 'check', p: { title: 'Bring', items: ['Lunch', 'Water', ''] } }] },
  { e: '📄', l: 'Pages', items: [
    ...Object.entries(READY_PAGES.DAILY).map(([k, p]) => ({ e: p.e, l: p.title + ' page', d: p.d, ready: k })),
    ...Object.entries(READY_PAGES.PROJECT).map(([k, p]) => ({ e: p.e, l: p.title + ' page', d: 'Project: ' + p.d.charAt(0).toLowerCase() + p.d.slice(1), ready: k })),
    { e: '➡️', l: 'Button to a new page', d: 'Opens a new page', t: 'button', newPage: 'Page' },
    { e: '⬅️', l: 'Back button', d: 'Goes to the page before', t: 'button', p: { label: 'Back', to: 'back' } },
    { e: '🏆', l: 'Results page', d: 'A ready page + button', page: 'results' },
    { e: '🎮', l: 'Game page', d: 'A ready page + button', page: 'game' },
    { e: '🗺️', l: 'Map page', d: 'A ready page + button', page: 'map' },
    { e: '🙋', l: 'About me page', d: 'A ready page + button', page: 'about' },
    { e: '🗳️', l: 'Vote page', d: 'A ready page + button', page: 'vote' },
    { e: '💡', l: 'Facts page', d: 'A ready page + button', page: 'facts' }] },
  { e: '🧠', l: 'Smart', items: [
    { e: '🏃', l: 'Late alarm', d: 'Says RUN when your bus is late', t: 'rule', p: { title: 'Is my bus late?', source: 'late', route: '8', cases: [{ op: '>', value: 3, say: 'RUN! Your bus is late', emoji: '🏃', color: '#e5383b' }], otherwise: { say: 'Walk, you have time', emoji: '😎', color: '#2a9d8f' } } },
    { e: '📍', l: 'Bus is close', d: 'Tells you when a bus is near', t: 'rule', p: { title: 'Bus nearby?', source: 'distance', route: null, cases: [{ op: '<', value: 300, say: 'A bus is super close!', emoji: '🚌', color: '#2a9d8f' }], otherwise: { say: 'No bus close yet', emoji: '🔭', color: '' } } },
    { e: '🚦', l: 'Busy meter', d: 'How busy the buses are now', t: 'rule', p: { title: 'How busy?', source: 'count', cases: [{ op: '>', value: 350, say: 'Super busy!', emoji: '🔥', color: '#fb8500' }, { op: '>', value: 150, say: 'Pretty busy', emoji: '🚌', color: '#2f5bea' }], otherwise: { say: 'Quiet right now', emoji: '😴', color: '#8d99ae' } } },
    { e: '🌙', l: 'Morning or night', d: 'Changes with the time of day', t: 'rule', w: 2, p: { title: 'Time of day', source: 'hour', cases: [{ op: '<', value: 12, say: 'Good morning!', emoji: '🌅', color: '#ffd23f' }, { op: '<', value: 18, say: 'Good afternoon!', emoji: '☀️', color: '#fb8500' }], otherwise: { say: 'Good night!', emoji: '🌙', color: '#1d2a44' } } },
    { e: '🎉', l: 'Score cheer', d: 'Cheers when the score is high', t: 'rule', w: 2, p: { title: 'Cheer', source: 'score', cases: [{ op: '>=', value: 10, say: 'You are a star!', emoji: '🌟', color: '#7b2cbf' }, { op: '>=', value: 5, say: 'Keep going!', emoji: '💪', color: '#2f5bea' }], otherwise: { say: 'Get some points!', emoji: '🎯', color: '' } } },
    { e: '☂️', l: 'Umbrella alarm', d: 'Says if you need an umbrella today', t: 'rule', w: 2, p: { title: 'Umbrella today?', source: 'rainchance', place: 'Seattle', cases: [{ op: '>=', value: 50, say: 'Take an umbrella!', emoji: '☂️', color: '#2f5bea' }], otherwise: { say: 'No umbrella needed', emoji: '😎', color: '#ffd23f' } } },
    { e: '🧥', l: 'Coat check', d: 'Says what to wear for the weather now', t: 'rule', w: 2, p: { title: 'What to wear', source: 'temp', place: 'Seattle', cases: [{ op: '<', value: 45, say: 'Wear a warm coat', emoji: '🧥', color: '#2f5bea' }, { op: '<', value: 65, say: 'Bring a jacket', emoji: '🧢', color: '#2a9d8f' }], otherwise: { say: 'T-shirt weather!', emoji: '👕', color: '#fb8500' } } },
    { e: '😷', l: 'Air alarm', d: 'Warns when the air is dirty', t: 'rule', w: 2, p: { title: 'Air today', source: 'air', place: 'Seattle', cases: [{ op: '>', value: 150, say: 'Play inside today', emoji: '😷', color: '#e5383b' }, { op: '>', value: 100, say: 'Take it easy outside', emoji: '😐', color: '#fb8500' }], otherwise: { say: 'Clean air. Go play!', emoji: '😊', color: '#2a9d8f' } } },
    { e: '🤖', l: 'Ask AI box', d: 'People type, the AI answers', t: 'ask' },
    { e: '🍎', l: 'Healthy food checker', d: 'Type a food, AI says if it is healthy', t: 'ask', p: { title: 'Is it healthy?', emoji: '🍎', prompt: 'The person names a food. Say if it is an everyday food or a sometimes treat, in one friendly sentence, and give one fun fact about it.', placeholder: 'Type a food…', button: 'Check' } },
    { e: '📖', l: 'Story helper', d: 'AI adds the next part of a story', t: 'ask', p: { title: 'Story maker', emoji: '📖', prompt: 'The person writes the start of a story. Continue it with 2 or 3 short, fun, kind sentences for kids, and end with a question about what happens next.', placeholder: 'Once upon a time…', button: 'Keep going' } }] },
  ...(window.LIVEDATA ? [{ e: '📡', l: 'Live data', items: [
    { e: '🌦️', l: 'Weather now', d: 'Live weather for any city', t: 'weather' },
    { e: '📈', l: 'Weather last 7 days', d: 'Weather now + how it changed', t: 'weather', w: 4, p: { view: 'past' } },
    { e: '🔮', l: 'Weather next 7 days', d: 'Weather now + the forecast', t: 'weather', w: 4, p: { view: 'next' } },
    { e: '🌧️', l: 'Rain chart', d: 'Rain each day this week', t: 'chart', w: 4, p: { data: 'rain', range: 'past' } },
    { e: '☂️', l: 'Rain chance', d: 'Chance of rain, next 7 days', t: 'chart', w: 4, p: { data: 'rainchance', range: 'next' } },
    { e: '🌬️', l: 'Air chart', d: 'How clean the air was each day', t: 'chart', w: 4, p: { data: 'air', range: 'past' } },
    { e: '☀️', l: 'Sun (UV) chart', d: 'How strong the sun will be', t: 'chart', w: 4, p: { data: 'uv', range: 'next' } },
    { e: '🌋', l: 'Earthquakes chart', d: 'Real earthquakes each day', t: 'chart', w: 4, p: { data: 'quakes', range: 'past' } }] }] : []),
  ...(window.GAMES && GAMES.types.due ? [{ e: '🎓', l: 'My stuff', items: [
    { e: '📚', l: 'Due Soon', d: 'What’s due, from your Canvas', t: 'due' },
    { e: '✨', l: 'Today by AI', d: 'A short AI note about your day', t: 'today' },
    { e: '🗓️', l: 'Calendar', d: 'Google, Outlook or iPhone calendar', t: 'cal' },
    { e: '🚏', l: 'Bus stop', d: 'Next buses at your stop', t: 'busstop' },
    { e: '📈', l: 'Stocks', d: 'Prices with a graph', t: 'stocks' },
    { e: '₿', l: 'Crypto', d: 'Bitcoin and more, with a graph', t: 'stocks', w: 2, p: { symbols: ['BTC'], span: '5d', title: 'Bitcoin' } },
    { e: '🏟️', l: 'Sports scores', d: 'Huskies, Seahawks, NBA…', t: 'sports' },
    { e: '📺', l: 'YouTube, Reddit, blogs', d: 'Newest posts from any site', t: 'feed' },
    { e: '🔭', l: 'Space picture of the day', d: 'From NASA', t: 'daily', p: { what: 'space' } },
    { e: '📖', l: 'Word of the day', d: 'A new word every day', t: 'daily', w: 2, p: { what: 'word' } },
    { e: '💬', l: 'Quote of the day', d: 'Something to think about', t: 'daily', w: 2, p: { what: 'quote' } },
    { e: '✅', l: 'To-do list', d: 'Add things, tick them off', t: 'todo' },
    { e: '🧹', l: 'Chores & reminders', d: 'With times that remind you', t: 'chores' },
    { e: '💧', l: 'Water', d: 'Cups today', t: 'water' },
    { e: '😴', l: 'Sleep', d: 'Hours of sleep this week', t: 'sleep' },
    { e: '🔁', l: 'Habits', d: 'Daily habits with streaks', t: 'habits' },
    { e: '⏱️', l: 'Study timer', d: 'Focus 25, break 5', t: 'study' },
    { e: '💸', l: 'Money', d: 'Spending and a weekly budget', t: 'money' },
    ...[['humanity', '🤝', 'Humanity news'], ['world', '🌍', 'World news'], ['uw', '🐺', 'UW news'], ['tech', '💻', 'Tech news'], ['climate', '🌱', 'Climate news']].map(([topic, e, l]) => ({ e, l, d: 'Live headlines', t: 'news', p: { topic } }))] }] : []),
  ...(window.GAMES ? [{ e: '🌍', l: 'World', items: Object.entries(GAMES.info).filter(([t]) => !['due', 'news', 'today'].includes(t)).map(([t, v]) => ({ e: v.e, l: v.name, d: v.d, t })) }] : []),
  { e: '📐', l: 'Layout', layout: true, items: [
    { e: '➖', l: 'Space', d: 'A gap between things', t: 'space' }] },
  { e: '🎨', l: 'Look', look: true }
];
const PAGE_TPLS = {
  results: { title: 'Results', btn: 'See results', secs: [{ type: 'sticker', emoji: '🏆' }, { type: 'text', text: 'Great job!', sz: 1.6, align: 'center' }, { type: 'score', label: 'Final score' }] },
  game: { title: 'Game', btn: 'Play', secs: [{ type: 'quiz' }, { type: 'score' }, { type: 'timer', secs: 60 }] },
  map: { title: 'Map', btn: 'See the map', secs: [{ type: 'map', buses: true }, { type: 'list' }] },
  about: { title: 'About me', btn: 'About me', secs: [{ type: 'sticker', emoji: '👋' }, { type: 'card', emoji: '🙋', title: 'Hi, I am…', text: 'Write about you here.' }, { type: 'card', emoji: '❤️', title: 'Things I love', text: '' }] },
  vote: { title: 'Vote', btn: 'Vote now', secs: [{ type: 'poll', question: 'What do you think?', options: ['', '', ''] }] },
  facts: { title: 'Facts', btn: 'Fun facts', secs: [{ type: 'card', emoji: '🌍', title: 'Fact 1', text: '' }, { type: 'card', emoji: '🚀', title: 'Fact 2', text: '' }, { type: 'card', emoji: '🐙', title: 'Fact 3', text: '' }] }
};
const mkSec = (type, p = {}) => type === 'empty' ? emptySec() : Object.assign({ id: uid(), type }, SMALL.has(type) ? { w: 2 } : {}, window.WIDGETS && WIDGETS.sizes[type] ? { w: WIDGETS.sizes[type] } : {}, defaults(type), JSON.parse(JSON.stringify(p)));
// A new box fills the empty box you picked, goes under the box you picked, or else fills the first empty box (or goes at the bottom).
function placeSec(box) {
  const a = cur().sections, x = a.find(y => y.id === sel);
  if (x && x.type === 'empty' && box.type !== 'empty') a.splice(a.indexOf(x), 1, box);
  else if (x) a.splice(a.indexOf(x) + 1, 0, box);
  else { const e = box.type !== 'empty' && a.find(y => y.type === 'empty'); if (e) a.splice(a.indexOf(e), 1, box); else a.push(box); }
  justAdded.add(box.id); sel = box.id; markDid('empty');
}
function useTool(it) {
  if (it.run) { closeTray(); return it.run(); }
  checkpoint();
  let msg;
  if (it.ready) {
    const ns = makeReadyPage(it.ready); if (!ns) return;
    editor.hist = []; state.cur = ns.id; sel = null;
    msg = `Added a “${ns.title}” page. It's a tab at the bottom of your app.`;
  } else if (it.page) {
    const pt = PAGE_TPLS[it.page], ns = addScreen(pt.title);
    ns.sections = pt.secs.map(({ type, ...p }) => mkSec(type, p)).concat([mkSec('button', { label: 'Back', to: 'back' })]);
    placeSec(mkSec('button', { label: pt.btn, to: ns.id }));
    msg = `Added a “${pt.title}” page and a button to open it.`;
  } else if (it.newPage) {
    const ns = addScreen(); placeSec(mkSec('button', { label: 'Next', to: ns.id }));
    msg = `Added a button that opens “${ns.title}”. Tap the button's words to rename it.`;
  } else { const b = mkSec(it.t, it.p); if (it.w) b.w = it.w; placeSec(b); msg = `Added: ${it.l}. ${TAP} it, then ✏️ to change anything.`; if (it.pick) setTimeout(() => PhotoPick.open(b.id, it.t === 'carousel' ? 'add' : 'set'), 80); if (it.draw) setTimeout(() => drawBox(b.id), 80); }
  render(); save(); checkEmpty(); suggest(); markDid('add'); markDid(it.t || 'button');
  if (!it.pick) toast(msg); closeTray();
}
let trayOpen = null;
function renderTools() {
  $('tBar').innerHTML = TOOLS.map((g, k) => `<button type="button" class="tCat" data-k="${k}" aria-expanded="${trayOpen === k}"><span class="e">${g.e}</span><span>${esc(g.l)}</span><svg class="car" viewBox="0 0 24 24"><path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('');
  $('tBar').querySelectorAll('.tCat').forEach(b => b.onclick = () => { const k = +b.dataset.k; trayOpen === k ? closeTray() : openTray(k); });
}
function openTray(k) {
  trayOpen = k; renderTools(); const g = TOOLS[k], tr = $('tTray');
  if (g.look) {
    tr.innerHTML = `<p class="tHint">Style</p><div class="styleRow">${LOOKS.map(([k, e, l]) => `<button type="button" data-k="${k}" aria-pressed="${state.theme === k}"><span class="e">${e}</span>${l}</button>`).join('')}</div>
      <p class="tHint">Colours</p><div class="palRow">${Object.entries(palsFor(state.theme)).map(([k, p]) => `<button type="button" data-k="${k}" aria-pressed="${palOf(state.theme, state.pal) === p}"><span class="sw">${p.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>${p.name}</button>`).join('')}</div>`;
    tr.querySelectorAll('.styleRow button').forEach(b => b.onclick = () => { checkpoint(); state.theme = b.dataset.k; if (!palsFor(state.theme)[state.pal]) state.pal = Object.keys(palsFor(state.theme))[0]; editor.reset(); render(); save(); markDid('look'); openTray(k); });
    tr.querySelectorAll('.palRow button').forEach(b => b.onclick = () => { checkpoint(); state.pal = b.dataset.k; editor.refresh(); save(); markDid('look'); openTray(k); });
  } else {
    const x = cur().sections.find(y => y.id === sel);
    tr.innerHTML = `<p class="tHint">${x ? (x.type === 'empty' ? 'Tap a tool to fill the empty box you picked.' : `Tap a tool to put it under the ${NAME[x.type].toLowerCase()} you picked.`) : 'Tap a tool to put it in your app.'}</p><div class="tGrid">${g.items.map((it, j) => `<button type="button" class="tItem" data-j="${j}"><span class="e">${it.e}</span><span><b>${esc(it.l)}</b><small>${esc(it.d)}</small></span></button>`).join('')}</div>`;
    tr.querySelectorAll('.tItem').forEach(b => b.onclick = () => useTool(g.items[+b.dataset.j]));
    if (g.layout) {
      tr.insertAdjacentHTML('afterbegin', `<p class="tHint">Pick a layout for this page. Your boxes move into the new pattern. To size one box, tap it and press ▦, or drag its corner.</p><div class="tGrid lays">${LAYOUT_LIST.map(([id, e, l, d]) => `<button type="button" class="tItem" data-lay="${id}"><span class="e lay">${e}</span><span><b>${l}</b><small>${d}</small></span></button>`).join('')}</div><p class="tHint" style="margin-top:12px">Add a box</p>`);
      tr.querySelectorAll('[data-lay]').forEach(b => b.onclick = () => { checkpoint(); applyLayout(cur(), b.dataset.lay); editor.refresh(); save(); markDid('size'); toast(`Layout: ${b.querySelector('b').textContent}.`); closeTray(); });
    }
  }
  tr.hidden = false;
  const btn = $('tBar').querySelector(`[data-k="${k}"]`); if (btn) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function closeTray() { trayOpen = null; $('tTray').hidden = true; renderTools(); }
document.addEventListener('pointerdown', e => { if (trayOpen != null && !e.target.closest('#tools')) closeTray(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && trayOpen != null) closeTray(); });
renderTools();
// ---------- Side panels: AI helper (left) and templates (right). On phones they slide up from the bottom. ----------
function openPanel(id, on) {
  for (const p of ['aiSide', 'tplSide']) $(p).classList.toggle('open', p === id ? on : false);
  if (id === 'aiSide' && on) setTimeout(() => { $('msgs').scrollTop = $('msgs').scrollHeight; if (!coarse) $('askInput').focus(); }, 50);
}
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openPanel(b.dataset.open, !$(b.dataset.open).classList.contains('open')));
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => openPanel(b.dataset.close, false));
function renderTemplates() {
  $('tplList').innerHTML = `<p class="tHint">Start a new app. Your app stays saved under “Keep building”.</p>${tplGroups(l => `<div class="tpls side">${l.map(t => `<button class="tpl" type="button" data-id="${t.id}">${tplMini(t)}<b>${t.e} ${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join('')}</div>`)}
    <p class="tHint" style="margin-top:16px">Daily pages: add a whole page to this app</p><div class="tGrid pages">${Object.entries(READY_PAGES.DAILY).map(([k, p]) => `<button type="button" class="tItem" data-ready="${k}"><span class="e">${p.e}</span><span><b>${esc(p.title)}</b><small>${esc(p.d)}</small></span></button>`).join('')}</div>
    <p class="tHint" style="margin-top:16px">Project pages</p><div class="tGrid pages">${Object.entries(READY_PAGES.PROJECT).map(([k, p]) => `<button type="button" class="tItem" data-ready="${k}"><span class="e">${p.e}</span><span><b>${esc(p.title)}</b><small>${esc(p.d)}</small></span></button>`).join('')}</div>
    <p class="tHint" style="margin-top:16px">More pages: a page and a button to it</p><div class="tGrid pages">${Object.entries(PAGE_TPLS).map(([k, p]) => `<button type="button" class="tItem" data-page="${k}"><span class="e">${{ results: '🏆', game: '🎮', map: '🗺️', about: '🙋', vote: '🗳️', facts: '💡' }[k]}</span><span><b>${esc(p.title)} page</b><small>A page + a button to it</small></span></button>`).join('')}</div>`;
  $('tplList').querySelectorAll('.tpl').forEach(b => b.onclick = () => { save(true); openPanel('tplSide', false); editor.reset(); fromTemplate(tplById(b.dataset.id)); });
  $('tplList').querySelectorAll('[data-page]').forEach(b => b.onclick = () => { useTool({ page: b.dataset.page }); openPanel('tplSide', false); });
  $('tplList').querySelectorAll('[data-ready]').forEach(b => b.onclick = () => { useTool({ ready: b.dataset.ready }); openPanel('tplSide', false); });
}
function renderBadge() {}

// ---------- Share: the whole app goes into the link, so any phone can open it ----------
const b64u = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
async function encodeApp(app) {
  const lite = { v: 2, name: app.name, theme: app.theme, pal: app.pal, screens: app.screens.map(s => ({ ...s, sections: s.sections.filter(x => x.type !== 'empty').map(x => x.type === 'image' ? { ...x, src: '' } : x.type === 'custom' ? { ...x, versions: undefined } : x) })) };
  const raw = new TextEncoder().encode(JSON.stringify(lite));
  if (window.CompressionStream) return 'z' + b64u(await pipe(raw, new CompressionStream('deflate-raw')));
  return 'j' + b64u(raw);
}
async function decodeApp(code) {
  const bytes = unb64u(code.slice(1));
  const raw = code[0] === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
  const app = JSON.parse(new TextDecoder().decode(raw));
  if (!app || app.v !== 2 || !Array.isArray(app.screens) || !app.screens.length) throw new Error('bad app');
  for (const s of app.screens) s.sections = (s.sections || []).filter(x => TYPES[x.type]);
  return app;
}
async function openShare() {
  const url = location.origin + location.pathname + '#app=' + await encodeApp(state);
  $('shLink').value = url; $('share').hidden = false;
  let qrOk = true;
  try { const q = qrcode(0, 'L'); q.addData(url); q.make(); $('qrBox').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
  catch { qrOk = false; $('qrBox').innerHTML = '<p class="say">Your app is too big for a QR code. Share the link instead, or take out a few boxes.</p>'; }
  const hasPhoto = state.screens.some(s => s.sections.some(x => x.type === 'image' && x.src));
  $('shNote').innerHTML = `<b>This code shows your app as it is right now.</b> If you change your app, press Share again to get a new code.` +
    (hasPhoto ? ' Photos stay on your device, so they won\'t show for others.' : '') + ' Scores, votes and ticks are on each person\'s own phone.' + (qrOk && url.length > 1500 ? ' Big app = busy code. Hold the phone close to scan it.' : '');
  markDid('share');
}
$('bShare').onclick = openShare;
$('shClose').onclick = () => { $('share').hidden = true; };
$('share').onclick = e => { if (e.target === $('share')) $('share').hidden = true; };
$('shSend').hidden = !navigator.share;
$('shSend').onclick = async () => { try { await navigator.share({ title: state.name, text: `Try my app: ${state.name}`, url: $('shLink').value }); } catch {} };
$('shCopy').onclick = async () => { try { await navigator.clipboard.writeText($('shLink').value); toast('Link copied!'); } catch { $('shLink').select(); toast('Press Ctrl+C (or hold and copy) to copy the link.'); } };

let shared = false;
async function openShared(code) {
  try { state = await decodeApp(code); } catch { toast("That app link looks broken. Ask for a new code."); history.replaceState(null, '', location.pathname); return false; }
  state.id = uid(); state.chat = []; state.cur = state.screens[0].id; shared = true;
  $('start').hidden = true; $('preview').hidden = false; $('preview').classList.add('shared'); $('preview').classList.toggle('goofy', state.theme === 'goofy');
  $('pExit').innerHTML = '✏️ Make my own copy';
  previewer.hist = []; previewer.show(state.cur);
  window.AppMode && AppMode.enter(state, code);
  return true;
}

// ---------- Step-by-step list: what to do next, ticked off as the kid does it ----------
const FEATS = [
  { k: 'map', e: '🗺️', label: 'Show buses on a map', cmd: 'Add a map with live buses', step: 'Tap a bus on the map to see where it goes.' },
  { k: 'list', e: '🚌', label: 'List buses close to me', cmd: 'Add a list of buses near me', step: 'Tap a bus in the list.' },
  { k: 'quiz', e: '🎯', label: 'A bus guessing game', cmd: 'Add a guess the bus game', step: 'Play one round of your game.' },
  { k: 'score', e: '⭐', label: 'Keep score', cmd: 'Add a score', step: 'Tap +1 on your score.' },
  { k: 'timer', e: '⏱️', label: 'A timer', cmd: 'Add a 30 second timer', step: 'Press Start on your timer.' },
  { k: 'stat', e: '🔢', label: 'Count the buses', cmd: 'Add a live count of buses', step: 'Tap the count, then type: make it blue' },
  { k: 'image', e: '📷', label: 'A photo', cmd: 'Add a photo', step: 'Tap the photo box and pick a picture.' },
  { k: 'button', e: '➡️', label: 'A button to a new page', cmd: 'Add a button that goes to a new page', step: 'Tap your button two times to go to the new page.' }
];
function markDid(k) {
  if (!state || !state.steps) return;
  const st = state.steps.find(s => s.k === k && !s.done); if (!st) return;
  st.done = true; save(); renderSteps(); renderBadge();
  if (state.steps.every(s => s.done)) say('You did every step. You made a real app! 🎉 Keep adding things, or press “Try my app” to show it to someone.');
}
function renderSteps() {
  const ol = $('steps'); if (!state.steps) { ol.hidden = true; return; } ol.hidden = false;
  const done = state.steps.filter(s => s.done).length, now = state.steps.find(s => !s.done);
  ol.innerHTML = `<li class="sh"><span>Your steps</span><span>${now ? `Step ${state.steps.indexOf(now) + 1} of ${state.steps.length}` : 'All done'}</span></li>` +
    state.steps.map((s, i) => `<li class="st${s.done ? ' done' : ''}${s === now ? ' now' : ''}"><i>${s.done ? '✓' : i + 1}</i><span>${esc(s.text)}</span></li>`).join('') +
    (now ? '' : '<li class="yay">You made an app! 🎉</li>');
  if (!now && innerWidth <= 900) ol.querySelectorAll('.st').forEach(li => li.style.display = 'none');
}
function checkEmpty() { if (state && state.steps && !state.screens.some(s => s.sections.some(x => x.type === 'empty'))) markDid('empty'); }

// ---------- Start: a few easy questions ----------
const W = { step: -1, idea: '', kind: null, feats: new Set(), name: '', emoji: '' };
const EMOJIS = ['🚌', '🗺️', '🎯', '⭐', '🚀', '🌈', '🐶', '🍕', '⚡', '🎉'];
const IDEAS = ['Find my bus fast', 'A game where you guess the bus', 'A geography guessing game', 'Track the space station', 'Is the air clean today?', 'Help my friends get to school'];
function guessKind(v) { return /\b(game|guess|play|quiz|race|points|fun|challenge|win)\b/i.test(v) ? 'game' : 'helper'; }
function guessFeats(v, kind) {
  const f = new Set(), t = v.toLowerCase();
  if (/\b(guess|game|quiz|play)\b/.test(t)) f.add('quiz').add('score');
  if (/\b(map|where|find|track|see)\b/.test(t)) f.add('map');
  if (/\b(near|close|closest|next|list|school|home)\b/.test(t)) f.add('list');
  if (/how many|count|number/.test(t)) f.add('stat');
  if (/\b(timer|time|fast|race|quick)\b/.test(t) && kind === 'game') f.add('timer');
  if (/\b(photo|picture|pic)\b/.test(t)) f.add('image');
  if (kind === 'helper' && f.has('map') && f.size === 1 && /\bbus/.test(t)) f.add('list');
  if (!f.size) (kind === 'game' ? ['quiz', 'score'] : ['map', 'list']).forEach(k => f.add(k));
  return f;
}
const TPLS = [
  { id: 'blank-app', e: '✏️', name: 'Blank app', desc: 'Dark, calm and empty. You decide everything.', theme: 'pulse', pal: 'mono', title: 'My app', emoji: '', cmds: [null, null, null] },
  { id: 'blank-bright', e: '🎈', name: 'Blank bright app', desc: 'Bright and bubbly instead of dark. You decide the rest.', theme: 'bright', pal: 'pop', title: 'My app', emoji: '', cmds: [null, null, null] },
  { id: 'blank-game', e: '🎮', name: 'Blank game', desc: 'Dark and empty. Make any game.', theme: 'pulse', pal: 'violet', title: 'My game', emoji: '🎉', cmds: [null, null, null] },
  { id: 'bus', e: '🚌', name: 'Bus tracker', desc: 'Live buses, closest ones, bus count.', theme: 'pulse', pal: 'ice', title: 'Bus Buddy', emoji: '🚌', text: 'See every bus near you, live.', cmds: ['Add a map with live buses', 'Add a list of buses near me', 'Add a live count of buses'] },
  { id: 'guess', e: '🎯', name: 'Guess the bus', desc: 'A game with score and timer.', theme: 'pulse', pal: 'gold', title: 'Bus Hunt', emoji: '🎯', text: 'Can you guess the bus?', cmds: ['Add a guess the bus game', 'Add a score', 'Add a 60 second timer'] },
  { id: 'vote', e: '🗳️', name: 'Class vote', desc: 'Ask a question, everyone votes.', theme: 'pulse', pal: 'violet', title: 'Class Vote', emoji: '🗳️', text: 'Tap your answer!', cmds: [{ type: 'poll', question: 'What should we do at recess?', options: ['Tag', 'Soccer', 'Drawing'] }, { type: 'text', text: 'Make your own question by tapping on it.' }] },
  { id: 'todo', e: '✅', name: 'To-do list', desc: 'Things to do, with a timer.', theme: 'glass', pal: 'night', title: 'My Day', emoji: '✅', text: 'Tick things off as you go.', cmds: [{ type: 'check', title: 'Before school', items: ['Pack my bag', 'Eat breakfast', 'Catch the bus'] }, 'Add a 5 minute timer'] },
  { id: 'score', e: '🏆', name: 'Scoreboard', desc: 'Two teams, one timer.', theme: 'pulse', pal: 'ember', title: 'Scoreboard', emoji: '🏆', text: 'Who will win?', cmds: [{ type: 'score', label: 'Team A' }, { type: 'score', label: 'Team B', color: '#7b2cbf' }, 'Add a 60 second timer'] },
  { id: 'facts', e: '💡', name: 'Fact cards', desc: 'Teach people about your topic.', theme: 'pulse', pal: 'ice', title: 'Fun Facts', emoji: '💡', text: 'Things you might not know.', cmds: [{ type: 'card', emoji: '🌍', title: 'Fact 1', text: 'Write a fact here.' }, { type: 'card', emoji: '🚀', title: 'Fact 2', text: 'Write another fact.' }, { type: 'card', emoji: '🐙', title: 'Fact 3', text: 'One more!' }] },
  { id: 'story', e: '📖', name: 'Story', desc: 'Pages that go on to the next part.', theme: 'pulse', pal: 'violet', title: 'My Story', emoji: '📖', text: 'Once upon a time…', cmds: [{ type: 'sticker', emoji: '🚀' }, { type: 'text', text: 'Write the start of your story here.' }, { type: 'button', label: 'Next part', to: 'new:Part 2' }] },
  { id: 'event', e: '🎪', name: 'Event', desc: 'Countdown and what to bring.', theme: 'pulse', pal: 'ice', title: 'Field Trip', emoji: '🎪', text: 'Everything you need to know.', cmds: [{ type: 'card', emoji: '📍', title: 'When and where', text: 'Friday, 9 AM, at the front door.' }, { type: 'check', title: 'Bring', items: ['Lunch', 'Water', 'Jacket'] }, 'Add a 10 minute timer'] },
  { id: 'about', e: '👋', name: 'About me', desc: 'Show who you are and what you love.', theme: 'glass', pal: 'night', title: 'All About Me', emoji: '👋', text: 'Hi! This is me.', cmds: [{ type: 'card', emoji: '🙋', title: 'My name is…', text: 'Write about you.' }, { type: 'card', emoji: '❤️', title: 'Things I love', text: 'Games, pizza, …' }, { type: 'poll', question: 'Guess my favourite colour!', options: ['Red', 'Blue', 'Green'] }] },
  { id: 'science', e: '🔬', name: 'Science fair', desc: 'Question, guess, results, vote.', theme: 'pulse', pal: 'mint', title: 'My Experiment', emoji: '🔬', text: 'What I wanted to find out.', cmds: [{ type: 'card', emoji: '❓', title: 'My question', text: '' }, { type: 'card', emoji: '🤔', title: 'My guess', text: '' }, { type: 'card', emoji: '📊', title: 'What happened', text: '' }, { type: 'poll', question: 'Did my guess come true?', options: ['Yes', 'No'] }] },
  { id: 'trip', e: '🗺️', name: 'Trip planner', desc: 'Map, nearby buses, what to bring.', theme: 'pulse', pal: 'ice', title: 'Trip Planner', emoji: '🗺️', text: 'Get there on time.', cmds: ['Add a map with live buses', 'Add a list of buses near me', { type: 'check', title: 'Bring', items: ['Bus pass', 'Water', 'Snack'] }] },
  { id: 'club', e: '⚽', name: 'Club page', desc: 'Meeting info, vote, sign up.', theme: 'pulse', pal: 'ember', title: 'Our Club', emoji: '⚽', text: 'Everyone is welcome!', cmds: [{ type: 'card', emoji: '📅', title: 'We meet', text: 'Tuesdays after school.' }, { type: 'poll', question: 'What should we do next?', options: ['', '', ''] }, { type: 'button', label: 'Join us', to: 'new:Join' }] },
  { id: 'quizshow', e: '🎤', name: 'Game show', desc: 'Two pages: play, then results.', theme: 'pulse', pal: 'violet', title: 'Game Show', emoji: '🎤', text: 'Are you ready?', cmds: [{ type: 'quiz' }, { type: 'score' }, { type: 'timer', secs: 30 }, { type: 'button', label: 'See results', to: 'new:Results' }] }
];
const TPLCAT = { 'blank-app': 'Start fresh', 'blank-bright': 'Start fresh', 'blank-game': 'Start fresh', bus: 'Buses', guess: 'Buses', trip: 'Buses' };
TPLS.forEach(t => { t.cat = t.cat || TPLCAT[t.id] || 'School and fun'; });
if (window.GAMES) TPLS.unshift(...GAMES.templates);
const TPLCATS = ['Personal dashboards', 'World games', 'Real-data games', 'Real-world helpers', 'Buses', 'School and fun', 'Start fresh'];
const tplGroups = cards => TPLCATS.map(c => [c, TPLS.filter(t => t.cat === c)]).filter(([, l]) => l.length).map(([c, l]) => `<p class="tplCat">${esc(c)}</p>${cards(l)}`).join('');
const tplById = id => TPLS.find(t => t.id === id);
function tplMini(t) {
  const p = palOf(t.theme, t.pal) || {}, LB = { pulse: [DARK, DARK, '#171b24'], bright: ['#fff7e8', '#fff', '#fff'], glass: [p['--gbg'], 'rgba(255,255,255,.2)', 'rgba(255,255,255,.28)'] }[t.theme];
  const hb = p['--hBg'] || (LB ? LB[1] : t.theme === 'goofy' ? '#ff5d8f' : '#fff'), bg = p['--sBg'] || p['--gbg'] || (LB ? LB[0] : t.theme === 'goofy' ? '#fff4d6' : '#f6f7fb'), mc = p['--card'] || (LB ? LB[2] : '#fff');
  const TI = { weather: '🌦️', chart: '📈', map: '🗺️', bus: '🗺️', list: '🚌', stat: '🔢', quiz: '🎯', score: '⭐', timer: '⏱️', check: '✅', poll: '🗳️', button: '➡️', image: '📷', sticker: '😎', card: '🃏', text: '📝' };
  const icon = c => c == null ? '' : TI[typeof c === 'string' ? nounsIn(c.toLowerCase())[0] : c.type] || (isGame(c.type) ? GAMES.info[c.type].e : '⬜');
  return `<div class="mini lk-${t.theme}" style="--mb:${bg};--mh:${hb};--mhi:${t.theme === 'glass' || t.theme === 'pulse' ? '#fff' : textOn(hb)};--mc:${mc};--ma:${p['--accent'] || '#2f5bea'}"><div class="mh">${esc(t.title)}</div><i style="min-height:26px">${t.emoji || ''}</i>${t.cmds.filter(c => c != null).map(c => `<i>${icon(c)}</i>`).join('')}</div>`;
}
function fromTemplate(t) {
  const hero = { id: uid(), type: 'hero', emoji: t.emoji, title: t.title, text: t.text || '' };
  const scr = { id: uid(), title: 'Home', sections: [hero].concat(t.cmds.filter(c => c != null).map(emptySec)) };
  state = { v: 2, id: uid(), name: t.title, theme: t.theme, pal: t.pal, screens: [scr], cur: scr.id, chat: [] };
  sel = null;
  for (const c of t.cmds) {
    if (c == null) continue;
    if (typeof c === 'string') interpretOne(c);
    else { const props = Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'type')); if (String(props.to).startsWith('new:')) props.to = addScreen(props.to.slice(4)).id; put(c.type, props); }
    sel = null;
  }
  state.cur = scr.id; justAdded.clear();
  openEditor();
  say(`Here's your ${t.name.toLowerCase().replace(/ app$/, '')} app. Change anything! Tap a box to change it, or tap ➕ Add to put in more. Ask me here if you get stuck.`);
}
function wiz() {
  const el = $('wiz'), N = 4, dots = `<div class="dots">${Array.from({ length: N }, (_, i) => `<i class="${i <= W.step ? 'on' : ''}"></i>`).join('')}</div>`;
  const nav = (next, back = true) => `<div class="wizNav">${back ? '<button class="ghost big" data-go="back" type="button">Back</button>' : ''}<button class="primary big" data-go="next" type="button">${next}</button></div>`;
  if (W.step === -1) {
    const apps = recentApps();
    el.innerHTML = `<h1 id="startTitle">Let's make an app!</h1><p class="say">How do you want to start?</p>
      <div class="ways">
        <button class="way" type="button" data-w="me"><span class="e">🎒</span><span><b>Made for me</b><span>3 quick taps: your school, weather, teams, stocks… Your own daily app.</span></span></button>
        <button class="way" type="button" data-w="proj"><span class="e">🚀</span><span><b>A class project</b><span>Ready pages for your pitch: problem, solution, live data, team, vote.</span></span></button>
        <button class="way" type="button" data-w="q"><span class="e">🪄</span><span><b>Describe my idea</b><span>Tell me your idea, I'll set it up, then you change anything.</span></span></button>
        <button class="way" type="button" data-w="t"><span class="e">🧩</span><span><b>Pick a template</b><span>Start from a game, a vote, a tracker and more.</span></span></button>
        <button class="way" type="button" data-w="b"><span class="e">✏️</span><span><b>Start with a blank app</b><span>Design it all yourself.</span></span></button>
        <button class="way" type="button" data-w="join"><span class="e">👥</span><span><b>Join a friend's app <small class="newTag">New</small></b><span>Got a code from a friend? Build the same app together, at the same time.</span></span></button>
        <a class="way" href="free/"><span class="e">🎨</span><span><b>Free design <small class="newTag">New</small></b><span>Text boxes, fonts, shapes and pictures anywhere. No phone frame.</span></span></a>
      </div>${apps.length ? `<p class="pLabel" style="margin-top:22px">Keep building</p><div class="ideas">${apps.map(a => `<button type="button" data-id="${esc(a.id)}">${a.room ? '👥 ' : ''}${esc(a.name)}</button>`).join('')}</div>` : ''}`;
    el.querySelectorAll('.way').forEach(b => b.onclick = () => { const w = b.dataset.w; if (w === 'join') return Together.askCode(); if (w === 'me' || w === 'proj') return QuickStart.open(w === 'me' ? 'personal' : 'project'); if (w === 'q') W.step = 0; else if (w === 't') W.step = -2; else return fromTemplate(tplById('blank-app')); wiz(); });
    el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { state = allApps()[b.dataset.id]; openEditor(); });
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {});
    return;
  } else if (W.step === -2) {
    el.innerHTML = `<h1>Pick a template</h1><p class="say">They all work right away. It's only a start: you can change every part.</p>${tplGroups(l => `<div class="tpls">${l.map(t => `<button class="tpl" type="button" data-id="${t.id}">${tplMini(t)}<b>${t.e} ${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join('')}</div>`)}
      <div class="wizNav"><button class="ghost big" data-go="home" type="button">Back</button></div>`;
    el.querySelectorAll('.tpl').forEach(b => b.onclick = () => { W.step = -1; fromTemplate(TPLS.find(t => t.id === b.dataset.id)); });
    el.querySelector('[data-go]').onclick = () => { W.step = -1; wiz(); };
    return;
  } else if (W.step === 0) {
    el.innerHTML = `${dots}<h1 id="startTitle">What is your app about?</h1><p class="say">Say it in your own words. One sentence is plenty.</p>
      <textarea id="wIdea" class="bigInput" rows="2" maxlength="140" placeholder="My app helps people…">${esc(W.idea)}</textarea>
      <div class="ideas">${IDEAS.map(i => `<button type="button">${esc(i)}</button>`).join('')}</div>
      ${nav('Next')}`;
    const inp = $('wIdea'); inp.focus();
    inp.oninput = () => { W.idea = inp.value; };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); next(); } };
    el.querySelectorAll('.ideas button').forEach(b => b.onclick = () => { W.idea = inp.value = b.textContent; inp.focus(); });
  } else if (W.step === 1) {
    el.innerHTML = `${dots}<h1>Is it a game or a helper?</h1><p class="say">${W.idea ? `“${esc(W.idea)}” sounds like a <b>${W.kind === 'game' ? 'game' : 'helper'}</b>. You choose.` : 'You choose.'}</p>
      <div class="choices" role="radiogroup">
        <button class="choice" role="radio" type="button" data-k="game" aria-checked="${W.kind === 'game'}"><span class="e">🎮</span><b>A game</b><span>Fun to play, dark and sleek</span></button>
        <button class="choice" role="radio" type="button" data-k="helper" aria-checked="${W.kind === 'helper'}"><span class="e">🧭</span><b>A helper</b><span>Clean and calm, helps people</span></button>
      </div>${readyMade()}${nav('Next')}`;
    el.querySelectorAll('.choice').forEach(b => b.onclick = () => { W.kind = b.dataset.k; W.feats = guessFeats(W.idea, W.kind); wiz(); });
    el.querySelectorAll('[data-ready]').forEach(b => b.onclick = () => { const t = tplById(b.dataset.ready); W.step = -1; W.idea = ''; W.kind = null; fromTemplate(t); });
  } else if (W.step === 2) {
    el.innerHTML = `${dots}<h1>What should your app do?</h1><p class="say">Pick 1 to 4 things. I picked some for you, change them if you like.</p>
      <div class="feats">${FEATS.map(f => `<button class="feat" type="button" data-k="${f.k}" aria-pressed="${W.feats.has(f.k)}"><span class="e">${f.e}</span><span>${f.label}</span><span class="ck"></span></button>`).join('')}</div>
      ${nav('Next')}<p class="wizNote">The bus parts use real Seattle buses that are driving right now.</p>`;
    el.querySelectorAll('.feat').forEach(b => b.onclick = () => {
      const k = b.dataset.k; if (W.feats.has(k)) W.feats.delete(k); else if (W.feats.size < 4) W.feats.add(k); else return toast('That is 4 already. Take one away first.');
      b.setAttribute('aria-pressed', W.feats.has(k));
    });
  } else {
    if (!W.name) W.name = W.kind === 'game' ? 'Bus Hunt' : 'Bus Buddy';
    if (!W.emoji) W.emoji = W.kind === 'game' ? '🎯' : '🚌';
    el.innerHTML = `${dots}<h1>Give your app a name</h1><p class="say">You can change it later.</p>
      <input id="wName" class="bigInput" maxlength="24" value="${esc(W.name)}">
      <p class="say" style="margin:18px 0 0">Pick a picture for it:</p>
      <div class="emojis">${EMOJIS.map(e => `<button type="button" aria-pressed="${e === W.emoji}">${e}</button>`).join('')}</div>
      ${nav('Make my app ✨')}`;
    $('wName').oninput = e => { W.name = e.target.value; };
    $('wName').onkeydown = e => { if (e.key === 'Enter') next(); };
    el.querySelectorAll('.emojis button').forEach(b => b.onclick = () => { W.emoji = b.textContent; el.querySelectorAll('.emojis button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  }
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => b.dataset.go === 'next' ? next() : (W.step = W.step === 0 ? -1 : W.step - 1, wiz()));
}
// If the idea sounds like one of the ready-made games, offer it in one tap.
function readyMade() {
  const k = window.GAMES && GAMES.match(W.idea), t = k && GAMES.templates.find(x => x.type === k);
  return t ? `<p class="say" style="margin:18px 0 8px">Good news: we already have one like that, built and ready.</p><button class="way" type="button" data-ready="${t.id}"><span class="e">${t.e}</span><span><b>Use “${esc(t.name)}”</b><span>${esc(t.desc)}</span></span></button>` : '';
}
function next() {
  if (W.step === 0) { if (!W.idea.trim()) return toast('Write a few words about your app first, or tap an idea.'); if (!W.kind) { W.kind = guessKind(W.idea); W.feats = guessFeats(W.idea, W.kind); } }
  if (W.step === 1 && !W.kind) return toast('Pick game or helper.');
  if (W.step === 2 && !W.feats.size) return toast('Pick at least one thing.');
  if (W.step === 3) return build();
  W.step++; wiz();
}
function build() {
  const theme = 'pulse', name = W.name.trim() || 'My app';
  const feats = FEATS.filter(f => W.feats.has(f.k));
  const hero = { id: uid(), type: 'hero', emoji: W.emoji, title: name, text: cap(W.idea.trim()) };
  const scr = { id: uid(), title: 'Home', sections: [hero].concat(feats.map(emptySec), [emptySec()]) };
  state = { v: 2, id: uid(), name, idea: W.idea.trim(), theme, pal: W.kind === 'game' ? 'violet' : 'mono', screens: [scr], cur: scr.id, chat: [] };
  sel = null; for (const f of feats) { interpretOne(f.cmd); sel = null; }
  justAdded.clear();
  state.steps = [{ k: 'name', text: 'Name your app', done: true }]
    .concat(feats.map(f => ({ k: f.k, text: f.step, done: false })))
    .concat([{ k: 'empty', text: 'Tap ➕ Add and put in something new.', done: false }, { k: 'look', text: 'Tap Design, then Colours & style. Keep it dark, or make it bright and bubbly.', done: false }, { k: 'try', text: 'Press “Try my app” and use it like a real app.', done: false }, { k: 'share', text: 'Press Share so your class can open it.', done: false }]);
  openEditor('help');
  say(`Here is ${name}! ${W.emoji} I put in ${feats.map(f => f.label.toLowerCase()).join(', ')}. They already work. Try them!`);
  say(`Follow the steps above, one at a time. You can also type to me, like “make the buses bigger” or “add a timer”.`);
  W.step = -1; W.idea = ''; W.kind = null; W.feats = new Set(); W.name = ''; W.emoji = '';
}
function openEditor(t) {
  $('start').hidden = true; $('app').hidden = false; sel = null; undoStack = [];
  state.chat = state.chat || [];
  editor.reset(); editor.hist = []; $('msgs').innerHTML = ''; state.chat.forEach(drawMsg);
  render(); renderSteps(); renderBadge(); suggest(); save(); renderTemplates(); AI.status();
  openPanel('aiSide', innerWidth <= 900 ? t === 'help' : false);
  window.Together && Together.opened();
}
$('bHome').onclick = () => { save(true); window.Together && Together.closed(); editor.reset(); $('app').hidden = true; $('start').hidden = false; W.step = -1; wiz(); };
if (location.hash.startsWith('#app=')) openShared(location.hash.slice(5)).then(ok => { if (!ok) wiz(); }); else wiz();
addEventListener('hashchange', () => { if (location.hash.startsWith('#app=')) openShared(location.hash.slice(5)); });
