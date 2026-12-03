// Ready-made pages and the quick start.
// - Daily pages: a whole phone screen for one part of your day (School, Weather, Stocks...), added as a tab with one tap.
// - Project pages: the pages a class project app needs (Problem, Solution, Live data, Team, Vote).
// - Quick start: "Personal" (3 tap-only questions, then your app with your daily pages), "Project" (3 questions), or blank.
// Loaded before builder.js; it uses builder.js's helpers (state, mkSec, addScreen, uid, openEditor...) only when you tap.
'use strict';
(function () {
  const W2 = 2;
  const box = (type, p = {}) => Object.assign({ type }, p);
  // Each recipe gets your answers (o): place, teams, symbols, topics
  const DAILY = {
    school: { e: '🎓', title: 'School', d: 'What’s due, your classes, a finals countdown', secs: o => [box('due', { title: 'Due soon' }), box('cal', { title: 'Classes' }), box('countdown', { w: W2, label: 'Finals', emoji: '📝' }), box('study', { w: W2 }), box('todo', { title: 'Homework' })] },
    weather: { e: '🌦️', title: 'Weather', d: 'Now, the next days, rain, air and sunlight', secs: o => [box('wxnow', { place: o.place }), box('chart', { title: 'Next days', data: 'temp', range: 'next', place: o.place }), box('chart', { w: W2, title: 'Rain chance', data: 'rainchance', range: 'next', place: o.place }), box('air', { w: W2, place: o.place }), box('daylight', { w: W2, place: o.place }), box('weather', { w: W2, title: 'Last 7 days', view: 'past', place: o.place })] },
    stocks: { e: '📈', title: 'Stocks', d: 'Your stocks with graphs, crypto and market news', secs: o => [box('stocks', { symbols: (o.symbols && o.symbols.length ? o.symbols : ['AAPL', 'NVDA', 'MSFT', 'TSLA']).slice(0, 6), span: '1m' }), box('stocks', { w: W2, symbols: ['BTC'], span: '5d', title: 'Bitcoin' }), box('stocks', { w: W2, symbols: ['SPY'], span: '1d', title: 'S&P 500' }), box('feed', { q: 'stock market', title: 'Market news' })] },
    sports: { e: '🏟️', title: 'Sports', d: 'Live scores for your teams, plus their news', secs: o => { const t = o.teams && o.teams.length ? o.teams : ['seahawks', 'huskiesfb']; return [...t.slice(0, 3).map((team, i) => box('sports', i ? { team, w: t.length === 2 ? 4 : W2 } : { team })), box('feed', { q: (TEAMNAME[t[0]] || 'sports') + ' news', title: (TEAMNAME[t[0]] || 'Sports') + ' news' })]; } },
    news: { e: '📰', title: 'News', d: 'Headlines you care about, from real news sites', secs: o => { const t = o.topics && o.topics.length ? o.topics : ['humanity', 'world', 'tech']; return t.slice(0, 3).map((topic, i) => box('news', i ? { topic, w: W2 } : { topic })).concat(o.q ? [box('feed', { q: o.q, title: o.q })] : []); } },
    chores: { e: '🧹', title: 'Chores', d: 'Chores and reminders that ping your phone', secs: o => [box('chores', { title: 'Chores & reminders' }), box('todo', { title: 'To do' }), box('habits', {})] },
    health: { e: '🌿', title: 'Health', d: 'Habits, water, sleep, mood and focus', secs: o => [box('habits', {}), box('water', { w: W2 }), box('sleep', { w: W2 }), box('mood', {}), box('study', { w: W2 }), box('daily', { w: W2, what: 'quote' })] },
    commute: { e: '🚌', title: 'Commute', d: 'Next buses at your stop and the weather outside', secs: o => [box('busstop', {}), box('wxnow', { w: W2, place: o.place }), box('air', { w: W2, place: o.place }), box('map', { buses: true })] },
    calendar: { e: '🗓️', title: 'Calendar', d: 'Your calendar, what’s due and a countdown', secs: o => [box('cal', { title: 'Calendar' }), box('due', { w: W2, title: 'Due soon' }), box('countdown', { w: W2, label: 'Break', emoji: '🏖️' })] },
    money: { e: '💸', title: 'Money', d: 'Spending vs your budget, plus prices', secs: o => [box('money', {}), box('stocks', { w: W2, symbols: ['BTC'], span: '5d', title: 'Bitcoin' }), box('stocks', { w: W2, symbols: ['SPY'], span: '1d', title: 'S&P 500' })] },
    morning: { e: '☀️', title: 'Today', d: 'An AI note on your day, weather, chores and news', secs: o => [box('today', { title: 'Today', place: o.place }), box('wxnow', { w: W2, place: o.place }), box('chores', { w: W2 }), box('news', { topic: 'humanity' })] },
    dose: { e: '🔭', title: 'Daily dose', d: 'Space picture, word and quote of the day', secs: o => [box('daily', { what: 'space' }), box('daily', { w: W2, what: 'word' }), box('daily', { w: W2, what: 'quote' }), box('mood', {})] }
  };
  const TEAMNAME = { cricketpak: 'Pakistan cricket', cricketind: 'India cricket', laliga: 'La Liga', epl: 'Premier League', ucl: 'Champions League', nba: 'NBA', nfl: 'NFL', seahawks: 'Seahawks', huskiesfb: 'Huskies football', huskiesbb: 'Huskies basketball', mariners: 'Mariners', kraken: 'Kraken', barcelona: 'Barcelona', realmadrid: 'Real Madrid', arsenal: 'Arsenal', mancity: 'Man City', lakers: 'Lakers', warriors: 'Warriors', sounders: 'Sounders', cricket: 'cricket' };
  // What each daily page puts on the Home tab (one small box)
  const PEEK = { school: () => box('due', { w: W2, title: 'Due soon' }), weather: o => box('wxnow', { w: W2, place: o.place }), stocks: o => box('stocks', { w: W2, symbols: [(o.symbols && o.symbols[0]) || 'AAPL'], span: '1d' }), sports: o => box('sports', { w: W2, team: (o.teams && o.teams[0]) || 'seahawks' }), news: o => box('news', { w: W2, topic: (o.topics && o.topics[0]) || 'humanity' }), chores: () => box('chores', { w: W2 }), health: () => box('habits', { w: W2 }), commute: () => box('busstop', { w: W2 }), calendar: () => box('cal', { w: W2 }), money: () => box('money', { w: W2 }), morning: o => box('wxnow', { w: W2, place: o.place }), dose: () => box('daily', { w: W2, what: 'quote' }) };

  // Project pages: shaped by the project's topic and the live data it uses
  const DATA = {
    buses: { e: '🚌', l: 'Buses', secs: [box('map', { buses: true }), box('list', {}), box('stat', { w: W2 })] },
    weather: { e: '🌦️', l: 'Weather', secs: [box('wxnow', {}), box('chart', { title: 'Next days', data: 'temp', range: 'next' })] },
    air: { e: '🌫️', l: 'Air', secs: [box('air', {}), box('chart', { title: 'Rain chance', data: 'rainchance', range: 'next' })] },
    quakes: { e: '🌋', l: 'Earthquakes', secs: [box('quakes', {})] },
    news: { e: '📰', l: 'News', secs: [box('news', { topic: 'humanity' }), box('news', { w: W2, topic: 'climate' }), box('news', { w: W2, topic: 'health' })] },
    space: { e: '🛰️', l: 'Space', secs: [box('iss', {}), box('daily', { what: 'space' })] },
    none: { e: '🚫', l: 'No live data', secs: [] }
  };
  const PROJECT = {
    problem: { e: '😟', title: 'Problem', d: 'What goes wrong today, with a big number', secs: o => [box('card', { emoji: '😟', title: 'The problem', text: `Say what goes wrong today${o.topic ? ' with ' + o.topic : ''}, in one or two sentences.` }), box('ring', { w: W2, shape: 'number', label: 'A big number', value: 0, unit: '', sub: 'how many people it hurts', emoji: '📊' }), box('card', { w: W2, emoji: '🙋', title: 'Who it hurts', text: 'Students? Families? Bus riders?' })] },
    solution: { e: '💡', title: 'Solution', d: 'Your idea and how it works, step by step', secs: o => [box('card', { emoji: '💡', title: 'Our idea', text: `How our app helps${o.topic ? ' with ' + o.topic : ''}.` }), box('check', { title: 'How it works', items: ['Step 1: ', 'Step 2: ', 'Step 3: '] })] },
    data: { e: '📡', title: 'Live data', d: 'Real data that shows your point, live', secs: o => (DATA[o.data] || DATA.weather).secs.map(x => ({ ...x })) },
    team: { e: '👥', title: 'Team', d: 'Who made it and what each person did', secs: o => [box('card', { w: W2, emoji: '🙋', title: 'Name', text: 'What I did' }), box('card', { w: W2, emoji: '🙋', title: 'Name', text: 'What I did' }), box('card', { w: W2, emoji: '🙋', title: 'Name', text: 'What I did' }), box('card', { w: W2, emoji: '🙋', title: 'Name', text: 'What I did' })] },
    vote: { e: '🗳️', title: 'Vote', d: 'Ask the class what they think', secs: o => [box('poll', { question: `Would you use ${o.short || 'our app'}?`, options: ['Yes, today!', 'Maybe', 'Not yet'] }), box('poll', { question: 'Which part do you like most?', options: ['The live data', 'The idea', 'The design'] })] }
  };
  window.READY_PAGES = { DAILY, PROJECT };

  // ---------- making pages ----------
  const opts = () => (window.PAGEOPTS = window.PAGEOPTS || {});
  // Make a page from a recipe. Returns the new screen.
  window.makeReadyPage = function (kind, o = {}, name) {
    const r = DAILY[kind] || PROJECT[kind]; if (!r) return null;
    const ns = addScreen(name || r.title);
    ns.sections = r.secs({ place: 'Seattle', ...opts(), ...o }).map(({ type, ...p }) => mkSec(type, p));
    return ns;
  };

  // ---------- the quick start ----------
  const CATS = [['school', '🎓', 'School & Canvas'], ['weather', '🌦️', 'Weather'], ['stocks', '📈', 'Stocks & crypto'], ['sports', '🏟️', 'Sports'], ['news', '📰', 'News'], ['chores', '🧹', 'Chores & reminders'], ['health', '🌿', 'Health & habits'], ['commute', '🚌', 'Bus'], ['calendar', '🗓️', 'Calendar'], ['money', '💸', 'Money'], ['dose', '🔭', 'Space, words & quotes']];
  const TEAMS = [['cricketpak', '🏏 Pakistan cricket'], ['cricketind', '🏏 India cricket'], ['laliga', '⚽ La Liga'], ['epl', '⚽ Premier League'], ['ucl', '⚽ Champions League'], ['barcelona', '⚽ Barcelona'], ['realmadrid', '⚽ Real Madrid'], ['arsenal', '⚽ Arsenal'], ['seahawks', '🏈 Seahawks'], ['huskiesfb', '🏈 Huskies'], ['nfl', '🏈 NFL'], ['nba', '🏀 NBA'], ['lakers', '🏀 Lakers'], ['warriors', '🏀 Warriors'], ['mariners', '⚾ Mariners'], ['kraken', '🏒 Kraken'], ['sounders', '⚽ Sounders']];
  const SYMS = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'GOOGL', 'AMZN', 'META', 'BTC', 'ETH', 'SPY'];
  const TOPICS = [['humanity', '🤝 Humanity'], ['world', '🌍 World'], ['us', '🇺🇸 US'], ['tech', '💻 Tech'], ['science', '🔬 Science'], ['climate', '🌱 Climate'], ['health', '🩺 Health'], ['uw', '🎓 UW']];
  const CITIES = ['Seattle', 'Lahore', 'Karachi', 'Islamabad', 'New York', 'London', 'Toronto', 'Dubai', 'Los Angeles'];
  const LOOKS4 = [['pulse', 'mono', '🖤', 'Dark', 'Calm and dark, like a real app'], ['pulse', 'ice', '🧊', 'Dark blue', 'Dark with a cool blue'], ['glass', 'aurora', '🌈', 'Glass', 'See-through, colourful'], ['bright', 'pop', '🎈', 'Bright', 'Fun and bouncy'], ['serious', 'classic', '📄', 'Light', 'Clean and white']];
  const PIDEAS = ['Bus delays in Seattle', 'Hunger in our city', 'Clean air for kids', 'Earthquake safety', 'Saving water'];
  const Q = window.QuickStart = {
    kind: 'personal', step: 0, picks: new Set(), teams: new Set(), syms: new Set(), topics: new Set(), place: 'Seattle', look: 0, topic: '', data: 'weather', pages: new Set(['problem', 'solution', 'data', 'team', 'vote']),
    open(kind) { this.kind = kind; this.step = 0; this.draw(); },
    el() { return document.getElementById('wiz'); },
    draw() {
      const el = this.el(), P = this.kind === 'personal';
      const dots = `<div class="dots">${[0, 1, 2].map(i => `<i class="${i <= this.step ? 'on' : ''}"></i>`).join('')}</div>`;
      const chips = (list, set, key) => `<div class="qsChips">${list.map(([v, l]) => `<button type="button" class="qsChip" data-${key}="${v}" aria-pressed="${set.has(v)}">${l}</button>`).join('')}</div>`;
      const nav = (next, ok = true) => `<div class="wizNav"><button class="ghost big" data-go="back" type="button">Back</button><button class="primary big" data-go="next" type="button"${ok ? '' : ' disabled'}>${next}</button></div>`;
      let h = '';
      if (P && this.step === 0) {
        h = `${dots}<h1>What do you check every day?</h1><p class="say">Pick up to 4. Each one gets its own page in your app.</p>
          <div class="feats qsCats">${CATS.map(([k, e, l]) => `<button class="feat" type="button" data-cat="${k}" aria-pressed="${this.picks.has(k)}"><span class="e">${e}</span><span>${l}</span><span class="ck"></span></button>`).join('')}</div>${nav('Next', this.picks.size > 0)}`;
      } else if (P && this.step === 1) {
        const parts = [];
        if (this.picks.has('sports')) parts.push(`<p class="pLabel">Your teams</p>${chips(TEAMS, this.teams, 'team')}`);
        if (this.picks.has('stocks')) parts.push(`<p class="pLabel">Your stocks and crypto</p>${chips(SYMS.map(s => [s, s]), this.syms, 'sym')}`);
        if (this.picks.has('news')) parts.push(`<p class="pLabel">News you care about</p>${chips(TOPICS, this.topics, 'topic')}`);
        parts.push(`<p class="pLabel">Your city, for weather</p><div class="qsChips">${CITIES.map(c => `<button type="button" class="qsChip" data-city="${c}" aria-pressed="${this.place === c}">${c}</button>`).join('')}</div>`);
        h = `${dots}<h1>Pick your favourites</h1><p class="say">Tap what you like. You can change all of it later.</p>${parts.join('')}${nav('Next')}`;
      } else if (!P && this.step === 0) {
        h = `${dots}<h1>What is your project about?</h1><p class="say">One short sentence. Or tap an idea.</p>
          <textarea id="qsTopic" class="bigInput" rows="2" maxlength="80" placeholder="Our app helps people…">${esc(this.topic)}</textarea>
          <div class="ideas">${PIDEAS.map(i => `<button type="button" data-idea="${esc(i)}">${esc(i)}</button>`).join('')}</div>${nav('Next', !!this.topic.trim())}`;
      } else if (!P && this.step === 1) {
        h = `${dots}<h1>What real data shows your point?</h1><p class="say">It goes on your Live data page and updates by itself.</p>
          <div class="feats qsCats">${Object.entries(DATA).map(([k, d]) => `<button class="feat" type="button" data-data="${k}" aria-pressed="${this.data === k}"><span class="e">${d.e}</span><span>${d.l}</span><span class="ck"></span></button>`).join('')}</div>
          <p class="pLabel">Pages</p>${chips(Object.entries(PROJECT).map(([k, p]) => [k, p.e + ' ' + p.title]), this.pages, 'pg')}${nav('Next')}`;
      } else {
        h = `${dots}<h1>Pick a look</h1><p class="say">You can change colours any time.</p>
          <div class="qsLooks">${LOOKS4.map(([th, pal, e, l, d], i) => `<button type="button" class="qsLook lk-${th}" data-look="${i}" aria-pressed="${this.look === i}"><span class="e">${e}</span><b>${l}</b><small>${d}</small></button>`).join('')}</div>${nav('Make my app')}`;
      }
      el.innerHTML = h;
      const re = () => this.draw();
      el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { const k = b.dataset.cat; if (this.picks.has(k)) this.picks.delete(k); else if (this.picks.size < 4) this.picks.add(k); else toast('Pick up to 4. Tap one to take it off.'); re(); });
      const tog = (attr, set, max) => el.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => { const v = b.dataset[attr]; if (set.has(v)) set.delete(v); else if (set.size < max) set.add(v); re(); });
      tog('team', this.teams, 3); tog('sym', this.syms, 6); tog('topic', this.topics, 3); tog('pg', this.pages, 5);
      el.querySelectorAll('[data-city]').forEach(b => b.onclick = () => { this.place = b.dataset.city; re(); });
      el.querySelectorAll('[data-data]').forEach(b => b.onclick = () => { this.data = b.dataset.data; if (b.dataset.data === 'none') this.pages.delete('data'); else this.pages.add('data'); re(); });
      el.querySelectorAll('[data-look]').forEach(b => b.onclick = () => { this.look = +b.dataset.look; re(); });
      const ti = el.querySelector('#qsTopic');
      if (ti) { ti.oninput = () => { this.topic = ti.value; el.querySelector('[data-go="next"]').disabled = !ti.value.trim(); }; ti.focus(); }
      el.querySelectorAll('[data-idea]').forEach(b => b.onclick = () => { this.topic = b.dataset.idea; re(); });
      el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
        if (b.dataset.go === 'back') { if (this.step === 0) { if (typeof W !== 'undefined') W.step = -1; return wiz(); } this.step--; return re(); }
        if (this.step < 2) { this.step++; return re(); }
        this.kind === 'personal' ? this.buildPersonal() : this.buildProject();
      });
    },
    start(name, look, emoji, text) {
      const [theme, pal] = LOOKS4[look] || LOOKS4[0];
      const hero = { id: uid(), type: 'hero', emoji, title: name, text };
      const home = { id: uid(), title: 'Home', sections: [hero] };
      state = { v: 2, id: uid(), name, theme, pal, screens: [home], cur: home.id, chat: [] };
      sel = null; return home;
    },
    buildPersonal() {
      const o = { place: this.place, teams: [...this.teams], symbols: [...this.syms], topics: [...this.topics] };
      window.PAGEOPTS = o;
      const picks = CATS.map(c => c[0]).filter(k => this.picks.has(k));
      const home = this.start('My Day', this.look, '☀️', 'Everything for today, in one place.');
      home.sections.push(mkSec('today', { title: 'Today', place: this.place }));
      for (const k of picks) { const { type, ...p } = PEEK[k](o); home.sections.push(mkSec(type, p)); }
      for (const k of picks) makeReadyPage(k, o);
      state.cur = home.id; justAdded.clear();
      openEditor();
      say(`Here's your app: a Home page with a little of everything, and a page each for ${picks.map(k => DAILY[k].title).join(', ')}. Tap the tabs at the bottom to see them. Add more pages from 📄 Pages at the top.`);
    },
    buildProject() {
      const topic = this.topic.trim() || 'Our project', short = topic.length > 28 ? 'our app' : topic;
      const low = topic.charAt(0).toLowerCase() + topic.slice(1), o = { topic: low, short, data: this.data };
      const home = this.start(topic.slice(0, 30), this.look, '🚀', 'Our class project. Tap the tabs to see each part.');
      home.sections.push(mkSec('card', { emoji: '🎯', title: 'In one sentence', text: `Our app helps people with ${low}.` }));
      const order = ['problem', 'solution', 'data', 'team', 'vote'].filter(k => this.pages.has(k) && !(k === 'data' && this.data === 'none'));
      for (const k of order.slice(0, 4)) { const ns = makeReadyPage(k, o); home.sections.push(mkSec('button', { label: `${PROJECT[k].e} ${PROJECT[k].title}`, to: ns.id, w: 2 })); }
      if (order.length > 4) { const ns = makeReadyPage(order[4], o); home.sections.push(mkSec('button', { label: `${PROJECT[order[4]].e} ${PROJECT[order[4]].title}`, to: ns.id })); }
      state.cur = home.id; justAdded.clear();
      openEditor();
      say(`Here's your project app with pages for ${order.map(k => PROJECT[k].title).join(', ')}. Fill in the words on each page, then tap ▶ Try my app to practise your pitch.`);
    }
  };
})();
