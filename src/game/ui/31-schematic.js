/* ---------- the schematic map: every stretch of track at a multiple of 45 degrees ----------
   The export's second style, after the printed maps of the Tokyo and Beijing metros. Distances are let go of (a crowded
   centre is spread out, empty country pulled in), directions are kept: a line that runs north-east runs north-east here.

   Laying it out:
   1. The network is cut into stretches between junctions (a station where lines meet, part or end).
   2. Where the stations would like to be: every piece of line keeps the way it really points and only its length is
      evened out, stations with no line between them keep the way they lie to one another, and none may come nearer to
      another than their names need. That is a system of springs, solved exactly. Then every line is looked at whole and
      straightened into runs at multiples of 45 degrees with as few bends as its course allows, a ring into an octagon
      of its own shape; and the springs are solved again for those directions.
   3. On a grid the junctions take the free points nearest to that, and the stretches are routed between them one by
      one, each by the cheapest path: a step costs 1, a bend a good deal more, straying from its course the more the
      further, crossing another line more than all of them. Which way each stretch leaves a junction is settled for all
      of them together, in the order they really lie round it, with the lines that go through going straight.
   4. Then it is gone over a few times: a junction, or a straight row of them, is tried a step to every side with all
      its stretches routed anew, and stays where the whole is better for it.
   The same network always gives the same picture. It is worked out in slices, so the page goes on breathing.
   Drawing it: lines that share a stretch run side by side; a station on several lines is a white bar across them, a
   junction a white ring; names keep to one side along a line where they can (see schNames); each line is named in a tag
   at its ends; a key of all the lines goes along the bottom and the title at the top. A line and its branches are one. */
const SCH_DIRS=[...Array(8)].map((_,k)=>[Math.round(Math.cos(k*Math.PI/4)*1e9)/1e9,Math.round(Math.sin(k*Math.PI/4)*1e9)/1e9]);
const sch8=(dx,dy)=>{ let b=0, bd=-2; const l=Math.hypot(dx,dy)||1; SCH_DIRS.forEach((d,k)=>{ const c=(dx*d[0]+dy*d[1])/l; if(c>bd){ bd=c; b=k; } }); return b; };
const SCH_STEP=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const schTurn=(a,b)=>{ const d=Math.abs(a-b)%8; return d>4?8-d:d; };
// a polyline set off to one side by off, the corners mitred so that lines side by side keep their distance round a bend
function schOff(pts,off){ const n=pts.length, o=[];
  for(let i=0;i<n;i++){ let nx=0, ny=0, k=0; const ns=[];
    for(const [a,b] of [[i-1,i],[i,i+1]]){ if(a<0||b>=n) continue; const dx=pts[b][0]-pts[a][0], dy=pts[b][1]-pts[a][1], l=Math.hypot(dx,dy); if(l<1e-9) continue; ns.push([-dy/l,dx/l]); }
    for(const q of ns){ nx+=q[0]; ny+=q[1]; k++; } const l=Math.hypot(nx,ny)||1; nx/=l; ny/=l; const cs=ns.length?Math.max(0.5,nx*ns[0][0]+ny*ns[0][1]):1;
    o.push([pts[i][0]+nx*off/cs,pts[i][1]+ny*off/cs]); }
  return o; }
