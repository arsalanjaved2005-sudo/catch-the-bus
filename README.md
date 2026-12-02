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
- **💬 Help**: only when they want it. Type what you want ("add a timer", "make the map bigger", "add a page called Results").
- **Share**: makes a link and a QR code for the app. Anyone in the room can scan it to open and use the app on their own phone, then tap "Make my own copy" to remix it.

Sharing limits:

- The whole app is packed (compressed) into the link itself, so no server or account is needed. The link and QR are a snapshot: after changes, press Share again for a new one.
- Photos are not included in the link (too big).
- Votes, scores and ticks stay on each phone. A live class-wide vote or leaderboard needs a small server.
- Very big apps make a dense QR code; past the QR size limit only the link is shown.

- Requests are understood with simple word rules in `builder.js`, not an AI model. Real understanding needs an AI API key and a small server.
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
