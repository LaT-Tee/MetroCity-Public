/* ---------- the schematic map: every stretch of track at a multiple of 45 degrees ----------
   The export's second style, after the printed maps of the Tokyo and Beijing metros: geography is let go of, the
   stations are spaced evenly, and every piece of line runs level, upright or on the diagonal.

   Laying it out (after the grid method of transit-map tools such as LOOM's octi):
   1. The network is cut into stretches between junctions (a station where lines meet, part or end). The stations
      in between are placed afterwards, evenly along their stretch.
   2. Where the stations stand is first evened out, axis by axis: a crowded centre is spread and the empty country
      between towns is pulled in, as the Tokyo map enlarges its centre.
   3. A grid of points is laid over that, and the stretches are routed along it one by one, the busiest first, each
      by the cheapest path: a step costs 1, a bend of 45 degrees more, a bend of 90 a good deal more, a sharper one
      is not allowed, and a line through a junction is charged for turning there. A junction not yet placed may go
      at any free point near where it should be. A piece of grid once used is not used again, so no two stretches
      ever run on top of each other; another may only cross straight over one.
   Drawing it: lines that share a stretch run side by side; a station on several lines is a white bar across them,
   a junction a white ring; each name goes where it is clearest (written downwards above or below a level line,
   for Chinese and Japanese names, as on the Tokyo map); each line is named in a tag at both ends; a key of all
   the lines goes along the bottom and the title at the top. */
const SCH_DIRS=[...Array(8)].map((_,k)=>[Math.round(Math.cos(k*Math.PI/4)*1e9)/1e9,Math.round(Math.sin(k*Math.PI/4)*1e9)/1e9]);
const sch8=(dx,dy)=>{ let b=0, bd=-2; const l=Math.hypot(dx,dy)||1; SCH_DIRS.forEach((d,k)=>{ const c=(dx*d[0]+dy*d[1])/l; if(c>bd){ bd=c; b=k; } }); return b; };
const SCH_STEP=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const schTurn=(a,b)=>{ const d=Math.abs(a-b)%8; return d>4?8-d:d; };
const schDirOf=(sx,sy)=>SCH_STEP.findIndex(s=>s[0]===sx&&s[1]===sy);
// a polyline set off to one side by off, the corners mitred so that lines side by side keep their distance round a bend
function schOff(pts,off){ const n=pts.length, o=[];
  for(let i=0;i<n;i++){ let nx=0, ny=0, k=0; const ns=[];
    for(const [a,b] of [[i-1,i],[i,i+1]]){ if(a<0||b>=n) continue; const dx=pts[b][0]-pts[a][0], dy=pts[b][1]-pts[a][1], l=Math.hypot(dx,dy); if(l<1e-9) continue; ns.push([-dy/l,dx/l]); }
    for(const q of ns){ nx+=q[0]; ny+=q[1]; k++; } const l=Math.hypot(nx,ny)||1; nx/=l; ny/=l; const cs=ns.length?Math.max(0.5,nx*ns[0][0]+ny*ns[0][1]):1;
    o.push([pts[i][0]+nx*off/cs,pts[i][1]+ny*off/cs]); }
  return o; }

