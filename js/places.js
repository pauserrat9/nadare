'use strict';
/* ---------- OpenStreetMap from vector tiles: ground cover, streams, cliffs, trails, places ---------- */
const VT = (() => {
  let tpl = null; const c = new Map();
  const url = () => tpl || (tpl = jget('osm', 'https://tiles.openfreemap.org/planet').then(r => r.d.tiles[0]).catch(e => { tpl = null; throw e; }));
  const tile = (z, x, y) => { const k = `${z}/${x}/${y}`; if (!c.has(k)) { const p = url().then(u => fetch(u.replace('{z}', z).replace('{x}', x).replace('{y}', y))).then(r => { if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(b => b && b.byteLength ? readVT(b) : null); p.catch(() => c.delete(k)); c.set(k, p); if (c.size > 260) c.delete(c.keys().next().value); } return c.get(k); };
  /* {props, type, g: rings of [lon,lat]} */
  const feats = (vt, layer, z, x, y) => { const L = vt && vt.layers[layer]; if (!L) return []; const o = []; for (let i = 0; i < L.length; i++) { const f = L.feature(i); o.push({p: f.properties, type: f.type, g: f.loadGeometry().map(r => r.map(q => [x2lon(x + q.x / f.extent, z), y2lat(y + q.y / f.extent, z)]))}); } return o; };
  return {tile, feats, url};
})();
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch (e) { out[k] = undefined; } } })); return out; }
const tilesFor = (pts, z) => [...new Set(pts.map(p => Math.floor(lon2x(p[0], z)) + '/' + Math.floor(lat2y(p[1], z))))].map(k => k.split('/').map(Number));
const nm = p => p ? (LANG === 'ja' ? p.name || p['name:en'] : p['name:' + LANG] || p['name:en'] || p['name:latin'] || p.name) || '' : '';

function pip(pt, rings) { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const COVK = p => p.class === 'wood' ? 'forest' : p.subclass === 'scrub' || p.subclass === 'heath' ? 'scrub' : p.subclass === 'bare_rock' ? 'rock' : p.subclass === 'scree' || p.class === 'rock' ? 'scree' : p.class === 'ice' ? 'glacier' : p.class === 'wetland' ? 'wetland' : null;
async function loadCover(pts) {
  const T = tilesFor(pts, 14), M = {}, lines = []; let ok = 0;
  await pool(T, 8, async ([x, y]) => {
    const vt = await VT.tile(14, x, y); ok++; const polys = [];
    const push = (f, k) => { let a = 180, b = 90, c = -180, d = -90; f.g.forEach(r => r.forEach(q => { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); })); polys.push({k, g: f.g, bb: [a, b, c, d]}); };
    VT.feats(vt, 'water', 14, x, y).forEach(f => f.type === 3 && push(f, 'water')); VT.feats(vt, 'landcover', 14, x, y).forEach(f => { const k = COVK(f.p); if (k && f.type === 3) push(f, k); });
    const pri = {rock: 6, scree: 5, glacier: 5, water: 4, scrub: 3, wetland: 2, forest: 1}; polys.sort((a, b) => pri[b.k] - pri[a.k]); M[x + '/' + y] = polys;
    VT.feats(vt, 'waterway', 14, x, y).forEach(f => { if (/river|stream/.test(f.p.class) && f.p.brunnel !== 'tunnel') f.g.forEach(c => lines.push({k: 'stream', c, name: nm(f.p)})); });
    VT.feats(vt, 'mountain_peak', 14, x, y).forEach(f => { if (f.type === 2 && f.p.class === 'cliff') f.g.forEach(c => lines.push({k: 'cliff', c})); });
  });
  if (!ok) return null;
  return {lines, at(p) { const P = M[Math.floor(lon2x(p[0], 14)) + '/' + Math.floor(lat2y(p[1], 14))]; if (P) for (const q of P) if (p[0] >= q.bb[0] && p[0] <= q.bb[2] && p[1] >= q.bb[1] && p[1] <= q.bb[3] && pip(p, q.g)) return q.k; return 'open'; }};
}

