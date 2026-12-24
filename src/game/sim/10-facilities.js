/* ================= new facilities as the city grows ================= */
function nearestPlace(x,y){ let best=null,bd=1e9; for(const p of [...G.centers,...G.villages]){ if(p.name.s==null) continue; const d=dist(p.x,p.y,x,y); if(d<bd){ bd=d; best=p; } } return best; }
function dirFrom(x,y){ const M=G.centers[0], a=Math.atan2(y-M.y,x-M.x); return a>-Math.PI/4&&a<=Math.PI/4?0:a>Math.PI/4&&a<=3*Math.PI/4?1:(a>3*Math.PI/4||a<=-3*Math.PI/4)?2:3; }
function siteRail(){
  let best=null, bs=-1; for(let k=0;k<G.rail.length;k+=2){ const [x,y]=G.rail[k]; if(!inB(x,y,10)||G.water[Math.round(y)*W+Math.round(x)]) continue;
    if(dist(x,y,G.fac.station.x,G.fac.station.y)<45||(G.fac2||[]).some(f=>f.t==='rail'&&dist(f.x,f.y,x,y)<45)) continue;
    const sc=popAround(x,y,12); if(sc>bs){ bs=sc; best={x,y}; } }
  if(!best||bs<4e4) return null; const p=nearestPlace(best.x,best.y); return {t:'rail',x:best.x,y:best.y,s:p.name.s,d:dirFrom(best.x,best.y)};
}
function siteCoach(){
  let best=null, bs=-1; for(const p of [...G.centers.slice(1),...G.villages]){ if(tierOf(p)<2||!inB(p.x,p.y,8)) continue; if(dist(p.x,p.y,G.fac.coach.x,G.fac.coach.y)<25||(G.fac2||[]).some(f=>f.t==='coach'&&dist(f.x,f.y,p.x,p.y)<25)) continue;
    const sc=popAround(p.x,p.y,10); if(sc>bs){ bs=sc; best=p; } }
  if(!best) return null; const x=best.x+2.5, y=best.y+2; if(G.water[Math.round(y)*W+Math.round(x)]) return null; return {t:'coach',x,y,s:best.name.s};
}
function siteAirport(){
  const M=G.centers[0], B=G.bounds, R=mulberry32(G.seed*7+(G.fac2||[]).length); let best=null, bs=-1e9;
  const airs=airList().filter(o=>o.x!=null&&(o===G.fac.airport||(G.fac2||[]).includes(o))), places=[...G.centers,...G.villages.filter(v=>tierOf(v)>=1)].filter(p=>inB(p.x,p.y,2)).map(p=>({x:p.x,y:p.y,w:popAround(p.x,p.y,7),far:airs.every(o=>dist(o.x,o.y,p.x,p.y)>45)})), allAir=airList().filter(o=>o.x!=null), hubs=G.centers.filter((c,i)=>(i===0||c.cbd||c.type==='core')&&inB(c.x,c.y,2));
  for(let tr=0;tr<1800;tr++){ const x=B[0]+16+R()*(B[2]-B[0]-32), y=B[1]+16+R()*(B[3]-B[1]-32), i=Math.round(y)*W+Math.round(x); if(G.water[i]||G.e[i]>0.35) continue;
    /* where a real one would go: beside a city (6-18 km from its centre, never on top of a town), well apart from every
       other airport (16 km or more), and for a city that already has one, on the far side of it (one east, one west) */
    let C=null, dc=1e9; for(const c of hubs){ const d=dist(c.x,c.y,x,y); if(d<dc){ dc=d; C=c; } } if(!C||dc<40||dc>120) continue;
    if(hubs.some(c=>dist(c.x,c.y,x,y)<40)||G.centers.some(c=>c.type==='sub'&&dist(c.x,c.y,x,y)<25)||allAir.some(f=>dist(f.x,f.y,x,y)<110)) continue;
    const a=R()*Math.PI; let ok=true; for(let u=-9;u<=9&&ok;u+=1.5) for(let v=-4;v<=4&&ok;v+=2){ const px=x+Math.cos(a)*u-Math.sin(a)*v, py=y+Math.sin(a)*u+Math.cos(a)*v, j=Math.round(py)*W+Math.round(px); if(!inB(px,py,2)||G.water[j]||G.e[j]>0.45) ok=false; }
    if(!ok) continue; let serve=0; for(const p of places){ const d=dist(p.x,p.y,x,y); if(d>18&&d<55&&p.far) serve+=p.w; }      /* people who now have a long way to an airport */
    let opp=0; const cx=x-C.x, cy=y-C.y, cl=Math.hypot(cx,cy)||1; for(const f of allAir){ const fx=f.x-C.x, fy=f.y-C.y, fl=Math.hypot(fx,fy)||1; if(fl<170) opp=Math.max(opp,(cx*fx+cy*fy)/(cl*fl)); }      /* 1: same side as an airport the city has, -1: opposite */
    const dr=airDry(x,y,a,waterSD), sc=-popAround(x,y,8)/1e4+serve/4e5-Math.abs(dc-70)/30-1.6*opp+R()*0.4-((dr&1)&&(dr&6)?0:1e5); if(sc>bs){ bs=sc; best={x,y,a,dr}; } }
  if(!best) return null; const p=nearestPlace(best.x,best.y);
  let term={x:best.x-Math.sin(best.a)*5.5,y:best.y+Math.cos(best.a)*5.5}; if(G.water[Math.round(term.y)*W+Math.round(term.x)]||(!(best.dr&2)&&(best.dr&4))) term={x:best.x+Math.sin(best.a)*5.5,y:best.y-Math.cos(best.a)*5.5};
  return {t:'air',x:best.x,y:best.y,a:best.a,term,s:p.name.s};
}
// an airfield takes its land: nobody lives on it and nothing is built there, however the city grows afterwards
// every airport the map has or will have once it is expanded: the main one, those opened, and the neighbouring cities' still to open
function airPlanned(){ const L=[G.fac.airport,...(G.fac2||[]).filter(o=>o.t==='air')]; for(const f of (G.twinFac||[])) if(f.t==='air'&&!L.some(o=>o.x===f.x&&o.y===f.y)) L.push(f); return L.length; }
function airList(){ return [G.fac.airport,...(G.fac2||[]).filter(o=>o.t==='air'),...(G.twinFac||[]).filter(o=>o.t==='air')]; }      // a neighbouring city's airfield is kept clear before it opens too
/* Clearing an airfield: nothing lives on it, and the land round it thins out (people and the pull for new homes fade
   towards the fence). On loading a saved city the thinning is not done again: the saved population map already has
   it, and doing it on every load cut the ring round each airport a little more each time. */
