/* ---------- buildings that are not boxes ----------
   Real skylines are not all blocks. A share of the towers (and of the larger blocks between them) take another form, by the
   same hash that gives a building its facade: tapered, twisted, bulging, slanted on top, six- or eight-sided, curved, three-winged,
   stacked, with a gateway through the top. Each is lofted: a plan of a few points, repeated up the building at different sizes,
   angles and heights, with the walls between. All of one facade go into one mesh, so a skyline of them costs a few draws.
   Only the picture knows of them: the map, the simulation and the space a building stands on are as they were. */
const FORM_KIND=['glass','dglass','curtain','ribbon','louver','stone','brick','balcony','plaster'];
// the plans, in the building's own frame (-0.5..0.5 each way), anticlockwise seen from below so that the walls face outwards
const formRing=(n,f)=>Array.from({length:n},(_,k)=>f(k/n*Math.PI*2,k));
const FORM_PLAN={
  box:[[-0.5,-0.5],[-0.5,0.5],[0.5,0.5],[0.5,-0.5]],
  cham:[[-0.5,-0.32],[-0.5,0.32],[-0.32,0.5],[0.32,0.5],[0.5,0.32],[0.5,-0.32],[0.32,-0.5],[-0.32,-0.5]],
  round:formRing(16,a=>[-Math.cos(a)*0.5,Math.sin(a)*0.5]),
  soft:formRing(16,a=>{ const c=-Math.cos(a), s=Math.sin(a), p=0.42; return [Math.sign(c)*Math.pow(Math.abs(c),p)*0.5,Math.sign(s)*Math.pow(Math.abs(s),p)*0.5]; }),
  hex:formRing(6,a=>[-Math.cos(a)*0.5,Math.sin(a)*0.5]),
  oct:formRing(8,a=>[-Math.cos(a+Math.PI/8)*0.52,Math.sin(a+Math.PI/8)*0.52]),
  // a wedge between two streets, its nose rounded
  iron:[[-0.5,0.5],[0.5,0.5],[0.5,0.3],[-0.16,-0.42],[-0.24,-0.49],[-0.35,-0.5],[-0.45,-0.46],[-0.5,-0.38]],
  // one corner of the block taken off in a curve, as at a street corner
  corner:[[-0.5,-0.5],[-0.5,0.5],[0.12,0.5],[0.3,0.46],[0.43,0.35],[0.5,0.16],[0.5,-0.5]],
  // round at both ends
  bar:[...Array.from({length:7},(_,k)=>{ const a=-Math.PI/2+k*Math.PI/6; return [-0.28-Math.cos(a)*0.22,Math.sin(a)*0.5]; }),...Array.from({length:7},(_,k)=>{ const a=Math.PI/2-k*Math.PI/6; return [0.28+Math.cos(a)*0.22,Math.sin(a)*0.5]; })],
  // a curved slab: along the inside, back along the outside
  arc:[...Array.from({length:9},(_,k)=>{ const u=k/8*2-1; return [u*0.5,0.5-0.5*u*u*0.9]; }),...Array.from({length:9},(_,k)=>{ const u=1-k/8*2; return [u*0.42,0.04-0.5*u*u*0.9]; })],
  // three wings
  tri:formRing(18,a=>{ const r=0.2+0.31*Math.pow(Math.max(0,Math.cos(a*1.5)*Math.cos(a*1.5)),1.6); return [-Math.cos(a)*r,Math.sin(a)*r]; }) };
const FORM_FAN={box:1,cham:1,round:1,soft:1,hex:1,oct:1,iron:1,corner:1,bar:1,tri:1};      // plans that can be roofed from their middle
const FORM_FLAT={box:1,cham:1,hex:1,oct:1};      // sharp-edged ones: each wall lit as the plane it is
// which form a building takes: null for the plain ones. hm: its height in metres
function formOf(b,hm,h,tower,kind){ if(kind||!W3D_Q.forms) return null; const q=hashInt(h^0x5bd1e995)&0xffff, asp=Math.max(b.w,b.d)/Math.min(b.w,b.d);
  if(tower&&hm>55){ const k=q%36;
    return k<3?'taper':k<4&&asp<1.5?'twist':k<5&&asp<1.4?'bulge':k<8?'slant':k<10&&asp<1.45?'hex':k<12?'wedge':k<13&&asp>1.15?'arc':k<14&&asp<1.4&&hm>90?'tri':k<15?'stack':k<16&&hm>95?'gate':k<17&&asp>1.2?'arch':k<20?'soft':k<22?'setb':null; }
  if(!tower&&hm>9&&b.w>0.12&&b.d>0.1){ const k=q%32; return k<1?'iron':k<4?'corner':k<6&&asp>1.25?'arc2':k<7&&asp>1.3?'bar':k<8&&asp<1.3?'oct':k<10?'terr':k<12&&b.w>0.16&&b.d>0.15?'court':null; }
  return null; }