const schLen=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// where the stations go and how the stretches run, in steps of the grid; null if the picture is not wanted any more (ok)
async function schLayout(built,ok){
  let slice=performance.now(); const late=()=>performance.now()-slice>16, rest=async()=>{ await exPause(); slice=performance.now(); return ok(); };
  // (in steps of the grid: the usual distance between stations, and the least between two junctions; then what things cost)
  const HOP=1.8, KEYGAP=4, KNEAR=0.15, BEND=[0,4,9,17,30], THRU=[0,1.8,5,11,24], OFF=[0,2.4,6,13,24], KDEV=0.025, KPOS=0.05, KPORT=0.7, KCROSS=12, RING=28, SWING=0.4, LOST=200;
  const ids=[...new Set(built.flatMap(L=>L.stops))], n=ids.length, idx=new Map(ids.map((id,i)=>[id,i])), geo=ids.map(id=>{ const s=stById(id); return [s.x,s.y]; });
  // the network as stations and the pieces between them, each with the lines along it
  const E=new Map(), key=(a,b)=>a<b?a+'-'+b:b+'-'+a, runs=[];
  for(const L of built){ const S=L.stops.map(id=>idx.get(id)), m=L.loop?S.length:S.length-1; runs.push([L,L.loop?[...S,S[0]]:S]); for(let i=0;i<m;i++){ const a=S[i], b=S[(i+1)%S.length]; if(a===b) continue; const k=key(a,b); if(!E.has(k)) E.set(k,{a:Math.min(a,b),b:Math.max(a,b),lines:[]}); const e=E.get(k); if(!e.lines.includes(L)) e.lines.push(L); } }
  const edges=[...E.values()], adj=ids.map(()=>[]); edges.forEach(e=>{ e.lines.sort(lineOrd); e.sk=e.lines.map(L=>L.id).join(); adj[e.a].push(e); adj[e.b].push(e); });
  const other=(e,i)=>e.a===i?e.b:e.a, isRing=ch=>ch.lines.some(L=>L.loop);
  // 1. stretches: from junction to junction (a junction: where lines meet, part or end)
  const isKey=adj.map(a=>a.length!==2||a[0].sk!==a[1].sk), chains=[], done=new Set();
  const walk=(i,e0)=>{ const st=[i]; let e=e0, v=i; for(;;){ done.add(e); const u=other(e,v); st.push(u); if(isKey[u]) break; const nx=adj[u].find(q=>q!==e); if(!nx||done.has(nx)){ isKey[u]=true; break; } v=u; e=nx; } chains.push({st,lines:e0.lines}); };
  for(let i=0;i<n;i++) if(isKey[i]) for(const e of adj[i]) if(!done.has(e)) walk(i,e);
  for(const e of edges) if(!done.has(e)){ isKey[e.a]=true; for(const f of adj[e.a]) if(!done.has(f)) walk(e.a,f); }      /* a ring no other line touches */
  for(const ch of chains.slice()) if(ch.st[0]===ch.st[ch.st.length-1]&&ch.st.length>3){ const h=ch.st.length>>1; isKey[ch.st[h]]=true; chains.push({st:ch.st.slice(h),lines:ch.lines}); ch.st=ch.st.slice(0,h+1); }      /* one that comes back to where it left: cut half-way, so that every stretch has two ends */
  // 2. where the stations would like to be. The springs: [a, b, the way from a to b, how stiff]; near: for each station the nearest in each of the eight directions
  const hop=e=>schLen(geo[e.a],geo[e.b])||1e-6, hs=edges.map(hop).sort((p,q)=>p-q), L0=Math.max(0.5,hs[hs.length>>1]||1), cnt=adj.map(a=>new Set(a.flatMap(e=>e.lines.map(lineKey))).size);
  const near=[], seen=new Set(E.keys()); for(let i=0;i<n;i++){ const best=new Array(8).fill(-1), bd=new Array(8).fill(1e9); for(let j=0;j<n;j++){ if(j===i) continue; const dx=geo[j][0]-geo[i][0], dy=geo[j][1]-geo[i][1], d=dx*dx+dy*dy, o=Math.floor(Math.atan2(dy,dx)/(Math.PI/4)+8.5)%8; if(d<bd[o]){ bd[o]=d; best[o]=j; } }
    for(const j of best){ if(j<0) continue; const k=key(i,j); if(!seen.has(k)){ seen.add(k); near.push([i,j]); } } }
  const fit=(T,from,mu)=>{ const xy=[0,1].map(c=>{      /* least squares, by conjugate gradients */
      const D=new Float64Array(n).fill(mu), b=new Float64Array(n), x=new Float64Array(n); for(let i=0;i<n;i++){ b[i]=mu*from[i][c]; x[i]=from[i][c]; } for(const t of T){ const w=t[4]; D[t[0]]+=w; D[t[1]]+=w; b[t[1]]+=w*t[2+c]; b[t[0]]-=w*t[2+c]; }
      const mul=v=>{ const o=new Float64Array(n); for(let i=0;i<n;i++) o[i]=D[i]*v[i]; for(const t of T){ o[t[0]]-=t[4]*v[t[1]]; o[t[1]]-=t[4]*v[t[0]]; } return o; };
      const r=mul(x).map((v,i)=>b[i]-v), z=r.map((v,i)=>v/D[i]), p=z.slice(); let rz=r.reduce((s,v,i)=>s+v*z[i],0);
      for(let k=0;k<400&&rz>1e-7;k++){ const q=mul(p), al=rz/p.reduce((s,v,i)=>s+v*q[i],0); for(let i=0;i<n;i++){ x[i]+=al*p[i]; r[i]-=al*q[i]; z[i]=r[i]/D[i]; } const r2=r.reduce((s,v,i)=>s+v*z[i],0), be=r2/rz; rz=r2; for(let i=0;i<n;i++) p[i]=z[i]+be*p[i]; }
      return x; }); return ids.map((_,i)=>[xy[0][i],xy[1][i]]); };
  let f0=1;      /* solved, and whichever two still come too near one another pushed apart, the way they lie (way), until none do */
  const spread=async(T,from,mu,way,times)=>{ const held=new Map(); for(let it=0;;it++){ if(late()&&!await rest()) return null; const X=fit([...T,...held.values()],from,mu); if(it>=times) return X; let few=0;
      for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){ const dx=X[j][0]-X[i][0], dy=X[j][1]-X[i][1], least=(isKey[i]&&isKey[j]?KEYGAP*0.85:isKey[i]||isKey[j]?HOP*0.95:HOP*0.8)*f0; if(dx*dx+dy*dy>=least*least*0.95) continue; const gx=way[j][0]-way[i][0], gy=way[j][1]-way[i][1], l=Math.hypot(gx,gy)||1, k=key(i,j), h=held.get(k); if(h) h[4]=Math.min(6,h[4]*1.7); else held.set(k,[i,j,gx/l*least*1.05,gy/l*least*1.05,0.8]); few++; }
      if(!few) return X; } };
  // 2a. every piece keeps the way it really points; the short ones are drawn out and the long ones pulled in, the more so near a junction
  const T1=[], big=ids.map(()=>[0,0]), pull=(i,j,t,w)=>{ const a=geo[i], b=geo[j], l=schLen(a,b)||1e-6; T1.push([i,j,(b[0]-a[0])/l*t,(b[1]-a[1])/l*t,w]); };
  for(const ch of chains){ const st=ch.st, k=st.length-2, inner=adj[st[0]].length>1&&adj[st[k+1]].length>1, h=inner?Math.max(KEYGAP/(k+1),HOP):HOP; for(let i=1;i<st.length;i++){ const e=E.get(key(st[i-1],st[i])), l=hop(e), t=h*clamp(Math.sqrt(l/L0),0.85,1.8)*(k<1&&inner?1+0.1*(Math.min(cnt[e.a],cnt[e.b],4)-2):1); pull(e.a,e.b,t,1); for(const q of [e.a,e.b]){ big[q][0]+=Math.log(t/l); big[q][1]++; } } }
  for(const [i,j] of near){ const l=schLen(geo[i],geo[j])||1e-6, m=(big[i][0]/(big[i][1]||1)+big[j][0]/(big[j][1]||1))/2; pull(i,j,Math.max(isKey[i]&&isKey[j]?KEYGAP*0.8:HOP,l*Math.exp(m)*Math.pow(Math.max(1,l/L0/1.5),-0.35)),KNEAR*Math.min(1,L0/l)); }
  const P1=await spread(T1,geo.map(p=>[p[0]*HOP/L0,p[1]*HOP/L0]),1e-4,geo,12); if(!P1) return null;
  // the grid, large enough for all of it (and no larger than can be searched in good time)
  const MG=5; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const p of P1){ x0=Math.min(x0,p[0]); y0=Math.min(y0,p[1]); x1=Math.max(x1,p[0]); y1=Math.max(y1,p[1]); }
  f0=Math.min(1,Math.sqrt(24000/((x1-x0+MG*2+1)*(y1-y0+MG*2+1)))); const Gw=Math.ceil((x1-x0)*f0)+MG*2+1, Gh=Math.ceil((y1-y0)*f0)+MG*2+1, N=Gw*Gh;
  for(const p of P1){ p[0]=(p[0]-x0)*f0+MG; p[1]=(p[1]-y0)*f0+MG; }
  const inG=(i,j)=>i>=0&&j>=0&&i<Gw&&j<Gh, xy=q=>[q%Gw,(q/Gw)|0];
  // the searches over it: a state is a point and the way it was entered by (q*8+d); a heap of those still to be looked at
  const G=new Float64Array(N*8), PV=new Int32Array(N*8), ST=new Uint32Array(N*8), DV=new Float32Array(N), DS=new Uint32Array(N), hk=[], hv=[]; let gen=0;
  const push=(f,v)=>{ let i=hk.length; hk.push(f); hv.push(v); while(i>0){ const p=(i-1)>>1; if(hk[p]<=f) break; hk[i]=hk[p]; hv[i]=hv[p]; i=p; } hk[i]=f; hv[i]=v; };
  const pop=()=>{ const v=hv[0], lf=hk.pop(), lv=hv.pop(), m=hk.length; if(m){ let i=0; for(;;){ let l=i*2+1; if(l>=m) break; if(l+1<m&&hk[l+1]<hk[l]) l++; if(hk[l]>=lf) break; hk[i]=hk[l]; hv[i]=hv[l]; i=l; } hk[i]=lf; hv[i]=lv; } return v; };
  // how far (squared) a point lies from a course; and what straying costs (a ring keeps its roundness, however small it is)
  const devOf=(q,C)=>{ if(DS[q]===gen) return DV[q]; const x=q%Gw, y=(q/Gw)|0; let b=1e9; for(let i=1;i<C.length;i++){ const ax=C[i-1][0], ay=C[i-1][1], dx=C[i][0]-ax, dy=C[i][1]-ay, u=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1), d=(ax+dx*u-x)**2+(ay+dy*u-y)**2; if(d<b) b=d; } DS[q]=gen; return DV[q]=b; };
  const bow=(C,ring)=>{ if(!ring) return KDEV; let l=0; for(let i=1;i<C.length;i++) l+=schLen(C[i],C[i-1]); return KDEV*Math.max(1,(RING/(l||1))**2); };
  // 2b. a line by itself, whole, as runs at multiples of 45 degrees that keep close to its course with as few bends as they can: where its stations C come to lie then
  const straight=(C,ring)=>{ const kd=bow(C,ring), src=C[0], dst=C[C.length-1], R=ring?0:2, goal=new Map(); gen++; hk.length=hv.length=0;
    const about=(p,f)=>{ const cx=Math.round(p[0]), cy=Math.round(p[1]); for(let j=cy-R;j<=cy+R;j++) for(let i=cx-R;i<=cx+R;i++) if(inG(i,j)) f(j*Gw+i,((i-p[0])**2+(j-p[1])**2)*KPOS*2); };
    about(dst,(q,c)=>goal.set(q,c)); let best=1e9, bs=-1; const H=(x,y)=>Math.max(0,Math.max(Math.abs(x-dst[0]),Math.abs(y-dst[1]))-R-1)*0.3;
    const step=(q,d,g,from)=>{ const x=q%Gw+SCH_STEP[d][0], y=((q/Gw)|0)+SCH_STEP[d][1]; if(!inG(x,y)) return; const r=y*Gw+x, s=r*8+d, c=g+(d&1?0.423:0.3)+devOf(r,C)*kd; if(ST[s]!==gen||c<G[s]){ ST[s]=gen; G[s]=c; PV[s]=from; push(c+H(x,y),s); } };
    about(src,(q,c)=>{ for(let d=0;d<8;d++) step(q,d,c,-1-q); });
    while(hk.length){ const f=hk[0], s=pop(); if(f>=best) break; const q=s>>3, d=s&7, g=G[s]; if(f-H(q%Gw,(q/Gw)|0)>g+1e-9) continue; const e=goal.get(q); if(e!=null&&g+e<best){ best=g+e; bs=s; } for(let t=-2;t<=2;t++) step(q,(d+t+8)&7,g+BEND[Math.abs(t)],s); }
    if(bs<0) return C; const o=[]; let s=bs; while(s>=0){ o.push(xy(s>>3)); s=PV[s]; } o.push(xy(-1-s)); o.reverse();
    // each station to the nearest point of it, never back past the one before
    const cum=[0]; for(let i=1;i<o.length;i++) cum.push(cum[i-1]+schLen(o[i],o[i-1])); let lo=0;
    return C.map(p=>{ let b=1e9, bp=o[0], bu=lo; for(let i=1;i<o.length;i++){ if(cum[i]<lo-1e-9||cum[i-1]>lo+15) continue; const dx=o[i][0]-o[i-1][0], dy=o[i][1]-o[i-1][1], l=Math.hypot(dx,dy); let u=clamp(((p[0]-o[i-1][0])*dx+(p[1]-o[i-1][1])*dy)/(l*l),0,1); if(cum[i-1]+u*l<lo) u=clamp((lo-cum[i-1])/l,0,1); const x=o[i-1][0]+dx*u, y=o[i-1][1]+dy*u, d=(x-p[0])**2+(y-p[1])**2; if(d<b-1e-9){ b=d; bp=[x,y]; bu=cum[i-1]+u*l; } } lo=bu; return bp; }); };
  let ideal=P1; for(let it=0;it<2;it++){ const T2=near.map(([i,j])=>[i,j,P1[j][0]-P1[i][0],P1[j][1]-P1[i][1],0.1*Math.min(1,2.4/(schLen(P1[i],P1[j])||1e-6))]);
    for(const [L,s] of runs){ if(late()&&!await rest()) return null; const C=s.map(i=>ideal[i]), h=s.length>>1, q=L.loop?[...straight(C.slice(0,h+1),true).slice(0,-1),...straight(C.slice(h),true)]:straight(C,false); for(let i=1;i<s.length;i++) if(s[i]!==s[i-1]) T2.push([s[i-1],s[i],q[i][0]-q[i-1][0],q[i][1]-q[i-1][1],1]); }
    ideal=await spread(T2,P1,0.01,P1,10); if(!ideal) return null; }
  // a stretch that swings far out (a ring's, above all) is held at the top of its swing too
  for(let i=0;i<chains.length;i++){ const ch=chains[i], st=ch.st, m=st.length-1; if(m<3) continue; const a=ideal[st[0]], b=ideal[st[m]], l=schLen(a,b)||1; let d=0, k=0; for(let j=1;j<m;j++){ const p=ideal[st[j]], h=Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/l; if(h>d+1e-6){ d=h; k=j; } } if(d>l*(isRing(ch)?0.24:SWING)&&d>1.5){ isKey[st[k]]=true; chains.push({st:st.slice(k),lines:ch.lines}); ch.st=st.slice(0,k+1); i--; } }
  // 3. on the grid: the junctions first, each at the free point nearest to its place
  const at=new Int32Array(N).fill(-1), pos=new Int32Array(n).fill(-1), inc=ids.map(()=>[]); chains.forEach((ch,c)=>{ ch.a=ch.st[0]; ch.b=ch.st[ch.st.length-1]; inc[ch.a].push(c); inc[ch.b].push(c); ch.C=ch.st.map(i=>ideal[i]); ch.k=ch.st.length-2; ch.kd=bow(ch.C,isRing(ch)); });
  const keys=ids.map((_,i)=>i).filter(i=>isKey[i]).sort((p,q)=>cnt[q]-cnt[p]||inc[q].length-inc[p].length||p-q);
  const clear=(q,i)=>{ const [x,y]=xy(q); for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ if(!inG(x+dx,y+dy)) return false; const o=at[(y+dy)*Gw+x+dx]; if(o>=0&&o!==i) return false; } return true; };
  for(const i of keys){ const [x,y]=ideal[i]; let b=-1, bd=1e9; for(let R=2;R<=N&&b<0;R*=2) for(let j=Math.max(0,Math.round(y)-R);j<=Math.min(Gh-1,Math.round(y)+R);j++) for(let k=Math.max(0,Math.round(x)-R);k<=Math.min(Gw-1,Math.round(x)+R);k++){ const d=(k-x)**2+(j-y)**2, q=j*Gw+k; if(d<bd&&(R<64?clear(q,i):at[q]<0)){ bd=d; b=q; } } pos[i]=b; at[b]=i; }
  // what runs through each point ([stretch, way in, way out]) and along each piece of the grid; xe: the other diagonal of the same square
  const use=new Map(), eu=new Set(), eid=(q,d)=>{ if(d>=4){ q+=SCH_STEP[d][1]*Gw+SCH_STEP[d][0]; d-=4; } return q*4+d; }, xe=(q,d)=>{ const [dx,dy]=SCH_STEP[d]; return dx===dy?eid(q+dx,dx>0?3:7):eid(q+dx,dx>0?5:1); };
  const lay=(c,nodes)=>{ const ch=chains[c]; ch.nodes=nodes; ch.dirs=[]; for(let i=1;i<nodes.length;i++){ const [ax,ay]=xy(nodes[i-1]), [bx,by]=xy(nodes[i]), d=SCH_STEP.findIndex(s=>s[0]===bx-ax&&s[1]===by-ay); ch.dirs.push(d); eu.add(eid(nodes[i-1],d)); } for(let i=1;i<nodes.length-1;i++){ let u=use.get(nodes[i]); if(!u) use.set(nodes[i],u=[]); u.push([c,ch.dirs[i-1],ch.dirs[i]]); } };
  const lift=c=>{ const ch=chains[c], o=ch.nodes; if(!o) return; for(let i=1;i<o.length;i++) eu.delete(eid(o[i-1],ch.dirs[i-1])); for(let i=1;i<o.length-1;i++){ const u=use.get(o[i]); u.splice(u.findIndex(v=>v[0]===c),1); if(!u.length) use.delete(o[i]); } ch.nodes=null; };
  // which of the eight ways out each stretch gets at a junction: in the order they really lie round it, as near to their real headings as may be, a line that goes through going straight
  const door=chains.map(()=>[0,0]); for(const i of keys){ const ends=[]; for(const c of new Set(inc[i])) for(const e of [0,1]){ const ch=chains[c]; if((e?ch.b:ch.a)!==i) continue; const C=e?ch.C.slice().reverse():ch.C; let q=C[C.length-1], s=0; for(let j=1;j<C.length;j++){ const l=schLen(C[j],C[j-1]); if(s+l>=KEYGAP*0.9){ const f=(KEYGAP*0.9-s)/l; q=[C[j-1][0]+(C[j][0]-C[j-1][0])*f,C[j-1][1]+(C[j][1]-C[j-1][1])*f]; break; } s+=l; } ends.push({c,e,w:(Math.atan2(q[1]-ideal[i][1],q[0]-ideal[i][0])/(Math.PI/4)+8)%8,ls:ch.lines}); }
    ends.sort((p,q)=>p.w-q.w||p.c-q.c||p.e-q.e); const m=ends.length, both=ends.map(a=>ends.map(b=>a.ls.filter(L=>b.ls.includes(L)).length)), p=new Array(m), turn=m===2&&cnt[i]<2?[0,5,14,30,40]:THRU; let best=1e9, bp=null;      /* (a bend shows where there is no junction to hide it) */
    const pick=(x,first,sum)=>{ if(sum>=best) return; if(x===m){ best=sum; bp=p.slice(); return; } for(let v=x?p[x-1]+1:first, hi=x?first+7-(m-1-x):first;v<=hi;v++){ p[x]=v; let c=KPORT*(Math.abs(((v-ends[x].w)%8+12)%8-4))**2; for(let y=0;y<x;y++) if(both[y][x]) c+=turn[schTurn((p[y]+4)&7,v&7)]*(0.6+0.4*both[y][x]); else if(schTurn(p[y]&7,v&7)===1) c+=0.5; pick(x+1,first,sum+c); } };
    if(m<=8) for(let f=0;f<8;f++) pick(0,f,0); ends.forEach((a,x)=>{ door[a.c][a.e]=(bp?bp[x]:Math.round(a.w))&7; }); }
  // the cheapest way for a stretch, if it costs less than lim (over: along or over the others too, where there is no way left between them)
  const route=(c,lim=LOST,over=false)=>{ const ch=chains[c], s0=pos[ch.a], t0=pos[ch.b], C=ch.C, [gx,gy]=xy(t0), H=q=>Math.max(Math.abs(q%Gw-gx),Math.abs(((q/Gw)|0)-gy)); gen++; hk.length=hv.length=0; let best=lim, bs=-2;
    const step=(q,d,g,from)=>{ const x=q%Gw+SCH_STEP[d][0], y=((q/Gw)|0)+SCH_STEP[d][1]; if(!inG(x,y)) return; const r=y*Gw+x; g+=d&1?1.35:1; if(eu.has(eid(q,d))){ if(!over) return; g+=KCROSS*2; } if(d&1&&eu.has(xe(q,d))) g+=KCROSS;
      if(r===t0){ g+=OFF[schTurn(door[c][1],(d+4)&7)]; if(g<best){ best=g; bs=from; } return; } if(at[r]>=0){ if(!over) return; g+=KCROSS*3; }
      g+=devOf(r,C)*ch.kd; const u=use.get(r); if(u){ if(u.length>1||u[0][1]!==u[0][2]||schTurn(u[0][1],d)%4===0){ if(!over) return; g+=KCROSS; } g+=KCROSS; }      /* another may only be crossed straight over */
      const s=r*8+d; if(ST[s]!==gen||g<G[s]-1e-12){ ST[s]=gen; G[s]=g; PV[s]=from; push(g+H(r),s); } };
    for(let d=0;d<8;d++) step(s0,d,OFF[schTurn(door[c][0],d)],-1);
    while(hk.length){ const f=hk[0], s=pop(); if(f>=best) break; const q=s>>3, d=s&7, g=G[s]; if(f-H(q)>g+1e-9) continue; if(use.has(q)&&!over) step(q,d,g,s); else for(let t=-2;t<=2;t++) step(q,(d+t+8)&7,g+BEND[Math.abs(t)],s); }
    if(bs===-2) return null; const o=[t0]; for(let s=bs;s>=0;s=PV[s]) o.push(s>>3); o.push(s0); o.reverse(); let len=0; for(let i=1;i<o.length;i++) len+=schLen(xy(o[i]),xy(o[i-1])); return {nodes:o,cost:best+Math.max(0,(ch.k+1)*1.35-len)*2.5}; };      /* (too short for its stations: dear as well) */
  // the stretches with the most lines and the longest first
  const order=chains.map((_,c)=>c).sort((p,q)=>chains[q].lines.length-chains[p].lines.length||chains[q].st.length-chains[p].st.length||p-q), rank=[], cost=chains.map(()=>LOST); order.forEach((c,k)=>{ rank[c]=k; });
  const put=(c,lim)=>{ const r=route(c,lim); if(r) lay(c,r.nodes); return cost[c]=r?r.cost:LOST; };
  for(const c of order){ if(late()&&!await rest()) return null; put(c); }
  // 4. gone over: these junctions together, one of these steps on and the stretches at them routed anew; done if the whole is better for it
  const away=i=>{ const [x,y]=xy(pos[i]); return ((x-ideal[i][0])**2+(y-ideal[i][1])**2)*KPOS*(1+0.3*inc[i].length); };
  const shift=(is,steps)=>{ const cs=[...new Set(is.flatMap(i=>inc[i]))].sort((p,q)=>rank[p]-rank[q]), keep=cs.map(c=>[c,chains[c].nodes,cost[c]]), was=is.map(i=>pos[i]); let least=keep.reduce((s,k)=>s+k[2],0), set=null, to0=was; for(const i of is) least+=away(i);
    for(const c of cs) lift(c); for(const q of was) at[q]=-1;
    for(const [dx,dy] of steps){ const to=was.map(q=>{ const x=q%Gw+dx, y=((q/Gw)|0)+dy; return inG(x,y)?y*Gw+x:-1; }); if(!to.every((q,k)=>q>=0&&at[q]<0&&!use.has(q)&&clear(q,is[k]))) continue; let s=0; is.forEach((i,k)=>{ pos[i]=to[k]; at[to[k]]=i; s+=away(i); });
      for(const c of cs){ if(s>=least) break; s+=put(c,Math.min(LOST,least-s)); } if(s<least-1e-6){ least=s; to0=to; set=cs.map(c=>[c,chains[c].nodes,cost[c]]); } for(const c of cs) lift(c); for(const q of to) at[q]=-1; }
    is.forEach((i,k)=>{ pos[i]=to0[k]; at[to0[k]]=i; }); for(const [c,nodes,k] of set||keep){ if(nodes) lay(c,nodes); cost[c]=k; } return !!set; };
  const load=i=>inc[i].reduce((s,c)=>s+cost[c],0), SIDES=[[0,0],...SCH_STEP];
  for(let sweep=0;sweep<3;sweep++){ let better=0; for(const i of keys.slice().sort((p,q)=>load(q)-load(p)||p-q)){ if(late()&&!await rest()) return null; if(shift([i],SIDES)) better++; }
    // junctions in one straight row go sideways together: that takes out a kink no one of them could take out alone
    for(let ax=0;ax<4;ax++){ const up=new Map(keys.map(i=>[i,i])), find=i=>{ while(up.get(i)!==i) i=up.get(i); return i; }; for(const ch of chains) if(ch.nodes&&ch.dirs.every(d=>(d&3)===ax)){ const a=find(ch.a), b=find(ch.b); if(a!==b) up.set(Math.max(a,b),Math.min(a,b)); } const rows=new Map(); for(const i of keys){ const r=find(i); if(!rows.has(r)) rows.set(r,[]); rows.get(r).push(i); }
      const [sx,sy]=SCH_STEP[ax], ways=ax&1?[[1,0],[-1,0],[0,1],[0,-1]]:[[sy,sx],[-sy,-sx]]; for(const g of rows.values()) if(g.length>1&&g.length<=12){ if(late()&&!await rest()) return null; if(shift(g,ways)) better++; } }
    if(!better) break; }
  for(const c of order) if(!chains[c].nodes){ const r=route(c,1e6,true); if(r) lay(c,r.nodes); }
  // the stations in between: spaced evenly, leaning to where they really are, and off the bends and the crossings
  const spos=new Array(n); for(const i of keys) spos[i]=xy(pos[i]);
  for(const ch of chains){ const A=spos[ch.a], B=spos[ch.b], k=ch.k, st=ch.st; let path; if(ch.nodes) path=ch.nodes.map(xy); else { const dx=B[0]-A[0], dy=B[1]-A[1], m=Math.min(Math.abs(dx),Math.abs(dy)); path=[A,[A[0]+Math.sign(dx)*m,A[1]+Math.sign(dy)*m],B]; }
    ch.path=path.filter((p,j)=>!j||j===path.length-1||(p[0]-path[j-1][0])*(path[j+1][1]-p[1])!==(p[1]-path[j-1][1])*(path[j+1][0]-p[0])); if(!k) continue;
    const cum=[0], sh=[0], bad=[]; for(let j=1;j<path.length;j++) cum.push(cum[j-1]+schLen(path[j],path[j-1])); const T=cum[cum.length-1], step=T/(k+1); for(let i=1;i<st.length;i++) sh.push(sh[i-1]+schLen(geo[st[i]],geo[st[i-1]]));
    for(let j=1;j<path.length-1;j++){ if(ch.path.includes(path[j])) bad.push([cum[j],0.6,2]); if(ch.nodes&&use.get(ch.nodes[j]).length>1) bad.push([cum[j],0.7,4]); }
    // (dynamic programme: the i-th at one of M points along it, each paying for its place and for its distance from the one before)
    const M=Math.max(k+1,Math.min(600,Math.round(T/Math.min(0.12,step/10)))), Q=T/M, W0=Math.ceil(step*1.4/Q); let F=new Float64Array(M+1).fill(1e9), back=[]; F[0]=0; const gap=(p,q)=>{ const g=(p-q)*Q/step; return g<0.55?6+(0.55-g)*40:(g-1)**2*2.5; };
    for(let i=1;i<=k;i++){ const w=T*(0.65*i/(k+1)+0.35*sh[i]/(sh[k+1]||1)), F2=new Float64Array(M+1).fill(1e9), bk=new Int32Array(M+1); for(let p=Math.max(i,Math.floor(w/Q)-W0);p<=Math.min(M-1,Math.ceil(w/Q)+W0);p++){ const u=p*Q; let c=((u-w)/step)**2; for(const [v,r,x] of bad){ const d=Math.abs(u-v); if(d<r) c+=x*(1-d/r); } let b=1e9, bq=0; for(let q=Math.max(0,p-2*W0);q<p;q++) if(F[q]<1e8){ const g=F[q]+gap(p,q); if(g<b){ b=g; bq=q; } } F2[p]=b+c; bk[p]=bq; } F=F2; back.push(bk); }
    let p=0, b=1e9; for(let q=1;q<M;q++) if(F[q]<1e8&&F[q]+gap(M,q)<b){ b=F[q]+gap(M,q); p=q; }
    for(let i=k;i>=1;i--){ const u=(b<1e8?p*Q:i*step); let j=1; while(j<cum.length-1&&cum[j]<u) j++; const f=(u-cum[j-1])/((cum[j]-cum[j-1])||1); spos[st[i]]=[path[j-1][0]+(path[j][0]-path[j-1][0])*f,path[j-1][1]+(path[j][1]-path[j-1][1])*f]; p=back[i-1][p]; } }
  return {spos:new Map(ids.map((id,i)=>[id,spos[i]])),chains:chains.map(ch=>({st:ch.st.map(i=>ids[i]),lines:ch.lines,path:ch.path})),key:new Set(ids.filter((_,i)=>isKey[i])),cnt:new Map(ids.map((id,i)=>[id,cnt[i]]))};
}
// the layout of a network is kept until the network is another one: the names shown or hidden, or a smaller picture, need no new one
const SCH_KEPT={of:'',lay:null};
async function schFor(built,ok){ const of=built.map(L=>[L.id,L.br||'',L.num,L.loop?1:0,L.stops.map(id=>{ const s=stById(id); return id+':'+s.x+':'+s.y; })].join()).join(';'); if(SCH_KEPT.of===of) return SCH_KEPT.lay;
  const lay=await schLayout(built,ok); if(!lay) return null; for(const ch of lay.chains) ch.lines=ch.lines.map(L=>L.id); SCH_KEPT.of=of; return SCH_KEPT.lay=lay; }

