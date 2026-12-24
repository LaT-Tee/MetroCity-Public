/* ---- traffic. How much a street carries goes by what kind of road it is and by how many people live and work round
   it: main roads through the centre are busy, a lane in the country sees a car now and then. The cars are for the eye
   only: they are not part of the city's sums, and are neither in the plan view nor in a save.
   A car is always on one of five things (its k): a street's lane 0, a way through a junction 1, an elevated road's
   deck 2, a ramp up to or down from one 3, a drive through an airport or a station 4. s is how far along it its front
   axle is. It keeps its distance from the one ahead, slows for a bend, stops for a red light and gives way. */
const CARF_W=[0.1,0.28,1,2.4,3.4], CARF_V=[0.13,0.16,0.2,0.25,0.32], CARF_MAX=360, CARF_K=2 /* cars to a unit of traffic: one cell of district road at full bustle */, CARF_R=7 /* and how far from the viewer they are kept, in cells: beyond that a car is too small to see */, CARF_FAR=5.2, CARF_LANE=[[0.013],[0.017],[0.026],[0.019,0.053],[0.026,0.074]];
const TRF_A=0.14, TRF_B=0.32 /* pulling away, braking */, TRF_WB=0.0176 /* axle to axle */, TRF_GAP=0.035 /* one front axle to the next, standing in a queue */, TRF_END=0.05 /* the bit at either end of a deck that belongs to the junction there */, TRF_SIDE=0.3, TRF_JOIN=0.42 /* so far a ramp off, or on, runs along with the deck */;
const SIG_T=[8,1.4,1.2,5.5,1.4,1.2], SIG_ALL=SIG_T.reduce((a,b)=>a+b,0), SIG_MAX=240;
let trfIds=0;
const trfId=o=>o.id||(o.id=++trfIds);
function carBusy(x,y){ const i=clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1); return 0.06+Math.min(1.3,0.8*G.D[i]+0.35*(G.J?Math.min(2,G.J[i]):0)); }
// the roads round a point and the traffic on each, added up as they go so one can be drawn by chance in proportion
function carFlow(cx,cy){ const R=G.rn, fc=fcAll(), L=[], seen=new Set(), r=CARF_R; let s=0; const put=(o,w,x,y)=>{ if(w>0){ s+=w; L.push([s,o,Math.hypot(x-cx,y-cy)]); } };
  const ch=trfNet().decks; for(const P of ch){ const n=P.length; for(let k=0;k<n;k+=6){ const p=P[k], d=Math.hypot(p[0]-cx,p[1]-cy); if(d<r) put({P,s:p[3]},(Math.min(n-1,k+6)-k)*0.2*CARF_W[4]*carBusy(p[0],p[1]),p[0],p[1]); } }
  for(let gy=Math.floor((cy-r)/RN_G);gy<=Math.floor((cy+r)/RN_G);gy++) for(let gx=Math.floor((cx-r)/RN_G);gx<=Math.floor((cx+r)/RN_G);gx++) for(const e of (R.eg.get(rnKey(gx,gy))||[])){ if(seen.has(e)||fc.hide.has(e)) continue; seen.add(e); const a=R.ea[e], b=R.eb[e], x=(R.x[a]+R.x[b])/2, y=(R.y[a]+R.y[b])/2, l=Math.hypot(R.x[b]-R.x[a],R.y[b]-R.y[a]); if(Math.hypot(x-cx,y-cy)<r) put(e,l*CARF_W[R.ec[e]]*carBusy(x,y),x,y); }
  const town=s; for(const o of fc.plans){ const d=Math.hypot(o.c[0]-cx,o.c[1]-cy); if(d>r+2) continue; const n=(o.kind==='air'?9+7*o.n:5)/CARF_K; for(const q of o.routes) for(let k=0;k<6;k++){ const p=wayAt(q.W,q.W[q.W.length-1][3]*(k+0.5)/6); put({rt:q,o,s:p[3]},n/o.routes.length/6,p[0],p[1]); } }
  return {L,s,town,n:clamp(Math.round(s*CARF_K),6,CARF_MAX),x:cx,y:cy,t:w3d.tt||0,ver:R.ver}; }
function carPick(f,min){ if(!f.L.length) return null; let b=null; for(let k=0;k<10;k++){ const v=Math.random()*f.s; let a=0, z=f.L.length-1; while(a<z){ const m=(a+z)>>1; if(f.L[m][0]<v) a=m+1; else z=m; } b=f.L[a]; if(b[2]>=min) return b[1]; } return min>0?null:b[1]; }

/* What the traffic knows of the roads: the decks and their ramps, which streets run beneath one, where a flyover
   passes over a junction. Worked out again only when the roads change. */
function trfNet(){ const R=G.rn, fc=fcAll(), c=w3d.trf, ch=w3d.exUpR===R?w3d.exCh:null; if(c&&c.R===R&&c.ver===R.ver&&c.fc===fc&&c.ch===ch) return c;
  const own=w3d.exUpR===R, N=w3d.trf={R,ver:R.ver,fc,ch,decks:ch||[],nodes:new Map(),ends:new Map(),on:new Map(),up:own&&w3d.exUp||new Set(),el:own&&w3d.exEl||null,fly:own&&w3d.flyN||new Set()};
  for(const P of N.decks){ trfId(P); P.L=P[P.length-1][3]; P.ends.forEach((n,k)=>rnPut(N.ends,n,{P,fwd:k===0}));
    for(const q of P.ramps){ trfId(q); q.P=P; const z=q.W[q.W.length-1], u=clamp(q.top+(q.on?-q.way:q.way)*q.L,0.02,P.L-0.02), a=wayAt(P,u-0.02), b=wayAt(P,u+0.02), hx=(b[0]-a[0])*q.way, hy=(b[1]-a[1])*q.way; let best=null; for(const e of N.up){ if(fc.hide.has(e)) continue; const p=rnProj(R,e,z[0],z[1]); if(p.d<0.14&&(!best||p.d<best.d)) best=p; }
      q.e=-1; if(!best) continue; const A=R.ea[best.e], B=R.eb[best.e], l=Math.hypot(R.x[B]-R.x[A],R.y[B]-R.y[A]); q.e=best.e; q.fwd=(R.x[B]-R.x[A])*hx+(R.y[B]-R.y[A])*hy>0; q.s=(q.fwd?best.t:1-best.t)*l; if(q.on) rnPut(N.on,q.e*2+(q.fwd?1:0),q); } }
  return N; }
