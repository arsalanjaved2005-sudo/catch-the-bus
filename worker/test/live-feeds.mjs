// Checks every news topic with the real feeds (needs the internet). Run: node test/live-feeds.mjs
import { NEWS, getNews } from '../src/feeds.js';
let bad = 0;
for (const topic of Object.keys(NEWS)) {
  try {
    const r = await getNews(topic);
    const n = r.data.items ? r.data.items.length : 0;
    console.log(`${n >= 3 ? 'ok ' : 'BAD'} ${topic.padEnd(9)} ${r.status} ${n} headlines  ${n ? '· ' + r.data.items[0].title : r.data.error}`);
    if (n < 3) bad++;
  } catch (e) { console.log(`BAD ${topic} ${e.message}`); bad++; }
}
process.exit(bad ? 1 : 0);
