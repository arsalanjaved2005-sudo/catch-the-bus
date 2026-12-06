// "My stuff" boxes for personal dashboards: calendars, any website's updates, sports, stocks and crypto,
// things of the day, bus arrivals at your stop, and trackers (to-do, water, sleep, habits, study timer, money).
// Loaded after widgets.js and personal.js, before builder.js: adds its boxes to window.WIDGETS, so the
// edit panel shows their settings. Private things (calendar links, your taps) stay in this phone's storage.
'use strict';
(function () {
  if (!window.WIDGETS) return;
  const W = window.WIDGETS, PD = window.PD || (window.PD = { news: {}, tell() {} });
  PD.extra = PD.extra || {}; // one short line per box for the Today note, e.g. "Water: 3 of 8 cups"
  PD.cal = PD.cal || null;
  const MIN = 60000;
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stop = e => e && e.stopPropagation();
  const on = (root, sel, fn) => root.querySelectorAll(sel).forEach(b => b.onclick = e => { stop(e); fn(b, e); });
  const keepIn = (root) => root.querySelectorAll('input,textarea,select').forEach(i => { i.onclick = stop; i.onkeydown = e => { e.stopPropagation(); }; });
  const store = {
    get(k, d = null) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const live = scr => scr.mode !== 'edit';
  const needTry = scr => { if (live(scr)) return false; toast('Try your app to tap this.'); return true; };
  const dk = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const daysBack = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return d; });
  const ago = t => { const m = Math.round((Date.now() - t) / MIN); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
  const hm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(/\s/g, '');
  const num = (v, d = 0) => { const n = parseFloat(String(v).replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : d; };
  const feed = body => { if (!AI.url) return Promise.reject(Object.assign(new Error('off'), { code: 'off' })); return AI.post('/feed', body); };
  const cached = (key, ttl, fn) => { const c = store.get(key); if (c && Date.now() - c.at < ttl) return Promise.resolve(c.v); return fn().then(v => { store.set(key, { at: Date.now(), v }); return v; }, e => { if (c) return c.v; throw e; }); };
  const shell = (el, emoji, cls = '') => { el.innerHTML = `<div class="gHead"><span>${emoji} <span class="msT"></span></span><small></small></div><div class="gBody ${cls}"></div>`; return { t: el.querySelector('.msT'), head: el.querySelector('.gHead small'), body: el.querySelector('.gBody') }; };
  const oops = e => e && e.code === 'off' ? 'This needs the app’s helper server, which isn’t switched on.' : e && e.code === 'limit' ? 'Checked a lot today. Try again tomorrow.' : 'Couldn’t load this right now. Try again soon.';
  const every = (fn, ms) => { const iv = setInterval(() => { if (!document.hidden) fn(); }, ms); return () => clearInterval(iv); };

  const T = {}, info = {}, defaults = {}, sizes = {};
  const add = (k, type, i, d, w) => { T[k] = type; info[k] = i; defaults[k] = d; sizes[k] = w; };

  // ======================================================================
  // Calendar: Google, Outlook or iPhone calendar, from its private link
  // ======================================================================
  const HOW = {
    google: ['Google', ['On a computer, open <b>Google Calendar</b>', 'Click ⚙️ <b>Settings</b>, then your calendar on the left', 'Under <b>Integrate calendar</b>, copy the <b>Secret address in iCal format</b>']],
    outlook: ['Outlook', ['Open <b>Outlook</b> on the web (UW email works too)', '⚙️ <b>Settings</b> → <b>Calendar</b> → <b>Shared calendars</b>', 'Under <b>Publish a calendar</b>, pick your calendar and <b>Can view all details</b>, press Publish, copy the <b>ICS</b> link']],
    iphone: ['iPhone', ['Open the <b>Calendar</b> app, tap <b>Calendars</b>', 'Tap ⓘ next to your calendar, turn on <b>Public Calendar</b>', 'Tap <b>Share Link</b> and copy it. Anyone with this link can see the calendar.']]
  };
  add('cal', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '🗓️');
      const KEY = 'ms-cal-' + x.id;
      let how = 'google', err = '', dead = false;
      const setup = () => {
        head.textContent = 'Not linked';
        body.innerHTML = `<p class="gAsk">See your classes, clubs and shifts here. Paste your calendar’s private link once.</p>
          <div class="chipRow msHow">${Object.entries(HOW).map(([k, v]) => `<button type="button" data-h="${k}" class="${k === how ? 'on' : ''}">${v[0]}</button>`).join('')}</div>
          <ol class="pdSteps">${HOW[how][1].map(s => `<li>${s}</li>`).join('')}</ol>
          <form class="gGuess pdLink" autocomplete="off"><input inputmode="url" placeholder="Paste the link here" aria-label="Your calendar link"><button type="submit">Connect</button></form>
          ${err ? `<p class="gAsk pdErr">${E(err)}</p>` : ''}<p class="gNote">🔒 Your link stays on this phone. It never goes into links you share.</p>`;
        keepIn(body);
        on(body, '.msHow button', b => { how = b.dataset.h; setup(); });
        body.querySelector('form').onsubmit = e => {
          e.preventDefault(); stop(e);
          const v = body.querySelector('input').value.trim(); if (!v) return;
          body.innerHTML = '<p class="gAsk">Checking your calendar…</p>';
          feed({ kind: 'cal', link: v }).then(d => { store.set(KEY, v); store.set(KEY + '-c', { at: Date.now(), v: d.items || [] }); err = ''; markDid('stat'); draw(d.items || [], Date.now()); })
            .catch(er => { err = er.code === 'bad_link' ? 'That isn’t a calendar link I can read. Check the steps above.' : er.code === 'link_dead' ? 'That link doesn’t work anymore. Copy a fresh one.' : oops(er); setup(); });
        };
      };
      const evDate = it => it.allDay ? new Date(it.when + 'T00:00:00') : new Date(it.when);
      const draw = (items, at) => {
        if (dead) return;
        const now = new Date(), rest = items.filter(it => (it.end ? new Date(it.end) : new Date(evDate(it).getTime() + (it.allDay ? 864e5 : 36e5))) >= now);
        PD.cal = rest;
        const todays = rest.filter(it => dk(evDate(it)) === dk());
        PD.extra[x.id] = todays.length ? `Calendar today: ${todays.slice(0, 3).map(it => `${it.title}${it.allDay ? '' : ' at ' + hm(evDate(it))}`).join(', ')}` : 'Calendar: nothing else today';
        head.textContent = 'Updated ' + ago(at);
        const next = rest[0];
        const groups = {}; for (const it of rest.slice(0, 8)) { const k = dk(evDate(it)); (groups[k] = groups[k] || []).push(it); }
        const dayLbl = k => k === dk() ? 'Today' : k === dk(new Date(Date.now() + 864e5)) ? 'Tomorrow' : new Date(k + 'T12:00').toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
        body.innerHTML = `<div class="msMini">${next ? `<b>${next.allDay ? 'All day' : hm(evDate(next))}</b><span>${E(next.title)}</span><small>${E(dayLbl(dk(evDate(next))))}</small>` : '<span>Nothing coming up</span>'}</div>
          <div class="msFull">${rest.length ? Object.entries(groups).map(([k, l]) => `<p class="msDay">${E(dayLbl(k))}</p><div class="gList">${l.map(it => `<div class="gItem msEv"><span class="msTime">${it.allDay ? 'All day' : hm(evDate(it))}</span><span class="pdTx"><b>${E(it.title)}</b>${it.where ? `<small>📍 ${E(it.where)}</small>` : ''}</span></div>`).join('')}</div>`).join('') : '<p class="gAsk">Nothing in the next two weeks. 🎉</p>'}
          <div class="chipRow"><button type="button" class="msRe">↻ Refresh</button><button type="button" class="msForget">Forget my link</button></div></div>`;
        on(body, '.msRe', () => load(true));
        on(body, '.msForget', () => { store.set(KEY, null); store.set(KEY + '-c', null); delete PD.extra[x.id]; PD.cal = null; PD.tell(); setup(); });
        PD.tell();
      };
      const load = (force) => {
        const link = store.get(KEY); if (!link) return setup();
        const c = store.get(KEY + '-c'); if (c && !force && Date.now() - c.at < 15 * MIN) return draw(c.v, c.at);
        if (c) draw(c.v, c.at); else body.innerHTML = '<p class="gAsk">Checking your calendar…</p>';
        feed({ kind: 'cal', link }).then(d => { store.set(KEY + '-c', { at: Date.now(), v: d.items || [] }); draw(d.items || [], Date.now()); }, er => { if (!c) { err = oops(er); setup(); } });
      };
      load();
      const off = every(() => load(), 15 * MIN);
      return { update(xx) { t.textContent = xx.title || 'Calendar'; }, destroy() { dead = true; off(); delete PD.extra[x.id]; } };
    }
  }, { name: 'Calendar', e: '🗓️', d: 'Google, Outlook or iPhone calendar', minCols: 2, fields: [['title', 'Title']] }, { title: 'Calendar' }, 4);

  // ======================================================================
  // Updates: any YouTube channel, subreddit, blog, podcast or news site
  // ======================================================================
  const FEEDS = [['🚀 NASA on YouTube', 'https://www.youtube.com/@NASA'], ['🧪 Veritasium', 'https://www.youtube.com/@veritasium'], ['🎙️ NPR podcast', 'https://feeds.npr.org/510289/podcast.xml'], ['📰 UW News', 'https://www.washington.edu/news/'], ['📌 Pinterest ideas', 'https://www.pinterest.com/pinterest/']];
  const site = u => { try { return new URL(/^https?:/.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const icon = u => /youtube/.test(site(u)) ? '▶️' : /reddit/.test(site(u)) ? '💬' : /pinterest/.test(site(u)) ? '📌' : /podcast|feeds\.|anchor|spotify/.test(u) ? '🎙️' : '📰';
  add('feed', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '<span class="msIc">📰</span>');
      const ic = el.querySelector('.msIc');
      let dead = false, cur = null, err = '';
      const xx = () => findSec(x.id) || x;
      const url = () => xx().url || '';
      // A topic to follow (like "La Liga"). Boxes made before topics existed fall back to their title.
      const topic = () => String(xx().q || '').trim();
      const setIt = (k, v) => { const y = findSec(x.id); if (y) { checkpoint(); y[k] = v; save(); } else x[k] = v; };
      const isLink = v => /^https?:\/\/|^[\w-]+(\.[\w-]+)+(\/|$)/i.test(v) && !/\s/.test(v);
      const setup = () => {
        head.textContent = '';
        body.innerHTML = `<p class="gAsk msAsk">Type a topic, like <b>La Liga</b>, or paste a YouTube, Pinterest, blog or podcast link.</p>
          <form class="gGuess pdLink msLink" autocomplete="off"><input placeholder="Topic or link" aria-label="Topic or link"><button type="submit">Show</button></form>
          ${err ? `<p class="msErr">${E(err)}</p>` : ''}<div class="chipRow">${FEEDS.map(([l, u]) => `<button type="button" data-u="${E(u)}">${E(l)}</button>`).join('')}</div>`;
        keepIn(body);
        body.querySelector('form').onsubmit = e => { e.preventDefault(); stop(e); const v = body.querySelector('input').value.trim(); if (!v) return; err = ''; if (isLink(v)) { setIt('url', v); } else { setIt('url', ''); setIt('q', v); if (!xx().title) setIt('title', v); } load(); };
        on(body, '[data-u]', b => { err = ''; setIt('url', b.dataset.u); load(); });
      };
      const show = (d, label) => {
        head.textContent = label;
        if (!xx().title) t.textContent = d.name || label;
        const it = d.items.slice(0, 4);
        // Pinterest is pictures: show a photo grid instead of a list
        const pins = /pinterest/.test(label) && it.every(n => n.img);
        body.innerHTML = pins ? `<div class="msPins">${it.map(n => `<a href="${E(n.link)}" target="_blank" rel="noopener"><img alt="${E(n.title)}" src="${E(n.img)}" loading="lazy"></a>`).join('')}</div>${scr.mode === 'edit' ? '<div class="chipRow"><button type="button" class="msChange">Change</button></div>' : ''}` : `<div class="gList">${it.map((n, i) => `<a class="gItem pdNews1${i ? '' : ' pdTop'}" href="${E(n.link)}" target="_blank" rel="noopener"><span class="pdTx"><b>${E(n.title)}</b><small>${n.when ? ago(Date.parse(n.when)) : ''}${n.when && site(n.link) && !/bing|google/.test(site(n.link)) && label === 'News' ? ' · ' + E(site(n.link)) : ''}</small></span><span class="pdGo">›</span></a>`).join('')}</div>${scr.mode === 'edit' ? '<div class="chipRow"><button type="button" class="msChange">Change</button></div>' : ''}`;
        body.querySelectorAll('a').forEach(a => a.addEventListener('click', stop));
        on(body, '.msChange', () => { setIt('url', ''); setIt('q', ''); err = ''; setup(); });
        if (it[0]) PD.extra[x.id] = `Newest from ${d.name || label}: ${it[0].title}`;
        markDid('stat');
      };
      const fail = msg => {
        err = msg;
        if (scr.mode === 'edit') { setup(); return; }
        body.innerHTML = `<p class="msErr">${E(msg)}</p>`;
      };
      const byTopic = q => cached('ms-topic-' + q.toLowerCase(), 15 * MIN, () => feed({ kind: 'topic', q }));
      const load = () => {
        const u = url(), q = topic() || String(xx().title || '').trim(); cur = u + '|' + q;
        if (!u && !q) return setup();
        const key = cur;
        ic.textContent = u ? icon(u) : '📰';
        body.innerHTML = '<p class="gAsk">Loading the newest posts…</p>';
        const viaTopic = () => byTopic(q).then(d => { if (!dead && cur === key) show(d, 'News'); });
        (u ? cached('ms-feed-' + u, 15 * MIN, () => feed({ kind: 'rss', link: u })).then(d => { if (!dead && cur === key) show(d, site(u)); }) : viaTopic())
          .catch(er => {
            if (dead || cur !== key) return;
            // The link didn't work: follow the topic instead, if there is one
            if (u && q) return viaTopic().catch(() => fail('No updates found. Try another topic or link.'));
            fail(er.code === 'no_feed' ? (u ? 'No updates at that link. Try a topic instead.' : 'No news on that topic yet.') : er.code === 'bad_link' ? 'That isn’t a web link.' : oops(er));
          });
      };
      load();
      const off = every(load, 15 * MIN);
      return { update(xx2) { t.textContent = xx2.title || 'Updates'; if ((xx2.url || '') + '|' + (String(xx2.q || '').trim() || String(xx2.title || '').trim()) !== cur) load(); }, destroy() { dead = true; off(); delete PD.extra[x.id]; } };
    }
  }, { name: 'Updates', e: '📺', d: 'News on any topic, or YouTube, Pinterest, blogs, podcasts', minCols: 2, fields: [['title', 'Title'], ['q', 'Topic (like La Liga)'], ['url', 'Or a link (YouTube, Pinterest, blog, podcast)']] }, { title: '', q: '', url: '' }, 4);

  // ======================================================================
  // Sports scores
  // ======================================================================
  const TEAMGROUPS = [
    ['Seattle', [['huskiesfb', '🏈 Huskies football'], ['huskiesbb', '🏀 Huskies basketball'], ['huskieswbb', '🏀 Huskies women'], ['seahawks', '🏈 Seahawks'], ['mariners', '⚾ Mariners'], ['kraken', '🏒 Kraken'], ['storm', '🏀 Storm'], ['sounders', '⚽ Sounders']]],
    ['Cricket', [['cricketpak', '🏏 Pakistan'], ['cricketind', '🏏 India'], ['cricketeng', '🏏 England'], ['cricketaus', '🏏 Australia'], ['cricketnz', '🏏 New Zealand'], ['cricketsa', '🏏 South Africa'], ['cricketwi', '🏏 West Indies'], ['cricketsl', '🏏 Sri Lanka'], ['cricketban', '🏏 Bangladesh'], ['cricket', '🏏 All cricket today']]],
    ['Football (soccer)', [['epl', '⚽ Premier League'], ['laliga', '⚽ La Liga'], ['bundesliga', '⚽ Bundesliga'], ['seriea', '⚽ Serie A'], ['ligue1', '⚽ Ligue 1'], ['ucl', '⚽ Champions League'], ['mls', '⚽ MLS'], ['worldcup', '⚽ World Cup']]],
    ['Clubs', [['barcelona', '⚽ Barcelona'], ['realmadrid', '⚽ Real Madrid'], ['atletico', '⚽ Atlético Madrid'], ['arsenal', '⚽ Arsenal'], ['mancity', '⚽ Man City'], ['liverpool', '⚽ Liverpool'], ['manutd', '⚽ Man United'], ['chelsea', '⚽ Chelsea'], ['bayern', '⚽ Bayern Munich'], ['psg', '⚽ PSG'], ['intermiami', '⚽ Inter Miami'], ['lakers', '🏀 Lakers'], ['warriors', '🏀 Warriors'], ['celtics', '🏀 Celtics'], ['chiefs', '🏈 Chiefs']]],
    ['US leagues', [['nfl', '🏈 NFL today'], ['nba', '🏀 NBA today'], ['wnba', '🏀 WNBA today'], ['mlb', '⚾ MLB today'], ['nhl', '🏒 NHL today'], ['cfb', '🏈 College football'], ['cbb', '🏀 College basketball'], ['ufc', '🥊 UFC']]]
  ];
  const TEAMS = TEAMGROUPS.flatMap(g => g[1]);
  const teamRow = g => `<div class="msGame${g.state === 'in' ? ' live' : ''}">${g.teams.map(tm => `<div class="msTeam${tm.win ? ' win' : ''}${tm.mine ? ' mine' : ''}">${tm.logo ? `<img alt="" src="${E(tm.logo)}">` : '<i></i>'}<span>${E(tm.name)}</span><b${tm.score.length > 5 ? ' class="long"' : ''}>${E(tm.score)}</b></div>`).join('')}<small>${g.league ? E(g.league) + ' · ' : ''}${g.state === 'in' ? '🔴 ' + E(g.detail) : g.state === 'pre' ? new Date(g.when).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + hm(new Date(g.when)) : E(g.detail || 'Final')}</small></div>`;
  add('sports', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '🏟️');
      let dead = false, team = null;
      const pick = () => (live(scr) && store.get('ms-team-' + x.id)) || (findSec(x.id) || x).team || 'huskiesfb';
      const load = () => {
        const k = pick(); team = k;
        body.innerHTML = `<label class="msTeams"><span>Team or league</span><select aria-label="Team or league">${TEAMGROUPS.map(([g, l]) => `<optgroup label="${E(g)}">${l.map(([v, n]) => `<option value="${v}"${v === k ? ' selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')}</select></label><div class="msScores"><p class="gAsk">Loading scores…</p></div>`;
        const sel = body.querySelector('.msTeams select');
        ['pointerdown', 'mousedown', 'click', 'touchstart'].forEach(ev => sel.addEventListener(ev, e => e.stopPropagation()));
        sel.onchange = () => { const v = sel.value; if (scr.mode === 'edit') { const y = findSec(x.id); if (y) { checkpoint(); y.team = v; save(); } } else store.set('ms-team-' + x.id, v); load(); };
        const box = body.querySelector('.msScores');
        cached('ms-sp-' + k, 60 * 1000, () => feed({ kind: 'sports', team: k })).then(d => {
          if (dead || team !== k) return;
          t.textContent = (findSec(x.id) || x).title || d.name;
          head.textContent = d.record || (d.live.length ? 'LIVE' : '');
          const parts = [];
          if (d.live.length) parts.push(`<p class="msDay">Live now</p>${d.live.slice(0, 2).map(teamRow).join('')}`);
          if (d.next.length) parts.push(`<p class="msDay">Next</p>${d.next.slice(0, d.live.length ? 1 : 2).map(teamRow).join('')}`);
          if (d.past.length) parts.push(`<p class="msDay">Last</p>${d.past.slice(0, 2).map(teamRow).join('')}`);
          box.innerHTML = parts.join('') || `<p class="gAsk">${/^cricket/.test(k) ? 'No matches today. Scores show up here on match days.' : 'No games right now.'}</p>`;
          const g = d.live[0] || d.next[0];
          if (g) PD.extra[x.id] = `${d.name}: ${g.state === 'in' ? 'playing now' : 'next game ' + new Date(g.when).toLocaleDateString([], { weekday: 'long' }) + ' ' + hm(new Date(g.when))} (${g.teams.map(tm => tm.name).join(' vs ')})`;
          markDid('stat');
        }).catch(er => { if (!dead) box.innerHTML = `<p class="gAsk">${E(oops(er))}</p>`; });
      };
      load();
      const off = every(() => { if (team) load(); }, 2 * MIN);
      return { update(xx) { if ((xx.team || 'huskiesfb') !== team && !(live(scr) && store.get('ms-team-' + x.id))) load(); }, destroy() { dead = true; off(); delete PD.extra[x.id]; } };
    }
  }, { name: 'Sports scores', e: '🏟️', d: 'Cricket, football, NBA, Seattle teams and more', minCols: 2, fields: [['title', 'Title'], ['team', 'Team or league', 'pick', TEAMGROUPS]] }, { team: 'huskiesfb' }, 4);

  // ======================================================================
  // Stocks and crypto, with a graph you can scrub with your finger
  // ======================================================================
  const RANGES = [['1d', '1D'], ['5d', '1W'], ['1m', '1M'], ['6m', '6M'], ['1y', '1Y']];
  const money = (v, cur = 'USD') => v == null ? '–' : (cur === 'USD' ? '$' : '') + (v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : v >= 1 ? v.toFixed(2) : v.toPrecision(3));
  const pct = c => c == null ? '' : `${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(2)}%`;
  function lineSvg(pts, { w = 320, h = 120, up = true, id = 'g', area = true } = {}) {
    if (!pts || pts.length < 2) return '';
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * 0.12 || 1;
    const X = v => (v - x0) / ((x1 - x0) || 1) * w, Y = v => h - 4 - (v - lo + pad) / (hi - lo + 2 * pad) * (h - 8);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    const c = up ? 'var(--up,#3ddc97)' : 'var(--down,#ff5d6c)', last = pts[pts.length - 1];
    return `<svg class="msLine" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" data-x0="${x0}" data-x1="${x1}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
      ${area ? `<path d="${d}L${w},${h}L0,${h}Z" fill="url(#${id})"/>` : ''}<path d="${d}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
      <line class="msCross" x1="0" x2="0" y1="0" y2="${h}" vector-effect="non-scaling-stroke"/><circle class="msDot" cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="3.5" fill="${c}"/></svg>`;
  }
  add('stocks', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '📈');
      let dead = false, focus = 0, data = null, key = '';
      const xx = () => findSec(x.id) || x;
      const syms = () => { const v = xx().symbols, l = Array.isArray(v) ? v : String(v || '').split(/[,\s]+/); return (l.filter(Boolean).length ? l : ['AAPL']).map(s => String(s).trim().toUpperCase()).filter(Boolean).slice(0, 6); };
      const range = () => store.get('ms-rg-' + x.id) || xx().span || '1m';
      const draw = () => {
        if (dead || !data) return;
        const items = data.items, f = items[focus] || items[0], up = (f.change ?? 0) >= 0, rg = range();
        const others = items.filter(i => i !== f);
        head.textContent = f.open === 'REGULAR' ? '● Market open' : f.crypto ? '● 24/7' : f.open ? 'Market closed' : '';
        body.innerHTML = f.error ? `<p class="gAsk">Couldn’t find ${E(f.sym)}. Check the symbol (like AAPL or BTC).</p>` : `
          <div class="msQuote ${up ? 'up' : 'down'}"><div class="msSym"><b>${E(f.sym)}</b><small>${E(f.name || '')}</small></div>
            <div class="msPx"><b class="msP">${money(f.price, f.cur)}</b><span class="msC">${pct(f.change)} <small>${RANGES.find(r => r[0] === rg)[1]}</small></span></div></div>
          <div class="msChart ${up ? 'up' : 'down'}">${lineSvg(f.pts, { up, id: 'ms' + x.id })}<span class="msTip"></span></div>
          <div class="msRg">${RANGES.map(([v, l]) => `<button type="button" data-r="${v}" class="${v === rg ? 'on' : ''}">${l}</button>`).join('')}</div>
          ${others.length ? `<div class="gList msList">${others.map(o => `<button type="button" class="gItem msRow" data-s="${E(o.sym)}"><span class="pdTx"><b>${E(o.sym)}</b><small>${E(o.name || o.error || '')}</small></span><span class="msSpark">${o.pts ? lineSvg(o.pts, { w: 80, h: 28, up: (o.change ?? 0) >= 0, id: 'sp' + x.id + o.sym.replace(/\W/g, ''), area: false }) : ''}</span><span class="msRt"><b>${money(o.price, o.cur)}</b><small class="${(o.change ?? 0) >= 0 ? 'up' : 'down'}">${pct(o.change)}</small></span></button>`).join('')}</div>` : ''}
          <p class="gNote">Prices can be a few minutes late. Not advice to buy or sell.</p>`;
        // the small version: one price and a tiny line
        body.insertAdjacentHTML('afterbegin', f.error ? '' : `<div class="msMini msMiniQ ${up ? 'up' : 'down'}"><b>${E(f.sym)}</b><span class="msP">${money(f.price, f.cur)}</span><small>${pct(f.change)}</small>${lineSvg(f.pts, { w: 120, h: 34, up, id: 'mm' + x.id, area: true })}</div>`);
        on(body, '.msRg button', b => { store.set('ms-rg-' + x.id, b.dataset.r); load(); });
        on(body, '.msRow', b => { focus = items.findIndex(i => i.sym === b.dataset.s); draw(); });
        // Slide a finger along the graph to see the price at that moment
        const svg = body.querySelector('.msChart svg'), tip = body.querySelector('.msTip'), P = body.querySelector('.msQuote .msP'), C = body.querySelector('.msQuote .msC');
        if (svg && f.pts) {
          const cross = svg.querySelector('.msCross');
          const at = ev => {
            const r = svg.getBoundingClientRect(), fx = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
            const tx = f.pts[0][0] + fx * (f.pts[f.pts.length - 1][0] - f.pts[0][0]);
            const p = f.pts.reduce((a, b) => Math.abs(b[0] - tx) < Math.abs(a[0] - tx) ? b : a);
            cross.setAttribute('x1', fx * 320); cross.setAttribute('x2', fx * 320); svg.classList.add('scrub');
            const d = new Date(p[0]); tip.textContent = rg === '1d' || rg === '5d' ? d.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: rg === '1y' ? 'numeric' : undefined });
            tip.style.left = Math.max(8, Math.min(92, fx * 100)) + '%'; tip.hidden = false;
            P.textContent = money(p[1], f.cur); const ch = (p[1] - f.pts[0][1]) / f.pts[0][1] * 100; C.innerHTML = `${pct(ch)} <small>since start</small>`;
          };
          const end = () => { svg.classList.remove('scrub'); tip.hidden = true; P.textContent = money(f.price, f.cur); C.innerHTML = `${pct(f.change)} <small>${RANGES.find(r => r[0] === rg)[1]}</small>`; };
          svg.addEventListener('pointerdown', e => { stop(e); svg.setPointerCapture(e.pointerId); at(e); });
          svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || svg.hasPointerCapture(e.pointerId)) at(e); });
          svg.addEventListener('pointerup', end); svg.addEventListener('pointerleave', end); svg.addEventListener('click', stop);
          tip.hidden = true;
        }
        PD.extra[x.id] = 'Prices: ' + items.filter(i => !i.error).map(i => `${i.sym} ${money(i.price, i.cur)} (${pct(i.change)})`).join(', ');
      };
      const load = () => {
        const s = syms(), rg = range(); key = s.join(',') + '|' + rg; const my = key;
        if (!data) body.innerHTML = '<p class="gAsk">Loading prices…</p>';
        cached('ms-px-' + key, (rg === '1d' ? 2 : 10) * MIN, () => feed({ kind: 'prices', symbols: s, range: rg })).then(d => { if (dead || my !== key) return; data = d; if (focus >= d.items.length) focus = 0; draw(); markDid('stat'); })
          .catch(er => { if (!dead) body.innerHTML = `<p class="gAsk">${E(oops(er))}</p>`; });
      };
      load();
      const off = every(load, 2 * MIN);
      return { update(v) { t.textContent = v.title || (syms().length > 1 ? 'Stocks' : syms()[0]); const s = syms().join(',') + '|' + range(); if (s !== key) { focus = 0; load(); } }, destroy() { dead = true; off(); delete PD.extra[x.id]; } };
    }
  }, { name: 'Stocks', e: '📈', d: 'Live prices with a graph, stocks or crypto', minCols: 2, fields: [['title', 'Title'], ['symbols', 'Symbols (like AAPL, NVDA, BTC)', 'list'], ['span', 'Graph', 'seg', RANGES]] }, { title: '', symbols: ['AAPL', 'NVDA', 'MSFT', 'BTC'], span: '1m' }, 4);

  // ======================================================================
  // Things of the day: NASA space picture, word of the day, quote of the day
  // ======================================================================
  const DAILY = [['space', '🔭 Space picture'], ['word', '📖 Word of the day'], ['quote', '💬 Quote of the day']];
  add('daily', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '<span class="msIc">🔭</span>');
      const ic = el.querySelector('.msIc');
      let dead = false, what = null;
      const load = () => {
        const w = (findSec(x.id) || x).what || 'space'; what = w;
        ic.textContent = DAILY.find(d => d[0] === w)[1].split(' ')[0];
        t.textContent = (findSec(x.id) || x).title || DAILY.find(d => d[0] === w)[1].replace(/^\S+\s/, '');
        head.textContent = new Date().toLocaleDateString([], { month: 'short', day: 'numeric' });
        body.innerHTML = '<p class="gAsk">Loading today’s pick…</p>';
        cached('ms-daily-' + w + '-' + dk(), 6 * 60 * MIN, () => feed({ kind: 'daily', what: w })).then(d => {
          if (dead || what !== w) return;
          if (w === 'space') body.innerHTML = `<a class="msPic" href="${E(d.link)}" target="_blank" rel="noopener">${d.img ? `<img alt="${E(d.title)}" src="${E(d.img)}" loading="lazy">` : ''}<span><b>${E(d.title)}</b><small>© ${E(d.by)}</small></span></a><details class="msMore"><summary>What am I looking at?</summary><p>${E(d.text)}</p></details>`;
          else if (w === 'word') body.innerHTML = `<div class="msWord"><b>${E(d.title)}</b><p>${E(d.text)}</p><a href="${E(d.link)}" target="_blank" rel="noopener">More at ${E(d.by)} ›</a></div>`;
          else body.innerHTML = `<blockquote class="msQ">“${E(d.text)}”<small>${E(d.by)}</small></blockquote>`;
          body.querySelectorAll('a,summary').forEach(a => a.addEventListener('click', stop));
          if (w === 'word') PD.extra[x.id] = `Word of the day: ${d.title}`;
          markDid('stat');
        }).catch(er => { if (!dead) body.innerHTML = `<p class="gAsk">${E(oops(er))}</p>`; });
      };
      load();
      return { update(v) { if ((v.what || 'space') !== what) load(); else t.textContent = v.title || DAILY.find(d => d[0] === what)[1].replace(/^\S+\s/, ''); }, destroy() { dead = true; delete PD.extra[x.id]; } };
    }
  }, { name: 'Of the day', e: '🔭', d: 'Space picture, word or quote of the day', minCols: 2, fields: [['what', 'Show', 'seg', DAILY.map(([v, l]) => [v, l.replace(/^\S+\s/, '')])], ['title', 'Title']] }, { what: 'space' }, 2);

  // ======================================================================
  // Bus arrivals at your stop (King County Metro, refreshed every few minutes, no key)
  // ======================================================================
  let STOPS = null;
  const stopsList = () => STOPS || (STOPS = fetch('../stops.json').then(r => r.json()).then(d => d.stops));
  const shardOf = id => { let n = 0; for (const c of String(id)) n += c.charCodeAt(0); return n % 32; };
  const meters = (a, b) => { const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 12742e3 * Math.asin(Math.sqrt(h)); };
  add('busstop', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '🚏');
      let dead = false, pick = null;
      const mine = () => (live(scr) && store.get('ms-stop-' + x.id)) || ((findSec(x.id) || x).stop ? { id: (findSec(x.id) || x).stop, name: (findSec(x.id) || x).stopName } : null);
      const choose = s => { if (scr.mode === 'edit') { const y = findSec(x.id); if (y) { checkpoint(); y.stop = s.id; y.stopName = s.name; save(); } } else store.set('ms-stop-' + x.id, s); load(); };
      const list = (stops, here) => `<div class="gList">${stops.map(s => `<button type="button" class="gItem msStopPick" data-id="${E(s[0])}" data-n="${E(s[1])}"><span class="pdTx"><b>${E(s[1])}</b><small>Stop ${E(s[0])}${here ? ' · ' + Math.round(meters(here, [s[2], s[3]])) + ' m away' : ''}</small></span><span class="pdGo">›</span></button>`).join('')}</div>`;
      const setup = (msg = '') => {
        t.textContent = 'Bus stop'; head.textContent = '';
        body.innerHTML = `<p class="gAsk">See when the next buses come to your stop.</p><div class="chipRow"><button type="button" class="msNear on">📍 Stops near me</button></div>
          <form class="gGuess pdLink" autocomplete="off"><input placeholder="Or type a street or stop number" aria-label="Find a stop"><button type="submit">Find</button></form><div class="msFound">${msg ? `<p class="gAsk">${E(msg)}</p>` : ''}</div>`;
        keepIn(body);
        const found = body.querySelector('.msFound');
        const wire = () => on(found, '.msStopPick', b => choose({ id: b.dataset.id, name: b.dataset.n }));
        on(body, '.msNear', () => locate(pos => stopsList().then(all => { found.innerHTML = list(all.map(s => [s, meters(pos, [s[2], s[3]])]).sort((a, b) => a[1] - b[1]).slice(0, 5).map(a => a[0]), pos); wire(); })));
        body.querySelector('form').onsubmit = e => {
          e.preventDefault(); stop(e); const q = body.querySelector('input').value.trim().toLowerCase(); if (!q) return;
          stopsList().then(all => { const words = q.split(/\s+|&|\band\b/).filter(Boolean); const hits = all.filter(s => s[0] === q || words.every(w => s[1].toLowerCase().includes(w))).slice(0, 6); found.innerHTML = hits.length ? list(hits) : '<p class="gAsk">No stop found. Try fewer words, like “45th”.</p>'; wire(); });
        };
      };
      const load = () => {
        const s = mine(); pick = s; if (!s) return setup();
        t.textContent = (findSec(x.id) || x).title || s.name || 'Bus stop';
        fetch(`../arrivals/${shardOf(s.id)}.json?t=${Math.floor(Date.now() / 60000)}`).then(r => r.json()).then(d => {
          if (dead || pick !== s) return;
          const now = Date.now() / 1000, rows = (d.stops[s.id] || []).filter(r => r[2] >= now - 30).slice(0, 5);
          head.textContent = 'Updated ' + ago(d.t * 1000);
          const mins = r => Math.max(0, Math.round((r[2] - now) / 60));
          body.innerHTML = `<div class="msMini">${rows[0] ? `<b>${mins(rows[0]) || 'Now'}${mins(rows[0]) ? '<small> min</small>' : ''}</b><span>${E(rows[0][0])} to ${E(rows[0][1])}</span>` : '<span>No buses soon</span>'}</div>
            <div class="msFull">${rows.length ? `<div class="gList">${rows.map(r => `<div class="gItem msBus"><span class="gBadge msRoute">${E(r[0])}</span><span class="pdTx"><b>${E(r[1] || 'Route ' + r[0])}</b><small>${hm(new Date(r[2] * 1000))}${r[3] > 1 ? ` · <span class="late">${r[3]} min late</span>` : r[3] < -1 ? ` · <span class="early">${-r[3]} min early</span>` : r[3] != null ? ' · on time' : ''}</small></span><span class="msMin"><b>${mins(r) || 'Now'}</b>${mins(r) ? '<small>min</small>' : ''}</span></div>`).join('')}</div>` : '<p class="gAsk">No buses in the next hour.</p>'}
            ${scr.mode === 'edit' || live(scr) ? '<div class="chipRow"><button type="button" class="msChange">Pick another stop</button></div>' : ''}<p class="gNote">Live from King County Metro. Times can be a few minutes off.</p></div>`;
          on(body, '.msChange', () => { if (scr.mode === 'edit') { const y = findSec(x.id); if (y) { checkpoint(); delete y.stop; delete y.stopName; save(); } } else store.set('ms-stop-' + x.id, null); setup(); });
          if (rows[0]) PD.extra[x.id] = `Next bus at ${s.name}: route ${rows[0][0]} in ${mins(rows[0])} min`;
          markDid('stat');
        }).catch(() => { if (!dead) body.innerHTML = '<p class="gAsk">Couldn’t load bus times right now.</p>'; });
      };
      load();
      const off = every(() => { if (pick) load(); }, MIN);
      return { update(v) { const s = mine(); if ((s && s.id) !== (pick && pick.id)) load(); }, destroy() { dead = true; off(); delete PD.extra[x.id]; } };
    }
  }, { name: 'Bus stop', e: '🚏', d: 'Next buses at your stop', minCols: 2, fields: [['title', 'Title']] }, {}, 4);

  // ======================================================================
  // Trackers: everything saved on this phone only
  // ======================================================================
  const mine = (id, d) => Object.assign({}, d, store.get('ms-' + id, {}));
  const keep = (id, v) => store.set('ms-' + id, v);

  // ---------- To-do list ----------
  add('todo', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '✅');
      const draw = () => {
        const s = mine(x.id, { items: [] }), open = s.items.filter(i => !i.done), done = s.items.filter(i => i.done);
        head.textContent = s.items.length ? `${done.length} of ${s.items.length} done` : '';
        PD.extra[x.id] = `To-do: ${open.length} left${open[0] ? ` (next: ${open[0].t})` : ''}`;
        body.innerHTML = `<div class="msMini"><b>${open.length}</b><span>to do</span>${open[0] ? `<small>${E(open[0].t)}</small>` : ''}</div>
          <div class="msFull"><form class="gGuess msAdd" autocomplete="off"><input maxlength="80" placeholder="Add something to do" aria-label="Add a to-do"><button type="submit">Add</button></form>
          ${s.items.length ? `<div class="gList">${[...open, ...done].slice(0, 12).map(i => `<div class="gItem pdItem${i.done ? ' done' : ''}"><button type="button" class="pdTick msTick" data-id="${i.id}" aria-label="Done">${i.done ? '↺' : ''}</button><span class="pdTx"><b>${E(i.t)}</b></span><button type="button" class="msX" data-id="${i.id}" aria-label="Remove">✕</button></div>`).join('')}</div>` : '<p class="gAsk">Nothing yet. Add your first thing!</p>'}
          ${done.length ? '<div class="chipRow"><button type="button" class="msClear">Clear done</button></div>' : ''}</div>`;
        keepIn(body);
        body.querySelector('form').onsubmit = e => { e.preventDefault(); stop(e); const inp = body.querySelector('input'), v = inp.value.trim(); if (!v) return; const s2 = mine(x.id, { items: [] }); s2.items.unshift({ id: Date.now().toString(36), t: v }); keep(x.id, s2); draw(); body.querySelector('input').focus(); PD.tell(); };
        on(body, '.msTick', b => { const s2 = mine(x.id, { items: [] }), i = s2.items.find(i => i.id === b.dataset.id); if (i) { i.done = !i.done; if (i.done) toast('Done! ✅'); } keep(x.id, s2); draw(); PD.tell(); });
        on(body, '.msX', b => { const s2 = mine(x.id, { items: [] }); s2.items = s2.items.filter(i => i.id !== b.dataset.id); keep(x.id, s2); draw(); });
        on(body, '.msClear', () => { const s2 = mine(x.id, { items: [] }); s2.items = s2.items.filter(i => !i.done); keep(x.id, s2); draw(); });
      };
      draw();
      return { update(v) { t.textContent = v.title || 'To do'; }, destroy() { delete PD.extra[x.id]; } };
    }
  }, { name: 'To-do list', e: '✅', d: 'Add things, tick them off', minCols: 2, fields: [['title', 'Title']] }, { title: 'To do' }, 4);

  // ======================================================================
  // Chores and reminders: add, tick, delete; an optional time and repeat.
  // At the time, the phone shows a notification (while the app is open or was just open) and a pop-up in the app.
  // Everything is saved on this phone.
  // ======================================================================
  const REPEAT = [['once', 'Once'], ['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends'], ['weekly', 'Every week'], ['monthly', 'Every month']];
  const QUICK = [['🗑️', 'Take out trash'], ['🧺', 'Laundry'], ['🍽️', 'Dishes'], ['🛏️', 'Make bed'], ['💊', 'Take meds'], ['🪴', 'Water plants'], ['🧹', 'Clean room'], ['🛒', 'Groceries']];
  const repLabel = r => ({ daily: 'every day', weekdays: 'weekdays', weekends: 'weekends', weekly: 'every week', monthly: 'every month' }[r] || '');
  const ampm = hhmm => { if (!hhmm) return ''; const [h, m] = hhmm.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return hm(d); };
  // Is this chore on today's list? (Weekly ones come back on the same weekday they were made.)
  const dueToday = (i, d = new Date()) => i.rep === 'daily' || !i.rep || i.rep === 'once' ? true : i.rep === 'weekdays' ? d.getDay() > 0 && d.getDay() < 6 : i.rep === 'weekends' ? d.getDay() === 0 || d.getDay() === 6 : i.rep === 'monthly' ? d.getDate() === (i.md ?? d.getDate()) : i.rep === 'weekly' ? d.getDay() === (i.wd ?? d.getDay()) : true;
  const isDone = i => i.rep && i.rep !== 'once' ? i.doneOn === dk() : !!i.done;
  // One chores list per phone, shared by every chores box (the Home peek and the Chores page show the same list)
  const CH = 'ms-chores';
  const choresOf = () => Object.assign({ items: [] }, store.get(CH, {}));
  const keepChores = v => store.set(CH, v);
  // Starter chores the maker (or the AI) put in the box, added once on each phone
  const seed = x => {
    const s = choresOf(), src = (findSec(x.id) || x).items;
    if (s.seeded || !Array.isArray(src) || !src.length) return;
    s.items = src.slice(0, 12).map((raw, n) => {
      const m = String(raw).match(/^(.*?)(?:\s+(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?\s*$/i) || [];
      let time = '';
      if (m[2]) { let h = +m[2]; const ap = (m[4] || '').toLowerCase(); if (ap === 'pm' && h < 12) h += 12; else if (ap === 'am' && h === 12) h = 0; else if (!ap && h < 7) h += 12; time = String(Math.min(h, 23)).padStart(2, '0') + ':' + (m[3] || '00'); }
      return { id: 's' + n + Date.now().toString(36), t: (m[1] || String(raw)).trim().slice(0, 80), time, rep: 'daily' };
    });
    s.seeded = 1; keepChores(s);
  };
  // Notifications: one checker for the whole page, looking at every chores box on this phone
  const Rem = window.MSReminders || (window.MSReminders = {
    boxes: new Set(), timer: null, reg: null,
    can: () => 'Notification' in window,
    allowed: () => 'Notification' in window && Notification.permission === 'granted',
    async ask() {
      if (!this.can()) { toast('This phone can’t show notifications from web apps. Reminders will pop up in the app.'); return false; }
      const p = await Notification.requestPermission().catch(() => 'denied');
      if (p !== 'granted') toast('Notifications are off. You can turn them on in your phone’s settings.');
      await this.worker();
      return p === 'granted';
    },
    async worker() {
      if (this.reg || !('serviceWorker' in navigator)) return this.reg;
      try { this.reg = await navigator.serviceWorker.register('sw.js'); } catch { this.reg = null; }
      return this.reg;
    },
    async show(title, body) {
      try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch {}
      toast('🔔 ' + title);
      if (!this.allowed()) return;
      const reg = await this.worker();
      const opts = { body, tag: 'ms-' + title, icon: document.querySelector('link[rel="icon"]')?.href, renotify: true };
      try { if (reg && reg.showNotification) return await reg.showNotification(title, opts); new Notification(title, opts); } catch {}
    },
    check() {
      const now = new Date(), today = dk(now);
      if (this.boxes.size) {
        const s = choresOf(); let changed = false;
        for (const i of s.items) {
          if (!i.time || isDone(i) || !dueToday(i, now) || i.firedOn === today) continue;
          // fire at the time, or up to 30 minutes late if the app was closed then
          const [h, m] = i.time.split(':').map(Number), at = new Date(now); at.setHours(h, m, 0, 0);
          if (now >= at && now - at < 30 * MIN) { i.firedOn = today; changed = true; this.show(i.t, `It’s ${ampm(i.time)}${i.rep && i.rep !== 'once' ? ' · ' + repLabel(i.rep) : ''}`); }
        }
        if (changed) { keepChores(s); document.dispatchEvent(new CustomEvent('ms-chores')); }
      }
    },
    start() { if (!this.timer) { this.timer = setInterval(() => this.check(), 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.check(); }); } }
  });
  add('chores', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '🧹');
      let rep = 'once', time = '';
      seed(x);
      const bump = () => document.dispatchEvent(new CustomEvent('ms-chores'));
      const draw = () => {
        const s = choresOf(), now = new Date(), nowHM = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        const today = s.items.filter(i => dueToday(i)), open = today.filter(i => !isDone(i)), done = today.filter(isDone), later = s.items.filter(i => !dueToday(i));
        const sorted = list => list.slice().sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0);
        const nextTimed = sorted(open).find(i => i.time && i.time >= nowHM);
        head.textContent = today.length ? `${done.length} of ${today.length} done` : '';
        PD.extra[x.id] = `Chores: ${open.length} left today${nextTimed ? ` (next: ${nextTimed.t} at ${ampm(nextTimed.time)})` : open[0] ? ` (next: ${open[0].t})` : ''}`;
        const row = i => { const late = i.time && !isDone(i) && dueToday(i) && i.time < nowHM; return `<div class="gItem pdItem msCh${isDone(i) ? ' done' : ''}"><button type="button" class="pdTick msTick" data-id="${i.id}" aria-label="${isDone(i) ? 'Not done' : 'Done'}">${isDone(i) ? '↺' : ''}</button><span class="pdTx"><b>${E(i.t)}</b>${i.time || (i.rep && i.rep !== 'once') ? `<small class="${late ? 'late' : ''}">${i.time ? '🔔 ' + ampm(i.time) : ''}${i.time && i.rep && i.rep !== 'once' ? ' · ' : ''}${repLabel(i.rep)}</small>` : ''}</span><button type="button" class="msX" data-id="${i.id}" aria-label="Delete">✕</button></div>`; };
        const bell = live(scr) && Rem.can() && !Rem.allowed() && s.items.some(i => i.time) && Notification.permission !== 'denied';
        body.innerHTML = `<div class="msMini"><b>${open.length}</b><span>left today</span>${nextTimed ? `<small>🔔 ${E(nextTimed.t)} · ${ampm(nextTimed.time)}</small>` : open[0] ? `<small>${E(open[0].t)}</small>` : ''}</div>
          <div class="msFull"><form class="msAddCh" autocomplete="off">
            <div class="gGuess msAdd"><input class="msTxt" maxlength="80" placeholder="Add a chore or reminder" aria-label="Chore or reminder"><button type="submit">Add</button></div>
            <div class="msOpts"><label class="msTime">🔔<input type="time" aria-label="Remind me at" value="${time}"></label><select aria-label="Repeat">${REPEAT.map(([v, l]) => `<option value="${v}"${v === rep ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
          </form>
          ${s.items.length < 3 ? `<div class="chipRow msQuick">${QUICK.map(([e, l]) => `<button type="button" data-q="${E(l)}">${e} ${E(l)}</button>`).join('')}</div>` : ''}
          ${bell ? '<button type="button" class="wBtn msBell">🔔 Turn on reminder alerts</button>' : ''}
          ${today.length ? `<div class="gList">${[...sorted(open), ...sorted(done)].slice(0, 14).map(row).join('')}</div>` : `<p class="gAsk">${s.items.length ? 'All clear for today! 🎉' : 'Nothing yet. Add a chore, and give it a time if you want a reminder.'}</p>`}
          ${later.length ? `<p class="msDay">Other days</p><div class="gList">${sorted(later).slice(0, 6).map(row).join('')}</div>` : ''}
          ${s.items.some(i => (!i.rep || i.rep === 'once') && i.done) ? '<div class="chipRow"><button type="button" class="msClear">Clear done</button></div>' : ''}</div>`;
        keepIn(body);
        const f = body.querySelector('form'), ti = f.querySelector('input[type=time]'), sel = f.querySelector('select');
        ti.onchange = () => { time = ti.value; }; sel.onchange = () => { rep = sel.value; };
        f.onsubmit = e => {
          e.preventDefault(); stop(e);
          const v = f.querySelector('.msTxt').value.trim(); if (!v) return;
          const s2 = choresOf(); s2.items.unshift({ id: Date.now().toString(36), t: v.slice(0, 80), time: ti.value || '', rep: sel.value, wd: new Date().getDay(), md: new Date().getDate() });
          keepChores(s2);
          if (ti.value) toast(`Reminder set for ${ampm(ti.value)}${sel.value !== 'once' ? ' · ' + repLabel(sel.value) : ''} 🔔`);
          time = ''; rep = 'once'; bump(); body.querySelector('.msTxt').focus(); PD.tell();
        };
        on(body, '.msTick', b => { const s2 = choresOf(), i = s2.items.find(i => i.id === b.dataset.id); if (i) { if (i.rep && i.rep !== 'once') i.doneOn = i.doneOn === dk() ? '' : dk(); else i.done = !i.done; if (isDone(i)) toast('Done! ✅'); } keepChores(s2); bump(); PD.tell(); });
        on(body, '.msX', b => { const s2 = choresOf(); s2.items = s2.items.filter(i => i.id !== b.dataset.id); keepChores(s2); bump(); PD.tell(); });
        on(body, '.msClear', () => { const s2 = choresOf(); s2.items = s2.items.filter(i => !(i.rep === 'once' || !i.rep) || !i.done); keepChores(s2); bump(); });
        on(body, '[data-q]', b => { const inp = body.querySelector('.msTxt'); inp.value = b.dataset.q; sel.value = rep = 'daily'; inp.focus(); });
        on(body, '.msBell', async () => { await Rem.ask(); draw(); });
      };
      const redraw = () => draw();
      document.addEventListener('ms-chores', redraw);
      Rem.boxes.add(x.id); Rem.start(); Rem.check();
      draw();
      const off = every(draw, MIN); // keeps "late" times and the day change up to date
      return { update(v) { t.textContent = v.title || 'Chores & reminders'; }, destroy() { off(); Rem.boxes.delete(x.id); document.removeEventListener('ms-chores', redraw); delete PD.extra[x.id]; } };
    }
  }, { name: 'Chores & reminders', e: '🧹', d: 'Chores with times that remind you, every day or once', minCols: 2, fields: [['title', 'Title'], ['items', 'Starter chores (like “Take out trash at 8pm”)', 'list']] }, { title: 'Chores & reminders', items: [] }, 4);

  // A ring that fills up (shared by water and the study timer)
  const ring = (f, big, small, color) => `<div class="msRing" style="--f:${Math.max(0, Math.min(1, f))};--rc:${color}"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="42"/><circle class="val" cx="50" cy="50" r="42" pathLength="100"/></svg><div><b>${big}</b><small>${small}</small></div></div>`;
  const week = (vals, max, lbl, color) => `<div class="msWeek">${daysBack(7).map((d, i) => `<span><i style="--h:${Math.max(4, Math.min(100, (vals[i] || 0) / max * 100))}%;--c:${color}" class="${vals[i] ? '' : 'none'}"></i><small>${i === 6 ? 'T' : 'SMTWTFS'[d.getDay()]}</small></span>`).join('')}</div>${lbl ? `<p class="gNote c">${lbl}</p>` : ''}`;

  // ---------- Water ----------
  add('water', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '💧');
      const draw = () => {
        const goal = Math.max(1, num((findSec(x.id) || x).goal, 8)), s = mine(x.id, { d: {} }), n = s.d[dk()] || 0;
        const vals = daysBack(7).map(d => s.d[dk(d)] || 0);
        head.textContent = n >= goal ? 'Goal reached! 🎉' : `${goal - n} to go`;
        PD.extra[x.id] = `Water: ${n} of ${goal} cups today`;
        body.innerHTML = `${ring(n / goal, n, `of ${goal} cups`, '#4cc9f0')}<div class="msBtns"><button type="button" class="msMinus" aria-label="One less">−</button><button type="button" class="wBtn msPlus">💧 +1 cup</button></div>${week(vals, goal, '', '#4cc9f0')}`;
        on(body, '.msPlus', () => { if (needTry(scr)) return; const s2 = mine(x.id, { d: {} }); s2.d[dk()] = (s2.d[dk()] || 0) + 1; if (s2.d[dk()] === goal) toast('Water goal done! 💧🎉'); keep(x.id, s2); draw(); });
        on(body, '.msMinus', () => { if (needTry(scr)) return; const s2 = mine(x.id, { d: {} }); s2.d[dk()] = Math.max(0, (s2.d[dk()] || 0) - 1); keep(x.id, s2); draw(); });
      };
      draw();
      return { update(v) { t.textContent = v.title || 'Water'; draw(); }, destroy() { delete PD.extra[x.id]; } };
    }
  }, { name: 'Water', e: '💧', d: 'Cups of water today', minCols: 2, fields: [['title', 'Title'], ['goal', 'Cups each day', 'num']] }, { title: 'Water', goal: 8 }, 2);

  // ---------- Sleep ----------
  add('sleep', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '😴');
      const draw = () => {
        const goal = num((findSec(x.id) || x).goal, 8), s = mine(x.id, { d: {} }), n = s.d[dk()];
        const vals = daysBack(7).map(d => s.d[dk(d)] || 0), have = vals.filter(Boolean), avg = have.length ? have.reduce((a, b) => a + b, 0) / have.length : 0;
        head.textContent = have.length ? `avg ${avg.toFixed(1)}h` : '';
        if (n != null) PD.extra[x.id] = `Slept ${n} hours last night`;
        body.innerHTML = `<div class="msSleep"><b>${n != null ? n : '–'}<small>h</small></b><span>${n == null ? 'How long did you sleep?' : n >= goal ? 'Well rested 🌟' : n >= goal - 1 ? 'Almost enough' : 'Try for more tonight'}</span></div>
          <div class="msPick">${[5, 6, 7, 8, 9, 10].map(h => `<button type="button" data-h="${h}" class="${n === h ? 'on' : ''}">${h}${h === 10 ? '+' : ''}</button>`).join('')}</div>${week(vals, Math.max(10, goal), `Goal: ${goal} hours`, '#a99bff')}`;
        on(body, '.msPick button', b => { if (needTry(scr)) return; const s2 = mine(x.id, { d: {} }); s2.d[dk()] = +b.dataset.h; keep(x.id, s2); draw(); });
      };
      draw();
      return { update(v) { t.textContent = v.title || 'Sleep'; draw(); }, destroy() { delete PD.extra[x.id]; } };
    }
  }, { name: 'Sleep', e: '😴', d: 'Hours of sleep, this week', minCols: 2, fields: [['title', 'Title'], ['goal', 'Hours you want', 'num']] }, { title: 'Sleep', goal: 8 }, 2);

  // ---------- Habits ----------
  const streakOf = (days) => { let n = 0; const d = new Date(); if (!days.includes(dk(d))) d.setDate(d.getDate() - 1); while (days.includes(dk(d))) { n++; d.setDate(d.getDate() - 1); } return n; };
  add('habits', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '🔁');
      const draw = () => {
        const list = ((findSec(x.id) || x).items || []).filter(Boolean).slice(0, 6), s = mine(x.id, { d: {} });
        const done = list.filter(h => (s.d[h] || []).includes(dk())).length;
        head.textContent = list.length ? `${done} of ${list.length} today` : '';
        PD.extra[x.id] = `Habits: ${done} of ${list.length} done today`;
        body.innerHTML = list.length ? `<div class="msHabits">${list.map((h, i) => { const days = s.d[h] || []; const today = days.includes(dk()); return `<div class="msHabit"><button type="button" class="msHt${today ? ' on' : ''}" data-i="${i}">${today ? '✓' : ''}</button><span class="pdTx"><b>${E(h)}</b><small>${streakOf(days) ? `🔥 ${streakOf(days)} day${streakOf(days) > 1 ? 's' : ''}` : 'Start today'}</small></span><span class="msDots">${daysBack(7).map(d => `<i class="${days.includes(dk(d)) ? 'on' : ''}"></i>`).join('')}</span></div>`; }).join('')}</div>`
          : '<p class="gAsk">Add habits with ✏️ (one per line).</p>';
        on(body, '.msHt', b => { if (needTry(scr)) return; const h = list[+b.dataset.i], s2 = mine(x.id, { d: {} }), days = s2.d[h] || []; s2.d[h] = days.includes(dk()) ? days.filter(d => d !== dk()) : [...days, dk()].slice(-400); keep(x.id, s2); if (s2.d[h].includes(dk())) toast(`${h}: done today! 🔥`); draw(); });
      };
      draw();
      return { update(v) { t.textContent = v.title || 'Habits'; draw(); }, destroy() { delete PD.extra[x.id]; } };
    }
  }, { name: 'Habits', e: '🔁', d: 'Daily habits with streaks', minCols: 2, fields: [['title', 'Title'], ['items', 'Habits', 'list']] }, { title: 'Habits', items: ['📚 Study 30 min', '🏃 Move', '📵 No phone in bed'] }, 4);

  // ---------- Study timer ----------
  add('study', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '⏱️');
      let iv = null, st = { mode: 'focus', left: 0, run: false };
      const mins = () => ({ focus: Math.max(1, num((findSec(x.id) || x).focus, 25)), break: Math.max(1, num((findSec(x.id) || x).rest, 5)) });
      const draw = () => {
        const m = mins(), total = m[st.mode] * 60, left = st.left || total, s = mine(x.id, { d: {} }), n = s.d[dk()] || 0;
        head.textContent = `${n} session${n === 1 ? '' : 's'} today`;
        PD.extra[x.id] = `Study sessions today: ${n}`;
        body.innerHTML = `${ring(1 - left / total, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, st.mode === 'focus' ? 'focus' : 'break ☕', st.mode === 'focus' ? '#ff8a5b' : '#3ddc97')}
          <div class="msBtns"><button type="button" class="wBtn msGo">${st.run ? '⏸ Pause' : st.left ? '▶ Keep going' : st.mode === 'focus' ? '▶ Start focus' : '▶ Start break'}</button>${st.left ? '<button type="button" class="msMinus msReset" aria-label="Reset">↺</button>' : ''}</div>`;
        on(body, '.msGo', () => { if (needTry(scr)) return; st.run = !st.run; if (!st.left) st.left = total; clearInterval(iv); if (st.run) iv = setInterval(tick, 1000); draw(); });
        on(body, '.msReset', () => { clearInterval(iv); st = { mode: st.mode, left: 0, run: false }; draw(); });
      };
      const tick = () => {
        st.left--;
        if (st.left <= 0) {
          clearInterval(iv);
          if (st.mode === 'focus') { const s = mine(x.id, { d: {} }); s.d[dk()] = (s.d[dk()] || 0) + 1; keep(x.id, s); toast('Focus done! Take a break ☕'); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {} }
          else toast('Break over. Ready to focus? 📚');
          st = { mode: st.mode === 'focus' ? 'break' : 'focus', left: 0, run: false };
        }
        draw();
      };
      draw();
      return { update(v) { t.textContent = v.title || 'Study timer'; if (!st.run) draw(); }, destroy() { clearInterval(iv); delete PD.extra[x.id]; } };
    }
  }, { name: 'Study timer', e: '⏱️', d: 'Focus 25 min, break 5', minCols: 2, fields: [['title', 'Title'], ['focus', 'Focus minutes', 'num'], ['rest', 'Break minutes', 'num']] }, { title: 'Study timer', focus: 25, rest: 5 }, 2);

  // ---------- Money ----------
  add('money', {
    mount(el, x, scr) {
      const { t, head, body } = shell(el, '💸');
      let sign = -1;
      const draw = () => {
        const xx = findSec(x.id) || x, cur = xx.cur || '$', budget = num(xx.budget, 100), s = mine(x.id, { list: [] });
        const fmt = v => `${v < 0 ? '−' : ''}${cur}${Math.abs(v).toFixed(2).replace(/\.00$/, '')}`;
        const bal = s.list.reduce((a, e) => a + e.a, 0);
        const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
        const spent = -s.list.filter(e => e.a < 0 && e.t >= mon.getTime()).reduce((a, e) => a + e.a, 0);
        head.textContent = `This week ${fmt(spent)} of ${cur}${budget}`;
        PD.extra[x.id] = `Money: spent ${fmt(spent)} of ${cur}${budget} this week`;
        body.innerHTML = `<div class="msMoney"><span>Balance</span><b class="${bal < 0 ? 'down' : ''}">${fmt(bal)}</b></div><div class="wBar msBudget${spent > budget ? ' over' : ''}"><i style="--f:${Math.min(1, spent / (budget || 1))}"></i></div>
          <div class="msFull"><form class="gGuess msAdd" autocomplete="off"><span class="msSign"><button type="button" data-s="-1" class="${sign < 0 ? 'on' : ''}">Spent</button><button type="button" data-s="1" class="${sign > 0 ? 'on' : ''}">Got</button></span><input class="msAmt" inputmode="decimal" placeholder="${cur}0" aria-label="Amount"><input class="msNote" maxlength="30" placeholder="What for?" aria-label="What for"><button type="submit">Add</button></form>
          ${s.list.length ? `<div class="gList">${s.list.slice(0, 4).map(e => `<div class="gItem msTx"><span class="pdTx"><b>${E(e.n || (e.a < 0 ? 'Spent' : 'Got'))}</b><small>${new Date(e.t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</small></span><b class="${e.a < 0 ? 'down' : 'up'}">${e.a > 0 ? '+' : ''}${fmt(e.a)}</b></div>`).join('')}</div>` : ''}</div>`;
        keepIn(body);
        on(body, '.msSign button', b => { sign = +b.dataset.s; draw(); });
        body.querySelector('form').onsubmit = e => { e.preventDefault(); stop(e); const a = num(body.querySelector('.msAmt').value, 0); if (!a) return; const s2 = mine(x.id, { list: [] }); s2.list.unshift({ a: sign * Math.abs(a), n: body.querySelector('.msNote').value.trim(), t: Date.now() }); s2.list = s2.list.slice(0, 300); keep(x.id, s2); draw(); };
      };
      draw();
      return { update(v) { t.textContent = v.title || 'Money'; draw(); }, destroy() { delete PD.extra[x.id]; } };
    }
  }, { name: 'Money', e: '💸', d: 'What you spend and get, with a weekly budget', minCols: 2, fields: [['title', 'Title'], ['budget', 'Weekly budget', 'num'], ['cur', 'Money sign ($, £, €)']] }, { title: 'Money', budget: 100, cur: '$' }, 4);

  // ---------- Add them all to the builder ----------
  Object.assign(W.types, T); Object.assign(W.info, info); Object.assign(W.defaults, defaults); Object.assign(W.sizes, sizes);
  for (const k in info) W.minCols[k] = info[k].minCols;
  // The small (2-wide) look uses .msMini; the full look uses .msFull
  W.mystuff = Object.keys(T);

  // Ready-made dashboard templates
  if (window.GAMES) GAMES.templates.unshift(
    { id: 'p-life', cat: 'Personal dashboards', e: '🎒', type: 'cal', name: 'Student Life', desc: 'Calendar, what’s due, next bus, to-do list and water.', theme: 'pulse', pal: 'mint', title: 'My Day', emoji: '🎒', text: 'Classes, homework and the bus, in one place.', cmds: [{ type: 'today', title: 'Today' }, { type: 'cal', title: 'Calendar' }, { type: 'due', w: 2, title: 'Due soon' }, { type: 'busstop', w: 2 }, { type: 'todo' }, { type: 'water', w: 2 }, { type: 'study', w: 2 }] },
    { id: 'p-money', cat: 'Personal dashboards', e: '📈', type: 'stocks', name: 'Money Watch', desc: 'Stocks and crypto with graphs, plus a money tracker.', theme: 'pulse', pal: 'mono', title: 'Money Watch', emoji: '📈', text: 'Markets and my money.', cmds: [{ type: 'stocks', symbols: ['AAPL', 'NVDA', 'MSFT', 'TSLA'], span: '1m' }, { type: 'stocks', w: 2, symbols: ['BTC'], span: '5d', title: 'Bitcoin' }, { type: 'stocks', w: 2, symbols: ['SPY'], span: '1d', title: 'S&P 500' }, { type: 'money' }] },
    { id: 'p-fan', cat: 'Personal dashboards', e: '🏟️', type: 'sports', name: 'Game Day', desc: 'Scores for your teams and new videos from your channels.', theme: 'pulse', pal: 'violet', title: 'Game Day', emoji: '🏟️', text: 'Go Dawgs!', cmds: [{ type: 'sports', team: 'huskiesfb' }, { type: 'sports', team: 'seahawks' }, { type: 'feed', url: 'https://www.youtube.com/@NASA' }] },
    { id: 'p-well', cat: 'Personal dashboards', e: '🌿', type: 'habits', name: 'Feel Good', desc: 'Habits, sleep, water, mood and a study timer.', theme: 'glass', pal: 'night', title: 'Feel Good', emoji: '🌿', text: 'Small steps every day.', cmds: [{ type: 'habits' }, { type: 'sleep', w: 2 }, { type: 'water', w: 2 }, { type: 'mood' }, { type: 'study', w: 2 }, { type: 'daily', w: 2, what: 'quote' }] }
  );
})();
