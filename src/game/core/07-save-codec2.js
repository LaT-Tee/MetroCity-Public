/* ---------- save codec, second part: streets as a walk, travellers, words ----------
   Used by saves since format 8 (core/08-save-format.js). Like 06-save-codec.js: pure functions that touch nothing of the
   game, whole numbers and plain + - * / and square roots only, so every browser reads back exactly what another wrote,
   and one function both writes and reads a block, so the two can never drift apart. */

/* The streets, walked from junction to junction. The order in which streets were laid says nothing about the city but
   costs more to write than everything else about them, so it is not kept: the walk itself names the junctions. A new
   junction is written as how far it lies from where the street would have led straight on, or to the left or right;
   a street that closes a block, as the how-manieth-nearest junction to such a point it runs to (mostly the nearest).
   R: {x,y} whole 32nds of a cell, ea, eb, ec (0-7), et (age in months, or 99 for old), ef (whole steps). */
function acWalk(c,R){ const enc=c.enc, N=acU(c,acModel(),enc?R.x.length:0), xs=[], ys=[], o={x:xs,y:ys,ea:[],eb:[],ec:[],et:[],ef:[]}; if(N>3e5) throw new Error('streets');
  const adj=enc?Array.from({length:N},()=>[]):null, id=enc?new Int32Array(N).fill(-1):null, done=enc?new Uint8Array(R.ea.length):null; let nextRoot=0;
  if(enc) for(let e=0;e<R.ea.length;e++){ const a=R.ea[e], b=R.eb[e]; if(a===b){ done[e]=1; continue; } adj[a].push(e); adj[b].push(e); }
  const old=[]; /* writing: which junction of the city each one of the walk is */
  // the junctions met so far, by squares of two cells, to find the nearest ones to a point
  const G=64, cells=new Map(), key=(x,y)=>Math.floor(y/G)*4096+Math.floor(x/G), put=i=>{ const k=key(xs[i],ys[i]), a=cells.get(k); if(a) a.push(i); else cells.set(k,[i]); };
  const within=(x,y,r,f)=>{ const x0=Math.floor((x-r)/G), x1=Math.floor((x+r)/G), y0=Math.floor((y-r)/G), y1=Math.floor((y+r)/G); if((x1-x0+1)*(y1-y0+1)>cells.size){ for(let i=0;i<xs.length;i++) f(i); return; } for(let gy=y0;gy<=y1;gy++) for(let gx=x0;gx<=x1;gx++){ const a=cells.get(gy*4096+gx); if(a) for(const i of a) f(i); } };
  const d2=(i,x,y)=>(xs[i]-x)*(xs[i]-x)+(ys[i]-y)*(ys[i]-y);
  const rankOf=(t,x,y,u)=>{ const D=d2(t,x,y); let n=0; within(x,y,Math.ceil(Math.sqrt(D)),i=>{ if(i===u||i===t) return; const d=d2(i,x,y); if(d<D||d===D&&i<t) n++; }); return n; };
  const nth=(k,x,y,u)=>{ for(let r=G;;r*=2){ const a=[]; within(x,y,r,i=>{ if(i!==u&&d2(i,x,y)<=r*r) a.push(i); }); if(a.length>k||r>1e6){ a.sort((p,q)=>d2(p,x,y)-d2(q,x,y)||p-q); return a[k]; } } };
  const mK=[acModel(),acModel(),acModel(),acModel()], fN=new Uint16Array(16).fill(2048), fD=new Uint16Array(64).fill(2048), mR=[acModel(),acModel(),acModel()], sR=[acSModel(),acSModel()],
    sX=Array.from({length:21},acSModel), sY=Array.from({length:21},acSModel), mC=Array.from({length:8},()=>new Uint16Array(16).fill(2048)), fT=new Uint16Array(4).fill(2048), mT=acModel(), sF=[acSModel(),acSModel(),acSModel()];
  const pick=(o0,v)=>{ const b=c.b(fD,o0,v?1:0); return b?1+c.b(fD,o0+1,v===2?1:0):0; };      /* 0 straight on, 1 left, 2 right */
  let rx=0, ry=0; const stack=[]; let lc=1, lt=99, lf=0;
  while(xs.length<N){ // a part of the network not joined to the rest begins somewhere new
    if(enc){ while(id[nextRoot]>=0) nextRoot++; id[nextRoot]=xs.length; old.push(nextRoot); }
    rx+=acS(c,sR[0],enc?R.x[nextRoot]-rx:0); ry+=acS(c,sR[1],enc?R.y[nextRoot]-ry:0); xs.push(rx); ys.push(ry); put(xs.length-1); stack.push([xs.length-1,0,0,lc,lt,lf]);
    while(stack.length){ const [u,dx,dy,pc,pt,pf]=stack.pop(), ux=xs[u], uy=ys[u], has=dx!==0||dy!==0, len=Math.abs(dx)+Math.abs(dy), lb=has?Math.min(6,(32-Math.clz32(len))>>1):6;
      const P=has?[[ux+dx,uy+dy],[ux+dy,uy-dx],[ux-dy,uy+dx]]:[[ux,uy]]; let todo=null;
      if(enc){ todo=adj[old[u]].filter(e=>!done[e]).map(e=>{ done[e]=1; const v=R.ea[e]===old[u]?R.eb[e]:R.ea[e], n=id[v]; let s=0, best=1e18, X=R.x[v], Y=R.y[v]; for(let k=0;k<P.length;k++){ const d=(X-P[k][0])*(X-P[k][0])+(Y-P[k][1])*(Y-P[k][1]); if(d<best){ best=d; s=k; } } return {e,v,n,s,best}; }).sort((a,b)=>(a.n<0)-(b.n<0)||a.s-b.s||a.best-b.best||a.v-b.v); }
      const k=acU(c,mK[has?(pc>=2?1:0):2],enc?todo.length:0); if(k>4096) throw new Error('streets'); let before=0;
      for(let j=0;j<k;j++){ const q=enc?todo[j]:null; if(enc&&q.n<0&&id[q.v]>=0) q.n=id[q.v];      /* met since: a street laid twice */
        const nw=c.b(fN,(has?0:4)+before*2+(k>j+1?1:0),enc?(q.n<0?1:0):0), s=has?pick((nw?0:16)+Math.min(j,3)*4,enc?q.s:0):0; let v; before=nw;
        if(nw){ const cx=s*7+lb, X=P[s][0]+acS(c,sX[cx],enc?R.x[q.v]-P[s][0]:0), Y=P[s][1]+acS(c,sY[cx],enc?R.y[q.v]-P[s][1]:0); v=xs.length; if(enc){ id[q.v]=v; old.push(q.v); } xs.push(X); ys.push(Y); put(v); }
        else { const rk=acU(c,mR[s],enc?rankOf(q.n,P[s][0],P[s][1],u):0); v=enc?q.n:nth(rk,P[s][0],P[s][1],u); if(v===undefined) throw new Error('streets'); }
        let cl=0; { const w=enc?R.ec[q.e]:0, M=mC[pc&7]; let node=1; for(let b=2;b>=0;b--){ const bit=c.b(M,node,(w>>b)&1); node=node*2+bit; cl=cl*2+bit; } }
        let t; if(!c.b(fT,pt===99?0:1,enc?(R.et[q.e]===pt?0:1):0)) t=pt; else if(pt!==99&&!c.b(fT,2,enc?(R.et[q.e]===99?0:1):0)) t=99; else t=acU(c,mT,enc?R.et[q.e]:0);
        const f=pf+acS(c,sF[nw?0:1],enc?R.ef[q.e]-pf:0);
        o.ea.push(u); o.eb.push(v); o.ec.push(cl); o.et.push(t); o.ef.push(f); lc=cl; lt=t; lf=f;
        if(nw) stack.push([v,xs[v]-ux,ys[v]-uy,cl,t,f]); } } }
  return o; }

