'use strict';
const closeFinish=()=>closeModal('finish'),closePlan=()=>closeModal('plan');
$('fX').onclick=closeFinish;$('pX').onclick=closePlan;
function openFinish(){$('fName').value=ED.name||t('Tour')+' '+new Date(refTime()+9*3.6e6).toLocaleDateString(LOC(),{day:'numeric',month:'short',timeZone:'UTC'});$('fDesc').value=ED.desc||'';
  $('fStart').value=ED.start||$('tpStart').value||'07:30';$('fGrp').value=S.grp;$('fStats').innerHTML=$('sStats').innerHTML;
  openModal('finish');segSet('fDay','d',S.day)}
$('fDay').querySelectorAll('button').forEach(b=>b.onclick=()=>segSet('fDay','d',b.dataset.d));
async function finishRoute(action){const f=edFlat();if(f.coords.length<2)return;const name=$('fName').value.trim()||t('Tour');ED.name=name;ED.desc=$('fDesc').value.trim();ED.start=$('fStart').value;
  const dd=+($('fDay').querySelector('.on')||{dataset:{d:S.day}}).dataset.d;if(dd!==S.day)setDay(dd);
  S.grp=$('fGrp').value;save();$('grp').value=S.grp;$('tpStart').value=ED.start;updatePlan();
  const meta={modes:f.modes,keys:f.keys,wps:JSON.parse(JSON.stringify(ED.wps)),ed:JSON.parse(JSON.stringify(ED)),desc:ED.desc,start:ED.start,name};
  closeFinish();endDraw();await analyze(f.coords,name,false,meta);saveRoute(true);
  if(action==='plan')openPlan();else if(action==='share')shareRoute(R)}
$('fSave').onclick=()=>finishRoute('save');$('fPlan').onclick=()=>finishRoute('plan');$('fShare').onclick=()=>finishRoute('share');
function saveRoute(quietToast){if(!R)return;R.meta.name=R.name;const rs=ls.get('nadare.routes',[]);const i=rs.findIndex(r=>r.name===R.name);const rec={name:R.name,g:i>=0?rs[i].g||'':'',coords:R.coords,zone:S.zone,t:Date.now(),meta:R.meta};if(i>=0)rs[i]=rec;else rs.unshift(rec);ls.set('nadare.routes',rs);renderSaved();if(quietToast!==false)toast('Saved')}

/* ---------- share links (#r=…) ---------- */
function encPoly(c){let o='',pl=0,pn=0;const e=v=>{v=v<0?~(v<<1):v<<1;let s='';while(v>=0x20){s+=String.fromCharCode((0x20|(v&0x1f))+63);v>>=5}return s+String.fromCharCode(v+63)};
  for(const q of c){const la=Math.round(q[1]*1e5),ln=Math.round(q[0]*1e5);o+=e(la-pl)+e(ln-pn);pl=la;pn=ln}return o}
function decPoly(s){const out=[];let i=0,la=0,ln=0;const d=()=>{let r=0,sh=0,b;do{b=s.charCodeAt(i++)-63;r|=(b&0x1f)<<sh;sh+=5}while(b>=0x20);return r&1?~(r>>1):r>>1};while(i<s.length){la+=d();ln+=d();out.push([ln/1e5,la/1e5])}return out}
const rle=a=>{let o='',c=null,n=0;for(const x of a){if(x===c)n++;else{if(c)o+=c+n;c=x;n=1}}if(c)o+=c+n;return o};
const unrle=s=>{const o=[];(s.match(/[a-z]\d+/g)||[]).forEach(m=>{for(let i=0;i<+m.slice(1);i++)o.push(m[0])});return o};
const b64u=u8=>{let s='';u8.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const ub64u=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
async function packRoute(r){const m=r.meta||{};const o={v:1,n:r.name,z:r.zone||S.zone,p:encPoly(r.coords),m:m.modes?rle(m.modes):'',k:m.keys||[],d:m.desc||'',s:m.start||'',w:(m.wps||[]).map(w=>[+w.ll[1].toFixed(5),+w.ll[0].toFixed(5),w.type,w.name||''])};
  const raw=new TextEncoder().encode(JSON.stringify(o));
  if(window.CompressionStream){try{const cs=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));const buf=new Uint8Array(await new Response(cs).arrayBuffer());return 'z'+b64u(buf)}catch(e){}}
  return 'j'+b64u(raw)}
