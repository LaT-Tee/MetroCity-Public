/* ---------- roads above the ground: where they go up, and where they come down (3D only) ----------
   Elevated expressways. Through the dense centre an expressway runs on a viaduct high enough to clear the metro's viaducts and
   their wires; lesser streets that meet it stay on the ground and pass beneath. It is laid out along whole roads, for the whole
   map at once: where a stretch can stand (dense town, no water, no landmark, and well clear of every metro station: platforms,
   canopy and hall, not only the track), and at each end of it the nearest place where a full ramp fits: straight down onto the
   road it stands over, no street crossing where it is low, nothing in its way, and road enough left beyond its foot for the
   traffic to go on. Where there is no such place the expressway stays on the ground: no deck ever ends in the air, at a dead end
   or against a building. The same answer serves the picture, the ground's paint and the traffic. */
const EL_RAMP=1.6, EL_HW=0.064;
// what a raised road must keep clear of: the metro's tracks above the ground and the stations' buildings, by area
function w3dClearBins(){ const S=w3d.stSpots, K=w3d.clrB; if(K&&K.S===S&&K.v===netVersion) return K; const m=new Map(), put=(x,z,q)=>{ const k=Math.floor(z)*4096+Math.floor(x); let a=m.get(k); if(!a) m.set(k,a=[]); a.push(q); };
  for(const L of lines){ const P=L._p3; if(!P||L.stops.length<2) continue; for(let v=1;v<P.pts.length;v++){ const a=P.pts[v-1], b=P.pts[v], n=Math.max(1,Math.ceil(dist(a[0],a[1],b[0],b[1])/0.1)); for(let k=0;k<n;k++){ const y=lerp(P.Y[v-1],P.Y[v],k/n); if(y<-0.03) continue; const x=lerp(a[0],b[0],k/n), z=lerp(a[1],b[1],k/n); put(x,z,[x,z,y]); } } }
  for(const s of S||[]){ const r=Math.hypot(s.len/2,s.half); for(let j=Math.floor(s.y-r);j<=Math.floor(s.y+r);j++) for(let i=Math.floor(s.x-r);i<=Math.floor(s.x+r);i++) put(i,j,s); }
  return w3d.clrB={S,v:netVersion,m}; }
// would a road hw to either side of (x,z), with its underside at lo and its traffic's roofs at hi, run into any of it?
function w3dClearHit(x,z,hw,lo,hi){ const m=w3dClearBins().m, gx=Math.floor(x), gz=Math.floor(z); for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){ const a=m.get((gz+j)*4096+gx+i); if(!a) continue; for(const q of a){
      if(q.half==null){ if(q[2]+0.05>lo&&q[2]-0.03<hi&&Math.abs(q[0]-x)<0.2&&Math.abs(q[1]-z)<0.2&&Math.hypot(q[0]-x,q[1]-z)<hw+DECK+0.02) return true; continue; }
      const dx=x-q.x, dz=z-q.y; if(Math.abs(dx*q.hx+dz*q.hy)>q.len/2+hw+0.02||Math.abs(-dx*q.hy+dz*q.hx)>q.half+hw+(q.pf?0:0.01)) continue; if(q.pf?hi>q.h-0.105:q.h>lo) return true; } } return false; }
