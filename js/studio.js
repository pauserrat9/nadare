'use strict';
/* ---------- route drawing & analysis ---------- */
let drawing=false,R=null;
const setRouteData=fc=>setSrc('route',fc);
/* ----- studio state ----- */
const WPT={start:['flag','Start / car'],trans:['redo','Transition'],summit:['mountain','Summit'],safe:['check','Safe spot / regroup'],hazard:['warn','Hazard'],bail:['undo','Bail-out'],hut:['tree','Hut'],note:['edit','Note']};
let ED={pts:[],wps:[]},EDH=[],EDF=[],edMode='u',edTool='add',edSnap=true,edSel=-1,vMk=[],mMk=[],wMk=[],edPop=null;
const edSave=()=>{EDH.push(JSON.stringify(ED));if(EDH.length>80)EDH.shift();EDF=[]};
const edFlat=()=>{const out=[],modes=[],keys=[];ED.pts.forEach((p,i)=>{if(i>0)(p.via||[]).forEach(v=>{out.push(v);modes.push(p.m)});keys.push(out.length);out.push(p.ll);modes.push(i>0?p.m:(ED.pts[1]?ED.pts[1].m:edMode))});return {coords:out,modes,keys}};
function edLineFC(){const f=[];for(let i=1;i<ED.pts.length;i++){const a=ED.pts[i-1],b=ED.pts[i];f.push({type:'Feature',properties:{m:b.m},geometry:{type:'LineString',coordinates:[a.ll,...(b.via||[]),b.ll]}})}return {type:'FeatureCollection',features:f}}
/* snap to real trail lines and follow them between points */
const snapTo=ll=>{if(!edSnap||!MAPOK)return null;const m=40075016*Math.cos(ll[1]*D2R)/512/2**map.getZoom();return graphSnap(TRAIL,ll,Math.min(120,26*m))};
/* ----- rendering ----- */
function edRender(full){
  if(!MAPOK)return;setSrc('ed',edLineFC());
  if(full){vMk.forEach(m=>m.remove());vMk=[];mMk.forEach(m=>m.remove());mMk=[];
    ED.pts.forEach((p,i)=>{const el=document.createElement('div');el.className='vtx'+(i===0?' s':'')+(i===ED.pts.length-1&&i>0?' e':'')+(p.m==='d'&&i>0?' d':'')+(i===edSel?' sel':'')+(p._new?' pop':'');delete p._new;
      const mk=new maplibregl.Marker({element:el,draggable:true}).setLngLat(p.ll).addTo(map);
      mk.on('dragstart',()=>{edSave();closeEdPop()});mk.on('drag',()=>{const ll=mk.getLngLat();p.ll=[ll.lng,ll.lat];p.via=[];if(ED.pts[i+1])ED.pts[i+1].via=[];setSrc('ed',edLineFC());if(mMk.length)edMids()});
      mk.on('dragend',()=>{const sn=snapTo(p.ll);if(sn)p.ll=sn.ll;p.snap=sn;reVia(i);reVia(i+1);edRender(true);edStats()});
      el.addEventListener('click',e=>{e.stopPropagation();edVertexMenu(i)});vMk.push(mk)});
    edMids();
    wMk.forEach(m=>m.remove());wMk=[];ED.wps.forEach((w,i)=>{const el=document.createElement('div');el.className='wpm';el.innerHTML=ic(WPT[w.type][0]);el.title=w.name||t(WPT[w.type][1]);
      const mk=new maplibregl.Marker({element:el,draggable:drawing,anchor:'bottom-left'}).setLngLat(w.ll).addTo(map);mk.on('dragstart',edSave);mk.on('dragend',()=>{const ll=mk.getLngLat();w.ll=[ll.lng,ll.lat]});
      el.addEventListener('click',e=>{e.stopPropagation();if(drawing)edWpMenu(i)});wMk.push(mk)})}
  $('sUndo').disabled=!EDH.length;$('sRedo').disabled=!EDF.length;
}
function edMids(){mMk.forEach(m=>m.remove());mMk=[];if(!drawing)return;for(let i=1;i<ED.pts.length;i++){const a=ED.pts[i-1].ll,b=ED.pts[i].ll;if(ED.pts[i].via&&ED.pts[i].via.length)continue;if(map.project(a).dist(map.project(b))<40)continue;
  const el=document.createElement('div');el.className='mid';el.title=t('Drag to add a point');const mk=new maplibregl.Marker({element:el,draggable:true}).setLngLat([(a[0]+b[0])/2,(a[1]+b[1])/2]).addTo(map);
  let ins=false;mk.on('dragstart',()=>{edSave();ED.pts.splice(i,0,{ll:mk.getLngLat().toArray(),m:ED.pts[i].m,via:[]});ins=true});
  mk.on('drag',()=>{if(!ins)return;ED.pts[i].ll=mk.getLngLat().toArray();setSrc('ed',edLineFC())});mk.on('dragend',()=>{edRender(true);edStats()});mMk.push(mk)}}
