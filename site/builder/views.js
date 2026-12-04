// ---------- Computer view, phone view, and Present ----------
// Every app can be seen two ways:
//  📱 Phone view: the phone frame (what people see when they open the app on a phone)
//  💻 Computer view: a wide screen, boxes side by side, page tabs along the top
// A shared link opens in computer view on a laptop and phone view on a phone.
// Present turns the app into a slideshow: each page is one slide, full screen,
// with a QR code so the class can open the same app on their phones.
const View = (() => {
  const WIDE = 900; // narrower than this, it's a phone: always phone view
  const wideScreen = () => innerWidth >= WIDE;
  const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let edView = read('sb-view-edit', 'phone'); // what the editor shows
  let pvView = null;                          // what Try my app / a shared app shows (null = pick by screen)
  let presenting = null;                      // { fromEditor, wasFull }

  const segHtml = cls => `<div class="vSeg ${cls || ''}" role="group" aria-label="Phone or computer view"><button type="button" data-v="phone" title="Phone view"><span class="e">📱</span><span class="t">Phone</span></button><button type="button" data-v="desk" title="Computer view"><span class="e">💻</span><span class="t">Computer</span></button></div>`;
  const PLAY = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';

  // ----- editor: the switch and the Present button in the top bar -----
  const right = document.querySelector('.top .topRight');
  const edSeg = document.createElement('div'); edSeg.innerHTML = segHtml(); const edSegEl = edSeg.firstChild;
  right.insertBefore(edSegEl, $('bFree'));
  const edPresent = document.createElement('button'); edPresent.className = 'ghost presentBtn'; edPresent.id = 'bPresent'; edPresent.type = 'button';
  edPresent.title = 'Show your app full screen, one page at a time. Great for showing the class.';
  edPresent.innerHTML = `${PLAY}<span>Present</span>`;
  right.insertBefore(edPresent, $('bPreview'));
  edSegEl.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; setEditor(b.dataset.v, true); };
  edPresent.onclick = () => present();

  // ----- Try my app: the small bar bottom right -----
  const pvBar = document.createElement('div'); pvBar.className = 'pvBar';
  pvBar.innerHTML = segHtml() + `<button type="button" class="primary presentBtn">${PLAY}<span>Present</span></button>`;
  $('preview').append(pvBar);
  pvBar.querySelector('.vSeg').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; setPreview(b.dataset.v, true); };
  pvBar.querySelector('.presentBtn').onclick = () => present();

  // ----- Present: the controls on top of the app -----
  const ui = document.createElement('div'); ui.className = 'prUi'; ui.hidden = true;
  ui.innerHTML = `
    <button type="button" class="prNav prev fade" aria-label="Back one page"><svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <button type="button" class="prNav next fade" aria-label="Next page"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <div class="prBar fade">
      <span class="prCount"><b></b><span></span></span>
      ${segHtml()}
      <button type="button" class="pb qrBtn" aria-pressed="false" title="Show a code the class can scan to open your app on their phones (Q)">📱<span class="t">Open on phones</span></button>
      <button type="button" class="pb stop" title="Stop presenting (Esc)">✕<span class="t">Stop</span></button>
    </div>
    <div class="prQr" hidden><div class="qr"></div><b>Open this app on your phone</b><small>Point your phone camera at the code</small></div>
    <div class="prHelp">Use ← → to change pages · Q shows the phone code · Esc stops</div>`;
  $('preview').append(ui);
  const prev = ui.querySelector('.prev'), next = ui.querySelector('.next'), qrBox = ui.querySelector('.prQr'), qrBtn = ui.querySelector('.qrBtn');
  prev.onclick = () => step(-1); next.onclick = () => step(1);
  ui.querySelector('.stop').onclick = () => stop();
  ui.querySelector('.vSeg').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; setPreview(b.dataset.v, true); };
  qrBtn.onclick = () => toggleQr();

  // ----- switching -----
  function mark(seg, v) { seg.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); }
  // rebuild a screen so maps and charts measure their new size
  function remount(scr) { if (!scr.id) return; const id = scr.id, hist = scr.hist.slice(); scr.reset(); scr.hist = hist; scr.show(id); }
  function setEditor(v, user) {
    if (v === 'desk' && !wideScreen()) { if (user) toast('Computer view needs a bigger screen. Try it on a laptop!'); v = 'phone'; }
    const changed = $('phoneFrame').classList.contains('desk') !== (v === 'desk');
    if (user) { edView = v; write('sb-view-edit', v); }
    $('phoneFrame').classList.toggle('desk', v === 'desk'); mark(edSegEl, v);
    if (changed && !$('app').hidden && typeof state !== 'undefined' && state) remount(editor);
    if (user && changed) toast(v === 'desk' ? '💻 Computer view: how your app looks on a laptop or big screen.' : '📱 Phone view: how your app looks on a phone.');
  }
  function previewView() { return wideScreen() ? (pvView || (typeof shared !== 'undefined' && shared ? 'desk' : edView)) : 'phone'; }
  function setPreview(v, user) {
    if (user) pvView = v;
    v = wideScreen() ? v : 'phone';
    const changed = $('preview').classList.contains('desk') !== (v === 'desk');
    $('preview').classList.toggle('desk', v === 'desk');
    mark(pvBar, v); mark(ui, v);
    if (changed && !$('preview').hidden) remount(previewer);
  }

  // Try my app and shared links pick the right view
  const _start = startPreview;
  startPreview = function () { setPreview(previewView()); _start(); };
  $('bPreview').onclick = startPreview;
  // a shared link: computer view on a laptop, phone view on a phone
  if (window.AppMode) { const _enter = AppMode.enter; AppMode.enter = function (...a) { const r = _enter.apply(this, a); pvView = null; setPreview(wideScreen() ? 'desk' : 'phone'); return r; }; }
  if (typeof shared !== 'undefined' && shared) setPreview(wideScreen() ? 'desk' : 'phone'); // the app opened before this file loaded

  // ----- Present -----
  const slides = () => Swipe.order();
  function present() {
    if (presenting) return;
    const fromEditor = $('preview').hidden;
    if (fromEditor) { if (!state || !state.screens) return; startPreview(); }
    presenting = { fromEditor };
    if (!pvView) setPreview(wideScreen() ? 'desk' : 'phone');
    const list = slides(); if (list.length && previewer.id !== list[0].id) { previewer.hist = []; previewer.show(list[0].id); }
    $('preview').classList.add('presenting'); ui.hidden = false; qrBox.hidden = true; qrBtn.setAttribute('aria-pressed', 'false');
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) { el.requestFullscreen().then(() => { if (presenting) presenting.full = true; }).catch(() => {}); }
    update(); wake();
    const help = ui.querySelector('.prHelp'); help.classList.add('on'); setTimeout(() => help.classList.remove('on'), 3500);
  }
  function stop() {
    if (!presenting) return;
    const p = presenting; presenting = null;
    $('preview').classList.remove('presenting', 'idle'); ui.hidden = true; clearTimeout(idleT);
    if (document.fullscreenElement && p.full) document.exitFullscreen().catch(() => {});
    if (p.fromEditor) exitPreview();
  }
  function step(d) {
    if (previewer._full && typeof Full !== 'undefined') Full.close(previewer);
    Swipe.step(previewer, d); update();
  }
  function update() {
    if (!presenting) return;
    const list = slides(), k = list.findIndex(s => s.id === previewer.id), s = scrById(previewer.id);
    ui.querySelector('.prCount b').textContent = k >= 0 ? `${k + 1} / ${list.length}` : '';
    ui.querySelector('.prCount span').textContent = s ? s.title : '';
    prev.disabled = k <= 0; next.disabled = k < 0 || k >= list.length - 1;
    prev.hidden = next.hidden = list.length < 2;
  }
  async function toggleQr(force) {
    const on = force ?? qrBox.hidden;
    qrBtn.setAttribute('aria-pressed', String(on)); qrBox.hidden = !on; if (!on) return;
    const url = typeof shared !== 'undefined' && shared ? location.href : location.origin + location.pathname + '#app=' + await encodeApp(state);
    try { const q = qrcode(0, 'L'); q.addData(url); q.make(); qrBox.querySelector('.qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); qrBox.querySelector('b').textContent = 'Open this app on your phone'; }
    catch { qrBox.querySelector('.qr').innerHTML = ''; qrBox.querySelector('b').textContent = 'This app is too big for a code. Use Share to send the link.'; }
  }
  // the page counter follows swipes, dots and buttons inside the app too
  const _refresh = Screen.prototype.refresh;
  Screen.prototype.refresh = function () { _refresh.call(this); if (presenting && this === previewer) update(); };

  // no little tips on the big screen
  if (typeof Tips !== 'undefined') { const _show = Tips.show; Tips.show = function (scr, ...a) { if (presenting && scr === previewer) return; return _show.call(this, scr, ...a); }; }

  // hide the controls when the mouse is still
  let idleT;
  function wake() { if (!presenting) return; $('preview').classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => presenting && $('preview').classList.add('idle'), 2600); }
  addEventListener('mousemove', wake, { passive: true });
  addEventListener('pointerdown', wake, { passive: true });

  // keys: arrows, clickers (Page Up / Page Down), space; Esc stops
  addEventListener('keydown', e => {
    if (!presenting) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    const k = e.key; let used = true;
    if (k === 'Escape') stop();
    else if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') step(1);
    else if (k === 'ArrowLeft' || k === 'PageUp') step(-1);
    else if (k === 'Home') { const l = slides(); if (l[0]) { previewer._dir = -1; previewer.go(l[0].id, true); } }
    else if (k === 'End') { const l = slides(); if (l.length) { previewer._dir = 1; previewer.go(l[l.length - 1].id, true); } }
    else if (k.toLowerCase() === 'q') toggleQr();
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); wake(); }
  }, true);
  // leaving full screen with the browser's own Esc also stops presenting
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && presenting && presenting.full) { presenting.full = false; stop(); } });

  // a phone turned into a laptop-size window (or back)
  let wasWide = wideScreen();
  addEventListener('resize', () => {
    const w = wideScreen(); if (w === wasWide) return; wasWide = w;
    setEditor(edView); if (!$('preview').hidden) setPreview(previewView());
  });

  setEditor(edView); setPreview(previewView());
  return { present, stop, setEditor, setPreview, get presenting() { return !!presenting; } };
})();