/* Everyone who travels in the city (a sample of its people: where each lives, where they are bound). They are written in
   the order of the map, so of a home only how many live in each cell is said, against how many the population grid (q,
   already read) makes likely; of a place of work, which part of the town, the likelier the more others work there and
   the nearer it is, then the cell. Those bound for an airport, a station, a park are written against the places others
   of their kind go to. A: {h,w} cells, k kind (0-7), l a whole number of their own for each (how far what they know of the traffic is behind). */
function acFolk(c,A,q,W,H,B){ const enc=c.enc, n=acU(c,acModel(),enc?A.h.length:0), o={h:[],w:[],k:[],l:[]}; if(n>2e5) throw new Error('folk'); const BS=12, bw=Math.ceil(W/BS), bh=Math.ceil(H/BS), nb=bw*bh;
  const ord=enc?Array.from({length:n},(_,i)=>i).sort((a,b)=>A.h[a]-A.h[b]||A.k[a]-A.k[b]||A.w[a]-A.w[b]):null;
  const T=new Uint16Array(1), bitP=(p,bit)=>{ T[0]=Math.max(24,Math.min(4072,Math.floor(p*4096))); return c.b(T,0,bit); };      /* odds worked out here, not learned */
  // one of several, the odds of each given: halves of the list, each half as likely as all in it
  const S=new Float64Array(Math.max(nb,BS*BS,4096)+1), choose=(m,v)=>{ let lo=0, hi=m; while(hi-lo>1){ const mid=(lo+hi)>>1, all=S[hi]-S[lo], p=all>0?(S[mid]-S[lo])/all:0.5; if(bitP(p,enc?(v>=mid?1:0):0)) lo=mid; else hi=mid; } return lo; };      /* S: the odds of each, added up */
  // homes
  let sq=0; for(let y=B[1];y<B[3];y++) for(let x=B[0];x<B[2];x++) sq+=q[y*W+x]; const mH=Array.from({length:40},()=>new Uint16Array(10).fill(2048)), out=acModel(); let k=0, left=n;
  for(let y=B[1];y<B[3]&&left>0;y++) for(let x=B[0];x<B[2]&&left>0;x++){ const i=y*W+x, L=Math.floor(q[i]*n*64/Math.max(1,sq)), l2=31-Math.clz32(L|1), cx=L?Math.min(38,1+2*l2+(l2?(L>>(l2-1))&1:0)):0, M=mH[cx]; let m=0; if(enc) while(k+m<n&&A.h[ord[k+m]]===i) m++;
    let got=0; while(c.b(M,Math.min(got,9),enc?(got<m?1:0):0)) got++; if(got>left) throw new Error('folk'); for(let j=0;j<got;j++) o.h.push(i); k+=got; left-=got; }
  // (anyone outside the part of the map that is open: never the case today; said to be none)
  if(o.h.length!==n) throw new Error('folk count');
  // what kind of journey
  const mk=Array.from({length:1},()=>new Uint16Array(8).fill(2048)); for(let i=0;i<n;i++){ const v=enc?A.k[ord[i]]:0; let node=1, r=0; for(let b=2;b>=0;b--){ const bit=c.b(mk[0],node,(v>>b)&1); node=node*2+bit; r=r*2+bit; } o.k.push(r); }
  // where to: kind 0 anywhere in the city, the others mostly where others of their kind go
  const cnt=new Uint16Array(nb), mB=[acModel(),acModel(),acModel(),acModel()]; if(enc) for(let i=0;i<n;i++) if(!A.k[i]){ const w=A.w[i], x=w%W, y=(w-x)/W; cnt[Math.floor(y/BS)*bw+Math.floor(x/BS)]++; }
  for(let i=0;i<nb;i++){ const a=(i%bw?cnt[i-1]:0)+(i>=bw?cnt[i-bw]:0); cnt[i]=acU(c,mB[a===0?0:a<4?1:a<16?2:3],cnt[i]); }
  const near=new Float64Array((2*bw)*(2*bh)); for(let y=-bh+1;y<bh;y++) for(let x=-bw+1;x<bw;x++){ const t=Math.sqrt(x*x+y*y)*BS/45; near[(y+bh)*2*bw+x+bw]=1/(1+t+t*t/2+t*t*t/6+t*t*t*t/24); }
  const seenN=new Uint16Array(W*H), at=new Int32Array(nb).fill(-1), LB=[], per=n/Math.max(1,sq); for(let i=0;i<nb;i++) if(cnt[i]){ at[i]=LB.length; LB.push(i); }
  const m=LB.length, LX=Int32Array.from(LB,b=>b%bw), LO=Int32Array.from(LB,b=>Math.floor(b/bw)*2*bw), LN=Float64Array.from(LB,b=>cnt[b]), seen=Array.from({length:8},()=>({c:[],n:[],t:0})), raw=acModel();
  for(let i=0;i<n;i++){ const h=o.h[i], hx=h%W, hy=(h-hx)/W, kd=o.k[i], v=enc?A.w[ord[i]]:0, vx=v%W, vy=(v-vx)/W;
    if(kd===0){ const o0=(bh-Math.floor(hy/BS))*2*bw+bw-Math.floor(hx/BS); let sum=0; for(let j=0;j<m;j++){ sum+=LN[j]*near[LO[j]+LX[j]+o0]; S[j+1]=sum; }
      const at1=choose(m,enc?at[Math.floor(vy/BS)*bw+Math.floor(vx/BS)]:0), b=LB[at1]; LN[at1]--; const x0=(b%bw)*BS, y0=Math.floor(b/bw)*BS;
      sum=0; for(let y=y0,j=0;y<y0+BS;y++) for(let x=x0,z=y*W+x0;x<x0+BS;x++,z++,j++){ if(x<W&&y<H) sum+=0.6+q[z]*per+3*seenN[z]; S[j+1]=sum; }
      const j=choose(BS*BS,enc?(vy-y0)*BS+vx-x0:0), z=(y0+Math.floor(j/BS))*W+x0+j%BS; seenN[z]++; o.w.push(z); }
    else { const s=seen[kd], m=s.c.length, k=enc?s.c.indexOf(v):0, nw=bitP(s.t?1-(m/4+0.5)/(s.t+1):0.05,enc?(k<0?1:0):0); let z;
      if(!nw&&!m) throw new Error('folk'); if(nw||m>=4096){ z=acU(c,raw,v); if(z>=W*H) throw new Error('folk'); if(m<4096){ s.c.push(z); s.n.push(1); } } else { for(let j=0,sum=0;j<m;j++){ sum+=s.n[j]; S[j+1]=sum; } const j=choose(m,k); s.n[j]++; z=s.c[j]; } s.t++; o.w.push(z); } }
  const mL=[acSModel(),acSModel(),acSModel()]; let pl=0; for(let i=0;i<n;i++){ const v=acS(c,mL[pl],enc?A.l[ord[i]]:0); o.l.push(v); pl=Math.min(2,Math.abs(v)); }
  return o; }