function schLayout(built){
  const ids=[...new Set(built.flatMap(L=>L.stops))], n=ids.length, idx=new Map(ids.map((id,i)=>[id,i])), geo=ids.map(id=>{ const s=stById(id); return [s.x,s.y]; });
  // the network as stations and the pieces between them, each with the lines along it
  const E=new Map(), key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  for(const L of built){ const S=L.stops, m=L.loop?S.length:S.length-1; for(let i=0;i<m;i++){ const a=idx.get(S[i]), b=idx.get(S[(i+1)%S.length]); if(a===b) continue; const k=key(a,b); if(!E.has(k)) E.set(k,{a:Math.min(a,b),b:Math.max(a,b),lines:[]}); const e=E.get(k); if(!e.lines.includes(L)) e.lines.push(L); } }
  const edges=[...E.values()], adj=ids.map(()=>[]); edges.forEach(e=>{ e.lines.sort((p,q)=>p.num-q.num); e.sk=e.lines.map(L=>L.id).join(); adj[e.a].push(e); adj[e.b].push(e); });
  const other=(e,i)=>e.a===i?e.b:e.a;
  // 1. stretches: from junction to junction (a junction: where lines meet, part or end)
  const isKey=adj.map(a=>a.length!==2||a[0].sk!==a[1].sk), chains=[], done=new Set();
  const walk=(i,e0)=>{ const st=[i]; let e=e0, v=i; for(;;){ done.add(e); const u=other(e,v); st.push(u); if(isKey[u]) break; const nx=adj[u].find(q=>q!==e); if(!nx||done.has(nx)){ isKey[u]=true; break; } v=u; e=nx; } chains.push({st,lines:e0.lines}); };
  for(let i=0;i<n;i++) if(isKey[i]) for(const e of adj[i]) if(!done.has(e)) walk(i,e);
  for(const e of edges) if(!done.has(e)){ isKey[e.a]=true; for(const f of adj[e.a]) if(!done.has(f)) walk(e.a,f); }      /* a ring with no junction on it: one of its stations is made one */
  // 2. evened out, axis by axis: each coordinate goes partway to its rank among all the stations (smoothed)
  const even=v=>{ const s=v.slice().sort((p,q)=>p-q), lo=s[0], span=(s[s.length-1]-lo)||1, h=span/40, m=s.length;
    return v.map(x=>{ let c=0; for(const w of s) c+=1/(1+Math.exp(-1.7*(x-w)/h)); return lo+span*(0.8*c/m+0.2*(x-lo)/span); }); };
  const qx=even(geo.map(p=>p[0])), qy=even(geo.map(p=>p[1]));
  // 3. the grid: two points to the usual distance between stations, and not too many in all
  const el=edges.map(e=>Math.hypot(qx[e.a]-qx[e.b],qy[e.a]-qy[e.b])).sort((p,q)=>p-q), med=Math.max(0.3,el[el.length>>1]||2), MG=4;
  const x0=Math.min(...qx), x1=Math.max(...qx), y0=Math.min(...qy), y1=Math.max(...qy); let c=med/2.6, Gw=0, Gh=0;
  for(let k=0;k<20;k++){ Gw=Math.ceil((x1-x0)/c)+MG*2+1; Gh=Math.ceil((y1-y0)/c)+MG*2+1; if(Gw*Gh<=22000) break; c*=Math.sqrt(Gw*Gh/16000)*1.02; }
  const ideal=ids.map((_,i)=>[(qx[i]-x0)/c+MG,(qy[i]-y0)/c+MG]);
  const N=Gw*Gh, ns=new Uint8Array(N), pass=new Int8Array(N).fill(-1), eu=new Uint8Array(N*4);      /* ns: 0 free, 1 track, 2 station; pass: the way a straight track runs through (9: it bends there, 10: it is crossed already) */
  const gx=p=>p%Gw, gy=p=>(p/Gw)|0, cheb=(p,x,y)=>Math.max(Math.abs(gx(p)-x),Math.abs(gy(p)-y));
  const nb=(p,d)=>{ const i=gx(p)+SCH_STEP[d][0], j=gy(p)+SCH_STEP[d][1]; return i<0||j<0||i>=Gw||j>=Gh?-1:j*Gw+i; };
  const eid=(p,d)=>d<4?p*4+d:nb(p,d)*4+d-4;
  const xe=(p,d)=>{ const [dx,dy]=SCH_STEP[d]; return eid(p+dx,schDirOf(-dx,dy)); };      /* the other diagonal of the same square */
  const nearSt=p=>{ for(let d=0;d<8;d++){ const q=nb(p,d); if(q>=0&&ns[q]===2) return true; } return false; };
  const gp=new Int32Array(n).fill(-1), spos=new Array(n), at=ids.map(()=>[]);
  const settle=(i,p)=>{ gp[i]=p; ns[p]=2; spos[i]=[gx(p),gy(p)]; };
  const freeNear=(pt,R)=>{ const out=[], cx0=Math.round(pt[0]), cy0=Math.round(pt[1]); for(let j=cy0-R;j<=cy0+R;j++) for(let i=cx0-R;i<=cx0+R;i++){ if(i<1||j<1||i>=Gw-1||j>=Gh-1) continue; const p=j*Gw+i; if(ns[p]||nearSt(p)) continue; out.push([p,Math.hypot(i-pt[0],j-pt[1])]); } return out; };
  const LB=[0,1.2,3.5,10,25];
  const portCost=(i,lines,d)=>{ let s=0; for(const o of at[i]) for(const L of lines) if(o.ls.has(L.id)) s+=LB[schTurn((o.d+4)%8,d)]; return s; };      /* a line through junction i, out along d */
  // the cheapest way along the grid from s to the fixed point t, or to whichever candidate point is best (A*, with the way it came in as part of the state)
  const SN=N*16, g=new Float64Array(SN), prv=new Int32Array(SN), stamp=new Uint32Array(SN); let gen=0;
  function route(si,s,ti,t,cands,goal,R,lines,relax){
    gen++; const hk=[], hs=[]; let sinkG=Infinity, sinkFrom=-2, sinkQ=-1, pops=0;
    const push=(f,st)=>{ hk.push(f); hs.push(st); let i=hk.length-1; while(i>0){ const p=(i-1)>>1; if(hk[p]<=hk[i]) break; [hk[p],hk[i]]=[hk[i],hk[p]]; [hs[p],hs[i]]=[hs[i],hs[p]]; i=p; } };
    const pop=()=>{ const f=hk[0], st=hs[0], lf=hk.pop(), ls=hs.pop(); if(hk.length){ hk[0]=lf; hs[0]=ls; let i=0; for(;;){ const l=i*2+1, r=l+1; let m=i; if(l<hk.length&&hk[l]<hk[m]) m=l; if(r<hk.length&&hk[r]<hk[m]) m=r; if(m===i) break; [hk[m],hk[i]]=[hk[i],hk[m]]; [hs[m],hs[i]]=[hs[i],hs[m]]; i=m; } } return [f,st]; };
    const H=q=>t>=0?cheb(q,gx(t),gy(t)):Math.max(0,Math.max(Math.abs(gx(q)-goal[0]),Math.abs(gy(q)-goal[1]))-R);
    const expand=(p,din,forced,gc,from)=>{ for(let d=0;d<8;d++){ if(forced&&d!==din) continue; const tn=din<0?0:schTurn(din,d); if(tn>=3) continue; const q=nb(p,d); if(q<0) continue;
        let cc=gc+(d&1?1.15:1)+(din<0?portCost(si,lines,d):LB[tn]); if(eu[eid(p,d)]){ if(!relax) continue; cc+=25; } if((d&1)&&eu[xe(p,d)]) cc+=3;
        const arr=q===t?portCost(ti,lines,(d+4)%8):cands&&cands.has(q)?cands.get(q):null;
        if(arr!=null){ if(cc+arr<sinkG){ sinkG=cc+arr; sinkFrom=from; sinkQ=q; } if(q===t) continue; }
        if(ns[q]===2) continue; let f2=false;
        if(ns[q]===1){ if(pass[q]<0||pass[q]===10||pass[q]===d%4){ if(!relax) continue; cc+=6; } else { cc+=pass[q]===9?7:3; f2=!relax; } }      /* straight over another line: where it runs straight, or (dearer) at its bend; once only */
        const st=q*16+d+(f2?8:0); if(stamp[st]!==gen||cc<g[st]){ stamp[st]=gen; g[st]=cc; prv[st]=from; push(cc+H(q),st); } } };
    expand(s,-1,false,0,-1);
    while(hk.length&&pops<300000){ const [f,st]=pop(); pops++; if(f>=sinkG) break; const gc=g[st]; if(f-H(st>>4)>gc+1e-9) continue; expand(st>>4,st&7,(st&8)>0,gc,st); }
    if(sinkQ<0) return null;
    const nodes=[sinkQ]; for(let st=sinkFrom;st>=0;st=prv[st]) nodes.push(st>>4); nodes.push(s); return nodes.reverse();
  }
  // the stretches in turn: the busiest that meets what is placed already, so the trunk lines go down first
  const routed=new Set(); let left=chains.length;
  while(left>0){ let ch=null, bs=-1; for(const q of chains){ if(routed.has(q)) continue; const sc=(gp[q.st[0]]>=0||gp[q.st[q.st.length-1]]>=0?1e7:0)+q.lines.length*1e4+q.st.length; if(sc>bs){ bs=sc; ch=q; } }
    routed.add(ch); left--; const st=ch.st, k=st.length-2;
    if(gp[st[0]]<0&&gp[st[st.length-1]]<0){ const f=freeNear(ideal[st[0]],6).sort((p,q)=>p[1]-q[1])[0]; settle(st[0],f?f[0]:Math.round(ideal[st[0]][1])*Gw+Math.round(ideal[st[0]][0])); }
    if(gp[st[0]]<0) st.reverse();
    const a=st[0], b=st[st.length-1], s=gp[a], t=gp[b], goal=ideal[b]; let cands=null, R=4;
    if(t<0){ for(R of [4,8,14]){ cands=new Map(freeNear(goal,R).filter(([p])=>p!==s).map(([p,dd])=>[p,dd*0.8+Math.max(0,k+1-cheb(s,gx(p),gy(p)))*3+Math.max(0,2*(k+1)-cheb(s,gx(p),gy(p)))*0.9])); if(cands.size) break; } }
    const nodes=route(a,s,b,t,cands,goal,R,ch.lines,false)||route(a,s,b,t,cands,goal,R,ch.lines,true);
    let path;
    if(nodes){ const crossAt=new Set();
      if(t<0) settle(b,nodes[nodes.length-1]);
      const dirs=[]; for(let j=0;j<nodes.length-1;j++){ const d=schDirOf(Math.sign(gx(nodes[j+1])-gx(nodes[j])),Math.sign(gy(nodes[j+1])-gy(nodes[j]))); dirs.push(d); eu[eid(nodes[j],d)]=1; }
      for(let j=1;j<nodes.length-1;j++){ const p=nodes[j]; if(ns[p]===1){ pass[p]=10; crossAt.add(j); } else { ns[p]=1; pass[p]=dirs[j-1]===dirs[j]?dirs[j]%4:9; } }
      const ls=new Set(ch.lines.map(L=>L.id)); at[a].push({ls,d:dirs[0]}); at[b].push({ls,d:(dirs[dirs.length-1]+4)%8});
      path=nodes.map(p=>[gx(p),gy(p)]); ch.cross=[...crossAt].map(j=>path[j]); ch.nodes=nodes;
    } else {      /* boxed in (it hardly happens): one diagonal run and one straight, off the grid */
      if(t<0){ const f=freeNear(goal,14).sort((p,q)=>p[1]-q[1])[0]; settle(b,f?f[0]:Math.round(goal[1])*Gw+Math.round(goal[0])); }
      const A=spos[a], B=spos[b], dx=B[0]-A[0], dy=B[1]-A[1], m=Math.min(Math.abs(dx),Math.abs(dy)); path=[A,[A[0]+Math.sign(dx)*m,A[1]+Math.sign(dy)*m],B];
    }
    if(k>0){ const cum=[0]; for(let j=1;j<path.length;j++) cum.push(cum[j-1]+Math.hypot(path[j][0]-path[j-1][0],path[j][1]-path[j-1][1]));      /* the stations in between: evenly along it, a little off where another line crosses */
      const at2=u=>{ let j=1; while(j<cum.length-1&&cum[j]<u) j++; const f=(u-cum[j-1])/((cum[j]-cum[j-1])||1); return [path[j-1][0]+(path[j][0]-path[j-1][0])*f,path[j-1][1]+(path[j][1]-path[j-1][1])*f]; }, step=cum[cum.length-1]/(k+1);
      for(let i=0;i<k;i++){ let u=(i+1)*step, q=at2(u); const cr=(ch.cross||[]).find(c=>Math.hypot(c[0]-q[0],c[1]-q[1])<0.45); if(cr){ const v=u+(cum[cum.length-1]>u+step/2?1:-1)*Math.min(0.55,step*0.4); q=at2(v); } spos[st[i+1]]=q;
        if(ch.nodes) for(let j=1;j<ch.nodes.length-1;j++) if(Math.hypot(path[j][0]-q[0],path[j][1]-q[1])<0.75) ns[ch.nodes[j]]=2; } }
    ch.path=path; }
  return {spos:new Map(ids.map((id,i)=>[id,spos[i]])),chains:chains.map(ch=>({st:ch.st.map(i=>ids[i]),lines:ch.lines,path:ch.path})),key:new Set(ids.filter((_,i)=>isKey[i]))};
}

