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

import { calLink } from '../src/feeds.js';
import { publicUrl, feedUrlFor } from '../src/more.js';

test('Google, Outlook and iCloud calendar links get through, others do not', () => {
  assert.equal(calLink('https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc123/basic.ics'), 'https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc123/basic.ics');
  assert.equal(calLink('https://outlook.office365.com/owa/calendar/abc@uw.edu/def/calendar.ics'), 'https://outlook.office365.com/owa/calendar/abc@uw.edu/def/calendar.ics');
  assert.equal(calLink('webcal://p42-caldav.icloud.com/published/2/MTIzNDU2'), 'https://p42-caldav.icloud.com/published/2/MTIzNDU2');
  assert.equal(calLink('https://calendar.google.com/evil'), '');
  assert.equal(calLink('https://example.com/calendar.ics'), '');
});

test('repeating classes are spread out, skipped days and moved classes respected', () => {
  const ics = ['BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'UID:cse142', 'SUMMARY:CSE 142 lecture', 'LOCATION:Kane Hall 130', 'DTSTART;TZID=America/Los_Angeles:20261130T103000', 'DTEND;TZID=America/Los_Angeles:20261130T112000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20261211T235959Z', 'EXDATE;TZID=America/Los_Angeles:20261204T103000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:cse142', 'RECURRENCE-ID;TZID=America/Los_Angeles:20261207T103000', 'SUMMARY:CSE 142 review', 'DTSTART;TZID=America/Los_Angeles:20261207T130000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:gym', 'SUMMARY:Gym', 'DTSTART:20261201T150000', 'RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const ev = parseCalendar(ics, new Date('2026-12-01T00:00:00Z'), new Date('2026-12-15T00:00:00Z'));
  const lec = ev.filter(e => e.title === 'CSE 142 lecture').map(e => e.when);
  assert.deepEqual(lec, ['2026-12-02T10:30:00', '2026-12-09T10:30:00', '2026-12-11T10:30:00']);
  assert.equal(ev.find(e => e.title === 'CSE 142 review').when, '2026-12-07T13:00:00');
  assert.equal(ev.find(e => e.title === 'CSE 142 lecture').where, 'Kane Hall 130');
  assert.deepEqual(ev.filter(e => e.title === 'Gym').map(e => e.when), ['2026-12-01T15:00:00', '2026-12-03T15:00:00', '2026-12-05T15:00:00']);
});

test('feed links: public sites only, known sites turned into their feeds', () => {
  assert.equal(publicUrl('http://127.0.0.1/x'), null);
  assert.equal(publicUrl('https://localhost/x'), null);
  assert.equal(publicUrl('https://example.com:8080/x'), null);
  assert.equal(feedUrlFor(publicUrl('reddit.com/r/udub')), 'https://www.reddit.com/r/udub/.rss');
  assert.equal(feedUrlFor(publicUrl('https://www.pinterest.com/marthastewart/')), 'https://www.pinterest.com/marthastewart/feed.rss');
  assert.equal(feedUrlFor(publicUrl('pinterest.ca/marthastewart/cakes/')), 'https://www.pinterest.com/marthastewart/cakes.rss');
  assert.equal(parseNews('<item><title>Cake</title><link>https://www.pinterest.com/pin/1/</link><description>&lt;a href="x"&gt;&lt;img src="https://i.pinimg.com/236x/a.jpg"&gt;&lt;/a&gt;Cake</description></item>')[0].img, 'https://i.pinimg.com/236x/a.jpg');
  assert.equal(feedUrlFor(publicUrl('https://www.youtube.com/channel/UCsooa4yRKGN_zEE8iknghZA')), 'https://www.youtube.com/feeds/videos.xml?channel_id=UCsooa4yRKGN_zEE8iknghZA');
});