const airCleared=new WeakMap();
function airportClear(f,restored){ if(!growth||!growth.S) return; G.air=airMaskOf(airList()); const R=14, once=airCleared.get(f)!==G; airCleared.set(f,G); for(let y=Math.max(0,Math.floor(f.y-R));y<=Math.min(H-1,Math.ceil(f.y+R));y++) for(let x=Math.max(0,Math.floor(f.x-R));x<=Math.min(W-1,Math.ceil(f.x+R));x++){ const ad=dist(x,y,f.x,f.y); if(ad>=R) continue; const i=y*W+x; if(once) growth.S[i]*=smooth(ad,10,14); if(!restored) G.D[i]*=smooth(ad,9,14); if(G.air[i]){ G.D[i]=0; growth.S[i]=0; } if(growth.D0) growth.D0[i]=Math.min(growth.D0[i],G.D[i]); } }
/* Ground that is kept. A railway station (platforms, hall and forecourt) and each development's plot belong to them
   alone: no street is laid across one (a street already there is taken up), nothing else is built on it. The same
   site is used by everything that draws or tests the place, so they always agree. */
function railSite(st){ const C=G._sites||(G._sites=new Map()), key=st.x+','+st.y; if(C.has(key)) return C.get(key); const rl=G.rail, M=G.centers[0], PL=1.5;
  let bi=0, bd=1e9; rl.forEach((p,i)=>{ const d=dist(p[0],p[1],st.x,st.y); if(d<bd){ bd=d; bi=i; } });
  const angAt=i=>{ const p0=rl[Math.max(0,i-2)], p1=rl[Math.min(rl.length-1,i+2)]; return Math.atan2(p1[1]-p0[1],p1[0]-p0[0]); };
  const dryAt=(i,sd)=>{ const c=rl[i], a=angAt(i), ca=Math.cos(a), sa=Math.sin(a); for(let lx=-PL/2;lx<=PL/2+1e-6;lx+=0.25) for(const lz of [-0.075,0.075,sd*0.14,sd*0.21]) if(waterSD(c[0]+ca*lx-sa*lz,c[1]+sa*lx+ca*lz)<0.04) return false; return true; };
  let sd=1; { const a=angAt(bi), c=rl[bi]; if((M.x-c[0])*-Math.sin(a)+(M.y-c[1])*Math.cos(a)<0) sd=-1; }       // the hall faces the city centre
  { let got=false; for(let k=0;k<=16&&!got;k++) for(const i of (k?[bi+k,bi-k]:[bi])){ if(i<2||i>rl.length-3) continue; for(const s2 of [sd,-sd]) if(dryAt(i,s2)){ bi=i; sd=s2; got=true; break; } if(got) break; } }
  const o={i:bi,x:rl[bi][0],y:rl[bi][1],a:angAt(bi),sd}; C.set(key,o); return o; }
