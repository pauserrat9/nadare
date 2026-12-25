'use strict';
/* ---------- map ---------- */
let MAPOK = true, map, STYLED = false; const NOOP = new Proxy(function () {}, {get: (o, k) => k === 'then' ? undefined : NOOP, apply: () => NOOP});
const GSIA = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院</a>';
const GSIT = n => `https://cyberjapandata.gsi.go.jp/xyz/${n}/{z}/{x}/{y}`;
const VIEWS = ['slope', 'aspect', 'risk'];
const slopeCtx = () => ({min: +S.slopeMin, cuts: SBIN.map(b => b[0]), cols: SBIN.map(b => b[1]), only: S.risky, asp: riskyAsp});
const tileCtx = {dem: () => ({}), slope: slopeCtx, aspect: () => ({min: +S.aspMin, cols: ASPC}), risk: riskCtx, traps: () => ({})};
for (const op in tileCtx) maplibregl.addProtocol('n' + op, async req => { const [z, x, y] = req.url.split('://')[1].split('?')[0].split('/').map(Number); return {data: await TW({op, z, x, y, c: tileCtx[op]()})}; });
const terr = (op, min) => ({type: 'raster', tiles: [`n${op}://{z}/{x}/{y}?v=0`], tileSize: 256, minzoom: min, maxzoom: 15});
const ras = (u, max, a) => ({type: 'raster', tiles: [u], tileSize: 256, maxzoom: max, attribution: a});
const VOP = () => ({slope: +S.slopeOp, aspect: .6, risk: .72});
const HALO = {'text-halo-color': 'rgba(255,255,255,.92)', 'text-halo-width': 1.6};
const NAMEX = () => LANG === 'ja' ? ['coalesce', ['get', 'name'], ['get', 'name:en']] : ['coalesce', ['get', 'name:' + LANG], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const SLX = ['step', ['get', 's'], '#5fb7d4', 25, '#8fd3e8', 30, '#ffe11a', 35, '#f7941e', 40, '#e5202b', 45, '#9b1f8a'];
const line = (id, src, paint, more) => Object.assign({id, type: 'line', source: src, layout: {'line-cap': 'round', 'line-join': 'round'}, paint}, more);
const PITCH = 60;
try {
  const z = zone();
  map = new maplibregl.Map({container: 'map', center: z.view.center, zoom: z.view.zoom, bearing: S.is3d ? z.view.bearing : 0, pitch: S.is3d ? PITCH : 0, maxPitch: 78, minZoom: 6, maxZoom: 18, attributionControl: false, fadeDuration: 180, localIdeographFontFamily: '"Hiragino Sans","Noto Sans JP",sans-serif', dragRotate: true, pitchWithRotate: true, touchPitch: true,
    style: {version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sky: {'sky-color': '#a9c6e6', 'horizon-color': '#e9eff6', 'fog-color': '#eef2f7', 'fog-ground-blend': .75, 'horizon-fog-blend': .6, 'sky-horizon-blend': .7, 'atmosphere-blend': 0},
      sources: {
        winter: ras(GSIT('pale') + '.png', 18, GSIA), std: ras(GSIT('std') + '.png', 18, GSIA), photo: ras(GSIT('seamlessphoto') + '.jpg', 18, GSIA),
        dem: {type: 'raster-dem', tiles: ['ndem://{z}/{x}/{y}'], tileSize: 256, encoding: 'terrarium', maxzoom: 15}, demh: {type: 'raster-dem', tiles: ['ndem://{z}/{x}/{y}'], tileSize: 256, encoding: 'terrarium', maxzoom: 14},
        slope: terr('slope', 10), aspect: terr('aspect', 10), risk: terr('risk', 11), traps: terr('traps', 12),
        osm: {type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenStreetMap'},
        ...Object.fromEntries(['tours', 'saved', 'volc', 'route', 'ed', 'pb', 'hl', 'st', 'gps', 'gpsl'].map(k => [k, {type: 'geojson', data: FC()}]))
      },
      layers: [
        {id: 'bg', type: 'background', paint: {'background-color': '#eef1f5'}},
        ...['winter', 'std', 'photo'].map(b => ({id: 'b-' + b, type: 'raster', source: b, layout: {visibility: S.base === b ? 'visible' : 'none'}, paint: b === 'winter' ? {'raster-saturation': -1, 'raster-brightness-min': .5, 'raster-contrast': -.1} : {}})),
        {id: 'hill', type: 'hillshade', source: 'demh', paint: {'hillshade-exaggeration': .5, 'hillshade-shadow-color': '#4d5c7a', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#6a7690'}},
        ...VIEWS.concat('traps').map(v => ({id: v, type: 'raster', source: v, layout: {visibility: 'none'}, paint: {'raster-opacity': 0, 'raster-opacity-transition': {duration: 260}, 'raster-fade-duration': 160, 'raster-resampling': v === 'risk' ? 'linear' : 'nearest'}})),
        {id: 'volc-f', type: 'fill', source: 'volc', paint: {'fill-color': '#e5202b', 'fill-opacity': .13}}, line('volc-l', 'volc', {'line-color': '#e5202b', 'line-width': 2, 'line-dasharray': [2, 1.6]}),
        line('o-path', 'osm', {'line-color': '#6b4a2f', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, .8, 15, 2], 'line-dasharray': [2, 1.6], 'line-opacity': .8}, {'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'path'], minzoom: 12}),
        line('o-lift', 'osm', {'line-color': '#101114', 'line-width': 2}, {'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'aerialway'], minzoom: 11}),
        line('t-piste', 'tours', {'line-color': ['match', ['get', 'd'], ['novice', 'easy'], '#2e9e4f', 'intermediate', '#d63b3b', '#101114'], 'line-width': 3, 'line-opacity': .75}, {filter: ['==', ['get', 'k'], 'piste']}), line('t-tour', 'tours', {'line-color': '#1769ff', 'line-width': 3.5}, {filter: ['==', ['get', 'k'], 'tour']}),
        line('t-hit', 'tours', {'line-color': '#000', 'line-opacity': .01, 'line-width': 20}),
        line('sv-case', 'saved', {'line-color': '#fff', 'line-width': 6}), line('sv', 'saved', {'line-color': ['case', ['==', ['get', 'c'], 1], '#e5202b', '#1769ff'], 'line-width': 3.5}), line('sv-hit', 'saved', {'line-color': '#000', 'line-opacity': .01, 'line-width': 24}),
        line('route-case', 'route', {'line-color': '#101114', 'line-width': 8.5}), line('route', 'route', {'line-width': 5, 'line-color': SLX}),
        line('ed-case', 'ed', {'line-color': '#fff', 'line-width': 8}), line('ed-up', 'ed', {'line-color': '#1769ff', 'line-width': 4.5}, {filter: ['==', ['get', 'm'], 'u']}), line('ed-down', 'ed', {'line-color': '#e2670a', 'line-width': 4.5}, {filter: ['==', ['get', 'm'], 'd']}),
        line('gpsl', 'gpsl', {'line-color': '#1769ff', 'line-width': 4}), line('pb', 'pb', {'line-color': '#fff', 'line-width': 2.5}),
        {id: 'gps', type: 'fill', source: 'gps', paint: {'fill-color': '#1769ff', 'fill-opacity': .14}},
        {id: 'o-peak', type: 'symbol', source: 'osm', 'source-layer': 'mountain_peak', minzoom: 9, filter: ['all', ['match', ['get', 'class'], ['peak', 'volcano'], true, false], ['==', ['geometry-type'], 'Point']], layout: {'icon-image': 'tri', 'icon-size': .5, 'text-anchor': 'top', 'text-offset': [0, .55], 'text-optional': true, 'text-field': ['format', NAMEX(), {}, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['round', ['to-number', ['get', 'ele']]]], ' m'], ''], {'font-scale': .85}], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 14], 'text-padding': 10, 'symbol-sort-key': ['-', 0, ['to-number', ['get', 'ele'], 0]]}, paint: {'text-color': '#17181c', ...HALO}},
        {id: 'o-hut', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 13, filter: ['match', ['get', 'subclass'], ['alpine_hut', 'wilderness_hut', 'shelter'], true, false], layout: {'icon-image': 'hut', 'icon-size': .5, 'text-anchor': 'top', 'text-offset': [0, .7], 'text-optional': true, 'text-field': ['coalesce', NAMEX(), ''], 'text-font': ['Noto Sans Regular'], 'text-size': 12}, paint: {'text-color': '#5b2a86', ...HALO}},
        {id: 'st', type: 'symbol', source: 'st', minzoom: 8, layout: {visibility: S.stations ? 'visible' : 'none', 'text-field': ['get', 'l'], 'text-font': ['Noto Sans Bold'], 'text-size': 12}, paint: {'text-color': '#0b4fc9', ...HALO}},
        {id: 'sv-t', type: 'symbol', source: 'saved', layout: {'symbol-placement': 'line-center', 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, -1]}, paint: {'text-color': '#101114', ...HALO}},
        {id: 'hl', type: 'circle', source: 'hl', paint: {'circle-radius': 8, 'circle-color': '#1769ff', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'viewport'}}
      ]}});
} catch (e) { MAPOK = false; map = NOOP; $('map').innerHTML = `<p class="nogl">${esc(t('The 3D map needs WebGL, which this browser has turned off. Conditions still work.'))}</p>`; }
const setSrc = (id, d) => { const s = MAPOK && STYLED && map.getSource(id); if (s) s.setData(d); };
const whenMap = fn => { if (!MAPOK) return; STYLED ? fn() : map.once('nadare', fn); };
const PAD = () => DESK() ? {top: 90, bottom: 60, left: 60, right: 90} : {top: 130, bottom: SH.st === 'min' ? 130 : Math.round(innerHeight * .52), left: 36, right: 48};
const fly = o => { if (!MAPOK) return; const f = Object.assign({essential: false}, o); document.documentElement.dataset.input === 'kbd' || calm() ? map.easeTo(Object.assign({}, f, {duration: 0})) : map.flyTo(Object.assign({duration: 1300, curve: 1.3}, f)); };
const bboxOf = c => c.reduce((m, p) => [Math.min(m[0], p[0]), Math.min(m[1], p[1]), Math.max(m[2], p[0]), Math.max(m[3], p[1])], [180, 90, -180, -90]);
const fit = (c, maxZoom = 14.8) => { if (!MAPOK) return; const b = bboxOf(c); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], {padding: PAD(), maxZoom, pitch: S.is3d ? 55 : 0, bearing: map.getBearing(), duration: calm() ? 0 : 1100}); };
const flyZone = () => { const z = zone(); fly({center: z.view.center, zoom: z.view.zoom, bearing: S.is3d ? z.view.bearing || 0 : 0, pitch: S.is3d ? PITCH : 0, duration: 1900}); };

