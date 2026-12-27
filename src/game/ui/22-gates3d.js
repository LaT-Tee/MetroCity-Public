/* ---------- the gates along the platforms, and the doors of the trains that stand there (3D only) ----------
   Under the ground a row of glass doors beneath a header, in the open air gates up to the chest: one for each door of a
   train, just where that door comes to stand (every train stops with its middle at the middle of the platform, and there the
   track is straight). The row runs the whole length of the platform, which is longer than a train, and turns the corner at
   both ends: there it goes on across the platform, with a door for the staff in it, to the wall or the railing at the back,
   or on an island to the middle, where it meets the row of the other side: a platform is closed all round. How far across that
   is differs from one platform to another, so what lies at the far side is moved there by the graphics card (aFar).
   Posts, rails and headers belong to the fittings of a platform (stKit in 22-track3d); the glass and the leaves are a second
   piece that can be seen through. What opens is moved by the graphics card too, by one number for each platform and each
   train (0 shut, 1 open), so doors on the move cost no more than doors that stand still.
   Nothing here decides anything: the doors look how long a train has stood and when it will leave. */
const PD_O=0.0055, PD_S=0.0050, PD_E=0.3984, PD_Z=0.0016, PD_P=0.0013;      // half the width of an opening; how far a leaf slides; where the row turns the corner; its plane, from the platform's edge; how thick a post is
const pdH=under=>under?0.0135:0.0080;      // how high the doors are: 2 m under a header, or 1.2 m
// the middle of every door of a train standing in its place, counted from the middle of the platform
function pdX(){ const o=[]; for(let c=0;c<W3D_CARS;c++) for(const d of W3D_DOORS) o.push((c-(W3D_CARS-1)/2)*(W3D_CAR+W3D_GAP)+d*W3D_CAR); return o; }
// the fixed parts between the openings, [from, to, panes]
function pdBays(){ const X=pdX(), o=[]; let a=-PD_E-0.0007; X.forEach((x,i)=>{ o.push([a,x-PD_O,i?1:6]); a=x+PD_O; }); o.push([a,PD_E+0.0007,6]); return o; }
// across the end of a platform: what stands at which share of the way from the corner to the back [from, to, picture]: a pane, the two leaves of the staff's door (from where they meet), a pane
const PD_W=0.0300, PD_X=[[0,0.33,'gl'],[0.48,0.33,'gd'],[0.48,0.63,'gd'],[0.63,1,'gl']], pdAt=f=>PD_Z+f*(PD_W-PD_Z);      // PD_W: how far across the shares are reckoned for
// posts, rails and header, drawn with the fittings' own quad()
function pdFrame(quad,under,LINE){ const Y=ST_Y, h=pdH(under), ST=under?0xbfc6cb:0xd6dadd, z0=PD_Z-0.0007, z1=PD_Z+0.0007, yp=Y+h+(under?0.0003:-0.0004);      /* yp: the posts end inside what lies on them */
  // a bar and those of its faces that are ever seen: f towards the track, b towards the platform, l and r its ends, t above, u beneath. fa and fb: the shares its two sides lie at (see aFar)
  const bar=(x0,x1,y0,y1,a,b,k,F,fa=0,fb=fa)=>{ const A=[fa,fa,fa,fa], B=[fb,fb,fb,fb]; for(const f of F) if(f==='f') quad([x1,y0,a],[x0,y0,a],[x0,y1,a],[x1,y1,a],[0,0,-1],null,k,0.8,A); else if(f==='b') quad([x0,y0,b],[x1,y0,b],[x1,y1,b],[x0,y1,b],[0,0,1],null,k,0.96,B); else if(f==='l') quad([x0,y0,a],[x0,y0,b],[x0,y1,b],[x0,y1,a],[-1,0,0],null,k,0.7,[fa,fb,fb,fa]); else if(f==='r') quad([x1,y0,b],[x1,y0,a],[x1,y1,a],[x1,y1,b],[1,0,0],null,k,0.7,[fb,fa,fa,fb]); else if(f==='t') quad([x0,y1,b],[x1,y1,b],[x1,y1,a],[x0,y1,a],[0,1,0],null,k,1,[fb,fb,fa,fa]); else quad([x0,y0,a],[x1,y0,a],[x1,y0,b],[x0,y0,b],[0,-1,0],null,k,0.55,[fa,fa,fb,fb]); };
  for(const [a,b,n] of pdBays()){ bar(a+PD_P,b-PD_P,Y,Y+0.0015,PD_Z-0.0004,PD_Z+0.0004,ST,'fbt'); for(let i=0;i<=n;i++){ const x=a+(b-a-PD_P)*i/n; bar(x,x+PD_P,Y,yp,z0,z1,ST,'fblr'); }
    if(!under){ const c=a<-PD_E?'l':b>PD_E?'r':'', a1=a-(c==='l'?0.0002:0), b1=b+(c==='r'?0.0002:0); bar(a1,b1,Y+h-0.0008,Y+h,z0-0.0002,z1+0.0002,LINE,'fb'+c); bar(a1,b1,Y+h-0.0008,Y+h,z0-0.0002,z1+0.0002,ST,'lrtu'.replace(c,'')); } }
  const X=pdX(), y0=Y+h, y1=y0+0.0046, a=PD_Z-0.0010, b=PD_Z+0.0014, cut=[...X.map((x,i)=>i?(X[i-1]+x)/2:x-0.0156),X[X.length-1]+0.0156];
  /* Round the corner and across the platform at both ends (out: the side towards the tunnel or the open track). In the middle
     of an island two of these meet: posts and headers go on a hair further (W), so that nothing shines through between them. */
  for(const s of [-1,1]){ const e=s*PD_E, x0=e-0.0007, x1=e+0.0007, out=s<0?'l':'r', inn=s<0?'r':'l', W=PD_W+0.0002;
    for(const [f,g,k] of PD_X) if(k==='gl') bar(e-0.0004,e+0.0004,Y,Y+0.0015,pdAt(f),pdAt(g),ST,'lrt',f,g);
    for(const f of [PD_X[1][1],PD_X[2][1]]) bar(x0,x1,Y,yp,pdAt(f)-PD_P/2,pdAt(f)+PD_P/2,ST,'fblr',f); bar(x0,x1,Y,yp,PD_W-PD_P,W,ST,'flr',1);
    if(under){ bar(e-0.0012,e+0.0012,y0,y1,b,W,0x7f878e,'tu'+out,0,1); bar(e-0.0012,e+0.0012,y0,y1,b,W,0xdfe2e4,inn,0,1); bar(e-0.0014,e+0.0014,y1-0.0012,y1-0.0003,b,PD_W,LINE,inn,0,1); bar(e-0.0014,e+0.0014,y0+0.0005,y0+0.0013,b,PD_W,LINE,out,0,1); }
    else { bar(x0-0.0002,x1+0.0002,Y+h-0.0008,Y+h,z1+0.0002,PD_W,LINE,'lr',0,1); bar(x0-0.0002,x1+0.0002,Y+h-0.0008,Y+h,z1+0.0002,W,ST,'tu',0,1); } }
  if(!under) return;
  bar(-PD_E-0.0012,PD_E+0.0012,y0,y1,a,b,0x7f878e,'flrtu'); bar(-PD_E-0.0012,cut[0],y0,y1,a,b,0xdfe2e4,'b'); bar(cut[X.length],PD_E+0.0012,y0,y1,a,b,0xdfe2e4,'b');
  X.forEach((x,i)=>quad([cut[i],y0,b],[cut[i+1],y0,b],[cut[i+1],y1,b],[cut[i],y1,b],[0,0,1],'gh',null,0.96)); bar(-PD_E,PD_E,y1-0.0012,y1-0.0003,a,b+0.0002,LINE,'b'); bar(-PD_E-0.0014,PD_E+0.0014,y0+0.0005,y0+0.0013,a-0.0002,b,LINE,'flr'); }