/* A junction: its arms, how far back from its middle each one's traffic stops (at the line painted on the street), and
   whether it has lights: where three or more streets of some size meet, or a main road is crossed, in a built-up place. */
function trfNode(n){ const N=w3d.trf; let o=N.nodes.get(n); if(o) return o; const R=N.R, fly=N.fly.has(n);
  const all=R.adj[n].filter(e=>!N.fc.hide.has(e)).map(e=>{ const m=R.ea[e]===n?R.eb[e]:R.ea[e], l=Math.hypot(R.x[m]-R.x[n],R.y[m]-R.y[n])||1e-3; return {e,c:R.ec[e],dx:(R.x[m]-R.x[n])/l,dy:(R.y[m]-R.y[n])/l,l,hi:fly&&R.ec[e]>=4,g:0,trim:0}; }), low=all.filter(a=>!a.hi);
  for(const a of all){ if(a.hi||low.length<3){ a.trim=Math.min(all.length<2?0.035:0.05,a.l*0.3); continue; }
    let w=0; for(const b of all){ if(b===a) continue; const cs=a.dx*b.dx+a.dy*b.dy, sn=Math.max(0.2,Math.sqrt(Math.max(0,1-cs*cs))), p=ROAD_W[b.c]/2; w=Math.max(w,cs>0.2?(p+ROAD_W[a.c]/2*cs)/sn:p); }      /* (as the markings are laid, see w3dNetGen) */
    a.trim=Math.min(w+0.004+(a.c>=2&&a.c<4?0.022:0.005)+0.008,a.l*0.42); }
  o={n,x:R.x[n],y:R.y[n],all,low:low.length,arms:new Map(all.map(a=>[a.e,a])),sig:false,off:0,ax:1,ay:0};
  if(low.length>=3&&(low.filter(a=>a.c>=2).length>=3||low.length>3&&low.some(a=>a.c>2))&&carBusy(o.x,o.y)>0.22){ let m=low[0]; for(const a of low) if(a.c>m.c) m=a; o.sig=true; o.ax=m.dx; o.ay=m.dy; let least=null, two=false; for(const a of low){ const d=Math.abs(a.dx*m.dx+a.dy*m.dy); a.g=d>=0.7?0:1; if(a.g) two=true; if(!least||d<least[0]) least=[d,a]; } if(!two) least[1].g=1;
    o.off=((Math.floor(o.x/3)*7+Math.floor(o.y/3)*13)%19+19)%19; }      /* (neighbours change together: fewer cars caught between two) */
  N.nodes.set(n,o); return o; }
// the light one of the two streams at a junction sees: 0 green, 1 amber, 2 red
function sigAt(o,g){ const u=((w3d.tt||0)+o.off)%SIG_ALL, d=u-(g?SIG_T[0]+SIG_T[1]+SIG_T[2]:0), k=g?SIG_T[3]:SIG_T[0]; return d<0||d>=k+SIG_T[1]?2:d<k?0:1; }

const trfLanes=(N,e)=>N.up.has(e)?1:CARF_LANE[N.R.ec[e]].length;
/* How far from the middle of the street: beneath a deck the lane by the median, but out at the side where the deck
   itself comes down to the ground. */
function trfLat(N,e,ln,t){ if(N.up.has(e)){ const h=w3dDeckOver(N.el,e,t); return lerp(0.084,0.026,smooth(h,0.03,0.055)); } const Q=CARF_LANE[N.R.ec[e]]; return Q[Math.min(ln,Q.length-1)]; }
const trfKey=o=>o.k===0?o.e*4+(o.fwd?2:0)+o.ln:o.k===2?1e9+trfId(o.P)*4+(o.fwd?2:0)+o.ln:o.k===3?2e9+trfId(o.r):o.k===4?3e9+trfId(o.rt)*4+(o.wait>=0&&o.halt-o.s<0.06?2:o.ln):-1;
const TP=[0,0,0];      // where the last trfPos came out: x, y, height over the ground
function trfPos(o,s){ const N=w3d.trf, R=N.R; if(o.k===0){ const a=R.ea[o.e], b=R.eb[o.e], ax=R.x[a], ay=R.y[a], ex=R.x[b]-ax, ey=R.y[b]-ay, L=Math.hypot(ex,ey)||1e-3, t=clamp((o.fwd?s:L-s)/L,0,1), sg=o.fwd?1:-1, dx=ex/L*sg, dy=ey/L*sg, w=trfLat(N,o.e,o.ln,t)*DRIVE, lf=w3d.rLift&&w3d.rLift.get(o.e); TP[0]=ax+ex*t-dy*w; TP[1]=ay+ey*t+dx*w; TP[2]=lf?lf(t*L):0; return; }
  if(o.k===1){ const m=o.m, q=m.q, t=clamp(s/m.L,0,1), v=1-t, a=v*v*v, b=3*v*v*t, c=3*v*t*t, d=t*t*t; TP[0]=a*q[0]+b*q[2]+c*q[4]+d*q[6]; TP[1]=a*q[1]+b*q[3]+c*q[5]+d*q[7]; TP[2]=lerp(m.h0,m.h1,t); return; }
  const P=o.k===2?o.P:o.k===3?o.r.W:o.rt.W, L=P[P.length-1][3], back=o.k===2?!o.fwd:o.k===3?o.r.on:false, u=clamp(back?L-s:s,0,L), p=wayAt(P,u); TP[2]=p[2]+WAY_Y-0.0005; let w=0;
  if(o.k===2) w=o.ln?0.044:0.016; else if(o.k===4){ const on=-0.012; w=o.wait>=0?lerp(on,o.site.kind==='air'?0.031:0.018,smooth(o.s-o.halt,-0.2,-0.02)):on; }
  if(!w){ TP[0]=p[0]; TP[1]=p[1]; return; } const a=wayAt(P,Math.max(0,u-0.01)), b=wayAt(P,Math.min(L,u+0.01)), l=(Math.hypot(b[0]-a[0],b[1]-a[1])||1)*(back?-1:1); w*=DRIVE; TP[0]=p[0]-(b[1]-a[1])/l*w; TP[1]=p[1]+(b[0]-a[0])/l*w; }

