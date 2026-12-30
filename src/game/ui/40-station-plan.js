/* ================= how the lines of a station stand to one another =================
   Where several lines call at one place, the 3D view builds one station for them. What goes where in it is settled here,
   once for every change to the network, from the lines as the map draws them. The 3D view lays the platforms and the
   tracks out by it, and lineLevels, which says where a line is underground, goes by it too.
   - Stations of different lines right beside one another are one complex.
   - Lines that go the same way through it (within 44°) lie side by side at one height, with platforms between them: on
     the viaduct or in the tunnel, whichever the first of them is in there. What crosses those is a level further down.
     First is who was there first: lines by their number, then branches; so a branch fits in with the lines it meets and
     never moves one of them up or down.
   - Which of them is on the left and which on the right follows from where each comes from and goes to, so that they
     part beyond the platforms without crossing. The same order holds all along the way that they run together. Two that
     do have to change sides do it once, where there is most room for one to pass over the other: beyond the last
     station that they share (they run on side by side for a while there), or half-way between two of them.
   - A line that runs past, right where the platforms are, without calling there has a place in the row as well: beyond
     the platforms, on one side or the other.
   Nothing of it is saved, and nothing in the game but the picture depends on it. */
const CX_NEAR=1.25, CX_DIR=0.72, CX_GAP=0.114, CX_PAST=0.104, CX_SIDE=0.35;      // CX_GAP: from one line's middle to the next where both call; CX_PAST: from there to that of one that only runs past, outside the platforms; CX_SIDE: up to how far apart two lines run along together
function stPlan(){ const key=netVersion+'|'+Math.floor(months/12)+'|'+G.seed+'|'+(G.fac2||[]).length+'|'+(G.rail?G.rail.length:0)+'|'+lines.length; if(G._cxK===key&&G._cx) return G._cx;
  // a line's track from stop to stop, before the stations set it in order (of a branch, the way its trains run: on along its line)
  const TR=new Map(), track=L=>{ let t=TR.get(L); if(t) return t; ensurePaths(L); const pts=[], cum=[], sU=[0], bx=[]; L.paths.forEach((_,i)=>{ const p=st3Way(L,i), b=[1e9,1e9,-1e9,-1e9,Math.max(0,pts.length-1)]; for(let j=i?1:0;j<p.length;j++){ const a=pts[pts.length-1]; cum.push(a?cum[cum.length-1]+dist(a[0],a[1],p[j][0],p[j][1]):0); pts.push(p[j]); } for(const [x,y] of p){ b[0]=Math.min(b[0],x); b[1]=Math.min(b[1],y); b[2]=Math.max(b[2],x); b[3]=Math.max(b[3],y); } b.push(pts.length-1); bx.push(b); sU.push(cum[cum.length-1]); }); t={pts,cum,sU,own:sU,bx,stops:L.stops,mp:null,len:cum[cum.length-1]||0,loop:!!L.loop}; TR.set(L,t); return t; };      /* (bx: of each stretch the box it fills, its first point and its last; own: the places of its stops, sU: these and those it only runs past) */
  const at=(t,u)=>polyAt(t.pts,t.cum,t.loop?((u%t.len)+t.len)%t.len:u), head=(t,u,h)=>{ const a=at(t,t.loop?u-h:Math.max(0,u-h)), b=at(t,t.loop?u+h:Math.min(t.len,u+h)), l=dist(a[0],a[1],b[0],b[1])||1; return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
  // where a line turns right round at a stop (by more than 110°) it has no heading there: the ways in and out, or null
  const turns=(t,u)=>{ if(!t.loop&&(u<0.5||u>t.len-0.5)) return null; const p=at(t,u), [a,b]=[at(t,u-0.5),at(t,u+0.5)].map((q,i)=>{ const l=dist(p[0],p[1],q[0],q[1])||1, s=i?1:-1; return [(q[0]-p[0])/l*s,(q[1]-p[1])/l*s]; }); return a[0]*b[0]+a[1]*b[1]<-0.34?[a,b]:null; };
  // who comes first: the lines, their branches, the branches of those (each always after the one it leaves from)
  const DP=new Map(), depth=L=>{ if(!L.br) return 0; if(DP.has(L)) return DP.get(L); DP.set(L,1); const q=brThru(L), P=q&&lineById(q.b), d=P?depth(P)+1:1; DP.set(L,d); return d; }, rank=new Map(lines.map((L,i)=>[L,depth(L)*1000+i]));
  const on=new Map(); for(const L of lines) if(L.stops.length>=2) for(const id of L.stops){ const a=on.get(id); if(a) a.push(L); else on.set(id,[L]); }
  const used=stations.filter(st=>on.has(st.id)), P3=used.map(st3), par=used.map((_,i)=>i), find=i=>{ while(par[i]!==i) i=par[i]=par[par[i]]; return i; };
  { const V=[], who=used.map(st=>new Set(on.get(st.id))); for(let i=0;i<used.length;i++) for(let j=i+1;j<used.length;j++) if(Math.abs(P3[i][0]-P3[j][0])<CX_NEAR){ const d=dist(P3[i][0],P3[i][1],P3[j][0],P3[j][1]); if(d<CX_NEAR) V.push([d,i,j]); }
    for(const [,i,j] of V.sort((a,b)=>a[0]-b[0])){ const a=find(i), b=find(j); if(a===b||[...who[a]].some(L=>who[b].has(L))) continue; par[a]=b; for(const L of who[a]) who[b].add(L); } }      /* (nearest first; no line calls twice at one complex) */
  const comps=new Map(), list=[], by=new Map(); used.forEach((st,i)=>{ const r=find(i); if(!comps.has(r)) comps.set(r,[]); comps.get(r).push(st); });
  for(const sts of comps.values()){ const C={sts,m:[],cl:[]}; list.push(C);
    for(const st of sts) for(const L of on.get(st.id)){ const k=L.stops.indexOf(st.id), S=trainOf(L); if(!k&&S!==L) continue;      /* (at its junction a branch has no platforms of its own) */
      const t=track(S), i=S===L?k:S.at[L.id][k], o={L,k,st,t,i,u:t.sU[i],h:head(t,t.sU[i],0.5),hp:turns(t,t.sU[i]),r:rank.get(L),hold:[0,0],lim:[9,9],cross:[new Set(),new Set()],br:[]}; C.m.push(o); by.set(L.id+'|'+st.id,o); }
    C.m.sort((a,b)=>a.r-b.r);
    for(const o of C.m){ const goes=(c,h)=>Math.abs(c.ax[0]*h[0]+c.ax[1]*h[1])>CX_DIR; if(o.hp){ const [a,b]=o.hp, l=Math.hypot(a[0]-b[0],a[1]-b[1]); o.h=[a,b].find(h=>C.cl.some(c=>goes(c,h)))||[(a[0]-b[0])/l,(a[1]-b[1])/l]; }      /* (its platforms lie along the way in or the way out, if other lines go that way, or midway between) */
      let c=C.cl.find(c=>goes(c,o.h)); if(!c) C.cl.push(c={ax:o.h,m:[],lead:o}); c.m.push(o); o.c=c; o.ci=C.cl.indexOf(c); o.lead=c.lead; o.sg=o.h[0]*c.ax[0]+o.h[1]*c.ax[1]<0?-1:1; } }
  // how far two tracks run on beside one another (within 50 m), going out from a place on each, up to far
  const beside=(a,b,far)=>{ const room=q=>q.t.loop?q.t.len/2:q.d>0?q.t.len-q.u:q.u, ra=Math.min(room(a),far), rb=room(b); let tb=0; for(let s=0.25;s<=ra;s+=0.25){ const p=at(a.t,a.u+a.d*s); let bd=CX_SIDE, bt=-1; for(let t=Math.max(0,tb-0.3);t<=Math.min(rb,tb+0.9);t+=0.1){ const q=at(b.t,b.u+b.d*t), d=dist(p[0],p[1],q[0],q[1]); if(d<bd){ bd=d; bt=t; } } if(bt<0) return s-0.25; tb=bt; } return ra; };
  /* Where a track runs past a station that it does not call at: through the platforms there or right along them (within 25°),
     or a little to one side if it goes along with a line that calls there. From its stretch i0 as far as i1; ids: where
     it does call (it may run past one of those later on: under a name of its own then, the station's with a minus). */
  const cxOf=new Map(), MID=list.map(C=>{ let x=0, y=0; for(const st of C.sts){ const p=st3(st); x+=p[0]/C.sts.length; y+=p[1]/C.sts.length; cxOf.set(st.id,C); } return [x,y,C]; });
  const past=(t,i0,i1,ids)=>{ const own=new Set(ids.map(id=>cxOf.get(id))), R=new Map(), out=[]; for(let i=i0;i<i1;i++){ const b=t.bx[i], u0=t.own[i]+1, u1=t.own[i+1]-1; if(u0<u1) for(const [x,y,C] of MID){ if(x<b[0]-0.6||x>b[2]+0.6||y<b[1]-0.6||y>b[3]+0.6) continue; let d=R.has(C)?R.get(C).d:0.6, u=-1;
        for(let j=b[4]+1;j<=b[5];j++){ if(t.cum[j]<u0||t.cum[j-1]>u1) continue; const p=t.pts[j-1], q=t.pts[j], dx=q[0]-p[0], dy=q[1]-p[1], f=clamp(((x-p[0])*dx+(y-p[1])*dy)/(dx*dx+dy*dy||1e-9),0,1), e=dist(p[0]+dx*f,p[1]+dy*f,x,y), v=t.cum[j-1]+f*(t.cum[j]-t.cum[j-1]); if(e<d&&v>u0&&v<u1){ d=e; u=v; } } if(u>=0) R.set(C,{C,x,y,d,u,i}); } }
    for(const r of R.values()){ if([t.own[r.i]-r.u,r.u-t.own[r.i+1]].some((d,k)=>d>-4&&t.stops[(r.i+k)%t.stops.length]!=null&&cxOf.get(t.stops[(r.i+k)%t.stops.length])===r.C)) continue; const h=head(t,r.u,0.5); let c=null, m=0.9; for(const k of r.C.cl){ const v=Math.abs(k.ax[0]*h[0]+k.ax[1]*h[1]); if(v>m){ m=v; c=k; } } if(!c) continue;
      const w0=(c.m.length-1)/2*CX_GAP+CX_PAST+0.02, w=w0<0.45&&c.m.some(o=>[1,-1].some(d=>beside({t,u:r.u,d},{t:o.t,u:o.u,d:d*(h[0]*o.h[0]+h[1]*o.h[1]<0?-1:1)},1.6)>=1.5))?0.45:w0; let hit=false; for(let v=-0.6;v<=0.61&&!hit;v+=0.1){ const p=at(t,r.u+v), x=p[0]-r.x, y=p[1]-r.y; hit=Math.abs(x*c.ax[0]+y*c.ax[1])<0.5&&Math.abs(y*c.ax[0]-x*c.ax[1])<w; } if(!hit) continue;
      let st=c.m[0].st, bd=1e9; const p=at(t,r.u); for(const o of c.m){ const q=st3(o.st), d=dist(p[0],p[1],q[0],q[1]); if(d<bd){ bd=d; st=o.st; } } out.push({c,st,id:own.has(r.C)?-st.id:st.id,h,u:r.u,i:r.i,p,mid:[r.x,r.y]}); } return out.sort((a,b)=>a.u-b.u); };
  /* Those places go into the track's list of stops, so that the lines that call there and the one that does not are seen to
     run together. A branch that starts out on its line's own track goes through the next stations on that: there it has
     no place of its own (tog: how far it does; see jnOne, which lays it like that). */
  const RUN=new Map(), TOG=new Map(); for(const L of lines){ if(L.stops.length<2) continue; const S=trainOf(L), t=track(S); if(t.mp) continue; const jx=S===L?0:S.at[L.id][0], n=t.stops.length, from=t.own[jx]; let v=past(t,jx,t.bx.length,L.stops);
    if(S!==L){ const M=S.up, tm=track(M), uJ=tm.own[M.stops.indexOf(L.stops[0])], sg=-S.dir, room=M.loop?tm.len/2:sg>0?tm.len-uJ:uJ, [sd]=jnWith(s=>at(t,from+s),s=>at(tm,uJ+sg*s),Math.min(t.own[jx+1]-from-1.7,room)); TOG.set(L,sd); v=v.filter(q=>q.u-from-0.25>=sd||q.u-from+TK_J>=room-0.02); }
    const run=[]; for(const q of v){ const k=q.i-jx; q.mine=1; (run[k]||(run[k]=[])).push(q); } RUN.set(L,run); if(jx) v=past(t,0,jx,t.stops.slice(0,jx+1)).concat(v);
    const ids=[], U=[]; let q=0; t.mp=[]; for(let i=0;i<n;i++){ t.mp.push(ids.length); ids.push(t.stops[i]); U.push(t.own[i]); for(;q<v.length&&v[q].i===i;q++){ const o=v[q]; if(o.mine){ const m={L,k:-1,st:o.st,t,i:ids.length,u:o.u,h:o.h,r:rank.get(L),hold:[0,0],lim:[9,9],cross:[new Set(),new Set()],br:[],past:1,c:o.c,lead:o.c.lead,sg:o.h[0]*o.c.ax[0]+o.h[1]*o.c.ax[1]<0?-1:1}; o.o=m; (o.c.by||(o.c.by=[])).push(m); by.set(L.id+'|'+o.id,m); } ids.push(o.id); U.push(o.u); } } if(t.loop) U.push(t.len); t.stops=ids; t.sU=U; }
  for(const C of list) for(const o of C.m) o.i=o.t.mp[o.i];
  // the branches that leave a line at one of its stops (e: which way along its track they set out; along that of their own trains it is always onwards)
  for(const S of trainLines()){ if(!S.own) continue; const o=by.get(S.up.id+'|'+S.own.stops[0]); if(o){ const t=track(S), i=t.mp[S.at[S.own.id][0]]; o.br.push({L:S.own,t,i,u:t.sU[i],d:1,e:-S.dir,tog:TOG.get(S.own)}); } }
  // the next stop of a track from its i-th, one way (d) or the other, and how far it is
  const next=(t,i,d)=>{ const n=t.stops.length; let j=i+d; if(t.loop) j=(j+n)%n; else if(j<0||j>=n) return null; return {i:j,id:t.stops[j],l:t.loop&&(d>0?j<i:j>i)?(d>0?t.len-t.sU[i]+t.sU[j]:t.sU[i]+t.len-t.sU[j]):Math.abs(t.sU[j]-t.sU[i])}; };
  /* Going out along two tracks from where they are together (a and b: track, place and way along it): on which side of the
     second the first one is (1 left, -1 right) as soon as it is 0.3 away from it, or if it never is, where it is furthest
     away (0: nowhere more than 15 m, or one of them ends before that). Between the distances from and far: up to the
     first of them the 3D view leads the two back into their way from the platforms, whatever the map shows there. */
  const part=(a,b,from,far)=>{ const room=q=>q.t.loop?q.t.len/2:q.d>0?q.t.len-q.u:q.u, ra=Math.min(room(a),far), rb=room(b); let tb=0, m=0.1, v=0;
    for(let s=0.25;s<=ra;s+=0.25){ const p=at(a.t,a.u+a.d*s); let bd=1e9, bt=tb; for(let t=Math.max(0,tb-0.3);t<=Math.min(rb,tb+0.9);t+=0.1){ const q=at(b.t,b.u+b.d*t), d=dist(p[0],p[1],q[0],q[1]); if(d<bd){ bd=d; bt=t; } } tb=bt; if(tb>rb-0.15) break;
      if(s>=from&&bd>m){ const q=at(b.t,b.u+b.d*Math.max(0,tb-0.2)), r=at(b.t,b.u+b.d*Math.min(rb,tb+0.3)); m=bd; v=(r[0]-q[0])*(p[1]-q[1])-(r[1]-q[1])*(p[0]-q[0])>0?1:-1; if(bd>0.3) break; } } return v; };
  /* Two lines side by side at a stop, going out one way: the stretches they share from there on (how long, and their two
     stations), and where they part: on which side of the other the first one is then, how far it is from there to the next
     stop of either, at which station that is, and by how much more than 40° one of them turns off there. (Two that run to
     the same station by ways of their own part as well.) */
  const veer=(t,i,d)=>{ const u=t.sU[i], h=head(t,u,0.5), l=Math.min(2.2,next(t,i,d).l), p=at(t,u), q=at(t,u+d*l), e=dist(p[0],p[1],q[0],q[1])||1; let v=null, m=-1; for(const {ax} of cxOf.get(Math.abs(t.stops[i])).cl){ const c=ax[0]*h[0]+ax[1]*h[1]; if(Math.abs(c)>m){ m=Math.abs(c); v=c<0?-d:d; v=[ax[0]*v,ax[1]*v]; } } return Math.max(0,Math.acos(clamp((v[0]*(q[0]-p[0])+v[1]*(q[1]-p[1]))/e,-1,1))-0.7); };
  const follow=(a,b)=>{ const segs=[]; let i=a.i, j=b.i; for(let g=0;g<60;g++){ const p=next(a.t,i,a.d), q=next(b.t,j,b.d), z=a.t.stops[i]; if(!p||!q) return {segs,v:0,g:0,z}; const one=p.id===q.id, A={t:a.t,u:a.t.sU[i],d:a.d}, B={t:b.t,u:b.t.sU[j],d:b.d}, w=clamp(Math.min(p.l,q.l)-0.53,0.5,1.9), v=part(A,B,w,one?p.l-0.4:12);
      if(v||!one) return {segs,v,g:Math.min(p.l,q.l),z,own:v&&part(A,B,0.4,w)===-v,off:v&&Math.max(veer(a.t,i,a.d),veer(b.t,j,b.d))}; segs.push({l:p.l,k:Math.min(z,p.id)*1e6+Math.max(z,p.id)}); i=p.i; j=q.i; } return {segs,v:0,g:0,z:0}; };
  /* Which of two is to be on the left (looking the way their group faces): 1 the first, -1 the second, 0 it does not matter.
     x: on which side of this station, if at all, they change places: [side, 1 beyond it where they part, 2 on the way to the next]. */
  const pair=(a,b)=>{ const E=[0,1].map(e=>{ const da=(e?1:-1)*a.sg, db=(e?1:-1)*b.sg, f=follow({t:a.t,i:a.i,d:da},{t:b.t,i:b.i,d:db}); f.v*=e?1:-1; return f; }), [p,q]=E; if(!p.v||!q.v||p.v===q.v) return {v:p.v||q.v,x:null};
    const C=[]; E.forEach((f,e)=>{ const r=Math.min(1.7,0.75+(Math.min(f.g-0.53,4.2)-0.5)*0.5); C.push({c:Math.max(0,1.7-r)*3+(f.own?0:0.5)+f.off*1.2,k:f.z,e,n:f.segs.length,end:1});      /* (own: on the map they cross there of themselves) */ f.segs.forEach((s,n)=>C.push({c:0.8+Math.max(0,6-s.l),k:s.k,e,n})); });
    C.sort((s,t)=>Math.abs(s.c-t.c)>1e-6?s.c-t.c:s.k-t.k); const w=C[0]; return {v:E[1-w.e].v,x:w.n?null:[w.e,w.end?1:2]}; };
  for(const C of list) for(const c of C.cl){ const N=c.m.length, m=c.by?c.m.concat(c.by.sort((a,b)=>a.r-b.r)):c.m, n=m.length, all=(1<<N)-1; c.n=N; if(n<2){ m[0].s=m[0].x=0; continue; }
    // w[i][j]: what it costs to have i on the right of j
    const w=m.map(()=>new Array(n).fill(0)), X=[]; for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){ const {v,x}=pair(m[i],m[j]); if(v) w[v>0?i:j][v>0?j:i]+=1; else {
        let b=0; for(const [o,q,s] of [[m[i],m[j],1],[m[j],m[i],-1]]) for(const k of o.br){ const e=k.e*o.sg>0?1:-1; b+=s*e*part(k,{t:q.t,u:q.u,d:e*q.sg},0.9,12); }      /* (neither way leads them apart: then as a branch of one of them would have it) */
        const l=b?b>0:m[i].sg<0; w[l?i:j][l?j:i]+=b?0.1:0.01; }
      if(x) X.push([i,j,v,x]); }
    let ord; if(n<=10){ const F=new Float64Array(1<<n).fill(1e9), Z=new Int8Array(1<<n); F[0]=0; for(let q=1;q<1<<n;q++) for(let i=0;i<n;i++){ if(!(q&1<<i)) continue; if(i>=N){ const z=q&all; if(z&&z!==all) continue; } let v=F[q^1<<i]; for(let j=0;j<n;j++) if(q&1<<j&&j!==i) v+=w[j][i]; if(v<F[q]-1e-9){ F[q]=v; Z[q]=i; } } ord=[]; for(let q=(1<<n)-1;q;q^=1<<Z[q]) ord.unshift(Z[q]); }
    else { ord=m.map((_,i)=>i).sort((i,j)=>w[i][j]-w[j][i]); const h=ord.map((q,i)=>q<N?i:-1).filter(i=>i>=0)[N>>1], P=ord.map((q,i)=>[q,i]); ord=[...P.filter(([q,i])=>q>=N&&i<h),...P.filter(([q])=>q<N),...P.filter(([q,i])=>q>=N&&i>h)].map(q=>q[0]); }
    // (s: its place in the row; x: how far from the middle of the platforms that is)
    c.m=ord.map(i=>m[i]); { const a=c.m.findIndex(o=>!o.past), w=(N-1)/2; c.m.forEach((o,i)=>{ o.s=i; o.x=!o.past?(i-a-w)*CX_GAP:i<a?-w*CX_GAP-CX_PAST-(a-1-i)*(DECK*2+0.012):w*CX_GAP+CX_PAST+(i-a-N)*(DECK*2+0.012); }); }
    // (hold, cross, lim: of a line's own track before and beyond the stop: it goes on beside the others for longer, to cross these; it has to be where the map has it by there)
    for(const [i,j,v,[e,how]] of X) if((m[i].s>m[j].s)===(v>0)) for(const [o,q] of [[m[i],m[j]],[m[j],m[i]]]){ const s=(e?1:-1)*o.sg>0?1:0; if(how===1){ o.hold[s]=1; o.cross[s].add(q); } else o.lim[s]=Math.min(o.lim[s],next(o.t,o.i,s?1:-1).l/2-0.5); }
    // a branch that has to cross a line beside its own keeps to its line's track until there is room for that
    for(const o of c.m) for(const k of o.br){ const e=k.e*o.sg>0?1:-1; if(c.m.some(q=>{ if(q===o) return false; const v=part(k,{t:q.t,u:q.u,d:e*q.sg},0.9,12); return v&&(v*e>0)!==(o.s>q.s); })) k.on=1; } }
  /* (run: the stations that a line calls at and those it runs past, in order; cut: one of its stretches, from stop to stop,
     in as many parts as those make of it: [from, to, points, the place it has at the end of it]. It is led over the middle
     of the ones it runs past, as the lines that call there are: its own place beside them comes later) */
  G._cxK=key; return G._cx={list,of:(L,id)=>by.get(L.id+'|'+id),
    run:L=>{ const r=RUN.get(L)||[], n=L.stops.length, o=[]; for(let i=0;i<n;i++){ o.push(L.stops[i]); for(const q of r[i]||[]) o.push(q.id); } if(L.loop) o.push(L.stops[0]); return o; },
    cut:(L,i,p)=>{ const v=(RUN.get(L)||[])[i], b=L.stops[(i+1)%L.stops.length]; if(!v) return [[L.stops[i],b,p]]; const c=jnCum(p), o=[]; let a=L.stops[i], u=0; let m0=null; const part=(x,y,m1)=>{ const r=[m0||polyAt(p,c,x)], g=m0?0.3:0.02, h=m1?0.3:0.02; for(let k=0;k<p.length;k++) if(c[k]>x+g&&c[k]<y-h) r.push(p[k]); r.push(m1||polyAt(p,c,y)); m0=m1; return r; };
      for(const q of v){ let bd=1e9, e=u; for(let k=1;k<p.length;k++){ const A=p[k-1], B=p[k], dx=B[0]-A[0], dy=B[1]-A[1], f=clamp(((q.p[0]-A[0])*dx+(q.p[1]-A[1])*dy)/(dx*dx+dy*dy||1e-9),0,1), d=dist(A[0]+dx*f,A[1]+dy*f,q.p[0],q.p[1]); if(d<bd){ bd=d; e=c[k-1]+f*(c[k]-c[k-1]); } } e=clamp(e,u+0.1,c[c.length-1]-0.1); o.push([a,q.id,part(u,e,q.mid),q.o]); a=q.id; u=e; } o.push([a,b,part(u,c[c.length-1])]); return o; },leave:L=>{ const S=trainOf(L), o=S!==L&&by.get(S.up.id+'|'+L.stops[0]); return o?o.br.find(k=>k.L===L):null; }}; }
