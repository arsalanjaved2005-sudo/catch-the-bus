// ---------- "Make it yourself": boxes and whole pages the AI writes itself ----------
// The builder's AI can now pick, for each request, between:
//   1. the ready-made boxes (fast and polished),
//   2. a brand-new box it writes itself (its own little app: a GPA calculator, a countdown with confetti, a quiz…),
//   3. a whole page it designs from scratch (like a slide or a landing screen).
// The person can let the AI pick, or choose one. The AI's code runs in a locked sandbox (an iframe with
// sandbox="allow-scripts" and no access to the builder, the person's saved apps, cookies or other sites).
// A box can still keep its own data, ask for the location, fetch fresh public data and ask the AI, through
// a small messenger (window.box inside the sandbox) that the builder answers.
// Loaded after widgets.js and before builder.js, which merges this box type in with the others.
'use strict';
(function () {
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const W = window.WIDGETS || (window.WIDGETS = { types: {}, info: {}, defaults: {}, minCols: {}, sizes: {}, tools: [] });
  const ROW = 150, GAP = 10;                 // a box row is about this tall in the sandbox
  const errs = new Map();                    // box id -> the last error its code showed (not saved)
  const busy = new Set();                    // box ids the AI is working on right now
  const steps = new Map();                   // box id -> what the box's waiting card says right now
  const frames = new Map();                  // iframe window -> { id, scr }
  const parts = new Map();                   // box id -> the part the person picked to change (not saved)
  const inEditor = () => typeof state !== 'undefined' && !!state && typeof editor !== 'undefined';
  const fx = id => (typeof findSec === 'function' && findSec(id)) || null;

  // ----- what runs inside the sandbox, before the AI's code -----
  const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src data: blob: https:; media-src data: blob: https:; connect-src 'none'; form-action 'none'";
  function bridge(id, data, size, page) {
    return `(function(){var ID=${JSON.stringify(id)},P=parent,n=0,wait={};
function send(t,d,ms){return new Promise(function(ok,no){var k=++n;wait[k]={ok:ok,no:no};P.postMessage({cx:ID,t:t,k:k,d:d},'*');setTimeout(function(){if(wait[k]){delete wait[k];no(new Error('No answer'))}},ms||45000)})}
addEventListener('message',function(e){var m=e.data;if(m&&m.cxp!=null&&e.source===P)return pick(m.cxp);if(!m||m.cxr==null||e.source!==P)return;var w=wait[m.cxr];if(!w)return;delete wait[m.cxr];m.ok?w.ok(m.data):w.no(new Error(m.err||'Could not get it'))});
var sv=null;window.box={data:${JSON.stringify(data || {}).replace(/</g, '\\u003c')},size:${JSON.stringify(size)},page:${page ? 'true' : 'false'},
save:function(o){this.data=o;clearTimeout(sv);sv=setTimeout(function(){P.postMessage({cx:ID,t:'save',d:o},'*')},200)},
where:function(){return send('where')},get:function(u){return send('get',String(u))},feed:function(k,o){return send('feed',{kind:k,opts:o||{}})},ask:function(q){return send('ask',String(q))},
readPdf:function(f){return new Promise(function(ok,no){if(!f||!/pdf$/i.test(f.type||f.name))return no(new Error('Pick a PDF file'));if(f.size>4e6)return no(new Error('That PDF is too big (4 MB max)'));var r=new FileReader();r.onload=function(){ok(send('pdf',r.result,130000))};r.onerror=function(){no(new Error('Could not open that file'))};r.readAsDataURL(f)})}};
var errs=0;function report(m){if(errs++<3)P.postMessage({cx:ID,t:'err',d:String(m).slice(0,300)},'*')}
addEventListener('error',function(e){if(e.target&&e.target!==window&&e.target.tagName)return;report((e.message||'Something broke')+(e.lineno?' (line '+(e.lineno-1)+')':''))},true);
addEventListener('unhandledrejection',function(e){var r=e.reason;if(r&&/No answer|Could not get|limit|offline/i.test(r.message||''))return;report('Promise: '+(r&&r.message||r))});
// Pick a part: hover (or tap on a phone) shows a blue frame round a part; a click picks it and tells the builder which part.
var pk=0,hl=null;
function pick(on){pk=!!on;if(!hl){hl=document.createElement('div');hl.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;border:3px solid #5ac8fa;border-radius:6px;background:rgba(90,200,250,.12);display:none';document.documentElement.appendChild(hl)}hl.style.display='none';document.documentElement.style.cursor=pk?'crosshair':''}
function show(el){var r=el.getBoundingClientRect();Object.assign(hl.style,{display:'block',left:r.left-3+'px',top:r.top-3+'px',width:r.width+6+'px',height:r.height+6+'px'})}
// where the part sits, like "div.card > button:nth-of-type(2)", so the AI can find it in its code
function path(el){var p=[];while(el&&el!==document.body&&p.length<5){var s=el.tagName.toLowerCase(),sib=[].filter.call(el.parentNode.children,function(c){return c.tagName===el.tagName});if(el.id)s+='#'+el.id;else if(el.classList[0])s+='.'+el.classList[0];if(sib.length>1)s+=':nth-of-type('+(sib.indexOf(el)+1)+')';p.unshift(s);el=el.parentElement}return p.join(' > ')}
var real=function(t){return t&&t.nodeType===1&&t!==document.body&&t!==document.documentElement&&t!==hl};
addEventListener('mouseover',function(e){if(pk&&real(e.target))show(e.target)},true);
// while picking, the box's own buttons don't run: the first tap or click only picks
['pointerdown','mousedown'].forEach(function(t){addEventListener(t,function(e){if(pk){e.preventDefault();e.stopImmediatePropagation()}},true)});
addEventListener('click',function(e){if(!pk)return;e.preventDefault();e.stopImmediatePropagation();var t=e.target;if(!real(t))return;show(t);pk=0;document.documentElement.style.cursor='';
P.postMessage({cx:ID,t:'pick',d:{tag:t.tagName.toLowerCase(),text:(t.innerText||t.alt||t.placeholder||t.getAttribute('aria-label')||'').trim().slice(0,60),path:path(t),html:t.outerHTML.slice(0,150)}},'*')},true);
addEventListener('keydown',function(e){if(pk&&e.key==='Escape'){pick(0);P.postMessage({cx:ID,t:'pick',d:null},'*')}},true);
window.alert=function(m){console.log(m)};window.confirm=function(){return true};window.prompt=function(){return ''};
addEventListener('load',function(){setTimeout(function(){var b=document.body;if(b&&!b.innerText.trim()&&!b.querySelector('canvas,svg,img,video,button,input'))report('The box is blank: nothing showed up');P.postMessage({cx:ID,t:'ready'},'*')},400)});
})();`;
  }
  function lookVars(scr) {
    const el = scr && scr.el ? scr.el : document.body, cs = getComputedStyle(el);
    const v = k => cs.getPropertyValue(k).trim();
    const bg = v('--sBg') || '#0b0d12', ink = v('--sInk') || '#f2f4f8';
    const dark = (() => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(bg); if (!m) return 1; const [r, g, b] = m.slice(1).map(x => parseInt(x, 16)); return (r * 299 + g * 587 + b * 114) / 1000 < 128 ? 1 : 0; })();
    return { accent: v('--accent') || '#5ac8fa', aInk: v('--aInk') || '#0b0d12', bg, card: v('--card') || '#141820', ink, dim: v('--sDim') || '#8a93a8', line: v('--cLine') || '#232a3a', dark, font: cs.fontFamily || 'Inter, system-ui, sans-serif' };
  }
  function doc(x, scr, L) {
    const data = mine(x.id), size = { w: x.full ? 4 : Math.min(4, x.w || 4), h: x.full ? 0 : Math.min(3, x.ht || 2) };
    const font = L.font.replace(/"/g, "'");
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>${bridge(x.id, data, size, !!x.full)}</script>` +
      `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Inter+Tight:wght@600;700;800&display=swap">` +
      `<style>:root{--accent:${L.accent};--aInk:${L.aInk};--bg:${L.bg};--card:${L.card};--ink:${L.ink};--dim:${L.dim};--line:${L.line};--dark:${L.dark};--font:${font};--head:'Inter Tight',${font};color-scheme:${L.dark ? 'dark' : 'light'}}` +
      `*{box-sizing:border-box}html{height:100%}html,body{margin:0;min-height:100%;background:${x.full ? 'var(--bg)' : 'transparent'};color:var(--ink);font-family:var(--font);-webkit-tap-highlight-color:transparent}button{font:inherit}</style></head><body>${x.html || ''}</body></html>`;
  }
  const mine = id => { try { return JSON.parse(localStorage.getItem('cx-' + id) || '{}'); } catch { return {}; } };
  const keep = (id, v) => { try { const s = JSON.stringify(v); if (s.length < 100000) localStorage.setItem('cx-' + id, s); } catch {} };

  // ----- the messenger: the sandbox asks, the builder answers -----
  const quota = new Map(); // box id -> recent fetch times (so one box can't use up the day's live data)
  function allowFetch(id) { const now = Date.now(), l = (quota.get(id) || []).filter(t => now - t < 600000); if (l.length >= 40) return false; l.push(now); quota.set(id, l); return true; }
  let lastPlace = null;
  function where() {
    return new Promise(ok => {
      if (lastPlace) return ok(lastPlace);
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(p => { lastPlace = { lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), city: '' }; ok(lastPlace); }, () => ok(null), { timeout: 9000, maximumAge: 600000 });
    });
  }
  const aiPost = async (path, body, ms = 30000) => {
    const url = String(window.AI_URL || '').replace(/\/+$/, ''); if (!url) throw Object.assign(new Error('off'), { code: 'off' });
    const dev = (typeof AI !== 'undefined' && AI.device) || 'anon';
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: dev, ...body }), signal: ctl.signal });
      let d = {}; try { d = await r.json(); } catch {}
      if (!r.ok) throw Object.assign(new Error(d.error || 'http'), { code: d.error || 'http' });
      return d;
    } catch (e) { if (!e.code) e.code = e.name === 'AbortError' ? 'slow' : 'offline'; throw e; } finally { clearTimeout(t); }
  };
  addEventListener('message', async e => {
    const f = frames.get(e.source), m = e.data;
    if (!f || !m || m.cx !== f.id) return;
    const reply = (ok, data, err) => { try { e.source.postMessage({ cxr: m.k, ok, data, err }, '*'); } catch {} };
    if (m.t === 'err') { errs.set(f.id, m.d); f.inst && f.inst.flag(); return; }
    if (m.t === 'ready') return;
    if (m.t === 'pick') { f.inst.picked(m.d); return; }
    if (m.t === 'save') { keep(f.id, m.d); return; }
    try {
      if (m.t === 'where') return reply(true, await where());
      if (m.t === 'get' || m.t === 'feed') {
        if (!allowFetch(f.id)) return reply(false, null, 'Too many refreshes: wait a few minutes');
        if (m.t === 'get') { const d = await aiPost('/feed', { kind: 'get', url: m.d }); return reply(true, d.body); }
        const o = (m.d && m.d.opts) || {}, k = String(m.d && m.d.kind || '');
        if (!['sports', 'news', 'topic', 'prices', 'daily', 'rss'].includes(k)) return reply(false, null, 'Unknown feed');
        const d = await aiPost('/feed', { kind: k, team: o.team, topic: o.topic, q: o.q, symbols: o.symbols, range: o.range, what: o.what, link: o.url || o.link });
        return reply(true, d);
      }
      if (m.t === 'pdf') return reply(true, (await aiPost('/ask', { pdf: String(m.d), appName: state ? state.name : '' }, 125000)).answer);
      if (m.t === 'ask') {
        if (f.scr && f.scr.mode === 'edit') return reply(true, 'The AI answers here when you try your app.');
        const a = typeof AI !== 'undefined' && AI.ask ? await AI.ask('Answer the question in a friendly, short way for a kid.', String(m.d).slice(0, 400)) : 'The AI is not on here.';
        return reply(true, a);
      }
    } catch (err) { reply(false, null, err.code === 'limit' ? 'limit: try again tomorrow' : err.code === 'too_big' ? 'That file is too big' : 'offline'); }
  });

  // ----- the box type -----
  W.types.custom = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="cxFrame"><iframe class="cxIf" title="${E(x.title || 'Your own box')}" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="eager"></iframe><div class="cxWait"><span class="cxSpark">✨</span><b></b><small></small></div></div>`;
      const ifr = el.querySelector('iframe'), wait = el.querySelector('.cxWait');
      let key = '', ro = null, shield = null, bar = null;
      const inst = {
        flag() { this.update(fx(x.id) || x); },
        update(xx) {
          x = xx;
          const L = lookVars(scr), k = JSON.stringify([x.html, x.full, x.w, x.ht, L.accent, L.bg, L.card, L.ink]);
          const making = busy.has(x.id);
          el.classList.toggle('cxBusy', making); el.classList.toggle('cxFull', !!x.full);
          wait.hidden = !(making || !x.html);
          wait.querySelector('b').textContent = making ? (x.html ? 'Changing it…' : x.full ? 'Designing your page…' : 'Making your box…') : 'Nothing here yet';
          wait.querySelector('small').textContent = making ? steps.get(x.id) || (x.web ? 'Looking things up and writing the code. This can take up to a minute.' : 'Writing the code. This takes a few seconds.') : 'Tell the AI helper what this box should do.';
          size();
          if (k !== key) { key = k; if (x.html) { ifr.srcdoc = doc(x, scr, L); errs.delete(x.id); } else ifr.removeAttribute('srcdoc'); }
          frames.set(ifr.contentWindow, { id: x.id, scr, inst });
          if (scr.mode === 'edit') tools();
        },
        // The sandbox says which part was picked (or null when picking was stopped with Esc).
        picked(d) {
          el.classList.remove('cxPick'); bar && (bar.dataset.sig = ''); tools();
          if (!d || typeof d !== 'object') { parts.delete(x.id); return; }
          const s = v => String(v ?? '').slice(0, 150); // the sandbox's code is the AI's: trust only short text
          const p = { tag: s(d.tag).slice(0, 12), text: s(d.text).slice(0, 60), path: s(d.path), html: s(d.html) };
          p.name = partName(p); parts.set(x.id, p);
          Custom.askChange(x.id, p);
        },
        destroy() { ro && ro.disconnect(); frames.delete(ifr.contentWindow); }
      };
      function size() {
        if (x.full) {
          const body = scr.body && scr.body.parentNode;
          const set = () => { const h = body ? body.clientHeight : 700; ifr.style.height = Math.max(420, h - (scr.mode === 'edit' ? 84 : 0)) + 'px'; };
          set(); if (!ro && body && window.ResizeObserver) { ro = new ResizeObserver(set); ro.observe(body); }
        } else { const h = Math.min(3, Math.max(1, x.ht || 2)); ifr.style.height = (h * ROW + (h - 1) * GAP) + 'px'; }
      }
      // In the editor a clear sheet sits on top, so a tap picks the box instead of playing with it.
      function tools() {
        if (!shield) {
          shield = document.createElement('div'); shield.className = 'cxShield'; el.querySelector('.cxFrame').append(shield);
          bar = document.createElement('div'); bar.className = 'cxBar'; el.append(bar);
          bar.addEventListener('click', ev => {
            const b = ev.target.closest('button'); if (!b) return; ev.stopPropagation();
            const a = b.dataset.a, xx = fx(x.id) || x;
            if (a === 'play') { el.classList.toggle('cxPlay'); b.textContent = el.classList.contains('cxPlay') ? '✋ Done' : '▶ Use it'; }
            if (a === 'change') Custom.askChange(xx.id);
            // 🎯 Pick a part: lift the clear sheet and tell the sandbox to start (or stop) picking
            if (a === 'part') { const on = !el.classList.contains('cxPick'); el.classList.remove('cxPlay'); el.classList.toggle('cxPick', on); ifr.contentWindow.postMessage({ cxp: on ? 1 : 0 }, '*'); bar.dataset.sig = ''; tools(); }
            if (a === 'fix') Custom.make({ id: xx.id, error: errs.get(xx.id) || 'It does not work right. Look for anything broken and fix it.' });
            if (a === 'fresh') Custom.make({ id: xx.id, refresh: true });
            if (a === 'back') Custom.older(xx.id);
          });
        }
        const xx = fx(x.id) || x, err = errs.get(xx.id), n = (xx.versions || []).length, making = busy.has(xx.id);
        const picking = el.classList.contains('cxPick');
        const sig = [!!err, n, xx.web, making, el.classList.contains('cxPlay'), picking].join();
        if (bar.dataset.sig === sig) return; bar.dataset.sig = sig;
        bar.innerHTML = making ? '' : (err ? `<span class="cxErr" title="${E(err)}">Something broke</span><button type="button" data-a="fix" class="cxGo">🩹 Fix it</button>` : '') +
          `<button type="button" data-a="change">✨ Change it</button>` +
          `<button type="button" data-a="part" title="Point at one part of the box, then say what to change in it">${picking ? '✋ Stop picking' : '🎯 Change one part'}</button>` + (err ? '' : `<button type="button" data-a="fix">🩹 Fix it</button>`) +
          (xx.web ? `<button type="button" data-a="fresh" title="Look the info up again">🔄 Update info</button>` : '') +
          (n ? `<button type="button" data-a="back" title="Go back to the version before">↶ Older</button>` : '') +
          `<button type="button" data-a="play">${el.classList.contains('cxPlay') ? '✋ Done' : '▶ Use it'}</button>`;
        el.classList.toggle('cxBroken', !!err);
      }
      inst.update(x);
      return inst;
    }
  };
  // "the “Start” button", "the heading", "the picture": what the person sees in the AI box
  const KIND = { button: 'button', a: 'link', img: 'picture', input: 'typing box', textarea: 'typing box', select: 'menu', ul: 'list', ol: 'list', li: 'list item', table: 'table', svg: 'drawing', canvas: 'drawing', p: 'text', span: 'text', label: 'text' };
  const partName = p => { const k = /^h\d$/.test(p.tag) ? 'heading' : KIND[p.tag] || 'part'; return p.text ? `the “${p.text.slice(0, 30)}” ${k}` : `the ${k}`; };
  W.info.custom = { name: 'Your own box', e: '✨', d: 'A box the AI makes just for you', minCols: 1, fields: [['title', 'Name']] };
  W.defaults.custom = { title: 'Your own box', html: '' };
  W.minCols.custom = 1; W.sizes.custom = 4;

  // ----- making, changing and fixing (only in the main builder) -----
  const HOW = [['auto', '🤖', 'AI picks'], ['boxes', '🧩', 'Ready boxes'], ['box', '✨', 'New box'], ['page', '🖼️', 'Whole page']];
  const HOWTIP = { auto: 'The AI picks: a ready-made box, a box it makes itself, or a whole page.', boxes: 'Only the ready-made boxes. Fast and they work with live info.', box: 'The AI makes a brand-new box just for you (a calculator, a countdown, a quiz…).', page: 'The AI designs a whole page from scratch, like a slide.' };
  let how = (() => { try { return localStorage.getItem('sb-how') || 'auto'; } catch { return 'auto'; } })();
  if (!HOW.some(h => h[0] === how)) how = 'auto';
  const NEAR = /\b(near ?(me|by|here)|nearby|around (me|here)|close to me|my (area|city|town|neighbou?rhood)|local|in my)\b/i;

  const Custom = window.Custom = {
    left: null,
    get how() { return how; },
    setHow(v) { how = v; try { localStorage.setItem('sb-how', v); } catch {} paintHow(); },
    isCustom: id => { const x = id && fx(id); return !!(x && x.type === 'custom'); },
    errorOf: id => errs.get(id) || '',
    // Ask the AI helper to change a custom box: select it and put the cursor in the AI box.
    // With a picked part, the AI box asks about that part; without one, any old pick is forgotten.
    askChange(id, part) {
      if (!part) parts.delete(id);
      if (typeof sel !== 'undefined') { sel = id; render(); }
      if (typeof openPanel === 'function') openPanel('aiSide', true);
      const i = document.getElementById('askInput'); if (i) { i.placeholder = part ? `What should I change about ${part.name}?` : 'How should I change this box? (e.g. "make it blue")'; setTimeout(() => i.focus(), 80); }
    },
    older(id) {
      const x = fx(id); if (!x || !(x.versions || []).length) return;
      checkpoint(); const v = x.versions.pop(); x.html = v.html; if (v.title) x.title = v.title; errs.delete(id);
      render(); save(); toast('Back to the version before.');
    },
    // opts: { mode: 'box'|'page', what, w, h, name, page }  for something new,
    //       { id, change | error | refresh }                 to change, fix or refresh a box that's there.
    async make(opts) {
      if (!inEditor()) return;
      if (typeof AI === 'undefined' || !AI.on) { say('Making your own box needs the AI helper, which is not on right now. You can still add ready-made boxes from ➕ Add.', 'bot miss'); return false; }
      if (busy.size >= 2) { toast('Wait a moment: I am still making the last one.'); return false; }
      let x, isNew = !opts.id, pg = null;
      checkpoint();
      if (isNew) {
        const mode = opts.mode === 'page' ? 'page' : 'box';
        x = mkSec('custom', { title: mode === 'page' ? (opts.name || 'My page') : 'Your own box', what: String(opts.what || '').slice(0, 1200) });
        if (mode === 'page') {
          x.full = 1; x.w = 4;
          const c = cur(), emptyNow = !c.sections.some(y => y.type !== 'empty');
          if (emptyNow) { pg = c; c.sections = [x]; if (opts.name) c.title = cap(String(opts.name).slice(0, 30)); }
          else { pg = addScreen(String(opts.name || 'My page').slice(0, 30)); pg.sections = [x]; editor.hist = []; state.cur = pg.id; }
          sel = x.id;
        } else {
          if (opts.w) x.w = clamp(Math.round(opts.w), 1, 4); if (opts.h) x.ht = clamp(Math.round(opts.h), 1, 3); else x.ht = 2;
          const p = opts.page && scrById(opts.page);
          if (p && p !== cur()) { p.sections.push(x); } else placeSec(x);
          pg = p || cur();
        }
        if (NEAR.test(x.what)) x.web = 1;
      } else {
        x = fx(opts.id); if (!x) { undoStack.pop(); return false; }
      }
      // a picked part goes with this change only, and its blue frame comes off
      const part = !isNew && opts.change && parts.get(x.id); parts.delete(x.id);
      for (const [w, f] of frames) if (f.id === x.id) try { w.postMessage({ cxp: 0 }, '*'); } catch {}
      busy.add(x.id); glow.add(x.id); render(); save();
      const prev = { html: x.html || '', title: x.title };
      const text = opts.change || opts.what || x.what || '';
      const wantsPlace = NEAR.test(text) || NEAR.test(x.what || '');
      const place = wantsPlace ? await where() : null;
      const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; } })();
      const L = lookVars(editor);
      const step = t => { steps.set(x.id, t); for (const f of frames.values()) if (f.id === x.id) f.inst.update(fx(x.id) || x); };
      const t0 = Date.now(), tick = setInterval(() => { const n = Math.round((Date.now() - t0) / 1000); if (n >= 5) step(`Still working… ${n}s (bigger boxes can take a minute or two)`); }, 1000);
      const req = {
        mode: x.full ? 'page' : 'box', what: x.what || text, html: isNew ? '' : prev.html,
        change: part ? `${String(opts.change).slice(0, 300)}\nOnly change this one part: ${part.name}, at "${part.path}" (its code starts: ${part.html}). Keep everything else exactly the same.` : opts.change || '', error: opts.error || '', refresh: !!opts.refresh,
        w: x.w || 4, h: x.ht || 2, appName: state.name,
        look: { theme: state.theme, dark: !!L.dark, accent: L.accent },
        where: { ...(place || {}), tz },
        history: state.chat.slice(-5).map(m => ({ who: m.who.split(' ')[0], text: m.text }))
      };
      try {
        const go = () => aiPost('/make', req, 300000); // the Worker may take 150s and retry once, so wait longer than that
        // one quiet retry when the AI was busy or the line dropped, before telling the person
        const d = await go().catch(e => ['busy', 'ai_error', 'offline', 'http'].includes(e.code) ? (step('The AI was busy, trying again…'), new Promise(ok => setTimeout(ok, 3000)).then(go)) : Promise.reject(e));
        if (typeof d.left === 'number') Custom.left = d.left;
        busy.delete(x.id); steps.delete(x.id); clearInterval(tick);
        const xx = fx(x.id);
        if (!xx) return false; // the box was deleted while the AI worked
        if (!d.html) { if (isNew) removeNew(xx); else render(); say(d.reply || "Hmm, that didn't work. Try saying it another way.", 'bot miss'); paintHow(); return false; }
        if (!isNew && prev.html) { xx.versions = (xx.versions || []).concat([prev]).slice(-5); }
        xx.html = d.html;
        if (d.title && !opts.error && !opts.refresh) xx.title = d.title;
        if (d.emoji) xx.emoji = d.emoji;
        if (isNew && !xx.full) { if (d.w) xx.w = clamp(d.w, 1, 4); if (d.h) xx.ht = clamp(d.h, 1, 3); }
        if (xx.full && d.title && isNew && pg && !opts.name) pg.title = cap(d.title.slice(0, 30));
        if (d.searched) xx.web = 1;
        if (opts.change) xx.what = (xx.what ? xx.what + '\nThen: ' : '') + String(opts.change).slice(0, 300);
        errs.delete(xx.id); glow.add(xx.id); sel = xx.id;
        render(); save();
        const extra = Custom.left != null && Custom.left <= 5 ? ` (${Custom.left} new boxes or fixes left today)` : '';
        say((d.reply || (isNew ? (xx.full ? 'I designed your page!' : 'I made your box!') : 'Done!')) + extra, 'bot', { btns: true });
        markDid && markDid('ai'); paintHow();
        return true;
      } catch (e) {
        busy.delete(x.id); steps.delete(x.id); clearInterval(tick);
        const xx = fx(x.id);
        if (isNew && xx) removeNew(xx); else render();
        if (e.code === 'limit') say("You've made all your own boxes for today. Tomorrow you get more! Ready-made boxes from ➕ Add still work.", 'bot miss');
        else if (e.code === 'not_set_up') say("Making your own box isn't switched on yet.", 'bot miss');
        else say(MISS[e.code] || MISS.ai_error, 'bot miss');
        paintHow();
        return false;
      }
    }
  };
  // Say what really went wrong, so "too slow" isn't blamed for everything.
  const MISS = {
    slow: 'The AI took too long on that one. Try again, or ask for a smaller change.',
    offline: "I couldn't reach the AI. Check the internet and try again.",
    busy: 'The AI is very busy right now. Try again in a minute.',
    ai_error: 'The AI had a hiccup. Try again in a minute.',
    no_credit: "The AI is switched off for now (its account needs topping up). Ready-made boxes from ➕ Add still work.",
    too_big: 'That box is too big for me to change. Try making a new, smaller box.'
  };
  function removeNew(x) {
    // take the waiting box back out (and its page, if we made one for it)
    for (const s of state.screens) {
      if (!s.sections.includes(x)) continue;
      s.sections = s.sections.filter(y => y !== x);
      if (x.full && !s.sections.length && s !== home()) { state.screens = state.screens.filter(q => q !== s); if (state.cur === s.id) state.cur = home().id; }
      else if (!s.sections.length) s.sections = [emptySec(), emptySec()];
    }
    if (sel === x.id) sel = null;
    undoStack.pop(); editor.reset(); render(); save();
  }
  // After the AI helper answers, it may ask for its own boxes or pages: make them one after another.
  Custom.fromOps = async function (ops) {
    const list = (ops || []).filter(o => o && (o.op === 'custom' || o.op === 'customPage') && String(o.what || '').trim()).slice(0, 2);
    for (const o of list) await Custom.make(o.op === 'customPage' ? { mode: 'page', what: o.what, name: o.name } : { mode: 'box', what: o.what, w: o.w, h: o.h });
    return list.length;
  };

  // ----- "How should the AI build it?" under the AI helper -----
  function paintHow() {
    const row = document.getElementById('howRow'); if (!row) return;
    row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.h === how)));
    const tip = document.getElementById('howTip');
    if (tip) tip.textContent = HOWTIP[how] + (how !== 'boxes' && Custom.left != null ? ` ${Custom.left} new boxes, pages or fixes left today.` : '');
  }
  function init() {
    if (!document.getElementById('ask') || typeof TOOLS === 'undefined') return;
    const wrap = document.createElement('div'); wrap.className = 'howWrap';
    wrap.innerHTML = `<p class="howQ">How should the AI build it?</p><div id="howRow" class="howRow" role="group" aria-label="How should the AI build it">${HOW.map(([k, e, l]) => `<button type="button" data-h="${k}" aria-pressed="false"><span aria-hidden="true">${e}</span>${l}</button>`).join('')}</div><p id="howTip" class="howTip"></p>`;
    const ask = document.getElementById('ask'); ask.parentNode.insertBefore(wrap, ask);
    wrap.querySelectorAll('button').forEach(b => b.onclick = () => { Custom.setHow(b.dataset.h); const i = document.getElementById('askInput'); if (i) { i.placeholder = b.dataset.h === 'page' ? 'Describe the page, e.g. "a page about my soccer team"' : b.dataset.h === 'box' ? 'Describe the box, e.g. "a GPA calculator"' : 'Tell me your idea, in any words'; if (!coarse) i.focus(); } });
    paintHow();
    // ➕ Add also has "Make your own"
    TOOLS.unshift({ e: '✨', l: 'Make your own', items: [
      { e: '✨', l: 'New box by AI', d: 'Say what it does; the AI makes it', run: () => { Custom.setHow('box'); openPanel('aiSide', true); const i = document.getElementById('askInput'); i.placeholder = 'What should your new box do? e.g. "a GPA calculator"'; i.focus(); } },
      { e: '🖼️', l: 'Whole page by AI', d: 'The AI designs a full screen, like a slide', run: () => { Custom.setHow('page'); openPanel('aiSide', true); const i = document.getElementById('askInput'); i.placeholder = 'What should the page be about?'; i.focus(); } },
      { e: '🤖', l: 'Let AI pick', d: 'Ready-made boxes or its own, whatever fits', run: () => { Custom.setHow('auto'); openPanel('aiSide', true); document.getElementById('askInput').focus(); } }] });
    if (typeof renderTools === 'function') renderTools();
  }
  addEventListener('DOMContentLoaded', init);
})();