/* the list under a number; the lists in use are remembered, so that only they are gone through and emptied for the next picture */
const trfNew=()=>Object.assign(new Map(),{act:[]});
function trfList(M,k){ let a=M.get(k); if(!a) M.set(k,a=[]); if(!a.length) M.act.push(a); return a; }
function trfWipe(M,most){ for(const a of M.act) a.length=0; M.act.length=0; if(M.size>most) M.clear(); }
function trfFree(C,key,s,back,front,me){ const a=C.lanes.get(key); if(a) for(const c of a) if(c!==me&&c.on&&c.key===key&&c.s>s-back&&c.s<s+front) return false; for(const c of C.mv) if(c!==me&&c.on&&c.was===key&&c.off&&c.offS<0.1&&c.s>s-back&&c.s<s+front) return false; return true; }
// the last car in a lane from s0 on
function trfTail(C,key,s0){ const a=C.lanes.get(key); let b=null; if(a) for(const c of a) if(c.on&&c.key===key&&c.s>=s0&&(!b||c.s<b.s)) b=c; return b; }
/* From one lane into another, or onto something new: the car does not jump there but is drawn across to it over the next stretch. */
function trfMove(o,fn){ const x=o.fx, y=o.fy, h=o.fh; fn(); o.key=trfKey(o); trfPos(o,o.s); const dx=x-TP[0], dy=y-TP[1], d=Math.hypot(dx,dy); if(d>0.4){ o.off=null; return; } o.off=[dx,dy,h-TP[2]]; o.offL=Math.max(0.14,d*5); o.offS=0; }

function trfLane(C,o,ln){ const k=o.key; trfMove(o,()=>{ o.ln=ln; }); o.was=k; C.mv.push(o); trfList(C.lanes,o.key).push(o); }

