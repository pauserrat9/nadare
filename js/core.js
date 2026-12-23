'use strict';
/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ls = {get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} }};
const D2R = Math.PI / 180, HOUR = 3.6e6;
const fmt = (n, d = 0) => n == null || isNaN(n) ? '–' : Number(n).toFixed(d).replace(/^-(0(\.0+)?)$/, '$1').replace('-', '−');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DESK = () => innerWidth >= 900;
const sum = a => a.reduce((s, x) => s + (x || 0), 0);
const nums = a => a.filter(x => x != null && !isNaN(x));
const quant = (a, q) => { const b = nums(a).sort((x, y) => x - y); if (!b.length) return null; const i = (b.length - 1) * q, l = Math.floor(i); return b[l] + (b[Math.min(b.length - 1, l + 1)] - b[l]) * (i - l); };
const jst = t => new Date(t + 9 * HOUR);
const jstDay = t => jst(t).toISOString().slice(0, 10);
const jstHM = t => jst(t).toISOString().slice(11, 16);
const jstMid = t => { const d = jst(t); d.setUTCHours(0, 0, 0, 0); return d.getTime() - 9 * HOUR; };
let toastH = 0;
function toast(m, kind) { const el = $('toast'); el.textContent = t(m); el.dataset.k = kind || ''; el.classList.add('on'); clearTimeout(toastH); toastH = setTimeout(() => el.classList.remove('on'), 2200); }

/* ---------- settings ---------- */
const DEF = {v: 2, lang: null, theme: 'auto', zone: 'asahi', day: 0, base: 'winter', is3d: true, exag: 1.3, view: 'none', traps: false, risky: false, slopeOp: .62, slopeMin: 27, aspMin: 25, model: 'blend', grp: 'small', spacing: false, band: 0, pbSpeed: 1, cursor: true, stations: true, tours: false};
const S = (() => { const o = ls.get('nadare.s', {}); if (o.v !== 2) { const k = {}; ['lang', 'zone', 'exag', 'grp', 'spacing', 'pbSpeed', 'is3d'].forEach(f => { if (o[f] != null) k[f] = o[f]; }); return Object.assign({}, DEF, k); } return Object.assign({}, DEF, o); })();
const save = () => ls.set('nadare.s', S);

/* ---------- danger scale ---------- */
const DCOL = ['#8b93a1', '#4fb548', '#ffe11a', '#f7941e', '#e5202b', '#17181c'], DINK = ['#fff', '#08210a', '#2b2500', '#2e1700', '#fff', '#fff'];
const DNAME = ['–', 'Low', 'Moderate', 'Considerable', 'High', 'Very high'];
const DADV = ['', 'Generally safe conditions. Watch for unstable snow on isolated steep terrain.', 'Heightened danger on specific terrain. Evaluate snow and terrain carefully.', 'Dangerous conditions. Careful snowpack evaluation, cautious route-finding and conservative decisions are essential.', 'Very dangerous. Travel in avalanche terrain is not recommended.', 'Avoid all avalanche terrain.'];

/* ---------- language ---------- */
const ASPL = {en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], ca: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], ja: ['北', '北東', '東', '南東', '南', '南西', '西', '北西']};
const LI = {es: 0, ca: 1, ja: 2};
const pickLang = () => { const n = (navigator.language || 'en').slice(0, 2); return S.lang || (['es', 'ca', 'ja'].includes(n) ? n : 'en'); };
let LANG = pickLang(), ASP = ASPL[LANG];
document.documentElement.lang = LANG;
const LOC = () => LANG === 'ja' ? 'ja-JP' : LANG === 'en' ? 'en-GB' : LANG;
const aspIdx = d => Math.round(((d % 360) + 360) % 360 / 45) % 8;
function t(k, v) { let s = k; const r = DICT[k]; if (r && LANG !== 'en' && r[LI[LANG]] != null) s = r[LI[LANG]]; if (v) s = s.replace(/\{(\w+)\}/g, (m, n) => v[n] != null ? v[n] : m); return s; }
/* static HTML text and attributes that exactly match a dictionary key are translated in place */
const SKIP = new Set(['SCRIPT', 'STYLE', 'PRE', 'TEXTAREA']);
function trText(n) { const cur = n.nodeValue, orig = n.__tr !== undefined && cur === n.__tr ? n.__o : cur, k = orig.trim(); if (!k) return; const out = DICT[k] ? orig.replace(k, t(k)) : orig; n.__o = orig; n.__tr = out; if (cur !== out) n.nodeValue = out; }
function trAttr(el) { for (const a of ['title', 'aria-label', 'placeholder']) { const cur = el.getAttribute && el.getAttribute(a); if (!cur) continue; const m = el.__at || (el.__at = {}), orig = m[a] && m[a][1] === cur ? m[a][0] : cur; if (!DICT[orig]) continue; const out = t(orig); m[a] = [orig, out]; if (cur !== out) el.setAttribute(a, out); } }
function trTree(root) { if (root.nodeType === 3) { if (root.parentNode && !SKIP.has(root.parentNode.nodeName)) trText(root); return; } if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return; trAttr(root); for (const c of root.childNodes) trTree(c); }
let trBusy = false;
const trObs = new MutationObserver(ms => { if (trBusy) return; trBusy = true; try { for (const m of ms) if (m.type === 'characterData') trTree(m.target); else m.addedNodes.forEach(trTree); } finally { trBusy = false; trObs.takeRecords(); } });

