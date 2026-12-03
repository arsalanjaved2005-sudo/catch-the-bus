// Ready-made world games and real-data helpers for the App Builder.
// Each one is a box type (like the map or the bus game) plus a template that starts a whole app from it.
// Loaded before builder.js; builder.js merges GAMES into its box types, tools and templates.
// The mount functions run later, so they can use builder.js helpers (esc, toast, findSec, TILE, markDid).
'use strict';
(function () {
  // ---------- Small helpers ----------
  const memo = {};
  const getJSON = (url, ttl = 0) => {
    const hit = memo[url];
    if (hit && (!ttl || Date.now() - hit.at < ttl)) return hit.p;
    const p = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    memo[url] = { p, at: Date.now() };
    p.catch(() => { if (memo[url] && memo[url].p === p) delete memo[url]; });
    return p;
  };
  const World = {
    countries: () => getJSON('data/countries.json').then(d => d.countries),
    shapes: () => getJSON('data/shapes.json')
  };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const km = (a, b) => { const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  const miles = k => { const m = k * 0.6214; return m < 10 ? m.toFixed(1) + ' miles' : Math.round(m).toLocaleString() + ' miles'; };
  const bearing = (a, b) => { const r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r), x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; };
  const ARROWS = ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'];
  const arrow = deg => ARROWS[Math.round(deg / 45) % 8];
  const DIRWORD = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + (Math.round(m / 60) === 1 ? ' hour ago' : ' hours ago'); };
  const F = c => Math.round(c * 9 / 5 + 32);
  const temp = c => `${F(c)}°F (${Math.round(c)}°C)`;
  const stop = e => e && e.stopPropagation();
  const on = (root, sel, fn) => root.querySelectorAll(sel).forEach((b, i) => b.onclick = e => { stop(e); fn(b, i, e); });
  const point = (scr, n) => { if (n > 0) scr.emit('point', n); };
  const note = text => `<p class="gNote">${text}</p>`;
  // Big score ring: value out of max, with a number and a label in the middle
  const ring = (val, max, { size = 200, color = 'var(--accent)', big = val, label = '', emoji = '', width = 14, rc = '' } = {}) => {
    const r = 50 - width / 2 / size * 100, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, max ? val / max : 0));
    return `<div class="gRingBox" style="--rs:${size}px"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="${r}" stroke-width="${width / size * 100}"/><circle class="val" cx="50" cy="50" r="${r}" stroke="${color}" stroke-width="${width / size * 100}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"/></svg><div class="gRingTxt">${emoji ? `<span class="e">${emoji}</span>` : ''}<b>${big}</b>${label ? `<small style="${rc ? 'color:' + rc : ''}">${label}</small>` : ''}</div></div>`;
  };
  // Small stat tiles: [[label, value, percent?, colour?], ...]
  const statTiles = list => `<div class="gTiles" style="--n:${list.length}">${list.map(([l, v, p, c]) => `<div class="gTile"><span>${l}</span><b>${v}</b>${p != null ? `<i style="--p:${Math.max(4, Math.min(100, p))}%;${c ? '--tc:' + c : ''}"></i>` : ''}</div>`).join('')}</div>`;
  // Bar chart: values with an optional colour function and which bar is "now"
  const bars = (vals, { max = Math.max(1, ...vals), color = () => '', now = -1, title = '', right = '', left = '', end = '' } = {}) =>
    `<div class="gChart"><div class="hd"><span>${title}</span><span>${right}</span></div><div class="gBars">${vals.map((v, i) => `<i class="${i === now ? 'now' : i > now && now >= 0 ? 'later' : ''}" style="height:${Math.max(3, v / max * 100)}%;${color(v) ? '--bc:' + color(v) : ''}"></i>`).join('')}</div>${left || end ? `<div class="gBarLbl"><span>${left}</span><span>${end}</span></div>` : ''}</div>`;
  // End of a game: a score ring, a cheer and a button
  const endScreen = (got, max, unit, cheer, btn = 'Play again') => `<div class="qEnd">${ring(got, max, { size: 118, big: got, label: `of ${max} ${unit}`, color: got >= max * .7 ? '#3ddc97' : got >= max * .4 ? '#ffd23f' : '#ff8a5b' })}<p>${cheer}</p><button class="qNext" type="button">${btn}</button></div>`;

  // ---------- Maps ----------
  const tiles = {
    photo: () => L.tileLayer(TILE + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 19, attribution: 'Imagery &copy; Esri, Maxar' }),
    streets: () => L.tileLayer(TILE + 'World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 19, maxZoom: 19, attribution: 'Map &copy; Esri' }),
    plain: () => L.tileLayer(TILE + 'Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 16, attribution: 'Map &copy; Esri' }),
    ocean: () => L.tileLayer(TILE + 'Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 13, maxZoom: 13, attribution: 'Map &copy; Esri' })
  };
  // Maps stay small on the phone; the ⤢ button makes one bigger (and back)
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.gExpand'); if (!b) return; e.stopPropagation(); const m = b.closest('.gMap'); m.classList.toggle('big'); b.textContent = m.classList.contains('big') ? '⤡' : '⤢'; }, true);
  function makeMap(box, opts) {
    const m = L.map(box, Object.assign({ zoomControl: false, attributionControl: true, worldCopyJump: true, minZoom: 1 }, opts || {}));
    m.attributionControl.setPrefix(false);
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(box);
    m.kill = () => { ro.disconnect(); m.remove(); };
    return m;
  }
  const WORLD = [[-50, -165], [72, 175]];
  const emojiIcon = (emo, size = 30) => L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2], html: `<div class="gPin" style="font-size:${Math.round(size * .8)}px">${emo}</div>` });

  // Point inside a country shape (shapes are GeoJSON MultiPolygons, [lon, lat])
  const inRing = (x, y, ring) => { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
  function countryAt(shapes, lat, lon) {
    const lons = lon < 0 ? [lon, lon + 360] : [lon]; // shapes that cross the date line are stored past 180
    for (const f of shapes.features) for (const poly of f.geometry.coordinates) for (const x of lons) if (inRing(x, lat, poly[0]) && !poly.slice(1).some(h => inRing(x, lat, h))) return f.properties.id;
    return null;
  }
  const ocean = (lat, lon) => lat > 66 ? 'the Arctic Ocean' : lat < -58 ? 'the Southern Ocean' : (lon > 20 && lon < 120 && lat < 25) ? 'the Indian Ocean' : (lon > -70 && lon <= 20) || (lon > -100 && lon <= -70 && lat > 10) ? 'the Atlantic Ocean' : 'the Pacific Ocean';

  // ---------- Live weather (Open-Meteo, free, no key) ----------
  const WX = [[0, '☀️', 'sunny', '🌙', 'clear'], [1, '🌤️', 'mostly sunny', '🌙', 'mostly clear'], [2, '⛅', 'partly cloudy'], [3, '☁️', 'cloudy'], [48, '🌫️', 'foggy'], [57, '🌦️', 'drizzly'], [67, '🌧️', 'rainy'], [77, '❄️', 'snowy'], [82, '🌧️', 'showery'], [86, '🌨️', 'snowy'], [99, '⛈️', 'stormy']];
  const wxLook = (code, day = 1) => { const w = WX.find(r => code <= r[0]) || WX[3]; return !day && w[3] ? { e: w[3], w: w[4] } : { e: w[1], w: w[2] }; };
  function weather(places) {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + places.map(p => p[0].toFixed(2)).join(',') + '&longitude=' + places.map(p => p[1].toFixed(2)).join(',') + '&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto';
    return getJSON(url, 10 * 60000).then(d => (Array.isArray(d) ? d : [d]).map(r => ({ c: r.current.temperature_2m, code: r.current.weather_code, day: r.current.is_day, wind: r.current.wind_speed_10m, time: r.current.time, tz: r.timezone_abbreviation })));
  }

  // ---------- Places to spot from space ----------
  const PLACES = [
    ['Eiffel Tower', 'Paris, France', '🇫🇷', 48.8584, 2.2945, 'It is 330 m tall, as tall as an 81-floor building.'],
    ['The Colosseum', 'Rome, Italy', '🇮🇹', 41.8902, 12.4922, 'It is almost 2,000 years old and held 50,000 people.'],
    ['Sydney Opera House', 'Sydney, Australia', '🇦🇺', -33.8568, 151.2153, 'Its roof looks like sails on a boat.'],
    ['The Great Pyramids', 'Giza, Egypt', '🇪🇬', 29.9792, 31.1342, 'They were built about 4,500 years ago.'],
    ['Taj Mahal', 'Agra, India', '🇮🇳', 27.1751, 78.0421, 'It is made of white marble that changes colour with the light.'],
    ['Statue of Liberty', 'New York, USA', '🇺🇸', 40.6892, -74.0445, 'It was a gift from France in 1886.'],
    ['Golden Gate Bridge', 'San Francisco, USA', '🇺🇸', 37.8199, -122.4783, 'Its colour is called International Orange.'],
    ['Space Needle', 'Seattle, USA', '🇺🇸', 47.6205, -122.3493, 'It was built for a World’s Fair in 1962.'],
    ['Christ the Redeemer', 'Rio de Janeiro, Brazil', '🇧🇷', -22.9519, -43.2105, 'The statue stands on a mountain 700 m high.'],
    ['Machu Picchu', 'Peru', '🇵🇪', -13.1631, -72.545, 'An old Inca city high up in the Andes mountains.'],
    ['Shibuya Crossing', 'Tokyo, Japan', '🇯🇵', 35.6595, 139.7005, 'Up to 3,000 people cross here at the same time.'],
    ['Big Ben', 'London, UK', '🇬🇧', 51.5007, -0.1246, 'Big Ben is really the name of the giant bell inside.'],
    ['Burj Khalifa', 'Dubai, UAE', '🇦🇪', 25.1972, 55.2744, 'The tallest building in the world: 828 m.'],
    ['Palm Jumeirah', 'Dubai, UAE', '🇦🇪', 25.1124, 55.139, 'An island shaped like a palm tree, made by people.'],
    ['Niagara Falls', 'Canada and USA', '🇨🇦', 43.0779, -79.0757, 'Enough water falls here each second to fill 1 swimming pool.'],
    ['Grand Canyon', 'Arizona, USA', '🇺🇸', 36.0617, -112.1077, 'A river carved it over millions of years.'],
    ['Red Square', 'Moscow, Russia', '🇷🇺', 55.7539, 37.6208, 'The colourful church here has 9 domes.'],
    ['Sagrada Família', 'Barcelona, Spain', '🇪🇸', 41.4036, 2.1744, 'People have been building it since 1882.'],
    ['Venice', 'Italy', '🇮🇹', 45.4341, 12.3388, 'A city with canals instead of streets.'],
    ['Uluru', 'Australia', '🇦🇺', -25.3444, 131.0369, 'A giant red rock in the middle of the desert.'],
    ['Mount Fuji', 'Japan', '🇯🇵', 35.3606, 138.7274, 'A volcano with snow on top, 3,776 m high.'],
    ['Victoria Falls', 'Zambia and Zimbabwe', '🇿🇲', -17.9243, 25.8572, 'Its local name means “the smoke that thunders”.'],
    ['Table Mountain', 'Cape Town, South Africa', '🇿🇦', -33.9628, 18.4098, 'A mountain with a top as flat as a table.'],
    ['Central Park', 'New York, USA', '🇺🇸', 40.7829, -73.9654, 'A huge park in the middle of a giant city.'],
    ['Marina Bay Sands', 'Singapore', '🇸🇬', 1.2834, 103.8607, 'It has a boat-shaped pool on the roof.'],
    ['Angkor Wat', 'Cambodia', '🇰🇭', 13.4125, 103.867, 'The biggest temple in the world, with a moat around it.'],
    ['Stonehenge', 'England, UK', '🇬🇧', 51.1789, -1.8262, 'A circle of giant stones put up 5,000 years ago.'],
    ['Mont-Saint-Michel', 'France', '🇫🇷', 48.6361, -1.5115, 'An island town that becomes land at low tide.'],
    ['Hagia Sophia', 'Istanbul, Türkiye', '🇹🇷', 41.0086, 28.9802, 'Istanbul sits in two parts of the world: Europe and Asia.'],
    ['Panama Canal', 'Panama', '🇵🇦', 8.997, -79.5916, 'Ships take a shortcut here between two oceans.'],
    ['CN Tower', 'Toronto, Canada', '🇨🇦', 43.6426, -79.3871, 'It has a glass floor you can stand on, 342 m up.'],
    ['Copacabana Beach', 'Rio de Janeiro, Brazil', '🇧🇷', -22.9711, -43.1822, 'Its sidewalk has a famous wavy pattern.'],
    ['Diamond Head', 'Hawaii, USA', '🇺🇸', 21.262, -157.806, 'A volcano crater next to the beach.'],
    ['Reykjavík', 'Iceland', '🇮🇸', 64.1417, -21.9266, 'In winter, the sun is up for only 4 hours a day here.'],
    ['Zócalo', 'Mexico City, Mexico', '🇲🇽', 19.4326, -99.1332, 'One of the biggest city squares in the world.'],
    ['Petra', 'Jordan', '🇯🇴', 30.3216, 35.4513, 'A city carved right into pink rock.']
  ];

  // ---------- Cities for the weather game ----------
  const CITIES = [
    ['Seattle', '🇺🇸', 47.61, -122.33], ['New York', '🇺🇸', 40.71, -74.01], ['Los Angeles', '🇺🇸', 34.05, -118.24], ['Miami', '🇺🇸', 25.76, -80.19], ['Chicago', '🇺🇸', 41.88, -87.63],
    ['Anchorage', '🇺🇸', 61.22, -149.9], ['Honolulu', '🇺🇸', 21.31, -157.86], ['Phoenix', '🇺🇸', 33.45, -112.07], ['Mexico City', '🇲🇽', 19.43, -99.13], ['Toronto', '🇨🇦', 43.65, -79.38],
    ['Rio de Janeiro', '🇧🇷', -22.91, -43.17], ['Buenos Aires', '🇦🇷', -34.6, -58.38], ['Lima', '🇵🇪', -12.05, -77.04], ['London', '🇬🇧', 51.51, -0.13], ['Paris', '🇫🇷', 48.86, 2.35],
    ['Madrid', '🇪🇸', 40.42, -3.7], ['Rome', '🇮🇹', 41.9, 12.5], ['Berlin', '🇩🇪', 52.52, 13.4], ['Moscow', '🇷🇺', 55.76, 37.62], ['Reykjavík', '🇮🇸', 64.15, -21.94],
    ['Cairo', '🇪🇬', 30.04, 31.24], ['Lagos', '🇳🇬', 6.52, 3.38], ['Nairobi', '🇰🇪', -1.29, 36.82], ['Cape Town', '🇿🇦', -33.92, 18.42], ['Dubai', '🇦🇪', 25.2, 55.27],
    ['Mumbai', '🇮🇳', 19.08, 72.88], ['Delhi', '🇮🇳', 28.61, 77.21], ['Beijing', '🇨🇳', 39.9, 116.41], ['Tokyo', '🇯🇵', 35.68, 139.69], ['Seoul', '🇰🇷', 37.57, 126.98],
    ['Bangkok', '🇹🇭', 13.76, 100.5], ['Singapore', '🇸🇬', 1.35, 103.82], ['Jakarta', '🇮🇩', -6.21, 106.85], ['Sydney', '🇦🇺', -33.87, 151.21], ['Auckland', '🇳🇿', -36.85, 174.76], ['Karachi', '🇵🇰', 24.86, 67.01]
  ];

  // ---------- Clue helpers for countries ----------
  const WA_AREA = 184827; // Washington state, km²
  function sizeClue(c) {
    const r = c.a / WA_AREA;
    if (r >= 1.5) return `It is huge: about ${Math.round(r)} times as big as Washington state.`;
    if (r >= 0.7) return 'It is about as big as Washington state.';
    if (r >= 0.1) return `It is smaller than Washington state, about ${Math.max(1, Math.round(r * 10))}/10 of its size.`;
    return 'It is a small country, much smaller than Washington state.';
  }
  const continent = c => c.sr && /America|Caribbean/.test(c.sr) ? c.sr.replace('Northern America', 'North America') : c.r === 'Americas' ? 'the Americas' : c.r === 'Oceania' ? 'Oceania (near Australia)' : c.r;
  const neighbourClue = c => !c.nb.length ? (c.land ? 'It has no neighbours.' : 'It is an island or has no land neighbours.') : c.nb.length === 1 ? `It touches only 1 country: ${c.nb[0]}.` : `It touches ${c.nb.length} countries, like ${shuffle(c.nb).slice(0, 2).join(' and ')}.`;

  // ======================================================================
  // 1. Spot the Place: look around a satellite photo, then guess on a world map
  // ======================================================================
  const spot = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🌍 Where in the world?</span><small></small></div><div class="gMap tall"><div class="mapEl"></div><button class="gExpand" type="button" aria-label="Bigger map">⤢</button><div class="gTip"></div></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody'), tip = el.querySelector('.gTip');
      const map = makeMap(el.querySelector('.mapEl'), { worldCopyJump: false });
      const photo = tiles.photo(), streets = tiles.streets(), layer = L.layerGroup().addTo(map);
      let g = null, guess = null;
      const ROUNDS = () => (findSec(x.id) || x).rounds || 5;
      const newGame = () => { g = { list: shuffle(PLACES).slice(0, ROUNDS()), i: 0, stars: 0 }; look(); };
      const look = () => {
        const p = g.list[g.i]; guess = null; layer.clearLayers();
        map.removeLayer(streets); photo.addTo(map); map.off('click');
        map.setMinZoom(13); map.setMaxBounds([[p[3] - .12, p[4] - .16], [p[3] + .12, p[4] + .16]]); map.setView([p[3], p[4]], 16);
        head.textContent = `Place ${g.i + 1} of ${g.list.length} · ${g.stars} ⭐`;
        tip.textContent = 'Move and zoom the photo. Look for clues!'; tip.hidden = false;
        body.innerHTML = `<p class="gAsk">This is a real photo from space. Where is it?</p><button class="qNext" type="button">I'm ready to guess 🗺️</button>`;
        on(body, '.qNext', () => guessMap(p));
      };
      const guessMap = p => {
        map.removeLayer(photo); streets.addTo(map); map.setMaxBounds(null); map.setMinZoom(1); map.fitBounds(WORLD);
        tip.textContent = 'Tap the map where you think it is.';
        body.innerHTML = `<p class="gAsk">Tap your guess, then press Lock it in. You can zoom in to be exact.</p><button class="qNext" type="button" disabled>Lock it in 🔒</button>`;
        const btn = body.querySelector('.qNext');
        map.on('click', e => { guess = [e.latlng.lat, e.latlng.lng]; layer.clearLayers(); L.marker(guess, { icon: emojiIcon('📍', 34) }).addTo(layer); btn.disabled = false; });
        on(body, '.qNext', () => { if (guess) reveal(p); });
      };
      const reveal = p => {
        map.off('click'); tip.hidden = true;
        const d = km(guess, [p[3], p[4]]), stars = d < 50 ? 5 : d < 300 ? 4 : d < 1000 ? 3 : d < 2500 ? 2 : d < 5000 ? 1 : 0;
        g.stars += stars; point(scr, stars); markDid('quiz');
        L.marker([p[3], p[4]], { icon: emojiIcon('⭐', 34) }).addTo(layer);
        L.polyline([guess, [p[3], p[4]]], { color: '#ffd23f', weight: 3, dashArray: '6 6' }).addTo(layer);
        map.fitBounds(L.latLngBounds([guess, [p[3], p[4]]]).pad(.4), { maxZoom: 8 });
        head.textContent = `Place ${g.i + 1} of ${g.list.length} · ${g.stars} ⭐`;
        const last = g.i + 1 >= g.list.length;
        body.innerHTML = `<div class="gResult"><div class="stars">${'⭐'.repeat(stars) || '💨'}</div><b>${p[2]} ${esc(p[0])}</b><span>${esc(p[1])}</span><p>You were ${miles(d)} away. ${d < 50 ? 'Amazing!' : d < 1000 ? 'Close!' : 'Good try!'}</p><p class="fact">💡 ${esc(p[5])}</p></div><button class="qNext" type="button">${last ? 'See my stars' : 'Next place ➡️'}</button>`;
        on(body, '.qNext', () => { g.i++; last ? end() : look(); });
      };
      const end = () => {
        layer.clearLayers(); map.fitBounds(WORLD); head.textContent = '';
        const max = g.list.length * 5;
        body.innerHTML = endScreen(g.stars, max, 'stars ⭐', g.stars >= max * .7 ? 'World explorer! 🌍' : g.stars >= max * .4 ? 'Nice travelling!' : 'The world is big. Try again?');
        on(body, '.qNext', newGame);
      };
      newGame();
      return { update() {}, destroy() { map.kill(); } };
    }
  };

  // ======================================================================
  // 2. Country Clues: clues appear one by one, guess early for more points
  // ======================================================================
  const clues = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🕵️ Which country?</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let all = null, g = null, dead = false;
      const newGame = () => { const pool = shuffle(all.filter(c => c.shape && c.cap && c.a > 20000)); g = { list: pool.slice(0, 5), i: 0, pts: 0 }; round(); };
      const round = () => {
        const c = g.list[g.i];
        const same = shuffle(all.filter(o => o.shape && o.id !== c.id && o.r === c.r && o.a > 20000)).slice(0, 2);
        const other = shuffle(all.filter(o => o.shape && o.id !== c.id && !same.includes(o) && o.a > 20000)).slice(0, 3 - same.length);
        const r = { c, opts: shuffle([c, ...same, ...other]), shown: 1, done: false, wrong: new Set() };
        r.list = [
          ['🌎', `It is in ${continent(c)}.`],
          ['🌡️', 'Checking the live weather there…'],
          ['📏', sizeClue(c)],
          ['🗣️', c.lang.length ? `People there speak ${c.lang.join(' and ')}.` : 'Many languages are spoken there.'],
          ['🤝', neighbourClue(c)],
          ['🏳️', `Its flag: ${flagImg(c, 56)}`],
          ['🏛️', `Its capital city is ${esc(c.cap)}.`]
        ];
        weather([c.ll]).then(([w]) => { const k = wxLook(w.code, w.day); r.list[1][1] = `Right now it is ${temp(w.c)} and ${k.w} ${k.e} there.`; if (!dead && g.list[g.i] === c) draw(r); })
          .catch(() => { r.list[1][1] = c.land ? 'It has no coast: no beach!' : 'It has a coast by the sea.'; if (!dead && g.list[g.i] === c) draw(r); });
        draw(r);
      };
      const draw = r => {
        const worth = Math.max(1, r.list.length - r.shown);
        head.textContent = `Country ${g.i + 1} of ${g.list.length} · ${g.pts} points`;
        body.innerHTML = `<ol class="clueList">${r.list.slice(0, r.shown).map(([e, t]) => `<li><span class="e">${e}</span><span>${t}</span></li>`).join('')}</ol>
          ${r.done ? '' : `<p class="gAsk">Guess now for <b>${worth} point${worth > 1 ? 's' : ''}</b>, or get another clue.</p>`}
          <div class="opts small">${r.opts.map(o => `<button type="button" data-id="${o.id}" class="${r.done && o.id === r.c.id ? 'right' : r.wrong.has(o.id) ? 'wrong' : ''}" ${r.wrong.has(o.id) || r.done ? 'disabled' : ''}>${esc(o.n)}</button>`).join('')}</div>
          ${r.done ? `<div class="gResult"><b>${r.c.f} ${esc(r.c.n)}</b><span>${r.got ? `+${r.got} points!` : 'Now you know!'}</span></div><button class="qNext" type="button">${g.i + 1 < g.list.length ? 'Next country ➡️' : 'See my points'}</button>`
            : r.shown < r.list.length ? '<button class="qNext soft" type="button">Show me another clue 🔍</button>' : ''}`;
        on(body, '.opts button', b => {
          if (r.done) return;
          if (b.dataset.id === r.c.id) { r.done = true; r.got = worth; g.pts += worth; point(scr, worth); r.shown = r.list.length; markDid('quiz'); }
          else { r.wrong.add(b.dataset.id); if (r.shown < r.list.length) r.shown++; if (r.wrong.size >= 3) { r.done = true; r.got = 0; r.shown = r.list.length; } }
          draw(r);
        });
        on(body, '.qNext', () => { if (!r.done) { r.shown++; return draw(r); } g.i++; g.i < g.list.length ? round() : end(); });
      };
      const end = () => {
        head.textContent = '';
        body.innerHTML = endScreen(g.pts, g.list.length * 6, 'points', g.pts >= 20 ? 'Super detective! 🕵️' : g.pts >= 10 ? 'Good sleuthing!' : 'Tricky ones. Try again?');
        on(body, '.qNext', newGame);
      };
      body.innerHTML = '<p class="gAsk">Loading countries…</p>';
      World.countries().then(c => { all = c; if (!dead) newGame(); }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t load the countries. Check the internet and try again.</p>'; });
      return { update() {}, destroy() { dead = true; } };
    }
  };

  // ======================================================================
  // 3. Tap the Map: find the country before time runs out
  // ======================================================================
  const REGIONS = [['World', null], ['Americas', 'Americas'], ['Europe', 'Europe'], ['Africa', 'Africa'], ['Asia', 'Asia'], ['Oceania', 'Oceania']];
  const tapmap = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>📍 Tap the Map</span><small></small></div><div class="gAskBig"></div><div class="gMap tall"><div class="mapEl"></div><button class="gExpand" type="button" aria-label="Bigger map">⤢</button><div class="tBar2"><i></i></div></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), ask = el.querySelector('.gAskBig'), body = el.querySelector('.gBody'), bar = el.querySelector('.tBar2 i');
      const map = makeMap(el.querySelector('.mapEl'), { worldCopyJump: false, maxZoom: 7 });
      tiles.plain().addTo(map); map.fitBounds(WORLD);
      let all = null, byId = {}, geo = null, g = null, tick = null, dead = false, region = null;
      const SECS = 15;
      const style = id => {
        if (!g || !g.mark) return { color: '#cfd6e6', weight: .8, fillColor: '#6f7fa6', fillOpacity: .35 };
        const m = g.mark[id];
        return m === 'right' ? { color: '#1f9e68', weight: 2, fillColor: '#3ddc97', fillOpacity: .85 } : m === 'wrong' ? { color: '#e0452b', weight: 2, fillColor: '#ff8a75', fillOpacity: .85 } : { color: '#cfd6e6', weight: .8, fillColor: '#6f7fa6', fillOpacity: .35 };
      };
      const restyle = () => geo && geo.setStyle(f => style(f.properties.id));
      const menu = () => {
        clearInterval(tick); g = null; restyle(); ask.innerHTML = ''; head.textContent = ''; bar.style.transform = 'scaleX(0)';
        body.innerHTML = `<p class="gAsk">Pick a part of the world, then find 10 countries. Answer fast to get bonus points!</p><div class="chipRow">${REGIONS.map(([l, r]) => `<button type="button" data-r="${r || ''}" class="${(r || '') === (region || '') ? 'on' : ''}">${l}</button>`).join('')}</div><button class="qNext" type="button">Start ▶️</button>`;
        on(body, '.chipRow button', b => { region = b.dataset.r || null; menu(); });
        on(body, '.qNext', start);
      };
      const start = () => {
        const pool = all.filter(c => c.shape && (!region || c.r === region) && c.a > (region ? 20000 : 300000));
        g = { list: shuffle(pool).slice(0, 10), i: 0, pts: 0, streak: 0, mark: {} };
        if (region && pool.length) map.fitBounds(L.latLngBounds(pool.map(c => c.ll)).pad(.15));
        else map.fitBounds(WORLD);
        round();
      };
      const round = () => {
        const c = g.list[g.i]; g.mark = {}; g.answered = false; restyle();
        head.textContent = `${g.i + 1} of ${g.list.length} · ${g.pts} points${g.streak >= 2 ? ` · 🔥 ${g.streak} in a row` : ''}`;
        ask.innerHTML = `Find <b>${esc(c.n)}</b> <span class="flag">${c.f}</span>`;
        body.innerHTML = '<p class="gAsk">Tap the country on the map.</p>';
        let left = SECS * 10; bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)';
        clearInterval(tick); tick = setInterval(() => { left--; bar.style.transition = ''; bar.style.transform = `scaleX(${left / (SECS * 10)})`; if (left <= 0) answer(null); }, 100);
      };
      const answer = id => {
        if (!g || g.answered) return; g.answered = true; clearInterval(tick);
        const c = g.list[g.i], ok = id === c.id, fast = ok && parseFloat(bar.style.transform.slice(7)) > .5;
        g.mark[c.id] = 'right'; if (id && !ok) g.mark[id] = 'wrong'; restyle();
        let got = 0;
        if (ok) { g.streak++; got = 1 + (fast ? 1 : 0) + (g.streak % 3 === 0 ? 1 : 0); g.pts += got; point(scr, got); markDid('quiz'); } else g.streak = 0;
        const tapped = id && byId[id];
        body.innerHTML = `<div class="gResult"><b>${ok ? `Yes! +${got} ${got > 1 ? 'points' : 'point'}${fast ? ' ⚡' : ''}${g.streak && g.streak % 3 === 0 ? ' 🔥' : ''}` : id ? `That's ${tapped ? tapped.f + ' ' + esc(tapped.n) : 'not it'}.` : '⏰ Time’s up!'}</b><span>${ok ? '' : `${c.f} ${esc(c.n)} is the green one.`}</span></div><button class="qNext" type="button">${g.i + 1 < g.list.length ? 'Next ➡️' : 'See my points'}</button>`;
        on(body, '.qNext', () => { g.i++; g.i < g.list.length ? round() : end(); });
      };
      const end = () => {
        const pts = g.pts; clearInterval(tick); g.mark = {}; restyle(); ask.innerHTML = ''; head.textContent = '';
        body.innerHTML = endScreen(pts, g.list.length * 2, 'points', pts >= 16 ? 'Map master! 🗺️' : pts >= 8 ? 'Great finding!' : 'Keep exploring!');
        on(body, '.qNext', menu);
      };
      body.innerHTML = '<p class="gAsk">Loading the world map…</p>';
      Promise.all([World.countries(), World.shapes()]).then(([c, s]) => {
        if (dead) return; all = c; c.forEach(k => byId[k.id] = k);
        geo = L.geoJSON(s, { style: f => style(f.properties.id), onEachFeature: (f, l) => l.on('click', e => { L.DomEvent.stopPropagation(e); if (g && !g.answered) answer(f.properties.id); }) }).addTo(map);
        menu();
      }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t load the map. Check the internet and try again.</p>'; });
      return { update() {}, destroy() { dead = true; clearInterval(tick); map.kill(); } };
    }
  };

  // ======================================================================
  // 4. Mystery Place of the Day: one country a day, 6 tries, warmer or colder
  // ======================================================================
  const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayNum = () => Math.floor((new Date(dayKey() + 'T00:00:00Z') - Date.UTC(2026, 0, 1)) / 864e5) + 1;
  const seeded = n => { let s = n * 2654435761 % 4294967296; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; };
  const heat = k => k < 300 ? ['🟩', '🔥 Super hot!'] : k < 1500 ? ['🟨', '☀️ Warm'] : k < 4000 ? ['🟧', '🌤️ Getting warmer'] : ['🟦', '❄️ Cold'];
  const daily = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🧩 Mystery Place</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let all = null, g = null, dead = false;
      const TRIES = 6, KEY = 'mystery-' + dayKey();
      const start = practice => {
        const pool = all.filter(c => c.shape && c.a > 30000 && c.cap).sort((a, b) => a.id < b.id ? -1 : 1);
        const target = practice ? pick(pool) : pool[Math.floor(seeded(dayNum())() * pool.length)];
        let saved = null; if (!practice) try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
        g = { c: target, guesses: saved && saved.id === target.id ? saved.g : [], practice, wx: null };
        weather([target.ll]).then(([w]) => { const k = wxLook(w.code, w.day); g.wx = `Right now it is ${temp(w.c)} and ${k.w} ${k.e} there.`; if (!dead) draw(); }).catch(() => {});
        draw();
      };
      const won = () => g.guesses.includes(g.c.id);
      const over = () => won() || g.guesses.length >= TRIES;
      const draw = () => {
        const c = g.c, n = g.guesses.length;
        head.textContent = g.practice ? 'Practice round' : `Puzzle #${dayNum()} · ${dayKey()}`;
        const unlocked = [[1, '🌎', `It is in ${continent(c)}.`], [2, '🌡️', g.wx || 'Checking the live weather there…'], [3, '🔤', `Its name starts with “${esc(c.n[0])}”.`], [4, '🏳️', `Its flag: ${flagImg(c, 56)}`]].filter(([k]) => n >= k || over());
        const rows = g.guesses.map(id => {
          const o = all.find(z => z.id === id); if (!o) return '';
          if (id === c.id) return `<div class="gRow hit"><span>${o.f} ${esc(o.n)}</span><b>🎉 That's it!</b></div>`;
          const d = km(o.ll, c.ll), [, word] = heat(d);
          return `<div class="gRow"><span>${o.f} ${esc(o.n)}</span><span class="dist">${miles(d)} ${arrow(bearing(o.ll, c.ll))}</span><b>${word}</b></div>`;
        }).join('');
        const left = TRIES - n;
        body.innerHTML = `<p class="gAsk">${over() ? '' : `Guess today's mystery country. You have <b>${left} ${left === 1 ? 'try' : 'tries'}</b> left. Each guess tells you how far, which way, and unlocks a clue.`}</p>
          <div class="gRows">${rows}</div>
          ${unlocked.length ? `<ol class="clueList">${unlocked.map(([, e, t]) => `<li><span class="e">${e}</span><span>${t}</span></li>`).join('')}</ol>` : ''}
          ${over() ? `<div class="gResult"><b>${won() ? `You got it in ${n}! 🎉` : 'Out of tries!'}</b><span>The mystery country was ${c.f} ${esc(c.n)}. Capital: ${esc(c.cap)}.</span></div>
             <button class="qNext" type="button" data-a="share">Share my result 📋</button><button class="qNext soft" type="button" data-a="practice">Play a practice round</button>${g.practice ? '' : '<p class="gNote">A new mystery country comes tomorrow.</p>'}`
          : `<form class="gGuess" autocomplete="off"><input list="cty-${x.id}" placeholder="Type a country…" aria-label="Your guess" enterkeyhint="go"><button class="primary" type="submit">Guess</button></form><datalist id="cty-${x.id}">${all.filter(z => z.shape).map(z => `<option value="${esc(z.n)}">`).join('')}</datalist>`}`;
        const form = body.querySelector('form');
        if (form) {
          const inp = form.querySelector('input'); inp.onclick = stop; inp.onkeydown = stop;
          form.onsubmit = e => {
            e.preventDefault(); stop(e);
            const v = inp.value.trim().toLowerCase(), o = all.find(z => z.n.toLowerCase() === v) || all.find(z => z.shape && z.n.toLowerCase().startsWith(v) && v.length > 2);
            if (!o) return toast('Pick a country from the list.');
            if (g.guesses.includes(o.id)) return toast('You guessed that one already.');
            g.guesses.push(o.id); markDid('quiz');
            if (o.id === c.id) point(scr, TRIES + 1 - g.guesses.length);
            if (!g.practice) try { localStorage.setItem(KEY, JSON.stringify({ id: c.id, g: g.guesses })); } catch {}
            draw(); const ni = body.querySelector('input'); if (ni && !coarse) ni.focus();
          };
        }
        on(body, '[data-a=practice]', () => start(true));
        on(body, '[data-a=share]', async () => {
          const sq = g.guesses.map(id => id === c.id ? '🟩' : heat(km(all.find(z => z.id === id).ll, c.ll))[0]).join('');
          const text = `Mystery Place ${g.practice ? '(practice)' : '#' + dayNum()} 🌍 ${won() ? n : 'X'}/${TRIES}\n${sq}`;
          try { await navigator.clipboard.writeText(text); toast('Copied! Paste it to your friends.'); } catch { toast(text); }
        });
      };
      body.innerHTML = '<p class="gAsk">Loading today’s puzzle…</p>';
      World.countries().then(c => { all = c; if (!dead) start(false); }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t load today’s puzzle. Check the internet and try again.</p>'; });
      return { update() {}, destroy() { dead = true; } };
    }
  };

  // ======================================================================
  // 5. Hotter or Colder: which city is warmer right now? (live weather)
  // ======================================================================
  const hotcold = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🌡️ Hotter or Colder?</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let W = null, g = null, dead = false, best = +(localStorage.getItem('hotcold-best') || 0);
      const grad = c => c >= 27 ? '#ff9f1c,#ff3d6e' : c >= 16 ? '#ffd23f,#ff8a3d' : c >= 6 ? '#3ddc97,#20a4f3' : '#7fd3ff,#4361ee';
      const card = (i, show) => { const [n, f] = CITIES[i], w = W[i], k = wxLook(w.code, w.day); return `<div class="hcBig${show ? '' : ' hide'}" style="${show ? `background:linear-gradient(150deg,${grad(w.c)})` : ''}"><span class="fl">${f}</span><span class="w">${show ? `${k.e} ${k.w} right now` : 'Hotter or colder?'}</span><span class="t">${show ? `${F(w.c)}°` : '??°'}</span><span class="n">${esc(n)}</span>${show ? `<span class="c">${Math.round(w.c)}°C</span>` : ''}</div>`; };
      const newGame = () => { const order = shuffle(CITIES.map((_, i) => i)); g = { order, a: order[0], k: 1, streak: 0 }; draw(); };
      const draw = (res) => {
        const b = g.order[g.k % g.order.length];
        head.textContent = 'Live weather';
        body.innerHTML = `<div class="hcStreak">${ring(g.streak, Math.max(best, 5), { size: 46, width: 6, color: '#ff8a3d' })}<div><span class="lbl2">Streak</span><b>🔥 ${g.streak} in a row · Best ${best}</b></div></div>
          <div class="hcStack">${card(g.a, true)}<span class="vs2">VS</span>${card(b, !!res)}</div>
          ${res ? '' : `<p class="gAsk">Is it hotter or colder in <b>${esc(CITIES[b][0])}</b> than in ${esc(CITIES[g.a][0])}?</p>`}
          ${res ? `<div class="gResult"><b>${res.ok ? 'Right! 🎉' : 'Not this time!'}</b><span>${esc(CITIES[b][0])} is ${res.same ? 'the same' : Math.abs(F(W[b].c) - F(W[g.a].c)) + '°F ' + (W[b].c > W[g.a].c ? 'hotter' : 'colder')}${res.same ? ' temperature' : ''}.</span></div><button class="qNext" type="button">${res.ok ? 'Keep going ➡️' : 'Play again'}</button>`
            : `<div class="opts hcBtns"><button type="button" data-v="1" class="hot">🔥 Hotter</button><button type="button" data-v="-1" class="cold">❄️ Colder</button></div>`}
          ${note(`Live weather from Open-Meteo, checked ${ago(g.at || Date.now())}.`)}`;
        on(body, '.opts button', btn => {
          const d = W[b].c - W[g.a].c, same = Math.round(d) === 0, ok = same || Math.sign(d) === +btn.dataset.v;
          if (ok) { g.streak++; point(scr, 1); markDid('quiz'); if (g.streak > best) { best = g.streak; try { localStorage.setItem('hotcold-best', best); } catch {} } }
          draw({ ok, same });
        });
        on(body, '.qNext', () => { if (res && res.ok) { g.a = b; g.k++; draw(); } else newGame(); });
      };
      body.innerHTML = '<p class="gAsk">Checking the weather around the world…</p>';
      weather(CITIES.map(c => [c[2], c[3]])).then(w => { W = w; if (dead) return; newGame(); g.at = Date.now(); draw(); })
        .catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t get the live weather. Check the internet and try again.</p>'; });
      return { update() {}, destroy() { dead = true; } };
    }
  };

  // ======================================================================
  // 6. Quake Watch: today's real earthquakes, explained, with a mini quiz
  // ======================================================================
  const FEEL = [[3, '🙂', 'Too small to feel. Only machines notice it.'], [4, '🚚', 'Feels like a big truck driving past.'], [5, '🍽️', 'Windows and dishes rattle. Things might fall off shelves.'], [6, '🧱', 'Strong! Walls can crack.'], [7, '🏚️', 'Very strong! Buildings can be damaged.'], [99, '🚨', 'Huge! It can knock down buildings and cause big waves called tsunamis.']];
  const feel = m => FEEL.find(r => m < r[0]);
  const qColor = m => m >= 6 ? '#ff3d6e' : m >= 5 ? '#ff8a3d' : m >= 4 ? '#ffd23f' : '#3ddc97';
  const qWhere = p => { p = p || 'Somewhere'; const w = p.includes(',') ? p.split(',').pop().trim() : p.replace(/^.*? of /, ''); return { CA: 'California', NV: 'Nevada', MX: 'Mexico' }[w] || w; };
  const quakes = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🌋 Quake Watch</span><small></small></div><div class="gMap"><div class="mapEl"></div><button class="gExpand" type="button" aria-label="Bigger map">⤢</button><div class="liveChip" hidden></div></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody'), chip = el.querySelector('.liveChip');
      const map = makeMap(el.querySelector('.mapEl'), { worldCopyJump: false, maxZoom: 10 });
      tiles.ocean().addTo(map); map.fitBounds(WORLD);
      const layer = L.layerGroup().addTo(map);
      let Q = [], dead = false, iv = null, quiz = null;
      const URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
      const load = () => getJSON(URL, 4 * 60000).then(d => {
        if (dead) return;
        Q = d.features.filter(f => f.properties.mag != null).map(f => ({ m: f.properties.mag, place: f.properties.place || 'Somewhere on Earth', t: f.properties.time, ll: [f.geometry.coordinates[1], f.geometry.coordinates[0]], depth: f.geometry.coordinates[2] })).sort((a, b) => b.m - a.m);
        chip.hidden = false; chip.className = 'liveChip'; chip.innerHTML = `<i></i>${Q.length} quakes in the last day · live`;
        layer.clearLayers();
        for (const q of Q.slice().reverse()) L.circleMarker(q.ll, { radius: 3 + q.m * 2, color: '#fff', weight: 1, opacity: .6, fillColor: qColor(q.m), fillOpacity: .9, className: 'qDot' }).addTo(layer).on('click', e => { L.DomEvent.stopPropagation(e); show(q); });
        if (!quiz) summary();
      }).catch(() => { chip.hidden = false; chip.className = 'liveChip stale'; chip.innerHTML = '<i></i>Couldn’t load earthquakes'; body.innerHTML = '<p class="gAsk">Couldn’t reach the earthquake service. Try again soon.</p>'; });
      const explain = q => { const [, e, t] = feel(q.m); return `<div class="gResult left"><b>${e} Size ${q.m.toFixed(1)} · ${esc(q.place)}</b><span>${ago(q.t)} · ${Math.round(q.depth * .6214)} miles under the ground</span><p>${t}</p></div>`; };
      const summary = () => {
        quiz = null;
        if (!Q.length) { body.innerHTML = '<p class="gAsk">No big earthquakes in the last day. The Earth is calm!</p>'; return; }
        const big = Q[0], strong = Q.filter(q => q.m >= 4).length;
        head.textContent = `Biggest: size ${big.m.toFixed(1)}`;
        const newest = Q.reduce((a, q) => q.t > a.t ? q : a, Q[0]);
        body.innerHTML = statTiles([['Biggest', `<em style="color:${qColor(big.m)}">${big.m.toFixed(1)}</em>`, big.m * 12, qColor(big.m)], ['Felt it', strong, Q.length ? strong / Q.length * 100 : 0], ['Newest', ago(newest.t).replace(' ago', '').replace(' min', 'm').replace(/ hours?/, 'h')]])
          + `<p class="gAsk">Each dot is a real earthquake from the last 24 hours. Bigger dot = bigger shake. Tap one to learn about it.</p>`
          + `<div class="gList">${Q.slice(0, 5).map((q, i) => `<button type="button" class="gItem" data-i="${i}"><span class="gBadge" style="background:${qColor(q.m)};${q.m >= 6 ? 'color:#fff' : ''}">${q.m.toFixed(1)}</span><span><b>${esc(qWhere(q.place))}</b><small>${feel(q.m)[1]} ${esc(feel(q.m)[2].split('.')[0])} · ${ago(q.t)}</small></span></button>`).join('')}</div>`
          + `<button class="qNext" type="button">Quiz me! 🧠</button>${note('Live data from the U.S. Geological Survey (USGS).')}`;
        on(body, '.gItem', b => show(Q[+b.dataset.i]));
        on(body, '.qNext', startQuiz);
      };
      const show = q => { quiz = null; map.setView(q.ll, Math.max(map.getZoom(), 4)); body.innerHTML = explain(q) + '<button class="qNext soft" type="button">Back to all quakes</button>'; on(body, '.qNext', () => { map.fitBounds(WORLD); summary(); }); };
      const startQuiz = () => {
        const big = Q[0], places = [...new Set(Q.map(q => qWhere(q.place)))], right = qWhere(big.place);
        const strong = Q.filter(q => q.m >= 4).length, nums = shuffle([...new Set([strong, strong + 3, Math.max(0, strong - 2), strong + 7])]).slice(0, 4);
        if (!nums.includes(strong)) nums[0] = strong;
        quiz = { i: 0, pts: 0, qs: [
          { ask: 'Where was the biggest earthquake today?', right, opts: shuffle([right, ...shuffle(places.filter(p => p !== right)).slice(0, 3)]) },
          { ask: 'How many quakes today were size 4 or bigger?', right: String(strong), opts: nums.sort((a, b) => a - b).map(String) },
          { ask: `A size ${big.m.toFixed(1)} quake. What would it feel like?`, right: feel(big.m)[2], opts: shuffle([...new Set([feel(big.m)[2], ...shuffle(FEEL.map(f => f[2])).slice(0, 3)])]).slice(0, 4) }
        ] };
        if (!quiz.qs[2].opts.includes(quiz.qs[2].right)) quiz.qs[2].opts[0] = quiz.qs[2].right;
        ask();
      };
      const ask = () => {
        const q = quiz.qs[quiz.i];
        head.textContent = `Question ${quiz.i + 1} of ${quiz.qs.length}`;
        body.innerHTML = `<p class="gAsk"><b>${esc(q.ask)}</b></p><div class="opts small stack">${q.opts.map(o => `<button type="button">${esc(o)}</button>`).join('')}</div>`;
        on(body, '.opts button', b => {
          if (body.querySelector('.right')) return;
          const ok = b.textContent === q.right; b.classList.add(ok ? 'right' : 'wrong');
          body.querySelectorAll('.opts button').forEach(o => { if (o.textContent === q.right) o.classList.add('right'); });
          if (ok) { quiz.pts++; point(scr, 1); markDid('quiz'); }
          if (quiz.i === 0) map.setView(Q[0].ll, 4);
          const nx = document.createElement('button'); nx.className = 'qNext'; nx.type = 'button'; nx.textContent = quiz.i + 1 < quiz.qs.length ? 'Next question ➡️' : 'See my score';
          nx.onclick = e => { stop(e); quiz.i++; quiz.i < quiz.qs.length ? ask() : (body.innerHTML = endScreen(quiz.pts, quiz.qs.length, 'right', quiz.pts === quiz.qs.length ? 'Earth scientist! 🌋' : 'Nice try!', 'Back to the map'), on(body, '.qNext', () => { map.fitBounds(WORLD); summary(); })); };
          body.append(nx);
        });
      };
      body.innerHTML = '<p class="gAsk">Loading today’s earthquakes…</p>';
      load(); iv = setInterval(load, 5 * 60000);
      return { update() {}, destroy() { dead = true; clearInterval(iv); map.kill(); } };
    }
  };

  // ======================================================================
  // 7. Space Station Tracker: where is it now, and where will it fly next?
  // ======================================================================
  const ISS = 'https://api.wheretheiss.at/v1/satellites/25544';
  // Break a path into pieces where it crosses the date line, so it doesn't draw a line across the whole map
  const splitAtDateline = pts => { const out = [[]]; for (const p of pts) { const seg = out[out.length - 1], last = seg[seg.length - 1]; if (last && Math.abs(last[1] - p[1]) > 180) out.push([]); out[out.length - 1].push(p); } return out; };
  const iss = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🛰️ Space Station</span><small></small></div><div class="gMap"><div class="mapEl"></div><button class="gExpand" type="button" aria-label="Bigger map">⤢</button><div class="liveChip" hidden></div></div><div class="gTiles iss" style="--n:3;margin-top:12px"><div class="gTile"><span>Speed mph</span><b class="v1">…</b></div><div class="gTile"><span>Miles up</span><b class="v2">…</b></div><div class="gTile"><span>Over</span><b class="v3" style="font-size:15px">…</b></div></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody'), chip = el.querySelector('.liveChip');
      const map = makeMap(el.querySelector('.mapEl'), { worldCopyJump: false, maxZoom: 8 });
      tiles.photo().addTo(map); map.setView([20, 0], 1);
      const trail = L.polyline([], { color: '#ffd23f', weight: 2 }).addTo(map), ahead = L.layerGroup().addTo(map);
      const dot = L.marker([0, 0], { icon: emojiIcon('🛰️', 34) });
      let shapes = null, names = {}, dead = false, iv = null, now = null, follow = true, pts = 0, game = null;
      World.shapes().then(s => shapes = s).catch(() => {});
      World.countries().then(c => c.forEach(k => names[k.id] = k)).catch(() => {});
      const over = (lat, lon) => { const id = shapes && countryAt(shapes, lat, lon); return id && names[id] ? { id, label: names[id].f + ' ' + names[id].n } : { id: null, label: '🌊 ' + ocean(lat, lon).replace('the ', '') }; };
      const tickNow = () => fetch(ISS).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
        if (dead) return; now = d;
        const ll = [d.latitude, d.longitude], pts2 = trail.getLatLngs();
        if (pts2.length && Math.abs(pts2[pts2.length - 1].lng - ll[1]) > 180) trail.setLatLngs([]);
        trail.addLatLng(ll); if (trail.getLatLngs().length > 200) trail.setLatLngs(trail.getLatLngs().slice(-200));
        dot.setLatLng(ll); if (!map.hasLayer(dot)) dot.addTo(map);
        if (follow) map.setView(ll, Math.max(map.getZoom(), 2), { animate: true });
        el.querySelector('.v1').textContent = Math.round(d.velocity * .6214).toLocaleString();
        el.querySelector('.v2').textContent = Math.round(d.altitude * .6214);
        el.querySelector('.v3').textContent = over(ll[0], ll[1]).label;
        chip.hidden = false; chip.className = 'liveChip'; chip.innerHTML = `<i></i>Live · ${d.visibility === 'daylight' ? '☀️ in sunlight' : '🌙 in Earth’s shadow'}`;
        if (game && game.at && Date.now() >= game.at) arrive();
      }).catch(() => { chip.hidden = false; chip.className = 'liveChip stale'; chip.innerHTML = '<i></i>Can’t reach the space station right now'; });
      map.on('dragstart', () => { follow = false; });
      const intro = () => {
        game = null; ahead.clearLayers(); head.textContent = pts ? `${pts} points` : '';
        body.innerHTML = `<p class="gAsk">The space station is real, with astronauts living on it right now. It goes around the whole Earth in about 90 minutes!</p><button class="qNext" type="button">Guess where it flies next 🎯</button><button class="qNext soft" type="button" data-a="find">Find it on the map</button>${note('Live position from wheretheiss.at.')}`;
        on(body, '.qNext:not(.soft)', guess);
        on(body, '[data-a=find]', () => { follow = true; if (now) map.setView([now.latitude, now.longitude], 3); });
      };
      const guess = async () => {
        if (!shapes || !now) return toast('Still finding the space station. Try again in a few seconds.');
        body.innerHTML = '<p class="gAsk">Working out its path…</p>';
        const t0 = Math.floor(Date.now() / 1000), stamps = Array.from({ length: 10 }, (_, i) => t0 + (i + 1) * 180);
        let path;
        try { path = await getJSON(`${ISS}/positions?timestamps=${stamps.join(',')}&units=kilometers`); } catch { body.innerHTML = '<p class="gAsk">Couldn’t work out the path. Try again soon.</p><button class="qNext" type="button">Back</button>'; return on(body, '.qNext', intro); }
        if (dead) return;
        const here = over(now.latitude, now.longitude).id;
        let target = null, at = null;
        for (const p of path) { const o = over(p.latitude, p.longitude); if (o.id && o.id !== here) { target = o; at = p.timestamp * 1000; break; } }
        const answer = target ? target.label : '🌊 Only ocean';
        const near = Object.values(names).filter(c => c.shape && (!target || c.id !== target.id)).map(c => [c, km(c.ll, [path[4].latitude, path[4].longitude])]).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([c]) => c.f + ' ' + c.n);
        const opts = shuffle([answer, ...shuffle(near.filter(n => n !== answer)).slice(0, target ? 2 : 3), ...(target ? ['🌊 Only ocean'] : [])]);
        game = { answer, target, at: null, path };
        head.textContent = 'In the next 30 minutes…';
        body.innerHTML = `<p class="gAsk"><b>Which country will the space station fly over next?</b></p><div class="opts small stack">${opts.map(o => `<button type="button">${esc(o)}</button>`).join('')}</div>`;
        on(body, '.opts button', b => {
          if (game.picked) return; game.picked = b.textContent; game.at = target ? at : Date.now() + 1000;
          const ok = game.picked === answer; b.classList.add(ok ? 'right' : 'wrong');
          body.querySelectorAll('.opts button').forEach(o => { if (o.textContent === answer) o.classList.add('right'); });
          if (ok) { pts++; point(scr, 1); markDid('quiz'); }
          L.polyline(splitAtDateline([[now.latitude, now.longitude], ...path.map(p => [p.latitude, p.longitude])]), { color: '#fff', weight: 2, dashArray: '4 6' }).addTo(ahead);
          if (target) { const c = names[target.id]; L.marker(c.ll, { icon: emojiIcon('🎯', 30) }).addTo(ahead); }
          const mins = target ? Math.max(1, Math.round((at - Date.now()) / 60000)) : 0;
          const nx = document.createElement('div');
          nx.innerHTML = `<div class="gResult"><b>${ok ? 'Right! +1 🎉' : 'Good guess!'}</b><span>${target ? `It reaches ${esc(answer)} in about ${mins} minute${mins > 1 ? 's' : ''}. Watch the dotted line!` : 'It flies over only ocean for the next 30 minutes.'}</span></div><button class="qNext" type="button">Play again</button>`;
          body.append(nx); on(nx, '.qNext', intro); follow = true;
        });
      };
      const arrive = () => { if (!game || game.arrived) return; game.arrived = true; if (game.target) toast(`🛰️ The space station is now over ${game.answer}!`); };
      body.innerHTML = '<p class="gAsk">Finding the space station…</p>';
      tickNow(); iv = setInterval(tickNow, 5000); intro();
      return { update() {}, destroy() { dead = true; clearInterval(iv); map.kill(); } };
    }
  };

  // ======================================================================
  // 8. Air Check: how clean is the air today, in kid words, with tips
  // ======================================================================
  const AQ = [
    [50, '😊', 'Good', '#3ddc97', 'The air is clean today. Great day to play outside!', ['Play outside 🏃', 'Open a window 🪟', 'Walk or bike 🚲']],
    [100, '🙂', 'Okay', '#ffd23f', 'The air is mostly fine. A few people with asthma might feel it.', ['Play outside 🏃', 'If you have asthma, take breaks', 'Walk instead of a car ride 🚶']],
    [150, '😐', 'Not great for some', '#fb8500', 'Kids, older people and people with asthma should take it easy outside.', ['Take breaks when playing', 'Play inside if your chest feels funny', 'Keep windows closed']],
    [200, '😷', 'Unhealthy', '#e5383b', 'The air is dirty. Everyone should spend less time running around outside.', ['Play inside today 🏠', 'Keep windows closed', 'Ask a grown-up about a mask']],
    [300, '🤢', 'Very unhealthy', '#7b2cbf', 'The air is very dirty. Stay inside if you can.', ['Stay inside 🏠', 'Keep windows closed', 'Use an air filter if you have one']],
    [9999, '🚨', 'Dangerous', '#7d0f2b', 'The air is dangerous today. Stay inside and listen to grown-ups.', ['Stay inside 🏠', 'Keep windows and doors closed', 'Follow local news']]
  ];
  const AIRCITIES = [['Seattle', 47.61, -122.33], ['New York', 40.71, -74.01], ['Los Angeles', 34.05, -118.24], ['London', 51.51, -0.13], ['Delhi', 28.61, 77.21], ['Beijing', 39.9, 116.41], ['Lahore', 31.55, 74.34], ['Mexico City', 19.43, -99.13], ['Sydney', -33.87, 151.21]];
  const air = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🌬️ Air Check</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let dead = false, where = ['Seattle', 47.61, -122.33];
      const load = () => {
        body.innerHTML = `<p class="gAsk">Checking the air in ${esc(where[0])}…</p>`;
        getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${where[1].toFixed(2)}&longitude=${where[2].toFixed(2)}&current=us_aqi,pm2_5,uv_index&hourly=us_aqi&forecast_days=1&timezone=auto`, 15 * 60000).then(d => {
          if (dead) return;
          const v = Math.round(d.current.us_aqi ?? 0), uv = d.current.uv_index, lv = AQ.find(r => v <= r[0]);
          head.textContent = 'Live · ' + ago(Date.parse(d.current.time + 'Z') || Date.now());
          const hours = (d.hourly && d.hourly.us_aqi || []).map(n => n ?? 0), nowH = d.hourly ? d.hourly.time.findIndex(t => t.slice(0, 13) === String(d.current.time).slice(0, 13)) : -1;
          const aqColor = n => (AQ.find(r => n <= r[0]) || AQ[5])[3];
          body.innerHTML = `<p class="gAsk" style="margin-bottom:0">Air score in <b>${esc(where[0])}</b></p>${ring(v, 200, { size: 124, width: 11, color: lv[3], emoji: lv[1], big: v, label: lv[2], rc: lv[3] })}
            ${statTiles([['Sun (UV)', uv != null ? Math.round(uv) : '–', (uv || 0) / 11 * 100, '#ff9f1c'], ['Dust', d.current.pm2_5 != null ? Math.round(d.current.pm2_5) : '–', (d.current.pm2_5 || 0) / 75 * 100, '#5ac8fa'], ['Level', lv[2].split(' ')[0], v / 3, lv[3]]])}
            ${hours.length ? bars(hours, { max: Math.max(100, ...hours), color: aqColor, now: nowH, title: 'Today', right: 'Midnight → midnight', left: '12am', end: '11pm' }) : ''}
            <p class="gAsk">${lv[4]}</p>
            <ul class="tipList">${lv[5].map(t => `<li>${esc(t)}</li>`).join('')}</ul>
            ${uv != null ? `<p class="gAsk">☀️ Sun strength (UV) is ${Math.round(uv)}. ${uv >= 6 ? 'Strong sun! Wear sunscreen and a hat.' : uv >= 3 ? 'Wear sunscreen if you stay out long.' : 'The sun is gentle right now.'}</p>` : ''}
            <details class="why"><summary>What makes air dirty?</summary><p>Air can have tiny bits of smoke, dust and car fumes in it, too small to see. Wildfires, traffic and factories make more of them. The air score counts them: low is clean, high is dirty.</p></details>
            <p class="gAsk" style="margin-top:10px">Check another place:</p>
            <div class="chipRow"><button type="button" data-near>📍 Near me</button>${AIRCITIES.map(c => `<button type="button" data-c="${esc(c[0])}" class="${c[0] === where[0] ? 'on' : ''}">${esc(c[0])}</button>`).join('')}</div>
            ${note('Live air data from Open-Meteo.')}`;
          markDid('stat');
          on(body, '[data-c]', b => { where = AIRCITIES.find(c => c[0] === b.dataset.c); load(); });
          on(body, '[data-near]', () => locate(pos => { where = ['your area', pos[0], pos[1]]; load(); }));
          const det = body.querySelector('details'); if (det) det.onclick = stop;
        }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t check the air right now. Try again soon.</p>'; });
      };
      load();
      return { update() {}, destroy() { dead = true; } };
    }
  };

  // Flag pictures (emoji flags don't show on some computers)
  // A flag picture, with the emoji flag shown instead if the picture can't load
  const flagImg = (c, w = 80) => c && c.c2 ? `<img class="flagImg" alt="Flag" src="https://flagcdn.com/w${w <= 80 ? 160 : 320}/${c.c2}.png" style="width:${w}px" onerror="this.nextElementSibling.style.display='inline-block';this.remove()"><span class="flagEmoji">${c.f}</span>` : `<span class="flag">${c ? c.f : ''}</span>`;
  const PLACES2 = [['Seattle', 47.61, -122.33], ['New York', 40.71, -74.01], ['Miami', 25.76, -80.19], ['Anchorage', 61.22, -149.9], ['London', 51.51, -0.13], ['Reykjavík', 64.15, -21.94], ['Cairo', 30.04, 31.24], ['Singapore', 1.35, 103.82], ['Tokyo', 35.68, 139.69], ['Sydney', -33.87, 151.21], ['Lahore', 31.55, 74.34], ['Karachi', 24.86, 67.01], ['Islamabad', 33.68, 73.05], ['Toronto', 43.65, -79.38], ['Dubai', 25.2, 55.27], ['Los Angeles', 34.05, -118.24]];
  // The city a box was set to (in its settings or by the quick start); Seattle if we don't know it
  const placeOf = x => PLACES2.find(p => p[0].toLowerCase() === String((findSec(x.id) || x).place || '').trim().toLowerCase()) || PLACES2[0];
  const cityChips = (list, cur) => `<div class="chipRow"><button type="button" data-near>📍 Near me</button>${list.map(c => `<button type="button" data-c="${esc(c[0])}" class="${c[0] === cur ? 'on' : ''}">${esc(c[0])}</button>`).join('')}</div>`;
  const wireChips = (body, list, set) => { on(body, '[data-c]', b => set(list.find(c => c[0] === b.dataset.c))); on(body, '[data-near]', () => locate(pos => set(['near you', pos[0], pos[1]]))); };
  const hm = mins => { mins = Math.max(0, Math.round(mins)); const h = Math.floor(mins / 60), m = mins % 60; return h ? `${h}h ${m}m` : `${m}m`; };
  const clock = iso => { const [h, m] = iso.slice(11, 16).split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
  const clockHtml = iso => clock(iso).replace(/ (am|pm)$/, '<small>$1</small>');
  const isoMins = iso => { const [h, m] = iso.slice(11, 16).split(':').map(Number); return h * 60 + m; };

  // ======================================================================
  // 9. Weather Now: big live temperature, feels-like, wind, rain, next 12 hours
  // ======================================================================
  const tempColor = f => f >= 85 ? '#ff3d6e' : f >= 70 ? '#ff8a3d' : f >= 55 ? '#ffd23f' : f >= 40 ? '#3ddc97' : '#5ac8fa';
  const weatherNow = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🌤️ Weather now</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let dead = false, where = placeOf(x);
      const load = () => {
        body.innerHTML = `<p class="gAsk">Checking the sky over ${esc(where[0])}…</p>`;
        getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${where[1].toFixed(2)}&longitude=${where[2].toFixed(2)}&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m&hourly=temperature_2m,precipitation_probability&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto`, 10 * 60000).then(d => {
          if (dead) return;
          const c = d.current, k = wxLook(c.weather_code, c.is_day), f = F(c.temperature_2m);
          const i0 = Math.max(0, d.hourly.time.findIndex(t => t.slice(0, 13) === c.time.slice(0, 13))), next = d.hourly.temperature_2m.slice(i0, i0 + 12).map(F), rain = d.hourly.precipitation_probability.slice(i0, i0 + 12);
          const hi = F(d.daily.temperature_2m_max[0]), lo = F(d.daily.temperature_2m_min[0]), maxRain = Math.max(0, ...rain);
          const wear = maxRain >= 50 ? '☔ Bring an umbrella or a rain jacket.' : f < 45 ? '🧥 Wear a warm coat.' : f < 60 ? '🧢 A jacket or hoodie is a good idea.' : f > 85 ? '🧴 Hot! Drink water and find shade.' : '😎 Nice weather. Have fun outside!';
          head.textContent = 'Live · ' + c.time.slice(11, 16);
          body.innerHTML = `<div class="wxBig"><span class="e">${k.e}</span><span class="t" style="--tc:${tempColor(f)}">${f}°</span><span class="d"><b>${esc(where[0])}</b>${cap(k.w)} · ${Math.round(c.temperature_2m)}°C<br>High ${hi}° · Low ${lo}°</span></div>
            ${statTiles([['Feels like', F(c.apparent_temperature) + '°', (F(c.apparent_temperature) + 10) / 110 * 100, tempColor(F(c.apparent_temperature))], ['Wind', Math.round(c.wind_speed_10m * .6214) + '<small>mph</small>', c.wind_speed_10m / 50 * 100, '#5ac8fa'], ['Rain', maxRain + '%', maxRain, '#4361ee']])}
            ${bars(next, { max: Math.max(...next) + 5, color: tempColor, now: 0, title: 'Next 12 hours', right: `${Math.min(...next)}° → ${Math.max(...next)}°`, left: 'Now', end: '+12h' })}
            <div class="gResult left"><b>What to wear</b><p>${wear}</p></div>
            ${cityChips(PLACES2, where[0])}${note('Live weather from Open-Meteo.')}`;
          wireChips(body, PLACES2, w => { where = w; load(); }); markDid('stat');
        }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t get the weather right now. Try again soon.</p>'; });
      };
      load();
      return { update() {}, destroy() { dead = true; } };
    }
  };

  // ======================================================================
  // 10. Sun Tracker: sunrise, sunset and how much daylight is left today
  // ======================================================================
  const daylight = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🌅 Sun tracker</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let dead = false, where = placeOf(x), iv = null;
      const load = () => {
        body.innerHTML = `<p class="gAsk">Finding the sun over ${esc(where[0])}…</p>`;
        getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${where[1].toFixed(2)}&longitude=${where[2].toFixed(2)}&current=is_day&daily=sunrise,sunset,daylight_duration&forecast_days=1&timezone=auto`, 30 * 60000).then(d => {
          if (dead) return;
          const draw = () => {
            const now = new Date(Date.now() + d.utc_offset_seconds * 1000).toISOString(), nm = isoMins(now), up = isoMins(d.daily.sunrise[0]), dn = isoMins(d.daily.sunset[0]), len = d.daily.daylight_duration[0] / 60;
            const day = nm >= up && nm < dn, left = dn - nm, done = Math.max(0, Math.min(len, nm - up));
            head.textContent = `Local time ${clock(now)}`;
            body.innerHTML = `${ring(day ? done : len, len || 1, { size: 124, width: 11, color: day ? '#ffb020' : '#7a7fff', emoji: day ? '☀️' : '🌙', big: day ? hm(left) : nm < up ? hm(up - nm) : hm(24 * 60 - nm + up), label: day ? 'of sun left' : 'until sunrise', rc: day ? '#ffb020' : '#a99bff' })}
              ${statTiles([['Sunrise', clockHtml(d.daily.sunrise[0])], ['Sunset', clockHtml(d.daily.sunset[0])], ['Daylight', hm(len)]])}
              <p class="gAsk">${len > 15 * 60 ? `Wow! ${esc(where[0])} gets a very long day right now.` : len < 9 * 60 ? `Short day in ${esc(where[0])}! The sun sets early.` : 'Near the equator, days are about 12 hours long all year.'} Try a place far north and a place far south to compare.</p>
              ${cityChips(PLACES2, where[0])}${note('Sun times from Open-Meteo.')}`;
            wireChips(body, PLACES2, w => { where = w; load(); });
          };
          clearInterval(iv); draw(); iv = setInterval(() => { if (!body.contains(document.activeElement)) draw(); }, 60000); markDid('stat');
        }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t find the sun times right now. Try again soon.</p>'; });
      };
      load();
      return { update() {}, destroy() { dead = true; clearInterval(iv); } };
    }
  };

  // ======================================================================
  // 11. Goal rings: three daily goals that fill up as you tap
  // ======================================================================
  const RINGCOL = ['#ff3d6e', '#3ddc97', '#5ac8fa'];
  const goals = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🎯 Today's goals</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      const key = () => 'goals-' + x.id + '-' + dayKey();
      let got = []; try { got = JSON.parse(localStorage.getItem(key())) || []; } catch {}
      const G = () => (findSec(x.id) || x).goals;
      const draw = () => {
        const list = G(), sizes = [124, 94, 64];
        const all = list.every((gl, i) => (got[i] || 0) >= gl.n);
        head.textContent = all ? 'All done! 🎉' : new Date().toLocaleDateString(undefined, { weekday: 'long' });
        body.innerHTML = `<div class="gRings">${list.map((gl, i) => `<div class="gRingLayer" style="--rs:${sizes[i]}px">${ring(got[i] || 0, gl.n, { size: sizes[i], width: 12, color: RINGCOL[i], big: '' })}</div>`).join('')}<div class="gRingMid">${all ? '🏆' : Math.round(list.reduce((a, gl, i) => a + Math.min(1, (got[i] || 0) / gl.n), 0) / list.length * 100) + '%'}</div></div>
          <div class="gList">${list.map((gl, i) => `<div class="gItem"><span class="gBadge" style="background:${RINGCOL[i]}">${gl.e}</span><span style="flex:1"><b class="gl" data-i="${i}">${esc(gl.l)}</b><small>${got[i] || 0} of ${gl.n} ${esc(gl.u)}</small></span><button type="button" class="gPlus" data-i="${i}">+${gl.step}</button></div>`).join('')}</div>
          <p class="gNote">Goals fill up on this phone and start fresh every day.</p>`;
        on(body, '.gPlus', b => { const i = +b.dataset.i, gl = G()[i], was = (got[i] || 0) >= gl.n; got[i] = Math.min(gl.n * 2, (got[i] || 0) + gl.step); if (!was && got[i] >= gl.n) { point(scr, 1); toast(`${gl.e} ${gl.l} goal done!`); } try { localStorage.setItem(key(), JSON.stringify(got)); } catch {} markDid('score'); draw(); });
        if (scr.mode === 'edit') body.querySelectorAll('.gl').forEach(n => { n.contentEditable = 'true'; n.onclick = stop; n.onkeydown = e => { stop(e); if (e.key === 'Enter') { e.preventDefault(); n.blur(); } }; n.onfocus = () => checkpoint(); n.oninput = () => { const xx = findSec(x.id); if (xx) { xx.goals[+n.dataset.i].l = n.innerText.trim(); save(); } }; });
      };
      draw();
      return { update() { if (!body.contains(document.activeElement)) draw(); } };
    }
  };

  // ======================================================================
  // 12. Countdown: a big ring counting down to a day you pick
  // ======================================================================
  const countdown = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span class="cdLbl" data-ph="Name your big day"></span><small></small></div><div class="gBody"></div>`;
      const lbl = el.querySelector('.cdLbl'), head = el.querySelector('small'), body = el.querySelector('.gBody');
      editable(lbl, x.id, 'label', scr);
      let iv = null;
      const draw = () => {
        const xx = findSec(x.id) || x, end = new Date(xx.date + 'T' + (xx.time || '09:00')), from = new Date(xx.from || Date.now() - 864e5 * 7), ms = end - Date.now();
        const total = Math.max(1, end - from), d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, sec = Math.floor(ms / 1e3) % 60;
        setText(lbl, xx.label);
        head.textContent = end.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
        const keep = body.querySelector('input:focus');
        if (keep) return;
        body.innerHTML = (ms <= 0 ? `<div class="qEnd">${ring(1, 1, { size: 118, color: '#3ddc97', emoji: xx.emoji || '🎉', big: 'Today!', label: "It's here" })}</div>`
          : `${ring(total - ms, total, { size: 124, width: 11, emoji: xx.emoji || '📅', big: d, label: d === 1 ? 'day to go' : 'days to go' })}${statTiles([['Hours', h], ['Minutes', m], ['Seconds', sec]])}`)
          + (scr.mode === 'edit' ? `<div class="cdEdit"><label>Pick the day <input type="date" value="${esc(xx.date)}"></label><label>Time <input type="time" value="${esc(xx.time || '09:00')}"></label></div>` : '');
        body.querySelectorAll('input').forEach(inp => { inp.onclick = stop; inp.onkeydown = stop; inp.onchange = () => { const y = findSec(x.id); if (!y) return; checkpoint(); y[inp.type] = inp.value; y.from = Date.now(); save(); inp.blur(); draw(); }; });
      };
      draw(); iv = setInterval(draw, 1000);
      return { update() { draw(); }, destroy() { clearInterval(iv); } };
    }
  };

  // ======================================================================
  // 13. Flag Frenzy: a flag, 4 choices, beat the ring timer
  // ======================================================================
  const flags = {
    mount(el, x, scr) {
      el.innerHTML = `<div class="gHead"><span>🏳️ Flag Frenzy</span><small></small></div><div class="gBody"></div>`;
      const head = el.querySelector('small'), body = el.querySelector('.gBody');
      let all = null, g = null, dead = false, tick = null;
      const SECS = 10, ROUNDS = 10;
      const newGame = () => { const pool = shuffle(all.filter(c => c.shape && c.c2)); g = { list: pool.slice(0, ROUNDS), i: 0, pts: 0, streak: 0 }; round(); };
      const round = () => {
        const c = g.list[g.i], opts = shuffle([c, ...shuffle(all.filter(o => o.shape && o.id !== c.id && (o.r === c.r || Math.random() < .3))).slice(0, 3)]);
        let left = SECS * 10, answered = false;
        head.textContent = `${g.i + 1} of ${ROUNDS} · ${g.pts} points${g.streak >= 2 ? ` · 🔥${g.streak}` : ''}`;
        body.innerHTML = `<div class="flagStage"><div class="flagTimer">${ring(SECS, SECS, { size: 46, width: 6, big: SECS })}</div>${flagImg(c, 110)}</div><p class="gAsk" style="text-align:center"><b>Whose flag is this?</b></p><div class="opts small">${opts.map(o => `<button type="button" data-id="${o.id}">${esc(o.n)}</button>`).join('')}</div>`;
        const tr = () => { const rb = body.querySelector('.flagTimer'); if (rb) rb.innerHTML = ring(left / 10, SECS, { size: 46, width: 6, big: Math.ceil(left / 10), color: left > 30 ? 'var(--accent)' : '#ff3d6e' }); };
        const answer = id => {
          if (answered) return; answered = true; clearInterval(tick);
          const ok = id === c.id, got = ok ? 1 + (left > SECS * 5 ? 1 : 0) : 0;
          if (ok) { g.streak++; g.pts += got; point(scr, got); markDid('quiz'); } else g.streak = 0;
          body.querySelectorAll('.opts button').forEach(b => { b.disabled = true; if (b.dataset.id === c.id) b.classList.add('right'); else if (b.dataset.id === id) b.classList.add('wrong'); });
          const nx = document.createElement('div');
          nx.innerHTML = `<div class="gResult"><b>${ok ? `Yes! +${got}${got > 1 ? ' ⚡ fast!' : ''}` : id ? 'Not quite!' : '⏰ Time’s up!'}</b><span>${c.f} ${esc(c.n)} · capital ${esc(c.cap || '–')}</span></div><button class="qNext" type="button">${g.i + 1 < ROUNDS ? 'Next flag ➡️' : 'See my score'}</button>`;
          body.append(nx); on(nx, '.qNext', () => { g.i++; g.i < ROUNDS ? round() : end(); });
        };
        on(body, '.opts button', b => answer(b.dataset.id));
        clearInterval(tick); tick = setInterval(() => { left--; if (left % 5 === 0) tr(); if (left <= 0) answer(null); }, 100);
      };
      const end = () => { head.textContent = ''; body.innerHTML = endScreen(g.pts, ROUNDS * 2, 'points', g.pts >= 15 ? 'Flag legend! 🏆' : g.pts >= 8 ? 'Great flag spotting!' : 'Keep practising!'); on(body, '.qNext', newGame); };
      body.innerHTML = '<p class="gAsk">Loading flags…</p>';
      World.countries().then(c => { all = c; if (!dead) newGame(); }).catch(() => { body.innerHTML = '<p class="gAsk">Couldn’t load the flags. Check the internet and try again.</p>'; });
      return { update() {}, destroy() { dead = true; clearInterval(tick); } };
    }
  };

  // ---------- What the builder gets ----------
  const types = { spot, clues, tapmap, daily, hotcold, quakes, iss, air, wxnow: weatherNow, daylight, goals, countdown, flags };
  window.GAMES = {
    types,
    // minCols / cols: how wide each box wants to be on the 4-square-wide phone grid
    info: {
      spot: { name: 'Spot the Place', e: '🌍', d: 'Guess where a space photo is', cols: 4, minCols: 4, words: /geograph|where in the world|spot the place|guess (the |a )?(place|location)|satellite game|travel game/ },
      clues: { name: 'Country Clues', e: '🕵️', d: 'Guess the country from clues', cols: 4, minCols: 4, words: /countr(y|ies).*(clue|guess|quiz)|clue|guess (the |a )?country|detective/ },
      tapmap: { name: 'Tap the Map', e: '📍', d: 'Find countries on a map, fast', cols: 4, minCols: 4, words: /tap the map|find (the )?countr|map quiz|countries game|map game/ },
      daily: { name: 'Mystery Place', e: '🧩', d: 'A new puzzle every day', cols: 4, minCols: 4, words: /daily|of the day|every day|mystery|puzzle/ },
      hotcold: { name: 'Hotter or Colder', e: '🌡️', d: 'Which city is warmer now?', cols: 4, minCols: 4, words: /hotter|colder|temperature game|weather game/ },
      quakes: { name: 'Quake Watch', e: '🌋', d: 'Real earthquakes from today', cols: 4, minCols: 4, words: /earthquake|quake|volcano|shak/ },
      iss: { name: 'Space Station', e: '🛰️', d: 'Track it live, guess its path', cols: 4, minCols: 4, words: /space station|\biss\b|astronaut|satellite tracker|outer space/ },
      air: { name: 'Air Check', e: '🌬️', d: 'How clean is the air today?', cols: 4, minCols: 2, mini: true, words: /\bair\b|pollution|smog|smoke|asthma/ },
      flags: { name: 'Flag Frenzy', e: '🏳️', d: 'Name the flag before time runs out', cols: 4, minCols: 4, words: /\bflags?\b/ },
      wxnow: { name: 'Weather Now', e: '🌤️', d: 'Live weather and what to wear', cols: 4, minCols: 2, mini: true, words: /weather now|what to wear|umbrella/ },
      daylight: { name: 'Sun Tracker', e: '🌅', d: 'Sunrise, sunset, daylight left', cols: 4, minCols: 2, mini: true, words: /sunrise|sunset|daylight|\bsun\b/ },
      goals: { name: 'Goal Rings', e: '🎯', d: 'Fill 3 rings with daily goals', cols: 4, minCols: 2, mini: true, words: /goal|habit|rings?\b|fitness|exercise|workout|steps/ },
      countdown: { name: 'Countdown', e: '📅', d: 'Days left until a big day', cols: 4, minCols: 2, mini: true, words: /countdown|count down|days (left|until)|until my|birthday|holiday/ }
    },
    // Starting settings for a new box of each kind
    defaults(type) {
      if (type === 'goals') return { goals: [{ e: '🏃', l: 'Move', n: 30, u: 'minutes', step: 5 }, { e: '📚', l: 'Read', n: 20, u: 'pages', step: 5 }, { e: '💧', l: 'Water', n: 8, u: 'cups', step: 1 }] };
      if (type === 'countdown') { const d = new Date(Date.now() + 7 * 864e5); return { label: 'Our big day', emoji: '🎉', date: d.toISOString().slice(0, 10), time: '09:00', from: Date.now() }; }
      return types[type] ? {} : undefined;
    },
    match(text) { const t = String(text || '').toLowerCase(); for (const [k, v] of Object.entries(this.info)) if (v.words.test(t)) return k; return null; },
    templates: [
      { id: 'g-spot', cat: 'World games', e: '🌍', type: 'spot', name: 'Spot the Place', desc: 'Look at a real photo from space. Guess where it is!', theme: 'glass', pal: 'sky', title: 'Where in the World?', emoji: '🌍', text: 'Look around from space, then guess!', cmds: [{ type: 'spot' }, { type: 'score', label: 'My stars', w: 2 }, { type: 'card', emoji: '💡', title: 'How to play', text: 'Move and zoom the space photo. Look for clues like water, roads, mountains and buildings. Then tap your guess on the world map. The closer you are, the more stars you get!' }] },
      { id: 'g-clues', cat: 'World games', e: '🕵️', type: 'clues', name: 'Country Clues', desc: 'Clues pop up one by one. Guess early for more points.', theme: 'bright', pal: 'pop', title: 'Country Detective', emoji: '🕵️', text: 'Can you guess the country?', cmds: [{ type: 'clues' }, { type: 'score', label: 'Points', w: 2 }, { type: 'timer', secs: 60, label: 'Race the clock', w: 2 }] },
      { id: 'g-tapmap', cat: 'World games', e: '📍', type: 'tapmap', name: 'Tap the Map', desc: 'Find 10 countries before the timer runs out.', theme: 'pulse', pal: 'ice', title: 'Map Master', emoji: '📍', text: 'Find the country, fast!', cmds: [{ type: 'tapmap' }, { type: 'score', label: 'Points', w: 2 }] },
      { id: 'g-daily', cat: 'World games', e: '🧩', type: 'daily', name: 'Mystery Place of the Day', desc: 'Everyone gets the same puzzle. 6 tries.', theme: 'pulse', pal: 'violet', title: 'Mystery Place', emoji: '🧩', text: 'A new mystery country every day.', cmds: [{ type: 'daily' }, { type: 'card', emoji: '🔥', title: 'Warmer or colder?', text: 'Each guess shows how far away the mystery country is and which way to go. Every wrong guess unlocks a new clue.' }, { type: 'poll', question: 'How many tries did you need?', options: ['1-2', '3-4', '5-6', 'Did not get it'] }] },
      { id: 'g-hotcold', cat: 'Real-data games', e: '🌡️', type: 'hotcold', name: 'Hotter or Colder', desc: 'Real weather right now. Which city is warmer?', theme: 'pulse', pal: 'ember', title: 'Hotter or Colder', emoji: '🌡️', text: 'Real weather from around the world!', cmds: [{ type: 'hotcold' }, { type: 'score', label: 'Points', w: 2 }, { type: 'card', emoji: '💡', title: 'Did you know?', text: 'Places near the equator are warm all year. Places far north or south have big summers and winters.' }] },
      { id: 'g-quakes', cat: 'Real-data games', e: '🌋', type: 'quakes', name: 'Quake Watch', desc: 'Real earthquakes from today, explained simply.', theme: 'pulse', pal: 'mono', title: 'Quake Watch', emoji: '🌋', text: 'Every real earthquake from the last day.', cmds: [{ type: 'quakes' }, { type: 'card', emoji: '🧩', title: 'Why does the ground shake?', text: 'The outside of the Earth is made of giant puzzle pieces called plates. They move very slowly. When they get stuck and then slip, the ground shakes.' }, { type: 'check', title: 'Earthquake safety', items: ['Drop to the ground', 'Cover your head under a table', 'Hold on until it stops'] }] },
      { id: 'g-iss', cat: 'Real-data games', e: '🛰️', type: 'iss', name: 'Space Station Tracker', desc: 'See it live. Guess where it flies next.', theme: 'glass', pal: 'night', title: 'Space Station Tracker', emoji: '🛰️', text: 'Astronauts are flying over us right now.', cmds: [{ type: 'iss' }, { type: 'score', label: 'Points', w: 2 }, { type: 'card', emoji: '🚀', title: 'Fun fact', text: 'The space station goes around the Earth about 16 times a day. The astronauts see 16 sunrises every day!' }] },
      { id: 'g-flags', cat: 'World games', e: '🏳️', type: 'flags', name: 'Flag Frenzy', desc: 'Name 10 flags before the ring runs out.', theme: 'bright', pal: 'sky', title: 'Flag Frenzy', emoji: '🏳️', text: 'How many flags do you know?', cmds: [{ type: 'flags' }, { type: 'score', label: 'Points', w: 2 }, { type: 'card', emoji: '💡', title: 'Flag fact', text: 'Nepal has the only flag in the world that is not a rectangle. It looks like two triangles!' }] },
      { id: 'g-weather', cat: 'Real-world helpers', e: '🌤️', type: 'wxnow', name: 'Weather Now', desc: 'Live weather, the next 12 hours, what to wear.', theme: 'glass', pal: 'sky', title: 'Weather Now', emoji: '🌤️', text: 'What is it like outside?', cmds: [{ type: 'wxnow' }, { type: 'poll', question: 'What is your favourite weather?', options: ['☀️ Sunny', '🌧️ Rainy', '❄️ Snowy', '🌬️ Windy'] }] },
      { id: 'g-sun', cat: 'Real-world helpers', e: '🌅', type: 'daylight', name: 'Sun Tracker', desc: 'Sunrise, sunset and daylight left, anywhere.', theme: 'glass', pal: 'sunset', title: 'Sun Tracker', emoji: '🌅', text: 'How much daylight is left today?', cmds: [{ type: 'daylight' }, { type: 'card', emoji: '🌍', title: 'Why do days change?', text: 'The Earth is tilted. In summer your half of the world leans toward the sun, so days are long. In winter it leans away, so days are short.' }] },
      { id: 'g-goals', cat: 'Real-world helpers', e: '🎯', type: 'goals', name: 'Goal Rings', desc: 'Three daily goals. Fill every ring!', theme: 'pulse', pal: 'mint', title: 'My Goals', emoji: '🎯', text: 'Close all three rings today.', cmds: [{ type: 'goals' }, { type: 'score', label: 'Rings closed', w: 2 }, { type: 'check', title: 'Tomorrow I will…', items: ['', ''] }] },
      { id: 'g-countdown', cat: 'Real-world helpers', e: '📅', type: 'countdown', name: 'Countdown', desc: 'A big ring counting down to your big day.', theme: 'bright', pal: 'grape', title: 'Countdown', emoji: '📅', text: 'Not long now!', cmds: [{ type: 'countdown', label: 'Field trip!', emoji: '🚌' }, { type: 'check', title: 'Get ready', items: ['Permission slip', 'Packed lunch', 'Water bottle'] }] },
      { id: 'g-myday', cat: 'Real-world helpers', e: '📱', type: 'wxnow', name: 'My Day', desc: 'A phone dashboard: weather, air, sun, countdown, goals.', theme: 'pulse', pal: 'mint', title: 'My Day', emoji: '📱', text: 'Everything for today, at a glance.', cmds: [{ type: 'wxnow', w: 2 }, { type: 'air', w: 2 }, { type: 'daylight', w: 2 }, { type: 'countdown', w: 2, label: 'Weekend', emoji: '🎉' }, { type: 'goals' }] },
      { id: 'g-air', cat: 'Real-world helpers', e: '🌬️', type: 'air', name: 'Air Check', desc: 'Is the air clean today? Tips to stay healthy.', theme: 'glass', pal: 'aurora', title: 'Air Check', emoji: '🌬️', text: 'Is the air clean today?', cmds: [{ type: 'air' }, { type: 'check', title: 'Ways to help clean air', items: ['Walk, bike or take the bus', 'Turn off lights you aren’t using', 'Plant a tree or a flower'] }, { type: 'poll', question: 'How do you get to school?', options: ['Walk', 'Bike', 'Bus', 'Car'] }] }
    ]
  };
})();