/* Lines that run together from one station to the next lie side by side all the way. Where in that row one of them (L) is,
   where it leaves the station a and where it comes to b: as they stand at the platforms of either. */
function stLane(L,a,b,gq){ const pl=stPlan(), lo=Math.min(a,b), row=x=>{ const y=x===a?b:a; let e=0, c=null; const R=[]; for(const id of gq){ const M=lineById(id), r=pl.run(M); let o=pl.of(M,x), d=r[r.indexOf(x)+1]===y?1:-1;
      if(!o){ const S=trainOf(M), P=S.up; o=P&&pl.of(P,x); if(!o) return null; d=-S.dir; } if(c&&o.c!==c) return null; c=o.c; e+=d*o.sg; R.push([id,o.s]); }
    const g=(e>=0?1:-1)*(x===lo?1:-1); R.sort((p,q)=>(p[1]-q[1])*g); return R.findIndex(q=>q[0]===L.id); }, r0=row(a), r1=row(b), i=gq.indexOf(L.id); return [r0??r1??i,r1??r0??i]; }
/* Two tracks at much the same height that come closer to one another than on a shared way: one of the two is moved aside
   there, gently, by the few metres that are missing; and where they cross, they do it in one go, and are clear of one
   another from 90 m away. It is the one that comes later (a branch before its line), unless there is a third one right on
   its other side. Nothing moves at the platforms, nor where a branch is on its line's track (A: the services that run
   onto a branch, their junctions laid). */
