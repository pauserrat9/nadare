'use strict';
/* ---------- field pane: observations, checklist, trip plan, live position, slope meter, offline ---------- */
const FLAGS = ['Recent avalanches', 'Shooting cracks', 'Whumpfing (collapse)', 'Heavy snowfall now', 'Wind transporting snow', 'Rapid warming / rain'];
function renderFlags() {
  $('flags').innerHTML = FLAGS.map((f, i) => `<button data-f="${i}">${esc(t(f))}</button>`).join(''); const rec = flags.filter(f => Date.now() - f.t < 48 * HOUR);
  $('flagLog').innerHTML = rec.length ? rec.map((f, i) => `<div class="ritem"><span>${esc(t(f.k))}<small>${esc(agoTxt(f.t))}</small></span><button class="ib" data-x="${f.t}" aria-label="${esc(t('Delete'))}">${ic('close')}</button></div>`).join('') : esc(t('None logged in the last 48 h.'));
  $('flags').querySelectorAll('button').forEach(b => b.onclick = () => { flags.push({t: Date.now(), k: FLAGS[+b.dataset.f]}); ls.set('nadare.flags', flags); renderFlags(); recompute(); toast('Logged: danger estimate updated'); });
  $('flagLog').querySelectorAll('[data-x]').forEach(b => b.onclick = () => { flags = flags.filter(f => f.t !== +b.dataset.x); ls.set('nadare.flags', flags); renderFlags(); recompute(); });
}
const CHECK = ['Read today\'s JAN bulletin and JMA warnings', 'Transceiver on, batteries > 50%, group check done at the car', 'Shovel, probe, (airbag) for everyone', 'First aid, repair kit, headlamp, spare layers, food & hot drink', 'Phone charged + offline map / GPX loaded', 'Trip plan left with someone; 登山届 submitted', 'Turnaround time agreed (well before sunset)', 'Agreed which slopes are off-limits today and why', 'Plan for one at a time on steep slopes; safe spots identified', 'Group talked about goals, fitness and anyone\'s concerns'];
function renderCheck() {
  const k = 'nadare.chk.' + new Date().toDateString(), st = ls.get(k, {}), cnt = () => { const n = Object.values(ls.get(k, {})).filter(Boolean).length; $('chkCount').textContent = `${n} / ${CHECK.length}`; $('chkBar').style.transform = `scaleX(${n / CHECK.length})`; };
  try { Object.keys(localStorage).filter(x => x.startsWith('nadare.chk.') && x !== k).forEach(x => localStorage.removeItem(x)); } catch (e) {}
  $('checklist').innerHTML = CHECK.map((c, i) => `<label class="chk"><input type="checkbox" data-c="${i}" ${st[i] ? 'checked' : ''}><span>${esc(t(c))}</span></label>`).join(''); cnt();
  $('checklist').onchange = e => { const s = ls.get(k, {}); s[e.target.dataset.c] = e.target.checked; ls.set(k, s); cnt(); };
}
const TP = ['tpParty', 'tpCar', 'tpStart', 'tpBack', 'tpContact'];
function updatePlan() {
  const v = Object.fromEntries(TP.map(i => [i, $(i).value])); ls.set('nadare.tp', v); const T = topLvl();
  let x = `${t('TRIP PLAN')} — ${jstDay(refTime())}\n${t('Area')}: ${zone().name}\n`;
  if (R) x += `${t('Route')}: ${R.name} — ${fmt(R.total / 1000, 1)} km, +${fmt(R.up)} m, ${t('max')} ${fmt(R.maxS)}°\n${t('Start point')}: ${R.coords[0][1].toFixed(5)}, ${R.coords[0][0].toFixed(5)}\n`;
  x += `${t('Party')}: ${v.tpParty || '—'}\n${t('Car / start')}: ${v.tpCar || '—'}\n${t('Start')} ${v.tpStart || '—'} · ${t('Back by')} ${v.tpBack || '—'}\n${t('Avalanche danger')}: ${T ? T + ' ' + t(DNAME[T]) : '—'} (${A.some(a => a.ov) ? t('official') : t('estimate')})\n${t('If not back 2 h after {t}: call 110 (police mountain rescue).', {t: v.tpBack || t('return time')})}\n${t('Contact')}: ${v.tpContact || '—'}`;
  $('tpText').textContent = x;
}
TP.forEach(i => $(i).addEventListener('input', updatePlan)); $('tpCopy').onclick = () => copyText($('tpText').textContent);

