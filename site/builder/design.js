// ---------- Design: put your own things anywhere, right on top of your template ----------
// Words, shapes, pictures, emoji and lines float on top of the app's boxes (or behind them),
// and each page can have its own background. Drag to move, pull the corner to resize,
// twist with the round handle, double-tap words to type. The bar above the phone changes
// the font, size, colours, corners, shadow, see-through, front/behind and what a tap does.
//
// Saved on each page as screen.free = [item]; screen.bgd = page background.
// An item keeps its place for phone view in item.p and, once moved there, computer view in item.d.
// Places are in pixels on a 360-wide phone / 1280-wide computer page, so they scale with the screen.
// Loaded after builder.js, edit.js, sketch.js and views.js.
'use strict';
const Design = (() => {
  const REF = { phone: 360, desk: 1280 };
  const FONTS = ['Inter', 'Inter Tight', 'Fredoka', 'Poppins', 'Nunito', 'Space Grotesk', 'Bebas Neue', 'Oswald', 'Playfair Display', 'DM Serif Display', 'Lobster', 'Pacifico', 'Caveat', 'Permanent Marker', 'Press Start 2P', 'Roboto Mono'];
  const GREYS = ['#000000', '#1b1d22', '#434343', '#777777', '#b7b7b7', '#ffffff'];
  const BRIGHT = ['#e5383b', '#ff8a5b', '#ffd23f', '#c6f432', '#3ddc97', '#4cc9f0', '#2f5bea', '#8b5cf6', '#ff5d8f', '#8d5a3b'];
  const DEEP = ['#5c0f13', '#7a3412', '#7a5d00', '#355c00', '#0b5c3f', '#0b4a63', '#14286b', '#3b1a78', '#7a1240', '#0b0d12'];
  const SOFT = ['#ffd6d6', '#ffe2cf', '#fff4c2', '#eefcc7', '#d3f8e6', '#d4f2fd', '#d9e2ff', '#e8ddff', '#ffd9e6', '#f5efe6'];
  const GRADS = [['#ff5d8f', '#ffb86b'], ['#4cc9f0', '#7b2cbf'], ['#3ddc97', '#0077b6'], ['#0b0d12', '#1b2a4a'], ['#f72585', '#7209b7'], ['#ffd23f', '#ff5d8f'], ['#141e30', '#243b55'], ['#c6f432', '#3ddc97'], ['#e0c3fc', '#8ec5fc'], ['#000000', '#434343'], ['#ff8a5b', '#e5383b'], ['#a99bff', '#5ac8fa']];
  const EMOJI = ['⭐', '✨', '🔥', '❤️', '💜', '🎉', '🚀', '🌈', '☀️', '🌙', '⚡', '🏆', '🎯', '📚', '✏️', '🎧', '⚽', '🏀', '🍕', '☕', '🐶', '🐱', '🌸', '🌍', '😎', '🥳', '👋', '👀', '💡', '✅', '📌', '🗓️'];
  const star = (n, ri) => { let d = ''; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : 50, a = Math.PI * i / n - Math.PI / 2; d += (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); } return d + 'Z'; };
  const PATHS = {
    triangle: 'M50 2 L98 98 L2 98Z', diamond: 'M50 2 L98 50 L50 98 L2 50Z', star: star(5, 21), burst: star(12, 36),
    hex: 'M25 4 L75 4 L98 50 L75 96 L25 96 L2 50Z', arrow: 'M2 32 H58 V6 L98 50 L58 94 V68 H2Z',
    heart: 'M50 92 C20 70 2 52 2 30 C2 14 14 4 28 4 C38 4 46 10 50 18 C54 10 62 4 72 4 C86 4 98 14 98 30 C98 52 80 70 50 92Z',
    bubble: 'M10 4 H90 Q98 4 98 12 V64 Q98 72 90 72 H40 L20 96 L24 72 H10 Q2 72 2 64 V12 Q2 4 10 4Z'
  };
  const SHAPES = [['round', 'Rounded box'], ['rect', 'Square box'], ['ellipse', 'Circle'], ['pill', 'Pill'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['star', 'Star'], ['burst', 'Burst'], ['heart', 'Heart'], ['hex', 'Hexagon'], ['arrow', 'Arrow'], ['bubble', 'Speech bubble'], ['line', 'Line']];
  const SHADOWS = [['', 'No shadow'], ['soft', 'Soft shadow'], ['strong', 'Big shadow'], ['glow', 'Glow'], ['hard', 'Cartoon']];
  const FILTERS = [['', 'Normal'], ['bw', 'Black & white'], ['sepia', 'Old photo'], ['vivid', 'Vivid'], ['dark', 'Darker'], ['blur', 'Blurry']];
  const FILTERCSS = { bw: 'grayscale(1)', sepia: 'sepia(.8)', vivid: 'saturate(1.6) contrast(1.1)', dark: 'brightness(.6)', blur: 'blur(3px)' };
  const KIND = { text: ['🔤', 'Words'], shape: ['🟪', 'Shape'], pic: ['📷', 'Picture'], emoji: ['😀', 'Emoji'] };
  const CSSSHAPE = new Set(['rect', 'round', 'ellipse', 'pill']);

  // the extra fonts, loaded once
  const fl = document.createElement('link'); fl.rel = 'stylesheet';
  fl.href = 'https://fonts.googleapis.com/css2?' + FONTS.filter(f => !/^Inter|^Fredoka/.test(f)).map(f => 'family=' + f.replace(/ /g, '+') + (/Press|Bebas|Lobster|Pacifico|Permanent|DM Serif/.test(f) ? '' : ':wght@400;700')).join('&') + '&display=swap';
  document.head.append(fl);

  let selId = null, editing = null, barMode = null; // barMode: 'item' | 'bg'
  const items = s => (s && s.free) || [];
  const findItem = id => { for (const s of state.screens) { const it = (s.free || []).find(i => i.id === id); if (it) return [it, s]; } return [null, null]; };
  const viewOf = scr => scr.el.closest('.desk') ? 'desk' : 'phone';
  const isTyping = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
  const hasText = it => it.k === 'text' || (it.k === 'shape' && it.shape !== 'line');
  // where an item sits in this view
  function lay(it, view) {
    if (view === 'phone' || it.d) return view === 'phone' ? it.p : it.d;
    const p = it.p, w = p.w * 1.3, h = p.h * 1.3;
    return { x: Math.max(0, Math.min(REF.desk - w, p.x / REF.phone * REF.desk - (w - p.w) / 2)), y: p.y * 1.3, w, h };
  }
  function setLay(it, view, L) { const r = v => Math.round(v * 10) / 10; const o = { x: r(L.x), y: r(L.y), w: r(Math.max(12, L.w)), h: r(Math.max(8, L.h)) }; if (view === 'phone') it.p = o; else it.d = o; }
  const fillCss = f => !f || f === 'none' ? 'transparent' : typeof f === 'string' ? f : `linear-gradient(${f.a ?? 135}deg, ${f.g[0]}, ${f.g[1]})`;
  const shadowCss = s => ({ soft: '0 8px 24px rgba(0,0,0,.28)', strong: '0 16px 44px rgba(0,0,0,.55)', glow: '0 0 26px var(--glow)', hard: '5px 5px 0 #000' }[s] || 'none');
  const bgCss = b => !b ? '' : b.src ? `${b.dim ? `linear-gradient(rgba(0,0,0,${b.dim}),rgba(0,0,0,${b.dim})),` : ''}url("${String(b.src).replace(/"/g, '%22')}") center/cover no-repeat` : b.g ? `linear-gradient(${b.a ?? 160}deg, ${b.g[0]}, ${b.g[1]})` : b.c || '';
  const lum = hex => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return .5; const n = parseInt(m[1], 16); return (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255; };
  function inkOnPage() { // a text colour that shows up on this page
    const b = cur().bgd; if (b && (b.c || b.g)) return lum(b.c || b.g[0]) > .55 ? '#111111' : '#ffffff';
    const m = getComputedStyle(editor.el).backgroundColor.match(/\d+/g); if (!m) return '#ffffff';
    return (+m[0] * .299 + +m[1] * .587 + +m[2] * .114) / 255 > .55 ? '#111111' : '#ffffff';
  }
  const accent = () => getComputedStyle(editor.el).getPropertyValue('--accent').trim() || '#8b5cf6';

  // ---------- Drawing the items on a screen ----------
  function inner(it, mode) {
    const txt = hasText(it) ? `<div class="fdTxt" style="font-family:'${esc(it.font || 'Inter')}',Inter,sans-serif;font-size:calc(${+it.size || 20}px * var(--fs));color:${esc(it.color || '#fff')};font-weight:${it.b ? 800 : 500};font-style:${it.i ? 'italic' : 'normal'};text-align:${esc(it.align || 'left')};justify-content:${it.k === 'shape' ? 'center' : 'flex-start'}">${esc(it.text || '')}</div>` : '';
    if (it.k === 'pic') return !it.src && mode !== 'edit' ? '' : it.src ? `<img class="fdImg" alt="" src="${esc(it.src)}" draggable="false" style="object-fit:${it.fit === 'contain' ? 'contain' : 'cover'};filter:${FILTERCSS[it.filter] || 'none'}">` : `<div class="fdNoPic">📷<span>${mode === 'edit' ? 'Pick a picture' : ''}</span></div>`;
    if (it.k === 'emoji') return `<span class="fdEmo">${esc(it.emoji || '⭐')}</span>`;
    if (it.k === 'shape' && it.shape === 'line') return `<svg class="fdSvg" viewBox="0 0 100 10" preserveAspectRatio="none"><line x1="2" y1="5" x2="98" y2="5" stroke="${esc(typeof it.fill === 'string' && it.fill !== 'none' ? it.fill : '#fff')}" stroke-width="${+it.sw || 4}" vector-effect="non-scaling-stroke" stroke-linecap="round"${it.dash ? ` stroke-dasharray="${(it.sw || 4) * 2} ${(it.sw || 4) * 2}"` : ''}/></svg>`;
    if (it.k === 'shape' && !CSSSHAPE.has(it.shape)) {
      const f = it.fill, gid = 'fg' + it.id;
      const defs = f && typeof f === 'object' ? `<defs><linearGradient id="${gid}" gradientTransform="rotate(${(f.a ?? 135) - 90} .5 .5)"><stop offset="0" stop-color="${esc(f.g[0])}"/><stop offset="1" stop-color="${esc(f.g[1])}"/></linearGradient></defs>` : '';
      const fill = !f || f === 'none' ? 'none' : typeof f === 'object' ? `url(#${gid})` : esc(f);
      return `<svg class="fdSvg" viewBox="0 0 100 100" preserveAspectRatio="none">${defs}<path d="${PATHS[it.shape] || PATHS.star}" fill="${fill}"${it.line && it.line !== 'none' ? ` stroke="${esc(it.line)}" stroke-width="3" vector-effect="non-scaling-stroke"` : ''}/></svg>${txt}`;
    }
    return txt;
  }
  function style(node, it, L, s, view) {
    const fs = s * (view === 'desk' ? 1.3 : 1); // words keep their size when the box changes; A− A+ change them
    Object.assign(node.style, { left: L.x * s + 'px', top: L.y * s + 'px', width: L.w * s + 'px', transform: it.rot ? `rotate(${it.rot}deg)` : '', opacity: it.op ?? 1 });
    node.style[it.k === 'text' ? 'minHeight' : 'height'] = L.h * s + 'px'; node.style[it.k === 'text' ? 'height' : 'minHeight'] = '';
    node.style.setProperty('--fs', fs.toFixed(3)); node.style.setProperty('--hpx', L.h * s + 'px');
    const css = it.k !== 'shape' || CSSSHAPE.has(it.shape);
    node.style.background = css && it.k !== 'pic' && it.k !== 'emoji' ? fillCss(it.fill) : '';
    node.style.borderRadius = it.k === 'shape' && it.shape === 'ellipse' ? '50%' : it.k === 'shape' && it.shape === 'pill' ? '999px' : it.k === 'shape' && it.shape === 'rect' ? '0' : `calc(${it.rad ?? (it.k === 'shape' ? 18 : 0)}px * var(--fs))`;
    node.style.border = css && it.line && it.line !== 'none' && it.k !== 'emoji' ? `calc(2.5px * var(--fs)) solid ${it.line}` : '';
    node.style.setProperty('--glow', typeof it.fill === 'string' && it.fill !== 'none' ? it.fill : (it.color || '#a99bff'));
    node.style.boxShadow = css && it.k !== 'emoji' ? shadowCss(it.shadow) : '';
    node.style.filter = !css || it.k === 'emoji' ? (it.shadow ? `drop-shadow(${{ soft: '0 6px 10px rgba(0,0,0,.3)', strong: '0 12px 22px rgba(0,0,0,.55)', glow: '0 0 14px var(--glow)', hard: '4px 4px 0 #000' }[it.shadow]})` : '') : '';
  }
  function paint(scr, noBar) {
    const s = scrById(scr.id), grid = scr.body; if (!s || !grid) return;
    // page background
    const fx = scr.el.querySelector('.bgfx');
    fx && fx.querySelectorAll(':scope>.fdBg').forEach(n => n.remove());
    if (fx && s.bgd) { const d = document.createElement('div'); d.className = 'fdBg'; d.style.background = bgCss(s.bgd); fx.prepend(d); }
    scr.el.classList.toggle('fdHasBg', !!s.bgd);
    let back = grid.querySelector(':scope>.fdBack'), front = grid.querySelector(':scope>.fdFront');
    if (!back) { back = document.createElement('div'); back.className = 'fdLayer fdBack'; front = document.createElement('div'); front.className = 'fdLayer fdFront'; grid.append(back, front); scr._fd = new Map(); }
    if (!scr._fdRO && window.ResizeObserver) { let w = 0; scr._fdRO = new ResizeObserver(() => { const g = scr.body; if (g && g.isConnected && g.clientWidth !== w) { w = g.clientWidth; paint(scr, true); } }); scr._fdRO.observe(scr.el); }
    if (scr._fdGrid !== grid) { scr._fdGrid = grid; scr._fdRO && scr._fdRO.observe(grid); }
    const view = viewOf(scr), W = grid.clientWidth, list = items(s);
    if (!W) return;
    const k = W / REF[view], edit = scr.mode === 'edit', seen = new Set();
    let bottom = 0;
    list.forEach((it, z) => {
      seen.add(it.id);
      let node = scr._fd.get(it.id);
      if (!node) { node = make(it, scr); scr._fd.set(it.id, node); }
      const parent = it.z === 'back' ? back : front;
      if (node.parentNode !== parent) parent.append(node);
      node.style.zIndex = z + 1;
      const L = lay(it, view); style(node, it, L, k, view);
      bottom = Math.max(bottom, (L.y + L.h) * k);
      const sig = JSON.stringify([it.k, it.text, it.font, it.size, it.color, it.b, it.i, it.align, it.shape, it.fill, it.sw, it.dash, it.line, it.src, it.fit, it.filter, it.emoji, edit]);
      if (node._sig !== sig && !(editing === it.id && node.contains(document.activeElement))) { node._sig = sig; node.querySelector('.fdIn').innerHTML = inner(it, scr.mode); }
      node.className = `fdItem k-${it.k}${it.k === 'shape' ? ' sh-' + (it.shape || 'round') : ''}${edit && selId === it.id ? ' on' : ''}${edit && editing === it.id ? ' typing' : ''}${!edit && it.tap && it.tap.do ? ' taps' : ''}`;
    });
    for (const [id, n] of scr._fd) if (!seen.has(id)) { n.remove(); scr._fd.delete(id); }
    grid.style.minHeight = list.length ? Math.ceil(bottom + 16) + 'px' : '';
    if (edit && !noBar) bar();
  }
  function make(it, scr) {
    const node = document.createElement('div'); node.dataset.id = it.id;
    node.innerHTML = '<div class="fdIn"></div>' + (scr.mode === 'edit' ? '<i class="fdH rs" title="Drag to resize"></i><i class="fdH rw" title="Drag to make wider"></i><i class="fdH rt" title="Drag to turn"></i>' : '');
    if (scr.mode === 'edit') {
      node.addEventListener('pointerdown', e => down(e, node.dataset.id, scr, node));
      node.addEventListener('dblclick', e => { const [it] = findItem(node.dataset.id); if (it && hasText(it)) startTyping(it, node); else if (it && it.k === 'pic') pickPic(it); else if (it && it.k === 'emoji') { barMode = 'item'; bar('emoji'); } });
    } else node.addEventListener('click', e => { const [it] = findItem(node.dataset.id); if (it && it.tap && it.tap.do) Tap.run(e, it, scr, node); });
    return node;
  }

  // ---------- Moving, resizing, turning ----------
  function down(e, id, scr, node) {
    const [it] = findItem(id); if (!it || e.button > 0) return;
    if (editing === id && e.target.closest('.fdTxt')) return; // typing: let the caret move
    e.stopPropagation(); e.preventDefault();
    if (editing && editing !== id) stopTyping();
    const was = selId === id;
    if (!was) { select(id); }
    const h = e.target.closest('.fdH'), view = viewOf(scr), k = scr.body.clientWidth / REF[view], L0 = Object.assign({}, lay(it, view));
    const x0 = e.clientX, y0 = e.clientY; let moved = false;
    const r = node.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, a0 = it.rot || 0, ang0 = Math.atan2(y0 - cy, x0 - cx);
    const guide = scr.body.querySelector('.fdGuide') || Object.assign(document.createElement('i'), { className: 'fdGuide' });
    if (!guide.parentNode) scr.body.querySelector('.fdFront').append(guide);
    node.setPointerCapture(e.pointerId);
    const ratio = L0.h / L0.w, keep = it.k === 'emoji' || it.k === 'pic';
    const move = ev => {
      const dx = (ev.clientX - x0) / k, dy = (ev.clientY - y0) / k;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 3 / k) return;
      if (!moved) { moved = true; checkpoint(); }
      const L = Object.assign({}, L0); let snap = false;
      if (!h) {
        L.x = L0.x + dx; L.y = Math.max(0, L0.y + dy);
        const mid = REF[view] / 2; if (Math.abs(L.x + L.w / 2 - mid) < 6 / k * 1.2) { L.x = mid - L.w / 2; snap = true; }
      } else if (h.classList.contains('rt')) {
        let a = a0 + (Math.atan2(ev.clientY - cy, ev.clientX - cx) - ang0) * 180 / Math.PI; a = ((a % 360) + 540) % 360 - 180;
        for (const t of [-180, -90, 0, 90, 180]) if (Math.abs(a - t) < 5) a = t;
        it.rot = Math.round(a);
      } else if (h.classList.contains('rw')) { L.w = Math.max(16, L0.w + dx); }
      else { L.w = Math.max(16, L0.w + dx); L.h = keep || ev.shiftKey ? L.w * ratio : Math.max(10, L0.h + dy); }
      setLay(it, view, L);
      guide.classList.toggle('show', snap);
      style(node, it, lay(it, view), k, view);
    };
    const up = () => {
      node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up);
      guide.classList.remove('show');
      if (moved) { save(); editor.refresh(); }
      else if (was && !h && hasText(it)) startTyping(it, node);
      else if (was && !h && it.k === 'pic' && !it.src) pickPic(it);
    };
    node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }
  function select(id) {
    if (editing && editing !== id) stopTyping();
    selId = id; barMode = id ? 'item' : null;
    if (id && sel) { sel = null; suggest(); }
    editor.refresh(); if (!id) bar();
  }
  function startTyping(it, node) {
    const t = node.querySelector('.fdTxt'); if (!t) return;
    editing = it.id; node.classList.add('typing');
    checkpoint(); t.contentEditable = 'true'; t.spellcheck = false; t.focus();
    const rg = document.createRange(); rg.selectNodeContents(t); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(rg);
    t.oninput = () => { it.text = t.innerText.replace(/\n$/, ''); node._sig = null; save(); };
    t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') t.blur(); };
    t.onblur = () => setTimeout(stopTyping, 0);
  }
  function stopTyping() {
    if (!editing) return; const id = editing; editing = null;
    const [it, s] = findItem(id);
    if (it && it.k === 'text' && !String(it.text || '').trim()) { s.free = s.free.filter(i => i !== it); if (selId === id) selId = null; toast('Empty words removed.'); }
    save(); editor.refresh();
  }

  // ---------- Adding things ----------
  function place(it, w, h) {
    const s = cur(), view = viewOf(editor), k = editor.body.clientWidth / REF[view] || 1;
    const top = Math.max(0, (editor.body.parentNode.scrollTop + 40) / k);
    const n = items(s).length % 5 * 14; // so new things don't hide each other
    const p = { x: REF.phone / 2 - w / 2 + n, y: top + n, w, h };
    if (view === 'desk') { it.p = { x: p.x, y: p.y, w, h }; it.d = { x: REF.desk / 2 - w * 1.3 / 2 + n, y: top + n, w: w * 1.3, h: h * 1.3 }; }
    else it.p = p;
    checkpoint(); (s.free = s.free || []).push(it); selId = it.id; barMode = 'item';
    save(); editor.refresh(); markDid('look');
    if (!localStorage.getItem('sb-fd-tip')) { try { localStorage.setItem('sb-fd-tip', '1'); } catch {} toast(`Drag it anywhere. Pull the corner to resize. ${coarse ? 'Tap' : 'Double-click'} words to type.`); }
    return it;
  }
  const base = k => ({ id: uid(), k, rot: 0, op: 1, z: 'front' });
  const ADD = {
    text: () => place(Object.assign(base('text'), { text: 'Your words here', font: 'Inter', size: 18, color: inkOnPage(), align: 'left', fill: 'none' }), 200, 30),
    heading: () => place(Object.assign(base('text'), { text: 'Big heading', font: 'Inter Tight', size: 38, b: true, color: inkOnPage(), align: 'center', fill: 'none' }), 300, 52),
    fancy: () => place(Object.assign(base('text'), { text: 'Have a great day', font: 'Pacifico', size: 28, color: inkOnPage(), align: 'center', fill: 'none' }), 290, 50),
    label: () => place(Object.assign(base('shape'), { shape: 'pill', text: 'New!', font: 'Inter', size: 15, b: true, color: '#ffffff', fill: accent(), align: 'center' }), 90, 34),
    box: () => place(Object.assign(base('shape'), { shape: 'round', text: '', font: 'Inter', size: 18, color: '#ffffff', fill: { g: ['#4cc9f0', '#7b2cbf'] }, rad: 20, align: 'center' }), 160, 110),
    circle: () => place(Object.assign(base('shape'), { shape: 'ellipse', text: '', font: 'Inter', size: 18, color: '#ffffff', fill: accent(), align: 'center' }), 90, 90),
    star: () => place(Object.assign(base('shape'), { shape: 'star', text: '', font: 'Inter', size: 16, color: '#111111', fill: '#ffd23f', align: 'center' }), 80, 80),
    bubble: () => place(Object.assign(base('shape'), { shape: 'bubble', text: 'Hi there!', font: 'Fredoka', size: 18, color: '#111111', fill: '#ffffff', align: 'center' }), 150, 90),
    line: () => place(Object.assign(base('shape'), { shape: 'line', fill: inkOnPage(), sw: 3 }), 200, 14),
    emoji: () => { place(Object.assign(base('emoji'), { emoji: '✨' }), 64, 64); bar('emoji'); },
    pic: () => { const it = place(Object.assign(base('pic'), { src: '', fit: 'cover', rad: 16 }), 200, 140); pickPic(it); }
  };
  function pickPic(it) {
    const id = it.id;
    PhotoPick.open(null, 'set', src => { const [x] = findItem(id); if (!x) return; checkpoint(); x.src = src; save(true); editor.refresh(); markDid('image'); }, it.q || '');
  }

  // ---------- The design bar above the phone ----------
  const barEl = document.createElement('div'); barEl.id = 'fdBar'; barEl.className = 'fdBar'; barEl.hidden = true;
  document.querySelector('.stage').insertBefore(barEl, $('phoneFrame'));
  const popEl = document.createElement('div'); popEl.className = 'fdPop'; popEl.hidden = true; document.body.append(popEl);
  const sw = (c, attr) => `<button type="button" class="fdSw" ${attr}="${esc(typeof c === 'string' ? c : JSON.stringify(c))}" style="background:${fillCss(c)}" aria-label="Colour"></button>`;
  function colorPop(btn, cur_, grads, onPick, none) {
    popEl.innerHTML = `${none ? `<button type="button" class="fdSw none" data-c="none" aria-label="No colour">✕</button>` : ''}${[...GREYS, ...BRIGHT, ...DEEP, ...SOFT].map(c => sw(c, 'data-c')).join('')}${grads ? '<p>Blends</p>' + GRADS.map(g => sw({ g }, 'data-g')).join('') : ''}<label class="fdAny">🎨 Any colour<input type="color" value="${typeof cur_ === 'string' && /^#/.test(cur_) ? cur_ : '#ff5d8f'}"></label>`;
    let first = true; const pick = v => { if (first) { checkpoint(); first = false; } onPick(v); save(); editor.refresh(); };
    popEl.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { pick(b.dataset.c); hidePop(); });
    popEl.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { pick(JSON.parse(b.dataset.g)); hidePop(); });
    popEl.querySelector('input').oninput = e => pick(e.target.value);
    showPop(btn);
  }
  function showPop(btn) {
    popEl.hidden = false; const r = btn.getBoundingClientRect(), w = popEl.offsetWidth;
    popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
    const below = r.bottom + 6, h = popEl.offsetHeight;
    popEl.style.top = (below + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : below) + 'px';
  }
  const hidePop = () => { popEl.hidden = true; };
  function change(fn, now) { checkpoint(); fn(); save(now); editor.refresh(); }
  const opt = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
  function tapOptions(it) {
    const t = it.tap || {}, v = t.do === 'page' ? 'p:' + t.to : t.do === 'link' ? 'link' : '';
    return `<option value="">Tap does nothing</option>${state.screens.filter(s => !s.own).map(s => `<option value="p:${s.id}"${v === 'p:' + s.id ? ' selected' : ''}>Tap opens: ${esc(s.title)}</option>`).join('')}<option value="link"${v === 'link' ? ' selected' : ''}>Tap opens a website…</option>`;
  }
  function bar(pop) {
    const [it, s] = selId ? findItem(selId) : [null, null];
    if (barMode === 'item' && (!it || s !== cur())) { selId = null; barMode = null; }
    if (!barMode || $('app').hidden) { barEl.hidden = true; barEl._sig = null; hidePop(); return; }
    barEl.hidden = false;
    const sig = JSON.stringify([barMode, it, cur().id, cur().bgd, state.screens.map(q => q.title)]);
    if (sig === barEl._sig && !pop) return; barEl._sig = sig;
    if (barMode === 'bg') {
      const b = cur().bgd || {};
      barEl.innerHTML = `<span class="fdName">🎨 Page background</span><span class="fdDiv"></span>
        <button type="button" class="fdB" data-a="bgc"><i class="fdDot" style="background:${esc(bgCss(b) || 'transparent')}"></i>Colour or blend</button>
        <button type="button" class="fdB" data-a="bgp">📷 Picture</button>
        ${b.src ? `<label class="fdB fdRange">Darker<input type="range" min="0" max="0.7" step="0.05" value="${b.dim || 0}" data-a="dim"></label>` : ''}
        ${cur().bgd ? '<button type="button" class="fdB" data-a="bgx">✕ Use the look’s background</button>' : ''}
        <span class="fdGrow"></span><button type="button" class="fdB fdDone" data-a="done">Done</button>`;
    } else {
      const t = hasText(it), pic = it.k === 'pic', emo = it.k === 'emoji', shape = it.k === 'shape', line = shape && it.shape === 'line', [ke, kn] = KIND[it.k];
      barEl.innerHTML = `<span class="fdName">${ke} ${kn}</span><span class="fdDiv"></span>
        ${t ? `<select class="fdSel" data-a="font" aria-label="Font" style="font-family:'${esc(it.font)}'">${FONTS.map(f => `<option${f === it.font ? ' selected' : ''} style="font-family:'${f}'">${f}</option>`).join('')}</select>
          <span class="fdStep"><button type="button" class="fdB ic" data-a="sz-" aria-label="Smaller words">A−</button><b>${Math.round(it.size || 20)}</b><button type="button" class="fdB ic" data-a="sz+" aria-label="Bigger words">A+</button></span>
          <button type="button" class="fdB ic${it.b ? ' act' : ''}" data-a="b" aria-label="Bold"><b>B</b></button><button type="button" class="fdB ic${it.i ? ' act' : ''}" data-a="i" aria-label="Italic"><i>I</i></button>
          <button type="button" class="fdB ic" data-a="al" aria-label="Line up words">${{ left: '⇤', center: '↔', right: '⇥' }[it.align || 'left']}</button>
          <button type="button" class="fdB" data-a="tc"><i class="fdDot" style="background:${esc(it.color || '#fff')}"></i>Words</button><span class="fdDiv"></span>` : ''}
        ${shape ? `<select class="fdSel" data-a="shape" aria-label="Shape">${opt(SHAPES, it.shape)}</select>` : ''}
        ${!pic && !emo ? `<button type="button" class="fdB" data-a="fill"><i class="fdDot" style="background:${esc(fillCss(it.fill))}"></i>${line ? 'Colour' : 'Fill'}</button>` : ''}
        ${line ? `<span class="fdStep"><button type="button" class="fdB ic" data-a="sw-" aria-label="Thinner">−</button><b>${it.sw || 3}</b><button type="button" class="fdB ic" data-a="sw+" aria-label="Thicker">+</button></span><button type="button" class="fdB${it.dash ? ' act' : ''}" data-a="dash">┄ Dashes</button>` : ''}
        ${!line && !emo ? `<button type="button" class="fdB" data-a="line"><i class="fdDot ring" style="border-color:${esc(it.line && it.line !== 'none' ? it.line : '#888')}"></i>Outline</button>` : ''}
        ${(it.k === 'text' || pic || (shape && ['round', 'rect'].includes(it.shape))) ? `<button type="button" class="fdB" data-a="rad" title="Corners">◜ ${(it.rad ?? (shape ? 18 : 0)) ? 'Round' : 'Sharp'}</button>` : ''}
        ${pic ? `<button type="button" class="fdB" data-a="pic">📷 Change</button><button type="button" class="fdB" data-a="fit">${it.fit === 'contain' ? '⤢ Show all' : '⬛ Fill box'}</button><select class="fdSel" data-a="filter" aria-label="Photo filter">${opt(FILTERS, it.filter || '')}</select>` : ''}
        ${emo ? `<button type="button" class="fdB" data-a="emo">${esc(it.emoji)} Change emoji</button>` : ''}
        <span class="fdDiv"></span>
        <select class="fdSel" data-a="shadow" aria-label="Shadow">${opt(SHADOWS, it.shadow || '')}</select>
        <label class="fdB fdRange" title="See-through">👻<input type="range" min="0.1" max="1" step="0.05" value="${it.op ?? 1}" data-a="op" aria-label="See-through"></label>
        <button type="button" class="fdB" data-a="z" title="Put it in front of your boxes or behind them">${it.z === 'back' ? '⬇ Behind boxes' : '⬆ In front'}</button>
        <button type="button" class="fdB ic" data-a="up" aria-label="Bring forward" title="Bring forward">⤒</button><button type="button" class="fdB ic" data-a="dn" aria-label="Send backward" title="Send backward">⤓</button>
        <select class="fdSel" data-a="tap" aria-label="What a tap does">${tapOptions(it)}</select>
        <span class="fdDiv"></span>
        <button type="button" class="fdB ic" data-a="dup" aria-label="Copy" title="Make a copy">⧉</button>
        <button type="button" class="fdB ic danger" data-a="rm" aria-label="Delete" title="Delete">🗑️</button>
        <span class="fdGrow"></span><button type="button" class="fdB fdDone" data-a="done">Done</button>`;
    }
    wireBar(it, s);
    if (pop === 'emoji') { const b = barEl.querySelector('[data-a=emo]'); if (b) setTimeout(() => b.click(), 0); }
  }
  function wireBar(it, s) {
    const A = (a, fn, ev = 'click') => { const n = barEl.querySelector(`[data-a="${a}"]`); if (n) n.addEventListener(ev, e => { e.stopPropagation(); fn(n, e); }); };
    A('done', () => { selId = null; barMode = null; hidePop(); editor.refresh(); bar(); });
    if (barMode === 'bg') {
      const pg = cur();
      A('bgc', n => colorPop(n, pg.bgd && pg.bgd.c, true, v => { pg.bgd = typeof v === 'string' ? { c: v } : { g: v.g }; }));
      A('bgp', () => PhotoPick.open(null, 'set', src => { checkpoint(); pg.bgd = { src, dim: .25 }; save(true); editor.refresh(); }, ''));
      A('bgx', () => change(() => { delete pg.bgd; }));
      let first = true; A('dim', n => { if (first) { checkpoint(); first = false; } pg.bgd.dim = +n.value; save(); paint(editor, true); }, 'input');
      return;
    }
    A('font', n => change(() => { it.font = n.value; }), 'change');
    A('sz-', () => change(() => { it.size = Math.max(8, Math.round((it.size || 20) / 1.12)); }));
    A('sz+', () => change(() => { it.size = Math.min(160, Math.round((it.size || 20) * 1.12 + .5)); }));
    A('b', () => change(() => { it.b = !it.b; }));
    A('i', () => change(() => { it.i = !it.i; }));
    A('al', () => change(() => { it.align = { left: 'center', center: 'right', right: 'left' }[it.align || 'left']; }));
    A('tc', n => colorPop(n, it.color, false, v => { it.color = v; }));
    A('fill', n => colorPop(n, it.fill, it.shape !== 'line', v => { it.fill = v; }, it.shape !== 'line'));
    A('line', n => colorPop(n, it.line, false, v => { it.line = v; }, true));
    A('shape', n => change(() => { it.shape = n.value; if (n.value === 'line') { const v = viewOf(editor), L = lay(it, v); setLay(it, v, Object.assign({}, L, { h: 14 })); if (typeof it.fill !== 'string' || it.fill === 'none') it.fill = inkOnPage(); } }), 'change');
    A('sw-', () => change(() => { it.sw = Math.max(1, (it.sw || 3) - 1); }));
    A('sw+', () => change(() => { it.sw = Math.min(24, (it.sw || 3) + 1); }));
    A('dash', () => change(() => { it.dash = !it.dash; }));
    A('rad', () => change(() => { const r = it.rad ?? (it.k === 'shape' ? 18 : 0); it.rad = r ? 0 : (it.k === 'text' ? 12 : 18); }));
    A('pic', () => pickPic(it));
    A('fit', () => change(() => { it.fit = it.fit === 'contain' ? 'cover' : 'contain'; }));
    A('filter', n => change(() => { it.filter = n.value; }), 'change');
    A('emo', n => { popEl.innerHTML = `<div class="fdEmos">${EMOJI.map(e => `<button type="button">${e}</button>`).join('')}</div><label class="fdAny">Or type one<input class="fdEmoIn" maxlength="4" placeholder="🙂"></label>`; popEl.querySelectorAll('.fdEmos button').forEach(b => b.onclick = () => { change(() => { it.emoji = b.textContent; }); hidePop(); }); const inp = popEl.querySelector('input'); inp.onkeydown = e => e.stopPropagation(); inp.oninput = () => { const v = inp.value.trim(); if (v) change(() => { it.emoji = [...v].slice(0, 2).join(''); }); }; showPop(n); });
    A('shadow', n => change(() => { it.shadow = n.value || undefined; }), 'change');
    let first = true; A('op', n => { if (first) { checkpoint(); first = false; } it.op = +n.value; save(); paint(editor, true); }, 'input');
    A('z', () => change(() => { it.z = it.z === 'back' ? 'front' : 'back'; toast(it.z === 'back' ? 'Now it sits behind your boxes, like a decoration.' : 'Now it sits in front of your boxes.'); }));
    A('up', () => change(() => { const l = s.free, k = l.indexOf(it); if (k < l.length - 1) [l[k], l[k + 1]] = [l[k + 1], l[k]]; }));
    A('dn', () => change(() => { const l = s.free, k = l.indexOf(it); if (k > 0) [l[k], l[k - 1]] = [l[k - 1], l[k]]; }));
    A('tap', n => {
      const v = n.value;
      if (v === 'link') { const url = prompt('Which website should it open? (starts with https://)', (it.tap && it.tap.url) || 'https://'); if (url && /^https?:\/\/\S+\.\S+/.test(url.trim())) change(() => { it.tap = { do: 'link', url: url.trim() }; }); else bar(); return; }
      change(() => { if (v.startsWith('p:')) it.tap = { do: 'page', to: v.slice(2) }; else delete it.tap; });
      if (v) toast('Try it in “Try my app”: tapping it opens that page.');
    }, 'change');
    A('dup', () => dup(it, s));
    A('rm', () => remove(it, s));
  }
  function dup(it, s) {
    const c = JSON.parse(JSON.stringify(it)); c.id = uid();
    for (const key of ['p', 'd']) if (c[key]) { c[key].x += 14; c[key].y += 14; }
    checkpoint(); s.free.splice(s.free.indexOf(it) + 1, 0, c); selId = c.id; save(); editor.refresh(); toast('Copied.');
  }
  function remove(it, s) { checkpoint(); s.free = s.free.filter(i => i !== it); if (!s.free.length) delete s.free; selId = null; barMode = null; save(); editor.refresh(); bar(); toast('Deleted. Undo brings it back.'); }

  // ---------- Hook into the builder ----------
  const orig = Screen.prototype.refresh;
  Screen.prototype.refresh = function () { orig.call(this); try { paint(this); } catch (err) { console.warn('design', err); } };
  const origShow = Screen.prototype.show;
  Screen.prototype.show = function (id) { if (id !== this.id && this._fd) { this._fd = null; this._fdGrid = null; } if (this.mode === 'edit' && id !== this.id) { if (editing) stopTyping(); if (barMode === 'item') { selId = null; barMode = null; } } return origShow.call(this, id); };
  // a picked box (not a design item) closes the bar
  $('screen').addEventListener('pointerdown', e => { if (!e.target.closest('.fdItem') && selId) { if (editing) stopTyping(); selId = null; barMode = barMode === 'bg' ? 'bg' : null; editor.refresh(); bar(); } }, true);
  document.addEventListener('pointerdown', e => {
    if (!popEl.hidden && !e.target.closest('.fdPop') && !e.target.closest('#fdBar')) hidePop();
    if (barMode === 'bg' && !e.target.closest('#fdBar,.fdPop,#picSheet,#screen,#tools')) { barMode = null; bar(); }
  });
  addEventListener('keydown', e => {
    if (!selId || $('app').hidden || !$('preview').hidden || isTyping()) return;
    const [it, s] = findItem(selId); if (!it) return;
    const view = viewOf(editor);
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); remove(it, s); }
    else if (e.key === 'Escape') { e.stopImmediatePropagation(); selId = null; barMode = null; editor.refresh(); bar(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dup(it, s); }
    else if (e.key === 'Enter' && hasText(it)) { e.preventDefault(); const n = editor._fd && editor._fd.get(it.id); if (n) startTyping(it, n); }
    else if (/^Arrow/.test(e.key)) {
      e.preventDefault(); e.stopImmediatePropagation(); const d = e.shiftKey ? 10 : 1, L = Object.assign({}, lay(it, view));
      if (e.key === 'ArrowLeft') L.x -= d; if (e.key === 'ArrowRight') L.x += d; if (e.key === 'ArrowUp') L.y = Math.max(0, L.y - d); if (e.key === 'ArrowDown') L.y += d;
      setLay(it, view, L); save(); editor.refresh();
    }
  }, true);

  // The Design menu in the toolbar, first in line
  const GROUP = { e: '🖌️', l: 'Design', design: true, items: [
    { e: '🔤', l: 'Words', d: 'A text box you can put anywhere', run: ADD.text },
    { e: '🅰️', l: 'Big heading', d: 'Large bold words', run: ADD.heading },
    { e: '✍️', l: 'Fancy words', d: 'Handwriting style', run: ADD.fancy },
    { e: '🏷️', l: 'Label', d: 'A small coloured tag', run: ADD.label },
    { e: '🟪', l: 'Box shape', d: 'A coloured box, with a blend', run: ADD.box },
    { e: '⚪', l: 'Circle', d: 'A round shape', run: ADD.circle },
    { e: '⭐', l: 'Star', d: 'Stars, hearts, arrows and more', run: ADD.star },
    { e: '💬', l: 'Speech bubble', d: 'Words in a bubble', run: ADD.bubble },
    { e: '➖', l: 'Line', d: 'A line to split things up', run: ADD.line },
    { e: '😀', l: 'Emoji', d: 'Any emoji, any size', run: ADD.emoji },
    { e: '📷', l: 'Picture', d: 'Camera, your device, or search', run: ADD.pic },
    { e: '🎨', l: 'Page background', d: 'A colour, blend or picture', run: () => { selId = null; barMode = 'bg'; editor.refresh(); bar(); } },
    { e: '🖍️', l: 'Draw on the page', d: 'Draw with your finger behind everything', run: () => drawPage() }] };
  TOOLS.unshift(GROUP); renderTools();
  // say what this menu is for
  const origOpen = openTray;
  openTray = function (k) { origOpen(k); if (TOOLS[k] && TOOLS[k].design) { const h = $('tTray').querySelector('.tHint'); if (h) h.textContent = `Design on top of your template: put these anywhere. Drag to move, pull the corner to resize, ${coarse ? 'tap' : 'double-click'} words to type.`; } };
  $('bFree').addEventListener('pointerdown', e => e.stopPropagation());
  $('bFree').onclick = e => { e.stopPropagation(); const k = TOOLS.indexOf(GROUP); trayOpen === k ? closeTray() : openTray(k); };
  return { paint, select, bar, add: ADD };
})();

// ---------- Both ways: templates and apps go into Free design too ----------
(() => {
  // Free design shows the same templates: it reads this list
  try { localStorage.setItem('sb-tpl-list', JSON.stringify(TPLS.map(t => ({ id: t.id, e: t.e, name: t.name, desc: t.desc, cat: t.cat })))); } catch {}
  const toFree = () => { save(true); location.href = 'free/#import=' + state.id; };
  // "Move everything freely": open this app in Free design, where every box can go anywhere
  const g = TOOLS.find(x => x.design);
  g.items.push({ e: '🪄', l: 'Move everything freely', d: 'Open this app in Free design: every box goes anywhere', run: () => { toast('Opening in Free design… your app here stays as it is.'); setTimeout(toFree, 500); } });
  renderTools();
  // a template picked in Free design: build it here, then take it there
  const m = /^#tofree=([\w-]+)/.exec(location.hash);
  if (m) {
    history.replaceState(null, '', location.pathname);
    const t = tplById(m[1]);
    if (!t) { W.step = -2; wiz(); return; } // "Pick a template": show the template list
    fromTemplate(t); setTimeout(toFree, 400);
  }
})();
