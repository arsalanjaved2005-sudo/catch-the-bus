// App Builder (preview): build a phone app one section at a time by saying what goes in each section.
// Requests are matched to reliable ready-made sections with simple phrase rules. No AI model yet.
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const coarse = matchMedia('(pointer:coarse)').matches;
const TAP = coarse ? 'Tap' : 'Click';
const KEY = 'sb-app-v2';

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
const NAME = { empty: 'Empty box', hero: 'Title', text: 'Text', map: 'Map', list: 'Bus list', quiz: 'Guess game', timer: 'Timer', score: 'Score', stat: 'Live count', button: 'Button', image: 'Photo' };
const CARD = new Set(['map', 'list', 'quiz', 'timer', 'score', 'stat', 'image', 'hero']);

// ---------- Project state ----------
let state = null, sel = null, undoStack = [];
const justAdded = new Set();
const scrById = id => state.screens.find(s => s.id === id);
const cur = () => scrById(state.cur) || state.screens[0];
const home = () => state.screens[0];
const findSec = id => { for (const s of state.screens) { const x = s.sections.find(x => x.id === id); if (x) return x; } return null; };
const emptySec = () => ({ id: uid(), type: 'empty' });

function blankScreen(title) { return { id: uid(), title: cap(title || 'Screen ' + (state.screens.length + 1)), sections: [emptySec(), emptySec()] }; }
let saveT = null;
function save(now) {
  clearTimeout(saveT);
  const go = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); $('saved').textContent = 'Saved on this device'; }
    catch { $('saved').textContent = 'Not saved: too big'; toast('This app is too big to save on this device. Try a smaller photo.'); }
  };
  now ? go() : (saveT = setTimeout(go, 300));
}
function loadSaved() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 2 ? s : null; } catch { return null; } }
function checkpoint() { undoStack.push(JSON.stringify(state)); if (undoStack.length > 60) undoStack.shift(); }
function undo() {
  if (!undoStack.length) { toast('Nothing to undo yet.'); return false; }
  const chat = state.chat, steps = state.steps; state = JSON.parse(undoStack.pop()); state.chat = chat; state.steps = steps;
  if (sel && !findSec(sel)) sel = null;
  editor.reset(); render(); save(); return true;
}

