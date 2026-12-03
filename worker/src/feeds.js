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
    if (!title || !/^https?:\/\//.test(link)) continue;
    out.push({ title: title.slice(0, 200), link: link.slice(0, 500), when: Number.isFinite(t) ? new Date(t).toISOString() : '', about });
    if (out.length >= max) break;
  }
  return out;
}

// A Canvas calendar link, cleaned up. Returns a https URL string, or '' if it isn't one.
export function canvasLink(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith('webcal://')) s = 'https://' + s.slice(9);
  let u; try { u = new URL(s); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return '';
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return '';
  if (!/^\/feeds\/calendars\/[\w-]+\.ics$/i.test(u.pathname)) return '';
  return `https://${u.hostname}${u.pathname}`;
}

// iCalendar date -> { iso, allDay }. Times with a TZID are read as Pacific-ish local time is unknown here,
// so they are returned without a zone and the phone reads them as its own local time.
function icsDate(key, val) {
  const allDay = /VALUE=DATE(?!-)/i.test(key) || /^\d{8}$/.test(val);
  const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', se = '00', z] = m;
  if (allDay) return { iso: `${y}-${mo}-${d}`, allDay: true };
  return { iso: `${y}-${mo}-${d}T${h}:${mi}:${se}${z ? 'Z' : ''}`, allDay: false };
}
const icsText = s => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

// Canvas .ics text -> events between `from` and `to` (Dates), soonest first.
export function parseCalendar(ics, from, to, max = 40) {
  const lines = String(ics || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [];
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (line === 'END:VEVENT') {
      if (ev && ev.title && ev.start) {
        const t = ev.start.allDay ? new Date(ev.start.iso + 'T23:59:00') : new Date(ev.start.iso);
        if (t >= from && t <= to) {
          // Canvas puts the class in square brackets at the end: "Lab 5 [BIO 180 A Au 26: Intro Biology]"
          const m = ev.title.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
          const course = m ? m[2].replace(/:.*$/, '').trim() : '';
          out.push({ title: (m ? m[1] : ev.title).slice(0, 160), course: course.slice(0, 40), when: ev.start.iso, allDay: ev.start.allDay, link: ev.link || '', kind: /assignment/i.test(ev.uid || '') ? 'due' : 'event' });
        }
      }
      ev = null; continue;
    }
    if (!ev) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const key = line.slice(0, i), val = line.slice(i + 1), name = key.split(';')[0].toUpperCase();
    if (name === 'SUMMARY') ev.title = icsText(val);
    else if (name === 'DTSTART') ev.start = icsDate(key, val);
    else if (name === 'URL') ev.link = /^https:\/\//.test(val) ? val.trim() : '';
    else if (name === 'UID') ev.uid = val;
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
export async function getCanvas(raw) {
  const url = canvasLink(raw);
  if (!url) return { status: 400, data: { error: 'bad_link' } };
  const r = await fetch(url, { headers: UA, redirect: 'follow', cf: { cacheTtl: 0, cacheEverything: false } });
  if (r.status === 404 || r.status === 401 || r.status === 403) return { status: 404, data: { error: 'link_dead' } };
  if (!r.ok) return { status: 502, data: { error: 'canvas_down' } };
  const text = (await r.text()).slice(0, 4000000);
  if (!/BEGIN:VCALENDAR/.test(text)) return { status: 404, data: { error: 'link_dead' } };
  const now = Date.now();
  return { status: 200, data: { items: parseCalendar(text, new Date(now - 864e5), new Date(now + 15 * 864e5)) } };
}