/* Words: the odds and ends of a save as text (JSON), each letter told from the three before it. PRIMER, a stretch of
   the kind of text to come, is read by both sides first, so the usual words cost next to nothing from the start.
   (It is part of the format: never to be changed; a new one would need a new block.) */
function acText(c,u8){ const PRIMER='{"seed":35263,"geo":"coast","gv":4,"lines":[{"id":"L1_a1b2","num":1,"ci":0,"loop":false,"type":"metro","svc":1,"nm":"","col":"#12ab34","stops":[1,2,3,4,5,6,7,8,9,10]},{"id":"L2_c3d4","num":2,"ci":1,"loop":true,"type":"rapid","stops":[11,12,13,14,15]}],"parked":[],"nextSid":101,"nextLineNum":12,"months":120,"unlocked":["first","ring","l5","s20"],"prevLevel":3,"yearStats":{"m":12,"avg":38.12,"riders":1234567,"pop":4567890},"stage":2,"stageAt":60,"pop0":2600000,"places":{"av":6,"fac2":[{"t":"air","x":123.4,"y":56.7,"cx":120,"cy":60,"ts":-1,"tz":0,"term":{"x":121,"y":57}}],"ra":12,"v":["village","town","village","newcity","village"],"born":[[123.4,56.7,1234567890,"born"]],"c":["core","twincity","sub","shi"],"boosts":[[123.4,56.7,0.12],[98.7,65.4,0.3]],"pj":[["ind",123.4,56.7,1234567890,48,1],["univ",98.7,65.4,987654321,60,0,1,0]],"lp":100,"lr":80},"pet":{"p":null,"log":{"won":1,"lost":0,"last":60,"past":[]}},"ask":null}';
  const n=acU(c,acModel(),c.enc?u8.length:0); if(n>4e6) throw new Error('text'); const out=c.enc?u8:new Uint8Array(n), M=new Map(), get=k=>{ let m=M.get(k); if(!m) M.set(k,m=new Uint16Array(256).fill(2048)); return m; }, T=new Uint16Array(1); let a=0, b=0, d=0;
  const wt=p=>{ const e=Math.abs(p-2048)+40; return e*e; }, one=(v,how)=>{ const P1=get(a), P2=get(65536+b*256+a), P3=get(16777216+d*65536+b*256+a); let node=1; for(let j=7;j>=0;j--){ const p1=P1[node], p2=P2[node], p3=P3[node], w1=wt(p1), w2=wt(p2)*2, w3=wt(p3)*4; T[0]=Math.max(16,Math.min(4080,Math.floor((p1*w1+p2*w2+p3*w3)/(w1+w2+w3))));
      const bit=how?c.b(T,0,(v>>j)&1):(v>>j)&1; P1[node]=bit?p1-(p1>>4):p1+((4096-p1)>>4); P2[node]=bit?p2-(p2>>3):p2+((4096-p2)>>3); P3[node]=bit?p3-(p3>>2):p3+((4096-p3)>>2); node=node*2+bit; } d=b; b=a; a=node&255; return a; };
  for(let i=0;i<PRIMER.length;i++) one(PRIMER.charCodeAt(i),false);
  for(let i=0;i<n;i++){ const v=one(c.enc?u8[i]:0,true); if(!c.enc) out[i]=v; } return out; }