function stApart(A){ const GAP=DECK*2+0.013, T=[], of=new Map(), moved=new Set(); lines.forEach((L,i)=>{ const P=L._p3, j=P&&P.j; if(!P||L.stops.length<2||!P.sU) return; const t={L,P,r:i+(L.br?1e3:0),fam:L.br||L.id,z:j?j.u0+0.1:0,a:j?j.u0+1.2:0,len:0,stay:[],way:[]}; T.push(t); of.set(P,t); });
  for(const S of A){ const {Q,uJ,sg,s0,ring,len}=S.own._p3.j, a=Math.min(uJ,uJ+sg*s0), b=Math.max(uJ,uJ+sg*s0), w=of.get(Q).way; for(const d of ring?[-len,0,len]:[0]) w.push([a+d,b+d]); }
  const free=(t,u)=>{ let w=t.a?smooth(u,t.a-0.6,t.a+0.4):1; for(const s of t.stay) if(Math.abs(s-u)<1.1) w=Math.min(w,smooth(Math.abs(s-u),0.5,1.1)); for(const [a,b] of t.way) w=Math.min(w,smooth(Math.max(a-u,u-b),0.1,0.8)); return w; };
  /* Of a run, the stretches with the second track on one side (s: 1, on the first one's left; -1, on its right) that have
     places too near in them. The two change sides half-way between the last place where it is surely on the one and the
     first where it is on the other. */
  const parts=({i,k,q})=>{ const out=[], add=(a,b,s,x0,x1)=>{ const p=q.slice(a,b).filter(v=>v[0]>x0+0.6&&v[0]<x1-0.6&&v[2]*s<GAP); if(p.some(v=>v[2]*s<GAP-0.007)) out.push({i,k,s,q:p}); }; let a=0, s=0, x0=-9, last=0;
    for(let j=0;j<q.length;j++){ const l=q[j][2], n=l>0.01?1:l<-0.01?-1:0; if(!n) continue; if(s&&n!==s){ const x=(q[last][0]+q[j][0])/2, b=q.findIndex(v=>v[0]>=x); add(a,b,s,x0,x); a=b; x0=x; } s=n; last=j; } add(a,q.length,s||1,x0,1e9); return out; };
  // (looked at: only where two of them are near at all, and after the first time only round about what was moved)
  const cell=(x,y)=>Math.floor(x)*4096+Math.floor(y); let hot=null;
  for(let pass=0;pass<4;pass++){ const N=new Map(), S=[], Z=new Map(); T.forEach((t,i)=>{ const {P}=t; if(!pass||moved.has(t)){ t.len=P.cum[P.cum.length-1]; t.stay=P.sU.concat(P.eV.map(v=>v.u)); }
      for(let v=1;v<P.pts.length;v++){ const a=P.pts[v-1], b=P.pts[v], x0=Math.floor(Math.min(a[0],b[0])-0.17), x1=Math.floor(Math.max(a[0],b[0])+0.17), y0=Math.floor(Math.min(a[1],b[1])-0.17), y1=Math.floor(Math.max(a[1],b[1])+0.17); for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++){ const k=x*4096+y, o=Z.get(k); if(o===undefined) Z.set(k,i); else if(o!==i) Z.set(k,-1); } } });
    T.forEach((t,i)=>{ const {P}=t; for(let v=1;v<P.pts.length;v++){ const a=P.pts[v-1], b=P.pts[v], c0=P.cum[v-1], c1=P.cum[v]; for(let u=Math.max(Math.ceil(c0/0.12)*0.12,t.z);u<c1;u+=0.12){ const f=(u-c0)/(c1-c0), x=lerp(a[0],b[0],f), y=lerp(a[1],b[1],f), e=cell(x,y); if(Z.get(e)!==-1||hot&&!hot.has(e)) continue; const s=[i,u,x,y,lerp(P.Y[v-1],P.Y[v],f)], k=Math.floor(x*4)*4096+Math.floor(y*4), c=N.get(k); S.push(s); if(c) c.push(s); else N.set(k,[s]); } } });
    // side: of each track, which others lie right beside it, where, and how far to its left (-: to its right); runs: where two go along together
    const side=T.map(()=>[]), runs=new Map(), R=[];
    for(const [i,u,x,y,z] of S){ let m=null; const X=Math.floor(x*4), Y=Math.floor(y*4); for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++) for(const o of N.get((X+a)*4096+Y+b)||[]){ if(o[0]<=i||Math.abs(o[4]-z)>0.06||T[i].fam===T[o[0]].fam&&(u<T[i].a||o[1]<T[o[0]].a)) continue; const d=(o[2]-x)**2+(o[3]-y)**2; if(d>0.026) continue; if(!m) m=new Map(); const e=m.get(o[0]); if(!e||d<e[0]) m.set(o[0],[d,o]); }
      if(!m) continue; const h=polyHead(T[i].P.pts,T[i].P.cum,u,0.06); for(const [k,[,o]] of m){ const dx=o[2]-x, dy=o[3]-y, H=polyHead(T[k].P.pts,T[k].P.cum,o[1],0.06), c=h[0]*H[0]+h[1]*H[1], z=c<0?-1:1, ax=h[0]+H[0]*z, ay=h[1]+H[1]*z, n=Math.hypot(ax,ay), l=(ax*dy-ay*dx)/n, w=-l*z; if(Math.abs(dx*ax+dy*ay)/n>0.08||Math.abs(c)<0.9) continue; side[i].push([k,u,l]); side[k].push([i,o[1],w]);      /* (seen along the middle way between the two) */
        if(Math.abs(l)>GAP+0.02) continue; const e=i+'|'+k; let r=runs.get(e); if(!r||u-r.u>0.3){ r={i,k,u,q:[]}; runs.set(e,r); R.push(r); } r.u=u; r.q.push([u,o[1],l,w,-z]); } }
    const go=new Map(); for(const r of R.flatMap(parts)){ let best=null; for(const [t,o,ui,li] of [[r.i,r.k,0,2],[r.k,r.i,1,3]]){ let v=T[t].r<T[o].r?1:0, f=1; const s=q=>ui?r.s*q[4]:r.s; for(const q of r.q){ const need=GAP-q[li]*s(q); f=Math.min(f,free(T[t],q[ui])+(need<0.02?0.4:0)); if(v<2&&side[t].some(e=>e[0]!==o&&Math.abs(e[1]-q[ui])<0.2&&e[2]*s(q)<0&&Math.abs(e[2])<GAP+need)) v+=2; } v+=4*(1-f); if(!best||v<best.v) best={v,t,q:r.q.map(q=>[q[ui],q[li]-s(q)*GAP])}; } if(!go.has(best.t)) go.set(best.t,[]); go.get(best.t).push(best.q); }
    hot=new Set(); for(const [i,Q] of go){ const t=T[i], {P}=t, W=0.9, U=[]; moved.add(t); for(const q of Q){ let a=1e9, b=-1e9; for(const [u] of q){ a=Math.min(a,u); b=Math.max(b,u); } for(let u=a-W;u<b+W;u+=0.1) if(u>0&&u<t.len) U.push(u); } w3dKnots(P,U); const old=P.pts.slice();
      for(let v=0;v<old.length;v++){ const u=P.cum[v]; let d=0; for(const q of Q){ let m=0; for(const [c,n] of q){ const e=n*(1-smooth(Math.abs(c-u),0,W)); if(Math.abs(e)>Math.abs(m)) m=e; } d+=m; } if(!d||!(d*=free(t,u))) continue; const h=polyHead(old,P.cum,u,0.08); P.pts[v]=[old[v][0]-h[1]*d,old[v][1]+h[0]*d]; if(Math.abs(d)>0.0005) for(const x of [-0.5,0.5]) for(const y of [-0.5,0.5]) hot.add(cell(old[v][0]+x,old[v][1]+y)); } w3dMoved(P); w3dStopsOn(t.L); } if(!hot.size) break; }
  if(moved.size) for(const S of A){ const j=S.own._p3.j, {Q}=j; j.uJ=Q.sU[S.up.stops.indexOf(S.own.stops[0])]; j.len=Q.cum[Q.cum.length-1]; j.room=j.ring?j.len/2:j.sg>0?j.len-j.uJ:j.uJ; } }
