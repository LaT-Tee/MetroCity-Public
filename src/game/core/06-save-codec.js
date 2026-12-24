/* ---------- save codec: adaptive arithmetic coding ----------
   A save spends computing time instead of space. Everything the game can work out again (the starting map from the
   seed, where a road is likely to go next, how dense a cell is likely to be from its neighbours) is predicted, by the
   encoder and the decoder alike, and only what the prediction got wrong is stored. That remainder is then written with
   a binary range coder (the kind LZMA uses) whose odds for each bit adapt to what came before in the same context.
   Only integer arithmetic and plain addition, subtraction, multiplication and division go into the predictions, so every browser decodes exactly what was written.
   Pure functions, each a plain function declaration using nothing outside this file: nothing here touches the game
   state, and the whole coder can be handed to a worker (see saveWorker) to do the work off the page's own thread. */
function acEnc(){ let low=0, range=0xFFFFFFFF, cache=0, csize=1, n=0, out=new Uint8Array(1<<15);
  const put=v=>{ if(n>=out.length){ const b=new Uint8Array(out.length*2); b.set(out); out=b; } out[n++]=v; };
  const shift=()=>{ if(low<0xFF000000||low>=0x100000000){ const c=low>=0x100000000?1:0; let t=cache; do{ put((t+c)&255); t=0xFF; }while(--csize); cache=(low>>>24)&255; } csize++; low=(low&0x00FFFFFF)*256; };
  const norm=()=>{ while(range<0x1000000){ range=(range*256)>>>0; shift(); } };
  return {enc:true,
    b(P,i,bit){ const p=P[i], bound=(range>>>12)*p; if(!bit){ range=bound; P[i]=p+((4096-p)>>5); } else { low+=bound; range-=bound; P[i]=p-(p>>5); } norm(); return bit; },
    raw(bit){ range>>>=1; if(bit) low+=range; norm(); return bit; },
    done(){ for(let k=0;k<5;k++) shift(); return out.slice(0,n); }}; }
function acDec(u8){ let o=0, range=0xFFFFFFFF, code=0; const nx=()=>o<u8.length?u8[o++]:0; for(let k=0;k<5;k++) code=(code*256+nx())>>>0;
  const norm=()=>{ while(range<0x1000000){ range=(range*256)>>>0; code=(((code*256)>>>0)+nx())>>>0; } };
  return {enc:false,
    b(P,i){ const p=P[i], bound=(range>>>12)*p; let bit; if(code<bound){ range=bound; P[i]=p+((4096-p)>>5); bit=0; } else { code-=bound; range-=bound; P[i]=p-(p>>5); bit=1; } norm(); return bit; },
    raw(){ range>>>=1; let bit=0; if(code>=range){ code-=range; bit=1; } norm(); return bit; }}; }
// a model for whole numbers: how many bits (in unary, each step with its own odds), then the two leading bits modelled
// and the rest as they come. One model is one set of odds; a field coded in different situations gets one per situation.
function acModel(){ return new Uint16Array(32+32*3).fill(2048); }
function acU(c,M,v){ const t=v+1; let k=0;          /* v from 0 to below 2^31 */
  if(c.enc){ k=31-Math.clz32(t); for(let j=0;j<k;j++) c.b(M,j,1); if(k<31) c.b(M,k,0); } else while(k<31&&c.b(M,k)) k++;
  let r=1; for(let j=k-1;j>=0;j--){ const bit=c.enc?(t>>>j)&1:0, q=k-1-j; const got=q===0?c.b(M,32+Math.min(k,31)*3,bit):q===1?c.b(M,32+Math.min(k,31)*3+1+(r&1),bit):c.raw(bit); r=r*2+got; }
  return r-1; }
// a signed number: is it zero, which sign, then how big
function acSModel(){ return {z:new Uint16Array(1).fill(2048), s:new Uint16Array(1).fill(2048), m:acModel()}; }
function acS(c,S,v){ const nz=c.b(S.z,0,v!==0?1:0); if(!nz) return 0; const neg=c.b(S.s,0,v<0?1:0); const m=acU(c,S.m,c.enc?Math.abs(v)-1:0)+1; return neg?-m:m; }
function acF64(c,v){ const dv=new DataView(new ArrayBuffer(8)); if(c.enc) dv.setFloat64(0,v,true); for(let k=0;k<8;k++){ let b=c.enc?dv.getUint8(k):0, r=0; for(let j=7;j>=0;j--) r=r*2+c.raw((b>>j)&1); dv.setUint8(k,r); } return dv.getFloat64(0,true); }