if (MAPOK) {
  map.addControl(new maplibregl.AttributionControl({compact: true}), 'bottom-right'); map.addControl(new maplibregl.ScaleControl({unit: 'metric'}), 'bottom-right');
  /* Google Maps feel: drag moves, scroll or pinch zooms at the pointer, right-drag or two-finger twist rotates, two-finger drag tilts */
  map.scrollZoom.setWheelZoomRate(1 / 320); map.scrollZoom.setZoomRate(1 / 70);
  let g0 = null; const cc = map.getCanvasContainer(); /* Safari trackpad rotate */
  cc.addEventListener('gesturestart', e => { e.preventDefault(); g0 = {b: map.getBearing(), r: e.rotation || 0}; }, {passive: false}); cc.addEventListener('gesturechange', e => { e.preventDefault(); if (g0 && Math.abs(e.rotation - g0.r) > 4) map.setBearing(g0.b - (e.rotation - g0.r)); }, {passive: false}); cc.addEventListener('gestureend', e => { e.preventDefault(); g0 = null; }, {passive: false});
  const needle = $('bnorth').querySelector('svg'), cmp = () => { needle.style.transform = `rotateX(${map.getPitch() * .45}deg) rotate(${-map.getBearing()}deg)`; }; map.on('rotate', cmp); map.on('pitch', cmp); cmp();
  const pad = () => { map.setPadding({top: 0, right: 0, bottom: 0, left: DESK() ? 416 : 0}); }; addEventListener('resize', pad);
  const glyph = (id, col, pts) => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = col; g.fill(); map.addImage(id, g.getImageData(0, 0, 32, 32)); };
  let booted = false; const boot = () => { if (booted) return; booted = true; STYLED = true; glyph('tri', '#17181c', [[16, 6], [27, 26], [5, 26]]); glyph('hut', '#5b2a86', [[16, 4], [28, 15], [24, 15], [24, 28], [8, 28], [8, 15], [4, 15]]); pad(); if (S.is3d) map.setTerrain({source: 'dem', exaggeration: +S.exag}); map.fire('nadare'); };
  map.on('style.load', boot); if (map.isStyleLoaded()) boot();
  map.on('moveend', () => { map._elevationFreeze = false; }); /* MapLibre 5.24 leaves the camera height frozen after easeTo; without this, playback drifts off the slope */
  map.on('error', e => { if (e && e.sourceId === 'osm') mark('osm', 'fail', 0); });
}