/* A table of whole numbers, column by column: each number against the one above it, or as it stands, whichever is
   shorter for the column. cols: arrays of the same length, 0 … 2^31-1 (or below 0). */
function acTable(c,cols){ const k=acU(c,acModel(),c.enc?cols.length:0), n=acU(c,acModel(),c.enc?k?cols[0].length:0:0), out=[]; if(k>64||n>1e6) throw new Error('table');
  const cost=a=>{ let s=0; for(const v of a) s+=1+2*(32-Math.clz32(Math.abs(v)+1)); return s; };
  for(let j=0;j<k;j++){ const a=c.enc?cols[j]:[], up=c.raw(c.enc?(cost(a)>cost(a.map((v,i)=>i?v-a[i-1]:v))?1:0):0), S=[acSModel(),acSModel()]; let z=0; for(let i=0,p=0;i<n;i++){ const b=up?p:0, r=acS(c,S[z],c.enc?a[i]-b:0), v=r+b; z=r===0?0:1; if(!c.enc) a.push(v); p=v; } out.push(a); }
  return out; }

/* Whole blocks. Each ends with a number of its own (4711): reader and writer out of step — one sum done in another order
   in a later version of this file is enough — would not come upon it, and the block is refused instead of believed. The
   odds worked out above are therefore as much part of the format as the order things are written in. The streets: points to 1/Q of a cell (any off that grid kept exactly as well), the month each was laid
   for three years (now: this month), then only that it is old; traffic to about a twentieth. */
