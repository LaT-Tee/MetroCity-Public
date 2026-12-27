/* ================= the trains that run onto a branch =================
   Some of a line's trains carry on along its branches. The line's own trains keep their times and their number, one
   every so often along the whole of it; half-way between two of them, now and then, comes one that turns off at the
   junction (or came from there). Each branch has a service for that: a record like a line's, with the stops and the
   track of the line from its end on the side the branch's trains run to (on a ring, from half-way round it) as far as
   the junction, and then those of the branch. It is no line: it is not among `lines`, nothing is counted, saved or paid
   for it. Only what shows trains knows of it: the map, the rides in the viewing mode, and the 3D view.
   own: the branch it is for; root: its line; at: where each stop of the line, of the branches on the way and of its own
   branch comes in it (-1: it does not); dir: which way along the track it leaves from its trains run; sv: their times. */
function trainLines(){ const c=trainLines; if(c.v===netVersion&&c.of===lines&&c.n===lines.length) return c.r; c.v=netVersion; c.of=lines; c.n=lines.length;
  if(!lines.some(L=>L.br)) return c.r=lines;
  const pool=c.pool||(c.pool=new Map()), by=new Map(), out=[];
  const make=L=>{ if(by.has(L)) return by.get(L); by.set(L,null); const R=brRoot(L), q=L.stops.length>1&&R!==L?brThru(L):null, P=q&&lineById(q.b); if(!P) return null; ensurePaths(P); ensurePaths(L);
    let ids, paths, at={}, turn=null; const kj=P.stops.indexOf(q.st);
    if(P.br){ const U=make(P); if(!U) return null; const j=U.at[P.id][kj]; ids=U.stops.slice(0,j+1); paths=U.paths.slice(0,j); turn=U.turn; for(const id in U.at) at[id]=U.at[id].map(k=>k<=j?k:-1); }
    else { const n=P.stops.length, d=q.dir, a=new Array(n).fill(-1), K=i=>((kj+d*i)%n+n)%n; let m=d>0?n-1-kj:kj;
      if(P.loop){ const seg=P.paths.map(plen), half=seg.reduce((x,y)=>x+y,0)/2; let u=0; for(m=0;m<n-1&&u<half;m++) u+=seg[d>0?K(m):K(m+1)]; }
      ids=[]; paths=[]; for(let i=m;i>=0;i--){ a[K(i)]=ids.length; ids.push(P.stops[K(i)]); if(i) paths.push(d>0?P.paths[K(i-1)].slice().reverse():P.paths[K(i)]); } at[P.id]=a; turn=[K(m),d,kj]; }
    at[L.id]=L.stops.map((_,i)=>ids.length-1+i); ids.push(...L.stops.slice(1)); paths.push(...L.paths);
    let S=pool.get(L.id); if(!S||S.own!==L||S.root!==R){ S={id:'~'+L.id,own:L,root:R,loop:false,get num(){ return R.num; },get ci(){ return R.ci; },get col(){ return R.col; },get kind(){ return R.kind; },get nm(){ return R.nm; }}; pool.set(L.id,S); }
    S._sc=S._tg=null; S.stops=ids; S.paths=paths; S.at=at; S.turn=turn; S.up=P; S.dir=q.dir; S.sv=null; by.set(L,S); out.push(S); return S; };
  for(const L of lines) if(L.br) make(L);
  for(const R of new Set(out.map(S=>S.root))){ const D=stopCum(R), len=D[D.length-1], SS=out.filter(S=>S.root===R); svcPlan(R,SS,Math.max(2,Math.round(len/16)),D,stopCum).forEach((v,i)=>{ SS[i].sv=v; }); }
  for(const id of [...pool.keys()]) if(!lineById(id)) pool.delete(id);
  return c.r=[...lines.filter(L=>!by.get(L)),...out]; }
// the record whose trains run on this line: a branch's service for a branch
function trainOf(L){ return L&&L.br?trainLines().find(S=>S.own===L)||L:L; }
/* The times. n: how many trains the line itself has, one every H; D: when (in seconds, or on the map in cells run) one of
   them that starts at the first stop leaves each stop; of(S): the same for a service, counted from its own first stop.
   A train of the line passes a stop at D there and, going back, at -D there, always give or take a whole number of H. A
   service's trains leave their first stop, and pass every other on the way out and back, half an H after such a time, so
   none of them comes near one of the line's, on whichever side; they wait at the branch's end until that is so again.
   (On a ring they turn round at a stop where the ring's own trains go by, and may have to wait there for the gap on the
   other track. If that would be nearly a whole H, they run a little off the middle of the gaps, and it is a short wait.)
   Only every q-th of those gaps is taken by one service: r says which, so that two services never want the same. */