// the coach station's yard: beside the street nearest to it, on whichever side (and how far along) the whole yard is on dry land
function coachSite(co){ const C=G._sites||(G._sites=new Map()), key='c'+co.x+','+co.y; if(C.has(key)) return C.get(key); const R=G.rn, h=R?rnNearEdge(R,co.x,co.y,2.5):null; let a=0, x=co.x, z=co.y;
  const dryC=(x,z,a)=>{ const ca=Math.cos(a), sa=Math.sin(a); for(const lx of [-0.3,0,0.3]) for(const lz of [-0.19,0,0.19]) if(waterSD(x+ca*lx-sa*lz,z+sa*lx+ca*lz)<0.04) return false; return true; }, onRd=(x,z,m)=>{ const q=rnNearEdge(R,x,z,0.4); return !!q&&q.d<ROAD_W[R.ec[q.e]]/2+m; };
  if(h){ const e=h.e; a=Math.atan2(R.y[R.eb[e]]-R.y[R.ea[e]],R.x[R.eb[e]]-R.x[R.ea[e]]); const nx=-Math.sin(a), ny=Math.cos(a), s0=((co.x-h.px)*nx+(co.y-h.py)*ny)>=0?1:-1, off=ROAD_W[R.ec[e]]/2+0.2;
    let got=false; for(const t of [0,0.4,-0.4,0.8,-0.8,1.3,-1.3]){ for(const s2 of [s0,-s0]){ const px=h.px+Math.cos(a)*t+nx*s2*off, pz=h.py+Math.sin(a)*t+ny*s2*off; if(dryC(px,pz,a)&&!onRd(px,pz,0.17)){ x=px; z=pz; got=true; break; } } if(got) break; }
    if(!got){ x=h.px+nx*s0*off; z=h.py+ny*s0*off; } }
  if(!dryC(x,z,a)){ const d=dryNear(x,z,0.45,8); if(d){ x=d[0]; z=d[1]; } }
  const o={x,y:z,a}; if(R) C.set(key,o); return o; }
function projSite(p){ if(p.px!=null) return p; let px=p.x, pz=p.y; const okAt=(x,z)=>{ for(const [ox,oz] of [[0,0],[0.3,0.3],[-0.3,0.3],[0.3,-0.3],[-0.3,-0.3]]){ if(waterSD(x+ox,z+oz)<0.08) return false; if(G.rn){ const h=rnNearEdge(G.rn,x+ox,z+oz,0.2); if(h&&h.d<ROAD_W[G.rn.ec[h.e]]/2+0.02) return false; } } for(let i=0;i<G.rail.length;i+=2) if(dist(G.rail[i][0],G.rail[i][1],x,z)<0.6) return false; return !(G.air&&G.air[clamp(Math.round(z),0,H-1)*W+clamp(Math.round(x),0,W-1)]); };
  let got=okAt(px,pz); for(let r=0.2;r<=1.6&&!got;r+=0.2) for(let k=0;k<10;k++){ const an=k*0.6283+r, x=p.x+Math.cos(an)*r, z=p.y+Math.sin(an)*r; if(okAt(x,z)){ px=x; pz=z; got=true; break; } } if(!got){ const d=dryNear(px,pz,0.5,6); if(d){ px=d[0]; pz=d[1]; } }
  p.px=Math.round(px*100)/100; p.pz=Math.round(pz*100)/100; return p; }
/* A railway station's forecourt, like an airport's on a smaller scale: a set-down deck along the hall's front at its
   first floor (departures), reached by a ramp at each end; the pick-up road and taxi rank at ground level just outside
   it (arrivals), the pavement running under the deck to the lower doors; and one road out to the city. In the
   station's own frame: lx along the tracks, lz out from them on the hall's side. */
const RAIL_DY=0.034;
function railRoads(st){ const q=railSite(st), ca=Math.cos(q.a), sa=Math.sin(q.a), at=(lx,lz)=>[q.x+ca*lx-sa*q.sd*lz,q.y+sa*lx+ca*q.sd*lz];
  return {dep:[[-0.82,0.27],[-0.44,0.27],[0.44,0.27],[0.82,0.27]],depZ:[0,RAIL_DY,RAIL_DY,0],arr:[[-0.82,0.385],[0,0.385],[0.82,0.385]],links:[[[-0.82,0.27],[-0.82,0.385]],[[0.82,0.27],[0.82,0.385]],[[0,0.385],[0,0.5]],...[-1,1].filter(e=>[0.86,0.94,1.02].every(t=>{ const w=at(e*t,0.385); return waterSD(w[0],w[1])>=0.12; })).map(e=>[[e*0.82,0.385],[e*1.02,0.385]])],at,q}; }      /* each end's stub only over dry ground */
// is this stretch of street one of a station's own (its forecourt, or the road out of it)?
function railOwnSeg(ax,ay,bx,by){ const mx=(ax+bx)/2, my=(ay+by)/2;
  for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ if(!st) continue; const r=railRoads(st), segs=[]; for(let k=1;k<r.dep.length;k++) segs.push([r.dep[k-1],r.dep[k]]); for(let k=1;k<r.arr.length;k++) segs.push([r.arr[k-1],r.arr[k]]); segs.push(...r.links);
    const g=r.at(0,0.5); if(Math.hypot(ax-g[0],ay-g[1])<0.03||Math.hypot(bx-g[0],by-g[1])<0.03) return true;
    for(const [a,b] of segs){ const A=r.at(...a), B=r.at(...b), dx=B[0]-A[0], dy=B[1]-A[1], t=clamp(((mx-A[0])*dx+(my-A[1])*dy)/(dx*dx+dy*dy||1),0,1); if(Math.hypot(mx-A[0]-dx*t,my-A[1]-dy*t)<0.05) return true; } } return false; }