/* ----- live position: dot, track, and a warning before you are committed ----- */
const G = {id: null, ll: null, acc: 0, trk: [], mk: null, follow: false, warned: 0, last: null};
function gpsStart(follow) {
  if (!navigator.geolocation) { toast('This device has no location service'); return; } G.follow = follow; if (G.id != null) { if (G.ll) fly({center: G.ll, zoom: Math.max(14, MAPOK ? map.getZoom() : 14), duration: 700}); return; }
  G.trk = []; $('trackSub').textContent = t('Finding you…');
  G.id = navigator.geolocation.watchPosition(p => gpsFix([p.coords.longitude, p.coords.latitude], p.coords.accuracy), e => { gpsStop(); toast(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings.' : 'No position yet. Try outside.'); }, {enableHighAccuracy: true, maximumAge: 3000, timeout: 30000}); $('fTrack').classList.add('on'); $('bloc').classList.add('live');
}
function gpsStop() { if (G.id != null) navigator.geolocation.clearWatch(G.id); G.id = null; if (G.mk) { G.mk.remove(); G.mk = null; } setSrc('gps', FC()); setSrc('gpsl', FC()); $('fTrack').classList.remove('on'); $('bloc').classList.remove('live'); $('trackSub').textContent = t('Warns on steep ground or off route'); }
async function gpsFix(ll, acc) {
  const first = !G.ll || !G.mk; G.ll = ll; G.acc = acc; const l = G.trk[G.trk.length - 1]; if (acc < 40 && (!l || hav(l, ll) > 8)) G.trk.push(ll);
  if (MAPOK) { if (!G.mk) { const el = document.createElement('div'); el.className = 'me'; G.mk = new maplibregl.Marker({element: el}).setLngLat(ll).addTo(map); } else G.mk.setLngLat(ll); setSrc('gps', FC([{type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [circle(ll, acc, 48)]}}])); setSrc('gpsl', FC(G.trk.length > 1 ? [LINE(G.trk)] : [])); if (first) fly({center: ll, zoom: 14.5, duration: 1200}); else if (G.follow) map.easeTo({center: ll, duration: 500}); }
  const a = await elevAt(ll).catch(() => null), s = a ? a.s[0] : NaN; let off = null; if (R) { off = 1e9; for (let i = 1; i < R.pts.length; i++) off = Math.min(off, projSeg(ll, R.pts[i - 1], R.pts[i]).d); }
  $('trackSub').textContent = `${a ? fmt(a.e) + ' m · ' + fmt(s) + '°' : ''} ±${fmt(acc)} m${off != null && off < 1e4 ? ' · ' + t('{n} m from route', {n: fmt(off)}) : ''}`;
  const vr = volcRadius(), w = vr && hav(ll, CRATER) < vr ? 'You are inside the closed volcanic zone' : acc < 30 && s >= 30 ? 'You are on avalanche terrain: 30° or steeper' : off != null && off > 60 + acc && off < 5000 ? 'You are off your route' : null;
  if (w && Date.now() - G.warned > 9e4) { G.warned = Date.now(); toast(w); navigator.vibrate && navigator.vibrate([120, 80, 120]); }
}
map.on('dragstart', () => { G.follow = false; });
$('bloc').onclick = () => gpsStart(true);
$('fTrack').onclick = () => { if (G.id == null) { gpsStart(true); return; } const c = G.trk.slice(); gpsStop(); if (c.length > 5) { const rs = ls.get('nadare.routes', []); rs.unshift({name: t('Track') + ' ' + jstDay(Date.now()) + ' ' + jstHM(Date.now()), coords: c, zone: S.zone, t: Date.now(), meta: {}}); ls.set('nadare.routes', rs); renderSaved(); toast('Track saved in Route'); } };

/* ----- slope meter ----- */
let mOn = null;
async function openMeter() {
  $('meter').innerHTML = `<div class="mh"><h2>${esc(t('Slope meter'))}</h2><button class="ib" id="mX" aria-label="${esc(t('Close'))}">${ic('close')}</button></div><div class="big3" id="mV">–</div><p class="center" id="mT" style="font-weight:600;min-height:24px"></p><p class="center small muted" style="margin-top:10px">${esc(t('Lay a ski pole on the slope and put the phone flat on it. Phone sensors are good to about 1 or 2 degrees.'))}</p>`; $('mX').onclick = () => closeModal('meter'); openModal('meter');
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') throw 0; } catch (e) { $('mT').textContent = t('Motion access was not allowed.'); return; }
  let got = false, v = null; mOn = e => { if (e.beta == null) return; got = true; const s = Math.acos(Math.max(-1, Math.min(1, Math.cos(e.beta * D2R) * Math.cos(e.gamma * D2R)))) / D2R, x = s > 90 ? 180 - s : s; v = v == null ? x : v + (x - v) * .18; const r = Math.round(v); $('mV').textContent = r + '°'; $('mT').textContent = t(r < 25 ? 'Below slide angle' : r < 30 ? 'Close to slide angle' : r < 35 ? 'Can slide' : r < 46 ? 'Prime avalanche angle' : 'Very steep, sluffs often'); }; addEventListener('deviceorientation', mOn); setTimeout(() => { if (!got && $('mT')) $('mT').textContent = t('No tilt sensor here. Open Nadare on your phone.'); }, 1500);
}
$('fMeter').onclick = openMeter;
$('fSos').onclick = () => { const c = G.ll || null; $('sos').innerHTML = `<div class="mh"><h2>${esc(t('Emergency'))}</h2><button class="ib" id="eX" aria-label="${esc(t('Close'))}">${ic('close')}</button></div><p class="small muted">${esc(t('Someone buried? Search first: most survivors are dug out by their own group in the first 10 to 15 minutes. Call as soon as one person is free.'))}</p><div class="sosn"><a href="tel:110"><b>110</b>${esc(t('police (mountain rescue)'))}</a><a href="tel:119"><b>119</b>${esc(t('fire / ambulance'))}</a></div><div class="lab">${esc(t('Your position'))}</div><p id="eP" style="font-size:20px;font-weight:700">${c ? `${c[1].toFixed(5)}, ${c[0].toFixed(5)}` : esc(t('Finding you…'))}</p><button class="btn" id="eC" style="margin-top:10px">${ic('copy')}${esc(t('Copy coordinates'))}</button><div class="lab">${esc(t('Say in Japanese'))}</div><p>雪崩です。助けてください。</p><p class="small muted">Nadare desu. Tasukete kudasai.</p>`; openModal('sos'); $('eX').onclick = () => closeModal('sos'); $('eC').onclick = () => copyText($('eP').textContent);
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { const e = $('eP'); if (e) e.textContent = `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)} (±${fmt(p.coords.accuracy)} m)`; }, () => { const e = $('eP'); if (e && !c) e.textContent = t('No position. Read it from your phone’s compass or map app.'); }, {enableHighAccuracy: true, timeout: 20000}); };

/* ----- offline: fetch the current area once; the service worker keeps the tiles ----- */
let offBusy = false;
$('fOffline').onclick = async () => {
  if (offBusy) return; if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) { toast('Reload the page once, then try again'); return; } offBusy = true; const [lon, lat] = zone().c, U = [];
  const add = (z, f) => { const a = Math.floor(lon2x(lon - .085, z)), b = Math.floor(lon2x(lon + .085, z)), c = Math.floor(lat2y(lat + .06, z)), d = Math.floor(lat2y(lat - .06, z)); for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) U.push(f.replace('{z}', z).replace('{x}', x).replace('{y}', y)); };
  for (let z = 9; z <= 15; z++) add(z, GSIT('pale') + '.png'); for (let z = 9; z <= 14; z++) add(z, GSIT('dem_png') + '.png'); add(15, GSIT('dem5a_png') + '.png'); try { add(14, await VT.url()); } catch (e) {}
  let n = 0, bad = 0; $('fOffline').classList.add('on'); const r = await pool(U, 5, async u => { let ok = false; try { const q = await fetch(u); ok = q.ok || q.status === 404; } catch (e) {} if (!ok) bad++; if (++n % 10 === 0) $('offSub').textContent = `${Math.round(n / U.length * 100)}%`; });
  offBusy = false; $('fOffline').classList.remove('on'); if (bad > U.length * .05) { $('offSub').textContent = t('Some tiles failed. Tap to try again.'); return; } const o = ls.get('nadare.off', {}); o[S.zone] = Date.now(); ls.set('nadare.off', o); offLabel(); toast('Saved. This area now opens without signal.');
};
function offLabel() { const o = ls.get('nadare.off', {})[S.zone]; $('offSub').textContent = o ? t('Saved {t}', {t: agoTxt(o)}) : t('Map and terrain for no signal'); }
