/* ---------- junctions: where a branch's track leaves its line's (3D only) ----------
   The trains that run onto a branch call at the line's own platforms, on the line's own track (see 39-services). So at
   the junction a branch has neither platforms nor track of its own: as far as the platforms' end, or for as long as the
   two were drawn on top of one another, its path is a copy of the line's, heights and all, and from there it curves away.
   Where the two are still close there is one wide viaduct, or one wide tunnel, with no parapet and no wall between them.
   P.jn: this path is laid like that (S: the service that runs on it). P.j, once it is: Q, the path it leaves; uJ, where
   along that the junction is, and sg, which way the branch sets out; u0, how far it is the line's track (s0 on that);
   ud, from where its own is drawn; us and ut, from where its viaduct and its tunnel are clear of all others (tt: the
   place on the line's beside ut); end: the line ends at the junction. P.jv and P.jt, for both of them: the stretches
   [from, to, side] where a viaduct or a tunnel is open to the track beside it (side: as in w3dSweep). P.go: at which
   ends of a line a branch goes on (1: the far one, 2: the near one). */
const TK_J=0.47;      // how far beyond the middle of a platform a track may leave: clear of its end
const jnCum=pts=>{ const c=[0]; for(let i=1;i<pts.length;i++) c.push(c[i-1]+dist(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1])); return c; };
// a path's points from ua on, one way (d) or the other, for a distance w (round a ring if need be), with their heights
function jnAlong(Q,ring,ua,d,w){ const len=Q.cum[Q.cum.length-1], at=t=>{ const u=ua+d*t; return ring?((u%len)+len)%len:clamp(u,0,len); }, ts=[], T=[0], o={pts:[],Y:[],hill:[]};
  for(const c of Q.cum){ let t=d*(c-ua); if(ring) t=((t%len)+len)%len; if(t>1e-3&&t<w-1e-3) ts.push(t); } ts.sort((a,b)=>a-b); for(const t of ts) if(t-T[T.length-1]>1e-3) T.push(t); if(w-T[T.length-1]>1e-6) T.push(w);
  for(const t of T){ const u=at(t); o.pts.push(polyAt(Q.pts,Q.cum,u)); o.Y.push(w3dHAt(Q,u)); o.hill.push(!!(Q.hill&&Q.hill[clamp(trainSeg(Q.cum,u),0,Q.pts.length-1)])); } return o; }