/* ---------- layers ---------- */
let vN = 0; const fadeT = {};
function showRaster(id, on, op) { whenMap(() => { clearTimeout(fadeT[id]); if (on) { map.setLayoutProperty(id, 'visibility', 'visible'); requestAnimationFrame(() => map.setPaintProperty(id, 'raster-opacity', op)); } else { map.setPaintProperty(id, 'raster-opacity', 0); fadeT[id] = setTimeout(() => map.setLayoutProperty(id, 'visibility', 'none'), 280); } }); }
function refreshTiles(...ids) { vN++; whenMap(() => ids.forEach(i => map.getSource(i).setTiles([`n${i}://{z}/{x}/{y}?v=${vN}`]))); }
function applyView() {
  const op = VOP(); VIEWS.forEach(v => showRaster(v, S.view === v, op[v])); showRaster('traps', S.traps || S.view === 'risk', .85);
  JSnow.show(/^snow/.test(S.view) ? S.view : null); Radar.show(S.view === 'radar'); legend();
  document.querySelectorAll('#chips [data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === S.view); b.setAttribute('aria-pressed', b.dataset.v === S.view); }); document.querySelectorAll('#chips [data-t]').forEach(b => { b.classList.toggle('on', !!S[b.dataset.t]); b.setAttribute('aria-pressed', !!S[b.dataset.t]); });
}
const SNOWD = [['#f2f2ff', '0'], ['#a0d2ff', '5'], ['#218cff', '20'], ['#0041ff', '50'], ['#faf500', '100'], ['#ff9900', '150'], ['#ff2800', '200']], SNOWF = [['#f2f2ff', '0'], ['#a0d2ff', '10'], ['#218cff', '20'], ['#0041ff', '30'], ['#faf500', '40'], ['#ff9900', '50'], ['#ff2800', '60'], ['#b40068', '70']];
const RAD = [['#f2f2ff', '0'], ['#a0d2ff', '1'], ['#218cff', '5'], ['#0041ff', '10'], ['#faf500', '20'], ['#ff9900', '30'], ['#ff2800', '50'], ['#b40068', '80']];
function legend() {
  const el = $('legend'), v = S.view, row = (c, s) => `<div><i style="background:${c}"></i>${esc(s)}</div>`; let h = '';
  if (v === 'risk') h = `<b>${esc(t('Slope risk today'))}</b>` + RCOL.map((c, i) => row(c, t(RNAME[i + 1]))).reverse().join('') + `<div style="opacity:.75;line-height:1.35;margin-top:4px">${esc(t('Hatching: cliffs and gullies. Tap a slope to see why.'))}</div>`;
  if (v === 'slope') h = `<b>${esc(t('Slope angle'))}</b>` + SBIN.map((b, i) => row(b[1], SBIN[i + 1] ? `${b[0]}–${SBIN[i + 1][0]}°` : b[0] + '°+')).join('');
  if (v === 'aspect') h = `<b>${esc(t('Slope faces'))}</b>` + roseSVG(null, 104, true);
  if (v === 'snowd') h = `<b>${esc(t('Snow depth, cm'))}</b>` + SNOWD.slice().reverse().map(x => row(x[0], x[1] + '+')).join('') + `<div id="jsT"></div>`;
  if (v === 'snowf24h') h = `<b>${esc(t('New snow 24 h, cm'))}</b>` + SNOWF.slice().reverse().map(x => row(x[0], x[1] + '+')).join('') + `<div id="jsT"></div>`;
  if (v === 'radar') h = `<b>${esc(t('Radar, mm/h'))}</b>` + RAD.slice().reverse().map(x => row(x[0], x[1] + '+')).join('');
  if (!h && S.traps) h = `<b>${esc(t('Terrain traps'))}</b>` + row('#d6145a', t('Above cliffs')) + row('#463cdc', t('Gully or creek bed'));
  if (!DESK()) { const ink = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 140 ? '#101114' : '#fff'; }, cells = {risk: RCOL.map((c, i) => [c, t(RNAME[i + 1])]), slope: SBIN.map((b, i) => [b[1], b[0] + '°' + (SBIN[i + 1] ? '' : '+')]), aspect: ASPC.map((c, i) => [c, ASP[i]]), snowd: SNOWD.map((x, i) => [x[0], x[1] + (i ? '' : ' cm')]), snowf24h: SNOWF.map((x, i) => [x[0], x[1] + (i ? '' : ' cm')]), radar: RAD.map((x, i) => [x[0], x[1] + (i ? '' : ' mm')])}[v] || (S.traps ? [['#d6145a', t('Above cliffs')], ['#463cdc', t('Gully or creek bed')]] : null); h = cells ? cells.map(([c, l]) => `<span style="background:${c};color:${ink(c)}">${esc(l)}</span>`).join('') : ''; }
  if (h) el.innerHTML = h; el.classList.toggle('open', !!h && !(drawing && DESK()) && !PB.open); JSnow.stamp();
}
function setView(v) { S.view = S.view === v ? 'none' : v; save(); if (!DESK() && SH.st !== 'min') setSheet('min'); applyView(); if (S.view === 'radar') Radar.play(true); syncSheet(); }
function setBase(b) { S.base = b; save(); whenMap(() => { ['winter', 'std', 'photo'].forEach(x => map.setLayoutProperty('b-' + x, 'visibility', x === b ? 'visible' : 'none')); map.setPaintProperty('hill', 'hillshade-exaggeration', b === 'winter' ? .5 : b === 'photo' ? .15 : .3); }); document.querySelectorAll('#basePop button').forEach(x => x.classList.toggle('on', x.dataset.b === b)); }
function set3D(on) { S.is3d = on; save(); $('b3d').classList.toggle('on', on); $('b3dm').classList.toggle('on', on); whenMap(() => { if (on) map.setTerrain({source: 'dem', exaggeration: +S.exag}); map.easeTo({pitch: on ? PITCH : 0, duration: calm() ? 0 : 700}); if (!on) map.once('moveend', () => { if (!S.is3d) map.setTerrain(null); }); }); }
function refreshNames() { whenMap(() => { const f = map.getLayoutProperty('o-peak', 'text-field'); f[1] = NAMEX(); map.setLayoutProperty('o-peak', 'text-field', f.slice()); map.setLayoutProperty('o-hut', 'text-field', ['coalesce', NAMEX(), '']); }); }
function drawVolc() { const r = volcRadius(); setSrc('volc', FC(r ? [{type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [circle(CRATER, r)]}}] : [])); }
function drawStations() { setSrc('st', FC(AMD ? AMD.st.filter(s => s.snow != null).map(s => POINT(s.ll, {l: `${s.snow} cm`, code: s.code})) : [])); }
async function drawTours() { whenMap(() => ['t-tour', 't-piste', 't-hit', 'o-path'].forEach(l => map.setLayoutProperty(l, 'visibility', S.tours || l === 'o-path' ? 'visible' : 'none'))); if (S.tours) { try { const d = await loadTours(); setSrc('tours', FC(d.map(x => LINE(x.c, {k: x.k, d: x.d, id: x.id})))); } catch (e) { toast('Ski tour lines are not available right now'); } } }

