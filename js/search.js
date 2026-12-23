'use strict';
/* ---------- search: places read from the map tiles, plus GSI place names ---------- */
const SICON={peak:'mountain',volcano:'volcano',hut:'tree',lift:'ext',station:'route',weather:'snow',onsen:'drop',area:'layers',place:'pin'};
const SFIL={peak:['peak','volcano'],hut:['hut'],lift:['lift'],station:['station','weather'],onsen:['onsen'],ski:['ski'],area:['area']};
const norm=x=>(x||'').toString().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\s\-_・·]/g,'');
let sLoad=null,sFilter='all',sSel=0,sItems=[],sPin=null,sTimer=0,sSeq=0;
function localItems(){const items=[];ZONES.forEach(z=>items.push({n:z.name,n2:'',k:'area',ll:z.c,zone:z.id}));
  (AMD?AMD.st:[]).forEach(st=>items.push({n:LANG==='ja'?st.name:st.en,n2:LANG==='ja'?st.en:st.name,k:'weather',ll:st.ll,ele:st.alt,st}));
  const dup=new Set();Object.values(IDX).flatMap(z=>z.d).forEach(a=>{const k=a[0]+a[3].toFixed(2)+a[4].toFixed(2);if(dup.has(k))return;dup.add(k);items.push({n:a[0],n2:a[1],n3:a[6],k:a[2],ll:[a[4],a[3]],ele:a[5]})});return items}
function mk(txt,q){if(!q)return esc(txt);const i=norm(txt).indexOf(norm(q));if(i<0||txt.length!==norm(txt).length&&!/^[\x00-\x7f]*$/.test(txt))return esc(txt);return esc(txt.slice(0,i))+'<mark>'+esc(txt.slice(i,i+q.length))+'</mark>'+esc(txt.slice(i+q.length))}
function scoreItem(it,qn){const ns=[it.n,it.n2,it.n3].filter(Boolean).map(norm);let best=0;for(const n of ns){if(!n)continue;if(n===qn)best=Math.max(best,100);else if(n.startsWith(qn))best=Math.max(best,80);else if(n.includes(qn))best=Math.max(best,55)}return best}
function kmFromCenter(ll){if(!MAPOK)return null;const c=map.getCenter();return hav([c.lng,c.lat],ll)/1000}
function sRender(list,q,loading){sItems=list;sSel=0;const el=$('sRes');
  if(!list.length){el.innerHTML=loading?`<div class="sempty">${esc(t('Searching…'))}</div>`:q?`<div class="sempty">${esc(t('No places found'))}</div>`:'';return}
  const row=(it,i)=>{const km=kmFromCenter(it.ll);const sub=[t({peak:'Peak',volcano:'Volcano',hut:'Hut',lift:'Lift station',station:'Train station',weather:'Snow station (JMA)',onsen:'Onsen',ski:'Ski area',trail:'Trailhead',area:'Forecast area',place:'Place'}[it.k]||'Place'),it.ele?it.ele+' m':'',it.n2&&it.n2!==it.n?(LANG==='ja'?it.n2:it.n):'',it.src==='web'?it.sub||'':''].filter(Boolean).join(' · ');
    return `<button class="sr${i===0?' act':''}" role="option" data-i="${i}">${ic(SICON[it.k]||'pin')}<span class="st"><b>${mk(LANG!=='ja'&&it.n2?it.n2:it.n||it.n2,q)}</b><span>${esc(sub)}</span></span>${km!=null?`<span class="sd">${km<10?fmt(km,1):fmt(km)} km</span>`:''}</button>`};
  el.innerHTML=(q?'':`<div class="shead">${esc(t('Suggestions'))}</div>`)+list.map(row).join('');
  el.querySelectorAll('.sr').forEach(b=>b.onclick=()=>pickResult(sItems[+b.dataset.i]))}
async function remoteSearch(q,seq){const res=[];const jp=/[\u3040-\u30ff\u3400-\u9fff]/.test(q);const c=MAPOK?map.getCenter():{lng:142.8,lat:43.6};
  const jobs=[fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lat=${c.lat}&lon=${c.lng}&bbox=139.3,41.3,146.2,45.7`).then(r=>r.json()).then(j=>(j.features||[]).forEach(f=>{const pr=f.properties||{},k=pr.osm_value==='peak'||pr.osm_value==='volcano'?'peak':/hut|shelter/.test(pr.osm_value||'')?'hut':pr.osm_key==='railway'?'station':pr.osm_key==='aerialway'?'lift':'place';
      res.push({n:pr.name||'',k,ll:f.geometry.coordinates,src:'web',sub:[pr.city||pr.county,pr.state].filter(Boolean).join(', '),ele:pr.extent?null:null})})).catch(()=>{})];
  if(jp)jobs.push(fetch(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`).then(r=>r.json()).then(a=>(a||[]).slice(0,8).forEach(f=>{const [lo,la]=f.geometry.coordinates;if(la>41&&la<46&&lo>139&&lo<146.5)res.push({n:f.properties.title,k:'place',ll:[lo,la],src:'web',sub:'GSI 国土地理院'})})).catch(()=>{}));
  await Promise.all(jobs);if(seq!==sSeq)return null;return res}