const elY=(d,s)=>s<=d.f0||s>=d.f1?0:W3D_EXH*Math.min(smooth(s,d.f0,d.f0+EL_RAMP),1-smooth(s,d.f1-EL_RAMP,d.f1));
// (worked out a little at a time where that can be waited for: w3dElevG; at once otherwise)
function w3dElev(){ const it=w3dElevG(); let r; while(!(r=it.next()).done); return r.value; }
function* w3dElevG(){ const sl=w3dSlicer(), Rn=G.rn, hid=fcAll().hide, K=w3d.elev, yr=Math.floor(months/12); if(K&&K.R===Rn&&K.ver===Rn.ver&&K.hid===hid&&K.S===w3d.stSpots&&K.v===netVersion&&K.yr===yr&&K.st===G.stage) return K;
  const E={R:Rn,ver:Rn.ver,hid,S:w3d.stSpots,v:netVersion,yr,st:G.stage,up:new Set(),hi:new Map(),decks:[],on:new Map()};
  const at4=new Map(), other=(e,n)=>Rn.ea[e]===n?Rn.eb[e]:Rn.ea[e], adj=n=>hid.size?Rn.adj[n].filter(f=>!hid.has(f)):Rn.adj[n]; for(let e=0;e<Rn.ea.length;e++){ if(Rn.ec[e]<4||hid.has(e)) continue; for(const n of [Rn.ea[e],Rn.eb[e]]) rnPut(at4,n,e); }
  // which piece goes on into which at each junction: the two that run most nearly straight through it, then the next two
  const dir=(n,f)=>{ const o=other(f,n), l=Math.hypot(Rn.x[o]-Rn.x[n],Rn.y[o]-Rn.y[n])||1; return [(Rn.x[o]-Rn.x[n])/l,(Rn.y[o]-Rn.y[n])/l]; }, nxt=new Map();
  for(const [n,l0] of at4){ const l=l0.slice(); while(l.length>1){ let b=null; for(let i=0;i<l.length;i++) for(let j=i+1;j<l.length;j++){ const p=dir(n,l[i]), q=dir(n,l[j]), c=p[0]*q[0]+p[1]*q[1]; if(!b||c<b[0]) b=[c,l[i],l[j]]; } if(b[0]>-0.1) break; nxt.set(b[1]*2+(Rn.ea[b[1]]===n?0:1),b[2]); nxt.set(b[2]*2+(Rn.ea[b[2]]===n?0:1),b[1]); l.splice(l.indexOf(b[1]),1); l.splice(l.indexOf(b[2]),1); } }
  const go=(e,n)=>nxt.get(e*2+(Rn.ea[e]===n?0:1)), used=new Set(), paths=[];
  for(const l of at4.values()) for(const e0 of l){ if(used.has(e0)) continue; let e=e0, n=Rn.ea[e0], g=0; for(;;){ const f=go(e,n); if(f==null||f===e0||used.has(f)||g++>4000) break; e=f; n=other(f,n); }
    const N=[n], Es=[]; let cur=n; while(e!=null&&!used.has(e)){ used.add(e); Es.push(e); cur=other(e,cur); N.push(cur); e=go(e,cur); }
    const s=[0]; for(let k=1;k<N.length;k++) s.push(s[k-1]+Math.hypot(Rn.x[N[k]]-Rn.x[N[k-1]],Rn.y[N[k]]-Rn.y[N[k-1]])); paths.push({N,Es,s,L:s[s.length-1]}); }
  paths.sort((a,b)=>b.L-a.L||a.N[0]-b.N[0]); const taken=new Set();      /* junctions a deck already passes over */
  for(const p of paths){ if(p.L<4) continue; if(sl()){ yield; sl.r(); } const {N,Es,s,L}=p, seenN=new Set(); let k=1; const pt=u=>{ while(k<N.length-1&&s[k]<u) k++; while(k>1&&s[k-1]>u) k--; const f=clamp((u-s[k-1])/((s[k]-s[k-1])||1),0,1); return [lerp(Rn.x[N[k-1]],Rn.x[N[k]],f),lerp(Rn.y[N[k-1]],Rn.y[N[k]],f)]; };
    const cr=[], tk=[]; N.forEach((n,i)=>{ if(adj(n).length>2||i&&i<N.length-1&&seenN.has(n)) cr.push(s[i]); if(taken.has(n)||seenN.has(n)) tk.push(s[i]); seenN.add(n); }); const nearOf=(a,u,r)=>a.some(v=>Math.abs(v-u)<r);
    const ST=0.1, M=Math.floor(L/ST), W1=[]; for(let i=0;i<=M;i++){ const [x,z]=pt(i*ST), ci=clamp(Math.round(z),0,H-1)*W+clamp(Math.round(x),0,W-1); if(!(i&31)&&sl()){ yield; sl.r(); } W1.push(!(waterSD(x,z)>0.4)||keepAt(x,z,0.4)||(G.air&&G.air[ci])||nearOf(tk,i*ST,0.4)||w3dClearHit(x,z,EL_HW,W3D_EXH-0.01,W3D_EXH+0.035)?0:G.D[ci]>0.7?2:1); }      /* 0: a deck cannot stand here, 1: it could, 2: and the town is dense */
    const runs=[]; for(let i=0;i<=M;i++){ if(W1[i]<2) continue; const r=runs[runs.length-1]; let j=r?r[1]+1:0; while(r&&j<i&&W1[j]) j++; if(r&&j===i&&i-r[1]<=30) r[1]=i; else runs.push([i,i]); }      /* (a short gap in the town is not worth coming down for) */
    // a whole ramp with its foot at f, climbing in direction g: is there room for it?
    const fits=(f,g)=>{ const back=g>0?f:L-f, end=g>0?N[0]:N[N.length-1]; if(back<(adj(end).length<2?0.6:0.25)) return false; for(let d=-0.15;d<=EL_RAMP+0.001;d+=ST){ const u=f+g*d, y=W3D_EXH*smooth(d,0,EL_RAMP), [x,z]=pt(u); if(u<0||u>L) return false; if(y<0.056&&nearOf(cr,u,0.24)) return false; if(nearOf(tk,u,0.4)) return false; if(d<0.9&&(waterSD(x,z)<1.1||railDist(x,z)<1.15||keepAt(x,z,0.15))) return false; if(waterSD(x,z)<0.35||(G.air&&G.air[clamp(Math.round(z),0,H-1)*W+clamp(Math.round(x),0,W-1)])) return false; if(y>0.002&&w3dClearHit(x,z,EL_HW,y-0.01,y+0.035)) return false; } return true; };
    let last=-1; for(const [a,b] of runs){ if((b-a)*ST<1.6) continue; let f0=null, f1=null; for(let t=a;t<=b;t++) if((t&15)||!sl()||(yield,sl.r(),1)) if(fits(t*ST-EL_RAMP,1)){ f0=t*ST-EL_RAMP; break; } if(f0==null) continue; for(let t=b;t>=a;t--) if((t&15)||!sl()||(yield,sl.r(),1)) if(fits(t*ST+EL_RAMP,-1)){ f1=t*ST+EL_RAMP; break; } if(f1==null||f1-f0<2*EL_RAMP+1.6) continue;
      let i0=0, i1=N.length-1; while(s[i0+1]<=f0) i0++; while(s[i1-1]>=f1) i1--; if(i0<last) continue; last=i1;
      const o=s[i0], d={f0:f0-o,f1:f1-o,L:s[i1]-o,nodes:N.slice(i0,i1+1),s:s.slice(i0,i1+1).map(v=>v-o)}; E.decks.push(d);
      for(let i=i0;i<i1;i++){ E.up.add(Es[i]); E.on.set(Es[i],[d,s[i]-o,s[i+1]-o,N[i]]); } for(let i=i0;i<=i1;i++){ const y=elY(d,s[i]-o); E.hi.set(N[i],Math.max(E.hi.get(N[i])||0,y)); if(y>0) taken.add(N[i]); } } }
  return w3d.elev=E; }
