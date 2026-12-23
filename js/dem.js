'use strict';
/* ---------- terrain engine client: two workers, tiles pinned to a worker so each one's cache stays warm ---------- */
const DEMZ = 15;
const TW = (() => {
  let ws = null, seq = 0, local = null; const wait = new Map();
  const canWork = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
  const boot = () => { ws = Array.from({length: Math.min(3, Math.max(2, (navigator.hardwareConcurrency || 4) - 2))}, () => { const w = new Worker('js/terrain-worker.js?v=' + (window.BUILD || Date.now())); w.onmessage = e => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.r); }; return w; }); };
  const main = () => local || (local = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/terrain-worker.js?v=' + window.BUILD; s.onload = ok; s.onerror = no; document.head.append(s); }));
  return m => { if (!canWork) return main().then(() => terrainHandle(m)); if (!ws) boot(); const f = 2 ** Math.max(0, m.z - 13); return new Promise((ok, no) => { m.id = ++seq; wait.set(m.id, [ok, no]); ws[(Math.floor(m.x / f) + 2 * Math.floor(m.y / f)) % ws.length].postMessage(m); }); };
})();
/* synchronous lookups for route maths, from tiles copied to the page */
const DEM = new Map();
function demTile(x, y) { const k = x + '/' + y; if (!DEM.has(k)) { const p = TW({op: 'tile', z: DEMZ, x, y}).then(v => (p.v = v, v)); p.catch(() => DEM.delete(k)); DEM.set(k, p); if (DEM.size > 700) DEM.delete(DEM.keys().next().value); } return DEM.get(k); }
function elevSync(lng, lat) {
  const X = lon2x(lng, DEMZ) * 256 - .5, Y = lat2y(lat, DEMZ) * 256 - .5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
  const g = (i, j) => { const p = DEM.get((i >> 8) + '/' + (j >> 8)); return p && p.v ? p.v.e[(j & 255) * 256 + (i & 255)] : NaN; };
  return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
}
function slopeSync(lng, lat) {
  const st = 7, mx = st / 111320 / Math.cos(lat * D2R), my = st / 111320, e = (i, j) => elevSync(lng + i * mx, lat + j * my);
  const zx = ((e(1, 1) + 2 * e(1, 0) + e(1, -1)) - (e(-1, 1) + 2 * e(-1, 0) + e(-1, -1))) / (8 * st), zy = ((e(-1, 1) + 2 * e(0, 1) + e(1, 1)) - (e(-1, -1) + 2 * e(0, -1) + e(1, -1))) / (8 * st);
  let a = Math.atan2(-zx, -zy) / D2R; if (a < 0) a += 360; return [Math.atan(Math.hypot(zx, zy)) / D2R, a];
}
/* load every tile within `pad` metres of a line */
async function preload(coords, pad = 300) {
  const need = new Set(), add = p => { for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const q = [p[0] + dx * pad / 111320 / Math.cos(p[1] * D2R), p[1] + dy * pad / 111320]; need.add(Math.floor(lon2x(q[0], DEMZ)) + '/' + Math.floor(lat2y(q[1], DEMZ))); } };
  coords.forEach((p, i) => { add(p); if (i) { const a = coords[i - 1], n = Math.floor(hav(a, p) / 300); for (let k = 1; k <= n; k++) add([a[0] + (p[0] - a[0]) * k / (n + 1), a[1] + (p[1] - a[1]) * k / (n + 1)]); } });
  if (need.size > 600) throw new Error(t('Route area too large'));
  const res = await Promise.all([...need].map(k => { const [x, y] = k.split('/').map(Number); return demTile(x, y).catch(() => null); }));
  const ok = res.filter(Boolean); return {n: res.length, ok: ok.length, hi: ok.length ? sum(ok.map(v => v.hi)) / ok.length : 0};
}
async function elevAt(ll) { await preload([ll], 40); return {e: elevSync(...ll), s: slopeSync(...ll)}; }
const riskCtx = () => ({bands: zone().bands, lv: A.length ? A.map(a => a ? a.lvl : 2) : [2, 2, 2], asp: riskyAsp, cols: RCOL});
function probeSlope(ll) { const z = 15, X = lon2x(ll[0], z), Y = lat2y(ll[1], z), x = Math.floor(X), y = Math.floor(Y); return TW({op: 'probe', z, x, y, q: Math.floor((Y - y) * 256) * 256 + Math.floor((X - x) * 256), c: riskCtx()}); }