/* Where next. At a junction most go on along the bigger, busier road, more often straight ahead than round a corner. */
function trfPlan(C,o){ const N=C.N, R=N.R; o.m=null; o.go=false; let n, from=null, hx, hy; const L=o.k===0?trfLen(N,o.e):o.k===2?o.P.L:o.rt.W[o.rt.W.length-1][3];
  if(o.k===0){ n=o.fwd?R.eb[o.e]:R.ea[o.e]; from=trfNode(n).arms.get(o.e); if(!from) return; o.end=L-from.trim; hx=-from.dx; hy=-from.dy; }
  else { o.end=o.k===2?L-TRF_END:L; trfPos(o,L-0.06); const x=TP[0], y=TP[1]; trfPos(o,L); hx=TP[0]-x; hy=TP[1]-y; const l=Math.hypot(hx,hy)||1; hx/=l; hy/=l; n=o.k===2?o.P.ends[o.fwd?1:0]:rnNearNode(R,TP[0],TP[1],0.35); if(n<0||n==null) return; }
  const nd=trfNode(n), Q=[], hi=!!(from&&from.hi), add=(q,dx,dy,w)=>{ const dot=dx*hx+dy*hy, side=(-hy*dx+hx*dy)*DRIVE; q.type=side>0.35&&dot<0.8?1:side<-0.35&&dot<0.8?-1:0; q.dot=dot; q.w=w*(1.4+dot); Q.push(q); };
  for(const a of nd.all){ if(from&&a.e===o.e||a.hi!==hi||(o.k===2&&a.dx*hx+a.dy*hy<-0.2)) continue; const m=R.ea[a.e]===n?R.eb[a.e]:R.ea[a.e]; add({k:0,e:a.e,fwd:R.ea[a.e]===n,s0:a.trim},a.dx,a.dy,CARF_W[a.c]*carBusy((R.x[m]+nd.x)/2,(R.y[m]+nd.y)/2)*(N.up.has(a.e)?0.5:1)); }
  if(o.k!==2&&!hi) for(const q of N.ends.get(n)||[]){ const a=wayAt(q.P,q.fwd?0:q.P.L), b=wayAt(q.P,q.fwd?0.1:q.P.L-0.1), dx=(b[0]-a[0])/0.1, dy=(b[1]-a[1])/0.1; if(dx*hx+dy*hy>0.3) add({k:2,P:q.P,fwd:q.fwd,s0:TRF_END},dx,dy,CARF_W[4]*1.4); }
  const g=o.k===0&&!hi?N.fc.gates.get(n):null; if(g&&(!Q.length||Math.random()<0.55)){ const rt=g.routes[Math.floor(Math.random()*g.routes.length)], a=wayAt(rt.W,0), b=wayAt(rt.W,0.06), l=Math.hypot(b[0]-a[0],b[1]-a[1])||1; Q.length=0; add({k:4,rt,site:g,s0:0.01},(b[0]-a[0])/l,(b[1]-a[1])/l,1); }
  if(!Q.length){ if(o.k!==0) return; add({k:0,e:o.e,fwd:!o.fwd,s0:from.trim},-hx,-hy,1); Q[0].type=-1; }
  const pick=L=>{ let s=0; for(const q of L) s+=q.w; let v=Math.random()*s; for(const q of L) if((v-=q.w)<=0) return q; return L[L.length-1]; };
  let to=pick(Q); const nl=o.k===0?trfLanes(N,o.e):1;
  if(nl>1&&to.type){ const want=to.type>0?nl-1:0; if(want!==o.ln){ const key=o.e*4+(o.fwd?2:0)+want; if(o.end-o.s>0.15&&trfFree(C,key,o.s,0.09,0.05,o))trfLane(C,o,want); else { const L=Q.filter(q=>!q.type); if(L.length) to=pick(L); } } }
  const tl=to.k===0?trfLanes(N,to.e):2; to.ln=to.type>0?tl-1:to.type<0?0:Math.min(nl>1||o.k===2?o.ln:Math.random()<0.55?0:1,tl-1); if(to.k===4){ to.ln=0; to.wait=-1; }
  // the way through: a curve from the end of this lane to the start of that one
  trfPos(o,o.end-0.01); const ux=TP[0], uy=TP[1]; trfPos(o,o.end); const x0=TP[0], y0=TP[1], h0=TP[2], d0=Math.hypot(x0-ux,y0-uy)||1, ax=(x0-ux)/d0, ay=(y0-uy)/d0; trfPos(to,to.s0+0.01); const vx=TP[0], vy=TP[1]; trfPos(to,to.s0); const x3=TP[0], y3=TP[1], h1=TP[2], d3=Math.hypot(vx-x3,vy-y3)||1, bx=(vx-x3)/d3, by=(vy-y3)/d3;
  const D=Math.hypot(x3-x0,y3-y0), cs=ax*bx+ay*by, k=Math.max(0.02,D*(0.34+0.3*((1-cs)/2)**2)), q=[x0,y0,x0+ax*k,y0+ay*k,x3-bx*k,y3-by*k,x3,y3], m={n,to,tkey:trfKey(to),q,h0,h1,L:1,pts:[],type:to.type,from:o.key,v:0}, tmp={k:1,m};
  let len=0; for(let i=0;i<=8;i++){ trfPos(tmp,i/8); m.pts.push(TP[0],TP[1]); if(i) len+=Math.hypot(TP[0]-m.pts[i*2-2],TP[1]-m.pts[i*2-1]); } m.L=Math.max(len,1e-3); m.v=cs>0.9?0.3:cs>0.6?0.17:cs>-0.3?0.105:0.06; o.m=m; }
const trfLen=(N,e)=>{ const R=N.R, a=R.ea[e], b=R.eb[e]; return Math.hypot(R.x[b]-R.x[a],R.y[b]-R.y[a])||1e-3; };
// do two ways through a junction come too near each other, from where the second car has got to?
function trfHit(m,b){ const w=b.m; if(w===m||w.from===m.from) return false; for(let j=b.k===1?Math.floor(b.s/w.L*8):0;j<=8;j++) for(let i=0;i<=8;i++){ const dx=m.pts[i*2]-w.pts[j*2], dy=m.pts[i*2+1]-w.pts[j*2+1]; if(dx*dx+dy*dy<0.00034) return true; } return false; }
// may it enter the junction now?
function trfGo(C,o){ const m=o.m, N=C.N, R=N.R, nd=trfNode(m.n), arm=o.k===0?nd.arms.get(o.e):null, hi=!!(arm&&arm.hi), late=o.w>14, g=arm?arm.g:0;
  if(nd.sig&&arm&&!hi&&sigAt(nd,g)) return false;
  for(const b of C.box.get(m.n)||[]) if(b!==o&&b.m&&b.m.n===m.n&&!(late&&b.u<0.004)&&trfHit(m,b)) return false;
  const t=trfTail(C,m.tkey,m.to.s0-0.02); if(t&&t.s-m.to.s0<0.04&&t.u<0.04&&!late) return false;      /* no room beyond: the junction is kept clear */
  if(nd.low<3||hi||o.w>9) return true;
  for(const a of nd.all){ if(a.hi||arm&&a.e===o.e) continue; const sg=nd.sig&&arm?sigAt(nd,a.g):0; if(sg) continue; const k0=a.e*4+(R.eb[a.e]===m.n?2:0);
    for(let ln=0;ln<2;ln++){ const L=C.lanes.get(k0+ln), f=L&&L[0]; if(!f||!f.on||f.key!==k0+ln||!f.m||f.go||f.m.n!==m.n||f.end-f.s>f.u*1.7+0.05) continue;
      const first=nd.sig&&arm?m.type<0&&f.m.type>=0||m.type>0&&!f.m.type&&f.m.tkey===m.tkey:f.w<0.5&&(a.c>(arm?arm.c:o.k===2?5:-1)||arm&&a.c===arm.c&&m.type<0&&f.m.type>=0);
      if(first&&trfHit(m,f)) return false; } }
  return true; }