function svcPlan(R,SS,n,D,of){ const N=D.length-1, per=R.loop?D[N]:2*D[N], H=R.loop?per/((n+1)>>1):per/n, mod=(x,m)=>{ const r=((x%m)+m)%m; return m-r<1e-6*m?0:r; }, m=SS.length, E=[];
  SS.forEach((S,i)=>{ const d=of(S), [kT,dir,kJ]=S.turn, n0=R.stops.length, p0=R.loop?(dir>0?-D[kT]:D[kT]):(dir>0?D[N]:0), sh=mod(2*p0,H)>0.75*H?H/8:0, phi=p0+sh, wT=mod(2*phi,H), e=new Map(); for(let j=0;j+1<S.stops.length;j++){ e.set(S.stops[j]+'>'+S.stops[j+1],phi+d[j]); e.set(S.stops[j+1]+'>'+S.stops[j],phi-wT-d[j+1]); }
    // (and one stretch further along the line at both ends of its part of it: nor may two of them stand at one platform there at the same time)
    const far=(k,g,t0,t1)=>{ const x=R.loop?(k+g+n0)%n0:k+g; if(x<0||x>=n0) return; const w=Math.abs(D[Math.max(k,k+g)]-D[Math.min(k,k+g)])||Math.abs(D[N]-D[N-1]); e.set(R.stops[k]+'>'+R.stops[x],t0); e.set(R.stops[x]+'>'+R.stops[k],t1-w); };
    const dJ=d[S.at[R.id][kJ]]; far(kJ,-dir,phi+dJ,phi-wT-dJ); if(R.loop) far(kT,dir,phi-wT,phi); E.push({S,phi,wT,e,len:d[d.length-1]}); });
  // by how many gaps two services must not differ: on every stretch they share, each way
  const no=E.map((a,i)=>E.slice(0,i).map(b=>{ const s=new Set(); for(const [k,t] of a.e) if(b.e.has(k)) s.add(Math.round((b.e.get(k)-t)/H)); return [...s]; })), r=[];
  let q=Math.max(2,m)-1; const place=i=>{ if(i===m) return true; for(let k=0;k<q;k++) if(no[i].every((s,l)=>s.every(c=>((k-r[l]-c)%q+q)%q!==0))){ r[i]=k; if(place(i+1)) return true; } return false; };
  while(++q<=16&&!place(0)); if(q>16){ q=Math.max(2,m); for(let i=0;i<m;i++) r[i]=i; }
  return E.map((a,i)=>{ const c=Math.max(1,Math.ceil((2*a.len+a.wT)/(q*H)-1e-9)); return {n:c,gap:q*H,off:a.phi+(r[i]+0.5)*H,C:c*q*H,len:a.len,wE:c*q*H-2*a.len-a.wT,wT:a.wT,H}; }); }
// where a service's k-th train is and which way it is going (it changes to the other track half-way through its wait)
function svcU(v,run,k){ const p=((run-v.off-k*v.gap)%v.C+v.C)%v.C, a=p-v.len, b=a-v.wE-v.len; return a<=0?[p,1]:a<v.wE?[v.len,a<v.wE/2?1:-1]:b<0?[-b,-1]:[0,b<v.wT/2?-1:1]; }
// one ride along these stretches ({L,ks}) without changing, if a train of a branch runs all that way
function svcRide(segs){ for(const S of trainLines()){ if(!S.own) continue; const ks=[]; let ok=true;
    for(const r of segs){ const a=S.at[r.L.id]; if(!a){ ok=false; break; } for(const k of r.ks){ const j=a[k]; if(!(j>=0)) ok=false; else if(ks[ks.length-1]!==j) ks.push(j); } }
    if(ok&&ks.length>1&&ks.every((k,i)=>i<2||k>ks[i-1]===ks[1]>ks[0])) return {L:S,ks}; } return null; }
