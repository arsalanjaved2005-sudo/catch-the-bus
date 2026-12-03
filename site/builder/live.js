// Live real-world data for the App Builder: weather (now, the last 7 days, the next 7 days),
// rain, wind, sun (UV), air quality and earthquakes, for any city.
// Gives builder.js two box types (weather, chart) and extra things a smart box can watch.
// Loaded before builder.js; the mount functions run later, so they can use builder.js helpers (esc, textOn, markDid).
'use strict';
(function () {
  const memo = {};
  const getJSON = (url, ttl = 0) => {
    const hit = memo[url];
    if (hit && (!ttl || Date.now() - hit.at < ttl)) return hit.p;
    const p = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    memo[url] = { p, at: Date.now() };
    p.catch(() => { if (memo[url] && memo[url].p === p) delete memo[url]; });
    return p;
  };
  const MIN = 60000;

  // ---------- Places: any city name becomes a spot on the map ----------
  const SEATTLE = { name: 'Seattle', lat: 47.61, lon: -122.33 };
  const geoKey = 'sb-places';
  const geoSaved = (() => { try { return JSON.parse(localStorage.getItem(geoKey)) || {}; } catch { return {}; } })();
  async function placeOf(name) {
    const k = String(name || '').trim().toLowerCase();
    if (!k || k === 'seattle') return SEATTLE;
    if (geoSaved[k]) return geoSaved[k];
    const d = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(k.replace(/,.*$/, '')));
    const r = d && d.results && d.results[0];
    if (!r) throw new Error('noplace');
    const p = { name: r.name, lat: +r.latitude.toFixed(2), lon: +r.longitude.toFixed(2) };
    geoSaved[k] = p; try { localStorage.setItem(geoKey, JSON.stringify(geoSaved)); } catch {}
    return p;
  }

  // ---------- Data sources ----------
  const isC = u => String(u || '').toUpperCase() === 'C';
  async function weatherAt(name, units) {
    const p = await placeOf(name);
    const d = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}` +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day,relative_humidity_2m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code,wind_speed_10m_max,uv_index_max' +
      `&past_days=7&forecast_days=8&timezone=auto&wind_speed_unit=mph&precipitation_unit=inch${isC(units) ? '' : '&temperature_unit=fahrenheit'}`, 15 * MIN);
    return { p, d, today: d.daily.time.indexOf(d.current.time.slice(0, 10)) };
  }
  async function airAt(name) {
    const p = await placeOf(name);
    const d = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.lat}&longitude=${p.lon}&current=us_aqi,uv_index&hourly=us_aqi&past_days=7&forecast_days=7&timezone=auto`, 15 * MIN);
    const by = {};
    d.hourly.time.forEach((t, i) => { const v = d.hourly.us_aqi[i]; if (v != null) by[t.slice(0, 10)] = Math.max(by[t.slice(0, 10)] ?? 0, v); });
    const time = Object.keys(by).sort();
    return { p, d, time, vals: time.map(t => Math.round(by[t])), today: time.indexOf(d.current.time.slice(0, 10)) };
  }
  const localDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  async function quakesWeek() {
    const d = await getJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', 5 * MIN);
    const time = []; for (let i = 6; i >= 0; i--) time.push(localDay(Date.now() - i * 864e5));
    const n = Object.fromEntries(time.map(t => [t, 0])), big = Object.fromEntries(time.map(t => [t, 0]));
    let last24 = 0;
    for (const f of d.features) { const t = f.properties.time, k = localDay(t); if (k in n) { n[k]++; if (f.properties.mag >= 4) big[k]++; } if (Date.now() - t < 864e5) last24++; }
    return { time, vals: time.map(t => n[t]), big: time.map(t => big[t]), last24 };
  }

  // ---------- Weather words and pictures ----------
  const WX = [[0, '☀️', 'Sunny', '🌙', 'Clear'], [2, '🌤️', 'Partly cloudy', '☁️', 'Partly cloudy'], [3, '☁️', 'Cloudy'], [48, '🌫️', 'Foggy'], [57, '🌦️', 'Drizzle'], [67, '🌧️', 'Rain'], [77, '❄️', 'Snow'], [82, '🌧️', 'Showers'], [86, '🌨️', 'Snow showers'], [99, '⛈️', 'Thunderstorm']];
  const wx = (code, day = 1) => { const r = WX.find(w => code <= w[0]) || WX[2]; return !day && r[3] ? [r[3], r[4]] : [r[1], r[2]]; };
  const dayName = (t, today) => t === today ? 'Today' : new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short' });
  const AQ = [[50, 'Clean', '#2a9d8f'], [100, 'Okay', '#e0a800'], [150, 'Not great', '#fb8500'], [200, 'Unhealthy', '#e5383b'], [300, 'Very unhealthy', '#7b2cbf'], [9999, 'Dangerous', '#7d0f2b']];
  const aqWord = v => (AQ.find(r => v <= r[0]) || AQ[5])[1];

  // ---------- What a chart can show ----------
  // Each returns { title, unit, days: [{ t, label, v, lo, emoji }], place }
  const deg = u => isC(u) ? '°C' : '°';
  const RANGE = { past: [-6, 0], next: [0, 6], both: [-6, 6] };
  const pickDays = (time, today, range) => { const [a, b] = RANGE[range] || RANGE.past, out = []; for (let i = today + a; i <= today + b; i++) if (i >= 0 && i < time.length) out.push(i); return out; };
  const KINDS = {
    temp: { label: 'Temperature', async get(o) { const { p, d, today } = await weatherAt(o.place, o.units), D = d.daily; return { place: p.name, unit: deg(o.units), band: true, days: pickDays(D.time, today, o.range).map(i => ({ t: D.time[i], label: dayName(D.time[i], D.time[today]), v: Math.round(D.temperature_2m_max[i]), lo: Math.round(D.temperature_2m_min[i]), emoji: wx(D.weather_code[i])[0] })) }; } },
    rain: { label: 'Rain', async get(o) { const { p, d, today } = await weatherAt(o.place, o.units), D = d.daily; return { place: p.name, unit: ' in', dec: 2, days: pickDays(D.time, today, o.range).map(i => ({ t: D.time[i], label: dayName(D.time[i], D.time[today]), v: +(D.precipitation_sum[i] ?? 0).toFixed(2), emoji: wx(D.weather_code[i])[0] })) }; } },
    rainchance: { label: 'Chance of rain', async get(o) { const { p, d, today } = await weatherAt(o.place, o.units), D = d.daily; return { place: p.name, unit: '%', max: 100, days: pickDays(D.time, today, o.range === 'past' ? 'next' : o.range).map(i => ({ t: D.time[i], label: dayName(D.time[i], D.time[today]), v: D.precipitation_probability_max[i] ?? 0, emoji: wx(D.weather_code[i])[0] })) }; } },
    wind: { label: 'Wind', async get(o) { const { p, d, today } = await weatherAt(o.place, o.units), D = d.daily; return { place: p.name, unit: ' mph', days: pickDays(D.time, today, o.range).map(i => ({ t: D.time[i], label: dayName(D.time[i], D.time[today]), v: Math.round(D.wind_speed_10m_max[i]) })) }; } },
    uv: { label: 'Sun strength (UV)', async get(o) { const { p, d, today } = await weatherAt(o.place, o.units), D = d.daily; return { place: p.name, unit: '', days: pickDays(D.time, today, o.range).map(i => ({ t: D.time[i], label: dayName(D.time[i], D.time[today]), v: Math.round(D.uv_index_max[i] ?? 0) })) }; } },
    air: { label: 'Air score', async get(o) { const a = await airAt(o.place); return { place: a.p.name, unit: '', days: pickDays(a.time, a.today, o.range).map(i => ({ t: a.time[i], label: dayName(a.time[i], a.time[a.today]), v: a.vals[i], color: (AQ.find(r => a.vals[i] <= r[0]) || AQ[5])[2] })) }; } },
    quakes: { label: 'Earthquakes', async get() { const q = await quakesWeek(), today = q.time[q.time.length - 1]; return { place: 'the whole world', unit: '', days: q.time.map((t, i) => ({ t, label: dayName(t, today), v: q.vals[i] })) }; } }
  };

  // A sentence a kid can read about what the chart shows
  function trend(kind, s, range) {
    const ds = s.days; if (!ds.length) return '';
    const fut = range === 'next', avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), n = Math.min(3, Math.floor(ds.length / 2));
    const top = ds.reduce((a, b) => b.v > a.v ? b : a), low = ds.reduce((a, b) => b.v < a.v ? b : a);
    const when = d => d.label === 'Today' ? 'today' : 'on ' + new Date(d.t + 'T12:00').toLocaleDateString([], { weekday: 'long' });
    if (kind === 'temp') {
      const diff = Math.round(avg(ds.slice(-n).map(d => d.v)) - avg(ds.slice(0, n).map(d => d.v)));
      const way = Math.abs(diff) < 3 ? (fut ? 'It will stay about the same ➡️' : 'It stayed about the same ➡️') : diff > 0 ? `${fut ? 'It will get warmer' : 'It got warmer'} ↗️ (about ${diff}${s.unit} more)` : `${fut ? 'It will get colder' : 'It got colder'} ↘️ (about ${-diff}${s.unit} less)`;
      return `${way}. Warmest ${when(top)}: ${top.v}${s.unit}. Coldest ${when(low)}: ${low.v}${s.unit}.`;
    }
    if (kind === 'rain') { const wet = ds.filter(d => d.v >= 0.04).length; return wet ? `${wet} rainy day${wet > 1 ? 's' : ''}. Rainiest ${when(top)}: ${top.v} inches.` : (fut ? 'No real rain coming. ☀️' : 'Almost no rain. ☀️'); }
    if (kind === 'rainchance') return top.v >= 50 ? `Best day for an umbrella: ${top.label === 'Today' ? 'today' : top.label} (${top.v}%). ☂️` : 'Not much rain coming. ☀️';
    if (kind === 'air') return `Cleanest air ${when(low)} (${low.v}, ${aqWord(low.v).toLowerCase()}). Dirtiest ${when(top)} (${top.v}, ${aqWord(top.v).toLowerCase()}).`;
    if (kind === 'quakes') { const tot = ds.reduce((a, d) => a + d.v, 0); return `${tot} earthquakes of size 2.5 or bigger this week. Busiest day: ${top.label === 'Today' ? 'today' : top.label} (${top.v}).`; }
    if (kind === 'uv') return top.v >= 6 ? `Strongest sun ${when(top)} (UV ${top.v}). Wear sunscreen! 🧴` : `The sun stays gentle. Highest: UV ${top.v} ${when(top)}.`;
    return `Highest ${when(top)}: ${top.v}${s.unit}. Lowest ${when(low)}: ${low.v}${s.unit}.`;
  }

  // ---------- Drawing a chart (plain SVG, no library) ----------
  function chartSVG(s) {
    const ds = s.days, W = 320, H = 150, L = 8, R = 8, T = 22, B = 34, n = ds.length; if (!n) return '';
    const vals = ds.flatMap(d => d.lo != null ? [d.v, d.lo] : [d.v]);
    let lo = s.band ? Math.min(...vals) : 0, hi = s.max || Math.max(...vals, s.band ? lo + 1 : 0.01);
    if (s.band) { const pad = Math.max(2, (hi - lo) * 0.15); lo -= pad; hi += pad; }
    const step = (W - L - R) / n, x = i => L + step * (i + 0.5), y = v => T + (H - T - B) * (1 - (v - lo) / ((hi - lo) || 1));
    const fmt = v => s.dec ? (v ? v.toFixed(s.dec).replace(/^0/, '') : '0') : v;
    const today = ds.findIndex(d => d.label === 'Today');
    let g = today >= 0 ? `<rect x="${x(today) - step / 2 + 2}" y="4" width="${step - 4}" height="${H - 6}" rx="8" class="cToday"/>` : '';
    if (s.band) {
      const top = ds.map((d, i) => `${x(i)},${y(d.v)}`), bot = ds.map((d, i) => `${x(i)},${y(d.lo)}`).reverse();
      g += `<polygon points="${top.concat(bot).join(' ')}" class="cBand"/><polyline points="${top.join(' ')}" class="cLine"/><polyline points="${ds.map((d, i) => `${x(i)},${y(d.lo)}`).join(' ')}" class="cLine lo"/>`;
      g += ds.map((d, i) => `<circle cx="${x(i)}" cy="${y(d.v)}" r="3.5" class="cDot"/><text x="${x(i)}" y="${y(d.v) - 7}" class="cVal">${d.v}°</text><text x="${x(i)}" y="${y(d.lo) + 13}" class="cVal lo">${d.lo}°</text>`).join('');
    } else {
      const bw = Math.min(26, step * 0.6);
      g += ds.map((d, i) => { const yy = y(d.v); return `<rect x="${x(i) - bw / 2}" y="${yy}" width="${bw}" height="${Math.max(1.5, H - B - yy)}" rx="4" class="cBar"${d.color ? ` style="fill:${d.color}"` : ''}/><text x="${x(i)}" y="${yy - 5}" class="cVal">${fmt(d.v)}</text>`; }).join('');
    }
    g += ds.map((d, i) => `<text x="${x(i)}" y="${H - (d.emoji ? 19 : 10)}" class="cDay">${d.label}</text>${d.emoji ? `<text x="${x(i)}" y="${H - 3}" class="cEmo">${d.emoji}</text>` : ''}`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="chartSvg" role="img" aria-label="${esc(s.title || '')}">${g}</svg>`;
  }

  const RANGEWORD = { past: 'the last 7 days', next: 'the next 7 days', both: 'last week and next week' };
  const refreshEvery = (fn, ms) => { const iv = setInterval(fn, ms); return () => clearInterval(iv); };
  const failText = e => e && e.message === 'noplace' ? 'I couldn’t find that place. Try a big city name.' : 'Couldn’t load live data. Try again soon.';

  // ---------- Box: live weather (now, with an optional 7-day chart) ----------
  const weather = {
    mount(el, x) {
      el.innerHTML = '<div class="wHead"><span class="wPl"></span><span class="liveDot">Live</span></div><div class="wNow"></div><div class="wChart"></div><p class="wTrend"></p>';
      const pl = el.querySelector('.wPl'), now = el.querySelector('.wNow'), ch = el.querySelector('.wChart'), tr = el.querySelector('.wTrend');
      let dead = false, cur = {}, seq = 0;
      const load = async () => {
        const o = { place: cur.place, units: cur.units, range: cur.view === 'next' ? 'next' : 'past' }, my = ++seq;
        try {
          const { p, d } = await weatherAt(o.place, o.units); if (dead || my !== seq) return;
          const c = d.current, [e, word] = wx(c.weather_code, c.is_day), u = deg(o.units);
          pl.textContent = (cur.title ? cur.title + ' · ' : '📍 ') + p.name;
          const today = d.daily.time.indexOf(c.time.slice(0, 10)), chance = d.daily.precipitation_probability_max[today];
          now.innerHTML = `<span class="wEmo">${e}</span><span class="wT">${Math.round(c.temperature_2m)}${u}</span><span class="wW"><b>${word}</b><small>Feels like ${Math.round(c.apparent_temperature)}${u} · Wind ${Math.round(c.wind_speed_10m)} mph${chance != null ? ` · Rain ${chance}%` : ''}</small></span>`;
          if (cur.view === 'past' || cur.view === 'next') {
            const s = await KINDS.temp.get(o); if (dead || my !== seq) return;
            s.title = `Temperature, ${RANGEWORD[o.range]}`;
            ch.innerHTML = `<p class="cTitle">${o.range === 'next' ? 'Next 7 days' : 'Last 7 days'} <small>high and low</small></p>${chartSVG(s)}`;
            tr.textContent = trend('temp', s, o.range); tr.hidden = false;
          } else { ch.innerHTML = ''; tr.hidden = true; }
          el.classList.remove('stale'); markDid('stat');
        } catch (err) { if (dead || my !== seq) return; now.innerHTML = `<span class="wW"><small>${esc(failText(err))}</small></span>`; el.classList.add('stale'); }
      };
      const stop = refreshEvery(load, 15 * MIN);
      return {
        update(xx) {
          const k = [xx.place, xx.view, xx.units, xx.title].join('|');
          el.style.setProperty('--bcol', xx.color || ''); el.classList.toggle('tinted', !!xx.color); el.style.setProperty('--btxt', xx.color ? textOn(xx.color) : '');
          if (k !== cur.k) { cur = { ...xx, k }; now.innerHTML = '<span class="wW"><small>Checking the weather…</small></span>'; load(); }
        },
        destroy() { dead = true; stop(); }
      };
    }
  };

  // ---------- Box: live chart of any kind of data over 7 days ----------
  const chart = {
    mount(el) {
      el.innerHTML = '<p class="cTitle"></p><div class="cBody"></div><p class="wTrend"></p>';
      const ti = el.querySelector('.cTitle'), body = el.querySelector('.cBody'), tr = el.querySelector('.wTrend');
      let dead = false, cur = {}, seq = 0;
      const load = async () => {
        const kind = KINDS[cur.data] ? cur.data : 'temp', range = RANGE[cur.range] ? cur.range : 'past', my = ++seq;
        try {
          const s = await KINDS[kind].get({ place: cur.place, units: cur.units, range }); if (dead || my !== seq) return;
          s.title = cur.title || `${KINDS[kind].label} in ${s.place}`;
          ti.innerHTML = `${esc(s.title)} <small>${kind === 'quakes' ? 'last 7 days' : RANGEWORD[kind === 'rainchance' && range === 'past' ? 'next' : range]} · live</small>`;
          body.innerHTML = chartSVG(s); tr.textContent = trend(kind, s, range); markDid('stat');
        } catch (err) { if (dead || my !== seq) return; body.innerHTML = `<p class="wTrend">${esc(failText(err))}</p>`; tr.textContent = ''; }
      };
      const stop = refreshEvery(load, 15 * MIN);
      return {
        update(xx) {
          const k = [xx.data, xx.range, xx.place, xx.units, xx.title].join('|');
          el.style.setProperty('--bcol', xx.color || '');
          if (k !== cur.k) { cur = { ...xx, k }; ti.textContent = 'Loading live data…'; load(); }
        },
        destroy() { dead = true; stop(); }
      };
    }
  };

  // ---------- Things a smart box can watch (read right away from what's loaded) ----------
  const got = {};
  const keep = (key, fn) => {
    const g = got[key] || (got[key] = {});
    if (!g.busy && (!g.at || Date.now() - g.at > 10 * MIN) && !(g.err && Date.now() - g.at < MIN)) {
      g.busy = true; fn().then(v => { g.val = v; g.err = null; }, e => { g.err = e; }).finally(() => { g.busy = false; g.at = Date.now(); });
    }
    return g;
  };
  const SOURCES = {
    temp: (pl, u) => keep('w|' + pl + u, () => weatherAt(pl, u)), feels: (pl, u) => keep('w|' + pl + u, () => weatherAt(pl, u)),
    rainchance: (pl, u) => keep('w|' + pl + u, () => weatherAt(pl, u)), rain: (pl, u) => keep('w|' + pl + u, () => weatherAt(pl, u)),
    wind: (pl, u) => keep('w|' + pl + u, () => weatherAt(pl, u)), uv: (pl, u) => keep('w|' + pl + u, () => weatherAt(pl, u)),
    air: pl => keep('a|' + pl, () => airAt(pl)), quakes: () => keep('q', quakesWeek)
  };
  // Returns [number, line of text] for a smart box, or [null, why not yet]
  function peek(src, place, units) {
    const g = SOURCES[src](String(place || 'Seattle'), isC(units) ? 'C' : 'F');
    if (!g.val) return [null, g.err ? failText(g.err) : 'Loading live data…'];
    const v = g.val, u = deg(units);
    if (src === 'quakes') return [v.last24, `${v.last24} earthquakes in the last day (size 2.5+)`];
    if (src === 'air') { const n = Math.round(v.d.current.us_aqi ?? 0); return [n, `Air score ${n} in ${v.p.name} (${aqWord(n).toLowerCase()})`]; }
    const c = v.d.current, D = v.d.daily, t = v.today;
    if (src === 'temp') return [Math.round(c.temperature_2m), `${Math.round(c.temperature_2m)}${u} in ${v.p.name} now`];
    if (src === 'feels') return [Math.round(c.apparent_temperature), `Feels like ${Math.round(c.apparent_temperature)}${u} in ${v.p.name}`];
    if (src === 'rainchance') { const n = D.precipitation_probability_max[t] ?? 0; return [n, `${n}% chance of rain today in ${v.p.name}`]; }
    if (src === 'rain') { const n = +(D.precipitation_sum[t] ?? 0).toFixed(2); return [n, `${n} inches of rain today in ${v.p.name}`]; }
    if (src === 'wind') return [Math.round(c.wind_speed_10m), `Wind ${Math.round(c.wind_speed_10m)} mph in ${v.p.name}`];
    if (src === 'uv') { const n = Math.round(D.uv_index_max[t] ?? 0); return [n, `Sun strength (UV) ${n} today`]; }
    return [null, ''];
  }

  window.LIVEDATA = {
    types: { weather, chart },
    names: { weather: 'Live weather', chart: 'Live chart' },
    kinds: Object.keys(KINDS),
    sources: Object.keys(SOURCES),
    has: src => src in SOURCES,
    peek
  };
})();