const trfV=o=>o.v*(o.k===0?CARF_V[G.rn.ec[o.e]]:o.k===1?Math.min(o.m.v,0.3):o.k===2?0.32:o.k===3?0.19:0.2);
function trfEnter(C,o){ o.go=false; o.ru=null; o.lr=null; o.rx=null; o.key=trfKey(o); trfList(C.lanes,o.key).push(o); if(o.k===0){ trfPlan(C,o); const on=C.N.on.get(o.e*2+(o.fwd?1:0)); if(on) for(const r of on) if(r.s>o.s+0.02&&r.s<o.end&&Math.random()<0.55){ o.ru=r; break; } } else o.m=null; }
function trfStep(C,o,lead,dt){ const N=C.N; let vm=Math.max(trfV(o),o.u-TRF_B*0.6*dt), lim=vm, room=1e9, rem=1e9; const near=(gap,vl)=>{ if(gap<room) room=gap; lim=Math.min(lim,gap<=0?0:Math.sqrt(vl*vl+2*TRF_B*gap)); };
  if(o.k===1){ const m=o.m; rem=m.L-o.s; for(const b of C.box.get(m.n)||[]) if(b!==o&&b.k===1&&b.m.tkey===m.tkey&&(b.m.L-b.s<rem||b.m.L-b.s===rem&&b.i<o.i)) near(rem-(b.m.L-b.s)-TRF_GAP,b.u); else if(b!==o&&b.k===1&&b.m.from===m.from&&b.s>o.s&&b.s<0.1) near(b.s-o.s-TRF_GAP,b.u); const t=trfTail(C,m.tkey,m.to.s0-0.001); if(t) near(rem+t.s-m.to.s0-TRF_GAP,t.u); }
  else { if(lead) near(lead.s-o.s-TRF_GAP,lead.u);
    if(o.k===4&&o.wait>=0){ const g=o.halt-o.s; if(g<0.001){ lim=0; o.wait-=dt; if(o.wait<=0){ if(trfFree(C,3e9+trfId(o.rt)*4+o.ln,o.s,0.1,0.04,o)) o.wait=-1; else o.wait=0.3; if(o.wait<0){ o.wait=0; trfMove(o,()=>{ o.wait=-1; }); trfList(C.lanes,o.key).push(o); } } } else lim=Math.min(lim,Math.sqrt(2*0.16*g)); room=Math.min(room,Math.max(0,g)); }
    if(o.k===3){ const r=o.r, key=r.on?1e9+trfId(r.P)*4+(r.way>0?2:0)+1:r.e*4+(r.fwd?2:0), s0=r.on?(r.way>0?r.top:r.P.L-r.top)-TRF_JOIN:r.s; rem=r.L-(r.on?TRF_JOIN:0)-o.s; if(!o.go&&rem<o.u*o.u/2/TRF_B+0.03&&trfFree(C,key,s0,o.w>9?0.035:0.12,0.04,o)) o.go=true; if(rem<0.4){ const t=trfTail(C,key,s0-0.03); if(t) near(rem+t.s-s0-TRF_GAP,t.u); } }
    else if(!(o.ru&&o.ru.s>o.s)){ rem=(o.end==null?1e9:o.end)-o.s; if(!o.m&&o.k!==0){ const L=o.k===2?o.P.L:o.rt.W[o.rt.W.length-1][3]; if(L-o.s<0.8){ trfPlan(C,o); if(!o.m){ o.on=false; return; } rem=o.end-o.s; } else rem=1e9; }
      const m=o.m; if(m&&rem<0.6){ lim=Math.min(lim,Math.sqrt(m.v*m.v*o.v*o.v+2*TRF_B*Math.max(0,rem))); if(!lead){ for(const b of C.box.get(m.n)||[]) if(b!==o&&b.k===1){ if(b.m.from===o.key&&(b.m.tkey===m.tkey||b.s<0.1)) near(rem+b.s-TRF_GAP,b.u); else if(b.m.tkey===m.tkey) near(rem+m.L-(b.m.L-b.s)-TRF_GAP,b.u); } const t=trfTail(C,m.tkey,m.to.s0-0.001); if(t) near(rem+m.L+t.s-m.to.s0-TRF_GAP,t.u);
          if(!o.go&&rem<o.u*o.u/2/TRF_B+0.03&&trfGo(C,o)){ o.go=true; trfList(C.box,m.n).push(o); } } } } }
  if(o.k!==1&&!o.go&&rem<1e8){ lim=Math.min(lim,Math.sqrt(2*TRF_B*Math.max(0,rem))); room=Math.min(room,Math.max(0,rem)); }
  const u0=o.u; o.u=Math.max(Math.min(u0+TRF_A*dt,lim,vm),Math.min(u0,u0-3*TRF_B*dt),0); let d=o.u*dt; if(d>Math.max(0,room)){ d=Math.max(0,room); o.u=Math.min(o.u,d/Math.max(dt,1e-3)); } o.s+=d; o.w=o.u<0.004?o.w+dt:0; o.d=d;
  if(o.k===0){ if(o.ru&&o.s>=o.ru.s) trfMove(o,()=>{ const r=o.ru; o.k=3; o.r=r; o.ru=null; o.s=o.s-r.s; o.m=null; o.go=false; }), trfList(C.lanes,o.key).push(o); }
  else if(o.k===2) trfDeck(C,o,lead,dt);
  if(o.k===1&&o.s>=o.m.L){ const q=o.m.to; o.s=q.s0+o.s-o.m.L; o.k=q.k; o.fwd=q.fwd; o.ln=q.ln; if(q.k===0) o.e=q.e; else if(q.k===2) o.P=q.P; else carStop(o,q.rt,q.site); trfEnter(C,o); }
  else if(o.k===3&&o.go&&o.s>=o.r.L-(o.r.on?TRF_JOIN:0)-1e-6) trfMove(o,()=>{ const r=o.r; o.s=o.s-r.L; if(r.on){ o.k=2; o.P=r.P; o.fwd=r.way>0; o.ln=1; o.s+=o.fwd?r.top:r.P.L-r.top; } else { o.k=0; o.e=r.e; o.fwd=r.fwd; o.ln=0; o.s+=r.s; } o.key=trfKey(o); trfEnter(C,o); });
  else if(o.k!==1&&o.k!==3&&o.go&&o.m&&o.s>=o.end-1e-6){ o.s=Math.max(0,o.s-o.end); o.k=1; o.key=-1; o.go=false; } }
