'use strict';
/* ---------- route playback ---------- */
const PB={open:false,playing:false,d:0,speed:1,follow:true,brg:null,last:0,raf:0,lastDraw:0};
const SPEEDS=[0.5,1,2,5,10],BASE=100; /* 1x = 100 m of trail per second */
function pbIdx(d){const D=R.dist;let lo=0,hi=D.length-1;while(lo<hi){const m=(lo+hi)>>1;if(D[m]<d)lo=m+1;else hi=m}return Math.max(1,lo)}
function pbAt(d){const i=pbIdx(d),D=R.dist,f=D[i]>D[i-1]?(d-D[i-1])/(D[i]-D[i-1]):0,a=R.pts[i-1],b=R.pts[i];
  return {i,pt:[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],lerp:arr=>{const x=arr[i-1],y=arr[i];return isNaN(x)?y:isNaN(y)?x:x+(y-x)*f}}}
function brgTo(a,b){const y=Math.sin((b[0]-a[0])*D2R)*Math.cos(b[1]*D2R),x=Math.cos(a[1]*D2R)*Math.sin(b[1]*D2R)-Math.sin(a[1]*D2R)*Math.cos(b[1]*D2R)*Math.cos((b[0]-a[0])*D2R);return (Math.atan2(y,x)/D2R+360)%360}
function hm(h){const m=Math.max(0,Math.round(h*60));return Math.floor(m/60)+'h'+String(m%60).padStart(2,'0')}
function pbRenderSpeeds(){if(!$('pbSpeed').children.length){$('pbSpeed').innerHTML=SPEEDS.map(v=>`<button data-sp="${v}">${v}×</button>`).join('');$('pbSpeed').querySelectorAll('button').forEach(b=>b.onclick=()=>{PB.speed=+b.dataset.sp;S.pbSpeed=PB.speed;save();pbRenderSpeeds()})}segSet('pbSpeed','sp',PB.speed)}
function pbOpen(){if(!R)return;if(drawing)endDraw();PB.open=true;PB.d=0;PB.brg=null;PB.speed=+S.pbSpeed||1;$('hud').classList.add('open');$('pbar').classList.add('open');$('hudName').textContent=R.name;document.body.classList.add('playing');$('tbar').classList.remove('open');if(spotPop)spotPop.remove();legend();pbProfile();requestAnimationFrame(pbRenderSpeeds);PB.follow=true;$('pbFollow').classList.add('on');
  setSheet('min');$('readout').style.visibility='hidden';pbUpdate(true);pbPlay(true)}
function pbClose(){if(!PB.open)return;pbPlay(false);PB.open=false;$('hud').classList.remove('open');$('pbar').classList.remove('open');document.body.classList.remove('playing');setTimeout(()=>{legend();$('tbar').classList.toggle('open',Radar.on&&!drawing)},0);if(!DESK())setSheet('mid');if(MAPOK){setSrc('pb',FC());setSrc('hl',FC());if(PB.mk){PB.mk.remove();PB.mk=null}}}
function pbPlay(on){if(on&&PB.d>=R.total-1)PB.d=0;PB.playing=on;$('pbPlay').innerHTML=ic(on?'pause':'play');cancelAnimationFrame(PB.raf);if(on){PB.last=performance.now();PB.raf=requestAnimationFrame(pbTick)}}
function pbTick(now){if(!PB.playing||!R)return;const dt=Math.min(0.1,(now-PB.last)/1000);PB.last=now;PB.d=Math.min(R.total,PB.d+dt*BASE*PB.speed);pbUpdate(false,dt);
  if(PB.d>=R.total){pbPlay(false);return}PB.raf=requestAnimationFrame(pbTick)}
