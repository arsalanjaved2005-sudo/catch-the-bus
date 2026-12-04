// Free design (experiment): design app pages like a slide editor, with no phone frame.
// Text boxes, shapes, lines, buttons, pictures, backgrounds and the builder's live widgets go anywhere.
// Every page is still an app screen: things can be tapped to go to another page or open a website.
// Designs are kept on this device (localStorage 'fd-apps-v1'). Widgets come from widgets.js, games.js,
// live.js, personal.js and mystuff.js, run through the helpers in shim.js.
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 9);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = o => JSON.parse(JSON.stringify(o));
  const KEY = 'fd-apps-v1', OLDKEY = 'sb-apps-v3';

  // ---------- Choices ----------
  const SIZES = {
    phone: { l: 'Phone', e: '📱', w: 390, h: 844 },
    tablet: { l: 'Tablet', e: '📟', w: 820, h: 1180 },
    laptop: { l: 'Computer', e: '💻', w: 1280, h: 800 },
    square: { l: 'Square', e: '⬛', w: 1080, h: 1080 },
    long: { l: 'Long page', e: '📜', w: 1200, h: 2400 }
  };
  const FONTS = ['Inter', 'Inter Tight', 'Poppins', 'Nunito', 'Fredoka', 'Space Grotesk', 'Bebas Neue', 'Oswald', 'Playfair Display', 'DM Serif Display', 'Merriweather', 'Lobster', 'Pacifico', 'Caveat', 'Permanent Marker', 'Press Start 2P', 'Roboto Mono', 'Comic Neue'];
  const GREYS = ['#000000', '#1b1d22', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#ffffff'];
  const BRIGHT = ['#e5383b', '#ff8a5b', '#ffd23f', '#c6f432', '#3ddc97', '#4cc9f0', '#2f5bea', '#8b5cf6', '#ff5d8f', '#8d5a3b'];
  const DEEP = ['#5c0f13', '#7a3412', '#7a5d00', '#355c00', '#0b5c3f', '#0b4a63', '#14286b', '#3b1a78', '#7a1240', '#0b0d12'];
  const SOFT = ['#ffd6d6', '#ffe2cf', '#fff4c2', '#eefcc7', '#d3f8e6', '#d4f2fd', '#d9e2ff', '#e8ddff', '#ffd9e6', '#f5efe6'];
  const GRADS = [['#ff5d8f', '#ffb86b'], ['#4cc9f0', '#7b2cbf'], ['#3ddc97', '#0077b6'], ['#0b0d12', '#1b2a4a'], ['#f72585', '#7209b7'], ['#ffd23f', '#ff5d8f'], ['#141e30', '#243b55'], ['#c6f432', '#3ddc97'], ['#e0c3fc', '#8ec5fc'], ['#000000', '#434343'], ['#ff8a5b', '#e5383b'], ['#a99bff', '#5ac8fa']];
  const SHAPES = [['rect', 'Square'], ['round', 'Rounded'], ['ellipse', 'Circle'], ['pill', 'Pill'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['star', 'Star'], ['hex', 'Hexagon'], ['arrow', 'Arrow'], ['heart', 'Heart'], ['bubble', 'Speech bubble'], ['burst', 'Burst'], ['line', 'Line'], ['arrowline', 'Arrow line']];
  const SHADOWS = { '': 'None', soft: 'Soft', strong: 'Strong', glow: 'Glow', hard: 'Cartoon' };
  const FILTERS = { '': 'Normal', bw: 'Black & white', sepia: 'Old photo', vivid: 'Vivid', dark: 'Darker', light: 'Lighter', blur: 'Blurry' };
  const FILTERCSS = { bw: 'grayscale(1)', sepia: 'sepia(.8)', vivid: 'saturate(1.6) contrast(1.1)', dark: 'brightness(.6)', light: 'brightness(1.25)', blur: 'blur(3px)' };

  const starPath = (n, ri) => { let d = ''; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : 50, a = Math.PI * i / n - Math.PI / 2; d += (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); } return d + 'Z'; };
  const PATHS = {
    triangle: 'M50 2 L98 98 L2 98Z', diamond: 'M50 2 L98 50 L50 98 L2 50Z', star: starPath(5, 21), burst: starPath(12, 36),
    hex: 'M25 4 L75 4 L98 50 L75 96 L25 96 L2 50Z', arrow: 'M2 32 H58 V6 L98 50 L58 94 V68 H2Z',
    heart: 'M50 92 C20 70 2 52 2 30 C2 14 14 4 28 4 C38 4 46 10 50 18 C54 10 62 4 72 4 C86 4 98 14 98 30 C98 52 80 70 50 92Z',
    bubble: 'M10 4 H90 Q98 4 98 12 V64 Q98 72 90 72 H40 L20 96 L24 72 H10 Q2 72 2 64 V12 Q2 4 10 4Z'
  };

  // ---------- Widgets the builder already has ----------
  const W = window.WIDGETS || { types: {}, info: {}, defaults: {}, sizes: {}, mystuff: [] }, G = window.GAMES || { types: {}, info: {} }, L = window.LIVEDATA || { types: {}, names: {} };
  const WTYPES = Object.assign({}, G.types, W.types, L.types);
  // Ask AI: people using the app type a question and a tiny AI answers, doing the job the student gave it
  WTYPES.askai = {
    mount(el, x) {
      el.innerHTML = '<div class="askHd"><span class="e"></span><b></b></div><form class="askF" autocomplete="off"><input maxlength="300" aria-label="Your question"><button type="submit"></button></form><div class="askOut" aria-live="polite"></div>';
      const f = el.querySelector('form'), inp = f.querySelector('input'), btn = f.querySelector('button'), out = el.querySelector('.askOut');
      inp.addEventListener('keydown', e => e.stopPropagation());
      f.onsubmit = async e => {
        e.preventDefault(); e.stopPropagation(); const q = inp.value.trim(); if (!q || btn.disabled) return;
        out.className = 'askOut wait'; out.textContent = '✨ Thinking…'; btn.disabled = true;
        let a; try { const d = await AI.post('/ask', { prompt: x.prompt, input: q, appName: doc ? doc.name : '' }); a = d.answer; } catch (err) { a = err.code === 'limit' ? 'The AI has answered a lot today. Try again tomorrow!' : 'The AI couldn’t answer right now. Try again soon.'; }
        btn.disabled = false; out.className = 'askOut'; out.textContent = a || 'Hmm, try asking another way!';
      };
      const upd = xx => { x = xx; el.querySelector('.e').textContent = xx.emoji || '🤖'; el.querySelector('b').textContent = xx.title || 'Ask me anything'; inp.placeholder = xx.placeholder || 'Type a question…'; btn.textContent = xx.button || 'Ask'; };
      upd(x); return { update: upd };
    }
  };
  const AINFO = { askai: { name: 'Ask AI', e: '🤖', d: 'People ask, a tiny AI answers', fields: [['title', 'Title'], ['emoji', 'Emoji', 'emoji'], ['prompt', 'The AI’s job', 'long'], ['placeholder', 'Hint in the box'], ['button', 'Button words']] } };
  const wName = t => (AINFO[t] && AINFO[t].name) || (W.info[t] && W.info[t].name) || (G.info[t] && G.info[t].name) || L.names[t] || t;
  const wEmoji = t => (AINFO[t] && AINFO[t].e) || (W.info[t] && W.info[t].e) || (G.info[t] && G.info[t].e) || (t === 'weather' ? '🌤️' : t === 'chart' ? '📈' : '🧩');
  const wDesc = t => (AINFO[t] && AINFO[t].d) || (W.info[t] && W.info[t].d) || (G.info[t] && G.info[t].d) || (t === 'weather' ? 'Weather for any city' : 'A live chart');
  const wDefaults = t => { if (t === 'askai') return { title: 'Ask me anything', emoji: '🤖', prompt: 'Answer questions about this app in a fun, friendly way.', placeholder: 'Type a question…', button: 'Ask' }; const d = (typeof W.defaults === 'function' ? W.defaults(t) : W.defaults[t]) || (G.defaults && G.defaults(t)) || (t === 'weather' || t === 'chart' ? { place: 'Seattle' } : {}); return clone(d || {}); };
  const BIG = new Set(Object.keys(G.info).filter(k => !G.info[k].mini));
  function widgetGroups() {
    const mine = new Set(W.mystuff || []);
    const fun = Object.keys(W.info).filter(k => !mine.has(k)), stuff = Object.keys(W.info).filter(k => mine.has(k));
    const seen = new Set([...fun, ...stuff]), live = ['weather', 'chart', ...Object.keys(G.info).filter(k => G.info[k].mini && !seen.has(k))]; live.forEach(k => seen.add(k));
    return [['AI', ['askai']], ['Numbers and fun', fun], ['My day', stuff], ['Live from the world', live], ['Games', Object.keys(G.info).filter(k => !seen.has(k))]].filter(g => g[1].length);
  }
  const WFIELDS = { weather: [['title', 'Title'], ['place', 'City']], chart: [['title', 'Title'], ['place', 'City']], wxnow: [['place', 'City']], air: [['place', 'City']], daylight: [['place', 'City']], countdown: [['label', 'What it counts to'], ['emoji', 'Emoji', 'emoji'], ['date', 'Date']] };
  const wFields = t => (AINFO[t] && AINFO[t].fields) || (W.info[t] && W.info[t].fields) || WFIELDS[t] || [];

  // ---------- The design ----------
  let doc = null, sel = new Set(), editing = null, tool = 'select', undo = [], redo = [], zoom = 1, fitMode = true, clip = [];
  const page = () => doc.pages.find(p => p.id === doc.cur) || doc.pages[0];
  const byId = id => { for (const p of doc.pages) { const e = p.els.find(e => e.id === id); if (e) return e; } return null; };
  const selEls = () => page().els.filter(e => sel.has(e.id));
  const hasText = e => e.kind === 'text' || (e.kind === 'shape' && !/line$/.test(e.shape));
  const lum = hex => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0.5; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const pageDark = p => { const b = p.bg || {}; return b.type === 'image' ? true : lum(b.type === 'grad' ? b.c1 : b.c) < 0.5; };

  function newPage(title, bg) { return { id: uid(), title: title || 'Page ' + ((doc && doc.pages.length || 0) + 1), bg: bg || { type: 'color', c: '#0e1014' }, els: [] }; }
  function newDoc(sizeKey, name) { const s = SIZES[sizeKey] || SIZES.laptop; const d = { v: 1, id: uid(), name: name || 'My app', size: { k: sizeKey, w: s.w, h: s.h }, pages: [], cur: null, at: Date.now() }; doc = d; d.pages.push(newPage('Home')); d.cur = d.pages[0].id; return d; }
  const S = () => doc.size;
  const k = () => Math.min(S().w, 1400) / 1280; // scale default sizes to the page
  function mk(kind, props) {
    const base = { id: uid(), kind, x: 0, y: 0, w: 200, h: 100, rot: 0, op: 1 };
    if (kind === 'text') Object.assign(base, { html: '', font: 'Inter', size: Math.round(32 * Math.max(.6, k())), color: pageDark(page()) ? '#ffffff' : '#111111', align: 'left', valign: 'top', lh: 1.25, ls: 0, fill: 'none', stroke: 'none', sw: 0, rad: 0, pad: 6 });
    if (kind === 'shape') Object.assign(base, { shape: 'round', html: '', font: 'Inter', size: Math.round(26 * Math.max(.6, k())), color: '#ffffff', align: 'center', valign: 'middle', lh: 1.2, ls: 0, fill: '#8ea2ff', stroke: 'none', sw: 0, rad: 18, pad: 12 });
    if (kind === 'image') Object.assign(base, { src: '', fit: 'cover', rad: 0, stroke: 'none', sw: 0, filter: '' });
    if (kind === 'widget') Object.assign(base, { wt: 'ring', look: 'pulse', accent: '', d: {} });
    return Object.assign(base, props || {});
  }

  // ---------- Saving and undo ----------
  const allDocs = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let saveT = null;
  function persist(now) {
    clearTimeout(saveT);
    const go = () => { try { const a = allDocs(); doc.at = Date.now(); a[doc.id] = doc; localStorage.setItem(KEY, JSON.stringify(a)); $('fSaved').textContent = 'Saved'; } catch { $('fSaved').textContent = 'Not saved: too big'; toastF('This design is too big to save. Try smaller pictures.'); } };
    now ? go() : (saveT = setTimeout(go, 350));
  }
  function check() { undo.push(JSON.stringify(doc)); if (undo.length > 80) undo.shift(); redo = []; }
  function restore(s) { const cur = doc.cur; doc = JSON.parse(s); if (doc.pages.some(p => p.id === cur)) doc.cur = cur; sel = new Set([...sel].filter(id => byId(id))); editing = null; drawAll(); persist(); }
  function doUndo() { if (!undo.length) return toastF('Nothing to undo'); redo.push(JSON.stringify(doc)); restore(undo.pop()); }
  function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(doc)); restore(redo.pop()); }
  let toastT = null;
  function toastF(m) { const t = $('ftoast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }
  // let widgets find and save their own settings
  FREE.find = id => { for (const p of (doc ? doc.pages : [])) for (const e of p.els) if (e.kind === 'widget' && e.d.id === id) return e.d; return null; };
  FREE.save = () => doc && persist(); FREE.checkpoint = () => doc && check(); FREE.toast = toastF;

  // ---------- Drawing things ----------
  const fillCss = f => !f || f === 'none' ? 'transparent' : typeof f === 'string' ? f : `linear-gradient(${f.a ?? 135}deg, ${f.g[0]}, ${f.g[1]})`;
  const shadowCss = s => ({ soft: '0 8px 24px rgba(0,0,0,.25)', strong: '0 14px 40px rgba(0,0,0,.5)', glow: '0 0 28px var(--glow, rgba(142,162,255,.8))', hard: '6px 6px 0 #000' }[s] || 'none');
  function bgCss(b) {
    b = b || {};
    if (b.type === 'grad') return `linear-gradient(${b.a ?? 160}deg, ${b.c1}, ${b.c2})`;
    if (b.type === 'image' && b.src) return `${b.dim ? `linear-gradient(rgba(0,0,0,${b.dim}),rgba(0,0,0,${b.dim})),` : ''}url("${b.src}") center/cover no-repeat`;
    return b.c || '#0e1014';
  }
  function cleanHtml(h) { return String(h || '').replace(/<\/?(script|style|iframe|object|embed|link|meta)[^>]*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, ''); }
  function svgShape(e) {
    const f = e.fill, gid = 'g' + e.id;
    const defs = f && typeof f === 'object' ? `<defs><linearGradient id="${gid}" gradientTransform="rotate(${(f.a ?? 135) - 90} .5 .5)"><stop offset="0" stop-color="${f.g[0]}"/><stop offset="1" stop-color="${f.g[1]}"/></linearGradient></defs>` : '';
    const fill = !f || f === 'none' ? 'none' : typeof f === 'object' ? `url(#${gid})` : f;
    const st = e.stroke && e.stroke !== 'none' && e.sw ? `stroke="${e.stroke}" stroke-width="${e.sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"${e.dash ? ` stroke-dasharray="${e.dash === 'dot' ? '1 ' + e.sw * 2 : e.sw * 3 + ' ' + e.sw * 2}" stroke-linecap="round"` : ''}` : '';
    if (e.shape === 'line' || e.shape === 'arrowline') {
      const c = e.stroke && e.stroke !== 'none' ? e.stroke : '#ffffff', sw = e.sw || 4;
      return `<svg class="fxSvg" viewBox="0 0 ${e.w} ${e.h}" preserveAspectRatio="none"><line x1="${sw}" y1="${e.h / 2}" x2="${e.w - (e.shape === 'arrowline' ? sw * 3 : sw)}" y2="${e.h / 2}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"${e.dash ? ` stroke-dasharray="${e.dash === 'dot' ? '1 ' + sw * 2 : sw * 3 + ' ' + sw * 2}"` : ''}/>${e.shape === 'arrowline' ? `<path d="M${e.w - sw * 5} ${e.h / 2 - sw * 2.5} L${e.w - sw} ${e.h / 2} L${e.w - sw * 5} ${e.h / 2 + sw * 2.5}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}</svg>`;
    }
    return `<svg class="fxSvg" viewBox="0 0 100 100" preserveAspectRatio="none">${defs}<path d="${PATHS[e.shape]}" fill="${fill}" ${st}/></svg>`;
  }
  const isCss = e => ['rect', 'round', 'ellipse', 'pill'].includes(e.shape);
  function contentSig(e) { const c = Object.assign({}, e); delete c.x; delete c.y; delete c.rot; delete c.op; if (e.kind !== 'shape' || isCss(e)) { delete c.w; delete c.h; } if (e.kind === 'widget') return 'w:' + e.wt; return JSON.stringify(c); }

  // one thing on a page; mode: edit | play | thumb
  function build(e, node, mode, live) {
    node.className = `fx k-${e.kind}${e.kind === 'shape' ? ' s-' + e.shape : ''}${e.lock ? ' locked' : ''}${e.link && mode === 'play' ? ' tappable' : ''}`;
    node.dataset.id = e.id;
    if (live && live.inst) { try { live.inst.destroy && live.inst.destroy(); } catch {} live.inst = null; }
    node.innerHTML = '';
    if (e.kind === 'image') {
      node.innerHTML = e.src ? `<img alt="" draggable="false" src="${esc(e.src)}">` : `<div class="fxPh">🖼️<span>Double-${TAP.toLowerCase()} to add a picture</span></div>`;
    } else if (e.kind === 'widget') {
      if (mode === 'thumb' || !WTYPES[e.wt]) { node.innerHTML = `<div class="fxWph"><b>${wEmoji(e.wt)}</b><span>${esc(wName(e.wt))}</span></div>`; }
      else {
        const host = document.createElement('div'); host.className = `screen t-${e.look || 'pulse'} mode-preview fxW`;
        const sec = document.createElement('div'); sec.className = `sec s-${e.wt} card`; sec.dataset.id = e.d.id; host.append(sec); node.append(host);
        if (e.accent) host.style.setProperty('--accent', e.accent);
        const scr = { mode: 'preview', el: host, ev: {}, userLoc: null, hist: [], on(n, f) { (this.ev[n] = this.ev[n] || new Set()).add(f); return () => this.ev[n].delete(f); }, emit(n, v) { (this.ev[n] || []).forEach(f => f(v)); }, firstOf() { return null; }, follow() {}, go() {}, refresh() {} };
        try { const inst = WTYPES[e.wt].mount(sec, e.d, scr); inst.update && inst.update(e.d); if (live) { live.inst = inst; live.sec = sec; } }
        catch (err) { sec.innerHTML = `<p class="fxErr">${esc(wName(e.wt))} couldn’t start here.</p>`; console.warn(err); }
        if (mode === 'edit') { const c = document.createElement('div'); c.className = 'fxCover'; node.append(c); }
      }
    } else {
      if (e.kind === 'shape' && !isCss(e)) node.insertAdjacentHTML('beforeend', svgShape(e));
      if (hasText(e)) { const tw = document.createElement('div'); tw.className = 'txw'; const tx = document.createElement('div'); tx.className = 'tx'; tx.innerHTML = cleanHtml(e.html); if (e.kind === 'text') tx.dataset.ph = 'Type here'; tw.append(tx); node.append(tw); }
    }
    style(e, node, mode);
  }
  function style(e, node, mode) {
    const s = node.style;
    s.left = e.x + 'px'; s.top = e.y + 'px'; s.width = e.w + 'px'; s.height = e.h + 'px';
    s.transform = `rotate(${e.rot || 0}deg)${e.flipX ? ' scaleX(-1)' : ''}${e.flipY ? ' scaleY(-1)' : ''}`;
    s.opacity = e.op ?? 1;
    const cssBox = e.kind === 'text' || e.kind === 'image' || e.kind === 'widget' || (e.kind === 'shape' && isCss(e));
    s.background = cssBox && e.kind !== 'image' && e.kind !== 'widget' ? fillCss(e.fill) : '';
    s.borderRadius = e.kind === 'shape' && e.shape === 'ellipse' ? '50%' : e.kind === 'shape' && e.shape === 'pill' ? '9999px' : e.kind === 'shape' && e.shape === 'rect' ? '0' : (e.rad || 0) + 'px';
    s.border = cssBox && e.stroke && e.stroke !== 'none' && e.sw ? `${e.sw}px ${e.dash === 'dot' ? 'dotted' : e.dash ? 'dashed' : 'solid'} ${e.stroke}` : '';
    s.boxShadow = cssBox ? shadowCss(e.shadow) : '';
    s.filter = (!cssBox && e.shadow ? `drop-shadow(${shadowCss(e.shadow).replace(/^0 /, '0px ').replace(/ \d+px rgba/, ' rgba')})` : '');
    if (e.shadow === 'glow') s.setProperty('--glow', typeof e.fill === 'string' && e.fill !== 'none' ? e.fill : e.color || '#8ea2ff');
    const img = node.querySelector(':scope > img'); if (img) { img.style.objectFit = e.fit || 'cover'; img.style.filter = FILTERCSS[e.filter] || ''; }
    const tx = node.querySelector(':scope > .txw');
    if (tx) {
      const t = tx.style;
      t.fontFamily = `"${e.font || 'Inter'}", Inter, system-ui, sans-serif`; t.fontSize = (e.size || 24) + 'px'; t.color = e.color || '#fff';
      t.textAlign = e.align || 'left'; t.lineHeight = e.lh || 1.25; t.letterSpacing = (e.ls || 0) + 'px'; t.padding = (e.pad ?? 6) + 'px';
      t.justifyContent = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[e.valign || 'top'];
      t.fontWeight = e.bold ? 800 : ''; t.fontStyle = e.italic ? 'italic' : ''; t.textDecoration = [e.under && 'underline', e.strike && 'line-through'].filter(Boolean).join(' ');
      t.textShadow = e.tshadow ? '0 2px 10px rgba(0,0,0,.55)' : ''; t.textTransform = e.caps ? 'uppercase' : '';
    }
    if (mode === 'edit') node.classList.toggle('isSel', sel.has(e.id));
  }

  // ---------- The editor canvas ----------
  const live = new Map(); // id -> { node, sig, inst }
  function drawBoard() {
    const p = page(), b = $('fBoard');
    b.style.width = S().w + 'px'; b.style.height = S().h + 'px';
    $('fBg').style.background = bgCss(p.bg);
    const box = $('fEls'), seen = new Set();
    if (drawBoard.pid !== p.id) { for (const l of live.values()) { try { l.inst && l.inst.destroy && l.inst.destroy(); } catch {} l.node.remove(); } live.clear(); drawBoard.pid = p.id; }
    p.els.forEach((e, i) => {
      seen.add(e.id);
      let l = live.get(e.id);
      if (!l) { l = { node: document.createElement('div'), sig: null }; live.set(e.id, l); }
      const sig = contentSig(e);
      if (l.sig !== sig && editing !== e.id) { build(e, l.node, 'edit', l); l.sig = sig; }
      else style(e, l.node, 'edit');
      if (e.kind === 'widget' && l.inst && l.inst.update && l.dsig !== JSON.stringify(e.d)) { try { l.inst.update(e.d); } catch {} }
      if (e.kind === 'widget') { l.dsig = JSON.stringify(e.d); l.node.querySelector('.fxW')?.style.setProperty('--accent', e.accent || ''); if (!e.accent) l.node.querySelector('.fxW')?.style.removeProperty('--accent'); l.node.querySelector('.fxW') && (l.node.querySelector('.fxW').className = `screen t-${e.look || 'pulse'} mode-preview fxW`); }
      if (box.children[i] !== l.node) box.insertBefore(l.node, box.children[i] || null);
    });
    for (const [id, l] of live) if (!seen.has(id)) { try { l.inst && l.inst.destroy && l.inst.destroy(); } catch {} l.node.remove(); live.delete(id); }
    drawSel();
  }
  function applyZoom() {
    const wk = $('fWork'), pad = innerWidth < 700 ? 24 : 64;
    if (fitMode) zoom = clamp(Math.min((wk.clientWidth - pad) / S().w, (wk.clientHeight - pad) / S().h), .1, 3);
    if (S().k === 'long' && fitMode) zoom = clamp((wk.clientWidth - pad) / S().w, .1, 3);
    $('fBoard').style.transform = `scale(${zoom})`;
    const wr = $('fBoardWrap'); wr.style.width = S().w * zoom + 'px'; wr.style.height = S().h * zoom + 'px';
    $('fBoard').style.setProperty('--z', zoom);
    $('fZv').textContent = Math.round(zoom * 100) + '%';
  }
  function drawSel() {
    const L = $('fSel'), els = selEls(); L.innerHTML = '';
    if (!els.length) return;
    if (els.length === 1) {
      const e = els[0];
      const box = document.createElement('div'); box.className = 'selBox' + (e.lock ? ' lk' : '') + (editing === e.id ? ' ed' : '');
      Object.assign(box.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', transform: `rotate(${e.rot || 0}deg)` });
      if (!e.lock && editing !== e.id) {
        const hs = /line$/.test(e.shape || '') ? ['w', 'e'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
        box.innerHTML = hs.map(h => `<i class="hd h-${h}" data-h="${h}"></i>`).join('') + '<i class="hd rot" data-h="rot" title="Turn"></i>';
      }
      if (e.lock) box.innerHTML = '<span class="lkTag">🔒</span>';
      L.append(box);
    } else {
      const bb = bounds(els), box = document.createElement('div'); box.className = 'selBox multi';
      Object.assign(box.style, { left: bb.x + 'px', top: bb.y + 'px', width: bb.w + 'px', height: bb.h + 'px' });
      L.append(box);
      for (const e of els) { const o = document.createElement('div'); o.className = 'selBox selG'; Object.assign(o.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', transform: `rotate(${e.rot || 0}deg)` }); L.append(o); }
    }
  }
  const bounds = els => { const x = Math.min(...els.map(e => e.x)), y = Math.min(...els.map(e => e.y)); return { x, y, w: Math.max(...els.map(e => e.x + e.w)) - x, h: Math.max(...els.map(e => e.y + e.h)) - y }; };
  function drawAll() { $('fName').value = doc.name; drawBoard(); applyZoom(); drawPages(); drawIns(); drawFmt(); }
  function changed(opts = {}) { drawBoard(); if (!opts.keepFmt) drawFmt(); persist(); thumbSoon(); }

  // ---------- Pointer: select, move, resize, turn, draw new things ----------
  const toBoard = ev => { const r = $('fBoard').getBoundingClientRect(); return { x: (ev.clientX - r.left) / zoom, y: (ev.clientY - r.top) / zoom }; };
  let drag = null;
  $('fWork').addEventListener('pointerdown', ev => {
    if (ev.button > 0) return;
    closePop();
    const hd = ev.target.closest('.hd'), fx = ev.target.closest('.fx'), p = toBoard(ev);
    if (editing && fx && fx.dataset.id === editing) return; // typing: let the text box take the click
    if (editing) stopEdit();
    ev.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); getSelection().removeAllRanges();
    if (hd) { startHandle(ev, hd.dataset.h, p); return; }
    if (tool !== 'select') { startCreate(ev, p); return; }
    if (fx) {
      const e = byId(fx.dataset.id); if (!e) return;
      const was = sel.has(e.id) && sel.size === 1;
      if (ev.shiftKey || ev.metaKey || ev.ctrlKey) { sel.has(e.id) ? sel.delete(e.id) : sel.add(e.id); drawBoard(); drawFmt(); return; }
      if (!sel.has(e.id)) { sel = new Set([e.id]); drawBoard(); drawFmt(); }
      if (e.lock) return;
      drag = { kind: 'move', p0: p, start: selEls().filter(x => !x.lock).map(x => ({ e: x, x: x.x, y: x.y })), moved: false, was, id: e.id };
      $('fWork').setPointerCapture(ev.pointerId);
      return;
    }
    if (!ev.target.closest('#fBoardWrap') && ev.target !== $('fWork') && !ev.target.closest('.fBoardWrap')) return;
    sel = new Set(); drawBoard(); drawFmt();
    drag = { kind: 'marquee', p0: p, add: ev.shiftKey }; $('fWork').setPointerCapture(ev.pointerId);
  });
  $('fWork').addEventListener('pointermove', ev => {
    if (!drag) return; const p = toBoard(ev), dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(dx, dy) * zoom < 3) return;
      if (!drag.moved) { check(); drag.moved = true; }
      const bb0 = bounds(drag.start.map(s => ({ x: s.x, y: s.y, w: s.e.w, h: s.e.h })));
      let ox = dx, oy = dy; const g = ev.altKey ? null : snapMove({ x: bb0.x + dx, y: bb0.y + dy, w: bb0.w, h: bb0.h }); if (g) { ox += g.dx; oy += g.dy; }
      for (const s of drag.start) { s.e.x = Math.round(s.x + ox); s.e.y = Math.round(s.y + oy); }
      drawBoard(); showGuides(g);
    } else if (drag.kind === 'marquee') {
      const r = { x: Math.min(p.x, drag.p0.x), y: Math.min(p.y, drag.p0.y), w: Math.abs(dx), h: Math.abs(dy) };
      let m = $('fSel').querySelector('.marq'); if (!m) { m = document.createElement('div'); m.className = 'marq'; $('fSel').append(m); }
      Object.assign(m.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      drag.r = r;
    } else if (drag.kind === 'resize') doResize(p, ev.shiftKey);
    else if (drag.kind === 'rot') {
      const e = drag.e, c = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
      let a = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90; a = (a + 360) % 360;
      if (ev.shiftKey) a = Math.round(a / 15) * 15; else for (const s of [0, 90, 180, 270, 360]) if (Math.abs(a - s) < 4) a = s;
      e.rot = Math.round(a) % 360; drawBoard(); tipAt(ev, e.rot + '°');
    } else if (drag.kind === 'create') {
      const e = drag.e; e.x = Math.round(Math.min(p.x, drag.p0.x)); e.y = Math.round(Math.min(p.y, drag.p0.y)); e.w = Math.max(8, Math.round(Math.abs(dx))); e.h = Math.max(8, Math.round(Math.abs(dy)));
      if (/line$/.test(e.shape || '')) { e.h = Math.max(24, e.sw * 6); const len = Math.hypot(dx, dy); e.w = Math.max(20, Math.round(len)); e.rot = Math.round(Math.atan2(dy, dx) * 180 / Math.PI); const cx = drag.p0.x + dx / 2, cy = drag.p0.y + dy / 2; e.x = Math.round(cx - e.w / 2); e.y = Math.round(cy - e.h / 2); }
      else if (ev.shiftKey) { const m = Math.max(e.w, e.h); e.w = e.h = m; }
      drag.drew = true; drawBoard();
    }
  });
  const endDrag = ev => {
    if (!drag) return; const d = drag; drag = null; showGuides(null); tipAt(null);
    if (d.kind === 'move') { if (d.moved) changed({ keepFmt: true }); else if (d.was && hasText(byId(d.id)) && !ev.shiftKey) startEdit(d.id); }
    else if (d.kind === 'marquee') {
      $('fSel').querySelector('.marq')?.remove();
      if (d.r && d.r.w + d.r.h > 4) { for (const e of page().els) if (e.x < d.r.x + d.r.w && e.x + e.w > d.r.x && e.y < d.r.y + d.r.h && e.y + e.h > d.r.y) sel.add(e.id); drawBoard(); drawFmt(); }
    } else if (d.kind === 'resize' || d.kind === 'rot') changed({ keepFmt: true });
    else if (d.kind === 'create') {
      const e = d.e;
      if (!d.drew) { const dw = e.kind === 'text' ? 420 : /line$/.test(e.shape || '') ? 240 : 180, dh = e.kind === 'text' ? 70 : /line$/.test(e.shape || '') ? 24 : 180; e.w = Math.round(dw * Math.max(.6, k())); e.h = Math.round(dh * Math.max(.6, k())); e.x = Math.round(d.p0.x - (e.kind === 'text' ? 0 : e.w / 2)); e.y = Math.round(d.p0.y - (e.kind === 'text' ? e.h / 2 : e.h / 2)); }
      if (e.kind === 'text' && e.h < 40) e.h = Math.round(e.size * 1.6);
      setTool('select'); sel = new Set([e.id]); changed();
      if (e.kind === 'text') startEdit(e.id);
    }
  };
  $('fWork').addEventListener('dragstart', ev => { if (!editing) ev.preventDefault(); });
  $('fWork').addEventListener('pointerup', endDrag); $('fWork').addEventListener('pointercancel', endDrag);
  $('fWork').addEventListener('dblclick', ev => {
    const fx = ev.target.closest('.fx'); if (!fx) return; const e = byId(fx.dataset.id); if (!e || e.lock) return;
    if (hasText(e)) startEdit(e.id); else if (e.kind === 'image') pictureMenu(null, 'replace'); else if (e.kind === 'widget') widgetSettings(e);
  });

  function startCreate(ev, p) {
    check();
    let e;
    if (tool === 'text') e = mk('text', { x: p.x, y: p.y, w: 8, h: 8 });
    else if (tool.startsWith('shape:')) { const sh = tool.slice(6); e = mk('shape', { shape: sh, x: p.x, y: p.y, w: 8, h: 8 }); if (/line$/.test(sh)) Object.assign(e, { fill: 'none', stroke: pageDark(page()) ? '#ffffff' : '#111111', sw: 4 }); if (sh === 'rect') e.rad = 0; }
    if (!e) return setTool('select');
    page().els.push(e); drag = { kind: 'create', e, p0: p, drew: false }; $('fWork').setPointerCapture(ev.pointerId); drawBoard();
  }
  function startHandle(ev, h, p) {
    const e = selEls()[0]; if (!e) return; check();
    drag = h === 'rot' ? { kind: 'rot', e, p0: p } : { kind: 'resize', e, h, p0: p, s: { x: e.x, y: e.y, w: e.w, h: e.h } };
    $('fWork').setPointerCapture(ev.pointerId);
  }
  function doResize(p, shift) {
    const { e, h, p0, s } = drag, th = (e.rot || 0) * Math.PI / 180, cos = Math.cos(th), sin = Math.sin(th);
    const dx = p.x - p0.x, dy = p.y - p0.y, lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
    const hx = h.includes('e') ? 1 : h.includes('w') ? -1 : 0, hy = h.includes('s') ? 1 : h.includes('n') ? -1 : 0;
    let w = Math.max(10, s.w + hx * lx), hh = Math.max(10, s.h + hy * ly);
    const keep = hx && hy && ((e.kind === 'image' || (e.kind === 'shape' && ['ellipse', 'star', 'heart', 'burst', 'hex'].includes(e.shape))) !== shift);
    if (keep) { const r = s.w / s.h; if (w / hh > r) hh = w / r; else w = hh * r; }
    const cw = (w - s.w) / 2 * hx, ch = (hh - s.h) / 2 * hy;
    const cx = s.x + s.w / 2 + cw * cos - ch * sin, cy = s.y + s.h / 2 + cw * sin + ch * cos;
    e.w = Math.round(w); e.h = Math.round(hh); e.x = Math.round(cx - w / 2); e.y = Math.round(cy - hh / 2);
    drawBoard(); fitText(e);
  }
  function snapMove(r) {
    const T = 6 / zoom, xs = [0, S().w / 2, S().w], ys = [0, S().h / 2, S().h];
    for (const e of page().els) if (!sel.has(e.id)) { xs.push(e.x, e.x + e.w / 2, e.x + e.w); ys.push(e.y, e.y + e.h / 2, e.y + e.h); }
    let bx = null, by = null;
    for (const [v, o] of [[r.x, 0], [r.x + r.w / 2, r.w / 2], [r.x + r.w, r.w]]) for (const t of xs) { const d = t - v; if (Math.abs(d) < T && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, t }; }
    for (const [v] of [[r.y], [r.y + r.h / 2], [r.y + r.h]]) for (const t of ys) { const d = t - v; if (Math.abs(d) < T && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, t }; }
    return bx || by ? { dx: bx ? bx.d : 0, dy: by ? by.d : 0, gx: bx && bx.t, gy: by && by.t } : null;
  }
  function showGuides(g) {
    $('fSel').querySelectorAll('.guide').forEach(n => n.remove()); if (!g) return;
    if (g.gx != null) { const n = document.createElement('i'); n.className = 'guide v'; n.style.left = g.gx + 'px'; $('fSel').append(n); }
    if (g.gy != null) { const n = document.createElement('i'); n.className = 'guide h'; n.style.top = g.gy + 'px'; $('fSel').append(n); }
  }
  function tipAt(ev, t) { let n = $('fTip'); if (!ev) { if (n) n.remove(); return; } if (!n) { n = document.createElement('div'); n.id = 'fTip'; n.className = 'fTip'; document.body.append(n); } n.textContent = t; n.style.left = ev.clientX + 14 + 'px'; n.style.top = ev.clientY + 14 + 'px'; }

  // ---------- Typing in a text box ----------
  function startEdit(id) {
    const e = byId(id), l = live.get(id); if (!e || !l) return;
    const tx = l.node.querySelector('.tx'); if (!tx) return;
    editing = id; sel = new Set([id]); tx.contentEditable = 'true'; tx.spellcheck = true; l.node.classList.add('editing');
    tx.focus();
    const r = document.createRange(); r.selectNodeContents(tx); if (e.html) r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    check();
    tx.oninput = () => { e.html = tx.innerHTML; fitText(e); persist(); thumbSoon(); };
    tx.onkeydown = ev => { if (ev.key === 'Escape') { ev.preventDefault(); stopEdit(); } ev.stopPropagation(); };
    drawSel(); drawFmt();
  }
  function stopEdit() {
    if (!editing) return; const id = editing, e = byId(id), l = live.get(id); editing = null;
    if (l) { const tx = l.node.querySelector('.tx'); if (tx) { tx.contentEditable = 'false'; tx.oninput = tx.onkeydown = null; } l.node.classList.remove('editing'); }
    if (e && e.kind === 'text' && !String(e.html).replace(/<[^>]*>|&nbsp;|\s/g, '')) { page().els = page().els.filter(x => x.id !== id); sel.delete(id); }
    getSelection().removeAllRanges(); if (l) l.sig = null; changed();
  }
  function fitText(e) { // text boxes grow to fit what is typed
    if (e.kind !== 'text') return; const l = live.get(e.id); const tx = l && l.node.querySelector('.tx'); if (!tx) return;
    const tw = tx.parentNode, need = Math.ceil(tx.offsetHeight + (parseFloat(tw.style.paddingTop) || 0) * 2); if (need > e.h + 1) { e.h = need; style(e, l.node, 'edit'); drawSel(); }
  }

  // ---------- Commands ----------
  function add(e, at) {
    check();
    if (!at) { e.x = Math.round((S().w - e.w) / 2 + (page().els.length % 5) * 14); e.y = Math.round(Math.max(20, (S().h - e.h) / 2 - (S().k === 'long' ? S().h / 2 - 300 : 0) + (page().els.length % 5) * 14)); }
    page().els.push(e); sel = new Set([e.id]); changed();
    return e;
  }
  function removeSel() { const ids = new Set(selEls().filter(e => !e.lock).map(e => e.id)); if (!ids.size) return; check(); page().els = page().els.filter(e => !ids.has(e.id)); sel = new Set(); changed(); }
  function copySel(cut) { const els = selEls(); if (!els.length) return; clip = clone(els); toastF(cut ? 'Cut' : 'Copied'); if (cut) removeSel(); }
  function paste(dx = 20) {
    if (!clip.length) return; check();
    const add = clip.map(e => { const c = clone(e); c.id = uid(); c.x += dx; c.y += dx; if (c.kind === 'widget') c.d.id = uid(); return c; });
    page().els.push(...add); sel = new Set(add.map(e => e.id)); clip = clone(add); changed();
  }
  function dupSel() { const els = selEls(); if (!els.length) return; clip = clone(els); paste(20); }
  function setProp(key, val, opts = {}) {
    const els = (opts.els || selEls()).filter(e => opts.any || !e.lock); if (!els.length) return; if (!opts.noUndo) check();
    for (const e of els) { if (opts.only && !opts.only(e)) continue; if (val === undefined) delete e[key]; else e[key] = val; if (opts.strip && e.html) e.html = stripInline(e.html, opts.strip); }
    for (const e of els) if (hasText(e)) setTimeout(() => fitText(e));
    changed(opts);
  }
  function stripInline(h, prop) { const d = document.createElement('div'); d.innerHTML = h; d.querySelectorAll('[style]').forEach(n => { n.style.removeProperty(prop); if (!n.getAttribute('style')) n.removeAttribute('style'); }); if (prop === 'color') d.querySelectorAll('font[color]').forEach(n => n.removeAttribute('color')); if (prop === 'font-family') d.querySelectorAll('font[face]').forEach(n => n.removeAttribute('face')); return d.innerHTML; }
  // Bold, italic, colour and lists: on the words picked while typing, or on the whole box
  function inline(cmd, val) {
    const run = () => { document.execCommand('styleWithCSS', false, true); document.execCommand(cmd, false, val); };
    if (editing) { const tx = live.get(editing).node.querySelector('.tx'); run(); const e = byId(editing); e.html = tx.innerHTML; persist(); fitText(e); drawFmt(); return; }
    const els = selEls().filter(hasText); if (!els.length) return; check();
    for (const e of els) {
      const tx = live.get(e.id)?.node.querySelector('.tx'); if (!tx) continue;
      if (!String(e.html).trim()) { toastF('Type some words in the box first'); continue; }
      tx.contentEditable = 'true'; tx.focus(); const r = document.createRange(); r.selectNodeContents(tx); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      run(); e.html = tx.innerHTML; tx.contentEditable = 'false'; s.removeAllRanges(); live.get(e.id).sig = null;
    }
    changed();
  }
  function sizeInline(px) { // font size for only the words picked
    document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, '7');
    const tx = live.get(editing).node.querySelector('.tx');
    tx.querySelectorAll('font[size="7"]').forEach(f => { const s = document.createElement('span'); s.style.fontSize = px + 'px'; s.innerHTML = f.innerHTML; f.replaceWith(s); });
    const e = byId(editing); e.html = tx.innerHTML; persist(); fitText(e);
  }
  const hasPick = () => { const s = getSelection(); return editing && s.rangeCount && !s.isCollapsed; };
  function order(how) {
    const els = page().els, ids = sel; if (!ids.size) return; check();
    const picked = els.filter(e => ids.has(e.id)), rest = els.filter(e => !ids.has(e.id));
    if (how === 'front') page().els = [...rest, ...picked];
    else if (how === 'back') page().els = [...picked, ...rest];
    else { const a = els.slice(); const idx = a.map((e, i) => ids.has(e.id) ? i : -1).filter(i => i >= 0); if (how === 'up') idx.reverse(); for (const i of idx) { const j = i + (how === 'up' ? 1 : -1); if (j < 0 || j >= a.length || ids.has(a[j].id)) continue; [a[i], a[j]] = [a[j], a[i]]; } page().els = a; }
    changed();
  }
  function align(how) {
    const els = selEls().filter(e => !e.lock); if (!els.length) return; check();
    const bb = els.length > 1 ? bounds(els) : { x: 0, y: 0, w: S().w, h: S().h };
    for (const e of els) {
      if (how === 'left') e.x = bb.x; if (how === 'center') e.x = Math.round(bb.x + (bb.w - e.w) / 2); if (how === 'right') e.x = bb.x + bb.w - e.w;
      if (how === 'top') e.y = bb.y; if (how === 'middle') e.y = Math.round(bb.y + (bb.h - e.h) / 2); if (how === 'bottom') e.y = bb.y + bb.h - e.h;
    }
    if (how === 'hspace' || how === 'vspace') {
      const X = how === 'hspace', a = els.slice().sort((p, q) => X ? p.x - q.x : p.y - q.y); if (a.length < 3) return toastF('Pick 3 or more things to space them out');
      const total = a.reduce((s, e) => s + (X ? e.w : e.h), 0), span = X ? bb.w : bb.h, gap = (span - total) / (a.length - 1); let at = X ? bb.x : bb.y;
      for (const e of a) { if (X) e.x = Math.round(at); else e.y = Math.round(at); at += (X ? e.w : e.h) + gap; }
    }
    changed();
  }

  // ---------- Pages ----------
  let thumbT = null;
  const thumbSoon = () => { clearTimeout(thumbT); thumbT = setTimeout(() => drawThumb(page()), 400); };
  function drawThumb(p) {
    const box = $('fPages').querySelector(`.pg[data-id="${p.id}"] .pgT`); if (!box) return;
    const tw = box.clientWidth || 150, sc = tw / S().w;
    box.style.height = Math.round(S().h * sc) + 'px';
    box.innerHTML = `<div class="pgIn" style="width:${S().w}px;height:${S().h}px;transform:scale(${sc});background:${bgCss(p.bg).replace(/"/g, "'")}"></div>`;
    const inner = box.firstChild;
    for (const e of p.els) { const n = document.createElement('div'); build(e, n, 'thumb'); n.classList.remove('isSel'); inner.append(n); }
  }
  function drawPages() {
    const P = $('fPages');
    P.innerHTML = `<div class="pgHead"><b>Pages</b><button class="fBtn sm" id="pgAdd" title="Add a page">＋ Page</button></div>` + doc.pages.map((p, i) => `<div class="pg${p.id === doc.cur ? ' on' : ''}" data-id="${p.id}"><span class="pgN">${i + 1}</span><button class="pgT" type="button" aria-label="Open ${esc(p.title)}"></button><div class="pgName"><span>${esc(p.title)}</span><button class="pgMore" type="button" aria-label="Page options">⋯</button></div></div>`).join('');
    doc.pages.forEach(drawThumb);
    $('pgAdd').onclick = () => addPage();
    P.querySelectorAll('.pg').forEach(n => {
      n.querySelector('.pgT').onclick = () => goPage(n.dataset.id);
      n.querySelector('.pgName span').ondblclick = () => renamePage(n.dataset.id);
      n.querySelector('.pgMore').onclick = ev => pageMenu(ev.currentTarget, n.dataset.id);
    });
  }
  function goPage(id) { if (editing) stopEdit(); doc.cur = id; sel = new Set(); drawBoard(); drawPages(); drawFmt(); persist(); }
  function addPage(copyOf) {
    check(); const src = copyOf && doc.pages.find(p => p.id === copyOf);
    const p = src ? Object.assign(clone(src), { id: uid(), title: src.title + ' copy' }) : newPage(null, clone(page().bg));
    if (src) p.els.forEach(e => { e.id = uid(); if (e.kind === 'widget') e.d.id = uid(); });
    const i = doc.pages.indexOf(src || page()); doc.pages.splice(i + 1, 0, p); goPage(p.id);
  }
  function renamePage(id) { const p = doc.pages.find(p => p.id === id); const t = prompt('Page name', p.title); if (t && t.trim()) { check(); p.title = t.trim().slice(0, 30); drawPages(); persist(); } }
  function pageMenu(anchor, id) {
    const i = doc.pages.findIndex(p => p.id === id);
    menu(anchor, [['✏️', 'Rename', () => renamePage(id)], ['📄', 'Duplicate', () => addPage(id)], ['⬆️', 'Move up', () => movePage(i, -1), i === 0], ['⬇️', 'Move down', () => movePage(i, 1), i === doc.pages.length - 1], ['🗑️', 'Delete page', () => { if (doc.pages.length < 2) return toastF('An app needs at least one page'); check(); doc.pages.splice(i, 1); for (const p of doc.pages) for (const e of p.els) if (e.link && e.link.to === id) delete e.link; goPage(doc.pages[Math.max(0, i - 1)].id); }]]);
  }
  function movePage(i, d) { check(); const a = doc.pages, j = i + d; [a[i], a[j]] = [a[j], a[i]]; drawPages(); persist(); }

  // ---------- Little menus and colour pickers ----------
  function closePop() { $('pop').hidden = true; $('pop').innerHTML = ''; document.querySelectorAll('.fBtn.open').forEach(b => b.classList.remove('open')); }
  function openPop(anchor, html, wide) {
    closePop(); const P = $('pop'); P.className = 'fPop' + (wide ? ' wide' : ''); P.innerHTML = html; P.hidden = false; anchor && anchor.classList && anchor.classList.add('open');
    const r = anchor.getBoundingClientRect(), pw = P.offsetWidth, ph = P.offsetHeight;
    P.style.left = clamp(r.left, 8, innerWidth - pw - 8) + 'px'; P.style.top = (r.bottom + 6 + ph > innerHeight - 8 ? Math.max(8, r.top - ph - 6) : r.bottom + 6) + 'px';
    return P;
  }
  function menu(anchor, items) {
    const P = openPop(anchor, items.map((it, i) => it === '-' ? '<hr>' : `<button class="mi" data-i="${i}"${it[3] ? ' disabled' : ''}${it[4] ? ' aria-pressed="true"' : ''}><span class="mie">${it[0]}</span>${it[1]}</button>`).join(''));
    P.querySelectorAll('.mi').forEach(b => b.onclick = () => { const it = items[+b.dataset.i]; closePop(); it[2](); });
  }
  // what: 'text' | 'fill' | 'stroke' | 'bg'; cb(value) with '#hex', 'none' or { g: [a, b], a: angle }
  function colorPop(anchor, cur, cb, { none = true, grads = false, label = '' } = {}) {
    const row = a => `<div class="swRow">${a.map(c => `<button class="sw${cur === c ? ' on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>`;
    const P = openPop(anchor, `${label ? `<p class="popH">${label}</p>` : ''}${none ? `<button class="mi noneB" data-c="none"><span class="mie">⃠</span>None (see-through)</button>` : ''}${row(GREYS)}${row(BRIGHT)}${row(DEEP)}${row(SOFT)}
      ${grads ? `<p class="popH">Gradients</p><div class="swRow g">${GRADS.map((g, i) => `<button class="sw" data-g="${i}" style="background:linear-gradient(135deg,${g[0]},${g[1]})" aria-label="Gradient"></button>`).join('')}</div>` : ''}
      <label class="custom"><span>🎨 Any colour</span><input type="color" value="${typeof cur === 'string' && /^#[0-9a-f]{6}$/i.test(cur) ? cur : '#8ea2ff'}"></label>`, true);
    P.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cb(b.dataset.c); closePop(); });
    P.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { cb({ g: GRADS[+b.dataset.g].slice(), a: 135 }); closePop(); });
    const inp = P.querySelector('input[type=color]'); let first = true; inp.oninput = () => { cb(inp.value, first); first = false; };
  }

  // ---------- Top row: add things ----------
  const I = {
    select: '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 2-2 6z" fill="currentColor"/></svg>',
    text: '<svg viewBox="0 0 24 24"><path d="M5 5h14M12 5v14M9 19h6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    shape: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15.5" cy="15.5" r="5.5" fill="currentColor" opacity=".8"/></svg>',
    pic: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="2" fill="currentColor"/><path d="m4 18 5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    widget: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="13" width="18" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    button: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="10" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    line: '<svg viewBox="0 0 24 24"><path d="M4 20 20 4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bg: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5-1-1.8-1-3 0-1 .8-2 2-2h2a4 4 0 0 0 4-4c0-4-4-7-9-7z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7.5" cy="11" r="1.4" fill="currentColor"/><circle cx="10" cy="7" r="1.4" fill="currentColor"/><circle cx="15" cy="7" r="1.4" fill="currentColor"/></svg>',
    size: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 9v6M17 9v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  function drawIns() {
    const B = $('fIns');
    B.innerHTML = `
      <button class="fBtn tl${tool === 'select' ? ' on' : ''}" data-t="select" title="Pick and move things">${I.select}<span>Pick</span></button>
      <button class="fBtn tl${tool === 'text' ? ' on' : ''}" data-t="text" title="Text box: then ${TAP.toLowerCase()} the page">${I.text}<span>Text box</span></button>
      <button class="fBtn tl dd${tool.startsWith('shape:') && !/line$/.test(tool) ? ' on' : ''}" id="iShape">${I.shape}<span>Shape</span></button>
      <button class="fBtn tl dd${/line$/.test(tool) ? ' on' : ''}" id="iLine">${I.line}<span>Line</span></button>
      <button class="fBtn tl dd" id="iPic">${I.pic}<span>Picture</span></button>
      <button class="fBtn tl dd" id="iWid">${I.widget}<span>Widgets</span></button>
      <button class="fBtn tl" id="iBtn">${I.button}<span>Button</span></button>
      <i class="sep"></i>
      <button class="fBtn tl dd" id="iBg">${I.bg}<span>Background</span></button>
      <button class="fBtn tl dd" id="iSize">${I.size}<span>${SIZES[S().k] ? SIZES[S().k].l : 'Size'}</span></button>
      <span class="insTip">${tool === 'text' ? `${TAP} or drag on the page to make a text box` : tool.startsWith('shape:') ? `Drag on the page to draw it (hold Shift for even sides)` : ''}</span>`;
    B.querySelectorAll('[data-t]').forEach(b => b.onclick = () => setTool(b.dataset.t));
    $('iShape').onclick = ev => { const P = openPop(ev.currentTarget, `<p class="popH">Draw a shape</p><div class="shGrid">${SHAPES.filter(s => !/line$/.test(s[0])).map(([k, l]) => `<button data-s="${k}" title="${l}">${shapeIcon(k)}<span>${l}</span></button>`).join('')}</div>`, true); P.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { closePop(); setTool('shape:' + b.dataset.s); }); };
    $('iLine').onclick = ev => menu(ev.currentTarget, [['╱', 'Line', () => setTool('shape:line')], ['➝', 'Arrow', () => setTool('shape:arrowline')]]);
    $('iPic').onclick = ev => pictureMenu(ev.currentTarget, 'new');
    $('iWid').onclick = ev => widgetMenu(ev.currentTarget);
    $('iBtn').onclick = () => { const e = add(mk('shape', { shape: 'pill', w: Math.round(220 * Math.max(.7, k())), h: Math.round(64 * Math.max(.7, k())), html: 'Tap me', fill: '#8ea2ff', color: '#0b0d12', bold: true, size: Math.round(22 * Math.max(.7, k())) })); setTimeout(() => linkMenu($('fFmt').querySelector('#fLink') || $('iBtn'), e), 60); };
    $('iBg').onclick = ev => bgMenu(ev.currentTarget);
    $('iSize').onclick = ev => menu(ev.currentTarget, Object.entries(SIZES).map(([kk, s]) => [s.e, `${s.l} <small>${s.w}×${s.h}</small>`, () => setSize(kk), false, S().k === kk]));
  }
  function shapeIcon(k) {
    if (k === 'rect') return '<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" fill="currentColor"/></svg>';
    if (k === 'round') return '<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="20" fill="currentColor"/></svg>';
    if (k === 'ellipse') return '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="currentColor"/></svg>';
    if (k === 'pill') return '<svg viewBox="0 0 100 100"><rect x="4" y="28" width="92" height="44" rx="22" fill="currentColor"/></svg>';
    return `<svg viewBox="0 0 100 100"><path d="${PATHS[k]}" fill="currentColor"/></svg>`;
  }
  function setTool(t) { tool = t; $('fWork').dataset.tool = t.split(':')[0]; drawIns(); }
  function setSize(key) {
    const s = SIZES[key], o = S(); if (!s || (o.w === s.w && o.h === s.h)) return; check();
    const fx = s.w / o.w, fy = s.h / o.h, f = Math.min(fx, fy);
    for (const p of doc.pages) for (const e of p.els) { const cx = (e.x + e.w / 2) * fx, cy = (e.y + e.h / 2) * fy; e.w = Math.round(e.w * f); e.h = Math.round(e.h * f); e.x = Math.round(cx - e.w / 2); e.y = Math.round(cy - e.h / 2); if (e.size) e.size = Math.max(8, Math.round(e.size * f)); }
    doc.size = { k: key, w: s.w, h: s.h }; fitMode = true; drawAll(); persist();
    toastF(`Page size: ${s.l}. Everything was moved to fit.`);
  }

  // Pictures: from the device, the camera, a search or a web address
  let picFor = null;
  function pictureMenu(anchor, mode) {
    picFor = mode === 'replace' ? selEls()[0] : mode === 'bg' ? 'bg' : null;
    const items = [['💻', 'Upload from this device', () => $('fFile').click()], ['📷', 'Take a photo', () => $('fCam').click()], ['🔎', 'Search for a picture', () => picSearch()], ['🔗', 'Paste a picture link', () => { const u = prompt('Paste a link to a picture (it starts with https://)'); if (u && /^https?:\/\//.test(u.trim())) gotPicture(u.trim()); }]];
    if (anchor) menu(anchor, items); else { const a = live.get(selEls()[0]?.id)?.node || $('fIns'); menu(a, items); }
  }
  function shrink(file, max = 1400) {
    return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', .85)); }; img.onerror = no; img.src = r.result; }; r.onerror = no; r.readAsDataURL(file); });
  }
  for (const id of ['fFile', 'fCam']) $(id).onchange = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; try { gotPicture(await shrink(f, picFor === 'bg' ? 1800 : 1200)); } catch { toastF("That picture couldn't be opened"); } };
  function gotPicture(src, credit) {
    if (picFor === 'bg') { check(); page().bg = { type: 'image', src, dim: page().bg.dim || 0 }; changed(); picFor = null; return; }
    if (picFor && picFor.kind === 'image' && byId(picFor.id)) { check(); picFor.src = src; changed(); picFor = null; return; }
    const img = new Image(); img.onload = () => { const m = Math.min(S().w, S().h) * .55, s = Math.min(1, m / Math.max(img.width, img.height)); add(mk('image', { src, w: Math.round(img.width * s) || 300, h: Math.round(img.height * s) || 200, credit })); };
    img.onerror = () => add(mk('image', { src, w: 320, h: 220, credit })); img.src = src; picFor = null;
  }
  async function find(q, n = 12) {
    q = String(q || '').trim().slice(0, 80); if (!q) return [];
    const tries = [];
    if (AI.url) tries.push(() => fetch(`${AI.url}/pics?q=${encodeURIComponent(q)}&n=${n}&device=${encodeURIComponent(AI.device)}`).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => d.pics || []));
    tries.push(() => fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=${n}&mature=false`).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => (d.results || []).map(p => ({ src: p.url, thumb: p.thumbnail, title: p.title || '', by: p.creator || '' }))));
    for (const t of tries) { try { const r = await t(); if (r.length) return r.slice(0, n); } catch {} }
    return [];
  }
  function picSearch() {
    const target = picFor;
    sheet(`<div class="shHead"><b>🔎 Find a picture</b><button class="fBtn icon shX" aria-label="Close">✕</button></div><form class="picQ"><input placeholder="Try: puppy, space, basketball" maxlength="80" enterkeyhint="search"><button class="fBtn primary">Search</button></form><div class="picRes"></div><p class="shSmall">Free pictures from Openverse. Say who took it if you share your app.</p>`);
    const box = $('sheet'); const inp = box.querySelector('input'); setTimeout(() => inp.focus(), 50);
    box.querySelector('form').onsubmit = async ev => {
      ev.preventDefault(); const res = box.querySelector('.picRes'); res.innerHTML = '<p class="shSmall">Looking…</p>';
      const pics = await find(inp.value); if (!pics.length) { res.innerHTML = '<p class="shSmall">No pictures found. Try another word.</p>'; return; }
      res.innerHTML = pics.map((p, i) => `<button data-i="${i}"><img alt="${esc(p.title)}" src="${esc(p.thumb || p.src)}" loading="lazy"></button>`).join('');
      res.querySelectorAll('button').forEach(b => b.onclick = () => { const p = pics[+b.dataset.i]; closeSheet(); picFor = target; gotPicture(p.src, p.by); });
    };
  }
  function sheet(html) { const w = $('sheet'); w.firstChild.innerHTML = html; w.hidden = false; w.querySelector('.shX') && (w.querySelector('.shX').onclick = closeSheet); return w.firstChild; }
  function closeSheet() { $('sheet').hidden = true; }
  $('sheet').onclick = ev => { if (ev.target === $('sheet')) closeSheet(); };

  // Widgets: the builder's live boxes, now placed anywhere
  function widgetMenu(anchor) {
    const P = openPop(anchor, widgetGroups().map(([g, list]) => `<p class="popH">${g}</p><div class="wGrid">${list.map(t => `<button data-w="${t}" title="${esc(wDesc(t))}"><b>${wEmoji(t)}</b><span>${esc(wName(t))}</span></button>`).join('')}</div>`).join(''), true);
    P.classList.add('tall');
    P.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { closePop(); addWidget(b.dataset.w); });
  }
  function addWidget(t) {
    const cols = t === 'askai' ? 4 : (W.sizes && W.sizes[t]) || (G.info[t] && G.info[t].mini ? 2 : BIG.has(t) ? 4 : 2), u = Math.max(.75, k() * 1.1);
    const w = Math.round((cols >= 4 ? 360 : cols >= 2 ? 200 : 120) * u), h = Math.round((BIG.has(t) ? 420 : cols >= 4 ? 240 : 190) * u);
    const d = Object.assign(wDefaults(t), { id: uid(), type: t });
    add(mk('widget', { wt: t, w, h, d, look: pageDark(page()) ? 'pulse' : 'bright' }));
  }
  function widgetSettings(e) {
    const f = wFields(e.wt), d = e.d;
    const field = ([kk, l, kind, opts]) => {
      const v = d[kk];
      if (kind === 'seg') return `<label class="sF"><span>${l}</span><div class="seg" data-k="${kk}">${opts.map(([o, ol]) => `<button type="button" data-v="${esc(o)}" aria-pressed="${(v || '') === o}">${ol}</button>`).join('')}</div></label>`;
      if (kind === 'pick') return `<label class="sF"><span>${l}</span><select data-k="${kk}">${opts.map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(([ov, ol]) => `<option value="${esc(ov)}"${ov === v ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
      if (kind === 'list') return `<label class="sF"><span>${l} <small>one per line</small></span><textarea data-k="${kk}" data-list="1" rows="4">${esc((v || []).join('\n'))}</textarea></label>`;
      if (kind === 'long') return `<label class="sF"><span>${l}</span><textarea data-k="${kk}" rows="3">${esc(v)}</textarea></label>`;
      if (kind === 'pics' || kind === 'photo' || kind === 'sketch' || kind === 'click') return '';
      return `<label class="sF"><span>${l}</span><input data-k="${kk}" ${kind === 'num' ? 'inputmode="decimal" data-num="1"' : ''} ${kk === 'date' ? 'type="date"' : ''} value="${esc(v ?? '')}" maxlength="120"></label>`;
    };
    const box = sheet(`<div class="shHead"><b>${wEmoji(e.wt)} ${esc(wName(e.wt))}</b><button class="fBtn icon shX" aria-label="Close">✕</button></div>
      ${f.map(field).join('') || '<p class="shSmall">This widget has nothing to set. Change its look below.</p>'}
      <label class="sF"><span>Look</span><div class="seg" data-look="1">${[['pulse', 'Dark'], ['serious', 'Light'], ['bright', 'Bright'], ['glass', 'Glass']].map(([o, l]) => `<button type="button" data-v="${o}" aria-pressed="${(e.look || 'pulse') === o}">${l}</button>`).join('')}</div></label>
      <div class="sF"><span>Main colour</span><div class="swRow">${['', '#3ddc97', '#5ac8fa', '#a99bff', '#ff8a5b', '#c6f432', '#f2c94c', '#ff5d8f', '#ffffff'].map(c => `<button class="sw${(e.accent || '') === c ? ' on' : ''}" data-acc="${c}" style="background:${c || 'conic-gradient(#3ddc97,#5ac8fa,#a99bff,#ff5d8f,#3ddc97)'}" aria-label="${c || 'Normal'}"></button>`).join('')}</div></div>
      <button class="fBtn primary wide shX">Done</button>`);
    box.querySelectorAll('.shX').forEach(b => b.onclick = closeSheet);
    let did = false; const ck = () => { if (!did) { check(); did = true; } };
    box.querySelectorAll('input[data-k],textarea[data-k],select[data-k]').forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { ck(); const kk = inp.dataset.k; d[kk] = inp.dataset.list ? inp.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 20) : inp.dataset.num ? +inp.value.replace(/[^\d.-]/g, '') || 0 : inp.value; changed({ keepFmt: true }); }));
    box.querySelectorAll('.seg[data-k] button').forEach(b => b.onclick = () => { ck(); d[b.parentNode.dataset.k] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); changed({ keepFmt: true }); });
    box.querySelectorAll('[data-look] button').forEach(b => b.onclick = () => { ck(); e.look = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); changed({ keepFmt: true }); });
    box.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { ck(); e.accent = b.dataset.acc; box.querySelectorAll('[data-acc]').forEach(x => x.classList.toggle('on', x === b)); changed({ keepFmt: true }); });
  }

  // Background: colour, gradient or picture, for this page or all pages
  function bgMenu(anchor) {
    const b = page().bg || {};
    const P = openPop(anchor, `<p class="popH">Page background</p>
      <div class="swRow">${GREYS.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div><div class="swRow">${DEEP.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div><div class="swRow">${BRIGHT.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div><div class="swRow">${SOFT.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
      <p class="popH">Gradients</p><div class="swRow g">${GRADS.map((g, i) => `<button class="sw" data-g="${i}" style="background:linear-gradient(160deg,${g[0]},${g[1]})"></button>`).join('')}</div>
      <label class="custom"><span>🎨 Any colour</span><input type="color" value="${/^#[0-9a-f]{6}$/i.test(b.c || '') ? b.c : '#0e1014'}"></label>
      <button class="mi" data-pic="1"><span class="mie">🖼️</span>Use a picture…</button>
      ${b.type === 'image' ? `<label class="rangeL"><span>Darken the picture</span><input type="range" min="0" max="0.8" step="0.05" value="${b.dim || 0}" data-dim="1"></label>` : ''}
      ${b.type === 'grad' ? `<label class="rangeL"><span>Gradient direction</span><input type="range" min="0" max="360" step="15" value="${b.a ?? 160}" data-ang="1"></label>` : ''}
      <hr><button class="mi" data-all="1"><span class="mie">📑</span>Use this background on every page</button>`, true);
    const setBg = v => { check(); page().bg = v; changed(); };
    P.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { setBg({ type: 'color', c: x.dataset.c }); bgMenu(anchor); });
    P.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { const g = GRADS[+x.dataset.g]; setBg({ type: 'grad', c1: g[0], c2: g[1], a: 160 }); bgMenu(anchor); });
    const ci = P.querySelector('input[type=color]'); let first = true; ci.oninput = () => { if (first) check(); first = false; page().bg = { type: 'color', c: ci.value }; changed(); };
    P.querySelector('[data-pic]').onclick = () => { closePop(); pictureMenu(anchor, 'bg'); };
    const dim = P.querySelector('[data-dim]'); if (dim) { dim.onpointerdown = () => check(); dim.oninput = () => { page().bg.dim = +dim.value; changed({ keepFmt: true }); }; }
    const ang = P.querySelector('[data-ang]'); if (ang) { ang.onpointerdown = () => check(); ang.oninput = () => { page().bg.a = +ang.value; changed({ keepFmt: true }); }; }
    P.querySelector('[data-all]').onclick = () => { check(); for (const p of doc.pages) p.bg = clone(page().bg); changed(); drawPages(); closePop(); toastF('Every page has this background now'); };
  }

  // When tapped: go to a page, the next page, back, or a website
  function linkMenu(anchor, e) {
    e = e || selEls()[0]; if (!e) return;
    const l = e.link || {}, others = doc.pages.filter(p => p.id !== doc.cur);
    const P = openPop(anchor, `<p class="popH">When someone taps this</p>
      <button class="mi" data-l=""${!e.link ? ' aria-pressed="true"' : ''}><span class="mie">✋</span>Nothing</button>
      ${others.map(p => `<button class="mi" data-l="page" data-to="${p.id}"${l.to === p.id ? ' aria-pressed="true"' : ''}><span class="mie">📄</span>Go to “${esc(p.title)}”</button>`).join('')}
      <button class="mi" data-l="new"><span class="mie">＋</span>Go to a new page</button>
      <button class="mi" data-l="next"${l.do === 'next' ? ' aria-pressed="true"' : ''}><span class="mie">➡️</span>Next page</button>
      <button class="mi" data-l="back"${l.do === 'back' ? ' aria-pressed="true"' : ''}><span class="mie">↩️</span>Go back</button>
      <button class="mi" data-l="url"${l.do === 'url' ? ' aria-pressed="true"' : ''}><span class="mie">🌐</span>Open a website${l.url ? ` <small>${esc(l.url.replace(/^https?:\/\//, '').slice(0, 24))}</small>` : ''}</button>`, true);
    P.querySelectorAll('[data-l]').forEach(b => b.onclick = () => {
      const v = b.dataset.l; closePop(); check();
      if (!v) delete e.link;
      else if (v === 'page') e.link = { do: 'page', to: b.dataset.to };
      else if (v === 'new') { const p = newPage(null, clone(page().bg)); const t = e.html ? e.html.replace(/<[^>]*>/g, '').trim().slice(0, 24) : ''; if (t && t !== 'Tap me') p.title = t; doc.pages.push(p); e.link = { do: 'page', to: p.id }; drawPages(); toastF(`Made “${p.title}”. ${TAP} it on the left to design it.`); }
      else if (v === 'url') { const u = prompt('Website address', l.url || 'https://'); if (!u || !/^https?:\/\/\S+\.\S+/.test(u.trim())) { toastF('That needs to start with https://'); return; } e.link = { do: 'url', url: u.trim() }; }
      else e.link = { do: v };
      changed();
    });
  }

  // ---------- Second row: change how picked things look ----------
  const ALIGN_I = { left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10', justify: 'M4 6h16M4 10h16M4 14h16M4 18h16' };
  const svgL = d => `<svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  function drawFmt() {
    const F = $('fFmt'), els = selEls(), e = els[0];
    if (!els.length) {
      F.innerHTML = `<span class="fmtLbl">Page</span><button class="fBtn dd" id="pBg"><i class="chip" style="background:${bgCss(page().bg).replace(/"/g, "'")}"></i>Background</button>
        <button class="fBtn" id="pAddT">${I.text}Add text</button><button class="fBtn" id="pAddW">${I.widget}Add a widget</button>
        <span class="fmtTip">${TAP} anything to change it. Double-${TAP.toLowerCase()} text to type. Drag on empty space to pick many.</span>`;
      $('pBg').onclick = ev => bgMenu(ev.currentTarget);
      $('pAddT').onclick = () => { const t = add(mk('text', { w: Math.round(Math.min(S().w * .7, 520 * k())), h: 60, html: 'Your words here', size: Math.round(40 * Math.max(.6, k())), bold: true })); startEdit(t.id); document.execCommand('selectAll'); };
      $('pAddW').onclick = ev => widgetMenu(ev.currentTarget);
      return;
    }
    const tEls = els.filter(hasText), T0 = tEls[0], allLock = els.every(x => x.lock);
    const st = cmd => { try { return editing && document.queryCommandState(cmd); } catch { return false; } };
    let h = '';
    if (T0) {
      h += `<select id="fFont" class="fSel" title="Font" style="font-family:'${T0.font}'">${FONTS.map(f => `<option value="${f}"${T0.font === f ? ' selected' : ''} style="font-family:'${f}'">${f}</option>`).join('')}</select>
        <span class="num"><button class="fBtn icon sm" data-sz="-" aria-label="Smaller">−</button><input id="fSize" value="${T0.size}" inputmode="numeric" aria-label="Font size"><button class="fBtn icon sm" data-sz="+" aria-label="Bigger">+</button></span>
        <i class="sep"></i>
        <button class="fBtn icon b${(editing ? st('bold') : T0.bold) ? ' on' : ''}" data-ic="bold" title="Bold (Ctrl+B)"><b>B</b></button>
        <button class="fBtn icon b${(editing ? st('italic') : T0.italic) ? ' on' : ''}" data-ic="italic" title="Italic (Ctrl+I)"><i style="font-family:Georgia">I</i></button>
        <button class="fBtn icon b${(editing ? st('underline') : T0.under) ? ' on' : ''}" data-ic="underline" title="Underline (Ctrl+U)"><u>U</u></button>
        <button class="fBtn icon b${(editing ? st('strikeThrough') : T0.strike) ? ' on' : ''}" data-ic="strikeThrough" title="Cross out"><s>S</s></button>
        <button class="fBtn icon dd" id="fColor" title="Text colour"><span class="aCol">A<i style="background:${T0.color}"></i></span></button>
        <button class="fBtn icon dd" id="fHi" title="Highlight"><span class="aCol">🖍<i style="background:#ffd23f"></i></span></button>
        <i class="sep"></i>
        <button class="fBtn icon dd" id="fAlign" title="Line up the words">${svgL(ALIGN_I[T0.align || 'left'])}</button>
        <button class="fBtn icon dd" id="fSpace" title="Line and letter spacing"><svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10M5 4v16M3 6l2-2 2 2M3 18l2 2 2-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="fBtn icon" data-ic="insertUnorderedList" title="Bullets">${svgL('M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01')}</button>
        <button class="fBtn icon" data-ic="insertOrderedList" title="Numbered list"><svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><text x="2" y="9" font-size="7" fill="currentColor" font-weight="700">1</text><text x="2" y="15" font-size="7" fill="currentColor" font-weight="700">2</text><text x="2" y="21" font-size="7" fill="currentColor" font-weight="700">3</text></svg></button>
        <button class="fBtn icon dd" id="fTxMore" title="More text effects">Aa</button>
        <i class="sep"></i>`;
    }
    const canFill = els.some(x => x.kind === 'text' || (x.kind === 'shape' && !/line$/.test(x.shape)));
    const canStroke = els.some(x => x.kind !== 'widget');
    if (canFill) { const f = els.find(x => x.fill)?.fill; h += `<button class="fBtn dd" id="fFill" title="Fill colour"><i class="chip${!f || f === 'none' ? ' none' : ''}" style="background:${fillCss(f)}"></i>Fill</button>`; }
    if (canStroke) { const s = els.find(x => x.kind !== 'widget'); h += `<button class="fBtn dd" id="fStroke" title="Border or line"><i class="chip ring${!s.stroke || s.stroke === 'none' || !s.sw ? ' none' : ''}" style="--c:${s.stroke && s.stroke !== 'none' ? s.stroke : 'transparent'}"></i>${els.some(x => /line$/.test(x.shape || '')) ? 'Line' : 'Border'}</button>`; }
    if (e.kind === 'image' && els.length === 1) h += `<button class="fBtn dd" id="fRepl">${I.pic}Replace</button><button class="fBtn dd" id="fImg">✨ Picture look</button>`;
    if (e.kind === 'widget' && els.length === 1) h += `<button class="fBtn primary" id="fWset">⚙️ Widget settings</button>`;
    h += `<button class="fBtn dd" id="fLook" title="Corners, shadow, see-through, turn"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>Effects</button>
      <i class="sep"></i>
      <button class="fBtn dd" id="fArr" title="Arrange">${svgL('M4 8h10v10H4zM10 4h10v10')} Arrange</button>
      ${els.length === 1 ? `<button class="fBtn dd${e.link ? ' on' : ''}" id="fLink" title="What happens when it is tapped">🔗 ${e.link ? linkLabel(e.link) : 'Tap to…'}</button>` : ''}
      <button class="fBtn icon" id="fDup" title="Copy it (Ctrl+D)">${svgL('M8 8h12v12H8zM4 16V4h12')}</button>
      <button class="fBtn icon${allLock ? ' on' : ''}" id="fLock" title="${allLock ? 'Unlock' : 'Lock so it can’t move'}">${allLock ? '🔒' : '🔓'}</button>
      <button class="fBtn icon danger" id="fDel" title="Delete">${svgL('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')}</button>`;
    F.innerHTML = h;
    // keep typing focus when pressing buttons
    F.querySelectorAll('button').forEach(b => b.addEventListener('mousedown', ev => { if (editing) ev.preventDefault(); }));
    if (T0) {
      $('fFont').onchange = ev => { const v = ev.target.value; if (hasPick()) { document.execCommand('styleWithCSS', false, true); document.execCommand('fontName', false, v); const x = byId(editing); x.html = live.get(editing).node.querySelector('.tx').innerHTML; persist(); } else setProp('font', v, { only: hasText, strip: 'font-family' }); };
      const setSz = v => { v = clamp(Math.round(v), 6, 400); if (hasPick()) { sizeInline(v); $('fSize').value = v; } else setProp('size', v, { only: hasText, strip: 'font-size' }); };
      $('fSize').onchange = ev => setSz(+ev.target.value || T0.size);
      $('fSize').onkeydown = ev => ev.stopPropagation();
      F.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { const cur = +$('fSize').value || T0.size, steps = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 120, 144, 180, 220, 280]; const v = b.dataset.sz === '+' ? steps.find(s => s > cur) || cur + 20 : [...steps].reverse().find(s => s < cur) || Math.max(6, cur - 2); setSz(v); });
      F.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => {
        const c = b.dataset.ic, map = { bold: 'bold', italic: 'italic', underline: 'under', strikeThrough: 'strike' };
        if (!editing && map[c]) { const on = !T0[map[c]]; setProp(map[c], on || undefined, { only: hasText, strip: c === 'bold' ? 'font-weight' : c === 'italic' ? 'font-style' : 'text-decoration' }); if (!on) inlineClear(c); return; }
        inline(c);
      });
      $('fColor').onclick = ev => colorPop(ev.currentTarget, T0.color, (v, first) => { if (v === 'none') return; if (hasPick()) inline('foreColor', v); else { if (first === false) { tEls.forEach(x => x.color = v); changed({ keepFmt: true }); } else setProp('color', v, { only: hasText, strip: 'color', keepFmt: first === true }); } }, { none: false, label: 'Text colour' });
      $('fHi').onclick = ev => colorPop(ev.currentTarget, '', v => inline('hiliteColor', v === 'none' ? 'transparent' : v), { label: 'Highlight the words' });
      $('fAlign').onclick = ev => { const P = openPop(ev.currentTarget, `<div class="segRow">${['left', 'center', 'right', 'justify'].map(a => `<button class="fBtn icon${T0.align === a ? ' on' : ''}" data-a="${a}" title="${a}">${svgL(ALIGN_I[a])}</button>`).join('')}</div><div class="segRow">${[['top', 'M4 4h16M12 8v12M8 12l4-4 4 4'], ['middle', 'M4 12h16M12 3v6M12 15v6'], ['bottom', 'M4 20h16M12 4v12M8 12l4 4 4-4']].map(([a, d]) => `<button class="fBtn icon${(T0.valign || 'top') === a ? ' on' : ''}" data-v="${a}" title="${a}">${svgL(d)}</button>`).join('')}</div>`); P.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { setProp('align', b.dataset.a, { only: hasText, strip: 'text-align' }); closePop(); }); P.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { setProp('valign', b.dataset.v, { only: hasText }); closePop(); }); };
      $('fSpace').onclick = ev => { const P = openPop(ev.currentTarget, `<p class="popH">Line spacing</p><div class="segRow">${[1, 1.15, 1.25, 1.5, 2, 2.5].map(v => `<button class="fBtn sm${(T0.lh || 1.25) === v ? ' on' : ''}" data-lh="${v}">${v}</button>`).join('')}</div><label class="rangeL"><span>Letter spacing</span><input type="range" min="-4" max="24" step="0.5" value="${T0.ls || 0}" data-ls="1"></label><label class="rangeL"><span>Space inside the box</span><input type="range" min="0" max="60" step="2" value="${T0.pad ?? 6}" data-pad="1"></label>`); P.querySelectorAll('[data-lh]').forEach(b => b.onclick = () => { setProp('lh', +b.dataset.lh, { only: hasText }); closePop(); }); for (const [a, key] of [['ls', 'ls'], ['pad', 'pad']]) { const r = P.querySelector(`[data-${a}]`); r.onpointerdown = () => check(); r.oninput = () => setProp(key, +r.value, { only: hasText, noUndo: true, keepFmt: true }); } };
      $('fTxMore').onclick = ev => menu(ev.currentTarget, [['🔠', 'ALL CAPITALS', () => setProp('caps', T0.caps ? undefined : true, { only: hasText }), false, !!T0.caps], ['🌑', 'Text shadow', () => setProp('tshadow', T0.tshadow ? undefined : true, { only: hasText }), false, !!T0.tshadow], '-', ['🧽', 'Clear word styles', () => setProp('html', undefined, { only: hasText, any: true }) || tEls.forEach(x => { x.html = x.html.replace(/<(?!\/?(div|br|p|ul|ol|li)\b)[^>]*>/gi, ''); changed(); })]]);
    }
    if ($('fFill')) $('fFill').onclick = ev => { const f = els.find(x => x.fill)?.fill; colorPop(ev.currentTarget, f, (v, first) => { if (first === false) { els.forEach(x => { if (x.kind !== 'image' && x.kind !== 'widget') x.fill = v; }); changed({ keepFmt: true }); } else setProp('fill', v, { only: x => x.kind !== 'image' && x.kind !== 'widget' && !/line$/.test(x.shape || '') }); }, { grads: true, label: 'Fill' }); };
    if ($('fStroke')) $('fStroke').onclick = ev => {
      const s = els.find(x => x.kind !== 'widget'), isLine = /line$/.test(s.shape || '');
      const P = openPop(ev.currentTarget, `<p class="popH">${isLine ? 'Line colour' : 'Border colour'}</p>${isLine ? '' : '<button class="mi" data-c="none"><span class="mie">⃠</span>No border</button>'}<div class="swRow">${GREYS.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div><div class="swRow">${BRIGHT.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div><label class="custom"><span>🎨 Any colour</span><input type="color" value="${/^#[0-9a-f]{6}$/i.test(s.stroke || '') ? s.stroke : '#ffffff'}"></label><p class="popH">Thickness</p><div class="segRow">${[1, 2, 4, 6, 8, 12, 16].map(v => `<button class="fBtn sm${(s.sw || 0) === v ? ' on' : ''}" data-sw="${v}">${v}</button>`).join('')}</div><p class="popH">Style</p><div class="segRow"><button class="fBtn sm${!s.dash ? ' on' : ''}" data-d="">━━</button><button class="fBtn sm${s.dash === 'dash' ? ' on' : ''}" data-d="dash">╍╍</button><button class="fBtn sm${s.dash === 'dot' ? ' on' : ''}" data-d="dot">····</button></div>`, true);
      const only = x => x.kind !== 'widget';
      P.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const v = b.dataset.c; check(); els.filter(only).forEach(x => { x.stroke = v; if (v !== 'none' && !x.sw) x.sw = 2; }); changed(); });
      const ci = P.querySelector('input[type=color]'); let first = true; ci.oninput = () => { if (first) check(); first = false; els.filter(only).forEach(x => { x.stroke = ci.value; if (!x.sw) x.sw = 2; }); changed({ keepFmt: true }); };
      P.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => { check(); els.filter(only).forEach(x => { x.sw = +b.dataset.sw; if (!x.stroke || x.stroke === 'none') x.stroke = pageDark(page()) ? '#ffffff' : '#111111'; if (/line$/.test(x.shape || '')) x.h = Math.max(x.h, x.sw * 6); }); changed(); P.querySelectorAll('[data-sw]').forEach(y => y.classList.toggle('on', y === b)); });
      P.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { setProp('dash', b.dataset.d || undefined, { only }); P.querySelectorAll('[data-d]').forEach(y => y.classList.toggle('on', y === b)); });
    };
    if ($('fRepl')) $('fRepl').onclick = ev => pictureMenu(ev.currentTarget, 'replace');
    if ($('fImg')) $('fImg').onclick = ev => { const P = openPop(ev.currentTarget, `<p class="popH">Filter</p><div class="segRow wrap">${Object.entries(FILTERS).map(([kk, l]) => `<button class="fBtn sm${(e.filter || '') === kk ? ' on' : ''}" data-f="${kk}">${l}</button>`).join('')}</div><p class="popH">Fit</p><div class="segRow"><button class="fBtn sm${e.fit !== 'contain' ? ' on' : ''}" data-fit="cover">Fill the box</button><button class="fBtn sm${e.fit === 'contain' ? ' on' : ''}" data-fit="contain">Show all of it</button></div>`); P.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { setProp('filter', b.dataset.f || undefined); P.querySelectorAll('[data-f]').forEach(y => y.classList.toggle('on', y === b)); }); P.querySelectorAll('[data-fit]').forEach(b => b.onclick = () => { setProp('fit', b.dataset.fit); closePop(); }); };
    if ($('fWset')) $('fWset').onclick = () => widgetSettings(e);
    $('fLook').onclick = ev => {
      const cr = els.some(x => x.kind !== 'shape' || ['rect', 'round'].includes(x.shape));
      const P = openPop(ev.currentTarget, `${cr ? `<label class="rangeL"><span>Round corners</span><input type="range" min="0" max="120" step="2" value="${e.rad || 0}" data-r="rad"></label>` : ''}
        <label class="rangeL"><span>See-through</span><input type="range" min="0.05" max="1" step="0.05" value="${e.op ?? 1}" data-r="op"></label>
        <p class="popH">Shadow</p><div class="segRow wrap">${Object.entries(SHADOWS).map(([kk, l]) => `<button class="fBtn sm${(e.shadow || '') === kk ? ' on' : ''}" data-sh="${kk}">${l}</button>`).join('')}</div>
        <p class="popH">Turn and flip</p><div class="segRow wrap"><button class="fBtn sm" data-rt="-90">↺ 90°</button><button class="fBtn sm" data-rt="90">↻ 90°</button><button class="fBtn sm" data-fl="flipX">⇋ Flip</button><button class="fBtn sm" data-fl="flipY">⥮ Flip</button><button class="fBtn sm" data-rt="0">Straight</button></div>`, true);
      P.querySelectorAll('[data-r]').forEach(r => { r.onpointerdown = () => check(); r.oninput = () => { const kk = r.dataset.r; setProp(kk, +r.value, { noUndo: true, keepFmt: true, only: kk === 'rad' ? x => x.kind !== 'shape' || ['round', 'rect'].includes(x.shape) : null }); if (kk === 'rad') els.forEach(x => { if (x.kind === 'shape' && x.shape === 'rect' && +r.value) x.shape = 'round'; }); }; });
      P.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { setProp('shadow', b.dataset.sh || undefined, { keepFmt: true }); P.querySelectorAll('[data-sh]').forEach(y => y.classList.toggle('on', y === b)); });
      P.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { check(); els.forEach(x => { x.rot = +b.dataset.rt === 0 ? 0 : ((x.rot || 0) + +b.dataset.rt + 360) % 360; }); changed({ keepFmt: true }); });
      P.querySelectorAll('[data-fl]').forEach(b => b.onclick = () => { check(); els.forEach(x => { x[b.dataset.fl] = !x[b.dataset.fl]; }); changed({ keepFmt: true }); });
    };
    $('fArr').onclick = ev => {
      const many = els.length > 1;
      const P = openPop(ev.currentTarget, `<p class="popH">Order</p><div class="segRow wrap"><button class="fBtn sm" data-o="front">⤒ To front</button><button class="fBtn sm" data-o="up">↑ Forward</button><button class="fBtn sm" data-o="down">↓ Backward</button><button class="fBtn sm" data-o="back">⤓ To back</button></div>
        <p class="popH">Line up ${many ? 'with each other' : 'on the page'}</p><div class="segRow">${[['left', 'M4 3v18M8 7h10v4H8zM8 14h6v4H8z'], ['center', 'M12 3v18M6 7h12v4H6zM8 14h8v4H8z'], ['right', 'M20 3v18M6 7h10v4H6zM10 14h6v4h-6z'], ['top', 'M3 4h18M7 8h4v10H7zM14 8h4v6h-4z'], ['middle', 'M3 12h18M7 6h4v12H7zM14 8h4v8h-4z'], ['bottom', 'M3 20h18M7 6h4v10H7zM14 10h4v6h-4z']].map(([a, d]) => `<button class="fBtn icon" data-al="${a}" title="${a}">${svgL(d)}</button>`).join('')}</div>
        ${many ? `<p class="popH">Even spaces</p><div class="segRow"><button class="fBtn sm" data-al="hspace">↔ Across</button><button class="fBtn sm" data-al="vspace">↕ Down</button></div>` : ''}
        ${els.length === 1 ? `<p class="popH">Exact place and size</p><div class="pos">${['x', 'y', 'w', 'h', 'rot'].map(kk => `<label><span>${{ x: 'Left', y: 'Top', w: 'Width', h: 'Height', rot: 'Turn °' }[kk]}</span><input data-p="${kk}" value="${Math.round(e[kk] || 0)}" inputmode="numeric"></label>`).join('')}</div>` : ''}`, true);
      P.querySelectorAll('[data-o]').forEach(b => b.onclick = () => order(b.dataset.o));
      P.querySelectorAll('[data-al]').forEach(b => b.onclick = () => align(b.dataset.al));
      P.querySelectorAll('[data-p]').forEach(inp => { inp.onkeydown = ev2 => ev2.stopPropagation(); inp.onchange = () => { const v = +inp.value; if (!Number.isFinite(v)) return; setProp(inp.dataset.p, inp.dataset.p === 'w' || inp.dataset.p === 'h' ? Math.max(8, v) : inp.dataset.p === 'rot' ? ((v % 360) + 360) % 360 : v, { keepFmt: true }); }; });
    };
    if ($('fLink')) $('fLink').onclick = ev => linkMenu(ev.currentTarget);
    $('fDup').onclick = dupSel;
    $('fLock').onclick = () => setProp('lock', allLock ? undefined : true, { any: true });
    $('fDel').onclick = removeSel;
  }
  function inlineClear(c) { /* turning off bold etc. for a whole box also removes it from words inside */ const tag = { bold: /<\/?(b|strong)>/gi, italic: /<\/?(i|em)>/gi, underline: /<\/?u>/gi, strikeThrough: /<\/?(s|strike)>/gi }[c]; if (!tag) return; for (const e of selEls().filter(hasText)) e.html = e.html.replace(tag, ''); changed(); }
  const linkLabel = l => l.do === 'page' ? '“' + ((doc.pages.find(p => p.id === l.to) || {}).title || 'a page') + '”' : l.do === 'url' ? 'Website' : l.do === 'next' ? 'Next page' : l.do === 'back' ? 'Go back' : 'Tap to…';

  // ---------- Keys ----------
  document.addEventListener('keydown', ev => {
    if ($('ed').hidden || !$('play').hidden) { if (!$('play').hidden) playKey(ev); return; }
    const tag = (ev.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select' || editing) { if (editing && (ev.ctrlKey || ev.metaKey) && ['b', 'i', 'u'].includes(ev.key.toLowerCase())) setTimeout(() => { const e = byId(editing); if (e) { e.html = live.get(editing).node.querySelector('.tx').innerHTML; persist(); drawFmt(); } }); return; }
    const m = ev.ctrlKey || ev.metaKey, kk = ev.key.toLowerCase();
    if (m && kk === 'z') { ev.preventDefault(); ev.shiftKey ? doRedo() : doUndo(); }
    else if (m && kk === 'y') { ev.preventDefault(); doRedo(); }
    else if (m && kk === 'c') copySel();
    else if (m && kk === 'x') copySel(true);
    else if (m && kk === 'v') { if (clip.length) { ev.preventDefault(); paste(); } }
    else if (m && kk === 'd') { ev.preventDefault(); dupSel(); }
    else if (m && kk === 'a') { ev.preventDefault(); sel = new Set(page().els.map(e => e.id)); drawBoard(); drawFmt(); }
    else if (kk === 'delete' || kk === 'backspace') { if (sel.size) { ev.preventDefault(); removeSel(); } }
    else if (kk === 'escape') { sel = new Set(); setTool('select'); closePop(); drawBoard(); drawFmt(); }
    else if (kk === 'enter' && sel.size === 1 && hasText(selEls()[0])) { ev.preventDefault(); startEdit(selEls()[0].id); }
    else if (kk.startsWith('arrow') && sel.size) { ev.preventDefault(); const d = ev.shiftKey ? 10 : 1; if (!nudgeT) check(); clearTimeout(nudgeT); nudgeT = setTimeout(() => nudgeT = null, 600); for (const e of selEls()) if (!e.lock) { if (kk === 'arrowleft') e.x -= d; if (kk === 'arrowright') e.x += d; if (kk === 'arrowup') e.y -= d; if (kk === 'arrowdown') e.y += d; } changed({ keepFmt: true }); }
    else if (!m && kk === 't') setTool('text');
    else if (!m && kk === 'v') setTool('select');
  });
  let nudgeT = null;
  // paste a picture from the clipboard, or drop picture files on the page
  document.addEventListener('paste', async ev => {
    if ($('ed').hidden || editing) return; const f = [...(ev.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (!f) return;
    ev.preventDefault(); picFor = null; gotPicture(await shrink(f));
  });
  $('fWork').addEventListener('dragover', ev => ev.preventDefault());
  $('fWork').addEventListener('drop', async ev => { ev.preventDefault(); const f = [...ev.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) { picFor = null; gotPicture(await shrink(f)); } });

  // ---------- Try the app ----------
  let playCur = null, playHist = [], playLive = [];
  function play() {
    if (editing) stopEdit(); closePop(); $('play').hidden = false; playHist = []; showPlay(doc.cur);
    if (document.documentElement.requestFullscreen && coarse) document.documentElement.requestFullscreen().catch(() => {});
  }
  function showPlay(id, dir = 0) {
    for (const l of playLive) try { l.destroy && l.destroy(); } catch {} playLive = [];
    const p = doc.pages.find(p => p.id === id) || doc.pages[0]; playCur = p.id;
    const st = $('playStage'); st.innerHTML = ''; const board = document.createElement('div'); board.className = 'playBoard' + (dir ? ' in' + (dir > 0 ? 'R' : 'L') : '');
    board.style.width = S().w + 'px'; board.style.height = S().h + 'px'; board.style.background = bgCss(p.bg);
    for (const e of p.els) {
      const n = document.createElement('div'), l = {}; build(e, n, 'play', l); if (l.inst) playLive.push(l.inst);
      if (e.link) n.addEventListener('click', () => follow(e.link));
      board.append(n);
    }
    st.append(board); fitPlay();
    $('playDots').innerHTML = doc.pages.map(q => `<i class="${q.id === p.id ? 'on' : ''}" title="${esc(q.title)}"></i>`).join('');
  }
  function fitPlay() {
    const b = $('playStage').firstChild; if (!b) return; const st = $('playStage');
    const sc = S().k === 'long' ? st.clientWidth / S().w : Math.min(st.clientWidth / S().w, st.clientHeight / S().h);
    b.style.transform = `scale(${sc})`; b.style.marginLeft = Math.max(0, (st.clientWidth - S().w * sc) / 2) + 'px'; b.style.marginTop = S().k === 'long' ? '0' : Math.max(0, (st.clientHeight - S().h * sc) / 2) + 'px';
    st.style.setProperty('--ph', S().h * sc + 'px');
  }
  function follow(l) {
    const i = doc.pages.findIndex(p => p.id === playCur);
    if (l.do === 'url') { window.open(l.url, '_blank', 'noopener'); return; }
    if (l.do === 'back') { const b = playHist.pop(); if (b) showPlay(b, -1); return; }
    const to = l.do === 'next' ? doc.pages[(i + 1) % doc.pages.length].id : l.to;
    if (to && doc.pages.some(p => p.id === to)) { playHist.push(playCur); showPlay(to, 1); }
  }
  function playKey(ev) { const i = doc.pages.findIndex(p => p.id === playCur), k = ev.key, fwd = ['ArrowRight', 'PageDown', ' '].includes(k), back = ['ArrowLeft', 'PageUp'].includes(k); if (k === 'Escape') exitPlay(); if ((fwd || back) && ev.preventDefault) ev.preventDefault(); if (fwd && i < doc.pages.length - 1) showPlay(doc.pages[i + 1].id, 1); if (back && i > 0) showPlay(doc.pages[i - 1].id, -1); }
  // Present: the same as Try my app, but full screen from the first page, like a slideshow
  function present() { play(); showPlay(doc.pages[0].id); const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {}); }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !$('play').hidden && presentOn) exitPlay(); presentOn = !!document.fullscreenElement; });
  let presentOn = false;
  function exitPlay() { for (const l of playLive) try { l.destroy && l.destroy(); } catch {} playLive = []; $('play').hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  $('playExit').onclick = exitPlay;
  (() => { let sx = null; $('playStage').addEventListener('touchstart', ev => { sx = ev.touches[0].clientX; }, { passive: true }); $('playStage').addEventListener('touchend', ev => { if (sx == null) return; const dx = ev.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) playKey({ key: dx < 0 ? 'ArrowRight' : 'ArrowLeft' }); }); })();

  // ---------- Ready-made starts ----------
  function T(props) { return mk('text', props); }
  const STARTS = [
    { id: 'blank', e: '⬜', name: 'Blank', d: 'An empty dark page', make(sz) { newDoc(sz, 'My app'); } },
    { id: 'light', e: '📄', name: 'Blank light', d: 'An empty white page', make(sz) { newDoc(sz, 'My app'); page().bg = { type: 'color', c: '#ffffff' }; } },
    { id: 'day', e: '🌤️', name: 'My day', d: 'Big date, live widgets, a to-do list', make(sz) {
      newDoc(sz, 'My day'); const p = page(), w = S().w, h = S().h, u = Math.max(.6, k()), m = Math.round(40 * u), nar = w < 600;
      p.bg = { type: 'grad', c1: '#0b0d12', c2: '#1b2a4a', a: 160 };
      p.els.push(T({ x: m, y: m, w: w - m * 2, h: 40 * u, html: new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase(), size: Math.round(16 * u + 4), color: '#8ea2ff', bold: true, ls: 2 }));
      p.els.push(T({ x: m, y: m + 40 * u, w: w - m * 2, h: 90 * u, html: 'Good morning ☀️', font: 'Inter Tight', size: Math.round(64 * u), bold: true, color: '#ffffff' }));
      const top = m + 150 * u, n = nar ? 2 : 4, gap = Math.round(18 * u), cw = (w - m * 2 - gap * (n - 1)) / n, ch = nar ? 180 : 250 * u;
      const ww = (t, i, d) => { if (!WTYPES[t]) return; const r = Math.floor(i / n), c = i % n; p.els.push(mk('widget', { wt: t, x: Math.round(m + c * (cw + gap)), y: Math.round(top + r * (ch + gap)), w: Math.round(cw), h: Math.round(ch), look: 'pulse', d: Object.assign(wDefaults(t), { id: uid(), type: t }, d || {}) })); };
      ['wxnow', 'goals', 'countdown', 'daylight'].slice(0, nar ? 2 : 4).forEach((t, i) => ww(t, i));
      const y2 = top + ch + gap, lw = nar ? w - m * 2 : cw * 2 + gap;
      p.els.push(mk('shape', { shape: 'round', x: m, y: y2, w: Math.round(lw), h: Math.round(nar ? 200 : 210 * u), fill: 'rgba(255,255,255,.06)', stroke: 'rgba(255,255,255,.12)', sw: 1, rad: 22, html: '<b>Today</b><div>☐ Finish my book report</div><div>☐ Basketball at 4</div><div>☐ Call Grandma</div>', align: 'left', valign: 'top', color: '#e8ebf2', size: Math.round(22 * u), lh: 1.6, pad: 22 }));
      if (!nar) {
        p.els.push(T({ x: Math.round(m + (cw + gap) * 2), y: y2 + 10, w: Math.round(cw * 2 + gap), h: 110 * u, html: '“Small steps every day.”', font: 'Playfair Display', italic: true, size: Math.round(40 * u), color: '#cfd6ff', lh: 1.2 }));
        p.els.push(mk('shape', { shape: 'pill', x: Math.round(m + (cw + gap) * 2), y: Math.round(y2 + 140 * u), w: Math.round(cw), h: Math.round(64 * u), fill: { g: ['#a99bff', '#5ac8fa'], a: 135 }, html: 'See my week →', color: '#0b0d12', bold: true, size: Math.round(22 * u) }));
      } else p.els.push(mk('shape', { shape: 'pill', x: m, y: y2 + 220, w: w - m * 2, h: 56, fill: { g: ['#a99bff', '#5ac8fa'], a: 135 }, html: 'See my week →', color: '#0b0d12', bold: true, size: 20 }));
    } },
    { id: 'poster', e: '🎨', name: 'Club page', d: 'Big title, picture, buttons', make(sz) {
      newDoc(sz, 'Robot Club'); const p = page(), w = S().w, h = S().h, u = Math.max(.6, k()), m = Math.round(48 * u), nar = w < 600;
      p.bg = { type: 'color', c: '#fff4c2' };
      p.els.push(mk('shape', { shape: 'burst', x: w - (nar ? 150 : 260 * u) - m / 2, y: m / 2, w: nar ? 150 : 260 * u, h: nar ? 150 : 260 * u, fill: '#ff5d8f', html: 'NEW!', color: '#fff', bold: true, size: Math.round(36 * u), font: 'Bebas Neue', rot: 12 }));
      p.els.push(T({ x: m, y: m + (nar ? 140 : 40 * u), w: nar ? w - m * 2 : w * .6, h: 160 * u, html: 'ROBOT CLUB', font: 'Bebas Neue', size: Math.round(nar ? 84 : 150 * u), color: '#111111', lh: 1 }));
      p.els.push(T({ x: m, y: m + (nar ? 240 : 200 * u), w: nar ? w - m * 2 : w * .5, h: 80 * u, html: 'We build, we break, we build again. Every Tuesday after school in Room 12.', font: 'Nunito', size: Math.round(26 * u), color: '#333333', lh: 1.4 }));
      p.els.push(mk('shape', { shape: 'pill', x: m, y: nar ? h - 220 : h - m - 80 * u, w: 260 * u, h: 72 * u, fill: '#111111', html: 'Join us 🤖', color: '#ffd23f', bold: true, size: Math.round(26 * u), shadow: 'hard' }));
      p.els.push(mk('shape', { shape: 'pill', x: m + (nar ? 0 : 290 * u), y: nar ? h - 130 : h - m - 80 * u, w: 260 * u, h: 72 * u, fill: 'none', stroke: '#111111', sw: 3, html: 'What we make', color: '#111111', bold: true, size: Math.round(24 * u) }));
      p.els.push(mk('shape', { shape: 'ellipse', x: nar ? w * .1 : w * .6, y: nar ? h * .45 : h * .38, w: nar ? w * .8 : 380 * u, h: nar ? w * .8 : 380 * u, fill: { g: ['#4cc9f0', '#7b2cbf'], a: 135 }, html: '🤖', size: Math.round(nar ? 120 : 170 * u) }));
    } }
  ];

  // Bring in an app made in the main builder: each box becomes something you can move anywhere
  function importOld(app) {
    newDoc('phone', app.name || 'My app'); doc.pages = []; const map = {};
    const pal = { pulse: '#0b0d12', bright: '#fff7e8', glass: '#cfe8ff', goofy: '#fff4d6' }, bgc = pal[app.theme] || '#f6f7fb', dark = lum(bgc) < .5, ink = dark ? '#f1f3f8' : '#17213a';
    const look = ['pulse', 'bright', 'glass'].includes(app.theme) ? app.theme : 'serious';
    const bgOf = b => !b ? { type: 'color', c: bgc } : b.src ? { type: 'image', src: b.src, dim: b.dim || 0 } : b.g ? { type: 'grad', c1: b.g[0], c2: b.g[1], a: 160 } : { type: 'color', c: b.c || bgc };
    for (const s of app.screens || []) { const p = newPage(s.title, bgOf(s.bgd)); map[s.id] = p.id; doc.pages.push(p); }
    (app.screens || []).forEach((s, si) => {
      const p = doc.pages[si], col = 4, cw = (390 - 24 - 30) / col, gap = 10, y0 = 84; let r = 0, c = 0; const used = [], rowH = [], items = [];
      p.els.push(T({ x: 16, y: 26, w: 358, h: 44, html: esc(s.title), font: look === 'bright' ? 'Fredoka' : 'Inter Tight', size: 28, bold: true, color: ink }));
      const free = (rr, cc, w, h) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (cc + j >= col || (used[rr + i] || [])[cc + j]) return false; return true; };
      for (const x of s.sections || []) {
        if (x.type === 'empty' || x.type === 'space') continue;
        const w = Math.min(4, Math.max(x.w || 4, (W.minCols && W.minCols[x.type]) || (G.info[x.type] && G.info[x.type].minCols) || 1)), h = Math.min(3, x.ht || 1);
        while (!free(r, c, w, h)) { c++; if (c >= col) { c = 0; r++; } }
        for (let i = 0; i < h; i++) { used[r + i] = used[r + i] || []; for (let j = 0; j < w; j++) used[r + i][c + j] = true; }
        const words = [x.emoji, x.title || x.label || x.question, x.text].filter(Boolean), Wd = w * cw + (w - 1) * gap;
        let e, need = 90;
        if (WTYPES[x.type]) { e = mk('widget', { wt: x.type, look, d: Object.assign(clone(x), { id: uid() }) }); need = BIG.has(x.type) ? 420 : w >= 4 ? 220 : 170; }
        else if (x.type === 'image' && x.src) { e = mk('image', { src: x.src, rad: 18 }); need = 180; }
        else if (x.type === 'button') { e = mk('shape', { shape: 'pill', html: esc(x.label || 'Button'), fill: dark ? '#e8ebf2' : '#2f5bea', color: dark ? '#0b0d12' : '#fff', bold: true, size: 18, link: x.to === 'back' ? { do: 'back' } : x.to && map[x.to] ? { do: 'page', to: map[x.to] } : undefined }); need = 56; }
        else if (x.type === 'sticker') { e = T({ html: x.emoji || '⭐', size: 54, align: 'center', valign: 'middle' }); need = 80; }
        else if (words.length) { const sz = x.type === 'hero' ? 20 : 16, per = Math.max(8, Math.floor(Wd / (sz * .55))); need = 28 + words.reduce((a, t) => a + Math.ceil(String(t).length / per) * sz * 1.4, 0); e = mk('shape', { shape: 'round', rad: 18, fill: dark ? '#161a22' : '#ffffff', stroke: dark ? '#262c38' : '#e3e7ef', sw: 1, html: words.map((t, i) => i === (x.emoji ? 1 : 0) ? `<b>${esc(t)}</b>` : `<div>${esc(t)}</div>`).join(''), color: ink, size: sz, align: 'left', valign: 'top', pad: 14, lh: 1.35 }); }
        else e = mk('shape', { shape: 'round', rad: 18, fill: dark ? '#161a22' : '#ffffff', html: `<b>${esc(x.type)}</b>`, color: ink, size: 16 });
        for (let i = 0; i < h; i++) rowH[r + i] = Math.max(rowH[r + i] || 0, Math.ceil(need / h));
        if (x.tap && x.tap.do === 'page' && map[x.tap.to]) e.link = { do: 'page', to: map[x.tap.to] };
        items.push({ e, r, c, h, Wd });
      }
      const top = i => { let y = y0; for (let j = 0; j < i; j++) y += (rowH[j] || 0) + gap; return y; };
      for (const it of items) { Object.assign(it.e, { x: Math.round(12 + it.c * (cw + gap)), y: Math.round(top(it.r)), w: Math.round(it.Wd), h: Math.round(top(it.r + it.h) - top(it.r) - gap) }); p.els.push(it.e); }
      // things the student designed on top of the template (builder design.js: screen.free)
      const k = (390 - 24) / 360;
      const conv = d => {
        const P = d.p || { x: 0, y: 0, w: 100, h: 40 }, pos = { x: Math.round(12 + P.x * k), y: Math.round(y0 + P.y * k), w: Math.round(P.w * k), h: Math.round(P.h * k), rot: d.rot || 0, op: d.op ?? 1 };
        const fill = d.fill && d.fill !== 'none' ? (typeof d.fill === 'string' ? d.fill : { g: d.fill.g, a: d.fill.a ?? 135 }) : 'none';
        const words = { html: esc(d.text || '').replace(/\n/g, '<br>'), font: d.font || 'Inter', size: Math.round((d.size || 20) * k), color: d.color || ink, bold: d.b || undefined, italic: d.i || undefined, align: d.align || 'left', shadow: d.shadow || '' };
        if (d.k === 'text') return mk('text', Object.assign(pos, words, { fill, rad: d.rad || 0, stroke: d.line && d.line !== 'none' ? d.line : 'none', sw: d.line && d.line !== 'none' ? 2 : 0 }));
        if (d.k === 'shape' && d.shape === 'line') return mk('shape', Object.assign(pos, { shape: 'line', stroke: typeof d.fill === 'string' && d.fill !== 'none' ? d.fill : ink, sw: d.sw || 3, dash: d.dash ? 'dash' : undefined }));
        if (d.k === 'shape') return mk('shape', Object.assign(pos, words, { shape: d.shape || 'round', fill, rad: d.rad ?? 18, valign: 'middle', align: d.align || 'center', stroke: d.line && d.line !== 'none' ? d.line : 'none', sw: d.line && d.line !== 'none' ? 2 : 0 }));
        if (d.k === 'pic' && d.src) return mk('image', Object.assign(pos, { src: d.src, fit: d.fit || 'cover', rad: d.rad || 0, filter: d.filter || '', shadow: d.shadow || '' }));
        if (d.k === 'emoji') return mk('text', Object.assign(pos, { html: esc(d.emoji || '⭐'), size: Math.round(pos.h * .8), align: 'center', valign: 'middle', lh: 1 }));
        return null;
      };
      const extra = (s.free || []).map(d => [d, conv(d)]).filter(([, e]) => e);
      p.els.unshift(...extra.filter(([d]) => d.z === 'back').map(([, e]) => e));
      p.els.push(...extra.filter(([d]) => d.z !== 'back').map(([, e]) => e));
      for (const [d, e] of extra) if (d.tap && d.tap.do === 'page' && map[d.tap.to]) e.link = { do: 'page', to: map[d.tap.to] }; else if (d.tap && d.tap.do === 'link') e.link = { do: 'url', url: d.tap.url };
      const bottom = Math.max(...p.els.map(e => e.y + e.h)) + 24; if (bottom > doc.size.h) doc.size.h = Math.ceil(bottom / 10) * 10;
    });
    if (!doc.pages.length) doc.pages.push(newPage('Home'));
    doc.cur = doc.pages[0].id;
  }

  // ---------- Home ----------
  function showHome() {
    if (editing) stopEdit(); closePop(); $('ed').hidden = true; $('home').hidden = false; location.hash = '';
    let szPick = 'laptop';
    const draw = () => {
      $('fhNew').innerHTML = `<div class="fhSize"><span>Page size:</span>${Object.entries(SIZES).map(([kk, s]) => `<button class="fBtn sm${szPick === kk ? ' on' : ''}" data-sz="${kk}">${s.e} ${s.l}</button>`).join('')}</div>` + STARTS.map(s => `<button class="fhCard" data-s="${s.id}"><b>${s.e}</b><span>${s.name}</span><small>${s.d}</small></button>`).join('');
      $('fhNew').querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { szPick = b.dataset.sz; draw(); });
      $('fhNew').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { STARTS.find(s => s.id === b.dataset.s).make(szPick); open(); });
    };
    draw();
    const mine = Object.values(allDocs()).sort((a, b) => (b.at || 0) - (a.at || 0));
    $('fhMineWrap').hidden = !mine.length;
    $('fhMine').innerHTML = mine.map(d => `<div class="fhCard mine" data-id="${d.id}"><button class="fhOpen" data-id="${d.id}"><div class="fhThumb" style="background:${bgCss(d.pages[0] && d.pages[0].bg).replace(/"/g, "'")}"></div><span>${esc(d.name)}</span><small>${d.pages.length} page${d.pages.length > 1 ? 's' : ''} · ${(SIZES[d.size.k] || {}).l || ''}</small></button><button class="fhDel" data-del="${d.id}" aria-label="Delete">🗑️</button></div>`).join('');
    $('fhMine').querySelectorAll('.fhOpen').forEach(b => b.onclick = () => { doc = allDocs()[b.dataset.id]; open(); });
    $('fhMine').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('Delete this design? This can’t be undone.')) return; const a = allDocs(); delete a[b.dataset.del]; localStorage.setItem(KEY, JSON.stringify(a)); showHome(); });
    let old = {}; try { old = JSON.parse(localStorage.getItem(OLDKEY)) || {}; } catch {}
    const olds = Object.values(old).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 8);
    $('fhOldWrap').hidden = !olds.length;
    $('fhOld').innerHTML = olds.map(a => `<button class="fhCard" data-old="${a.id}"><b>${esc((a.screens && a.screens[0] && (a.screens[0].sections || []).find(x => x.emoji) || {}).emoji || '📱')}</b><span>${esc(a.name || 'My app')}</span><small>${(a.screens || []).length} page${(a.screens || []).length === 1 ? '' : 's'} · make it free-form</small></button>`).join('');
    $('fhOld').querySelectorAll('[data-old]').forEach(b => b.onclick = () => { importOld(old[b.dataset.old]); open(); toastF('Your app is in! Everything can move anywhere now.'); });
    // the App Builder's templates: built there, then brought in here with everything free to move
    let tpls = []; try { tpls = JSON.parse(localStorage.getItem('sb-tpl-list')) || []; } catch {}
    $('fhTpl').innerHTML = tpls.length ? tpls.map(t => `<a class="fhCard" href="../#tofree=${encodeURIComponent(t.id)}"><b>${esc(t.e || '📱')}</b><span>${esc(t.name)}</span><small>${esc(t.desc || '')}</small></a>`).join('')
      : '<a class="fhCard" href="../#tofree=pick"><b>🧩</b><span>Pick a template</span><small>Opens the App Builder’s templates</small></a>';
  }
  function open() {
    $('home').hidden = true; $('ed').hidden = false; sel = new Set(); editing = null; undo = []; redo = []; fitMode = true; tool = 'select'; drawBoard.pid = null;
    for (const l of live.values()) { try { l.inst && l.inst.destroy && l.inst.destroy(); } catch {} } live.clear(); $('fEls').innerHTML = '';
    location.hash = 'd=' + doc.id; drawAll(); persist(true);
    if (!localStorage.getItem('fd-tip')) { toastF(`Tip: ${TAP.toLowerCase()} Text box, then ${TAP.toLowerCase()} the page to type anywhere`); localStorage.setItem('fd-tip', '1'); }
  }

  // ---------- Wiring ----------
  $('fHome').onclick = showHome;
  $('fUndo').onclick = doUndo; $('fRedo').onclick = doRedo; $('fPlay').onclick = play; $('fPresent').onclick = present;
  $('fName').oninput = () => { doc.name = $('fName').value || 'My app'; persist(); };
  $('fName').onkeydown = ev => ev.stopPropagation();
  $('fZoom').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const z = b.dataset.z; if (z === 'fit') fitMode = true; else { fitMode = false; zoom = clamp(zoom * (z === '+' ? 1.2 : 1 / 1.2), .1, 4); } applyZoom(); };
  $('fWork').addEventListener('wheel', ev => { if (!(ev.ctrlKey || ev.metaKey)) return; ev.preventDefault(); fitMode = false; zoom = clamp(zoom * (ev.deltaY < 0 ? 1.1 : 1 / 1.1), .1, 4); applyZoom(); }, { passive: false });
  addEventListener('resize', () => { if (!$('ed').hidden) applyZoom(); if (!$('play').hidden) fitPlay(); });
  document.addEventListener('pointerdown', ev => { if (!$('pop').hidden && !ev.target.closest('#pop') && !ev.target.closest('.fBtn.open')) closePop(); }, true);
  addEventListener('beforeunload', () => { if (doc && !$('ed').hidden) persist(true); });

  const imp = /import=([\w]+)/.exec(location.hash); let oldApp = null;
  if (imp) { try { oldApp = (JSON.parse(localStorage.getItem(OLDKEY)) || {})[imp[1]]; } catch {} }
  const m = /(?:^#|&)d=([\w]+)/.exec(location.hash), saved = m && allDocs()[m[1]];
  if (oldApp) { importOld(oldApp); open(); toastF('Your app is in! Everything can move anywhere now.'); }
  else if (saved) { doc = saved; open(); } else showHome();
  window.FD = {
    get doc() { return doc; }, get sel() { return [...sel]; }, get editing() { return editing; }, get open() { return !$('ed').hidden; },
    openDoc: d => { doc = d; open(); }, newDesign: (sz, dark) => { STARTS.find(x => x.id === (dark === false ? 'light' : 'blank')).make(sz); open(); }, select: ids => { sel = new Set(ids); drawBoard(); drawFmt(); },
    page, byId, mk, check, uid, clone, newPage, goPage, find, toast: toastF, wDefaults, WTYPES, SIZES, FONTS, BIG, stopEdit: () => editing && stopEdit(),
    redraw() { drawBoard(); applyZoom(); drawPages(); drawIns(); drawFmt(); $('fName').value = doc.name; persist(); },
    changed: () => changed(), persist: () => persist(), shrink, undo: doUndo
  };
})();
