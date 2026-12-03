// Checks every live source with the real internet. Run: node test/live-feeds.mjs
// News topics must work. The other sources are checked too and reported; a source marked [must] fails the run.
import { NEWS, getNews } from '../src/feeds.js';
import { SPORTS, getFeed, getTopic, getSports, getPrices, getDaily } from '../src/more.js';

let bad = 0;
const line = (good, must, label, text) => { console.log(`${good ? 'ok ' : must ? 'BAD' : 'warn'} ${label.padEnd(22)} ${text}`); if (!good && must) bad++; };
const check = async (label, must, fn, judge) => {
  try { const r = await fn(); const [good, text] = judge(r); line(good, must, label, `${r.status} ${text}`); }
  catch (e) { line(false, must, label, 'error ' + e.message); }
};

for (const topic of Object.keys(NEWS)) await check('news ' + topic, true, () => getNews(topic), r => [r.data.items && r.data.items.length >= 3, (r.data.items || []).length + ' headlines · ' + ((r.data.items || [])[0] || {}).title]);

for (const link of ['https://www.youtube.com/@NASA', 'https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ', 'https://www.washington.edu/news/', 'https://feeds.npr.org/510289/podcast.xml'])
  await check('feed ' + link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 17), true, () => getFeed(link), r => [r.data.items && r.data.items.length >= 1, `${r.data.name || r.data.error} · ${((r.data.items || [])[0] || {}).title || ''}`]);

for (const q of ['La Liga', 'Pakistan cricket']) await check('topic ' + q, true, () => getTopic(q), r => [r.status === 200 && r.data.items.length >= 3 && r.data.items.every(i => /^https?:/.test(i.link)), r.data.items ? r.data.items.slice(0, 2).map(i => i.title.slice(0, 50) + ' <' + i.link.slice(0, 40) + '>').join(' · ') : r.data.error]);
for (const key of Object.keys(SPORTS)) await check('sports ' + key, ['seahawks', 'nba', 'laliga', 'barcelona', 'cricket'].includes(key), () => getSports(key), r => [r.status === 200 && (r.data.past.length + r.data.next.length + r.data.live.length) > 0,
  r.data.error || `${r.data.name} ${r.data.record || ''} · live ${r.data.live.length} next ${r.data.next.length} past ${r.data.past.length} · ${JSON.stringify((r.data.past[0] || r.data.next[0] || {}).teams?.map(t => t.abbr + ' ' + t.score))}`]);

await check('prices stocks', true, () => getPrices(['AAPL', 'MSFT', 'NVDA'], '1m', {}), r => [r.data.items && r.data.items.every(i => i.price && i.pts.length > 10), (r.data.items || []).map(i => `${i.sym} ${i.price ?? i.error} ${i.pts ? i.pts.length + 'pts' : ''}`).join(' · ')]);
await check('prices 1 day', true, () => getPrices(['SPY'], '1d', {}), r => [r.data.items && r.data.items[0].pts && r.data.items[0].pts.length > 5, (r.data.items || []).map(i => `${i.sym} ${i.price ?? i.error} ${i.change?.toFixed?.(2)}%`).join('')]);
await check('feed reddit (often blocked)', false, () => getFeed('reddit.com/r/udub'), r => [r.data.items && r.data.items.length, r.data.error || r.data.name]);
await check('prices crypto', false, () => getPrices(['BTC', 'ETH'], '5d', {}), r => [r.data.items && r.data.items.every(i => i.price), (r.data.items || []).map(i => `${i.sym} ${i.price ?? i.error}`).join(' · ')]);
// Cloudflare is often turned away by CoinGecko, so the Yahoo backup for crypto must work
{ const realFetch = globalThis.fetch; globalThis.fetch = (u, o) => String(u).includes('coingecko') ? Promise.resolve(new Response('busy', { status: 429 })) : realFetch(u, o);
  await check('crypto backup (Yahoo)', true, () => getPrices(['BTC', 'ETH'], '1d', {}), r => [r.data.items && r.data.items.every(i => i.price && i.crypto && i.pts.length > 5), (r.data.items || []).map(i => `${i.sym} ${i.price ?? i.error}`).join(' · ')]);
  globalThis.fetch = realFetch; }

for (const what of ['space', 'word', 'quote']) await check('daily ' + what, true, () => getDaily(what, {}), r => [r.status === 200 && (r.data.title || r.data.text), r.data.error || `${r.data.title || ''} · ${(r.data.text || '').slice(0, 60)} ${r.data.img ? '· img ok' : ''}`]);

process.exit(bad ? 1 : 0);
