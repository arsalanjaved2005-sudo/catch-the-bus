# Catch the Bus

A phone-friendly guessing game: a real King County Metro bus is on Seattle's streets right now. Find it on the satellite map and name its route before the timer runs out.

**Play:** https://arsalanjaved2005-sudo.github.io/catch-the-bus/

**App Builder (preview):** https://arsalanjaved2005-sudo.github.io/catch-the-bus/builder/

## App Builder (preview)

`site/builder/` is a basic, kid-simple app builder. It works like a phone app, not slides:

Two ways to start:

1. **Answer questions**: what is your app about, game or helper, what should it do, and a name and picture. The answers fill a phone screen with working boxes and a short "Your steps" list.
2. **Pick a template**: 15 ready apps (blank app, blank game, bus tracker, guess the bus, class vote, to-do list, scoreboard, fact cards, story, event, about me, science fair, trip planner, club page, game show) to change however you like.

Then the student designs freely:

- **Toolbar along the top**: 8 menus (Words, Pictures, Buses & maps, Game, Class, Pages, Layout, Templates) with 40+ tools. One tap puts a tool in the app: into the empty box you picked, under the box you picked, or else into the first empty box. Pages has ready-made pages (Results, Game, Map, About me, Vote, Facts) that add the page and a button to it. Templates starts a new app from any of 15 templates.
- **Box tools**: tap a box to recolour it, make it bigger or smaller, move it up or down, or remove it.
- **🎨 Look**: Serious or Goofy style, and 6 colour themes.
- **✨ AI helper (left side)**: type or say anything ("tell me if bus 8 is late so I know to run"). The AI builds it on the phone in a few seconds, new boxes glow, and every reply has Try it, Undo and Change it. If it is unsure it asks one question with tap answers.
- **🧩 Templates (right side)**: start a new app from a template, or add a ready page to this app.
- **App grid**: every page is a grid 4 squares wide. Boxes can be Small, Wide, Long, Full row, Tall, Big or Huge, so up to 4 fit in a row and big and small ones mix. Tap a box and press ▦, drag its corner to resize, or drag its name to move it. The Layout menu has ready layouts: Stack, Four in a row, Big + small, Mosaic, Dashboard, Gallery.
- **🧠 Smart boxes**: a box that watches live data (how late a bus is, how many buses are out, how close the nearest bus is, the time, a score or a timer) and shows a different message for each case. The AI makes them from plain words, or pick one from the Smart menu.
- **🤖 Ask AI boxes**: people using the finished app type something and the AI answers, doing the job the student wrote (for example "say if a food is healthy").
- **Share**: makes a link and a QR code for the app. Anyone in the room can scan it to open and use the app on their own phone, then tap "Make my own copy" to remix it.

Sharing limits:

- The whole app is packed (compressed) into the link itself, so no server or account is needed. The link and QR are a snapshot: after changes, press Share again for a new one.
- Photos are not included in the link (too big).
- Votes, scores and ticks stay on each phone. A live class-wide vote or leaderboard needs a small server.
- Very big apps make a dense QR code; past the QR size limit only the link is shown.

- When the AI helper is off, out of turns for the day, or offline, requests fall back to simple word rules in `builder.js`.
- Apps save in the browser on that device only.
- Live buses reuse this repo's `data.json`, so they are as fresh as the refresh job.

## How it works

- `site/` is the whole game: `index.html`, `app.js`, and Leaflet in `site/vendor/`.
- `.github/workflows/deploy.yml` runs every few minutes. It downloads Metro's public GTFS-realtime feeds (no API key), joins them with the GTFS schedule (route numbers, headsigns, stop names), writes `site/data.json`, and publishes the site to GitHub Pages.
- Satellite imagery and street names are Esri's public tile services, loaded straight by the player's phone.

## Limits of this prototype

- Bus positions are as fresh as the last job run: GitHub runs 5-minute schedules every 5 to 15 minutes in practice, and pauses scheduled jobs after 60 days without a commit.
- Single player, with a leaderboard saved on each phone. Multiplayer rooms need a small realtime server.
- Esri's free tiles are fine for a prototype; a public launch should use an ArcGIS account key or another licensed imagery provider.

## AI helper (`worker/`)

A tiny Cloudflare Worker keeps the Claude API key secret and talks to Claude (model set in `worker/wrangler.toml`, `claude-haiku-5-5` by default).

- `POST /build`: the student's words + the app (without photos) in, a list of changes out. The builder checks every change before applying it.
- `POST /ask`: answers for Ask AI boxes, with kid-safe rules that win over the student's instructions.
- Daily limits (in `wrangler.toml`): 40 building turns and 30 Ask AI answers per phone or laptop, 1500 per internet connection, 3000 in total. Counts live in a Durable Object and reset each day (UTC).

Setup, once:

1. Make a Claude API account at console.anthropic.com, add credit, set a monthly spend limit, and create an API key.
2. Make a free Cloudflare account, open Workers & Pages once, copy the Account ID, and create an API token from the "Edit Cloudflare Workers" template.
3. In this repo, add the secrets `ANTHROPIC_API_KEY`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (Settings > Secrets and variables > Actions).
4. Run the "Publish the AI helper" workflow, then put the Worker's address in `site/builder/ai-config.js`.

Local test: `cd worker && npm install && npx wrangler dev` with `ANTHROPIC_API_KEY=...` in `worker/.dev.vars`.