function pbSeek(d){PB.d=Math.max(0,Math.min(R.total,d));PB.brg=null;pbUpdate(true)}
/* forecast for the hour you would be here, with the same pace as the game plan */
function pbWx(tm,b){const m=toMin(R.meta.start||$('tpStart').value)+tm*60*1.25,o={clock:hhmm(m),T:'–',W:'–',S:'–'};if(!WX||!WX[b])return o;const w=WX[b],ts=jstMid(refTime())+Math.round(m/60)*HOUR,k=w.t.indexOf(ts);if(k<0)return o;o.T=fmt(w.T[k]);o.W=fmt(w.W[k])+' '+dirName(w.WD[k]);o.S=fmt(w.SN[k],1);return o}
function pbProfile(){const E=R.elev.map((e,i)=>isNaN(e)?R.elev[i-1]||0:e),a=Math.min(...E),b=Math.max(...E),st=Math.max(1,Math.floor(E.length/160));let s='';for(let i=st;i<E.length;i+=st){const x0=R.dist[i-st]/R.total*1000,x1=R.dist[i]/R.total*1000,y=e=>38-(e-a)/(b-a||1)*34;s+=`<path d="M${x0},40L${x0},${y(E[i-st])}L${x1},${y(E[i])}L${x1},40Z" fill="${slopeCol(R.slope[i])}"/>`}$('pbProf').innerHTML=s}
function pbUpdate(jump,dt){
  const P=pbAt(PB.d),i=P.i,pt=P.pt,e=P.lerp(R.elev),sl=R.slope[i]||0,as=R.asp[i],ex=R.expo[i]||0,b=R.band[i],lv=R.lvlA[i],tm=P.lerp(R.tcum);
  /* camera */
  if(MAPOK){if(!PB.mk){const el=document.createElement('div');el.className='me';PB.mk=new maplibregl.Marker({element:el}).setLngLat(pt).addTo(map)}else PB.mk.setLngLat(pt);
    if(PB.follow){const ah=pbAt(Math.min(R.total,PB.d+180)).pt,bh=pbAt(Math.max(0,PB.d-40)).pt;let tb=brgTo(bh,ah);
      if(PB.brg==null)PB.brg=tb;else{let df=((tb-PB.brg+540)%360)-180;PB.brg=(PB.brg+df*Math.min(1,(dt||0.016)*1.6)+360)%360}
      const opt={center:pt,bearing:PB.brg,pitch:S.is3d?64:0,zoom:Math.max(13.8,Math.min(15.2,map.getZoom()<13?14.6:map.getZoom()))};
      PB.jt=jump?performance.now()+520:PB.jt||0;if(jump)map.easeTo(Object.assign(opt,{duration:calm()?0:500}));else if(performance.now()>PB.jt)map.jumpTo({center:pt,bearing:PB.brg,pitch:opt.pitch}) /* never pass zoom here: MapLibre 5.24 reads ground height as 0 at fractional zooms and the camera ends up underground */}
    const now=performance.now();if(jump||now-PB.lastDraw>90){PB.lastDraw=now;const tr=R.pts.slice(0,i).concat([pt]);setSrc('pb',FC(tr.length>1?[LINE(tr)]:[]))}}
  /* numbers refresh ~10x a second: readable, and cheap */
  $('pbScrub').value=PB.d/R.total*1000;const nw=performance.now();if(!jump&&nw-(PB.lastHud||0)<100)return;PB.lastHud=nw;
  const z=zone();const dot=s=>`<i style="display:inline-block;width:9px;height:9px;border-radius:5px;margin-left:4px;background:${slopeCol(s)}"></i>`;
  $('hudLvl').textContent=lv?`${lv} ${t(DNAME[lv])}`:'–';$('hudLvl').style.background=DCOL[lv]||'#777';$('hudLvl').style.color=DINK[lv]||'#fff';const wx=pbWx(tm,b);
  $('hudGrid').innerHTML=[[fmt(e),t('m elevation')],[`${fmt(sl)}°${dot(sl)}`,t('slope underfoot')],[esc(ASP[aspIdx(as)]),t('aspect')],
    [ex>=30?`${fmt(ex)}°${dot(ex)}`:'–',t('steepest above')],[wx.clock,t('arrive about')],[wx.T,'°C'],[wx.W,t('wind m/s')],[wx.S,t('snow cm/h')]].slice(0,8).concat([])
    .map(x=>`<div><b>${x[0]}</b><span>${esc(x[1])}</span></div>`).join('');
  const w=[];if(sl>=30)w.push(t('Avalanche terrain underfoot ({s}°)',{s:fmt(sl)}));if(ex>=30)w.push(t('Slopes ≥ 30° above you — exposed to avalanches from above'));
  if(sl>=30&&(R.probAsp.includes(aspIdx(as))||R.allWet))w.push(t("Faces today's problem aspect"));
  const hw=$('hudWarn');if(w.length){hw.style.display='block';const red=sl>=35||(sl>=30&&lv>=3)||(ex>=35&&lv>=3);hw.style.background=red?'#e5202b':'#f7941e';hw.style.color=red?'#fff':'#2e1700';hw.innerHTML=w.map(esc).join('<br>')}
  else{hw.style.display='block';hw.style.background='var(--raise)';hw.style.color='var(--ink)';hw.textContent=t('Low-angle terrain, nothing steep above')}
  /* bar */
  $('pbL').textContent=`${fmt(PB.d/1000,2)} / ${fmt(R.total/1000,2)} km`;$('pbR').textContent=`${hm(tm)} / ${hm(R.tcum[R.tcum.length-1])}`;
  /* profile cursor */
  const l=$('pcur');if(l){const svg=$('prof'),W=svg.viewBox.baseVal&&svg.viewBox.baseVal.width||320,x=36+PB.d/R.total*(W-40);l.setAttribute('x1',x);l.setAttribute('x2',x);l.setAttribute('visibility','visible')}
}
$('pbPlay').onclick=()=>pbPlay(!PB.playing);$('pbRestart').onclick=()=>{pbSeek(0)};$('pbBack').onclick=()=>pbSeek(PB.d-Math.max(200,R.total*0.1));$('pbFwd').onclick=()=>pbSeek(PB.d+Math.max(200,R.total*0.1));
$('pbClose').onclick=pbClose;$('pbFollow').onclick=()=>{PB.follow=!PB.follow;$('pbFollow').classList.toggle('on',PB.follow);PB.brg=null};
$('pbScrub').addEventListener('input',e=>{if(!R)return;pbSeek(+e.target.value/1000*R.total)});
$('pbScrub').addEventListener('pointerdown',()=>{PB.wasPlaying=PB.playing;pbPlay(false)});$('pbScrub').addEventListener('pointerup',()=>{if(PB.wasPlaying)pbPlay(true)});
addEventListener('keydown',e=>{if(!PB.open||/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;
  if(e.key===' '){e.preventDefault();e.stopImmediatePropagation();pbPlay(!PB.playing)}else if(e.key==='ArrowLeft'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();pbSeek(PB.d-Math.max(100,R.total*0.05))}
  else if(e.key==='ArrowRight'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();pbSeek(PB.d+Math.max(100,R.total*0.05))}else if(e.key==='Escape'){e.stopImmediatePropagation();pbClose()}
  else if(e.key===','||e.key==='<'){const k=SPEEDS.indexOf(PB.speed);PB.speed=SPEEDS[Math.max(0,k-1)];pbRenderSpeeds()}else if(e.key==='.'||e.key==='>'){const k=SPEEDS.indexOf(PB.speed);PB.speed=SPEEDS[Math.min(SPEEDS.length-1,k+1)];pbRenderSpeeds()}},true);
if(MAPOK)map.on('dragstart',()=>{if(PB.open&&PB.follow&&PB.playing){PB.follow=false;$('pbFollow').classList.remove('on')}});

let revealRaf=0;
function drawRoute(reveal){if(!R||!MAPOK)return;const f=[];for(let i=1;i<R.pts.length;i++)f.push({type:'Feature',properties:{s:Math.round(R.slope[i]||0)},geometry:{type:'LineString',coordinates:[R.pts[i-1],R.pts[i]]}});
  cancelAnimationFrame(revealRaf);if(!reveal||calm()){setRouteData(FC(f));return}
  const t0=performance.now(),D=900,ease=x=>1-Math.pow(1-x,3);const step=now=>{const k=ease(Math.min(1,(now-t0)/D));setRouteData(FC(f.slice(0,Math.max(1,Math.round(f.length*k)))));if(k<1)revealRaf=requestAnimationFrame(step)};revealRaf=requestAnimationFrame(step)}
let rwMk=[];function drawRouteWps(){rwMk.forEach(m=>m.remove());rwMk=[];if(!MAPOK||!R||drawing)return;(R.meta.wps||[]).forEach(w=>{const el=document.createElement('div');el.className='wpm';el.innerHTML=ic((WPT[w.type]||WPT.note)[0]);
  el.onclick=e=>{e.stopPropagation();if(drawing||PB.open)return;const box=document.createElement('div');box.innerHTML=`<h3>${esc(w.name||t((WPT[w.type]||WPT.note)[1]))}</h3><p class="muted small">${esc(t((WPT[w.type]||WPT.note)[1]))}</p>`;if(spotPop)spotPop.remove();spotPop=bubble(w.ll,box,{offset:14});spotPop.on('close',()=>{spotPop=null})};
  rwMk.push(new maplibregl.Marker({element:el,anchor:'bottom-left'}).setLngLat(w.ll).addTo(map))})}
function edFromCoords(c,modes){const k=Math.max(1,Math.ceil(c.length/40)),pts=[];let via=[];c.forEach((q,i)=>{if(i%k===0||i===c.length-1){pts.push({ll:q,m:modes?modes[i]:'u',via:pts.length?via:[]});via=[]}else via.push(q)});return {pts,wps:(R&&R.meta.wps)||[]}}
function drawProfile(){const svg=$('prof');if(!svg||!R)return;const W=svg.clientWidth||368,H=150,pl=36,pb=16,pt=6,cw=W-pl-4,ch=H-pt-pb;
  const el=R.elev.filter(x=>!isNaN(x));const e0=Math.floor(Math.min(...el)/50)*50,e1=Math.max(e0+50,Math.ceil(Math.max(...el)/50)*50);
  const X=d=>pl+d/R.total*cw,Y=e=>pt+ch-(e-e0)/(e1-e0)*ch;const sc=slopeCol;
  let s='';for(let i=1;i<R.pts.length;i++){if(isNaN(R.elev[i]))continue;s+=`<path d="M${X(R.dist[i-1])},${pt+ch}L${X(R.dist[i-1])},${Y(R.elev[i-1])}L${X(R.dist[i])},${Y(R.elev[i])}L${X(R.dist[i])},${pt+ch}Z" fill="${sc(R.slope[i])}" fill-opacity=".85"/>`;
    if(R.expo[i]>=30)s+=`<rect x="${X(R.dist[i-1])}" y="${pt}" width="${Math.max(1,X(R.dist[i])-X(R.dist[i-1]))}" height="4" fill="#e5202b"/>`}
  s+=`<text x="2" y="${pt+10}">${e1}m</text><text x="2" y="${pt+ch}">${e0}m</text><text x="${W-4}" y="${H-3}" text-anchor="end">${fmt(R.total/1000,1)} km</text><line id="pcur" x1="0" x2="0" y1="${pt}" y2="${pt+ch}" stroke="var(--focus)" stroke-width="2" visibility="hidden"/>`;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;
  const mv=e=>{const r=svg.getBoundingClientRect(),d=Math.max(0,Math.min(1,(e.clientX-r.left-pl*r.width/W)/(cw*r.width/W)))*R.total;let i=R.dist.findIndex(x=>x>=d);if(i<0)i=R.dist.length-1;
    const l=$('pcur');l.setAttribute('x1',X(R.dist[i]));l.setAttribute('x2',X(R.dist[i]));l.setAttribute('visibility','visible');
    setSrc('hl',FC([POINT(R.pts[i])]));
    const pt2=$('profTip');if(pt2)pt2.textContent=(`km ${fmt(R.dist[i]/1000,2)} · ${fmt(R.elev[i])} m · ${fmt(R.slope[i])}° ${ASP[aspIdx(R.asp[i])]}`)};
  svg.onpointerdown=mv;svg.onpointermove=e=>{if(e.buttons||e.pointerType==='mouse')mv(e)};svg.onpointerleave=()=>{if(!PB.open)setSrc('hl',FC())}}
function exportGpx(){const g=`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Nadare" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(R.name)}</name><trkseg>${R.coords.map(p=>`<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${isNaN(elevSync(p[0],p[1]))?'':`<ele>${elevSync(p[0],p[1]).toFixed(1)}</ele>`}</trkpt>`).join('')}</trkseg></trk></gpx>`;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([g],{type:'application/gpx+xml'}));a.download=(R.name||'route').replace(/[^\w\- ]+/g,'')+'.gpx';document.body.appendChild(a);a.click();a.remove();toast('GPX exported')}
$('gpxIn').onchange=async e=>{const f=e.target.files[0];if(!f)return;const x=new DOMParser().parseFromString(await f.text(),'application/xml');{const tk=[...x.querySelectorAll('trk')].map((q,i)=>({name:(q.querySelector('name')||{}).textContent||f.name.replace(/\.gpx$/i,'')+' '+(i+1),g:(q.querySelector('type')||{}).textContent||f.name.replace(/\.gpx$/i,''),coords:[...q.querySelectorAll('trkpt')].map(p=>[+p.getAttribute('lon'),+p.getAttribute('lat')]),meta:{desc:(q.querySelector('desc')||{}).textContent||''}})).filter(q=>q.coords.length>1);if(tk.length>1){tk.forEach(q=>{q.zone=ZONES.filter(z=>z.id!=='custom').map(z=>[hav(z.c,q.coords[0]),z.id]).sort((a,b)=>a[0]-b[0])[0];q.zone=q.zone[0]<25e3?q.zone[1]:null;q.meta.modes=q.coords.map(()=>'d')});e.target.value='';importRoutes(tk);return}}
  const pts=[...x.querySelectorAll('trkpt,rtept')].map(p=>[+p.getAttribute('lon'),+p.getAttribute('lat')]).filter(p=>!isNaN(p[0]));
  if(pts.length<2){toast('No track in that file');return}let s=pts;if(pts.length>600){const k=Math.ceil(pts.length/600);s=pts.filter((_,i)=>i%k===0||i===pts.length-1)}
  const nm=(x.querySelector('trk>name,rte>name,metadata>name')||{}).textContent||f.name.replace(/\.gpx$/i,'');analyze(s,nm);e.target.value=''};
