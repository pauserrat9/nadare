"use strict";
/* Saved routes: folders, showing many on the map, picking several to share, and routes received from a link. */
const savedAll = () => ls.get('nadare.routes', []);
const noGo = r => /NO CLIENTS|NO DROP/.test(r.name) ? 1 : 0;

/* ---------- several routes on the map ---------- */
let shownL = [], shownG = null; /* shownG: folder name, or 0 for routes received from a link */
function drawShown() { whenMap(() => setSrc('saved', FC(shownL.map((r, i) => LINE(r.coords, {n: r.name, c: noGo(r), i}))))); }
function showRoutes(L, tag) {
  shownL = L; shownG = L.length ? tag : null; drawShown(); if (!L.length) return;
  const z = L[0].zone; if (z && z !== S.zone && ZONES.some(q => q.id === z)) { S.zone = z; S.band = 0; save(); refresh(); drawTours(); }
  whenMap(() => fit(L.flatMap(r => r.coords), 15.5));
}
function showGroup(g) { const off = shownG === g; showRoutes(off ? [] : savedAll().filter(r => (r.g || '') === g), g); if (!off && !DESK()) setSheet('min'); renderSaved(); }

/* ---------- saving many ---------- */
/* a different line with the same name in the same folder is kept: the new one gets a number */
function importRoutes(list) {
  const rs = savedAll();
  list.forEach(x => {
    const g = x.g || '', line = encPoly(x.coords), base = x.name || t('Route'); let name = base, n = 2, k;
    while ((k = rs.findIndex(r => r.name === name && (r.g || '') === g)) >= 0 && encPoly(rs[k].coords) !== line) name = base + ' (' + n++ + ')';
    const rec = {name, g, coords: x.coords, zone: x.zone, t: Date.now(), meta: Object.assign({}, x.meta, {name})};
    if (k >= 0) rs[k] = rec; else rs.push(rec);
  });
  ls.set('nadare.routes', rs); if (savedAll().length !== rs.length) { toast('Storage is full: delete some routes first'); return false; }
  const z = list[0] && list[0].zone; if (z && z !== S.zone && ZONES.some(q => q.id === z)) setZone(z);
  const gs = new Set(list.map(x => x.g || '')); if (gs.size === 1) openG.add(list[0].g || ''); setTab('route'); setSheet('mid'); renderSaved(); toast(t(list.length === 1 ? '1 route saved' : '{n} routes saved', {n: list.length})); return true;
}