function exportSchematic(cx,out,built,title,stats,fam,mpx){
  const lay=schLayout(built), ink='#1a1f2e', colOf=L=>L.col||LINE_COLORS[L.ci];
  let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9; for(const ch of lay.chains) for(const p of ch.path){ bx0=Math.min(bx0,p[0]); bx1=Math.max(bx1,p[0]); by0=Math.min(by0,p[1]); by1=Math.max(by1,p[1]); }
  const bw=Math.max(4,bx1-bx0), bh=Math.max(4,by1-by0), mMax=Math.max(1,...lay.chains.map(ch=>ch.lines.length)), lines=built.slice().sort((a,b)=>a.num-b.num);
  // the size: a grid step of 34-64 px, and the picture kept within what a phone can still draw (16 million pixels)
  const padX=230, padT=290; let P=56, W0=0, H0=0, fs=16, legH=0, legRows=[];
  const railIds=new Set([...lay.spos.keys()].filter(id=>railLinkedSt(stById(id)))), keyItems=railIds.size?[...lines,null]:lines;      /* null: the key to the change badge */
  const legend=W=>{ cx.font=`600 ${fs}px ${fam}`; const rows=[[]]; let x=0; for(const L of keyItems){ const w=fs*2.6+cx.measureText(L?lineName(L):t('tipRailCan')).width+fs*1.6; if(x+w>W&&rows[rows.length-1].length){ rows.push([]); x=0; } rows[rows.length-1].push([L,x]); x+=w; } return rows; };
  for(let k=0;k<70;k++){ fs=Math.round(clamp(P*0.42,16,24)); W0=Math.max(1500,Math.round(bw*P+padX*2)); legRows=legend(W0-padX*2); legH=legRows.length*fs*1.9+70; H0=Math.max(1100,Math.round(bh*P+padT+legH+130)); if(W0*H0<=Math.min(12e6,mpx||12e6)||P<=26&&W0*H0<=16e6||P<=12) break; P-=1; }
  out.width=W0; out.height=H0; const ox=(W0-bw*P)/2-bx0*P, oy=padT+((H0-padT-legH-130)-bh*P)/2-by0*P, X=p=>[ox+p[0]*P,oy+p[1]*P];
  let lw=clamp(P*0.2,6,12); const gap=Math.min(lw*1.3,P*0.86/mMax); if(gap<lw*1.12) lw=gap/1.12;
  cx.setTransform(1,0,0,1,0,0); cx.fillStyle='#ffffff'; cx.fillRect(0,0,W0,H0); cx.lineCap='round'; cx.lineJoin='round';
  // what has been drawn, in buckets, for keeping the names and tags clear of it
  const HB=40, hash=new Map(); let hgen=0;
  const hAdd=(b,w)=>{ const it={b,w,s:0}; for(let j=Math.floor(b[1]/HB);j<=Math.floor(b[3]/HB);j++) for(let i=Math.floor(b[0]/HB);i<=Math.floor(b[2]/HB);i++){ const k=i*65536+j; let a=hash.get(k); if(!a) hash.set(k,a=[]); a.push(it); } };
  const hit=b=>{ if(b[0]<8||b[1]<padT-70||b[2]>W0-8||b[3]>H0-legH-40) return 60;      /* clear of the title and the key */ hgen++; let h=0; for(let j=Math.floor(b[1]/HB);j<=Math.floor(b[3]/HB);j++) for(let i=Math.floor(b[0]/HB);i<=Math.floor(b[2]/HB);i++){ const a=hash.get(i*65536+j); if(!a) continue; for(const it of a){ if(it.s===hgen) continue; it.s=hgen; const o=it.b; if(b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]) h+=it.w; } } return h; };
  // each stretch in pixels, and set beside the others for each line on it
  for(const ch of lay.chains){ ch.px=ch.path.map(X); ch.off=new Map(); const m=ch.lines.length; ch.lines.forEach((L,k)=>{ const off=(k-(m-1)/2)*gap; ch.off.set(L.id,off?schOff(ch.px,off):ch.px); }); ch.hb=(m-1)/2*gap+lw/2; }
  const chainAt=new Map(); for(const ch of lay.chains){ const s=ch.st; chainAt.set(s[0]+'>'+s[1],{ch,rev:false}); chainAt.set(s[s.length-1]+'>'+s[s.length-2],{ch,rev:true}); }
  const courses=lines.map(L=>{ let S=L.stops.slice(); if(L.loop){ const k=Math.max(0,S.findIndex(id=>lay.key.has(id))); S=[...S.slice(k),...S.slice(0,k),S[k]]; }
    const pts=[]; let i=0; while(i<S.length-1){ const r=chainAt.get(S[i]+'>'+S[i+1]); if(!r){ i++; continue; } const c=r.ch.off.get(L.id)||r.ch.px; for(const q of (r.rev?c.slice().reverse():c)) pts.push(q); i+=r.ch.st.length-1; }
    return {L,pts}; });
  for(const {L,pts} of courses){ if(pts.length<2) continue; cx.beginPath(); cx.moveTo(pts[0][0],pts[0][1]); for(let j=1;j<pts.length;j++) cx.lineTo(pts[j][0],pts[j][1]);
    cx.strokeStyle='#ffffff'; cx.lineWidth=lw+Math.max(3,lw*0.45); cx.stroke(); cx.strokeStyle=colOf(L); cx.lineWidth=lw; cx.stroke();
    if(isRapid(L)){ cx.setLineDash([lw*1.6,lw*1.2]); cx.strokeStyle='#ffffff'; cx.lineWidth=lw*0.3; cx.stroke(); cx.setLineDash([]); }
    for(let j=1;j<pts.length;j++){ const p=pts[j-1], q=pts[j], l=Math.hypot(q[0]-p[0],q[1]-p[1]), st=Math.max(1,Math.ceil(l/(lw*1.2))); for(let u=0;u<=st;u++){ const x=p[0]+(q[0]-p[0])*u/st, y=p[1]+(q[1]-p[1])*u/st; hAdd([x-lw*0.6,y-lw*0.6,x+lw*0.6,y+lw*0.6],1); } } }
  // stations: on one line a dot ringed in its colour; on several side by side a white bar across them; a junction a white ring
  const cnt=new Map(); built.forEach(L=>new Set(L.stops).forEach(id=>cnt.set(id,(cnt.get(id)||0)+1)));
  const ext2=new Map(), keyHb=new Map(); for(const ch of lay.chains) for(const id of [ch.st[0],ch.st[ch.st.length-1]]) keyHb.set(id,Math.max(keyHb.get(id)||0,ch.hb));
  for(const ch of lay.chains){ const m=ch.lines.length; for(let i=1;i<ch.st.length-1;i++){ const id=ch.st[i], [x,y]=X(lay.spos.get(id));
      let bd=1e9, ang=0; for(let j=1;j<ch.px.length;j++){ const p=ch.px[j-1], q=ch.px[j], vx=q[0]-p[0], vy=q[1]-p[1], l2=vx*vx+vy*vy||1, u=clamp(((x-p[0])*vx+(y-p[1])*vy)/l2,0,1), d=Math.hypot(x-p[0]-vx*u,y-p[1]-vy*u); if(d<bd-1e-6){ bd=d; ang=Math.atan2(vy,vx); } }
      if(m>1){ const hl=(m-1)/2*gap+lw*0.62, hw=lw*0.62; cx.save(); cx.translate(x,y); cx.rotate(ang+Math.PI/2); cx.beginPath(); if(cx.roundRect) cx.roundRect(-hl,-hw,hl*2,hw*2,hw); else cx.rect(-hl,-hw,hl*2,hw*2); cx.fillStyle='#fff'; cx.fill(); cx.lineWidth=Math.max(2,lw*0.3); cx.strokeStyle=ink; cx.stroke(); cx.restore(); ext2.set(id,[hl,ang]); hAdd([x-hl,y-hl,x+hl,y+hl],4); }
      else { const r=lw*0.55; cx.beginPath(); cx.arc(x,y,r,0,Math.PI*2); cx.fillStyle='#fff'; cx.fill(); cx.lineWidth=lw*0.34; cx.strokeStyle=colOf(ch.lines[0]); cx.stroke(); ext2.set(id,[r,ang]); hAdd([x-r,y-r,x+r,y+r],4); } } }
  for(const id of lay.key){ const p=lay.spos.get(id); if(!p) continue; const [x,y]=X(p), c=cnt.get(id)||0, r=c>1?Math.max(lw*1.1,(keyHb.get(id)||0)+lw*0.45):lw*0.6;
    cx.beginPath(); cx.arc(x,y,r,0,Math.PI*2); cx.fillStyle='#fff'; cx.fill(); cx.lineWidth=c>1?Math.max(2.4,lw*0.38):lw*0.34; cx.strokeStyle=c>1?ink:colOf(built.find(L=>L.stops.includes(id))); cx.stroke(); ext2.set(id,[r,0]); hAdd([x-r,y-r,x+r,y+r],4); }
  // where riders change to the trains: the map's green badge beside the station, on its clearest side
  for(const id of railIds){ const [x,y]=X(lay.spos.get(id)), r0=(ext2.get(id)||[lw*0.6])[0], rb=Math.max(11,fs*0.7), R=r0+rb*0.85; let best=null, bs=1e9;
    for(const [dx,dy] of [[0.7,-0.7],[-0.7,-0.7],[0.7,0.7],[-0.7,0.7],[1,0],[-1,0],[0,-1],[0,1]]){ const bx=x+dx*R, by=y+dy*R, b=[bx-rb,by-rb,bx+rb,by+rb], sc=hit(b); if(sc<bs){ bs=sc; best=[bx,by,b]; } if(sc===0) break; }
    hAdd(best[2],6); cx.save(); cx.translate(best[0],best[1]); cx.scale(rb/7.6,rb/7.6); withCtx(cx,()=>drawRailBadge(0,0)); cx.restore(); }
  // a tag with the line's name beyond each end, in the direction the line leaves it
  const tf=Math.round(fs*0.92); cx.font=`700 ${tf}px ${fam}`;
  for(const {L,pts} of courses){ if(L.loop||pts.length<2) continue; const back=(e,arr)=>arr.find(q=>Math.hypot(q[0]-e[0],q[1]-e[1])>2)||arr[0];
    for(const [e,p] of [[pts[0],back(pts[0],pts.slice(1))],[pts[pts.length-1],back(pts[pts.length-1],pts.slice(0,-1).reverse())]]){ const d=SCH_DIRS[sch8(e[0]-p[0],e[1]-p[1])], txt=lineName(L), w=cx.measureText(txt).width+tf*0.9, h=tf*1.5, gT=lw*2.4+h*0.3;
      let b=null, bs=1e9; for(const k of [0,1,2,3]) for(const sh of k?[[0,h*1.1*k],[0,-h*1.1*k],[w*0.6*k,0],[-w*0.6*k,0]]:[[0,0]]){ const cxT=e[0]+d[0]*(gT+w/2*Math.abs(d[0]))+sh[0], cyT=e[1]+d[1]*(gT+h/2*Math.abs(d[1]))+sh[1], b2=[cxT-w/2,cyT-h/2,cxT+w/2,cyT+h/2], s=hit(b2)+k*0.6; if(s<bs){ bs=s; b=b2; } if(bs===0) break; }      /* nudged until clear, as little as it takes */
      hAdd(b,8); cx.fillStyle=colOf(L); cx.beginPath(); if(cx.roundRect) cx.roundRect(b[0],b[1],b[2]-b[0],b[3]-b[1],h*0.18); else cx.rect(b[0],b[1],b[2]-b[0],b[3]-b[1]); cx.fill();
      cx.fillStyle='#fff'; cx.textAlign='center'; cx.textBaseline='middle'; cx.fillText(txt,(b[0]+b[2])/2,(b[1]+b[3])/2+1); } }
  // names: the clearest of the sides (and, for a Chinese or Japanese name, written downwards above or below); the junctions first
  const cjk={test:s=>{ const a=[...s]; return a.length>=1&&a.length<=7&&a.every(ch=>{ const c=ch.charCodeAt(0); return c>=0x3040&&c<=0x30ff||c>=0x3400&&c<=0x9fff||c>=0xf900&&c<=0xfaff; }); }}, ordered=[...lay.spos.keys()].sort((p,q)=>(cnt.get(q)||0)-(cnt.get(p)||0)||(lay.key.has(q)?1:0)-(lay.key.has(p)?1:0));
  for(const id of ordered){ const p=lay.spos.get(id); if(!p) continue; const name=nm(stById(id).name), big=(cnt.get(id)||0)>1, f=big?Math.round(fs*1.08):fs; cx.font=`${big?700:500} ${f}px ${fam}`;
    const w=cx.measureText(name).width, h=f*1.2, [x,y]=X(p), [r0,ang]=ext2.get(id)||[lw*0.6,0], r=r0+lw*0.35, horiz=Math.abs(Math.sin(ang))<0.3, vert=cjk.test(name), vh=[...name].length*f*1.04;
    const C=[]; for(const far of [1,2.2]){ const R=r*far+(far>1?f*0.4:0), x2=far>1?1.5:0;
      C.push([x+R+4,y-h/2,0,x2],[x-R-4-w,y-h/2,0,x2],[x-w/2,y-R-2-h,0,(horiz?0.6:0.2)+x2],[x-w/2,y+R+2,0,(horiz?0.6:0.2)+x2],[x+R*0.7+2,y-R*0.7-h,0,0.4+x2],[x+R*0.7+2,y+R*0.7,0,0.4+x2],[x-R*0.7-2-w,y-R*0.7-h,0,0.4+x2],[x-R*0.7-2-w,y+R*0.7,0,0.4+x2]);
      if(vert) C.push([x-f*0.55,y-R-4-vh,1,(horiz?0.1:0.8)+x2],[x-f*0.55,y+R+4,1,(horiz?0.1:0.8)+x2]); }
    let best=null, bs=1e9; for(const [bx,by,v,pen] of C){ const b=v?[bx-2,by,bx+f*1.1+2,by+vh]:[bx-3,by,bx+w+3,by+h], s=hit(b)+pen; if(s<bs){ bs=s; best=[b,v]; } if(s<0.05) break; }
    const [b,v]=best; hAdd(b,6); cx.lineWidth=6; cx.strokeStyle='rgba(255,255,255,.95)'; cx.fillStyle=ink; cx.lineJoin='round';
    if(v){ cx.textAlign='center'; cx.textBaseline='middle'; [...name].forEach((chr,i)=>{ const yy=b[1]+(i+0.5)*f*1.04, xx=(b[0]+b[2])/2; cx.strokeText(chr,xx,yy); cx.fillText(chr,xx,yy); }); }
    else { cx.textAlign='left'; cx.textBaseline='middle'; cx.strokeText(name,b[0]+3,(b[1]+b[3])/2); cx.fillText(name,b[0]+3,(b[1]+b[3])/2); } }
  // the key: every line, in rows along the bottom
  const ly0=H0-legH-60; cx.strokeStyle='#dfe2ea'; cx.lineWidth=2; cx.beginPath(); cx.moveTo(padX,ly0); cx.lineTo(W0-padX,ly0); cx.stroke();
  cx.font=`600 ${fs}px ${fam}`; cx.textAlign='left'; cx.textBaseline='middle';
  legRows.forEach((row,ri)=>{ const yy=ly0+50+ri*fs*1.9; for(const [L,x] of row){ const xa=padX+x; if(!L){ cx.save(); cx.translate(xa+fs*1.25,yy); cx.scale(fs*0.62/7.6,fs*0.62/7.6); withCtx(cx,()=>drawRailBadge(0,0)); cx.restore(); cx.fillStyle=ink; cx.fillText(t('tipRailCan'),xa+fs*2.6,yy+1); continue; } cx.lineCap='round'; cx.strokeStyle=colOf(L); cx.lineWidth=Math.max(6,lw); cx.beginPath(); cx.moveTo(xa+4,yy); cx.lineTo(xa+fs*2.1,yy); cx.stroke();
      if(isRapid(L)){ cx.setLineDash([lw*1.6,lw*1.2]); cx.strokeStyle='#fff'; cx.lineWidth=Math.max(2,lw*0.3); cx.stroke(); cx.setLineDash([]); }
      cx.fillStyle=ink; cx.fillText(lineName(L),xa+fs*2.6,yy+1); } });
  // the title, and who made it
  const pad=80, tsz=88; cx.textAlign='left'; cx.textBaseline='alphabetic'; cx.fillStyle=ink; cx.font=`900 ${tsz}px ${fam}`; cx.fillText(title,pad,pad+tsz*0.9);
  cx.fillStyle='#545b70'; cx.font=`500 ${Math.round(tsz*0.4)}px ${fam}`; cx.fillText(stats,pad,pad+tsz*1.55);
  cx.textAlign='right'; cx.fillStyle='#8a90a2'; cx.font=`500 ${Math.round(tsz*0.32)}px ${fam}`; cx.fillText('地铁织城   '+t('year',{y:Math.floor(months/12)+1,m:months%12+1}),W0-pad*0.6,H0-pad*0.5);
}
