/* ================= the roads in front of airports and railway stations, and the airports' terminals =================
   The street web holds the plain plan of these roads (see airRoads and railRoads): it says what is joined to what, and
   nothing here changes it. What the 3D view shows is this fuller plan of the same roads, laid out
   as they are really built: one-way carriageways that part and join without crossing at grade, a ramp up to each
   terminal's departures deck, wide turning loops at both ends, arrivals at ground level underneath.
   Everything is worked out from the site, how many terminals are open and which side of the road traffic keeps to:
   nothing of it is saved. */

/* Terminals open one by one: T1 with the airport, T2 and then T3 (with the satellite concourse) once enough people live
   here and enough years have gone by. It is read off the population and the month, for the 3D view only: the map on
   the ground plan and the saves know nothing of it. A terminal that has opened stays open for as long as the city is
   being played, should the population dip. Later airports need a bigger city. */
const AIR_TP=[[[3.4e6,48],[6e6,96]],[[7e6,144],[11e6,216]]];      // [people, months] for T2 and T3: the first airport, later ones
function airAll(){ return [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')].filter(a=>a&&a.x!=null); }
function airTerms(ap){ if(G.airTn) return G.airTn; const M=G._airTm||(G._airTm=new Map()), Q=AIR_TP[ap===G.fac.airport?0:1], ok=q=>G.popTotal>=q[0]&&months>=q[1], n=Math.max(M.get(ap)||1,ok(Q[1])?3:ok(Q[0])?2:1); M.set(ap,n); return n; }
function airTermKey(){ return airAll().map(airTerms).join(''); }

/* A carriageway: corners [u,v,height or null,radius] made into a line of points with every corner rounded off to its
   radius; between the corners that give a height the road climbs or falls smoothly. Points are [u,v,height,distance]. */
function wayLine(C){ const P=[], hs=[]; let s=0; const to=(x,z)=>{ const q=P[P.length-1]; if(!q){ P.push([x,z,0,0]); return; } const d=Math.hypot(x-q[0],z-q[1]); if(d<1e-5) return; const m=Math.max(1,Math.ceil(d/0.1)); for(let k=1;k<=m;k++) P.push([lerp(q[0],x,k/m),lerp(q[1],z,k/m),0,s+d*k/m]); s+=d; };
  for(let i=0;i<C.length;i++){ const c=C[i], a=C[i-1], b=C[i+1]; if(!a||!b){ to(c[0],c[1]); if(c[2]!=null) hs.push([s,c[2]]); continue; }
    const l1=Math.hypot(c[0]-a[0],c[1]-a[1]), l2=Math.hypot(b[0]-c[0],b[1]-c[1]), d1=[(c[0]-a[0])/l1,(c[1]-a[1])/l1], d2=[(b[0]-c[0])/l2,(b[1]-c[1])/l2], cr=d1[0]*d2[1]-d1[1]*d2[0], ph=Math.atan2(Math.abs(cr),d1[0]*d2[0]+d1[1]*d2[1]), r=c[3]||0;
    if(!r||ph<0.01){ to(c[0],c[1]); if(c[2]!=null) hs.push([s,c[2]]); continue; }
    const tl=r*Math.tan(ph/2), sg=cr>0?1:-1, ax=c[0]-d1[0]*tl, az=c[1]-d1[1]*tl, ox=ax-d1[1]*sg*r, oz=az+d1[0]*sg*r, a0=Math.atan2(az-oz,ax-ox), m=Math.max(2,Math.ceil(ph/0.13)); to(ax,az); const s0=s;
    for(let k=1;k<=m;k++){ const an=a0+sg*ph*k/m; to(ox+Math.cos(an)*r,oz+Math.sin(an)*r); } if(c[2]!=null) hs.push([(s0+s)/2,c[2]]); }
  for(const p of P){ let k=0; while(k<hs.length-1&&hs[k+1][0]<p[3]) k++; const h=hs[k], g=hs[Math.min(k+1,hs.length-1)]; p[2]=!h?0:p[3]<=h[0]||g===h?h[1]:lerp(h[1],g[1],smooth(p[3],h[0],g[0])); }
  return P; }
const wayAt=(P,s)=>{ let a=1, b=P.length-1; while(a<b){ const m=(a+b)>>1; if(P[m][3]<s) a=m+1; else b=m; } const p=P[a-1], q=P[a], f=clamp((s-p[3])/((q[3]-p[3])||1),0,1); return [lerp(p[0],q[0],f),lerp(p[1],q[1],f),lerp(p[2],q[2],f),s]; };
function wayNear(P,x,z){ let bs=0, bd=1e9; for(let k=1;k<P.length;k++){ const a=P[k-1], b=P[k], dx=b[0]-a[0], dz=b[1]-a[1], t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1), d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t); if(d<bd-1e-9){ bd=d; bs=lerp(a[3],b[3],t); } } return {s:bs,d:bd}; }
// one line out of pieces of several: [[line, from, to], …]
function wayJoin(L){ const out=[]; let s=0; for(const [P,a,b] of L){ const pts=[wayAt(P,a),...P.filter(p=>p[3]>a+1e-6&&p[3]<b-1e-6),wayAt(P,b)]; for(const p of pts){ const q=out[out.length-1]; if(q) s+=Math.hypot(p[0]-q[0],p[1]-q[1]); out.push([p[0],p[1],p[2],s]); } } return out; }

