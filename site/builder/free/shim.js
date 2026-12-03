// Free design: the widget files (widgets.js, games.js, live.js, personal.js, mystuff.js) were written for the
// main builder and call a few of its helpers when a widget runs. These are the same helpers, for this editor.
// free.js fills in FREE.find / FREE.save / FREE.checkpoint / FREE.toast once it starts.
'use strict';
var FREE = { find: () => null, save() {}, checkpoint() {}, toast() {} };
const coarse = matchMedia('(pointer:coarse)').matches;
const TAP = coarse ? 'Tap' : 'Click';
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function uidF() { return Math.random().toString(36).slice(2, 9); }
function findSec(id) { return FREE.find(id); }
function save() { FREE.save(); }
function checkpoint() { FREE.checkpoint(); }
function toast(m) { FREE.toast(m); }
function markDid() {}
function locate(cb) {
  if (!navigator.geolocation) return toast("This device can't share its location.");
  navigator.geolocation.getCurrentPosition(p => cb([p.coords.latitude, p.coords.longitude]), () => toast("Couldn't get your location."), { timeout: 8000, maximumAge: 60000 });
}
const AI = {
  url: String(window.AI_URL || '').replace(/\/+$/, ''), off: false, left: null,
  device: (() => { try { let d = localStorage.getItem('sb-device'); if (!d) { d = uidF() + uidF(); localStorage.setItem('sb-device', d); } return d; } catch { return 'anon'; } })(),
  get on() { return !!this.url && !this.off; },
  async post(path, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
    try {
      const r = await fetch(this.url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: this.device, ...body }), signal: ctl.signal });
      let d = {}; try { d = await r.json(); } catch {}
      if (!r.ok) throw Object.assign(new Error(d.error || 'http'), { code: d.error || 'http' });
      if (typeof d.left === 'number') this.left = d.left;
      return d;
    } catch (e) { if (!e.code) e.code = 'offline'; throw e; } finally { clearTimeout(t); }
  }
};
function textOn(hex) { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); if (!m) return '#fff'; const [r, g, b] = m.slice(1).map(x => parseInt(x, 16)); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff'; }
function setText(node, v) { if (document.activeElement !== node && node.innerText !== (v || '')) node.innerText = v || ''; }
function editable() {} // widget words are changed in the widget's settings here
const TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