/* ---------- trail following: a small routing graph built from the path lines around the route ---------- */
const TRAIL = {nodes: [], adj: [], segs: [], done: new Set(), key: new Map(), grid: new Map()};
function graphAdd(G, pieces) { /* pure: pieces = arrays of [lon,lat]; neighbouring tiles overlap, so loose ends are welded to the nearest line */
  const node = p => { const k = Math.round(p[0] * 2e5) + ',' + Math.round(p[1] * 2e5); if (G.key.has(k)) return G.key.get(k); const i = G.nodes.length; G.nodes.push(p); G.adj.push([]); G.key.set(k, i); return i; };
  const link = (a, b) => { if (a === b) return; const d = hav(G.nodes[a], G.nodes[b]); G.adj[a].push([b, d]); G.adj[b].push([a, d]); };
  const cellOf = p => Math.floor(p[0] * 500) + ',' + Math.floor(p[1] * 500), ends = [];
  for (const c of pieces) { let a = node(c[0]); ends.push(a); for (let i = 1; i < c.length; i++) { const b = node(c[i]); if (a !== b) { link(a, b); const s = [a, b]; G.segs.push(s); const A = G.nodes[a], B = G.nodes[b], n = Math.ceil(hav(A, B) / 80); for (let k = 0; k <= n; k++) { const q = cellOf([A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n]); if (!G.grid.has(q)) G.grid.set(q, new Set()); G.grid.get(q).add(s); } } a = b; } ends.push(a); }
  for (const e of ends) { const P = G.nodes[e]; for (const s of nearSegs(G, P)) { if (s[0] === e || s[1] === e) continue; const h = projSeg(P, G.nodes[s[0]], G.nodes[s[1]]); if (h.d < 8) { G.adj[e].push([s[0], hav(P, G.nodes[s[0]])], [s[1], hav(P, G.nodes[s[1]])]); G.adj[s[0]].push([e, hav(P, G.nodes[s[0]])]); G.adj[s[1]].push([e, hav(P, G.nodes[s[1]])]); } } }
}
function nearSegs(G, p) { const o = new Set(), x = Math.floor(p[0] * 500), y = Math.floor(p[1] * 500); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = G.grid.get((x + i) + ',' + (y + j)); if (c) c.forEach(s => o.add(s)); } return o; }
function projSeg(p, a, b) { const kx = 111320 * Math.cos(p[1] * D2R), ky = 111320, ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky, L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; return {u, d: Math.hypot(ax + u * dx, ay + u * dy), ll: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]}; }
function graphSnap(G, p, max) { let best = null; for (const s of nearSegs(G, p)) { const h = projSeg(p, G.nodes[s[0]], G.nodes[s[1]]); if (h.d <= max && (!best || h.d < best.d)) best = Object.assign(h, {s}); } return best; }
function graphPath(G, A, B) { /* Dijkstra between two snapped points; [] if they are on the same segment, null if the detour is silly */
  if (A.s === B.s) return []; const straight = hav(A.ll, B.ll), lim = Math.max(400, straight * 3.5), D = new Map(), prev = new Map(), q = [];
  const put = (n, d, p) => { if (d < (D.get(n) ?? Infinity) && d < lim) { D.set(n, d); prev.set(n, p); q.push([d, n]); } }; A.s.forEach(n => put(n, hav(A.ll, G.nodes[n]), -1)); let best = Infinity, end = -1;
  while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i; const [d, n] = q.splice(m, 1)[0]; if (d > D.get(n)) continue; if (d >= best) break; if (B.s.includes(n)) { const t = d + hav(G.nodes[n], B.ll); if (t < best) { best = t; end = n; } } for (const [k, w] of G.adj[n]) put(k, d + w, n); }
  if (end < 0) return null; const o = []; for (let n = end; n !== -1; n = prev.get(n)) o.push(G.nodes[n]); return o.reverse();
}
async function loadTrails(ll) { const X = Math.floor(lon2x(ll[0], 14)), Y = Math.floor(lat2y(ll[1], 14)), T = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!TRAIL.done.has((X + i) + '/' + (Y + j))) T.push([X + i, Y + j]); await pool(T, 6, async ([x, y]) => { const vt = await VT.tile(14, x, y); if (TRAIL.done.has(x + '/' + y)) return; TRAIL.done.add(x + '/' + y); graphAdd(TRAIL, VT.feats(vt, 'transportation', 14, x, y).filter(f => f.type === 2 && /^(path|track)$/.test(f.p.class)).flatMap(f => f.g).filter(g => g.length > 1)); }); }