/* A grid of whole numbers (the population map in 1/4096ths of a unit, less what the seed's own map had there). Each cell
   is predicted by seven simple guesses from the cells already written — left, above, the plane through left/above/
   above-left, straight-line continuations, and so on — weighed by how well each guessed the neighbouring cells; how
   busy the neighbourhood is picks which set of odds the error is written with. */
function acGrid(c,q,W,H){ const AC_GN=22, n=W*H, NP=7, ER=new Int32Array(NP*n), rs=new Int32Array(n), Ms=Array.from({length:AC_GN},acSModel), ps=new Float64Array(NP);
  for(let i=0;i<n;i++){ const x=i%W, y=(i-x)/W, L=x>0, U=y>0, R=x<W-1;
    const a=L?q[i-1]:0, b=U?q[i-W]:0, cc=L&&U?q[i-W-1]:0, e=U&&R?q[i-W+1]:0, aa=x>1?q[i-2]:0, bb=y>1?q[i-2*W]:0;
    if(!(a||b||cc||e||aa||bb)){      /* empty all round (much of any map): every guess is nought, whatever their weights */
      const act=(L?Math.abs(rs[i-1]):0)+(U?Math.abs(rs[i-W]):0), l2=31-Math.clz32(act), cx=act?Math.min(AC_GN-1,1+2*l2+(l2?(act>>(l2-1))&1:0)):0, r=acS(c,Ms[cx],c.enc?q[i]:0); if(!c.enc) q[i]=r; rs[i]=r; if(r) for(let k=0;k<NP;k++) ER[k*n+i]=Math.abs(r); continue; }
    ps[0]=a+b-cc; ps[1]=a; ps[2]=b; ps[3]=Math.floor((a+e)/2); ps[4]=a+e-b; ps[5]=2*a-aa; ps[6]=2*b-bb;
    let ws=0, wp=0; for(let k=0;k<NP;k++){ const o=k*n+i, er=2*((L?ER[o-1]:0)+(U?ER[o-W]:0)+(U&&R?ER[o-W+1]:0))+(L&&U?ER[o-W-1]:0)+1, w=1/(er*er); ws+=w; wp+=w*ps[k]; }
    const pred=Math.round(wp/ws), act=Math.abs(a-cc)+Math.abs(b-cc)+Math.abs(e-b)+(L?Math.abs(rs[i-1]):0)+(U?Math.abs(rs[i-W]):0);
    const l2=31-Math.clz32(act), cx=act?Math.min(AC_GN-1,1+2*l2+(l2?(act>>(l2-1))&1:0)):0;
    const r=acS(c,Ms[cx],c.enc?q[i]-pred:0); if(!c.enc) q[i]=pred+r; rs[i]=r; const v=q[i]; for(let k=0;k<NP;k++) ER[k*n+i]=Math.abs(v-ps[k]); }
  return q; }

/* The street network. Streets are mostly laid as chains (a street starts where the last one ended and runs to a new
   point), so each street's ends are coded by whether they follow that pattern; then its class, the month it was laid
   and its traffic count, each against the street before it. Points come last: the decoder already knows which earlier
   points each one is joined to, so a point is coded as how far it lies from where the street through its neighbour
   would carry on, a few 32nds of a cell for most. Input and output: {x,y} in 32nds of a cell (whole numbers),
   ea, eb, ec, et (whole months, or -99), ef (traffic, whole 16ths). */