/* ---------- areas. towns = JMA municipality codes; volc = JMA volcano code ---------- */
const BN = ['Alpine', 'Treeline', 'Below treeline'];
const ZONES = [
  {id: 'asahi', name: 'Asahidake 旭岳', c: [142.8543, 43.6636], view: {center: [142.832, 43.657], zoom: 13, bearing: 62}, bands: [2000, 1400, 1000], towns: ['0145800'], volc: '107', jan: true, bandNames: BN},
  {id: 'kuro', name: 'Kurodake · Sounkyo 黒岳', c: [142.9178, 43.6995], view: {center: [142.925, 43.703], zoom: 13, bearing: -140}, bands: [1900, 1400, 950], towns: ['0145700'], volc: '107', jan: true, bandNames: BN},
  {id: 'tokachi', name: 'Tokachidake · Kamihoro 十勝岳', c: [142.678, 43.425], view: {center: [142.662, 43.43], zoom: 12.8, bearing: 115}, bands: [1900, 1400, 1000], towns: ['0146000', '0145900'], volc: '108', jan: true, bandNames: BN},
  {id: 'furano', name: 'Furano · Nishidake 富良野', c: [142.33, 43.318], view: {center: [142.33, 43.32], zoom: 12.8, bearing: -120}, bands: [1300, 1000, 650], towns: ['0122900'], bandNames: ['Upper', 'Mid', 'Lower']}
];
let custom = ls.get('nadare.custom', null); if (custom && custom.c) ZONES.push(custom); 
const zone = () => ZONES.find(z => z.id === S.zone) || ZONES[0];
const bandOf = (e, z = zone()) => { const b = z.bands; return e >= (b[0] + b[1]) / 2 ? 0 : e >= (b[1] + b[2]) / 2 ? 1 : 2; };

/* ---------- geometry ---------- */
const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
const y2lat = (y, z) => Math.atan(Math.sinh(Math.PI - 2 * Math.PI * y / 2 ** z)) / D2R, x2lon = (x, z) => x / 2 ** z * 360 - 180;
function hav(a, b) { const p1 = a[1] * D2R, p2 = b[1] * D2R, h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((b[0] - a[0]) * D2R / 2) ** 2; return 2 * 6371008.8 * Math.asin(Math.sqrt(h)); }
function dest(p, brg, d) { const m = d / 111320; return [p[0] + m * Math.sin(brg * D2R) / Math.cos(p[1] * D2R), p[1] + m * Math.cos(brg * D2R)]; }
function vmean(ds, ws) { let x = 0, y = 0; ds.forEach((d, i) => { x += Math.sin(d * D2R) * ws[i]; y += Math.cos(d * D2R) * ws[i]; }); const a = Math.atan2(x, y) / D2R; return a < 0 ? a + 360 : a; }
const circle = (c, r, n = 72) => { const o = []; for (let i = 0; i <= n; i++) o.push(dest(c, i * 360 / n, r)); return o; };
const FC = f => ({type: 'FeatureCollection', features: f || []});
const LINE = (c, p) => ({type: 'Feature', properties: p || {}, geometry: {type: 'LineString', coordinates: c}});
const POINT = (c, p) => ({type: 'Feature', properties: p || {}, geometry: {type: 'Point', coordinates: c}});

/* ---------- colours ---------- */
const SBIN = [[25, '#8fd3e8'], [30, '#ffe11a'], [35, '#f7941e'], [40, '#e5202b'], [45, '#9b1f8a'], [50, '#3a1d6e']];
const slopeCol = s => { let c = '#9fb0c3'; for (const b of SBIN) if (s >= b[0]) c = b[1]; return c; };
const ASPC = ['#2b6cd8', '#1fa9b8', '#43b04a', '#b5cf3a', '#f4d23a', '#f39a2b', '#e2483c', '#8e4fc2'];
const RCOL = ['#4fb548', '#ffd60a', '#ff9f0a', '#f0352c', '#8f1fb0'], RNAME = ['No avalanche terrain', 'Minor', 'Caution', 'Elevated', 'Serious', 'Extreme'];