const jnAll=()=>trainLines().filter(S=>S.own&&S.own._p3&&S.own._p3.jn===S&&S.up._p3);
function jnLay(){ const A=jnAll(); for(const S of A) jnOne(S); if(A.length) jnOpen(A); }
// (the place s beyond the junction on the path the branch leaves, and beyond that path's end straight on)
const jnAt=j=>s=>{ const u=j.uJ+j.sg*s, l=j.len; return tkAt(j.Q,j.ring?((u%l)+l)%l:u); };
function jnOne(S){ const L=S.own, M=S.up, P=L._p3, Q=M._p3, kJ=M.stops.indexOf(L.stops[0]), sg=-S.dir, uJ=Q.sU[kJ], len=Q.cum[Q.cum.length-1], ring=!!M.loop, j={Q,uJ,sg,ring,len}, at=jnAt(j);
  const room=j.room=ring?len/2:sg>0?len-uJ:uJ, end=j.end=room<0.05, lb=P.sU[1];
  // for how long the two were drawn on top of one another: so far the branch is on the line's track (and past the platforms of any station on it)
  let sd=0, ss=0; for(let s=0.1;s<Math.min(lb-0.5,room);s+=0.1){ const p=polyAt(P.pts,P.cum,s), q=jnNear(p,at,Math.max(0,ss-0.1),ss+0.6); if(q[0]>0.22) break; sd=s; ss=q[1]; }
  let u0=end?TK_J:Math.max(TK_J,ss); if(!end) M.stops.forEach((_,k)=>{ if(k===kJ) return; let e=sg*(Q.sU[k]-uJ); if(ring) e=((e%len)+len)%len; if(e>0&&u0>e-TK_J&&u0<e+TK_J) u0=ss>e-0.25&&e+TK_J<room-0.02?e+TK_J:Math.max(TK_J,e-TK_J); });
  /* The curve from there onto the branch's own path: it is met as soon as that can be done without too tight a bend (150 m),
     else where the bend is widest, and never through a building the city keeps clear. */
  const A=at(u0), A1=at(u0-0.05), hl=dist(A[0],A[1],A1[0],A1[1])||1, ha=[(A[0]-A1[0])/hl,(A[1]-A1[1])/hl], s0=sd+u0-ss, top=lb-0.5;
  const curve=s1=>{ const B=polyAt(P.pts,P.cum,s1), hb=polyHead(P.pts,P.cum,s1,0.08), D=dist(A[0],A[1],B[0],B[1]), h=D*0.4, n=Math.max(4,Math.ceil(D/0.12)), o=[]; let r=1e9, hit=0;
    for(let i=1;i<=n;i++){ const t=i/n, v=1-t, a=v*v*v, b=3*v*v*t, c=3*v*t*t, d=t*t*t; o.push([0,1].map(e=>a*A[e]+b*(A[e]+ha[e]*h)+c*(B[e]-hb[e]*h)+d*B[e])); if(i>2&&i<n&&keepAt(o[i-1][0],o[i-1][1])) hit++; }
    const q=[A1,A,...o,polyAt(P.pts,P.cum,s1+0.12)]; for(let i=2;i<q.length;i++){ const ax=q[i-1][0]-q[i-2][0], ay=q[i-1][1]-q[i-2][1], bx=q[i][0]-q[i-1][0], by=q[i][1]-q[i-1][1], a=Math.abs(Math.atan2(ax*by-ay*bx,ax*bx+ay*by)); if(a>1e-6) r=Math.min(r,(Math.hypot(ax,ay)+Math.hypot(bx,by))/2/a); } return {s1,o,v:Math.min(r,1)-hit}; };
  let best=null; for(let s=s0+0.5;s<=Math.min(top,s0+5);s+=0.25){ const c=curve(s); if(!best||c.v>best.v+1e-3) best=c; if(c.v>=1) break; } if(!best) best=curve(clamp(top,0.15,Math.max(0.15,lb-0.05)));
  const own=end?{pts:[at(0),at(u0/2),A],Y:[0,0,0].map(()=>w3dHAt(Q,uJ))}:jnAlong(Q,ring,uJ,sg,u0), n0=own.pts.length-1, n=best.o.length, pts=own.pts.slice(), Y=own.Y.slice();
  best.o.forEach((p,i)=>{ pts.push(p); Y.push(w3dHAt(P,lerp(Math.min(s0,best.s1),best.s1,(i+1)/n))); }); for(let v=0;v<P.pts.length;v++) if(P.cum[v]>best.s1+0.02){ pts.push(P.pts[v]); Y.push(P.Y[v]); }
  P.pts=pts; P.Y=Y; P.cum=jnCum(pts); j.u0=P.cum[n0]; j.s0=u0; j.ud=end?0.4:j.u0; j.us=j.ut=j.ud; j.tt=u0; P.j=j; w3dStopsOn(L); if(end) Q.go=(Q.go||0)|(sg>0?1:2); }
// the nearest place to p on a track given by at, between a and b: how far away it is, and where
function jnNear(p,at,a,b,fine){ let bd=1e9, bt=a; const go=(x,y,s)=>{ for(let t=x;t<=y+1e-6;t+=s){ const q=at(t), d=dist(p[0],p[1],q[0],q[1]); if(d<bd){ bd=d; bt=t; } } }; go(a,b,0.03); if(fine){ go(Math.max(a,bt-0.03),bt+0.03,0.003); go(Math.max(a,bt-0.003),bt+0.003,0.0003); } return [bd,bt]; }
const jnSide=(p,q,h)=>(p[1]-q[1])*h[0]-(p[0]-q[0])*h[1]>=0?1:-1;      // on which side of a track, at q and heading h, p lies
/* From where on a viaduct, or a tunnel, of its own has room beside the line's, and beside another branch's that leaves at
   the same place: as far as that the sides that face each other are open. */
