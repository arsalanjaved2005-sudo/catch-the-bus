// Make every box your own: an edit panel for any box (words, numbers, colour, style, size,
// spacing, corners, animation and what happens when it is tapped), full-screen boxes, pop-ups,
// boxes with their own screen, swiping between pages, and inserting photos (camera, device or search).
// Loaded after builder.js and uses its helpers (state, findSec, editor, checkpoint, save, toast...).
'use strict';

// ---------- Look of one box: style, spacing, corners, animation, colour ----------
// Boxes that only show something open full screen when tapped (unless you pick another tap).
const SHOWONLY = new Set(['ring', 'quote', 'clock', 'leader', 'stat', 'card', 'image', 'weather', 'wxnow', 'chart', 'air', 'daylight', 'rule', 'text', 'carousel', 'iss', 'quakes']);
const NOFULL = new Set(['empty', 'space', 'button', 'sticker', 'hero']);
const Style = {
  apply(wrap, x, scr) {
    const d = wrap.dataset;
    for (const k of ['st', 'pad', 'rad', 'anim']) { if (x[k]) d[k] = x[k]; else delete d[k]; }
    if (x.color && !['map', 'sticker'].includes(x.type)) wrap.style.setProperty('--wc', x.color); else wrap.style.removeProperty('--wc');
    const tap = x.tap && x.tap.do;
    wrap.classList.toggle('tapGo', !!tap && tap !== 'full');
    wrap.classList.toggle('tapFull', scr.mode !== 'edit' && (tap === 'full' || (!tap && SHOWONLY.has(x.type))));
    // a small ⤢ on boxes you play with, to open them full screen
    let fb = wrap.querySelector(':scope > .wFullBtn');
    const wantBtn = scr.mode !== 'edit' && !scr.isFull && !tap && !SHOWONLY.has(x.type) && !NOFULL.has(x.type) && CARD.has(x.type);
    if (wantBtn && !fb) { fb = document.createElement('button'); fb.type = 'button'; fb.className = 'wFullBtn'; fb.setAttribute('aria-label', 'Full screen'); fb.textContent = '⤢'; fb.onclick = e => { e.stopPropagation(); Full.open(findSec(x.id) || x, scr); }; wrap.append(fb); }
    else if (!wantBtn && fb) fb.remove();
    let ti = wrap.querySelector(':scope > .wTapI');
    const wantI = tap && tap !== 'full' && !scr.isFull;
    if (wantI && !ti) { ti = document.createElement('i'); ti.className = 'wTapI'; wrap.append(ti); }
    if (ti) { if (!wantI) ti.remove(); else ti.textContent = { page: '›', own: '›', pop: 'ⓘ', link: '↗' }[tap] || '›'; }
  }
};

