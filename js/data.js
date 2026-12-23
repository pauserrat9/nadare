'use strict';
/* ---------- live data. Every feed keeps its last good copy, and the page always knows how old it is ---------- */
const SRC = {}; /* name -> {st:'live'|'saved'|'fail'|'load', at, note} */
const mark = (n, st, at, note) => { SRC[n] = {st, at, note}; };
async function jget(name, url, {text, timeout = 15000} = {}) {
  const c = window.caches ? await caches.open('nadare-data').catch(() => null) : null, key = url.split('?')[0].includes('open-meteo') ? url : url.split('?')[0];
  try {
    const ac = new AbortController(), h = setTimeout(() => ac.abort(), timeout), r = await fetch(url, {signal: ac.signal, cache: 'no-store'}); clearTimeout(h);
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const body = await r.text(), out = text ? body : JSON.parse(body), at = Date.now();
    if (c) c.put(key, new Response(body, {headers: {'x-at': String(at)}})).catch(() => {});
    if (name) mark(name, 'live', at); return {d: out, at, live: true};
  } catch (e) {
    const old = c && await c.match(key); if (old) { const at = +old.headers.get('x-at'), body = await old.text(); if (name) mark(name, 'saved', at); return {d: text ? body : JSON.parse(body), at, live: false}; }
    if (name) mark(name, 'fail', 0, e.message); throw e;
  }
}