/* ---------- places for search: peaks and stations across all areas, huts and lifts around the current one ---------- */
let IDX = ls.get('nadare.idx3', {});
async function loadIndex(z = zone()) {
  const old = IDX[z.id]; if (old && Date.now() - old.t < 30 * 864e5) return; const out = [], seen = new Set(), [lon, lat] = z.c, grid = (Z, dx, dy) => { const a = Math.floor(lon2x(lon - dx, Z)), b = Math.floor(lon2x(lon + dx, Z)), c = Math.floor(lat2y(lat + dy, Z)), d = Math.floor(lat2y(lat - dy, Z)), o = []; for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) o.push([Z, x, y]); return o; };
  let ok = 0; await pool([...grid(12, .24, .17), ...grid(14, .1, .075)], 8, async ([Z, x, y]) => { const vt = await VT.tile(Z, x, y); ok++;
    const add = (f, k, ll) => { const p = f.p, n = p.name || p['name:en']; if (!n) return; const id = k + n + ll.map(v => v.toFixed(2)); if (seen.has(id)) return; seen.add(id); out.push([p.name || n, p['name:en'] || p['name:latin'] || '', k, +ll[1].toFixed(5), +ll[0].toFixed(5), p.ele != null ? Math.round(+p.ele) : null, p['name:ja-Hira'] || '']); };
    VT.feats(vt, 'mountain_peak', Z, x, y).forEach(f => { if (f.type === 1 && /peak|volcano|saddle/.test(f.p.class)) add(f, f.p.class === 'volcano' ? 'volcano' : 'peak', f.g[0][0]); });
    VT.feats(vt, 'poi', Z, x, y).forEach(f => { if (f.type !== 1) return; const s = f.p.subclass || '', c = f.p.class || '', k = /hut|shelter/.test(s) ? 'hut' : c === 'railway' ? 'station' : /hot_spring|public_bath/.test(s) || /温泉/.test(f.p.name || '') ? 'onsen' : c === 'aerialway' ? 'lift' : null; if (k) add(f, k, f.g[0][0]); });
    VT.feats(vt, 'place', Z, x, y).forEach(f => { if (f.type === 1 && /town|village|city|hamlet/.test(f.p.class)) add(f, 'place', f.g[0][0]); });
    VT.feats(vt, 'transportation_name', Z, x, y).forEach(f => { if (f.type === 2 && f.p.class === 'aerialway') add(f, 'lift', f.g[0][Math.floor(f.g[0].length / 2)]); }); });
  if (ok) { IDX[z.id] = {t: Date.now(), d: out}; ls.set('nadare.idx3', IDX); }
}

/* ---------- ski tours (OpenStreetMap pistes). Best effort: the public query servers are often busy ---------- */
const TOURS = {};
const chain = segs => { segs = segs.filter(x => x && x.length > 1).map(x => x.slice()); if (!segs.length) return []; let l = segs.shift(); while (segs.length) { const e = l[l.length - 1], b = l[0]; let bi = -1, bd = 1e9, m = 0; segs.forEach((g, i) => [[hav(e, g[0]), 0], [hav(e, g[g.length - 1]), 1], [hav(b, g[g.length - 1]), 2], [hav(b, g[0]), 3]].forEach(([d, k]) => { if (d < bd) { bd = d; bi = i; m = k; } })); if (bd > 300) break; const g = segs.splice(bi, 1)[0]; l = m === 0 ? l.concat(g.slice(1)) : m === 1 ? l.concat(g.reverse().slice(1)) : m === 2 ? g.concat(l.slice(1)) : g.reverse().concat(l.slice(1)); } return l; };
function loadTours(z = zone()) {
  if (TOURS[z.id]) return TOURS[z.id];
  const saved = ls.get('nadare.tours.' + z.id, null), fresh = saved && Date.now() - saved.t < 30 * 864e5;
  const p = fresh ? Promise.resolve(saved.d) : (async () => { const [lon, lat] = z.c, bb = [lat - .13, lon - .18, lat + .13, lon + .18].map(v => v.toFixed(4)).join(), q = `[out:json][timeout:20];(way["piste:type"](${bb});relation["piste:type"](${bb});relation["route"="ski"](${bb}););out geom;`;
    let j = null; for (const h of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) { try { const ac = new AbortController(), k = setTimeout(() => ac.abort(), 14000), r = await fetch(h, {method: 'POST', body: 'data=' + encodeURIComponent(q), headers: {'Content-Type': 'application/x-www-form-urlencoded'}, signal: ac.signal}); clearTimeout(k); if (r.ok) { j = await r.json(); break; } } catch (e) {} }
    if (!j) { if (saved) return saved.d; throw new Error('busy'); }
    const g = a => a.map(p => [+p.lon.toFixed(5), +p.lat.toFixed(5)]), d = j.elements.map(e => { const tg = e.tags || {}, c = e.type === 'way' ? g(e.geometry || []) : chain((e.members || []).filter(m => m.type === 'way' && m.geometry).map(m => g(m.geometry))); let len = 0; for (let i = 1; i < c.length; i++) len += hav(c[i - 1], c[i]); return {id: e.type[0] + e.id, name: tg.name || tg['name:en'] || '', k: tg.route === 'ski' || /skitour|backcountry/.test(tg['piste:type'] || '') ? 'tour' : 'piste', d: tg['piste:difficulty'] || '', len, c}; }).filter(x => x.c.length > 1);
    ls.set('nadare.tours.' + z.id, {t: Date.now(), d}); return d; })();
  TOURS[z.id] = p; p.catch(() => { delete TOURS[z.id]; }); return p;
}