/* JMA snow analysis: measured depth and radar combined on a 1 km grid, updated hourly */
const JSnow = {t: null, shown: null, at: 0,
  async show(el) { if (!el) { if (this.shown) whenMap(() => { if (map.getLayer('jsnow')) map.setPaintProperty('jsnow', 'raster-opacity', 0); }); this.shown = null; return; } this.shown = el;
    try { const {d} = await jget('snowmap', 'https://www.jma.go.jp/bosai/jmatile/data/snow/targetTimes.json'); const c = d.filter(x => !x.elements || x.elements.includes(el)).sort((a, b) => b.basetime.localeCompare(a.basetime) || b.validtime.localeCompare(a.validtime)), x = c.find(q => q.validtime === q.basetime) || c[0]; if (this.shown !== el) return; this.at = Date.parse(x.validtime.replace(/(....)(..)(..)(..)(..)(..)/, '$1-$2-$3T$4:$5:$6Z'));
      const url = `https://www.jma.go.jp/bosai/jmatile/data/snow/${x.basetime}/${x.member || 'none'}/${x.validtime}/surf/${el}/{z}/{x}/{y}.png`; whenMap(() => { if (map.getLayer('jsnow')) map.removeLayer('jsnow'); if (map.getSource('jsnow')) map.removeSource('jsnow'); map.addSource('jsnow', {type: 'raster', tiles: [url], tileSize: 256, minzoom: 8, maxzoom: 8, attribution: '気象庁'}); map.addLayer({id: 'jsnow', type: 'raster', source: 'jsnow', paint: {'raster-opacity': .62, 'raster-resampling': 'linear'}}, 'volc-f'); }); this.stamp(); } catch (e) { toast('Snow map is not available right now'); } },
  stamp() { const e = $('jsT'); if (e && this.at) e.textContent = t('JMA, {t}', {t: jstHM(this.at)}); }};