/* Two lines that run together from one station to the next were seldom drawn on the very same points. For as long as the
   second (p) keeps within 50 m of the first (q), and for 300 m at least, it goes by the way of that one, and comes away
   from it gently (within 240 m). */
function sameWay(p,q){ const c=jnCum(q), d=densify(p,0.3), e=jnCum(d), W=d.map(()=>0), N=d.map(a=>{ let b=[9,a[0],a[1],0]; for(let k=1;k<q.length;k++){ const x=q[k-1], y=q[k], dx=y[0]-x[0], dy=y[1]-x[1], f=clamp(((a[0]-x[0])*dx+(a[1]-x[1])*dy)/(dx*dx+dy*dy||1e-9),0,1), X=x[0]+dx*f, Y=x[1]+dy*f, l=dist(X,Y,a[0],a[1]); if(l<b[0]) b=[l,X,Y,c[k-1]+f*(c[k]-c[k-1])]; } return b; }); let any=false;
  for(let i=0;i<d.length;i++){ if(N[i][0]>=CX_SIDE) continue; let j=i; while(j+1<d.length&&N[j+1][0]<CX_SIDE) j++; if(e[j]-e[i]>=2&&Math.abs(N[j][3]-N[i][3])>0.8*(e[j]-e[i])) for(let k=i;k<=j;k++){ W[k]=1-clamp((N[k][0]-0.2)/(CX_SIDE-0.2),0,1); any=true; } i=j; }
  if(!any) return p; for(let i=1;i<d.length;i++) W[i]=Math.min(W[i],W[i-1]+(e[i]-e[i-1])/1.6); for(let i=d.length-2;i>=0;i--) W[i]=Math.min(W[i],W[i+1]+(e[i+1]-e[i])/1.6); return d.map((a,i)=>{ const w=smooth(W[i],0,1); return [lerp(a[0],N[i][1],w),lerp(a[1],N[i][2],w)]; }); }