function acRoads(c,R){ const N=acU(c,acModel(),c.enc?R.x.length:0), E=acU(c,acModel(),c.enc?R.ea.length:0);
  const o=c.enc?R:{x:new Array(N), y:new Array(N), ea:new Array(E), eb:new Array(E), ec:new Array(E), et:new Array(E), ef:new Array(E)};
  const fA=new Uint16Array(4).fill(2048), fB=new Uint16Array(4).fill(2048), sA=acSModel(), sB=[acSModel(),acSModel()], mC=Array.from({length:8},()=>new Uint16Array(16).fill(2048)),
    fT=new Uint16Array(4).fill(2048), fT9=new Uint16Array(2).fill(2048), sT=acSModel(), sF=[acSModel(),acSModel(),acSModel()];
  let pa=0, pb=0, pc=0, pt=-99, pf=0, top=-1;
  for(let e=0;e<E;e++){
    // the first end: the last street's far end, its near end, or somewhere else
    let a; const k1=c.b(fA,0,c.enc?(R.ea[e]===pb?0:1):0); if(!k1) a=pb; else { const k2=c.b(fA,1,c.enc?(R.ea[e]===pa?0:1):0); a=!k2?pa:pb+acS(c,sA,c.enc?R.ea[e]-pb:0); }
    // the far end: a new point, the next one along, or somewhere else
    let b; const nw=c.b(fB,0,c.enc?(R.eb[e]===top+1?0:1):0); if(!nw) b=top+1; else { const k3=c.b(fB,1+(k1?1:0),c.enc?(R.eb[e]===a+1?0:1):0); b=!k3?a+1:a+acS(c,sB[k1?1:0],c.enc?R.eb[e]-a:0); }
    top=Math.max(top,a,b);
    // class: three bits, against the street before
    let cl=0; { const v=c.enc?R.ec[e]:0, M=mC[pc&7]; let node=1; for(let j=2;j>=0;j--){ const bit=c.b(M,node,(v>>j)&1); node=node*2+bit; cl=cl*2+bit; } }
    // month laid: as before, never counted, or a month
    let t; if(!c.b(fT,0,c.enc?(R.et[e]===pt?0:1):0)) t=pt; else if(!c.b(fT9,0,c.enc?(R.et[e]===-99?0:1):0)) t=-99; else t=acS(c,sT,c.enc?R.et[e]-(pt===-99?0:pt):0)+(pt===-99?0:pt);
    // traffic, against the last street's, most alike along a chain
    const fc=!k1?0:a===pa?1:2, f=acS(c,sF[fc],c.enc?R.ef[e]-pf:0)+pf;
    if(!c.enc){ o.ea[e]=a; o.eb[e]=b; o.ec[e]=cl; o.et[e]=t; o.ef[e]=f; }
    pa=a; pb=b; pc=cl; pt=t; pf=f; }
  // points, in order, each against its joined earlier neighbours
  const low=Array.from({length:N},()=>[]); for(let e=0;e<E;e++){ const a=o.ea[e], b=o.eb[e]; if(a<b) low[b].push(a); else if(b<a) low[a].push(b); }
  const sX=[acSModel(),acSModel(),acSModel()], sY=[acSModel(),acSModel(),acSModel()];
  for(let i=0;i<N;i++){ let px, py, cx;
    if(low[i].length){ const j=Math.max(...low[i]); let k=-1; for(const m of low[j]) if(m>k) k=m;
      if(k>=0){ px=2*o.x[j]-o.x[k]; py=2*o.y[j]-o.y[k]; cx=0; const dx=o.x[j]-o.x[k], dy=o.y[j]-o.y[k]; if(Math.abs(dx)+Math.abs(dy)>320){ px=o.x[j]; py=o.y[j]; cx=1; } } else { px=o.x[j]; py=o.y[j]; cx=1; } }
    else { px=i?o.x[i-1]:0; py=i?o.y[i-1]:0; cx=2; }
    const X=acS(c,sX[cx],c.enc?R.x[i]-px:0)+px, Y=acS(c,sY[cx],c.enc?R.y[i]-py:0)+py; if(!c.enc){ o.x[i]=X; o.y[i]=Y; } }
  return o; }

/* Line courses. Each stretch between two stations runs from the one station to the other, so its ends are usually
   exactly those stations (one bit each) and the points between follow a smooth curve, so each is coded against the
   straight-on continuation of the two before it, to 1/1024 of a cell. segs: [{a:[x,y], b:[x,y], p:[[x,y],…]}] — on
   decoding, p is filled in. */