let rnKeepOK=false;
function facAccess(){ const R=G.rn; if(!R) return 0; let n=0;
  for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ if(!st) continue; const r=railRoads(st), q=r.q, nx=-Math.sin(q.a)*q.sd, ny=Math.cos(q.a)*q.sd, d0=r.at(...r.dep[1]), have=rnNearNode(R,d0[0],d0[1],0.03);
    rnKeepOK=true; try{
      if(!(have>=0&&R.adj[have].length)){      // laid node by node: the usual snapping would merge the deck with the road beneath it (but what is left of the same road from before is used again: laid over it, each relaying left one more copy on top)
        const own=new Map(), node=p=>{ const k=p[0].toFixed(3)+','+p[1].toFixed(3); let i=own.get(k); if(i==null){ const w=r.at(...p); i=rnAtNode(R,w[0],w[1]); if(i<0) i=rnAddNode(R,w[0],w[1]); own.set(k,i); } return i; },
          lay=pts=>{ for(let k=1;k<pts.length;k++) rnAddEdge(R,node(pts[k-1]),node(pts[k]),2); };
        lay(r.dep); lay(r.arr); for(const l of r.links) lay(l); n++; }
      // and joined to the city: to the nearest street out from the front, if it is not already
      const g=r.at(0,0.5), c0=rnNearNode(R,g[0],g[1],0.03); if(c0<0) continue;
      const seen=new Set([c0]), todo=[c0]; while(todo.length&&seen.size<120){ const j=todo.pop(); for(const e of R.adj[j]){ const o=R.ea[e]===j?R.eb[e]:R.ea[e]; if(!seen.has(o)){ seen.add(o); todo.push(o); } } } if(seen.size>=120) continue;
      let best=-1, bd=1e9; for(let gy=Math.floor((g[1]-3)/RN_G);gy<=Math.floor((g[1]+3)/RN_G);gy++) for(let gx=Math.floor((g[0]-3)/RN_G);gx<=Math.floor((g[0]+3)/RN_G);gx++){ const a=R.ng.get(rnKey(gx,gy)); if(!a) continue;
        for(const j of a){ if(seen.has(j)||!R.adj[j].length) continue; const vx=R.x[j]-g[0], vy=R.y[j]-g[1], d=Math.hypot(vx,vy); if(d>3||d<0.08||(vx*nx+vy*ny)<0.3*d) continue;      // out from the front
          let ok=true; const m=Math.max(2,Math.ceil(d/0.1)); for(let k=1;k<m&&ok;k++){ const px=lerp(g[0],R.x[j],k/m), py=lerp(g[1],R.y[j],k/m); if(waterSD(px,py)<0.1||(d*k/m>0.1&&keepAt(px,py,0.01))) ok=false; } if(ok&&d<bd){ bd=d; best=j; } } }
      if(best>=0){ rnLink(R,c0,R.x[best],R.y[best],2,0.05); n++; }
      // and the pick-up road leaves at each end too, along the tracks to the nearest street that way: a station is reached from
      // three sides, not by one road out of the middle
      for(const e of [-1,1]){ const pe=r.at(e*0.82,0.385), je=rnNearNode(R,pe[0],pe[1],0.03); if(je<0) continue; const p0=r.at(e*1.02,0.385); if([0.86,0.94,1.02].some(t=>{ const w=r.at(e*t,0.385); return waterSD(w[0],w[1])<0.12; })) continue; let j0=rnNearNode(R,p0[0],p0[1],0.03);      /* not out over the water */
        if(j0<0){ j0=rnAddNode(R,p0[0],p0[1]); rnAddEdge(R,je,j0,2); }      // the road's own stub out past the station's ground, where it meets the city
        if(R.adj[j0].some(f=>!railOwnSeg(R.x[R.ea[f]],R.y[R.ea[f]],R.x[R.eb[f]],R.y[R.eb[f]]))) continue;      // already joined
        const ux=Math.cos(q.a)*e, uy=Math.sin(q.a)*e; let bj=-1, bd2=1e9;
        for(let gy=Math.floor((p0[1]-3)/RN_G);gy<=Math.floor((p0[1]+3)/RN_G);gy++) for(let gx=Math.floor((p0[0]-3)/RN_G);gx<=Math.floor((p0[0]+3)/RN_G);gx++){ const aa=R.ng.get(rnKey(gx,gy)); if(!aa) continue;
          for(const j of aa){ if(!R.adj[j].length||j===j0) continue; const vx=R.x[j]-p0[0], vy=R.y[j]-p0[1], d=Math.hypot(vx,vy); if(d>3||d<0.1) continue; if(vx*ux+vy*uy<0.45*d||(vx*nx+vy*ny)<-0.15*d) continue;      // onward along the tracks, not back across them
            if(R.adj[j].every(f=>railOwnSeg(R.x[R.ea[f]],R.y[R.ea[f]],R.x[R.eb[f]],R.y[R.eb[f]]))) continue;
            let ok=true; const m=Math.max(2,Math.ceil(d/0.1)); for(let k=1;k<m&&ok;k++){ const px=lerp(p0[0],R.x[j],k/m), py=lerp(p0[1],R.y[j],k/m); if(waterSD(px,py)<0.1||keepAt(px,py,0.01)||railDist(px,py,1)<0.12) ok=false; } if(ok&&d<bd2){ bd2=d; bj=j; } } }
        if(bj>=0){ rnLink(R,j0,R.x[bj],R.y[bj],2,0.05); n++; } }
      // streets that were cut back to make room for the forecourt end at its edge: each is carried on to the pick-up road
      const ca=Math.cos(q.a), sa=Math.sin(q.a); for(let j=0;j<R.x.length;j++){ if(R.adj[j].length!==1) continue; const dx=R.x[j]-q.x, dy=R.y[j]-q.y, lx=dx*ca+dy*sa, lz=(-dx*sa+dy*ca)*q.sd; if(Math.abs(lx)>1.4||lz<0.3||lz>1.25) continue;
        const ownV=[...r.dep,...r.arr,...r.links.flat()].map(v=>r.at(...v)); if(ownV.some(v=>Math.hypot(v[0]-R.x[j],v[1]-R.y[j])<0.006)) continue;      /* the forecourt's own corners */
        const t=Math.hypot(g[0]-R.x[j],g[1]-R.y[j])<0.3?g:r.at(clamp(lx,-0.82,0.82),0.385); if(Math.hypot(t[0]-R.x[j],t[1]-R.y[j])>1.0) continue; rnLink(R,j,t[0],t[1],2,0.06); n++; } }
    finally{ rnKeepOK=false; } }
  // and no stub of street is left poking at a station's forecourt (a short dead end that leads nowhere)
  { const Rr=G.rn, dead=new Uint8Array(Rr.ea.length); let k=0;
    for(let e=0;e<Rr.ea.length;e++){ const a=Rr.ea[e], b=Rr.eb[e], l=Math.hypot(Rr.x[b]-Rr.x[a],Rr.y[b]-Rr.y[a]); if(Rr.ec[e]<2&&keepHitSeg(Rr.x[a],Rr.y[a],Rr.x[b],Rr.y[b])&&!railOwnSeg(Rr.x[a],Rr.y[a],Rr.x[b],Rr.y[b])){ dead[e]=1; k++; continue; }      /* a lane left running into the station's ground */
      if(l>0.25||(Rr.adj[a].length!==1&&Rr.adj[b].length!==1)) continue; const mx=(Rr.x[a]+Rr.x[b])/2, my=(Rr.y[a]+Rr.y[b])/2;
      if(railOwnSeg(Rr.x[a],Rr.y[a],Rr.x[b],Rr.y[b])&&Rr.ec[e]>=2) continue; if(keepRects().some(q=>q.rail&&Math.abs((mx-q.x)*q.hx+(my-q.y)*q.hy)<q.hl+0.3&&Math.abs(-(mx-q.x)*q.hy+(my-q.y)*q.hx)<q.hw+0.5)){ dead[e]=1; k++; } }
    if(k){ rnRebuild(Rr,dead); n++; } }
  if(n){ G.rn.ver++; if(typeof bldBump==='function') bldBump(); } return n; }      /* new streets: the buildings are worked out again round them, so none stands on one */