// the glass: panes between the posts, and two leaves in every opening (their frames are in the picture)
function pdGlass(under){ const T=w3d.T, Y=ST_Y, h=pdH(under), pos=[], uv=[], lf=[], far=[], gd=under?'gd1':'gd0', top=under?0:0.0008,
    sheet=(P,r,s,F)=>{ const u=ST_R[r], a=(u[0]+0.5)/1024, b=(u[0]+u[2]-0.5)/1024, c=1-(u[1]+u[3]-0.5)/1024, d=1-(u[1]+0.5)/1024, U=[[a,c],[b,c],[b,d],[a,d]]; for(const i of [0,1,2,0,2,3]){ pos.push(...P[i]); uv.push(...U[i]); lf.push(s); far.push(F?F[i]:0); } },
    put=(x0,x1,y0,y1,r,s)=>sheet([[x0,y0,PD_Z],[x1,y0,PD_Z],[x1,y1,PD_Z],[x0,y1,PD_Z]],r,s);
  for(const s of [-1,1]) for(const [f,g,k] of PD_X){ const x=s*PD_E, a=pdAt(f), b=pdAt(g), y0=Y+(k==='gl'?0.0015:0.0003), y1=Y+h-(k==='gl'?top:under?0:0.0003); sheet([[x,y0,a],[x,y0,b],[x,y1,b],[x,y1,a]],k==='gl'?k:gd,0,[f,g,g,f]); }
  for(const [a,b,n] of pdBays()) for(let i=0;i<n;i++){ const w=(b-a-PD_P)/n, x=a+w*i; put(x+PD_P,x+w,Y+0.0015,Y+h-top,'gl',0); }
  for(const x of pdX()) for(const s of [-1,1]) put(x,x+s*PD_O,Y+0.0003,Y+h-(under?0:0.0003),gd,s*PD_S);
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setAttribute('aLeaf',new T.Float32BufferAttribute(lf,1)); g.setAttribute('aFar',new T.Float32BufferAttribute(far,1)); return g; }
// their part of the picture all fittings share: at(name, what to draw there)
function pdTex(at){ const glass=(g,w,h,a)=>{ g.clearRect(0,0,w,h); const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,`rgba(206,226,232,${a+0.05})`); gr.addColorStop(1,`rgba(176,204,212,${a})`); g.fillStyle=gr; g.fillRect(0,0,w,h);
    g.save(); g.beginPath(); g.rect(0,0,w,h); g.clip(); for(const [x,d,f] of [[0.10,0.13,0.17],[0.30,0.05,0.13],[0.66,0.20,0.12]]){ g.fillStyle=`rgba(255,255,255,${f})`; g.beginPath(); g.moveTo(w*x+h*0.42,0); g.lineTo(w*(x+d)+h*0.42,0); g.lineTo(w*(x+d)-h*0.16,h); g.lineTo(w*x-h*0.16,h); g.fill(); } g.restore(); };
  at('gl',(g,w,h)=>{ glass(g,w,h,0.13); g.fillStyle='rgba(255,255,255,.42)'; for(let y=0;y<3;y++) for(let x=0;x<30;x++) g.fillRect(x*8+2,h*0.44+y*7,4,3); });      // (a band of dots at the height of the eyes, so that nobody walks into it)
  for(const k of ['gd0','gd1']) at(k,(g,w,h)=>{ glass(g,w,h,0.17); const S=(x,y,a,b,c)=>{ g.fillStyle=c; g.fillRect(x,y,a,b); }, b=k==='gd0'?22:17; S(0,0,w,9,'#c9cfd4'); S(0,h-b,w,b,'#bcc3c8'); S(0,0,14,h,'#d3d8dc'); S(w-9,0,9,h,'#b9c0c6'); S(0,0,3,h,'#2a2d31'); S(14,9,2,h-9-b,'#7c858d'); S(14,h-b-2,w-23,2,'#7c858d'); S(14,9,w-23,2,'#8d959c');
    g.translate(w*0.56,h*(k==='gd0'?0.42:0.50)); g.scale(1,k==='gd0'?1:0.69); g.fillStyle='rgba(250,250,248,.95)'; g.beginPath(); g.arc(0,0,10,0,7); g.fill(); g.strokeStyle='#cf3a30'; g.lineWidth=3; g.beginPath(); g.arc(0,0,8.5,0,7); g.moveTo(-6,-6); g.lineTo(6,6); g.stroke(); });      // do not lean on the doors
  at('gh',(g,w,h)=>{ g.fillStyle='#e4e7e9'; g.fillRect(0,0,w,h); g.fillStyle='rgba(60,66,72,.55)'; g.fillRect(0,0,1.5,h); g.fillStyle='rgba(255,255,255,.7)'; g.fillRect(1.5,0,1.5,h); g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(0,h-3,w,3); g.fillStyle='#17191c'; g.fillRect(w/2-46,14,92,17); g.fillStyle='#ffab3d'; for(const [x,l] of [[0,14],[18,9],[31,20],[56,12],[71,8]]) g.fillRect(w/2-40+x,20,l,5); g.fillStyle='#38424d'; g.beginPath(); g.arc(w/2-66,22,8,0,7); g.fill(); g.fillStyle='#fff'; g.fillRect(w/2-67.5,18,3,8); g.fillStyle='#43c46c'; g.beginPath(); g.arc(w/2+62,22,4.5,0,7); g.fill(); }); }