// ---------- What happens when a box is tapped in the finished app ----------
const NOTAP = 'button, a, input, textarea, select, label, [contenteditable="true"], .leaflet-container, .mapEl, .gMap, .wCar, .noTap, .wFullBtn';
const Tap = {
  run(e, x, scr, wrap) {
    if (scr.swiped || e.target.closest(NOTAP)) return;
    const t = x.tap || {};
    if (t.do === 'page' || t.do === 'own') { if (t.to && scrById(t.to)) scr.go(t.to); else toast('This box goes nowhere yet.'); }
    else if (t.do === 'pop') Pop.open(t, x, scr);
    else if (t.do === 'link') { if (/^https?:\/\//i.test(t.url || '')) window.open(t.url, '_blank', 'noopener'); else toast('This box has no link yet.'); }
    else if (t.do === 'full' || (!t.do && SHOWONLY.has(x.type))) Full.open(x, scr);
  }
};

// ---------- A box full screen ----------
const Full = {
  open(x, scr) {
    this.close(scr);
    const ov = document.createElement('div'); ov.className = 'wFull';
    ov.innerHTML = `<header><b>${esc(x.label || x.title || x.question || NAME[x.type] || '')}</b><button type="button" class="wX" aria-label="Close">✕</button></header><div class="wFullBody"></div>`;
    scr.el.append(ov);
    const wrap = document.createElement('div'); wrap.className = `sec s-${x.type} card isFull`; wrap.dataset.w = 4; ov.querySelector('.wFullBody').append(wrap);
    const copy = JSON.parse(JSON.stringify(x)); copy.w = 4;
    const was = scr.isFull; scr.isFull = true;
    let i = null;
    try { i = TYPES[x.type].mount(wrap, copy, scr); i.update(copy); Style.apply(wrap, Object.assign({}, copy, { tap: null }), scr); } catch (err) { console.warn(err); }
    scr.isFull = was;
    requestAnimationFrame(() => ov.classList.add('on'));
    const close = () => this.close(scr);
    ov.querySelector('.wX').onclick = e => { e.stopPropagation(); close(); };
    scr._full = { ov, i };
  },
  close(scr) { const f = scr._full; if (!f) return; scr._full = null; try { f.i && f.i.destroy && f.i.destroy(); } catch {} f.ov.remove(); }
};

// ---------- Pop-up message ----------
const Pop = {
  open(t, x, scr) {
    const ov = document.createElement('div'); ov.className = 'wPop';
    ov.innerHTML = `<div class="wPopCard"><div class="e">${esc(t.emoji || x.emoji || '💡')}</div><b>${esc(t.title || x.label || x.title || '')}</b><p>${esc(t.text || 'Write your pop-up words in ✏️ Edit.')}</p><button type="button">OK</button></div>`;
    scr.el.append(ov); requestAnimationFrame(() => ov.classList.add('on'));
    ov.onclick = e => { if (e.target === ov || e.target.tagName === 'BUTTON') { e.stopPropagation(); ov.remove(); } };
  }
};

// ---------- Swipe sideways to the next page ----------
const NOSWIPE = '.noSwipe, .fdItem, .fdBar, .leaflet-container, .mapEl, .gMap, input, textarea, select, [contenteditable="true"], .wFull, .wPop, .wCar, .wWheel';
const Swipe = {
  order() { return state.screens.filter(s => !s.own); },
  attach(scr) {
    let sx = 0, sy = 0, t0 = 0, ok = false;
    // in the editor, swipe on the page itself (not on a box, which you drag and edit)
    const start = (x, y, target) => { ok = !target.closest(NOSWIPE) && !(scr.mode === 'edit' && target.closest('.sec, .secTools, h1')); sx = x; sy = y; t0 = Date.now(); };
    const end = (x, y) => {
      if (!ok) return; ok = false;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - t0 > 900) return;
      scr.swiped = true; setTimeout(() => scr.swiped = false, 350);
      this.step(scr, dx < 0 ? 1 : -1);
    };
    scr.el.addEventListener('touchstart', e => { const p = e.touches[0]; if (e.touches.length === 1) start(p.clientX, p.clientY, e.target); else ok = false; }, { passive: true });
    scr.el.addEventListener('touchend', e => { const p = e.changedTouches[0]; end(p.clientX, p.clientY); }, { passive: true });
    scr.el.addEventListener('mousedown', e => start(e.clientX, e.clientY, e.target));
    scr.el.addEventListener('mouseup', e => end(e.clientX, e.clientY));
  },
  step(scr, d) {
    const s = scrById(scr.id); if (!s || s.own || scr._full) return;
    const list = this.order(), k = list.findIndex(q => q.id === s.id), n = list[k + d];
    if (!n) { if (list.length < 2) Tips.show(scr, 'pages1', 'Add a second page to swipe to it. Tap “+ Page”.', 1); scr.body.classList.remove('bump'); void scr.body.offsetWidth; scr.body.classList.add('bump'); return; }
    scr._dir = d; scr.go(n.id, true);
  },
  slide(scr, d) { if (!d) return; const b = scr.body; b.classList.remove('inL', 'inR'); void b.offsetWidth; b.classList.add(d > 0 ? 'inR' : 'inL'); }
};
Swipe.attach(previewer); Swipe.attach(editor);

// ---------- Page dots and first-time tips ----------
const Tips = {
  n(k) { try { return +localStorage.getItem('tip-' + k) || 0; } catch { return 9; } },
  show(scr, k, text, max = 3) {
    if (this.n(k) >= max) return; try { localStorage.setItem('tip-' + k, this.n(k) + 1); } catch {}
    scr.el.querySelector('.wTip')?.remove();
    const t = document.createElement('div'); t.className = 'wTip'; t.innerHTML = `<span>${text}</span><button type="button" aria-label="Got it">✕</button>`;
    t.querySelector('button').onclick = e => { e.stopPropagation(); t.remove(); try { localStorage.setItem('tip-' + k, 99); } catch {} };
    scr.el.append(t); setTimeout(() => t.classList.add('on'), 30); setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); }, 5200);
  }
};
(() => {
  const refresh = Screen.prototype.refresh;
  Screen.prototype.refresh = function () {
    refresh.call(this);
    const s = scrById(this.id); if (!s) return;
    const list = Swipe.order(), k = list.findIndex(q => q.id === s.id);
    let d = this.el.querySelector('.pgDots'); if (!d) { d = document.createElement('div'); d.className = 'pgDots'; this.el.append(d); d.onclick = e => { const b = e.target.closest('i'); if (b) { this._dir = +b.dataset.k > k ? 1 : -1; this.go(list[+b.dataset.k].id, true); } }; }
    d.hidden = list.length < 2 || k < 0;
    d.innerHTML = list.map((q, i) => `<i data-k="${i}" class="${i === k ? 'on' : ''}" title="${esc(q.title)}"></i>`).join('');
    // tips the first few times
    if (this.mode !== 'edit' && this._tipFor !== this.id) {
      this._tipFor = this.id;
      const tapBox = s.sections.find(x => (x.tap && x.tap.do) || SHOWONLY.has(x.type));
      setTimeout(() => {
        if (list.length > 1 && k >= 0) Tips.show(this, 'swipe', '👈 Swipe sideways for your next page 👉');
        else if (tapBox) Tips.show(this, 'tapbox', '👆 Tap a box to open it full screen');
      }, 700);
    }
    if (this.mode === 'edit' && sel && this._tipSel !== sel) { this._tipSel = sel; const x = findSec(sel); if (x && x.type !== 'empty') Tips.show(this, 'edit', 'Tap ✏️ to change anything: words, colour, size, and what a tap does (open a page, full screen, its own screen…)'); }
  };
})();
document.addEventListener('keydown', e => {
  if ($('preview').hidden || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowRight') Swipe.step(previewer, 1); else if (e.key === 'ArrowLeft') Swipe.step(previewer, -1);
  else if (e.key === 'Escape' && previewer._full) Full.close(previewer);
});

// ---------- Insert a photo: camera, this device, or search ----------
// Backup pictures: the main photo of matching Wikipedia articles
const wikiPics = (q, n) => fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${Math.min(20, n + 4)}&prop=pageimages&piprop=thumbnail|original&pithumbsize=500`)
  .then(r => r.ok ? r.json() : Promise.reject(r.status))
  .then(d => Object.values((d.query || {}).pages || {}).sort((a, b) => a.index - b.index).filter(p => p.original && /\.(jpe?g|png|webp)$/i.test(p.original.source))
    .map(p => ({ src: p.original.source, thumb: p.thumbnail ? p.thumbnail.source : '', title: p.title, by: 'Wikipedia', lic: '' })));
const PhotoPick = {
  id: null, mode: 'set',
  sheet() {
    let el = $('picSheet'); if (el) return el;
    el = document.createElement('div'); el.id = 'picSheet'; el.className = 'wSheetWrap'; el.hidden = true;
    el.innerHTML = `<div class="wSheet pic" role="dialog" aria-modal="true" aria-label="Insert a photo"><div class="wsHead"><b>📷 Insert a photo</b><button type="button" class="iconBtn wsX" aria-label="Close">✕</button></div>
      <div class="picWays"><button type="button" data-w="cam"><span>📸</span>Take a photo</button><button type="button" data-w="dev"><span>🖼️</span>From my device</button></div>
      <form class="picFind"><input placeholder="Search pictures, like “ocean” or “tiger”" aria-label="Search pictures" maxlength="80" enterkeyhint="search"><button class="primary" type="submit">Search</button></form>
      <div class="picRes"></div><p class="picNote">Pictures come from Openverse: free photos anyone can use. Their makers are named on your app.</p></div>`;
    document.body.append(el);
    el.onclick = e => { if (e.target === el) this.close(); };
    el.querySelector('.wsX').onclick = () => this.close();
    el.querySelector('[data-w=cam]').onclick = () => { this.close(); pickFile(this.cb || this.id, true); };
    el.querySelector('[data-w=dev]').onclick = () => { this.close(); pickFile(this.cb || this.id, false); };
    el.querySelector('.picFind').onsubmit = e => { e.preventDefault(); this.search(el.querySelector('.picFind input').value); };
    return el;
  },
  // open(id) fills a box; open(null, 'set', cb, words) hands the picture to cb(src, info) instead
  open(id, mode = 'set', cb, words) {
    this.id = id; this.mode = mode; this.cb = cb || null; const el = this.sheet(), x = id ? findSec(id) : (words ? { q: words } : null);
    el.querySelector('.picRes').innerHTML = ''; el.hidden = false;
    const q = el.querySelector('.picFind input'); q.value = x && (x.q || x.title || x.label) || '';
    if (q.value && q.value !== 'Photos') this.search(q.value); else if (!coarse) setTimeout(() => q.focus(), 50);
  },
  close() { const el = $('picSheet'); if (el) el.hidden = true; },
  async find(q, n = 12) {
    q = String(q || '').trim().slice(0, 80); if (!q) return [];
    const tries = [];
    if (AI.url) tries.push(() => fetch(`${AI.url}/pics?q=${encodeURIComponent(q)}&n=${n}&device=${encodeURIComponent(AI.device)}`).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => d.pics || []));
    tries.push(() => fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=${n}&mature=false`).then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(d => (d.results || []).map(p => ({ src: p.url, thumb: p.thumbnail, title: p.title || '', by: p.creator || '', lic: (p.license || '').toUpperCase() }))));
    tries.push(() => wikiPics(q, n));
    for (const t of tries) { try { const r = await t(); if (r.length) return r.slice(0, n); } catch {} }
    return [];
  },
  async search(q) {
    const res = $('picSheet').querySelector('.picRes'); if (!String(q).trim()) return;
    res.innerHTML = '<p class="picWait">Looking for pictures…</p>';
    const pics = await this.find(q);
    if (!pics.length) { res.innerHTML = "<p class=\"picWait\">No pictures found. Try another word, or take a photo.</p>"; return; }
    res.innerHTML = pics.map((p, k) => `<button type="button" data-k="${k}"><img alt="${esc(p.title)}" src="${esc(p.thumb || p.src)}" loading="lazy"></button>`).join('');
    res.querySelectorAll('button').forEach(b => b.onclick = () => { const p = pics[+b.dataset.k]; if (this.cb) { const cb = this.cb; this.close(); return cb(p.src, p); } const x = findSec(this.id); if (!x) return; checkpoint(); this.put(x, p.src, p.title, p); editor.refresh(); save(true); markDid('image'); if (this.mode === 'set') this.close(); else toast('Added! Pick more, or close.'); });
  },
  put(x, src, cap, p) {
    const credit = p && p.by ? `${p.by}${p.lic ? ' · CC ' + p.lic : ''}` : '';
    if (x.type === 'carousel' || this.mode === 'add') { x.pics = (x.pics || []).concat([{ src, alt: p && p.thumb || '', cap: clip(cap, 40), credit }]).slice(-12); }
    else { x.src = src; x.alt = p && p.thumb || ''; x.credit = credit; }
  },
  // The AI asks for a photo by words: fill it in with the first good picture.
  async fill(x) {
    if (!x || !x.q) return;
    const want = x.type === 'carousel' ? 5 : 1;
    if (x.type === 'image' ? x.src : (x.pics || []).length >= want) return;
    const pics = await this.find(x.q, Math.max(want, 4)); if (!pics.length) return;
    if (x.type === 'carousel') x.pics = pics.slice(0, want).map(p => ({ src: p.src, alt: p.thumb || '', cap: clip(p.title, 40), credit: p.by ? p.by + (p.lic ? ' · CC ' + p.lic : '') : '' }));
    else { const p = pics[0]; x.src = p.src; x.alt = p.thumb || ''; x.credit = p.by ? p.by + (p.lic ? ' · CC ' + p.lic : '') : ''; }
    editor.refresh(); save(true);
  }
};
// A picture that won't load falls back to its small copy
document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.dataset.alt && t.src !== t.dataset.alt) t.src = t.dataset.alt; }, true);

