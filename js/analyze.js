'use strict';
/* ---------- terrain check: viability, legs, rock/cliffs, land cover ---------- */
function segX(p1,p2,p3,p4){const d=(p2[0]-p1[0])*(p4[1]-p3[1])-(p2[1]-p1[1])*(p4[0]-p3[0]);if(!d)return false;const u=((p3[0]-p1[0])*(p4[1]-p3[1])-(p3[1]-p1[1])*(p4[0]-p3[0]))/d,v=((p3[0]-p1[0])*(p2[1]-p1[1])-(p3[1]-p1[1])*(p2[0]-p1[0]))/d;return u>=0&&u<=1&&v>=0&&v<=1}
function distSeg(p,a,b){const kx=111320*Math.cos(p[1]*D2R),ky=111320;const ax=(a[0]-p[0])*kx,ay=(a[1]-p[1])*ky,bx=(b[0]-p[0])*kx,by=(b[1]-p[1])*ky,dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let u=L?-(ax*dx+ay*dy)/L:0;u=Math.max(0,Math.min(1,u));return Math.hypot(ax+u*dx,ay+u*dy)}
const SKIN=[[25,'Easy skinning'],[32,'Kick turns'],[38,'Steep kick turns / bootpack'],[45,'Bootpack, crampons likely'],[50,'Technical: crampons + ice axe'],[90,'Not viable: rock / cliff']];
const SKI=[[20,'Easy'],[28,'Intermediate'],[35,'Advanced'],[40,'Expert'],[45,'Extreme'],[50,'Very extreme (no-fall zone)'],[90,'Not skiable: cliff / rock']];
const grade=(tbl,v)=>{for(let k=0;k<tbl.length;k++)if(v<tbl[k][0])return {k,label:tbl[k][1]};return {k:tbl.length-1,label:tbl[tbl.length-1][1]}};
async function terrainCheck(pts,dist,elev,slope,asp,modesD){
  const n=pts.length;
  let cov=null;try{cov=await Promise.race([loadCover(pts),new Promise(r=>setTimeout(()=>r(null),9000))])}catch(e){}
  /* sustained terrain slope (≈75 m window) and track grade (≈100 m) */
  const sus=slope.map((_,i)=>{let s=0,c=0;for(let j=i-1;j<=i+1;j++)if(j>=0&&j<n&&!isNaN(slope[j])){s+=slope[j];c++}return c?s/c:0});
  const tg=pts.map((_,i)=>{const a=Math.max(0,i-2),b=Math.min(n-1,i+2),h=dist[b]-dist[a],dz=(elev[b]-elev[a])||0;return h?Math.atan(dz/h)/D2R:0});
  /* land cover per sample */
  const cover=pts.map(p=>cov?cov.at(p):'open');
  /* legs */
  let modes=modesD;if(!modes||modes.some(m=>!m)){const se=smooth(elev,4);modes=pts.map((_,i)=>{const a=Math.max(0,i-3),b=Math.min(n-1,i+3);return se[b]-se[a]>=-3?'u':'d'});
    for(let pass=0;pass<2;pass++){let s0=0;for(let i=1;i<=n;i++){if(i===n||modes[i]!==modes[s0]){if(dist[Math.min(i,n-1)]-dist[s0]<150&&s0>0)for(let k=s0;k<i;k++)modes[k]=modes[s0-1];s0=i}}}}
  const legs=[];let s0=0;for(let i=1;i<=n;i++){if(i===n||modes[i]!==modes[s0]){legs.push([s0,i-1,modes[s0]]);s0=i}}
  const KM=i=>fmt(dist[i]/1000,1);
  const L=legs.filter(l=>dist[l[1]]-dist[l[0]]>40).map(([a,b,m],ix)=>{let gain=0,loss=0,mx=0,mxI=a,mtg=0;const cv={};
    for(let i=a;i<=b;i++){if(i>a){const dz=(elev[i]-elev[i-1])||0;if(dz>0)gain+=dz;else loss-=dz}if(sus[i]>mx){mx=sus[i];mxI=i}if(Math.abs(tg[i])>mtg)mtg=Math.abs(tg[i]);const h=i>a?dist[i]-dist[i-1]:0;cv[cover[i]]=(cv[cover[i]]||0)+h}
    const len=dist[b]-dist[a],g=m==='u'?grade(SKIN,mx):grade(SKI,mx);return {ix,a,b,m,len,gain,loss,mx,mxI,mtg,g,cv}});
  /* hazard checks */
  const checks=[],add=(sev,ic,txt,i)=>{checks.push({sev,ic,txt,i,km:KM(i)})};
  let run=0;for(let i=0;i<n;i++){if(slope[i]>=50){run++;if(run===2)add(3,'🪨',t('Cliff / rock band on the line ({s}°) — not skiable; reroute around it',{s:fmt(slope[i])}),i)}else run=0}
  for(let i=0;i<n;i+=2){if(modes[i]!=='d'||sus[i]<25)continue;const dir=asp[i];for(const r of [35,70]){const q=dest(pts[i],dir,r),e=elevSync(q[0],q[1]),s=slopeSync(q[0],q[1])[0];if(s>=50&&e<elev[i]-10){add(2,'⚠️',t('Cliff below the slope — a fall or slide here does not stop (no-fall zone)'),i);i+=12;break}}}
  for(let i=0;i<n;i+=2){if(sus[i]>=33&&Math.abs(tg[i])<12){let j=i;while(j<n&&sus[j]>=33&&Math.abs(tg[j])<12)j++;if(dist[Math.min(j,n-1)]-dist[i]>=60){add(2,'↔️',t('Long traverse across a {s}° slope — exposed, and the classic way to trigger a slab',{s:fmt(sus[i])}),i)}i=j}}
  for(const l of L){if(l.m==='u'&&l.mx>=32)add(l.mx>=45?3:l.mx>=38?2:1,'🥾',t('Skin-up too steep for skins at {s}° — plan a bootpack (crampons if icy)',{s:fmt(l.mx)}),l.mxI)}
  if(cov){cov.lines.filter(x=>x.k==='stream').forEach(st=>{for(let i=1;i<n;i++){let hit=false;for(let k=1;k<st.c.length;k++)if(segX(pts[i-1],pts[i],st.c[k-1],st.c[k])){hit=true;break}if(hit){add(1,'💧',t('Stream crossing{n} — snow bridges can be weak, open water early and late season',{n:st.name?' ('+st.name+')':''}),i);break}}});
    cov.lines.filter(x=>x.k==='cliff').forEach(cl=>{for(let i=0;i<n;i+=2){let d=1e9;for(let k=1;k<cl.c.length;k++)d=Math.min(d,distSeg(pts[i],cl.c[k-1],cl.c[k]));if(d<30){add(2,'🪨',t('Mapped cliff within {d} m of the line',{d:fmt(d)}),i);break}}});}
  const vr=volcRadius(),vin=vr?pts.findIndex(p=>hav(p,CRATER)<vr):-1;if(vin>=0)add(3,'⛔',t('Inside the closed volcanic zone: {k} km around the 62-2 crater at alert level {l}',{k:vr/1000,l:VOLC&&VOLC['108']?VOLC['108'].l:2}),vin);
  const segOf=k=>{const r=[];let a=-1;for(let i=0;i<=n;i++){const on=i<n&&cover[i]===k;if(on&&a<0)a=i;if(!on&&a>=0){if(dist[i-1]-dist[a]>=80)r.push([a,i-1]);a=-1}}return r};
  const near=nearStations(pts[0],1)[0],depth=near&&near.d<4e4?near.s.snow:null;
  segOf('scrub').slice(0,2).forEach(([a,b])=>add(depth!=null&&depth<150?2:1,'🌲',t('Dwarf pine (haimatsu) km {a}–{b}{d} — can stick out and catch skis when the snowpack is thin',{a:KM(a),b:KM(b),d:depth!=null?' · '+t('snow depth nearby {c} cm',{c:fmt(depth)}):''}),a));
  segOf('rock').concat(segOf('scree')).slice(0,2).forEach(([a,b])=>add(2,'🪨',t('Rock / scree km {a}–{b} — thin snow, wind-scoured, hard on skis',{a:KM(a),b:KM(b)}),a));
  segOf('forest').slice(0,2).forEach(([a,b])=>add(0,'🌳',t('Forest km {a}–{b} — tree skiing; trees anchor the snow but watch for tree wells and gaps',{a:KM(a),b:KM(b)}),a));
  segOf('water').slice(0,1).forEach(([a])=>add(3,'🧊',t('Line crosses a lake or pond — only on confirmed thick ice'),a));
  const zid=zone().id;if(zid==='asahi'||zid==='tokachi')add(1,'🌋',t('{v} is an active volcano: check the JMA volcanic warning level and avoid fumarole areas',{v:zid==='asahi'?'Asahidake':'Tokachidake'}),0);
  checks.sort((a,b)=>b.sev-a.sev||a.i-b.i);
  const worst=L.reduce((m,l)=>Math.max(m,l.g.k+(l.m==='u'?0:0)),0);
  let v=0;const cliffOn=checks.some(c=>c.sev===3&&c.ic==='🪨'),downMax=Math.max(0,...L.filter(l=>l.m==='d').map(l=>l.mx)),upMax=Math.max(0,...L.filter(l=>l.m==='u').map(l=>l.mx));
  if(vin>=0||cliffOn||downMax>=50||upMax>=50)v=3;else if(downMax>=45||upMax>=45)v=2;else if(upMax>=32||downMax>=40)v=1;
  const VERD=['Viable','Viable with bootpack / expert skiing','Technical — crampons, ice axe, no-fall skiing','Not viable as drawn'];
  const coverTot={};cover.forEach((c,i)=>{if(i)coverTot[c]=(coverTot[c]||0)+dist[i]-dist[i-1]});
  return {v,verdict:VERD[v],legs:L,checks,cover:coverTot,osm:!!cov,sus,steep:sus.map(x=>x>=33)}}

