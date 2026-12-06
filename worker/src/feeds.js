// Personal dashboard data: a student's Canvas calendar link and news headlines.
// The server only passes these through: nothing is saved, and the Canvas link is never logged or cached.

// News topics a student can pick. Only these feeds can be fetched (so the server can't be used to fetch anything else).
export const NEWS = {
  humanity: { name: 'Humanity', url: 'https://news.un.org/feed/subscribe/en/news/topic/humanitarian-aid/feed/rss.xml', src: 'UN News' },
  world: { name: 'World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', src: 'BBC' },
  us: { name: 'US', url: 'https://feeds.npr.org/1001/rss.xml', src: 'NPR' },
  tech: { name: 'Tech', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', src: 'BBC' },
  science: { name: 'Science', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', src: 'BBC' },
  climate: { name: 'Climate', url: 'https://news.un.org/feed/subscribe/en/news/topic/climate-change/feed/rss.xml', src: 'UN News' },
  health: { name: 'Health', url: 'https://news.un.org/feed/subscribe/en/news/topic/health/feed/rss.xml', src: 'UN News' },
  uw: { name: 'UW', url: 'https://www.washington.edu/news/feed/', src: 'UW News' }
};

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const unent = s => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z0-9#]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const strip = s => unent(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : ''; };

// RSS or Atom text -> [{ title, link, when, about }]
export function parseNews(xml, max = 8) {
  const out = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    const title = strip(tag(b, 'title'));
    let link = strip(tag(b, 'link'));
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? unent(m[1]) : ''; }
    const date = strip(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const t = Date.parse(date);
    const about = strip(tag(b, 'description') || tag(b, 'summary')).slice(0, 220);
    // A picture for the post: media tags, an image enclosure, or the first <img> in the text (Pinterest, blogs)
    const pic = (b.match(/<media:(?:thumbnail|content)[^>]+url="([^"]+)"/i) || b.match(/<enclosure[^>]+url="([^"]+\.(?:jpe?g|png|gif|webp)[^"]*)"/i) || unent(b).match(/<img[^>]+src="([^"]+)"/i) || [])[1];
    const img = pic && /^https:\/\//.test(unent(pic)) ? unent(pic).slice(0, 500) : '';
    if (!title || !/^https?:\/\//.test(link)) continue;
    out.push({ title: title.slice(0, 200), link: link.slice(0, 500), when: Number.isFinite(t) ? new Date(t).toISOString() : '', about, ...(img && { img }) });
    if (out.length >= max) break;
  }
  return out;
}

// A private calendar link (Canvas, Google, Outlook, iCloud), cleaned up. Returns a https URL string, or '' if it isn't one.
// Only calendar-shaped links get through, so the server can't be used to fetch anything else.
export function calLink(raw) {
  let s = String(raw || '').trim();
  if (/^webcals?:\/\//i.test(s)) s = 'https://' + s.replace(/^webcals?:\/\//i, '');
  let u; try { u = new URL(s); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return '';
  const h = u.hostname.toLowerCase(), p = u.pathname;
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) || p.includes('..')) return '';
  const ok =
    /^\/feeds\/calendars\/[\w-]+\.ics$/i.test(p) || // Canvas (any school)
    (h === 'calendar.google.com' && /^\/calendar\/ical\/[^/]+\/[^/]+\/[\w-]+\.ics$/i.test(p)) ||
    (/^outlook\.(office365|office|live)\.com$/.test(h) && /^\/owa\/calendar\/[^?#]+\.ics$/i.test(p)) ||
    (/^p\d+-(caldav|calendars)\.icloud\.com$/.test(h) && /^\/published\/\d\/[\w-]+$/.test(p));
  if (!ok) return '';
  return `https://${h}${p}`;
}
export const canvasLink = raw => { const u = calLink(raw); return /\/feeds\/calendars\//.test(u) ? u : ''; };

// iCalendar date -> { iso, allDay }. Times with a zone name are returned without a zone,
// so the phone reads them as its own local time (right for students in the same time zone).
function icsDate(key, val) {
  const allDay = /VALUE=DATE(?!-)/i.test(key) || /^\d{8}$/.test(val);
  const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', se = '00', z] = m;
  if (allDay) return { iso: `${y}-${mo}-${d}`, allDay: true };
  return { iso: `${y}-${mo}-${d}T${h}:${mi}:${se}${z ? 'Z' : ''}`, allDay: false };
}
const icsText = s => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
// Moves an iso date/time by whole days or months, keeping the same clock time.
function shift(iso, days, months = 0) {
  const t = iso.length === 10 ? iso + 'T00:00:00' : iso, z = t.endsWith('Z');
  const d = new Date(z ? t : t + 'Z');
  if (months) d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() + days);
  const out = d.toISOString().slice(0, 19);
  return iso.length === 10 ? out.slice(0, 10) : out + (z ? 'Z' : '');
}
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dow = iso => new Date((iso.length === 10 ? iso + 'T12:00:00' : iso.slice(0, 19)) + 'Z').getUTCDay();
// Every start time of a repeating event (FREQ DAILY / WEEKLY / MONTHLY / YEARLY, INTERVAL, BYDAY, COUNT, UNTIL) up to `to`.
function repeats(start, rule, toIso, cap = 400) {
  const r = Object.fromEntries(rule.split(';').map(x => x.split('=')));
  const n = Math.max(1, parseInt(r.INTERVAL, 10) || 1), count = parseInt(r.COUNT, 10) || 0;
  const until = r.UNTIL ? icsDate('', r.UNTIL).iso : '';
  const out = [];
  const push = iso => { if (until && iso.slice(0, 10) > until.slice(0, 10)) return false; if (iso.slice(0, 10) > toIso.slice(0, 10)) return false; out.push(iso); return !(count && out.length >= count) && out.length < cap; };
  if (r.FREQ === 'WEEKLY') {
    const days = (r.BYDAY ? r.BYDAY.split(',').map(d => DAYS.indexOf(d.slice(-2))) : [dow(start)]).filter(d => d >= 0).sort();
    let week = shift(start, -dow(start)); // Sunday of the first week
    for (let i = 0; i < 520; i++, week = shift(week, 7 * n)) {
      for (const d of days) { const iso = shift(week, d); if (iso < start) continue; if (!push(iso)) return out; }
    }
    return out;
  }
  const step = { DAILY: [n, 0], MONTHLY: [0, n], YEARLY: [0, 12 * n] }[r.FREQ];
  if (!step) return [start];
  for (let i = 0, iso = start; i < 1000; i++, iso = shift(start, step[0] * i, step[1] * i)) if (!push(iso)) return out;
  return out;
}

// Calendar .ics text -> events between `from` and `to` (Dates), soonest first. Repeating events are spread out.
export function parseCalendar(ics, from, to, max = 60) {
  const lines = String(ics || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const evs = [], moved = new Set();
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = { ex: [] }; continue; }
    if (line === 'END:VEVENT') { if (ev && ev.title && ev.start) { evs.push(ev); if (ev.recId) moved.add(ev.uid + '|' + ev.recId); } ev = null; continue; }
    if (!ev) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const key = line.slice(0, i), val = line.slice(i + 1), name = key.split(';')[0].toUpperCase();
    if (name === 'SUMMARY') ev.title = icsText(val);
    else if (name === 'DTSTART') ev.start = icsDate(key, val);
    else if (name === 'DTEND') ev.end = icsDate(key, val);
    else if (name === 'URL') ev.link = /^https:\/\//.test(val) ? val.trim() : '';
    else if (name === 'UID') ev.uid = val;
    else if (name === 'LOCATION') ev.where = icsText(val).slice(0, 80);
    else if (name === 'RRULE') ev.rule = val;
    else if (name === 'EXDATE') for (const v of val.split(',')) { const d = icsDate(key, v); if (d) ev.ex.push(d.iso.slice(0, 16)); }
    else if (name === 'RECURRENCE-ID') { const d = icsDate(key, val); if (d) ev.recId = d.iso.slice(0, 16); }
    else if (name === 'STATUS' && /CANCELLED/i.test(val)) ev.cancelled = true;
  }
  const toIso = to.toISOString(), out = [];
  const len = e => e.end && !e.start.allDay ? (new Date(e.end.iso) - new Date(e.start.iso)) : 0;
  for (const e of evs) {
    if (e.cancelled) continue;
    const starts = e.rule && !e.recId ? repeats(e.start.iso, e.rule, toIso) : [e.start.iso];
    const m = e.title.match(/^(.*?)\s*\[([^\]]+)\]\s*$/); // Canvas: "Lab 5 [BIO 180 A Au 26: Intro Biology]"
    for (const iso of starts) {
      if (e.ex.includes(iso.slice(0, 16)) || (!e.recId && moved.has(e.uid + '|' + iso.slice(0, 16)))) continue;
      const t = e.start.allDay ? new Date(iso + 'T23:59:00') : new Date(iso);
      if (t < from || t > to) continue;
      const end = len(e) ? new Date(t.getTime() + len(e)) : null;
      out.push({ title: (m ? m[1] : e.title).slice(0, 160), course: m ? m[2].replace(/:.*$/, '').trim().slice(0, 40) : '', when: iso, allDay: e.start.allDay,
        end: end && !iso.endsWith('Z') ? end.toISOString().slice(0, 19) : end ? end.toISOString().slice(0, 19) + 'Z' : '', where: e.where || '', link: e.link || '',
        kind: /assignment/i.test(e.uid || '') ? 'due' : 'event' });
    }
  }
  out.sort((a, b) => (a.when < b.when ? -1 : 1));
  return out.slice(0, max);
}

const UA = { 'User-Agent': 'AppBuilder-Dashboard/1.0', Accept: 'application/rss+xml, application/xml, text/xml, text/calendar, */*' };

// News for one topic. Cached at the edge for 10 minutes (it's public).
export async function getNews(topic) {
  const f = NEWS[topic]; if (!f) return { status: 400, data: { error: 'bad_topic' } };
  const r = await fetch(f.url, { headers: UA, cf: { cacheTtl: 600, cacheEverything: true } });
  if (!r.ok) return { status: 502, data: { error: 'feed_down' } };
  const text = (await r.text()).slice(0, 600000);
  return { status: 200, data: { topic, name: f.name, source: f.src, items: parseNews(text) } };
}

// A student's Canvas calendar: what's due from yesterday to two weeks out. Never cached, never stored.
export async function getCanvas(raw, cal = false) {
  const url = cal ? calLink(raw) : canvasLink(raw);
  if (!url) return { status: 400, data: { error: 'bad_link' } };
  const r = await fetch(url, { headers: UA, redirect: 'follow', cf: { cacheTtl: 0, cacheEverything: false } });
  if (r.status === 404 || r.status === 401 || r.status === 403) return { status: 404, data: { error: 'link_dead' } };
  if (!r.ok) return { status: 502, data: { error: 'canvas_down' } };
  const text = (await r.text()).slice(0, 4000000);
  if (!/BEGIN:VCALENDAR/.test(text)) return { status: 404, data: { error: 'link_dead' } };
  const now = Date.now();
  return { status: 200, data: { items: parseCalendar(text, new Date(now - 864e5), new Date(now + 15 * 864e5)) } };
}
