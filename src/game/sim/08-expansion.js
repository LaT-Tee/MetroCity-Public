/* ================= open area, growing places, expansion ================= */
const inB=(x,y,m)=>{ const B=G.bounds; m=m||0; return x>=B[0]+m&&y>=B[1]+m&&x<B[2]-m&&y<B[3]-m; };
function popIn(){ const B=G.bounds; let s=0; for(let y=B[1];y<B[3];y++){ const o=y*W; for(let x=B[0];x<B[2];x++) s+=G.D[o+x]; } return s; }
const TIER_KIND=['village','town','newcity','core','shi'], TIER_POP=[0,2e4,6e4,1.6e5,2.2e5];
function tierOf(p){ const k=p.name.k; return k==='village'?0:k==='town'?1:(k==='newtown'||k==='newcity'||k==='born')?2:(k==='core'||k==='twincity')?3:k==='shi'?4:0; }
/* The cities of a metro region: the main city, each neighbouring city, and each place that has grown into a city of its
   own (市). A place far enough from every other city, big enough and served by the metro is made a city: a region grows
   more of them as it develops, as real ones do. */
function regionCities(m){ return [G.centers[0],...G.centers.filter(c=>c.type==='twin'&&c.cbd),...[...G.centers,...G.villages].filter(p=>p.name.k==='shi'&&!p.gone)].filter((c,i)=>i===0||inB(c.x,c.y,m==null?4:m)); }
const CITY_GAP=[55,45];      // a new city lies at least this far (cells) from the main city, and from any other city
function cityRoom(p){ if(!G.gv||G.gv<2) return false; const C=[G.centers[0],...G.centers.filter(c=>c.type==='twin'&&c.cbd),...[...G.centers,...G.villages].filter(q=>q.name.k==='shi'&&!q.gone&&q!==p)]; return C.every((c,i)=>dist(c.x,c.y,p.x,p.y)>=(i===0?CITY_GAP[0]:CITY_GAP[1])); }
function popAround(x,y,r){ let s=0; for(let yy=Math.max(0,Math.floor(y-r));yy<=Math.min(H-1,Math.ceil(y+r));yy++) for(let xx=Math.max(0,Math.floor(x-r));xx<=Math.min(W-1,Math.ceil(x+r));xx++) if((xx-x)**2+(yy-y)**2<=r*r) s+=G.D[yy*W+xx]; return s*900; }
function boostJobs(x,y,a,record){
  const sg=5, R3=16; for(let yy=Math.max(0,Math.floor(y-R3));yy<=Math.min(H-1,Math.ceil(y+R3));yy++) for(let xx=Math.max(0,Math.floor(x-R3));xx<=Math.min(W-1,Math.ceil(x+R3));xx++){ const i=yy*W+xx; if(G.water[i]) continue; growth.J0[i]+=a*Math.exp(-((xx-x)**2+(yy-y)**2)/(2*sg*sg)); }
  if(record!==false) growth.boosts.push([Math.round(x*10)/10,Math.round(y*10)/10,a]);
}
function servedNear(x,y,r){ return stations.some(st=>(st.x-x)**2+(st.y-y)**2<r*r&&lines.some(L=>L.stops.length>=2&&L.stops.includes(st.id))); }
function allPlaces(){ return [...G.centers,...G.plazas,...G.inds,...G.villages]; }
function freshSeed(x,y){
  const used=new Set(); [...allPlaces(),...(G.projects||[]).map(p=>({name:{s:p.s}}))].forEach(p=>{ if(p.name&&p.name.s!=null) ['zh','en','ja'].forEach(l=>used.add(rootName(p.name.s,l))); });
  const T=terrainAt(x,y,G.water,G.e);
  for(let k=0;k<600;k++){ const sd=hashInt(Math.floor(x*13)*7919+Math.floor(y*13)*104729+k*7717); if(k<450&&!rootFits(sd,T)) continue; if(!['zh','en','ja'].some(l=>used.has(rootName(sd,l)))) return sd; }
  return hashInt(Math.floor(x)+Math.floor(y)*977);
}
// settlements climb tiers as people arrive; brand-new districts appear where crowds form with no name yet
function evolvePlaces(){
  const ev=[];
  for(const p of [...G.villages,...G.centers.filter(c=>c.type==='sub'||c.type==='twin')]){
    if(!inB(p.x,p.y)||p.gone) continue;
    p.age=(p.age||0)+1; if(p.age<9) continue;                        // at most one step every nine months
    const ci=clamp(Math.round(p.y),0,H-1)*W+clamp(Math.round(p.x),0,W-1), t=tierOf(p), pop=popAround(p.x,p.y,9)*(1+0.5*(growth.F?growth.F[ci]:0)+0.35*Math.min(1,todAt(ci))+(ruralNear(p.x,p.y)?0.3:0)); let nt=t;      /* good 风水 and a station town (TOD) count as more: such a place is sought after and moves up sooner */
    if(t>=1&&!servedNear(p.x,p.y,16)&&!(t===1&&ruralNear(p.x,p.y))) continue;                       // villages grow into towns by themselves; beyond that needs the metro, or (one step) something that brings work to the countryside
    if(t<TIER_KIND.length-1&&pop>=TIER_POP[t+1]&&(t+1<4||(p.age>=18&&cityRoom(p)))) nt=t+1;      /* a city only where there is room for one, and not in a hurry */
    if(nt>t){ p.age=0; const from={...p.name}; p.name={s:p.name.s,k:TIER_KIND[nt]}; boostJobs(p.x,p.y,[0,0.12,0.3,0.6,0.8][nt]); ev.push({type:'up',from,to:p.name,x:p.x,y:p.y,tier:nt}); if(ev.length>=2) break; }
  }
  const BK=12, B=G.bounds; let best=null;
  for(let by=B[1];by<B[3]-BK;by+=BK) for(let bx=B[0];bx<B[2]-BK;bx+=BK){
    let sm=0,sx=0,sy=0; for(let y=by;y<by+BK;y++) for(let x=bx;x<bx+BK;x++){ const d=G.D[y*W+x]; sm+=d; sx+=d*x; sy+=d*y; }
    if(sm*900<5e4) continue; const cx=sx/sm, cy=sy/sm;
    if(allPlaces().some(p=>dist(p.x,p.y,cx,cy)<13)) continue;
    if(!servedNear(cx,cy,18)&&!(growth.roadAcc&&growth.roadAcc[Math.round(cy)*W+Math.round(cx)]>0.5)) continue;
    if(!best||sm>best.sm) best={sm,cx,cy};
  }
  if(best){ const p={x:best.cx,y:best.cy,name:{s:freshSeed(best.cx,best.cy),k:'born'},s:3,w:0,ang:0,born:true,age:0}; G.villages.push(p); boostJobs(p.x,p.y,0.3); ev.push({type:'new',to:p.name,x:p.x,y:p.y,tier:2}); }
  return ev;
}
function placeState(){ const nb=G.villages.filter(v=>!v.born).length; return {av:6,fac2:G.fac2||[], ds:D_Q, pt:Math.round(popIn()*900), m:months, ages:[G.villages,G.centers].map(l=>l.map(p=>p.age||0)), ra:G.roadsAdded||0, v:G.villages.slice(0,nb).map(v=>v.name.k), born:G.villages.filter(v=>v.born).map(v=>[Math.round(v.x*10)/10,Math.round(v.y*10)/10,v.name.s,v.name.k]), c:G.centers.map(c=>c.name.k), boosts:growth.boosts, pj:(G.projects||[]).map(p=>p.r||p.warn?[p.t,p.x,p.y,p.s,p.m0,p.done?1:0,p.r?1:0,p.warn||0]:[p.t,p.x,p.y,p.s,p.m0,p.done?1:0]), lp:G.lastProj||0, lr:G.lastRural||0}; }
function applyPlaceState(ps){
  if(!ps) return;
  G.fac2=(ps.fac2||[]).slice(); G.air=airMaskOf(airList());      /* before the streets are read back: none are kept on an airfield */
  (ps.v||[]).forEach((k,i)=>{ if(G.villages[i]) G.villages[i].name.k=k; });
  (ps.born||[]).forEach(([x,y,sd,k])=>G.villages.push({x,y,name:{s:sd,k},s:3,w:0,ang:0,born:true}));
  (ps.c||[]).forEach((k,i)=>{ if(G.centers[i]) G.centers[i].name.k=k; });
  (ps.boosts||[]).forEach(([x,y,a])=>boostJobs(x,y,a));
  if(Array.isArray(ps.ages)) [G.villages,G.centers].forEach((l,j)=>l.forEach((p,i)=>{ const v=(ps.ages[j]||[])[i]; if(v>0) p.age=v; }));      /* how long each place has been what it is */
  if(ps.rn3||ps.rn2||ps.rn){ try{ G.rn=ps.rn3?rnDecode3(ps.rn3,ps.m||0):ps.rn2?rnDecode2(ps.rn2):rnDecode(ps.rn); }catch(e){ G.rn=null; } } G.roadsAdded=ps.ra||0; G.airV=ps.av||1;
  if(ps.d2||ps.dq){ try{ const D=ps.d2?decodeD2(ps.d2):decodeD(ps.dq); if(D){ G.D.set(D); { const k=ps.pt>0?ps.pt/(popIn()*900):1; if(k!==1&&Math.abs(k-1)<0.02) for(let i=0;i<W*H;i++) G.D[i]*=k; }      /* the grid is written in steps, which loses a person here and there: the total is as it was */
    for(let i=0;i<W*H;i++) G.J[i]=growth.J0[i]+0.45*Math.max(0,G.D[i]-growth.D0[i]); G.popTotal=popIn()*900; G.dRestored=true; if(ps.fk) try{ G.folk=acUnpackFolk(ps.fk,D,ps.ds||512,W,H,G.bounds); }catch(e){ console.warn(e); } } }catch(e){} }      /* the people are written against the grid as it was read, so they are read before anything clears a cell of it */
  if(!G.rn) (ps.roads||[]).forEach(([c,flat])=>{ const p=[]; for(let k=0;k<flat.length;k+=2) p.push([flat[k],flat[k+1]]); G.extraRoads.push({c:c===2?'hwy':c?'art':'loc',p}); markRoad(p,c+1); });
  G.fac2=(ps.fac2||[]).slice(); G.fac2.forEach(f=>{ if(f.t==='air') airportClear(f,G.dRestored); });
  G.projects=(ps.pj||[]).filter(q=>PROJ[q[0]]).map(([t,x,y,s,m0,d,r,w])=>{ const p={t,x,y,s,m0,done:!!d}; if(r) p.r=1; if(w) p.warn=w; return p; }); G.lastProj=ps.lp||0; G.lastRural=ps.lr||0;
  { let n=0; const cap=ruralCap(); G.projects=G.projects.filter(p=>!p.r||++n<=cap); }      /* a city saved when the countryside was being developed far more thickly: the first of them stay */
}
// Jobs follow homes and stations a good half year behind. A save says how far they had come, of all the change there is to follow: one number for the whole city
function jobLag(){ if(!growth||!growth.J0||!G.J) return 1; const J=G.J, J0=growth.J0, D=G.D, D0=growth.D0; let a=0, b=0; for(let i=(G.seed%7);i<W*H;i+=7){ a+=J[i]-J0[i]; b+=0.45*Math.max(0,D[i]-D0[i])+(G.water[i]?0:1.2*todAt(i)); } return b>1?clamp(Math.round(a/b*1e4)/1e4,0,1.5):1; }      /* every seventh cell tells it well enough */
function jobBack(k){ if(k==null||k===1) return; const J=G.J, J0=growth.J0; for(let i=0;i<W*H;i++) J[i]=J0[i]+(J[i]-J0[i])*k; }
// the people a save (format 8) knows by the cell they live in and the cell they are bound for; within the cell, any spot will do, the same one each time
function folkBack(){ const f=G.folk; G.folk=null; if(!f||!f.h.length) return false; const R=mulberry32(G.seed*7919+17), at=c=>[c%W+(R()-0.5)*0.98,Math.floor(c/W)+(R()-0.5)*0.98];
  G.agents=f.h.map((h,i)=>{ const [hx,hy]=at(h), [wx,wy]=at(f.w[i]), k=f.k[i], a={hx,hy,wx,wy,kind:FOLK_K[k===5?4:k]||'commute'}; if(k===5) a.fun=1; tripProps(a,G.D,G.water); a.dens=Math.max(0,a.dens-(f.l[i]||0)/FOLK_L); a.t0=roadTime(a,1); return a; }); return true; }