// a stretch of track moved sideways, by as much as its place in the row at either end asks for; if those differ it changes over half-way
function laneShift(p,o0,o1){ if(Math.abs(o0-o1)<1e-6) return o0?offsetPts(p,o0):p; const q=densify(p,0.25), cum=[0]; for(let i=1;i<q.length;i++) cum.push(cum[i-1]+dist(q[i-1][0],q[i-1][1],q[i][0],q[i][1])); const len=cum[cum.length-1], hw=clamp(len*0.16,0.45,1), A=offsetPts(q,1); return q.map((v,i)=>{ const o=lerp(o0,o1,smooth(cum[i],len/2-hw,len/2+hw)); return [v[0]+(A[i][0]-v[0])*o,v[1]+(A[i][1]-v[1])*o]; }); }
// one curve from A, heading ha, to B, heading hb: as round as it can be (Hobby's rule for how far a curve goes on in the direction it sets out in); given for s from s0 to s1
function bendOver(A,ha,B,hb,s0,s1){ const D=dist(A[0],A[1],B[0],B[1])||1, x=(B[0]-A[0])/D, y=(B[1]-A[1])/D, c0=x*ha[0]+y*ha[1], n0=x*ha[1]-y*ha[0], c1=x*hb[0]+y*hb[1], n1=y*hb[0]-x*hb[1], al=Math.SQRT2*(n0-n1/16)*(n1-n0/16)*(c0-c1), ma=D*clamp((2+al)/Math.max(0.1,1+0.618*c0+0.382*c1),0.5,2.6), mb=D*clamp((2-al)/Math.max(0.1,1+0.618*c1+0.382*c0),0.5,2.6);
  return s=>{ const q=(s-s0)/(s1-s0), q2=q*q, q3=q2*q, c=[2*q3-3*q2+1,q3-2*q2+q,3*q2-2*q3,q3-q2]; return [0,1].map(i=>c[0]*A[i]+c[1]*ma*ha[i]+c[2]*B[i]+c[3]*mb*hb[i]); }; }