// ---------- Live bus data (published by this repo's GitHub job) ----------
const Live = {
  data: null, err: false, subs: new Set(), timer: null,
  sub(fn) { this.subs.add(fn); if (!this.timer) { this.load(); this.timer = setInterval(() => this.load(), 120000); } else if (this.data || this.err) setTimeout(fn); return () => this.subs.delete(fn); },
  async load() {
    try { const r = await fetch('../data.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; this.data = await r.json(); this.err = false; }
    catch { this.err = true; }
    this.subs.forEach(fn => fn());
  },
  ago() { return this.data ? Math.max(0, Math.round((Date.now() / 1000 - this.data.feedTime) / 60)) : null; },
  agoText() { const a = this.ago(); return a == null ? '' : a < 1 ? 'just now' : a + ' min ago'; },
  buses(route) { const all = this.data ? this.data.buses : []; return route ? all.filter(b => normRoute(b.route) === normRoute(route)) : all; },
  topRoute() { const n = {}; for (const b of this.buses()) n[b.route] = (n[b.route] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || '44'; }
};
const normRoute = s => String(s || '').toLowerCase().replace(/rapid\s*ride|route|line|\s|-/g, '').replace(/^0+(?=\d)/, '');
const DOWNTOWN = [47.6062, -122.3321];
function meters(a, b) { const R = 6371e3, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const distText = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1609).toFixed(1) + ' mi';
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

// ---------- Section types ----------
const FILL = { 'Map with live buses': 'Make this a map with live buses', 'Bus list': 'Make this a list of buses near me', 'Button': 'Make this a button that goes to a new page', 'Text': 'Make this text', 'Live count': 'Make this a live count of buses', 'Guess game': 'Make this a guess the bus game', 'Score': 'Make this a score', 'Timer': 'Make this a 30 second timer' };
const TYPES = {
  empty: {
    mount(el, x, scr) {
      return {
        update() {
          if (el.dataset.k === state.theme) return; el.dataset.k = state.theme;
          const opts = state.theme === 'goofy' ? ['Guess game', 'Map with live buses', 'Score', 'Timer', 'Button'] : ['Map with live buses', 'Bus list', 'Button', 'Text', 'Live count'];
          el.innerHTML = `<p><b>Empty box</b>${TAP} here and tell me what goes in it, or pick one:</p><div class="fillChips">${opts.map(o => `<button type="button">${o}</button>`).join('')}</div>`;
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
      el.innerHTML = '<div class="tl"><span class="lbl"></span><span class="big"></span><div class="bar"><i></i></div></div><div class="ctrls"><button class="go" type="button"></button><button class="soft rs" type="button">Reset</button></div>';
      const num = el.querySelector('.big'), bar = el.querySelector('.bar i'), go = el.querySelector('.go');
      let secs = x.secs, left = x.secs, iv = null;
      const paint = () => {
        num.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
        bar.style.transform = `scaleX(${secs ? left / secs : 0})`;
        go.textContent = iv ? 'Pause' : left === secs ? 'Start' : left ? 'Go' : 'Again';
        el.classList.toggle('done', left === 0);
      };
      const stop = () => { clearInterval(iv); iv = null; };
      go.onclick = e => { e.stopPropagation(); markDid('timer'); if (iv) { stop(); return paint(); } if (!left) left = secs; iv = setInterval(() => { left = Math.max(0, left - 1); if (!left) stop(); paint(); }, 1000); paint(); };
      el.querySelector('.rs').onclick = e => { e.stopPropagation(); stop(); left = secs; paint(); };
      return {
        update(x) { el.querySelector('.lbl').textContent = x.label || 'Timer'; el.style.setProperty('--bcol', x.color || ''); el.style.setProperty('--sz', x.sz || 1); if (x.secs !== secs) { stop(); secs = left = x.secs; } paint(); },
        start() { if (!iv) go.click(); }, destroy: stop
      };
    }
  },
  score: {
    mount(el, x, scr) {
      el.innerHTML = '<div class="tl"><span class="lbl"></span><span class="big">0</span></div><div class="ctrls"><button class="soft dn" type="button" aria-label="Minus one">−1</button><button class="up" type="button" aria-label="Plus one">+1</button></div>';
      const num = el.querySelector('.big'); let v = 0;
      const step = () => (findSec(x.id) || x).step || 1;
      const set = d => { v = Math.max(0, v + d); num.textContent = v; num.classList.remove('bump'); void num.offsetWidth; num.classList.add('bump'); };
      el.querySelector('.up').onclick = e => { e.stopPropagation(); set(step()); markDid('score'); };
      el.querySelector('.dn').onclick = e => { e.stopPropagation(); set(-step()); };
      const off = scr.on('point', n => set(n * step()));
      return { update(x) { el.querySelector('.lbl').textContent = x.label || 'Score'; el.style.setProperty('--bcol', x.color || ''); el.style.setProperty('--sz', x.sz || 1); }, destroy: off };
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
  image: {
    mount(el, x, scr) {
      return {
        update(x) {
          el.style.setProperty('--mh', HEIGHTS[x.h ?? 1] + 'px');
          const k = (x.src || '') + scr.mode; if (el.dataset.k === k) return; el.dataset.k = k;
          el.innerHTML = x.src ? `<img alt="" src="${esc(x.src)}">` : `<div class="imgPh">${ICON.image}<span>${scr.mode === 'edit' ? TAP + ' to choose a photo' : 'Photo'}</span></div>`;
        },
        click() { if (scr.mode === 'edit' && !(findSec(x.id) || x).src) pickImage(x.id); }
      };
    }
  }
};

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
      this.el.innerHTML = `<div class="bgfx"></div><header class="appHead"><button class="hb back" type="button" aria-label="Back">${ICON.back}</button><h1></h1></header><div class="appBody"></div><nav class="tabBar"></nav>`;
      this.body = this.el.querySelector('.appBody');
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
    this.el.className = `screen t-${state.theme} mode-${this.mode}`;
    this.el.querySelector('.bgfx').innerHTML = state.theme === 'goofy' ? '<i class="blob a"></i><i class="blob b"></i><i class="blob c"></i>' : '';
    const h1 = this.el.querySelector('h1'); if (document.activeElement !== h1) h1.textContent = s.title;
    this.el.querySelector('.back').hidden = !this.hist.length;
    const tabs = this.el.querySelector('.tabBar');
    tabs.hidden = state.screens.length < 2;
    tabs.innerHTML = state.screens.slice(0, 5).map((t, k) => `<button class="tab" type="button" data-id="${t.id}" aria-current="${t.id === s.id}">${k === 0 ? ICON.home : ICON.dot}<span>${esc(t.title)}</span></button>`).join('');
    tabs.querySelectorAll('.tab').forEach(b => b.onclick = () => this.go(b.dataset.id, true));
    const seen = new Set(); let k = 0;
    for (const x of s.sections) {
      if (this.mode === 'preview' && x.type === 'empty') continue;
      seen.add(x.id);
      let i = this.inst.get(x.id);
      if (i && i.type !== x.type) { i.destroy && i.destroy(); i.wrap.remove(); this.inst.delete(x.id); i = null; }
      if (!i) { i = this.make(x); this.inst.set(x.id, i); }
      if (this.body.children[k] !== i.wrap) this.body.insertBefore(i.wrap, this.body.children[k] || null);
      i.wrap.classList.toggle('sel', this.mode === 'edit' && sel === x.id);
      i.update(x); k++;
    }
    for (const [id, i] of this.inst) if (!seen.has(id)) { i.destroy && i.destroy(); i.wrap.remove(); this.inst.delete(id); }
  }
  make(x) {
    const wrap = document.createElement('div');
    wrap.className = `sec s-${x.type}${CARD.has(x.type) ? ' card' : ''}${['timer', 'score', 'stat'].includes(x.type) ? ' s-tile' : ''}`; wrap.dataset.id = x.id;
    this.body.append(wrap); // in the page before mounting, so maps can measure themselves
    const i = TYPES[x.type].mount(wrap, x, this);
    if (this.mode === 'edit') {
      const tools = document.createElement('div'); tools.className = 'secTools';
      tools.innerHTML = `<button class="nm" tabindex="-1">${NAME[x.type]}</button><button class="mu" type="button" aria-label="Move up">${ICON.up}</button><button class="md" type="button" aria-label="Move down">${ICON.down}</button><button class="rm" type="button" aria-label="Remove">${ICON.x}</button>`;
      tools.querySelector('.mu').onclick = e => { e.stopPropagation(); moveSec(x.id, -1); };
      tools.querySelector('.md').onclick = e => { e.stopPropagation(); moveSec(x.id, 1); };
      tools.querySelector('.rm').onclick = e => { e.stopPropagation(); removeSec(x.id); };
      wrap.append(tools);
    }
    if (justAdded.has(x.id)) { wrap.classList.add('pop'); justAdded.delete(x.id); if (this.mode === 'edit') setTimeout(() => wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60); }
    wrap.addEventListener('click', () => { if (this.preSel === x.id || this.mode !== 'edit') i.click && i.click(); });
    i.wrap = wrap; i.type = x.type; return i;
  }
  go(id, isTab) {
    if (id === this.id) return;
    if (isTab) this.hist = []; else this.hist.push(this.id);
    if (this.mode === 'edit') { state.cur = id; sel = null; save(); }
    this.show(id); this.body.scrollTop = 0;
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
  $('screens').innerHTML = state.screens.map(s => `<button class="scrBtn" type="button" data-id="${s.id}" aria-current="${s.id === cur().id}"><i class="ic"></i><span>${esc(s.title)}</span></button>`).join('') + '<button class="addScr" id="bAddScr" type="button">+ Page</button>';
  $('screens').querySelectorAll('.scrBtn').forEach(b => b.onclick = () => editor.go(b.dataset.id, true));
  $('bAddScr').onclick = () => run('Add a new page');
}
function select(id) { sel = id; editor.refresh(); suggest(); }
function moveSec(id, d) {
  const a = cur().sections, k = a.findIndex(x => x.id === id), j = k + d; if (k < 0 || j < 0 || j >= a.length) return;
  checkpoint(); [a[k], a[j]] = [a[j], a[k]]; sel = id; editor.refresh(); save();
}
function removeSec(id) {
  const s = cur(), x = s.sections.find(x => x.id === id); if (!x) return;
  checkpoint(); s.sections = s.sections.filter(y => y !== x); if (sel === id) sel = null;
  editor.refresh(); save(); say(`Removed the ${NAME[x.type].toLowerCase()}. Say “undo” to bring it back.`); suggest();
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
function pickImage(id) { pickFor = id; $('filePick').value = ''; $('filePick').click(); }
$('filePick').addEventListener('change', () => {
  const f = $('filePick').files[0]; if (!f || !pickFor) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const x = findSec(pickFor); if (!x) return;
    checkpoint(); x.src = c.toDataURL('image/jpeg', .8); editor.refresh(); save(true); markDid('image');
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
  ['quiz', /\bgame|quiz|guess|trivia/], ['list', /\blist|nearby|near me|closest|nearest|feed/], ['stat', /how many|number of|count of|live count|\bcount\b/],
  ['map', /\bmaps?\b|satellite|street view/], ['bus', /\bbus(es|ses)?\b|transit|metro/], ['timer', /\btimer|countdown|stopwatch|clock\b/],
  ['score', /\bscore|points?\b|counter|scoreboard/], ['button', /\bbutton|link\b/], ['image', /\bimage|photo|picture|pic\b|logo/],
  ['hero', /\bheader|banner|hero|intro|welcome/], ['text', /\btext|words|sentence|paragraph|description|caption|title|heading\b/],
  ['empty', /\b(empty|blank) (section|space|slot|box|part)|\bnew (section|box)\b|\ba (section|box)\b/]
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
    empty: {}, hero: { title: '', text: '', emoji: '' }, text: { text: '', sz: 1 }, map: { style: 'satellite', lat: 47.6145, lon: -122.333, zoom: 13, buses: false, busSize: 1, h: 2 },
    list: { limit: 5 }, quiz: {}, timer: { secs: 30 }, score: { label: 'Score' }, stat: {}, button: { label: 'Next', to: null }, image: { src: '', h: 1 }
  }[type];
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
  if (slot) { const id = slot.id; for (const k of Object.keys(slot)) delete slot[k]; Object.assign(slot, { id, type }, defaults(type), props); }
  else { slot = Object.assign({ id: uid(), type }, defaults(type), props); const k = selX ? s.sections.indexOf(selX) + 1 : s.sections.length; s.sections.splice(k, 0, slot); }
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
  if (/^(help|what can you do|\?)/.test(t)) return 'I can fill a box with: a map with live Seattle buses, a list of buses near you, a guess-the-bus game, a timer, a score, a live bus count, text, a photo, or a button to another page. Then you can change it: bigger, colours, move up, rename.';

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
    if (x.type === 'text') x.text = words; else if (x.type === 'hero') x.title = words;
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

  if (create && ns[0] === 'empty') { const k = selX ? s.sections.indexOf(selX) + 1 : s.sections.length; const e = emptySec(); s.sections.splice(k, 0, e); sel = e.id; justAdded.add(e.id); return `Added an empty box. ${TAP} it and tell me what goes there.`; }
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
  else if (x.type === 'hero' && /\bemoji\b|\bicon\b/.test(t)) { const e = raw.match(/\p{Extended_Pictographic}/u); x.emoji = e ? e[0] : (x.emoji ? '' : '✨'); done.push(x.emoji ? 'changed the emoji' : 'removed the emoji'); }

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
  if (!done.length) return null;
  sel = x.id; markDid(x.type); return cap(done.join(', ')) + '.';
}

function run(raw) {
  raw = raw.trim(); if (!raw) return;
  say(raw, 'me');
  if (/^(undo|undo that|go back a step)[.!]?$/i.test(raw)) { if (undo()) say('Undone. That last change is gone.'); suggest(); return; }
  checkpoint(); const before = undoStack[undoStack.length - 1];
  const parts = raw.split(/\s*(?:,?\s+and then\s+|,?\s+then\s+|;\s*|\.\s+|,?\s+and\s+(?=(?:add|make|show|put|change|turn|give|set|move|delete|remove|center|centre|zoom|only|rename|call)\b))/i).filter(Boolean);
  const replies = []; let miss = false;
  for (const p of parts) { const r = interpretOne(p); if (r === null) miss = true; else if (r) replies.push(r); }
  if (JSON.stringify(state) === before) undoStack.pop();
  render(); save(); checkEmpty();
  if (replies.length) say(replies.join(' '));
  if (miss) say(replies.length ? "I didn't catch the rest of that. Try saying it as its own request."
    : 'I can\'t build that yet. Right now a box can be: a map with live Seattle buses, a list of buses near you, a guess-the-bus game, a timer, a score, a live bus count, text, a photo, or a button to another page. Which is closest?', 'bot miss');
  suggest();
}
function say(text, who = 'bot') { state.chat.push({ who, text }); if (state.chat.length > 80) state.chat.shift(); drawMsg({ who, text }); save(); }
function drawMsg({ who, text }) { const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text; $('msgs').append(d); $('msgs').scrollTop = $('msgs').scrollHeight; }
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
  else if (x && x.type === 'hero') c = goofy ? ['Change the emoji to 🚌', 'Make it pink', 'Rename the app to Bus Buddy'] : ['Make it navy', 'Rename the app to Bus Buddy', 'Add an empty box'];
  else if (x) c = ['Make it bigger', 'Make it blue', 'Move it up', 'Add an empty box'];
  else if (s !== home() && !has('button')) c = ['Add a back button', 'Add a map with live buses', 'Add a score'];
  else c = has('empty') ? (goofy ? ['Add a guess the bus game', 'Add a score', 'Add a new page called Results'] : ['Add a map with live buses', 'Add a list of buses near me', 'Add a new page called Results']) : ['Add an empty box', 'Add a new page called Results', 'Try it'];
  $('chips').innerHTML = c.map(v => `<button class="chip" type="button">${esc(v)}</button>`).join('');
  $('chips').querySelectorAll('.chip').forEach(ch => ch.onclick = () => ch.textContent === 'Try it' ? (say('Try it', 'me'), startPreview()) : run(ch.textContent));
}

$('ask').addEventListener('submit', e => { e.preventDefault(); const v = $('askInput').value; $('askInput').value = ''; run(v); if (coarse) $('askInput').blur(); });
$('bChatToggle').onclick = () => { const c = document.querySelector('.chat').classList.toggle('collapsed'); $('bChatToggle').textContent = c ? 'Show' : 'Hide'; $('bChatToggle').setAttribute('aria-expanded', !c); };
$('bUndo').onclick = () => { if (undo()) toast('Undone.'); };
$('projName').addEventListener('input', () => { state.name = $('projName').value; save(); });

// ---------- Try the app ----------
const previewer = new Screen($('pScreen'), 'preview');
function startPreview() {
  sel = null; editor.refresh();
  $('preview').hidden = false; $('preview').classList.toggle('goofy', state.theme === 'goofy');
  previewer.hist = []; previewer.show(cur().id); markDid('try');
}
function exitPreview() { previewer.reset(); $('preview').hidden = true; render(); }
$('pExit').onclick = exitPreview;
$('bPreview').onclick = startPreview;

let toastT = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); }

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
  st.done = true; save(); renderSteps();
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
const W = { step: 0, idea: '', kind: null, feats: new Set(), name: '', emoji: '' };
const EMOJIS = ['🚌', '🗺️', '🎯', '⭐', '🚀', '🌈', '🐶', '🍕', '⚡', '🎉'];
const IDEAS = ['Find my bus fast', 'A game where you guess the bus', 'Show how many buses are out', 'Help my friends get to school'];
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
function wiz() {
  const el = $('wiz'), N = 4, dots = `<div class="dots">${Array.from({ length: N }, (_, i) => `<i class="${i <= W.step ? 'on' : ''}"></i>`).join('')}</div>`;
  const nav = (next, back = true) => `<div class="wizNav">${back ? '<button class="ghost big" data-go="back" type="button">Back</button>' : ''}<button class="primary big" data-go="next" type="button">${next}</button></div>`;
  if (W.step === 0) {
    const saved = loadSaved();
    el.innerHTML = `${dots}<h1 id="startTitle">What is your app about?</h1><p class="say">Say it in your own words. One sentence is plenty.</p>
      <textarea id="wIdea" class="bigInput" rows="2" maxlength="140" placeholder="My app helps people…">${esc(W.idea)}</textarea>
      <div class="ideas">${IDEAS.map(i => `<button type="button">${esc(i)}</button>`).join('')}</div>
      ${nav('Next', false)}${saved ? `<p class="wizNote">Or <button class="link" id="bResume" type="button">keep building “${esc(saved.name)}”</button></p>` : ''}`;
    const inp = $('wIdea'); inp.focus();
    inp.oninput = () => { W.idea = inp.value; };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); next(); } };
    el.querySelectorAll('.ideas button').forEach(b => b.onclick = () => { W.idea = inp.value = b.textContent; inp.focus(); });
    if (saved) $('bResume').onclick = () => { state = loadSaved(); openEditor(); };
  } else if (W.step === 1) {
    el.innerHTML = `${dots}<h1>Is it a game or a helper?</h1><p class="say">${W.idea ? `“${esc(W.idea)}” sounds like a <b>${W.kind === 'game' ? 'game' : 'helper'}</b>. You choose.` : 'You choose.'}</p>
      <div class="choices" role="radiogroup">
        <button class="choice" role="radio" type="button" data-k="game" aria-checked="${W.kind === 'game'}"><span class="e">🎮</span><b>A game</b><span>Fun, bright and bouncy</span></button>
        <button class="choice" role="radio" type="button" data-k="helper" aria-checked="${W.kind === 'helper'}"><span class="e">🧭</span><b>A helper</b><span>Clean and calm, helps people</span></button>
      </div>${nav('Next')}`;
    el.querySelectorAll('.choice').forEach(b => b.onclick = () => { W.kind = b.dataset.k; W.feats = guessFeats(W.idea, W.kind); wiz(); });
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
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => b.dataset.go === 'next' ? next() : (W.step--, wiz()));
}
function next() {
  if (W.step === 0) { if (!W.idea.trim()) return toast('Write a few words about your app first, or tap an idea.'); if (!W.kind) { W.kind = guessKind(W.idea); W.feats = guessFeats(W.idea, W.kind); } }
  if (W.step === 1 && !W.kind) return toast('Pick game or helper.');
  if (W.step === 2 && !W.feats.size) return toast('Pick at least one thing.');
  if (W.step === 3) return build();
  W.step++; wiz();
}
function build() {
  const theme = W.kind === 'game' ? 'goofy' : 'serious', name = W.name.trim() || 'My app';
  const feats = FEATS.filter(f => W.feats.has(f.k));
  const hero = { id: uid(), type: 'hero', emoji: W.emoji, title: name, text: cap(W.idea.trim()) };
  const scr = { id: uid(), title: 'Home', sections: [hero].concat(feats.map(emptySec), [emptySec()]) };
  state = { v: 2, name, idea: W.idea.trim(), theme, screens: [scr], cur: scr.id, chat: [] };
  sel = null; for (const f of feats) { interpretOne(f.cmd); sel = null; }
  justAdded.clear();
  state.steps = [{ k: 'name', text: 'Name your app', done: true }]
    .concat(feats.map(f => ({ k: f.k, text: f.step, done: false })))
    .concat([{ k: 'empty', text: 'Tap the empty box at the bottom and pick something new.', done: false }, { k: 'try', text: 'Press “Try my app” and use it like a real app.', done: false }]);
  openEditor();
  say(`Here is ${name}! ${W.emoji} I put in ${feats.map(f => f.label.toLowerCase()).join(', ')}. They already work. Try them!`);
  say(`Follow the steps above, one at a time. You can also type to me, like “make the buses bigger” or “add a timer”.`);
  W.step = 0; W.idea = ''; W.kind = null; W.feats = new Set(); W.name = ''; W.emoji = '';
}
function openEditor() {
  $('start').hidden = true; $('app').hidden = false; sel = null; undoStack = [];
  editor.reset(); editor.hist = []; $('msgs').innerHTML = ''; state.chat.forEach(drawMsg);
  render(); renderSteps(); suggest(); save();
}
$('bHome').onclick = () => { save(true); editor.reset(); $('app').hidden = true; $('start').hidden = false; wiz(); };
wiz();
