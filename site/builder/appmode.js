// ---------- App mode: a shared app opens on a phone like a real app ----------
// When someone opens a shared link (#app=...), the builder hides itself and the
// app fills the whole screen. This file adds what a real phone app has:
// its own name, icon and colour, a way to put it on the home screen, and a
// small ⋯ menu (instead of a big button covering the app).
(() => {
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const inAppBrowser = /Instagram|FBAN|FBAV|Snapchat|TikTok|Line\/|musical_ly|GSA\//.test(ua);
  const storeApp = /AppBuilderStore\//.test(ua); // inside the App Store version of an app (see appstore.js)
  if (storeApp) document.documentElement.classList.add('storeApp');
  const standalone = () => storeApp || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const keep = {};           // what the page looked like before, to put back
  let on = false, code = '', installEvt = null, blobUrl = null, hintT = null;

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  addEventListener('appinstalled', () => { installEvt = null; closeSheet(); hideHint(); toast('Done! Look for your app on your home screen.'); });

  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const meta = (name, content, attr = 'name') => {
    let m = document.head.querySelector(`meta[${attr}="${name}"]`);
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); m.dataset.am = '1'; document.head.appendChild(m); }
    if (!(name in keep)) keep[name] = m.dataset.am ? null : m.content;
    m.content = content; return m;
  };
  const link = (rel, href) => { const l = document.createElement('link'); l.rel = rel; l.href = href; l.dataset.am = '1'; document.head.appendChild(l); return l; };

  // The app's icon: its emoji (or first letter) on its own colour.
  function appEmoji(app) {
    for (const s of app.screens) for (const x of s.sections) if ((x.type === 'hero' || x.type === 'sticker') && x.emoji) return x.emoji;
    for (const s of app.screens) for (const x of s.sections) if (x.emoji) return x.emoji;
    return '';
  }
  function makeIcon(app, bg, size) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, size, size); grd.addColorStop(0, bg); grd.addColorStop(1, shade(bg, -0.25));
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    const e = appEmoji(app);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (e) { g.font = `${Math.round(size * 0.5)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.fillText(e, size / 2, size * 0.54); }
    else { g.fillStyle = textOnHex(bg); g.font = `800 ${Math.round(size * 0.5)}px "Inter Tight",Inter,system-ui,sans-serif`; g.fillText((app.name || 'A').trim().charAt(0).toUpperCase() || 'A', size / 2, size * 0.54); }
    return c.toDataURL('image/png');
  }
  function toHex(css) {
    const m = String(css).match(/rgba?\(([^)]+)\)/); if (!m) return /^#[0-9a-f]{3,8}$/i.test(css) ? css : '#111111';
    const [r, gg, b, a] = m[1].split(',').map(s => parseFloat(s)); if (a === 0) return null;
    return '#' + [r, gg, b].map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1, 7), 16); const f = c => Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c : 255 - c) * amt)));
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(n => n.toString(16).padStart(2, '0')).join('');
  }
  function textOnHex(hex) { const n = parseInt(hex.slice(1, 7), 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.6 ? '#111111' : '#ffffff'; }
  function colours() {
    const scr = $('pScreen'), head = scr.querySelector('.appHead');
    const hb = head && toHex(getComputedStyle(head).backgroundColor);
    const sb = toHex(getComputedStyle(scr).backgroundColor) || hb || '#111111';
    const acc = toHex(getComputedStyle(scr).getPropertyValue('--accent').trim()) || hb || '#2f5bea';
    return { head: hb || sb, bg: sb, accent: acc };
  }
  function shortHash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

  function setHead(app) {
    const col = colours(), name = (app.name || 'My app').slice(0, 40), short = name.length > 12 ? name.split(/\s+/)[0].slice(0, 12) : name;
    const iconBg = (col.head && col.head !== '#ffffff') ? col.head : col.accent;
    keep.title = keep.title ?? document.title; document.title = name;
    meta('theme-color', col.head);
    meta('apple-mobile-web-app-capable', 'yes'); meta('mobile-web-app-capable', 'yes');
    meta('apple-mobile-web-app-title', short);
    meta('apple-mobile-web-app-status-bar-style', textOnHex(col.head) === '#ffffff' ? 'black-translucent' : 'default');
    const i180 = makeIcon(app, iconBg, 180), i192 = makeIcon(app, iconBg, 192), i512 = makeIcon(app, iconBg, 512);
    if (menuBtn) menuBtn.style.setProperty('--amInk', textOnHex(col.head));
    link('apple-touch-icon', i180); link('icon', i192);
    const here = location.href;
    const manifest = {
      id: location.pathname + '?app=' + shortHash(code), name, short_name: short,
      start_url: here, scope: location.origin + location.pathname, display: 'standalone',
      background_color: col.bg, theme_color: col.head, orientation: 'portrait',
      icons: [{ src: i192, sizes: '192x192', type: 'image/png' }, { src: i512, sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: i512, sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
    };
    blobUrl = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
    link('manifest', blobUrl);
  }
  function clearHead() {
    document.head.querySelectorAll('[data-am]').forEach(n => n.remove());
    for (const [k, v] of Object.entries(keep)) { if (k === 'title') document.title = v; else if (v != null) { const m = document.head.querySelector(`meta[name="${k}"]`); if (m) m.content = v; } }
    for (const k in keep) delete keep[k];
    if (blobUrl) URL.revokeObjectURL(blobUrl), blobUrl = null;
  }

  // ---------- the small ⋯ menu ----------
  const ICON_DOTS = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>';
  const IOS_SHARE = '<svg class="iosShare" viewBox="0 0 24 24" aria-label="Share button"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const DOTS3 = '<b class="kbd">⋮</b>';
  let menuBtn, sheet, hint;

  function build() {
    menuBtn = el(`<button class="amMenu" type="button" aria-label="App menu">${ICON_DOTS}</button>`);
    menuBtn.onclick = () => openSheet('menu');
    sheet = el('<div class="amWrap" hidden><div class="amSheet" role="dialog" aria-modal="true"></div></div>');
    sheet.onclick = e => { if (e.target === sheet) closeSheet(); };
    hint = el(`<div class="amHint" hidden><span class="amHintIco"></span><span class="amHintTxt"><b>Put this app on your phone</b><span>One tap from your home screen, no web address.</span></span><button class="amHintGo" type="button">How?</button><button class="amHintX" type="button" aria-label="Not now">✕</button></div>`);
    hint.querySelector('.amHintGo').onclick = () => { hideHint(); install(); };
    hint.querySelector('.amHintX').onclick = () => { hideHint(); try { localStorage.setItem('am-hint-' + shortHash(code), '1'); } catch {} };
    $('preview').append(menuBtn, hint); document.body.append(sheet);
  }
  function sheetHtml(html) { sheet.firstChild.innerHTML = `<i class="amGrab"></i>${html}`; sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('open')); }
  function closeSheet() { if (!sheet) return; sheet.classList.remove('open'); setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 220); }
  function row(id, e, b, s) { return `<button class="amRow" type="button" data-do="${id}"><span class="e">${e}</span><span><b>${b}</b><span>${s}</span></span></button>`; }

  function openSheet() {
    const canFull = !isIOS && document.documentElement.requestFullscreen && !standalone();
    sheetHtml(`<div class="amTitle"><img alt="" src="${document.head.querySelector('link[rel=apple-touch-icon]')?.href || ''}"><b>${esc(state.name || 'My app')}</b></div>` +
      (standalone() ? '' : row('install', '📲', 'Put on my home screen', 'Opens like a real app, full screen')) +
      row('share', '🔗', 'Share this app', 'Send it, or show a code to scan') +
      (canFull ? row('full', '⛶', document.fullscreenElement ? 'Leave full screen' : 'Full screen', 'Hide the web address for now') : '') +
      row('copy', '✏️', 'Make my own copy', 'Change it and make it yours') +
      `<button class="amDone" type="button">Close</button>`);
    sheet.querySelectorAll('[data-do]').forEach(b => b.onclick = () => {
      const d = b.dataset.do;
      if (d === 'install') install();
      else if (d === 'share') shareIt();
      else if (d === 'full') { closeSheet(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => toast("This phone won't go full screen. Try “Put on my home screen”.")); }
      else if (d === 'copy') { closeSheet(); exitPreview(); }
    });
    sheet.querySelector('.amDone').onclick = closeSheet;
  }

  async function install() {
    if (installEvt) {              // Android Chrome: the real "Install" box
      closeSheet(); const e = installEvt; installEvt = null;
      try { e.prompt(); await e.userChoice; } catch {}
      return;
    }
    const step = (n, t) => `<li><i>${n}</i><span>${t}</span></li>`;
    let steps;
    if (inAppBrowser) steps = step(1, `This app opened inside another app. Tap ${DOTS3} or <b>…</b> and pick <b>Open in browser</b>${isIOS ? ' (or <b>Open in Safari</b>)' : ''}.`) + step(2, 'Then tap ⋯ on the app again and pick <b>Put on my home screen</b>.');
    else if (isIOS) steps = step(1, `Tap the <b>Share</b> button ${IOS_SHARE} (at the bottom of Safari, or top right in Chrome).`) + step(2, 'Scroll down and tap <b>Add to Home Screen</b>.') + step(3, 'Tap <b>Add</b>. Your app is now on your home screen!');
    else if (isAndroid) steps = step(1, `Tap the ${DOTS3} button at the top right of Chrome.`) + step(2, 'Tap <b>Add to Home screen</b> (or <b>Install app</b>).') + step(3, 'Tap <b>Install</b> or <b>Add</b>. Your app is now on your home screen!');
    else steps = step(1, 'Open this link on a phone (scan the code from Share).') + step(2, 'Then tap ⋯ and pick <b>Put on my home screen</b>.') + step(3, 'On a computer, look for the install icon at the right end of the address bar.');
    sheetHtml(`<h3 class="amH">Put “${esc(state.name || 'this app')}” on your home screen</h3><ol class="amSteps">${steps}</ol>` +
      `<p class="amSmall">When you open it from the home screen, it fills the whole screen with no web address, just like a real app.</p><button class="amDone" type="button">Got it</button>`);
    sheet.querySelector('.amDone').onclick = closeSheet;
    if (isIOS && !inAppBrowser) sheet.classList.add('pointDown'); else sheet.classList.remove('pointDown');
  }

  async function shareIt() {
    const url = location.href, title = state.name || 'My app';
    if (navigator.share) { closeSheet(); try { await navigator.share({ title, text: `Try my app: ${title}`, url }); } catch {} return; }
    let qr = '';
    try { const q = qrcode(0, 'L'); q.addData(url); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch {}
    sheetHtml(`<h3 class="amH">Share “${esc(title)}”</h3>${qr ? `<div class="amQr">${qr}</div><p class="amSmall" style="text-align:center">Point a phone camera at this code.</p>` : ''}<button class="amDone primary" type="button" data-copy>Copy link</button><button class="amDone" type="button">Close</button>`);
    sheet.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied!'); } catch { toast("Couldn't copy. Hold the address at the top and copy it."); } };
    sheet.querySelectorAll('.amDone:not([data-copy])').forEach(b => b.onclick = closeSheet);
  }

  function hideHint() { clearTimeout(hintT); if (hint) hint.hidden = true; }
  function maybeHint() {
    if (standalone()) return;
    try { if (localStorage.getItem('am-hint-' + shortHash(code))) return; } catch {}
    const ico = document.head.querySelector('link[rel=apple-touch-icon]');
    hint.querySelector('.amHintIco').innerHTML = ico ? `<img alt="" src="${ico.href}">` : '📲';
    hintT = setTimeout(() => { if (on) hint.hidden = false; }, 2500);
  }

  window.AppMode = {
    enter(app, c) {
      code = c; on = true;
      if (!menuBtn) build();
      document.documentElement.classList.add('appMode');
      document.documentElement.classList.toggle('installed', standalone());
      requestAnimationFrame(() => { if (!on) return; clearHead(); setHead(app); maybeHint(); });
    },
    refresh(app) { if (on) { clearHead(); setHead(app); } },
    leave() {
      if (!on) return; on = false; hideHint(); closeSheet();
      document.documentElement.classList.remove('appMode', 'installed');
      clearHead();
    },
    get on() { return on; }
  };
})();