function jnOpen(A){ const add=(R,k,a,b,s,l)=>{ const Z=R[k]||(R[k]=[]), lo=Math.min(a,b), hi=Math.max(a,b); Z.push([lo,hi,s]); if(l&&lo<0) Z.push([lo+l,hi+l,s]); if(l&&hi>l) Z.push([lo-l,hi-l,s]); };
  // (the two walls start where they would just touch: a little sooner, and they cross; later, and one sees out between them)
  const W=[['jv',DECK*2+0.0012,'us'],['jt',TUN_W*2-0.0006,'ut']], clear=(P,u0,at,room,w)=>{ const far=Math.max(u0+0.1,P.sU[1]-0.5), nr=(u,f)=>{ const p=polyAt(P.pts,P.cum,u), q=jnNear(p,at,Math.max(0,u-1.5),Math.min(room,u+0.3),f); return [u,q[1],p,at(q[1]),q[0]]; };
    let u=u0; while(u<far&&nr(u)[4]<w) u+=0.03; let a=Math.max(u0,u-0.03), b=u; for(let k=0;k<7;k++){ const m=(a+b)/2; if(nr(m,1)[4]<w) a=m; else b=m; } return nr(b,1); };
  A.forEach((S,i)=>{ const P=S.own._p3, j=P.j, Q=j.Q, at=jnAt(j), hd=u=>polyHead(P.pts,P.cum,u,0.05);
    if(!j.end) for(const [k,w,e] of W){ const [u,t,p,q]=clear(P,j.u0,at,j.room,w), uq=j.uJ+j.sg*t, h=polyHead(Q.pts,Q.cum,j.ring?((uq%j.len)+j.len)%j.len:uq,0.05); add(P,k,-9,u,jnSide(q,p,hd(u))); add(Q,k,j.uJ+j.sg*(j.s0+0.01),j.uJ+j.sg*t,jnSide(p,q,h),j.ring?j.len:0); j[e]=Math.max(j[e],u); }
    for(const O of A.slice(0,i)){ const R=O.own._p3, o=R.j; if(o.Q!==Q||o.sg!==j.sg||Math.abs(o.uJ-j.uJ)>0.01||Math.abs(o.u0-j.u0)>0.3) continue; const lenR=R.cum[R.cum.length-1];
      for(const [k,w,e] of W){ const [u,t,p,q]=clear(P,Math.max(j.u0,o.u0),v=>polyAt(R.pts,R.cum,v),lenR,w); add(P,k,-9,u,jnSide(q,p,hd(u))); add(R,k,-9,t,jnSide(p,q,polyHead(R.pts,R.cum,t,0.05))); j[e]=Math.max(j[e],u); o[e]=Math.max(o[e],t); } } });
  for(const S of A){ const P=S.own._p3, j=P.j; if(!j.end) j.tt=jnNear(polyAt(P.pts,P.cum,j.ut),jnAt(j),0,Math.min(j.room,j.ut+0.3))[1]; } }
/* The branch's track keeps the line's height for as long as it lies on it or beside it, and comes to its own from there
   (put right again after every step of the level plan that may have moved either). */
function jnY(){ for(const S of trainLines()){ const P=S.own&&S.own._p3, j=P&&P.j; if(!j) continue; const y=u=>{ const w=j.uJ+(j.end?0:j.sg*(u<=j.u0?u*j.s0/j.u0:lerp(j.s0,j.tt,(u-j.u0)/((j.ut-j.u0)||1)))); return w3dHAt(j.Q,j.ring?((w%j.len)+j.len)%j.len:w); };
    const e0=j.ut, e1=Math.max(e0+0.35,Math.min(e0+2.4,P.sU[1]-0.45)), dy=y(e0)-w3dHAt(P,e0); for(let v=0;v<P.pts.length;v++){ const u=P.cum[v]; if(u<=e0) P.Y[v]=y(u); else if(u<e1) P.Y[v]+=dy*(1-smooth(u,e0,e1)); else break; } } }