/* Every airport, railway station and coach station that is open is reached by road from the town. One whose own roads
   end in a small patch of street joined to nothing is given a street out: straight from its gate to the nearest
   street of the town that can be reached without crossing water, an airfield or ground kept for something else
   (a street crossed on the way is joined, as any crossing is). */
function facReach(){ const R=G.rn; if(!R) return 0; const N=R.x.length, comp=new Int32Array(N).fill(-1), size=[];
  for(let s=0;s<N;s++){ if(comp[s]>=0||!R.adj[s].length) continue; const id=size.length; let n=0; const todo=[s]; comp[s]=id; while(todo.length){ const j=todo.pop(); n++; for(const e of R.adj[j]){ const o=R.ea[e]===j?R.eb[e]:R.ea[e]; if(comp[o]<0){ comp[o]=id; todo.push(o); } } } size.push(n); }
  const big=j=>comp[j]>=0&&size[comp[j]]>=300, clear=(ax,ay,bx,by)=>{ const L=Math.hypot(bx-ax,by-ay), n=Math.max(2,Math.ceil(L/0.15)); for(let k=1;k<n;k++){ const x=ax+(bx-ax)*k/n, y=ay+(by-ay)*k/n, i=clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1); const far=Math.hypot(x-ax,y-ay)>0.7; if(waterSD(x,y)<0.08||(G.air&&(G.air[i]&1)&&far)||(far&&keepAt(x,y,0.01))) return false; } return true; };      /* leaving its own ground is allowed */
  let added=0;
  for(const f of [{t:'air',...G.fac.airport},{t:'rail',...G.fac.station},{t:'coach',...G.fac.coach},...(G.fac2||[])]){ if(!f||f.x==null) continue;
    // the facility's own end of the road: of the street ends at its gate (a road from the town may end there without being joined to it), one that is not joined to the town
    const g=f.t==='air'?airGate(f):f.t==='rail'?(q=>({x:q[0],y:q[1]}))(railRoads(f).at(0,0.5)):coachSite(f); let c=-1;
    for(let j=0;j<N;j++) if(R.adj[j].length&&Math.abs(R.x[j]-g.x)<0.12&&Math.abs(R.y[j]-g.y)<0.12&&!big(j)){ c=j; break; }
    if(c<0&&f.t==='coach'){ const h=rnNearEdge(R,g.x,g.y,0.8); if(h&&!big(R.ea[h.e])) c=R.ea[h.e]; }
    if(c<0) continue;
    { let m=-1; for(let j=0;j<N;j++) if(big(j)&&Math.hypot(R.x[j]-R.x[c],R.y[j]-R.y[c])<0.06){ m=j; break; }      /* a town street already ends right there (the road built out to it): the two ends are made one */
      if(m>=0){ for(const e of R.adj[c]){ if(R.ea[e]===c) R.ea[e]=m; else R.eb[e]=m; R.adj[m].push(e); } R.adj[c]=[]; added++; continue; } }
    const cand=[]; for(let j=0;j<N;j++){ if(!big(j)) continue; const d=Math.hypot(R.x[j]-R.x[c],R.y[j]-R.y[c]); if(d<30&&d>0.05) cand.push([d,j]); } cand.sort((a,b)=>a[0]-b[0]);
    for(const [,j] of cand.slice(0,60)) if(clear(R.x[c],R.y[c],R.x[j],R.y[j])){ rnLink(R,c,R.x[j],R.y[j],2,0.05); added++; break; } }
  if(added){ R.ver++; if(typeof bldBump==='function') bldBump(); } return added; }
