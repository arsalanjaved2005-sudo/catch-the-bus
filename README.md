# Catch the Bus

A phone-friendly guessing game: a real King County Metro bus is on Seattle's streets right now. Find it on the satellite map and name its route before the timer runs out.

**Play:** https://arsalanjaved2005-sudo.github.io/catch-the-bus/

**App Builder (preview):** https://arsalanjaved2005-sudo.github.io/catch-the-bus/builder/

## App Builder (preview)

`site/builder/` is a basic, kid-simple app builder. It works like a phone app, not slides:

1. Easy setup questions: what is your app about, game or helper, what should it do (big picture choices), and a name and picture.
2. The answers fill a phone-screen template: a title box plus one box per chosen feature, already working, and one empty box to fill.
3. A short "Your steps" list walks the person through trying each part, ticking steps off as they do them.
4. They can keep going by tapping a box and typing ("make the buses bigger", "add a timer", "add a new page called Results").

Boxes: title, text, photo, map with live Seattle buses (tap a bus for details, "Near me"), list of buses near you (tap one to see it on the map), guess-the-bus game, timer, score (the game adds to it), live bus count, and buttons that open other pages. Pages show up in a bottom tab bar. "Try my app" opens it full screen.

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