/* The shortest way from A, heading ha, to B, heading hb, with no bend tighter than r: an arc, a straight or a third arc, and
   an arc (Dubins). For a line that turns back right behind a station, where one curve would come to a point: it goes round
   in a loop, as trams do at the end of their line. f(q): the place at the part q of the way; len: how long that is. */
function bendLoop(A,ha,B,hb,r){ const PI2=Math.PI*2, mod=a=>((a%PI2)+PI2)%PI2, ta=Math.atan2(ha[1],ha[0]), tb=Math.atan2(hb[1],hb[0]), mid=(P,t,s)=>[P[0]-r*s*Math.sin(t),P[1]+r*s*Math.cos(t)]; let best=null;
  // parts: [turn (1, -1, 0 straight), length, heading at its start, place there]
  const add=q=>{ const len=q.reduce((a,b)=>a+b[1],0); if(!best||len<best.len) best={len,q}; };
  for(const s of [1,-1]) for(const z of [1,-1]){ const a=mid(A,ta,s), b=mid(B,tb,z), D=dist(a[0],a[1],b[0],b[1]), ph=Math.atan2(b[1]-a[1],b[0]-a[0]); if(s!==z&&D<2*r) continue; const th=s===z?ph:ph+s*Math.asin(Math.min(1,2*r/D)), S=s===z?D:Math.sqrt(D*D-4*r*r); add([[s,r*mod(s*(th-ta))],[0,S],[z,r*mod(z*(tb-th))]]);
    if(s===z&&D<4*r) for(const g of [1,-1]){ const w=ph+g*Math.acos(D/(4*r)), c=[a[0]+2*r*Math.cos(w),a[1]+2*r*Math.sin(w)], an=(p,q)=>Math.atan2(q[1]-p[1],q[0]-p[0]); add([[s,r*mod(s*(w-an(a,A)))],[-s,r*mod(-s*(an(c,b)-an(c,a)))],[s,r*mod(s*(an(b,B)-an(b,c)))]]); } }
  const at=[[A,ta]]; for(const [s,l] of best.q){ const [p,t]=at[at.length-1]; at.push(go(p,t,s,l)); } function go(p,t,s,l){ if(!s) return [[p[0]+Math.cos(t)*l,p[1]+Math.sin(t)*l],t]; const c=mid(p,t,s), u=t+s*l/r; return [[c[0]+r*s*Math.sin(u),c[1]-r*s*Math.cos(u)],u]; }
  return {len:best.len,f:q=>{ let l=clamp(q,0,1)*best.len, i=0; while(i<2&&l>best.q[i][1]){ l-=best.q[i][1]; i++; } return go(at[i][0],at[i][1],best.q[i][0],l)[0]; }}; }