// the streets that were already in a station's forecourt before it was laid out (a city saved earlier, or a station
// opened in a built-up district) are taken up first
function railRoadsRelay(){ const R=G.rn; if(!R) return; const dead=new Uint8Array(R.ea.length); let k=0;
  for(let e=0;e<R.ea.length;e++){ const a=R.ea[e], b=R.eb[e]; if(railOwnSeg(R.x[a],R.y[a],R.x[b],R.y[b])) continue; const mx=(R.x[a]+R.x[b])/2, my=(R.y[a]+R.y[b])/2; if(keepAt(mx,my,0)&&keepRects().some(q=>q.rail&&Math.abs((mx-q.x)*q.hx+(my-q.y)*q.hy)<q.hl&&Math.abs(-(mx-q.x)*q.hy+(my-q.y)*q.hx)<q.hw)){ dead[e]=1; k++; } }
  if(k) rnRebuild(R,dead); }
/* The airport's own roads, as part of the street web. Departures is a road in the air: a deck against the front of the
   terminal at the first floor (its kerb is the terminal's upper doors), reached by a ramp at each end. Arrivals runs at
   ground level just outside it; the ground under the deck is the arrivals kerb and pavement, up to the lower doors.
   Both join a loop round the car parks, and the loop is joined to the city's streets. Streets can have height:
   G.rdDeck lists the raised stretches (world x,y,height at each end), and the 3D view builds them as bridges. */
const AIR_DY=0.046;
function airRoads(ap){ const f=airFrame(ap), at=(lx,lz)=>[ap.x+f.ca*lx-f.sa*f.ts*(f.tz+lz),ap.y+f.sa*lx+f.ca*f.ts*(f.tz+lz)];
  return {dep:[[-7.9,0.56],[-6.4,0.56],[0.35,0.56],[6.4,0.56],[7.9,0.56]],depZ:[0,AIR_DY,AIR_DY,AIR_DY,0],ramp:[[0.35,2.45],[0.35,1.85],[0.35,0.56]],rampZ:[0,AIR_DY,AIR_DY],arr:[[-7.6,0.76],[7.6,0.76]],links:[[[-7.9,0.56],[-7.9,1.5]],[[7.9,0.56],[7.9,1.5]],[[-7.6,0.76],[-7.6,1.5]],[[7.6,0.76],[7.6,1.5]],[[-7.9,1.5],[7.9,1.5]],[[0,1.5],[0,2.6]],[[0.35,2.45],[0,2.6]]],at}; }
