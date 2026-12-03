// More widgets for the App Builder: numbers you choose, fun tools, class tools and photos.
// Every widget here is a box type. Loaded before builder.js, which merges WIDGETS into its
// box types, names and tools. Each widget lists the settings a student can change (fields),
// which the edit panel (edit.js) turns into easy controls.
'use strict';
(function () {
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stop = e => e && e.stopPropagation();
  const live = scr => scr.mode !== 'edit';
  // Each phone keeps its own taps (streak days, XP, mood) for each box.
  const mine = (id, d) => { try { return Object.assign({}, d, JSON.parse(localStorage.getItem('wg-' + id) || '{}')); } catch { return Object.assign({}, d); } };
  const keep = (id, v) => { try { localStorage.setItem('wg-' + id, JSON.stringify(v)); } catch {} };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const num = (v, d = 0) => { const n = parseFloat(String(v).replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : d; };
  const fmt = n => Math.abs(n) >= 1000 ? Math.round(n).toLocaleString() : String(Math.round(n * 10) / 10);
  const head = (emoji, title, right = '') => title ? `<div class="wHd">${emoji ? `<span class="e">${E(emoji)}</span>` : ''}<span class="t">${E(title)}</span>${right ? `<b>${right}</b>` : ''}</div>` : '';

  // A ring, a half gauge, a bar or a big number, all from the same settings.
  function shape(kind, f, big, sub) {
    f = Math.max(0, Math.min(1, f));
    if (kind === 'gauge') {
      return `<div class="wGauge"><svg viewBox="0 0 100 58"><path class="trk" d="M8 52a42 42 0 0 1 84 0" pathLength="100"/><path class="val" d="M8 52a42 42 0 0 1 84 0" pathLength="100" style="--f:${f}"/></svg><div class="wBig">${big}</div>${sub ? `<div class="wSub">${sub}</div>` : ''}</div>`;
    }
    if (kind === 'bar') return `<div class="wBarBox"><div class="wBig">${big}</div>${sub ? `<div class="wSub">${sub}</div>` : ''}<div class="wBar"><i style="--f:${f}"></i></div></div>`;
    if (kind === 'number') return `<div class="wNumBox"><div class="wBig">${big}</div>${sub ? `<div class="wSub">${sub}</div>` : ''}</div>`;
    return `<div class="wRing"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="42"/><circle class="val" cx="50" cy="50" r="42" pathLength="100" style="--f:${f}"/></svg><div class="wIn"><div class="wBig">${big}</div></div></div>${sub ? `<div class="wSub c">${sub}</div>` : ''}`;
  }
  // Rings and bars fill up from empty the first time they show.
  const fillUp = el => { el.classList.remove('filled'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('filled'))); };

  const T = {};

  // ---------- Your number: ring, gauge, bar or big number ----------
  T.ring = {
    mount(el, x, scr) {
      let k = '';
      return {
        update(x) {
          const max = num(x.max, 100) || 100, v = num(x.value, 0), unit = x.unit ?? '%';
          const big = E(fmt(v)) + (unit ? `<small>${E(unit)}</small>` : '');
          const key = JSON.stringify([x.shape, x.label, x.value, x.max, x.unit, x.sub, x.emoji]); if (key === k) return; k = key;
          el.innerHTML = head(x.emoji, x.label) + `<div class="wBody s-${x.shape || 'ring'}">${shape(x.shape || 'ring', v / max, big, E(x.sub || ''))}</div>`;
          fillUp(el);
        }
      };
    }
  };

  // ---------- Streak: tap today to keep it going ----------
  T.streak = {
    mount(el, x, scr) {
      const draw = () => {
        const xx = findSec(x.id) || x, s = mine(x.id, { days: [] }), now = new Date();
        const start = num(xx.start, 0), count = start + s.days.length, done = s.days.includes(today());
        const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
        const week = [...'MTWTFSS'].map((l, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); const key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); return `<i class="${s.days.includes(key) ? 'on' : ''}${key === today() ? ' now' : ''}"><span>${l}</span></i>`; }).join('');
        el.innerHTML = head(xx.emoji || '🔥', xx.title || 'Streak') + `<div class="wBig">${count}<small> ${E(xx.unit || 'days')}</small></div><div class="wDots">${week}</div>` +
          `<button class="wBtn${done ? ' done' : ''}" type="button">${done ? '✓ Done today' : E(xx.button || 'I did it today')}</button>`;
        el.querySelector('.wBtn').onclick = e => { stop(e); if (!live(scr)) return toast('Try your app to tap this.'); const s2 = mine(x.id, { days: [] }); if (!s2.days.includes(today())) { s2.days.push(today()); keep(x.id, s2); el.classList.add('cheer'); setTimeout(() => el.classList.remove('cheer'), 700); } draw(); };
      };
      return { update: draw };
    }
  };

  // ---------- Level and XP ----------
  T.level = {
    mount(el, x, scr) {
      const draw = () => {
        const xx = findSec(x.id) || x, per = Math.max(10, num(xx.max, 100)), s = mine(x.id, { xp: 0 });
        const total = num(xx.xp, 0) + s.xp, lvl = 1 + Math.floor(total / per), into = total % per;
        el.innerHTML = head(xx.emoji || '⭐', xx.title || 'Level') + `<div class="wLvl"><span class="n">${lvl}</span><div><b>${E(xx.rank || 'Explorer')}</b><small>${fmt(into)} / ${fmt(per)} XP</small></div></div><div class="wBar"><i style="--f:${into / per}"></i></div>` +
          `<button class="wBtn" type="button">+${num(xx.step, 10)} XP</button>`;
        fillUp(el);
        el.querySelector('.wBtn').onclick = e => { stop(e); if (!live(scr)) return toast('Try your app to tap this.'); const s2 = mine(x.id, { xp: 0 }); s2.xp += num(xx.step, 10); keep(x.id, s2); draw(); };
      };
      return { update: draw };
    }
  };

  // ---------- Leaderboard ----------
  const row = t => { const m = String(t).trim().match(/^(\S*\p{Extended_Pictographic}\S*)?\s*(.*?)\s*(-?\d[\d,.]*)?$/u) || []; return { e: m[1] || '', n: m[2] || '', p: m[3] ? num(m[3]) : null }; };
  T.leader = {
    mount(el, x, scr) {
      return {
        update(x) {
          const rows = (x.items || []).filter(Boolean).map(row).filter(r => r.n || r.p != null).sort((a, b) => (b.p ?? -1e9) - (a.p ?? -1e9)).slice(0, 10);
          const medal = ['🥇', '🥈', '🥉'];
          el.innerHTML = head(x.emoji || '🏆', x.title || 'Leaderboard', rows.length ? 'TOP ' + rows.length : '') + (rows.length ? `<ol class="wLb">${rows.map((r, i) => `<li><span class="r">${i < 3 ? medal[i] : i + 1}</span>${r.e ? `<span class="a">${E(r.e)}</span>` : ''}<span class="nm">${E(r.n)}</span><b>${r.p == null ? '' : fmt(r.p)}</b></li>`).join('')}</ol>` : `<p class="wSub">Write names and points, like “🦊 Maya 980”.</p>`);
        }
      };
    }
  };

  // ---------- Spin the wheel ----------
  const WHEEL = ['#ff5d8f', '#ffd23f', '#3ddc97', '#4cc9f0', '#a99bff', '#ff8a5b', '#c6f432', '#f9a8d4'];
  T.spin = {
    mount(el, x, scr) {
      let turn = 0, k = '';
      return {
        update(x) {
          const opts = (x.options || []).filter(Boolean); const list = opts.length ? opts : ['Yes', 'No', 'Maybe', 'Again'];
          const key = JSON.stringify([x.title, list]); if (key === k) return; k = key;
          const n = list.length, cone = list.map((_, i) => `${WHEEL[i % 8]} ${i / n * 100}% ${(i + 1) / n * 100}%`).join(',');
          el.innerHTML = head('🎡', x.title || 'Spin it') + `<div class="wWheel"><div class="disc" style="background:conic-gradient(${cone});transform:rotate(${turn}deg)"></div><i class="pin"></i></div><div class="wSub c res">Tap to spin!</div>`;
          const disc = el.querySelector('.disc'), res = el.querySelector('.res');
          el.querySelector('.wWheel').onclick = e => {
            stop(e); if (disc.classList.contains('go')) return;
            const pick = Math.floor(Math.random() * n), mid = (pick + .5) / n * 360;
            turn += 1440 + ((360 - mid - (turn % 360)) % 360 + 360) % 360; disc.classList.add('go'); disc.style.transform = `rotate(${turn}deg)`; res.textContent = '…';
            setTimeout(() => { disc.classList.remove('go'); res.innerHTML = `<b>${E(list[pick])}</b>`; }, 2600);
          };
        }
      };
    }
  };

  // ---------- Dice and coin ----------
  const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  T.dice = {
    mount(el, x, scr) {
      let v = 5;
      const draw = () => { const xx = findSec(x.id) || x, sides = Math.max(2, Math.min(100, num(xx.sides, 6))); el.innerHTML = head('🎲', xx.title || '') + `<button class="wDie" type="button">${sides === 6 ? FACES[v - 1] : v}</button><div class="wSub c">${sides === 6 ? 'Tap to roll' : 'Roll 1 to ' + sides}</div>`;
        el.querySelector('.wDie').onclick = e => { stop(e); const d = el.querySelector('.wDie'); d.classList.remove('roll'); void d.offsetWidth; d.classList.add('roll'); v = 1 + Math.floor(Math.random() * sides); setTimeout(() => { d.textContent = sides === 6 ? FACES[v - 1] : v; }, 250); }; };
      return { update: draw };
    }
  };
  T.coin = {
    mount(el, x, scr) {
      let side = 0;
      const draw = () => { const xx = findSec(x.id) || x, faces = [xx.heads || 'Heads', xx.tails || 'Tails']; el.innerHTML = head('🪙', xx.title || '') + `<button class="wCoin${side ? ' t' : ''}" type="button">${side ? '☾' : '★'}</button><div class="wSub c res">${E(faces[side])}</div>`;
        el.querySelector('.wCoin').onclick = e => { stop(e); const c = el.querySelector('.wCoin'); c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip'); side = Math.random() < .5 ? 0 : 1; setTimeout(() => { c.textContent = side ? '☾' : '★'; c.classList.toggle('t', !!side); el.querySelector('.res').textContent = faces[side]; }, 350); }; };
      return { update: draw };
    }
  };

  // ---------- Mood check ----------
  T.mood = {
    mount(el, x, scr) {
      const draw = () => {
        const xx = findSec(x.id) || x, list = (xx.options || []).filter(Boolean).length ? xx.options.filter(Boolean) : ['😴', '😐', '🙂', '😄', '🤩'], s = mine(x.id, {});
        const picked = s.day === today() ? s.pick : null;
        el.innerHTML = head('', xx.title || 'How do you feel?') + `<div class="wMood">${list.map((m, i) => `<button type="button" class="${picked === i ? 'on' : ''}">${E(m)}</button>`).join('')}</div>`;
        el.querySelectorAll('.wMood button').forEach((b, i) => b.onclick = e => { stop(e); if (!live(scr)) return toast('Try your app to tap this.'); keep(x.id, { day: today(), pick: i }); draw(); });
      };
      return { update: draw };
    }
  };

  // ---------- Flash cards: tap to flip, arrows for the next one ----------
  const pair = t => { const m = String(t).match(/^(.*?)\s*[=|]\s*(.*)$/) || String(t).match(/^(.*?\?)\s*(.*)$/); return m ? { q: m[1].trim(), a: m[2].trim() } : { q: String(t).trim(), a: '' }; };
  T.flash = {
    mount(el, x, scr) {
      let i = 0, back = false;
      const draw = () => {
        const xx = findSec(x.id) || x, cards = (xx.items || []).filter(Boolean).map(pair).filter(c => c.q);
        const list = cards.length ? cards : [{ q: 'Biggest ocean?', a: 'The Pacific' }];
        i = (i + list.length) % list.length; const c = list[i];
        el.innerHTML = head('🃏', xx.title || 'Flash cards', list.length > 1 ? `${i + 1}/${list.length}` : '') + `<button class="wCard${back ? ' back' : ''}" type="button"><span>${E(back ? (c.a || '…') : c.q)}</span><small>${back ? 'Answer' : 'Tap to flip ↻'}</small></button>` +
          (list.length > 1 ? `<div class="wNav"><button type="button" data-d="-1">‹</button><button type="button" data-d="1">›</button></div>` : '');
        el.querySelector('.wCard').onclick = e => { stop(e); back = !back; draw(); };
        el.querySelectorAll('.wNav button').forEach(b => b.onclick = e => { stop(e); i += +b.dataset.d; back = false; draw(); });
      };
      return { update: draw };
    }
  };

  // ---------- Quote ----------
  T.quote = {
    mount(el, x, scr) {
      return { update(x) { el.innerHTML = head(x.emoji || '💬', x.title || '') + `<blockquote class="wQuote">“${E(x.text || 'Every expert was once a beginner.')}”</blockquote>${x.by ? `<div class="wSub">— ${E(x.by)}</div>` : ''}`; } };
    }
  };

  // ---------- World clock ----------
  const TZ = { seattle: 'America/Los_Angeles', 'los angeles': 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', vancouver: 'America/Vancouver', denver: 'America/Denver', phoenix: 'America/Phoenix', chicago: 'America/Chicago', houston: 'America/Chicago', 'mexico city': 'America/Mexico_City', 'new york': 'America/New_York', toronto: 'America/Toronto', miami: 'America/New_York', anchorage: 'America/Anchorage', honolulu: 'Pacific/Honolulu', 'sao paulo': 'America/Sao_Paulo', 'buenos aires': 'America/Argentina/Buenos_Aires', lima: 'America/Lima', bogota: 'America/Bogota', london: 'Europe/London', dublin: 'Europe/Dublin', paris: 'Europe/Paris', berlin: 'Europe/Berlin', madrid: 'Europe/Madrid', rome: 'Europe/Rome', amsterdam: 'Europe/Amsterdam', stockholm: 'Europe/Stockholm', athens: 'Europe/Athens', istanbul: 'Europe/Istanbul', moscow: 'Europe/Moscow', cairo: 'Africa/Cairo', lagos: 'Africa/Lagos', nairobi: 'Africa/Nairobi', johannesburg: 'Africa/Johannesburg', dubai: 'Asia/Dubai', karachi: 'Asia/Karachi', lahore: 'Asia/Karachi', islamabad: 'Asia/Karachi', delhi: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', dhaka: 'Asia/Dhaka', bangkok: 'Asia/Bangkok', jakarta: 'Asia/Jakarta', singapore: 'Asia/Singapore', manila: 'Asia/Manila', 'hong kong': 'Asia/Hong_Kong', beijing: 'Asia/Shanghai', shanghai: 'Asia/Shanghai', seoul: 'Asia/Seoul', tokyo: 'Asia/Tokyo', sydney: 'Australia/Sydney', melbourne: 'Australia/Melbourne', perth: 'Australia/Perth', auckland: 'Pacific/Auckland', riyadh: 'Asia/Riyadh', tehran: 'Asia/Tehran', kabul: 'Asia/Kabul' };
  T.clock = {
    mount(el, x, scr) {
      let t = null;
      const draw = () => {
        const xx = findSec(x.id) || x, cities = (xx.items || []).filter(Boolean).slice(0, 6), list = cities.length ? cities : ['Seattle', 'London', 'Tokyo'];
        el.innerHTML = head('🌍', xx.title || 'World clock') + `<ul class="wClock">${list.map(c => { const z = TZ[c.trim().toLowerCase()]; let tm = '—', day = ''; try { if (z) { tm = new Date().toLocaleTimeString([], { timeZone: z, hour: 'numeric', minute: '2-digit' }); const h = +new Date().toLocaleString('en-US', { timeZone: z, hour: 'numeric', hour12: false }); day = h >= 6 && h < 18 ? '☀️' : '🌙'; } } catch {} return `<li><span>${day} ${E(c)}</span><b>${E(tm)}</b></li>`; }).join('')}</ul>`;
      };
      t = setInterval(draw, 30000);
      return { update: draw, destroy() { clearInterval(t); } };
    }
  };

  // ---------- Swipe photos ----------
  T.carousel = {
    mount(el, x, scr) {
      let k = '';
      return {
        update(x) {
          const pics = (x.pics || []).filter(p => p && p.src);
          const key = JSON.stringify([x.title, pics.map(p => p.src + p.cap), scr.mode]); if (key === k) return; k = key;
          el.innerHTML = head('🖼️', x.title || '') + (pics.length ? `<div class="wCar noSwipe">${pics.map(p => `<figure><img alt="" loading="lazy" src="${E(p.src)}">${p.cap ? `<figcaption>${E(p.cap)}</figcaption>` : ''}</figure>`).join('')}</div><div class="wPg">${pics.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>`
            : `<button class="wAddPic" type="button">${scr.mode === 'edit' ? '＋ Add photos' : 'No photos yet'}</button>`) +
            (scr.mode === 'edit' && pics.length ? '<button class="wAddPic sm" type="button">＋ Photo</button>' : '');
          const car = el.querySelector('.wCar');
          if (car) car.addEventListener('scroll', () => { const i = Math.round(car.scrollLeft / Math.max(1, car.firstChild.offsetWidth + 8)); el.querySelectorAll('.wPg i').forEach((d, j) => d.classList.toggle('on', i === j)); }, { passive: true });
          el.querySelectorAll('.wAddPic').forEach(b => b.onclick = e => { stop(e); if (scr.mode === 'edit' && window.PhotoPick) PhotoPick.open(x.id, 'add'); });
        }
      };
    }
  };

  // What each widget is called, how wide it must be, and the settings you can change.
  const info = {
    ring: { name: 'Your number', e: '⭕', d: 'A ring, bar, gauge or big number', minCols: 1, show: true,
      fields: [['shape', 'Shape', 'seg', [['ring', 'Ring'], ['bar', 'Bar'], ['gauge', 'Gauge'], ['number', 'Number']]], ['label', 'Label'], ['value', 'Value', 'num'], ['max', 'Out of', 'num'], ['unit', 'Unit (%, km, pts)'], ['sub', 'Small words under it'], ['emoji', 'Emoji', 'emoji']] },
    streak: { name: 'Streak', e: '🔥', d: 'Tap each day to keep it going', minCols: 2, fields: [['title', 'Title'], ['emoji', 'Emoji', 'emoji'], ['button', 'Button words'], ['unit', 'Counts', 'text'], ['start', 'Start at', 'num']] },
    level: { name: 'Level and XP', e: '⭐', d: 'Earn points and level up', minCols: 2, fields: [['title', 'Title'], ['rank', 'Rank name'], ['max', 'XP for each level', 'num'], ['step', 'XP per tap', 'num'], ['xp', 'Start XP', 'num'], ['emoji', 'Emoji', 'emoji']] },
    leader: { name: 'Leaderboard', e: '🏆', d: 'Top names and points', minCols: 2, show: true, fields: [['title', 'Title'], ['items', 'Players (emoji name points)', 'list']] },
    spin: { name: 'Spin the wheel', e: '🎡', d: 'Spins to pick something', minCols: 2, fields: [['title', 'Title'], ['options', 'What it can land on', 'list']] },
    dice: { name: 'Dice', e: '🎲', d: 'Tap to roll', minCols: 1, fields: [['title', 'Title'], ['sides', 'Sides', 'num']] },
    coin: { name: 'Coin flip', e: '🪙', d: 'Heads or tails', minCols: 1, fields: [['title', 'Title'], ['heads', 'One side'], ['tails', 'Other side']] },
    mood: { name: 'Mood check', e: '😊', d: 'Tap how you feel', minCols: 2, fields: [['title', 'Question'], ['options', 'Faces', 'list']] },
    flash: { name: 'Flash cards', e: '🃏', d: 'Tap to flip and see the answer', minCols: 2, fields: [['title', 'Title'], ['items', 'Cards (question = answer)', 'list']] },
    quote: { name: 'Quote', e: '💬', d: 'Words that inspire', minCols: 2, show: true, fields: [['text', 'Quote', 'long'], ['by', 'Who said it'], ['title', 'Title'], ['emoji', 'Emoji', 'emoji']] },
    clock: { name: 'World clock', e: '🕐', d: 'Time in cities around the world', minCols: 2, show: true, fields: [['title', 'Title'], ['items', 'Cities', 'list']] },
    carousel: { name: 'Swipe photos', e: '🖼️', d: 'Photos you swipe through', minCols: 2, show: true, fields: [['title', 'Title'], ['pics', 'Photos', 'pics']] }
  };
  const defaults = {
    ring: { shape: 'ring', label: 'Water', value: 71, max: 100, unit: '%', sub: 'of Earth is water', emoji: '💧' },
    streak: { title: 'Reading streak', emoji: '🔥', button: 'I read today' },
    level: { title: 'Level', rank: 'Explorer', max: 100, step: 10 },
    leader: { title: 'Leaderboard', items: ['🦊 Maya 980', '🐢 Leo 860', '🐙 Sam 745'] },
    spin: { title: 'Spin it', options: ['Pizza', 'Tacos', 'Pasta', 'Sushi'] },
    dice: { sides: 6 }, coin: {},
    mood: { title: 'How do you feel?', options: ['😴', '😐', '🙂', '😄', '🤩'] },
    flash: { title: 'Flash cards', items: ['Biggest ocean? = The Pacific', 'Tallest mountain? = Mount Everest', 'Longest river? = The Nile'] },
    quote: { text: 'Every expert was once a beginner.', by: '' },
    clock: { items: ['Seattle', 'London', 'Tokyo'] },
    carousel: { title: 'Photos', pics: [] }
  };
  const W = Object.fromEntries(Object.entries(info).map(([k, v]) => [k, v.minCols]));
  const sizes = { ring: 2, streak: 2, level: 2, leader: 4, spin: 2, dice: 1, coin: 1, mood: 4, flash: 2, quote: 2, clock: 2, carousel: 4 };
  // Ready ways to add them from the toolbar
  const tools = [
    { e: '⭕', l: 'Make', items: [
      { e: '⭕', l: 'Ring', d: 'A number in a ring, like 71%', t: 'ring' },
      { e: '📊', l: 'Progress bar', d: 'How far along something is', t: 'ring', p: { shape: 'bar', label: 'Book report', value: 3, max: 4, unit: '', sub: '3 of 4 parts done', emoji: '📚' } },
      { e: '🔢', l: 'Big number', d: 'One big number with a label', t: 'ring', p: { shape: 'number', label: 'Steps', value: 8240, unit: '', sub: 'today', emoji: '👟' } },
      { e: '🌡️', l: 'Gauge', d: 'A half circle that fills up', t: 'ring', p: { shape: 'gauge', label: 'Forest', value: 31, unit: '%', sub: 'of land is forest', emoji: '🌲' } },
      { e: '🔥', l: 'Streak', d: 'Days in a row', t: 'streak' },
      { e: '⭐', l: 'Level and XP', d: 'Level up with points', t: 'level' },
      { e: '💬', l: 'Quote', d: 'Words that inspire', t: 'quote' },
      { e: '🕐', l: 'World clock', d: 'Time around the world', t: 'clock' }] },
    { e: '🎲', l: 'Fun', items: [
      { e: '🎡', l: 'Spin the wheel', d: 'Spins to pick something', t: 'spin' },
      { e: '🎲', l: 'Dice', d: 'Tap to roll', t: 'dice' },
      { e: '🪙', l: 'Coin flip', d: 'Heads or tails', t: 'coin' },
      { e: '😊', l: 'Mood check', d: 'Tap how you feel', t: 'mood' },
      { e: '🃏', l: 'Flash cards', d: 'Tap to flip', t: 'flash' },
      { e: '🏆', l: 'Leaderboard', d: 'Top players', t: 'leader' },
      { e: '🖼️', l: 'Swipe photos', d: 'Photos you swipe through', t: 'carousel' }] }
  ];
  window.WIDGETS = { types: T, info, defaults, minCols: W, sizes, tools };
})();