const jmaT = s => Date.parse(s.replace(/(....)(..)(..)(..)(..)(..)/, '$1-$2-$3T$4:$5:$6Z'));
/* Radar: 1 h observed + 1 h forecast, cross-faded on one canvas so it moves instead of blinking */
const Radar = {on: false, playing: false, f: [], pos: 12, raf: 0, last: 0, cv: null,
  async show(on) { if (on === this.on) return; this.on = on; document.body.classList.toggle('radar', on); $('tbar').classList.toggle('open', on && !drawing && !PB.open); syncSheet(); if (!on) { this.play(false); whenMap(() => { if (map.getLayer('radar')) map.setLayoutProperty('radar', 'visibility', 'none'); }); return; }
    try { const B = 'https://www.jma.go.jp/bosai/jmatile/data/nowc/', [a, b] = await Promise.all([jget('radar', B + 'targetTimes_N1.json'), jget(null, B + 'targetTimes_N2.json')]); const past = a.d.map(x => [x.basetime, x.validtime]).sort((p, q) => p[1].localeCompare(q[1])).slice(-13), fut = b.d.map(x => [x.basetime, x.validtime]).filter(x => x[1] > past[past.length - 1][1]).sort((p, q) => p[1].localeCompare(q[1])).slice(0, 12);
      const c = zone().c, X = Math.floor(lon2x(c[0], 8)) - 1, Y = Math.floor(lat2y(c[1], 8)) - 1; this.f = past.concat(fut).map(([bt, vt]) => ({t: jmaT(vt), url: (i, j) => `${B}${bt}/none/${vt}/surf/hrpns/8/${X + i}/${Y + j}.png`, c: null})); this.now = past.length - 1; $('rpScrub').max = this.f.length - 1; this.pos = this.now;
      if (!this.cv) { this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = 768; } const co = [[x2lon(X, 8), y2lat(Y, 8)], [x2lon(X + 3, 8), y2lat(Y, 8)], [x2lon(X + 3, 8), y2lat(Y + 3, 8)], [x2lon(X, 8), y2lat(Y + 3, 8)]];
      whenMap(() => { if (!map.getSource('radar')) { map.addSource('radar', {type: 'canvas', canvas: this.cv, coordinates: co, animate: false}); map.addLayer({id: 'radar', type: 'raster', source: 'radar', paint: {'raster-opacity': .75, 'raster-resampling': 'linear', 'raster-fade-duration': 0}}, 'volc-f'); } else { map.getSource('radar').setCoordinates(co); map.setLayoutProperty('radar', 'visibility', this.on ? 'visible' : 'none'); } });
      await this.load(this.now); this.draw(); this.play(!calm()); pool(this.f.map((_, i) => i), 4, i => this.load(i)); } catch (e) { toast('Radar is not available right now'); } },
  async load(i) { const f = this.f[i]; if (!f || f.c || f.l) return; f.l = 1; const c = document.createElement('canvas'); c.width = c.height = 768; const g = c.getContext('2d'); await Promise.all([0, 1, 2].flatMap(x => [0, 1, 2].map(y => new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.drawImage(im, x * 256, y * 256); ok(); }; im.onerror = ok; im.src = f.url(x, y); })))); f.c = c; if (Math.abs(i - this.pos) < 1.01) this.draw(); },
  draw() { const n = this.f.length; if (!n || !this.cv) return; const i = Math.max(0, Math.min(n - 1, Math.floor(this.pos))), k = this.pos - i, g = this.cv.getContext('2d'), a = this.f[i], b = this.f[i + 1]; g.clearRect(0, 0, 768, 768); if (a.c) { g.globalAlpha = 1 - k; g.drawImage(a.c, 0, 0); } if (b && b.c && k > 0) { g.globalAlpha = k; g.drawImage(b.c, 0, 0); } g.globalAlpha = 1;
    const s = MAPOK && STYLED && map.getSource('radar'); if (s && s.play) { s.play(); s.pause && requestAnimationFrame(() => s.pause()); } $('rpScrub').value = this.pos; const q = this.f[Math.round(this.pos)]; $('rpNow').textContent = jstHM(q.t) + (Math.round(this.pos) > this.now ? ' ' + t('forecast') : ''); },
  play(on) { this.playing = on && this.on && this.f.length > 1; $('rpPlay').innerHTML = ic(this.playing ? 'pause' : 'play'); cancelAnimationFrame(this.raf); if (!this.playing) return; this.last = performance.now(); const tick = now => { if (!this.playing) return; const dt = Math.min(.1, (now - this.last) / 1000); this.last = now; this.hold = (this.hold || 0) - dt; if (this.hold <= 0) { this.pos += dt * 5; if (this.pos >= this.f.length - 1) { this.pos = this.f.length - 1; this.draw(); this.pos = 0; this.hold = .9; } else this.draw(); } this.raf = requestAnimationFrame(tick); }; this.raf = requestAnimationFrame(tick); },
  seek(p) { this.play(false); this.pos = +p; this.draw(); }};