function setStage(stage){ if(typeof bldBump==="function") bldBump();
  const prev=G.bounds.slice(); G.stage=stage; G.bounds=(G.stages||STAGES)[stage].slice();
  let added=0; const B=G.bounds; for(let y=B[1];y<B[3];y++) for(let x=B[0];x<B[2];x++) if(!(x>=prev[0]&&x<prev[2]&&y>=prev[1]&&y<prev[3])) added+=growth.D0[y*W+x];
  growth.pop0+=added*900; G.popTotal=popIn()*900;
  G.agents=buildAgents(G,B,G.gv>=2?stageAgents(B):STAGE_AGENTS[stage],mulberry32(G.seed*31+stage));
  if(G.rn) rnFill(G.rn,mulberry32(G.seed*59+stage));
}
function nearEdgeStations(){ const B=G.bounds; return stations.filter(s=>s.x-B[0]<20||B[2]-s.x<20||s.y-B[1]<16||B[3]-s.y<16).length; }
/* The map is opened further once the city has earned it and been run for a while: its level (by riders), or a network
   that has plainly reached the edge, and in either case some years since the game began or the map was last opened. */
const EXPAND_WAIT=36;      // months
function expandNeed(){ const st=G.stage||0; return {lv:2+st,wait:Math.max(0,EXPAND_WAIT-(months-(G.stageAt||0)))}; }
function canExpand(){ if(G.stage>=(G.stages||STAGES).length-1||!sim) return false; const nd=expandNeed(), lv=cityLevel(sim.riders); if(nd.wait>0) return false;
  return lv>=nd.lv||(lv>=nd.lv-1&&nearEdgeStations()>=3&&activeLineCount()>=4+2*(G.stage||0)); }