/* ---------- the list ---------- */
const openG = new Set(); let PICK = null, pickL = []; /* Set of positions while picking routes to share, and the list those positions belong to */
const nRoutes = n => t(n === 1 ? '1 route' : '{n} routes', {n});
const box = (a, on) => `<label class="ck"><input type="checkbox" ${a} ${on ? 'checked' : ''}></label>`;
function listHTML(rs, mode, sel, isOpen) {
  const name = r => `${esc(r.name)}${mode === 'in' ? '' : `<small>${new Date(r.t).toLocaleDateString(LOC())}</small>`}`;
  const row = (r, i) => mode === 'pick' ? `<label class="ritem">${box(`data-c="${i}"`, sel.has(i)).replace(/label/g, 'span')}<span class="rn">${name(r)}</span></label>`
    : mode === 'in' ? `<div class="ritem">${box(`data-c="${i}" aria-label="${esc(r.name)}"`, sel.has(i))}<button class="rn" data-o="${i}">${name(r)}</button></div>`
    : `<div class="ritem"><button class="rn" data-o="${i}">${name(r)}</button><button class="ib" data-l="${i}" aria-label="${esc(t('Share route'))}">${ic('share')}</button><button class="ib" data-x="${i}" aria-label="${esc(t('Delete'))}">${ic('trash')}</button></div>`;
  return [...new Set(rs.map(r => r.g || ''))].sort((a, b) => a.localeCompare(b)).map(g => {
    const rows = rs.map((r, i) => (r.g || '') === g ? row(r, i) : '').join(''); if (!g) return rows;
    const G = esc(g), end = mode ? '' : `<button class="btn sm${shownG === g ? ' pri' : ''}" data-show="${G}">${esc(t(shownG === g ? 'Hide' : 'Map'))}</button><button class="ib" data-lg="${G}" aria-label="${esc(t('Share folder'))}">${ic('share')}</button>`;
    return `<details class="folder" data-g="${G}" ${isOpen.has(g) ? 'open' : ''}><summary>${mode ? box(`data-cg="${G}" aria-label="${G}"`) : ''}${ic('chev')}<span>${G}<small>${esc(nRoutes(rs.filter(r => r.g === g).length))}</small></span>${end}</summary>${rows}</details>`;
  }).join('');
}
function wireList(el, rs, sel, isOpen, changed) {
  el.querySelectorAll('details').forEach(d => d.ontoggle = () => d.open ? isOpen.add(d.dataset.g) : isOpen.delete(d.dataset.g));
  el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => openRoute(rs[+b.dataset.o])); if (!sel) return;
  const sync = () => {
    el.querySelectorAll('[data-c]').forEach(c => c.checked = sel.has(+c.dataset.c));
    el.querySelectorAll('[data-cg]').forEach(c => { const ix = rs.map((r, i) => r.g === c.dataset.cg ? i : -1).filter(i => i >= 0), n = ix.filter(i => sel.has(i)).length; c.checked = n === ix.length; c.indeterminate = n > 0 && n < ix.length; }); changed();
  };
  el.querySelectorAll('[data-c]').forEach(c => c.onchange = () => { sel[c.checked ? 'add' : 'delete'](+c.dataset.c); sync(); });
  el.querySelectorAll('[data-cg]').forEach(c => c.onchange = () => { rs.forEach((r, i) => { if (r.g === c.dataset.cg) sel[c.checked ? 'add' : 'delete'](i); }); sync(); }); sync();
}
function renderSaved() {
  const rs = savedAll(), el = $('rSaved'); if (!rs.length) PICK = null;
  if (PICK) { const id = r => (r.g || '') + '\n' + r.name, was = new Set([...PICK].map(i => id(pickL[i]))); PICK = new Set(rs.map((r, i) => was.has(id(r)) ? i : -1).filter(i => i >= 0)); pickL = rs; } /* an account sync can reorder the list */
  $('rPick').hidden = rs.length < 2; $('rPick').textContent = t(PICK ? 'Cancel' : 'Select');
  el.innerHTML = rs.length ? listHTML(rs, PICK ? 'pick' : '', PICK, openG) + (PICK ? `<div class="selbar"><span></span><button class="btn pri" id="rPickGo">${ic('share')}<b>${esc(t('Share link'))}</b></button></div>` : '') : `<span class="small muted">${esc(t('None yet.'))}</span>`;
  wireList(el, rs, PICK, openG, () => { el.querySelector('.selbar span').textContent = PICK.size ? nRoutes(PICK.size) : t('Pick routes or folders'); $('rPickGo').disabled = !PICK.size; });
  if (PICK) { $('rPickGo').onclick = async () => { if (await shareMany(rs.filter((r, i) => PICK.has(i)))) { PICK = null; renderSaved(); } }; return; }
  el.querySelectorAll('[data-show],[data-lg]').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (b.dataset.show != null) showGroup(b.dataset.show); else shareMany(rs.filter(r => r.g === b.dataset.lg)); });
  el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => shareRoute(rs[+b.dataset.l]));
  el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const [gone] = rs.splice(+b.dataset.x, 1); ls.set('nadare.routes', rs); if (shownG && shownG === gone.g) { shownL = rs.filter(r => r.g === shownG); if (!shownL.length) shownG = null; drawShown(); } renderSaved(); toast('Deleted'); });
}
$('rPick').onclick = () => { PICK = PICK ? null : new Set(); renderSaved(); };

/* ---------- a link with many routes ----------
   #p= + {g:[folders], r:[[name, folder, zone, line, note, modes, extras]]}. The part after # is never sent to the site. */
