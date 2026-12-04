// Build together: friends edit the same app at the same time.
// One Room per invite code. It keeps the app (split into small pieces, one per box, page and setting)
// and passes every change to everyone else in the room straight away.
//
//   GET /room/CODE   (WebSocket)  ?name=Ali&color=%23ff5d8f&me=<device>&make=1
//
// Messages from a phone:  { t:'init', doc }      first copy of the app (only when the room is new)
//                         { t:'ops', ops }       pieces that changed: { key: value | null (deleted) }
//                         { t:'sel', box, page } which box this person is working on
// Messages to a phone:    { t:'hello', you, doc, people }   { t:'ops', ops, by }
//                         { t:'people', people }            { t:'sel', who, box, page }
//                         { t:'nope', why }   (no such room, room full, too big)
import { DurableObject } from 'cloudflare:workers';

const MAX_PEOPLE = 12;
const MAX_PIECE = 1_500_000;   // one piece (a box with a photo in it, say)
const MAX_APP = 12_000_000;    // the whole app
const KEEP_DAYS = 60;          // a room nobody opens for 60 days is cleared away
const KEY = /^(app:[a-zA-Z0-9_]{1,30}|scr:[a-zA-Z0-9_-]{1,40}|sec:[a-zA-Z0-9_-]{1,40}|screens)$/;

export class Room extends DurableObject {
  async fetch(req) {
    const url = new URL(req.url);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const p = {
      id: crypto.randomUUID().slice(0, 8),
      name: String(url.searchParams.get('name') || 'Friend').replace(/[<>]/g, '').trim().slice(0, 20) || 'Friend',
      color: /^#[0-9a-f]{6}$/i.test(url.searchParams.get('color') || '') ? url.searchParams.get('color') : '#2f5bea',
      me: String(url.searchParams.get('me') || '').slice(0, 40),
      box: null, page: null
    };
    this.ctx.acceptWebSocket(server);
    const doc = await this.load();
    const make = url.searchParams.get('make') === '1';
    const people = this.people();
    if (!doc && !make) { server.send(JSON.stringify({ t: 'nope', why: 'gone' })); server.close(1000, 'gone'); }
    else if (people.length >= MAX_PEOPLE && !people.some(x => x.me && x.me === p.me)) { server.send(JSON.stringify({ t: 'nope', why: 'full' })); server.close(1000, 'full'); }
    else {
      server.serializeAttachment(p);
      server.send(JSON.stringify({ t: 'hello', you: p.id, doc, people: this.people() }));
      this.tell({ t: 'people', people: this.people() }, server);
      await this.ctx.storage.setAlarm(Date.now() + KEEP_DAYS * 864e5);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async load() {
    const m = await this.ctx.storage.list({ prefix: 'd/' });
    if (!m.size) return null;
    const doc = {}; for (const [k, v] of m) doc[k.slice(2)] = v;
    return doc;
  }

  people() {
    return this.ctx.getWebSockets().map(ws => ws.deserializeAttachment()).filter(Boolean)
      .map(({ id, name, color, box, page }) => ({ id, name, color, box, page }));
  }

  tell(msg, skip) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) if (ws !== skip && ws.deserializeAttachment()) { try { ws.send(s); } catch {} }
  }

  // Keep only pieces that look right, so nobody can fill the room with junk.
  clean(ops) {
    const out = {};
    if (!ops || typeof ops !== 'object') return out;
    for (const [k, v] of Object.entries(ops).slice(0, 2000)) {
      if (!KEY.test(k)) continue;
      if (v === null) { out[k] = null; continue; }
      if (JSON.stringify(v).length > MAX_PIECE) continue;
      out[k] = v;
    }
    return out;
  }

  async save(ops) {
    const put = {}, del = [];
    for (const [k, v] of Object.entries(ops)) v === null ? del.push('d/' + k) : (put['d/' + k] = v);
    for (let i = 0; i < del.length; i += 128) await this.ctx.storage.delete(del.slice(i, i + 128));
    const keys = Object.keys(put);
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.put(Object.fromEntries(keys.slice(i, i + 128).map(k => [k, put[k]])));
  }

  async webSocketMessage(ws, raw) {
    const p = ws.deserializeAttachment(); if (!p) return;
    if (typeof raw !== 'string' || raw.length > MAX_APP) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'ping') return ws.send('{"t":"pong"}');
    if (m.t === 'sel') {
      p.box = typeof m.box === 'string' ? m.box.slice(0, 40) : null; p.page = typeof m.page === 'string' ? m.page.slice(0, 40) : null;
      ws.serializeAttachment(p);
      return this.tell({ t: 'sel', who: p.id, box: p.box, page: p.page }, ws);
    }
    if (m.t === 'init') {
      const doc = await this.load();
      if (doc) return ws.send(JSON.stringify({ t: 'hello', you: p.id, doc, people: this.people() })); // someone was quicker: take theirs
      const ops = this.clean(m.doc); if (!Object.keys(ops).length) return;
      await this.save(ops);
      return this.tell({ t: 'ops', ops, by: p.id }, ws);
    }
    if (m.t === 'ops') {
      const ops = this.clean(m.ops); if (!Object.keys(ops).length) return;
      if (raw.length > 200_000) { // only add things up when a big change comes in
        const doc = (await this.load()) || {}; Object.assign(doc, ops);
        if (JSON.stringify(doc).length > MAX_APP) return ws.send(JSON.stringify({ t: 'nope', why: 'big' }));
      }
      await this.save(ops);
      this.tell({ t: 'ops', ops, by: p.id }, ws);
    }
  }

  async webSocketClose(ws) { this.gone(ws); try { ws.close(); } catch {} }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) { try { ws.serializeAttachment(null); } catch {} this.tell({ t: 'people', people: this.people().filter(x => x.id !== ws.deserializeAttachment?.()?.id) }, ws); }

  async alarm() {
    if (this.ctx.getWebSockets().length) return this.ctx.storage.setAlarm(Date.now() + KEEP_DAYS * 864e5);
    await this.ctx.storage.deleteAll();
  }
}
