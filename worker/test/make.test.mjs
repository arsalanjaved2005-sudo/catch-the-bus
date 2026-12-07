// Run: node --test test/   (no internet needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readMade, make } from '../src/make.js';

test('reads what the AI made', () => {
  const m = readMade('TITLE: GPA **calc**\nEMOJI: 🎓\nSIZE: 2 3\nSAY: I made a GPA calculator.\n<<<HTML\n```html\n<html><body><div id="a">hi</div><script>1</script></body></html>\n```\nHTML>>>');
  assert.equal(m.title, 'GPA calc'); assert.equal(m.w, 2); assert.equal(m.h, 3);
  assert.equal(m.html, '<div id="a">hi</div><script>1</script>');
});
test('no code means null', () => assert.equal(readMade('SAY: hi'), null));

test('make asks Claude with web search, and resumes a paused turn', async () => {
  const calls = [];
  const reply = (content, stop_reason = 'end_turn') => ({ content, stop_reason, usage: {} });
  const answers = [
    reply([{ type: 'server_tool_use', name: 'web_search', id: 's1', input: { query: 'coding courses near Seattle' } }], 'pause_turn'),
    reply([{ type: 'text', text: 'TITLE: Courses near me\nEMOJI: 📚\nSIZE: 4 2\nSAY: I looked up courses near you.\n<<<HTML\n<ul><li>Code camp</li></ul>\nHTML>>>' }])
  ];
  const stream = p => { calls.push(p); return { on() {}, finalMessage: async () => answers.shift() }; };
  const client = { messages: { stream }, beta: { messages: { stream } } };
  const r = await make({ mode: 'box', what: 'courses near me', where: { lat: 47.65, lon: -122.3, tz: 'America/Los_Angeles' }, look: { theme: 'pulse', dark: true } }, {}, client);
  assert.equal(r.status, 200);
  assert.equal(r.data.title, 'Courses near me');
  assert.match(r.data.html, /Code camp/);
  assert.equal(r.data.searched, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].model, 'claude-opus-5-5');
  assert.deepEqual(calls[0].fallbacks, 'default');
  assert.equal(calls[0].tools[0].type, 'web_search_20260209');
  assert.equal(calls[0].tools[0].user_location.timezone, 'America/Los_Angeles');
  assert.match(calls[0].messages[0].content, /lat 47\.65/);
  assert.equal(calls[1].messages[1].role, 'assistant');
});

test('courses near me always asks for a web search first', async () => {
  const calls = [];
  const stream = p => { calls.push(p); return { on() {}, finalMessage: async () => ({ stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: 'TITLE: x\nEMOJI: 📚\nSIZE: 4 2\nSAY: ok\n<<<HTML\n<div>x</div>\nHTML>>>' }] }) }; };
  const client = { messages: { stream }, beta: { messages: { stream } } };
  await make({ mode: 'page', what: 'courses near me', where: { lat: 47.6, lon: -122.3 } }, {}, client);
  assert.match(calls[0].messages[0].content, /use web_search FIRST/);
  await make({ mode: 'box', what: 'a GPA calculator' }, {}, client);
  assert.doesNotMatch(calls[1].messages[0].content, /use web_search FIRST/);
});

test('a small change uses the faster model and reports progress', async () => {
  const calls = [], said = [];
  const stream = p => { calls.push(p); let cb; return { on(_, f) { cb = f; }, finalMessage: async () => { cb({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'a\nb\n' } }); return { stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: 'TITLE: x\nEMOJI: 📚\nSIZE: 4 2\nSAY: ok\n<<<HTML\n<div>x</div>\nHTML>>>' }] }; } }; };
  const client = { messages: { stream }, beta: { messages: { stream } } };
  const env = { EDIT_MODEL: 'claude-sonnet-5-5' };
  await make({ mode: 'box', what: 'memo', html: '<div>old</div>', change: 'make it blue' }, env, client, p => said.push(p));
  assert.equal(calls[0].model, 'claude-sonnet-5-5');
  assert.match(said[0], /2 lines/);
  await make({ mode: 'box', what: 'a GPA calculator' }, env, client);
  assert.equal(calls[1].model, 'claude-opus-5-5');
});
