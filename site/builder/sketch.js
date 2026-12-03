// Sketch: draw anything with your finger and put it in your app.
// - a Drawing box (or a see-through sticker) made of your own lines
// - a drawing behind a whole page (its wallpaper)
// - a sketch of a layout that the AI turns into real boxes
// Drawings are saved as lines (not pictures), so they stay sharp and fit in a share link.
// Loaded after builder.js and edit.js.
'use strict';
const Sketch = (() => {
  const W = 1000; // drawings are 1000 units wide, any height
  const COLS = ['#1c1b19', '#ffffff', '#e5383b', '#fb8500', '#ffd23f', '#8ac926', '#3ddc97', '#4cc9f0', '#2f5bea', '#a99bff', '#7b2cbf', '#ff5d8f', '#8d5a3b', '#8d99ae'];
  const PENS = [['pen', '✏️', 'Pen'], ['marker', '🖍️', 'Marker'], ['glow', '✨', 'Glow'], ['rainbow', '🌈', 'Rainbow'], ['eraser', '🧽', 'Eraser']];
  const SIZES = [6, 14, 30];
  const R = s => Math.round(s);
  const parse = p => { const a = String(p || '').split(' ').filter(Boolean).map(Number); const o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
  const pack = pts => pts.map(([x, y]) => R(x) + ' ' + R(y)).join(' ');
  // A smooth line through the points
  const pathD = pts => {
    if (!pts.length) return '';
    if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]}l0.1 0`;
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], [nx, ny] = pts[i + 1]; d += `Q${x} ${y} ${R((x + nx) / 2)} ${R((y + ny) / 2)}`; }
    const l = pts[pts.length - 1]; return d + `L${l[0]} ${l[1]}`;
  };
  const hueAt = (k, n) => `hsl(${Math.round(k / Math.max(1, n) * 300)},90%,58%)`;
  // One drawing as an SVG picture
  function svg(sk, cls = '') {
    if (!sk || !sk.strokes || !sk.strokes.length) return '';
    const H = R(W * (sk.ratio || 1));
    let defs = '', body = '';
    sk.strokes.forEach((s, i) => {
      const pts = parse(s.p); if (!pts.length) return;
      const common = `fill="none" stroke-width="${s.s}" stroke-linecap="round" stroke-linejoin="round"`;
      if (s.t === 'rainbow' && pts.length > 1) {
        const a = pts[0], b = pts[pts.length - 1];
        defs += `<linearGradient id="rb${i}" gradientUnits="userSpaceOnUse" x1="${a[0]}" y1="${a[1]}" x2="${b[0] === a[0] && b[1] === a[1] ? a[0] + 1 : b[0]}" y2="${b[1]}">${[0, 1, 2, 3, 4, 5].map(k => `<stop offset="${k / 5}" stop-color="${hueAt(k, 5)}"/>`).join('')}</linearGradient>`;
        body += `<path d="${pathD(pts)}" stroke="url(#rb${i})" ${common}/>`;
      } else body += `<path d="${pathD(pts)}" stroke="${esc(s.c)}" ${common}${s.t === 'marker' ? ' opacity=".55"' : ''}${s.t === 'glow' ? ` style="filter:drop-shadow(0 0 ${R(s.s * .5)}px ${esc(s.c)})"` : ''}/>`;
    });
    return `<svg class="skSvg ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
  }

  // ---------- The drawing pad (full screen) ----------
  let pad = null, cur = null;
  function build() {
    pad = document.createElement('div'); pad.id = 'sketchPad'; pad.className = 'skPad'; pad.hidden = true;
    pad.innerHTML = `<header class="skTop"><button type="button" class="skCancel">Cancel</button><b class="skTitle"></b><button type="button" class="primary skDone">Done</button></header>
      <p class="skHint"></p>
      <div class="skStage"><div class="skPaper"><div class="skGuide"></div><canvas></canvas></div></div>
      <div class="skTools">
        <div class="skRow skPens">${PENS.map(([k, e, l]) => `<button type="button" data-pen="${k}" aria-label="${l}"><span>${e}</span>${l}</button>`).join('')}</div>
        <div class="skRow"><div class="skSizes">${SIZES.map((s, i) => `<button type="button" data-size="${s}" aria-label="Size ${i + 1}"><i style="--d:${6 + i * 6}px"></i></button>`).join('')}</div>
          <button type="button" class="skIc" data-act="undo" aria-label="Undo">↶</button><button type="button" class="skIc" data-act="redo" aria-label="Redo">↷</button><button type="button" class="skIc" data-act="clear" aria-label="Clear">🗑️</button><button type="button" class="skIc skPaperBtn" data-act="paper" aria-label="Paper colour">📄</button></div>
        <div class="skRow skCols">${COLS.map(c => `<button type="button" data-col="${c}" style="background:${c}" aria-label="Colour"></button>`).join('')}<label class="skMore" aria-label="Any colour">🎨<input type="color" value="#ff5d8f"></label></div>
        <button type="button" class="primary skAI" hidden>✨ Make it real</button>
      </div>`;
    document.body.append(pad);
    const cv = pad.querySelector('canvas');
    pad.querySelector('.skCancel').onclick = () => close(false);
    pad.querySelector('.skDone').onclick = () => close(true);
    pad.querySelector('.skAI').onclick = () => close(true);
    pad.querySelectorAll('[data-pen]').forEach(b => b.onclick = () => { cur.pen = b.dataset.pen; tools(); });
    pad.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { cur.size = +b.dataset.size; if (cur.pen === 'eraser') cur.pen = 'pen'; tools(); });
    pad.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { cur.col = b.dataset.col; if (cur.pen === 'eraser') cur.pen = 'pen'; tools(); });
    pad.querySelector('.skMore input').oninput = e => { cur.col = e.target.value; if (cur.pen === 'eraser') cur.pen = 'pen'; tools(); };
    pad.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'undo' && cur.hist.length) { cur.redo.push(JSON.stringify(cur.strokes)); cur.strokes = JSON.parse(cur.hist.pop()); }
      else if (a === 'redo' && cur.redo.length) { cur.hist.push(JSON.stringify(cur.strokes)); cur.strokes = JSON.parse(cur.redo.pop()); }
      else if (a === 'clear' && cur.strokes.length) { snap(); cur.strokes = []; }
      else if (a === 'paper') { const opts = cur.mode === 'page' ? [''] : ['', '#ffffff', '#fff7e0', '#1c1b19', '#dff3ff', '#ffe3ef']; cur.bg = opts[(opts.indexOf(cur.bg || '') + 1) % opts.length]; }
      redraw(); tools();
    });
    // drawing with a finger, a pen or a mouse
    let drawing = null;
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.width * W]; };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      const p = at(e);
      if (cur.pen === 'eraser') { drawing = { erase: true }; erase(p); return; }
      snap(); drawing = { t: cur.pen, c: cur.col, s: cur.pen === 'marker' ? cur.size * 1.8 : cur.size, pts: [p] };
      cur.strokes.push(drawing.live = { t: drawing.t, c: drawing.c, s: drawing.s, p: '' });
      redraw(); dot(drawing);
    });
    cv.addEventListener('pointermove', e => {
      if (!drawing) return; const p = at(e);
      if (drawing.erase) return erase(p);
      const l = drawing.pts[drawing.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 4) return;
      drawing.pts.push(p); seg(drawing);
    });
    const up = () => { if (!drawing) return; if (!drawing.erase) { drawing.live.p = pack(simplify(drawing.pts)); redraw(); } drawing = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    addEventListener('resize', () => { if (!pad.hidden) size(); });
    function erase(p) {
      const r = 18, before = cur.strokes.length;
      const keep = cur.strokes.filter(s => !parse(s.p).some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < r + s.s / 2));
      if (keep.length !== before) { if (!drawing.snapped) { snap(); drawing.snapped = true; } cur.strokes = keep; redraw(); }
    }
  }
  const snap = () => { cur.hist.push(JSON.stringify(cur.strokes)); if (cur.hist.length > 80) cur.hist.shift(); cur.redo = []; };
  // Drop points that add nothing, so drawings stay small
  function simplify(pts) { if (pts.length < 3) return pts; const o = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const l = o[o.length - 1]; if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) >= 7) o.push(pts[i]); } o.push(pts[pts.length - 1]); return o; }
  function ctx() { const cv = pad.querySelector('canvas'), g = cv.getContext('2d'), k = cv.width / W; g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = g.lineJoin = 'round'; return g; }
  function style(g, s, i, n) {
    g.globalAlpha = s.t === 'marker' ? .55 : 1; g.lineWidth = s.s;
    g.strokeStyle = s.t === 'rainbow' ? hueAt(i, n) : s.c;
    g.shadowBlur = s.t === 'glow' ? s.s * 1.2 : 0; g.shadowColor = s.c;
  }
  function seg(d) {
    const g = ctx(), p = d.pts, n = p.length; style(g, d, n, 60);
    g.beginPath(); const a = p[n - 3] || p[n - 2], b = p[n - 2], c = p[n - 1];
    g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2); g.stroke();
  }
  function dot(d) { const g = ctx(); style(g, d, 0, 1); g.beginPath(); g.moveTo(d.pts[0][0], d.pts[0][1]); g.lineTo(d.pts[0][0] + .1, d.pts[0][1]); g.stroke(); }
  function redraw() {
    const cv = pad.querySelector('canvas'), g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    pad.querySelector('.skPaper').style.background = cur.bg || '';
    const c2 = ctx();
    for (const s of cur.strokes) {
      const pts = parse(s.p); if (!pts.length) continue;
      if (s.t === 'rainbow') { for (let i = 1; i < pts.length; i++) { style(c2, s, i, pts.length); c2.beginPath(); c2.moveTo(pts[i - 1][0], pts[i - 1][1]); c2.lineTo(pts[i][0], pts[i][1]); c2.stroke(); } if (pts.length === 1) { style(c2, s, 0, 1); c2.beginPath(); c2.moveTo(pts[0][0], pts[0][1]); c2.lineTo(pts[0][0] + .1, pts[0][1]); c2.stroke(); } continue; }
      style(c2, s, 0, 1); c2.stroke(new Path2D(pathD(pts)));
    }
    c2.globalAlpha = 1; c2.shadowBlur = 0;
  }
  function size() {
    const st = pad.querySelector('.skStage'), paper = pad.querySelector('.skPaper'), cv = pad.querySelector('canvas');
    const aw = st.clientWidth - 16, ah = st.clientHeight - 16, r = cur.ratio;
    const w = Math.max(120, Math.min(aw, ah / r)), h = w * r;
    paper.style.width = w + 'px'; paper.style.height = h + 'px';
    const gh = pad.querySelector('.skGhost'); if (gh) gh.style.transform = `scale(${w / cur.ghostW})`;
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    redraw();
  }
  function tools() {
    pad.querySelectorAll('[data-pen]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pen === cur.pen));
    pad.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.size === cur.size));
    pad.querySelectorAll('[data-col]').forEach(b => b.setAttribute('aria-pressed', b.dataset.col === cur.col));
    pad.querySelector('.skSizes').style.setProperty('--sc', cur.col);
    pad.querySelector('[data-act=undo]').disabled = !cur.hist.length; pad.querySelector('[data-act=redo]').disabled = !cur.redo.length;
    pad.querySelector('.skPaperBtn').hidden = cur.mode === 'page';
  }
  // mode: 'box' (a drawing box), 'page' (behind a page), 'ai' (sketch a layout)
  function open(mode, target, ratio, onDone) {
    if (!pad) build();
    const old = mode === 'page' ? (target.sketch || {}) : mode === 'box' ? (target || {}) : {};
    cur = { mode, target, ratio: ratio || old.ratio || 1, strokes: JSON.parse(JSON.stringify(old.strokes || [])), bg: old.bg || '', hist: [], redo: [], pen: 'pen', size: SIZES[mode === 'ai' ? 0 : 1], col: mode === 'page' ? '#ffffff' : mode === 'ai' ? '#1c1b19' : '#ff5d8f', onDone };
    if (mode === 'page' && !/^(pulse|glass)$/.test(state.theme) && !/night|dark|oled|deep/.test(state.pal || '')) cur.col = '#2f5bea';
    pad.querySelector('.skTitle').textContent = { box: 'Draw your box', page: 'Draw on your page', ai: 'Sketch your app' }[mode];
    pad.querySelector('.skHint').textContent = { box: 'Draw anything! It goes in your box.', page: 'Your drawing goes behind everything on this page.', ai: 'Draw boxes where things go and write what each one is, like “map”, “score” or “vote”. The AI builds it for real.' }[mode];
    pad.querySelector('.skAI').hidden = mode !== 'ai'; pad.querySelector('.skDone').style.visibility = mode === 'ai' ? 'hidden' : '';
    const guide = pad.querySelector('.skGuide'); guide.classList.toggle('ghost', mode === 'page');
    if (mode === 'page') { const scr = $('screen'), c = scr.cloneNode(true); c.removeAttribute('id'); c.querySelector('.bgfx')?.remove(); c.querySelectorAll('.secTools,.sizePick,.swatches,.grip').forEach(n => n.remove()); c.style.width = scr.clientWidth + 'px'; c.style.height = scr.clientHeight + 'px'; c.classList.add('skGhost'); guide.replaceChildren(c); cur.ghostW = scr.clientWidth; }
    else guide.innerHTML = mode === 'ai' ? '<i></i><i></i><i></i>' : '';
    pad.classList.toggle('dark', mode === 'page');
    pad.querySelector('.skPaper').classList.toggle('page', mode === 'page');
    if (mode === 'page') { const scr = $('screen'), cs = getComputedStyle(scr); pad.querySelector('.skPaper').style.setProperty('--pg', cs.backgroundColor); pad.querySelector('.skPaper').style.setProperty('--pgi', cs.backgroundImage); }
    pad.hidden = false; document.documentElement.classList.add('skOpen');
    requestAnimationFrame(() => { size(); tools(); });
  }
  function close(keep) {
    pad.hidden = true; document.documentElement.classList.remove('skOpen');
    if (keep && cur.onDone) cur.onDone({ strokes: cur.strokes.filter(s => s.p), ratio: +cur.ratio.toFixed(3), bg: cur.bg || '' }, cur);
  }
  // A picture of the sketch, for the AI to look at
  function toJpeg(sk) {
    const w = 480, h = Math.round(w * sk.ratio), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const k = w / W; g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = g.lineJoin = 'round';
    for (const s of sk.strokes) { const pts = parse(s.p); if (!pts.length) continue; g.lineWidth = Math.max(4, s.s); g.strokeStyle = s.c === '#ffffff' ? '#888' : (s.t === 'rainbow' ? '#333' : s.c); g.stroke(new Path2D(pathD(pts))); }
    return c.toDataURL('image/jpeg', .7);
  }
  const ratioOf = x => { const w = wOf(x), h = hOf(x); return +(h * 150 / (w * 82)).toFixed(3); };
  return { svg, open, toJpeg, ratioOf };
})();