const CCOL={open:'#c9d3e0',forest:'#2f9e44',scrub:'#8a6d3b',rock:'#6b7280',scree:'#9ca3af',water:'#1c7ed6',wetland:'#66a3a8',glacier:'#a5d8ff'};
const CNAME={open:'Open snow',forest:'Forest',scrub:'Dwarf pine / scrub',rock:'Bare rock',scree:'Scree',water:'Water',wetland:'Wetland',glacier:'Ice'};
const VC=['#4fb548','#f7941e','#e5202b'],VI=['#08210a','#2e1700','#fff'];
function terrainCard(TC,total,dist){if(!TC)return '';
  const legs=TC.legs.map(l=>`<div class="leg"><div class="lh"><span class="lic ${l.m}">${l.m==='u'?'↑':'↓'}</span><b>${esc(t(l.m==='u'?'Skin up':'Ski down'))}</b><span class="muted small">km ${fmt(dist[l.a]/1000,1)}–${fmt(dist[l.b]/1000,1)} · ${l.m==='u'?'+'+fmt(l.gain):'−'+fmt(l.loss)} m</span></div>
     <div class="lg"><span class="gpill">${esc(t(l.g.label))}</span><span class="muted">${esc(t('max sustained {s}°',{s:fmt(l.mx)}))}, km ${fmt(dist[l.mxI]/1000,1)}</span></div>
     <div class="cbar">${Object.entries(l.cv).filter(([,v])=>v>0).map(([k,v])=>`<span style="width:${v/l.len*100}%;background:${CCOL[k]}" title="${esc(t(CNAME[k]))}"></span>`).join('')}</div></div>`).join('');
  const cl=Object.entries(TC.cover).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<span><i style="background:${CCOL[k]}"></i>${esc(t(CNAME[k]))} ${fmt(v/total*100)}%</span>`).join('');
  const chk=TC.checks.map(c=>`<button class="chkrow s${c.sev}" data-i="${c.i}">${ic(EMO[c.ic]||'warn')}<span class="ct">${esc(c.txt)}<small>km ${c.km}</small></span></button>`).join('')||`<p class="small muted">${esc(t('No terrain obstacles found on this line.'))}</p>`;
  return `<h3>${esc(t('Can it be skied?'))}</h3><p style="font-weight:650;font-size:18px;letter-spacing:-.01em">${esc(t(TC.verdict))}</p>${legs}<div class="dl" style="margin:12px 0">${TC.osm?cl:`<p>${esc(t('Forest and stream data did not load. Slopes and cliffs are still checked.'))}</p>`}</div>${chk}
  <p class="tiny muted" style="margin-top:10px">${esc(TC.hi>.6?t('Terrain here is measured with 5 m laser data.'):TC.hi>.05?t('Terrain is 5 m laser data for {p}% of this route and 10 m data for the rest.',{p:fmt(TC.hi*100)}):t('Only 10 m terrain data exists here: cliffs and gullies under about 20 m can be missed.'))} ${TC.miss?esc(t('{n} terrain tiles did not load.',{n:TC.miss})):''} ${esc(t('Cornices and wind drifts never show in this data.'))}</p>`}
function routeHTML(R,x){const tot=R.total,EL=R.elev.filter(e=>!isNaN(e));return `
 <div class="sec"><div class="verd" style="background:${VC[x.v]};color:${VI[x.v]}"><h2>${esc(t(x.head))}</h2>${x.why.length?`<ul>${x.why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:`<p style="margin-top:6px">${esc(t('No steep slopes on or above the route.'))}</p>`}</div>
  <div class="btns" style="margin-top:12px"><button class="btn pri" id="rPlan">${ic('clock')}${esc(t('Game plan'))}</button><button class="btn" id="rPlay">${ic('play')}${esc(t('Play route'))}</button></div></div>
 <div class="sec"><div style="display:flex;gap:8px;margin-bottom:16px"><input type="text" id="rName" value="${esc(R.name)}" aria-label="${esc(t('Route name'))}"><button class="btn" id="rSave">${esc(t('Save'))}</button></div>${fromLinks.has(R.coords)?`<p class="needacct" style="margin:-6px 0 16px">${esc(t('To save, create an account or sign in first.'))}</p>`:''}
  <div class="kv"><div><b>${fmt(tot/1000,1)}</b><span>km</span></div><div><b>+${fmt(R.up)}</b><span>${esc(t('m up · {d} down',{d:fmt(R.dn)}))}</span></div><div><b>${hm(R.hrs)}</b><span>${esc(t('moving time'))}</span></div><div><b>${fmt(R.maxS)}°</b><span>${esc(t('max slope'))}</span></div><div><b>${fmt(Math.max(...EL))}</b><span>${esc(t('m high point'))}</span></div><div><b style="font-size:16px;line-height:24px">${esc(t(['','Simple','Challenging','Complex'][R.ates]))}</b><span>${esc(t('terrain (ATES-style)'))}</span></div></div></div>
 ${R.meta&&R.meta.desc?`<div class="sec"><h3>${esc(t('Notes'))}</h3><p>${esc(R.meta.desc)}</p></div>`:''}
 <div class="sec"><h3>${esc(t('Profile'))}</h3><svg class="prof" id="prof"></svg><div class="small muted" id="profTip">${esc(t('Drag to find a point on the map. Red line on top: steep slopes above you.'))}</div><div class="dist">${x.bins.map((b,i)=>x.bdist[i]?`<span style="width:${x.bdist[i]/tot*100}%;background:${b[2]}"></span>`:'').join('')}</div><div class="dl">${x.bins.map((b,i)=>x.bdist[i]>1?`<span><i style="background:${b[2]}"></i>${b[3]} ${fmt(x.bdist[i]/tot*100)}%</span>`:'').join('')}</div></div>
 <div class="sec">${terrainCard(R.TC,tot,R.dist)}</div>
 ${R.sec.length?`<div class="sec"><h3>${esc(t('Key sections ({n})',{n:R.sec.length}))}</h3>${R.sec.slice().sort((a,b)=>b.ms-a.ms).slice(0,8).map(s=>`<button class="sect" data-a="${s.ia}" data-b="${s.ib}"><b>km ${fmt(s.a/1000,1)}–${fmt(s.b/1000,1)}</b> · ${fmt(s.ms)}°${s.ai!=null?' '+ASP[s.ai]:''} · ${fmt(s.b0)}–${fmt(s.b1)} m${s.lvl?lvChip(s.lvl):''}<small>${[s.ms>=30?t('Avalanche terrain on the track.'):'',s.me>=35?t('Slopes up to {s}° above you.',{s:fmt(s.me)}):'',s.inProb?t('Faces a problem aspect today.'):''].filter(Boolean).map(esc).join(' ')}</small></button>`).join('')}</div>`:''}
 ${x.aspD.some(v=>v)?`<div class="sec"><h3>${esc(t('Which way the steep parts face'))}</h3><div style="display:flex;gap:18px;align-items:center">${roseSVG(x.aspD,120,true)}<div class="small">${x.aspD.map((v,i)=>v?`<div>${esc(ASP[i])} ${fmt(v)} m${R.probAsp.includes(i)?` · <b>${esc(t('problem aspect'))}</b>`:''}</div>`:'').join('')}</div></div></div>`:''}
 ${R.L?`<div class="sec small"><h3>${esc(t('Munter reduction method'))}</h3>${esc(t('Danger potential {dp} ({l}) ÷ slope {a} ÷ aspect {b} ÷ group {c} =',{dp:x.DP===Infinity?'∞':x.DP,l:t(DNAME[R.keyLvl]),a:x.rf1,b:x.rf2,c:x.rf3}))} <b>${R.RR===Infinity?'∞':fmt(R.RR,2)}</b><p class="tiny muted" style="margin-top:6px">${esc(t('1 or less is the accepted limit. Built for an official rating and dry snow, so with an estimated rating treat it as a rough check. Group settings are in Settings.'))}</p></div>`:''}
 <div class="sec"><div class="btns"><button class="btn sm" id="rShare">${ic('share')}${esc(t('Share'))}</button><button class="btn sm" id="rEdit">${ic('edit')}${esc(t('Edit'))}</button><button class="btn sm" id="rGpx">${ic('file')}GPX</button><button class="btn sm" id="rClear">${esc(t('Close'))}</button></div></div>`}
function R_dist(i){return R&&R.dist?R.dist[i]||0:0}
let anTok=0;
async function analyze(coords,name,quiet,meta){
  if(!meta&&R&&R.coords===coords)meta=R.meta;meta=meta||{};
  if(!quiet){if(!fromLink&&location.hash.startsWith('#r='))history.replaceState(null,'',location.pathname);fromLink=false;setTab('route');setSheet('mid');$('rEmpty').style.display='none';$('rOut').innerHTML=`<div class="sec"><p class="muted">${esc(t('Reading the terrain…'))}</p><div class="sk" style="height:96px;margin:12px 0"></div><div class="sk" style="height:160px"></div></div>`}
  const tok=quiet?anTok:++anTok;let pre;
  try{pre=await preload(coords)}catch(e){$('rOut').innerHTML=`<div class="sec">${esc(e.message)}</div>`;return}if(tok!==anTok)return;
  const DMx=densifyM(coords,meta.modes);const pts=DMx.pts,modesD=meta.modes?DMx.m:null;const elev=smooth(pts.map(p=>elevSync(p[0],p[1])),1);
  if(elev.filter(isNaN).length>elev.length*.15){$('rOut').innerHTML=`<div class="sec">${esc(t('Elevation data did not load, so this route cannot be checked. Try again with signal.'))}</div>`;return}
  const dist=[0];for(let i=1;i<pts.length;i++)dist.push(dist[i-1]+hav(pts[i-1],pts[i]));
  const sa=pts.map(p=>slopeSync(p[0],p[1]));const slope=smooth(sa.map(x=>x[0]),1),asp=sa.map(x=>x[1]);
  /* overhead exposure: steep slopes above within 250 m */
  const expo=new Array(pts.length).fill(0);
  for(let i=0;i<pts.length;i+=2){let mx=0;for(let b=0;b<360;b+=22.5)for(let r=40;r<=250;r+=35){const q=dest(pts[i],b,r);const e=elevSync(q[0],q[1]);if(e>elev[i]+15){const s=slopeSync(q[0],q[1])[0];if(s>=30&&s>mx)mx=s}}expo[i]=mx;if(i+1<pts.length)expo[i+1]=mx}
  /* keep only what can really run onto the track: same fall-line reach as the risk map */
  await Promise.all(pts.map(async(p,i)=>{if(!expo[i])return;try{const q=await probeSlope(p);if(!q.run&&q.s<30)expo[i]=0}catch(e){}}));if(tok!==anTok)return;
  let up=0,dn=0,upKm=0,dnKm=0;for(let i=1;i<pts.length;i++){const d=elev[i]-elev[i-1],h=dist[i]-dist[i-1];if(isNaN(d))continue;if(d>=-0.5){up+=Math.max(0,d);upKm+=h/1000}else{dn-=d;dnKm+=h/1000}}
  const TC=await terrainCheck(pts,dist,elev,slope,asp,modesD);if(tok!==anTok)return;TC.hi=pre.hi;TC.miss=pre.n-pre.ok;
  const z=zone();
  const L=A.length&&A[0]?A:null;
  const bins=[[0,25,'#9fb0c3','<25°'],[25,30,SBIN[0][1],'25–30°'],[30,35,SBIN[1][1],'30–35°'],[35,40,SBIN[2][1],'35–40°'],[40,45,SBIN[3][1],'40–45°'],[45,90,SBIN[4][1],'45°+']];
  const bdist=bins.map(()=>0);for(let i=1;i<pts.length;i++){const s=slope[i];const k=bins.findIndex(b=>s>=b[0]&&s<b[1]);if(k>=0)bdist[k]+=dist[i]-dist[i-1]}
  const total=dist[dist.length-1];const maxS=Math.max(...slope.filter(x=>!isNaN(x)));
  const steepIdx=slope.map((s,i)=>s>=30?i:-1).filter(i=>i>=0);
  const expoLen=expo.reduce((s,v,i)=>s+(v>=30&&i?dist[i]-dist[i-1]:0),0),expoPct=total?expoLen/total*100:0,maxExpo=Math.max(0,...expo);
  /* sections */
  const sects=[];let cur=null;for(let i=0;i<pts.length;i++){const st=slope[i]>=30||expo[i]>=35;if(st){if(!cur)cur={a:i,b:i};else cur.b=i}else if(cur&&i-cur.b>2){sects.push(cur);cur=null}}if(cur)sects.push(cur);
  const probAsp=probAspects();
  const allWet=L&&L.some(a=>a.rain24>=2);
  const sec=sects.map(s=>{const ii=[];for(let i=s.a;i<=s.b;i++)ii.push(i);const ms=Math.max(...ii.map(i=>slope[i])),me=Math.max(...ii.map(i=>expo[i]));
    const steepI=ii.filter(i=>slope[i]>=30);const ad=steepI.length?vmean(steepI.map(i=>asp[i]),steepI.map(i=>slope[i])):null;const ai=ad==null?null:aspIdx(ad);
    const em=ii.map(i=>elev[i]).filter(x=>!isNaN(x));const b=bandOf(Math.max(...em));const lvl=L?L[b].lvl:0;
    const inProb=ai!=null&&(probAsp.includes(ai)||allWet);return {a:dist[s.a],b:dist[s.b],ms,me,ai,b0:Math.min(...em),b1:Math.max(...em),band:b,lvl,inProb,ia:s.a,ib:s.b}});
  const keyLvl=sec.length?Math.max(...sec.map(s=>s.lvl)):(L?Math.max(...L.map(a=>a.lvl)):0);
  /* ATES-style class */
  const pct35=bdist.slice(3).reduce((a,b)=>a+b,0)/total*100;
  const ates=maxS<30&&expoPct<10?1:(maxS>=40||pct35>15||expoPct>35)?3:2;const ATES=['','Simple','Challenging','Complex'];
  /* Munter */
  const steepAsps=new Set(steepIdx.map(i=>aspIdx(asp[i])));
  const DP=keyLvl>=5?Infinity:2**keyLvl;const rf1=maxS<30?4:maxS<35?3:maxS<40?2:1;
  let rf2=1;const nSect=[7,0,1],nHalf=[6,7,0,1,2];
  if(!allWet&&steepAsps.size){if(S.day===0&&(janRating()||{asp:[]}).asp.length&&[...steepAsps].every(a=>!probAsp.includes(a)))rf2=4;else if([...steepAsps].every(a=>!nHalf.includes(a)))rf2=3;else if([...steepAsps].every(a=>!nSect.includes(a)))rf2=2}
  const rf3=S.grp==='small'?(S.spacing?3:2):(S.grp==='large'&&S.spacing?2:1);
  const RR=steepIdx.length?DP/(rf1*rf2*rf3):(keyLvl>=4&&expoPct>10?DP/(4*rf3):0);
  const munterBlock=(keyLvl===3&&maxS>=40)||(keyLvl===4&&maxS>=35)||keyLvl>=5;
  /* verdict */
  let v=0,head,why=[];
  if(!L){v=1;head='Terrain only — no forecast loaded';}
  else if(!steepIdx.length&&expoPct<5){v=keyLvl>=4?1:0;head=keyLvl>=4?'Low-angle route, but big avalanches can run far today':'Low-angle route — reasonable choice'}
  else if(munterBlock||RR>1.5||(keyLvl>=4&&steepIdx.length)){v=2;head='Not recommended for the selected day'}
  else if(RR>1||sec.some(s=>s.inProb&&s.lvl>=2)||(ates===3&&keyLvl>=3)){v=1;head='Possible with care — specific hazards on route'}
  else {v=0;head='Looks reasonable — still verify on the ground'}
  if(TC.v===3){v=2;head=TC.checks.some(c=>c.ic==='⛔')?'Crosses the closed volcanic zone':'Not viable as drawn'}else if(TC.v===2&&v<2){v=Math.max(v,1);if(v===1&&head==='Looks reasonable — still verify on the ground')head='Technical terrain — only with the right skills and gear'}
  {if(steepIdx.length)why.push(t('Steepest terrain {s}° · {d} km on slopes ≥ 30°',{s:fmt(maxS),d:fmt(bdist.slice(2).reduce((a,b)=>a+b,0)/1000,2)}));
    }{{const trapKm=[];for(let i=0;i<pts.length;i+=3){const p=pts[i],m=30/111320,mx=m/Math.cos(p[1]*D2R),e0=elevSync(p[0],p[1]);const lap=(elevSync(p[0]+mx,p[1])+elevSync(p[0]-mx,p[1])+elevSync(p[0],p[1]+m)+elevSync(p[0],p[1]-m))/4-e0;
      if(lap>2.7&&(slope[i]>=12||expo[i]>=30)){const k=fmt(dist[i]/1000,1);if(!trapKm.includes(k))trapKm.push(k)}}
      trapsOn=trapKm;if(trapKm.length)why.push(t('Terrain traps (gullies / creek beds) at km {k} — even a small slide can bury deeply there',{k:trapKm.slice(0,5).join(', ')}))}
    if(expoPct>=5)why.push(t('{p}% of the route sits below slopes ≥ 30° (up to {s}°) — avalanches can reach you from above',{p:fmt(expoPct),s:fmt(maxExpo)}));
    if(L&&sec.some(s=>s.inProb))why.push(t("Steep sections face today's problem aspects ({a})",{a:probAsp.map(i=>ASP[i]).join(' ')||t('all, wet')}));
    if(L&&munterBlock)why.push(t("At {l} Munter's rule limits slopes to {x}",{l:t(DNAME[keyLvl]),x:keyLvl===3?'< 40°':keyLvl===4?'< 35°':t('no avalanche terrain')}));
    if(L&&RR)why.push(t('Munter residual risk {r} (≤ 1 acceptable)',{r:fmt(RR,2)}));}
  const aspD=new Array(8).fill(0);for(let i=1;i<pts.length;i++)if(slope[i]>=30)aspD[aspIdx(asp[i])]+=dist[i]-dist[i-1];
  let hrs=(upKm+up/100)/4+dnKm/10+dn/2500;
  const band=elev.map(e=>isNaN(e)?2:bandOf(e)),lvlA=band.map(b=>L?L[b].lvl:0),tcum=[0];
  for(let i=1;i<pts.length;i++){const h=(dist[i]-dist[i-1])/1000,dz=(elev[i]-elev[i-1])||0;const upLeg=modesD?modesD[i]!=='d':dz>=-0.5;const boot=upLeg&&TC.sus[i]>=33?1.6:1,cautious=!upLeg&&TC.sus[i]>=38?2:1;tcum.push(tcum[i-1]+(upLeg?boot*(h+Math.max(0,dz)/100)/4:cautious*(h/10+Math.max(0,-dz)/2500)))}
  hrs=tcum[tcum.length-1];
  const wasR=R&&R.coords===coords;R={TC,coords,name,pts,dist,elev,slope,asp,expo,sec,total,up,dn,maxS,ates,RR,keyLvl,v,head,hrs,band,lvlA,tcum,probAsp,allWet:!!allWet,traps:trapsOn.slice(),meta,modesD,L,expoPct,bdist};
  drawRoute(!quiet&&!wasR);drawRouteWps();if($('plan').classList.contains('open'))renderPlan();
  $('rOut').innerHTML=routeHTML(R,{why,head,v,DP,rf1,rf2,rf3,aspD,bins,bdist});
  $('rEmpty').style.display='none';$('rOut').classList.toggle('enter',!quiet);
  drawProfile();
  $('rSave').onclick=()=>{R.name=$('rName').value||R.name;fromLinks.has(R.coords)?saveLinked():saveRoute()};
  if(PB.open){$('hudName').textContent=R.name;PB.d=Math.min(PB.d,R.total);pbUpdate(false)}
  $('rPlay').onclick=()=>pbOpen();$('rGpx').onclick=exportGpx;$('rEdit').onclick=()=>startDraw(R.meta.ed||edFromCoords(R.coords,R.meta.modes));$('rPlan').onclick=openPlan;$('rShare').onclick=()=>shareRoute(R);
  $('rClear').onclick=()=>{pbClose();R=null;rwMk.forEach(m=>m.remove());rwMk=[];$('rOut').innerHTML='';$('rEmpty').style.display='';setRouteData(FC());setSrc('hl',FC());updatePlan()};
  document.querySelectorAll('.chkrow[data-i]').forEach(el=>el.onclick=()=>{const p=R.pts[+el.dataset.i];fly({center:p,zoom:15.2,pitch:S.is3d?60:0,duration:900});setSrc('hl',FC([POINT(p)]));if(!DESK())setSheet('min')});
  document.querySelectorAll('.sect[data-a]').forEach(el=>el.onclick=()=>{const a=+el.dataset.a,b=+el.dataset.b,ps=R.pts.slice(a,b+1);fit(ps,15.5);if(!DESK())setSheet('min')});
  if(!quiet){fit(coords,14.5)}
  updatePlan();
}