// how high the deck stands over a street, t of the way from the street's first junction to its second
function w3dDeckOver(E,e,t){ const q=E&&E.on.get(e); return q?elY(q[0],lerp(q[1],q[2],E.R.ea[e]===q[3]?t:1-t)):0; }
// the line of a deck: along its road, the corners eased (close to them only, so it never strays from the road it stands over): [x, z, how far along]
function w3dDeckLine(d){ const R=G.rn, C=d.nodes.map((n,k)=>[R.x[n],R.y[n],d.s[k]]); let P=[C[0]]; const mix=(a,b,f)=>[lerp(a[0],b[0],f),lerp(a[1],b[1],f),lerp(a[2],b[2],f)];
  for(let k=1;k<C.length;k++){ const a=C[k-1], b=C[k], l=b[2]-a[2]; if(l>0.02){ if(k>1) P.push(mix(a,b,Math.min(0.5,0.3/l))); if(k<C.length-1&&l>0.6) P.push(mix(b,a,0.3/l)); } P.push(b); }
  for(let it=0;it<2;it++){ const Q=[P[0]]; for(let k=0;k<P.length-1;k++) Q.push(mix(P[k],P[k+1],0.25),mix(P[k],P[k+1],0.75)); Q.push(P[P.length-1]); P=Q; }
  const o=[P[0]]; for(let k=1;k<P.length;k++){ const a=P[k-1], b=P[k], m=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/0.1)); for(let q=1;q<=m;q++) o.push(mix(a,b,q/m)); } return o; }
