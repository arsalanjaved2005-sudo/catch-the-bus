// Temporary: see what ESPN and feed sites return from a GitHub runner
const H = { 'User-Agent': 'Mozilla/5.0 (dashboard check)' };
const j = async u => { try { const r = await fetch(u, { headers: H, signal: AbortSignal.timeout(15000) }); const t = await r.text(); return [r.status, t]; } catch (e) { return [0, String(e)]; } };
const E = 'https://site.api.espn.com/apis/site/v2/sports/';
for (const p of ['soccer/esp.1', 'soccer/ger.1', 'soccer/ita.1', 'soccer/fra.1', 'soccer/uefa.champions', 'soccer/fifa.world', 'basketball/mens-college-basketball', 'racing/f1', 'tennis/atp', 'golf/pga', 'mma/ufc', 'cricket/8048', 'cricket/23', 'rugby/164205']) {
  const [s, t] = await j(E + p + '/scoreboard');
  let info = t.slice(0, 120);
  try { const d = JSON.parse(t); const e = (d.events || [])[0]; info = `${d.leagues && d.leagues[0] && d.leagues[0].name} events=${(d.events || []).length} first=${e && e.name} comps=${e && e.competitions && e.competitions[0] && (e.competitions[0].competitors || []).length}`; } catch {}
  console.log('SB', p, s, info);
}
for (const p of ['soccer/esp.1/teams/83/schedule', 'soccer/esp.1/teams/86/schedule', 'soccer/eng.1/teams/359/schedule']) {
  const [s, t] = await j(E + p); let info = t.slice(0, 100);
  try { const d = JSON.parse(t); info = `${d.team && d.team.displayName} events=${(d.events || []).length} rec=${d.team && d.team.recordSummary}`; } catch {}
  console.log('TEAM', p, s, info);
}
for (const u of ['https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket&lang=en&region=us', 'https://site.api.espn.com/apis/site/v2/sports/cricket/scoreboard', 'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=soccer&league=esp.1']) {
  const [s, t] = await j(u); console.log('HDR', u, s, t.length);
  try {
    const d = JSON.parse(t);
    for (const sp of d.sports || []) for (const lg of sp.leagues || []) {
      console.log('  league', lg.id, lg.slug, lg.name, 'events', (lg.events || []).length);
      for (const e of (lg.events || []).slice(0, 3)) console.log('    ev', JSON.stringify({ name: e.name, date: e.date, status: e.status, fullStatus: e.fullStatus && e.fullStatus.type && e.fullStatus.type.state, summary: e.summary, comps: (e.competitors || []).map(c => [c.displayName, c.abbreviation, c.score, c.homeAway, c.winner, c.logo && 1]) }).slice(0, 600));
    }
    if (!d.sports) console.log('  keys', Object.keys(d).join(','), t.slice(0, 300));
  } catch (e) { console.log('  nojson', t.slice(0, 200)); }
}
for (const u of ['https://www.espncricinfo.com/rss/content/story/feeds/0.xml', 'https://www.espn.com/espn/rss/soccer/news', 'https://www.espn.com/espn/rss/news', 'https://feeds.bbci.co.uk/sport/cricket/rss.xml', 'https://feeds.bbci.co.uk/sport/football/european/rss.xml', 'https://www.skysports.com/rss/12040', 'https://www.theguardian.com/football/laligafootball/rss', 'https://www.theguardian.com/sport/cricket/rss', 'https://www.espn.com/espn/rss/nba/news', 'https://www.espn.com/espn/rss/nfl/news', 'https://www.dawn.com/feeds/sport', 'https://www.geo.tv/rss/1/6', 'https://www.pcb.com.pk/rss', 'https://news.google.com/rss/search?q=La+Liga&hl=en-US&gl=US&ceid=US:en', 'https://news.google.com/rss/search?q=Pakistan+cricket&hl=en-US&gl=US&ceid=US:en', 'https://www.bing.com/news/search?q=Pakistan+cricket&format=rss']) {
  const [s, t] = await j(u); console.log('RSS', u, s, t.length, (t.match(/<item|<entry/g) || []).length, (t.match(/<title>(?:<!\[CDATA\[)?([^<\]]+)/g) || []).slice(1, 3).join(' | ').slice(0, 150));
}