/* ----- forecast: four independent models, wind and air temperature at the height of each band ----- */
const MODELS = {jma_seamless: 'JMA', icon_seamless: 'ICON', ecmwf_ifs: 'ECMWF', gfs_seamless: 'GFS'};
const LMOD = {jma_seamless: 'jma_seamless', icon_seamless: 'icon_seamless', ecmwf_ifs: 'ecmwf_ifs025', gfs_seamless: 'gfs_seamless'}; /* ECMWF publishes upper-air data only on its 0.25 deg grid */
const PL = [925, 850, 800, 700];
/* cm of new snow per mm of water. Dry Hokkaido snow is far lighter than the fixed 0.7 weather services use */
function snowRatio(T) { const p = [[-22, 1.3], [-17, 1.7], [-14, 1.8], [-10, 1.45], [-5, 1.1], [-1, .8], [.5, .45], [1.5, 0]]; if (T <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (T <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (T - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return 0; }
/* interpolate a pressure-level profile to height e: [speed, dir, temp] */
function atHeight(lev, i, e) {
  const L = lev.filter(l => l.z[i] != null && l.w[i] != null); if (!L.length) return null; L.sort((a, b) => a.z[i] - b.z[i]);
  let a = L[0], b = L[0]; for (const l of L) { if (l.z[i] <= e) a = l; if (l.z[i] >= e) { b = l; break; } b = l; }
  const f = a === b ? 0 : Math.max(0, Math.min(1, (e - a.z[i]) / (b.z[i] - a.z[i]))), u = l => -l.w[i] * Math.sin(l.d[i] * D2R), v = l => -l.w[i] * Math.cos(l.d[i] * D2R), U = u(a) * (1 - f) + u(b) * f, V = v(a) * (1 - f) + v(b) * f;
  return [Math.hypot(U, V), (Math.atan2(-U, -V) / D2R + 360) % 360, a.T[i] == null || b.T[i] == null ? null : a.T[i] * (1 - f) + b.T[i] * f];
}
/* pure: raw API -> one series per band. mid = median of the models, hi = 75th percentile, used for danger so a split forecast leans cautious */
function buildWX(surf, lev, bands, only) {
  const ids = Object.keys(MODELS).filter(m => !only || only === 'blend' || m === only);
  return bands.map((e, bi) => {
    const h = surf[bi].hourly, n = h.time.length, g = (v, m) => h[v + '_' + m] || h[v] || [], L = {};
    const ts = h.time.map(s => Date.parse(s + ':00+09:00'));
    for (const m of ids) { const k = LMOD[m], q = lev && lev.hourly; if (!q) { L[m] = []; continue; } L[m] = PL.map(p => { const f = v => q[`${v}_${p}hPa_${k}`] || q[`${v}_${p}hPa`]; return {z: f('geopotential_height'), w: f('wind_speed'), d: f('wind_direction'), T: f('temperature')}; }).filter(l => l.z && l.w); }
    const o = {t: ts, T: [], P: [], R: [], Rh: [], SN: [], SNh: [], W: [], Wh: [], WD: [], G: [], FL: [], CC: [], V: [], SD: [], per: {}};
    for (const m of ids) o.per[m] = {SN: [], R: [], W: [], T: []};
    for (let i = 0; i < n; i++) {
      const Ts = [], Ps = [], Sn = [], Rn = [], Ws = [], Ds = [], Gs = [];
      for (const m of ids) {
        const T = g('temperature_2m', m)[i], P = g('precipitation', m)[i], w = atHeight(L[m], i, e), r = T == null ? 0 : snowRatio(T);
        const sn = P == null || T == null ? null : P * r, ra = P == null || T == null ? null : T > 1.5 ? P : T > 0 ? P * T / 1.5 : 0;
        o.per[m].SN.push(sn); o.per[m].R.push(ra); o.per[m].T.push(T); o.per[m].W.push(w ? w[0] : null);
        if (T != null) Ts.push(T); if (P != null) Ps.push(P); if (sn != null) { Sn.push(sn); Rn.push(ra); } if (w) { Ws.push(w[0]); Ds.push(w[1]); } const G = g('wind_gusts_10m', m)[i]; if (G != null) Gs.push(G);
      }
      o.T.push(quant(Ts, .5)); o.P.push(quant(Ps, .5)); o.SN.push(quant(Sn, .5)); o.SNh.push(quant(Sn, .75)); o.R.push(quant(Rn, .5)); o.Rh.push(quant(Rn, .75));
      const w = quant(Ws, .5); o.W.push(w); o.Wh.push(quant(Ws, .75)); o.WD.push(Ws.length ? vmean(Ds, Ws) : null); o.G.push(Math.max(quant(Gs, .5) ?? 0, w ?? 0) || null);
      const med = v => quant(ids.map(m => g(v, m)[i]), .5); o.FL.push(med('freezing_level_height')); o.CC.push(med('cloud_cover')); o.V.push(quant(ids.map(m => g('visibility', m)[i]), .25)); o.SD.push(med('snow_depth'));
    }
    o.daily = surf[bi].daily; return o;
  });
}
let WX = null, WXzone = '';
async function loadWeather() {
  const z = zone(), n = z.bands.length, one = v => v.toFixed(4), mods = Object.keys(MODELS).join(), base = 'https://api.open-meteo.com/v1/forecast?timezone=Asia%2FTokyo&wind_speed_unit=ms&past_days=4&forecast_days=4';
  const [a, b] = await Promise.all([
    jget('forecast', `${base}&latitude=${Array(n).fill(one(z.c[1]))}&longitude=${Array(n).fill(one(z.c[0]))}&elevation=${z.bands}&models=${mods}&daily=sunrise,sunset&hourly=temperature_2m,precipitation,wind_gusts_10m,visibility,cloud_cover,snow_depth,freezing_level_height`),
    jget('ridge', `${base}&latitude=${one(z.c[1])}&longitude=${one(z.c[0])}&models=${Object.values(LMOD)}&hourly=${PL.flatMap(p => ['wind_speed', 'wind_direction', 'temperature', 'geopotential_height'].map(v => `${v}_${p}hPa`))}`).catch(() => null)]);
  if (zone().id !== z.id) return;
  const s = Array.isArray(a.d) ? a.d : [a.d]; s.forEach(x => { const d = x.daily; if (d && !d.sunrise) for (const k in d) if (/^sun(rise|set)_/.test(k) && d[k].some(Boolean)) d[k.split('_')[0]] = d[k]; });
  WX = buildWX(s, b && b.d, z.bands, S.model); WX.raw = [s, b && b.d]; WXzone = z.id;
}

/* ----- the season so far: 60 days, to find layers that may be buried ----- */
let SEASON = null;
function seasonLayers(time, T, P) { /* pure */
  const days = []; time.forEach((s, i) => { const k = s.slice(0, 10); let d = days[days.length - 1]; if (!d || d.k !== k) days.push(d = {k, sn: 0, ra: 0, mx: -99, mn: 99, s: 0, n: 0}); const x = T[i], p = P[i] || 0; if (x == null) return; d.sn += p * snowRatio(x); d.ra += x > 1.5 ? p : 0; d.mx = Math.max(d.mx, x); d.mn = Math.min(d.mn, x); d.s += x; d.n++; });
  days.forEach(d => { d.av = d.n ? d.s / d.n : 0; });
  const out = [], since = i => sum(days.slice(i + 1).map(d => d.sn)); let run = 0;
  days.forEach((d, i) => { const base = sum(days.slice(0, i + 1).map(x => x.sn)); if (base < 20) return;
    if (d.ra >= 1 || d.mx >= 1.5) { const p = out[out.length - 1]; if (p && p.k === 'crust' && p.i === i - 1) { p.i = i; p.d = d.k; p.over = since(i); } else out.push({k: 'crust', i, d: d.k, over: since(i), rain: d.ra >= 1}); }
    run = d.sn < 1.5 && d.av <= -9 ? run + 1 : 0; if (run >= 3) { const p = out[out.length - 1]; if (p && p.k === 'cold' && p.i === i - 1) { p.i = i; p.d = d.k; p.days = run; p.over = since(i); } else out.push({k: 'cold', i, d: d.k, days: run, over: since(i)}); } });
  return {days, layers: out.filter(l => l.over >= 8 && l.over <= 250).slice(-5).reverse()};
}
async function loadSeason() { const z = zone(), {d} = await jget('season', `https://api.open-meteo.com/v1/forecast?timezone=Asia%2FTokyo&latitude=${z.c[1].toFixed(4)}&longitude=${z.c[0].toFixed(4)}&elevation=${z.bands[1]}&past_days=60&forecast_days=1&hourly=temperature_2m,precipitation`); if (zone().id !== z.id) return; const n = d.hourly.time.findIndex(x => Date.parse(x + ':00+09:00') > Date.now()), c = a => n > 0 ? a.slice(0, n) : a; SEASON = seasonLayers(c(d.hourly.time), c(d.hourly.temperature_2m), c(d.hourly.precipitation)); }

/* ----- JMA warnings (new 2026 feed) and volcano levels ----- */
const WNAME = {'02': 'Blizzard warning', '03': 'Heavy rain warning', '05': 'Storm warning', '06': 'Heavy snow warning', '10': 'Heavy rain advisory', '12': 'Heavy snow advisory', '13': 'Snow and gale advisory', '14': 'Thunderstorm advisory', '15': 'Gale advisory', '17': 'Snowmelt advisory', '20': 'Dense fog advisory', '21': 'Dry air advisory', '22': 'Avalanche advisory', '23': 'Low temperature advisory', '24': 'Frost advisory', '25': 'Icing advisory', '26': 'Snow accretion advisory', '32': 'Blizzard emergency warning', '35': 'Storm emergency warning', '36': 'Heavy snow emergency warning'};
const wSev = c => /^3[2-8]$/.test(c) ? 3 : /^0[2-8]$/.test(c) ? 2 : c === '22' ? 2 : 1;
function parseWarnings(j, towns) { /* pure: one document per hazard type, each listing every town */
  const seen = {}; let last = 0; for (const doc of j) { const at = Date.parse(doc.reportDatetime); last = Math.max(last, at); for (const it of (doc.warning && doc.warning.class20Items) || []) if (towns.includes(it.areaCode)) for (const k of it.kinds || []) if (k.code && !/解除|なし/.test(k.status || '')) { const o = seen[k.code]; if (!o || at > o.at) seen[k.code] = {code: k.code, at}; } }
  return {last, list: Object.values(seen).sort((a, b) => wSev(b.code) - wSev(a.code) || b.at - a.at)};
}
let JMA = null, VOLC = null;
async function loadJMA() { const z = zone(); if (!z.towns || !z.towns.length) { JMA = null; delete SRC.warnings; return; } JMA = null; const {d} = await jget('warnings', 'https://www.jma.go.jp/bosai/warning/data/r8/012000.json'); if (zone().id === z.id) JMA = parseWarnings(d, z.towns); }
const CRATER = [142.6755, 43.4232]; /* Tokachidake 62-2 crater, measured on the GSI map */
function parseVolc(j) { const o = {'107': {l: 1}, '108': {l: 1}}; for (const e of j) for (const inf of e.volcanoInfos || []) if (/対象火山/.test(inf.type)) for (const it of inf.items || []) for (const a of it.areas || []) if (o[a.code]) { const c = +it.code; o[a.code] = {l: c >= 11 && c <= 15 ? c - 10 : 2, at: Date.parse(e.reportDatetime)}; } return o; }
async function loadVolcano() { const {d} = await jget('volcano', 'https://www.jma.go.jp/bosai/volcano/data/warning.json'); VOLC = parseVolc(d); }
/* closed radius around the crater: 1.5 km at level 2, 3 km at level 3, treated as 6 km above that */
const volcRadius = () => { const l = VOLC && VOLC['108'] ? VOLC['108'].l : 2; return l <= 1 ? 0 : l === 2 ? 1500 : l === 3 ? 3000 : 6000; };

/* ----- AMeDAS: temperature and wind every 10 min, snow depth only in the on-the-hour file ----- */
let AMD = null;
function parseAmedas(tab, now, hour) { const v = a => a && a[0] != null && (a[1] == null || a[1] === 0) ? a[0] : null, out = []; for (const k in tab) { const s = tab[k], lat = s.lat[0] + s.lat[1] / 60, lon = s.lon[0] + s.lon[1] / 60; if (lat < 43.02 || lat > 44.05 || lon < 142.05 || lon > 143.35) continue; const d = now[k] || {}, h = hour[k] || {}; if (!now[k] && !hour[k]) continue; out.push({code: k, name: s.kjName, en: s.enName, alt: s.alt, ll: [lon, lat], temp: v(d.temp), wind: v(d.wind), wd: d.windDirection ? v(d.windDirection) : null, p1: v(d.precipitation1h), snow: v(h.snow), s6: v(h.snow6h), s12: v(h.snow12h), s24: v(h.snow24h)}); } return out; }
async function loadAmedas() {
  const B = 'https://www.jma.go.jp/bosai/amedas/', lt = (await jget('stations', B + 'data/latest_time.txt', {text: true})).d.trim(), T = Date.parse(lt), key = x => jst(x).toISOString().slice(0, 19).replace(/\D/g, ''), H = Math.floor(T / HOUR) * HOUR;
  const [tab, now] = await Promise.all([jget(null, B + 'const/amedastable.json'), jget(null, `${B}data/map/${key(T)}.json`)]);
  let hr = null, ht = H; for (const x of [H, H - HOUR, H - 2 * HOUR]) { try { hr = (await jget(null, `${B}data/map/${key(x)}.json`)).d; ht = x; if (Object.values(hr).some(v => v.snow)) break; } catch (e) {} }
  AMD = {at: T, snowAt: ht, st: parseAmedas(tab.d, now.d, hr || {})}; if (Date.now() - T > 2 * HOUR) mark('stations', 'saved', T);
}
function nearStations(c, n = 4) { return AMD ? AMD.st.filter(s => s.snow != null).map(s => ({s, d: hav(c, s.ll)})).sort((a, b) => a.d - b.d).slice(0, n) : []; }
const DIR16 = ['', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW', 'N'];

/* ---------- danger estimate ---------- */
let flags = ls.get('nadare.flags', []), A = [], riskyAsp = new Array(8).fill(false);
const refTime = (now = Date.now()) => S.day === 0 ? now : jstMid(now) + (S.day * 24 + 9) * HOUR;
/* A rating copied from JAN is valid until 22:00 on the day it was published, for that area only */
const ovKey = 'nadare.jan';
function janRating(z = zone(), now = Date.now()) { const o = ls.get(ovKey, null); if (!o || o.zone !== z.id || !o.lv || !o.lv.some(Boolean)) return null; const end = jstMid(o.at) + 22 * HOUR; return now < end && jstDay(o.at) === jstDay(now) ? Object.assign({end}, o) : null; }
const winterFloor = T => { const m = jst(T).getUTCMonth() + 1; return m === 12 || m <= 4 ? 2 : 1; };
/* pure: weather series + context -> level with the reasons that produced it */
function assessBand(w, bi, T, cx) {
  const win = h => { const o = []; for (let i = 0; i < w.t.length; i++) if (w.t[i] <= T && w.t[i] > T - h * HOUR) o.push(i); return o; };
  const i24 = win(24), i72 = win(72); if (!i24.length) return null;
  const S1 = (a, ii) => sum(ii.map(i => a[i])), hn24 = S1(w.SN, i24), hn72 = S1(w.SN, i72), H24 = S1(w.SNh, i24), H72 = S1(w.SNh, i72), rain = S1(w.Rh, i24);
  const per = Object.entries(w.per).map(([m, p]) => ({m, n: nums(i24.map(i => p.SN[i])).length, hn: S1(p.SN, i24)})).filter(p => p.n > 18);
  const lo = per.length ? Math.min(...per.map(p => p.hn)) : hn24, hi = per.length ? Math.max(...per.map(p => p.hn)) : hn24;
  const thr = bi === 2 ? 11 : 8.5, blow = H72 >= 5 ? i24.filter(i => (w.Wh[i] || 0) >= thr) : [], wh = blow.length, wdir = wh ? vmean(blow.map(i => w.WD[i] || 0), blow.map(i => w.Wh[i])) : null;
  const Ts = nums(i24.map(i => w.T[i])), tmax = Ts.length ? Math.max(...Ts) : null, tmin = Ts.length ? Math.min(...Ts) : null, now = i24[i24.length - 1];
  const maxW = Math.max(0, ...nums(i24.map(i => w.W[i]))), maxG = Math.max(0, ...nums(i24.map(i => w.G[i])));
  const why = []; let s = 0; const add = (p, k, v, id) => { s += p; why.push({p, k, v, id}); };
  if (H24 >= 15) add(H24 >= 50 ? 3 : H24 >= 30 ? 2 : 1, 'up to {n} cm new snow in 24 h', {n: fmt(H24)}, 'snow');
  if (H72 >= 40) add(H72 >= 80 ? 2 : 1, 'up to {n} cm in 72 h', {n: fmt(H72)}, 'snow');
  if (wh >= 3) add((wh >= 8 ? 2 : 1) + (wh >= 8 && H72 >= 15 && bi < 2 ? 1 : 0), wh >= 8 ? '{n} h of strong wind moving snow' : '{n} h of wind loading', {n: wh}, 'wind');
  if (rain >= 2) add(2, '{n} mm rain on snow', {n: fmt(rain, 1)}, 'rain');
  if (tmax != null && tmax > 1 && (H72 >= 10 || rain > 0)) add(1, 'warming to {n} °C', {n: fmt(tmax, 1)}, 'temp');
  const fl = (cx.flags || []).filter(f => T - f.t < 48 * HOUR && f.t <= T + HOUR); if (fl.length) add(Math.min(3, fl.length + (fl.some(f => f.k === 'Recent avalanches') ? 1 : 0)), '{n} red flag(s) logged', {n: fl.length}, 'flag');
  let lvl = s <= 0 ? 1 : s <= 2 ? 2 : s <= 4 ? 3 : s <= 8 ? 4 : 5; /* 5 is kept for extreme combinations; it is issued on very few days a year */
  if (cx.adv && cx.day === 0) { const m = bi === 2 ? 2 : 3; if (lvl < m) lvl = m; why.push({p: 1, k: 'JMA avalanche advisory active', id: 'warn'}); }
  const floor = winterFloor(T), floored = lvl < floor; if (floored) lvl = floor;
  const est = lvl, ov = cx.jan && cx.day === 0 ? +cx.jan.lv[bi] || 0 : 0; if (ov) lvl = ov;
  const lee = wdir == null ? [] : [-1, 0, 1].map(o => (aspIdx(wdir + 180) + o + 8) % 8);
  return {lvl, est, ov: !!ov, floored, s, why, hn24, hn72, H24, H72, lo, hi, models: per, rain24: rain, wlHrs: wh, wdir, lee, tmax, tmin, tNow: w.T[now], wNow: w.W[now], wdNow: w.WD[now], maxW, maxG, fl: w.FL[now], vis: w.V[now], sd: w.SD[now], jma: !!cx.adv};
}
function computeAll() {
  if (!WX || WXzone !== zone().id) { A = []; return; }
  const T = refTime(), jan = janRating(), cx = {flags, day: S.day, jan, adv: !!(JMA && JMA.list.some(w => w.code === '22'))};
  A = WX.map((w, i) => assessBand(w, i, T, cx)); if (A.some(a => !a)) { A = []; return; }
  const pa = probAspects(), nr = new Array(8).fill(false); pa.forEach(i => { nr[i] = true; }); if (!pa.length && A.some(a => a.H24 >= 20 || a.rain24 >= 2)) nr.fill(true);
  riskyAsp = nr;
}
const probAspects = () => { const j = S.day === 0 && janRating(); return j && j.asp && j.asp.length ? j.asp : [...new Set(A.slice(0, 2).flatMap(a => a ? a.lee : []))]; };