map.on('zoomend',()=>{if(drawing)edMids()});
/* ----- live stats (uses cached 10 m DEM; tiles load in the background) ----- */
let stT=0;
function edStats(){const f=edFlat(),c=f.coords;let d=0,up=0,dn=0,mx=0,hrs=0;
  if(c.length>1){const dm=densifyM(c,f.modes,50);let pe=NaN;for(let i=0;i<dm.pts.length;i++){const p=dm.pts[i],e=elevSync(p[0],p[1]);if(i){const h=hav(dm.pts[i-1],p);d+=h;const dz=isNaN(e)||isNaN(pe)?0:e-pe;if(dz>0)up+=dz;else dn-=dz;
      hrs+=dm.m[i]==='d'?h/1000/10+Math.max(0,-dz)/2500:(h/1000+Math.max(0,dz)/100)/4}if(!isNaN(e))pe=e;const sl=slopeSync(p[0],p[1])[0];if(sl>mx&&!isNaN(sl))mx=sl}}
  const sw=mx>=30?slopeCol(mx):'transparent';
  $('sStats').innerHTML=[[fmt(d/1000,2),'km'],['+'+fmt(up),t('m up')],['−'+fmt(dn),t('m down')],[`${c.length>1?fmt(mx):'–'}°<i style="display:inline-block;width:8px;height:8px;border-radius:4px;margin-left:4px;vertical-align:middle;background:${sw}"></i>`,t('max slope')],[hm(hrs),t('time')]].map(x=>`<div><b>${x[0]}</b><span>${esc(x[1])}</span></div>`).join('');
  $('studio').classList.toggle('empty',!ED.pts.length||edTool==='wp');$('sHint').textContent=edTool==='wp'?t('Tap the map to drop a waypoint'):ED.pts.length?t('Tap to add · drag points to adjust · tap a point for options'):t('Tap the map to set your start point');
  if(c.length){clearTimeout(stT);stT=setTimeout(()=>preload(c,60).then(()=>{if(drawing)edStatsLite()}).catch(()=>{}),90)}}
let liteGuard=0;function edStatsLite(){if(++liteGuard>1){liteGuard=0;return}edStats();liteGuard=0}
function densifyM(c,modes,step=25){const out=[c[0]],m=[modes?modes[0]:'u'];for(let i=1;i<c.length;i++){const d=hav(c[i-1],c[i]),n=Math.max(1,Math.ceil(d/step));for(let k=1;k<=n;k++){out.push([c[i-1][0]+(c[i][0]-c[i-1][0])*k/n,c[i-1][1]+(c[i][1]-c[i-1][1])*k/n]);m.push(modes?modes[i]:null)}}return {pts:out,m}}
/* ----- actions ----- */
function edAdd(ll){edSave();const sn=snapTo(ll),prev=ED.pts[ED.pts.length-1];const p={ll:sn?sn.ll:ll,m:edMode,via:[],snap:sn,_new:true};if(prev&&sn&&prev.snap)p.via=graphPath(TRAIL,prev.snap,sn)||[];if(edSnap)loadTrails(ll).then(()=>{if(!drawing||p.snap||!ED.pts.includes(p))return;const s2=snapTo(p.ll);if(s2){p.ll=s2.ll;p.snap=s2;const k=ED.pts.indexOf(p);reVia(k);reVia(k+1);edRender(true);edStats()}}).catch(()=>{});ED.pts.push(p);edSel=-1;edRender(true);edStats();
  if(navigator.vibrate)try{navigator.vibrate(6)}catch(e){}}
function reVia(i){const a=ED.pts[i-1],b=ED.pts[i];if(a&&b)b.via=a.snap&&b.snap?graphPath(TRAIL,a.snap,b.snap)||[]:[]}
function closeEdPop(){if(edPop){edPop.remove();edPop=null}}
function edVertexMenu(i){closeEdPop();edSel=i;const p=ED.pts[i];const box=document.createElement('div');box.className='menu';
  const nxt=ED.pts[i+1];box.innerHTML=`<button data-a="wp">${esc(t('Add waypoint here'))}</button>${nxt?`<button data-a="mode">${esc(t(nxt.m==='u'?'Next leg: ski down':'Next leg: skin up'))}</button>`:''}${i>0&&i<ED.pts.length-1?`<button data-a="split">${esc(t('Remove points after this'))}</button>`:''}<button data-a="del" class="danger">${esc(t('Delete point'))}</button>`;
  box.onclick=e=>{const a=e.target.closest('button');if(!a)return;edSave();const k=a.dataset.a;
    if(k==='del'){ED.pts.splice(i,1);reVia(i)}else if(k==='mode'){for(let j=i+1;j<ED.pts.length;j++){if(j>i+1&&ED.pts[j].m!==nxt.m)break;ED.pts[j].m=nxt.m==='u'?'d':'u'}}
    else if(k==='split'){ED.pts.length=i+1}else if(k==='wp'){EDH.pop();closeEdPop();edWpPicker(p.ll);return}
    closeEdPop();edSel=-1;edRender(true);edStats()};
  const me=edPop=bubble(p.ll,box,{className:'mlpop',offset:14});me.on('close',()=>{edSel=-1;if(edPop===me)edPop=null});edRender(true)}
