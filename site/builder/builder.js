// Slide Builder (preview): build an app like slides, one plain-word request at a time.
// Requests are matched to reliable ready-made blocks with simple phrase rules. No AI model yet.
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const coarse = matchMedia('(pointer:coarse)').matches;
const KEY = 'sb-project-v1';

const ICON = {
  text: '<svg viewBox="0 0 24 24"><path d="M5 6h14M12 6v13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  title: '<svg viewBox="0 0 24 24"><path d="M4 5h16M12 5v15M7 20h10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="m9 4-5 2v14l5-2 6 2 5-2V4l-5 2-6-2Zm0 0v14m6-12v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  bus: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12a3 3 0 0 1 3 3v10a2 2 0 0 1-1 1.7V20a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H7v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.3A2 2 0 0 1 3 16V6a3 3 0 0 1 3-3Zm0 3v5h12V6H6Zm1 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm10 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l3 2M9 2h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  score: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  button: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 12h5m-2-2 2 2-2 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="2" fill="currentColor"/><path d="m4 18 5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  stat: '<svg viewBox="0 0 24 24"><path d="M5 20V10m7 10V4m7 16v-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  grip: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M19 12H6M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const NAME = { text: 'Text', map: 'Map', timer: 'Timer', score: 'Score', button: 'Button', image: 'Photo', stat: 'Live count' };

// ---------- Project state ----------
let state = null, sel = null, undoStack = [];
const justAdded = new Set();
const slideById = id => state.slides.find(s => s.id === id);
const cur = () => slideById(state.cur) || state.slides[0];
const findBlock = id => { for (const s of state.slides) { const b = s.blocks.find(b => b.id === id); if (b) return b; } return null; };

function blankSlide(title, isHome) {
  return { id: uid(), title, blocks: [{ id: uid(), type: 'text', style: 'title', text: '', x: 6, y: 7, w: 88, h: 16, sz: 1 }].concat(isHome ? [] : []) };
}
function newProject(theme, idea) {
  const home = blankSlide('Home', true);
  return { v: 1, name: idea ? cap(idea).slice(0, 40) : 'My idea', idea: idea || '', theme, slides: [home], cur: home.id, chat: [] };
}
let saveT = null;
function save(now) {
  clearTimeout(saveT);
  const go = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); $('saved').textContent = 'Saved on this device'; }
    catch { $('saved').textContent = 'Not saved: too big'; toast('This project is too big to save on this device. Try a smaller photo.'); }
  };
  now ? go() : (saveT = setTimeout(go, 300));
}
function loadSaved() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function checkpoint() { undoStack.push(JSON.stringify(state)); if (undoStack.length > 60) undoStack.shift(); }
function undo() {
  if (!undoStack.length) return toast('Nothing to undo yet.');
  const chat = state.chat; state = JSON.parse(undoStack.pop()); state.chat = chat;
  if (sel && !findBlock(sel)) sel = null;
  editor.clear(); render(); save();
  toast('Undone.');
}