/* On the deck: off at the next ramp now and then, from the outer lane; past a slower car by the inner lane, and back out again. */
function trfDeck(C,o,lead){ const at=r=>o.fwd?r.top:o.P.L-r.top, base=o.key-o.ln, tt=w3d.tt||0, turn=ln=>{ trfLane(C,o,ln); o.lc=tt+3; };
  if(!o.rx) for(const r of o.P.ramps){ if(r.on||r.e<0||(r.way>0)!==o.fwd||r===o.lr) continue; const g=at(r)-o.s; if(g>0.05&&g<1.2){ o.lr=r; o.rx=Math.random()<0.4?r:null; break; } }
  if(o.rx){ const g=at(o.rx)-o.s; if(g<=0){ if(o.ln!==1){ o.rx=null; return; } if(g<=-TRF_SIDE){ trfMove(o,()=>{ o.k=3; o.r=o.rx; o.rx=null; o.s=-g; o.m=null; o.go=false; }); trfList(C.lanes,o.key).push(o); } return; } else if(o.ln===0&&g<1&&trfFree(C,base+1,o.s,0.1,0.05,o)) turn(1); return; }
  if((o.lc||0)>tt) return; if(o.ln===1){ if(lead&&lead.s-o.s<0.16&&lead.u<trfV(o)*0.93&&trfFree(C,base,o.s,0.12,0.12,o)) turn(0); } else if(trfFree(C,base+1,o.s,0.12,0.4,o)) turn(1); }

// a place at the kerb of an airport or a station to stop at, on the drive through it
function carStop(o,q,site){ o.rt=q; o.site=site; o.fwd=true; const [a,b]=q.kerb, n=Math.max(1,Math.floor((b-a)/0.05)), C=w3d.cars; let k=Math.floor(Math.random()*n); for(let i=0;i<6;i++){ if(!C||!C.cars.some(c=>c!==o&&c.on&&c.k===4&&c.rt===q&&c.stop===k&&c.wait>=0)) break; k=Math.floor(Math.random()*n); } o.stop=k; o.halt=a+(k+0.5)*0.05; o.wait=o.s>o.halt-0.25?-1:3+Math.random()*9; }
function carPut(C,o,f,min){ o.on=false; const N=C.N; for(let k=0;k<4;k++){ const p=carPick(f,min); if(p==null) return; o.ln=Math.random()<0.55?0:1; o.wait=-1; o.fwd=Math.random()<0.5; o.off=null; o.m=null; o.go=false; o.end=null; o.w=0; o.u=0;
    if(typeof p==='number'){ const R=N.R, a=trfNode(R.ea[p]).arms.get(p), b=trfNode(R.eb[p]).arms.get(p); if(!a||!b) continue; o.k=0; o.e=p; o.ln=Math.min(o.ln,trfLanes(N,p)-1); const l=trfLen(N,p), t0=o.fwd?a.trim:b.trim, t1=o.fwd?b.trim:a.trim; o.s=t0+Math.random()*Math.max(0,l-t0-t1); }
    else if(p.rt){ o.k=4; o.ln=0; o.s=Math.max(0.01,p.s+(Math.random()-0.5)*0.4); if(o.s>p.rt.W[p.rt.W.length-1][3]-0.1) continue; carStop(o,p.rt,p.o); } else { o.k=2; o.P=p.P; o.s=clamp((o.fwd?p.s:o.P.L-p.s)+Math.random(),0.1,Math.max(0.1,o.P.L-0.2)); }
    if(!trfFree(C,trfKey(o),o.s,0.06,0.06,o)) continue; o.on=true; trfPos(o,o.s); o.fx=TP[0]; o.fy=TP[1]; o.fh=TP[2]; trfPos(o,o.s+0.01); const dx=TP[0]-o.fx, dy=TP[1]-o.fy, l=Math.hypot(dx,dy)||1; o.bx=o.fx-dx/l*TRF_WB; o.by=o.fy-dy/l*TRF_WB; o.y=null; o.sl=0; o.u=trfV(o)*0.7; trfEnter(C,o); return; } }
function w3dCars(cx,cy,add){ const T=w3d.T; if(!G.rn) return null; const n=CARF_MAX, cars=[], f=carFlow(cx,cy), C={cars,f,N:trfNet(),lanes:trfNew(),box:trfNew(),mv:[],at:new Float32Array(n*16)}; for(let i=0;i<n;i++){ const o={i,on:false,v:0.88+Math.random()*0.24}; cars.push(o); if(i<f.n) carPut(C,o,f,0); }
  const cols=[0xf2f2f2,0x1f2329,0xb7bcc3,0xa1262c,0x2c4d7a,0x6c7076,0xe0e0dc,0x3b3f45], m=new T.InstancedMesh(w3dCarGeo(),w3dCarMat(),n), col=new T.Color();
  for(let i=0;i<n;i++){ col.set(cols[i%cols.length]); m.setColorAt(i,col); } m.castShadow=true; m.frustumCulled=false; add(m); C.m=m; C.col=m.instanceColor.array.slice(); C.all=[m,...trfPoles(C,add)]; return C; }

/* The roads have changed under the traffic, or the decks were laid anew for another part of town: each car finds the
   road it is on again. */