function openRoute(r){if(r.zone&&r.zone!==S.zone&&ZONES.some(z=>z.id===r.zone)){S.zone=r.zone;save();refresh();drawTours()}analyze(r.coords,r.name,false,r.meta)}
/* several routes at once, from a pack link or a GPX with more than one track. Same name in the same folder is replaced */
function importRoutes(list){const rs=ls.get('nadare.routes',[]);list.forEach((x,i)=>{const k=rs.findIndex(r=>r.name===x.name&&(r.g||'')===(x.g||''));const rec={name:x.name,g:x.g||'',coords:x.coords,zone:x.zone,t:Date.now(),meta:Object.assign({},x.meta,{name:x.name})};if(k>=0)rs[k]=rec;else rs.push(rec)});ls.set('nadare.routes',rs);if(ls.get('nadare.routes',[]).length!==rs.length){toast('Storage is full: delete some routes first');return}
  const z=list[0]&&list[0].zone;if(z&&z!==S.zone&&ZONES.some(q=>q.id===z))setZone(z);setTab('route');setSheet('mid');renderSaved(list[0]&&list[0].g);toast(t('{n} routes saved',{n:list.length}))}
let shownG=null;
function showGroup(g){shownG=shownG===g?null:g;const L=shownG==null?[]:ls.get('nadare.routes',[]).filter(r=>(r.g||'')===g);setSrc('saved',FC(L.map(r=>LINE(r.coords,{n:r.name,c:/NO CLIENTS|NO DROP/.test(r.name)?1:0}))));if(L.length){const z=L[0].zone;if(z&&z!==S.zone&&ZONES.some(q=>q.id===z)){S.zone=z;S.band=0;save();refresh();drawTours()}if(!DESK())setSheet('min');fit(L.flatMap(r=>r.coords),15.5)}renderSaved()}
let openG=new Set();
function renderSaved(focus){const rs=ls.get('nadare.routes',[]),el=$('rSaved');if(focus)openG.add(focus);
  const row=(r,i)=>`<div class="ritem"><button class="rn" data-o="${i}">${esc(r.name)}<small>${new Date(r.t).toLocaleDateString(LOC())}</small></button><button class="ib" data-l="${i}" aria-label="${esc(t('Share route'))}">${ic('share')}</button><button class="ib" data-x="${i}" aria-label="${esc(t('Delete'))}">${ic('trash')}</button></div>`;
  const G=[...new Set(rs.map(r=>r.g||''))].sort((a,b)=>a.localeCompare(b));
  el.innerHTML=rs.length?G.map(g=>{const rows=rs.map((r,i)=>(r.g||'')===g?row(r,i):'').join('');return g?`<details class="folder" data-g="${esc(g)}" ${openG.has(g)?'open':''}><summary>${ic('chev')}<span>${esc(g)}<small>${esc(t('{n} routes',{n:rs.filter(r=>r.g===g).length}))}</small></span><button class="btn sm${shownG===g?' pri':''}" data-show="${esc(g)}">${esc(t(shownG===g?'Hide':'Show on map'))}</button></summary>${rows}</details>`:rows}).join(''):`<span class="small muted">${esc(t('None yet.'))}</span>`;
  el.querySelectorAll('details').forEach(d=>d.ontoggle=()=>d.open?openG.add(d.dataset.g):openG.delete(d.dataset.g));
  el.querySelectorAll('[data-show]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();showGroup(b.dataset.show)});
  el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>openRoute(rs[+b.dataset.o]));
  el.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>shareRoute(rs[+b.dataset.l]));
  el.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{rs.splice(+b.dataset.x,1);ls.set('nadare.routes',rs);renderSaved();toast('Deleted')})}

