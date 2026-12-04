// ---------- Build together: friends edit the same app at the same time ----------
// Loaded after builder.js and uses its helpers (state, findSec, editor, render, save, toast, openEditor...).
// The app is split into small pieces (one per box, one per page, one per setting). When you change
// something, only the pieces that changed go to the room, and your friends get them straight away.
// Two friends working on different boxes never get in each other's way.
const Together = (() => {
  const WS = (window.AI_URL || '').replace(/^http/, 'ws');
  const LOCAL = new Set(['screens', 'chat', 'steps', 'cur', 'id', 'at', 'room', 'v']); // stays on each person's own device
  const COLORS = ['#ff5d8f', '#2f5bea', '#fb8500', '#2a9d8f', '#7b2cbf', '#e5383b', '#14b8a6', '#f4b400'];
  const CODECHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, easy to read out loud
  let ws = null, code = null, you = null, people = [], synced = new Map(), first = true, retry = 0, retryT = null, pollT = null, lastSel = '', joining = false, waitT = null;

  const me = () => { try { return JSON.parse(localStorage.getItem('sb-me')) || {}; } catch { return {}; } };
  const setMe = m => { try { localStorage.setItem('sb-me', JSON.stringify(m)); } catch {} };
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => CODECHARS[b % CODECHARS.length]).join('');
  const link = c => location.origin + location.pathname + '#join=' + c;
  const on = () => !!(ws && ws.readyState === 1);

  // ---- The app, split into pieces, and put back together ----
  function flat(st) {
    const d = {};
    for (const k of Object.keys(st)) if (!LOCAL.has(k) && st[k] !== undefined && /^[a-zA-Z0-9_]{1,30}$/.test(k)) d['app:' + k] = st[k];
    d.screens = st.screens.map(s => s.id);
    for (const s of st.screens) {
      const { sections, ...rest } = s;
      d['scr:' + s.id] = { ...rest, order: sections.map(x => x.id) };
      for (const x of sections) d['sec:' + x.id] = { ...x, _s: s.id };
    }
    return d;
  }
  const refill = (obj, val) => { for (const k of Object.keys(obj)) if (!(k in val)) delete obj[k]; Object.assign(obj, val); return obj; };
  // Rebuild state from the pieces, keeping the same objects where boxes already exist (open edit panels keep working).
  function build(d) {
    const oldScr = new Map(), oldSec = new Map();
    for (const s of (state && state.screens) || []) { oldScr.set(s.id, s); for (const x of s.sections) oldSec.set(x.id, x); }
    const ids = (d.screens || []).filter(id => d['scr:' + id]);
    for (const k of Object.keys(d)) if (k.startsWith('scr:') && !ids.includes(k.slice(4))) ids.push(k.slice(4)); // a page two friends added at once
    const secs = Object.keys(d).filter(k => k.startsWith('sec:')).map(k => d[k]).filter(Boolean);
    const screens = ids.map(id => {
      const { order, ...rest } = d['scr:' + id];
      const mine = secs.filter(x => x._s === id), byId = new Map(mine.map(x => [x.id, x]));
      const list = (order || []).map(i => byId.get(i)).filter(Boolean);
      for (const x of mine) if (!list.includes(x)) list.push(x); // a box two friends added at once
      const sections = list.map(x => { const { _s, ...v } = x; const o = oldSec.get(v.id); return o ? refill(o, v) : v; });
      const o = oldScr.get(id);
      return o ? refill(o, { ...rest, id, sections }) : { ...rest, id, sections };
    });
    const app = {};
    for (const k of Object.keys(d)) if (k.startsWith('app:')) app[k.slice(4)] = d[k];
    return { app, screens };
  }
  function adopt(d) {
    const { app, screens } = build(d);
    if (!screens.length) return false;
    const keep = { chat: state.chat || [], steps: state.steps, cur: state.cur, id: state.id, room: code };
    for (const k of Object.keys(state)) if (!LOCAL.has(k)) delete state[k];
    Object.assign(state, app, { v: 2, screens }, keep);
    if (!scrById(state.cur)) state.cur = state.screens[0].id;
    if (sel && !findSec(sel)) sel = null;
    return true;
  }
  const remember = d => { synced = new Map(Object.entries(d).map(([k, v]) => [k, JSON.stringify(v)])); };
  function diff() {
    const d = flat(state), ops = {}; let n = 0;
    for (const [k, v] of Object.entries(d)) { const s = JSON.stringify(v); if (synced.get(k) !== s) { ops[k] = v; n++; } }
    for (const k of synced.keys()) if (!(k in d)) { ops[k] = null; n++; }
    return n ? ops : null;
  }
  const mark = ops => { for (const [k, v] of Object.entries(ops)) v === null ? synced.delete(k) : synced.set(k, JSON.stringify(v)); };
  function push() {
    if (!on() || !state || state.room !== code) return;
    const ops = diff(); if (!ops) return;
    mark(ops); send({ t: 'ops', ops });
  }
  const send = m => { try { ws.send(JSON.stringify(m)); } catch {} };
  const syncedDoc = () => Object.fromEntries([...synced].map(([k, v]) => [k, JSON.parse(v)]));

  // ---- Talking to the room ----
  function connect(c, make) {
    leave(true); code = c; first = true;
    const m = me();
    const q = new URLSearchParams({ name: m.name || 'Friend', color: m.color || COLORS[0], me: AI.device, make: make ? '1' : '0' });
    try { ws = new WebSocket(`${WS}/room/${c}?${q}`); } catch { return status('off'); }
    status('wait');
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } got(m); };
    ws.onclose = () => {
      ws = null; if (!code) return;
      status('off'); people = []; drawPeople(); drawBoxes();
      clearTimeout(retryT); retryT = setTimeout(() => code && connect2(), Math.min(15000, 1000 * 2 ** retry++));
    };
    clearInterval(pollT); pollT = setInterval(tick, 700);
  }
  function connect2() { // back online after a drop: keep your unsent changes
    const c = code, pending = state && state.room === c ? diff() : null;
    connect(c, true); first = false; connect2.pending = pending;
  }
  function got(m) {
    if (m.t === 'nope') {
      const msg = { gone: "That code doesn't open an app any more. Ask your friend for a new invite.", full: 'That app already has 12 people building it. That is the most at one time.', big: 'That change is too big to share. Try a smaller photo.' }[m.why] || 'Could not join.';
      toast(msg);
      if (m.why !== 'big') { const wasJoining = joining; joining = false; clearTimeout(waitT); leave(); if (wasJoining) { $('tgJoin').hidden = true; $('start').hidden = false; wiz(); } }
      return;
    }
    if (m.t === 'hello') {
      retry = 0; you = m.you; people = m.people || [];
      if (!m.doc) { // a brand new room: put my app in it
        if (!state || joining) return toast('Your friend needs to open their app first. Try again in a moment.');
        const d = flat(state); remember(d); send({ t: 'init', doc: d });
      } else if (joining) {
        state = { v: 2, id: localFor(code) || uid(), chat: [], screens: [], room: code };
        remember(m.doc); adopt(m.doc); joining = false; $('tgJoin').hidden = true; clearTimeout(waitT);
        openEditor(); toast(`You joined ${state.name || 'the app'}! Everything you change, your friends see.`);
      } else {
        const pending = !first && connect2.pending; connect2.pending = null;
        remember(m.doc); adopt(m.doc);
        if (pending) { for (const [k, v] of Object.entries(pending)) v === null ? delete m.doc[k] : (m.doc[k] = v); adopt(m.doc); }
        undoStack.length = 0; editor.refresh(); render(); save(); push();
      }
      first = false; status('on'); drawPeople(); drawBoxes(); return;
    }
    if (m.t === 'ops') {
      push(); // send mine first so nothing of mine is lost
      const fresh = Object.keys(m.ops).filter(k => k.startsWith('sec:') && m.ops[k] && !synced.has(k) && m.ops[k].type !== 'empty');
      mark(m.ops); adopt(syncedDoc());
      undoStack.length = 0; // undo now only goes back through your own changes since a friend's change
      for (const k of fresh) glow.add(k.slice(4)); // a friend's new box lights up
      render(); save(); drawBoxes();
      if (window.EditPanel && EditPanel.id && !findSec(EditPanel.id)) EditPanel.close?.();
      return;
    }
    if (m.t === 'people') {
      const before = new Set(people.map(p => p.id));
      people = m.people || [];
      for (const p of people) if (!before.has(p.id) && p.id !== you && before.size) toast(`${p.name} joined! 👋`);
      drawPeople(); drawBoxes(); return;
    }
    if (m.t === 'sel') { const p = people.find(p => p.id === m.who); if (p) { p.box = m.box; p.page = m.page; drawPeople(); drawBoxes(); } }
  }
  const localFor = c => { const a = Object.values(allApps()).find(a => a.room === c); return a && a.id; };
  function tick() {
    if (!on() || $('app').hidden || !state || state.room !== code) return;
    push();
    const s = (sel || '') + '|' + state.cur;
    if (s !== lastSel) { lastSel = s; send({ t: 'sel', box: sel, page: state.cur }); }
    drawBoxes();
  }
  function leave(quiet) {
    clearTimeout(retryT); clearInterval(pollT);
    if (ws) { const w = ws; ws = null; w.onclose = null; try { w.close(); } catch {} }
    if (!quiet) { code = null; people = []; status(''); drawPeople(); drawBoxes(); }
  }

  // ---- What you see ----
  function status(s) {
    const b = $('bTogether'); if (!b) return;
    b.dataset.s = s;
    b.title = s === 'on' ? 'Building together: tap to invite more friends' : s === 'wait' ? 'Connecting…' : s === 'off' ? 'Lost the connection. Trying again…' : 'Build this app with friends';
  }
  const ini = n => (n || '?').trim().slice(0, 1).toUpperCase();
  function drawPeople() {
    const el = $('tgPeople'); if (!el) return;
    const others = people.filter(p => p.id !== you);
    el.hidden = !code || !others.length;
    el.innerHTML = others.slice(0, 6).map(p => {
      const pg = state && p.page && scrById(p.page);
      return `<button type="button" class="tgFace" data-p="${esc(p.page || '')}" style="--who:${esc(p.color)}" title="${esc(p.name)}${pg ? ' is on ' + esc(pg.title) : ''}">${esc(ini(p.name))}</button>`;
    }).join('') + (others.length > 6 ? `<span class="tgMore">+${others.length - 6}</span>` : '');
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const id = b.dataset.p; if (id && scrById(id) && id !== state.cur) { editor.go(id, true); toast(`Now you see what ${b.title.split(' is on')[0]} sees.`); } });
  }
  function drawBoxes() {
    const box = $('screen'); if (!box) return;
    const by = new Map();
    if (code) for (const p of people) if (p.id !== you && p.box && p.page === (state && state.cur)) by.set(p.box, p);
    box.querySelectorAll('.sec').forEach(w => {
      const p = by.get(w.dataset.id); let t = w.querySelector(':scope > .tgTag');
      if (!p) { w.classList.remove('tgBusy'); t && t.remove(); return; }
      w.classList.add('tgBusy'); w.style.setProperty('--who', p.color);
      if (!t) { t = document.createElement('span'); t.className = 'tgTag'; w.append(t); }
      t.textContent = p.name;
    });
  }

  // ---- Invite friends ----
  function openInvite() {
    if (!WS) return toast('Building together needs the AI helper to be switched on.');
    const m = me();
    if (!m.name) return askName('Before you invite friends, what should they call you?', () => openInvite());
    if (!state.room) { state.room = newCode(); save(true); connect(state.room, true); }
    else if (code !== state.room) connect(state.room, true);
    const url = link(state.room);
    $('tgLink').value = url; $('tgCode').textContent = state.room.slice(0, 3) + ' ' + state.room.slice(3);
    try { const q = qrcode(0, 'M'); q.addData(url); q.make(); $('tgQr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { $('tgQr').innerHTML = ''; }
    $('tgInvite').hidden = false;
  }
  function stop() {
    if (!confirmStop()) return;
    delete state.room; save(true); leave(); $('tgInvite').hidden = true;
    toast('This app is only yours again. Your friends keep their own copy.');
  }
  function confirmStop() {
    const b = $('tgStop');
    if (b.dataset.sure) { delete b.dataset.sure; b.textContent = 'Stop building together'; return true; }
    b.dataset.sure = '1'; b.textContent = 'Tap again to stop'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Stop building together'; }, 3000);
    return false;
  }
  function askName(why, then) {
    const m = me(); let color = m.color || COLORS[Math.floor(Math.random() * COLORS.length)];
    $('tgNameWhy').textContent = why; $('tgName').value = m.name || '';
    const sw = $('tgColors');
    const draw = () => { sw.innerHTML = COLORS.map(c => `<button type="button" style="background:${c}" aria-label="Colour" aria-pressed="${c === color}"></button>`).join(''); sw.querySelectorAll('button').forEach((b, i) => b.onclick = () => { color = COLORS[i]; draw(); }); };
    draw();
    $('tgNameBox').hidden = false; setTimeout(() => $('tgName').focus(), 50);
    $('tgNameGo').onclick = () => {
      const name = $('tgName').value.trim().slice(0, 20);
      if (!name) return toast('Type your name (or a nickname) first.');
      setMe({ name, color }); $('tgNameBox').hidden = true; then();
    };
    $('tgName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('tgNameGo').click(); } };
  }

  // ---- Join a friend's app ----
  function join(c) {
    c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 6) return toast('A code has 6 letters and numbers, like KX7 P2M.');
    history.replaceState(null, '', location.pathname);
    const go = () => {
      const local = localFor(c);
      if (local) { state = allApps()[local]; openEditor(); return; } // already building it on this device
      $('start').hidden = true; $('tgJoin').hidden = false; $('tgJoinMsg').textContent = 'Opening your friend\'s app…';
      joining = true; connect(c, false);
      clearTimeout(waitT); waitT = setTimeout(() => { if (joining) $('tgJoinMsg').textContent = 'Still trying… check your internet, or ask your friend for the code again.'; }, 8000);
    };
    me().name ? go() : askName('Your friend wants to build an app with you! What should they call you?', go);
  }
  function askCode() {
    $('tgCodeBox').hidden = false; $('tgCodeIn').value = ''; setTimeout(() => $('tgCodeIn').focus(), 50);
    $('tgCodeGo').onclick = () => { $('tgCodeBox').hidden = true; join($('tgCodeIn').value); };
    $('tgCodeIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('tgCodeGo').click(); } };
  }

  // ---- Wire up ----
  $('bTogether').onclick = openInvite;
  $('tgClose').onclick = () => { $('tgInvite').hidden = true; };
  $('tgInvite').onclick = e => { if (e.target === $('tgInvite')) $('tgInvite').hidden = true; };
  $('tgStop').onclick = stop;
  $('tgSend').hidden = !navigator.share;
  $('tgSend').onclick = async () => { try { await navigator.share({ title: state.name, text: `Build ${state.name} with me! Code: ${state.room}`, url: $('tgLink').value }); } catch {} };
  $('tgCopy').onclick = async () => { try { await navigator.clipboard.writeText($('tgLink').value); toast('Link copied! Send it to your friends.'); } catch { $('tgLink').select(); } };
  for (const id of ['tgNameBox', 'tgCodeBox']) $(id).onclick = e => { if (e.target === $(id)) $(id).hidden = true; };
  $('tgJoinBack').onclick = () => { joining = false; leave(); $('tgJoin').hidden = true; $('start').hidden = false; wiz(); };
  addEventListener('hashchange', () => { if (location.hash.startsWith('#join=')) join(location.hash.slice(6)); });
  if (location.hash.startsWith('#join=')) setTimeout(() => join(location.hash.slice(6)), 0);

  return {
    opened() { if (state && state.room) { if (code !== state.room || !ws) connect(state.room, true); } else leave(); },
    closed() { push(); leave(); },
    changed() { if (on()) push(); },
    askCode, join, get code() { return code; }, _flat: flat, _build: build
  };
})();
window.Together = Together;