// ---------- The edit panel ----------
const F = (k, l, kind = 'text', opts) => [k, l, kind, opts];
const BASEFIELDS = {
  hero: [F('title', 'Title'), F('text', 'Small words'), F('emoji', 'Emoji', 'emoji')],
  text: [F('text', 'Words', 'long'), F('align', 'Line up', 'seg', [['', 'Left'], ['center', 'Middle']])],
  card: [F('emoji', 'Emoji', 'emoji'), F('title', 'Title'), F('text', 'Words', 'long')],
  check: [F('title', 'Title'), F('items', 'Things on the list', 'list')],
  poll: [F('question', 'Question'), F('options', 'Answers', 'list')],
  sticker: [F('emoji', 'Sticker', 'emoji')],
  timer: [F('label', 'Label'), F('secs', 'Seconds', 'num')],
  score: [F('label', 'Label'), F('step', 'Points per tap', 'num')],
  stat: [F('label', 'Label')],
  button: [F('label', 'Button words')],
  image: [F('src', 'Photo', 'photo')],
  ask: [F('title', 'Title'), F('emoji', 'Emoji', 'emoji'), F('prompt', 'What the AI should do', 'long'), F('placeholder', 'Hint in the typing box'), F('button', 'Button words')],
  weather: [F('title', 'Title'), F('place', 'City')], chart: [F('title', 'Title'), F('place', 'City')],
  wxnow: [F('place', 'City')], air: [F('place', 'City')], daylight: [F('place', 'City')],
  countdown: [F('label', 'What it counts to'), F('emoji', 'Emoji', 'emoji')]
};
const fieldsOf = t => (window.WIDGETS && WIDGETS.info[t] && WIDGETS.info[t].fields) || BASEFIELDS[t] || [];
const WEMO = ['💧', '🌍', '🔥', '⭐', '🏆', '📚', '🎯', '🚀', '🌲', '❤️', '⚡', '🎉', '🐶', '🍕', '😄', '🎵'];
const segHtml = (name, opts, v) => `<div class="wSeg${name.includes(' ') ? ' ' + name.split(' ')[1] : ''}" data-seg="${name.split(' ')[0]}">${opts.map(([k, l]) => `<button type="button" data-v="${esc(k)}" aria-pressed="${(v || '') === k}">${l}</button>`).join('')}</div>`;
const EditPanel = {
  id: null,
  open(id) { this.id = id; sel = id; editor.refresh(); this.draw(); },
  close() { this.id = null; const el = $('wEdit'); if (el) el.hidden = true; },
  el() {
    let el = $('wEdit'); if (el) return el;
    el = document.createElement('div'); el.id = 'wEdit'; el.className = 'wSheetWrap wSide'; el.hidden = true;
    el.innerHTML = '<div class="wSheet" role="dialog" aria-label="Edit this box"></div>';
    el.onclick = e => { if (e.target === el) this.close(); };
    document.body.append(el); return el;
  },
  draw() {
    const x = findSec(this.id); if (!x) return this.close();
    const el = this.el(), box = el.firstChild, keepScroll = el.hidden ? 0 : box.scrollTop;
    const t = x.tap || {}, mains = state.screens.filter(s => !s.own && s.id !== cur().id);
    const sizes = SIZES.filter(([, w]) => w >= (MINW[x.type] || 1));
    const field = ([k, l, kind, opts]) => {
      const v = x[k];
      if (kind === 'seg') return `<label class="wF"><span>${l}</span>${segHtml('f:' + k, opts, v)}</label>`;
      if (kind === 'pick') return `<label class="wF"><span>${l}</span><select data-k="${k}">${opts.map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(([ov, ol]) => `<option value="${esc(ov)}"${ov === v ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
      if (kind === 'long') return `<label class="wF"><span>${l}</span><textarea data-k="${k}" rows="3" maxlength="500">${esc(v)}</textarea></label>`;
      if (kind === 'list') return `<label class="wF"><span>${l} <small>one per line</small></span><textarea data-k="${k}" data-list="1" rows="4">${esc((v || []).join('\n'))}</textarea></label>`;
      if (kind === 'emoji') return `<label class="wF"><span>${l}</span><div class="wEmo"><input data-k="${k}" value="${esc(v)}" maxlength="8">${WEMO.map(e => `<button type="button" data-emo="${k}">${e}</button>`).join('')}</div></label>`;
      if (kind === 'sketch') return `<div class="wF"><span>${l}</span><button type="button" class="wBtnRow" data-sketchf="1">✍️ ${x.strokes && x.strokes.length ? 'Draw again' : 'Start drawing'}</button></div>`;
      if (kind === 'photo') return `<div class="wF"><span>${l}</span><button type="button" class="wBtnRow" data-photo="set">${x.src ? '🔄 Change photo' : '📷 Insert photo'}</button></div>`;
      if (kind === 'pics') return `<div class="wF"><span>${l}</span><div class="wPics">${(x.pics || []).map((p, i) => `<span><img alt="" src="${esc(p.alt || p.src)}"><button type="button" data-rmpic="${i}" aria-label="Remove">✕</button></span>`).join('')}<button type="button" class="add" data-photo="add">＋</button></div></div>`;
      return `<label class="wF"><span>${l}</span><input data-k="${k}" ${kind === 'num' ? 'inputmode="decimal" data-num="1"' : ''} value="${esc(v ?? '')}" maxlength="120"></label>`;
    };
    box.innerHTML = `<div class="wsHead"><b>✏️ ${esc(NAME[x.type] || 'Box')}</b><button type="button" class="iconBtn wsX" aria-label="Close">✕</button></div>
      ${fieldsOf(x.type).map(field).join('')}
      <p class="wH">When tapped</p>${segHtml('tap wrap3', [['', 'Nothing'], ['full', 'Full screen'], ['page', 'Go to page'], ['own', '🔒 Hidden page'], ['pop', 'Pop-up'], ['link', 'Link']], t.do)}
      ${t.do === 'page' ? `<div class="wF"><select data-tap="to"><option value="">Pick a page…</option>${mains.map(s => `<option value="${s.id}"${t.to === s.id ? ' selected' : ''}>${esc(s.title)}</option>`).join('')}<option value="+new">＋ A new page</option></select></div>` : ''}
      ${t.do === 'own' ? `<div class="wF"><button type="button" class="wBtnRow" data-goown="1">📄 Open the hidden page to add boxes</button><small class="wNote">Only this box opens it. It is not in the tabs or swipes, and it has a Back button.</small></div>` : ''}
      ${t.do === 'pop' ? `<label class="wF"><span>Pop-up words</span><textarea data-tap="text" rows="2" maxlength="300">${esc(t.text)}</textarea></label>` : ''}
      ${t.do === 'link' ? `<label class="wF"><span>Web address</span><input data-tap="url" value="${esc(t.url)}" placeholder="https://…" inputmode="url"></label>` : ''}
      ${x.type === 'sticker' || x.type === 'space' ? '' : `<p class="wH">Colour</p><div class="wSw"><button type="button" data-c="" class="none" aria-label="No colour">✕</button>${['#4cc9f0', '#3ddc97', '#ffd23f', '#ff8a5b', '#ff5d8f', '#a99bff', ...SWATCH].map(c => `<button type="button" data-c="${c}" style="background:${c}" aria-pressed="${x.color === c}" aria-label="Colour"></button>`).join('')}</div>`}
      <p class="wH">Style</p>${segHtml('st', [['', 'No box'], ['solid', 'Box'], ['glass', 'Glass'], ['grad', 'Gradient'], ['outline', 'Outline']], x.st === 'clear' ? '' : x.st)}
      <p class="wH">Size</p><div class="wSeg wrap" data-seg="size">${sizes.map(([l, w, h]) => `<button type="button" data-w="${w}" data-h="${h}" aria-pressed="${wOf(x) === w && hOf(x) === h}">${l}</button>`).join('')}</div>
      <p class="wH">Spacing</p>${segHtml('pad', [['tight', 'Tight'], ['', 'Normal'], ['roomy', 'Roomy']], x.pad)}
      <p class="wH">Corners</p>${segHtml('rad', [['sq', 'Sharp'], ['', 'Normal'], ['round', 'Round']], x.rad)}
      <p class="wH">Animation</p>${segHtml('anim', [['', 'None'], ['pop', 'Pop in'], ['bounce', 'Bounce'], ['glow', 'Glow'], ['float', 'Float']], x.anim)}
      <button type="button" class="primary wDone">Done</button>`;
    el.hidden = false; box.scrollTop = keepScroll;
    const changed = (redraw) => { editor.refresh(); save(); if (redraw) this.draw(); };
    box.querySelector('.wsX').onclick = box.querySelector('.wDone').onclick = () => this.close();
    box.querySelectorAll('[data-k]').forEach(inp => {
      inp.addEventListener('focus', () => checkpoint());
      inp.addEventListener('input', () => { const k = inp.dataset.k; x[k] = inp.dataset.list ? inp.value.split('\n').map(s => s.trim()).filter((s, i, a) => s || i < a.length - 1).slice(0, 20) : inp.dataset.num ? (inp.value.trim() === '' ? '' : +inp.value.replace(/[^\d.-]/g, '') || 0) : inp.value; if (k === 'title' && x.type === 'hero' && cur() === home()) { state.name = x.title; $('projName').value = x.title; } changed(); });
    });
    box.querySelectorAll('[data-emo]').forEach(b => b.onclick = () => { checkpoint(); x[b.dataset.emo] = b.textContent; changed(true); });
    box.querySelectorAll('[data-photo]').forEach(b => b.onclick = () => PhotoPick.open(x.id, b.dataset.photo));
    box.querySelectorAll('[data-rmpic]').forEach(b => b.onclick = () => { checkpoint(); x.pics.splice(+b.dataset.rmpic, 1); changed(true); });
    box.querySelectorAll('.wSeg[data-seg] button[data-v]').forEach(b => b.onclick = () => {
      const seg = b.parentNode.dataset.seg, v = b.dataset.v; checkpoint();
      if (seg === 'tap') this.setTap(x, v);
      else if (seg.startsWith('f:')) x[seg.slice(2)] = v;
      else if (v) x[seg] = v; else delete x[seg];
      changed(true);
    });
    box.querySelectorAll('[data-seg=size] button').forEach(b => b.onclick = () => { setSize(x.id, +b.dataset.w, +b.dataset.h); this.draw(); });
    box.querySelectorAll('.wSw button').forEach(b => b.onclick = () => { checkpoint(); x.color = b.dataset.c || null; changed(true); markDid('color'); });
    const sel2 = box.querySelector('[data-tap=to]');
    if (sel2) sel2.onchange = () => { checkpoint(); let v = sel2.value; if (v === '+new') { const ns = addScreen(x.label || x.title || undefined); v = ns.id; renderScreens(); } x.tap = Object.assign({}, x.tap, { to: v || null }); changed(true); };
    box.querySelectorAll('[data-tap=text],[data-tap=url]').forEach(inp => { inp.addEventListener('focus', () => checkpoint()); inp.addEventListener('input', () => { x.tap = Object.assign({}, x.tap, { [inp.dataset.tap]: inp.value }); save(); }); });
    const go = box.querySelector('[data-goown]'); if (go) go.onclick = () => { this.close(); editor.go(x.tap.to); };
  },
  // "Its own screen": a page just for this box, opened by tapping it (not in the tabs or swipes)
  setTap(x, v) {
    if (!v) { delete x.tap; return; }
    const t = Object.assign({}, x.tap, { do: v });
    if (v === 'own') {
      let s = t.own && scrById(t.own);
      if (!s) {
        s = blankScreen(x.label || x.title || x.question || NAME[x.type]); s.own = x.id;
        const big = Object.assign(JSON.parse(JSON.stringify(x)), { id: uid(), w: 4, ht: 1 }); delete big.tap;
        s.sections = [big, mkSec('card', { emoji: x.emoji || '💡', title: 'More about this', text: 'Write more here. People see this screen when they tap the box.' }), mkSec('button', { label: 'Back', to: 'back' })];
        state.screens.push(s); renderScreens();
      }
      t.own = s.id; t.to = s.id;
    }
    if (v === 'page' && t.own && t.to === t.own) t.to = null;
    x.tap = t;
  }
};
// Edit a box: double-tap it in the editor too
$('screen').addEventListener('dblclick', e => { const w = e.target.closest('.sec'); if (w && !e.target.closest('[contenteditable="true"], input, textarea, .secTools')) EditPanel.open(w.dataset.id); });