/* The stretch of a line from its i-th stop to the next, as the 3D view lays it: from station to station as they stand there
   (st3Bend), without the folds in the drawing, and with bends for its corners. Worked out once for every stretch drawn. */
const ST3W=new WeakMap();
function st3Way(L,i){ const p=L.paths[i], a=L.stops[i], b=L.stops[(i+1)%L.stops.length], M=st3Moves(), k=[p.length,M.get(a),M.get(b),p[0],p[p.length>>1],p[p.length-1]].join('|'); let r=ST3W.get(p); if(!r||r.k!==k) ST3W.set(p,r={k,q:bendCorners(bendBack(st3Bend(p,a,b)))}); return r.q; }
/* A pen that is let go a little beyond a station builds it all the same, and the line as drawn then runs on past the stop
   and comes back to it. No track is laid like that: where a stretch turns back on itself, close beside the way it came,
   what lies beyond is left out. */
function bendBack(p){ for(let g=0;g<3;g++){ if(p.length<3) return p; const c=[0]; for(let i=1;i<p.length;i++) c.push(c[i-1]+dist(p[i-1][0],p[i-1][1],p[i][0],p[i][1])); const len=c[c.length-1], n=Math.round(len/0.25); if(n<6) return p;
    const e=len/n, q=[]; for(let i=0;i<=n;i++) q.push(polyAt(p,c,i*e)); let b=null;
    for(let t=2;t<n-1;t++){ const x=q[t][0]-q[t-2][0], y=q[t][1]-q[t-2][1], v=q[t+2][0]-q[t][0], w=q[t+2][1]-q[t][1]; if(x*v+y*w>-0.6*Math.hypot(x,y)*Math.hypot(v,w)) continue;
      for(let i=t-1;i>=0&&t-i<60;i--) for(let j=t+1;j<=n&&j-t<60;j++){ const h=dist(q[i][0],q[i][1],q[j][0],q[j][1]), r=(j-i)*e-3*h; if(h<0.9&&r>0.6&&(!b||r>b.r)) b={r,h,u:i*e,v:j*e}; } }
    if(!b) return p; const u=Math.max(0,b.u-2.2*b.h), v=b.v>len-0.01?len:Math.min(len,b.v+2.2*b.h), o=[polyAt(p,c,0)]; for(let i=1;i<p.length;i++) if(c[i]<u-0.02) o.push(p[i]); if(u>0.02) o.push(polyAt(p,c,u)); if(v<len-0.02) o.push(polyAt(p,c,v)); for(let i=1;i<p.length-1;i++) if(c[i]>v+0.02) o.push(p[i]); o.push(p[p.length-1]); p=o; } return p; }
