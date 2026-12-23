/* Terrain engine. Runs in a Web Worker (or on the page if OffscreenCanvas is missing).
   Elevation: GSI 5 m laser DEM at z15 where it exists, GSI 10 m elsewhere, AWS Terrarium as last resort. */
(function (root) {
'use strict';
const D2R = Math.PI / 180, N = 256, NN = N * N;
const canvas = () => typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(N, N) : Object.assign(document.createElement('canvas'), {width: N, height: N});
const ctx = canvas().getContext('2d', {willReadFrequently: true});
const y2lat = (y, z) => Math.atan(Math.sinh(Math.PI - 2 * Math.PI * y / 2 ** z)) / D2R;
const cell = (z, y) => 40075016.686 * Math.cos(y2lat(y + .5, z) * D2R) / (N * 2 ** z);
const GSI = 'https://cyberjapandata.gsi.go.jp/xyz/';
class Gone extends Error {}
async function pixels(url) {
  const r = await fetch(url, {mode: 'cors'});
  if (r.status === 404) throw new Gone();
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const bm = await createImageBitmap(await r.blob(), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'});
  ctx.clearRect(0, 0, N, N); ctx.drawImage(bm, 0, 0); bm.close && bm.close();
  return ctx.getImageData(0, 0, N, N).data;
}
async function gsi(layer, z, x, y) {
  const d = await pixels(`${GSI}${layer}/${z}/${x}/${y}.png`), e = new Float32Array(NN);
  for (let i = 0, k = 0; i < NN; i++, k += 4) { const v = d[k] * 65536 + d[k + 1] * 256 + d[k + 2]; e[i] = v === 8388608 || !d[k + 3] ? NaN : (v < 8388608 ? v : v - 16777216) * .01; }
  return e;
}
async function aws(z, x, y) {
  const d = await pixels(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`), e = new Float32Array(NN);
  for (let i = 0, k = 0; i < NN; i++, k += 4) e[i] = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768;
  return e;
}
function patch(e) { for (let i = 0; i < NN; i++) if (isNaN(e[i])) { let s = 0, n = 0; for (const j of [i - 1, i + 1, i - N, i + N]) if (j >= 0 && j < NN && !isNaN(e[j])) { s += e[j]; n++; } e[i] = n ? s / n : 0; } return e; }
function quarter(p, x, y) { /* upsample one quadrant of the parent tile */
  const o = new Float32Array(NN), ox = (x & 1) * 128, oy = (y & 1) * 128;
  for (let j = 0; j < N; j++) { const fy = Math.min(254.999, Math.max(0, oy + (j + .5) / 2 - .5)), y0 = fy | 0, ty = fy - y0;
    for (let i = 0; i < N; i++) { const fx = Math.min(254.999, Math.max(0, ox + (i + .5) / 2 - .5)), x0 = fx | 0, tx = fx - x0, k = y0 * N + x0;
      o[j * N + i] = (p[k] * (1 - tx) + p[k + 1] * tx) * (1 - ty) + (p[k + N] * (1 - tx) + p[k + N + 1] * tx) * ty; } }
  return o;
}
const cache = new Map(), CAP = 420;
function remember(map, key, make, cap) {
  if (map.has(key)) { const v = map.get(key); map.delete(key); map.set(key, v); return v; }
  const p = make(); map.set(key, p); p.catch(() => map.delete(key));
  while (map.size > cap) map.delete(map.keys().next().value);
  return p;
}
/* -> {e: Float32Array, hi: share of the tile that is real 5 m data} */
function tile(z, x, y) {
  return remember(cache, `${z}/${x}/${y}`, async () => {
    if (z >= 15) {
      const base = quarter((await tile(14, x >> 1, y >> 1)).e, x, y);
      let h = null; try { h = await gsi('dem5a_png', 15, x, y); } catch (e) { if (!(e instanceof Gone)) h = null; }
      if (!h) return {e: base, hi: 0};
      let n = 0; for (let i = 0; i < NN; i++) if (isNaN(h[i])) h[i] = base[i]; else n++;
      return {e: h, hi: n / NN};
    }
    try { return {e: patch(await gsi('dem_png', z, x, y)), hi: 0}; } catch (e) { return {e: await aws(z, x, y), hi: 0, coarse: 1}; }
  }, CAP);
}
async function padded(z, x, y, P) {
  const W = N + 2 * P, out = new Float32Array(W * W), n = 2 ** z, T = {};
  await Promise.all([-1, 0, 1].flatMap(dy => [-1, 0, 1].map(async dx => { if (y + dy < 0 || y + dy >= n) return; try { T[dx + ',' + dy] = (await tile(z, (x + dx + n) % n, y + dy)).e; } catch (e) { if (!dx && !dy) throw e; } })));
  const c = T['0,0'];
  for (let j = 0; j < W; j++) { const gy = j - P, dy = gy < 0 ? -1 : gy > 255 ? 1 : 0;
    for (let i = 0; i < W; i++) { const gx = i - P, dx = gx < 0 ? -1 : gx > 255 ? 1 : 0; let e = T[dx + ',' + dy], lx = gx - dx * N, ly = gy - dy * N;
      if (!e) { e = c; lx = Math.min(255, Math.max(0, gx)); ly = Math.min(255, Math.max(0, gy)); } out[j * W + i] = e[ly * N + lx]; } }
  return {d: out, W};
}
/* Horn slope over ~7 m either side at every zoom >= 14, so 5 m and 10 m data are comparable */
const reach = cs => Math.max(1, Math.round(7 / cs));
function slopeAt(d, W, i, j, k, cs) {
  const a = (j - k) * W + i, b = j * W + i, c = (j + k) * W + i, q = 8 * cs * k;
  const zx = ((d[a + k] + 2 * d[b + k] + d[c + k]) - (d[a - k] + 2 * d[b - k] + d[c - k])) / q;
  const zy = ((d[a - k] + 2 * d[a] + d[a + k]) - (d[c - k] + 2 * d[c] + d[c + k])) / q;
  let as = Math.atan2(-zx, -zy) / D2R; if (as < 0) as += 360;
  slopeAt.s = Math.atan(Math.hypot(zx, zy)) / D2R; slopeAt.a = as;
}
function maxFilt(a, W, r) { /* sliding maximum, O(1) per pixel */
  const tmp = new Float32Array(a.length), o = new Float32Array(a.length), dq = new Int32Array(W + 2 * r + 2);
  const pass = (src, dst, sl, si) => { for (let l = 0; l < W; l++) { let h = 0, t = 0; const o0 = l * sl; for (let i = 0; i < W + r; i++) { if (i < W) { const v = src[o0 + i * si]; while (t > h && src[o0 + dq[t - 1] * si] <= v) t--; dq[t++] = i; } const c = i - r; if (c >= 0) { while (dq[h] < c - r) h++; dst[o0 + c * si] = src[o0 + dq[h] * si]; } } } };
  pass(a, tmp, W, 1); pass(tmp, o, 1, W); return o;
}
function blur(a, W, r) {
  const tmp = new Float32Array(a.length), o = new Float32Array(a.length), w = 2 * r + 1;
  const pass = (src, dst, sl, si) => { for (let l = 0; l < W; l++) { const o0 = l * sl, at = i => src[o0 + Math.min(W - 1, Math.max(0, i)) * si]; let s = 0; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < W; i++) { dst[o0 + i * si] = s / w; s += at(i + r + 1) - at(i - r); } } };
  pass(a, tmp, W, 1); pass(tmp, o, 1, W); return o;
}
const ana = new Map(), TAN_REACH = Math.tan(21 * D2R), RUN = 420;
/* Start zones: 30 deg and steeper, ignoring specks. From each one the fall line is followed downhill until the line of sight
   back to the start drops under 21 deg (a usual reach for small and medium slab avalanches) or 420 m. Cliffs on the way make a trap. */
function runout(d, sm, sl, W, cs) {
  const M = W * W, steep = new Float32Array(M), up = new Uint8Array(M), cliff = new Uint8Array(M); for (let q = 0; q < M; q++) steep[q] = sl[q] >= 30 ? 1 : 0;
  const dens = blur(steep, W, Math.max(1, Math.round(14 / cs))), start = new Uint8Array(M); for (let q = 0; q < M; q++) if (sl[q] >= 30 && dens[q] >= .45) start[q] = sl[q] >= 35 && sl[q] < 45 ? 3 : 2;
  const st = cs > 5 ? 1 : 2, NB = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1], DG = [Math.SQRT2, 1, Math.SQRT2, 1, 1, Math.SQRT2, 1, Math.SQRT2];
  for (let j = 2; j < W - 2; j += st) for (let i = 2; i < W - 2; i += st) { const q0 = j * W + i, sv = start[q0]; if (!sv) continue; let q = q0, L = 0, hit = 0; const e0 = d[q0];
    while (L < RUN) { let b = -1, bg = 0; for (let k = 0; k < 8; k++) { const g = (sm[q] - sm[q + NB[k]]) / DG[k]; if (g > bg) { bg = g; b = k; } } if (b < 0) break; q += NB[b]; L += DG[b] * cs; const x = q % W, y = (q / W) | 0; if (x < 2 || y < 2 || x > W - 3 || y > W - 3) break;
      if ((e0 - d[q]) / L < TAN_REACH) break; if (up[q] < sv) up[q] = sv; if (!hit && L < 170 && L > 8 && sl[q] >= 52) hit = 1; }
    if (hit) for (let a = 0; a < st; a++) for (let c = 0; c < st; c++) cliff[q0 + a * W + c] = 1; }
  const spread = Math.max(1, Math.round(12 / cs)), U = maxFilt(Float32Array.from(up), W, spread); return {up: U, cliff, start};
}
function analyse(z, x, y) {
  return remember(ana, `${z}/${x}/${y}`, async () => {
    const cs = cell(z, y), K = Math.max(1, Math.round(30 / cs)), B = Math.max(1, Math.round(12 / cs)), k = reach(cs), P = Math.min(250, Math.max(K + B + k + 2, Math.round(RUN / cs)));
    const {d, W} = await padded(z, x, y, P), M = W * W, sl = new Float32Array(M), as = new Float32Array(M);
    for (let j = k; j < W - k; j++) for (let i = k; i < W - k; i++) { const q = j * W + i; slopeAt(d, W, i, j, k, cs); sl[q] = slopeAt.s; as[q] = slopeAt.a; }
    const sm = blur(d, W, B), ro = runout(d, sm, sl, W, cs), h = K * cs;
    const o = {sl: new Float32Array(NN), as: new Float32Array(NN), el: new Float32Array(NN), up: new Uint8Array(NN), cliff: new Uint8Array(NN), gully: new Uint8Array(NN)};
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = (j + P) * W + i + P, p = j * N + i; o.sl[p] = sl[q]; o.as[p] = as[q]; o.el[p] = d[q]; o.up[p] = ro.up[q]; o.cliff[p] = ro.cliff[q];
      const lap = (sm[q - K] + sm[q + K] + sm[q - K * W] + sm[q + K * W]) / 4 - sm[q]; o.gully[p] = lap > .09 * h && (ro.up[q] || sl[q] >= 27) ? 1 : 0; }
    return o;
  }, 90);
}
const aspIdx = a => Math.round(a / 45) % 8;
/* one definition of the slope rating, shared by the map layer and the tap popup */
function rate(o, q, c) {
  const s = o.sl[q], e = o.el[q], b = c.bands, bi = e >= (b[0] + b[1]) / 2 ? 0 : e >= (b[1] + b[2]) / 2 ? 1 : 2, l = c.lv[bi] || 2, ai = aspIdx(o.as[q]);
  const probA = !!c.asp[ai] && s >= 25, af = probA ? 1.5 : 1, ss = s < 25 ? 0 : s < 30 ? 1 : s < 35 ? 2 : s < 45 ? 3 : 2;
  let r = ss * l * af; const run = s < 30 && o.up[q] ? .55 * o.up[q] * l * af : 0; if (run > r) r = run;
  if (o.cliff[q] && (ss || o.up[q])) r = Math.max(r, l * 1.6);
  if (o.gully[q] && (ss || o.up[q])) r = Math.max(r * 1.3, l * 1.2);
  return {cat: r <= .01 ? 0 : r < 3 ? 1 : r < 6 ? 2 : r < 10 ? 3 : r < 15 ? 4 : 5, s, e, bi, l, ai, probA, run: o.up[q] && s < 30, cliff: !!o.cliff[q], gully: !!o.gully[q]};
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
async function paint(op, z, x, y, c) {
  const im = new ImageData(N, N), d = im.data;
  if (op === 'dem') { const {e} = await tile(z, x, y); for (let i = 0, k = 0; i < NN; i++, k += 4) { const v = Math.max(0, e[i] + 32768), f = Math.floor(v); d[k] = f >> 8; d[k + 1] = f & 255; d[k + 2] = (v - f) * 256; d[k + 3] = 255; } return im; }
  if (op === 'slope' || op === 'aspect') {
    const cs = cell(z, y), k = reach(cs), {d: g, W} = await padded(z, x, y, k), cols = c.cols.map(hex), cuts = c.cuts;
    for (let j = 0, p = 0; j < N; j++) for (let i = 0; i < N; i++, p += 4) { slopeAt(g, W, i + k, j + k, k, cs); const s = slopeAt.s; if (s < c.min) continue; let col;
      if (op === 'aspect') col = cols[aspIdx(slopeAt.a)]; else { if (c.only && !c.asp[aspIdx(slopeAt.a)]) continue; let b = 0; while (b < cuts.length - 1 && s >= cuts[b + 1]) b++; col = cols[b]; }
      d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 235; }
    return im;
  }
  const o = await analyse(z, x, y);
  if (op === 'risk') { const cols = c.cols.map(hex); for (let q = 0, k = 0; q < NN; q++, k += 4) { const {cat} = rate(o, q, c); if (!cat) continue; const v = cols[cat - 1]; d[k] = v[0]; d[k + 1] = v[1]; d[k + 2] = v[2]; d[k + 3] = cat === 1 ? 90 : 215; } }
  if (op === 'traps') for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) { const k = q * 4; if (o.cliff[q] && (i + j) % 8 < 3) { d[k] = 214; d[k + 1] = 20; d[k + 2] = 90; d[k + 3] = 235; } else if (o.gully[q] && (i - j + 256) % 8 < 3) { d[k] = 70; d[k + 1] = 60; d[k + 2] = 220; d[k + 3] = 235; } }
  return im;
}
async function handle(m) {
  if (m.op === 'tile') { const t = await tile(m.z, m.x, m.y); return {e: t.e.slice(), hi: t.hi}; }
  if (m.op === 'probe') return rate(await analyse(m.z, m.x, m.y), m.q, m.c);
  return createImageBitmap(await paint(m.op, m.z, m.x, m.y, m.c || {}), {colorSpaceConversion: 'none', premultiplyAlpha: m.op === 'dem' ? 'none' : 'premultiply'});
}
root.terrainHandle = handle;
root.terrainTest = {runout, maxFilt, blur, rate, slopeAt, quarter};
if (typeof document === 'undefined' && typeof postMessage === 'function') onmessage = async ev => {
  const m = ev.data; try { const r = await handle(m); postMessage({id: m.id, r}, r.e instanceof Float32Array ? [r.e.buffer] : r.close ? [r] : []); } catch (e) { postMessage({id: m.id, err: String(e && e.message || e)}); }
};
})(typeof self !== 'undefined' ? self : globalThis);
