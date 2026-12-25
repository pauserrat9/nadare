'use strict';
/* ---------- "My Nadare": the account button and the screen behind it. Works signed out; cloud.js adds sign-in and sync ---------- */
Object.assign(DICT, {
  'My account': ['Mi cuenta', 'El meu compte', 'マイアカウント'], 'Favourite mountains': ['Montañas favoritas', 'Muntanyes preferides', 'お気に入りの山'], 'My routes': ['Mis rutas', 'Les meves rutes', 'マイルート'],
  'Tap a peak on the map, then the star.': ['Toca una cima en el mapa y luego la estrella.', "Toca un cim al mapa i després l'estrella.", '地図で山をタップして、星を押してください。'], 'Favourite': ['Favorito', 'Preferit', 'お気に入り'], 'Added to favourites': ['Añadido a favoritos', 'Afegit a preferits', 'お気に入りに追加しました'], 'Removed from favourites': ['Quitado de favoritos', 'Tret de preferits', 'お気に入りから削除しました'],
  'Customise': ['Personalizar', 'Personalitza', 'カスタマイズ'], 'Your name': ['Tu nombre', 'El teu nom', '名前'], 'Open Nadare on': ['Abrir Nadare en', 'Obre Nadare a', '起動時のエリア'], 'Last area used': ['Última zona usada', 'Última zona usada', '前回のエリア'], 'Map, language and group settings': ['Ajustes de mapa, idioma y grupo', 'Ajustos de mapa, idioma i grup', '地図・言語・グループの設定'], 'Settings': ['Ajustes', 'Ajustos', '設定'], 'Spot': ['Punto', 'Punt', '地点']
});
Object.assign(I, {user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', star: '<path d="m12 3.5 2.6 5.4 5.900.8-4.300 4.100 1.100 5.900L12 16.900 6.700 19.700l1.100-5.900-4.300-4.100 5.900-.8z"/>'});

const favs = () => ls.get('nadare.favs', []);
const me = () => ls.get('nadare.me', {});
const favAt = ll => favs().findIndex(f => hav(f.ll, ll) < 60);
function toggleFav(ll, name, ele) {
  const list = favs(), i = favAt(ll);
  if (i >= 0) list.splice(i, 1); else list.unshift({n: name || `${t('Spot')} ${ll[1].toFixed(4)}, ${ll[0].toFixed(4)}`, ll: [+ll[0].toFixed(5), +ll[1].toFixed(5)], ele: ele ? Math.round(ele) : null, zone: S.zone});
  ls.set('nadare.favs', list); toast(i >= 0 ? 'Removed from favourites' : 'Added to favourites'); renderMe(); return i < 0;
}
function openFav(f) {
  closeModal('me'); if (f.zone && f.zone !== S.zone) setZone(f.zone); if (!MAPOK) return; if (!DESK()) setSheet('min');
  fly({center: f.ll, zoom: 13.8, pitch: S.is3d ? PITCH : 0, duration: 1500}); map.once('moveend', () => spot(f.ll, f.n));
}

const meBtn = document.createElement('button'); meBtn.id = 'bme'; meBtn.className = 'surface sq'; meBtn.title = 'My account'; meBtn.setAttribute('aria-label', 'My account');
$('top').append(meBtn);
const meBox = document.createElement('div'); meBox.className = 'modal'; meBox.id = 'me'; meBox.setAttribute('role', 'dialog'); meBox.setAttribute('aria-modal', 'true');
meBox.innerHTML = `<div class="mh"><h2>My account</h2><button class="ib" id="meX" data-ic="close" aria-label="Close">${ic('close')}</button></div><div id="acct"></div><div id="meBody"></div>`;
$('settings').before(meBox);

function meAvatar() { const n = (me().name || '').trim(); meBtn.innerHTML = n ? `<b class="av">${esc([...n][0].toUpperCase())}</b>` : ic('user'); }
function renderMe() {
  meAvatar();
  const F = favs(), R2 = ls.get('nadare.routes', []), m = me(), el = $('meBody');
  const none = k => `<span class="small muted">${esc(t(k))}</span>`;
  el.innerHTML = `<div class="sec"><h3>${esc(t('Favourite mountains'))}</h3><div class="rlist">${F.map((f, i) => `<div class="ritem"><button class="rn" data-fav="${i}">${esc(f.n)}<small>${f.ele ? fmt(f.ele) + ' m' : ''}</small></button><button class="ib" data-unfav="${i}" aria-label="${esc(t('Delete'))}">${ic('trash')}</button></div>`).join('') || none('Tap a peak on the map, then the star.')}</div></div>
    <div class="sec"><h3>${esc(t('My routes'))}</h3><div class="rlist">${R2.map((r, i) => `<div class="ritem"><button class="rn" data-route="${i}">${esc(r.name)}<small>${esc(r.g || new Date(r.t).toLocaleDateString(LOC()))}</small></button><button class="ib" data-send="${i}" aria-label="${esc(t('Share route'))}">${ic('share')}</button></div>`).join('') || none('None yet.')}</div></div>
    <div class="sec"><h3>${esc(t('Customise'))}</h3><label>${esc(t('Your name'))}<input type="text" id="meName" maxlength="40" value="${esc(m.name || '')}"></label>
    <label style="margin-top:10px">${esc(t('Open Nadare on'))}<select id="meHome"><option value="">${esc(t('Last area used'))}</option>${ZONES.filter(z => z.id !== 'custom').map(z => `<option value="${esc(z.id)}"${m.home === z.id ? ' selected' : ''}>${esc(z.name)}</option>`).join('')}</select></label>
    <div class="btns" style="margin-top:12px"><button class="btn" id="meSet">${ic('gear')}${esc(t('Map, language and group settings'))}</button></div></div>`;
  el.querySelectorAll('[data-fav]').forEach(b => b.onclick = () => openFav(F[+b.dataset.fav]));
  el.querySelectorAll('[data-unfav]').forEach(b => b.onclick = () => { const f = F[+b.dataset.unfav]; toggleFav(f.ll, f.n); });
  el.querySelectorAll('[data-route]').forEach(b => b.onclick = () => { closeModal('me'); setTab('route'); if (!DESK()) setSheet('mid'); openRoute(R2[+b.dataset.route]); });
  el.querySelectorAll('[data-send]').forEach(b => b.onclick = () => shareRoute(R2[+b.dataset.send]));
  $('meName').onchange = e => { ls.set('nadare.me', Object.assign(me(), {name: e.target.value.trim()})); meAvatar(); };
  $('meHome').onchange = e => { ls.set('nadare.me', Object.assign(me(), {home: e.target.value})); if (e.target.value) setZone(e.target.value); };
  $('meSet').onclick = () => { closeModal('me'); $('bset').click(); };
}
meBtn.onclick = () => { renderMe(); openModal('me'); };
$('meX').onclick = () => closeModal('me');
meAvatar();
{ const h = me().home; if (h && h !== S.zone && !location.hash && ZONES.some(z => z.id === h)) setZone(h); }