function trfAgain(C,f){ const N=C.N=trfNet(), R=N.R, old=C.R!==R; C.R=R; const deck=(o)=>{ let b=null; for(const P of N.decks) for(let k=0;k<P.length;k++){ const d=Math.hypot(P[k][0]-o.fx,P[k][1]-o.fy); if(d<0.25&&(!b||d<b.d)) b={d,P,k}; } if(!b) return false; const P=b.P, i=clamp(b.k,1,P.length-1), a=P[i-1], q=P[i], l=Math.hypot(q[0]-a[0],q[1]-a[1])||1, t=((o.fx-a[0])*(q[0]-a[0])+(o.fy-a[1])*(q[1]-a[1]))/l, u=clamp(a[3]+t,0.01,P[P.length-1][3]-0.06), fwd=(q[0]-a[0])*(o.fx-o.bx)+(q[1]-a[1])*(o.fy-o.by)>0; trfMove(o,()=>{ o.k=2; o.P=P; o.fwd=fwd; o.s=fwd?u:P[P.length-1][3]-u; }); return true; };
  trfWipe(C.lanes,0); trfWipe(C.box,0);
  for(const o of C.cars){ if(!o.on) continue; if(o.k===2||o.k===1&&o.m.to.k===2){ if(!deck(o)){ o.on=false; continue; } }
    else if(o.k===3){ const z=o.r.W[o.r.W.length-1], q=N.decks.flatMap(P=>P.ramps).find(r=>r.on===o.r.on&&r.e>=0&&Math.hypot(r.W[r.W.length-1][0]-z[0],r.W[r.W.length-1][1]-z[1])<0.05); if(!q){ o.on=false; continue; } o.r=q; o.key=trfKey(o); trfList(C.lanes,o.key).push(o); o.go=false; continue; }
    else if(o.k===4){ if(!N.fc.plans.includes(o.site)){ o.on=false; continue; } } else if(o.k===1&&!old&&o.m.to.k===0) continue;
    else if(old||o.k===1||N.fc.hide.has(o.e)){ const h=rnNearEdge(R,o.fx,o.fy,0.16,N.fc.hide); if(!h){ o.on=false; continue; } const a=R.ea[h.e], b=R.eb[h.e], fwd=(R.x[b]-R.x[a])*(o.fx-o.bx)+(R.y[b]-R.y[a])*(o.fy-o.by)>0; trfMove(o,()=>{ o.k=0; o.e=h.e; o.fwd=fwd; o.ln=Math.min(o.ln,trfLanes(N,h.e)-1); o.s=(fwd?h.t:1-h.t)*trfLen(N,h.e); }); }
    if(o.k===0) o.ln=Math.min(o.ln,trfLanes(N,o.e)-1); trfEnter(C,o); if(o.k===0&&!o.m) o.on=false; }
  C.f=null; C.sg=null; }
function w3dCarsTick(dt){ const C=w3d.cars; if(!C||!G.rn) return; const T=w3d.T, A=w3dCarsTick.A||(w3dCarsTick.A={M:new T.Matrix4(),Q:new T.Quaternion(),P:new T.Quaternion(),V:new T.Vector3(),U:new T.Vector3(0,1,0),Z:new T.Vector3(0,0,1),S:new T.Vector3(1,1,1)}), vp=w3d.vp||[0,0], tt=w3d.tt||0; dt=Math.min(dt,0.1);
  if(C.N!==trfNet()) trfAgain(C); if(!C.f||Math.hypot(vp[0]-C.f.x,vp[1]-C.f.y)>1.2||tt-C.f.t>6||tt<C.f.t){ C.f=carFlow(vp[0],vp[1]); C.sg=null; } const f=C.f, cars=C.cars;
  // the viewer has jumped to another part of the city: traffic is already there
  if(C.vp&&Math.hypot(vp[0]-C.vp[0],vp[1]-C.vp[1])>4){ trfWipe(C.lanes,0); trfWipe(C.box,0); for(const o of cars) o.on=false; for(let i=0;i<f.n;i++) carPut(C,cars[i],f,0); } C.vp=[vp[0],vp[1]];
  /* who is in which lane, the foremost first, and who is in or about to enter each junction */
  trfWipe(C.lanes,1500); trfWipe(C.box,400); C.mv.length=0; let n=0;
  for(const o of cars){ if(!o.on) continue; n++; if(o.off&&o.was) C.mv.push(o); else o.was=0; if(o.k===1||o.go&&o.m) trfList(C.box,o.m.n).push(o); if(o.k!==1) trfList(C.lanes,o.key=trfKey(o)).push(o); }
  for(const a of C.lanes.act) if(a.length>1) a.sort((p,q)=>q.s-p.s||p.i-q.i);
  let more=Math.min(6,f.n-n), less=n-f.n; C.tick=(C.tick||0)+1;
  const step=(o,lead)=>{ if(o.t===C.tick||!o.on) return; o.t=C.tick; const far=o.y==null?0:Math.max(Math.abs(o.fx-vp[0]),Math.abs(o.fy-vp[1]));      /* left far behind: it comes back on a road well away from the viewer, or not at all where there is less traffic */
    if(far>8||less>0&&far>4.5||o.w>45&&far>2){ if(less>0){ less--; o.on=false; } else carPut(C,o,f,CARF_FAR); return; } trfStep(C,o,lead,dt); };
  for(const o of cars) if(o.on&&o.k===1) step(o,null); for(let j=0;j<C.lanes.act.length;j++) for(let a=C.lanes.act[j], i=0;i<a.length;i++){ const l=a[i-1]; step(a[i],l&&l.on&&l.key===a[i].key&&l.s>a[i].s-1e-9?l:null); }
  for(const o of cars){ const at=o.i*16; if(!o.on){ if(more>0){ more--; carPut(C,o,f,CARF_FAR); } if(!o.on){ C.at[at+15]=0; continue; } }
    trfPos(o,o.s); let x=TP[0], y=TP[1], h=TP[2]; if(o.off){ o.offS+=o.d||0; const k=1-smooth(o.offS,0,o.offL); if(k<=0) o.off=null; else { x+=o.off[0]*k; y+=o.off[1]*k; h+=o.off[2]*k; } } o.d=0;
    const dx=x-o.bx, dy=y-o.by, l=Math.hypot(dx,dy)||1, hx=dx/l, hy=dy/l, mv=Math.hypot(x-o.fx,y-o.fy); o.fx=x; o.fy=y; o.fh=h; o.bx=x-hx*TRF_WB; o.by=y-hy*TRF_WB;      /* the back wheels are drawn along by the front: a car turns as cars do, and never slides sideways */
    const mx=x-hx*TRF_WB/2, my=y-hy*TRF_WB/2, Y=0.0005+w3dHt(mx,my)+h; if(o.y!=null&&mv>1e-6) o.sl+=(clamp((Y-o.y)/mv,-0.3,0.3)-o.sl)*Math.min(1,mv/0.03); o.y=Y;
    A.Q.setFromAxisAngle(A.U,-Math.atan2(hy,hx)); if(Math.abs(o.sl)>1e-4) A.Q.multiply(A.P.setFromAxisAngle(A.Z,Math.atan(o.sl))); A.M.compose(A.V.set(mx,Y,my),A.Q,A.S).toArray(C.at,at); }
  trfLights(C,vp); }

