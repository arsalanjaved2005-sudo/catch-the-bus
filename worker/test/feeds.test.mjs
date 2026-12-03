// Run: node --test test/   (no internet needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNews, parseCalendar, canvasLink } from '../src/feeds.js';

const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:icalendar-ruby',
  'BEGIN:VEVENT', 'DTSTART:20261205T075900Z', 'SUMMARY:Lab 5: Enzymes \\, part 2 [BIO 180 A Au 26: Introductory Biolog',
  ' y]', 'UID:event-assignment-111', 'URL:https://canvas.uw.edu/courses/1/assignments/111', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261204', 'SUMMARY:No class [MATH 126 B]', 'UID:event-calendar-event-9', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART:20250101T000000Z', 'SUMMARY:Old thing [X]', 'UID:event-assignment-1', 'END:VEVENT',
  'END:VCALENDAR'
].join('\r\n');

test('reads a Canvas calendar', () => {
  const ev = parseCalendar(ICS, new Date('2026-12-03T00:00:00Z'), new Date('2026-12-20T00:00:00Z'));
  assert.equal(ev.length, 2);
  assert.equal(ev[0].title, 'No class');
  assert.equal(ev[0].allDay, true);
  assert.equal(ev[1].title, 'Lab 5: Enzymes , part 2');
  assert.equal(ev[1].course, 'BIO 180 A Au 26');
  assert.equal(ev[1].kind, 'due');
  assert.equal(ev[1].when, '2026-12-05T07:59:00Z');
  assert.equal(ev[1].link, 'https://canvas.uw.edu/courses/1/assignments/111');
});

test('only real Canvas calendar links get through', () => {
  assert.equal(canvasLink('webcal://canvas.uw.edu/feeds/calendars/user_AbC123.ics'), 'https://canvas.uw.edu/feeds/calendars/user_AbC123.ics');
  assert.equal(canvasLink(' https://canvas.uw.edu/feeds/calendars/user_AbC123.ics?x=1 '), 'https://canvas.uw.edu/feeds/calendars/user_AbC123.ics');
  for (const bad of ['http://canvas.uw.edu/feeds/calendars/user_a.ics', 'https://evil.com/other.ics', 'https://127.0.0.1/feeds/calendars/a.ics',
    'https://x.com:8443/feeds/calendars/a.ics', 'https://a@x.com/feeds/calendars/a.ics', 'https://x.com/feeds/calendars/../a.ics', 'nonsense'])
    assert.equal(canvasLink(bad), '', bad);
});

test('reads RSS and Atom headlines', () => {
  const rss = `<rss><channel><title>Feed</title><item><title><![CDATA[Aid reaches families &amp; kids]]></title><link>https://news.un.org/a</link><pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;Food arrives.&lt;/p&gt;</description></item><item><title>No link</title></item></channel></rss>`;
  const a = parseNews(rss);
  assert.deepEqual(a.map(x => x.title), ['Aid reaches families & kids']);
  assert.equal(a[0].when, '2026-12-03T10:00:00.000Z');
  assert.equal(a[0].about, 'Food arrives.');
  const atom = `<feed><entry><title>Huskies win</title><link rel="alternate" href="https://www.washington.edu/news/x"/><updated>2026-12-02T08:00:00Z</updated></entry></feed>`;
  assert.equal(parseNews(atom)[0].link, 'https://www.washington.edu/news/x');
});