// what the glass is made of: one for the open air, which grows dark with the evening, one for below
function pdMats(map){ const T=w3d.T, mk=c=>{ const m=new T.MeshBasicMaterial({map,color:c,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false}); m.userData.keep=true; m.onBeforeCompile=sh=>{ sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float aLeaf;\nattribute float aFar;\nattribute vec2 aGate;').replace('#include <begin_vertex>','#include <begin_vertex>\n\ttransformed.x+=aLeaf*aGate.x; transformed.z+=aFar*aGate.y;'); }; m.customProgramCacheKey=()=>'stGlass'; return m; }; return {GA:mk(0xffffff),GU:mk(0xffffff)}; }
/* How far open the doors are of a train that has stood for so many seconds and leaves in so many. */
function pdOpen(since,until){ const f=clamp(Math.min(since-0.6,until-0.9)/1.1,0,1); return f*f*(3-2*f); }
// the same for the train the viewer rides or has just got off
function pdRide(st){ const s=watch.subj, q=st.q; if(!s||!q) return 0; let r=s.t-q.t0; if(q.k!=='ride') return pdOpen(r,q.k==='thru'?q.dur-r:1e9);
  r-=q.board; if(r<0) return pdOpen(1e9,-r); for(let j=0;j<q.runs.length;j++){ if((r-=q.runs[j])<0) return 0; if(j===q.runs.length-1) return pdOpen(r,1e9); if(r<=q.dwell) return pdOpen(r,q.dwell-r); r-=q.dwell; } return 0; }
// where the middle of a train is on its track, [x, height, z]
function pdMid(P,u,dir){ const p=polyAt(P.pts,P.cum,u), h=polyHead(P.pts,P.cum,u,0.1), o=dir*W3D_TO*DRIVE; return [p[0]-h[1]*o,w3dHAt(P,u),p[1]+h[0]*o]; }
// the doors of one train (five cars from number `base` on): v is how far open, below nought for those on the other side
function pdCars(m,base,v){ const A=m.instanceColor; if(!A||A.array[base*3]===v) return; for(let c=0;c<W3D_CARS;c++) A.array[(base+c)*3]=v; A.needsUpdate=true; }
/* The gates follow the trains: open holds every train near the viewer whose doors are not shut, [x, height, z, how far].
   A train belongs to a platform if its middle is where the middle of a train is that stands there. */
function pdTick(open){ for(const k of w3d.pdM||[]){ const A=k.a.array; let ch=false; for(let i=0;i<k.S.length;i++){ const e=k.S[i].m.elements; let o=0; for(const q of open){ const dx=q[0]-e[12], dz=q[2]-e[14]; if(Math.abs(dx)>0.06||Math.abs(dz)>0.06||Math.abs(q[1]-e[13])>0.03) continue; if(Math.abs(dx*e[0]+dz*e[2])<0.03&&Math.abs(dx*e[8]+dz*e[10]+0.0108)<0.004) o=Math.max(o,q[3]); } if(A[i*2]!==o){ A[i*2]=o; ch=true; } } if(ch) k.a.needsUpdate=true; } }
