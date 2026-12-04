// ---------- Modes: one thing at a time ----------
// The builder used to show every menu at once. Now a slim rail on the left (a tab bar at the bottom on phones)
// has five big buttons. Only the panel you pick shows: AI helper, Add, Templates, Design or Share.
// Every old tool is still here, just tucked into a category until you need it.
(() => {
  const app = $('app'), top = document.querySelector('.top .topRight');
  const narrow = () => innerWidth <= 900;
  const ICON = {
    ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    add: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M12 8v8M8 12h8"/>',
    tpl: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    design: '<path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'
  };
  const MODES = [['ai', 'AI helper'], ['add', 'Add'], ['tpl', 'Templates'], ['design', 'Design'], ['share', 'Share']];

  // Which toolbar menus live in which category. Anything not listed still shows, under "More".
  const GROUPS = {
    add: [
      ['Made by AI', ['Make your own']],
      ['Basics', ['Words', 'Pictures', 'Photos', 'Layout', 'Pages']],
      ['Games & fun', ['Game', 'Fun', 'Class', 'World']],
      ['Live info', ['My stuff', 'Live data', 'Buses & maps', 'Smart', 'Make']]],
    design: [['', ['Look', 'Design', 'Sketch']]]
  };
  const NAMES = { Look: 'Colours & style', Design: 'Decorate', Make: 'Numbers & meters', Smart: 'Smart boxes', World: 'World & facts', 'My stuff': 'My day', Layout: 'Boxes & space' };
  const SUBS = { 'Make your own': 'The AI makes a new box or page', Look: 'Dark, bright or glassy', Design: 'Words, shapes, emoji anywhere', Sketch: 'Draw your idea', Words: 'Titles, cards, messages', Pictures: 'Photos and stickers', Photos: 'Camera or search', Layout: 'Empty boxes and patterns', Pages: 'New pages and buttons', Game: 'Quiz, score, timers', Fun: 'Dice, wheel, flash cards', Class: 'Votes and checklists', World: 'Facts from around the world', 'My stuff': 'Classes, calendar, to-do', 'Live data': 'Weather, rain, air', 'Buses & maps': 'Live buses and maps', Smart: 'Boxes that react', Make: 'Rings, bars, streaks' };
  const name = g => NAMES[g.l] || g.l;
  const groupsFor = m => {
    const all = GROUPS.add.concat(GROUPS.design).flatMap(([, l]) => l);
    const g = GROUPS[m].map(([h, l]) => [h, l.map(x => TOOLS.find(t => t.l === x)).filter(Boolean)]);
    const extra = m === 'add' ? TOOLS.filter(t => !all.includes(t.l)) : [];
    return extra.length ? g.concat([['More', extra]]) : g;
  };

  // ----- build the rail and the three new panels -----
  const rail = document.createElement('nav'); rail.id = 'rail'; rail.className = 'rail'; rail.setAttribute('aria-label', 'What do you want to do?');
  rail.innerHTML = MODES.map(([k, l]) => `<button type="button" data-m="${k}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${l}</span></button>`).join('');
  app.insertBefore(rail, $('aiSide'));
  const X = '<button class="iconBtn sideX" type="button" data-mx aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>';
  const mk = (id, title) => {
    const a = document.createElement('aside'); a.id = id; a.className = 'mSide';
    a.innerHTML = `<div class="sideHead"><button type="button" class="iconBtn mBack" hidden aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b class="mTitle">${title}</b>${X}</div><div class="mBody"><div class="mCats"></div></div>`;
    app.insertBefore(a, $('tplSide')); return a;
  };
  const sides = { ai: $('aiSide'), add: mk('addSide', 'Add to your app'), tpl: $('tplSide'), design: mk('designSide', 'Design'), share: mk('shareSide', 'Share & show') };
  sides.ai.querySelector('.sideHead b').innerHTML = '<span class="spk" aria-hidden="true">✨</span> AI helper';
  sides.tpl.querySelector('.sideHead b').textContent = 'Templates';

  // ----- category tiles (Add and Design) -----
  let browsing = null; // { m, k }
  function cats(m) {
    const s = sides[m], titles = { add: 'Add to your app', design: 'Design' };
    s.querySelector('.mTitle').textContent = titles[m]; s.querySelector('.mBack').hidden = true;
    s.querySelector('.mCats').hidden = false;
    s.querySelector('.mCats').innerHTML = (m === 'add' ? '<p class="tHint">Pick a kind of thing. It goes into your app.</p>' : '<p class="tHint">Make it look how you want.</p>') +
      groupsFor(m).map(([h, l]) => `${h ? `<p class="mHead">${h}</p>` : ''}<div class="mGrid">${l.map(g => `<button type="button" class="mCat" data-k="${TOOLS.indexOf(g)}"><span class="e">${g.e}</span><b>${esc(name(g))}</b><small>${SUBS[g.l] ? esc(SUBS[g.l]) : g.items ? g.items.length + ' things' : ''}</small></button>`).join('')}</div>`).join('');
    s.querySelectorAll('.mCat').forEach(b => b.onclick = () => open(m, +b.dataset.k));
  }
  function open(m, k) {
    const s = sides[m], g = TOOLS[k];
    browsing = { m, k };
    s.querySelector('.mCats').hidden = true;
    s.querySelector('.mBack').hidden = false;
    s.querySelector('.mTitle').textContent = `${g.e} ${name(g)}`;
    s.querySelector('.mBody').append($('tools'));
    $('tools').hidden = false;
    origOpen(k);
    s.querySelector('.mBody').scrollTop = 0;
  }
  function back() { browsing = null; trayOpen = null; $('tTray').hidden = true; $('tools').hidden = true; if (mode === 'add' || mode === 'design') cats(mode); }
  Object.values(sides).forEach(s => { const b = s.querySelector('.mBack'); if (b) b.onclick = back; });

  // The tray now lives inside a panel, so it stays open while you add things.
  const origOpen = openTray;
  openTray = function (k) {
    const m = GROUPS.design[0][1].includes(TOOLS[k] && TOOLS[k].l) ? 'design' : 'add';
    if (mode !== m || !browsing || browsing.k !== k) { setMode(m, true); open(m, k); } else origOpen(k);
  };
  // On phones, adding a thing closes the sheet so you can see it; tapping the app closes it too.
  let lastDown = null; document.addEventListener('pointerdown', e => { lastDown = e.target; }, true);
  closeTray = function () {
    const t = lastDown && lastDown.closest ? lastDown : null;
    if (t && !t.closest('#tools') && t.closest('.mSide,.rail')) return;
    if (narrow() && browsing) setMode(null);
  };
  $('tools').hidden = true;

  // ----- Share & show -----
  const shareRows = [
    ['bShare', '🔗', 'Share a link', 'A link and a code to scan. Friends open your app on their phone.'],
    ['bTogether', '👥', 'Build with friends', 'Friends change the app with you, at the same time.'],
    ['bPresent', '▶️', 'Present', 'Show your app full screen, one page at a time.'],
    ['bStore', '🍎', 'App Store check', 'See if your app is ready for the App Store.']];
  sides.share.querySelector('.mCats').innerHTML = '<p class="tHint">Show your app to the world.</p><div class="mList">' + shareRows.filter(([id]) => $(id)).map(([id, e, l, d]) => `<button type="button" class="tItem" data-go="${id}"><span class="e">${e}</span><span><b>${l}</b><small>${d}</small></span></button>`).join('') + '</div>';
  sides.share.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (narrow()) setMode(null); $(b.dataset.go).click(); });
  // their old buttons stay (other code uses them) but leave the top bar
  ['bShare', 'bTogether', 'bPresent', 'bStore', 'bFree'].forEach(id => { const b = $(id); if (b) b.classList.add('mGone'); });

  // ----- switching -----
  let mode = null;
  function setMode(m, keep) {
    if (m === mode && !keep) m = null;
    mode = m; app.dataset.mode = m || 'none';
    for (const [k, s] of Object.entries(sides)) s.classList.toggle('open', k === m);
    rail.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
    if (!keep || !browsing || browsing.m !== m) { if (browsing) { browsing = null; trayOpen = null; $('tTray').hidden = true; $('tools').hidden = true; } if (m === 'add' || m === 'design') cats(m); }
    if (m === 'ai') setTimeout(() => { $('msgs').scrollTop = $('msgs').scrollHeight; if (!coarse) $('askInput').focus(); }, 50);
    try { if (!narrow()) localStorage.setItem('sb-mode', m || 'none'); } catch {}
  }
  rail.onclick = e => { const b = e.target.closest('[data-m]'); if (b) setMode(b.dataset.m); };
  Object.values(sides).forEach(s => s.querySelectorAll('[data-mx],.sideX').forEach(b => b.onclick = () => setMode(null)));

  // Old code opens and closes the AI helper and templates: send that through the modes.
  const ids = { aiSide: 'ai', tplSide: 'tpl' };
  openPanel = function (id, on) {
    if (on) setMode(ids[id], true);
    else if (narrow() && mode === ids[id]) setMode(null);
  };

  // Start on the AI helper on computers, nothing open on phones (more room for the app).
  let saved = null; try { saved = localStorage.getItem('sb-mode'); } catch {}
  setMode(narrow() ? null : (saved && saved !== 'none' && sides[saved] ? saved : 'ai'), true);
  app.classList.add('modes');
  addEventListener('resize', () => { if (narrow() && mode && app.dataset.mode && !sides[mode].classList.contains('open')) setMode(null); });
})();