function acPaths(c,segs){ const Q=1024, nM=acModel(), fE=new Uint16Array(2).fill(2048), sx=[acSModel(),acSModel(),acSModel()], sy=[acSModel(),acSModel(),acSModel()];
  for(const g of segs){ const n=acU(c,nM,c.enc?g.p.length:0), p=c.enc?g.p:[]; let X1=0, Y1=0, X2=0, Y2=0;
    for(let k=0;k<n;k++){ const end=k===0?g.a:k===n-1?g.b:null;
      if(end&&c.b(fE,k?1:0,c.enc?(p[k][0]===end[0]&&p[k][1]===end[1]?0:1):0)===0){ if(!c.enc) p.push([end[0],end[1]]); }
      else { const px=k===0?Math.round(g.a[0]*Q):k===1?X1:2*X1-X2, py=k===0?Math.round(g.a[1]*Q):k===1?Y1:2*Y1-Y2, cx=Math.min(k,2);
        const X=acS(c,sx[cx],c.enc?Math.round(p[k][0]*Q)-px:0)+px, Y=acS(c,sy[cx],c.enc?Math.round(p[k][1]*Q)-py:0)+py; if(!c.enc) p.push([X/Q,Y/Q]); }
      X2=X1; Y2=Y1; X1=Math.round(p[k][0]*Q); Y1=Math.round(p[k][1]*Q); }
    if(!c.enc) g.p=p; }
  return segs; }

/* Whole blocks, as saved. The population grid: each cell to 1/S of a unit, never below 0. The streets: points to 1/Q
   of a cell (any point off that grid is kept exactly as well), traffic to a 16th of a trip, the trip total exactly. */
function acPackGrid(D,W,H,S){ const n=W*H, q=new Int32Array(n); for(let i=0;i<n;i++) q[i]=Math.max(0,Math.round(D[i]*S));
  const c=acEnc(), M=acModel(); acU(c,M,1); acU(c,M,W); acU(c,M,H); acU(c,M,S); acGrid(c,q,W,H); return c.done(); }
function acUnpackGrid(u8,W,H){ const c=acDec(u8), M=acModel(); if(acU(c,M,0)!==1||acU(c,M,0)!==W||acU(c,M,0)!==H) return null;
  const S=acU(c,M,0), q=acGrid(c,new Int32Array(W*H),W,H), D=new Float32Array(W*H); for(let i=0;i<W*H;i++) D[i]=q[i]/S; return D; }
function acPackRoads(R,Q){ const N=R.x.length, E=R.ea.length, X=new Int32Array(N), Y=new Int32Array(N), et=new Array(E), ef=new Array(E), odd=[];
  for(let i=0;i<N;i++){ X[i]=Math.round(R.x[i]*Q); Y[i]=Math.round(R.y[i]*Q); if(X[i]/Q!==R.x[i]||Y[i]/Q!==R.y[i]) odd.push(i); }
  for(let e=0;e<E;e++){ et[e]=Math.round(R.et[e]); ef[e]=Math.max(0,Math.round(R.ef[e]*16)); }
  const c=acEnc(), M=acModel(); acU(c,M,1); acU(c,M,Q); acRoads(c,{x:X, y:Y, ea:R.ea, eb:R.eb, ec:R.ec, et, ef});
  acU(c,M,odd.length); for(const i of odd){ acU(c,M,i); acF64(c,R.x[i]); acF64(c,R.y[i]); } acF64(c,R.trips||0); return c.done(); }
function acUnpackRoads(u8){ const c=acDec(u8), M=acModel(); if(acU(c,M,0)!==1) throw new Error('road format'); const Q=acU(c,M,0);
  const o=acRoads(c,null), x=o.x.map(v=>v/Q), y=o.y.map(v=>v/Q); for(let k=acU(c,M,0);k>0;k--){ const i=acU(c,M,0); x[i]=acF64(c,0); y[i]=acF64(c,0); }
  return {x, y, ea:o.ea, eb:o.eb, ec:o.ec, et:o.et, ef:o.ef.map(v=>v/16), trips:acF64(c,0)}; }
