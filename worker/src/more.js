// More live data for personal dashboards: any website's feed, sports scores, stock and crypto prices,
// and things of the day. All public data, passed through and cached briefly; nothing about the student is saved.
import { parseNews } from './feeds.js';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; AppBuilder-Dashboard/1.0)', Accept: '*/*' };
// Give up after 10 seconds so one slow site never makes a box hang
const get = (url, ttl, extra = {}) => fetch(url, { headers: { ...UA, ...extra }, redirect: 'follow', signal: AbortSignal.timeout(10000), cf: { cacheTtl: ttl, cacheEverything: true } });
const ok = (data) => ({ status: 200, data });
const bad = (error, status = 400) => ({ status, data: { error } });

// ---------- Any website's updates: RSS/Atom links, YouTube channels, subreddits, blogs, podcasts ----------
// Public web addresses only: no IP addresses, no local names, no odd ports.
export function publicUrl(raw) {
  let s = String(raw || '').trim();
  if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) return null;
  const h = u.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) || /(^|\.)(localhost|local|internal|lan)$/.test(h)) return null;
  u.hash = '';
  return u;
}
// Turns the address a student pastes into the address of its feed, when we know how.
export function feedUrlFor(u) {
  const h = u.hostname.replace(/^(www|m|old|new)\./, '');
  if (h === 'reddit.com') { const m = u.pathname.match(/^\/(r|u|user)\/[\w-]+/); return m ? `https://www.reddit.com${m[0]}/.rss` : 'https://www.reddit.com/.rss'; }
  // Pinterest: a profile -> /name/feed.rss, a board -> /name/board.rss (any country site, e.g. pinterest.ca)
  if (/^pinterest\.[a-z.]+$/.test(h)) { const [, who, board] = u.pathname.split('/'); if (who && !/\.rss$/.test(u.pathname)) return `https://www.pinterest.com/${who}/${board || 'feed'}.rss`; }
  if (h === 'youtube.com') {
    const ch = u.pathname.match(/^\/channel\/(UC[\w-]{20,})/); if (ch) return `https://www.youtube.com/feeds/videos.xml?channel_id=${ch[1]}`;
    const pl = u.searchParams.get('list'); if (pl) return `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(pl)}`;
  }
  return u.toString();
}
const title = xml => { const m = xml.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i); return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim().slice(0, 80) : ''; };
export async function getFeed(raw) {
  const u = publicUrl(raw); if (!u) return bad('bad_link');
  let url = feedUrlFor(u);
  let r = await get(url, 600);
  if (!r.ok) return bad('site_down', 502);
  let text = (await r.text()).slice(0, 1500000);
  // A web page, not a feed: find the feed it points to (YouTube @handles, blogs, news sites).
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(text.slice(0, 5000))) {
    let next = '';
    const yt = text.match(/"(?:externalId|channelId)":"(UC[\w-]{20,})"/);
    if (/youtube\.com$/.test(u.hostname.replace(/^www\./, '')) && yt) next = `https://www.youtube.com/feeds/videos.xml?channel_id=${yt[1]}`;
    if (!next) { const m = text.match(/<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/i); const href = m && m[0].match(/href=["']([^"']+)["']/i); if (href) next = new URL(href[1].replace(/&amp;/g, '&'), url).toString(); }
    if (!next || !publicUrl(next)) return bad('no_feed', 404);
    url = next; r = await get(url, 600); if (!r.ok) return bad('site_down', 502);
    text = (await r.text()).slice(0, 1500000);
  }
  const items = parseNews(text, 10);
  if (!items.length) return bad('no_feed', 404);
  return ok({ name: title(text), items });
}

// ---------- News on any topic (a team, a country, a hobby): Bing News search, Google News as backup ----------
export async function getTopic(q) {
  q = String(q || '').replace(/[^\p{L}\p{N} '&.+-]/gu, ' ').trim().slice(0, 80);
  if (!q) return bad('bad_topic');
  const e = encodeURIComponent(q); let best = [];
  for (const url of [`https://www.bing.com/news/search?q=${e}&format=rss`, `https://news.google.com/rss/search?q=${e}&hl=en-US&gl=US&ceid=US:en`]) {
    try {
      const r = await get(url, 900); if (!r.ok) continue;
      const items = parseNews((await r.text()).slice(0, 1500000), 10).map(it => {
        // Bing wraps each link in its own click counter: keep the real article link
        try { const u = new URL(it.link); const real = u.hostname.endsWith('bing.com') && u.searchParams.get('url'); if (real && /^https?:/.test(real)) it.link = real; } catch {}
        return it;
      }).filter(it => /^https?:/.test(it.link || '')); // a story with no real web link can't be opened
      if (items.length >= 3) return ok({ name: q, items });
      if (items.length > best.length) best = items; // too few: try the next source, keep the best
    } catch {}
  }
  return best.length ? ok({ name: q, items: best }) : bad('no_feed', 404);
}

// ---------- Sports scores (ESPN's public scoreboard; it has no official promise to stay the same) ----------
export const SPORTS = {
  huskiesfb: { name: 'Huskies football', path: 'football/college-football', team: '264' },
  huskiesbb: { name: 'Huskies basketball', path: 'basketball/mens-college-basketball', team: '264' },
  huskieswbb: { name: 'Huskies women’s basketball', path: 'basketball/womens-college-basketball', team: '264' },
  seahawks: { name: 'Seahawks', path: 'football/nfl', team: 'sea' },
  mariners: { name: 'Mariners', path: 'baseball/mlb', team: 'sea' },
  kraken: { name: 'Kraken', path: 'hockey/nhl', team: 'sea' },
  storm: { name: 'Storm', path: 'basketball/wnba', team: 'sea' },
  sounders: { name: 'Sounders', path: 'soccer/usa.1', team: '9726' },
  nfl: { name: 'NFL', path: 'football/nfl' },
  nba: { name: 'NBA', path: 'basketball/nba' },
  wnba: { name: 'WNBA', path: 'basketball/wnba' },
  mlb: { name: 'MLB', path: 'baseball/mlb' },
  nhl: { name: 'NHL', path: 'hockey/nhl' },
  mls: { name: 'MLS', path: 'soccer/usa.1' },
  epl: { name: 'Premier League', path: 'soccer/eng.1' },
  cfb: { name: 'College football (top 25)', path: 'football/college-football' },
  cbb: { name: 'College basketball', path: 'basketball/mens-college-basketball' },
  laliga: { name: 'La Liga', path: 'soccer/esp.1' },
  bundesliga: { name: 'Bundesliga', path: 'soccer/ger.1' },
  seriea: { name: 'Serie A', path: 'soccer/ita.1' },
  ligue1: { name: 'Ligue 1', path: 'soccer/fra.1' },
  ucl: { name: 'Champions League', path: 'soccer/uefa.champions' },
  worldcup: { name: 'World Cup', path: 'soccer/fifa.world' },
  ufc: { name: 'UFC', path: 'mma/ufc' },
  barcelona: { name: 'Barcelona', path: 'soccer/esp.1', team: '83' },
  realmadrid: { name: 'Real Madrid', path: 'soccer/esp.1', team: '86' },
  atletico: { name: 'Atlético Madrid', path: 'soccer/esp.1', team: '1068' },
  arsenal: { name: 'Arsenal', path: 'soccer/eng.1', team: '359' },
  mancity: { name: 'Man City', path: 'soccer/eng.1', team: '382' },
  liverpool: { name: 'Liverpool', path: 'soccer/eng.1', team: '364' },
  manutd: { name: 'Man United', path: 'soccer/eng.1', team: '360' },
  chelsea: { name: 'Chelsea', path: 'soccer/eng.1', team: '363' },
  bayern: { name: 'Bayern Munich', path: 'soccer/ger.1', team: '132' },
  psg: { name: 'PSG', path: 'soccer/fra.1', team: '160' },
  intermiami: { name: 'Inter Miami', path: 'soccer/usa.1', team: '20232' },
  lakers: { name: 'Lakers', path: 'basketball/nba', team: 'lal' },
  warriors: { name: 'Warriors', path: 'basketball/nba', team: 'gs' },
  celtics: { name: 'Celtics', path: 'basketball/nba', team: 'bos' },
  chiefs: { name: 'Chiefs', path: 'football/nfl', team: 'kc' },
  // Cricket comes from ESPN's live cricket list (today's matches everywhere); a country picks its own games
  cricket: { name: 'Cricket today', cricket: '' },
  cricketpak: { name: 'Pakistan cricket', cricket: 'Pakistan', home: /Quaid-e-Azam|Pakistan Super League|National T20/i },
  cricketind: { name: 'India cricket', cricket: 'India', home: /Ranji|Indian Premier League|Syed Mushtaq/i },
  cricketeng: { name: 'England cricket', cricket: 'England', home: /County Championship|Blast|The Hundred/i },
  cricketaus: { name: 'Australia cricket', cricket: 'Australia', home: /Sheffield Shield|Big Bash/i },
  cricketnz: { name: 'New Zealand cricket', cricket: 'New Zealand', home: /Plunket|Super Smash/i },
  cricketsa: { name: 'South Africa cricket', cricket: 'South Africa', home: /CSA|SA20/i },
  cricketwi: { name: 'West Indies cricket', cricket: 'West Indies', home: /CPL|Caribbean/i },
  cricketsl: { name: 'Sri Lanka cricket', cricket: 'Sri Lanka', home: /Major League|Lanka Premier/i },
  cricketban: { name: 'Bangladesh cricket', cricket: 'Bangladesh', home: /Bangladesh Premier|National Cricket League/i }
};
async function getCricket(s) {
  const r = await get('https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket&lang=en&region=us', 60);
  if (!r.ok) return bad('scores_down', 502);
  const d = await r.json(), c = s.cricket, mineName = n => !!c && new RegExp('^' + c + '(\\b|$)', 'i').test(n || '');
  let games = [];
  for (const sp of d.sports || []) for (const lg of sp.leagues || []) for (const e of lg.events || []) {
    const teams = (e.competitors || []).map(t => ({ name: t.displayName || t.name || '', abbr: t.abbreviation || '', logo: t.logo || '', score: String(t.score || ''), home: t.homeAway === 'home', win: !!t.winner, mine: mineName(t.displayName) }));
    const g = { when: e.date, state: e.status || '', detail: String(e.summary || e.note || '').slice(0, 60), league: lg.name || '', teams, intl: teams.some(t => t.mine), local: !!(s.home && s.home.test(lg.name || '')) };
    games.push(g);
  }
  // The country's own team first; when it isn't playing, its home leagues
  if (c) { const intl = games.filter(g => g.intl); games = intl.length ? intl : games.filter(g => g.local); }
  const by = st => games.filter(g => g.state === st).slice(0, 4);
  return ok({ name: s.name, record: '', live: by('in'), next: by('pre'), past: by('post') });
}
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
function game(ev, teamId) {
  const c = (ev.competitions || [])[0] || {}, st = (c.status || ev.status || {}).type || {};
  const side = t => ({ name: (t.team && (t.team.shortDisplayName || t.team.displayName)) || (t.athlete && (t.athlete.shortName || t.athlete.displayName)) || '', abbr: (t.team && t.team.abbreviation) || (t.athlete && t.athlete.shortName) || '', logo: (t.team && (t.team.logo || (t.team.logos && t.team.logos[0] && t.team.logos[0].href))) || '', score: t.score == null ? '' : String(typeof t.score === 'object' ? (t.score.displayValue ?? t.score.value ?? '') : t.score), home: t.homeAway === 'home', win: !!t.winner, mine: !!teamId && t.team && (String(t.team.id) === String(teamId) || String(t.team.abbreviation).toLowerCase() === String(teamId)) });
  const teams = (c.competitors || []).map(side).sort((a, b) => (a.home ? 1 : 0) - (b.home ? 1 : 0));
  return { when: ev.date, state: st.state || '', detail: (st.shortDetail || st.detail || '').slice(0, 40), teams };
}
export async function getSports(key) {
  const s = SPORTS[key]; if (!s) return bad('bad_team');
  if ('cricket' in s) return getCricket(s);
  if (s.team) {
    const r = await get(`${ESPN}${s.path}/teams/${s.team}/schedule`, 120);
    if (!r.ok) return bad('scores_down', 502);
    const d = await r.json();
    const all = (d.events || []).map(e => game(e, (d.team && d.team.id) || s.team));
    const now = Date.now();
    const past = all.filter(g => g.state === 'post' || (new Date(g.when) < now - 6 * 3600e3 && g.state !== 'in')).slice(-3);
    const live = all.filter(g => g.state === 'in');
    const next = all.filter(g => g.state === 'pre' && new Date(g.when) > now - 3 * 3600e3).slice(0, 2);
    // A live game gets its score from today's scoreboard (the schedule can lag)
    if (live.length || next.some(g => new Date(g.when) - now < 12 * 3600e3)) {
      try { const b = await (await get(`${ESPN}${s.path}/scoreboard`, 30)).json(); for (const e of b.events || []) { const g = game(e, (d.team && d.team.id) || s.team); if (g.teams.some(t => t.mine)) { const i = all.findIndex(x => x.when === g.when); if (g.state === 'in') { live.splice(0, live.length, g); } else if (g.state === 'post' && i >= 0) past.push(g); } } } catch {}
    }
    const record = d.team && d.team.recordSummary || '';
    return ok({ name: s.name, record, logo: d.team && d.team.logo || '', live, next, past: past.slice(-3).reverse() });
  }
  const r = await get(`${ESPN}${s.path}/scoreboard`, 60);
  if (!r.ok) return bad('scores_down', 502);
  const d = await r.json();
  const games = (d.events || []).map(e => game(e)).slice(0, 12);
  return ok({ name: s.name, live: games.filter(g => g.state === 'in'), next: games.filter(g => g.state === 'pre'), past: games.filter(g => g.state === 'post') });
}

// ---------- Prices: stocks (Yahoo Finance's public chart data) and crypto (CoinGecko) ----------
export const COINS = { btc: 'bitcoin', eth: 'ethereum', sol: 'solana', doge: 'dogecoin', ada: 'cardano', xrp: 'ripple', ltc: 'litecoin', bnb: 'binancecoin', usdc: 'usd-coin', matic: 'matic-network', dot: 'polkadot', avax: 'avalanche-2' };
const RANGES = { '1d': ['1d', '5m'], '5d': ['5d', '30m'], '1m': ['1mo', '1d'], '6m': ['6mo', '1d'], '1y': ['1y', '1wk'] };
const thin = (pts, n = 60) => { if (pts.length <= n) return pts; const step = (pts.length - 1) / (n - 1); return Array.from({ length: n }, (_, i) => pts[Math.round(i * step)]); };
async function stock(sym, range, env) {
  const [rg, iv] = RANGES[range] || RANGES['1m'];
  const r = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${rg}&interval=${iv}&includePrePost=false`, range === '1d' ? 60 : 300);
  if (r.ok) {
    const d = await r.json(), res = d.chart && d.chart.result && d.chart.result[0];
    if (res) {
      const m = res.meta || {}, ts = res.timestamp || [], cl = (res.indicators.quote[0] || {}).close || [];
      const pts = thin(ts.map((t, i) => [t * 1000, cl[i]]).filter(p => p[1] != null).map(p => [p[0], +p[1].toFixed(4)]));
      const price = m.regularMarketPrice ?? (pts.length ? pts[pts.length - 1][1] : null);
      const base = range === '1d' ? (m.chartPreviousClose ?? m.previousClose) : (pts.length ? pts[0][1] : null);
      return { sym: sym.toUpperCase(), name: (m.shortName || m.longName || sym).slice(0, 40), price, change: price != null && base ? (price - base) / base * 100 : null, cur: m.currency || 'USD', open: m.marketState || '', pts };
    }
  }
  // Backup: Twelve Data, only if a free key has been added as the TWELVEDATA_KEY secret
  if (env && env.TWELVEDATA_KEY) {
    const tiv = { '1d': '5min', '5d': '30min', '1m': '1day', '6m': '1day', '1y': '1week' }[range] || '1day', size = { '1d': 78, '5d': 65, '1m': 22, '6m': 126, '1y': 52 }[range] || 22;
    const t = await (await get(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=${tiv}&outputsize=${size}&apikey=${env.TWELVEDATA_KEY}`, 300)).json();
    if (t && t.values) {
      const pts = thin(t.values.slice().reverse().map(v => [Date.parse(v.datetime), +(+v.close).toFixed(4)]));
      const price = pts[pts.length - 1][1], base = pts[0][1];
      return { sym: sym.toUpperCase(), name: (t.meta && t.meta.symbol) || sym, price, change: (price - base) / base * 100, cur: (t.meta && t.meta.currency) || 'USD', pts };
    }
  }
  return { sym: sym.toUpperCase(), error: 'not_found' };
}
async function coin(sym, range) {
  const id = COINS[sym.toLowerCase()] || sym.toLowerCase();
  const days = { '1d': 1, '5d': 5, '1m': 30, '6m': 180, '1y': 365 }[range] || 30;
  const r = await get(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}`, 300, { Accept: 'application/json' }).catch(() => null);
  if (!r || !r.ok) {
    // CoinGecko often turns away shared servers: use Yahoo's crypto prices (e.g. BTC-USD) instead
    const tick = (COINS[sym.toLowerCase()] ? sym : Object.keys(COINS).find(k => COINS[k] === id) || sym).toUpperCase();
    const y = await stock(`${tick}-USD`, range).catch(() => null);
    if (y && !y.error) return { ...y, sym: tick, name: id.replace(/-\d+$/, '').replace(/^\w/, c => c.toUpperCase()), crypto: true };
    return { sym: sym.toUpperCase(), error: r && r.status === 404 ? 'not_found' : 'busy' };
  }
  const d = await r.json(), pts = thin((d.prices || []).map(p => [p[0], +(+p[1]).toPrecision(6)]));
  if (!pts.length) return { sym: sym.toUpperCase(), error: 'not_found' };
  const price = pts[pts.length - 1][1], base = pts[0][1];
  return { sym: sym.toUpperCase(), name: id.replace(/-\d+$/, '').replace(/^\w/, c => c.toUpperCase()), price, change: (price - base) / base * 100, cur: 'USD', crypto: true, pts };
}
export async function getPrices(list, range, env) {
  const syms = (Array.isArray(list) ? list : String(list || '').split(/[,\s]+/)).map(s => String(s).trim()).filter(s => /^[A-Za-z0-9.^=-]{1,12}$/.test(s)).slice(0, 6);
  if (!syms.length) return bad('no_symbols');
  const items = await Promise.all(syms.map(s => (COINS[s.toLowerCase()] || /^(bitcoin|ethereum|solana|dogecoin)$/i.test(s) ? coin(s, range) : stock(s, range, env)).catch(() => ({ sym: s.toUpperCase(), error: 'busy' }))));
  return ok({ range: RANGES[range] ? range : '1m', items });
}

// ---------- Things of the day: space picture (NASA), word (Merriam-Webster), quote (ZenQuotes) ----------
export async function getDaily(kind, env) {
  if (kind === 'space') {
    const r = await get(`https://api.nasa.gov/planetary/apod?api_key=${env && env.NASA_KEY || 'DEMO_KEY'}&thumbs=true`, 3600).catch(() => null);
    if (!r || !r.ok) {
      // Backup: NASA's Image of the Day feed (no key needed)
      const f = await get('https://www.nasa.gov/feeds/iotd-feed/', 3600).catch(() => null);
      if (!f || !f.ok) return bad('nasa_down', 502);
      const x = await f.text(), it = parseNews(x, 1)[0], body = (x.match(/<item[\s\S]*?<\/item>/i) || [''])[0];
      const img = (body.match(/<enclosure[^>]+url=["']([^"']+)["']/i) || body.match(/<media:content[^>]+url=["']([^"']+)["']/i) || body.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] || '';
      if (!it) return bad('nasa_down', 502);
      return ok({ title: it.title, img: img.replace(/&amp;/g, '&'), link: it.link, text: it.about, by: 'NASA Image of the Day', date: it.when.slice(0, 10) });
    }
    const d = await r.json();
    return ok({ title: d.title, img: d.media_type === 'image' ? d.url : (d.thumbnail_url || ''), link: d.media_type === 'video' ? d.url : 'https://apod.nasa.gov/apod/astropix.html', text: String(d.explanation || '').slice(0, 600), by: d.copyright ? String(d.copyright).trim().slice(0, 60) : 'NASA', date: d.date });
  }
  if (kind === 'word') {
    const r = await get('https://www.merriam-webster.com/wotd/feed/rss2', 3600);
    if (!r.ok) return bad('word_down', 502);
    const x = await r.text(), it = parseNews(x, 1)[0];
    if (!it) return bad('word_down', 502);
    const body = (x.match(/<item[\s\S]*?<\/item>/i) || [''])[0], sum = (body.match(/<merriam:shortdef>([\s\S]*?)<\/merriam:shortdef>/i) || [])[1];
    const def = (sum || it.about || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/^.*?\bmeans\b\s*/i, '').trim();
    return ok({ title: it.title, text: def.slice(0, 220), link: it.link, by: 'Merriam-Webster' });
  }
  if (kind === 'quote') {
    const r = await get('https://zenquotes.io/api/today', 3600);
    if (!r.ok) return bad('quote_down', 502);
    const d = (await r.json())[0] || {};
    return ok({ text: String(d.q || '').slice(0, 300), by: String(d.a || '').slice(0, 60) });
  }
  return bad('bad_kind');
}