async function unpackRoute(code){let bytes=ub64u(code.slice(1));if(code[0]==='z'){const ds=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));bytes=new Uint8Array(await new Response(ds).arrayBuffer())}
  const o=JSON.parse(new TextDecoder().decode(bytes));const coords=decPoly(o.p);const modes=o.m?unrle(o.m):null;const keys=o.k&&o.k.length?o.k:null;
  let ed=null;if(keys){const pts=[];let prev=0;keys.forEach((k,j)=>{pts.push({ll:coords[k],m:modes?modes[k]:'u',via:j?coords.slice(prev+1,k):[]});prev=k});ed={pts,wps:[]}}
  const wps=(o.w||[]).map(a=>({ll:[a[1],a[0]],type:WPT[a[2]]?a[2]:'note',name:a[3]||''}));if(ed){ed.wps=wps;ed.name=o.n;ed.desc=o.d;ed.start=o.s}
  return {name:o.n||t('Shared route'),zone:o.z,coords,meta:{modes,keys,wps,ed,desc:o.d||'',start:o.s||'',name:o.n}}}
async function shareRoute(r){if(!r)return;const code=await packRoute(r);const url=location.origin+location.pathname+'#r='+code;
  const text=r.total==null?r.name:`${r.name} — ${fmt(r.total/1000,1)} km, +${fmt(r.up)} m, ${t('max slope')} ${fmt(r.maxS)}°`;
  if(navigator.share&&matchMedia('(pointer: coarse)').matches){try{await navigator.share({title:'Nadare · '+r.name,text,url});return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(url);toast('Link copied')}catch(e){history.replaceState(null,'',url);toast('Copy this link from the address bar')}}
async function inflate(code){let b=ub64u(code.slice(1));if(code[0]==='z')b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());return JSON.parse(new TextDecoder().decode(b))}
/* #p= pack: {g:[folders], r:[[name, folder, zone, line, note, mode]]}. The part after # never leaves the phone, so a private pack stays private */
async function loadPack(){try{const o=await inflate(location.hash.slice(3));importRoutes(o.r.map(a=>{const c=decPoly(a[3]);return {name:a[0],g:o.g[a[1]],zone:a[2],coords:c,meta:{desc:a[4]||'',modes:c.map(()=>a[5]||'d'),keys:c.map((_,i)=>i),wps:[],start:''}}}));history.replaceState(null,'',location.pathname)}catch(e){toast("Couldn't open that shared route")}}
/* the link stays in the address bar while its route is open, so a reload or a bookmark opens it again; analyze() clears it when another route opens */
let fromLink=false;
async function loadShared(){if(location.hash.startsWith('#p='))return loadPack();if(!location.hash.startsWith('#r='))return;try{const r=await unpackRoute(location.hash.slice(3));
    if(r.zone&&ZONES.some(z=>z.id===r.zone)&&r.zone!==S.zone){S.zone=r.zone;save();refresh();if(MAPOK)drawTours()}
    if(r.meta.start)$('tpStart').value=r.meta.start;fromLink=true;await analyze(r.coords,r.name,false,r.meta);toast('Shared route loaded')}
  catch(e){toast("Couldn't open that shared route")}}