async function shareMany(L) {
  if (!L.length) return false; if (L.length === 1) return sendLink('#r=' + await packRoute(L[0]), L[0].name, L[0].name);
  const g = [...new Set(L.map(r => r.g || ''))];
  const o = {g, r: L.map(r => { const m = r.meta || {}, md = m.modes ? rle(m.modes) : '', one = m.modes && m.modes.length && [...m.modes].every(x => x === m.modes[0]), x = {};
    if (m.keys && m.keys.length && m.keys.length !== r.coords.length) x.k = m.keys; if (m.start) x.s = m.start; if (m.wps && m.wps.length) x.w = m.wps.map(w => [+w.ll[1].toFixed(5), +w.ll[0].toFixed(5), w.type, w.name || '']);
    return [r.name, g.indexOf(r.g || ''), r.zone, encPoly(r.coords), m.desc || '', one ? m.modes[0] : md, ...(Object.keys(x).length ? [x] : [])]; })};
  const title = g.length === 1 && g[0] ? g[0] : nRoutes(L.length);
  return sendLink('#p=' + await deflate(o), title, title + (g.length === 1 && g[0] ? ' · ' + nRoutes(L.length) : ''));
}
function readPack(o) {
  return o.r.map(a => { const c = decPoly(a[3]), x = a[6] || {}, modes = !a[5] ? (a.length > 5 ? null : c.map(() => 'd')) : a[5].length === 1 ? c.map(() => a[5]) : unrle(a[5]);
    const wps = (x.w || []).map(w => ({ll: [w[1], w[0]], type: WPT[w[2]] ? w[2] : 'note', name: String(w[3] || '')}));
    return {name: String(a[0]), g: String(o.g[a[1]] || ''), zone: ZONES.some(z => z.id === a[2]) ? a[2] : null, coords: c, meta: {desc: String(a[4] || ''), modes, keys: x.k || null, wps, start: String(x.s || '')}}; }).filter(r => r.coords.length > 1);
}

/* ---------- received: look first, then save ---------- */
let INBOX = null; const inOpen = new Set(), fromLinks = new WeakSet(); /* lines that came from a link: saving them needs an account */
const needAcct = fn => window.Acct ? Acct.need(fn) : fn();
/* a route opened from a link never replaces one of your own with the same name */
function saveLinked() { const x = {name: R.name, g: '', zone: S.zone, coords: R.coords, meta: R.meta}; needAcct(() => importRoutes([x])); }
async function loadPack() {
  try { const L = readPack(await inflate(location.hash.slice(3))); if (!L.length) throw 0; INBOX = {L, sel: new Set(L.keys())}; L.forEach(r => fromLinks.add(r.coords)); } catch (e) { toast("Couldn't open that shared route"); return; }
  inOpen.clear(); if (new Set(INBOX.L.map(r => r.g)).size === 1) inOpen.add(INBOX.L[0].g);
  setTab('route'); setSheet('mid'); showRoutes(INBOX.L, 0); renderInbox(); $('body').scrollTop = 0;
}
function closeInbox() { INBOX = null; if (location.hash.startsWith('#p=')) history.replaceState(null, '', location.pathname); if (shownG === 0) showRoutes([], null); renderInbox(); }
function renderInbox() {
  const el = $('rIn'); $('p-route').classList.toggle('hasIn', !!INBOX); if (!INBOX) { el.innerHTML = ''; return; }
  const {L, sel} = INBOX;
  el.innerHTML = `<div class="sec"><h2>${esc(t('{n} routes shared with you', {n: L.length}))}</h2><p class="muted">${esc(t('Tap a route to check it, or save them to keep them on this device.'))}</p><p class="needacct">${esc(t('To save, create an account or sign in first.'))}</p><div class="btns"><button class="btn pri" id="inSave"></button><button class="btn" id="inNo">${esc(t('Not now'))}</button></div><div class="rlist">${listHTML(L, 'in', sel, inOpen)}</div></div>`;
  wireList(el, L, sel, inOpen, () => { $('inSave').textContent = window.Acct && document.body.classList.contains('signedout') ? t('Create account to save') : sel.size === L.length ? t('Save all') : t(sel.size === 1 ? 'Save 1 route' : 'Save {n} routes', {n: sel.size}); $('inSave').disabled = !sel.size; });
  $('inSave').onclick = () => needAcct(() => { if (importRoutes(L.filter((r, i) => sel.has(i)))) closeInbox(); }); $('inNo').onclick = closeInbox;
}