/* The lights themselves: a pole at the kerb by the stop line, its arm out over the lanes, three lamps side by side.
   Two draws for all of them: the poles, and the one lamp that is lit on each. */
function trfPoles(C,add){ const T=w3d.T, D=DRIVE, G0=0x3c4147, g=w3dMerge([w3dBox(0.0022,0.038,0.0022,0,0.019,0,G0),w3dBox(0.0016,0.0016,0.036,0,0.0372,D*0.018,G0),w3dBox(0.0036,0.0066,0.0186,0.001,0.0372,D*0.028,0x23272b),...[-1,0,1].map(k=>w3dBox(0.0006,0.0044,0.0044,0.0029,0.0372,D*0.028+k*0.0058,0x0d0f11))]), pm=new T.InstancedMesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:0.7}),SIG_MAX);
  const d=new T.CircleGeometry(0.0025,8); d.rotateY(Math.PI/2); const lm=new T.InstancedMesh(d,new T.MeshBasicMaterial({color:0xffffff}),SIG_MAX); lm.setColorAt(0,new T.Color(1,1,1)); for(const m of [pm,lm]){ m.count=0; m.visible=false; m.frustumCulled=false; add(m); } C.pm=pm; C.lm=lm; return [pm,lm]; }
function trfLights(C,vp){ const T=w3d.T, {pm,lm}=C, N=C.N, R=N.R; if(!C.sg){ const at=new Set(), L=[]; for(const q of C.f.L) if(typeof q[1]==='number'&&q[2]<4.2) for(const n of [R.ea[q[1]],R.eb[q[1]]]) at.add(n); for(const n of at){ const o=trfNode(n); if(o.sig) L.push([Math.hypot(o.x-vp[0],o.y-vp[1]),o]); } L.sort((a,b)=>a[0]-b[0]);
    const S=C.sg=[], M=new T.Matrix4(), Q=new T.Quaternion(), U=new T.Vector3(0,1,0), V=new T.Vector3(), I=new T.Vector3(1,1,1), ox=Math.round(vp[0]), oz=Math.round(vp[1]);
    for(const [d,o] of L) for(const a of o.all){ if(a.hi||S.length>=SIG_MAX) continue; const w=(a.c===4?ROAD_W[4]/2-0.004:ROAD_W[a.c]/2-0.014)+0.004, sd=a.trim-0.004, lf=w3d.rLift&&w3d.rLift.get(a.e), x=o.x+a.dx*sd+a.dy*w*DRIVE, z=o.y+a.dy*sd-a.dx*w*DRIVE, y=w3dHt(x,z)+(lf?lf(R.ea[a.e]===o.n?sd:a.l-sd):0), th=-Math.atan2(a.dy,a.dx), i=S.length;
      pm.setMatrixAt(i,M.compose(V.set(x-ox,y,z-oz),Q.setFromAxisAngle(U,th),I)); S.push({o,g:a.g,st:-1,x:x-ox,y:y+0.0372,z:z-oz,q:Q.clone(),dx:a.dx,dy:a.dy}); }
    for(const m of [pm,lm]){ m.count=S.length; m.visible=S.length>0; m.position.set(ox,0,oz); m.updateMatrix(); m.updateMatrixWorld(true); } pm.instanceMatrix.needsUpdate=true; }
  const B=trfLights.B||(trfLights.B={M:new T.Matrix4(),V:new T.Vector3(),I:new T.Vector3(1,1,1),c:[new T.Color(0.1,1,0.62),new T.Color(1,0.66,0.06),new T.Color(1,0.09,0.06)]}); let ch=false;
  for(let i=0;i<C.sg.length;i++){ const s=C.sg[i], st=sigAt(s.o,s.g); if(st===s.st) continue; s.st=st; ch=true; const k=DRIVE*0.028+(st-1)*0.0058; lm.setMatrixAt(i,B.M.compose(B.V.set(s.x+s.dx*0.0034-s.dy*k,s.y,s.z+s.dy*0.0034+s.dx*k),s.q,B.I)); lm.setColorAt(i,B.c[st]); }
  if(ch){ lm.instanceMatrix.needsUpdate=true; lm.instanceColor.needsUpdate=true; } }