/* The plan of a site: in its own frame u runs along the front in the direction the traffic there takes (so the kerb is
   always on the side where the doors of a car open), v out from the building. at(u,v) gives the place on the map.
     ways    the carriageways, each {P: line, hw: half width, k: what it is}
     routes  the drives through them from the gate and back, for the traffic to follow, with the kerb each one stops at
     signs   the boards over them: [way, distance along it, [[text, arrow], …]] */
const AIR_DV=0.565, AIR_AV=0.76, AIR_MV=0.945;      // the departures deck, the arrivals road, the people mover: how far out from the terminal's front line
function airPlan(ap){ const n=airTerms(ap), f=airFrame(ap), F=-f.ts*DRIVE, C=G._fcPlan||(G._fcPlan=new Map()), key=ap.x+','+ap.y+','+n+LANG; if(C.has(key)) return C.get(key);
  const up=n>=(F<0?2:3), dn=n>=(F<0?3:2), nU=F<0?'T2':'T3', nD=F<0?'T3':'T2', uL=up?-6.15:-3.05, uR=dn?6.15:3.05, D=AIR_DV, A=AIR_AV, C1=1.52, E=1.615, H=AIR_DY, ua=dn?-0.125:-0.045, ud=ua-0.08;
  const at=(u,v)=>[ap.x+f.ca*F*u-f.sa*f.ts*(f.tz+v),ap.y+f.sa*F*u+f.ca*f.ts*(f.tz+v)], ways=[], W=(k,hw,C)=>{ const w={k,hw,P:wayLine(C)}; ways.push(w); return w; };
  // arrivals: at ground level all the way, in from the gate, round the loop, past the lower doors and round again to the way out
  const arr=W('arr',0.046,[[-0.045,2.62,0],[ua,2.3,0,0.4],[ua,C1,0,0.34],[uL-1.35,C1,0,0.38],[uL-1.35,A,0,0.38],[uR+1.35,A,0,0.38],[uR+1.35,C1,0,0.38],[0.045,C1,0,0.34],[0.045,2.62,0]]);
  // departures: outside it, climbing as it sweeps round, along the upper doors, and down again on the far side
  const dep=W('dep',0.05,[[-0.045,2.62,0],[ud,2.2,0,0.4],[ud,E,0,0.28],[uL+1.2,E,0],[uL-1.55,E,null,0.525],[uL-1.55,D,null,0.525],[uL,D,H],[uR,D,H],[uR+1.55,D,null,0.525],[uR+1.55,E,null,0.525],[uR-1.2,E,0],[0.125,E,0,0.28],[0.125,2.2,0,0.4],[0.045,2.62,0]]);
  W('again',0.04,[[0.5,C1,0],[ua-0.45,C1,0]]);      // round once more without leaving the airport
  // with a terminal before it, T1 has its own way up: a loop off the inner side of the arrivals road, over the kerb roads and onto the deck
  const r1=up&&W('t1',0.036,[[-0.7,C1,0],[-1.2,1.43,0,0.6],[-2.9,1.43,H],[-3.95,1.43,null,0.4325],[-3.95,D,null,0.4325],[-3.3,D,H]]);
  // the terminal beyond T1: a flyover from the middle of the approach, over the way out, along above the car park and down the side of the deck
  const r2=dn&&W('far',0.036,[[-0.045,2.62,0],[-0.045,2.35,0],[-0.045,1.43,H,0.55],[2.3,1.43,H,0.45],[3.1,D,H,0.45],[3.55,D,H]]);
  const len=P=>P[P.length-1][3], rt=(name,P,u0,u1,v)=>{ const a=wayNear(P,u0,v).s, b=wayNear(P,u1,v).s; return {name,P,kerb:[a,b]}; }, routes=[], M=(w,u,v)=>wayNear(w.P,u,v).s, T=[];
  if(up) T.push([nU,-6.0,-3.6]); T.push(['T1',-2.9,2.9]); if(dn) T.push([nD,3.65,6.0]);
  routes.push(rt(up?nU:'T1',dep.P,T[0][1],T[0][2],D)); if(up) routes.push(rt('T1',wayJoin([[arr.P,0,M(arr,-0.7,C1)],[r1.P,0,len(r1.P)],[dep.P,M(dep,-3.3,D),len(dep.P)]]),-2.9,2.9,D)); if(dn) routes.push(rt(nD,wayJoin([[r2.P,0,len(r2.P)],[dep.P,M(dep,3.55,D),len(dep.P)]]),3.65,6.0,D));
  for(const [name,a,b] of T) routes.push(rt(name,arr.P,a,b,A));
  // the boards: what is up which way
  const dT=t('fcDep'), aT=t('fcArr'), all=T.map(q=>q[0]), near=(dn?all.slice(0,-1):all).join(' · '), signs=[];
  signs.push(['dep',M(dep,ud,2.0),[[near+' '+dT,'near']]],['arr',M(arr,ua,2.12),[[all.join(' · ')+' '+aT,'on']]]); if(dn) signs.push(['far',M(r2,-0.045,2.3),[[nD+' '+dT,'off']]]);
  if(up) signs.push(['t1',M(r1,-1.45,1.43),[['T1 '+dT,'off']]],['dep',M(dep,-1.45,E),[[nU+' '+dT,'on']]]);
  for(const [name,a] of T){ signs.push(['dep',M(dep,a+0.12,D)+0.001,[[name+' '+dT,'']]],['arr',M(arr,a-0.25,A),[[name+' '+aT,'']]]); }
  signs.push(['arr',M(arr,uR,C1),[[t('fcCity'),'on']]],['dep',M(dep,0.6,E),[[t('fcCity'),'on']]]);
  const o={ap,n,F,at,up,dn,nU,nD,uL,uR,T,ways,routes,signs,gate:at(0,2.6),front:T.map(q=>[q[1]-0.1,q[2]+0.1]),D,H,kind:'air'};
  fcWorld(o); C.set(key,o); return o; }