// ---------- The Drawing box ----------
TYPES.sketch = {
  mount(el, x, scr) {
    let k = '';
    return {
      update(x) {
        const key = JSON.stringify([x.strokes, x.bg, x.ratio, scr.mode]); if (key === k) return; k = key;
        const has = x.strokes && x.strokes.length;
        el.style.setProperty('--skbg', x.bg || '');
        el.innerHTML = has ? Sketch.svg(x) : `<button type="button" class="skEmpty">${scr.mode === 'edit' ? '✍️ Tap to draw' : '✍️'}</button>`;
        const b = el.querySelector('.skEmpty'); if (b) b.onclick = e => { e.stopPropagation(); if (scr.mode === 'edit') drawBox(x.id); };
      },
      click() { if (scr.mode === 'edit' && !((findSec(x.id) || x).strokes || []).length) drawBox(x.id); }
    };
  }
};
NAME.sketch = 'Drawing'; CARD.add('sketch'); MINW.sketch = 1;
SHOWONLY.add('sketch');
BASEFIELDS.sketch = [['strokes', 'Your drawing', 'sketch']];
function drawBox(id) {
  const x = findSec(id); if (!x) return;
  Sketch.open('box', x, x.strokes && x.strokes.length ? x.ratio : Sketch.ratioOf(x), sk => { const y = findSec(id); if (!y) return; checkpoint(); Object.assign(y, sk); editor.refresh(); save(true); markDid('add'); if ($('wEdit') && !$('wEdit').hidden) EditPanel.draw(); });
}
// Draw behind a whole page
function drawPage() {
  const s = cur(), scr = $('screen');
  Sketch.open('page', s, +(scr.clientHeight / scr.clientWidth).toFixed(3) || 2, sk => { checkpoint(); s.sketch = sk.strokes.length ? sk : undefined; editor.refresh(); save(true); markDid('look'); toast(sk.strokes.length ? 'Your drawing is on this page!' : 'Drawing removed.'); });
}
// Sketch a layout and let the AI build it
function drawLayout() {
  Sketch.open('ai', null, 1.6, sk => {
    if (!sk.strokes.length) return toast('Draw something first!');
    if (!AI.on) return toast('The AI helper is resting right now. Try the toolbar instead.');
    openPanel('aiSide', true);
    talk('Build my sketch: make the boxes I drew, in the same places and sizes, using the words I wrote in them.', Sketch.toJpeg(sk));
  });
}
// The edit panel gets a "Draw again" button for drawings
(() => {
  const draw = EditPanel.draw.bind(EditPanel);
  EditPanel.draw = function () {
    draw(); const x = findSec(this.id), box = $('wEdit') && $('wEdit').firstChild; if (!x || !box) return;
    box.querySelectorAll('[data-sketchf]').forEach(b => b.onclick = () => drawBox(x.id));
  };
})();
// Toolbar: the Sketch menu
// A box that opens a hidden page (only reachable by tapping that box)
function addHiddenPageBox() {
  checkpoint(); const b = mkSec('card', { emoji: '🔒', title: 'Tap to find out more', text: 'This box opens a hidden page.', w: 2 }); placeSec(b);
  EditPanel.setTap(b, 'own'); const pg = scrById(b.tap.to); pg.title = 'More'; render(); save();
  toast('Added a box with a hidden page. Tap 🔒 More at the top to add things to it.'); EditPanel.open(b.id);
}
{ const pages = TOOLS.find(g => g.l === 'Pages'); if (pages) pages.items.splice(2, 0, { e: '🔒', l: 'Box with a hidden page', d: 'A page that only opens when you tap this box', run: addHiddenPageBox }); }
// Toolbar: the Photos menu
function addPhoto(how) { checkpoint(); const b = mkSec('image', { h: 1 }); placeSec(b); render(); save(); checkEmpty(); setTimeout(() => how === 'cam' ? pickFile(b.id, true) : how === 'dev' ? pickFile(b.id, false) : PhotoPick.open(b.id, 'set'), 60); }
TOOLS.splice(1, 0, { e: '📷', l: 'Photos', items: [
  { e: '📷', l: 'Insert photo', d: 'Camera, your device or search', run: () => addPhoto() },
  { e: '📸', l: 'Take a photo', d: 'Use the camera', run: () => addPhoto('cam') },
  { e: '🖼️', l: 'From my device', d: 'A photo you already have', run: () => addPhoto('dev') },
  { e: '🔎', l: 'Search pictures', d: 'Find a free photo of anything', run: () => addPhoto('find') },
  { e: '🎞️', l: 'Swipe photos', d: 'Photos you swipe through', t: 'carousel', pick: true }] });
TOOLS.splice(1, 0, { e: '✍️', l: 'Sketch', items: [
  { e: '✍️', l: 'Drawing box', d: 'Draw anything in a box', t: 'sketch', w: 2, draw: true },
  { e: '🌟', l: 'Drawn sticker', d: 'Your drawing, no box around it', t: 'sketch', w: 2, p: { st: 'clear' }, draw: true },
  { e: '🔘', l: 'Drawn button', d: 'Draw it, then tap ✏️ to pick where it goes', t: 'sketch', w: 1, p: { tap: { do: 'page' } }, draw: true },
  { e: '🖌️', l: 'Draw on this page', d: 'A drawing behind everything', run: drawPage },
  { e: '🪄', l: 'Sketch my app', d: 'Draw a layout, the AI builds it', run: drawLayout }] });
renderTools();
