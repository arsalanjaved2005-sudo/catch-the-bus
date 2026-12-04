// ---------- App Store: the AI checks the app against Apple's rules, fixes what it can, then gets it ready to send ----------
// 1. Check: a few tap questions, then the builder's own checks plus an AI review (POST /store on the AI helper).
// 2. Fix: the student sees every problem in plain words. Nothing changes until they say "Yes, make these changes".
// 3. Publish: Apple only takes template-made apps from the person who owns them (rule 4.2.6), so the builder
//    never sends the app itself. It gets everything ready: the store listing, a privacy page, the app icon,
//    and an app project that opens in Swift Playgrounds (iPad or Mac) and uploads to App Store Connect.
(() => {
  const BRANDS = /\b(apple|iphone|ipad|app ?store|instagram|tiktok|snap ?chat|google|youtube|facebook|whats ?app|netflix|spotify|disney|marvel|pok[eé]mon|minecraft|fortnite|roblox|nintendo|mario|xbox|playstation|nba|nfl|mlb|fifa|chatgpt|openai|uber|amazon|starbucks|nike|discord)\b/i;
  const AI_BOXES = ['ask', 'today'], LOC_BOXES = ['list', 'busstop', 'map'], CAL_BOXES = ['due', 'cal'];
  const LINK_BOXES = ['news', 'feed'], NET_BOXES = ['map', 'list', 'stat', 'quiz', 'weather', 'chart', 'news', 'feed', 'sports', 'stocks', 'cal', 'due', 'busstop', 'wxnow', 'air', 'quakes', 'iss', 'hotcold', 'spot', 'today', 'rule', 'image', 'carousel'];
  const S = { step: 'ask', busy: false, res: null, fixed: 0 };
  const store = () => (state.store = state.store || { who: '', account: '', own: '', email: '' });
  const boxes = () => state.screens.flatMap(s => s.sections.map(x => ({ x, s })));
  const has = list => boxes().some(({ x }) => list.includes(x.type));
  const real = () => boxes().filter(({ x }) => x.type !== 'empty' && !x.about);

  // ---------- the privacy page and the About box ----------
  function privacyUrl() {
    const a = store(), u = new URL('privacy.html', location.href), f = [];
    if (has(AI_BOXES)) f.push('ai'); if (has(LOC_BOXES)) f.push('loc'); if (has(CAL_BOXES)) f.push('cal'); if (has(NET_BOXES)) f.push('net');
    if (has(['chores'])) f.push('note');
    u.search = new URLSearchParams({ n: state.name || 'My app', ...(a.email ? { e: a.email } : {}), f: f.join(','), d: new Date().toISOString().slice(0, 10), ...(a.who === 'kids' ? { k: '1' } : {}) }).toString();
    u.hash = ''; return u.toString();
  }
  const aboutBox = () => boxes().find(({ x }) => x.about);
  function putAbout() {
    const url = privacyUrl(), a = store();
    const text = a.email ? `Questions, or something wrong? Tap here to read our privacy page and report a problem.` : 'Tap here to read how this app keeps your info private.';
    // Kids apps can't send people out to a website (rule 1.3), so their privacy note opens inside the app.
    const tap = a.who === 'kids' ? { do: 'pop', url: '', title: 'Privacy', to: null, text: `${String(state.name || 'This app').slice(0, 40)} has no accounts, ads or tracking. Everything you do in it stays on this device. Grown-ups: the full privacy policy is linked on the App Store page.${a.email ? ' Questions? ' + a.email : ''}`.slice(0, 300) } : { do: 'link', url, title: '', text: '', to: null };
    const ab = aboutBox();
    if (ab) { Object.assign(ab.x, { text: a.who === 'kids' ? 'Tap here to see how this app keeps your info private.' : text, tap }); return; }
    const last = state.screens[state.screens.length - 1];
    last.sections.push(mkSec('card', { emoji: 'ℹ️', title: 'About & privacy', text: a.who === 'kids' ? 'Tap here to see how this app keeps your info private.' : text, w: 4, about: true, tap }));
  }

  // ---------- the builder's own checks (they work even without the AI) ----------
  function localCheck() {
    const out = [], a = store(), add = (id, rule, who, title, why, fix, auto) => out.push({ id, rule, who, title, why, fix, auto, local: true });
    const empties = boxes().filter(({ x }) => x.type === 'empty');
    if (empties.length) add('empty', '2.1', 'ai', `${empties.length} empty box${empties.length > 1 ? 'es' : ''} left`, 'Apple says apps must look finished, with nothing left blank.', 'I\'ll take the empty boxes out.', () => { for (const s of state.screens) s.sections = s.sections.filter(x => x.type !== 'empty'); });
    const blank = boxes().filter(({ x }) => (x.type === 'hero' && !x.title) || (x.type === 'card' && !x.title && !x.text && !x.about) || (x.type === 'text' && !String(x.text || '').trim()) || (x.type === 'check' && !(x.items || []).some(t => String(t).trim())) || (x.type === 'poll' && (!x.question || !(x.options || []).some(t => String(t).trim()))) || (x.type === 'button' && !x.to) || (x.tap && x.tap.do === 'link' && !x.tap.url));
    if (blank.length) add('blank', '2.1', 'ai', `${blank.length} box${blank.length > 1 ? 'es' : ''} not filled in yet`, 'Placeholder words or buttons that go nowhere get apps sent back.', AI.on ? 'I\'ll fill them in with words that fit your app.' : 'I\'ll take them out (you can add them back later).', () => { const ids = new Set(blank.map(b => b.x.id)); for (const s of state.screens) s.sections = s.sections.filter(x => !ids.has(x.id)); });
    const name = String(state.name || '').trim();
    if (!name || /^(my app|untitled|new app|app)$/i.test(name) || name.length < 3) add('name', '2.3.7', 'ai', 'Your app needs its own name', 'Every app on the App Store needs a unique name.', 'I\'ll suggest a name that fits.');
    else if (name.length > 30) add('name', '2.3.7', 'ai', 'The name is too long', 'App names can be 30 letters at most.', 'I\'ll make it shorter.');
    if (BRANDS.test(name)) add('brand', '5.2', 'ai', `“${name.match(BRANDS)[0]}” belongs to another company`, 'You can\'t use another company\'s name in your app\'s name or icon.', 'I\'ll rename it to something that\'s all yours.');
    const n = real().length, pages = state.screens.filter(s => s.sections.some(x => x.type !== 'empty' && !x.about)).length;
    if (n < 5 || (pages < 2 && n < 7)) add('thin', '4.2', 'ai', 'Your app is a bit small for the App Store', 'Apple turns down apps that only have a few things in them. They want apps people come back to.', 'I\'ll add a page with something useful that fits your idea.');
    const devPhotos = boxes().filter(({ x }) => x.type === 'image' && /^data:/.test(x.src || '') && !x.q);
    if (devPhotos.length) add('photos', '2.1', 'you', 'Your own photos won\'t show in the store version', 'Photos you picked from your device stay on your device.', 'Swap them for a photo search (tap the photo, then 🔍), or leave them out.');
    if (!aboutBox()) add('about', '5.1.1', 'ai', 'Every app needs a privacy page', 'Apple wants a privacy policy link inside the app and in the listing.', 'I\'ll make your privacy page and add an About & privacy box to your last page.', putAbout);
    if (has(AI_BOXES) && !a.email) add('report', '1.2', 'you', 'AI boxes need a way to report bad answers', 'Apple asks apps with AI chat to let people report a problem and contact you.', 'Add an email above (a grown-up\'s is fine), or remove the AI box.');
    if (a.who === 'kids') {
      const out2 = boxes().filter(({ x }) => LINK_BOXES.includes(x.type) || AI_BOXES.includes(x.type) || (x.tap && x.tap.do === 'link' && !x.about));
      if (out2.length) add('kids', '1.3', 'ai', 'Apps for kids can\'t have links out, news feeds or AI chat', 'Apple\'s Kids rules keep young kids inside the app.', 'I\'ll take those boxes out.', () => { const ids = new Set(out2.map(b => b.x.id)); for (const s of state.screens) s.sections = s.sections.filter(x => !ids.has(x.id)); });
    }
    if (a.own === 'others') add('rights', '5.2', 'you', 'Only use names, logos and pictures you\'re allowed to', 'Apple removes apps that use other people\'s characters, logos or art without permission.', 'Swap them for your own drawings or free photos from 🔍 photo search. Team names for live scores are fine.');
    if (a.account === 'under18') add('acct', '4.2.6', 'you', 'A parent or guardian has to send it to Apple', 'Apple only takes apps from the person who owns them, and you have to be 18 to get an Apple Developer account.', 'Ask a parent to sign up at developer.apple.com ($99 a year). They can add you to their team.');
    else if (a.account === 'no') add('acct', '4.2.6', 'you', 'You\'ll need your own Apple Developer account', 'Apple only takes apps made with app makers from the person who owns them, so the builder can\'t send it for you.', 'Sign up at developer.apple.com/programs ($99 a year). It takes a day or two.');
    return out;
  }

  // ---------- a store listing when the AI is off ----------
  const NICE = { map: 'a live bus map', list: 'buses near you', stat: 'live bus counts', quiz: 'a bus guessing game', timer: 'a timer', score: 'a score keeper', weather: 'live weather', chart: 'live charts', check: 'checklists', poll: 'votes', image: 'photos', ask: 'an AI helper', rule: 'smart boxes', hero: '', card: '', text: '', button: '', sticker: '', space: '' };
  function plainListing() {
    const pages = state.screens.map(s => s.title).filter(Boolean), kinds = [...new Set(real().map(({ x }) => NICE[x.type] !== undefined ? NICE[x.type] : (window.WIDGETS && WIDGETS.info[x.type] && WIDGETS.info[x.type].name) || ''))].filter(Boolean).slice(0, 6);
    const name = String(state.name || 'My app').slice(0, 30);
    return { name, subtitle: 'Made with App Builder'.slice(0, 30), description: `${name} puts what you need in one place.${kinds.length ? `\n\nInside: ${kinds.join(', ')}.` : ''}\n\nPages: ${pages.join(', ')}.`, keywords: kinds.join(',').slice(0, 100), category: has(['quiz', 'score', 'spin', 'dice', 'flags', 'spot', 'clues', 'tapmap']) ? 'Games' : 'Utilities', age: '4+' };
  }

  // ---------- running the check ----------
  async function check() {
    if (S.busy) return; S.busy = true; S.step = 'checking'; draw();
    const found = localCheck();
    let ai = null, aiErr = '';
    if (AI.on) {
      try { ai = await AI.post('/store', { app: compactApp(), answers: store(), found: found.map(f => `${f.title} (rule ${f.rule})`) }); AI.status(); }
      catch (e) { aiErr = e.code === 'limit' ? 'Your AI helper is resting until tomorrow, so this check used the builder\'s own rules only.' : 'I couldn\'t reach the AI, so this check used the builder\'s own rules only.'; if (e.code === 'not_set_up') { AI.off = true; AI.status(); } }
    } else aiErr = 'The AI is off, so this check used the builder\'s own rules only.';
    const aiIssues = ai ? (ai.issues || []).map(i => ({ ...i, id: 'ai' + Math.random().toString(36).slice(2, 6) })) : [];
    // If the AI will rewrite things, the builder lets it fill blanks and rename instead of removing.
    const aiOps = ai && Array.isArray(ai.ops) ? ai.ops : [];
    // When the AI names the same problem more exactly, show its words instead of the builder's.
    const issues = [...found.filter(f => f.auto || f.who === 'you' || !aiIssues.some(i => i.rule === f.rule)), ...aiIssues];
    let verdict = ai ? ai.verdict : (found.some(f => f.who === 'ai') ? 'changes' : 'ready');
    if (verdict === 'ready' && issues.some(f => f.who === 'ai')) verdict = 'changes';
    S.res = { verdict, summary: ai ? ai.summary : '', issues, ops: aiOps, listing: (ai && ai.listing && ai.listing.name) ? ai.listing : plainListing(), note: aiErr, at: Date.now() };
    S.busy = false; S.step = 'result'; draw();
  }

  // The go-ahead: every fix at once, in one step that Undo takes back.
  function applyFixes() {
    const r = S.res; if (!r) return;
    const before = JSON.stringify(state), depth = undoStack.length;
    if (r.ops.length) applyOps(r.ops); // the AI's changes (fills blanks, renames, adds a page)
    if (undoStack.length === depth) undoStack.push(before); // so Undo takes back the builder's own fixes too
    for (const f of r.issues) if (f.local && f.who === 'ai' && f.auto && (!r.ops.length || !['blank'].includes(f.id))) { try { f.auto(); } catch (e) { console.warn(e); } }
    if (!r.ops.length && r.issues.some(f => f.id === 'name' || f.id === 'brand')) toast('Type a new name at the top, where it says the app name.');
    if (aboutBox() || r.issues.some(f => f.id === 'about')) putAbout();
    render(); save(); S.fixed++;
    toast('Done! You can undo it all with ↶ at the top.');
    check();
  }

  // ---------- the pieces for the App Store ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b, c = 0xffffffff) => { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; };
  // A zip file, nothing squeezed (so it needs no library).
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    const u16 = v => [v & 255, (v >> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const [path, data] of files) {
      const name = enc.encode(path), bytes = typeof data === 'string' ? enc.encode(data) : data, crc = (crc32(bytes) ^ 0xffffffff) >>> 0;
      const head = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(bytes.length), ...u32(bytes.length), ...u16(name.length), ...u16(0)];
      parts.push(new Uint8Array([0x50, 0x4b, 3, 4, ...head]), name, bytes);
      dir.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...head, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
      off += 30 + name.length + bytes.length;
    }
    const size = dir.reduce((n, p) => n + p.length, 0);
    return new Blob([...parts, ...dir, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(off), 0, 0])], { type: 'application/zip' });
  }
  // Apple wants the big icon with no see-through layer, so this writes a plain colour PNG itself.
  async function pngRGB(canvas) {
    const w = canvas.width, h = canvas.height, px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const raw = new Uint8Array((w * 3 + 1) * h);
    for (let y = 0, o = 0; y < h; y++) { raw[o++] = 0; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; raw[o++] = px[i]; raw[o++] = px[i + 1]; raw[o++] = px[i + 2]; } }
    const idat = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const chunk = (type, data) => { const t = new TextEncoder().encode(type), all = new Uint8Array(t.length + data.length); all.set(t); all.set(data, t.length); const c = (crc32(all) ^ 0xffffffff) >>> 0, len = data.length; return [new Uint8Array([len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255]), all, new Uint8Array([c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, c & 255])]; };
    const ihdr = new Uint8Array([w >>> 24, (w >>> 16) & 255, (w >>> 8) & 255, w & 255, h >>> 24, (h >>> 16) & 255, (h >>> 8) & 255, h & 255, 8, 2, 0, 0, 0]);
    return new Uint8Array(await new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ...chunk('IHDR', ihdr), ...chunk('IDAT', idat), ...chunk('IEND', new Uint8Array())]).arrayBuffer());
  }
  function iconColors() {
    const p = palOf(state.theme, state.pal) || {}, acc = /^#[0-9a-f]{6}$/i.test(p['--accent'] || '') ? p['--accent'] : (p.sw && /^#[0-9a-f]{6}$/i.test(p.sw[0]) ? p.sw[0] : '#2f5bea');
    return state.theme === 'pulse' ? ['#1b2030', '#0b0d12', acc] : [acc, shade(acc, -0.35), '#ffffff'];
  }
  function shade(hex, amt) { const n = parseInt(hex.slice(1, 7), 16), f = c => Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c : 255 - c) * amt))); return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); }
  function appEmoji() { for (const { x } of boxes()) if ((x.type === 'hero' || x.type === 'sticker') && x.emoji) return x.emoji; for (const { x } of boxes()) if (x.emoji && !x.about) return x.emoji; return ''; }
  function iconCanvas(size = 1024) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), [a, b, ink] = iconColors();
    const grd = g.createLinearGradient(0, 0, size, size); grd.addColorStop(0, a); grd.addColorStop(1, b); g.fillStyle = grd; g.fillRect(0, 0, size, size);
    const e = appEmoji(); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (e) { g.font = `${Math.round(size * .52)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.fillText(e, size / 2, size * .54); }
    else { g.fillStyle = ink; g.font = `800 ${Math.round(size * .5)}px "Inter Tight",Inter,system-ui,sans-serif`; g.fillText((state.name || 'A').trim().charAt(0).toUpperCase() || 'A', size / 2, size * .55); }
    return c;
  }
  const slug = s => String(s || 'myapp').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'myapp';
  const swiftStr = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
  async function project() {
    const L = (S.res && S.res.listing) || plainListing(), name = String(L.name || state.name || 'My App').replace(/[^\p{L}\p{N} '&!-]/gu, '').trim().slice(0, 30) || 'My App';
    const link = location.origin + location.pathname + '#app=' + await encodeApp(state);
    const [bg] = iconColors(), n = parseInt(bg.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255].map(v => (v / 255).toFixed(3));
    const loc = has(LOC_BOXES), dir = `${name}.swiftpm/`;
    const pkg = `// swift-tools-version: 5.9
// Made with App Builder. Open this folder in Swift Playgrounds (iPad or Mac) or Xcode.

import PackageDescription
import AppleProductTypes

let package = Package(
    name: "${swiftStr(name)}",
    platforms: [
        .iOS("17.0")
    ],
    products: [
        .iOSApplication(
            name: "${swiftStr(name)}",
            targets: ["AppModule"],
            bundleIdentifier: "com.yourname.${slug(name)}",
            displayVersion: "1.0",
            bundleVersion: "1",
            appIcon: .asset("AppIcon"),
            accentColor: .presetColor(.blue),
            supportedDeviceFamilies: [
                .phone
            ],
            supportedInterfaceOrientations: [
                .portrait
            ]${loc ? `,
            capabilities: [
                .locationWhenInUse(purposeString: "To show buses and places near you.")
            ]` : ''}
        )
    ],
    targets: [
        .executableTarget(
            name: "AppModule",
            path: "."
        )
    ]
)
`;
    const main = `import SwiftUI

@main
struct MyApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
`;
    const view = `import SwiftUI
import WebKit

// The app you built, with its live data. Links out of the app open in Safari.
let appURL = URL(string: "${link}")!
let appColor = Color(red: ${rgb[0]}, green: ${rgb[1]}, blue: ${rgb[2]})

struct ContentView: View {
    @State private var offline = false
    @State private var tries = 0

    var body: some View {
        ZStack {
            appColor.ignoresSafeArea()
            WebApp(url: appURL, offline: $offline)
                .id(tries)
                .ignoresSafeArea(.container, edges: .bottom)
            if offline {
                VStack(spacing: 14) {
                    Text("📡").font(.system(size: 56))
                    Text("You're offline").font(.title2.bold())
                    Text("This app needs the internet for its live info. Connect to Wi-Fi or mobile data, then try again.")
                        .multilineTextAlignment(.center)
                        .foregroundStyle(.secondary)
                    Button("Try again") {
                        offline = false
                        tries += 1
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding(32)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(.systemBackground))
            }
        }
    }
}

struct WebApp: UIViewRepresentable {
    let url: URL
    @Binding var offline: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.applicationNameForUserAgent = "AppBuilderStore/1.0"
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.bounces = false
        web.load(URLRequest(url: url))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let parent: WebApp
        init(_ parent: WebApp) { self.parent = parent }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { parent.offline = true }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { parent.offline = true }
        }

        // Links that open a new window go to Safari.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let link = action.request.url { UIApplication.shared.open(link) }
            return nil
        }

        // Tapped links to other websites go to Safari too.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.navigationType == .linkActivated, let link = action.request.url, link.host != appURL.host {
                UIApplication.shared.open(link)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }
    }
}
`;
    const icon = await pngRGB(iconCanvas(1024));
    const readme = `${name}\n${'='.repeat(name.length)}\n\nMade with App Builder.\n\n1. Open this folder in Swift Playgrounds (free, on iPad or Mac). On a Mac you can also open it in Xcode.\n2. Press the play button to try it.\n3. Open App Settings and pick your team (your Apple Developer account).\n   Change the bundle ID from com.yourname.${slug(name)} to something with your own name.\n4. Choose "Upload to App Store Connect".\n\nPrivacy policy: ${privacyUrl()}\n\nThis app shows your App Builder app (the version you had when you downloaded this).\nIf you change your app, download the project again and upload a new version.\n`;
    return { name, blob: zip([
      [dir + 'Package.swift', pkg], [dir + 'MyApp.swift', main], [dir + 'ContentView.swift', view],
      [dir + 'Assets.xcassets/Contents.json', '{\n  "info" : { "author" : "xcode", "version" : 1 }\n}\n'],
      [dir + 'Assets.xcassets/AppIcon.appiconset/Contents.json', '{\n  "images" : [\n    { "filename" : "AppIcon.png", "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" }\n  ],\n  "info" : { "author" : "xcode", "version" : 1 }\n}\n'],
      [dir + 'Assets.xcassets/AppIcon.appiconset/AppIcon.png', icon],
      ['READ ME.txt', readme]
    ]) };
  }
  function download(blob, file) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }

  // ---------- the window ----------
  const wrap = document.createElement('div');
  wrap.id = 'asWrap'; wrap.className = 'modalWrap'; wrap.hidden = true;
  wrap.innerHTML = '<div class="modal asModal" role="dialog" aria-modal="true" aria-labelledby="asTitle"><button class="iconBtn mClose" type="button" aria-label="Close" data-x><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button><div class="asBody"></div></div>';
  document.body.append(wrap);
  const body = wrap.querySelector('.asBody');
  wrap.onclick = e => { if (e.target === wrap || e.target.closest('[data-x]')) wrap.hidden = true; };

  const chips = (k, opts) => `<div class="asChips" role="radiogroup">${opts.map(([v, l]) => `<button type="button" class="asChip" role="radio" data-k="${k}" data-v="${v}" aria-checked="${store()[k] === v}">${l}</button>`).join('')}</div>`;
  const steps = () => { const on = S.step === 'publish' ? 3 : S.step === 'result' || S.step === 'checking' ? 2 : 1; return `<ol class="asSteps">${['Check', 'Fix', 'Publish'].map((t, i) => `<li class="${i + 1 < on ? 'done' : i + 1 === on ? 'on' : ''}"><i>${i + 1 < on ? '✓' : i + 1}</i>${t}</li>`).join('')}</ol>`; };
  const issueHtml = f => `<li class="asIssue ${f.who}"><div class="asIT"><b>${esc(f.title)}</b>${f.rule ? `<span class="asRule" title="Apple's App Review Guidelines, rule ${esc(f.rule)}">Rule ${esc(f.rule)}</span>` : ''}</div>${f.why ? `<p>${esc(f.why)}</p>` : ''}${f.fix ? `<p class="asFix">${f.who === 'ai' ? '🛠️' : '👉'} ${esc(f.fix)}</p>` : ''}</li>`;

  function draw() {
    const a = store();
    let h = `<h2 id="asTitle">🍎 Get it on the App Store</h2>${steps()}`;
    if (S.step === 'ask') {
      h += `<p class="say">I'll check your app the way Apple's reviewers do. Nothing changes until you say yes.</p>
        <div class="asQ"><b>Who is your app for?</b>${chips('who', [['all', 'Everyone'], ['kids', 'Kids under 13'], ['teens', 'Teens & grown-ups']])}</div>
        <div class="asQ"><b>Do you have an Apple Developer account?</b>${chips('account', [['yes', 'Yes'], ['no', 'Not yet (I\'m 18+)'], ['under18', 'I\'m under 18']])}</div>
        <div class="asQ"><b>Did you make everything in it?</b>${chips('own', [['mine', 'Yes, it\'s all mine'], ['others', 'It uses other names, logos or pictures']])}</div>
        <label class="asQ"><b>Email for questions about the app <small>(goes on its privacy page; a grown-up's is fine)</small></b><input id="asEmail" class="asInput" type="email" inputmode="email" autocomplete="email" maxlength="80" placeholder="name@example.com" value="${esc(a.email)}"></label>
        <button type="button" class="primary big asGo" data-do="check">🔍 Check my app</button>
        <p class="asSmall">The check uses 1 AI turn. ${AI.on ? '' : 'The AI is off right now, so I\'ll use the builder\'s own rules.'}</p>`;
    } else if (S.step === 'checking') {
      h += `<div class="asWait"><div class="tgSpin" aria-hidden="true"></div><b>Reading your app like an Apple reviewer…</b><span>Checking names, empty boxes, privacy, and the rules for apps made with app makers.</span></div>`;
    } else if (S.step === 'result') {
      const r = S.res, mine = r.issues.filter(f => f.who === 'ai'), yours = r.issues.filter(f => f.who === 'you');
      const V = { ready: ['✅', 'Apple should be happy with this', 'ok'], changes: ['🛠️', 'A few changes first', 'warn'], blocked: ['⛔', 'Apple won\'t take this yet', 'bad'] }[r.verdict] || ['🛠️', 'A few changes first', 'warn'];
      h += `<div class="asVerdict ${V[2]}"><span>${V[0]}</span><div><b>${V[1]}</b>${r.summary ? `<p>${esc(r.summary)}</p>` : ''}</div></div>`;
      if (r.note) h += `<p class="asSmall">${esc(r.note)}</p>`;
      if (mine.length) h += `<h3 class="asH">I can fix these for you</h3><ul class="asList">${mine.map(issueHtml).join('')}</ul>`;
      if (yours.length) h += `<h3 class="asH">Only you can do these</h3><ul class="asList">${yours.map(issueHtml).join('')}</ul>`;
      if (!mine.length && !yours.length) h += `<p class="say">I didn't find anything Apple would turn down. 🎉</p>`;
      h += `<div class="asBtns">${mine.length ? `<button type="button" class="primary big" data-do="fix">✅ Yes, make these changes</button>` : ''}
        ${r.verdict !== 'blocked' && (!mine.length || S.fixed) ? `<button type="button" class="${mine.length ? 'ghost' : 'primary'} big" data-do="next">Next: get it ready to send →</button>` : ''}
        <button type="button" class="ghost" data-do="again">Change my answers</button></div>
        <p class="asSmall">This is a check by the builder and an AI. It catches the usual reasons apps get sent back, but Apple makes the final call.</p>`;
    } else if (S.step === 'publish') {
      const L = (S.res && S.res.listing) || plainListing(), pv = privacyUrl();
      const field = (k, label, val, big) => `<label class="asField"><span>${label}<button type="button" class="asCopy" data-copy="${k}">Copy</button></span>${big ? `<textarea data-f="${k}" rows="5">${esc(val)}</textarea>` : `<input data-f="${k}" value="${esc(val)}">`}</label>`;
      h += `<div class="asVerdict info"><span>🙋</span><div><b>The last tap is yours</b><p>Apple only takes apps made with app makers from the person who owns them (rule 4.2.6). So the builder doesn't send it for you. It gets everything ready instead.</p></div></div>
        <h3 class="asH">1. Your App Store listing</h3>
        ${field('name', 'Name (30 letters max)', L.name)}${field('subtitle', 'Subtitle (30 letters max)', L.subtitle)}${field('description', 'Description', L.description, true)}${field('keywords', 'Keywords', L.keywords)}
        <div class="asRow2">${field('category', 'Category', L.category)}${field('age', 'Age rating', L.age)}</div>
        <h3 class="asH">2. Your privacy page</h3>
        <div class="asLink"><input readonly value="${esc(pv)}" data-f="privacy"><button type="button" class="ghost" data-copy="privacy">Copy</button><a class="ghost" href="${esc(pv)}" target="_blank" rel="noopener">Open</a></div>
        <h3 class="asH">3. Download your app</h3>
        <div class="asBtns row"><button type="button" class="primary" data-do="zip">⬇️ App project</button><button type="button" class="ghost" data-do="icon">⬇️ App icon (1024)</button></div>
        <p class="asSmall">The app project opens in Swift Playgrounds, Apple's free app for iPad and Mac. It shows your app as it is right now, so download it again after you change things.</p>
        <h3 class="asH">4. Send it to Apple</h3>
        <ol class="shPhone asHow">
          <li><i>1</i><span>${a.account === 'under18' ? 'A parent signs up' : a.account === 'yes' ? 'Sign in to your' : 'Sign up for an'} Apple Developer account at <a href="https://developer.apple.com/programs/" target="_blank" rel="noopener">developer.apple.com/programs</a> ($99 a year${a.account === 'under18' ? ', 18+ only. They can add you to their team' : ''}).</span></li>
          <li><i>2</i><span>Open the app project in <b>Swift Playgrounds</b> on an iPad or Mac. Tap ▶ to try it.</span></li>
          <li><i>3</i><span>In <b>App Settings</b>, pick your team and change <b>com.yourname</b> in the bundle ID to your own name.</span></li>
          <li><i>4</i><span>Open your app on an iPhone and take 3 screenshots (side button + volume up). Apple wants pictures of the app being used.</span></li>
          <li><i>5</i><span>In Swift Playgrounds, choose <b>Upload to App Store Connect</b>. Then at <a href="https://appstoreconnect.apple.com/" target="_blank" rel="noopener">appstoreconnect.apple.com</a>, paste your listing, privacy link and screenshots.</span></li>
          <li><i>6</i><span>Press <b>Submit for Review</b>. Apple usually answers in a day or two. If they say no, paste their message into the ✨ AI helper and we'll fix it together.</span></li>
        </ol>
        <p class="asSmall"><b>Honest heads-up:</b> Apple sometimes turns down apps that load from the web (rule 4.2), even when everything else is right. Apps with live info, more than one page, and things people use every day have the best chance.</p>
        <div class="asBtns"><button type="button" class="ghost" data-do="back">← Back to the check</button></div>`;
    }
    body.innerHTML = h;
    body.querySelectorAll('.asChip').forEach(b => b.onclick = () => { store()[b.dataset.k] = b.dataset.v; save(); body.querySelectorAll(`.asChip[data-k="${b.dataset.k}"]`).forEach(c => c.setAttribute('aria-checked', c === b)); });
    const em = body.querySelector('#asEmail'); if (em) em.oninput = () => { store().email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim()) ? em.value.trim() : ''; save(); };
    body.querySelectorAll('[data-f]').forEach(i => { if (i.dataset.f !== 'privacy') i.oninput = () => { if (S.res && S.res.listing) S.res.listing[i.dataset.f] = i.value; }; });
    body.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { const i = body.querySelector(`[data-f="${b.dataset.copy}"]`); try { await navigator.clipboard.writeText(i.value); toast('Copied!'); } catch { i.select(); toast('Press Ctrl+C (or hold and copy) to copy it.'); } });
    body.querySelectorAll('[data-do]').forEach(b => b.onclick = async () => {
      const d = b.dataset.do;
      if (d === 'check') check();
      else if (d === 'fix') applyFixes();
      else if (d === 'next') { if (!aboutBox()) { putAbout(); render(); save(); } S.step = 'publish'; draw(); }
      else if (d === 'again' || d === 'back') { S.step = d === 'back' ? 'result' : 'ask'; draw(); }
      else if (d === 'icon') { download(new Blob([await pngRGB(iconCanvas(1024))], { type: 'image/png' }), `${slug(state.name)}-icon-1024.png`); }
      else if (d === 'zip') { b.disabled = true; try { const p = await project(); download(p.blob, `${p.name}.swiftpm.zip`); toast('Downloaded! Open it in Swift Playgrounds.'); } catch (e) { console.warn(e); toast('Something went wrong making the project. Try again.'); } b.disabled = false; }
    });
    body.scrollTop = 0; wrap.querySelector('.asModal').scrollTop = 0;
  }

  function open() {
    if (!state) return;
    if (S.res && S.step !== 'checking' && Date.now() - S.res.at > 10 * 60e3) S.step = 'ask';
    if (!S.res) S.step = 'ask';
    wrap.hidden = false; draw();
  }

  // The toolbar button, next to Share.
  const btn = document.createElement('button');
  btn.id = 'bStore'; btn.type = 'button'; btn.className = 'ghost'; btn.title = 'Check your app for the App Store and get it ready to send';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9s-1.8-.8-3-.8C6.9 7.4 5.4 8.3 4.6 9.8c-1.7 2.9-.4 7.2 1.2 9.6.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8s1.9.8 3.1.8c1.3 0 2.1-1.2 2.9-2.4.9-1.3 1.3-2.6 1.3-2.7 0 0-2.6-1-2.8-4.1zM14.1 5.5c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3z" fill="currentColor"/></svg><span>App Store</span>';
  btn.onclick = open;
  const share = document.getElementById('bShare'); if (share) share.before(btn);
  window.AppStore = { open, check: localCheck, privacyUrl };
})();
