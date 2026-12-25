# Nadare
Avalanche conditions, terrain and route planning for Central Hokkaido. https://pauserrat9.github.io/nadare/

An estimate, not an official avalanche forecast. Read the Japan Avalanche Network bulletin first: https://nadare.jp

- No build step and no keys. GitHub Pages serves this folder.
- After changing any file in `js/`, `app.css` or `vendor/`, raise `BUILD` and the `?v=` numbers in `index.html`.
- Data: Open-Meteo (JMA, ICON, ECMWF, GFS), Japan Meteorological Agency, GSI elevation and maps, OpenStreetMap via OpenFreeMap.

| File | What it does |
| --- | --- |
| `js/data.js` | live feeds and the danger estimate |
| `js/terrain-worker.js` | elevation, slope, runout and risk tiles |
| `js/map.js` | map, layers, radar, tap card |
| `js/places.js` | trails, ground cover, places |
| `js/studio.js`, `analyze.js`, `plan.js`, `play.js` | routes |
| `js/field.js` | GPS, slope meter, offline, checklist |

## Importing many routes

A GPX with more than one track is saved as a folder of routes (the track's `type` is the folder name). A `#p=` link does the same; the part after `#` never leaves your device.