async function exportSchematic(cx,out,built,title,stats,fam,mpx,names,ok){
  const lay=await schFor(built,ok); if(!lay) return false;
  const ink='#1a1f2e', colOf=L=>L.col||LINE_COLORS[L.ci], byId=new Map(built.map(L=>[L.id,L])), mains=built.filter(L=>brRoot(L)===L).sort(lineOrd), cnt=lay.cnt;
  // the stretches with the lines on them, a line and its branches as one
  const chains=lay.chains.map(c=>({st:c.st,path:c.path,fams:[...new Map(c.lines.map(id=>[lineKey(byId.get(id)),byId.get(id)])).values()]}));
  let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9; for(const ch of chains) for(const p of ch.path){ bx0=Math.min(bx0,p[0]); bx1=Math.max(bx1,p[0]); by0=Math.min(by0,p[1]); by1=Math.max(by1,p[1]); }
  const bw=Math.max(4,bx1-bx0), bh=Math.max(4,by1-by0), mMax=Math.max(1,...chains.map(ch=>ch.fams.length));
  // the size: as large a step of the grid as the picture can take (a phone draws 16 million pixels at the most)
  const padX=230, padT=290; let P=Math.round(clamp(Math.min(1040/bw,560/bh),56,92)), W0=0, H0=0, fs=16, legH=0, legRows=[];
  const railIds=new Set([...lay.spos.keys()].filter(id=>railLinkedSt(stById(id)))), keyItems=railIds.size?[...mains,null]:mains;      /* null: the key to the change badge */
  const legend=W=>{ cx.font=`600 ${fs}px ${fam}`; const rows=[[]]; let x=0; for(const L of keyItems){ const w=fs*2.6+cx.measureText(L?lineName(L):t('tipRailCan')).width+fs*1.6; if(x+w>W&&rows[rows.length-1].length){ rows.push([]); x=0; } rows[rows.length-1].push([L,x]); x+=w; } return rows; };
  for(let k=0;k<90;k++){ fs=Math.round(clamp(P*0.42,LANG==='en'?14:16,26));      /* (Latin letters read as well a little smaller, and the names are longer) */ W0=Math.max(1500,Math.round(bw*P+padX*2)); legRows=legend(W0-padX*2); legH=legRows.length*fs*1.9+70; H0=Math.max(1100,Math.round(bh*P+padT+legH+130)); if(W0*H0<=Math.min(12e6,mpx||12e6)||P<=26&&W0*H0<=16e6||P<=12) break; P-=1; }
  out.width=W0; out.height=H0; const ox=(W0-bw*P)/2-bx0*P, oy=padT+((H0-padT-legH-130)-bh*P)/2-by0*P, X=p=>[ox+p[0]*P,oy+p[1]*P];
  let lw=clamp(P*0.21,6,16); const gap=Math.min(lw*1.3,P*0.86/mMax); if(gap<lw*1.12) lw=gap/1.12;
  cx.setTransform(1,0,0,1,0,0); cx.fillStyle='#ffffff'; cx.fillRect(0,0,W0,H0); cx.lineCap='round'; cx.lineJoin='round';
  // what has been drawn, in buckets, for keeping the names and tags clear of it: how much lies under these boxes
  const HB=40, hash=new Map(); let hgen=0;
  const hAdd=(b,w)=>{ const it={b,w,s:0}; for(let j=Math.floor(b[1]/HB);j<=Math.floor(b[3]/HB);j++) for(let i=Math.floor(b[0]/HB);i<=Math.floor(b[2]/HB);i++){ const k=i*65536+j; let a=hash.get(k); if(!a) hash.set(k,a=[]); a.push(it); } return it; };
  const hit=(bs,own)=>{ hgen++; let h=0; for(const b of bs){ if(b[0]<8||b[1]<padT-70||b[2]>W0-8||b[3]>H0-legH-68) return 60;      /* clear of the title and the key */ for(let j=Math.floor(b[1]/HB);j<=Math.floor(b[3]/HB);j++) for(let i=Math.floor(b[0]/HB);i<=Math.floor(b[2]/HB);i++){ const a=hash.get(i*65536+j); if(!a) continue; for(const it of a){ if(it.s===hgen||!it.w||it.id&&it.id===own) continue; const o=it.b; if(b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]){ it.s=hgen; h+=it.w; } } } } return h; };
  const over=bs=>{ const o=new Set(); for(const b of bs) for(let j=Math.floor(b[1]/HB);j<=Math.floor(b[3]/HB);j++) for(let i=Math.floor(b[0]/HB);i<=Math.floor(b[2]/HB);i++) for(const it of hash.get(i*65536+j)||[]) if(it.s0&&it.w&&b[0]<it.b[2]&&b[2]>it.b[0]&&b[1]<it.b[3]&&b[3]>it.b[1]) o.add(it.s0); return [...o]; };      /* the names under these boxes */
  // each stretch in pixels, and set beside the others for each line on it
  const chainAt=new Map(), ends=new Map(); for(const ch of chains){ ch.px=ch.path.map(X); const m=ch.fams.length, s=ch.st; ch.off=new Map(ch.fams.map((L,k)=>{ const off=(k-(m-1)/2)*gap; return [lineKey(L),[off?schOff(ch.px,off):ch.px,off]]; })); ch.hb=(m-1)/2*gap+lw/2; chainAt.set(s[0]+'>'+s[1],[ch,false]); chainAt.set(s[s.length-1]+'>'+s[s.length-2],[ch,true]); for(const [id,q] of [[s[0],s[1]],[s[s.length-1],s[s.length-2]]]){ if(!ends.has(id)) ends.set(id,[]); ends.get(id).push(q); } }
  const at=new Map([...lay.spos].map(([id,p])=>[id,X(p)])), plain=id=>ends.has(id)&&ends.get(id).length===2&&(cnt.get(id)||0)<2, held=new Map();      /* plain: a station of one line that only holds a bend: the line goes round it like any bend, and the station moves onto the curve */
  const courses=built.map(L=>{ let S=L.stops.slice(); if(L.loop){ let k=S.findIndex(id=>lay.key.has(id)&&!plain(id)); if(k<0) k=Math.max(0,S.findIndex(id=>lay.key.has(id))); S=[...S.slice(k),...S.slice(0,k),S[k]]; }
    const ps=[]; for(let i=0;i<S.length-1;){ const r=chainAt.get(S[i]+'>'+S[i+1]); if(!r){ i++; continue; } const [c,off]=r[0].off.get(lineKey(L)); const p=r[1]?c.slice().reverse():c; if(ps.length&&plain(S[i])){ held.set(p[0].join(),S[i]); ps[ps.length-1][0]=[...ps[ps.length-1][0],...p.slice(1)]; } else ps.push([p,r[1]?-off:off]); i+=r[0].st.length-1; }
    if(L.loop&&ps.length===1&&plain(S[0])){ const p=ps[0][0], m=[(p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2]; held.set(p[0].join(),S[0]); ps[0][0]=[m,...p.slice(1),m]; }      /* (a ring meeting nothing begins half-way along a side, so that no corner is left sharp) */
    return {L,S,ps}; }).filter(c=>c.ps.length);
  // a line along its course, the bends rounded; lines side by side go round one centre
  const round=(p,j,off)=>{ const a=p[j-1], b=p[j], c=p[j+1], ux=b[0]-a[0], uy=b[1]-a[1], vx=c[0]-b[0], vy=c[1]-b[1], lu=Math.hypot(ux,uy), lv=Math.hypot(vx,vy), s=(ux*vy-uy*vx)/(lu*lv||1), tn=Math.abs(s)/(1+(ux*vx+uy*vy)/(lu*lv||1)+1e-9), id=held.get(b.join()); let r=Math.min(Math.max(lw*0.7,P*1.1-Math.sign(s)*off),0.5*Math.min(lu,lv)/(tn+1e-9)); if(tn<0.02) return 0;
    if(id!==undefined){ r=Math.min(r,0.8*Math.min(...ends.get(id).map(q=>schLen(at.get(q),b)))/tn); const m=r*(Math.sqrt(1+tn*tn)-1), wx=vx/lv-ux/lu, wy=vy/lv-uy/lu, wl=Math.hypot(wx,wy)||1; at.set(id,[b[0]+wx/wl*m,b[1]+wy/wl*m]); } return r; };
  const trace=ps=>{ cx.beginPath(); ps.forEach(([p,off],k)=>{ if(k) cx.lineTo(p[0][0],p[0][1]); else cx.moveTo(p[0][0],p[0][1]);
    for(let j=1;j<p.length-1;j++){ const r=round(p,j,off); if(r>1) cx.arcTo(p[j][0],p[j][1],p[j+1][0],p[j+1][1],r); else cx.lineTo(p[j][0],p[j][1]); }
    cx.lineTo(p[p.length-1][0],p[p.length-1][1]); }); };
  for(const R of mains){ const mine=courses.filter(c=>brRoot(c.L)===R); cx.strokeStyle='#ffffff'; cx.lineWidth=lw+Math.max(3,lw*0.45); for(const c of mine){ trace(c.ps); cx.stroke(); } cx.strokeStyle=colOf(R); cx.lineWidth=lw; for(const c of mine){ trace(c.ps); cx.stroke(); }
    if(isRapid(R)){ cx.setLineDash([lw*1.6,lw*1.2]); cx.strokeStyle='#ffffff'; cx.lineWidth=lw*0.3; for(const c of mine){ trace(c.ps); cx.stroke(); } cx.setLineDash([]); } }
  for(const ch of chains) for(const [p] of ch.off.values()) for(let j=1;j<p.length;j++){ const a=p[j-1], b=p[j], st=Math.max(1,Math.ceil(schLen(a,b)/(lw*1.2))); for(let u=j>1?1:0;u<=st;u++){ const x=a[0]+(b[0]-a[0])*u/st, y=a[1]+(b[1]-a[1])*u/st; hAdd([x-lw*0.6,y-lw*0.6,x+lw*0.6,y+lw*0.6],1); } }
  // stations: on one line a dot ringed in its colour; on several side by side a white bar across them; a junction of lines a white ring. ext: how far each reaches; way: which of the eight ways tracks leave it
  const ext=new Map(), way=new Map(), hb=new Map(), sees=(id,d)=>way.set(id,(way.get(id)||0)|1<<(d&7)), spot=(id,x,y,r)=>{ hAdd([x-r,y-r,x+r,y+r],4); const g=r+fs*0.55; hAdd([x-g,y-g,x+g,y+g],0.9).id=id; },      /* (and other stations' names had better not come close) */
    dot=(id,x,y,L)=>{ const r=lw*0.55; cx.beginPath(); cx.arc(x,y,r,0,Math.PI*2); cx.fillStyle='#fff'; cx.fill(); cx.lineWidth=lw*0.34; cx.strokeStyle=colOf(L); cx.stroke(); ext.set(id,r); spot(id,x,y,r); };
  for(const ch of chains){ const p=ch.px, e=p.length-1, m=ch.fams.length, s=ch.st; for(const [id,d] of [[s[0],sch8(p[1][0]-p[0][0],p[1][1]-p[0][1])],[s[s.length-1],sch8(p[e-1][0]-p[e][0],p[e-1][1]-p[e][1])]]){ sees(id,d); if(!hb.has(id)||hb.get(id)[0]<ch.hb) hb.set(id,[ch.hb,ch]); }
    for(let i=1;i<s.length-1;i++){ const id=s[i], [x,y]=at.get(id); let bd=1e9, ang=0; for(let j=1;j<p.length;j++){ const a=p[j-1], vx=p[j][0]-a[0], vy=p[j][1]-a[1], u=clamp(((x-a[0])*vx+(y-a[1])*vy)/(vx*vx+vy*vy||1),0,1), d=Math.hypot(x-a[0]-vx*u,y-a[1]-vy*u); if(d<bd-1e-6){ bd=d; ang=Math.atan2(vy,vx); } }
      const d=sch8(Math.cos(ang),Math.sin(ang)); sees(id,d); sees(id,d+4);
      if(m>1){ const hl=(m-1)/2*gap+lw*0.62, hw=lw*0.62; cx.save(); cx.translate(x,y); cx.rotate(ang+Math.PI/2); cx.beginPath(); if(cx.roundRect) cx.roundRect(-hl,-hw,hl*2,hw*2,hw); else cx.rect(-hl,-hw,hl*2,hw*2); cx.fillStyle='#fff'; cx.fill(); cx.lineWidth=Math.max(2,lw*0.3); cx.strokeStyle=ink; cx.stroke(); cx.restore(); ext.set(id,hl); spot(id,x,y,hl); }
      else dot(id,x,y,ch.fams[0]); } }
  for(const [id,[h,ch]] of hb){ const [x,y]=at.get(id); if((cnt.get(id)||0)<2){ dot(id,x,y,ch.fams[0]); continue; } const r=Math.max(lw*1.05,h+lw*0.45); cx.beginPath(); cx.arc(x,y,r,0,Math.PI*2); cx.fillStyle='#fff'; cx.fill(); cx.lineWidth=Math.max(2.4,lw*0.38); cx.strokeStyle=ink; cx.stroke(); ext.set(id,r); spot(id,x,y,r); }
  // where riders change to the trains: the map's green badge beside the station, on its clearest side
  for(const id of railIds){ const [x,y]=at.get(id), rb=Math.max(11,fs*0.7), R=(ext.get(id)||lw*0.6)+rb*0.85; let best=null, bs=1e9;
    for(const [dx,dy] of [[0.7,-0.7],[-0.7,-0.7],[0.7,0.7],[-0.7,0.7],[1,0],[-1,0],[0,-1],[0,1]]){ const bx=x+dx*R, by=y+dy*R, b=[bx-rb,by-rb,bx+rb,by+rb], sc=hit([b]); if(sc<bs){ bs=sc; best=[bx,by,b]; } if(sc===0) break; }
    hAdd(best[2],6); cx.save(); cx.translate(best[0],best[1]); cx.scale(rb/7.6,rb/7.6); withCtx(cx,()=>drawRailBadge(0,0)); cx.restore(); }
  // a tag with the line's name at each end (a branch has one, at its own end; so has a line of a few stops): beyond it, the way the line points; at a junction, where other lines may go on from there, rather beside the last bit of its own track. The tags choose their places once more when the names have theirs
  const tf=Math.round(fs*0.92), tags=[]; cx.font=`700 ${tf}px ${fam}`;
  for(const {L,S,ps} of courses){ if(L.loop) continue; const R=brRoot(L), txt=L===R||L.nm?lineName(L):t('brName',{l:lineName(R)}), w=cx.measureText(txt).width+tf*0.9, h=tf*1.5, a=ps[0][0], z=ps[ps.length-1][0], n=z.length-1, short=ps.reduce((s,[p])=>s+p.reduce((v,q,j)=>j?v+schLen(q,p[j-1]):0,0),0)<w*4.5;
    for(const [e,q,id] of L===R&&!short?[[a[0],a[1],S[0]],[z[n],z[n-1],S[S.length-1]]]:[[z[n],z[n-1],S[S.length-1]]]){ const k=sch8(e[0]-q[0],e[1]-q[1]), [dx,dy]=SCH_DIRS[k], W=Math.abs(dx)*w/2+Math.abs(dy)*h/2, V=Math.abs(dy)*w/2+Math.abs(dx)*h/2, meet=(cnt.get(id)||0)>1, busy=way.get(id)||0, C=[], r=ext.get(id)||lw, put=(x,y,pen)=>C.push([[x-w/2,y-h/2,x+w/2,y+h/2],pen]);
      for(const m of [0,1,2,3]) for(const f of m?[[0,h*1.1*m],[0,-h*1.1*m],[w*0.6*m,0],[-w*0.6*m,0]]:[[0,0]]) put(e[0]+dx*(r+lw*1.4+W)+f[0],e[1]+dy*(r+lw*1.4+W)+f[1],(busy>>k&1?5:meet?1.6+m:0)+m*0.6);
      if(meet) for(const m of [0,1,2,3]) for(const o of [1,-1]){ const u=r+4+W*(k&1?0.6:1)+m*h*0.7, l=lw/2+4+V; put(e[0]-dx*u-dy*o*l,e[1]-dy*u+dx*o*l,m*0.45+(o<0?0.05:0)); }
      else for(const o of [1,-1]) put(e[0]-dy*o*(r+4+V),e[1]+dx*o*(r+4+V),0.9+(o<0?0.05:0));
      tags.push({C,txt,col:colOf(R),b:null,it:null}); } }
  const setTags=()=>{ for(const g of tags){ if(g.it) g.it.w=0; let bs=1e9; for(const [b,pen] of g.C){ if(pen>=bs) continue; const c=hit([b])+pen; if(c<bs){ bs=c; g.b=b; } } g.it=hAdd(g.b,10); } };
  setTags(); const write=names?schNames(cx,{fs,lw,ink,fam,hit,over,hAdd,setTags,ext,way,cnt,courses,at:id=>at.get(id),ids:[...lay.spos.keys()]}):null;
  for(const {b,txt,col} of tags){ cx.fillStyle=col; cx.beginPath(); if(cx.roundRect) cx.roundRect(b[0],b[1],b[2]-b[0],b[3]-b[1],(b[3]-b[1])*0.18); else cx.rect(b[0],b[1],b[2]-b[0],b[3]-b[1]); cx.fill(); cx.font=`700 ${tf}px ${fam}`; cx.fillStyle='#fff'; cx.textAlign='center'; cx.textBaseline='middle'; cx.fillText(txt,(b[0]+b[2])/2,(b[1]+b[3])/2+1); }
  if(write) write();
  // the key: every line, in rows along the bottom
  const ly0=H0-legH-60; cx.strokeStyle='#dfe2ea'; cx.lineWidth=2; cx.beginPath(); cx.moveTo(padX,ly0); cx.lineTo(W0-padX,ly0); cx.stroke();
  cx.font=`600 ${fs}px ${fam}`; cx.textAlign='left'; cx.textBaseline='middle';
  legRows.forEach((row,ri)=>{ const yy=ly0+50+ri*fs*1.9; for(const [L,x] of row){ const xa=padX+x; if(!L){ cx.save(); cx.translate(xa+fs*1.25,yy); cx.scale(fs*0.62/7.6,fs*0.62/7.6); withCtx(cx,()=>drawRailBadge(0,0)); cx.restore(); cx.fillStyle=ink; cx.fillText(t('tipRailCan'),xa+fs*2.6,yy+1); continue; } cx.lineCap='round'; cx.strokeStyle=colOf(L); cx.lineWidth=Math.max(6,Math.min(lw,fs*0.5)); cx.beginPath(); cx.moveTo(xa+4,yy); cx.lineTo(xa+fs*2.1,yy); cx.stroke();
      if(isRapid(L)){ cx.setLineDash([lw*1.6,lw*1.2]); cx.strokeStyle='#fff'; cx.lineWidth=Math.max(2,lw*0.3); cx.stroke(); cx.setLineDash([]); }
      cx.fillStyle=ink; cx.fillText(lineName(L),xa+fs*2.6,yy+1); } });
  // the title, and who made it
  const pad=80, tsz=88; cx.textAlign='left'; cx.textBaseline='alphabetic'; cx.fillStyle=ink; cx.font=`900 ${tsz}px ${fam}`; cx.fillText(title,pad,pad+tsz*0.9);
  cx.fillStyle='#545b70'; cx.font=`500 ${Math.round(tsz*0.4)}px ${fam}`; cx.fillText(stats,pad,pad+tsz*1.55);
  cx.textAlign='right'; cx.fillStyle='#8a90a2'; cx.font=`500 ${Math.round(tsz*0.32)}px ${fam}`; cx.fillText('地铁织城   '+t('year',{y:Math.floor(months/12)+1,m:months%12+1}),W0-pad*0.6,H0-pad*0.5);
  return true;
}
/* The names. Each has a number of places it could go: to either side of its station, above, below, at the corners; and
   written downwards (a Chinese or Japanese name) or aslant (one in Latin letters), which is how a level line gets its
   names in where they are wider than its stations are apart. A place costs what it covers, and a little for not being
   the usual one for a track running that way; two neighbours on one straight run cost something for keeping to different
   sides. The junctions choose first, then the rest, then all of them again, now that the others are there. */