/* A stretch of a line as it was drawn, from one stop to the next, with its sharp corners (more than 35° within 45 m) made
   into bends that a train can take. */
function bendCorners(p){ const c=[0]; for(let i=1;i<p.length;i++) c.push(c[i-1]+dist(p[i-1][0],p[i-1][1],p[i][0],p[i][1])); const len=c[c.length-1], at=u=>polyAt(p,c,u); if(p.length<3||len<0.6) return p;
  const turn=u=>{ const a=at(u-0.15), b=at(u), d=at(u+0.15), x=b[0]-a[0], y=b[1]-a[1], v=d[0]-b[0], w=d[1]-b[1]; return Math.abs(Math.atan2(x*w-y*v,x*v+y*w)); }, R=[]; for(let u=0.15;u<=len-0.15;u+=0.05) if(turn(u)>0.6){ const r=R[R.length-1]; if(r&&u-r[1]<0.5) r[1]=u; else R.push([u,u]); } if(!R.length) return p;
  const o=[]; let from=0; const keep=to=>{ for(let i=0;i<p.length;i++) if(c[i]>from+0.02&&c[i]<to-0.02) o.push(p[i]); }; o.push(p[0]);
  R.forEach(([a,b],i)=>{ const lo=Math.max(from,0), hi=i<R.length-1?(b+R[i+1][0])/2:len; let best=null; for(let w=0.35;w<1.25;w+=0.15){ const u=Math.max(lo,a-w), v=Math.min(hi,b+w), h=q=>{ const m=at(q-0.05), n=at(q+0.05), l=dist(m[0],m[1],n[0],n[1])||1; return [(n[0]-m[0])/l,(n[1]-m[1])/l]; }, f=bendOver(at(u),h(clamp(u,0.05,len-0.05)),at(v),h(clamp(v,0.05,len-0.05)),0,1), n=Math.max(6,Math.ceil((v-u)/0.1)), q=[]; for(let k=0;k<=n;k++) q.push(f(k/n)); const r=bendTight([at(Math.max(0,u-0.1)),...q,at(Math.min(len,v+0.1))]); if(!best||r>best.r+0.02) best={r,u,v,q}; if(r>=0.4) break; }
    keep(best.u); if(best.u>from+0.02||!i) for(const q of best.q.slice(best.u<0.02?1:0)) o.push(q); else for(const q of best.q.slice(1)) o.push(q); from=best.v; });
  keep(len); if(from<len-0.02) o.push(p[p.length-1]); else o[o.length-1]=p[p.length-1]; return o; }
// the radius of the tightest bend along some points
function bendTight(p){ let r=9; for(let i=2;i<p.length;i++){ const ax=p[i-1][0]-p[i-2][0], ay=p[i-1][1]-p[i-2][1], bx=p[i][0]-p[i-1][0], by=p[i][1]-p[i-1][1], a=Math.abs(Math.atan2(ax*by-ay*bx,ax*bx+ay*by)); if(a>1e-6) r=Math.min(r,(Math.hypot(ax,ay)+Math.hypot(bx,by))/2/a); } return r; }
// how often one run of points crosses another
function bendCuts(p,q){ let n=0; for(let i=1;i<p.length;i++){ const a=p[i-1], b=p[i], x0=Math.min(a[0],b[0]), x1=Math.max(a[0],b[0]), y0=Math.min(a[1],b[1]), y1=Math.max(a[1],b[1]), dx=b[0]-a[0], dy=b[1]-a[1]; for(let k=1;k<q.length;k++){ const c=q[k-1], d=q[k]; if(c[0]<x0&&d[0]<x0||c[0]>x1&&d[0]>x1||c[1]<y0&&d[1]<y0||c[1]>y1&&d[1]>y1) continue;
      const ex=d[0]-c[0], ey=d[1]-c[1], s=dx*(c[1]-a[1])-dy*(c[0]-a[0]), t=dx*(d[1]-a[1])-dy*(d[0]-a[0]), u=ex*(a[1]-c[1])-ey*(a[0]-c[0]), v=ex*(b[1]-c[1])-ey*(b[0]-c[0]); if((s>0)!==(t>0)&&(u>0)!==(v>0)) n++; } } return n; }