/* ---------- icons (one stroke set) ---------- */
const I = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z"/><path d="m3.5 13 8.5 4.5 8.5-4.5"/>', locate: '<path d="M20 4 4 10.6l6.6 2.8L13.4 20 20 4Z"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', chev: '<path d="m9 6 6 6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor"/>', pause: '<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>', prev: '<path d="M18 6v12l-8-6 8-6ZM7 6v12"/>', back: '<path d="m11 7-5 5 5 5M18 7l-5 5 5 5"/>', fwd: '<path d="m13 7 5 5-5 5M6 7l5 5-5 5"/>', cam: '<rect x="3.5" y="7" width="12" height="10" rx="2"/><path d="m15.5 11 5-2.5v7l-5-2.5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>', pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.2"/>', magnet: '<path d="M6 4v7a6 6 0 0 0 12 0V4M6 8h4M14 8h4M10 4v7a2 2 0 0 0 4 0V4"/>', share: '<path d="M12 15V4M8 7.5 12 4l4 3.5M6 12v7h12v-7"/>', edit: '<path d="M5 19h3.5L19 8.5 15.5 5 5 15.5V19Z"/>', file: '<path d="M12 4v11M8 11.5l4 3.5 4-3.5M6 19h12"/>', upload: '<path d="M12 15V4M8 7.5 12 4l4 3.5M6 19h12"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3"/>', route: '<circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="5.5" r="2"/><path d="M8 18.5h6a3.5 3.5 0 0 0 0-7h-4a3 3 0 0 1 0-6h6"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>', print: '<path d="M7 9V4h10v5M7 17H4.5V9.5h15V17H17M7 14h10v6H7z"/>',
  rock: '<path d="M4 18 8 8l5-3 6 6 1 7H4Z"/><path d="m8 8 4 5 7-2M12 13l-1 5"/>', warn: '<path d="M12 4.5 3 19.5h18L12 4.5Z"/><path d="M12 10.5v4M12 17v.01"/>', cross: '<path d="M4 12h16M7.5 8.5 4 12l3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>', boot: '<path d="M8 4v10l-3 2v3h14v-2.5c0-1.5-3-2.5-6-3.5V4H8Z"/>', drop: '<path d="M12 4s6 6.5 6 10.5a6 6 0 0 1-12 0C6 10.500 12 4 12 4Z"/>', tree: '<path d="m12 3.500-5 7h3l-4 6h12l-4-6h3l-5-7ZM12 16.500V21"/>', volcano: '<path d="M4 19 9.500 10h5L20 19H4Z"/><path d="M10.500 7c0-1.500 1.500-1.500 1.500-3M13.500 7.500c0-1.500 1.500-1.500 1.500-3"/>', ice: '<path d="M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9"/>', wind: '<path d="M3 9h11a2.500 2.500 0 1 0-2.500-2.500M3 13h15a2.500 2.500 0 1 1-2.500 2.500M3 17h7"/>', snow: '<path d="M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>', temp: '<path d="M10 14V6a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0Z"/>', rain: '<path d="M7 14a4 4 0 0 1 .500-8 5.500 5.500 0 0 1 10.300 2A3 3 0 0 1 17 14M9 17l-1 3M13 17l-1 3M17 17l-1 3"/>', eye: '<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.500"/>', gauge: '<path d="M4 17a8 8 0 1 1 16 0M12 17l4-6"/>', flag: '<path d="M6 21V4h11l-2.500 4L17 12H6"/>', ext: '<path d="M8 6h10v10M18 6 7 17"/>', bolt: '<path d="M13 3 5 13.500h6L10 21l9-11h-6l0-7Z"/>', mountain: '<path d="M2.500 19 9 8l3.500 5.500L15 10l6.500 9h-19Z"/>'
};
const ic = (n, c) => `<svg class="i${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;
const EMO = {'🪨': 'rock', '⚠️': 'warn', '↔️': 'cross', '🥾': 'boot', '💧': 'drop', '🌲': 'tree', '🌳': 'tree', '🧊': 'ice', '🌋': 'volcano', '♨️': 'volcano', '⛔': 'volcano'};
document.querySelectorAll('[data-ic]').forEach(e => { e.insertAdjacentHTML('afterbegin', ic(e.dataset.ic)); });