function schNames(cx,{fs,lw,ink,fam,hit,over,hAdd,setTags,ext,way,cnt,courses,at,ids}){
  const cj=s=>{ const a=[...s]; return a.length<=8&&a.every(ch=>{ const c=ch.charCodeAt(0); return c>=0x3040&&c<=0x30ff||c>=0x3400&&c<=0x9fff||c>=0xf900&&c<=0xfaff; }); };
  const S=ids.map(id=>{ const [x,y]=at(id), big=(cnt.get(id)||0)>1, name=nm(stById(id).name), f=big?Math.round(fs*1.08):fs; cx.font=`${big?700:500} ${f}px ${fam}`; return {id,x,y,big,name,f,w:cx.measureText(name).width,r:(ext.get(id)||lw*0.6)+lw*0.35,way:way.get(id)||0,cj:cj(name),nb:[],pick:null,its:null,tight:false}; }), by=new Map(S.map(s=>[s.id,s]));
  for(const c of courses) for(let i=1;i<c.S.length;i++){ const a=by.get(c.S[i-1]), b=by.get(c.S[i]); if(a!==b&&!a.nb.includes(b)){ a.nb.push(b); b.nb.push(a); } }
  // along a level run where any two names would touch, none of the names is written level above the line
  const level=(a,b)=>Math.abs(a.y-b.y)<2, Q=S.filter(s=>s.nb.some(o=>level(s,o)&&Math.abs(s.x-o.x)<(s.w+o.w)/2+s.f*0.6)); for(const s of Q) s.tight=true; while(Q.length){ const s=Q.pop(); for(const o of s.nb) if(!o.tight&&level(s,o)){ o.tight=true; Q.push(o); } }
  const USUAL=[0,0.2,0.33,0.2,0.08,0.2,0.3,0.2], places=(s,k)=>{ const f=s.f*k, w=s.w*k, h=f*1.2, C=[], x=s.x, y=s.y, has=d=>s.way>>(d&7)&1, lies=has(0)||has(4), tiny=k<1?0.9+(k<0.8?0.5:0):0, own=d=>(has(d)?2:0)+(has(d-1)?0.25:0)+(has(d+1)?0.25:0);
    for(const far of [0,1]){ const R=s.r+far*f*0.9, D=R*0.72, add=(side,pen,boxes,how)=>C.push({side,pen:pen+tiny+far*1.4,boxes,how,f});
      const flat=(d,x0,y0)=>add(d,USUAL[d]+own(d)+(s.tight&&(d===2||d===6)?0.7:0),[[x0-3,y0,x0+w+3,y0+h]],0);
      flat(0,x+R+4,y-h/2); flat(4,x-R-4-w,y-h/2); flat(6,x-w/2,y-R-2-h); flat(2,x-w/2,y+R+2); flat(7,x+D+2,y-D-h); flat(1,x+D+2,y+D); flat(5,x-D-2-w,y-D-h); flat(3,x-D-2-w,y+D);
      if(s.cj){ const vh=[...s.name].length*f*1.04, p=lies?s.tight?0.2:1.1:1.3; add(8,p+own(6),[[x-f*0.6,y-R-4-vh,x+f*0.6,y-R-4]],1); add(9,p+0.03+own(2),[[x-f*0.6,y+R+4,x+f*0.6,y+R+4+vh]],1); }
      else { const n=Math.max(1,Math.ceil(w/(f*0.9))), p=(lies?s.tight?0.15:0.9:1.2), g=f*0.52, run=(x0,y0,q)=>[...Array(n)].map((_,i)=>{ const u=(i+0.5)*w/n*0.7071*q; return [x0+u-g,y0-u-g,x0+u+g,y0-u+g]; }); add(10,p+own(7),run(x+D+f*0.35,y-D-f*0.35,1),2); add(11,p+0.03+own(3),run(x-D-f*0.35,y+D+f*0.35,-1),3); } }
    return C; };
  const cost=(s,c)=>{ let v=c.pen; for(const o of s.nb) if(o.pick&&o.way===s.way&&o.pick.side!==c.side) v+=0.45; return v+hit(c.boxes,s.id); };
  const off=s=>{ if(s.its) for(const it of s.its) it.w=0; }, set=(s,c)=>{ off(s); s.pick=c; s.its=c.boxes.map(q=>{ const it=hAdd(q,c.boxes.length>1?5:9); it.s0=s; return it; }); };
  const choose=s=>{ off(s); let b=null; s.val=1e9; for(const c of s.C){ if(c.pen>=s.val) continue; const v=cost(s,c); if(v<s.val-1e-6){ s.val=v; b=c; } } set(s,b); };
  const order=S.slice().sort((p,q)=>(cnt.get(q.id)||0)-(cnt.get(p.id)||0)); for(const s of S) s.C=places(s,1); for(let k=0;k<5;k++){ if(k===2) setTags(); order.forEach(choose); }
  // one still badly placed: would there be room if a name or two made way? They are asked, and it is done if all of them together are better off
  for(const s of order){ off(s); s.val=cost(s,s.pick); set(s,s.pick); } for(const s of order){ if(s.val<2) continue; for(const c of s.C){ if(c===s.pick||c.pen>=s.val) continue; off(s); const who=over(c.boxes); if(!who.length||who.length>2){ set(s,s.pick); continue; } const was=[s,...who].map(o=>[o,o.pick,o.val]), sum=was.reduce((v,o)=>v+o[2],0); who.forEach(off); set(s,c); who.forEach(choose); off(s); s.val=cost(s,c); set(s,c); if(s.val+who.reduce((v,o)=>v+o.val,0)<sum-0.3) break; for(const [o] of was) off(o); for(const [o,k,v] of was){ set(o,k); o.val=v; } } }
  // where there is no room at all: a size smaller, or two; and if one still lies on another, the best for the two of them together
  const less=s=>{ if(!s.less) s.C.push(...places(s,0.84),...places(s,0.7)); s.less=true; }, meet=(p,q)=>p.some(a=>q.some(b=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]));
  for(const s of order) if(s.val>4){ less(s); choose(s); }
  for(const s of order) if(s.val>4) for(const o of over(s.pick.boxes)){ if(o===s||s.val<=4) continue; less(o); off(s); off(o); const u=s.C.map(c=>cost(s,c)), v=o.C.map(c=>cost(o,c)); let bs=1e9, b=null; s.C.forEach((c,i)=>{ if(u[i]<bs) o.C.forEach((d,j)=>{ const w=u[i]+v[j]; if(w<bs&&!meet(c.boxes,d.boxes)){ bs=w; b=[c,d,u[i],v[j]]; } }); }); if(!b){ set(s,s.pick); set(o,o.pick); continue; } set(s,b[0]); s.val=b[2]; set(o,b[1]); o.val=b[3]; }
  return ()=>{ cx.lineJoin='round'; for(const part of ['strokeText','fillText']) for(const s of S){ const {boxes:[b],how,f}=s.pick, put=(txt,x,y)=>cx[part](txt,x,y); cx.font=`${s.big?700:500} ${f}px ${fam}`; cx.lineWidth=6; cx.strokeStyle='rgba(255,255,255,.95)'; cx.fillStyle=ink; cx.textBaseline='middle';
    if(how===1){ cx.textAlign='center'; [...s.name].forEach((c,i)=>put(c,(b[0]+b[2])/2,b[1]+(i+0.5)*f*1.04)); }
    else if(how){ cx.save(); const u=s.w*(f/s.f)/s.pick.boxes.length/2*0.7071*(how===2?1:-1); cx.translate((b[0]+b[2])/2-u,(b[1]+b[3])/2+u); cx.rotate(-Math.PI/4); cx.textAlign=how===2?'left':'right'; put(s.name,0,0); cx.restore(); }
    else { cx.textAlign='left'; put(s.name,b[0]+3,(b[1]+b[3])/2); } } };
}