/* The foot of a ramp is not a slab let into the road: it stands on earth between two retaining walls, from where it leaves
   the street until there is room beneath it, with a face of concrete across there. pts: along the ramp, each with its height. */
function w3dRampFoot(pts,hw){ const T=w3d.T, pos=[], idx=[]; for(let i=0;i<pts.length;i++){ const a=pts[Math.max(0,i-1)], b=pts[Math.min(pts.length-1,i+1)], l=Math.hypot(b[0]-a[0],b[1]-a[1])||1, nx=-(b[1]-a[1])/l*hw, nz=(b[0]-a[0])/l*hw, [x,z,y,g]=pts[i]; pos.push(x+nx,y,z+nz, x+nx,g-0.004,z+nz, x-nx,y,z-nz, x-nx,g-0.004,z-nz); }
  for(let i=0;i<pts.length-1;i++){ const o=i*4, q=o+4; idx.push(o,o+1,q, q,o+1,q+1, o+2,q+2,o+3, q+2,q+3,o+3); } { const o=(pts.length-1)*4; idx.push(o,o+1,o+2, o+2,o+1,o+3, o,o+2,o+1, o+2,o+3,o+1); }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx); const h=g.toNonIndexed(); h.computeVertexNormals(); h.setIndex(Array.from({length:idx.length},(_,k)=>k)); return h; }

/* Streets that rise: onto a bridge over water, or over the railway where it is itself on a bridge. The rise is spread along the
   streets, whichever way they go on from there and over as many short pieces as it takes, falling evenly to the ground within
   `ramp` cells; so wherever streets meet, all of them are at one height, and one that ends is down on the ground by its end.
   seeds: [junction, height, how far from there it begins to fall]. Gives each junction reached [height at the source, distance fallen]. */
function w3dRise(seeds,edges,ramp){ const R=G.rn, S=new Map(), h=q=>q[0]*(1-smooth(q[1],0,ramp)), todo=[]; const put=(n,q)=>{ const v=h(q); if(v<0.0012) return; const o=S.get(n); if(o&&h(o)>=v-1e-6) return; S.set(n,q); todo.push([v,n,q]); }; for(const [n,lev,d] of seeds) put(n,[lev,d]);
  while(todo.length){ let b=0; for(let k=1;k<todo.length;k++) if(todo[k][0]>todo[b][0]) b=k; const [,n,q]=todo[b]; todo[b]=todo[todo.length-1]; todo.pop(); if(S.get(n)!==q) continue; for(const e of R.adj[n]){ if(!edges.has(e)) continue; const m=R.ea[e]===n?R.eb[e]:R.ea[e]; put(m,[q[0],q[1]+Math.hypot(R.x[m]-R.x[n],R.y[m]-R.y[n])]); } }
  return S; }