/* Collects lofts. up(b,gy): sets the building's frame. loft(kind, plan, floors of rings [y, scale, turn, lift], colour): walls up
   through the rings and a roof on the last; lift: how far the roof falls from one side to the other. */
function w3dForms(){ const T=w3d.T, S={}, roof={p:[],n:[],c:[]}, col=new T.Color(); let cx=0, cz=0, ca=1, sa=0, w=1, d=1, gy=0, seed=0;
  const at=(x,z)=>[cx+x*ca-z*sa,cz+x*sa+z*ca];
  const tri=(o,a,b,c,na,nb,nc,ua,ub,uc,fa,fb,fc)=>{ o.p.push(...a,...b,...c); o.n.push(...na,...nb,...nc); if(o.u) o.u.push(...ua,...ub,...uc); for(const f of [fa,fb,fc]) o.c.push(col.r*f,col.g*f,col.b*f); };
  return { get any(){ return roof.p.length>0; },
    up(b,g,sd){ cx=b.x+b.w/2; cz=b.y+b.d/2; ca=Math.cos(b.a||0); sa=Math.sin(b.a||0); w=b.w; d=b.d; gy=g; seed=sd; },
    loft(kind,plan,rings,c,roofC){ const o=S[kind]||(S[kind]={p:[],n:[],c:[],u:[]}), K=W3D_KIND[kind], P=FORM_PLAN[plan], n=P.length, flat=FORM_FLAT[plan]; col.set(c);
      // how many bays round the whole building, shared out along the plan by length
      const len=[0]; for(let k=0;k<n;k++){ const a=P[k], e=P[(k+1)%n]; len.push(len[k]+Math.hypot((e[0]-a[0])*w,(e[1]-a[1])*d)); } const bays=Math.max(4,Math.round(len[n]*150/K[1])), u0=seed%97, fl=BZ3/150*K[2];
      const R=rings.map(([y,s,t,lift])=>{ const cs=Math.cos(t||0), sn=Math.sin(t||0); return P.map(q=>{ const x=q[0]*w*s, z=q[1]*d*s, X=x*cs-z*sn, Z=x*sn+z*cs, g=at(X,Z); return [g[0],gy+y-(lift?lift*(q[0]+0.5):0),g[1]]; }); });
      const nrm=(a,b2,c2)=>{ const ux=b2[0]-a[0], uy=b2[1]-a[1], uz=b2[2]-a[2], vx=c2[0]-a[0], vy=c2[1]-a[1], vz=c2[2]-a[2], x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx, l=Math.hypot(x,y,z)||1; return [x/l,y/l,z/l]; };
      for(let r=0;r<R.length-1;r++){ const A=R[r], B=R[r+1], ledge=Math.abs(rings[r+1][0]-rings[r][0])<1e-6;
        const N=A.map((a,k)=>nrm(a,A[(k+1)%n],B[k])), sm=k=>{ const p=N[(k+n-1)%n], q=N[k%n], x=p[0]+q[0], y=p[1]+q[1], z=p[2]+q[2], l=Math.hypot(x,y,z)||1; return p[0]*q[0]+p[1]*q[1]+p[2]*q[2]<0.6?null:[x/l,y/l,z/l]; };
        const f0=r===0?0.68:1;
        for(let k=0;k<n;k++){ const k1=(k+1)%n, a=A[k], b2=A[k1], c2=B[k1], e=B[k]; if(ledge){ const up=[0,1,0], z=[0,0]; col.set(roofC||0xc4c1b9); tri(roof,a,b2,c2,up,up,up,z,z,z,1,1,1); tri(roof,a,c2,e,up,up,up,z,z,z,1,1,1); col.set(c); continue; }
          const ua=u0+len[k]/len[n]*bays, ub=u0+len[k+1]/len[n]*bays, va=(a[1]-gy)/fl, vb=(e[1]-gy)/fl, vc=(c2[1]-gy)/fl, n0=flat?N[k]:sm(k)||N[k], n1=flat?N[k]:sm(k+1)||N[k];
          tri(o,a,b2,c2,n0,n1,n1,[ua,va],[ub,va],[ub,vc],f0,f0,1); tri(o,a,c2,e,n0,n1,n0,[ua,va],[ub,vc],[ua,vb],f0,1,1); } }
      const Q=R[R.length-1], z=[0,0]; col.set(roofC||0xc4c1b9); const up=nrm(Q[0],Q[Math.floor(n/3)],Q[Math.floor(2*n/3)]).map(v=>v), un=up[1]<0?up.map(v=>-v):up;
      if(FORM_FAN[plan]){ let mx=0, my=0, mz=0; for(const q of Q){ mx+=q[0]/n; my+=q[1]/n; mz+=q[2]/n; } for(let k=0;k<n;k++) tri(roof,Q[k],Q[(k+1)%n],[mx,my,mz],un,un,un,z,z,z,1,1,1); }
      else for(let k=0;k<n/2-1;k++){ const a=Q[k], b2=Q[k+1], c2=Q[n-2-k], e=Q[n-1-k]; tri(roof,a,b2,c2,un,un,un,z,z,z,1,1,1); tri(roof,a,c2,e,un,un,un,z,z,z,1,1,1); } },
    // a mast on the middle of the roof
    mast(y,h,r,c){ col.set(c); for(let k=0;k<4;k++){ const a=k*Math.PI/2, e=a+Math.PI/2, p=(t,rr,yy)=>[cx+Math.cos(t)*rr,gy+yy,cz+Math.sin(t)*rr], nn=[Math.cos(a+0.785),0,Math.sin(a+0.785)], z=[0,0]; tri(roof,p(e,r,y),p(a,r,y),p(a,r*0.35,y+h),nn,nn,nn,z,z,z,1,1,1); tri(roof,p(e,r,y),p(a,r*0.35,y+h),p(e,r*0.35,y+h),nn,nn,nn,z,z,z,1,1,1); } },
    *meshes(shadow){ const mats=w3dMats(), F=mats.form||(mats.form={}); const mk=(o,m)=>{ const g=new T.BufferGeometry(), n=o.p.length/3; g.setAttribute('position',new T.Float32BufferAttribute(o.p,3)); g.setAttribute('normal',new T.Float32BufferAttribute(o.n,3)); g.setAttribute('color',new T.Float32BufferAttribute(o.c,3)); if(o.u){ g.setAttribute('uv',new T.Float32BufferAttribute(o.u,2)); g.setAttribute('aRep',new T.BufferAttribute(new Uint8Array(n*3).fill(1),3)); } const q=new T.Mesh(g,m); q.castShadow=shadow; q.receiveShadow=true; return q; };
      for(const k in S){ if(!S[k].p.length) continue; let m=F[k]; if(!m){ const a=mats[k]; m=F[k]=a.clone(); m.onBeforeCompile=a.onBeforeCompile; m.customProgramCacheKey=a.customProgramCacheKey; m.vertexColors=true; m.userData.keep=true; } yield mk(S[k],m); }
      if(roof.p.length){ const m=F._roof||(F._roof=new T.MeshStandardMaterial({vertexColors:true,roughness:0.85})); m.userData.keep=true; yield mk(roof,m); } } }; }