// is this where a branch leaves its line, or two branches leave it together: there they meet at one level, as they should; and what crosses the track they share is the line's affair
function jnSame(P,Q,u,v){ const a=P.j, b=Q.j; return !!(a&&u<a.u0||b&&v<b.u0||a&&u<a.ut+0.4&&(a.Q===Q||b&&b.Q===a.Q&&v<b.ut+0.4)||b&&b.Q===P&&v<b.ut+0.4); }
// stretches cut at every place where a side opens or closes: [from, to, the open side or sides (0: none, 1, -1, 2: both)]
function jnSplit(spans,Z){ if(!Z) return spans.map(q=>[q[0],q[1],0]); const o=[]; for(const [a,b] of spans){ const C=[a,b]; for(const z of Z) for(const u of [z[0],z[1]]) if(u>a+0.005&&u<b-0.005) C.push(u); C.sort((p,q)=>p-q); for(let i=1;i<C.length;i++){ const m=(C[i-1]+C[i])/2, on=s=>Z.some(z=>z[2]===s&&m>z[0]&&m<z[1]), l=on(1), r=on(-1); if(C[i]-C[i-1]>1e-3) o.push([C[i-1],C[i],l&&r?2:l?1:r?-1:0]); } } return o; }
const jnShut=(o,s)=>!o||o===-s;      // has the track a parapet or a wall on side s
const jnTube=o=>[2,...(jnShut(o,1)?[4]:[]),...(jnShut(o,-1)?[6]:[])];      // the roof and the walls of a tunnel (see w3dTube)
// the painted track. Where a branch's lies on its line's it passes just beneath it, and its rails are drawn once more on top
function jnBed(P,a,b,kind,c,dy,out){ const j=P.j; if(j&&a<j.ut-0.01){ const m=Math.min(b,j.ut), w=tkU('white')[0]+0.03; out.push(w3dBed(P,a,m,kind,c,(dy||0)-0.0003),w3dSweep(w3dRun3(P,a,m),[W3D_TO,-W3D_TO].flatMap(o=>[TK_GA,-TK_GA].map(r=>[o+r-0.0004,TK_BED+0.0003,o+r+0.0004,TK_BED+0.0003,w,w,kind==='bed'?0xcdd0d3:0x73767a])))); if(b<=m+0.01) return; a=m; } out.push(w3dBed(P,a,b,kind,c,dy)); }
/* The way of the trains that run onto a branch, as one path: the line's track from its end (on a ring, from half a platform
   before the stop where they turn) as far as the junction, and the branch's from there. on: which stretches of which paths
   it is made of. */
function jnTracks(){ const A=jnAll(); for(const S of A){ S._p3=null; const P=S.own._p3, j=P.j, V=S.up._p3; let o, sU, on, jt=[], w;
    if(S.up.br){ const q=trainOf(S.up), U=q._p3; if(!U) continue; const jx=q.at[S.up.id][S.up.stops.indexOf(S.own.stops[0])]; w=U.sU[jx]; o=jnAlong(U,false,0,1,w); sU=U.sU.slice(0,jx+1); on=U.on.slice(0,-1).concat([[V,0,j.uJ]]); jt=(U.jt||[]).filter(z=>z[0]<w-0.01); }
    else { const len=j.len, [kT,dir]=S.turn, d=-dir, mod=u=>j.ring?((u%len)+len)%len:u, ua=mod(V.sU[kT]-(j.ring?d*0.5:0)), dd=u=>mod(d*(u-ua)), a=d>0?ua:j.uJ, b=d>0?j.uJ:ua; w=dd(j.uJ); o=jnAlong(V,j.ring,ua,d,w); sU=[]; S.at[S.up.id].forEach((i,k)=>{ if(i>=0) sU[i]=dd(V.sU[k]); }); on=a<=b?[[V,a,b]]:[[V,a,len],[V,0,b]];
      for(const z of V.jt||[]){ const p=dd(z[d>0?0:1]), q=dd(z[d>0?1:0]); if(p<w-0.01&&q>p&&q-p<9) jt.push([p,Math.min(q,w),z[2]*d]); } }
    const pts=o.pts.concat(P.pts.slice(1)); jt=jt.concat((P.jt||[]).map(z=>[Math.max(j.ud,z[0])+w,z[1]+w,z[2]]));
    S._p3={pts,cum:jnCum(pts),Y:o.Y.concat(P.Y.slice(1)),hill:o.hill.concat((P.hill||[]).slice(1)),sU:sU.concat(P.sU.slice(1).map(u=>w+u)),on:on.concat([[P,0,1e9]]),jt:jt.length?jt:null,loop:!!S.root.loop,sched:null,schedR:null}; }
  for(const R of new Set(A.map(S=>S.root))){ const SS=A.filter(S=>S._p3&&S.root===R); if(SS.length) svcPlan(R,SS,trainAt(R,0).n,jnTimes(R),jnTimes).forEach((v,i)=>{ SS[i]._p3.sv=v; }); } }
// when a train that keeps the timetable leaves each stop, in seconds from the first
function jnTimes(L){ const U=L._p3.sU, r=isRapid(L), v=r?W_SPD.rapid:W_SPD.ride, a=r?W_ACC.rapid:W_ACC.ride, dw=r?6:W_DWELL, o=[0]; for(let i=1;i<U.length;i++){ const d=Math.abs(U[i]-U[i-1]); o.push(o[i-1]+(d<1e-4?0:runTime(d,v,a)+dw)); } return o; }
