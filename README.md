# Catch the Bus

A phone-friendly guessing game: a real King County Metro bus is on Seattle's streets right now. Find it on the satellite map and name its route before the timer runs out.

**Play:** https://arsalanjaved2005-sudo.github.io/catch-the-bus/

**Slide Builder (preview):** https://arsalanjaved2005-sudo.github.io/catch-the-bus/builder/

## Slide Builder (preview)

`site/builder/` is a first, basic version of the slides-style app builder: pick a blank Serious or Goofy slide, then type what each part should do ("what if this part is a map", "show live buses on it", "add a 30 second timer", "add a button that goes to a new slide called Results"). Requests snap in ready-made blocks: text, photo, map, live Seattle buses, live bus count, timer, score, and buttons that link slides. Present mode plays the slides full screen (stacked on phones).

- Requests are understood with simple phrase rules in `builder.js`, not an AI model. Real understanding needs an AI API key and a small server.
- Projects save in the browser on that device only (photos are shrunk to fit).
- Live buses reuse this repo's `data.json`, so they are as fresh as the refresh job.

## How it works

- `site/` is the whole game: `index.html`, `app.js`, and Leaflet in `site/vendor/`.
- `.github/workflows/deploy.yml` runs every few minutes. It downloads Metro's public GTFS-realtime feeds (no API key), joins them with the GTFS schedule (route numbers, headsigns, stop names), writes `site/data.json`, and publishes the site to GitHub Pages.
- Satellite imagery and street names are Esri's public tile services, loaded straight by the player's phone.

## Limits of this prototype

- Bus positions are as fresh as the last job run: GitHub runs 5-minute schedules every 5 to 15 minutes in practice, and pauses scheduled jobs after 60 days without a commit.
- Single player, with a leaderboard saved on each phone. Multiplayer rooms need a small realtime server.
- Esri's free tiles are fine for a prototype; a public launch should use an ArcGIS account key or another licensed imagery provider.