/* A railway station's: the same thing small. From the gate a ramp climbs along the front of the forecourt, turns back
   over the pick-up road's end and runs along the hall's upper doors; the way down mirrors it. The pick-up road runs
   straight through underneath, out to the streets at both ends. Where a street of the town runs into the forecourt in
   the way of the ramps the plain ramps stay (null). */
function railPlan(st){ const r=railRoads(st), q=r.q, F=-q.sd*DRIVE, R=G.rn, C=G._fcPlan||(G._fcPlan=new Map()), key=st.x+','+st.y+','+(R?R.ver:0)+LANG; if(C.has(key)) return C.get(key);
  const at=(u,v)=>r.at(F*u,v), H=RAIL_DY, D=0.27, E=0.49; let ok=true;
  for(let u=-0.9;u<=0.9&&ok;u+=0.1) for(const v of [0.27,0.38,0.5]){ if(Math.abs(u)<0.7&&v===0.38) continue; const w=at(u,v); if(waterSD(w[0],w[1])<0.07){ ok=false; break; } }
  if(ok&&R){ const ca=Math.cos(q.a), sa=Math.sin(q.a), loc=i=>{ const dx=R.x[i]-q.x, dy=R.y[i]-q.y; return [F*(dx*ca+dy*sa),(-dx*sa+dy*ca)*q.sd]; }, seen=new Set();
    for(let gy=Math.floor((q.y-2)/RN_G);gy<=Math.floor((q.y+2)/RN_G)&&ok;gy++) for(let gx=Math.floor((q.x-2)/RN_G);gx<=Math.floor((q.x+2)/RN_G)&&ok;gx++) for(const e of (R.eg.get(rnKey(gx,gy))||[])){ if(seen.has(e)) continue; seen.add(e); const A=loc(R.ea[e]), B=loc(R.eb[e]); if(Math.min(A[1],B[1])>0.56||Math.max(A[1],B[1])<0.2) continue; if(fcRailOwn(A,B)) continue;
      const L=Math.hypot(B[0]-A[0],B[1]-A[1]), g=[A,B].find(p=>Math.hypot(p[0],p[1]-0.5)<0.05); if(g){ const o=g===A?B:A; if(o[1]-0.5<0.45*L) { ok=false; break; } continue; }      /* the road from the gate leaves too flat along the front */
      for(let k=0;k<=L/0.03;k++){ const t=k*0.03/(L||1), u=lerp(A[0],B[0],t), v=lerp(A[1],B[1],t); if(v>0.4&&v<0.56&&Math.abs(u)<0.62){ ok=false; break; } } if(!ok) break; } }
  let o=null; if(ok){ const P=wayLine([[-0.05,E,0],[-0.12,E,0],[-0.62,E,H],[-0.8,E,null,0.11],[-0.8,D,null,0.11],[-0.5,D,H],[0.5,D,H],[0.8,D,null,0.11],[0.8,E,null,0.11],[0.62,E,H],[0.12,E,0],[0.05,E,0]]), M=(u,v)=>wayNear(P,u,v).s, ways=[{k:'dep',hw:0.03,P}];
    o={st,F,at,ways,routes:[{name:'',P,kerb:[M(-0.36,D),M(0.36,D)]}],signs:[['dep',M(-0.2,E),[[t('fcDep'),'on']]],['dep',M(-0.44,D),[[t('fcDep'),'']]]],gate:at(0,0.5),front:[[-0.46,0.46]],D,H,kind:'rail'}; fcWorld(o); }
  for(const k of C.keys()) if(C.size>40){ C.delete(k); } C.set(key,o); return o; }