function edWpPicker(ll,idx){closeEdPop();const w=idx!=null?ED.wps[idx]:null;const box=document.createElement('div');box.className='menu';
  box.innerHTML=`<input type="text" id="wpName" placeholder="${esc(t('Name (optional)'))}" value="${esc(w?w.name:'')}" style="min-height:40px"><div class="wpgrid">${Object.entries(WPT).map(([k,v])=>`<button data-k="${k}" class="${w&&w.type===k?'on':''}">${ic(v[0])}${esc(t(v[1]))}</button>`).join('')}</div>${w?`<button data-del="1" class="danger" style="margin-top:4px">${esc(t('Delete waypoint'))}</button>`:''}`;
  box.onclick=e=>{const d=e.target.closest('[data-del]');if(d){edSave();ED.wps.splice(idx,1);closeEdPop();edRender(true);return}const b=e.target.closest('[data-k]');if(!b)return;edSave();const name=box.querySelector('#wpName').value.trim();
    if(w){w.type=b.dataset.k;w.name=name}else ED.wps.push({ll,type:b.dataset.k,name});closeEdPop();setTool('add');edRender(true)};
  const me=edPop=bubble(ll,box,{className:'mlpop',offset:10,maxWidth:'320px'});me.on('close',()=>{if(edPop===me)edPop=null})}
function edWpMenu(i){edWpPicker(ED.wps[i].ll,i)}
function setTool(tl){edTool=tl;$('sWp').classList.toggle('on',tl==='wp');edStats()}
function setMode(m){edMode=m;segSet('sMode','m',m)}
function startDraw(from){if(PB.open)pbClose();drawing=true;$('sSnap').classList.toggle('on',edSnap);EDH=[];EDF=[];ED=from?JSON.parse(JSON.stringify(from)):{pts:[],wps:[]};edSel=-1;setTool('add');
  if(!from&&R)setRouteData({type:'FeatureCollection',features:[]});else if(from)setRouteData({type:'FeatureCollection',features:[]});
  document.body.classList.add('drawing');$('studio').classList.add('open');if(spotPop)spotPop.remove();if(sPin){sPin.remove();sPin=null}legend();$('tbar').classList.remove('open');setMode(edMode);setSheet('min');if(MAPOK)map.doubleClickZoom.disable();
  if(edSnap&&MAPOK){const c=map.getCenter();loadTrails([c.lng,c.lat]).catch(()=>{})}edRender(true);edStats()}
function endDraw(){drawing=false;closeEdPop();document.body.classList.remove('drawing');$('studio').classList.remove('open');setTimeout(()=>{legend();$('tbar').classList.toggle('open',Radar.on&&!PB.open)},0);
  vMk.forEach(m=>m.remove());mMk.forEach(m=>m.remove());wMk.forEach(m=>m.remove());vMk=[];mMk=[];wMk=[];if(MAPOK){setSrc('ed',FC());map.doubleClickZoom.enable()}}
map.on('click',e=>{if(!drawing)return;if(edPop){closeEdPop();return}const ll=[e.lngLat.lng,e.lngLat.lat];if(edTool==='wp'){edWpPicker(ll);return}edAdd(ll)});
$('sMode').querySelectorAll('button').forEach(b=>b.onclick=()=>setMode(b.dataset.m));
$('sWp').onclick=()=>setTool(edTool==='wp'?'add':'wp');
$('sSnap').onclick=()=>{edSnap=!edSnap;$('sSnap').classList.toggle('on',edSnap);toast(edSnap?'Following trails':'Free drawing')};
$('sUndo').onclick=()=>{if(!EDH.length)return;EDF.push(JSON.stringify(ED));ED=JSON.parse(EDH.pop());closeEdPop();edRender(true);edStats()};
$('sRedo').onclick=()=>{if(!EDF.length)return;EDH.push(JSON.stringify(ED));ED=JSON.parse(EDF.pop());closeEdPop();edRender(true);edStats()};
$('sClear').onclick=()=>{if(!ED.pts.length&&!ED.wps.length)return;edSave();ED={pts:[],wps:[]};closeEdPop();edRender(true);edStats()};
$('sCancel').onclick=()=>{endDraw();if(R){drawRoute();drawRouteWps()}if(!DESK())setSheet('mid')};
$('sDone').onclick=()=>{if(ED.pts.length<2){toast('Add at least 2 points');return}openFinish()};
$('rDraw').onclick=()=>startDraw();

function densify(c,step=25){const out=[c[0]];for(let i=1;i<c.length;i++){const d=hav(c[i-1],c[i]),n=Math.max(1,Math.ceil(d/step));for(let k=1;k<=n;k++)out.push([c[i-1][0]+(c[i][0]-c[i-1][0])*k/n,c[i-1][1]+(c[i][1]-c[i-1][1])*k/n])}return out}
function smooth(a,k=2){return a.map((_,i)=>{let s=0,n=0;for(let j=i-k;j<=i+k;j++)if(j>=0&&j<a.length&&!isNaN(a[j])){s+=a[j];n++}return n?s/n:NaN})}
let trapsOn=[];
