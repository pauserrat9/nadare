# Nadare
Avalanche conditions, terrain and route planning for Central Hokkaido. https://pauserrat9.github.io/nadare/

An estimate, not an official avalanche forecast. Read the Japan Avalanche Network bulletin first: https://nadare.jp

- No build step and no keys. GitHub Pages serves this folder.
- After changing any file in `js/`, `app.css` or `vendor/`, raise `BUILD` and the `?v=` numbers in `index.html`.
- Data: Open-Meteo (JMA, ICON, ECMWF, GFS), Japan Meteorological Agency, GSI elevation and maps, OpenStreetMap via OpenFreeMap.

## Accounts and sync (Firebase, free plan)
Project: `nadare-ef34f`. To recreate it:
1. At console.firebase.google.com create a project, then add a Web app.
2. Authentication: enable Google and Email/Password. Under Settings > Authorized domains add `pauserrat9.github.io`.
3. Firestore Database: create it (production mode, region asia-northeast1), and publish `firestore.rules`.
4. Paste the web app config into `js/config.js`.

Tests: `node --test test/*.test.js`

| File | What it does |
| --- | --- |
| `js/data.js` | live feeds and the danger estimate |
| `js/terrain-worker.js` | elevation, slope, runout and risk tiles |
| `js/map.js` | map, layers, radar, tap card |
| `js/places.js` | trails, ground cover, places |
| `js/studio.js`, `analyze.js`, `plan.js`, `play.js`, `routes.js` | routes |
| `js/field.js` | GPS, slope meter, offline, checklist |
| `js/me.js` | account button, favourites, profile |
| `js/cloud.js`, `sync.js`, `config.js` | accounts, route sync, sending routes |

## Importing many routes

A GPX with more than one track is saved as a folder of routes (the track's `type` is the folder name). A `#p=` link (share a folder or a selection) shows the routes first and saves them when you tap Save; the part after `#` never leaves your device.