function acPackWalk(R,Q,now){ const OLD=36, N=R.x.length, x=new Array(N), y=new Array(N); for(let i=0;i<N;i++){ x[i]=Math.round(R.x[i]*Q); y[i]=Math.round(R.y[i]*Q); }
  const c=acEnc(), M=acModel(); acU(c,M,1); acU(c,M,Q); acWalk(c,{x,y,ea:R.ea,eb:R.eb,ec:R.ec,et:Array.from(R.et,t=>{ const a=now-Math.round(t); return t<0||a>OLD||a<0?99:a; }),ef:Array.from(R.ef,f=>f>0?Math.round(8*Math.log2(1+f)):0)}); acF64(c,R.trips||0); acU(c,M,4711); return c.done(); }
function acUnpackWalk(u8,now){ const c=acDec(u8), M=acModel(); if(acU(c,M,0)!==1) throw new Error('street format'); const Q=acU(c,M,0), o=acWalk(c,null), trips=acF64(c,0); if(acU(c,M,0)!==4711) throw new Error('streets out of step');
  return {x:o.x.map(v=>v/Q), y:o.y.map(v=>v/Q), ea:o.ea, eb:o.eb, ec:o.ec, et:o.et.map(a=>a===99?-99:now-a), ef:o.ef.map(v=>Math.pow(2,v/8)-1), trips}; }
// everyone's home, destination and kind of journey; D the population grid as it will be read back (steps of 1/S)
function acPackFolk(A,D,S,W,H,B){ const n=W*H, q=new Int32Array(n); for(let i=0;i<n;i++) q[i]=Math.max(0,Math.round(D[i]*S)); const c=acEnc(), M=acModel(); acU(c,M,1); acFolk(c,A,q,W,H,B); acU(c,M,4711); return c.done(); }
function acUnpackFolk(u8,D,S,W,H,B){ const n=W*H, q=new Int32Array(n); for(let i=0;i<n;i++) q[i]=Math.round(D[i]*S); const c=acDec(u8), M=acModel(); if(acU(c,M,0)!==1) throw new Error('folk format'); const o=acFolk(c,null,q,W,H,B); if(acU(c,M,0)!==4711) throw new Error('folk out of step'); return o; }