function airDecks(){ const out=[]; for(const ap of [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')]){ if(!ap||ap.x==null) continue; const r=airRoads(ap); for(const [P,Z] of [[r.dep,r.depZ],[r.ramp,r.rampZ]]) for(let k=1;k<P.length;k++){ const a=r.at(...P[k-1]), b=r.at(...P[k]); out.push([a[0],a[1],Z[k-1],b[0],b[1],Z[k]]); } }
  for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ if(!st) continue; const r=railRoads(st); for(let k=1;k<r.dep.length;k++){ const a=r.at(...r.dep[k-1]), b=r.at(...r.dep[k]); out.push([a[0],a[1],r.depZ[k-1],b[0],b[1],r.depZ[k]]); } } return out; }
let rnAirOK=false;
// a city saved with the earlier forecourt (departures deck well out from the terminal): its airport roads are taken up
// and laid again to the present plan
function airRoadsRelay(){ const R=G.rn; if(!R) return; const dead=new Uint8Array(R.ea.length); let k=0;
  for(const ap of [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')]){ if(!ap||ap.x==null) continue; const f=airFrame(ap), loc=i=>{ const dx=R.x[i]-ap.x, dy=R.y[i]-ap.y; return [f.ca*dx+f.sa*dy,f.ts*(-f.sa*dx+f.ca*dy)-f.tz]; };
    for(let e=0;e<R.ea.length;e++){ const a=loc(R.ea[e]), b=loc(R.eb[e]); if([a,b].every(q=>Math.abs(q[0])<8.6&&q[1]>0.25&&(q[1]<1.8||(Math.abs(q[0])<1.3&&q[1]<2.75)))){ dead[e]=1; k++; } } }
  if(k) rnRebuild(R,dead); }
function airAccess(){ const R=G.rn; if(!R) return 0; let n=0; rnAirOK=true;
  try{ for(const ap of [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')]){ if(!ap||ap.x==null) continue; const r=airRoads(ap), d0=r.at(...r.dep[1]), h=rnNearNode(R,d0[0],d0[1],0.03); if(h>=0&&R.adj[h].length) continue;      // already there
      // laid node by node: the street web's usual snapping would merge the two levels, which lie close together in plan
      const own=new Map(), node=q=>{ const k=q[0].toFixed(2)+','+q[1].toFixed(2); let i=own.get(k); if(i==null){ const w=r.at(...q); i=rnAddNode(R,w[0],w[1]); own.set(k,i); } return i; },
        lay=(pts,c)=>{ for(let k=1;k<pts.length;k++){ const a=pts[k-1], b=pts[k], m=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.5)); let pv=node(a); for(let q=1;q<=m;q++){ const nx=node([lerp(a[0],b[0],q/m),lerp(a[1],b[1],q/m)]); rnAddEdge(R,pv,nx,c); pv=nx; } } };
      lay(r.dep,3); lay(r.ramp,3); lay(r.arr,2); for(const l of r.links.slice(0,4)) lay(l,2);
      lay([[-7.9,1.5],[-7.6,1.5],[0,1.5],[7.6,1.5],[7.9,1.5]],3); lay([[0,1.5],[0,2.6]],3); lay([[0.35,2.45],[0,2.6]],3); n++; } }
  finally{ rnAirOK=false; }
  // and the loop is joined to the city: to the nearest street that is not the airport's own, out from the front (checked
  // every time, since streets round about are tidied and rebuilt over the years)
  for(const ap of [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')]){ if(!ap||ap.x==null) continue; const r=airRoads(ap), q=r.at(0,2.6), c0=rnNearNode(R,q[0],q[1],0.05); if(c0<0) continue;
    const seen=new Set([c0]), todo=[c0]; while(todo.length&&seen.size<200){ const j=todo.pop(); for(const e of R.adj[j]){ const o=R.ea[e]===j?R.eb[e]:R.ea[e]; if(!seen.has(o)){ seen.add(o); todo.push(o); } } } if(seen.size>=200) continue;
    const f=airFrame(ap), fx=-f.sa*f.ts, fy=f.ca*f.ts; let best=-1, bd=1e9;
    for(let gy=Math.floor((q[1]-4)/RN_G);gy<=Math.floor((q[1]+4)/RN_G);gy++) for(let gx=Math.floor((q[0]-4)/RN_G);gx<=Math.floor((q[0]+4)/RN_G);gx++){ const a=R.ng.get(rnKey(gx,gy)); if(!a) continue;
      for(const j of a){ if(seen.has(j)||!R.adj[j].length) continue; const vx=R.x[j]-q[0], vy=R.y[j]-q[1], d=Math.hypot(vx,vy); if(d>4||d<0.1||(vx*fx+vy*fy)<0.2*d) continue;
        let ok=true; const m=Math.max(2,Math.ceil(d/0.2)); for(let k=1;k<m&&ok;k++){ const px=lerp(q[0],R.x[j],k/m), py=lerp(q[1],R.y[j],k/m); if(waterSD(px,py)<0.1||keepAt(px,py,0.01)) ok=false; } if(ok&&d<bd){ bd=d; best=j; } } }
    if(best>=0){ rnAirOK=true; try{ rnLink(R,c0,R.x[best],R.y[best],3,0.05); } finally{ rnAirOK=false; } n++; } }
  if(n){ R.ver++; if(typeof bldBump==='function') bldBump(); } return n; }
function keepRects(){ const key=(G.fac2||[]).length+'|'+(G.projects||[]).length+'|'+G.rail.length+'|'+(G.rn?1:0); if(G._keepK===key) return G._keep; const out=[];
  for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ const q=railSite(st), ca=Math.cos(q.a), sa=Math.sin(q.a); out.push({x:q.x-sa*q.sd*0.15,y:q.y+ca*q.sd*0.15,hx:ca,hy:sa,hl:0.92,hw:0.37,rail:1}); }      /* the tracks, the hall and its forecourt */
  if(G.rn) for(const co of [G.fac.coach,...(G.fac2||[]).filter(f=>f.t==='coach')]){ const q=coachSite(co); out.push({x:q.x,y:q.y,hx:Math.cos(q.a),hy:Math.sin(q.a),hl:0.3,hw:0.18}); }
  for(const p of (G.projects||[])){ projSite(p); out.push({x:p.px,y:p.pz,hx:1,hy:0,hl:0.4,hw:0.4}); }
  G._keepK=key; return G._keep=out; }
function keepAt(x,y,m){ for(const q of keepRects()){ const dx=x-q.x, dy=y-q.y; if(Math.abs(dx*q.hx+dy*q.hy)<q.hl+(m||0)&&Math.abs(-dx*q.hy+dy*q.hx)<q.hw+(m||0)) return true; } return false; }
function keepHitSeg(ax,ay,bx,by){ const K=keepRects(); if(!K.length) return false; const l=Math.hypot(bx-ax,by-ay), n=Math.max(1,Math.ceil(l/0.06)); for(const q of K){ if(Math.min(ax,bx)>q.x+1.2||Math.max(ax,bx)<q.x-1.2||Math.min(ay,by)>q.y+1.2||Math.max(ay,by)<q.y-1.2) continue; for(let k=0;k<=n;k++){ const x=ax+(bx-ax)*k/n, y=ay+(by-ay)*k/n, dx=x-q.x, dy=y-q.y; if(Math.abs(dx*q.hx+dy*q.hy)<q.hl&&Math.abs(-dx*q.hy+dy*q.hx)<q.hw) return true; } } return false; }
function facName(f){ return {k:f.t==='rail'?(f.v?'rail2b':'rail2'):f.t==='coach'?'coach2':'air2',s:f.s,d:f.d}; }
function facPoint(f){ return f.t==='air'?f.term:f; }
function checkFacilities(lv){
  G.fac2=G.fac2||[]; const has=t=>G.fac2.filter(f=>f.t===t&&!f.tw).length, made=[];      // a neighbouring city's own station and airport don't count against the city's
  const pg=G.popTotal/Math.max(1,growth.pop0), airN=(lv>=4||pg>=1.3?1:0)+(lv>=6&&G.stage>=(G.stages||STAGES).length-1?1:0);      // a growing region gets more airports: up to two of its own (it was three, which with the neighbouring cities' made too many)
  const want=[['rail',lv>=3&&has('rail')<1||lv>=5&&has('rail')<2],['coach',lv>=3&&has('coach')<1||lv>=5&&has('coach')<2],['air',has('air')<airN&&airPlanned()<AIR_MAX]];      // never past three on the whole map, the neighbouring cities' still to open counted in
  for(const [t,ok] of want){ if(!ok||made.length) continue; const f=t==='rail'?siteRail():t==='coach'?siteCoach():siteAirport(); if(!f) continue;
    if(t==='rail'&&G.fac2.some(o=>o.t==='rail'&&o.d===f.d)) f.v=1;
    G.fac2.push(f); if(t==='air'){ airportClear(f); rnPruneAir(); } else { rnPruneAir(); if(t==='rail') railRoadsRelay(); facAccess(); } const pt=facPoint(f); boostJobs(pt.x,pt.y,t==='air'?0.7:t==='rail'?0.35:0.2);
    if(t==='air'){ let c0=G.centers[0], cd=1e9; for(const c of G.centers){ if(!(c===G.centers[0]||c.cbd||c.type==='core'||c.name.k==='shi')||!inB(c.x,c.y,2)) continue; const d=dist(c.x,c.y,pt.x,pt.y); if(d<cd){ cd=d; c0=c; } } routeRoad(airGate(f),c0,'hwy'); } else { const p=nearestPlace(pt.x,pt.y); if(p&&dist(p.x,p.y,pt.x,pt.y)>6) routeRoad(pt,p,'art'); }
    made.push(f); }
  return made;
}
// gv 3: a neighbouring city has its own railway station (on the main line, which already runs through it) and often
// an airport. Each is opened, like a new facility, once the map takes it in. Returns what was opened.
function openTwinFac(){ if(!G.twinFac||!G.twinFac.length||!G.rn) return []; G.fac2=G.fac2||[]; const made=[];
  for(const f0 of G.twinFac){ const pt=facPoint(f0); if(!inB(pt.x,pt.y,3)||f0.t==='air'&&!inB(f0.x,f0.y,11)) continue; if(G.fac2.some(o=>o.tw&&o.t===f0.t&&o.x===f0.x&&o.y===f0.y)) continue;
    if(f0.t==='air'&&1+G.fac2.filter(o=>o.t==='air').length>=AIR_MAX) continue;      /* a city saved before the cap already has three */
    const f=JSON.parse(JSON.stringify(f0)); G.fac2.push(f);
    if(f.t==='air'){ airportClear(f); rnPruneAir(); routeRoad(airGate(f),{x:f.cx,y:f.cy},'hwy'); }
    else { rnPruneAir(); railRoadsRelay(); facAccess(); const p=nearestPlace(pt.x,pt.y); if(p&&dist(p.x,p.y,pt.x,pt.y)>6) routeRoad(pt,p,'art'); }
    boostJobs(pt.x,pt.y,f.t==='air'?0.7:0.35); made.push(f); }
  return made; }
