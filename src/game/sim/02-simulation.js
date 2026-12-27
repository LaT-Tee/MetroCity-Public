/* ================= simulation ================= */
/* The main-line railway as part of the network: its stations open on the map, in order along the track. Trains are
   fast but few. A trip by train alone is not a metro trip and is not counted: the railway carries someone between two
   metro stations near its own (a change on foot), or from the metro on to a station they walk from, or the other way. */
function railNet(){ if(railNet.off||!G||!G.rail||G.rail.length<2||!G.fac||!G.fac.station) return [];
  const F=[G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')], key=F.map(f=>f.x.toFixed(1)+','+f.y.toFixed(1)).join('|')+'#'+(G.bounds||[]).join(',');
  if(railNet.G===G&&railNet.key===key) return railNet.res;
  if(railNet.G!==G){ const R=G.rail, arc=new Float64Array(R.length); for(let k=1;k<R.length;k++) arc[k]=arc[k-1]+dist(R[k-1][0],R[k-1][1],R[k][0],R[k][1]); railNet.arc=arc; }
  const out=[];
  for(const f of F){ if(!inB(f.x,f.y,0)) continue; let bk=-1, bd=6; for(let k=0;k<G.rail.length;k++){ const d=dist(G.rail[k][0],G.rail[k][1],f.x,f.y); if(d<bd){ bd=d; bk=k; } }
    if(bk<0) continue; const s=railNet.arc[bk]; if(out.some(o=>Math.abs(o.s-s)<2)) continue; out.push({x:f.x,y:f.y,s}); }
  out.sort((a,b)=>a.s-b.s); if(out.length<2) out.length=0;      /* one station alone carries nobody anywhere */
  railNet.G=G; railNet.key=key; railNet.res=out; return out; }
function buildGraph(){
  const S=stations.length, idx=new Map(); stations.forEach((s,i)=>idx.set(s.id,i));
  const nodes=[], adj=[], plat=new Map(), TR=throughRunning();
  for(let i=0;i<S;i++){ nodes.push({st:i,line:-1}); adj.push([]); }
  const RL=railNet(), RS=RL.length; let RX=0;      // railway stations come right after the metro stations: node S+r
  for(let r=0;r<RS;r++){ nodes.push({st:-1,line:-1,rail:r}); adj.push([]); }
  for(let r=0;r+1<RS;r++){ const tt=(RL[r+1].s-RL[r].s)/RAIL_V+RAIL_DWELL; adj[S+r].push([S+r+1,tt]); adj[S+r+1].push([S+r,tt]); }
  for(let i=0;i<S;i++) for(let r=0;r<RS;r++) if(dist(stations[i].x,stations[i].y,RL[r].x,RL[r].y)<RAIL_XR){ adj[i].push([S+r,RAIL_XFER+RAIL_WAIT]); adj[S+r].push([i,RAIL_XFER]); RX++; }
  lines.forEach((L,li)=>{
    if(L.stops.length<2) return; ensurePaths(L);
    const ids=L.stops.map((id,k)=>{ const q=nodes.length; nodes.push({st:idx.get(id),line:li,k}); adj.push([]); return q; }); plat.set(L.id,ids);
    // trains come twice as often on track shared with another line
    ids.forEach((q,k)=>{ const hub=nodes[q].st; adj[hub].push([q,lineWait(L)*(TR.shared.has(L.id+'@'+L.stops[k])?0.65:1)]); adj[q].push([hub,ALIGHT]); });
    for(let k=0;k<segCount(L);k++){ const a=ids[k], b=ids[(k+1)%ids.length]; const tt=plen(L.paths[k])/lineV(L)+lineDwell(L); adj[a].push([b,tt]); adj[b].push([a,tt]); }
    // faster services: own platform nodes, longer headways, skip the smaller stops
    if(L.svc&&L.xs&&!L.loop){ const seg=L.paths.map(p=>plen(p)/METRO_V);
      L.xs.forEach((sids,ti)=>{ const tr=ti+1, pos=sids.map(id=>L.stops.indexOf(id));
        const q=sids.map((id,j)=>{ const v=nodes.length; nodes.push({st:idx.get(id),line:li,k:pos[j],svc:tr}); adj.push([]); const hub=idx.get(id); adj[hub].push([v,SVC_WAIT[tr]]); adj[v].push([hub,ALIGHT]); return v; });
        for(let j=0;j<q.length-1;j++){ let run=0; for(let k=pos[j];k<pos[j+1];k++) run+=seg[k]; const tt=run/SVC_SPEED[tr]+DWELL; adj[q[j]].push([q[j+1],tt]); adj[q[j+1]].push([q[j],tt]); } }); }
  });
  // through-running: a train reaching the end of one line carries on along the other, so nobody has to change
  for(const t of TR.thru){ const A=lineById(t.a), B=lineById(t.b), pa=plat.get(t.a), pb=plat.get(t.b); if(!A||!B||!pa||!pb) continue;
    const u=pa[A.stops.indexOf(t.st)], v=pb[B.stops.indexOf(t.next)], kb=B.stops.indexOf(t.st), seg=t.dir>0?kb:(kb-1+B.stops.length)%B.stops.length;
    if(u==null||v==null||!B.paths[seg]) continue; const tt=plen(B.paths[seg])/lineV(B)+lineDwell(B); adj[u].push([v,tt]); adj[v].push([u,tt]); }
  // shared track: changing between the two lines is across the platform
  for(const k of TR.pairs){ const [ia,ib,id]=k; const pa=plat.get(ia), pb=plat.get(ib), A=lineById(ia), B=lineById(ib); if(!pa||!pb) continue;
    const u=pa[A.stops.indexOf(id)], v=pb[B.stops.indexOf(id)]; if(u==null||v==null) continue; adj[u].push([v,XFER_CROSS]); adj[v].push([u,XFER_CROSS]); }
  return {S,RS,RX,nodes,adj};
}
/* Through-running (直通运转), found automatically:
   - shared track: two lines with consecutive stops in common run on the same track there;
   - through service: where a line ends at a station of another line and the other line carries on roughly the same way,
     its trains continue onto that line (the way subway lines run through onto suburban railways). */
function throughRunning(){
  const key=lines.map(L=>L.id+':'+L.stops.join('.')+(L.loop?'o':'')+(L.br?'b'+L.br:'')).join('|')+'#'+stations.length;
  if(throughRunning.key===key) return throughRunning.res;
  const built=lines.filter(L=>L.stops.length>=2), shared=new Set(), pairs=[], thru=[], adjOf=(L,id)=>{ const k=L.stops.indexOf(id), n=L.stops.length, o=[]; if(k<0) return o; if(k>0||L.loop) o.push(L.stops[(k-1+n)%n]); if(k<n-1||L.loop) o.push(L.stops[(k+1)%n]); return o; };
  for(let i=0;i<built.length;i++) for(let j=i+1;j<built.length;j++){ const A=built[i], B=built[j];
    for(const id of A.stops){ if(!B.stops.includes(id)) continue; const na=adjOf(A,id), nb=adjOf(B,id); if(!na.some(x=>nb.includes(x))) continue;
      if(lineKey(A)!==lineKey(B)){ shared.add(A.id+'@'+id); shared.add(B.id+'@'+id); } pairs.push([A.id,B.id,id]); } }      /* (a line and its own branch side by side are still one line's trains) */
  for(const A of built){ if(A.loop) continue;
    for(const end of [0,1]){ const n=A.stops.length, st=end?A.stops[n-1]:A.stops[0], pr=end?A.stops[n-2]:A.stops[1], s=stById(st), p=stById(pr); if(!s||!p) continue;
      if(A.br&&!end){ const q=brThru(A); if(q) thru.push(q); continue; }      /* a branch's trains run on along its own line */
      let best=null;
      for(const B of built){ if(B===A) continue; const kb=B.stops.indexOf(st); if(kb<0) continue;
        for(const dir of [1,-1]){ let kn=kb+dir; if(B.loop) kn=(kn+B.stops.length)%B.stops.length; else if(kn<0||kn>=B.stops.length) continue;
          const nx=B.stops[kn], q=stById(nx); if(!q||A.stops.includes(nx)) continue;
          const c=((s.x-p.x)*(q.x-s.x)+(s.y-p.y)*(q.y-s.y))/((dist(p.x,p.y,s.x,s.y)||1)*(dist(s.x,s.y,q.x,q.y)||1));
          if(c>=0.35&&(!best||c>best.c)) best={a:A.id,b:B.id,st,next:nx,dir,c}; } }
      if(best) thru.push(best); } }
  throughRunning.key=key; throughRunning.res={shared,pairs,thru}; return throughRunning.res;
}
// compact adjacency (CSR) + typed binary heap: no per-edge allocations
function toCSR(adj){ const V=adj.length; let m=0; for(const a of adj) m+=a.length; const off=new Int32Array(V+1), to=new Int32Array(m), w=new Float32Array(m); let k=0;
  for(let u=0;u<V;u++){ off[u]=k; for(const e of adj[u]){ to[k]=e[0]; w[k]=e[1]; k++; } } off[V]=k; return {V,off,to,w}; }
const HPQ={k:new Float64Array(4096),v:new Int32Array(4096),n:0};
function hqPush(key,v,H){ H=H||HPQ; if(H.n>=H.k.length){ const k2=new Float64Array(H.k.length*2), v2=new Int32Array(H.k.length*2); k2.set(H.k); v2.set(H.v); H.k=k2; H.v=v2; }
  let i=H.n++; const K=H.k, Vv=H.v; while(i>0){ const p=(i-1)>>1; if(K[p]<=key) break; K[i]=K[p]; Vv[i]=Vv[p]; i=p; } K[i]=key; Vv[i]=v; }
function hqPop(H){ H=H||HPQ; const K=H.k, Vv=H.v, top=Vv[0], lk=K[--H.n], lv=Vv[H.n]; let i=0;
  for(;;){ const l=2*i+1; if(l>=H.n) break; let m=l; if(l+1<H.n&&K[l+1]<K[l]) m=l+1; if(K[m]>=lk) break; K[i]=K[m]; Vv[i]=Vv[m]; i=m; } K[i]=lk; Vv[i]=lv; return top; }
/* Shortest paths that ride the metro somewhere: each node twice, before and after the first metro train (lm marks the
   metro's own nodes). d: the quickest way to each node by any means (what the "what if" sums and reach use); dm: the
   quickest that rides the metro (a commuter's choice); pv: over both layers (spPath reads it). Only needed once the
   railway joins the metro: until then every way between two stations rides it and plain dijkstra gives the same. */
function dijkstraM(g,src){
  const V=g.V, d2=new Float64Array(2*V).fill(Infinity), pv=new Int32Array(2*V).fill(-1), done=new Uint8Array(2*V), off=g.off, to=g.to, w=g.w, lm=g.lm; d2[src]=0; HPQ.n=0; hqPush(0,src);
  while(HPQ.n){ const s=hqPop(); if(done[s]) continue; done[s]=1; const L=s>=V?1:0, u=s-L*V, du=d2[s];
    for(let k=off[u];k<off[u+1];k++){ const v=to[k], t=v+((L|lm[v])?V:0), nd=du+w[k]; if(nd<d2[t]){ d2[t]=nd; pv[t]=s; hqPush(nd,t); } } }
  const d=new Float64Array(V), dm=d2.subarray(V); for(let v=0;v<V;v++) d[v]=Math.min(d2[v],d2[V+v]);
  return {d,dm,pv,L:1};
}
// the nodes of the trip from origin o to node t (riding the metro, when the paths were found by dijkstraM), first to last
function spPath(o,t,arr){ arr=arr||runSim.sp; const q=arr&&arr[o]; if(!q) return null; const V=q.d.length, seq=[]; let u=q.L?t+V:t, g=0;
  while(u!==-1&&g++<1600){ seq.push(q.L?u%V:u); if(u===o) break; u=q.pv[u]; } if(u!==o) return null; return seq.reverse(); }
function dijkstra(g,src){
  if(!g.off) g=toCSR(g); const V=g.V, d=new Float64Array(V).fill(Infinity), pv=new Int32Array(V).fill(-1), done=new Uint8Array(V), off=g.off, to=g.to, w=g.w; d[src]=0; HPQ.n=0; hqPush(0,src);
  while(HPQ.n){ const u=hqPop(); if(done[u]) continue; done[u]=1; const du=d[u]; for(let k=off[u];k<off[u+1];k++){ const v=to[k], nd=du+w[k]; if(nd<d[v]){ d[v]=nd; pv[v]=u; hqPush(nd,v); } } }
  return {d,pv};
}
// the quickest a commute could ever be by rail: walk to a station and wait, then ride a straight line with few stops
function idealRail(d,metroOnly){ return metroOnly?6+d*(1.1/METRO_V+DWELL/7.5):7+d*(1.08/RAPID_V+RAPID_DWELL/14); }
function isFar(a){ const fk=a.hx*1e6+a.hy*1e3+a.wx+a.wy*1e-3; if(a._fk!==fk){ a._fk=fk; a._far=idealRail(dist(a.hx,a.hy,a.wx,a.wy))>FAR_MIN; } return a._far; }
// the whole measurement in one go (new city, tests); during play it runs as runSimGen, a slice at a time between frames
// how likely someone takes the metro on the metro alone (a trip with a train in it read as if the railway weren't there):
// the advice and the flows look at what the metro itself still lacks, the railway's few trains being full soon enough
function metroP(a){ return a.rl?(isFinite(a.tmN)?1/(1+Math.exp((a.tmN-a.tr)/3.5)):0):a.p; }
function runSim(){ const g=runSimGen(); let r; while(!(r=g.next()).done); return r.value; }
function* runSimGen(){
  refreshExpress();
  // travel times through the network only change when the network does: reuse all shortest paths month to month
  const gsig=railNet().map(r=>Math.round(r.s)).join(',')+'@'+stations.length+'#'+lines.map(L=>L.id+':'+L.stops.join('.')+':'+(L.loop?1:0)+':'+(L.kind||'')+':'+(L.svc||0)+':'+(L.xs?L.xs.map(x=>x.join('.')).join('/'):'')+':'+Math.round(lineLength(L)*100)+(L.br?'b'+L.br:'')).join('|');
  let gr, sp;
  if(runSim.gsig===gsig&&runSim.sp){ gr=runSim.gr; sp=runSim.sp; }
  else { gr=buildGraph(); const csr=toCSR(gr.adj); sp=[];
    if(gr.RX){ csr.lm=new Uint8Array(csr.V); gr.nodes.forEach((n,i)=>{ if(n.line>=0) csr.lm[i]=1; }); }
    for(let o=0;o<gr.S+gr.RS;o++){ sp.push(gr.RX?dijkstraM(csr,o):dijkstra(csr,o)); if(o%12===11) yield; }      // from each railway station too: what a new stop beside one would bring (see quickEstimate)
    let spN=null; if(gr.RX){ const lo=gr.S, hi=gr.S+gr.RS, cN=toCSR(gr.adj.map((e,i)=>i>=lo&&i<hi?[]:e.filter(x=>x[0]<lo||x[0]>=hi))); spN=[]; for(let o=0;o<gr.S;o++){ spN.push(dijkstra(cN,o)); if(o%12===11) yield; } }      // and by metro alone: what a commuter does when the trains are full
    runSim.gr=gr; runSim.sp=sp; runSim.spN=spN; runSim.gsig=gsig; runSim.reach=null; runSim.ids=stations.map(s=>s.id); runSim.rail=railNet(); }
  const S=gr.S, RL=runSim.rail, RS=RL.length, spN=runSim.spN;
  const A=G.agents, R2=WALK_R*WALK_R;
  // stations bucketed by walking radius: each lookup checks 3×3 buckets instead of every station
  const CS=WALK_R, GW=Math.ceil(W/CS)+2, sg=new Map(); stations.forEach((s,i)=>{ const k=Math.floor(s.y/CS)*GW+Math.floor(s.x/CS); const b=sg.get(k); if(b) b.push(i); else sg.set(k,[i]); });
  const near=(x,y)=>{ const c=[], gx=Math.floor(x/CS), gy=Math.floor(y/CS);
    for(let yy=gy-1;yy<=gy+1;yy++) for(let xx=gx-1;xx<=gx+1;xx++){ const b=sg.get(yy*GW+xx); if(!b) continue; for(const i of b){ const s=stations[i], d2=(s.x-x)**2+(s.y-y)**2; if(d2<R2) c.push([d2,i]); } }
    c.sort((a,b)=>a[0]-b[0]); const o=c.slice(0,5).map(([d2,i])=>[i,Math.sqrt(d2)*WALK_F/WALK_V]);
    for(let r=0;r<RS;r++){ const d=dist(RL[r].x,RL[r].y,x,y); if(d<WALK_R) o.push([S+r,d*WALK_F/WALK_V,1]); }      // a railway station in walking distance: from it on by train (the wait is added for the start)
    return o; };
  // nearby stations per person only change when the stations change or the person moves
  const sig=stations.length+':'+nextSid+':'+stations.reduce((h,s)=>(h*31+s.id)|0,7)+':'+RL.map(r=>Math.round(r.s)).join(','), fresh=runSim.sig!==sig; runSim.sig=null;      /* (kept once everyone is done: a measurement broken off half-way must not leave the rest with the stations of before) */
  let cA=0; const cY=spN?900:1500; for(const a of A){ if(++cA%cY===0) yield;      /* with the railway each person is weighed twice: pause more often */
    a.tm=Infinity; a.bo=-1; a.bd=-1; a.tmR=Infinity; a.rl=0;
    if(S<2) continue;
    if(fresh||!a.oc){ a.oc=near(a.hx,a.hy); a.dc=near(a.wx,a.wy); if(RS){ for(const q of a.oc) if(q[2]) q[1]+=RAIL_WAIT; } }
    const oc=a.oc, dc=a.dc; if(!oc.length||!dc.length) continue;
    if(!spN){ for(const [o,wo] of oc){ const so=sp[o].d; for(const [d,wd] of dc){ if(o===d||o>=S&&d>=S) continue; const tt=wo+so[d]+wd; if(tt<a.tm){ a.tm=tt; a.bo=o; a.bd=d; } } } continue; }
    // the railway joins the metro: the best way by metro alone, and (if quicker) the best with a train in it
    for(const [o,wo] of oc){ if(o>=S) continue; const so=spN[o].d; for(const [d,wd] of dc){ if(o===d||d>=S) continue; const tt=wo+so[d]+wd; if(tt<a.tm){ a.tm=tt; a.bo=o; a.bd=d; } } }
    let tR=a.tm-1e-9; for(const [o,wo] of oc){ const so=sp[o].dm; for(const [d,wd] of dc){ if(o===d) continue; const tt=wo+so[d]+wd; if(tt<tR){ tR=tt; a.tmR=tt; a.boR=o; a.bdR=d; } } }
  }
  runSim.sig=sig;
  if(!runSim.reach){ const r={}; for(let o=0;o<S;o++){ let c=0; for(let d=0;d<S;d++) if(d!==o&&sp[o].d[d]<25) c++; r[stations[o].id]=S>1?c/(S-1):0; } runSim.reach=r; } const stReach=runSim.reach;
  yield; let load=1, share=0; const wPer=G.popTotal*0.55/A.length;
  if(!spN) for(let it=0;it<5;it++){ if(it===2) yield;
    let s=0; for(const a of A){ const tr=roadTime(a,load); a.p=isFinite(a.tm)?1/(1+Math.exp((a.tm-tr)/3.5)):0; s+=a.p; }
    share=s/A.length; load=1-share*0.95;
  }
  else { // with the railway: the trains fill up as more take them, and the wait for one grows (found with the roads' own load, step by step)
    const cap=RAIL_CAP*(RS-1), RA=A.filter(a=>a.tmR<Infinity); let cU=0;
    // the wait c at which as many take the train as make that wait: the fewer take it the shorter the wait, so halve the range until it fits
    const fill=c=>{ const ec=Math.exp(c/3.5); let U=0; for(const a of RA){ if(a.tmR+c<a.tm) U+=1/(1+a._e*ec); } return Math.min(60,RAIL_CROWD*Math.pow(U*wPer*2/cap,4)); };      /* exp((tmR+c-tr)/3.5) as exp((tmR-tr)/3.5)·exp(c/3.5): one exp a person each step, not one each halving */
    for(let it=0;it<5;it++){ if(it) yield;      /* the same five steps as without it: the roads' load settles the same way (a pause after each, so no step holds up a frame) */
      for(const a of RA){ a._tr=roadTime(a,load); a._e=Math.exp((a.tmR-a._tr)/3.5); }
      let lo=0, hi=60; if(fill(0)<=0.01) hi=0; else for(let k=0;k<14;k++){ const m=(lo+hi)/2; if(fill(m)>m) lo=m; else hi=m; } cU=hi;
      let s=0; for(const a of A){ const tr=roadTime(a,load), tm=a.tmR+cU<a.tm?a.tmR+cU:a.tm; a.p=isFinite(tm)?1/(1+Math.exp((tm-tr)/3.5)):0; s+=a.p; }
      share=s/A.length; load=1-share*0.95; }
    for(const a of A) if(a.tmR+cU<a.tm){ a.tmN=a.tm; a.tm=a.tmR+cU; a.bo=a.boR; a.bd=a.bdR; a.rl=1; }      /* tmN: by metro alone, what the advice reads */
    runSim.railC=cU; }
  yield; let sumT=0, sumT0=0, sumF=0, sumF0=0, sumTn=0, sumT0n=0, nN=0, nFar=0;
  const lineRide=new Float64Array(lines.length), expRide=new Float64Array(lines.length), stBoard=new Float64Array(S), stAl=new Float64Array(S), stRail=new Float64Array(S), railX=new Float64Array(RS); let railRide=0;
  const FM=lines.some(L=>L.br)?lines.map((L,i)=>L.br?Math.max(0,lines.findIndex(M=>M.id===L.br)):i):null, famRide=FM?new Float64Array(lines.length):null;      /* riders of a line with its branches: someone who rides on from one onto the other is one rider */
  for(const a of A){
    a.tr=roadTime(a,load); a.t=a.p*a.tm+(1-a.p)*a.tr; if(!isFinite(a.t)) a.t=a.tr; sumT+=a.t; sumT0+=a.t0;
    if(isFar(a)) nFar++; else { sumTn+=a.t; sumT0n+=a.t0; nN++; }
    sumF+=1+CONG*a.dens*load; sumF0+=1+CONG*a.dens;
    if(a.p>0.01&&a.bo>=0){
      const seen=new Set(), seenX=new Set(), seenF=FM?new Set():null, q=spN&&!a.rl?spN[a.bo]:sp[a.bo], V=q.d.length; let u=q.L?a.bd+V:a.bd, rl=false, first=-1, last=-1, pn=-1;
      while(u!==-1){ const n=q.L?u%V:u, nd=gr.nodes[n]; if(nd.line>=0&&!seen.has(nd.line)){ seen.add(nd.line); lineRide[nd.line]+=a.p*wPer*2; if(FM&&!seenF.has(FM[nd.line])){ seenF.add(FM[nd.line]); famRide[FM[nd.line]]+=a.p*wPer*2; } } if(nd.svc&&!seenX.has(nd.line)){ seenX.add(nd.line); expRide[nd.line]+=a.p*wPer*2; }
        if(nd.rail!=null) rl=true; else if(nd.line>=0){ const h=nd.st; if(last<0) last=h; first=h; }
        if(pn>=0&&RS&&(pn<S)!==(n<S)&&pn<S+RS&&n<S+RS){ const h=pn<S?pn:n, r=(pn<S?n:pn)-S, w=a.p*wPer*2; stRail[h]+=w; railX[r]+=w; }      /* a change between the metro and a train, counted at both stations */
        pn=n; if(u===a.bo) break; u=q.pv[u]; }
      if(!RS){ stBoard[a.bo]+=a.p*wPer*2; if(a.bd>=0) stAl[a.bd]+=a.p*wPer*2; }
      else { if(first>=0) stBoard[first]+=a.p*wPer*2; if(last>=0) stAl[last]+=a.p*wPer*2; if(rl) railRide+=a.p*wPer*2; }      /* where they get on and off the metro, by train or not */
    }
  }
  yield; let cov=0, sumD=0; const cm=coverageMask(Math.sqrt(29)-1e-6);
  const Bc=G.bounds; for(let y=Bc[1];y<Bc[3];y++) for(let x=Bc[0];x<Bc[2];x++){ const i=y*W+x, d=G.D[i]; if(d<0.01) continue; sumD+=d; if(cm[i]) cov+=d; }
  baseline={avg:sumT0/A.length,jam:sumF0/A.length,avgN:nN?sumT0n/nN:sumT0/A.length};
  yield; const ZB=22, zw=Math.ceil(W/ZB), fm=new Map(), wP=G.popTotal*0.55/A.length;
  for(const a of A){ const h=Math.floor(a.hy/ZB)*zw+Math.floor(a.hx/ZB), w=Math.floor(a.wy/ZB)*zw+Math.floor(a.wx/ZB); if(h===w) continue;
    const k=h+'>'+w; let f=fm.get(k); if(!f){ f={n:0,tr:0,tm:0,nm:0,p:0,hx:0,hy:0,wx:0,wy:0}; fm.set(k,f); }
    f.n++; f.tr+=a.tr; f.p+=metroP(a); f.hx+=a.hx; f.hy+=a.hy; f.wx+=a.wx; f.wy+=a.wy; const tN=a.rl?a.tmN:a.tm; if(isFinite(tN)){ f.tm+=tN; f.nm++; } }
  const flows=[...fm.values()].filter(f=>f.n>=8).sort((a,b)=>b.n-a.n).slice(0,32).map(f=>{ const x=f.hx/f.n, y=f.hy/f.n, x2=f.wx/f.n, y2=f.wy/f.n; return {x,y,x2,y2,people:f.n*wP,car:f.tr/f.n,metro:f.nm>f.n*0.3?f.tm/f.nm:null,share:f.p/f.n,ideal:idealRail(dist(x,y,x2,y2)),idealMetro:idealRail(dist(x,y,x2,y2),true)}; });
  return {avg:sumT/A.length,avgN:nN?sumTn/nN:sumT/A.length,farPeople:nFar*wPer,share,load,cover:sumD?cov/sumD:0,riders:A.reduce((s,a)=>s+a.p,0)*wPer*2,
    lineRide:Object.fromEntries(lines.map((L,i)=>[L.id,lineRide[i]])),famRide:FM?Object.fromEntries(lines.map((L,i)=>[L.id,famRide[i]])):null,expRide:Object.fromEntries(lines.map((L,i)=>[L.id,expRide[i]])),stBoard:Object.fromEntries(stations.map((s,i)=>[s.id,stBoard[i]])),stAlight:Object.fromEntries(stations.map((s,i)=>[s.id,stAl[i]])),
    stRail:RS?Object.fromEntries(stations.map((s,i)=>[s.id,stRail[i]])):{},railX:[...railX],
    railRide,jam:sumF/A.length,cost:(runSim.costSig===gsig?runSim.cost:(runSim.costSig=gsig,runSim.cost=totalCost())),flows,stReach};
}
