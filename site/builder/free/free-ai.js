// Free design: the AI designer. The student says what they want in plain words; the AI helper
// (worker/ POST /design, same daily limits as the builder) sends back changes, which are made here.
// One AI turn is one undo step.
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const F = () => window.FD;
  const chat = []; // { who: 'me' | 'ai', text }
  let busy = false;

  // ---------- Panel ----------
  const panel = $('fAi'), ed = $('ed');
  function openAi(focus = true) {
    panel.hidden = false; ed.classList.add('aiOpen'); $('fAiBtn').classList.add('on');
    if (!chat.length) say('ai', `Hi! Tell me what to make and I’ll design it. Try “a page about sharks with a big title, a photo and a quiz”. ${F() && F().sel.length ? 'I can also change the thing you picked.' : ''}`);
    chips(); note(); dispatchEvent(new Event('resize'));
    if (focus && !coarse) setTimeout(() => $('aiIn').focus(), 50);
  }
  function closeAi() { panel.hidden = true; ed.classList.remove('aiOpen'); $('fAiBtn').classList.remove('on'); dispatchEvent(new Event('resize')); }
  $('fAiBtn').onclick = () => panel.hidden ? openAi() : closeAi();
  $('aiX').onclick = closeAi;
  function say(who, text, extra, noLog) {
    if (!noLog) chat.push({ who, text });
    const d = document.createElement('div'); d.className = 'aiMsg ' + who; d.textContent = text;
    if (extra) d.append(extra);
    $('aiMsgs').append(d); $('aiMsgs').scrollTop = 1e6; return d;
  }
  function chips() {
    const f = F(); if (!f || !f.doc) return;
    const picked = f.sel.map(f.byId).filter(Boolean), empty = !f.page().els.length;
    const list = picked.length ? ['Make this bigger', 'Make it pop with a gradient', 'Change the font to something fun', 'Make it a button to a new page', 'Line these up neatly']
      : empty ? ['Design this page for me', 'Make a page about my favourite animal', 'A dashboard with live weather and goals', 'A poster for my club']
      : ['Make it look cooler', 'Make it dark mode', 'Add live weather', 'Add a photo', 'Add a page with a button to it'];
    $('aiChips').innerHTML = list.map(c => `<button type="button" class="aiChip">${esc(c)}</button>`).join('');
    $('aiChips').querySelectorAll('button').forEach(b => b.onclick = () => { if (b.textContent === 'Design this page for me' || b.textContent === 'Make a page about my favourite animal') { $('aiIn').value = b.textContent === 'Design this page for me' ? 'Design this page for me: ' : 'Make a page about '; $('aiIn').focus(); } else send(b.textContent); });
  }
  function note() {
    const f = F(); if (!f || !f.doc) return; const n = f.sel.length;
    $('aiSelNote').textContent = n ? `Working on the ${n === 1 ? 'thing' : n + ' things'} you picked` : '';
    $('aiLeft').textContent = AI.left != null ? `${AI.left} left today` : '';
  }
  // keep the chips and the "picked" note fresh
  new MutationObserver(() => { if (!panel.hidden) { chips(); note(); } }).observe($('fFmt'), { childList: true });

  $('aiForm').onsubmit = e => { e.preventDefault(); send($('aiIn').value); };
  $('aiIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send($('aiIn').value); } });
  // talk instead of typing, where the browser can
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) { $('aiMic').hidden = false; $('aiMic').onclick = () => { const r = new SR(); r.lang = navigator.language || 'en-US'; r.onresult = ev => { $('aiIn').value = ev.results[0][0].transcript; send($('aiIn').value); }; r.onerror = () => F().toast('I couldn’t hear that. Try typing.'); $('aiMic').classList.add('on'); r.onend = () => $('aiMic').classList.remove('on'); r.start(); }; }

  // ---------- What the AI sees ----------
  const plain = h => String(h || '').replace(/<br\s*\/?>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
  function brief(e) {
    const o = { id: e.id, kind: e.kind, x: e.x, y: e.y, w: e.w, h: e.h };
    if (e.rot) o.rot = e.rot;
    if (e.kind === 'shape') o.shape = e.shape;
    if (e.kind === 'text' || e.kind === 'shape') { const t = plain(e.html); if (t) o.text = t.slice(0, 160); Object.assign(o, { font: e.font, size: e.size, color: e.color }); if (e.bold) o.bold = true; if (e.fill && e.fill !== 'none') o.fill = e.fill; if (e.align !== 'left') o.align = e.align; }
    if (e.kind === 'image') { o.photo = e.credit ? 'a photo' : (e.src ? 'a picture' : 'empty picture box'); }
    if (e.kind === 'widget') { o.wt = e.wt; const d = Object.assign({}, e.d); delete d.id; delete d.type; delete d.pics; o.settings = JSON.stringify(d).slice(0, 200); o.look = e.look; }
    if (e.link) o.link = e.link;
    if (e.lock) o.lock = true;
    return o;
  }
  function snapshot() {
    const f = F(), d = f.doc, cur = f.page();
    const bg = b => b.type === 'grad' ? `gradient ${b.c1} to ${b.c2}` : b.type === 'image' ? 'a photo' : b.c;
    return {
      name: d.name, W: d.size.w, H: d.size.h, size: d.size.k, current: cur.id, selected: f.sel,
      pages: d.pages.map(p => p.id === cur.id ? { id: p.id, name: p.title, background: bg(p.bg || {}), things: p.els.map(brief) } : { id: p.id, name: p.title, background: bg(p.bg || {}), things: p.els.length + ' things', words: p.els.map(e => plain(e.html)).filter(Boolean).join(' / ').slice(0, 200) })
    };
  }

  // ---------- Talking to the AI ----------
  async function send(text) {
    text = String(text || '').trim(); if (!text || busy) return;
    const f = F(); if (!f || !f.doc) return;
    f.stopEdit();
    const history = chat.slice(-6);
    $('aiIn').value = ''; say('me', text);
    if (!AI.on) { say('ai', 'The AI designer isn’t switched on right now. You can still design everything with the tools at the top!'); return; }
    busy = true; $('aiGo').disabled = true; panel.classList.add('busy');
    const wait = say('ai', '✨ Designing…', null, true); wait.classList.add('wait');
    try {
      const r = await AI.post('/design', { message: text, design: snapshot(), history });
      wait.remove();
      const did = apply(r.ops || []);
      const undo = document.createElement('button'); undo.type = 'button'; undo.className = 'aiUndo'; undo.textContent = '↩ Undo this';
      undo.onclick = () => { F().undo(); undo.remove(); };
      say('ai', r.reply || (did ? 'Done!' : 'Hmm, I wasn’t sure what to change. Try saying it another way.'), did ? undo : null);
    } catch (e) {
      wait.remove();
      say('ai', e.code === 'limit' ? 'You’ve used all your AI turns for today. They come back tomorrow! You can keep designing with the tools.' : e.code === 'not_set_up' ? 'The AI isn’t set up yet.' : e.code === 'busy' ? 'Lots of people are using the AI right now. Try again in a minute.' : 'I couldn’t reach the AI. Check the internet and try again.');
    } finally { busy = false; $('aiGo').disabled = false; panel.classList.remove('busy'); note(); chips(); }
  }

  // ---------- Making the changes ----------
  const KEEP = ['font', 'size', 'color', 'bold', 'italic', 'under', 'strike', 'align', 'valign', 'lh', 'ls', 'caps', 'tshadow', 'fill', 'stroke', 'sw', 'dash', 'rad', 'pad', 'shape', 'fit', 'filter', 'rot', 'op', 'shadow', 'lock', 'look', 'accent', 'link', 'flipX', 'flipY'];
  const SHAPES = ['rect', 'round', 'ellipse', 'pill', 'triangle', 'diamond', 'star', 'hex', 'arrow', 'heart', 'bubble', 'burst', 'line', 'arrowline'];
  const parse = s => { if (!s) return {}; if (typeof s === 'object') return s; try { const o = JSON.parse(s); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const isCol = v => typeof v === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|none|transparent)$/i.test(v.trim());
  const fillOk = v => isCol(v) || (v && typeof v === 'object' && Array.isArray(v.g) && v.g.length === 2 && v.g.every(isCol));
  const clean = h => String(h || '').replace(/<\/?(script|style|iframe|object|embed|link|meta|img|a)[^>]*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '');
  function setProps(e, p, map) {
    for (const k of KEEP) {
      if (!(k in p)) continue; let v = p[k];
      if (['color', 'stroke'].includes(k) && !isCol(v)) continue;
      if (k === 'fill' && !fillOk(v)) continue;
      if (k === 'font' && !F().FONTS.includes(v)) continue;
      if (k === 'shape' && (e.kind !== 'shape' || !SHAPES.includes(v))) continue;
      if (['size', 'lh', 'ls', 'sw', 'rad', 'pad', 'rot', 'op'].includes(k)) { v = Number(v); if (!Number.isFinite(v)) continue; }
      if (k === 'size') v = Math.max(6, Math.min(400, Math.round(v)));
      if (k === 'op') v = Math.max(0.05, Math.min(1, v));
      if (k === 'link') { if (!v || !v.do) { delete e.link; continue; } if (v.do === 'page') v = { do: 'page', to: map[v.to] || v.to }; else if (v.do === 'url') { if (!/^https?:\/\//.test(v.url || '')) continue; v = { do: 'url', url: String(v.url).slice(0, 300) }; } else if (['next', 'back'].includes(v.do)) v = { do: v.do }; else continue; }
      if (v === false || v === '' || v == null) delete e[k]; else e[k] = v;
    }
    for (const k of ['x', 'y', 'w', 'h']) if (k in p && Number.isFinite(Number(p[k]))) e[k] = Math.round(Number(p[k]));
    if ('html' in p) e.html = clean(p.html);
  }
  function fit(e) { const S = F().doc.size; e.w = Math.max(10, Math.min(e.w, S.w * 1.5)); e.h = Math.max(10, Math.min(e.h, S.h * 1.5)); e.x = Math.max(-e.w / 2, Math.min(e.x, S.w - e.w / 2)); e.y = Math.max(-e.h / 2, Math.min(e.y, S.h - e.h / 2)); }
  async function photoFor(q, set) { const pics = await F().find(q, 6); if (pics.length) { set(pics[0]); F().changed(); } else F().toast(`I couldn’t find a photo of “${q}”.`); }

  function apply(ops) {
    const f = F(), d = f.doc; if (!ops.length) return false;
    f.check();
    const map = {}; // ids the AI made up -> real ids
    const pageOf = id => d.pages.find(p => p.id === (map[id] || id)) || null;
    const find = id => f.byId(map[id] || id);
    const newEls = []; let goTo = null;
    // pages first, so links can point at them
    for (const o of ops) if (o.op === 'addPage') { const p = f.newPage(String(o.name || '').slice(0, 30) || null, f.clone(f.page().bg)); d.pages.push(p); if (o.id) map[o.id] = p.id; }
    for (const o of ops) {
      try {
        if (o.op === 'add') {
          const pg = (o.page && pageOf(o.page)) || f.page(), p = parse(o.props), kind = ['text', 'shape', 'image', 'widget'].includes(o.kind) ? o.kind : 'text';
          let e;
          if (kind === 'widget') {
            const wt = f.WTYPES[o.wt] ? o.wt : null; if (!wt) continue;
            e = f.mk('widget', { wt, d: Object.assign(f.wDefaults(wt), parse(o.wprops), { id: f.uid(), type: wt }), look: 'pulse' });
          } else e = f.mk(kind, kind === 'shape' ? { shape: 'round' } : {});
          e.x = Math.round(+o.x || 0); e.y = Math.round(+o.y || 0); e.w = Math.round(+o.w || 200); e.h = Math.round(+o.h || 100);
          if (o.html && kind !== 'image' && kind !== 'widget') e.html = clean(o.html);
          setProps(e, p, map); fit(e);
          pg.els.push(e); newEls.push(e); if (o.id) map[o.id] = e.id;
          if (kind === 'image' && o.pic) photoFor(o.pic, ph => { e.src = ph.src; e.credit = ph.by || ''; });
          if (pg.id !== f.page().id) goTo = goTo || pg.id;
        } else if (o.op === 'change') {
          const e = find(o.id); if (!e) continue;
          setProps(e, parse(o.props), map); fit(e);
          if (e.kind === 'widget' && o.wprops) Object.assign(e.d, parse(o.wprops), { id: e.d.id, type: e.d.type });
        } else if (o.op === 'remove') {
          for (const p of d.pages) p.els = p.els.filter(e => e.id !== (map[o.id] || o.id));
        } else if (o.op === 'order') {
          for (const p of d.pages) { const i = p.els.findIndex(e => e.id === (map[o.id] || o.id)); if (i < 0) continue; const [e] = p.els.splice(i, 1); const at = o.how === 'front' ? p.els.length : o.how === 'back' ? 0 : Math.max(0, Math.min(p.els.length, i + (o.how === 'up' ? 1 : -1))); p.els.splice(at, 0, e); }
        } else if (o.op === 'bg') {
          const pg = (o.page && pageOf(o.page)) || f.page();
          if (o.pic) { const dim = Math.max(0, Math.min(80, +o.dim || 0)) / 100; pg.bg = Object.assign({}, pg.bg, { dim }); photoFor(o.pic, ph => { pg.bg = { type: 'image', src: ph.src, dim }; }); }
          else if (isCol(o.color) && isCol(o.color2)) pg.bg = { type: 'grad', c1: o.color, c2: o.color2, a: +o.angle || 160 };
          else if (isCol(o.color)) pg.bg = { type: 'color', c: o.color };
        } else if (o.op === 'renamePage') { const pg = pageOf(o.page); if (pg && o.name) pg.title = String(o.name).slice(0, 30); }
        else if (o.op === 'clearPage') { const pg = (o.page && pageOf(o.page)) || f.page(); pg.els = []; }
        else if (o.op === 'goPage') { const pg = pageOf(o.page); if (pg) goTo = pg.id; }
        else if (o.op === 'name') { if (o.name) d.name = String(o.name).slice(0, 40); }
      } catch (err) { console.warn('AI change skipped', o, err); }
    }
    if (goTo) f.goPage(goTo);
    f.select(newEls.length === 1 && f.page().els.includes(newEls[0]) ? [newEls[0].id] : f.sel.filter(id => f.byId(id)));
    f.redraw();
    return true;
  }

  // From the start screen: describe it, and the AI designs a new app
  $('fhAi').onsubmit = e => {
    e.preventDefault(); const t = $('fhAiIn').value.trim(); if (!t) { $('fhAiIn').focus(); return; }
    const sz = (document.querySelector('.fhSize .on') || {}).dataset?.sz || 'laptop';
    F().newDesign(sz); $('fhAiIn').value = ''; openAi(false); send('Design my app: ' + t);
  };
  // open the panel once for anyone new, so they see the AI is there
  addEventListener('load', () => { try { if (F() && F().open && !localStorage.getItem('fd-ai-seen') && innerWidth > 900) { localStorage.setItem('fd-ai-seen', '1'); openAi(false); } } catch {} });
  window.FDAI = { open: openAi, send, apply };
})();
