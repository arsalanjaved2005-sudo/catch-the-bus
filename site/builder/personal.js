// Personal dashboard boxes for the App Builder: things a student keeps on their own home screen.
//   due   = what's due soon, from the student's own Canvas calendar link (kept only on this phone)
//   news  = live headlines for a topic (humanity, world, tech, UW…)
//   today = a short AI-written note about the day, from the due list, the weather and the news
// Loaded after games.js and before builder.js; adds its boxes and templates to window.GAMES.
// The mount functions run later, so they can use builder.js helpers (esc, AI, findSec, checkpoint, save, toast, markDid).
'use strict';
(function () {
  if (!window.GAMES) return;
  const MIN = 60000;
  const stop = e => e && e.stopPropagation();
  const on = (root, sel, fn) => root.querySelectorAll(sel).forEach(b => b.onclick = e => { stop(e); fn(b, e); });
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ago = t => { const m = Math.round((Date.now() - t) / MIN); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
  const feed = body => AI.post('/feed', body);

  // ---------- Little shared hub so the Today box can read what the other boxes loaded ----------
  const subs = new Set();
  const PD = window.PD = { due: null, news: {}, tell() { subs.forEach(f => { try { f(); } catch {} }); } };

  // ======================================================================
  // Canvas due dates
  // ======================================================================
  const LINK = 'pd-canvas', CACHE = 'pd-due', DONE = 'pd-done', SAMPLE = 'pd-sample';
  const hasLink = () => !!store.get(LINK);
  const isSample = () => !hasLink() && !!store.get(SAMPLE);
  // Example due list, so a new app looks alive before the student connects Canvas
  function sampleDue() {
    const at = (days, h, m = 59) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
    return [
      { title: 'Lab 5: Enzymes', course: 'BIO 180', when: at(0, 23), kind: 'due' },
      { title: 'Problem set 7', course: 'MATH 126', when: at(1, 17, 0), kind: 'due' },
      { title: 'Essay draft', course: 'ENGL 131', when: at(3, 23), kind: 'due' },
      { title: 'Quiz section', course: 'CHEM 142', when: at(4, 10, 30), kind: 'event' },
      { title: 'Reading reflection', course: 'PSYCH 101', when: at(6, 23), kind: 'due' }
    ];
  }
  const whenOf = it => it.allDay ? new Date(it.when + 'T23:59:00') : new Date(it.when);
  function whenText(it) {
    const d = whenOf(it), today = dayKey(), k = dayKey(d), tmr = dayKey(new Date(Date.now() + 864e5)), yst = dayKey(new Date(Date.now() - 864e5));
    const time = it.allDay ? '' : ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(/\s/g, '');
    if (d < new Date()) return k === today ? 'earlier today' : k === yst ? 'yesterday' : d.toLocaleDateString([], { weekday: 'short' });
    if (k === today) return 'today' + time;
    if (k === tmr) return 'tomorrow' + time;
    return d.toLocaleDateString([], { weekday: 'short' }) + time;
  }
  const doneKey = it => (it.title + '|' + it.when).slice(0, 200);
  const doneSet = () => new Set(store.get(DONE) || []);
  const COURSE = ['#5ac8fa', '#3ddc97', '#ffb020', '#ff7a90', '#a99bff', '#4ad7d1', '#ff9a5b', '#9fd356'];
  const courseCol = c => { let h = 0; for (const ch of String(c || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COURSE[h % COURSE.length]; };
  const courseShort = c => { const m = String(c || '').match(/^([A-Z][A-Z& ]{1,9}?)\s?(\d{3})\b/); return m ? m[1].trim() + ' ' + m[2] : String(c || '').slice(0, 24); };
  const courseTag = c => (String(c || '').match(/^[A-Z&]{2,8}/) || [String(c || '•').slice(0, 4)])[0].replace('&', '').slice(0, 5);

  let dueLoading = null;
  // Returns { items, at, sample } and keeps PD.due up to date.
  async function loadDue(force) {
    if (!hasLink()) { PD.due = store.get(SAMPLE) ? { items: sampleDue(), at: Date.now(), sample: true } : null; PD.tell(); return PD.due; }
    const c = store.get(CACHE);
    if (c && !force && Date.now() - c.at < 15 * MIN) { PD.due = c; return c; }
    if (dueLoading) return dueLoading;
    dueLoading = feed({ kind: 'canvas', link: store.get(LINK) }).then(d => {
      const v = { items: d.items || [], at: Date.now() }; store.set(CACHE, v); PD.due = v; PD.tell(); return v;
    }).catch(e => { if (c) { PD.due = { ...c, stale: true }; PD.tell(); return PD.due; } throw e; }).finally(() => { dueLoading = null; });
    return dueLoading;
  }
  const dueWord = e => e && e.code === 'link_dead' ? 'Canvas says that link doesn’t work anymore. Paste a fresh one.' : e && e.code === 'bad_link' ? 'That isn’t a Canvas calendar link. It ends in .ics.' : e && e.code === 'limit' ? 'Checked a lot today. Try again tomorrow.' : 'Couldn’t reach Canvas right now. Try again soon.';

  const due = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>📚 <span class="pdT"></span></span><small></small></div><div class="gBody"></div>`;
      const t = el.querySelector('.pdT'), head = el.querySelector('small'), body = el.querySelector('.gBody');
      let dead = false, err = '';
      const setup = () => {
        head.textContent = 'Canvas';
        body.innerHTML = `<p class="gAsk">See what’s due from Canvas, right here, without logging in.</p>
          <ol class="pdSteps"><li>Open <b>Canvas</b> in a web browser and go to <b>Calendar</b></li><li>Tap <b>Calendar Feed</b> (bottom right) and copy the link</li><li>Paste it here</li></ol>
          <form class="gGuess pdLink" autocomplete="off"><input inputmode="url" placeholder="https://canvas.uw.edu/feeds/calendars/…" aria-label="Your Canvas calendar link"><button type="submit">Connect</button></form>
          ${err ? `<p class="gAsk pdErr">${esc(err)}</p>` : ''}
          <div class="chipRow"><button type="button" class="pdSample">👀 Show a sample first</button></div>
          <p class="gNote">🔒 Your link stays on this phone. It never goes into links you share.</p>`;
        const f = body.querySelector('form'), inp = f.querySelector('input');
        inp.onclick = stop; inp.onkeydown = stop;
        f.onsubmit = e => {
          e.preventDefault(); stop(e);
          const v = inp.value.trim().replace(/^webcal:\/\//i, 'https://'); if (!v) return inp.focus();
          if (!/^https:\/\/[^/]+\/feeds\/calendars\/[\w-]+\.ics/i.test(v)) { err = 'That isn’t a Canvas calendar link. It ends in .ics.'; return setup(); }
          if (!AI.url) { err = 'This needs the app’s helper server, which isn’t switched on.'; return setup(); }
          store.set(LINK, v); store.set(CACHE, null); store.set(SAMPLE, null); err = '';
          body.innerHTML = '<p class="gAsk">Checking your Canvas…</p>';
          loadDue(true).then(() => { markDid('stat'); draw(); }).catch(er => { store.set(LINK, null); err = dueWord(er); setup(); });
        };
        on(body, '.pdSample', () => { store.set(SAMPLE, true); loadDue().then(draw); });
      };
      const draw = () => {
        if (dead) return;
        const d = PD.due; if (!d) return setup();
        const done = doneSet(), now = Date.now(), week = now + 7 * 864e5;
        const items = d.items.filter(it => whenOf(it) >= new Date(now - 864e5));
        const open = items.filter(it => !done.has(doneKey(it))), shut = items.filter(it => done.has(doneKey(it)));
        const soon = open.filter(it => whenOf(it) >= new Date(now) && whenOf(it) <= new Date(week) && it.kind === 'due');
        const todayN = open.filter(it => dayKey(whenOf(it)) === dayKey() && whenOf(it) >= new Date(now)).length;
        const next = open.find(it => whenOf(it) >= new Date(now));
        head.textContent = d.sample ? 'Sample' : (d.stale ? 'Offline · ' : 'Canvas · ') + ago(d.at);
        const row = (it, isDone) => `<div class="gItem pdItem${isDone ? ' done' : ''}">
            <span class="gBadge" style="background:${courseCol(it.course)}">${esc(courseTag(it.course))}</span>
            <span class="pdTx">${it.link && !d.sample ? `<a href="${esc(it.link)}" target="_blank" rel="noopener"><b>${esc(it.title)}</b></a>` : `<b>${esc(it.title)}</b>`}<small>${esc(courseShort(it.course))}${it.course ? ' · ' : ''}${it.kind === 'due' ? 'Due ' : ''}${esc(whenText(it))}</small></span>
            <button type="button" class="pdTick" data-k="${esc(doneKey(it))}" aria-label="${isDone ? 'Not done' : 'Done'}">${isDone ? '↺' : '✓'}</button></div>`;
        const list = open.slice(0, 6).map(it => row(it, false)).join('') + shut.slice(0, 3).map(it => row(it, true)).join('');
        body.innerHTML = `<div class="pdMini"><b>${soon.length}</b><span>due this week</span>${next ? `<small>Next: ${esc(next.title)} · ${esc(whenText(next))}</small>` : ''}</div>
          <div class="pdFull">
            <div class="gTiles" style="--n:3"><div class="gTile"><span>Today</span><b>${todayN}</b></div><div class="gTile"><span>This week</span><b>${soon.length}</b></div><div class="gTile"><span>Done</span><b>${shut.length}</b></div></div>
            ${items.length ? `<div class="gList">${list}</div>` : '<p class="gAsk">Nothing due in the next two weeks. 🎉</p>'}
            ${open.length > 6 ? `<p class="gNote">+${open.length - 6} more in the next two weeks</p>` : ''}
            ${d.sample ? `<div class="chipRow"><button type="button" class="pdConnect on">🔗 Connect my Canvas</button></div><p class="gNote">This is a sample. Connect your Canvas to see your own.</p>`
              : `<div class="chipRow"><button type="button" class="pdRe">↻ Refresh</button><button type="button" class="pdForget">Forget my link</button></div><p class="gNote">🔒 Your Canvas link is saved only on this phone.</p>`}
          </div>`;
        on(body, '.pdTick', b => { const s = doneSet(); s.has(b.dataset.k) ? s.delete(b.dataset.k) : (s.add(b.dataset.k), toast('Nice, one less thing! ✅')); store.set(DONE, [...s].slice(-300)); markDid('score'); draw(); PD.tell(); });
        on(body, '.pdConnect', () => { store.set(SAMPLE, null); PD.due = null; PD.tell(); setup(); });
        on(body, '.pdRe', () => { head.textContent = 'Checking…'; loadDue(true).then(draw, e => toast(dueWord(e))); });
        on(body, '.pdForget', () => { store.set(LINK, null); store.set(CACHE, null); PD.due = null; PD.tell(); toast('Forgot your Canvas link on this phone.'); setup(); });
        body.querySelectorAll('a').forEach(a => a.addEventListener('click', stop));
      };
      body.innerHTML = '<p class="gAsk">Checking what’s due…</p>';
      loadDue().then(d => d ? draw() : setup(), e => { err = dueWord(e); if (store.get(CACHE)) { PD.due = { ...store.get(CACHE), stale: true }; draw(); } else setup(); });
      subs.add(draw);
      const iv = setInterval(() => { if (hasLink() && !body.contains(document.activeElement)) loadDue().then(draw, () => {}); }, 15 * MIN);
      return { update(xx) { t.textContent = xx.title || 'Due soon'; }, destroy() { dead = true; subs.delete(draw); clearInterval(iv); } };
    }
  };

  // ======================================================================
  // News headlines
  // ======================================================================
  const TOPICS = [['humanity', '🤝 Humanity'], ['world', '🌍 World'], ['us', '🇺🇸 US'], ['uw', '🐺 UW'], ['tech', '💻 Tech'], ['science', '🔬 Science'], ['climate', '🌱 Climate'], ['health', '🩺 Health']];
  const topicName = k => (TOPICS.find(t => t[0] === k) || TOPICS[0])[1];
  const loading = {};
  function loadNews(topic) {
    const key = 'pd-news-' + topic, c = PD.news[topic] || store.get(key);
    if (c && Date.now() - c.at < 10 * MIN) { PD.news[topic] = c; return Promise.resolve(c); }
    if (loading[topic]) return loading[topic];
    return loading[topic] = feed({ kind: 'news', topic }).then(d => {
      const v = { items: (d.items || []).slice(0, 8), source: d.source, at: Date.now() }; PD.news[topic] = v; store.set(key, v); PD.tell(); return v;
    }).catch(e => { if (c) { PD.news[topic] = c; return c; } throw e; }).finally(() => { delete loading[topic]; });
  }
  const news = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span class="pdNT"></span><small></small></div><div class="gBody"><div class="chipRow pdTopics"></div><div class="pdNews"></div></div>`;
      const ti = el.querySelector('.pdNT'), head = el.querySelector('small'), chips = el.querySelector('.pdTopics'), box = el.querySelector('.pdNews');
      let dead = false, topic = null, seq = 0;
      const pick = () => (scr.mode === 'edit' ? null : store.get('pd-topic-' + x.id)) || (findSec(x.id) || x).topic || 'humanity';
      const draw = () => {
        const k = pick(), my = ++seq; topic = k;
        chips.innerHTML = TOPICS.map(([v, l]) => `<button type="button" data-t="${v}" class="${v === k ? 'on' : ''}">${l}</button>`).join('');
        on(chips, 'button', b => {
          if (scr.mode === 'edit') { const y = findSec(x.id); if (y) { checkpoint(); y.topic = b.dataset.t; save(); } } else store.set('pd-topic-' + x.id, b.dataset.t);
          draw();
        });
        ti.textContent = (findSec(x.id) || x).title || topicName(k);
        if (!AI.url) { box.innerHTML = '<p class="gAsk">News needs the app’s helper server, which isn’t switched on.</p>'; return; }
        box.innerHTML = '<p class="gAsk">Loading headlines…</p>';
        loadNews(k).then(v => {
          if (dead || my !== seq) return;
          head.textContent = `${v.source || 'Live'} · ${ago(v.at)}`;
          const it = v.items.slice(0, 4);
          box.innerHTML = it.length ? `<div class="gList">${it.map((n, i) => `<a class="gItem pdNews1${i ? '' : ' pdTop'}" href="${esc(n.link)}" target="_blank" rel="noopener"><span class="pdTx"><b>${esc(n.title)}</b><small>${n.when ? esc(ago(Date.parse(n.when))) : ''}</small></span><span class="pdGo">›</span></a>`).join('')}</div>`
            : '<p class="gAsk">No headlines right now.</p>';
          box.querySelectorAll('a').forEach(a => a.addEventListener('click', stop));
          markDid('stat');
        }).catch(() => { if (!dead && my === seq) box.innerHTML = '<p class="gAsk">Couldn’t load the news right now. Try again soon.</p>'; });
      };
      draw();
      const iv = setInterval(() => { if (!dead) draw(); }, 10 * MIN);
      return { update(xx) { if ((xx.topic || 'humanity') !== topic || ti.textContent !== (xx.title || topicName(topic))) draw(); }, destroy() { dead = true; clearInterval(iv); } };
    }
  };

  // ======================================================================
  // Today: a short note about the day, written by the AI
  // ======================================================================
  async function weatherNow(place) {
    let lat = 47.61, lon = -122.33, name = 'Seattle';
    const p = String(place || '').trim();
    if (p && p.toLowerCase() !== 'seattle') {
      const g = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(p)).then(r => r.json());
      const r = g.results && g.results[0]; if (r) { lat = r.latitude; lon = r.longitude; name = r.name; }
    }
    const d = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto&temperature_unit=fahrenheit`).then(r => r.json());
    const c = d.current, code = c.weather_code;
    const e = code >= 95 ? '⛈️' : code >= 71 && code <= 86 ? '❄️' : code >= 51 ? '🌧️' : code >= 45 ? '🌫️' : code >= 3 ? '☁️' : code >= 1 ? '🌤️' : c.is_day ? '☀️' : '🌙';
    return { name, t: Math.round(c.temperature_2m), hi: Math.round(d.daily.temperature_2m_max[0]), lo: Math.round(d.daily.temperature_2m_min[0]), rain: d.daily.precipitation_probability_max[0] ?? 0, e };
  }
  const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
  function plainNote(dueList, w, top) {
    const next = dueList[0], bits = [];
    bits.push(dueList.length ? `${dueList.length} thing${dueList.length > 1 ? 's' : ''} due this week. Next up: ${next.title}${next.course ? ` (${courseShort(next.course)})` : ''}, ${whenText(next)}.` : 'Nothing due this week. Enjoy it! 🎉');
    if (w) bits.push(w.rain >= 50 ? `${w.rain}% chance of rain, so bring a jacket.` : w.hi <= 40 ? `Cold today (high ${w.hi}°), dress warm.` : `${w.t}° and ${w.rain < 20 ? 'dry' : 'mostly dry'}.`);
    if (top) bits.push(`In the news: ${top.title}`);
    return bits.join(' ');
  }
  const today = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>✨ <span class="pdT"></span></span><small></small></div><div class="gBody"><p class="pdHi"></p><p class="pdNote"></p><div class="pdTiles"></div><div class="chipRow pdAct"></div><p class="gNote pdWhy"></p></div>`;
      const t = el.querySelector('.pdT'), head = el.querySelector('small'), hi = el.querySelector('.pdHi'), note = el.querySelector('.pdNote'), tiles = el.querySelector('.pdTiles'), act = el.querySelector('.pdAct'), why = el.querySelector('.pdWhy');
      let dead = false, w = null, busy = false, timer = null;
      const xx = () => findSec(x.id) || x;
      const newsTopic = () => { const pg = typeof scrById === 'function' && scr.id ? scrById(scr.id) : null, s = pg ? pg.sections.find(b => b.type === 'news') : null; return (s && s.topic) || 'humanity'; };
      const gather = () => {
        const done = doneSet(), now = Date.now(), d = PD.due;
        const dueList = d ? d.items.filter(it => it.kind === 'due' && !done.has(doneKey(it)) && whenOf(it) >= new Date(now) && whenOf(it) <= new Date(now + 7 * 864e5)) : [];
        const n = PD.news[newsTopic()] || Object.values(PD.news)[0];
        return { dueList, top: n && n.items[0], news: n ? n.items.slice(0, 3).map(i => ({ title: i.title, source: n.source })) : [], linked: !!d };
      };
      const sigOf = g => [dayKey(), g.linked, Object.keys(PD.extra || {}).length, ...g.dueList.map(doneKey), w ? Math.round(w.rain / 25) : '-'].join('|');
      const draw = async (force) => {
        if (dead) return;
        const g = gather();
        hi.textContent = hello() + (new Date().getHours() < 5 ? ' 🌙' : ' 👋');
        head.textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
        tiles.innerHTML = `<div class="gTiles" style="--n:3"><div class="gTile"><span>Due this week</span><b>${g.linked ? g.dueList.length : '–'}</b></div><div class="gTile"><span>${w ? esc(w.name) : 'Weather'}</span><b>${w ? `${w.e} ${w.t}°` : '…'}</b></div><div class="gTile"><span>Rain</span><b>${w ? w.rain + '%' : '…'}</b></div></div>`;
        act.innerHTML = AI.url ? '<button type="button" class="pdNew">↻ New note</button>' : '';
        on(act, '.pdNew', () => draw(true));
        const plain = plainNote(g.dueList, w, g.top);
        const sig = sigOf(g), c = store.get('pd-today-' + x.id);
        if (!force && c && c.sig === sig) { note.textContent = c.text; why.textContent = c.ai ? 'Written by AI from your due list, the weather and the news. Nothing is saved.' : ''; return; }
        note.textContent = plain; why.textContent = '';
        if (!AI.url || busy || (!g.linked && !g.top && !w && !Object.keys(PD.extra || {}).length)) return;
        busy = true; note.classList.add('wait');
        try {
          const r = await AI.post('/today', { hour: new Date().getHours(), due: g.dueList.slice(0, 10).map(it => ({ title: it.title, course: courseShort(it.course), whenText: whenText(it) })), weather: w ? `${w.t}°F now in ${w.name}, high ${w.hi}°, low ${w.lo}°, ${w.rain}% chance of rain today` : '', news: g.news, extra: Object.values(PD.extra || {}).slice(0, 12) });
          if (r.summary && !dead) { note.textContent = r.summary; why.textContent = 'Written by AI from your due list, the weather and the news. Nothing is saved.'; store.set('pd-today-' + x.id, { sig, text: r.summary, ai: true }); markDid('ask'); }
        } catch (e) { if (e.code === 'limit') store.set('pd-today-' + x.id, { sig, text: plain, ai: false }); }
        finally { busy = false; note.classList.remove('wait'); }
      };
      // Wait a moment so the other boxes can load first, then write the note once
      const soon = () => { clearTimeout(timer); timer = setTimeout(() => draw(), 2500); };
      weatherNow(xx().place).then(v => { w = v; soon(); }, () => soon());
      loadDue().catch(() => {}).finally(soon);
      loadNews(newsTopic()).catch(() => {}).finally(soon);
      subs.add(soon);
      draw();
      return { update(v) { t.textContent = v.title || 'Today'; }, destroy() { dead = true; subs.delete(soon); clearTimeout(timer); } };
    }
  };

  // ---------- Add them to the builder ----------
  Object.assign(GAMES.types, { due, news, today });
  Object.assign(GAMES.info, {
    due: { name: 'Due Soon', e: '📚', d: 'What’s due, from your Canvas', cols: 4, minCols: 2, mini: true, words: /canvas|homework|assignment|due (date|soon)|what'?s due|my classes/ },
    news: { name: 'News', e: '📰', d: 'Live headlines: humanity, world, UW…', cols: 4, minCols: 2, mini: true, words: /\bnews\b|headline|humanity|current events/ },
    today: { name: 'Today by AI', e: '✨', d: 'A short AI note about your day', cols: 4, minCols: 4, words: /dashboard|my day note|day summary|summary of my day|morning note/ }
  });
  const oldDefaults = GAMES.defaults.bind(GAMES);
  GAMES.defaults = type => type === 'news' ? { topic: 'humanity' } : type === 'due' ? { title: 'Due soon' } : type === 'today' ? { title: 'Today', place: 'Seattle' } : oldDefaults(type);
  GAMES.templates.unshift(
    { id: 'p-dash', cat: 'Personal dashboards', e: '🎓', type: 'today', name: 'My Dashboard', desc: 'Your Canvas due dates, news and weather, with an AI note each morning.', theme: 'pulse', pal: 'ice', title: 'My Dashboard', emoji: '🎓', text: 'Everything for today, in one place.', cmds: [{ type: 'today', title: 'Today' }, { type: 'due', title: 'Due soon' }, { type: 'wxnow', w: 2 }, { type: 'countdown', w: 2, label: 'Finals', emoji: '📝' }, { type: 'news', topic: 'humanity' }] },
    { id: 'p-class', cat: 'Personal dashboards', e: '📚', type: 'due', name: 'Class Tracker', desc: 'What’s due this week, tick it off, count down to finals.', theme: 'pulse', pal: 'violet', title: 'My Classes', emoji: '📚', text: 'Tick things off as you finish them.', cmds: [{ type: 'due', title: 'Due soon' }, { type: 'countdown', w: 2, label: 'Finals', emoji: '📝' }, { type: 'goals', w: 2 }] },
    { id: 'p-news', cat: 'Personal dashboards', e: '📰', type: 'news', name: 'News Digest', desc: 'Live headlines you care about: humanity, UW, climate.', theme: 'pulse', pal: 'mono', title: 'My News', emoji: '📰', text: 'The news I care about.', cmds: [{ type: 'news', topic: 'humanity' }, { type: 'news', topic: 'uw', w: 2 }, { type: 'news', topic: 'climate', w: 2 }] }
  );
})();