async function doSearch(){const q=$('sq').value.trim(),qn=norm(q),seq=++sSeq;$('sClearQ').style.visibility=q?'visible':'hidden';
  if(!IDX[S.zone]&&!sLoad){sLoad=loadIndex().catch(()=>{}).then(()=>{sLoad=null;if(IDX[S.zone]&&$('search').classList.contains('open'))doSearch()})}
  let loc=localItems().filter(it=>sFilter==='all'||(SFIL[sFilter]||[]).includes(it.k));
  if(!qn){const rec=ls.get('nadare.recent',[]).filter(it=>sFilter==='all'||(SFIL[sFilter]||[]).includes(it.k));const c=MAPOK?map.getCenter():null;
    const near=loc.filter(it=>it.k==='peak'||it.k==='volcano'||it.k==='hut'||it.k==='lift'||it.k==='area').map(it=>({it,d:c?hav([c.lng,c.lat],it.ll):0})).sort((a,b)=>(a.it.k==='area'?-1:0)-(b.it.k==='area'?-1:0)||a.d-b.d).slice(0,12).map(x=>x.it);
    sRender(rec.concat(near.filter(n=>!rec.some(r=>r.n===n.n))).slice(0,14),'');return}
  const scored=loc.map(it=>({it,s:scoreItem(it,qn)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s||((b.it.ele||0)-(a.it.ele||0))).slice(0,20).map(x=>x.it);
  sRender(scored,q,true);clearTimeout(sTimer);
  sTimer=setTimeout(async()=>{if(sFilter!=='all'&&sFilter!=='peak'&&sFilter!=='hut'&&sFilter!=='station'){if(!scored.length)sRender([],q,false);return}
    const web=await remoteSearch(q,seq);if(!web)return;const merged=scored.slice();web.forEach(w=>{if(!w.n)return;if(sFilter!=='all'&&!(SFIL[sFilter]||[]).includes(w.k))return;if(!merged.some(m=>hav(m.ll,w.ll)<400&&(norm(m.n)===norm(w.n)||norm(m.n2)===norm(w.n))))merged.push(w)});sRender(merged.slice(0,25),q,false)},260)}
function openSearch(){openModal('search');$('sq').value='';doSearch();$('sq').focus()}
function closeSearch(){closeModal('search');$('sq').blur()}
function dropPin(it){if(!MAPOK)return;if(sPin)sPin.remove();const el=document.createElement('div');el.className='pin';el.innerHTML=ic(SICON[it.k]||'pin');sPin=new maplibregl.Marker({element:el,anchor:'bottom-left'}).setLngLat(it.ll).addTo(map);sPin.it=it}
async function pickResult(it){if(!it)return;closeSearch();const rec=ls.get('nadare.recent',[]).filter(r=>!(r.n===it.n&&hav(r.ll,it.ll)<50));rec.unshift({n:it.n,n2:it.n2||'',k:it.k,ll:it.ll,ele:it.ele||null,zone:it.zone});ls.set('nadare.recent',rec.slice(0,6));
  if(it.k==='area'&&it.zone){setZone(it.zone);return}
  if(!MAPOK)return;if(!DESK())setSheet('min');fly({center:it.ll,zoom:it.k==='peak'||it.k==='volcano'?13.8:14.6,pitch:S.is3d?PITCH:0,duration:1500});dropPin(it);map.once('moveend',()=>{if(sPin&&sPin.it===it)spot(it.ll,it.n||it.n2)})}
$('bsearch').onclick=openSearch;$('sCancel2').onclick=closeSearch;$('sClearQ').onclick=()=>{$('sq').value='';doSearch();$('sq').focus()};
$('sq').addEventListener('input',doSearch);
$('sq').addEventListener('keydown',e=>{const rows=$('sRes').querySelectorAll('.sr');if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sSel=Math.max(0,Math.min(rows.length-1,sSel+(e.key==='ArrowDown'?1:-1)));rows.forEach((r,i)=>r.classList.toggle('act',i===sSel));rows[sSel]&&rows[sSel].scrollIntoView({block:'nearest'})}
  else if(e.key==='Enter'){e.preventDefault();pickResult(sItems[sSel])}else if(e.key==='Escape'){e.stopPropagation();closeSearch()}});
$('sFilt').querySelectorAll('button').forEach(b=>b.onclick=()=>{sFilter=b.dataset.f;$('sFilt').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));doSearch();$('sq').focus()});