/* Builds one: B, the collector of boxes the rest of the building goes into (podiums, shafts of a pair, bridges); F, the lofts.
   H: height in cells of the picture, y0: where the shaft starts (above the shops). near: with all its parts. */
function formBuild(f,B,F,b,H,y0,k,c,hh,near){ const h=H-y0, seg=near?1:2, ring=(n,fn)=>{ const o=[], m=Math.max(1,Math.round(n/seg)); for(let i=0;i<=m;i++) o.push(fn(i/m)); return o; }, G1=FORM_KIND.includes(k)?k:'ribbon', gl=['glass','dglass','curtain'][hh%3];
  const sub=(u,v,w,d,y,hv,kind)=>B.put(kind||k,b.x+b.w*u,b.y+b.d*v,b.w*w,b.d*d,y,hv,c);
  if(f==='taper'){ const top=0.46+(hh>>>5&7)/24; F.loft(gl,'cham',[[y0,1],[y0+h*0.12,0.94],[y0+h*0.97,top],[y0+h,top*0.9]],c); if(near) F.mast(H,h*0.16,0.004,0xd3d7dc); return true; }
  if(f==='twist'){ const tw=(hh>>>5&1?1:-1)*(1+(hh>>>6&3)*0.2); F.loft(gl,'soft',ring(14,t=>[y0+h*t,0.96-0.3*t,tw*t]),c); return true; }
  if(f==='bulge'){ const pr=[[0,0.8],[0.12,0.9],[0.3,0.98],[0.45,1],[0.6,0.96],[0.75,0.84],[0.87,0.64],[0.95,0.42],[1,0.14]]; F.loft(gl,'round',(near?pr:pr.filter((_,i)=>i%2===0)).map(q=>[y0+h*q[0],q[1]*0.98]),c); return true; }
  if(f==='slant'){ const l=Math.min(h*0.22,0.16); F.loft(gl,hh>>>6&1?'round':'soft',[[y0,1],[y0+h*0.5,0.97],[y0+h,0.94,0,l]],c,0x9fb0bd); return true; }
  if(f==='hex'){ const p=hh>>>6&1?'hex':'oct'; F.loft(gl,p,[[y0,1],[y0+h*0.55,1],[y0+h*0.55,0.8],[y0+h*0.85,0.8],[y0+h*0.85,0.58],[H,0.58]],c); if(near) F.mast(H,h*0.12,0.003,0xc9ced4); return true; }
  if(f==='wedge'){ F.loft(G1,'box',[[y0,1],[y0+h,1,0,Math.min(h*0.3,b.w*0.55)]],c,0x8fa3b3); return true; }
  if(f==='arc'||f==='arc2'){ F.loft(f==='arc'?gl:G1,'arc',[[y0,1],[H,1]],c); return true; }
  if(f==='tri'){ F.loft(gl,'tri',[[y0,1.05],[y0+h*0.4,1.05],[y0+h*0.4,0.86],[y0+h*0.68,0.86],[y0+h*0.68,0.62],[y0+h*0.88,0.62],[y0+h*0.88,0.36],[H,0.3]],c); if(near) F.mast(H,h*0.22,0.004,0xd8dce0); return true; }
  if(f==='soft'){ F.loft(gl,'soft',[[y0,1],[y0+h*0.9,1],[H,0.9]],c); return true; }
  if(f==='setb'){ F.loft(['stone','brick','louver'][hh>>>5&1?1:0],'cham',[[y0,1],[y0+h*0.5,1],[y0+h*0.5,0.84],[y0+h*0.72,0.84],[y0+h*0.72,0.66],[y0+h*0.88,0.66],[y0+h*0.88,0.44],[y0+h*0.96,0.4],[H,0.12]],c,0x8a9a94); if(near) F.mast(H-0.002,h*0.16,0.0035,0xc9ced4); return true; }      /* the tiered stone tower of the nineteen-thirties, with its spire */
  if(f==='stack'){ const n=4; for(let i=0;i<n;i++){ const q=hashInt(hh+i*77), s=0.72+(q&7)/40; sub((1-s)*((q>>>4&7)/7),(1-s)*((q>>>8&7)/7),s,s,y0+h*i/n,h/n,i&1?'louver':k); } return true; }      /* boxes set one on another, none quite above the last */
  if(f==='gate'){ const g=0.26, t=0.17; sub(0,0,1,1,y0,h*(1-t)); sub(0,0,(1-g)/2,1,y0+h*(1-t),h*(t-0.04)); sub((1+g)/2,0,(1-g)/2,1,y0+h*(1-t),h*(t-0.04)); sub(0,0,1,1,H-h*0.04,h*0.04); return true; }      /* an opening through the top */
  if(f==='arch'){ sub(0,0,0.32,1,y0,h*0.94); sub(0.68,0,0.32,1,y0,h*0.94); sub(0,0.06,1,0.88,H-h*0.17,h*0.17); sub(0.3,0.15,0.4,0.7,y0,Math.min(h*0.1,0.05),'ribbon'); return true; }      /* two towers carrying a bridge of several floors */
  if(f==='iron'||f==='corner'||f==='bar'||f==='oct'){ F.loft(G1,f,near&&f!=='oct'?[[y0,1],[H-0.004,1],[H-0.004,1.03],[H,1.03]]:[[y0,1],[H,1]],c); return true; }
  if(f==='terr'){ const n=Math.max(2,Math.min(5,Math.round(h*150/BZ3/7))); for(let i=0;i<n;i++){ const s=1-i*0.62/n; sub(0,0,1,s,y0+h*i/n,h/n); if(near) B.pl(b.x+b.w*0.04,b.y+b.d*(s-0.62/n+0.03),b.w*0.92,b.d*(0.62/n-0.05),y0+h*(i+1)/n,0.0022,0x6fa055); } return true; }      /* terraces stepping down the garden side, planted */
  if(f==='court'){ const e=0.27; sub(0,0,1,e,y0,h); sub(0,1-e,1,e,y0,h*0.86); sub(0,e,e*0.85,1-2*e,y0,h*0.93); sub(1-e*0.85,e,e*0.85,1-2*e,y0,h*0.93); if(near) B.pl(b.x+b.w*0.25,b.y+b.d*0.29,b.w*0.5,b.d*0.42,0,0.002,0x6fa055); return true; }      /* four wings round a yard */
  return false; }