// is this piece (in the station's frame) one of the forecourt's own streets?
function fcRailOwn(A,B){ const on=(p,a,b)=>{ const dx=b[0]-a[0], dy=b[1]-a[1], t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1); return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)<0.035; }, S=[[[-0.82,0.27],[0.82,0.27]],[[-1.02,0.385],[1.02,0.385]],[[-0.82,0.27],[-0.82,0.385]],[[0.82,0.27],[0.82,0.385]],[[0,0.385],[0,0.5]]]; return S.some(([a,b])=>on(A,a,b)&&on(B,a,b)); }
// the same lines on the map: [x, y, height, distance, u, v]
function fcWorld(o){ const W=P=>P.map(p=>{ const w=o.at(p[0],p[1]); return [w[0],w[1],p[2],p[3],p[0],p[1]]; }); for(const w of o.ways) w.W=W(w.P); for(const r of o.routes) r.W=W(r.P); const c=o.at(0,1); o.c=c; o.r=o.kind==='air'?9.2:1.3; }

/* Which pieces of the street web these plans stand in for (the map and the 3D view leave them out), and the spurs that
   join a town street running into one of an airport's own corners, other than the gate, to the nearest of its roads. */
function fcAll(){ const R=G.rn; if(!R||!G.fac) return {hide:new Set(),plans:[],gates:new Map()}; const key=R.ver+'|'+airTermKey()+'|'+(G.fac2||[]).length+'|'+LANG; if(G._fcK===key&&G._fcR===R) return G._fc;
  const hide=new Set(), plans=[], gates=new Map(), near=(x,y,r)=>{ const s=new Set(); for(let gy=Math.floor((y-r)/RN_G);gy<=Math.floor((y+r)/RN_G);gy++) for(let gx=Math.floor((x-r)/RN_G);gx<=Math.floor((x+r)/RN_G);gx++) for(const e of (R.eg.get(rnKey(gx,gy))||[])) s.add(e); return s; };
  for(const ap of airAll()){ const o=airPlan(ap), f=airFrame(ap), S=near(o.c[0],o.c[1],10), r=airRoads(ap), segs=[[[-7.9,0.56],[7.9,0.56]],[[-7.9,0.76],[7.9,0.76]],[[-7.9,1.5],[7.9,1.5]],[[-7.9,0.56],[-7.9,1.5]],[[7.9,0.56],[7.9,1.5]],[[-7.6,0.76],[-7.6,1.5]],[[7.6,0.76],[7.6,1.5]],[[0,1.5],[0,2.6]],[[0.35,0.56],[0.35,2.45]],[[0.35,2.45],[0,2.6]]];
    const loc=i=>{ const dx=R.x[i]-ap.x, dy=R.y[i]-ap.y; return [f.ca*dx+f.sa*dy,f.ts*(-f.sa*dx+f.ca*dy)-f.tz]; }, on=(p,a,b)=>{ const dx=b[0]-a[0], dy=b[1]-a[1], t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1); return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)<0.05; }, own=new Set();
    for(const e of S){ const A=loc(R.ea[e]), B=loc(R.eb[e]); if(segs.some(([a,b])=>on(A,a,b)&&on(B,a,b))) own.add(e); } for(const e of own) hide.add(e);
    const spurs=[], done=new Set(); for(const e of own) for(const i of [R.ea[e],R.eb[e]]){ if(done.has(i)) continue; done.add(i); const p=loc(i), g=Math.hypot(p[0],p[1]-2.6)<0.09; if(g){ gates.set(i,o); continue; } if(R.adj[i].every(q=>own.has(q))) continue;
        let b=null, bd=1e9; for(const w of o.ways) for(const q of w.W){ if(q[2]>0.002) continue; const d=Math.hypot(q[0]-R.x[i],q[1]-R.y[i]); if(d<bd){ bd=d; b=q; } } if(b&&bd>0.02) spurs.push({k:'spur',hw:0.05,two:1,P:null,W:wayLine([[R.x[i],R.y[i],0],[b[0],b[1],0]]).map(q=>[...q,99,99])}); }
    // an old lane that runs in across the loops and ends there goes nowhere now: it is left out, back to its last junction
    const inside=i=>{ const p=loc(i); return Math.abs(p[0])<8&&p[1]>-0.6&&p[1]<1.45&&!done.has(i); }, cut=[...S].filter(e=>!hide.has(e)&&(inside(R.ea[e])||inside(R.eb[e]))); for(const e of cut) hide.add(e);
    for(const e of cut) for(let i of [R.ea[e],R.eb[e]]) for(let l=0;l<8&&!gates.has(i)&&!done.has(i);){ const q=R.adj[i].filter(x=>!hide.has(x)); if(q.length!==1) break; const x=q[0], j=R.ea[x]===i?R.eb[x]:R.ea[x]; hide.add(x); l+=Math.hypot(R.x[j]-R.x[i],R.y[j]-R.y[i]); i=j; }
    plans.push({...o,ways:[...o.ways,...spurs]}); }
  for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ if(!st) continue; const o=railPlan(st); if(!o) continue; const q=railRoads(st).q, ca=Math.cos(q.a), sa=Math.sin(q.a), loc=i=>{ const dx=R.x[i]-q.x, dy=R.y[i]-q.y; return [dx*ca+dy*sa,(-dx*sa+dy*ca)*q.sd]; }, S=near(q.x,q.y,2), own=[];
    for(const e of S){ const a=loc(R.ea[e]), b=loc(R.eb[e]); if(fcRailOwn(a,b)&&Math.min(a[1],b[1])<0.33) own.push(e); const g=[R.ea[e],R.eb[e]].find(i=>{ const p=loc(i); return Math.hypot(p[0],p[1]-0.5)<0.05; }); if(g!=null) gates.set(g,o); }
    const inO=new Set(own); for(const e of own){ const a=loc(R.ea[e]), b=loc(R.eb[e]), link=Math.abs(a[0]-b[0])<0.03; if(link&&[R.ea[e],R.eb[e]].some((i,k)=>(k?b:a)[1]<0.33&&R.adj[i].some(q=>!inO.has(q)))) continue; hide.add(e); }      /* a town street that comes in at the deck's corner keeps its way down to the pick-up road */
    plans.push(o); }
  G._fcK=key; G._fcR=R; return G._fc={hide,plans,gates}; }
// is (x,y) on one of these roads (or within m of one)?
function fcOn(x,y,m){ if(!G.rn) return false; for(const o of fcAll().plans){ if(Math.abs(x-o.c[0])>o.r||Math.abs(y-o.c[1])>o.r) continue; for(const w of o.ways) for(let k=1;k<w.W.length;k++){ const a=w.W[k-1], b=w.W[k], dx=b[0]-a[0], dy=b[1]-a[1], t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1); if(Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)<w.hw+(m||0)) return true; } } return false; }