/* ---------- game plan ---------- */
const toMin=s=>{const m=/^(\d{1,2}):(\d{2})/.exec(s||'');return m?(+m[1])*60+(+m[2]):450};
const hhmm=m=>{m=Math.round(m);m=((m%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
function planData(){if(!R)return null;const z=zone(),T=refTime(),start=toMin(R.meta.start||$('tpStart').value),L=R.L;
  const day=WX&&WX[0].daily,dk=new Date(T+9*3.6e6).toISOString().slice(0,10),di=day?day.time.indexOf(dk):-1;
  const sunrise=di>=0?toMin(day.sunrise[di].slice(11)):null,sunset=di>=0?toMin(day.sunset[di].slice(11)):null;
  const nearIdx=ll=>{let b=0,bd=1e12;R.pts.forEach((q,i)=>{const d=hav(q,ll);if(d<bd){bd=d;b=i}});return b};
  const last=R.pts.length-1,brk=1.25,eta=i=>start+R.tcum[i]*60*brk;let hi=0;R.elev.forEach((e,i)=>{if(e>R.elev[hi])hi=i});
  const descH=R.tcum[last]-R.tcum[hi];const turn=sunset!=null?sunset-60-descH*60*brk:null;
  const ev=[{i:0,ic:'flag',k:'ok',title:t('Start'),sub:`${fmt(R.elev[0])} m`}];
  (R.meta.wps||[]).forEach(w=>{const i=nearIdx(w.ll);ev.push({i,ic:(WPT[w.type]||WPT.note)[0],title:w.name||t((WPT[w.type]||WPT.note)[1]),sub:w.name?t((WPT[w.type]||WPT.note)[1]):`${fmt(R.elev[i])} m`,k:w.type==='hazard'?'warn':''})});
  if(R.modesD)for(let i=1;i<R.modesD.length;i++)if(R.modesD[i]!==R.modesD[i-1]&&R.modesD[i])ev.push({i:i-1,ic:'redo',title:R.modesD[i]==='d'?t('Transition: skins off, ski down'):t('Transition: skins on'),sub:`${fmt(R.elev[i])} m`});
  R.sec.slice().sort((a,b)=>a.ia-b.ia).forEach(sc=>{const lv=sc.lvl,bad=sc.inProb||lv>=3&&sc.ms>=35;
    ev.push({i:Math.max(0,sc.ia-2),ic:'warn',k:bad?'bad':'warn',title:t('Decision point'),sub:t('Ahead: {s}° {a} slope{p}, {l} danger. Check for cracking, whumpfing and fresh drifts before committing; one at a time.',{s:fmt(sc.ms),a:sc.ai!=null?ASP[sc.ai]:'',p:sc.inProb?' · '+t('problem aspect'):'',l:t(DNAME[lv]||'–')})+(sc.me>=35?' '+t('Steep slopes above: move fast, do not stop below them.'):'')})});
  ev.push({i:hi,ic:'mountain',k:'ok',title:t('High point'),sub:`${fmt(R.elev[hi])} m`+(turn!=null?' · '+t('turnaround {t}',{t:hhmm(turn)}):'')});
  ev.push({i:last,ic:'flag',k:'ok',title:t('Finish'),sub:`${fmt(R.total/1000,1)} km · +${fmt(R.up)} m`});
  ev.sort((a,b)=>a.i-b.i);ev.forEach(e=>e.eta=eta(e.i));
  return {z,start,end:eta(last),sunrise,sunset,turn,hiEta:eta(hi),hi,ev,L,T}}
function strategy(){const lv=R.keyLvl,A0=R.L||[],out=[];const pa=R.probAsp.map(i=>ASP[i]).join(' ');
  if(lv<=1)out.push(t('Generally favourable. Still expose one person at a time on slopes over 35° and watch for isolated wind pockets.'));
  else if(lv===2)out.push(t('Choose terrain carefully on {a} aspects. Avoid slopes over 35° where snow is wind-loaded; ski one at a time and regroup at safe spots.',{a:pa||t('all')}));
  else if(lv===3)out.push(t('Keep to slopes under 30–35°, away from {a} aspects, convex rolls and terrain traps (gullies, cliffs below). Large spacing on the way up, one at a time on the way down.',{a:pa||t('problem')}));
  else out.push(t('Stay out of avalanche terrain, including the runout zones below it. Pick low-angle, sheltered terrain or postpone.'));
  if(A0.some(a=>a&&a.wlHrs>=3))out.push(t('Wind slab: avoid fresh pillows and drifts just below ridgelines and in gullies on {a} aspects.',{a:pa||'–'}));
  if(A0.some(a=>a&&(a.hn24>=20||a.hn72>=40)))out.push(t('Storm snow: let it settle. Test small, safe slopes first and give big open slopes a day.'));
  if(A0.some(a=>a&&(a.rain24>=2||a.tmax>1)))out.push(t('Wet snow: aim to be off sun-exposed steep slopes by late morning. Roller balls or sinking to your boots mean it is time to leave.'));
  if(R.traps&&R.traps.length)out.push(t('Terrain traps at km {k}: cross one at a time, quickly, and never regroup in the bottom of a gully.',{k:R.traps.slice(0,5).join(', ')}));
  if(R.expoPct>=10)out.push(t('{p}% of the route is below steep slopes. Move through those sections quickly and never stop or regroup underneath.',{p:fmt(R.expoPct)}));
  out.push(t('Buried weak layers are invisible to weather data — read the JAN bulletin and dig a quick pit on a representative slope.'));return out}
function triggers(){const o=[t('Shooting cracks, whumpfing or a recent avalanche on a similar slope → switch to Plan B immediately.'),t('Visibility under ~200 m at a key decision point → do not enter steep terrain you cannot see.'),
  t('Wind strong enough to move snow across the ridge (around 10 m/s or more) → avoid lee slopes.'),t('Anyone feeling unsure → talk it through. Any one person can veto a slope.')];return o}
function renderPlan(){if(!R)return;const P=planData(),z=P.z,v=R.v,lv=R.keyLvl;
  const dstr=new Date(P.T+9*3.6e6).toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  const card=(h,body)=>`<section class="pcard"><h3>${h}</h3>${body}</section>`;
  const late=P.turn!=null&&P.hiEta>P.turn;
  let html=`<div class="phero" style="background:${VC[v]};color:${VI[v]}"><div class="small">${esc(dstr)} · ${esc(z.name)}</div><h2>${esc(R.name)}</h2><div style="margin-top:6px;font-weight:700">${esc(t(R.head))}</div>
   <div class="meta"><span>${fmt(R.total/1000,1)} km</span><span>+${fmt(R.up)} m</span><span>${hm(R.hrs)}</span><span>${t('max')} ${fmt(R.maxS)}°</span><span>${lv?lv+' '+esc(t(DNAME[lv])):'–'}</span><span>${esc(t(['','Simple','Challenging','Complex'][R.ates]))}</span></div></div>`;
  if(R.TC)html+=`<section class="pcard">${terrainCard(R.TC,R.total,R.dist)}</section>`;
  if(R.meta.desc)html+=card(t('Notes'),`<p style="margin:0">${esc(R.meta.desc)}</p>`);
  html+=card(t('Timeline'),`${late?`<div class="callout">${esc(t('You reach the high point after the turnaround time. Start earlier or shorten the route.'))}</div>`:''}
   <div class="small muted" style="margin-bottom:8px">${P.sunrise!=null?`${esc(t('Sun'))} ${hhmm(P.sunrise)} – ${hhmm(P.sunset)} · `:''}${esc(t('Turnaround'))}: <b style="color:var(--ink)">${P.turn!=null?hhmm(P.turn):'–'}</b> · ${esc(t('Back by'))} <b style="color:var(--ink)">${hhmm(P.end)}</b><br>${esc(t('Times include 25% for breaks, transitions and slope checks.'))}</div>
   <div class="tl">${P.ev.map(e=>`<div class="ev ${e.k||''}"><span class="tm">${hhmm(e.eta)}</span><b>${esc(e.title)}</b><p>${esc(e.sub||'')} · km ${fmt(R.dist[e.i]/1000,1)}</p></div>`).join('')}</div>`);
  /* weather window */
  if(WX){const bi=R.band[P.hi],w=WX[bi],d0=new Date(P.T+9*3.6e6);d0.setUTCHours(0,0,0,0);const base=d0.getTime()-9*3.6e6;const rows=[];
    for(let m=Math.floor(P.start/60)*60;m<=Math.ceil(P.end/60)*60&&rows.length<14;m+=60){const ts=base+m*6e4,k=w.t.indexOf(ts);if(k<0)continue;rows.push(`<tr><td>${hhmm(m)}</td><td>${fmt(w.T[k],0)}°</td><td class="${w.W[k]>=8.5?'w':''}">${fmt(w.W[k],0)}<small>/${fmt(w.G[k],0)}</small> ${esc(ASP[aspIdx(w.WD[k])])}</td><td class="${w.SN[k]>=1?'s':''}">${w.SN[k]?fmt(w.SN[k],1):'–'}</td><td class="${w.V&&w.V[k]<1000?'v':''}">${w.V?fmt(w.V[k]>=10000?10:w.V[k]/1000,1):'–'}</td></tr>`)}
    html+=card(t('Weather window')+` <span class="tiny muted">· ${esc(t(z.bandNames[bi]))} ${z.bands[bi]} m</span>`,rows.length?`<div class="scroll"><table class="wx"><thead><tr><th>${t('Time')}</th><th>°C</th><th>${t('Wind')} m/s</th><th>${t('Snow cm')}</th><th>${t('Vis. km')}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`:`<p class="small muted">${t('No hourly forecast for this time.')}</p>`)}
  html+=card(t('Terrain strategy'),`<ul class="bul">${strategy().map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`);
  html+=card(t('Go / no-go triggers'),`<ul class="bul">${triggers().map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`);
  html+=card(t('Plan B'),`<p>${esc(t('If conditions are worse than expected: stay on slopes under 30° with nothing steep above, below about {e} m (the {b} band), and finish early.',{e:Math.round((z.bands[1]+z.bands[2])/2),b:t(z.bandNames[2])}))}</p>`);
  const party=$('tpParty').value,contact=$('tpContact').value;
  html+=card(t('Team & emergency'),`<ul class="bul"><li>${esc(t('Party'))}: ${esc(party||'—')} · ${esc(t({solo:'Solo / no spacing',small:'2–4 people',large:'5+ people'}[S.grp]))}</li><li>${esc(t('Contact if overdue'))}: ${esc(contact||'—')}</li><li>${esc(t('Start point'))}: ${R.coords[0][1].toFixed(5)}, ${R.coords[0][0].toFixed(5)}</li><li><b>110</b> ${esc(t('police (mountain rescue)'))} · <b>119</b> ${esc(t('fire / ambulance'))}</li><li>${esc(t('Transceiver check at the car, then again before the first slope.'))}</li></ul>`);
  html+=`<p class="tiny muted">${esc(t('Generated from forecasts and terrain data. Not an official avalanche forecast — your observations on the day come first.'))}</p>`;
  $('planBody').innerHTML=html}
function planText(){const P=planData();const TCL=R.TC?[`${t('Terrain check')}: ${t(R.TC.verdict)}`,...R.TC.legs.map(l=>`  ${l.m==='u'?'↑':'↓'} ${t(l.m==='u'?'Skin up':'Ski down')} ${fmt(l.len/1000,1)} km, ${t('max sustained {s}°',{s:fmt(l.mx)})} → ${t(l.g.label)}`),...R.TC.checks.filter(c=>c.sev>=1).map(c=>`  km ${c.km}: ${c.txt}`),'']:[];const L=[`${t('Game plan')} — ${R.name}`,`${P.z.name} · ${new Date(P.T+9*3.6e6).toISOString().slice(0,10)}`,`${t(R.head)}`,`${fmt(R.total/1000,1)} km · +${fmt(R.up)} m · ${hm(R.hrs)} · ${t('max')} ${fmt(R.maxS)}° · ${R.keyLvl} ${t(DNAME[R.keyLvl]||'')}`,'',...TCL,`${t('Timeline')}:`];
  P.ev.forEach(e=>L.push(`${hhmm(e.eta)}  ${e.title} — ${e.sub||''}`));L.push(`${t('Turnaround')}: ${P.turn!=null?hhmm(P.turn):'–'} · ${t('Back by')} ${hhmm(P.end)}`,'',`${t('Terrain strategy')}:`);strategy().forEach(x=>L.push('• '+x));
  L.push('',`${t('Go / no-go triggers')}:`);triggers().forEach(x=>L.push('• '+x));L.push('','110 / 119');return L.join('\n')}
function openPlan(){if(!R)return;renderPlan();openModal('plan')}
$('pCopy').onclick=async()=>{copyText(planText())};
$('pShare').onclick=()=>shareRoute(R);$('pPrint').onclick=()=>{try{window.print()}catch(e){}};