function roseSVG(vals, size, labels, hot) { const c = size / 2, r = c - 2, mx = vals ? Math.max(...vals, 1e-9) : 1; let p = ''; for (let i = 0; i < 8; i++) { const a0 = (i * 45 - 21.5 - 90) * D2R, a1 = (i * 45 + 21.5 - 90) * D2R, rr = vals ? Math.max(r * .2, r * Math.sqrt(vals[i] / mx)) : r, fill = hot ? (hot[i] ? 'var(--red)' : 'var(--line)') : ASPC[i]; p += `<path d="M${c},${c}L${c + rr * Math.cos(a0)},${c + rr * Math.sin(a0)}A${rr},${rr} 0 0 1 ${c + rr * Math.cos(a1)},${c + rr * Math.sin(a1)}Z" fill="${fill}" ${vals && !vals[i] ? 'fill-opacity=".18"' : ''}/>`; if (labels) { const la = (i * 45 - 90) * D2R, lr = r * .68; p += `<text x="${c + lr * Math.cos(la)}" y="${c + lr * Math.sin(la) + 3.5}" font-size="${size > 90 ? 11 : 9.5}" font-weight="650" fill="${hot ? hot[i] ? '#fff' : 'var(--mute)' : '#101114'}" text-anchor="middle">${esc(ASP[i])}</text>`; } } return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${p}</svg>`; }

/* One detail card at a time: a popup beside the spot on a computer, a card at the bottom edge on a phone */
let cardNow = null;
function bubble(ll, box, o = {}) {
  if (DESK()) return new maplibregl.Popup(Object.assign({closeButton: false}, o)).setLngLat(ll).setDOMContent(box).addTo(map);
  const old = cardNow, cbs = [], c = {on(e, f) { cbs.push(f); return c; }, remove() { if (c.done) return; c.done = true; if (cardNow === c) { cardNow = null; $('card').classList.remove('open'); document.body.classList.remove('carded'); syncSheet(); } cbs.forEach(f => f()); }};
  cardNow = c; if (old) old.remove(); $('cardB').replaceChildren(box); SH.st = 'min'; document.body.classList.add('carded'); $('card').classList.add('open'); syncSheet();
  requestAnimationFrame(() => { if (cardNow !== c) return; const y = map.project(ll).y, lim = innerHeight - $('card').offsetHeight - 70; if (y > lim) map.panBy([0, y - lim], {duration: calm() ? 0 : 300}); }); return c;
}
$('cardX').onclick = () => { if (cardNow) cardNow.remove(); };

/* ---------- tap anywhere: what is this slope? ---------- */
let spotPop = null;
const riskPill = c => `<span class="rk" style="background:${c ? RCOL[c - 1] : 'var(--raise)'};color:${c > 3 ? '#fff' : c ? '#101114' : 'inherit'}">${esc(t(RNAME[c]))}</span>`;
async function spot(ll, title) {
  if (!MAPOK) return; if (spotPop) spotPop.remove(); const box = document.createElement('div'); box.className = 'spot'; box.innerHTML = `<div class="sk" style="height:90px"></div>`; const pop = spotPop = bubble(ll, box, {offset: title ? 26 : 10, maxWidth: '290px'}); setSrc('hl', FC([POINT(ll)])); pop.on('close', () => { if (spotPop === pop) { spotPop = null; if (!PB.open) setSrc('hl', FC()); } });
  try { const [a, r] = await Promise.all([elevAt(ll), probeSlope(ll)]); if (spotPop !== pop) return; const why = []; if (r.s >= 25) why.push(r.s >= 30 ? t('Steep enough to slide') : t('Just under slide angle')); if (r.probA) why.push(t('Wind-loaded side today')); if (r.run) why.push(t('Slides from above can reach here')); if (r.cliff) why.push(t('Cliff below: even a small slide would carry you over it')); if (r.gully) why.push(t('In a gully or creek bed: snow piles up deep')); if (!why.length) why.push(t('Gentle, with nothing steep close above'));
    const vr = volcRadius(); if (vr && hav(ll, CRATER) < vr) why.unshift(t('Inside the closed volcanic zone'));
    box.innerHTML = `${title ? `<h3>${esc(title)}</h3>` : ''}<div>${riskPill(r.cat)}</div><div class="kv"><div><b>${fmt(a.e)} m</b><span>${esc(t('elevation'))}</span></div><div><b>${fmt(a.s[0])}°</b><span>${esc(t('slope'))}</span></div><div><b>${a.s[0] < 5 ? '–' : esc(ASP[aspIdx(a.s[1])])}</b><span>${esc(t('faces'))}</span></div></div><p class="small">${why.map(esc).join('. ')}.</p><p class="tiny muted" style="margin:6px 0 10px">${ll[1].toFixed(5)}, ${ll[0].toFixed(5)}</p><div class="btns"><button class="btn sm fav${favAt(ll) >= 0 ? ' on' : ''}" data-a="fv" aria-label="${esc(t('Favourite'))}">${ic('star')}</button><button class="btn sm" data-a="rt">${esc(t('Route from here'))}</button><button class="btn sm" data-a="cp" aria-label="${esc(t('Copy coordinates'))}">${ic('copy')}</button></div>`;
    box.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'fv') b.classList.toggle('on', toggleFav(ll, title, a.e)); else if (b.dataset.a === 'rt') { pop.remove(); startDraw(); edAdd(ll); } else copyText(`${ll[1].toFixed(5)}, ${ll[0].toFixed(5)}`); };
  } catch (e) { box.innerHTML = `<p class="small">${esc(t('No terrain data for this spot right now.'))}</p>`; }
}
async function copyText(s) { try { await navigator.clipboard.writeText(s); toast('Copied'); } catch (e) { toast(s); } }
if (MAPOK) {
  map.on('click', e => { if (drawing || PB.open) return; if (spotPop) { spotPop.remove(); return; } const q = l => STYLED && map.getLayer(l) ? map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], {layers: [l]}) : [];
    const s = q('st')[0]; if (s) { const st = AMD.st.find(x => x.code === s.properties.code); if (st) { const box = document.createElement('div'); box.innerHTML = `<b>${esc(LANG === 'ja' ? st.name : st.en)}</b> <span class="muted small">${st.alt} m</span><div style="margin-top:6px">${fmt(st.snow)} cm · +${fmt(st.s24)} cm / 24 h<br>${fmt(st.temp, 1)} °C · ${fmt(st.wind, 1)} m/s</div><div class="tiny muted" style="margin-top:4px">${esc(t('JMA, measured {t}', {t: jstHM(AMD.at)}))}</div>`; spotPop = bubble(st.ll, box, {offset: 10}); spotPop.on('close', () => { spotPop = null; }); return; } }
    { const f = q('sv-hit')[0]; if (f) { const r = ls.get('nadare.routes', []).find(x => x.name === f.properties.n && (x.g || '') === shownG); if (r) { openRoute(r); return; } } }
    if (S.tours) { const f = q('t-hit')[0]; if (f) { loadTours().then(d => { const x = d.find(y => y.id === f.properties.id); if (x) analyze(x.c, x.name || t('Ski tour')); }); return; } }
    const pk = q('o-peak')[0]; if (pk) { spot(pk.geometry.coordinates.slice(0, 2), nm(pk.properties)); return; } spot([e.lngLat.lng, e.lngLat.lat]); });
  /* moving the map puts the panel away, as in any map app */
  map.on('dragstart', e => { if (!DESK() && e.originalEvent && SH.st !== 'min' && !cardNow) setSheet('min'); });
  setTimeout(() => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 5000);
  let ro = 0; map.on('mousemove', e => { const el = $('readout'); if (!S.cursor || PB.open || !matchMedia('(pointer:fine)').matches || map.getZoom() < 11) { el.style.visibility = 'hidden'; return; } if (ro) return; ro = requestAnimationFrame(() => { ro = 0; const {lng, lat} = e.lngLat, h = elevSync(lng, lat); if (isNaN(h)) { demTile(Math.floor(lon2x(lng, DEMZ)), Math.floor(lat2y(lat, DEMZ))).catch(() => {}); el.style.visibility = 'hidden'; return; } const [s, a] = slopeSync(lng, lat); el.textContent = `${fmt(h)} m · ${fmt(s)}° ${s >= 5 ? ASP[aspIdx(a)] : ''}`; el.style.visibility = 'visible'; el.style.transform = `translate(${e.originalEvent.clientX + 14}px,${e.originalEvent.clientY + 16}px)`; }); });
  map.getCanvasContainer().addEventListener('mouseleave', () => { $('readout').style.visibility = 'hidden'; });
}