// ---------- Live bus data (published by the repo's GitHub job) ----------
const Live = {
  data: null, err: false, subs: new Set(), timer: null,
  sub(fn) { this.subs.add(fn); if (!this.timer) { this.load(); this.timer = setInterval(() => this.load(), 120000); } else if (this.data || this.err) fn(); return () => this.subs.delete(fn); },
  async load() {
    try {
      const r = await fetch('../data.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      this.data = await r.json(); this.err = false;
    } catch { this.err = true; }
    this.subs.forEach(fn => fn());
  },
  ago() { return this.data ? Math.max(0, Math.round((Date.now() / 1000 - this.data.feedTime) / 60)) : null; },
  agoText() { const a = this.ago(); return a == null ? '' : a < 1 ? 'just now' : a + ' min ago'; },
  buses(route) { const all = this.data ? this.data.buses : []; return route ? all.filter(b => normRoute(b.route) === normRoute(route)) : all; },
  topRoute() {
    const n = {}; for (const b of this.buses()) n[b.route] = (n[b.route] || 0) + 1;
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || '44';
  }
};
const normRoute = s => String(s || '').toLowerCase().replace(/rapid\s*ride|route|line|\s|-/g, '').replace(/^0+(?=\d)/, '');

// ---------- Block types ----------
const DEF = {
  text: { w: 60, h: 12 }, map: { w: 56, h: 64 }, timer: { w: 22, h: 28 }, score: { w: 22, h: 28 },
  stat: { w: 24, h: 28 }, button: { w: 22, h: 12 }, image: { w: 36, h: 48 }
};
const TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const MAPSTYLE = {
  satellite: () => [L.tileLayer(TILE + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20, attribution: 'Imagery &copy; Esri, Maxar' }),
    L.tileLayer(TILE + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20 }),
    L.tileLayer(TILE + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20 })],
  streets: () => [L.tileLayer(TILE + 'World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 20, attribution: 'Map &copy; Esri' })],
  dark: () => [L.tileLayer(TILE + 'Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 20, attribution: 'Map &copy; Esri' }),
    L.tileLayer(TILE + 'Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 20 })]
};

const TYPES = {
  text: {
    mount(body, b, stage) {
      const tx = document.createElement('div'); tx.className = 'tx'; body.append(tx);
      tx.addEventListener('focus', () => checkpoint());
      tx.addEventListener('input', () => { const bb = findBlock(b.id); if (bb) { bb.text = tx.innerText.replace(/\n$/, ''); save(); renderRailSoon(); } });
      tx.addEventListener('keydown', e => { if (e.key === 'Escape') tx.blur(); e.stopPropagation(); });
      return {
        update(b) {
          tx.classList.toggle('title', b.style === 'title');
          tx.dataset.ph = (coarse ? 'Tap' : 'Click') + (b.style === 'title' ? ' to add a title' : ' to add text');
          const editable = stage.mode === 'edit' && sel === b.id;
          if (tx.isContentEditable !== editable) tx.contentEditable = editable ? 'true' : 'false';
          if (document.activeElement !== tx && tx.innerText !== (b.text || '')) tx.innerText = b.text || '';
          tx.style.setProperty('--sz', b.sz || 1);
          tx.style.textAlign = b.align || 'left';
          b.color ? tx.style.setProperty('--tc', b.color) : tx.style.removeProperty('--tc');
        },
        focus() { tx.focus(); const r = document.createRange(); r.selectNodeContents(tx); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      };
    }
  },
  image: {
    mount(body, b, stage) {
      return {
        update(b) {
          const key = (b.src || '') + stage.mode;
          if (body.dataset.k === key) return; body.dataset.k = key;
          if (b.src) body.innerHTML = `<img alt="" src="${esc(b.src)}">`;
          else {
            body.innerHTML = `<div class="imgPh">${ICON.image}<span>${stage.mode === 'edit' ? (coarse ? 'Tap' : 'Click') + ' to choose a photo' : 'Photo'}</span></div>`;
          }
        },
        click() { if (stage.mode === 'edit' && !b.src) pickImage(b.id); }
      };
    }
  },
  map: {
    mount(body, b, stage) {
      const el = document.createElement('div'); el.className = 'mapEl'; body.append(el);
      const chip = document.createElement('div'); chip.className = 'liveChip'; chip.hidden = true; body.append(chip);
      const map = L.map(el, { zoomControl: false, attributionControl: true, maxZoom: 20 }).setView([b.lat, b.lon], b.zoom);
      map.attributionControl.setPrefix(false);
      if (!coarse) L.control.zoom({ position: 'topright' }).addTo(map);
      const busLayer = L.layerGroup().addTo(map);
      let tiles = [], style = null, last = {}, moving = false, unsub = null;
      const ro = new ResizeObserver(() => map.invalidateSize()); ro.observe(el);
      map.on('movestart', () => { moving = true; });
      map.on('moveend', () => {
        moving = false;
        const bb = findBlock(b.id); if (!bb || stage.mode !== 'edit') return;
        const c = map.getCenter(); bb.lat = +c.lat.toFixed(5); bb.lon = +c.lng.toFixed(5); bb.zoom = map.getZoom();
        last.view = bb.lat + ',' + bb.lon + ',' + bb.zoom; save();
      });
      const drawBuses = () => {
        const bb = findBlock(b.id) || b;
        busLayer.clearLayers();
        if (!bb.buses) { chip.hidden = true; return; }
        chip.hidden = false;
        if (!Live.data) { chip.className = 'liveChip stale'; chip.innerHTML = '<i></i>' + (Live.err ? "Couldn't load live buses" : 'Loading live buses…'); return; }
        const list = Live.buses(bb.route), stale = Live.ago() > 30;
        chip.className = 'liveChip' + (stale ? ' stale' : '');
        chip.innerHTML = `<i></i>${list.length ? `${list.length} ${bb.route ? 'route ' + esc(bb.route) + ' ' : ''}buses live` : `No ${bb.route ? 'route ' + esc(bb.route) + ' ' : ''}buses right now`} · ${Live.agoText()}`;
        const h = Math.round(20 * (bb.busSize || 1)), showLabel = h >= 16;
        for (const bus of list) {
          const w = showLabel ? Math.max(h, Math.round(bus.route.length * h * .42 + h * .55)) : h;
          const html = `<div class="busDot" style="--bc:${esc(bb.busColor || '#ffd23f')};font-size:${Math.round(h * .5)}px;color:${textOn(bb.busColor || '#ffd23f')}">${showLabel ? esc(bus.route) : ''}</div>`;
          L.marker([bus.lat, bus.lon], { icon: L.divIcon({ className: '', html, iconSize: [w, h], iconAnchor: [w / 2, h / 2] }) })
            .bindPopup(`<div class="busPop"><b>Route ${esc(bus.route)}</b>${bus.to ? ' to ' + esc(bus.to) : ''}<br>${bus.dir ? 'Heading ' + esc(bus.dir) + '. ' : ''}${bus.stops[0] ? 'Next stop: ' + esc(bus.stops[0][0]) + '.' : ''}</div>`)
            .addTo(busLayer);
        }
      };
      return {
        update(b) {
          const st = MAPSTYLE[b.style] ? b.style : 'satellite';
          if (st !== style) { tiles.forEach(t => map.removeLayer(t)); tiles = MAPSTYLE[st](); tiles.forEach(t => t.addTo(map)); style = st; }
          const view = b.lat + ',' + b.lon + ',' + b.zoom;
          if (last.view !== view && !moving) { map.setView([b.lat, b.lon], b.zoom); last.view = view; }
          const bk = [b.buses, b.busSize, b.busColor, b.route].join('|');
          if (bk !== last.bus) { last.bus = bk; if (b.buses && !unsub) unsub = Live.sub(drawBuses); drawBuses(); }
        },
        destroy() { ro.disconnect(); unsub && unsub(); map.remove(); }
      };
    }
  },
  timer: {
    mount(body, b, stage) {
      body.innerHTML = `<div class="lbl"></div><div class="bigNum"></div><div class="bar"><i></i></div><div class="ctrls"><button class="go"></button><button class="soft rs">Reset</button></div>`;
      const num = body.querySelector('.bigNum'), bar = body.querySelector('.bar i'), go = body.querySelector('.go'), lbl = body.querySelector('.lbl');
      let secs = b.secs, left = b.secs, iv = null;
      const paint = () => {
        num.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
        bar.style.transform = `scaleX(${secs ? left / secs : 0})`;
        go.textContent = iv ? 'Pause' : left === secs ? 'Start' : left ? 'Resume' : 'Again';
        body.parentElement.classList.toggle('done', left === 0);
      };
      const stop = () => { clearInterval(iv); iv = null; };
      go.onclick = e => {
        e.stopPropagation();
        if (iv) { stop(); return paint(); }
        if (!left) left = secs;
        iv = setInterval(() => { left = Math.max(0, left - 1); if (!left) stop(); paint(); }, 1000); paint();
      };
      body.querySelector('.rs').onclick = e => { e.stopPropagation(); stop(); left = secs; paint(); };
      return {
        update(b) {
          lbl.textContent = b.label || 'Timer';
          body.style.setProperty('--bcol', b.color || ''); num.style.setProperty('--sz', b.sz || 1);
          if (b.secs !== secs) { stop(); secs = left = b.secs; }
          paint();
        },
        start() { if (!iv) go.click(); },
        destroy: stop
      };
    }
  },
  score: {
    mount(body, b) {
      body.innerHTML = `<div class="lbl"></div><div class="bigNum">0</div><div class="ctrls"><button class="soft dn" aria-label="Minus one">−1</button><button class="up" aria-label="Plus one">+1</button></div>`;
      const num = body.querySelector('.bigNum'); let v = 0;
      const set = d => { v = Math.max(0, v + d); num.textContent = v; num.classList.remove('bump'); void num.offsetWidth; num.classList.add('bump'); };
      body.querySelector('.up').onclick = e => { e.stopPropagation(); set(b.step || 1); };
      body.querySelector('.dn').onclick = e => { e.stopPropagation(); set(-(b.step || 1)); };
      return { update(b) { body.querySelector('.lbl').textContent = b.label || 'Score'; body.style.setProperty('--bcol', b.color || ''); num.style.setProperty('--sz', b.sz || 1); } };
    }
  },
  stat: {
    mount(body, b) {
      body.innerHTML = `<div class="lbl top"></div><div class="bigNum">…</div><div class="lbl sub"></div>`;
      const num = body.querySelector('.bigNum'), top = body.querySelector('.top'), sub = body.querySelector('.sub');
      let route = null;
      const paint = () => {
        if (!Live.data) { num.textContent = '…'; sub.textContent = Live.err ? "Couldn't load live data" : 'Loading live data'; return; }
        num.textContent = Live.buses(route).length;
        sub.textContent = 'King County Metro · ' + Live.agoText();
      };
      const unsub = Live.sub(paint);
      return {
        update(b) {
          route = b.route || null;
          top.textContent = b.label || (route ? `Route ${route} buses running now` : 'Buses running in Seattle now');
          body.style.setProperty('--bcol', b.color || ''); num.style.setProperty('--sz', b.sz || 1); paint();
        },
        destroy: unsub
      };
    }
  },
  button: {
    mount(body, b, stage) {
      const btn = document.createElement('button'); btn.className = 'slideBtn'; body.append(btn);
      btn.addEventListener('click', e => {
        const bb = findBlock(b.id) || b;
        if (stage.mode === 'edit' && stage.preSel !== b.id) return; // first tap selects it
        e.stopPropagation(); stage.follow(bb.to);
      });
      return {
        update(b) {
          btn.innerHTML = (b.to === 'back' ? ICON.back : '') + `<span>${esc(b.label || 'Next')}</span>` + (b.to === 'back' ? '' : ICON.arrow);
          btn.style.setProperty('--bcol', b.color || ''); btn.style.setProperty('--sz', b.sz || 1);
          if (b.color) btn.style.color = textOn(b.color); else btn.style.color = '';
        }
      };
    }
  }
};
const CARD = new Set(['timer', 'score', 'stat', 'image', 'map']);

function textOn(hex) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); if (!m) return '#fff';
  const [r, g, b] = m.slice(1).map(x => parseInt(x, 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
}

// ---------- Stage: draws one slide, keeps live blocks (maps, timers) alive between updates ----------
class Stage {
  constructor(el, mode) { this.el = el; this.mode = mode; this.inst = new Map(); this.slideId = null; this.stack = false; this.preSel = null; }
  show(id) { if (id !== this.slideId) { this.clear(); this.slideId = id; } this.refresh(); }
  clear() { for (const i of this.inst.values()) { i.destroy && i.destroy(); i.wrap.remove(); } this.inst.clear(); }
  refresh() {
    const s = slideById(this.slideId); if (!s) return;
    this.el.className = `slide theme-${state.theme} mode-${this.mode}${this.stack ? ' stack' : ''}`;
    let fx = this.el.querySelector('.bgfx');
    if (state.theme === 'goofy' && !fx) { fx = document.createElement('div'); fx.className = 'bgfx'; fx.innerHTML = '<i class="blob a"></i><i class="blob b"></i><i class="blob c"></i>'; this.el.prepend(fx); }
    if (state.theme !== 'goofy' && fx) fx.remove();
    const blocks = this.stack ? s.blocks.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x)) : s.blocks;
    const seen = new Set();
    blocks.forEach((b, k) => {
      seen.add(b.id);
      let i = this.inst.get(b.id);
      if (i && i.type !== b.type) { i.destroy && i.destroy(); i.wrap.remove(); this.inst.delete(b.id); i = null; }
      if (!i) { i = this.make(b); this.inst.set(b.id, i); }
      if (this.stack) this.el.append(i.wrap);
      this.place(i, b); i.wrap.style.zIndex = k + 1;
      i.update(b);
    });
    for (const [id, i] of this.inst) if (!seen.has(id)) { i.destroy && i.destroy(); i.wrap.remove(); this.inst.delete(id); }
  }
  make(b) {
    const wrap = document.createElement('div');
    wrap.className = `blk b-${b.type}${CARD.has(b.type) ? ' card' : ''}`; wrap.dataset.id = b.id;
    const body = document.createElement('div'); body.className = 'body'; wrap.append(body);
    if (this.mode === 'edit') {
      wrap.insertAdjacentHTML('beforeend', `<div class="tag"><button class="grip" aria-label="Drag to move">${ICON.grip}<span>${NAME[b.type]}</span></button><button class="x" aria-label="Delete">${ICON.x}</button></div><div class="knob" aria-label="Drag to resize"></div>`);
      wrap.querySelector('.grip').addEventListener('pointerdown', e => startDrag(e, b.id, 'move'));
      wrap.querySelector('.knob').addEventListener('pointerdown', e => startDrag(e, b.id, 'size'));
      wrap.querySelector('.x').addEventListener('click', e => { e.stopPropagation(); removeBlock(b.id); });
    }
    if (justAdded.has(b.id)) { wrap.classList.add(state.theme === 'goofy' ? 'goofy-pop' : 'serious-pop'); justAdded.delete(b.id); }
    this.el.append(wrap); // in the page before mounting, so the map can measure itself
    const i = TYPES[b.type].mount(body, b, this);
    i.wrap = wrap; i.type = b.type;
    body.addEventListener('click', () => { if (this.preSel === b.id || this.mode !== 'edit') i.click && i.click(); });
    return i;
  }
  place(i, b) {
    const w = i.wrap.style;
    if (!this.stack) { w.left = b.x + '%'; w.top = b.y + '%'; w.width = b.w + '%'; w.height = b.h + '%'; }
    i.wrap.classList.toggle('sel', this.mode === 'edit' && sel === b.id);
    const tag = i.wrap.querySelector('.tag'); if (tag) tag.classList.toggle('below', b.y < 9);
  }
  follow(to) { this.mode === 'edit' ? editorFollow(to) : presentFollow(to); }
}

// ---------- Editor ----------
const editor = new Stage($('canvas'), 'edit');
let navHistory = [];

function render() {
  editor.show(cur().id);
  renderRail();
  $('slideNum').textContent = `Slide ${state.slides.indexOf(cur()) + 1}`;
  if (document.activeElement !== $('slideTitle')) $('slideTitle').value = cur().title;
  if (document.activeElement !== $('projName')) $('projName').value = state.name;
}
let railT = null; const renderRailSoon = () => { clearTimeout(railT); railT = setTimeout(renderRail, 250); };
function renderRail() {
  const rail = $('rail');
  rail.innerHTML = state.slides.map((s, k) => `<button class="thumb" data-id="${s.id}" aria-current="${s.id === cur().id}" aria-label="Slide ${k + 1}: ${esc(s.title)}">
    <span class="n">${k + 1}</span><span class="tv ${state.theme}">${s.blocks.map(b => `<i class="tb ${b.type}" style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%"></i>`).join('')}</span>
    <span class="tt">${esc(s.title)}</span></button>`).join('') + `<button class="addSlide" id="bAddSlide" aria-label="New slide" title="New slide"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>`;
  rail.querySelectorAll('.thumb').forEach(t => t.onclick = () => goSlide(t.dataset.id, true));
  $('bAddSlide').onclick = () => run('Add a new slide');
  const on = rail.querySelector('[aria-current=true]'); on && on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function goSlide(id, fromRail) {
  if (id === state.cur) return;
  if (!fromRail) navHistory.push(state.cur); else navHistory = [];
  state.cur = id; sel = null; render(); save(); suggest();
}
function editorFollow(to) {
  if (to === 'back') { const prev = navHistory.pop(); if (prev && slideById(prev)) { state.cur = prev; sel = null; render(); } else toast('Back goes to the slide you came from. Try it in Present.'); return; }
  if (!to || !slideById(to)) return toast("This button doesn't go anywhere yet. Say “make it go to a new slide”.");
  goSlide(to); toast(`You're on “${cur().title}”. Its back button brings you home.`);
}
function select(id) {
  sel = id; editor.refresh(); suggest();
}
function removeBlock(id) {
  const s = cur(); const b = s.blocks.find(b => b.id === id); if (!b) return;
  checkpoint(); s.blocks = s.blocks.filter(x => x.id !== id); if (sel === id) sel = null;
  render(); save(); say(`Removed the ${NAME[b.type].toLowerCase()}. Undo brings it back.`);
}

// Pointer: tap selects, grip drags, knob resizes.
$('canvas').addEventListener('pointerdown', e => {
  const blk = e.target.closest('.blk');
  editor.preSel = sel;
  if (!blk) { if (sel) { sel = null; editor.refresh(); suggest(); } return; }
  if (blk.dataset.id !== sel) select(blk.dataset.id);
}, true);
function startDrag(e, id, kind) {
  e.preventDefault(); e.stopPropagation();
  const b = cur().blocks.find(b => b.id === id); if (!b) return;
  if (sel !== id) select(id);
  checkpoint();
  const r = $('canvas').getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, s0 = { ...b };
  const i = editor.inst.get(id); i.wrap.classList.add('dragging');
  const move = ev => {
    const dx = (ev.clientX - x0) / r.width * 100, dy = (ev.clientY - y0) / r.height * 100;
    if (kind === 'move') { b.x = Math.round(clamp(s0.x + dx, -2, 100 - b.w + 2)); b.y = Math.round(clamp(s0.y + dy, -2, 100 - b.h + 2)); }
    else { b.w = Math.round(clamp(s0.w + dx, 8, 102 - b.x)); b.h = Math.round(clamp(s0.h + dy, 6, 102 - b.y)); }
    editor.place(i, b);
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); i.wrap.classList.remove('dragging'); renderRail(); save(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}

addEventListener('keydown', e => {
  if (!$('present').hidden) {
    if (e.key === 'Escape') exitPresent();
    if (e.key === 'Backspace' || e.key === 'ArrowLeft') presentFollow('back');
    return;
  }
  if ($('app').hidden) return;
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); }
  if (typing) return;
  if (e.key === 'Escape' && sel) { sel = null; editor.refresh(); suggest(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); removeBlock(sel); }
  if (e.key === 'Enter' && sel) { const i = editor.inst.get(sel); if (i && i.focus) { e.preventDefault(); i.focus(); } }
});

// Photos are shrunk and kept on this device.
let pickFor = null;
function pickImage(id) { pickFor = id; $('filePick').value = ''; $('filePick').click(); }
$('filePick').addEventListener('change', () => {
  const f = $('filePick').files[0]; if (!f || !pickFor) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    const k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const b = findBlock(pickFor); if (!b) return;
    checkpoint(); b.src = c.toDataURL('image/jpeg', .8); render(); save(true);
  };
  img.src = url;
});

// ---------- Talk to build: plain words -> blocks ----------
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
  ['map', /\bmaps?\b|satellite|street view/], ['bus', /\bbus(es|ses)?\b|transit|metro/], ['timer', /\btimer|countdown|stopwatch|clock\b/],
  ['score', /\bscore|points?\b|counter|scoreboard/], ['button', /\bbutton|link\b/], ['image', /\bimage|photo|picture|pic\b|logo/],
  ['stat', /how many|number of|count of|live count/], ['title', /\btitle|heading|headline\b/], ['text', /\btext|words|sentence|paragraph|description|caption|label\b/]
];
const WORDNUM = { one: 1, two: 2, three: 3, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, 'forty five': 45, forty: 40, fifty: 50, sixty: 60, ninety: 90, a: 1 };

function parseSecs(t) {
  const m = t.match(/(\d+(?:\.\d+)?|one|two|three|five|ten|fifteen|twenty|thirty|forty five|forty|fifty|sixty|ninety|a)\s*(?:-\s*)?(seconds?|secs?|s\b|minutes?|mins?|m\b)/);
  if (!m) return null;
  const n = isNaN(m[1]) ? WORDNUM[m[1]] : parseFloat(m[1]);
  return Math.round(clamp(/^m/.test(m[2]) ? n * 60 : n, 1, 5999));
}
function quoted(raw) { const m = raw.match(/["“”']([^"“”]{1,80})["“”']/); return m && m[1].trim().length > 0 && /["“”]/.test(raw) ? m[1].trim() : null; }
function sayText(raw) {
  const q = quoted(raw); if (q) return q;
  const m = raw.match(/\b(?:that|which|to)?\s*(?:says?|saying|reads?|with the words|with the text)\s*:?\s*(.+)$/i) || raw.match(/\bwrite\s+(.+)$/i);
  return m ? m[1].trim().replace(/[.!]$/, '') : null;
}
function nounsIn(t) { return NOUN.filter(([, re]) => re.test(t)).map(([n]) => n); }

function blocksOf(type) { return cur().blocks.filter(b => b.type === type); }
function target(t) {
  const s = cur(), selB = s.blocks.find(b => b.id === sel);
  const ns = nounsIn(t);
  for (const n of ns) {
    const type = n === 'bus' ? 'map' : n === 'title' ? 'text' : n;
    const list = s.blocks.filter(b => b.type === type && (n !== 'title' || b.style === 'title'));
    if (selB && list.includes(selB)) return selB;
    if (list.length) return list[list.length - 1];
  }
  return selB || s.blocks[s.blocks.length - 1] || null;
}
function overlaps(a, b, m = 1.5) { return a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m; }
function spot(w, h) {
  const s = cur();
  for (const k of [1, .8, .62, .5]) {
    const W = Math.round(w * k), H = Math.round(h * k);
    for (let y = 4; y + H <= 96; y += 2) for (let x = 4; x + W <= 96; x += 2) {
      const r = { x, y, w: W, h: H };
      if (!s.blocks.some(o => overlaps(r, o))) return r;
    }
  }
  let best = null, W = Math.round(w * .8), H = Math.round(h * .8);
  for (let y = 4; y + H <= 96; y += 4) for (let x = 4; x + W <= 96; x += 4) {
    const r = { x, y, w: W, h: H }, o = s.blocks.reduce((a, b) => a + Math.max(0, Math.min(r.x + W, b.x + b.w) - Math.max(r.x, b.x)) * Math.max(0, Math.min(r.y + H, b.y + b.h) - Math.max(r.y, b.y)), 0);
    if (!best || o < best.o) best = { o, r };
  }
  return best ? best.r : { x: 30, y: 30, w, h };
}
function addBlock(type, props = {}) {
  const d = DEF[type]; const geo = spot(props.w || d.w, props.h || d.h);
  const b = Object.assign({ id: uid(), type }, defaults(type), props, geo);
  cur().blocks.push(b); justAdded.add(b.id); sel = b.id; return b;
}
function defaults(type) {
  return {
    text: { style: 'body', text: '', sz: 1 }, map: { style: 'satellite', lat: 47.6145, lon: -122.3330, zoom: 13, buses: false, busSize: 1 },
    timer: { secs: 30 }, score: { label: 'Score' }, stat: {}, button: { label: 'Next', to: null }, image: { src: '' }
  }[type];
}
function convert(b, type, props = {}) {
  const keep = { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h };
  for (const k of Object.keys(b)) delete b[k];
  Object.assign(b, { type }, defaults(type), props, keep); justAdded.add(b.id); sel = b.id; return b;
}
function newSlide(title) {
  const n = state.slides.length + 1;
  const s = blankSlide(title ? cap(title) : 'Slide ' + n);
  s.blocks[0].text = title ? cap(title) : '';
  state.slides.push(s); return s;
}
function slideNamed(name) {
  if (!name) return null; const n = name.toLowerCase().trim();
  if (/^(home|start|first|main)( slide| page| screen)?$/.test(n)) return state.slides[0];
  const num = n.match(/^slide\s*(\d+)$/); if (num) return state.slides[+num[1] - 1] || null;
  return state.slides.find(s => s.title.toLowerCase() === n) || null;
}
function buttonTarget(t, raw) {
  if (/\bback\b|go(es)? back|previous/.test(t)) return { to: 'back' };
  const q = quoted(raw);
  let m = raw.match(/\b(?:called|named)\s+["“]?([^"”.,!]+?)["”]?\s*(?:slide|page|screen)?\s*$/i)
    || raw.match(/\b(?:go(?:es)?|takes? (?:you|me|people)|leads?|links?|opens?|jumps?)\s+(?:to|into)\s+(?:the\s+|a\s+)?(?:new\s+)?(?!(?:new\s+)?(?:slide|page|screen)\b)([^"”.,!]+?)\s*(?:slide|page|screen)?\s*$/i);
  let name = m ? m[1].trim().replace(/^(?:(?:a|an|the|new|another|next)\s+)+/i, '').replace(/^(?:a|an|the|new|another|next)$/i, '').trim() || null : null;
  const existing = slideNamed(name);
  if (existing) return { to: existing.id, name: existing.title };
  if (name || /new (slide|page|screen)|another (slide|page|screen)|next (slide|page|screen)/.test(t) || !q) return { create: true, name };
  return { create: true, name: null };
}

function moveBlock(b, t) {
  if (/\b(cent(er|re)|middle)\b/.test(t)) { b.x = Math.round(50 - b.w / 2); if (!/horizontal/.test(t)) b.y = Math.round(50 - b.h / 2); return 'to the middle'; }
  const edge = /\bto the\b|\ball the way\b|\bcorner\b/.test(t);
  let w = [];
  if (/\bleft\b/.test(t)) { b.x = edge ? 3 : b.x - 10; w.push('left'); }
  if (/\bright\b/.test(t)) { b.x = edge ? 97 - b.w : b.x + 10; w.push('right'); }
  if (/\b(up|top)\b/.test(t)) { b.y = edge || /top/.test(t) ? 3 : b.y - 10; w.push('up'); }
  if (/\b(down|bottom)\b/.test(t)) { b.y = edge || /bottom/.test(t) ? 97 - b.h : b.y + 10; w.push('down'); }
  b.x = Math.round(clamp(b.x, 0, 100 - b.w)); b.y = Math.round(clamp(b.y, 0, 100 - b.h));
  return w.length ? w.join(' and ') : null;
}
function scaleBox(b, k) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  b.w = Math.round(clamp(b.w * k, 8, 100)); b.h = Math.round(clamp(b.h * k, 6, 100));
  b.x = Math.round(clamp(cx - b.w / 2, 0, 100 - b.w)); b.y = Math.round(clamp(cy - b.h / 2, 0, 100 - b.h));
}

// One request -> one change. Returns the reply, or null if not understood.
function interpretOne(raw) {
  let t = raw.toLowerCase().replace(/[’‘]/g, "'").replace(/["“][^"”]*["”]/g, ' "…" ').replace(/\s+/g, ' ').replace(/[?!.]+$/, '').trim();
  if (!t) return null;
  const s = cur(), selB = s.blocks.find(b => b.id === sel);
  let ns = nounsIn(t);

  if (/^(present|play|try it|test it|run it)( it| this| the app)?$/.test(t)) { setTimeout(startPresent, 300); return 'Opening Present mode. Press Exit to come back.'; }
  if (/^(hi|hello|hey|yo)\b/.test(t) && t.split(' ').length < 4) return "Hi! Tell me one part of your idea and I'll put it on the slide. For example: “what if this part is a map”.";
  if (/^(help|what can you do|\?)/.test(t)) return 'In this preview I can add a map, live Seattle buses, a timer, a score, text, a photo, a live bus count, and buttons that link slides. Then you can change them: bigger, smaller, colours, move, rename.';

  // Slides
  if (/\b(delete|remove)\b.*\b(this|the) (slide|page|screen)\b/.test(t)) {
    if (state.slides.length === 1) return "This is your only slide, so I'll keep it.";
    if (s === state.slides[0]) return "This is your Home slide, so I'll keep it. Delete other slides from there.";
    const title = s.title; state.slides = state.slides.filter(x => x !== s);
    for (const x of state.slides) for (const b of x.blocks) if (b.to === s.id) b.to = null;
    state.cur = state.slides[0].id; sel = null; return `Deleted the “${title}” slide. Buttons that went there now go nowhere.`;
  }
  let m = t.match(/\b(?:call|name|rename)\s+(?:this|the)\s+(?:slide|page|screen)\s+(?:to\s+)?(.+)$/);
  if (m) { s.title = cap(raw.slice(raw.length - m[1].length).replace(/["“”]/g, '').trim()); return `This slide is now called “${s.title}”.`; }
  if (!ns.includes('button') && /\b(add|new|make|create|another)\b.*\b(slide|page|screen)\b/.test(t)) {
    const nm = (raw.match(/\b(?:called|named)\s+["“]?([^"”.!]+)["”]?/i) || [])[1];
    const ns2 = newSlide(nm && nm.trim()); navHistory.push(s.id); state.cur = ns2.id; sel = null;
    return `Here's a blank slide${nm ? ` called “${ns2.title}”` : ''}. Want a button on it that goes back? Say “add a back button”.`;
  }

  // Delete / hide
  if (/\b(delete|remove|get rid of|take away|hide|turn off|no more)\b/.test(t)) {
    if (/\bbus/.test(t) && !/\bmap\b/.test(t)) { const mp = target('buses'); if (mp && mp.type === 'map' && mp.buses) { mp.buses = false; return 'The live buses are hidden. The map stays.'; } }
    const b = /\b(this|it|that)\b/.test(t) && selB ? selB : target(t);
    if (!b) return 'There is nothing on this slide to remove yet.';
    s.blocks = s.blocks.filter(x => x !== b); if (sel === b.id) sel = null;
    return `Removed the ${NAME[b.type].toLowerCase()}. Say “undo” to bring it back.`;
  }

  // Rename / set words on something that exists
  const rn = raw.match(/\b(?:rename|relabel)\s+(?:it|this|that|the \w+)?\s*(?:to|as)?\s*(.+)$/i)
    || raw.match(/\b(?:change|set)\s+(?:the\s+)?(?:\w+\s+)?(?:text|title|label|words|name|wording)\s+to\s+(.+)$/i)
    || raw.match(/\b(?:call|label)\s+(?:it|this|that|the \w+)\s+(.+)$/i)
    || raw.match(/\b(?:make|have)\s+(?:it|this|that|the \w+)\s+say\s+(.+)$/i)
    || (!/\b(add|put|insert|create|new)\b/.test(t) && raw.match(/^(?:it\s+)?(?:should\s+)?say\s+(.+)$/i));
  if (rn) {
    const words = rn[1].replace(/^["“]|["”]$/g, '').replace(/[.!]$/, '').trim();
    const b = target(t);
    if (!b) return null;
    if (b.type === 'text') b.text = words;
    else if (b.type === 'button') b.label = words;
    else if (['timer', 'score', 'stat'].includes(b.type)) b.label = words;
    else return `A ${NAME[b.type].toLowerCase()} doesn't have words to change. Tap a text box or button first.`;
    sel = b.id; return `Changed it to “${words}”.`;
  }

  // Words the student wants written ("that says ...") are content, not instructions.
  t = t.replace(/\b(?:that|which)?\s*(?:says?|saying|reads?|with the words|with the text)\b.*$/, ' "…"').replace(/^write\b.*$/, 'add text "…"');
  ns = nounsIn(t);
  const retarget = /\b(make|change|set|have)\s+(the|it|this|that)\b.*\b(go|goes|lead|link|take|open)\b/.test(t);
  const create = !retarget && /\b(add|insert|create|put|place|include|need|want|give me|let'?s have|show me|can (we|you|i) (have|get|add|see)|what if|there should be|new)\b/.test(t)
    || /\b(make|turn|change)\s+(this|that|it)\b(\s+(part|area|box|bit|space))?\s+(into\s+|to\s+)?(a|an)\b/.test(t)
    || /\bwhat if (this|that|it)\b/.test(t) || /^(a|an)\s+\w+/.test(t);
  const convertSel = selB && !(selB.type === 'text' && selB.style === 'title' && selB.text) && /\b(this|that|it)\b(\s+(part|area|box|bit|space))?\s+(is|be|was|into|to|becomes?|a|an)\b/.test(t) && /\b(what if|make|turn|change|could|should)\b/.test(t);
  const put = (type, props) => convertSel ? convert(selB, type, props) : addBlock(type, props);

  // Live buses
  if (ns.includes('bus') && (create || /\bshow|see|display|live|real|track|where\b/.test(t)) && !ns.includes('stat') && !/\b(bigger|larger|smaller|tinier|color|colour|only)\b/.test(t) && !Object.keys(COLORS).some(c => new RegExp('\\b' + c + '\\b').test(t))) {
    const rt = (t.match(/\broute\s*([a-z]?\d+[a-z]?|[a-h] line)\b/) || t.match(/\b([a-h]) line\b/) || t.match(/\bthe (\d{1,3})\b/) || [])[1];
    let mp = ns.includes('map') && convertSel ? null : (selB && selB.type === 'map' ? selB : blocksOf('map').pop());
    let made = false;
    if (!mp) { mp = put('map', {}); made = true; }
    mp.buses = true; if (rt) mp.route = rt.toUpperCase().replace(/ LINE$/, ' Line'); sel = mp.id;
    const n = Live.data ? Live.buses(mp.route).length : null;
    return `${made ? 'Added a satellite map with' : 'The map now shows'} live King County Metro buses${mp.route ? ' on route ' + mp.route : ''}${n != null ? ` (${n} on the road right now)` : ''}. Tap a bus to see where it's going.`;
  }
  // Live count
  if (ns.includes('stat') && /\bbus/.test(t)) {
    const rt = (t.match(/\broute\s*([a-z]?\d+[a-z]?)\b/) || [])[1];
    const b = put('stat', rt ? { route: rt.toUpperCase() } : {});
    return `Added a live count of ${b.route ? 'route ' + b.route : 'Seattle'} buses. It updates by itself.`;
  }

  // Create a block
  if (create && ns.length) {
    const n = ns[0];
    if (n === 'map') {
      const p = PLACES.find(([re]) => re.test(t)); const props = /street/.test(t) ? { style: 'streets' } : /dark/.test(t) ? { style: 'dark' } : {};
      if (p) Object.assign(props, { lat: p[1], lon: p[2], zoom: p[3] });
      put('map', props);
      return `Here's a ${props.style === 'streets' ? 'street' : props.style === 'dark' ? 'dark' : 'satellite'} map${p ? ' centred there' : ' of Seattle'}. You can drag and zoom it right on the slide. Want live buses on it?`;
    }
    if (n === 'timer') { const secs = parseSecs(t) || 30; put('timer', { secs }); return `Added a ${fmtSecs(secs)} timer. Press Start on the slide to try it.`; }
    if (n === 'score') { put('score', {}); return 'Added a score with +1 and −1. Try tapping them.'; }
    if (n === 'image') { const b = put('image', {}); setTimeout(() => toast(`${coarse ? 'Tap' : 'Click'} the photo box to choose a picture.`), 200); return 'Added a photo box. Choose a picture from your device for it.'; }
    if (n === 'button') {
      const tg = buttonTarget(t, raw); let label = sayText(raw.replace(/\b(?:called|named)\b.*$/i, '')) ;
      let to = tg.to, made = null;
      if (tg.create) { made = newSlide(tg.name); to = made.id; }
      const toTitle = to === 'back' ? null : slideById(to).title;
      label = label || (to === 'back' ? 'Back' : tg.name ? cap(tg.name) : 'Next');
      put('button', { label, to });
      if (to === 'back') return 'Added a back button. It returns to whichever slide you came from.';
      return `Added a “${label}” button that goes to ${made ? 'a new slide called' : 'the slide'} “${toTitle}”. ${coarse ? 'Tap' : 'Click'} it twice to follow it.`;
    }
    if (n === 'title' || n === 'text') {
      const words = sayText(raw);
      const ex = n === 'title' && s.blocks.find(b => b.type === 'text' && b.style === 'title' && !b.text);
      if (ex) { ex.text = words || ''; sel = ex.id; return words ? 'Title added.' : 'Type your title right on the slide.'; }
      const b = put('text', { style: n === 'title' ? 'title' : 'body', text: words || '', ...(n === 'title' ? { w: 80, h: 16 } : {}) });
      if (!words) setTimeout(() => { const i = editor.inst.get(b.id); i && i.focus && i.focus(); }, 60);
      return words ? 'Added the text.' : 'Added a text box. Type right on the slide.';
    }
  }

  // Change something that exists
  const b = target(t);
  if (!b) return null;
  const done = [];
  if (b.type === 'map') {
    const p = PLACES.find(([re]) => re.test(t));
    if (p && /\b(cent(er|re)|zoom|show|go|move|focus|over|on)\b/.test(t)) { b.lat = p[1]; b.lon = p[2]; b.zoom = p[3]; done.push('moved the map there'); }
    if (/zoom(ed)? in|closer/.test(t)) { b.zoom = Math.min(19, b.zoom + 2); done.push('zoomed in'); }
    if (/zoom(ed)? out|farther|further/.test(t)) { b.zoom = Math.max(10, b.zoom - 2); done.push('zoomed out'); }
    if (/satellite|aerial/.test(t)) { b.style = 'satellite'; done.push('switched to satellite'); }
    else if (/street|normal map|regular/.test(t)) { b.style = 'streets'; done.push('switched to the street map'); }
    else if (/\bdark\b|night/.test(t)) { b.style = 'dark'; done.push('switched to the dark map'); }
    const rt = t.match(/\b(?:only|just)\b.*?\b(?:route\s*)?([a-z]?\d+[a-z]?|[a-h] line)\b/) || t.match(/\broute\s*([a-z]?\d+[a-z]?|[a-h] line)\b/);
    if (rt) { b.buses = true; b.route = rt[1].toUpperCase().replace(/ LINE$/, ' Line'); done.push(`now only route ${b.route} buses show`); }
    if (/\ball (the )?(buses|routes)|every (bus|route)/.test(t)) { b.route = null; b.buses = true; done.push('all buses show again'); }
    if (/\bbus/.test(t) || b.buses) {
      if (!/\bbus/.test(t)) {}
      else if (/\b(bigger|larger|huge|easier to see)\b/.test(t)) { b.busSize = +Math.min(2.6, (b.busSize || 1) * 1.35).toFixed(2); done.push('the buses are bigger'); }
      else if (/\b(smaller|tiny|tinier)\b/.test(t)) { b.busSize = +Math.max(.5, (b.busSize || 1) / 1.35).toFixed(2); done.push('the buses are smaller'); }
      const c = colorIn(t); if (c) { b.busColor = c[1]; done.push(`the buses are ${c[0]}`); }
    }
  } else if (b.type === 'timer') {
    const secs = parseSecs(t); if (secs) { b.secs = secs; done.push(`it counts down from ${clockSecs(secs)} now`); }
    if (/^(start|go|begin)/.test(t)) { editor.inst.get(b.id)?.start(); done.push('started the timer'); }
  } else if (b.type === 'button') {
    if (/\b(go(es)?|take|lead|link|open)\b.*\bto\b/.test(t)) {
      const tg = buttonTarget(t, raw); let to = tg.to;
      if (tg.create) to = newSlide(tg.name).id;
      b.to = to; done.push(to === 'back' ? 'it goes back now' : `it goes to “${slideById(to).title}”`);
      if (to === 'back' && /^(next|go)$/i.test(b.label)) b.label = 'Back';
    }
  } else if (b.type === 'score' && /\b(by|plus)\s*(\d+)/.test(t)) {
    b.step = +t.match(/\b(by|plus)\s*(\d+)/)[2]; done.push(`each tap adds ${b.step}`);
  }
  // Common to all
  if (!done.some(d => /bigger|smaller/.test(d))) {
    if (/\b(full ?screen|whole slide|entire slide|fill (the|up the) (slide|screen)|take up)\b/.test(t)) { Object.assign(b, { x: 2, y: 2, w: 96, h: 96 }); done.push('it fills the slide'); }
    else if (/\b(bigger|larger|huge|grow)\b/.test(t)) { if (b.type === 'text' || b.type === 'button') b.sz = +Math.min(3, (b.sz || 1) * 1.25).toFixed(2); if (b.type !== 'text') scaleBox(b, 1.2); else if (b.h < 30) scaleBox(b, 1.15); if (['timer', 'score', 'stat'].includes(b.type)) b.sz = +Math.min(2.5, (b.sz || 1) * 1.15).toFixed(2); done.push('made it bigger'); }
    else if (/\b(smaller|tiny|tinier|shrink)\b/.test(t)) { if (b.type === 'text' || b.type === 'button' || ['timer', 'score', 'stat'].includes(b.type)) b.sz = +Math.max(.4, (b.sz || 1) / 1.2).toFixed(2); if (b.type !== 'text') scaleBox(b, 1 / 1.2); done.push('made it smaller'); }
  }
  if (b.type !== 'map' && b.type !== 'image') { const c = colorIn(t); if (c) { b.color = c[1]; done.push(`it's ${c[0]} now`); } }
  if (b.type === 'text' && /\b(align|center|centre|middle)\b/.test(t) && !/\bmove\b/.test(t)) { b.align = /left/.test(t) ? 'left' : /right/.test(t) ? 'right' : 'center'; done.push(`the words are ${b.align === 'center' ? 'centred' : b.align + ' aligned'}`); }
  else if (/\b(move|put it|shift|slide it|drag|over to)\b|^(left|right|up|down)$|^(cent(er|re)|middle)( it| this| that)?$/.test(t)) { const w = moveBlock(b, t); if (w) done.push('moved it ' + w); }
  if (!done.length) return null;
  sel = b.id;
  return cap(done.join(', ')) + '.';
}
function colorIn(t) { for (const [n, h] of Object.entries(COLORS)) if (new RegExp('\\b' + n + '\\b').test(t)) return [n, h]; return null; }
function fmtSecs(s) { return s % 60 === 0 ? `${s / 60} minute` : s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} second`; }
const clockSecs = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

function run(raw) {
  raw = raw.trim(); if (!raw) return;
  say(raw, 'me');
  if (/^(undo|undo that|go back a step)[.!]?$/i.test(raw)) { const had = undoStack.length; undo(); if (had) say('Undone. That last change is gone.'); suggest(); return; }
  checkpoint(); const before = undoStack[undoStack.length - 1];
  // "add a map and show live buses" -> two requests
  const parts = raw.split(/\s*(?:,?\s+and then\s+|,?\s+then\s+|;\s*|\.\s+|,?\s+and\s+(?=(?:add|make|show|put|change|turn|give|set|move|delete|remove|center|centre|zoom|only|rename|call)\b))/i).filter(Boolean);
  const replies = []; let miss = false;
  for (const p of parts) { const r = interpretOne(p); if (r === null) { miss = true; replies.push(null); } else if (r) replies.push(r); }
  if (JSON.stringify(state) === before) undoStack.pop();
  render(); save();
  const good = replies.filter(Boolean);
  if (good.length) say(good.join(' '));
  if (miss) say(good.length ? "I didn't catch the rest of that. Try saying it as its own request."
    : `I can't build that part yet. In this preview I can make a map, live Seattle buses, a timer, a score, text, a photo, a live bus count, and buttons that link slides. Which one is closest to what you mean?`, 'bot miss');
  suggest();
}
// "Hide" on phones, and keyboard behaviour
function say(text, who = 'bot') {
  state.chat.push({ who, text }); if (state.chat.length > 80) state.chat.shift();
  drawMsg({ who, text }); save();
}
function drawMsg({ who, text }) {
  const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text; $('msgs').append(d);
  $('msgs').scrollTop = $('msgs').scrollHeight;
}
function suggest() {
  const s = cur(), b = s.blocks.find(x => x.id === sel), has = t => s.blocks.some(x => x.type === t);
  let c;
  if (b && b.type === 'map') c = b.buses ? ['Make the buses bigger', `Only show route ${Live.topRoute()}`, 'Make the buses pink', 'Center on the University District'] : ['Show live buses on it', 'Switch to the street map', 'Zoom in on downtown', 'Make it bigger'];
  else if (b && b.type === 'timer') c = ['Make it 60 seconds', 'Make it red', 'Add a score', 'Move it to the right'];
  else if (b && b.type === 'score') c = ['Add a 30 second timer', 'Make it bigger', 'Make it green', 'Rename it to "Points"'];
  else if (b && b.type === 'button') c = [`Rename it to "Let's go"`, 'Make it purple', 'Make it bigger', 'Move it to the bottom'];
  else if (b && b.type === 'stat') c = [`Make it route ${Live.topRoute()}`.replace('Make it', 'Count only route'), 'Make it blue', 'Add a map with live buses'];
  else if (b && b.type === 'text') c = ['Make it bigger', 'Center it', 'Make it blue', 'Add a map with live buses'];
  else if (b && b.type === 'image') c = ['Make it bigger', 'Move it to the right', 'Add a title'];
  else if (s !== state.slides[0] && !has('button')) c = ['Add a back button', 'What if this part is a map', 'Add a 30 second timer', 'Add a score'];
  else if (!has('map')) c = ['What if this part is a map', 'Show live buses', 'Add a 30 second timer', 'Add a button that goes to a new slide'];
  else c = ['Add a button that goes to a new slide', 'Add a 30 second timer', 'How many buses are running?', 'Add a score'];
  if (s.blocks.length > 1 && !b) c = c.slice(0, 3).concat('Present');
  $('chips').innerHTML = c.map(x => `<button class="chip" type="button">${esc(x)}</button>`).join('');
  $('chips').querySelectorAll('.chip').forEach(ch => ch.onclick = () => ch.textContent === 'Present' ? startPresent() : run(ch.textContent));
}

$('ask').addEventListener('submit', e => { e.preventDefault(); const v = $('askInput').value; $('askInput').value = ''; run(v); if (coarse) $('askInput').blur(); });
$('bChatToggle').onclick = () => { const c = document.querySelector('.chat').classList.toggle('collapsed'); $('bChatToggle').textContent = c ? 'Show' : 'Hide'; $('bChatToggle').setAttribute('aria-expanded', !c); };
$('bUndo').onclick = undo;
$('projName').addEventListener('input', () => { state.name = $('projName').value; save(); });
$('slideTitle').addEventListener('focus', checkpoint);
$('slideTitle').addEventListener('input', () => { cur().title = $('slideTitle').value || 'Untitled'; renderRailSoon(); save(); });

// Add menu: each item teaches the words for it by sending them to the chat.
const ADDS = [['title', 'Title', 'Add a title'], ['text', 'Text', 'Add text'], ['map', 'Map', 'Add a map'], ['bus', 'Live buses', 'Show live buses'], ['timer', 'Timer', 'Add a 30 second timer'], ['score', 'Score', 'Add a score'], ['button', 'Button to a new slide', 'Add a button that goes to a new slide'], ['image', 'Photo', 'Add a photo'], ['stat', 'Live bus count', 'How many buses are running?']];
$('addMenu').innerHTML = ADDS.map(([i, l, cmd]) => `<button data-cmd="${esc(cmd)}">${ICON[i]}${esc(l)}</button>`).join('');
$('bAdd').onclick = e => { e.stopPropagation(); const m = $('addMenu'); m.hidden = !m.hidden; $('bAdd').setAttribute('aria-expanded', !m.hidden); };
$('addMenu').addEventListener('click', e => { const bt = e.target.closest('button'); if (!bt) return; $('addMenu').hidden = true; sel = null; run(bt.dataset.cmd); });
document.addEventListener('click', e => { if (!e.target.closest('.addWrap')) $('addMenu').hidden = true; });

// ---------- Present ----------
const presenter = new Stage($('pCanvas'), 'present');
let pHistory = [];
const stackMode = () => innerWidth < 640 && innerHeight > innerWidth;
function startPresent() {
  sel = null; editor.refresh();
  pHistory = []; $('present').hidden = false;
  $('present').classList.toggle('light', state.theme === 'goofy');
  layoutPresent(); presenter.show(cur().id);
  const el = document.documentElement;
  if (el.requestFullscreen && !coarse) el.requestFullscreen().catch(() => {});
}
function layoutPresent() {
  const st = stackMode(); presenter.stack = st; $('present').classList.toggle('stacked', st);
  $('pBack').hidden = !pHistory.length;
}
function presentFollow(to) {
  if (to === 'back') { const p = pHistory.pop(); if (p) { presenter.show(p); layoutPresent(); } return; }
  if (!to || !slideById(to)) return toast("This button doesn't go anywhere yet.");
  pHistory.push(presenter.slideId); presenter.show(to); layoutPresent();
  $('pCanvas').parentElement.scrollTop = 0;
}
function exitPresent() {
  presenter.clear(); presenter.slideId = null; $('present').hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  render();
}
$('pExit').onclick = exitPresent;
$('pBack').onclick = () => presentFollow('back');
$('bPresent').onclick = startPresent;
addEventListener('resize', () => { if (!$('present').hidden) { const was = presenter.stack; layoutPresent(); if (was !== presenter.stack) { const id = presenter.slideId; presenter.clear(); presenter.slideId = null; presenter.show(id); } } });

// ---------- Toast ----------
let toastT = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2800); }

// ---------- Start screen ----------
let theme = 'serious';
const HINT = { serious: 'Serious fits apps that solve a problem, like a bus delay tracker.', goofy: 'Goofy fits games and playful ideas, like a guess-the-bus game.' };
function setTheme(th) { theme = th; document.querySelectorAll('.pick').forEach(p => p.setAttribute('aria-checked', p.dataset.theme === th)); $('pickHint').textContent = HINT[th]; }
document.querySelectorAll('.pick').forEach(p => p.onclick = () => setTheme(p.dataset.theme));
$('idea').addEventListener('input', () => {
  const v = $('idea').value.toLowerCase();
  if (/\b(game|guess|play|quiz|race|points|fun|challenge)\b/.test(v) && theme !== 'goofy') { setTheme('goofy'); $('pickHint').textContent = 'Sounds like a game, so Goofy might fit. You can still pick Serious.'; }
  else if (/\b(app|tracker|track|help|delay|hunger|food|weather|safety|tool|find)\b/.test(v) && theme !== 'serious' && !/\bgame\b/.test(v)) { setTheme('serious'); $('pickHint').textContent = 'Sounds like a tool that helps people, so Serious might fit.'; }
});
function openEditor() {
  $('start').hidden = true; $('app').hidden = false; sel = null; navHistory = []; undoStack = [];
  editor.clear(); editor.slideId = null; $('msgs').innerHTML = '';
  state.chat.forEach(drawMsg);
  render(); suggest(); save();
}
$('bNew').onclick = () => {
  const idea = $('idea').value.trim();
  state = newProject(theme, idea);
  openEditor();
  say(idea ? `Your idea: “${idea}”. Let's build it one part at a time. What should people see first on this slide?` : "Let's build your idea one part at a time. What should people see first on this slide?");
  say(`Tip: ${coarse ? 'tap' : 'click'} a box on the slide first, then tell me what it should become or how it should change.`);
};
$('bResume').onclick = () => { state = loadSaved(); openEditor(); };
$('bHome').onclick = () => { save(true); editor.clear(); editor.slideId = null; $('app').hidden = true; $('start').hidden = false; showResume(); };
function showResume() {
  const s = loadSaved();
  $('bResume').hidden = !s;
  if (s) { $('bResume').textContent = `Continue “${s.name}”`; $('bNew').textContent = 'Start a new blank slide'; }
}
setTheme('serious'); showResume();
