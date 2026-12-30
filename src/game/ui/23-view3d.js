/* ---------- 3D view (computers only): sit by the window of a real-looking city ----------
   Three.js is fetched only when someone opens the 3D view on a computer, so phones and the map never pay for it.
   1 unit = 1 cell (150 m); x and z are the map's x and y, y is up. Everything is built from the game's own city:
   the land (grass, parks, woods, sea, lakes and rivers), the street web, the buildings (houses with pitched roofs in
   the suburbs, apartment and office blocks, glass towers downtown, sheds by the industrial estates), trees in the
   parks and woods, and the metro on concrete viaducts with rails, overhead wires, platforms and proper trains. */
// three.js is built into the page itself (no download when the 3D view is first opened, and it works offline)
const w3d={ready:false,loading:false,T:null,active:false,sig:'',bc:null,labels:[],objs:[],local:[],gnd:[],trash:[],lj:null,gj:null};
const TRK=0.08, BZ3=1.2, DECK=0.03, UGY=-0.075, TUN_W=0.036, TUN_H=0.046;   // deck ~12 m up, half-width ~4.5 m; tunnels ~11 m down
const W3D_CAR=0.12, W3D_GAP=0.006, W3D_CARS=5, W3D_DOORS=[-0.39,-0.13,0.13,0.39], W3D_TO=0.0125;      // W3D_TO: each line is double track, one track this far either side of its centre
/* The veil: while the 3D city is being built (on opening it, and when the view moves to someone else far away) a soft
   card covers it, so nothing is seen half made and no frame seems to hang. It is painted before the heavy work starts
   (w3d.hold frames are skipped) and fades once everything near the viewer is in place. */
function w3dVeil(on){ const box=$('#cv3d'); let v=box.querySelector('.w3d-veil'); if(!v){ v=document.createElement('div'); v.className='w3d-veil'; v.innerHTML='<div class="w3d-spin"></div><span></span>'; box.appendChild(v); }
  v.querySelector('span').textContent=t('w3dLoading'); if(on){ v.classList.add('on'); w3d.veil=true; w3d.hold=2; } else { v.classList.remove('on'); w3d.veil=false; w3d.upAt=performance.now(); } }
/* Phones get a lighter 3D city: fewer pixels, a smaller shadow map, the city drawn in detail over a shorter distance
   (the haze closes in to match), at 30 frames a second. Computers and tablets get the full picture at 60. The choice is
   made once, when the page opens, and then kept: the picture never changes by itself while it is being watched. */
const W3D_LITE=(()=>{ try{ const s=window.screen||{}, sh=Math.min(s.width||1e4,s.height||1e4); return window.matchMedia('(pointer: coarse)').matches&&sh<600; }catch(e){ return false; } })();      /* a touch screen whose short side is under 600 px: a phone (a tablet is wider) */
// picture presets (Settings → Quality). 'auto' is the middle one (标准) on phones, the top one (精致) on computers and tablets
// (forms: buildings that are not boxes, see 22-forms3d; det: how far from the viewer the streets are furnished, see 22-streets3d; 0: neither)
const W3D_PRESET={low:{grain:-1,forms:0,det:0,pr:1,shadow:1024,R:15,RN:6,trees:16,roads:16,feats:17,far:30,fog:15,boats:11,samples:0},
  mid:{grain:0.6,forms:1,det:7,pr:1.25,shadow:1024,R:18,RN:7,trees:19,roads:19,feats:20,far:38,fog:17,boats:13,samples:0},
  high:{grain:1,forms:1,det:8.5,pr:1.5,shadow:2048,R:26,RN:11,trees:27,roads:27,feats:28,far:56,fog:24,boats:18,samples:2}};
const W3D_Q={}, W3D_GRAIN={value:1}, W3D_FAR={value:56};      // W3D_GRAIN: what the ground is made of (w3dGrain): 1 everywhere, 0.6 on the open ground close by only (it is paid for by the pixel, which is what a phone has least to spare of), -1 not at all
function w3dQApply(){ Object.assign(W3D_Q,W3D_PRESET[qLimit(SET.quality==='auto'?(W3D_LITE?'mid':'high'):SET.quality)]); W3D_Q.px=qCap?0.5:1;      /* (the graphics have failed here lately: the two biggest pictures, the ground far off and the station names, are painted at half their size, a quarter of the memory) */ W3D_GRAIN.value=W3D_Q.grain; W3D_FAR.value=W3D_Q.far; W3D_Q.fps=SET.fps==='auto'?(W3D_LITE?30:60):+SET.fps; }
w3dQApply();
// a setting changed: the picture follows at once; a change of draw distance rebuilds the surroundings behind the veil
function w3dSettings(){ const o={R:W3D_Q.R,far:W3D_Q.far,px:W3D_Q.px,shadow:W3D_Q.shadow}; w3dQApply(); if(!w3d.ready) return; const R=w3d.R;
  w3d.prMax=Math.min(dpr,W3D_Q.pr); w3d.pr=w3d.prMax; R.setPixelRatio(w3d.pr); w3d.fps=W3D_Q.fps; w3d.beat=0;
  w3d.sun.castShadow=SET.shadows!=='off'; if(o.shadow!==W3D_Q.shadow){ w3d.sun.shadow.mapSize.set(W3D_Q.shadow,W3D_Q.shadow); if(w3d.sun.shadow.map){ w3d.sun.shadow.map.dispose(); w3d.sun.shadow.map=null; } }
  if(w3d.S.fog) w3d.S.fog.far=W3D_Q.fog;
  if(o.R!==W3D_Q.R||o.far!==W3D_Q.far||o.px!==W3D_Q.px){ if(w3d.active) w3dVeil(true); w3d.forceCut=true; } }
// what is built round the viewer stays where it was put: its matrices are worked out once, not every frame
function w3dFreeze(g){ g.traverse(o=>{ if(o!==g){ o.updateMatrix(); o.matrixAutoUpdate=false; } }); g.updateMatrixWorld(true); g.matrixWorldAutoUpdate=false; }
const W3D_LEASH=1.4;      // how far WASD may take the drone from where it would be (cells, about 200 m)
function w3dUvReset(){ const k=w3d.uv&&w3d.uv.keys||new Set(); w3d.uv={yaw:0,pitch:0,zoom:1,off:[0,0],keys:k,t:0}; }
// a canvas the browser has given a 3D picture on, or nothing where it will not just now. Asked before the renderer is, which tries three ways and complains of each
function w3dCanvas(){ const cv=document.createElement('canvas'); try{ const g=cv.getContext('webgl2',{alpha:true,depth:true,stencil:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:false}); return g&&!g.isContextLost()?cv:null; }catch(e){ return null; } }
async function w3dStart(){
  w3d.active=true; const box=$('#cv3d'); box.hidden=false; w3d.cutYear=Math.floor(months/12); w3d.pjSig=null;      /* (as at a cut, which is what comes next: the network would otherwise be built twice, for the year it was last seen in and for this one) */
  clearTimeout(w3d.idleT); clearTimeout(w3d.backT); liveMark('3d'); persistSoon();
  if(w3d.ready){ w3dVeil(true); w3d.forceCut=true; return; } if(w3d.loading) return; w3d.loading=true;
  box.innerHTML=''; w3dVeil(true);
  try{ w3d.T=await import('three'); }catch(e){ w3d.loading=false; w3dTo2D('w3dFail'); return; }
  w3d.loading=false; if(!w3d.active){ box.hidden=true; return; }
  const T=w3d.T, cv=w3dCanvas(); if(!cv){ w3dTo2D('w3dOff'); return; }
  w3dPrecise(T); w3dTone(T); let R; try{ R=new T.WebGLRenderer({canvas:cv,antialias:true,stencil:true,powerPreference:'high-performance'}); }catch(e){ console.warn(e); w3dTo2D('w3dFail'); return; }
  R.domElement.addEventListener('webglcontextlost',e=>{ e.preventDefault(); if(w3d.R===R) w3dCrash(); });      /* the graphics card dropped the view: it is built again (33-recover) */
  w3d.prMax=Math.min(dpr,W3D_Q.pr); w3d.pr=w3d.prMax; w3d.fps=W3D_Q.fps; R.setPixelRatio(w3d.pr); R.outputColorSpace=T.SRGBColorSpace;
  R.toneMapping=T.CustomToneMapping; R.toneMappingExposure=W3D_EXP; R.shadowMap.enabled=true; R.shadowMap.type=T.PCFSoftShadowMap;
  w3dShadows(R); box.insertBefore(R.domElement,box.firstChild);
  const S=new T.Scene(), cam3=new T.PerspectiveCamera(60,1,0.02,70);
  const hemi=new T.HemisphereLight(0xd6e6ff,0x8e8d88,0.9), sun=new T.DirectionalLight(0xfff0dc,2.6); sun.castShadow=SET.shadows!=='off'; sun.shadow.mapSize.set(W3D_Q.shadow,W3D_Q.shadow);
  Object.assign(sun.shadow.camera,{left:-W3D_SH,right:W3D_SH,top:W3D_SH,bottom:-W3D_SH,near:0.5,far:50}); sun.shadow.bias=-0.00025; sun.shadow.normalBias=0.0035; sun.shadow.radius=1.6; S.add(hemi,sun,sun.target); for(const l of [hemi,sun]){ l.layers.enable(1); l.layers.enable(2); l.layers.enable(3); }      /* the lights are the same in every pass: were one of them drawn without, every lit material would be set up afresh the next time round */
  Object.assign(w3d,{R,S,cam3,sun,hemi,ready:true,camPos:null,camTgt:null}); 
  R.domElement.style.touchAction='none'; const tp=new Map(); let pinch=null;
  R.domElement.addEventListener('pointerdown',e=>{ w3d.down=[e.clientX,e.clientY]; w3d.drag=[e.clientX,e.clientY]; if(e.pointerType==='touch'){ tp.set(e.pointerId,[e.clientX,e.clientY]); if(tp.size===2){ const [a,b]=[...tp.values()]; pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),m:[(a[0]+b[0])/2,(a[1]+b[1])/2]}; w3d.drag=null; } } });
  R.domElement.addEventListener('pointermove',e=>{ if(e.pointerType!=='touch'||!tp.has(e.pointerId)) return; tp.set(e.pointerId,[e.clientX,e.clientY]); if(tp.size!==2||!pinch||watch.win) return; const [a,b]=[...tp.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]), m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    if(!w3d.uv) w3dUvReset(); const U=w3d.uv; U.zoom=clamp(U.zoom*pinch.d/Math.max(20,d),0.45,2.4); const fx=w3d.camTgt[0]-w3d.camPos[0], fz=w3d.camTgt[2]-w3d.camPos[2], fl=Math.hypot(fx,fz)||1, sc=0.004*U.zoom, mx=m[0]-pinch.m[0], my=m[1]-pinch.m[1];
    U.off[0]+=(-fz/fl*mx-fx/fl*my)*sc*-1; U.off[1]+=(fx/fl*mx-fz/fl*my)*sc*-1; const ol=Math.hypot(U.off[0],U.off[1]); if(ol>W3D_LEASH){ U.off[0]*=W3D_LEASH/ol; U.off[1]*=W3D_LEASH/ol; } U.t=performance.now(); pinch={d,m}; });
  const tEnd=e=>{ tp.delete(e.pointerId); if(tp.size<2) pinch=null; }; R.domElement.addEventListener('pointerup',tEnd); R.domElement.addEventListener('pointercancel',tEnd);
  R.domElement.addEventListener('pointermove',e=>{ if(!w3d.drag||!(e.buttons&1)||watch.win||pinch) return; const dx=e.clientX-w3d.drag[0], dy=e.clientY-w3d.drag[1]; w3d.drag=[e.clientX,e.clientY]; if(!w3d.uv) w3dUvReset(); w3d.uv.yaw+=dx*0.006; w3d.uv.pitch=clamp(w3d.uv.pitch+dy*0.004,-1.2,1.2); w3d.uv.t=performance.now(); });
  if(!w3dStart.up) addEventListener('pointerup',w3dStart.up=()=>{ w3d.drag=null; });
  R.domElement.addEventListener('wheel',e=>{ if(watch.win) return; e.preventDefault(); if(!w3d.uv) w3dUvReset(); w3d.uv.zoom=clamp(w3d.uv.zoom*Math.exp(e.deltaY*0.0012),0.45,2.4); w3d.uv.t=performance.now(); },{passive:false});
  R.domElement.addEventListener('pointerup',e=>{ if(!w3d.down||Math.hypot(e.clientX-w3d.down[0],e.clientY-w3d.down[1])>6) return; w3dTap(e.clientX,e.clientY); });
  w3d.hold=2; w3d.forceCut=true; }
function w3dStop(){ if(w3d.active){ liveMark(null); clearTimeout(w3d.idleT); w3d.idleT=setTimeout(()=>{ if(!w3d.active) w3dRelease(); },W3D_LITE?20000:120000); } w3d.active=false; bldFreeze=false; const box=$('#cv3d'); box.hidden=true; box.classList.remove('seat'); $('#mm3').hidden=true; $('#cabFr').hidden=true; $('#seatFr').hidden=true; }
const W3D_SH=4.5;                    // the sun's shadows reach this many cells either side of the viewer
// a short blink over a cut from one place to another
function w3dBlink(){ if(motionLow()) return; const box=$('#cv3d'); let b=box.querySelector('.w3d-cut'); if(!b){ b=document.createElement('div'); b.className='w3d-cut'; box.appendChild(b); } b.getAnimations&&b.getAnimations().forEach(a=>a.cancel()); if(b.animate) b.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-out'}); }
const w3dDark=()=>false;              // the 3D city is always seen by day, whatever the page theme
// ---- small geometry helpers: boxes with vertex colours merged into one geometry
// many small coloured pieces as one geometry: written straight into typed arrays (no copies of each piece), and as a
// generator it can pause between pieces, so a big merge is spread over frames
function* w3dMergeG(parts,eps){ w3dApart(parts,eps||2.5e-4); const T=w3d.T, sl=w3dSlicer(), c=new T.Color(), nm=new T.Matrix3(); let n=0;
  for(const p of parts){ const g=p.g; n+=g.index?g.index.count:g.attributes.position.count; }
  const pos=new Float32Array(n*3), nor=new Float32Array(n*3), col=new Float32Array(n*3); let o=0;
  for(const p of parts){ const g=p.g, P=g.attributes.position.array, N=g.attributes.normal.array, I=g.index?g.index.array:null, cnt=I?g.index.count:g.attributes.position.count, e=p.m?p.m.elements:null; c.set(p.c);
    if(e) nm.getNormalMatrix(p.m); const ne=nm.elements;
    for(let k=0;k<cnt;k++){ const v=(I?I[k]:k)*3, x=P[v], y=P[v+1], z=P[v+2], nx=N[v], ny=N[v+1], nz=N[v+2];
      if(e){ pos[o]=e[0]*x+e[4]*y+e[8]*z+e[12]; pos[o+1]=e[1]*x+e[5]*y+e[9]*z+e[13]; pos[o+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
        const tx=ne[0]*nx+ne[3]*ny+ne[6]*nz, ty=ne[1]*nx+ne[4]*ny+ne[7]*nz, tz=ne[2]*nx+ne[5]*ny+ne[8]*nz, l=Math.hypot(tx,ty,tz)||1; nor[o]=tx/l; nor[o+1]=ty/l; nor[o+2]=tz/l; }
      else { pos[o]=x; pos[o+1]=y; pos[o+2]=z; nor[o]=nx; nor[o+1]=ny; nor[o+2]=nz; }
      col[o]=c.r; col[o+1]=c.g; col[o+2]=c.b; o+=3; }
    if(sl()){ yield; sl.r(); } }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.BufferAttribute(pos,3)); g.setAttribute('normal',new T.BufferAttribute(nor,3)); g.setAttribute('color',new T.BufferAttribute(col,3)); return g; }
function w3dMerge(parts,eps){ const it=w3dMergeG(parts,eps); let r; while(!(r=it.next()).done); return r.value; }
// (every box is the one unit box, stretched by its matrix, so a matrix put on it must be multiplied by the one it has, never replace it: thousands go into a station or a landmark, and making a geometry for each was most of the time it took to open the view)
const w3dBox=(w,h,d,x,y,z,c)=>{ const T=w3d.T; if(!(w>0&&h>0&&d>0)) return {g:new T.BoxGeometry(w,h,d),m:new T.Matrix4().makeTranslation(x,y,z),c};      /* (a flat or inside-out one cannot be had by stretching) */ const m=new T.Matrix4().makeTranslation(x,y,z), e=m.elements; e[0]=w; e[5]=h; e[10]=d; return {g:w3d.box1||(w3d.box1=new T.BoxGeometry(1,1,1)),m,c}; };
// the same, but only its two faces along z: something thin on both sides of a car
const w3dPlate=(w,h,d,x,y,z,c)=>{ const T=w3d.T, m=new T.Matrix4().makeTranslation(x,y,z), e=m.elements; e[0]=w; e[5]=h; e[10]=d; let g=w3d.plate; if(!g){ g=w3d.plate=new T.BufferGeometry(); const P=[], N=[]; for(const s of [1,-1]) for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){ P.push(a*s/2,b/2,s/2); N.push(0,0,s); } g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.setAttribute('normal',new T.Float32BufferAttribute(N,3)); } return {g,m,c}; };
// a ribbon (or a low wall) following a polyline: half-width hw, top at y, thickness th
function w3dRibbon(pts,hw,y0,th,laid){ const T=w3d.T, n=pts.length, pos=[], idx=[];
  for(let i=0;i<n;i++){ const a=pts[Math.max(0,i-1)], b=pts[Math.min(n-1,i+1)]; let dx=b[0]-a[0], dy=b[1]-a[1]; const l=Math.hypot(dx,dy)||1; dx/=l; dy/=l; const nx=-dy*hw, ny=dx*hw, x=pts[i][0], z=pts[i][1], y=y0+(pts[i][2]!=null?pts[i][2]-TRK:0);   /* a third coordinate is the track's own height there */
    pos.push(x+nx,y,z+ny, x-nx,y,z-ny, x+nx,y-th,z+ny, x-nx,y-th,z-ny); }
  for(let i=0;i<n-1;i++){ const o=i*4, q=o+4; idx.push(o,q,o+1, o+1,q,q+1, o,o+2,q, q,o+2,q+2, o+1,q+1,o+3, o+3,q+1,q+3, o+2,o+3,q+2, q+2,o+3,q+3); }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals();
  if(laid) g.setIndex(idx.filter((v,k)=>k%24<18));      // (something laid on something else, such as a rail: its underside is never seen, so it is left out once the shading is worked out)
  return g; }
const w3dShared=tx=>!!tx&&['facadeTex','balconyTex','brickTex','ribbonTex','glassTex','dglassTex','shopTex','shedTex','houseTex','stoneTex','tileTex','concreteTex','curtainTex','louverTex','stockTex','panelTex'].some(k=>w3d[k]===tx);
// a picture painted once: what it was painted on is let go as soon as the graphics card has it (the ground alone is some sixty canvases, 45 MB that a phone would have to hold twice)
function w3dOnce(tx){ tx.onUpdate=()=>{ const c=tx.image; tx.onUpdate=null; c.width=c.height=0; }; return tx; }
function w3dClear(list){ for(const m of list){ if(m.parent) m.parent.remove(m); m.traverse&&m.traverse(o=>{ if(o.geometry) o.geometry.dispose(); if(o.material){ (Array.isArray(o.material)?o.material:[o.material]).forEach(mm=>{ if(mm.userData.keep) return; if(mm.map&&!w3dShared(mm.map)) mm.map.dispose(); if(mm.roughnessMap) mm.roughnessMap.dispose(); mm.dispose(); }); } }); } list.length=0; }
// ---- background work: heavy rebuilds run as generators a few milliseconds per frame, so the view never stalls
// inside a long loop of a generator: true once ~3 ms have gone since the last pause (then yield, then r())
function w3dSlicer(){ let t=performance.now(); const f=()=>performance.now()-t>3; f.r=()=>{ t=performance.now(); }; return f; }
function w3dRun(job,budget){ const t0=performance.now(), pf=window.__mcProf; try{ while(job.it){ const a=performance.now(), r=job.it.next(); job.k=(job.k||0)+1; if(pf){ const d=performance.now()-a; if(d>5) pf.push(['w3d',job.tag||'local',job.k+'@'+(window.__w3dAt||''),Math.round(d)]); } if(r.done){ job.it=null; if(r.value) r.value(); return true; } if(performance.now()-t0>budget) return false; } return true; } finally { w3d.runMs=(w3d.runMs||0)+performance.now()-t0; } }
function w3dAdd(m,list){ w3d.S.add(m); (list||w3d.objs).push(m); return m; }
const W3D_NET=10;      // the network covers the whole map: its big meshes are cut into pieces of this many cells
function w3dAddCut(m,deep){ m.updateMatrix(); for(const c of w3dChunk(m,deep?W3D_NET/3:W3D_NET)){ w3dAdd(c); c.updateMatrix(); c.matrixAutoUpdate=false; c.updateMatrixWorld(true); c.matrixWorldAutoUpdate=false;      /* it never moves */ if(deep){ c.layers.enable(3); if(!c.geometry.boundingSphere) c.geometry.computeBoundingSphere(); const b=c.geometry.boundingSphere; c.userData={open:w3dOpenAt(b.center.x,b.center.z,b.radius+1)}; w3d.deep.push(c); } } }      /* deep: underground, see w3dDeep */
// several indexed pieces of the same make (ribbons, tubes) as one; with a colour for each piece if given
function w3dJoin(gs,cols){ const T=w3d.T, c=new T.Color(); let nv=0, ni=0; for(const g of gs){ nv+=g.attributes.position.count; ni+=g.index.count; }
  const names=Object.keys(gs[0].attributes), size=k=>gs[0].attributes[k].itemSize, A=names.map(k=>new Float32Array(nv*size(k))), C=cols?new Float32Array(nv*3):null, I=new Uint32Array(ni); let v=0, i=0;
  gs.forEach((g,k)=>{ const n=g.attributes.position.count, ix=g.index.array; names.forEach((m,q)=>A[q].set(g.attributes[m].array,v*size(m))); if(C){ c.set(cols[k]); for(let q=0;q<n;q++){ C[(v+q)*3]=c.r; C[(v+q)*3+1]=c.g; C[(v+q)*3+2]=c.b; } } for(let q=0;q<ix.length;q++) I[i+q]=ix[q]+v; v+=n; i+=ix.length; });
  const g=new T.BufferGeometry(); names.forEach((m,q)=>g.setAttribute(m,new T.BufferAttribute(A[q],size(m)))); if(C) g.setAttribute('color',new T.BufferAttribute(C,3)); g.setIndex(new T.BufferAttribute(I,1)); return g; }
/* What is out of view should cost nothing. The renderer skips a mesh only as a whole, so one mesh holding every tree or every
   block for a few kilometres around is drawn in full (and drawn again into the shadow map) when a single one of them is on
   screen, and from the train or the drone most of them are not. Large static meshes are therefore cut into pieces by area:
   instanced ones by where each instance stands, merged ones by where each triangle lies (the pieces share the vertex
   buffers). Later writes to an instance (buildings growing in) are passed on to the piece that holds it. */
function w3dChunkProps(c,o){ c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); c.renderOrder=o.renderOrder; c.castShadow=o.castShadow; c.receiveShadow=o.receiveShadow;
  c.layers.mask=o.layers.mask; c.visible=o.visible; c.userData=o.userData; c.onBeforeRender=o.onBeforeRender; c.customDepthMaterial=o.customDepthMaterial; c.customDistanceMaterial=o.customDistanceMaterial; return c; }
function w3dChunk(o,cell){ cell=cell||o.userData.cell; const T=w3d.T, side=(span,tot)=>cell||Math.max(4,span/(tot>90000?5.999:2.999)); if(w3d.noChunk) return [o];      // (a debugging switch to compare against)
  if(!o.frustumCulled||o.children.length||o.userData.noChunk||!o.geometry) return [o];
  if(o.isInstancedMesh){ const n=o.count; if(n<(cell?24:300)) return [o];
    const A=o.instanceMatrix.array, CA=o.instanceColor&&o.instanceColor.array; let x0=1e9, x1=-1e9, z0=1e9, z1=-1e9;
    for(let i=0;i<n;i++){ const x=A[i*16+12], z=A[i*16+14]; if(x<x0) x0=x; if(x>x1) x1=x; if(z<z0) z0=z; if(z>z1) z1=z; }
    const sz=side(Math.max(x1-x0,z1-z0),n*(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)), nx=Math.floor((x1-x0)/sz)+1, nz=Math.floor((z1-z0)/sz)+1; if(nx*nz<2) return [o];
    const B=new Map(); for(let i=0;i<n;i++){ const k=Math.floor((A[i*16+12]-x0)/sz)+Math.floor((A[i*16+14]-z0)/sz)*nx; let b=B.get(k); if(!b) B.set(k,b=[]); b.push(i); }
    if(B.size<2) return [o];
    const g0=o.geometry, out=[], where=new Array(n), bs=g0.boundingSphere||(g0.computeBoundingSphere(),g0.boundingSphere), bc=bs.center, br=bs.radius;
    for(const idx of B.values()){ const k=idx.length, g=new T.BufferGeometry(); if(g0.index) g.setIndex(g0.index);
      for(const nm in g0.attributes){ const at=g0.attributes[nm]; if(at.isInstancedBufferAttribute){ const w=at.itemSize, a=new at.array.constructor(k*w); idx.forEach((i,j)=>{ for(let c=0;c<w;c++) a[j*w+c]=at.array[i*w+c]; }); g.setAttribute(nm,new T.InstancedBufferAttribute(a,w)); } else g.setAttribute(nm,at); }
      for(const gr of g0.groups) g.addGroup(gr.start,gr.count,gr.materialIndex);
      const c=w3dChunkProps(new T.InstancedMesh(g,o.material,k),o);
      // (the instances are handed on number by number, and the ball round them worked out on the way: through matrix objects this was the longest single step of a rebuild)
      const D=c.instanceMatrix.array, CD=CA?new Float32Array(k*3):null; let ax=1e9, bx=-1e9, ay=1e9, by=-1e9, az=1e9, bz=-1e9; for(let j=0;j<k;j++){ const i=idx[j], s=i*16, d=j*16; for(let q=0;q<16;q++) D[d+q]=A[s+q]; if(CA){ CD[j*3]=CA[i*3]; CD[j*3+1]=CA[i*3+1]; CD[j*3+2]=CA[i*3+2]; } where[i]=[c,j];
        const x=A[s]*bc.x+A[s+4]*bc.y+A[s+8]*bc.z+A[s+12], y=A[s+1]*bc.x+A[s+5]*bc.y+A[s+9]*bc.z+A[s+13], z=A[s+2]*bc.x+A[s+6]*bc.y+A[s+10]*bc.z+A[s+14], r=br*Math.sqrt(Math.max(A[s]*A[s]+A[s+1]*A[s+1]+A[s+2]*A[s+2],A[s+4]*A[s+4]+A[s+5]*A[s+5]+A[s+6]*A[s+6],A[s+8]*A[s+8]+A[s+9]*A[s+9]+A[s+10]*A[s+10]));
        if(x-r<ax) ax=x-r; if(x+r>bx) bx=x+r; if(y-r<ay) ay=y-r; if(y+r>by) by=y+r; if(z-r<az) az=z-r; if(z+r>bz) bz=z+r; } if(CD) c.instanceColor=new T.InstancedBufferAttribute(CD,3);
      c.boundingSphere=new T.Sphere(new T.Vector3((ax+bx)/2,(ay+by)/2,(az+bz)/2),Math.hypot(bx-ax,by-ay,bz-az)/2); out.push(c); }
    o.setMatrixAt=(i,m)=>{ const r=where[i]; r[0].setMatrixAt(r[1],m); r[0].instanceMatrix.needsUpdate=true; };
    return out; }
  if(!o.isMesh||Array.isArray(o.material)) return [o];
  const g0=o.geometry, ix=g0.index, P=g0.attributes.position; if(!P||g0.groups.length>1||g0.morphAttributes.position||(ix?ix.count:P.count)<(cell?3000:30000)) return [o];
  const A=P.array, zo=o.rotation.x!==0?1:2, I=ix?ix.array:null;      // (a ground tile is modelled upright and laid down: its y runs along the map)
  const nt=Math.floor((ix?ix.count:P.count)/3), IA=ix?I.constructor:(P.count>65535?Uint32Array:Uint16Array); let x0=1e9, x1=-1e9, z0=1e9, z1=-1e9;
  for(let q=0;q<P.count*3;q+=3){ const x=A[q], z=A[q+zo]; if(x<x0) x0=x; if(x>x1) x1=x; if(z<z0) z0=z; if(z>z1) z1=z; }
  const lay=g0.userData.layers, sz=side(Math.max(x1-x0,z1-z0),g0.userData.coarse?0:nt*3), nx=Math.floor((x1-x0)/sz)+1, nz=Math.floor((z1-z0)/sz)+1; if(nx*nz<2) return [o];
  // which piece each triangle goes to, how many each gets, then the triangles themselves in their old order
  const N=nx*nz, of=new Uint16Array(nt), cnt=new Uint32Array(N*3), piece=[]; for(let t=0;t<nt;t++){ const q=t*3, a=(I?I[q]:q)*3, b=(I?I[q+1]:q+1)*3, c=(I?I[q+2]:q+2)*3;
    const k=Math.floor(((A[a]+A[b]+A[c])/3-x0)/sz)+Math.floor(((A[a+zo]+A[b+zo]+A[c+zo])/3-z0)/sz)*nx+(lay?(t<lay[0]?0:t<lay[1]?N:2*N):0); of[t]=k; cnt[k]++; }
  let used=0; for(let k=0;k<N*3;k++) if(cnt[k]){ used++; piece[k]={a:new IA(cnt[k]*3),n:0,lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9]}; } if(used<2) return [o];
  for(let t=0;t<nt;t++){ const p=piece[of[t]]; for(let q=t*3;q<t*3+3;q++){ const v=I?I[q]:q; p.a[p.n++]=v; for(let d=0;d<3;d++){ const w=A[v*3+d]; if(w<p.lo[d]) p.lo[d]=w; if(w>p.hi[d]) p.hi[d]=w; } } }
  const out=[]; piece.forEach((p,k)=>{ const g=new T.BufferGeometry(); for(const nm in g0.attributes) g.setAttribute(nm,g0.attributes[nm]); g.setIndex(new T.BufferAttribute(p.a,1));
    const bb=g.boundingBox=new T.Box3(new T.Vector3(...p.lo),new T.Vector3(...p.hi)); g.boundingSphere=bb.getBoundingSphere(new T.Sphere());
    const c=w3dChunkProps(new T.Mesh(g,o.material),o); if(lay) c.renderOrder+=Math.floor(k/N)*0.01;      // painted in layers (pavement, roadway, markings): a whole layer over every piece before the next, or one piece's pavement would lie across its neighbour's roadway
    out.push(c); });
  return out; }
// ---- textures drawn once: each is one window bay of one floor, repeated over a facade
function w3dTextures(){ const T=w3d.T; if(w3d.facadeTex) return;
  const tile=(draw,w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'),w,h); const tx=new T.CanvasTexture(c); tx.wrapS=tx.wrapT=T.RepeatWrapping; tx.colorSpace=T.SRGBColorSpace; tx.anisotropy=8; return tx; };
  // glass: the sky reflected at the top, the room dimly behind
  const pane=(g,x,y,w,h,top,bot)=>{ const gr=g.createLinearGradient(0,y,0,y+h); gr.addColorStop(0,top||'#9fb4c6'); gr.addColorStop(0.5,'#6d8193'); gr.addColorStop(1,bot||'#4a5866'); g.fillStyle=gr; g.fillRect(x,y,w,h);
    g.fillStyle='rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x,y); g.lineTo(x+w*0.45,y); g.lineTo(x+w*0.15,y+h); g.lineTo(x,y+h); g.fill(); };
  // plastered walls with framed windows and a sill
  w3d.facadeTex=tile((g,w,h)=>{ g.fillStyle='#f4f2ee'; g.fillRect(0,0,w,h); g.fillStyle='rgba(0,0,0,.035)'; for(let i=0;i<60;i++) g.fillRect((i*37)%w,(i*53)%h,2,2);
    g.fillStyle='#d6d2ca'; g.fillRect(20,20,88,72); pane(g,25,25,78,62); g.fillStyle='#d6d2ca'; g.fillRect(62,25,4,62); g.fillStyle='#c9c4ba'; g.fillRect(16,92,96,6); g.fillStyle='rgba(0,0,0,.08)'; g.fillRect(16,98,96,3); g.fillStyle='rgba(0,0,0,.05)'; g.fillRect(0,124,w,4); },128,128);
  // apartment block with balconies: sliding doors, a slab and a frosted railing in front
  w3d.balconyTex=tile((g,w,h)=>{ g.fillStyle='#efece6'; g.fillRect(0,0,w,h); pane(g,14,12,100,90,'#a9bccb','#55636f'); g.fillStyle='#cfcac2'; g.fillRect(62,12,4,90); g.fillRect(14,12,100,3);
    g.fillStyle='rgba(225,233,238,.86)'; g.fillRect(4,66,120,34); g.fillStyle='rgba(255,255,255,.5)'; g.fillRect(4,66,120,3); g.fillStyle='#b9bec2'; for(let x=8;x<124;x+=29) g.fillRect(x,66,2,34);
    g.fillStyle='#e2ded6'; g.fillRect(0,100,w,10); g.fillStyle='rgba(0,0,0,.16)'; g.fillRect(0,110,w,5); g.fillStyle='#e7e2d9'; g.fillRect(0,0,6,h); g.fillRect(122,0,6,h); },128,128);
  // brick with white window surrounds and a stone lintel
  w3d.brickTex=tile((g,w,h)=>{ g.fillStyle='#8f4c39'; g.fillRect(0,0,w,h); for(let y=0;y<h;y+=8){ for(let x=-(y/8%2)*8;x<w;x+=16){ const v=(x*7+y*13)%5; g.fillStyle=['#a35a43','#9a5440','#ad6249','#93503d','#a8604a'][v]; g.fillRect(x+1,y+1,14,6); } }
    g.fillStyle='#ece6dc'; g.fillRect(28,18,72,80); pane(g,33,23,62,70); g.fillStyle='#ece6dc'; g.fillRect(62,23,4,70); g.fillRect(33,56,62,3); g.fillStyle='#d9d1c4'; g.fillRect(24,12,80,7); g.fillRect(24,98,80,6); },128,128);
  // offices: continuous bands of glass between concrete spandrels
  w3d.ribbonTex=tile((g,w,h)=>{ g.fillStyle='#e4e6e8'; g.fillRect(0,0,w,h); pane(g,0,14,w,74,'#b3c6d6','#5a6b7a'); g.fillStyle='#8d979f'; for(let x=0;x<w;x+=32) g.fillRect(x,14,3,74);
    g.fillStyle='rgba(0,0,0,.10)'; g.fillRect(0,88,w,4); g.fillStyle='rgba(255,255,255,.4)'; g.fillRect(0,92,w,2); },128,128);
  // curtain wall: tall glass with thin mullions
  w3d.glassTex=tile((g,w,h)=>{ const gr=g.createLinearGradient(0,0,w,h); gr.addColorStop(0,'#b7cfe3'); gr.addColorStop(0.5,'#7c9cba'); gr.addColorStop(1,'#a9c3d9'); g.fillStyle=gr; g.fillRect(0,0,w,h);
    g.fillStyle='rgba(255,255,255,.22)'; g.fillRect(0,0,w,10); g.fillStyle='#5c6d7e'; g.fillRect(0,h-6,w,6); g.fillRect(0,0,3,h); g.fillStyle='rgba(30,45,60,.25)'; g.fillRect(6,h-26,w-12,20); },64,128);
  // dark glass with pale vertical fins
  w3d.dglassTex=tile((g,w,h)=>{ const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'#5d7f8a'); gr.addColorStop(1,'#2f4750'); g.fillStyle=gr; g.fillRect(0,0,w,h); g.fillStyle='rgba(255,255,255,.12)'; g.fillRect(0,0,w,h*0.3);
    g.fillStyle='#d9dfe2'; g.fillRect(0,0,6,h); g.fillStyle='#9aa7ad'; g.fillRect(6,0,2,h); g.fillStyle='#24363e'; g.fillRect(0,h-8,w,8); },64,128);
  // shop fronts: two shops a bay, each with a sign band, an awning and a lit window
  w3d.shopTex=tile((g,w,h)=>{ g.fillStyle='#e9e5de'; g.fillRect(0,0,w,h); const signs=[['#c8423a','#f2c14e'],['#2f6fae','#ffffff']];
    for(let s=0;s<2;s++){ const x=s*128; g.fillStyle=signs[s][0]; g.fillRect(x+6,6,116,22); g.fillStyle=signs[s][1]; for(let i=0;i<5;i++) g.fillRect(x+20+i*18,13,11,8);
      for(let i=0;i<8;i++){ g.fillStyle=i%2?'#f4f1ea':signs[s][0]; g.beginPath(); g.moveTo(x+6+i*14.5,30); g.lineTo(x+6+(i+1)*14.5,30); g.lineTo(x+4+(i+1)*14.5,42); g.lineTo(x+4+i*14.5,42); g.fill(); }
      const gr=g.createLinearGradient(0,44,0,124); gr.addColorStop(0,'#fff1d2'); gr.addColorStop(1,'#d9b98c'); g.fillStyle=gr; g.fillRect(x+10,44,108,80); g.fillStyle='rgba(255,255,255,.25)'; g.fillRect(x+10,44,40,80);
      g.fillStyle='#5b5f66'; g.fillRect(x+10,44,108,3); g.fillRect(x+62,44,3,80); g.fillStyle='rgba(60,50,40,.35)'; for(let i=0;i<4;i++) g.fillRect(x+16+i*24,96,16,24); } },256,128);
  // a house wall: render, one window with shutters and a sill to each bay
  w3d.houseTex=tile((g,w,h)=>{ g.fillStyle='#f3f0ea'; g.fillRect(0,0,w,h); g.fillStyle='rgba(0,0,0,.03)'; for(let i=0;i<70;i++) g.fillRect((i*41)%w,(i*29)%h,3,2);
    g.fillStyle='#8b6f5a'; g.fillRect(30,30,14,56); g.fillRect(84,30,14,56); g.fillStyle='#e9e4da'; g.fillRect(44,26,40,64); pane(g,48,30,32,56,'#a9bccb','#566573'); g.fillStyle='#e9e4da'; g.fillRect(62,30,4,56); g.fillRect(48,56,32,3);
    g.fillStyle='#cfc9bd'; g.fillRect(40,90,48,5); g.fillStyle='rgba(0,0,0,.10)'; g.fillRect(40,95,48,3); g.fillStyle='rgba(0,0,0,.06)'; g.fillRect(0,122,w,6); },128,128);
  // sandstone: coursed ashlar, tall windows with arched heads, a moulded string course
  w3d.stoneTex=tile((g,w,h)=>{ g.fillStyle='#e6e3dc'; g.fillRect(0,0,w,h); for(let y=0;y<h;y+=12){ g.fillStyle='rgba(90,85,75,.16)'; g.fillRect(0,y,w,1); for(let x=(y/12%2)*20;x<w;x+=40) g.fillRect(x,y,1,12); }
    g.fillStyle='#d9d5cc'; g.fillRect(34,16,60,86); g.beginPath(); g.arc(64,30,30,Math.PI,0); g.fill(); pane(g,40,30,48,68); g.beginPath(); g.fillStyle='#8fa6b8'; g.arc(64,30,24,Math.PI,0); g.fill(); g.fillStyle='#d9d5cc'; g.fillRect(62,8,4,90); g.fillRect(40,60,48,3);
    g.fillStyle='#d2cec5'; g.fillRect(0,108,w,8); g.fillStyle='rgba(0,0,0,.12)'; g.fillRect(0,116,w,3); },128,128);
  // a tiled apartment block: small windows, an air-conditioner box under each, a balcony rail across the bay
  w3d.tileTex=tile((g,w,h)=>{ g.fillStyle='#f1efe9'; g.fillRect(0,0,w,h); g.fillStyle='rgba(0,0,0,.05)'; for(let y=0;y<h;y+=6) g.fillRect(0,y,w,1); for(let x=0;x<w;x+=12) g.fillRect(x,0,1,h);
    pane(g,14,18,44,54,'#b3c5d3','#5b6976'); g.fillStyle='#d9d5cc'; g.fillRect(34,18,3,54); pane(g,72,26,40,34,'#b3c5d3','#5b6976'); g.fillStyle='#e8e6e0'; g.fillRect(78,64,26,14); g.fillStyle='#bfc4c8'; for(let x=80;x<102;x+=3) g.fillRect(x,66,1,10);
    g.fillStyle='#c9ccce'; g.fillRect(6,84,116,4); for(let x=8;x<122;x+=8) g.fillRect(x,88,2,18); g.fillRect(6,104,116,3); g.fillStyle='rgba(0,0,0,.12)'; g.fillRect(0,116,w,4); },128,128);
  // exposed concrete: a deep grid, square recessed windows, the tie holes of the formwork
  w3d.concreteTex=tile((g,w,h)=>{ g.fillStyle='#b7b5af'; g.fillRect(0,0,w,h); g.fillStyle='rgba(0,0,0,.06)'; for(let i=0;i<80;i++) g.fillRect((i*29)%w,(i*47)%h,3,1); g.fillStyle='rgba(0,0,0,.25)'; for(const x of [10,54,98]) for(const y of [8,64,120]) g.fillRect(x,y,2,2);
    g.fillStyle='#8f8d88'; g.fillRect(18,18,92,80); pane(g,26,24,76,68,'#9fb2c0','#3f4c57'); g.fillStyle='#7d7b76'; g.fillRect(62,24,4,68); g.fillStyle='rgba(0,0,0,.3)'; g.fillRect(18,18,92,6); g.fillRect(18,18,6,80); },128,128);
  // a curtain wall in green glass, the floors marked by dark spandrel bands
  w3d.curtainTex=tile((g,w,h)=>{ const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'#b5c6d3'); gr.addColorStop(0.6,'#6f8496'); gr.addColorStop(1,'#8fa3b3'); g.fillStyle=gr; g.fillRect(0,0,w,h);
    g.fillStyle='rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0,0); g.lineTo(w*0.6,0); g.lineTo(0,h*0.7); g.fill(); g.fillStyle='#3c4650'; g.fillRect(0,h-26,w,26); g.fillStyle='#d3d8dc'; g.fillRect(0,0,2,h); g.fillRect(0,h-26,w,2); },64,128);
  // terracotta fins in front of glass
  w3d.louverTex=tile((g,w,h)=>{ pane(g,0,0,w,h-10,'#a8bccb','#4b5966'); for(let x=2;x<w;x+=12){ g.fillStyle='#d8dadc'; g.fillRect(x,0,6,h); g.fillStyle='rgba(0,0,0,.25)'; g.fillRect(x+6,0,2,h); g.fillStyle='rgba(255,255,255,.18)'; g.fillRect(x,0,1,h); }
    g.fillStyle='#d9d3cb'; g.fillRect(0,h-10,w,10); },64,128);
  // yellow stock brick with white sash windows and a stone sill
  w3d.stockTex=tile((g,w,h)=>{ g.fillStyle='#c9c4ba'; g.fillRect(0,0,w,h); for(let y=0;y<h;y+=8){ for(let x=-(y/8%2)*8;x<w;x+=16){ const v=(x*5+y*11)%4; g.fillStyle=['#d3cec4','#c8c2b7','#dad5cb','#c3bdb2'][v]; g.fillRect(x+1,y+1,14,6); } }
    g.fillStyle='#f4f1ea'; g.fillRect(38,14,52,84); pane(g,42,18,44,76); g.fillStyle='#f4f1ea'; g.fillRect(42,54,44,4); g.fillRect(62,18,3,76); g.fillRect(42,36,44,2); g.fillRect(42,74,44,2); g.fillStyle='#e2dccd'; g.fillRect(34,98,60,6); g.fillStyle='#a9a49a'; g.fillRect(36,8,56,6); },128,128);
  // a prefab panel block: grey panels with their joints showing, paired windows, a band of colour down each bay
  w3d.panelTex=tile((g,w,h)=>{ g.fillStyle='#d4d2cc'; g.fillRect(0,0,w,h); g.fillStyle='rgba(0,0,0,.16)'; g.fillRect(0,h-3,w,3); g.fillRect(w/2-1,0,2,h); g.fillStyle='#c6c4be'; g.fillRect(2,0,8,h);      /* not blue: the night shader lights whatever is bluish as a window */
    for(const x of [18,74]){ g.fillStyle='#bdbbb4'; g.fillRect(x-3,24,42,58); pane(g,x,28,36,50,'#a9bccb','#55636f'); g.fillStyle='#bdbbb4'; g.fillRect(x+17,28,3,50); } g.fillStyle='rgba(0,0,0,.08)'; g.fillRect(0,86,w,4); },128,128);
  // corrugated shed wall
  w3d.shedTex=tile((g,w,h)=>{ g.fillStyle='#d4d8dc'; g.fillRect(0,0,w,h); for(let x=0;x<w;x+=4){ g.fillStyle=x%8?'rgba(0,0,0,.05)':'rgba(255,255,255,.25)'; g.fillRect(x,0,2,h); } g.fillStyle='#8e9aa6'; g.fillRect(0,h-8,w,8); },64,64);
}
// a standard material whose texture repeats per window bay and per floor, whatever the box's size (aRep = bays across x, floors, bays across z)
// a normal map from a painted texture: dark lines and edges read as grooves, so walls, window frames, bricks and tiles catch the light
function w3dNormalOf(tx,k){ const T=w3d.T, c=tx.image, w=c.width, h=c.height, src=c.getContext('2d').getImageData(0,0,w,h).data, o=document.createElement('canvas'); o.width=w; o.height=h; const g=o.getContext('2d'), id=g.createImageData(w,h), L=(x,y)=>{ const i=(((y+h)%h)*w+((x+w)%w))*4; return (src[i]*0.3+src[i+1]*0.59+src[i+2]*0.11)/255; };
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const dx=(L(x+1,y)-L(x-1,y))*k, dy=(L(x,y+1)-L(x,y-1))*k, l=Math.hypot(dx,dy,1), i=(y*w+x)*4; id.data[i]=(-dx/l*0.5+0.5)*255; id.data[i+1]=(dy/l*0.5+0.5)*255; id.data[i+2]=(1/l*0.5+0.5)*255; id.data[i+3]=255; }
  g.putImageData(id,0,0); const n=new T.CanvasTexture(o); n.wrapS=n.wrapT=T.RepeatWrapping; n.anisotropy=8; return n; }
const W3D_NIGHT={value:0};
/* What the ground is made of, close to. The land is painted in broad colours (see w3dGroundGen); this lays the stuff itself over
   them: mown grass, meadow with stalks and flowers, leaf litter under the trees, sand and soil, three ways of paving, grit in
   the asphalt. Eight small pictures in one stack; which of them lies where follows from the colour underneath and from the lie of
   the land, a ninth, of clouds, which is also what keeps the large surfaces from being one even tone. In each: red is light and dark,
   green is hue (greener to yellower), blue and alpha the slope of the surface. Far away the small ones average to nothing by themselves.
   For the painted ground only: on roadways and flat roofs it cost its share of every picture and could not be told from none (measured). */
const GRN=256;
function w3dGrainTex(){ if(w3d.grainTx) return w3d.grainTx; const T=w3d.T, N=GRN, c=document.createElement('canvas'); c.width=c.height=N; const g=c.getContext('2d',{willReadFrequently:true}), R=mulberry32(77), D=new Uint8Array(N*N*4*9);
  const ink=(l,h,a)=>{ g.fillStyle=`rgba(${Math.round(l)},${Math.round(h)},0,${a==null?1:a})`; }, wrap=(x,y,r,f)=>{ for(const ox of [0,x<r?N:x>N-r?-N:0]) for(const oy of [0,y<r?N:y>N-r?-N:0]){ if((ox===0&&oy===0)||ox||oy){ g.save(); g.translate(x+ox,y+oy); f(); g.restore(); } if(!oy) break; } },
    bits=(n,w0,w1,h0,h1,l0,l1,u0,u1,lean,al)=>{ for(let k=0;k<n;k++){ const w=lerp(w0,w1,R()), h=lerp(h0,h1,R()), a=lean==null?R()*6.283:(R()-0.5)*lean; wrap(R()*N,R()*N,h+w,()=>{ g.rotate(a); ink(lerp(l0,l1,R()),lerp(u0,u1,R()),al); g.beginPath(); g.ellipse(0,0,w/2,h/2,0,0,6.283); g.fill(); }); } },
    fill=(l,h)=>{ ink(l,h); g.fillRect(0,0,N,N); };
  const L=[
    [3.0,()=>{ fill(124,126); bits(70,18,50,18,50,112,142,118,138,null,0.35); bits(5200,1,1.7,3,7,96,164,116,142,1.6); }],
    [4.0,()=>{ fill(110,132); bits(80,16,46,16,46,92,140,112,166,null,0.45); bits(3600,1,2,7,17,82,178,110,176,1.3); bits(120,2.2,3.4,2.2,3.4,225,250,118,190); }],
    [4.0,()=>{ fill(98,150); bits(60,20,44,20,44,84,116,140,176,null,0.4); bits(3000,2.4,4,4,7.5,70,176,140,226); bits(70,1,1.6,14,34,60,100,150,180); }],
    [2.6,()=>{ fill(128,140); bits(90,14,50,8,24,114,144,130,152,0.8,0.4); bits(1500,1,2.4,1,2.4,96,166,126,154); bits(150,3,6,2.6,5,120,186,120,146); }],
    [1.5,()=>{ for(let y=0;y<8;y++) for(let x=0;x<8;x++){ ink(116+R()*26,124+R()*12); g.fillRect(x*32,y*32,32,32); } bits(900,1,3,1,3,112,140,126,132,null,0.5); ink(62,128); for(let k=0;k<8;k++){ g.fillRect(k*32,0,1.6,N); g.fillRect(0,k*32,N,1.6); } }],
    [1.5,()=>{ fill(66,128); for(let y=0;y<32;y++) for(let x=-1;x<17;x++){ const q=((x+16)%16)*37+y*101, h=hashInt(q); ink(108+(h&31)*1.35,122+(h>>>6&31)*0.75); g.fillRect(x*16+(y&1)*8,y*8,14.8,6.8); } }],
    [1.4,()=>{ for(let y=0;y<4;y++) for(let x=0;x<4;x++){ ink(122+R()*16,125+R()*8); g.fillRect(x*64,y*64,64,64); } ink(96,134); for(let k=0;k<4;k++){ g.fillRect(k*64,0,9,N); g.fillRect(0,k*64,N,9); } ink(64,128); for(let k=0;k<4;k++) for(const o of [0,9]){ g.fillRect(k*64+o,0,1.4,N); g.fillRect(0,k*64+o,N,1.4); } bits(50,10,40,10,40,112,130,124,132,null,0.25); }],
    [2.4,()=>{ fill(128,128); bits(16,24,70,14,40,112,140,126,130,0.3,0.4); bits(7000,1,2,1,2,92,170,124,132); }] ];
  L.forEach(([k,f],z)=>{ f(); const px=g.getImageData(0,0,N,N).data, o0=z*N*N*4; let m=0; for(let i=0;i<px.length;i+=4) m+=px[i]; m/=N*N; const at=(x,y)=>px[(((y+N)%N)*N+(x+N)%N)*4], q=v=>clamp(Math.round(v*k*0.5+128),0,255);
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const i=(y*N+x)*4, o=o0+i; D[o]=clamp(px[i]-m+128,0,255); D[o+1]=px[i+1]; D[o+2]=q(at(x-1,y)-at(x+1,y)); D[o+3]=q(at(x,y-1)-at(x,y+1)); } });
  // the clouds: soft noise in several sizes, two sheets of it (light in red, hue in green), and a third in blue that decides what grows where
  { const lat=n=>Array.from({length:n*n},R), sm=t=>t*t*(3-2*t); for(let ch=0;ch<3;ch++){ const V=new Float32Array(N*N); for(const [n,a] of [[4,0.5],[8,0.3],[16,0.17],[32,0.1],[64,0.05]]){ const Q=lat(n); for(let y=0;y<N;y++){ const fy=y/N*n, iy=fy|0, ty=sm(fy-iy), r0=iy*n, r1=((iy+1)%n)*n; for(let x=0;x<N;x++){ const fx=x/N*n, ix=fx|0, tx=sm(fx-ix), jx=(ix+1)%n; V[y*N+x]+=a*((Q[r0+ix]*(1-tx)+Q[r0+jx]*tx)*(1-ty)+(Q[r1+ix]*(1-tx)+Q[r1+jx]*tx)*ty-0.5); } } } for(let i=0;i<N*N;i++) D[8*N*N*4+i*4+ch]=clamp(Math.round(128+V[i]*330),0,255); } for(let i=0;i<N*N;i++) D[8*N*N*4+i*4+3]=255; }
  const tx=new T.DataArrayTexture(D,N,N,9); tx.format=T.RGBAFormat; tx.wrapS=tx.wrapT=T.RepeatWrapping; tx.magFilter=T.LinearFilter; tx.minFilter=T.LinearMipmapLinearFilter; tx.generateMipmaps=true; tx.needsUpdate=true; return w3d.grainTx=tx; }
function w3dGrain(m){ const per='11.0';      /* so many repeats a cell, eight slabs to a repeat */
  m.onBeforeCompile=sh=>{ sh.uniforms.uGrain={value:w3dGrainTex()}; sh.uniforms.uGrainK=W3D_GRAIN;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vGr;').replace('#include <begin_vertex>',`#include <begin_vertex>
    vGr=(modelMatrix*vec4(position,1.0)).xz*${per};`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vGr;\nuniform mediump sampler2DArray uGrain;\nuniform float uGrainK;').replace('#include <color_fragment>',`#include <color_fragment>
    vec2 grN=vec2(0.0);
    vec2 grX=dFdx(vGr), grY=dFdy(vGr); float grF=max(dot(grX,grX),dot(grY,grY));      // how much of the texture one pixel covers: where a slab is smaller than a pixel the small pictures are not read at all
    if(uGrainK>0.0){ vec3 gc=diffuseColor.rgb; float gl=dot(gc,vec3(0.333)), gx=max(gc.r,max(gc.g,gc.b)), slab=smoothstep(0.16,0.3,gl)*(1.0-smoothstep(0.12,0.3,(gx-min(gc.r,min(gc.g,gc.b)))/max(gl,0.02))), near=uGrainK*smoothstep(0.016,0.004,grF), lay=7.0, amp=0.9;
      vec4 c1=texture(uGrain,vec3(vGr*0.0193,8.0))-0.502, c2=texture(uGrain,vec3(mat2(0.8,0.6,-0.6,0.8)*vGr*0.151,8.0))-0.502;
      float gg=(gc.g-gc.r)/max(gc.g,0.01), grass=smoothstep(0.04,0.14,gg)*step(gc.b,gc.g)*(1.0-slab), soil=(1.0-smoothstep(0.02,0.10,gg))*smoothstep(1.12,1.35,gc.r/max(gc.b,0.01))*(1.0-slab), wild=c1.b+c2.b*0.6;
      if(slab>0.5){ vec2 pq=floor(vGr/5.5), pf=abs(fract(vGr/5.5)-0.5); float ph=fract(sin(dot(pq,vec2(12.9898,78.233)))*43758.5453); lay=ph<0.42?4.0:ph<0.74?5.0:6.0; diffuseColor.rgb*=1.0+(fract(ph*7.0)-0.5)*0.09+c2.r*0.10-0.10*smoothstep(0.488,0.4895,max(pf.x,pf.y))*smoothstep(0.35,0.05,grF); }
      else if(grass>0.4) lay=gl+wild*0.05<0.085?2.0:(wild>-0.02?1.0:0.0);
      else if(soil>0.4) lay=3.0;
      { float la=grass*0.62+soil*0.34, l=c1.r*0.55+c2.r*0.75, h=c1.g*0.7+c2.g*0.6; diffuseColor.rgb*=(1.0+l*la)*(1.0+mix(vec3(0.75,0.10,0.45),vec3(0.95,0.20,-0.55),step(0.0,h))*h*grass*0.9); if(grass+soil+slab<0.3) diffuseColor.rgb*=1.0+c2.r*0.22; }
      amp=grass>0.4?1.15:soil>0.4?0.8:lay>6.5?0.45:0.95;
      if(near>0.0){ vec4 gt=(textureGrad(uGrain,vec3(vGr,lay),grX,grY)-0.502)*near; diffuseColor.rgb*=1.0+gt.r*amp; diffuseColor.rgb*=1.0+vec3(0.9,0.2,-0.7)*gt.g*(grass>0.4?1.0:0.4); grN=gt.ba*(lay>3.5&&lay<6.5?1.3:0.8); }
      }`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    normal=normalize(normal+(viewMatrix*vec4(grN.x,0.0,grN.y,0.0)).xyz);`); };
  m.customProgramCacheKey=()=>'grain4'; return m; }
// trains, coaches and cars at night: their windows (dark blue-grey in the model) glow with the light inside, head lamps (pale yellow) shine
/* Cars, whose geometry comes in many paints: which parts are lamps is read from the plain colours of the geometry, before the
   paint is put on (a white car would else shine all over at night, and a dark one show no lights at all). */
function w3dCarMat(){ const T=w3d.T, m=new T.MeshStandardMaterial({vertexColors:true,roughness:0.35,metalness:0.4}); m.userData.keep=true;
  m.onBeforeCompile=sh=>{ sh.uniforms.uNight=W3D_NIGHT; sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vLit;').replace('#include <color_vertex>','#include <color_vertex>\n\tvLit=vec2(step(0.9,color.r)*step(color.b,0.7),step(0.4,color.r)*step(color.g,0.1));');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNight; varying vec2 vLit;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    totalEmissiveRadiance+=(vec3(1.0,0.95,0.8)*vLit.x*5.0+vec3(1.0,0.05,0.03)*vLit.y*1.6)*smoothstep(0.35,0.9,uNight);`); };
  m.customProgramCacheKey=()=>'car1'; return m; }
// (doors: of a metro train; its leaves carry in aLeaf how far they slide, what is seen behind them a 1 or more, and each car in the first number of its instance colour how far they are open and on which side)
function w3dVehMat(opt,doors){ const T=w3d.T, m=new T.MeshStandardMaterial({vertexColors:true,...opt}); m.userData.keep=true;
  m.onBeforeCompile=sh=>{ sh.uniforms.uNight=W3D_NIGHT; sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    #ifdef USE_COLOR
    { vec3 c=vColor.rgb; float win=step(c.r+0.012,c.b)*step(dot(c,vec3(0.33)),0.09), lamp=step(0.85,c.r)*step(0.8,c.g)*step(c.b,0.75); totalEmissiveRadiance+=(vec3(1.0,0.86,0.6)*win*2.8+vec3(1.0,0.95,0.8)*lamp*5.0)*smoothstep(0.35,0.9,uNight); }
    #endif`);
    if(doors){ sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float aLeaf;\nvarying float vIn;').replace('#include <color_vertex>','vColor=color; vIn=step(1.0,aLeaf);').replace('#include <begin_vertex>','#include <begin_vertex>\n\ttransformed.x+=aLeaf*(1.0-vIn)*clamp(instanceColor.x*sign(position.z),0.0,1.0);');
      sh.fragmentShader=sh.fragmentShader.replace('uniform float uNight;','uniform float uNight;\nvarying float vIn;').replace('*win*2.8','*win*2.8*(1.0-vIn)').replace('*smoothstep(0.35,0.9,uNight); }','*smoothstep(0.35,0.9,uNight); totalEmissiveRadiance+=c*vIn*(0.34+0.4*uNight); }'); } };
  m.customProgramCacheKey=()=>'veh1'+(doors?'d':''); return m; }
function w3dFacadeMat(map,opt){ const T=w3d.T, m=new T.MeshStandardMaterial({map,normalMap:w3dNormalOf(map,2.2),normalScale:new T.Vector2(1.15,1.15),...opt});
  m.onBeforeCompile=sh=>{ sh.uniforms.uFar=W3D_FAR; sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aRep;\nvarying float vFootY;\nvarying float vRoof;\nuniform float uFar;').replace('#include <begin_vertex>','#include <begin_vertex>\n\t#ifdef USE_INSTANCING\n\ttransformed.y*=max(0.001,1.0-smoothstep(uFar-17.0,uFar-10.0,distance((modelMatrix*instanceMatrix[3]).xz,cameraPosition.xz)));      // the skyline is built anew every few cells: what is new on the horizon rises out of it, never appears\n\tvFootY=(instanceMatrix*vec4(position,1.0)).y; vRoof=step(0.5,normal.y);\n\t#else\n\tvFootY=1.0; vRoof=0.0;\n\t#endif').replace('#include <uv_vertex>',`#include <uv_vertex>
    vec2 rep = abs(normal.x)>0.5 ? aRep.zy : (abs(normal.y)>0.5 ? vec2(0.0) : aRep.xy);
    #ifdef USE_MAP
    vMapUv *= rep;
    #endif
    #ifdef USE_NORMALMAP
    vNormalMapUv *= rep;
    #endif
`); };
  // (above) walls darken towards the ground, as they do where the sky is hidden by the street: the cheapest thing that makes a box stand on its site
  { const prev=m.onBeforeCompile; m.onBeforeCompile=sh=>{ prev(sh); sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFootY;\nvarying float vRoof;').replace('#include <map_fragment>','#include <map_fragment>\n\tif(vRoof>0.5) diffuseColor.rgb=vec3(0.508,0.491,0.451);      // a flat roof: plain, matt, no windows').replace('#include <color_fragment>','#include <color_fragment>\n\tdiffuseColor.rgb*=mix(0.62,1.0,smoothstep(0.0,0.05,vFootY));').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n\troughnessFactor=mix(roughnessFactor,0.92,vRoof); metalnessFactor*=1.0-vRoof;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    // at night the windows light up: the glass in the facade (bluish and darker than the walls), some bays lit and some not
    if(uNight>0.01&&vRoof<0.5){ vec3 cc=diffuseColor.rgb; float glass=step(cc.r+0.02,cc.b)*step(dot(cc,vec3(0.33)),0.62);
      #ifdef USE_MAP
      vec2 bay=floor(vMapUv);
      #else
      vec2 bay=vec2(0.0);
      #endif
      // lit by home, not by window: a run of three or four neighbouring windows on one floor together, most of the building dark.
      // Far off there are no separate points of light at all (a field of dots is hard to look at), only a faint warm glow on the glass.
      vec2 home=vec2(floor((bay.x+floor(bay.y*1.7))/3.0),bay.y); float rr=fract(sin(dot(home,vec2(12.9898,78.233)))*43758.5453), on=step(0.8,rr)*(0.6+0.4*fract(rr*7.31));
      float far=smoothstep(1.2,4.5,length(vViewPosition)); on=mix(on,0.12,far); totalEmissiveRadiance+=vec3(1.0,0.74,0.45)*glass*on*smoothstep(0.55,1.0,uNight)*1.1; }`).replace('#include <common>','#include <common>\nuniform float uNight;'); sh.uniforms.uNight=W3D_NIGHT; }; }
  m.customProgramCacheKey=()=>'facade6'; return m; }
// ---- buildings: a handful of facade kinds, each one material shared by every building of that kind
const W3D_HOUSE=[0xf3eee4,0xeae3d6,0xdcd6cc,0xefe4cf,0xe1e5e8,0xd9cdbd,0xc9d2d6,0xf0e2d8];
const W3D_HOUSE_M=[0xf4f4f1,0xe9e9e6,0xd8d6d2,0xc8ccce,0xe7e1d6];      // flat-roofed modern houses: white and pale grey render
const W3D_ROOF=[0x9a4a36,0x7d4436,0x5a6068,0x4a5463,0x6b5a4e,0x3f4a57,0x8c8a86,0x6e3b33];
// facade kinds: [texture, bay width m, floor height m, colours to tint with, material options]
const W3D_KIND={
  plaster:['facadeTex',5,3.3,[0xf6f3ec,0xece6dc,0xe0dcd3,0xebe0cd,0xdde1e4,0xf1e7dc,0xd9d0c2],{roughness:0.85}],
  balcony:['balconyTex',6,3.1,[0xf6f2ea,0xe9e3d8,0xdde1e6,0xf0e5d3,0xd8dee2,0xe8dccb],{roughness:0.8}],
  brick:['brickTex',4.5,3.3,[0xffffff,0xf3ebe5,0xe6ddd6,0xfff4ea],{roughness:0.92}],
  ribbon:['ribbonTex',6,3.9,[0xeef0f2,0xe2e6ea,0xf4f3ef,0xd7dde2,0xe9e4dc],{roughness:0.35,metalness:0.08}],
  glass:['glassTex',3,3.9,[0xe6eff6,0xd4e2ec,0xe9f1f2,0xd6e6e2,0xdfe3ea],{roughness:0.08,metalness:0.35}],
  dglass:['dglassTex',3,4,[0xffffff,0xe6eef0,0xf2ece4],{roughness:0.08,metalness:0.4}],
  shop:['shopTex',7,4.5,[0xffffff,0xf7f2ea,0xf1f4f6],{roughness:0.55}],
  shed:['shedTex',8,9,[0xe6eaee,0xd9e1e8,0xc9d4de,0xe8e3d8],{roughness:0.6,metalness:0.2}],
  stone:['stoneTex',4.5,3.8,[0xffffff,0xf4f2ee,0xeceae6],{roughness:0.9}],
  tile:['tileTex',5,3,[0xffffff,0xf4f3ef,0xeceeef],{roughness:0.6}],
  concrete:['concreteTex',4,3.4,[0xffffff,0xf0efec,0xe6e7e8],{roughness:0.95}],
  curtain:['curtainTex',3,4,[0xffffff,0xeef1f4,0xe6eaee],{roughness:0.1,metalness:0.35}],
  louver:['louverTex',3,3.8,[0xffffff,0xf2f2f0,0xe8eaec],{roughness:0.55}],
  stock:['stockTex',4,3.2,[0xffffff,0xf3f1ec,0xebe8e2],{roughness:0.92}],
  panel:['panelTex',6,2.8,[0xffffff,0xf2f1ec,0xe9ebec],{roughness:0.85}],
  house:['houseTex',4.2,2.9,W3D_HOUSE,{roughness:0.9}] };
// the unit box every building mass is an instance of; its underside is never seen, so it has none (a sixth fewer triangles in a city of boxes)
// the unit box without its floor: walls and roof in one draw (the facade's material leaves its windows off whatever faces up)
function w3dUnit(){ const g=new w3d.T.BoxGeometry(1,1,1); g.translate(0.5,0.5,0.5); const ix=Array.from(g.index.array); g.setIndex([...ix.slice(0,12),...ix.slice(24,36),...ix.slice(12,18)]); g.clearGroups(); return g; }
// a pitched roof over the unit square: ridge along x (ax 0) or along z (ax 1), eaves at y 0, ridge at y 1.
// hip: the ends slope too (a hipped roof), the ridge drawn in from each end by a quarter of the length
function w3dRoofGeo(ax,hip){ const T=w3d.T, g=new T.BufferGeometry(), k=hip?0.26:0, a=k, b=1-k, x0=[0,0,0, b,1,0.5, 1,0,0, 0,0,0, a,1,0.5, b,1,0.5,  0,0,1, 1,0,1, b,1,0.5, 0,0,1, b,1,0.5, a,1,0.5,  0,0,0, 0,0,1, a,1,0.5,  1,0,0, b,1,0.5, 1,0,1], v=[];
  if(ax===0) v.push(...x0); else for(let i=0;i<x0.length;i+=9) for(const j of [0,6,3]) v.push(x0[i+j+2],x0[i+j+1],x0[i+j]);      /* the same roof turned: x and z swapped, each triangle wound the other way */
  const uv=[]; for(let i=0;i<v.length;i+=3) uv.push((ax===0?v[i]:v[i+2])*5,v[i+1]*2.4+(ax===0?v[i+2]:v[i])*0.01);
  g.setAttribute('position',new T.Float32BufferAttribute(v,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.computeVertexNormals(); return g; }
function w3dMats(){ if(w3d.mats) return w3d.mats; const T=w3d.T; w3dTextures(); const keep=m=>{ m.userData.keep=true; return w3dSee(m); }, M={};
  for(const k in W3D_KIND){ const o=W3D_KIND[k]; M[k]=keep(w3dFacadeMat(w3d[o[0]],o[4])); }
  M.plain=keep(new T.MeshStandardMaterial({roughness:0.6,metalness:0.15}));
  M.houseWall=M.house; M.houseRoof=keep(new T.MeshStandardMaterial({color:0xcfcfcf,roughness:0.8,side:T.DoubleSide}));
  return w3d.mats=M; }
// collects building masses by facade kind, then makes one instanced mesh per kind
function w3dBoxes(){ const T=w3d.T, lists={}, plain=[], grow=[], H3=BZ3; let fa=0, fx=0, fz=0, gy=0, born=false;      // the building being added: its angle and the centre it turns about
  const put=(k,x,z,w,d,y0,h,c)=>{ (lists[k]||(lists[k]=[])).push([x,z,w,d,y0,h,c,fa,fx,fz,born,gy]); }, frame=b=>{ fa=b.a||0; fx=b.x+b.w/2; fz=b.y+b.d/2; gy=w3dUnder(b); }, pl=q=>{ q.push(fa,fx,fz,born,gy); plain.push(q); };
  const place=(M,q,R,Pv)=>{ M.makeScale(q[2],q[5],q[3]).setPosition(q[0],q[4]+q[11],q[1]); if(q[7]){ R.makeRotationY(-q[7]); Pv.makeTranslation(q[8],0,q[9]); M.premultiply(Pv.clone().invert()).premultiply(R).premultiply(Pv); } };
  const pal=(k,h)=>{ const p=W3D_KIND[k][3]; return p[h%p.length]; };
  const F=w3dForms(), Bx={put,pl:(...q)=>pl(q)};
  const GM=new T.Matrix4(), GR=new T.Matrix4(), GP=new T.Matrix4();
  return {
    grow, forms:F, setBorn(v){ born=v; },
    // set every new building to a fraction of its height
    growTo(f){ for(const g of grow){ const q=g.q, a=q[4], b=q[5]; q[4]=a*f; q[5]=Math.max(b*f,1e-4); place(GM,q,GR,GP); q[4]=a; q[5]=b; g.m.setMatrixAt(g.i,GM); g.m.instanceMatrix.needsUpdate=true; } },
    shed(b,hh){ frame(b); const h=Math.min(b.h,0.09)*H3; put('shed',b.x,b.y,b.w,b.d,0,h,pal('shed',hh)); pl([b.x+b.w*0.2,b.y+b.d*0.2,b.w*0.15,b.d*0.15,h,0.006,0xb9bec4]); },
    // a building far off in the haze: one mass, no more
    block(b,hh){ frame(b); const k=b.h*150>48?'glass':'ribbon'; put(k,b.x,b.y,b.w,b.d,0,b.h*H3,pal(k,hh>>>12)); },
    mall(b,hh){ frame(b); const H=Math.max(b.h*H3,0.07), sh=4.5*H3/150*1.4; put('shop',b.x,b.y,b.w,b.d,0,sh,pal('shop',hh)); put('ribbon',b.x,b.y,b.w,b.d,sh,H-sh,pal('ribbon',hh>>>5));
      pl([b.x+b.w*0.2,b.y+b.d*0.96,b.w*0.6,0.004,H,0.022,[0xd9534f,0x3f7fbf,0xe0a030,0x4f9e62][hh&3]]); pl([b.x+b.w*0.06,b.y+b.d*0.08,b.w*0.5,b.d*0.6,H,0.004,0xcdd2d8]); pl([b.x+b.w*0.62,b.y+b.d*0.2,b.w*0.3,b.d*0.5,H,0.012,0xb7bcc2]); },
    building(b,d,hh,detail,kind){ frame(b); const hm=b.h*150, H=b.h*H3, r=(hh>>>4)&255, tower=!kind&&(hm>48||(b.h>0.28&&(hh&3)===0));
      let k; if(tower) k=['glass','dglass','ribbon','glass','dglass','curtain','louver','curtain','dglass'][r%9];
      else if(d>0.9) k=['ribbon','plaster','balcony','brick','ribbon','plaster','stone','concrete','curtain','tile','louver','stock'][r%12]; else k=['balcony','plaster','brick','balcony','plaster','ribbon','tile','stock','panel','concrete','stone','tile','panel'][r%13];
      if(kind) k=kind; const c=pal(k,hh>>>12); let y0=0;
      // shops along the ground floor of busy streets
      if(d>0.4&&hm>12&&k!=='glass'&&k!=='dglass'&&k!=='curtain'&&((hh>>>9)&3)!==0){ const sh=4.5*H3/150; put('shop',b.x,b.y,b.w,b.d,0,sh,pal('shop',hh>>>3)); y0=sh; }
      // a share of them are not boxes at all (22-forms3d)
      { const f=formOf(b,hm,hh,tower,kind); if(f){ F.up(b,gy,hh); if(formBuild(f,Bx,F,b,H,y0,k,c,hh,detail)) return; } }
      // tall towers step back above a podium, and carry a crown
      // towers come in a few forms: stepped back above a podium, a round shaft, a slab with a mast, or a pair
      const tv=tower?(hh>>>20)%4:-1;
      if(tv===1&&hm>55){ const ph=Math.min(H*0.2,24*H3/150), rr=Math.min(b.w,b.d)*0.46; put('ribbon',b.x,b.y,b.w,b.d,y0,ph,pal('ribbon',hh>>>7)); { const gk=['glass','curtain','dglass','glass'][hh&3]; F.up({x:b.x+b.w/2-rr,y:b.y+b.d/2-rr,w:rr*2,d:rr*2,a:b.a},gy,hh); F.loft(gk,'round',[[y0+ph,1],[H,1]],pal(gk,hh>>>7)); }
        if(detail) pl([b.x+b.w/2-0.0015,b.y+b.d/2-0.0015,0.003,0.003,H,0.045,0xc9ced4]); return; }
      if(tv===2&&hm>55&&b.w>0.12){ put(k,b.x,b.y,b.w*0.42,b.d,y0,H-y0,c); put(k,b.x+b.w*0.58,b.y,b.w*0.42,b.d,y0,(H-y0)*0.86,c); put('ribbon',b.x+b.w*0.42,b.y+b.d*0.2,b.w*0.16,b.d*0.6,y0,(H-y0)*0.5,pal('ribbon',hh>>>7)); return; }
      if(tv===3&&hm>55){ put(k,b.x,b.y,b.w,b.d,y0,H-y0,c); if(detail){ pl([b.x+b.w*0.08,b.y+b.d*0.08,b.w*0.84,b.d*0.84,H,0.01,0xd6d9dd]); pl([b.x+b.w*0.5-0.0012,b.y+b.d*0.5-0.0012,0.0024,0.0024,H+0.01,0.06,0xb9bec4]); } return; }
      if(tower&&hm>70){ const ph=Math.min(H*0.32,30*H3/150), ins=0.14; put(k==='glass'?'ribbon':'plaster',b.x,b.y,b.w,b.d,y0,ph,pal('ribbon',hh>>>7)); const t0=y0+ph;
        put(k,b.x+b.w*ins/2,b.y+b.d*ins/2,b.w*(1-ins),b.d*(1-ins),t0,H*0.72-t0,c);
        put(k,b.x+b.w*ins,b.y+b.d*ins,b.w*(1-2*ins),b.d*(1-2*ins),H*0.72,H*0.28,c);
        if(detail) pl([b.x+b.w*0.35,b.y+b.d*0.35,b.w*0.3,b.d*0.3,H,0.012,0xc5cad0]); return; }
      // ordinary blocks are not all boxes either: L and U plans round a yard, stepped and paired slabs, roof gardens, hoardings
      const hv=Math.max(0.004,H-y0), sv=!tower&&!kind&&b.w>0.13&&b.d>0.11?(hh>>>17)%8:0;
      if(sv===2){ put(k,b.x,b.y,b.w,b.d*0.48,y0,hv,c); put(k,b.x,b.y+b.d*0.48,b.w*0.42,b.d*0.52,y0,hv*0.8,c); if(detail) pl([b.x+b.w*0.46,b.y+b.d*0.52,b.w*0.5,b.d*0.44,y0,0.002,0x6fa055]); return; }
      if(sv===3){ put(k,b.x,b.y,b.w,b.d*0.36,y0,hv,c); put(k,b.x,b.y+b.d*0.36,b.w*0.3,b.d*0.64,y0,hv,c); put(k,b.x+b.w*0.7,b.y+b.d*0.36,b.w*0.3,b.d*0.64,y0,hv,c); if(detail) pl([b.x+b.w*0.32,b.y+b.d*0.4,b.w*0.36,b.d*0.56,y0,0.002,0x6fa055]); return; }
      if(sv===4){ put(k,b.x,b.y,b.w,b.d,y0,hv*0.55,c); put(k,b.x+b.w*0.12,b.y+b.d*0.1,b.w*0.6,b.d*0.8,y0+hv*0.55,hv*0.45,c); if(detail) pl([b.x+b.w*0.76,b.y+b.d*0.15,b.w*0.2,b.d*0.7,y0+hv*0.55,0.002,0x6fa055]); return; }
      if(sv===5){ put(k,b.x,b.y,b.w*0.44,b.d,y0,hv,c); put(k,b.x+b.w*0.56,b.y,b.w*0.44,b.d,y0,hv*0.85,c); return; }
      put(k,b.x,b.y,b.w,b.d,y0,hv,c);
      if(detail&&sv===6) pl([b.x+b.w*0.1,b.y+b.d*0.1,b.w*0.8,b.d*0.8,H,0.002,0x6fa055]);
      if(detail&&sv===7) pl([b.x+b.w*0.1,b.y+b.d*0.03,b.w*0.8,0.004,H,0.02,[0xd9534f,0x3f7fbf,0xe0a030][hh%3]]);
      // on the roof: lift motor room, air conditioning units, a water tank on some
      if(detail){ const n=1+((hh>>>14)&1)+(hm>25?1:0); for(let j=0;j<n;j++){ const q=hashInt(hh+j*977), w=b.w*(0.14+(q&7)/50), dd=b.d*(0.12+((q>>3)&7)/50), x=b.x+(b.w-w)*((q>>6)&255)/255, z=b.y+(b.d-dd)*((q>>14)&255)/255;
          pl([x,z,w,dd,H,j===0?0.016:0.006,j===0?0xd6d3cc:0xb7bcc2]); } } },
    *meshes(shadow){ const M=new T.Matrix4(), R=new T.Matrix4(), Pv=new T.Matrix4(), col=new T.Color(), mats=w3dMats();
      yield* F.meshes(shadow);
      for(const k in lists){ const L=lists[k], o=W3D_KIND[k], g=w3dUnit(), ar=new Float32Array(L.length*3), m=new T.InstancedMesh(g,mats[k],L.length);
        L.forEach((q,i)=>{ place(M,q,R,Pv); m.setMatrixAt(i,M); if(q[10]) grow.push({m,i,q}); col.set(q[6]); m.setColorAt(i,col);
          ar[i*3]=Math.max(1,Math.round(q[2]*150/o[1])); ar[i*3+1]=Math.max(1,Math.round(q[5]*150/H3/o[2])); ar[i*3+2]=Math.max(1,Math.round(q[3]*150/o[1])); });
        g.setAttribute('aRep',new T.InstancedBufferAttribute(ar,3)); m.castShadow=shadow; m.receiveShadow=shadow; yield m; }
      if(plain.length&&shadow){ const m=new T.InstancedMesh(w3dUnit(),mats.plain,plain.length); plain.forEach((q,i)=>{ place(M,q,R,Pv); m.setMatrixAt(i,M); if(q[10]) grow.push({m,i,q}); col.set(q[6]); m.setColorAt(i,col); }); m.castShadow=m.receiveShadow=true; yield m; } } }; }
// ---- the land: grass, parks, woods, sea and lakes from the base map; rivers, streets, rail and sports pitches drawn on
// Streets touching a world rectangle (with a margin), so each ground tile strokes only its own
function w3dEdgesIn(x0,y0,x1,y1,list){ const R=G.rn, out=[]; if(!R) return out; const m=0.3, hid=fcAll().hide; for(const e of (list||R.ea.keys())){ if(hid.has(e)) continue; const a=R.ea[e], b=R.eb[e];
  if(Math.max(R.x[a],R.x[b])>x0-m&&Math.min(R.x[a],R.x[b])<x1+m&&Math.max(R.y[a],R.y[b])>y0-m&&Math.min(R.y[a],R.y[b])<y1+m) out.push(e); } return out; }
function w3dStreets(g,E,wd,layers){ const R=G.rn; for(const [extra,col,dash,from] of layers) for(let k=from||0;k<5;k++){ g.strokeStyle=typeof col==='function'?col(k):col; g.lineWidth=extra<0?-extra:wd[k]+extra; g.setLineDash(dash?(typeof dash==='function'?dash(k):dash):[]);
  g.beginPath(); for(const e of E){ if(R.ec[e]!==k) continue; const a=R.ea[e], b=R.eb[e]; g.moveTo(R.x[a],R.y[a]); g.lineTo(R.x[b],R.y[b]); } g.stroke(); } g.setLineDash([]); }
// the countryside is farmed: a patchwork of fields in blocks of a few cells, each its own crop and furrow direction
const W3D_FIELD=['#9db36a','#b7b56a','#8aa85c','#c9b873','#a6a25e','#7f9e58','#b99f6b','#93ad66'];
// what a field is used for (by block): 0 crops; 1 orchard; 2 vineyard; 3 flowers; 4 paddy; 5 greenhouses; 6 solar farm; 7 pasture with hay
const W3D_FKCOL=[null,'#86a860','#a8a070','#b9b26a','#7fa9a8','#b9b6a6','#8f9a78','#93b060'];
function w3dFieldKind(h){ const q=(h>>>10)&63; return q<34?0:q<40?1:q<45?2:q<49?3:q<54?4:q<57?5:q<59?6:7; }
function w3dFieldAt(x,y){ if(x<0||y<0||x>=W||y>=H) return -1; const i=y*W+x; if(G.water[i]||G.D[i]>=0.045||G.pk[i]>0.1||G.e[i]>0.5) return -1; { const ap=G.fac.airport; if(Math.abs(x-ap.x)<13&&Math.abs(y-ap.y)<13) return -1; for(const f of (G.fac2||[])) if(f.t==='air'&&Math.abs(x-f.x)<13&&Math.abs(y-f.y)<13) return -1; } const bx=Math.floor((x+((y>>2)&1)*2)/3), by=Math.floor(y/2), h=hashInt(bx*7349+by*9151+G.seed); return (h&7)===7?-1:h; }
function w3dFields(g,x0,y0,x1,y1,fine){
  for(let y=Math.max(0,Math.floor(y0));y<=Math.min(H-1,Math.ceil(y1));y++) for(let x=Math.max(0,Math.floor(x0));x<=Math.min(W-1,Math.ceil(x1));x++){ const h=w3dFieldAt(x,y); if(h<0) continue;
    const fk=w3dFieldKind(h); g.fillStyle=fk===0?W3D_FIELD[(h>>3)&7]:W3D_FKCOL[fk]; g.globalAlpha=fk===0?0.55:0.8; g.fillRect(x-0.5,y-0.5,1.02,1.02); g.globalAlpha=1;
    if(fine&&fk){ const vert=(h>>6)&1, row=(k,w,c)=>{ g.fillStyle=c; if(vert) g.fillRect(x-0.5+k,y-0.5,w,1); else g.fillRect(x-0.5,y-0.5+k,1,w); };
      if(fk===2) for(let k=0.03;k<1;k+=0.06) row(k,0.022,'rgba(74,104,52,.8)');                                                    // vineyard: close rows
      else if(fk===3) for(let k=0,q=0;k<1;k+=0.1,q++) row(k,0.085,['#d9547a','#e6b93c','#9a6ac8','#e88a3c','#f2f2e6'][(q+(h>>>8))%5]);   // flower fields: bands of colour
      else if(fk===4){ for(let k=0;k<1;k+=0.25) row(k,0.012,'rgba(120,110,80,.8)'); g.fillStyle='rgba(120,110,80,.8)'; g.fillRect(x-0.5,y-0.5,vert?1:0.012,vert?0.012:1); }   // paddies: water between low banks
      else if(fk===5) for(let k=0.06;k<1;k+=0.24) row(k,0.03,'rgba(120,110,90,.6)');                                                 // greenhouses stand on gravel strips
    }
    if(fine&&!fk){ g.strokeStyle='rgba(60,70,30,.16)'; g.lineWidth=0.012; g.beginPath(); const vert=(h>>6)&1; for(let k=0.06;k<1;k+=0.12){ if(vert){ g.moveTo(x-0.5+k,y-0.5); g.lineTo(x-0.5+k,y+0.5); } else { g.moveTo(x-0.5,y-0.5+k); g.lineTo(x+0.5,y-0.5+k); } } g.stroke();
      g.strokeStyle='rgba(70,95,45,.55)'; g.lineWidth=0.03; g.beginPath(); if(w3dFieldAt(x+1,y)>>3!==h>>3){ g.moveTo(x+0.5,y-0.5); g.lineTo(x+0.5,y+0.5); } if(w3dFieldAt(x,y+1)>>3!==h>>3){ g.moveTo(x-0.5,y+0.5); g.lineTo(x+0.5,y+0.5); } g.stroke(); } } }
function* w3dGroundGen(){ w3dTerrain();
  const T=w3d.T, B=G.bounds, K=6, cw=(B[2]-B[0])*K, ch=(B[3]-B[1])*K, dark=w3dDark();
  const pal=dark?{sea:[22,44,70],sh:[30,56,84],land:[52,66,46],urb:[70,72,78],park:[38,64,40],forest:[30,52,34],hill:[60,66,50],str:[70,72,78]}
                :{sea:[58,110,152],sh:[84,136,172],land:[138,162,98],urb:[171,173,174],park:[102,146,72],forest:[70,108,56],hill:[130,144,98],str:[171,173,174],sand:[218,205,168],quay:[196,196,192]};
  const lo=document.createElement('canvas'), lg=lo.getContext('2d'), job=baseSetup({ctx:lg,ox:B[0],oy:B[1],cw:B[2]-B[0],ch:B[3]-B[1],ppc:3,pal,urban:true});
  lo.width=job.bw; lo.height=job.bh; while(!baseRows(job,48)) yield; lg.putImageData(job.img,0,0); yield;
  // the land itself (also the base the sharp ground near the viewer is drawn from)
  const c=document.createElement('canvas'); c.width=cw; c.height=ch; const g=c.getContext('2d'); g.imageSmoothingEnabled=true; g.drawImage(lo,0,0,cw,ch);
  g.setTransform(K,0,0,K,(0.5-B[0])*K,(0.5-B[1])*K);
  w3dFields(g,B[0],B[1],B[2],B[3],false); yield;
  // grass is never one flat green: broad patches a little darker and lusher, others drier and paler, painted once at a pixel a cell and smoothed up
  { const bw=B[2]-B[0], bh=B[3]-B[1], mc=document.createElement('canvas'); mc.width=bw; mc.height=bh; const mg=mc.getContext('2d'), id=mg.createImageData(bw,bh), lc=document.createElement('canvas'); lc.width=bw; lc.height=bh; const lgx=lc.getContext('2d'), ld=lgx.createImageData(bw,bh), sd=G.seed|0,
      vn=(x,y,s)=>{ const gx=Math.floor(x/s), gy=Math.floor(y/s), fx=x/s-gx, fy=y/s-gy, h=(a,b)=>(hashInt(a*7919+b*104729+sd*31+s)&1023)/511.5-1, u=fx*fx*(3-2*fx), v=fy*fy*(3-2*fy); return (h(gx,gy)*(1-u)+h(gx+1,gy)*u)*(1-v)+(h(gx,gy+1)*(1-u)+h(gx+1,gy+1)*u)*v; };
    for(let y=0;y<bh;y++){ for(let x=0;x<bw;x++){ const X=x+B[0], Y=y+B[1], i=Y*W+X, o=(y*bw+x)*4; if(G.water[i]||G.D[i]>0.7) continue; { const la=smooth(G.D[i],0.04,0.2)*(1-smooth(G.D[i],0.38,0.68))*(G.pk[i]>0.2?0.4:1); ld.data[o]=dark?52:108; ld.data[o+1]=dark?82:152; ld.data[o+2]=dark?46:70; ld.data[o+3]=Math.round(la*(dark?90:120)); }      /* the suburbs are gardens, not grey: lawns between the houses */ const v=vn(X,Y,7)*0.65+vn(X,Y,19)*0.35, a=Math.min(1,Math.abs(v)*1.7)*(1-smooth(G.D[i],0.3,0.7));
        if(v<0){ id.data[o]=46; id.data[o+1]=92; id.data[o+2]=34; } else { id.data[o]=214; id.data[o+1]=206; id.data[o+2]=140; } id.data[o+3]=Math.round(a*(dark?60:96)); } if((y&31)===31) yield; }
    mg.putImageData(id,0,0); lgx.putImageData(ld,0,0); g.save(); g.setTransform(1,0,0,1,0,0); g.imageSmoothingEnabled=true; g.drawImage(lc,0,0,cw,ch); g.drawImage(mc,0,0,cw,ch); g.restore(); yield; }
  // sports pitches and a few allotments in the parks
  for(let y=B[1];y<B[3];y++) for(let x=B[0];x<B[2];x++){ const i=y*W+x; if(G.water[i]||G.pk[i]<0.27||G.D[i]>0.9) continue; const h=hashInt(i*31+7); if((h&63)>1) continue;
    const a=((h>>8)&1)?0:Math.PI/2; g.save(); g.translate(x,y); g.rotate(a); g.fillStyle=dark?'#2f5a2e':'#5d9a48'; g.fillRect(-0.33,-0.22,0.66,0.44); g.fillStyle=dark?'#346334':'#68a552'; for(let s=0;s<6;s+=2) g.fillRect(-0.33+s*0.11,-0.22,0.11,0.44);
    g.strokeStyle='rgba(255,255,255,.85)'; g.lineWidth=0.012; g.strokeRect(-0.31,-0.2,0.62,0.4); g.beginPath(); g.moveTo(0,-0.2); g.lineTo(0,0.2); g.stroke(); g.beginPath(); g.arc(0,0,0.06,0,6.283); g.stroke(); g.restore(); }
  yield;
  const wc=dark?'#1c3550':'#4a86b4', wd=ROAD_W.map(w=>w-0.03), pave=dark?'#5d5f66':'#d9d6cf', asph=dark?'#2a2c31':'#5b5e66';
  // each tile paints its own piece (rivers, rail, streets) and is uploaded on its own frame
  const out=[]; yield* w3dTiles(B[0]-0.5,B[1]-0.5,B[2]-B[0],B[3]-B[1],0,4,K*W3D_Q.px,(g,x0,y0,w,h,k)=>{
      g.drawImage(c,(x0-(B[0]-0.5))*K,(y0-(B[1]-0.5))*K,w*K,h*K,0,0,g.canvas.width,g.canvas.height); g.setTransform(k,0,0,k,-x0*k,-y0*k); w3dRock(g,x0,y0,w,h); g.lineCap='round'; g.lineJoin='round';
      g.strokeStyle=wc; for(const r of (P2.rivers||[])){ g.lineWidth=Math.max(r.w,0.18); g.stroke(r.p); }
      if(P2.rail){ g.strokeStyle=dark?'#4a443e':'#9a8f84'; g.lineWidth=0.09; g.stroke(P2.rail); g.strokeStyle=dark?'#2a2a2a':'#5a5450'; g.lineWidth=0.012; g.setLineDash([0.02,0.02]); g.stroke(P2.rail); g.setLineDash([]); }
      // streets: kerbs and pavement under asphalt, centre lines on the bigger roads
      w3dStreets(g,w3dEdgesIn(x0,y0,x0+w,y0+h),wd,[[0.03,pave],[0,asph],[-0.004,k=>k===4?'#e8c547':'rgba(255,255,255,.8)',k=>k===4?[]:[0.03,0.03],2]]); },
    // water is glossy: a roughness map with the sea, lakes and rivers dark
    (g,x0,y0,w,h,k)=>{ g.fillStyle='#f0f0f0'; g.fillRect(0,0,g.canvas.width,g.canvas.height); g.setTransform(k,0,0,k,-x0*k,-y0*k); g.fillStyle='#262626';
      for(let y=Math.max(B[1],Math.floor(y0));y<Math.min(B[3],y0+h+1);y++) for(let x=Math.max(B[0],Math.floor(x0));x<Math.min(B[2],x0+w+1);x++) if(G.water[y*W+x]) g.fillRect(x-0.5,y-0.5,1,1);
      g.strokeStyle='#262626'; for(const r of (P2.rivers||[])){ g.lineWidth=Math.max(r.w,0.18); g.stroke(r.p); } },
    (tx,rt)=>w3dSee(new T.MeshStandardMaterial({map:tx,roughnessMap:rt,roughness:1,metalness:0.02,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:4,...w3dCutFar()})),      /* the far ground is pushed back a little in depth, so the sharp ground near the viewer and everything lying on it wins without needing an offset of its own */m=>{ m.renderOrder=-5; m.updateMatrix(); out.push(...w3dChunk(m)); });
  // swap in the finished ground; the old one goes after the next frame, once the new one has been drawn
  return ()=>{ w3d.groundCanvas=c; out.forEach(m=>w3d.S.add(m)); w3dTrash(w3d.gnd); w3d.gnd=out; }; }
// the world rectangle (x0,y0,w,h) as n×n ground tiles at ppc pixels a cell: each tile is painted, uploaded and placed on its own step
/* Hills and mountains. The land rises where the height map is high, and is kept level wherever something stands on
   it (streets, built-up ground, the railway, the airport, metro lines), easing up from a few cells away, so a road
   or a line through the hills runs in a cutting. Everything that is not on level ground (trees, the camera) asks w3dHt. */
const W3D_HS=1.5, W3D_TUN=0.3, W3D_ROLL=0.2;      // W3D_ROLL: how much the land a town stands on rises and falls (cells)
// the ground under a footprint: its lowest corner, so nothing built on a slope shows daylight under it
function w3dUnder(b){ if(!w3d.tF) return 0; const q=bldCorners(b); return Math.min(w3dHt(q[0],q[1]),w3dHt(q[2],q[3]),w3dHt(q[4],q[5]),w3dHt(q[6],q[7]),w3dHt((q[0]+q[4])/2,(q[1]+q[5])/2)); }      // W3D_TUN: ground that would rise this high (cells) is not levelled for a line or the railway: they tunnel through it
function w3dTerrain(){ const key=netVersion+'|'+(G.rn?Math.floor(G.rn.ea.length/200):0)+'|'+Math.floor(months/12)+'|'+G.seed+'|'+G.stage; if(w3d.tK===key) return; w3d.tK=key;
  // mF: where the ground must be dead level (water, the railway, airports, metro lines and stations, the big set pieces);
  // mB: where the town is (streets, built-up ground). The town rides the gentle rise and fall of the land; only real
  // mountains keep clear of it.
  const n=W*H, mF=new Uint8Array(n), mB=new Uint8Array(n), mark=(x,y,r)=>{ for(let yy=Math.max(0,Math.round(y-r));yy<=Math.min(H-1,Math.round(y+r));yy++) for(let xx=Math.max(0,Math.round(x-r));xx<=Math.min(W-1,Math.round(x+r));xx++) mF[yy*W+xx]=1; };
  for(let i=0;i<n;i++){ if(G.water[i]) mF[i]=1; if(G.roadUse[i]||G.D[i]>0.04||G.water[i]) mB[i]=1; }
  const nat=(x,y)=>W3D_HS*Math.pow(smooth(G.e[clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1)],0.3,0.88),1.25), low=(x,y)=>nat(x,y)<W3D_TUN;
  for(const p of railV()) if(low(p[0],p[1])) mark(p[0],p[1],1); mark(G.fac.station.x,G.fac.station.y,2); mark(G.fac.coach.x,G.fac.coach.y,2); for(const f of (G.fac2||[])) if(f.t!=='air') mark(f.x,f.y,2); mark(G.fac.airport.x,G.fac.airport.y,13); for(const f of (G.fac2||[])) if(f.t==='air') mark(f.x,f.y,13);
  for(const p of (G.projects||[])) mark(p.x,p.y,2);
  for(const L of lines){ if(L.stops.length<2) continue; for(const p of lineLevels(L).pts) if(low(p[0],p[1])) mark(p[0],p[1],1); for(const id of L.stops){ const st=stById(id); if(st) mark(...st3(st),2); } }
  for(let i=0;i<n;i++) if(mF[i]) mB[i]=1;
  const dF=distTransform(mF), dB=distTransform(mB), F=w3d.tF||(w3d.tF=new Float32Array(n));
  for(let i=0;i<n;i++){ const e=G.e[i], mt=W3D_HS*Math.pow(smooth(e,0.3,0.88),1.25), roll=W3D_ROLL*smooth(e,0.05,0.36)+Math.min(mt,0.1); F[i]=smooth(dF[i],1.2,4.6)*(roll+(mt-Math.min(mt,0.1))*smooth(dB[i],1.2,4.2)); } }
function w3dHt(x,z){ return w3d.tF?bilinear(w3d.tF,x,z):0; }
// mountains are not lawns: bare rock shows where the slope is steep, pale scree and stone towards the summits
function w3dRock(g,x0,y0,w,h,fine){ w3dTerrain(); const F=w3d.tF; if(!F) return;
  for(let y=Math.max(1,Math.floor(y0)-1);y<=Math.min(H-2,Math.ceil(y0+h)+1);y++) for(let x=Math.max(1,Math.floor(x0)-1);x<=Math.min(W-2,Math.ceil(x0+w)+1);x++){ const i=y*W+x, hv=F[i]; if(hv<0.22) continue;
    const sl=Math.hypot(F[i+1]-F[i-1],F[i+W]-F[i-W])/2, nz=0.5+0.5*Math.sin(x*0.83+Math.sin(y*0.61)*1.7)*Math.cos(y*0.97+Math.sin(x*0.37)*1.3), a=clamp(smooth(sl,0.08,0.24)*(0.6+0.4*nz)+smooth(hv,0.9,1.4)*0.45*smooth(nz,0.3,0.75),0,0.92)*smooth(hv,0.22,0.4); if(a<0.05) continue;
    const c=hv>1.15&&nz>0.55?'176,171,160':(hashInt(i*31)&1)?'138,131,118':'122,117,108', gr=g.createRadialGradient(x,y,0,x,y,1.2); gr.addColorStop(0,'rgba('+c+','+a.toFixed(3)+')'); gr.addColorStop(1,'rgba('+c+',0)'); g.fillStyle=gr; g.fillRect(x-1.2,y-1.2,2.4,2.4);
    // close to, the rock is broken: darker clefts and paler slabs among it
    if(fine&&a>0.12) for(let q=0;q<26;q++){ const r=hashInt(i*131+q*977), sx=x-0.5+(r&255)/255, sy=y-0.5+((r>>8)&255)/255, rr=0.008+((r>>16)&63)/2400; g.fillStyle='rgba('+((r>>22)&1?'96,91,84':'168,163,152')+','+(a*0.42).toFixed(3)+')'; g.beginPath(); g.ellipse(sx,sy,rr*1.6,rr*0.7,((r>>23)&63)/20,0,6.283); g.fill(); } } }
/* Water lies lower than the land. The ground falls away at the water's edge to a bed below the water surface (a bank
   on a river, a shelving shore on the sea), and the water itself is a surface of its own a little below street level,
   with moving ripples that catch the sky and the sun. Bridges and viaducts therefore really span something. */
/* The river's edge, exactly. The map keeps the distance to the nearest river on its grid of cells, which is too coarse for a
   bank seen from close by: it comes out lumpy. For the ground near the viewer the distance is worked out from the river's
   own centre line and width, so the bank is a smooth line, and the texture painted on it is drawn from the same figures. */
function w3dRivIx(){ if(G._rivIx) return G._rivIx; const ix=new Map(), segs=[]; for(const r of (G.rivers||[])){ const w0=r.w0||1.1, w1=r.w1||2.9, n=r.length; for(let k=1;k<n;k++){ const a=r[k-1], b=r[k], sg=[a[0],a[1],b[0],b[1],(w0+(w1-w0)*(k-1)/n)/2,(w0+(w1-w0)*k/n)/2]; segs.push(sg);
      for(let gy=Math.floor(Math.min(a[1],b[1])/3);gy<=Math.floor(Math.max(a[1],b[1])/3);gy++) for(let gx=Math.floor(Math.min(a[0],b[0])/3);gx<=Math.floor(Math.max(a[0],b[0])/3);gx++){ const key=gy*1000+gx; let l=ix.get(key); if(!l) ix.set(key,l=[]); l.push(sg); } } } ix.segs=segs; return G._rivIx=ix; }
function w3dRivSD(x,z){ const ix=w3dRivIx(), gx=Math.floor(x/3), gy=Math.floor(z/3); let best=9; for(let oy=-1;oy<=1;oy++) for(let ox=-1;ox<=1;ox++){ const l=ix.get((gy+oy)*1000+gx+ox); if(!l) continue; for(const q of l){ const dx=q[2]-q[0], dy=q[3]-q[1], t=clamp(((x-q[0])*dx+(z-q[1])*dy)/(dx*dx+dy*dy||1e-9),0,1), d=Math.hypot(x-q[0]-dx*t,z-q[1]-dy*t)-(q[4]+(q[5]-q[4])*t); if(d<best) best=d; } } return best; }
const W3D_WAT=-0.036, W3D_BED=-0.06;      // the water lies well below street level, so a bridge stands clear of it and boats pass under
function w3dDip(x,z){ if(x<0||z<0||x>W-1||z>H-1) return W3D_BED; let d=(bilinear(G.h,x,z)-G.sea-0.004)/0.012; if(G.rivSD&&bilinear(G.rivSD,x,z)<1.6){ const r=w3dRivSD(x,z); if(r<d) d=r; } return d>=0?0:W3D_BED*smooth(-d,0,0.2); }
function* w3dTiles(x0,y0,w,h,y,n,ppc,paint,paintRough,mat,put){ const T=w3d.T, an=w3d.R.capabilities.getMaxAnisotropy();
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){ const tx0=x0+w*i/n, ty0=y0+h*j/n, tw=w/n, th=h/n;
    const mk=(k,fn,srgb)=>{ const cv=document.createElement('canvas'); cv.width=Math.max(1,Math.round(tw*k)); cv.height=Math.max(1,Math.round(th*k)); const g=cv.getContext('2d'); g.imageSmoothingEnabled=true;
      fn(g,tx0,ty0,tw,th,cv.width/tw); const tx=new T.CanvasTexture(cv); tx.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace; tx.anisotropy=an; w3d.R.initTexture(w3dOnce(tx)); return tx; };
    const tx=mk(ppc,paint,true), rt=paintRough?mk(ppc/2,paintRough,false):null;
    const loc=tw<20; let hilly=false, wet=false; for(let b=ty0;b<=ty0+th&&!hilly;b+=1) for(let a=tx0;a<=tx0+tw;a+=1) if(w3dHt(a,b)>1e-4){ hilly=true; break; }
    if(loc) for(let b=ty0;b<=ty0+th&&!wet;b+=0.5) for(let a=tx0;a<=tx0+tw;a+=0.5) if(waterSD(a,b)<0.3){ wet=true; break; }
    const sg=wet?9:tw<20?2:1, shaped=hilly||wet, geo=shaped?new T.PlaneGeometry(tw,th,Math.min(128,Math.ceil(tw*sg)),Math.min(128,Math.ceil(th*sg))):new T.PlaneGeometry(tw,th);
    if(shaped){ const pa=geo.attributes.position; for(let v=0;v<pa.count;v++){ const px=tx0+tw/2+pa.getX(v), pz=ty0+th/2-pa.getY(v), hv=w3dHt(px,pz); if(hv>1e-4) pa.setZ(v,hv); else if(wet){ const dv=w3dDip(px,pz); if(dv<0) pa.setZ(v,dv); } } geo.computeVertexNormals();
      // on hills the slope is taken from the height field itself, so the shading runs unbroken from one piece of ground to the next
      if(hilly){ const na=geo.attributes.normal, e=0.5, Hq=(x,z)=>{ const h=w3dHt(x,z); return h>1e-4?h:0; }; for(let v=0;v<pa.count;v++){ if(pa.getZ(v)<=1e-4) continue; const px=tx0+tw/2+pa.getX(v), pz=ty0+th/2-pa.getY(v), hx=(Hq(px+e,pz)-Hq(px-e,pz))/(2*e), hz=(Hq(px,pz+e)-Hq(px,pz-e))/(2*e), l=Math.hypot(hx,hz,1); na.setXYZ(v,-hx/l,hz/l,1/l); } } }
    const m=new T.Mesh(geo,mat(tx,rt)); m.rotation.x=-Math.PI/2; m.position.set(tx0+tw/2,y,ty0+th/2); m.receiveShadow=true; put(m); yield; } }
// material settings for anything lying on the ground: it is left out where a cutting has been marked (see the mask in w3dBuild)
// Stencil bit 1 marks the cuttings; bit 2 marks where the sharp near ground has been drawn, so the coarse far ground (which is flat, and would
// otherwise lie over the river beds and shores the near ground models) is left out there.
function w3dCut(){ const T=w3d.T; return {stencilWrite:true,stencilFunc:T.NotEqualStencilFunc,stencilRef:1,stencilFuncMask:1,stencilWriteMask:0,stencilFail:T.KeepStencilOp,stencilZFail:T.KeepStencilOp,stencilZPass:T.KeepStencilOp}; }
function w3dCutNear(){ const T=w3d.T; return {stencilWrite:true,stencilFunc:T.NotEqualStencilFunc,stencilRef:3,stencilFuncMask:1,stencilWriteMask:2,stencilFail:T.KeepStencilOp,stencilZFail:T.KeepStencilOp,stencilZPass:T.ReplaceStencilOp}; }
// (bit 4: where the far ground has been drawn. Pushed back in depth as it is, at the horizon it is as far off as can be, the same as the sky, which is drawn after it and leaves it alone there.)
function w3dCutFar(){ const T=w3d.T; return {stencilWrite:true,stencilFunc:T.EqualStencilFunc,stencilRef:4,stencilFuncMask:3,stencilWriteMask:4,stencilFail:T.KeepStencilOp,stencilZFail:T.KeepStencilOp,stencilZPass:T.ReplaceStencilOp}; }
function w3dSee(m){ return m; }
/* Seeing the metro through the city, without making anything in the city transparent. The frame is drawn in layers:
   1. the whole scene as usual, every surface solid (the fast path);
   2. only what lies underground (trains, rails, tunnel floors, station halls, platforms) once more, into a texture
      of its own, with nothing in front of it;
   3. that texture laid over the picture at part strength, in a soft region round the watched train and its way ahead.
   The result is what you would get if everything between the camera and the metro (ground, streets, buildings,
   trees) were made the same degree transparent, but it costs one small extra pass and one blend, whatever stands
   in the way. */
/* What to draw this frame. The renderer leaves out a mesh that is wholly out of view, but in the shadow map it draws
   everything the sun shines on round the viewer, though most of those shadows fall behind the camera or off to the side.
   A thing's shadow lies somewhere along the sun's rays through it, between it and the ground, so if that whole stretch is
   outside the picture its shadow cannot be in it either and it is left out of the shadow map. Trains and cars are single
   meshes spread over the whole map: of those only the ones that can be seen, or whose shadow can, are handed over. */
function w3dPrep(own){ const T=w3d.T, S=w3d.S, cam=w3d.cam3, A=w3d.prep||(w3d.prep={F:new T.Frustum(),M:new T.Matrix4(),c:new T.Vector3()}), F=A.F, c=A.c, sun=w3d.sun, sha=sun.castShadow;
  S.matrixWorldAutoUpdate=false; S.updateMatrixWorld(); cam.updateMatrixWorld(); F.setFromProjectionMatrix(A.M.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)); const pl=F.planes;
  const D=[sun.target.position.x-sun.position.x,sun.target.position.y-sun.position.y,sun.target.position.z-sun.position.z], dl=Math.hypot(...D), lx=D[0]/dl, ly=D[1]/dl, lz=D[2]/dl, hl=Math.hypot(lx,lz), rx=-lz/hl, rz=lx/hl, ux=-rz*ly, uy=rz*lx-rx*lz, uz=rx*ly, tg=sun.target.position;
  const seen=(x,y,z,r)=>{ for(const p of pl) if(p.normal.x*x+p.normal.y*y+p.normal.z*z+p.constant<-r) return false; return true; };
  // (0.4: nothing that catches a shadow lies deeper than that; 0.06: the soft edge of a shadow reads a little beyond the point itself)
  const casts=(x,y,z,r)=>{ const t=Math.max(0,(y+r+0.4)/-ly), q=-r-0.06; for(const p of pl){ const d=p.normal.x*x+p.normal.y*y+p.normal.z*z+p.constant; if(d<q&&d+t*(p.normal.x*lx+p.normal.y*ly+p.normal.z*lz)<q) return false; } return true; };
  const inSun=(x,y,z,r)=>{ x-=tg.x; y-=tg.y; z-=tg.z; return Math.abs(x*rx+z*rz)<W3D_SH+r&&Math.abs(x*ux+y*uy+z*uz)<W3D_SH+r; };
  const want=(x,y,z,r)=>seen(x,y,z,r)||(sha&&inSun(x,y,z,r)&&casts(x,y,z,r));
  if(!w3d.reveal) for(const k of (w3d.local||[])) for(const o of (k.children.length?k.children:[k])){ const f=o.userData.far; if(!f) continue; const b=o.boundingSphere||(o.computeBoundingSphere(),o.boundingSphere); o.visible=Math.hypot(b.center.x-cam.position.x,b.center.z-cam.position.z)-b.radius<f; }
  w3dTreesTick(pl);
  const cp=cam.position, below=w3d.down, fog=S.fog?S.fog.far:1e9;
  // (a line with branches: also those of its trains, and of theirs, that run on the same track)
  let kin=null; if(own&&own.L._p3){ const R0=brRoot(own.L.own||own.L); if(lines.some(l=>l.br===R0.id)){ const Q=own.L._p3, a=polyAt(Q.pts,Q.cum,own.u), h=polyHead(Q.pts,Q.cum,own.u,0.1); kin=R0; own.x=a[0]; own.z=a[1]; own.y=w3dHAt(Q,own.u); own.hx=h[0]*own.sg; own.hy=h[1]*own.sg; } }
  const open=own&&own.o>0?[[...pdMid(own.L._p3,own.u,own.sg),own.o]]:[];
  for(const tr of (w3d.trains||[])){ if(!tr.L._p3) continue; let n=0, nf=0; const rel=w3dRel(tr.m); w3dRel(tr.f); for(let k=0;k<tr.n;k++){ const p=w3dTrainPos(tr,k);
      const y=w3dHAt(tr.L._p3,p.u), dd=dist(p.x,p.y,cp.x,cp.z), out=dd>(below?14:fog+0.5)||(y<-0.06&&!below&&dd>6)||!want(p.x,y+0.015,p.y,0.42);
      /* the timetable's own train where the watched one is: left out while it is near, but never taken away or put back while it is being looked at (unless the two would run into each other) */
      if(own&&(tr.L===own.L||kin&&lineKey(tr.L.own||tr.L)===kin.id)){ const lp=tr.L.loop?tr.L._p3.cum[tr.L._p3.cum.length-1]:1e9, d0=Math.abs(p.u-own.u), du=tr.L===own.L?p.dir===own.sg?Math.min(d0,lp-d0):9:(p.hx*own.hx+p.hy*own.hy>0.3&&Math.abs(y-own.y)<0.05?dist(p.x,p.y,own.x,own.z):9), H=tr.hid&&tr.hidOf===own.key?tr.hid:(tr.hidOf=own.key,tr.hid=[]); if(H[k]===undefined) H[k]=du<1.6; else if(H[k]){ if(du>1.6&&out) H[k]=false; } else if(du<1.6&&(out||du<0.66)) H[k]=true;      /* (0.66: as long as a train) */ if(H[k]) continue; }
      if(out) continue; if(dd>3.6) w3dSetCars(tr.f,nf++*W3D_CARS,tr.L,p.u,p.dir); else { pdCars(tr.m,n*W3D_CARS,p.o*p.dir*DRIVE); w3dSetCars(tr.m,n++*W3D_CARS,tr.L,p.u,p.dir); if(p.o>0) open.push([...pdMid(tr.L._p3,p.u,p.dir),p.o]); } } tr.m.count=n*W3D_CARS; tr.f.count=nf*W3D_CARS; tr.m.visible=n>0; tr.f.visible=nf>0; if(n) tr.m.instanceMatrix.needsUpdate=true; if(nf) tr.f.instanceMatrix.needsUpdate=true; }
  pdTick(open);
  const C=w3d.cars; if(C&&C.at){ const a=C.at, m=C.m, im=m.instanceMatrix.array, ic=m.instanceColor.array, rel=w3dRel(m); let n=0;
    for(let i=0;i<C.cars.length;i++){ const o=i*16; if(!a[o+15]||!want(a[o+12],a[o+13],a[o+14],0.03)) continue; for(let k=0;k<16;k++) im[n*16+k]=a[o+k]; im[n*16+12]-=rel[0]; im[n*16+14]-=rel[1]; for(let k=0;k<3;k++) ic[n*3+k]=C.col[i*3+k]; n++; }
    m.count=n; m.visible=n>0; if(n){ m.instanceMatrix.needsUpdate=true; m.instanceColor.needsUpdate=true; } } }
/* A material that is drawn both into the picture and into the underground's own texture would be set up again at every
   change from one to the other (the two differ in how colours are written), each time a frame. So the second has a twin. */
function w3dTwin(m){ if(m._twin) return m._twin; const c=m.clone(); c.onBeforeCompile=m.onBeforeCompile; c.customProgramCacheKey=m.customProgramCacheKey; m.addEventListener('dispose',()=>{ c.dispose(); m._twin=null; }); return m._twin=c; }
function w3dRender(){ w3d.R.setRenderTarget(null); w3dPane(); w3dRenderScene(); w3d.R.setScissorTest(false); }
/* At the window and in the cab two fifths of the picture lie behind the wall, the seats and the desk. What shows is a
   rectangle, and only that is coloured in (the frames on top of the rest can not be seen through). */
function w3dPane(){ const cab=!$('#cabFr').hidden; if(!cab&&$('#seatFr').hidden) return; const bw=w3d.bw, bh=w3d.bh, k=(cab?'c':'s')+bw+'|'+bh; let p=w3d.pane;
  if(!p||p.k!==k){ const e=$('#seatFr .sf-w'), q=cab?[bw*0.04,bh*0.0667,bw*0.92,bh*0.6767]:[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]; p=w3d.pane={k,x:Math.floor(q[0])-2,y:Math.floor(bh-q[1]-q[3])-2,w:Math.ceil(q[2])+5,h:Math.ceil(q[3])+5}; }
  if(p.w>9&&p.h>9){ w3d.R.setScissor(p.x,p.y,p.w,p.h); w3d.R.setScissorTest(true); } }
function w3dRenderScene(){ const T=w3d.T, R=w3d.R, cam=w3d.cam3, k=w3d.seeW||0; w3dDeep(w3d.down?'in':''); cam.layers.set(w3d.inside?3:0); R.render(w3d.S,cam); cam.layers.set(0); if(k<=0.001||!w3d.seeAt) return; w3dDeep('see');
  const bw=R.domElement.width, bh=R.domElement.height;
  if(!w3d.urt||w3d.urt.width!==bw||w3d.urt.height!==bh){ if(w3d.urt) w3d.urt.dispose(); w3d.urt=new T.WebGLRenderTarget(bw,bh,{type:T.HalfFloatType,samples:W3D_Q.samples,depthBuffer:true}); }
  if(!w3d.cq){ const m=new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{tU:{value:null},uM:{value:new T.Vector4()},uE:{value:new T.Vector4(1,0,1,1)},uK:{value:0}},
      vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader:`uniform sampler2D tU; uniform vec4 uM; uniform vec4 uE; uniform float uK; varying vec2 vUv;
        void main(){ vec4 c=texture2D(tU,vUv); if(c.a<0.004) discard; vec2 d=gl_FragCoord.xy-uM.xy; float r=length(vec2(dot(d,uE.xy)*uE.z,dot(d,vec2(-uE.y,uE.x))*uE.w));
          gl_FragColor=vec4(c.rgb/max(c.a,0.004),c.a*uK*(1.0-smoothstep(0.25,1.0,r)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}); const q=new T.Mesh(new T.PlaneGeometry(2,2),m); q.frustumCulled=false; const sc=new T.Scene(); sc.add(q); w3d.cq={sc,m,cam:new T.OrthographicCamera(-1,1,1,-1,0,1)}; }
  // 2. the underground alone
  const bg=w3d.S.background, fg=w3d.S.fog, au=R.shadowMap.autoUpdate, nu=R.shadowMap.needsUpdate; w3d.S.background=null; R.shadowMap.autoUpdate=false; R.shadowMap.needsUpdate=false;
  // A cutaway, so it reads as looking in, not as a picture pasted on: of the walls and roofs of tunnels and halls only
  // what lies behind their nearest surface is drawn (first their nearest depth alone, then everything deeper than it),
  // which leaves the far wall and takes away the roof and the wall on the camera's side; then floors, platforms and trains.
  const ac0=R.autoClear; R.autoClear=false; R.setRenderTarget(w3d.urt); R.setClearColor(0x000000,0); R.clear();
  const sw=[]; for(const o of w3d.S.children) if(o.isMesh&&(o.layers.mask&6)&&!Array.isArray(o.material)){ sw.push(o,o.material); o.material=w3dTwin(o.material); }
  const shell=(w3d.shellM||[]).map(w3dTwin);
  if(!w3d.preM) w3d.preM=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
  cam.layers.set(2); w3d.S.overrideMaterial=w3d.preM; R.render(w3d.S,cam); w3d.S.overrideMaterial=null;
  for(const m of shell){ m.depthFunc=T.GreaterDepth; m.depthWrite=false; } R.render(w3d.S,cam);
  R.clearDepth(); cam.layers.set(1); R.render(w3d.S,cam); cam.layers.set(0); for(let i=0;i<sw.length;i+=2) sw[i].material=sw[i+1]; R.setRenderTarget(null); R.autoClear=ac0; w3d.S.background=bg; R.shadowMap.autoUpdate=au; R.shadowMap.needsUpdate=nu;
  // 3. laid over the picture, round the train and along its route
  const [x,yT,z,u3,sg,P3,len3]=w3d.seeAt, v=w3d.seeV||(w3d.seeV=new T.Vector3()), at=u=>{ const uu=clamp(u,0,len3), p=polyAt(P3.pts,P3.cum,uu); v.set(p[0],w3dHAt(P3,uu)+0.014,p[1]).project(cam); return v.z>1||v.z<-1||Math.abs(v.x)>4||Math.abs(v.y)>4?null:[(v.x+1)/2*bw,(v.y+1)/2*bh]; };
  const sm=at(u3)||[bw/2,bh/2]; let s0=null, s1=null; for(const d of [0.55,0.3,0.1]) if((s0=at(u3-sg*d))) break; for(const d of [1.25,0.9,0.6,0.3]) if((s1=at(u3+sg*d))) break; s0=s0||sm; s1=s1||sm;
  let dx=s1[0]-s0[0], dy=s1[1]-s0[1]; const L=Math.hypot(dx,dy)||1; dx/=L; dy/=L; const la=clamp(L/2+bh*0.1,bh*0.2,bh*0.6), sb=clamp(la*0.62,bh*0.17,bh*0.3), tg=[(s0[0]+s1[0])/2,(s0[1]+s1[1])/2,dx,dy,la,sb];
  let S=w3d.seeS; if(!S) S=w3d.seeS=tg; else { if(S[2]*tg[2]+S[3]*tg[3]<0){ tg[2]=-tg[2]; tg[3]=-tg[3]; } const f=Math.min(1,(w3d.seeDt||0.016)*7); for(let i=0;i<6;i++) S[i]+=(tg[i]-S[i])*f; }
  const al=Math.hypot(S[2],S[3])||1, U=w3d.cq.m.uniforms; U.tU.value=w3d.urt.texture; U.uM.value.set(S[0],S[1],0,0); U.uE.value.set(S[2]/al,S[3]/al,1/S[4],1/S[5]); U.uK.value=0.66*k;      /* the city in front keeps a third of its strength: the underground is seen through it, not instead of it */
  const ac=R.autoClear; R.autoClear=false; R.render(w3d.cq.sc,w3d.cq.cam); R.autoClear=ac; }
function w3dTrash(list){ if(list&&list.length){ for(const m of list) m.visible=false; (w3d.trash||(w3d.trash=[])).push(...list); } }      // (out of the picture at once: replaced land would otherwise be drawn under the new until its turn came)
// old pieces are let go a few a frame, not all on the frame they are replaced: for a millisecond, or longer while the view is veiled anyway
function w3dEmpty(){ const l=w3d.trash; if(!l||!l.length) return; const t0=performance.now(), ms=w3d.veil?8:1; let i=0; while(i<l.length&&(i<3||performance.now()-t0<ms)){ w3dClear(l.slice(i,i+3)); i+=3; } l.splice(0,i); }

// ---- everything that only changes with the network or the year
function w3dBuild(){
  const T=w3d.T, dark=w3dDark(), gs=G.stage+'|'+dark+'|'+G.seed+'|'+W3D_Q.px, sig=netVersion+'|'+gs+'|'+(w3d.cutYear||0)+'|'+LANG+'|'+(bldFreeze&&w3d.pjSig!=null?w3d.pjSig:(w3d.pjSig=(G.projects||[]).map(p=>p.done?1:0).join('')+'|'+airTermKey()+'|'+(G.fac2||[]).length)); if(sig===w3d.sig) return; w3d.sig=sig; w3dClear(w3d.objs); w3dTextures();
  if(gs!==w3d.gSig&&w3d.cars){ w3dTrash(w3d.cars.all); w3d.cars=null; }
  // the land only when the map itself changes (a new city, a bigger map, the theme); new streets are drawn in later, in the background
  if(gs!==w3d.gSig){ w3d.gSig=gs; if(w3d.gj) w3d.gj=null; w3d.gRn=G.rn?G.rn.ver:0; w3d.gAt=performance.now(); w3d.gj={it:w3dGroundGen(),tag:"ground"}; w3dRun(w3d.gj,Infinity); w3d.gj=null; w3d.bc=null; }
  { const k0=w3d.tK; w3dTerrain(); if(k0&&k0!==w3d.tK&&!w3d.gj){ w3d.gAt=performance.now(); w3d.gj={it:w3dGroundGen(),tag:"ground"}; } }
  // sky, haze and light: a clear late morning, or dusk in the dark theme
  const sky=document.createElement('canvas'); sky.width=2; sky.height=256; { const g=sky.getContext('2d'), gr=g.createLinearGradient(0,0,0,256);
    if(dark){ gr.addColorStop(0,'#0b1430'); gr.addColorStop(0.55,'#2c3460'); gr.addColorStop(0.8,'#b5657a'); gr.addColorStop(1,'#f0a66a'); } else { gr.addColorStop(0,'#5d97d4'); gr.addColorStop(0.55,'#a9cbe9'); gr.addColorStop(1,'#e9f0f2'); } g.fillStyle=gr; g.fillRect(0,0,2,256); }
  const st=new T.CanvasTexture(sky); st.colorSpace=T.SRGBColorSpace; const hz=dark?0x8a6a7e:0xdfe9ee; w3d.S.fog=new T.Fog(hz,3,dark?16:W3D_Q.fog);
  w3d.sun.color.set(0xffefd9); w3d.sun.intensity=2.9; w3d.hemi.intensity=0.42; w3d.hemi.color.set(0xdde8f5); w3d.hemi.groundColor.set(0x9da087);
  // the sky lights the city too: an environment map made from the same sky, so walls in shade and glass are never black
  if(!w3d.env){ const pm=new T.PMREMGenerator(w3d.R), es=new T.Scene(), sm=new T.MeshBasicMaterial({map:st,side:T.BackSide,color:0xa0a0a0}); es.add(new T.Mesh(new T.SphereGeometry(10,32,16),sm));
    const gm=new T.Mesh(new T.CircleGeometry(10,32),new T.MeshBasicMaterial({color:0x6d695f})); gm.rotation.x=-Math.PI/2; gm.position.y=-0.6; es.add(gm); w3d.env=pm.fromScene(es,0.03).texture; pm.dispose(); sm.dispose(); }
  st.dispose();
  w3d.S.environment=w3d.env;
  // the sky itself: a dome that travels with the camera, blue deepening overhead, haze at the horizon, a glow round the sun
  // and clouds drifting on the wind (a few layers of soft noise, flattened towards the horizon)
  if(!w3d.sky){ const sm=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,stencilWrite:true,stencilFunc:T.NotEqualStencilFunc,stencilRef:4,stencilFuncMask:4,stencilWriteMask:0,uniforms:{uT:{value:0},uSun:{value:new T.Vector3(-8,14,10).normalize()},uNight:W3D_NIGHT},
      vertexShader:'varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.0)).xyww; }',
      fragmentShader:`varying vec3 vD; uniform float uT; uniform vec3 uSun; uniform float uNight;
        float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+vec2(17.0,9.0); a*=0.5; } return s; }
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.0);
          vec3 col=mix(vec3(0.87,0.92,0.95),vec3(0.30,0.53,0.84),pow(y,0.55));
          float sd=max(dot(d,uSun),0.0); col+=vec3(1.0,0.93,0.78)*(pow(sd,300.0)*1.5+pow(sd,12.0)*0.12);
          if(d.y>0.012){ vec2 uv=d.xz/(d.y+0.18)*1.5+vec2(uT*0.008,uT*0.003); float c=fbm(uv), c2=fbm(uv*2.3+vec2(4.0,-uT*0.006));
            float cov=smoothstep(0.50,0.72,c*0.75+c2*0.25), lit=0.82+0.18*smoothstep(0.45,0.8,fbm(uv+uSun.xz*0.25));
            col=mix(col,vec3(1.0,0.99,0.97)*lit,cov*smoothstep(0.012,0.14,d.y)*0.92); }
          // dusk and night: the sky goes to a deep blue with an afterglow low down, then stars
          float nn=uNight; vec3 dusk=mix(vec3(0.98,0.56,0.32),vec3(0.16,0.2,0.42),smoothstep(0.0,0.35,y)); col=mix(col,dusk,smoothstep(0.0,0.45,nn)*(1.0-smoothstep(0.55,1.0,nn)));
          col=mix(col,mix(vec3(0.07,0.09,0.18),vec3(0.015,0.02,0.05),pow(y,0.5)),smoothstep(0.45,1.0,nn));
          if(nn>0.5&&d.y>0.05){ vec2 sp=floor(d.xz/(d.y+0.3)*260.0); float st=step(0.9975,h2(sp)); col+=vec3(st)*smoothstep(0.6,1.0,nn)*0.9; }
          gl_FragColor=vec4(col,1.0); }`});
    w3d.sky=new T.Mesh(new T.SphereGeometry(55,32,16),sm); w3d.sky.renderOrder=1e6;      /* last of the solid things and as far off as can be, so its clouds are only worked out where nothing stands in front of them */ w3d.sky.frustumCulled=false; w3d.sky.userData.keepSky=true; }
  if(!w3d.sky.parent) w3d.S.add(w3d.sky);
  // lines that share a stretch run side by side, the way the map draws them
  const pl=stPlan(), groups=new Map(), kk=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  const parts=new Map(); for(const L of lines){ if(L.stops.length<2) continue; const v=[]; parts.set(L,v); for(let i=0;i<segCount(L);i++) for(const q of pl.cut(L,i,st3Way(L,i))){ const k=kk(q[0],q[1]); q.id=L.id; v.push(q); if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(q); } }
  for(const g of groups.values()) for(let i=1;i<g.length;i++) for(let j=0;j<i;j++) g[i][2]=sameWay(g[i][2],g[j][2]);
  for(const L of lines){ if(L.stops.length<2) continue; let P=[], u=0; const eU=[0], eV=[];      /* (eU, eV: how far along it each stop is, and each station that it only runs past) */
    for(const [a,b,p0,o] of parts.get(L)){ const gq=groups.get(kk(a,b)).map(q=>q.id), [o0,o1]=gq.length<2?[0,0]:stLane(L,a,b,gq).map(r=>(r-(gq.length-1)/2)*(DECK*2+0.012)*(a>b?-1:1)), pp=laneShift(p0,o0,o1);
      for(let j=P.length?1:0;j<pp.length;j++){ const q=P[P.length-1]; if(q) u+=dist(q[0],q[1],pp[j][0],pp[j][1]); P.push(pp[j]); } if(o) eV.push({o,u}); else eU.push(u); }
    P=densify(P,0.4); const cum=[0]; for(let i=1;i<P.length;i++) cum.push(cum[i-1]+dist(P[i-1][0],P[i-1][1],P[i][0],P[i][1]));
    // the track's height all along: on the viaduct, down the ramp, in the tunnel
    const lv=lineLevels(L); let k=0; const Y=cum.map(u=>{ while(k<eU.length-2&&u>eU[k+1]) k++; return TRK+(UGY-TRK)*levelDep(lv,lerp(lv.sU[k],lv.sU[k+1],(u-eU[k])/((eU[k+1]-eU[k])||1))); }); L._p3={pts:P,cum,Y,eU,eV,loop:!!L.loop}; }
  for(const S of trainLines()) if(S.own&&S.own._p3) S.own._p3.jn=S;      /* a branch some of its line's trains run onto: at the junction it uses the line's platforms and track (22-junctions3d) */
  // viaducts: concrete deck and parapets, a band in the line colour, rails, piers, masts and overhead wires;
  // tunnels: a lit concrete tube; where the two meet, a portal
  const concrete=new T.MeshStandardMaterial({color:dark?0x77767a:0xc4c1ba,roughness:0.85}), tkM=w3dTkMats();
  const hillM=new T.MeshStandardMaterial({color:0xb5b1a8,roughness:0.9,side:T.DoubleSide}), piers=[], masts=[], wire=[], cuts=[], tubes=[], portals=[], heads=[], via=[], slab=[], stops=[], trainM=w3d.trainM||(w3d.trainM=w3dVehMat({roughness:0.32,metalness:0.35},true)); w3d.deep=[]; w3d.sides=[]; w3d.openings=[]; w3d.nearAt=null; w3d.pierPts=[]; w3d.trains=[]; w3d.portals=portals;
  const o3=(pc,off)=>offsetPts(pc,off).map((q,i)=>[q[0],q[1],pc[i][2]]);
  for(const L of lines) if(L.stops.length>=2) w3dStopsOn(L);
  w3dStationPlan(); for(const L of lines) if(L.stops.length>=2) w3dStopsOn(L); jnLay(); w3dLevelPlan(); for(const L of lines) if(L.stops.length>=2) w3dEase(L._p3); jnY();
  for(const L of lines){ if(L.stops.length<2) continue; const P=L._p3, J=P.j, from=J?J.ud:-9, len=P.cum[P.cum.length-1], lc=new T.Color(lineColor(L));
    // inside a mountain: wherever the ground is really raised, and stands as high as the track, the line is in a tunnel bored through it (level ground is not a hill: there the line goes down through an open cutting)
    const Hl=P.hill=P.pts.map((q,i)=>{ const h=w3dHt(q[0],q[1]); return h>0.03&&h>P.Y[i]-0.02; }); { const n=Hl.length; for(let i=0;i<n;i++) if(Hl[i]) for(const u of P.sU) if(Math.abs(P.cum[i]-u)<W3D_PLAT/2+0.1) Hl[i]=false; }
    const spans=J?ok=>w3dMinus(w3dSpans(P,ok),[[-9,from]]):ok=>w3dSpans(P,ok);      /* (of a branch, only what is not its line's) */
    const above=spans((y,i)=>y>0.003&&!Hl[i]), cutS=spans((y,i)=>y<=0.006&&y>-0.05&&!Hl[i]), below=spans((y,i)=>y<-0.05||Hl[i]), hillS=spans((y,i)=>Hl[i]&&y>=-0.05);
    for(const [a,b,o] of jnSplit(hillS,P.jt)){ const sg=w3dTube(w3dPart(P,a,b),TUN_W+0.005,TUN_H+0.006,jnTube(o)); sg.computeVertexNormals(); const sh=w3dAdd(new T.Mesh(sg,hillM)); sh.castShadow=true; sh.receiveShadow=true; }
    for(const [a,b] of hillS) for(const [u,sg] of [[a,-1],[b,1]]){ if(u<0.2||u>len-0.2||J&&u<J.ut) continue; const q=polyAt(P.pts,P.cum,u), h=polyHead(P.pts,P.cum,u,0.3); portals.push([q[0],q[1],Math.atan2(h[1],h[0]),w3dHAt(P,u),TUN_W,TUN_H]); }
    const  stCut=(under)=>P.sU.filter(u=>(w3dHAt(P,u)<0)===under).map(u=>[u-W3D_PLAT/2-0.03,u+W3D_PLAT/2+0.03]);
    w3dStops(P,L,(x,z,a,y)=>{ const m=new T.Matrix4().makeRotationY(-a).setPosition(x,y,z); for(const q of tkStop()){ q.m=m.clone().multiply(q.m); q.un=y<-0.03; stops.push(q); } });
    // the viaduct, its parapets (they stop at the stations, where the platforms take their place), and the painted track: ballast in the open, a slab in the tunnels, better lit where there are platforms
    w3dVia(P,above,jnSplit(w3dMinus(above,stCut(false)),P.jv),lineColor(L),via);
    for(const [a,b] of spans((y,i)=>y>=-0.05&&!Hl[i])) jnBed(P,a,b,'bed',undefined,0,via);
    for(const [a,b] of below){ for(const [p,q] of w3dMinus([[a,b]],stCut(true))) jnBed(P,p,q,'slab',0x8d8d92,-0.0002,slab); for(const [p,q] of stCut(true)) if(q>a+0.05&&p<b) slab.push(w3dBed(P,Math.max(a,p-0.02),Math.min(b,q+0.02),'slab',0xe4e2dc,-0.0001)); }
    for(const [a,b] of [...cutS,...hillS]) for(let u=a;u<=b+0.3;u+=0.4){ const q=polyAt(P.pts,P.cum,Math.min(u,b)); w3d.openings.push([q[0],q[1]]); }
    for(const [a,b,o] of jnSplit(w3dMinus(cutS,below),P.jt)){ cuts.push(w3dPart(P,a,b)); w3dWalls(P,a,b,via,o); }
    // over the mouth of the tunnel, a beam from its roof to just above the ground
    for(const [a,b] of below) for(const [u,s] of [[a,-1],[b,1]]){ if(u<0.05||u>len-0.05) continue; const y=w3dHAt(P,u), i=clamp(trainSeg(P.cum,u),0,P.pts.length-1); if(y<-0.053||Hl[i]) continue; const q=polyAt(P.pts,P.cum,u), h=polyHead(P.pts,P.cum,u,0.05), yb=y+TUN_H-0.002; heads.push([q[0]-h[0]*s*0.004,q[1]-h[1]*s*0.004,Math.atan2(h[1],h[0]),yb,Math.max(Math.max(0,w3dHt(q[0],q[1]))+0.011,yb+0.006)]); }
    for(const [a,b,o] of jnSplit(w3dMinus(below,stCut(true)),P.jt)){ const pc=w3dPart(P,a,b); pc.o=o; if(J&&b<=J.ut+0.02){ pc.in=1; for(const q of pc) q[2]-=0.0004; } tubes.push(pc); }
    const pts=P.pts; let accM=0, accP=1; for(let i=1;i<pts.length;i++){ const d=dist(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1]); accM+=d; accP+=d; if(J&&P.cum[i]<J.us+0.04) continue;      /* there it stands on its line's piers */
      const a=Math.atan2(pts[i][1]-pts[i-1][1],pts[i][0]-pts[i-1][0]), y=P.Y[i]; if(Hl[i]||Hl[i-1]) continue;
      if(y>0.02&&accP>=0.3){ accP=0; // a pier never stands in a roadway: it is moved along the viaduct to the nearest clear spot, or that span simply runs longer
        const ca=Math.cos(a), sa=Math.sin(a), clear=(x,z)=>!w3dOnRoad(x,z,0.014)&&!w3dOnRoad(x-sa*0.012,z+ca*0.012,0.006)&&!w3dOnRoad(x+sa*0.012,z-ca*0.012,0.006)&&railDist(x,z)>0.06&&railDist(x-sa*0.012,z+ca*0.012)>0.05&&railDist(x+sa*0.012,z-ca*0.012)>0.05;      /* nor on the railway's tracks */ for(const o of [0,-0.08,0.08,-0.16,0.16,-0.24,0.24]){ const px=pts[i][0]+ca*o, pz=pts[i][1]+sa*o; if(clear(px,pz)){ piers.push([px,pz,a,y/TRK]); w3d.pierPts.push([px,pz,1]); break; } } }
      if(y>0.004){ if(accM>=0.33&&!(P.jv&&P.jv.some(z=>P.cum[i]>z[0]-0.1&&P.cum[i]<z[1]+0.1))&&!stations.some(s=>{ const [sx,sy]=st3(s); return Math.abs(sx-pts[i][0])<0.35&&Math.abs(sy-pts[i][1])<0.35&&dist(sx,sy,pts[i][0],pts[i][1])<0.35; })){ accM=0; masts.push([pts[i][0],pts[i][1],a,y-TRK]); } } }
    // a contact wire and its catenary over each of the two tracks; under a station's roof the two draw close together and pass beneath it
    for(const [a,b] of above){ const U=[a,b]; for(const c of P.cum) if(c>a&&c<b) U.push(c); for(const u of P.sU) for(const e of [-0.6,-0.4,0.4,0.6]) if(u+e>a&&u+e<b) U.push(u+e); U.sort((p,q)=>p-q); let p0=null; for(const u of U){ const q=polyAt(P.pts,P.cum,u), h=polyHead(P.pts,P.cum,u,0.05), y=w3dHAt(P,u), nr=P.sU.some(v=>Math.abs(v-u)<0.45), p=[q[0],y,q[1],-h[1],h[0],nr?0.0342:0.036,nr?0.0353:0.0435]; if(y<=0.004){ p0=null; continue; } if(p0) for(const o of [W3D_TO,-W3D_TO]) for(const k of [5,6]) wire.push(p0[0]+p0[3]*o,p0[1]+p0[k],p0[2]+p0[4]*o,p[0]+p[3]*o,p[1]+p[k],p[2]+p[4]*o); p0=p; } }
    }
  // trains: five cars that each follow the track, silver bodies, a band in the line colour, dark window strip and car ends
  jnTracks(); for(const L of trainLines()){ if(L.stops.length<2||!L._p3) continue; const mate=L.own&&w3d.trains.find(q=>q.L===L.root);      /* (the trains of a branch are the line's own) */
    const lcs=lineColor(L), parts=[], CAR=W3D_CAR;
    /* (each layer stands 0.0002 or so, 3 cm, proud of the one beneath: closer than that they flicker through one another) */
    parts.push(w3dBox(CAR,0.0196,0.019,0,0.0142,0,0xe7eaee),w3dBox(CAR*0.98,0.0032,0.0194,0,0.0075,0,lcs),w3dBox(CAR*0.9,0.0075,0.0194,0,0.0155,0,0x3a4856),w3dBox(CAR*0.9,0.0012,0.0198,0,0.0186,0,0x6f8394),w3dBox(CAR*0.96,0.002,0.016,0,0.0249,0,0xb9bec5),w3dBox(CAR*0.5,0.003,0.008,0,0.0263,0,0x9aa0a8));
    for(const dx of W3D_DOORS){ const X=dx*CAR, put=(p,l)=>{ p.leaf=l; parts.push(p); };      /* four doors a side: two leaves with a window each, and behind them what is seen of the inside when they stand open: the floor, the far wall with the windows of the door there, the lamps */
      put(w3dPlate(0.0093,0.0070,0.02006,X,0.0084,0,0x7b7f84),2); put(w3dPlate(0.0093,0.0055,0.02006,X,0.01465,0,0xe6ddcb),2); put(w3dPlate(0.0093,0.0024,0.02006,X,0.0186,0,0xfffaf0),2); for(const s of [-1,1]) put(w3dPlate(0.0016,0.0030,0.02040,X+s*0.0011,0.0151,0,0x2b3743),2);
      for(const s of [-1,1]){ put(w3dBox(0.00475,0.0153,0.02076,X+s*0.002375,0.0124,0,0xcfd4da),s*0.0044); put(w3dPlate(0.0033,0.0065,0.02110,X+s*0.0024,0.0158,0,0x3a4856),s*0.0044); } }
    parts.push(w3dBox(CAR*0.36,0.0022,0.0150,0,0.0033,0,0x34383e)); for(const e of [-1,1]) parts.push(w3dBox(0.0175,0.0022,0.0148,e*CAR*0.34,0.0031,0,0x25282d));      /* what hangs beneath the floor, and the bogies */
    for(const e of [-1,1]) parts.push(w3dBox(0.003,0.011,0.015,e*(CAR/2+0.0004),0.0148,0,0x1d2530),w3dBox(0.0034,0.0022,0.0154,e*(CAR/2+0.0004),0.0068,0,lcs),w3dBox(0.0012,0.0018,0.003,e*(CAR/2+0.0022),0.0052,0.0055,0xfff3c4),w3dBox(0.0012,0.0018,0.003,e*(CAR/2+0.0022),0.0052,-0.0055,0xfff3c4));
    const leaves=(g,P)=>{ const a=new Float32Array(g.attributes.position.count); let o=0; for(const p of P){ const n=(p.g.index||p.g.attributes.position).count; if(p.leaf) a.fill(p.leaf,o,o+n); o+=n; } g.setAttribute('aLeaf',new T.BufferAttribute(a,1)); return g; }, farP=[w3dBox(CAR,0.0216,0.019,0,0.0134,0,0xdfe3e7),w3dBox(CAR*0.98,0.0032,0.0200,0,0.0075,0,lcs),w3dBox(CAR*0.9,0.0075,0.0200,0,0.0155,0,0x3a4856)], shut=m=>{ m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(m.count*3),3); return m; };
    const tg=mate?mate.geo:leaves(w3dMerge(parts,1.5e-4),parts), tmat=trainM, nT=L.own?L._p3.sv.n:trainAt(L,0).n, tm=shut(new T.InstancedMesh(tg,tmat,nT*W3D_CARS));
    // the same cars from further off: the body, its stripe and its windows (a tenth of the triangles)
    const tf=shut(new T.InstancedMesh(mate?mate.f.geometry:leaves(w3dMerge(farP),farP),tmat,nT*W3D_CARS)); tf.frustumCulled=false; tf.layers.enable(1); tf.layers.enable(3); w3dAdd(tf);
    tm.castShadow=true; tm.frustumCulled=false; tm.layers.enable(1); tm.layers.enable(3); w3dAdd(tm); w3d.trains.push({L,m:tm,f:tf,n:nT,geo:tg}); }
  for(const q of portals) w3d.openings.push([q[0],q[1]]);
  // every line's viaduct and track as one mesh, cut up by area
  if(via.length){ const m=new T.Mesh(w3dJoin(via),tkM.via); m.castShadow=true; m.receiveShadow=true; w3dAddCut(m); }
  if(slab.length){ const m=new T.Mesh(w3dJoin(slab),tkM.slab); m.layers.enable(1); w3dAddCut(m,true); }
  if(piers.length){ const pg=w3dMerge([{g:new T.CylinderGeometry(0.0075,0.009,TRK-0.014,10),m:new T.Matrix4().makeTranslation(0,(TRK-0.014)/2,0),c:dark?0x77767a:0xbdb9b1},{g:new T.CylinderGeometry(0.011,0.011,0.066,10),m:new T.Matrix4().makeTranslation(0,-0.0335,0),c:0xa9a59c},w3dBox(0.014,0.006,DECK*1.8,0,TRK-0.017,0,dark?0x77767a:0xbdb9b1)]);
    const pm=new T.InstancedMesh(pg,new T.MeshStandardMaterial({vertexColors:true,roughness:0.9}),piers.length), M=new T.Matrix4(), Q=new T.Quaternion(), up=new T.Vector3(0,1,0), V=new T.Vector3(), Sc=new T.Vector3();
    piers.forEach((p,i)=>{ Q.setFromAxisAngle(up,-p[2]); M.compose(V.set(p[0],0,p[1]),Q,Sc.set(1,p[3],1)); pm.setMatrixAt(i,M); }); pm.castShadow=true; pm.receiveShadow=true; w3dAddCut(pm); }
  if(masts.length){ const mg=w3dMerge([{g:new T.CylinderGeometry(0.0007,0.0008,0.05,6),m:new T.Matrix4().makeTranslation(0,TRK+0.025,0),c:0x9aa0a8},w3dBox(0.0008,0.0008,0.030,0,TRK+0.0455,0,0x9aa0a8),...[-1,1].flatMap(e=>[w3dBox(0.0005,0.0100,0.0005,0,TRK+0.0405,e*0.0146,0x9aa0a8),w3dBox(0.0005,0.0005,0.0042,0,TRK+0.0366,e*0.0126,0x9aa0a8)]),w3dBox(0.0016,0.0022,0.0016,0,TRK+0.0011,0,0x8d9298)]);      /* it stands between the two tracks with an arm over each, so nothing flashes past the windows, which look outwards */
    const mm=new T.InstancedMesh(mg,new T.MeshStandardMaterial({vertexColors:true,roughness:0.5,metalness:0.5}),masts.length), M=new T.Matrix4(), Q=new T.Quaternion(), up=new T.Vector3(0,1,0), V=new T.Vector3(), one=new T.Vector3(1,1,1);
    masts.forEach((p,i)=>{ Q.setFromAxisAngle(up,-p[2]); M.compose(V.set(p[0],p[3],p[1]),Q,one); mm.setMatrixAt(i,M); }); mm.castShadow=true; w3dAddCut(mm); }
  if(wire.length){ const wg=new T.BufferGeometry(); wg.setAttribute('position',new T.Float32BufferAttribute(wire,3)); w3dAdd(new T.LineSegments(wg,new T.LineBasicMaterial({color:0x33363b,transparent:true,opacity:0.7}))); }
  // open cuttings where the track sinks below the street: the ground is masked out over them (stencil), and a concrete
  // trough with low parapets carries the track down to the tunnel mouth
  for(const pc of cuts){ const flat=pc.map(q=>[q[0],q[1],TRK+Math.max(0,w3dHt(q[0],q[1]))]), mk=new T.Mesh(w3dRibbon(flat,TUN_W+0.0010,0.0016,0.0038),new T.MeshBasicMaterial({/* (as thick as all the layers of the ground together, and seen from beneath, too: a thin sheet failed whenever the eye passed level with the ground) */side:T.DoubleSide,colorWrite:false,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:T.AlwaysStencilFunc,stencilFail:T.ReplaceStencilOp,stencilZFail:T.ReplaceStencilOp,stencilZPass:T.ReplaceStencilOp}));
    mk.renderOrder=-10; w3dAdd(mk); }
  w3d.ep=null; if(tubes.length){ const ep=w3d.ep=new T.Mesh(new T.PlaneGeometry(24,24,24,24),/* (in small squares that keep with the camera: one sheet as large as the map, passing close over the eye, comes out at the wrong depth and covers what stands in front of it) */new T.MeshBasicMaterial({color:0x17181b,fog:false,...w3dCut()})); ep.rotation.x=Math.PI/2; ep.position.y=-0.0015; ep.visible=false; w3dAdd(ep); }
  // tunnel mouths in a hillside: a concrete frame round the bore, wing walls holding the slope back
  { const rl=railV(), B0=G.bounds; for(let i=1;i<rl.length;i++){ if(rl[i][0]<B0[0]-3||rl[i][0]>B0[2]+3||rl[i][1]<B0[1]-3||rl[i][1]>B0[3]+3) continue; const h0=w3dHt(rl[i-1][0],rl[i-1][1])>0.045, h1=w3dHt(rl[i][0],rl[i][1])>0.045; if(h0!==h1) portals.push([rl[i][0],rl[i][1],Math.atan2(rl[i][1]-rl[i-1][1],rl[i][0]-rl[i-1][0]),0.002,0.042,0.05]); } }
  if(portals.length||heads.length){ const pp=[]; for(const [x,z,a,y0,y1] of heads){ const q=w3dBox(0.008,y1-y0,2*TUN_W+0.006,0,(y0+y1)/2,0,0xbdb9b0); q.m=new T.Matrix4().makeTranslation(x,0,z).multiply(new T.Matrix4().makeRotationY(-a)).multiply(q.m); pp.push(q); } for(const [x,z,a,y,hw,hh] of portals){ const Fm=new T.Matrix4().makeTranslation(x,y,z).multiply(new T.Matrix4().makeRotationY(-a)), B=(w,h,d,lx,ly,lz,c)=>{ const q=w3dBox(w,h,d,lx,ly,lz,c); q.m=Fm.clone().multiply(q.m); pp.push(q); };
      B(0.02,0.012,2*hw+0.03,0,hh+0.005,0,0xb5b1a8); for(const e of [-1,1]){ B(0.02,hh+0.012,0.012,0,(hh+0.012)/2-0.001,e*(hw+0.007),0xb5b1a8); B(0.012,hh*0.8,0.05,0,hh*0.4,e*(hw+0.036),0xa7a39a); } B(0.021,0.004,2*hw+0.036,0,hh+0.013,0,0x8f8b82); }
    const pm=w3dAdd(new T.Mesh(w3dMerge(pp),new T.MeshStandardMaterial({vertexColors:true,roughness:0.9}))); pm.castShadow=true; pm.receiveShadow=true; }
  w3d.shellM=[];      /* materials of tunnel and hall walls and roofs: drawn specially when the underground is looked into (w3dRender) */
  if(tubes.length){ w3dTunnelTex(); const tm=w3dSee(w3dSmearU(new T.MeshBasicMaterial({map:w3d.tunTex,vertexColors:true,side:T.DoubleSide,fog:false}))); const tmS=w3dSmearU(tm.clone()); w3d.shellM.push(tmS); { const m=new T.Mesh(w3dJoin(tubes.map(pc=>w3dTube(pc,TUN_W,TUN_H,[0]))),tm), sh=new T.Mesh(w3dJoin(tubes.map(pc=>w3dTube(pc,TUN_W,pc.in?TUN_H+0.0008:TUN_H,jnTube(pc.o)))),tmS); m.layers.enable(1); sh.layers.enable(2); w3dAddCut(m,true); w3dAddCut(sh,true); }
    // deep earth under everything, seen through the thinned ground round a train underground
    const B=G.bounds, ef=new T.Mesh(new T.PlaneGeometry(B[2]-B[0]+40,B[3]-B[1]+40),new T.MeshBasicMaterial({color:0x4d463d,fog:false})); ef.rotation.x=-Math.PI/2; ef.position.set((B[0]+B[2])/2,-0.33,(B[1]+B[3])/2);      /* below the deepest passages */ w3dAdd(ef); }
  // stations: platforms beside the outermost tracks, a canopy over all of them with the line colours on its edge,
  // columns, name boards, benches and a concourse under the viaduct; lines running side by side share one station.
  // Underground the same platforms stand in a lit hall, with an entrance pavilion on the street above.
  { const stB=w3dBoxes(), passQ=[], parts=[], uparts=[], hall=[], hallX=[], spots=[], plats=[], signs=[], hubOf=k=>(w3d.hubs||[]).some(q=>q.cx===k); w3d.plats=plats; for(const q of stops) (q.un?uparts:parts).push(q); w3dLandmarks(parts,spots,signs); const pl=0xbdbab3, cano=0xeeeeea, col=0xa9b0b9, glass=0x9fb4c2, wall=0xd9d5cc; w3d.stY=new Map();
    // an interchange with platforms above ground is entered there: its platforms below ground reach the elevated station by passage
    for(const st of stations){ const cxI=w3d.stCx&&w3d.stCx.get(st.id); if(!cxI||cxI.n<2||hubOf(cxI.k)) continue; for(const L of lines){ const P=L._p3; if(L.stops.length<2||!P||!P.sU) continue; const k=L.stops.indexOf(st.id); if(k<0||!k&&P.jn) continue; const u=P.sU[k]; if(w3dHAt(P,u)>0.02){ const q=polyAt(P.pts,P.cum,u); (w3d.hubs||(w3d.hubs=[])).push({x:q[0],y:q[1],r:3,cx:cxI.k,elev:1}); break; } } }
    for(const st of stations){ const here=[]; for(const L of lines){ if(L.stops.length<2||!L._p3||!L._p3.sU) continue; const k=L.stops.indexOf(st.id); if(k<0||!k&&L._p3.jn) continue; const u=L._p3.sU[k], p=polyAt(L._p3.pts,L._p3.cum,u), h=polyHead(L._p3.pts,L._p3.cum,u,0.2); here.push({L,p,h,y:w3dHAt(L._p3,u)}); }
      const cxP=(w3d.stCx&&w3d.stCx.get(st.id)||{k:'s'+st.id}).k, groups=[]; for(const o of here){ const g=groups.find(g=>Math.abs(g[0].h[0]*o.h[0]+g[0].h[1]*o.h[1])>0.85&&dist(g[0].p[0],g[0].p[1],o.p[0],o.p[1])<0.7&&Math.abs(g[0].y-o.y)<0.03); if(g) g.push(o); else groups.push([o]); }
      if(here.length) w3d.stY.set(st.id,Math.max(...here.map(o=>o.y)));
      for(const g of groups){ const hx=g[0].h[0], hy=g[0].h[1], nx=-hy, ny=hx, cx=g.reduce((a,o)=>a+o.p[0],0)/g.length, cy=g.reduce((a,o)=>a+o.p[1],0)/g.length, under=g[0].y<0, dy=g[0].y-TRK;
        const offs=g.map(o=>(o.p[0]-cx)*nx+(o.p[1]-cy)*ny), lo=Math.min(...offs)-W3D_TO-0.0108, hi=Math.max(...offs)+W3D_TO+0.0108, PW=0.03, Lp=W3D_PLAT, mid=(lo+hi)/2, span=hi-lo+2*PW;
        const Gm=new T.Matrix4().makeTranslation(cx,0,cy).multiply(new T.Matrix4().makeRotationY(-Math.atan2(hy,hx)));
        const mk=(list,yo)=>(w,h,d,x,y,z,c)=>{ const q=w3dBox(w,h,d,x,y+yo,z,c); q.m=Gm.clone().multiply(q.m); list.push(q); }, B=mk(under?uparts:parts,dy), S=mk(parts,0);
        const lc=lineColor(g[0].L), side=(edge,dir,L,back,w)=>{ const m=Gm.clone().multiply(new T.Matrix4().makeTranslation(0,dy+TRK,edge)); if(dir<0) m.multiply(new T.Matrix4().makeRotationY(Math.PI)); w3d.sides.push({x:cx+nx*edge,z:cy+ny*edge,m,L,st,under,back,w}); };      /* a side of a platform, fitted out when the viewer is near (22-track3d). dir: which way it lies from the track; w: how far across its ends are closed */
        if(!under) B(Lp+0.06,0.014,span+0.02,0,TRK-0.0082,mid,0xc4c1ba);                                  // the wider deck
        // more than one line through here: an island platform between each pair of them, so every track has a platform face
        { const so=offs.slice().sort((p,q)=>p-q); for(let k=1;k<so.length;k++){ const wI=so[k]-so[k-1]-2*(W3D_TO+0.0108), zc=(so[k]+so[k-1])/2; if(wI<0.014) continue;
            B(Lp,0.0072,wI,0,TRK+0.0036,zc,under?0xd8d5ce:pl); for(const e of [-1,1]) B(Lp,0.0004,0.003,0,TRK+0.0073,zc+e*(wI/2-0.0035),0xf2c200);
            for(const x of [under?-0.34:-0.3,-0.18,0.18,under?0.34:0.3]) B(under?0.004:0.0014,under?0.04:0.032,under?0.004:0.0014,x,TRK+(under?0.0275:0.0235),zc,under?0xeceae4:0xdfe3e7);
            if(wI>0.0605) for(const e of [-1,1]) side(zc+e*wI/2,-e,(g.find(o=>Math.abs((o.p[0]-cx)*nx+(o.p[1]-cy)*ny-so[e>0?k:k-1])<1e-6)||g[0]).L,false,wI/2); } }
        for(const sd of [-1,1]){ const z=sd<0?lo-PW/2:hi+PW/2, edge=sd<0?lo:hi;
          B(Lp,0.0072,PW,0,TRK+0.0036,z,under?0xd8d5ce:pl); B(Lp,0.0004,0.003,0,TRK+0.0073,edge+sd*0.0035,0xf2c200); side(edge,sd,g[sd<0?offs.indexOf(Math.min(...offs)):offs.indexOf(Math.max(...offs))].L,true,under?PW+0.0006:PW-0.0006);        // platform and tactile strip
          if(!under) B(Lp,0.0062,0.0012,0,TRK+0.0101,z+sd*(PW/2-0.0006),0xc9c6be);   // a low wall along the outer edge
          for(const x of [under?-0.34:-0.3,-0.18,0.18,under?0.34:0.3]) B(under?0.004:0.0014,under?0.04:0.032,under?0.004:0.0014,x,TRK+(under?0.0275:0.0235),z+sd*(PW/2-0.004)*(under?0:1),under?0xeceae4:0xdfe3e7);    // columns
          if(under) B(Lp,0.004,0.0012,0,TRK+0.022,z+sd*(PW/2+0.0014),lc);                                                         // a band in the line colour along the wall
          else B(Lp*0.82,0.004,0.0016,0,TRK+0.0385,z+sd*(PW/2),lc); }                                                              // fascia in the line colour
        if(under){ // the hall round the platforms, dark where the tunnels leave it; and the way up to the street
          const Hh=mk(hall,dy), Hx=mk(hallX,dy), hl=Lp+0.1, z0=lo-PW-0.003, z1=hi+PW+0.003, POST=[0xd9534f,0x3f7fbf,0xe0a030,0x4f9e62,0x7a5aa6,0xe8e4da];
          Hh(hl,0.002,z1-z0,0,TRK-0.0032,mid,0x77746e); Hx(hl,0.002,z1-z0,0,TRK+0.05,mid,0xd6d3cc);                                     // track bed and ceiling
          for(const sd of [-1,1]){ const zw=sd<0?z0:z1, zp=sd<0?lo-PW/2:hi+PW/2, edge=sd<0?lo:hi;
            Hx(hl,0.052,0.002,0,TRK+0.024,zw,0xcbc8c0); Hx(hl,0.012,0.0006,0,TRK+0.0135,zw-sd*0.0014,0xa7a39a);                         // wall and dado
            Hh(Lp,0.0070,0.0006,0,TRK+0.0035,edge+sd*0.0001,0x97938b); Hx(Lp*0.94,0.0006,0.005,0,TRK+0.0488,zp,0xffffff);               // platform edge, strip lights
            for(let x=-Lp/2+0.07,q=0;x<Lp/2-0.05;x+=0.115,q++){ if(q%3===1) continue; Hx(0.04,0.016,0.0006,x,TRK+0.034,zw-sd*0.0016,POST[(q+st.id)%POST.length]); } }      // posters
          for(const ex of [-1,1]){ const on=g.map(o=>{ const P=o.L._p3, s=ex*Math.sign(o.h[0]*hx+o.h[1]*hy), u=P.sU[o.L.stops.indexOf(st.id)]+s*hl/2; if(o.L.loop||u>0&&u<P.cum[P.cum.length-1]) return true; const c=tkAt(P,u); return lines.some(l=>{ if(l===o.L||l.stops.length<2||!l._p3) return false; const q=w3dNear(l,c[0],c[1]), h=polyHead(l._p3.pts,l._p3.cum,q[2],0.03); return dist(q[0],q[1],c[0],c[1])<0.015&&Math.abs(h[0]*hx+h[1]*hy)>0.7&&Math.abs(w3dHAt(l._p3,q[2])-o.y)<0.03; }); });      /* (a line that ends here leaves by no tunnel: there the hall is walled up, unless a branch goes on; one that only crosses there does not) */
            const iv=offs.filter((_,i)=>on[i]).map(o=>[o-TUN_W-0.0004,o+TUN_W+0.0004]).sort((p,q)=>p[0]-q[0]); let zc=z0; const gaps=[]; for(const [a,b] of iv){ if(a>zc+0.001) gaps.push([zc,a]); zc=Math.max(zc,b); } if(zc<z1-0.001) gaps.push([zc,z1]);      /* (by a hair wider than the tunnel, or the edge of the wall shines through its lining) */
            for(const [a,b] of gaps) Hx(0.002,0.052,b-a,ex*hl/2,TRK+0.024,(a+b)/2,0xbfbcb4); Hx(0.002,0.0506-TUN_H,z1-z0,ex*hl/2,TRK+(0.0494+TUN_H)/2,mid,0xbfbcb4); }                         // end walls, open where the tunnels leave
          // the way up. One for a whole interchange (a single station building for every line that meets here, the way a big Japanese
          // station is one building), on dry ground with its whole footprint clear of the roadway; if no such plot is free, the
          // building stands on both sides of the street with a glazed bridge across it.
          const cxI=w3d.stCx&&w3d.stCx.get(st.id), cxKey=cxI?cxI.k:'s'+st.id, nLx=Math.max(here.length,cxI?cxI.n:1);
          let bigSt=nLx>=2||(st.lv||0)>=2, ez=mid+span/2+0.045, ex=0, found=false, bridge=null; const BW=Math.min(0.44,0.26+0.06*Math.max(0,nLx-2));
          const freeOfW=(px,py,r)=>{ for(const q of spots){ if(!q.g) continue; const ex=px-q.x, ey=py-q.y; if(Math.abs(ex*q.hx+ey*q.hy)<q.len/2+r&&Math.abs(-ex*q.hy+ey*q.hx)<q.half+r) return false; } return true; }, freeOf=(dx,dz,r)=>freeOfW(cx+hx*dx+nx*dz,cy+hy*dx+ny*dz,r);
          const clearW=(px,py,ux,uy,hw,hd)=>{ const n=Math.max(2,Math.ceil(hw/0.04)), m=Math.max(2,Math.ceil(hd/0.04)); for(let a=0;a<=n;a++) for(let c=0;c<=m;c++){ const u=-hw+2*hw*a/n, v=-hd+2*hd*c/m, x=px+ux*u-uy*v, y=py+uy*u+ux*v; if(waterSD(x,y)<0.05||w3dOnRoad(x,y,0.01)||keepAt(x,y)) return false; } return true; }, boxOk=(dx,dz,hw,hd)=>clearW(cx+hx*dx+nx*dz,cy+hy*dx+ny*dz,hx,hy,hw,hd);
          if(hubOf(cxKey)) found=false; else {
            for(const big of (bigSt?[true,false]:[false])){ if(!(big&&w3d.dbgBridge)) for(const dz of [span/2+0.045,-(span/2+0.045),span/2+0.11,-(span/2+0.11),span/2+0.22,-(span/2+0.22),span/2+0.34,-(span/2+0.34)]){ for(const dx of [0,0.22,-0.22,0.4,-0.4]){ const z=mid+dz, so=dz>0?1:-1; if(big?boxOk(dx,z+so*0.03,BW/2+0.02,0.075)&&freeOf(dx,z+so*0.03,0.04):boxOk(dx,z,0.062,0.04)&&freeOf(dx,z,0.03)){ ez=z; ex=dx; found=true; break; } } if(found) break; } if(found){ bigSt=big; break; }
              if(big&&G.rn){ // no plot: two wings facing each other across the nearest street, joined by a bridge over it
                const h=rnNearEdge(G.rn,cx+nx*mid,cy+ny*mid,1.2); if(h){ const R=G.rn, e=h.e, ra=Math.atan2(R.y[R.eb[e]]-R.y[R.ea[e]],R.x[R.eb[e]]-R.x[R.ea[e]]), ux=Math.cos(ra), uy=Math.sin(ra), rw=ROAD_W[R.ec[e]]/2+0.025, WW=Math.min(0.3,BW*0.75);
                  for(const t of [0,0.18,-0.18,0.36,-0.36]){ const px=h.px+ux*t, py=h.py+uy*t, wings=[1,-1].map(s2=>[px-uy*s2*(rw+0.055),py+ux*s2*(rw+0.055)]); if(wings.every(w=>clearW(w[0],w[1],ux,uy,WW/2,0.05)&&freeOfW(w[0],w[1],0.03))){ bridge={px,py,a:ra,ux,uy,rw,WW,wings}; break; } } } } } }          { const sx=cx+nx*mid, sy=cy+ny*mid, ci=clamp(Math.round(sy),0,H-1)*W+clamp(Math.round(sx),0,W-1); let hub=null, bd=1e9;
            for(const q of (w3d.hubs||[])){ const d=dist(q.x,q.y,sx,sy); if((q.air?(G.air&&G.air[ci]&&d<16):d<q.r)&&(q.cx==null||q.cx===cxKey)&&d<bd){ bd=d; hub=q; } }
            if(hub){ if(bd>0.3){ const sg=((hub.x-sx)*nx+(hub.y-sy)*ny)>=0?1:-1, so=mid+sg*(span/2+0.04); passQ.push({hub,x:cx+nx*so,z:cy+ny*so,y:g[0].y,top:hub.elev?TRK:0,lc}); }
              plats.push({x:sx,y:sy,hx,hy,len:Lp,half:span/2,lv:g[0].y}); continue; } }
          if(bridge){ const {px,py,a:ra,ux,uy,rw,WW,wings}=bridge, Fm=new T.Matrix4().makeTranslation(px,0,py).multiply(new T.Matrix4().makeRotationY(-ra)), Bw=(w,h,d,lx,y,lz,c)=>{ const q=w3dBox(w,h,d,lx,y,lz,c); q.m=Fm.clone().multiply(q.m); parts.push(q); }, hb=0.07+0.012*Math.min(3,nLx);
              wings.forEach((w,k)=>{ const s2=k?-1:1; stB.mall({x:w[0]-WW/2,y:w[1]-0.045,w:WW,d:0.09,h:hb/BZ3,a:ra},((st.id*2654435761)>>>0)+k); Bw(WW+0.02,0.003,0.11,0,0.0015,s2*(rw+0.055),0xc9c7c1); spots.push({x:w[0],y:w[1],hx:ux,hy:uy,len:WW+0.02,half:0.055,h:hb+0.02,g:1,cx:cxKey,hall:1}); });
              const L2=2*rw+0.02; Bw(0.07,0.022,L2,0,0.045,0,0x9fb4c2); Bw(0.074,0.003,L2+0.004,0,0.0575,0,0xe9ecef); Bw(0.074,0.003,L2+0.004,0,0.0335,0,0xbfc4ca); for(const e of [-1,1]) Bw(0.074,0.004,0.002,0,0.03,e*0.012,lc);      // the bridge, high enough for a bus beneath
              spots.push({x:px,y:py,hx:-uy,hy:ux,len:L2,half:0.04,h:0.065,cx:cxKey});
              for(const s2 of [1,-1]) signs.push({m:Fm.clone().multiply(new T.Matrix4().makeTranslation(0,0.045,s2*(rw+0.055)-s2*0.0465)).multiply(new T.Matrix4().makeRotationY(s2>0?Math.PI:0)),w:Math.min(0.24,WW*0.8),h:0.014,text:nm(st.name),c:lc});
              (w3d.hubs||(w3d.hubs=[])).push({x:px,y:py,r:3,cx:cxKey}); plats.push({x:cx+nx*mid,y:cy+ny*mid,hx,hy,len:Lp,half:span/2,lv:g[0].y}); continue; }
          if(!found){ plats.push({x:cx+nx*mid,y:cy+ny*mid,hx,hy,len:Lp,half:span/2,lv:g[0].y}); continue; } const so=ez>=mid?1:-1;
          if(bigSt){ // a busy station gets a station building over its entrance: shops at street level, floors above, its name across the front
            const zc=ez+so*0.03, hb=0.07+0.012*Math.min(3,nLx); S(BW+0.04,0.003,0.15,ex,0.0015,zc,0xc9c7c1); { const wx=cx+hx*ex+nx*zc, wz=cy+hy*ex+ny*zc; stB.mall({x:wx-BW/2,y:wz-0.055,w:BW,d:0.11,h:hb/BZ3,a:Math.atan2(hy,hx)},(st.id*2654435761>>>0)); (w3d.hubs||(w3d.hubs=[])).push({x:wx,y:wz,r:3,cx:cxKey}); }      /* a station building is a shopping building: shop fronts at street level, banded glazing above, not rows of flat windows */ S(0.27,0.003,0.12,ex,hb+0.0015,zc,0xbfc4ca); S(0.06,0.012,0.04,ex-0.07,hb+0.009,zc,0xb7bcc2); S(0.1,0.003,0.03,ex,0.0245,zc+so*0.07,cano);
            signs.push({m:Gm.clone().multiply(new T.Matrix4().makeTranslation(ex,0.031,zc+so*0.0565)).multiply(new T.Matrix4().makeRotationY(so>0?0:Math.PI)),w:0.2,h:0.014,text:nm(st.name),c:lc});
            spots.push({x:cx+hx*ex+nx*zc,y:cy+hy*ex+ny*zc,hx,hy,len:BW+0.04,half:0.075,h:hb+0.02,g:1,cx:cxKey,hall:1}); }
          else { S(0.12,0.0025,0.075,ex,0.00125,ez,0xc9c7c1); S(0.07,0.02,0.035,ex,0.01,ez,glass); S(0.082,0.003,0.045,ex,0.0215,ez,cano); S(0.082,0.004,0.0015,ex,0.0185,ez+0.022,lc); S(0.012,0.012,0.012,ex+0.06,0.03,ez,lc); S(0.0018,0.026,0.0018,ex+0.06,0.013,ez,col);
            spots.push({x:cx+hx*ex+nx*ez,y:cy+hy*ex+ny*ez,hx,hy,len:0.13,half:0.045,h:0.03,g:1,cx:cxKey,hall:1}); (w3d.hubs||(w3d.hubs=[])).push({x:cx+hx*ex+nx*ez,y:cy+hy*ex+ny*ez,r:3,cx:cxKey}); } plats.push({x:cx+nx*mid,y:cy+ny*mid,hx,hy,len:Lp,half:span/2,lv:g[0].y}); continue; }
        B(Lp*0.82,0.0022,span+0.006,0,TRK+0.0405,mid,cano);                                    // canopy
        B(Lp*0.74,0.0006,Math.max(0.012,span*0.3),0,TRK+0.0418,mid,0x9fc3d9); for(let x=-Lp*0.4;x<=Lp*0.4+1e-6;x+=Lp*0.1) B(0.004,0.003,span+0.01,x,TRK+0.0422,mid,0xcfd4da); for(const e of [-1,1]) B(Lp*0.82,0.004,0.003,0,TRK+0.0405,mid+e*(span/2+0.003),lc);      // a skylight along its ridge, ribs across it, its edges in the line's colour
        // the concourse hangs under the deck, clear of whatever street runs below; stairs come down on the side that is not roadway
        for(const sd of [-1,1]) signs.push({m:Gm.clone().multiply(new T.Matrix4().makeTranslation(0,TRK+0.0384+dy,(sd<0?lo-PW:hi+PW)+sd*0.0061)).multiply(new T.Matrix4().makeRotationY(sd>0?0:Math.PI)),w:0.13,h:0.0086,text:nm(st.name),c:lc});      // its name along both edges of the canopy, in front of the coloured edge (behind it, half of the name was hidden)
        if(g[0].y<0.062){ // close to the ground: steps up from a small entrance beside the platforms, no hall beneath
          const sOk=sd=>[-0.1,-0.05,0,0.05,0.1].every(e=>[0.005,0.022,0.04].every(o=>{ const x=cx+hx*e+nx*(mid+sd*(span/2+o)), y=cy+hy*e+ny*(mid+sd*(span/2+o)); return waterSD(x,y)>0.03&&!w3dOnRoad(x,y,0.01)&&railDist(x,y)>0.1; })), sd=[1,-1].find(sOk);
          if(sd){ const z=mid+sd*(span/2+0.022); S(0.09,0.02,0.03,0,0.01,z,0xe9e5de); S(0.096,0.003,0.036,0,0.0215,z,cano); S(0.05,0.012,0.0008,0,0.009,z+sd*0.0154,0x55697a); } }
        else { const cw=Math.min(span*0.8,0.11); signs.push({m:Gm.clone().multiply(new T.Matrix4().makeTranslation(0,TRK-0.029+dy,mid+cw/2+0.0016)),w:0.17,h:0.012,text:nm(st.name),c:lc}); B(0.34,0.03,cw,0,TRK-0.029,mid,wall); B(0.3,0.016,cw+0.002,0,TRK-0.03,mid,glass);
          const dryS=sd=>[-0.17,-0.12,0.12,0.17].every(e=>waterSD(cx+hx*e+nx*(mid+sd*(cw/2+0.012)),cy+hy*e+ny*(mid+sd*(cw/2+0.012)))>0.03), sideOk=sd=>dryS(sd)&&!w3dOnRoad(cx+nx*(mid+sd*(cw/2+0.03)),cy+ny*(mid+sd*(cw/2+0.03)),0.02), sds=[1,-1].filter(sideOk), use=sds.length?sds:[1,-1].filter(dryS).slice(0,1);
          // nothing but ground beneath: the hall comes down to it, a station building under the viaduct with glazed doors at street level.
          // a street beneath: the hall stays up over it, reached from the pavement by an enclosed stair and lift tower at each end
          const under=[-0.175,-0.12,-0.06,0,0.06,0.12,0.175].some(e=>[-cw/2-0.012,0,cw/2+0.012].some(c=>w3dOnRoad(cx+hx*e+nx*(mid+c),cy+hy*e+ny*(mid+c),0.01)||waterSD(cx+hx*e+nx*(mid+c),cy+hy*e+ny*(mid+c))<0.03)), Hc=TRK-0.044;
          if(!under){ B(0.34,Hc,cw,0,Hc/2,mid,wall); B(0.3,0.017,cw+0.002,0,0.0105,mid,glass); B(0.34,0.0016,cw+0.004,0,0.0205,mid,lc); for(const ex of [-0.15,0.15]) B(0.03,0.0014,cw+0.018,ex,0.0215,mid,cano); }
          else { B(0.34,0.002,cw+0.004,0,TRK-0.0455,mid,0xb9b6ae);
            // a tower at each end, on a side where its whole footprint (and a pavement's width round it) is clear of streets, water and the railway; slid along the hall if need be
            const twOk=(ex,z)=>{ for(const a of [-0.03,0,0.03]) for(const c of [-0.02,0,0.02]){ const x=cx+hx*(ex+a)+nx*(z+c), y=cy+hy*(ex+a)+ny*(z+c); if(w3dOnRoad(x,y,0.012)||waterSD(x,y)<0.03||railDist(x,y)<0.1) return false; } return true; }; let nT=0;
            for(const e of [-1,1]){ let got=null; for(const sd of [use[0]||1,-(use[0]||1)]){ for(const ax of [0.135,0.1,0.165,0.07]){ const ex=e*ax, z=mid+sd*(cw/2+0.011); if(twOk(ex,z)){ got=[ex,z,sd]; break; } } if(got) break; }
              if(!got) continue; const [ex,z,sd]=got; nT++; B(0.034,Hc,0.02,ex,Hc/2,z,wall); B(0.035,Hc*0.62,0.0204,ex,Hc*0.45,z,glass); B(0.036,0.0014,0.024,ex,0.0175,z+sd*0.002,cano); spots.push({x:cx+hx*ex+nx*z,y:cy+hy*ex+ny*z,hx,hy,len:0.036,half:0.012,h:Hc,g:1,cx:cxP}); } } }
        spots.push({x:cx+nx*mid,y:cy+ny*mid,hx,hy,len:Lp+0.1,half:span/2+0.05,h:g[0].y+0.055,pf:1,cx:cxP}); plats.push({x:cx+nx*mid,y:cy+ny*mid,hx,hy,len:Lp,half:span/2,lv:g[0].y}); } }
    w3dPassages(hall,hallX,passQ);
    // every name board in one mesh: the names are written onto one sheet, each board takes its strip of it. A big city has more names than two columns hold (128): they are then written smaller, in three columns or four (the platforms close to the viewer have boards of their own, see stBoards)
    if(signs.length){ const slot=new Map(); for(const q of signs){ const k=q.text+q.c; if(!slot.has(k)) slot.set(k,slot.size); q.i=slot.get(k); } const drawn=new Set(), n=slot.size, [cn,sw,sh]=n<=128?[2,512,64]:n<=291?[3,340,42]:[4,256,32], z=sw/512, ph=Math.min(4096,Math.ceil(n/cn)*sh), px=W3D_Q.px, cv=document.createElement('canvas'); cv.width=1024*px; cv.height=ph*px; const g=cv.getContext('2d'), pos=[], uv=[], V=new T.Vector3();
      signs.forEach(q=>{ const i=q.i, cxp=(i%cn)*sw, cyp=Math.floor(i/cn)*sh; if(cyp+sh>ph) return; if(!drawn.has(i)){ drawn.add(i); g.setTransform(z*px,0,0,z*px,cxp*px,cyp*px); g.fillStyle='#f7f7f4'; g.fillRect(0,0,512,64); g.fillStyle=q.c; g.fillRect(0,0,512,9); g.fillRect(0,55,512,9); g.fillRect(10,16,34,32); g.fillStyle='#fff'; g.font='700 24px '+FONT(); g.textAlign='center'; g.textBaseline='middle'; g.fillText('M',27,33);
        g.fillStyle='#1b2030'; let fs=34; g.font='700 '+fs+'px '+FONT(); while(fs>14&&g.measureText(q.text).width>440){ fs-=2; g.font='700 '+fs+'px '+FONT(); } g.fillText(q.text,278,33); }
        const u0=cxp/1024, u1=(cxp+sw)/1024, v1=1-cyp/ph, v0=1-(cyp+sh)/ph, hw=q.w/2, hh=q.h/2; for(const [x,y,u,v] of [[-hw,-hh,u0,v0],[hw,-hh,u1,v0],[hw,hh,u1,v1],[-hw,-hh,u0,v0],[hw,hh,u1,v1],[-hw,hh,u0,v1]]){ V.set(x,y,0).applyMatrix4(q.m); pos.push(V.x,V.y,V.z); uv.push(u,v); } });
      const tx=w3dOnce(new T.CanvasTexture(cv)); tx.colorSpace=T.SRGBColorSpace; tx.anisotropy=8; const sg=new T.BufferGeometry(); sg.setAttribute('position',new T.Float32BufferAttribute(pos,3)); sg.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); w3dAdd(new T.Mesh(sg,new T.MeshBasicMaterial({map:tx}))); }
    for(const m of stB.meshes(true)) w3dAdd(m);
    w3d.stSpots=spots; if(parts.length){ const sm=new T.Mesh(w3dMerge(parts),w3dDetail(w3dBounce(new T.MeshStandardMaterial({vertexColors:true,roughness:0.6,metalness:0.05}),0.12,0.1))); sm.castShadow=true; sm.receiveShadow=true; w3dAddCut(sm); }
    if(uparts.length){ const m=new T.Mesh(w3dMerge(uparts),new T.MeshBasicMaterial({vertexColors:true,fog:false})); m.layers.enable(1); w3dAddCut(m,true); }
    if(hall.length){ const m=new T.Mesh(w3dMerge(hall),new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide})); m.layers.enable(1); w3dAddCut(m,true); }
    if(hallX.length){ const hm=new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}); w3d.shellM.push(hm); const m=new T.Mesh(w3dMerge(hallX),hm); m.layers.enable(2); w3dAddCut(m,true); } }
  // the rider's own train (seen from outside in the chase view)
  w3d.myTrain=null; const L0=lines.find(l=>l.stops.length>=2); if(L0){ const tr=w3d.trains[0]; w3d.myTrain=w3dAdd(new T.InstancedMesh(tr.geo,w3d.myM||(w3d.myM=w3dVehMat({roughness:0.3,metalness:0.35},true)),W3D_CARS));      /* the train being ridden: lit at night like every other */ w3d.myTrain.instanceColor=new T.InstancedBufferAttribute(new Float32Array(W3D_CARS*3),3); w3d.myTrain.castShadow=true; w3d.myTrain.layers.enable(1); w3d.myTrain.layers.enable(3); w3d.myTrain.frustumCulled=false; }
  for(const o of w3d.objs){ o.updateMatrix(); o.matrixAutoUpdate=false; }      // none of it moves
  w3d.bcStale=true; w3d.labels.forEach(l=>l.el.remove()); w3d.labels=[]; }
function w3dNear(L,x,y){ const P=L._p3?L._p3.pts:null; if(!P) return [x,y,0]; const C=L._p3.cum; let bd=1e9, bx=x, by=y, bu=0; for(let i=1;i<P.length;i++){ const a=P[i-1], b=P[i], dx=b[0]-a[0], dy=b[1]-a[1], l2=dx*dx+dy*dy||1e-9, q=clamp(((x-a[0])*dx+(y-a[1])*dy)/l2,0,1), xx=a[0]+dx*q, yy=a[1]+dy*q, d=(xx-x)**2+(yy-y)**2; if(d<bd){ bd=d; bx=xx; by=yy; bu=C[i-1]+(C[i]-C[i-1])*q; } } return [bx,by,bu]; }
// the track's height at distance u along a line's 3D path
/* A ramp as its line plan gives it is one straight piece between two corners, steep enough at times to get from the tunnel to
   the viaduct within one step of the path: nothing then lay in the open cutting between the two, so none was dug, and the
   train came up through the solid ground. Here the ramp gets points every metre and a half of height, and its corners are
   rounded, as on a real line (not where a platform stands, nor over a road, whose clearance has been checked). */
function w3dEase(P){ const n=P.pts.length, c=P.cum, Y=P.Y, st=new Uint8Array(n); let any=false; for(let i=1;i<n;i++) if(Math.abs(Y[i]-Y[i-1])>0.004){ st[i]=2; any=true; } if(!any) return; for(let i=1;i<n;i++) if(!st[i]&&((i>1&&st[i-1]===2)||(i<n-1&&st[i+1]===2))) st[i]=1;
  const O={pts:P.pts,cum:c,Y}, pts=[P.pts[0]], cum=[c[0]]; for(let i=1;i<n;i++){ const d=c[i]-c[i-1], m=st[i]?Math.max(1,Math.ceil(Math.max(d/0.05,Math.abs(Y[i]-Y[i-1])/0.01))):1; for(let k=1;k<=m;k++){ const f=k/m, a=O.pts[i-1], b=O.pts[i]; pts.push(k===m?b:[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]); cum.push(c[i-1]+d*f); } }
  P.pts=pts; P.cum=cum; P.Y=cum.map((u,i)=>{ const y=w3dHAt(O,u); let k=1; for(const v of P.sU) k=Math.min(k,smooth(Math.abs(u-v),0.41,0.52)); if(k<=0||w3dOnRoad(pts[i][0],pts[i][1],0.035)) return y; let a=0; for(let j=-5;j<=5;j++) a+=w3dHAt(O,u+j*0.022); return y+(a/11-y)*k; }); }
function w3dHAt(P,u){ const c=P.cum, n=c.length; if(u<=0) return P.Y[0]; if(u>=c[n-1]) return P.Y[n-1]; const i=Math.max(1,trainSeg(c,u)), f=(u-c[i-1])/((c[i]-c[i-1])||1); return P.Y[i-1]+(P.Y[i]-P.Y[i-1])*f; }
// the stretches (as distances along the path) where the track's height passes a test, e.g. above the street
function w3dSpans(P,ok){ const o=[], n=P.pts.length; let a=null; for(let i=0;i<n;i++){ const v=ok(P.Y[i],i); if(v&&a==null) a=P.cum[Math.max(0,i-1)]; if(!v&&a!=null){ o.push([a,P.cum[i]]); a=null; } } if(a!=null) o.push([a,P.cum[n-1]]); return o.filter(q=>q[1]-q[0]>0.05); }
function w3dMinus(spans,cuts){ let cur=spans.map(q=>q.slice()); for(const [ca,cb] of cuts){ const nx=[]; for(const [a,b] of cur){ if(cb<=a||ca>=b){ nx.push([a,b]); continue; } if(ca>a) nx.push([a,ca]); if(cb<b) nx.push([cb,b]); } cur=nx; } return cur.filter(q=>q[1]-q[0]>0.03); }
// a stretch of the path as [x, z, height] points
function w3dPart(P,a,b){ const at=u=>{ const p=polyAt(P.pts,P.cum,u); return [p[0],p[1],w3dHAt(P,u)]; }, o=[at(a)]; for(let i=0;i<P.pts.length;i++) if(P.cum[i]>a+1e-4&&P.cum[i]<b-1e-4) o.push([P.pts[i][0],P.pts[i][1],P.Y[i]]); o.push(at(b)); return o; }
// the tunnel: a rectangular concrete tube, seen from inside; lamps and cable runs are in the texture
function w3dTunnelTex(){ if(w3d.tunTex) return; const T=w3d.T, c=document.createElement('canvas'), W2=1024, H2=512; c.width=W2; c.height=H2; const g=c.getContext('2d'), R=mulberry32(77);
  // rings of cast segments with their bolt pockets, streaks where water has come through, the wall darker away from the lamps
  g.fillStyle='#3b3f46'; g.fillRect(0,0,W2,H2); for(let i=0;i<1500;i++){ g.fillStyle=R()<0.5?'rgba(255,255,255,.025)':'rgba(0,0,0,.05)'; g.fillRect(R()*W2,R()*H2,3+R()*16,2+R()*5); }
  const seg=W2/12; for(let k=0;k<12;k++){ const x=k*seg; g.fillStyle=k&1?'rgba(255,255,255,.02)':'rgba(0,0,0,.05)'; g.fillRect(x,0,seg,H2); g.fillStyle='#22252a'; g.fillRect(x,0,3,H2); g.fillStyle='rgba(255,255,255,.07)'; g.fillRect(x+3,0,2,H2); const y0=k%2?150:215; g.fillStyle='#24272c'; g.fillRect(x,y0,seg,2.5); for(const y of [60,y0-34,y0+34,330]) for(const q of [14,seg-22]){ g.fillStyle='#24272b'; g.fillRect(x+q,y,9,13); g.fillStyle='rgba(255,255,255,.08)'; g.fillRect(x+q,y+13,9,2); }
    if(R()<0.6){ const q=x+R()*seg, gr=g.createLinearGradient(0,y0,0,y0+160); gr.addColorStop(0,'rgba(150,140,120,.13)'); gr.addColorStop(1,'rgba(150,140,120,0)'); g.fillStyle=gr; g.fillRect(q,y0,5+R()*14,160); } }
  { const gr=g.createLinearGradient(0,330,0,H2); gr.addColorStop(0,'rgba(12,13,16,0)'); gr.addColorStop(1,'rgba(12,13,16,.55)'); g.fillStyle=gr; g.fillRect(0,330,W2,H2-330); }
  // the lamp with the light it throws on the wall; brackets; a sign to the way out
  { const x=264, gr=g.createRadialGradient(x,72,10,x,72,230); gr.addColorStop(0,'rgba(255,236,190,.34)'); gr.addColorStop(0.35,'rgba(255,236,190,.13)'); gr.addColorStop(1,'rgba(255,236,190,0)'); g.fillStyle=gr; g.fillRect(x-240,0,480,310); g.fillStyle='#15171a'; g.fillRect(x-108,50,216,34); g.fillStyle='#fff5d6'; g.fillRect(x-100,56,200,20); }
  for(let k=0;k<6;k++){ g.fillStyle='#191b1f'; g.fillRect(40+k*171,214,7,74); }
  g.fillStyle='#2f8a55'; g.fillRect(744,206,62,34); g.fillStyle='#eafff2'; g.beginPath(); g.moveTo(752,223); g.lineTo(766,212); g.lineTo(766,234); g.fill(); g.fillRect(766,219,16,8); g.beginPath(); g.arc(793,215,4,0,7); g.fill(); g.fillRect(789,220,8,13);
  const tx=w3dOnce(new T.CanvasTexture(c)); tx.wrapS=tx.wrapT=T.RepeatWrapping; tx.colorSpace=T.SRGBColorSpace; tx.anisotropy=W3D_LITE?4:8; w3d.tunTex=tx; }
// an open concrete trough: floor and two walls that rise a little above the street as parapets
function w3dTrough(pc,hw,top){ const T=w3d.T, n=pc.length, pos=[], idx=[];
  for(let i=0;i<n;i++){ const a=pc[Math.max(0,i-1)], b=pc[Math.min(n-1,i+1)]; let dx=b[0]-a[0], dz=b[1]-a[1]; const l=Math.hypot(dx,dz)||1; dx/=l; dz/=l; const nx=-dz*hw, nz=dx*hw, x=pc[i][0], z=pc[i][1], y0=Math.min(pc[i][2]-0.002,top-0.002);
    pos.push(x+nx,y0,z+nz, x-nx,y0,z-nz,  x+nx,y0,z+nz, x+nx,top,z+nz,  x-nx,y0,z-nz, x-nx,top,z-nz); }
  for(let i=0;i<n-1;i++){ const o=i*6, q=o+6; for(const k of [0,2,4]) idx.push(o+k,q+k,o+k+1, o+k+1,q+k,q+k+1); }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
function w3dTube(pc,hw,h,faces){ const T=w3d.T, n=pc.length, pos=[], uv=[], col=[], idx=[]; let d=0;
  for(let i=0;i<n;i++){ const a=pc[Math.max(0,i-1)], b=pc[Math.min(n-1,i+1)]; let dx=b[0]-a[0], dz=b[1]-a[1]; const l=Math.hypot(dx,dz)||1; dx/=l; dz/=l; const nx=-dz*hw, nz=dx*hw, x=pc[i][0], z=pc[i][1], y0=pc[i][2]-0.0012, y1=y0+h; if(i) d+=dist(pc[i-1][0],pc[i-1][1],x,z); const u=d/0.42;
    pos.push(x+nx,y0,z+nz, x-nx,y0,z-nz,  x+nx,y1,z+nz, x-nx,y1,z-nz,  x+nx,y0,z+nz, x+nx,y1,z+nz,  x-nx,y0,z-nz, x-nx,y1,z-nz);
    uv.push(u,0.3,u,0.3, u,0.99,u,0.99, u,0,u,1, u,0,u,1); for(let k=0;k<4;k++) col.push(0.42,0.42,0.42); for(let k=0;k<4;k++) col.push(1,1,1); }
  for(let i=0;i<n-1;i++){ const o=i*8, q=o+8; for(const k of (faces||[0,2,4,6])) idx.push(o+k,q+k,o+k+1, o+k+1,q+k,q+k+1); }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setAttribute('color',new T.Float32BufferAttribute(col,3)); g.setIndex(idx); return g; }
/* Big stations are laid out the way real ones are. Lines that pass through a station in roughly the same direction
   are drawn together into parallel tracks side by side, each pair with its own platforms; lines that cross it in
   another direction get a level of their own, a deck higher on viaduct or a storey deeper underground, with ramps
   either side. So an interchange is a set of stacked, parallel platform groups, not tracks crossing in a star. */
/* A passage between platforms underground and the building they are entered from (a terminal, a station hall, the
   other level of an interchange). A long one does not run at platform level, where it would cut through other lines'
   tunnels: a shaft takes it down below every tunnel, it runs there with moving walkways, lit, and a shaft at the far
   end takes it up into the building. A short one is a plain corridor at platform level. */
function w3dPassage(hall,hallX,ax,az,ay,bx,bz,by,lc){ const T=w3d.T, d=dist(ax,az,bx,bz), ang=Math.atan2(bz-az,bx-ax), deep=d>0.45, yP=deep?-0.27:ay+0.0065, W=deep?0.05:0.034, Hh=0.032;
  const Cm=new T.Matrix4().makeTranslation((ax+bx)/2,0,(az+bz)/2).multiply(new T.Matrix4().makeRotationY(-ang)), cb=(list,w,h,dd,x,y,z,c)=>{ const q=w3dBox(w,h,dd,x,y,z,c); q.m=Cm.clone().multiply(q.m); list.push(q); }, L=deep?d-0.05:d;
  cb(hall,L,0.002,W,0,yP,0,0xd8d5ce); cb(hall,L,0.0006,0.004,0,yP+0.0014,0,lc); for(const sd of [-1,1]) cb(hallX,L,Hh,0.002,0,yP+Hh/2,sd*(W/2),0xcbc8c0); cb(hallX,L,0.002,W+0.004,0,yP+Hh,0,0xd6d3cc); cb(hall,L*0.96,0.0006,0.006,0,yP+Hh-0.0015,0,0xffffff);
  if(deep){ for(const sd of [-1,1]){ cb(hall,L-0.06,0.0016,0.012,0,yP+0.0018,sd*0.012,0x3a3d43); for(const e of [-1,1]) cb(hall,L-0.06,0.0008,0.0008,0,yP+0.0028,sd*0.012+e*0.006,0xf2c200); cb(hall,L-0.06,0.006,0.001,0,yP+0.006,sd*0.019,0x2b3440); }
    for(let x=-L/2+0.1;x<L/2-0.08;x+=0.24) for(const sd of [-1,1]) cb(hall,0.05,0.016,0.0006,x,yP+0.016,sd*(W/2-0.0012),[0xd9534f,0x3f7fbf,0xe0a030,0x4f9e62][Math.round((x+sd)*7)&3]);      // posters along the walls
    // the shafts: lift and escalator wells at both ends
    for(const [sx,top] of [[-d/2,ay+0.04],[d/2,by]]){ const h=top-yP; cb(hall,0.06,0.002,0.06,sx,yP,0,0xd8d5ce); for(const e of [-1,1]){ cb(hallX,0.002,h,0.06,sx+e*0.03,yP+h/2,0,0xcbc8c0); cb(hallX,0.06,h,0.002,sx,yP+h/2,e*0.03,0xcbc8c0); } cb(hall,0.012,h*0.96,0.02,sx,yP+h/2,0,0x8f98a3); } } }
/* Passages between platforms underground and the building they are entered from. Each platform group has a shaft just
   outside its hall, on the side facing the building; the passage runs deep below every tunnel and comes up a shaft
   under the building. Several platform groups going to the same building share one passage: a trunk out from the
   building, each group joining it by a branch at right angles, so the way turns corners instead of cutting across. */
function w3dShaftClear(x,z,y0,y1){ for(const L of lines){ const P=L._p3; if(!P||L.stops.length<2) continue; for(let v=1;v<P.pts.length;v++){ const p0=P.pts[v-1], p1=P.pts[v]; if(Math.max(p0[0],p1[0])<x-0.2||Math.min(p0[0],p1[0])>x+0.2||Math.max(p0[1],p1[1])<z-0.2||Math.min(p0[1],p1[1])>z+0.2) continue; const dx=p1[0]-p0[0], dz=p1[1]-p0[1], u=clamp(((x-p0[0])*dx+(z-p0[1])*dz)/(dx*dx+dz*dz||1),0,1), y=lerp(P.Y[v-1],P.Y[v],u); if(Math.hypot(x-p0[0]-dx*u,z-p0[1]-dz*u)<TUN_W+0.035&&y+TUN_H>y0&&y<y1) return false; } } return true; }
// the nearest spot to (x,z) where a shaft can go down without cutting a tunnel: a little along, or a little further out
function w3dShaftAt(x,z,y0,y1,ax,az){ if(w3dShaftClear(x,z,y0,y1)) return [x,z]; for(let r=0.04;r<=0.5;r+=0.04) for(let k=0;k<12;k++){ const a=k*0.5236, px=x+Math.cos(a)*r, pz=z+Math.sin(a)*r; if(w3dShaftClear(px,pz,y0,y1)) return [px,pz]; } return [x,z]; }
function w3dPassages(hall,hallX,Q){ const T=w3d.T, byHub=new Map(); for(const q of Q){ let a=byHub.get(q.hub); if(!a) byHub.set(q.hub,a=[]); a.push(q); } let hi=0; w3d.passShafts=[];
  for(const [hub,qs] of byHub){ const yD=-0.255-0.034*(hi++%3); for(const q of qs){ const c=w3dShaftAt(q.x,q.z,yD,q.y+0.04); q.x=c[0]; q.z=c[1]; } const H=w3dShaftAt(hub.x,hub.y,yD,qs[0].top); let mx=0, mz=0; for(const q of qs){ mx+=q.x; mz+=q.z; } mx/=qs.length; mz/=qs.length;
    let ux=mx-H[0], uz=mz-H[1]; const ul=Math.hypot(ux,uz); if(ul<1e-4){ ux=1; uz=0; } else { ux/=ul; uz/=ul; }
    let far=0; const lc=qs[0].lc;
    for(const q of qs){ const t=Math.max(0,(q.x-H[0])*ux+(q.z-H[1])*uz), cx=H[0]+ux*t, cz=H[1]+uz*t; far=Math.max(far,t); if(dist(cx,cz,q.x,q.z)>0.05) w3dDeepSeg(hall,hallX,cx,cz,q.x,q.z,yD,q.lc); w3dShaft(hall,hallX,q.x,q.z,yD,q.y+0.04); w3d.passShafts.push([q.x,q.z,yD,q.y+0.04]); }
    if(far>0.05) w3dDeepSeg(hall,hallX,H[0],H[1],H[0]+ux*far,H[1]+uz*far,yD,lc);
    w3dShaft(hall,hallX,H[0],H[1],yD,qs[0].top); w3d.passShafts.push([H[0],H[1],yD,qs[0].top]); } }
function w3dDeepSeg(hall,hallX,ax,az,bx,bz,y,lc){ const T=w3d.T, d=dist(ax,az,bx,bz), ang=Math.atan2(bz-az,bx-ax), W=0.05, Hh=0.032, L=d+W;
  const Cm=new T.Matrix4().makeTranslation((ax+bx)/2,0,(az+bz)/2).multiply(new T.Matrix4().makeRotationY(-ang)), cb=(list,w,h,dd,x,yy,z,c)=>{ const q=w3dBox(w,h,dd,x,yy,z,c); q.m=Cm.clone().multiply(q.m); list.push(q); };
  cb(hall,L,0.002,W,0,y,0,0xd8d5ce); cb(hall,L,0.0006,0.004,0,y+0.0014,0,lc); for(const sd of [-1,1]) cb(hallX,L,Hh,0.002,0,y+Hh/2,sd*(W/2),0xcbc8c0); cb(hallX,L,0.002,W+0.004,0,y+Hh,0,0xd6d3cc); cb(hall,L*0.96,0.0006,0.006,0,y+Hh-0.0015,0,0xffffff);
  if(d>0.35){ for(const sd of [-1,1]){ cb(hall,d-0.06,0.0016,0.012,0,y+0.0018,sd*0.012,0x3a3d43); for(const e of [-1,1]) cb(hall,d-0.06,0.0008,0.0008,0,y+0.0028,sd*0.012+e*0.006,0xf2c200); }
    for(let x=-d/2+0.1;x<d/2-0.08;x+=0.24) for(const sd of [-1,1]) cb(hall,0.05,0.016,0.0006,x,y+0.016,sd*(W/2-0.0012),[0xd9534f,0x3f7fbf,0xe0a030,0x4f9e62][Math.round((x+sd)*7)&3]); } }
function w3dShaft(hall,hallX,x,z,y0,y1){ const T=w3d.T, h=y1-y0; if(h<=0.01) return; const cb=(list,w,hh,d,dx,yy,dz,c)=>list.push(w3dBox(w,hh,d,x+dx,yy,z+dz,c));
  cb(hall,0.06,0.002,0.06,0,y0,0,0xd8d5ce); for(const e of [-1,1]){ cb(hallX,0.002,h,0.06,e*0.03,y0+h/2,0,0xcbc8c0); cb(hallX,0.06,h,0.002,0,y0+h/2,e*0.03,0xcbc8c0); } cb(hall,0.012,h*0.96,0.02,0,y0+h/2,0,0x8f98a3); }
// from one place on a path to another (a loop closes: its end is its beginning, and the short way round it counts); from a place on it to one of its points
function w3dGap(P,u,s){ let d=s-u; if(P.loop){ const len=P.cum[P.cum.length-1]; if(d>len/2) d-=len; else if(d<-len/2) d+=len; } return d; }
function w3dOff(P,v,u){ return w3dGap(P,u,P.cum[v]); }
// a path with points of its own at some places on it (none where it has one within 3 m)
function w3dKnots(P,U,E=0.02){ const c=P.cum, W=U.filter(u=>u>E&&u<c[c.length-1]-E).sort((a,b)=>a-b), pts=[P.pts[0]], cum=[c[0]], Y=[P.Y[0]]; let q=0; for(let i=1;i<c.length;i++){ for(;q<W.length&&W[q]<c[i]+E;q++){ const u=W[q]; if(u>c[i]-E||u<cum[cum.length-1]+E) continue; const f=(u-c[i-1])/(c[i]-c[i-1]), a=P.pts[i-1], b=P.pts[i]; pts.push([lerp(a[0],b[0],f),lerp(a[1],b[1],f)]); cum.push(u); Y.push(lerp(P.Y[i-1],P.Y[i],f)); } pts.push(P.pts[i]); cum.push(c[i]); Y.push(P.Y[i]); } P.pts=pts; P.cum=cum; P.Y=Y; }
function w3dStationPlan(){
  // the track is straight from one end of a platform to the other, and a little beyond: it has a point there to turn at
  for(const L of lines) if(L.stops.length>=2&&L._p3&&L._p3.sU) w3dKnots(L._p3,L._p3.sU.concat(L._p3.eV.map(v=>v.u)).flatMap(u=>[u-0.5,u+0.5]));
  const way=(P,u)=>{ if(!P.loop) return polyHead(P.pts,P.cum,u,0.5); const len=P.cum[P.cum.length-1], a=polyAt(P.pts,P.cum,(u-0.5+len)%len), b=polyAt(P.pts,P.cum,(u+0.5)%len), l=dist(a[0],a[1],b[0],b[1])||1; return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
  // how far a station bends the track towards its platforms, on either side: not into those of the next one
  const reach=(P,k,q,u)=>{ const s=P.sU, n=s.length, r=k<0?[9,9]:[k?s[k]-s[k-1]:P.loop?s[n-1]-s[n-2]:9,k+1<n?s[k+1]-s[k]:9]; if(P.eV.length) for(const v of s.concat(P.eV.map(v=>v.u))){ const d=w3dGap(P,u,v); if(d<-1e-3) r[0]=Math.min(r[0],-d); else if(d>1e-3) r[1]=Math.min(r[1],d); } return r.map((g,j)=>clamp(Math.min(g-0.53,q.lim[j]),0.6,q.hold[j]?4.8:clamp(g/2,1.9,3.7))); };
  // which stations are laid out together, and which of their lines lie side by side, in what order: see stPlan (how high each of them is: w3dLevelPlan)
  w3d.stCx=new Map(); let ck=0;
  for(const C of stPlan().list){ const sts=C.sts, mid=f=>sts.reduce((a,q)=>a+f(q),0)/sts.length, cx=mid(q=>st3(q)[0]), cy=mid(q=>st3(q)[1]), nL=new Set(lines.filter(L=>L.stops.length>=2&&sts.some(q=>L.stops.includes(q.id))).map(lineKey)).size; ck++; for(const q of sts) w3d.stCx.set(q.id,{k:'c'+ck,n:nL,x:mid(q=>q.x),y:mid(q=>q.y)});
    const cl=[]; for(const c of C.cl){ const m=c.m.filter(o=>o.L._p3&&o.L._p3.sU).map(o=>{ const P=o.L._p3, u=o.past?P.eV.find(v=>v.o===o).u:P.sU[o.k]; return {P,u,h:o.hp?o.h:way(P,u),p:polyAt(P.pts,P.cum,u),r:reach(P,o.k,o,u),q:o}; }); if(m.length) cl.push({ax:(C.cl.length>1?c.ax:(m.find(o=>o.q===c.lead)||m[0]).h).slice(),m,N:c.n}); }
    if(!cl.length) continue;
    cl.forEach(c=>{ const ax=c.ax, n=[-ax[1],ax[0]], N=c.N, all=c.m.length, al=q=>(q[0]-cx)*ax[0]+(q[1]-cy)*ax[1], ac=q=>(q[0]-cx)*n[0]+(q[1]-cy)*n[1], m0=N>1?0:ac(c.m.find(o=>!o.q.past).p), over=p=>p.reduce((x,q)=>x+(Math.abs(al(q))<0.46&&Math.abs(ac(q)-m0)<(N-1)/2*CX_GAP+0.09?1:0),0);      /* (m0: where the middle of their platforms is; over: how much of a way lies on those) */
      /* Where the line comes in at an angle to its platforms, its points are set out along them by their distance on the
         way (their shadow on the platforms' line, as elsewhere, would be shorter than the platforms, and in a hairpin
         nothing at all), and from the end of the platforms one curve leads over into the line as it was. */
      c.m.forEach(o=>{ const P=o.P, len=o.len=P.cum[P.cum.length-1], want=o.want=m0+o.q.x; o.t0=al(o.p); o.sg=o.h[0]*ax[0]+o.h[1]*ax[1]<0?-1:1; o.at=u=>polyAt(P.pts,P.cum,P.loop?(u%len+len)%len:u); o.on=t=>[cx+ax[0]*t+n[0]*want,cy+ax[1]*t+n[1]*want]; o.hf=[0.5,0.5]; o.st=[0.1,0.1]; o.turn=[null,null];
        o.ease=(q,s,R)=>{ const w=1-smooth(s,Math.max(0.53,R*0.75/1.9),R), g=o.on(al(q)); return [q[0]+(g[0]-q[0])*w,q[1]+(g[1]-q[1])*w]; }; });      /* (a straight one: only moved sideways to its place) */
      /* All the curves at one end of the platforms are chosen together. As a rule a line is back on its way after 300 m;
         further on only where that would take too tight a bend, or it would cross one it has no need to cross: those on
         the inside of a bend come first, and those further out go round them. A line that does have to cross another
         goes straight on beside it for longer first, to hf, as a ramp up or down has to fit in between: as far as that
         leaves room for a wide bend back into the line as it was. */
      for(const E of [-1,1]){ const done=[], T=[]; c.m.forEach((o,i)=>{ const e=E*o.sg, j=e<0?0:1, u=o.u+e*0.5, Rm=o.r[j], long=o.q.hold[j]; o.r[j]=Math.min(Rm,1.9); if(!o.P.loop&&(u<0||u>o.len)) return; const d=ac(o.at(o.u+e*o.r[j]))-o.want; T.push({o,e,j,Rm,long,still:!long&&(al(o.at(u))-o.t0)*E>=0.485,k:d>0?all-i:i+1}); });
        for(const t of T.sort((a,b)=>b.still-a.still||a.k-b.k)){ const {o,e,j,Rm,long}=t, on=o.on, at=s=>o.at(o.u+e*s), rest=R=>{ const p=[], m=o.P.loop?5:Math.min(5,e>0?o.len-o.u:o.u); for(let s=R+0.15;s<=Math.min(m,Math.max(Rm,R+0.15));s+=0.15) p.push(at(s)); return p; }, free=done.filter(d=>!o.q.cross[j].has(d.o.q));
          let best=null; const tryIt=(hs,R)=>{ const a=at(R-0.06), b=at(R+0.06), hl=dist(a[0],a[1],b[0],b[1])||1, f=bendOver(on(o.t0+E*hs),[ax[0]*E,ax[1]*E],at(R),[(b[0]-a[0])/hl,(b[1]-a[1])/hl],hs,R); let l=0; for(let i=0,q=f(hs);i<8;i++){ const z=f(hs+(R-hs)*(i+1)/8); l+=dist(q[0],q[1],z[0],z[1]); q=z; } const m=Math.max(6,Math.ceil(l/0.1)), p=[on(o.t0+E*(hs-0.12))]; for(let i=0;i<=m;i++) p.push(f(hs+(R-hs)*i/m));
            return rate(p,rest(R),bendTight(p.concat([at(R+0.15)])),f,hs,R,0,(R-hs)/m); },
            rate=(p,z,r,f,hs,R,w,st)=>{ const q=p.concat(z); q[0]=on(o.t0+E*0.5); const cut=free.reduce((x,d)=>x+bendCuts(q,d.p),0), on2=over(q.slice(3)), v=Math.min(r,0.9)-1.5*Math.max(0,0.35-r)-6*Math.max(0,0.2-r)-(long?1.2*Math.max(0,0.95-hs)-0.1*hs:0)-1.5*cut-(on2?1.2+0.1*on2:0)-w; if(!best||v>best.v+1e-6) best={v,f,hs,R,p:q,st}; return best.v; };
          if(t.still){ const R=o.r[j], p=[on(o.t0+E*0.38)]; for(let s=0.5;s<R;s+=0.1) p.push(o.ease(at(s),s,R)); const v=bendTight(p); if(v>=0.3){ t.p=p.concat(rest(R)); done.push(t); continue; } rate(p,rest(R),v,null,0.5,R,0,0.1); }      /* (as good as straight at the platforms: it stays as it is, unless it has a sharp corner just beyond) */
          if(!long){ if(tryIt(0.5,o.r[j])<0.45){ for(let R=1.3;R<Rm-0.1;R+=0.3) tryIt(0.5,R); tryIt(0.5,Rm); } }      /* (Rm: as far as the platforms of the next station) */
          else for(let hs=1.5;hs>0.45&&!(best&&best.v>1.04);hs-=0.2) for(let k=0;k<9;k++){ const R=Rm-k*0.3; if(k&&R<hs+0.7) break; tryIt(Math.min(hs,Math.max(0.5,R-0.3)),R); }
          // (a line that turns back right behind the station: round in a loop)
          if(best.v<0.42&&best.f!==null||best.v<0.3) for(const hs of long?[1.3,0.9,0.5]:[0.5]) for(const r of [0.6,0.48,0.38,0.3]) for(let R=hs+0.6,l=0;!l;R+=0.3){ if(R>Rm-0.1){ R=Rm; l=1; if(R<hs+0.2) break; } const a=at(R-0.06), b=at(R+0.06), hl=dist(a[0],a[1],b[0],b[1])||1, c=on(o.t0+E*hs), B=at(R), g=bendLoop(c,[ax[0]*E,ax[1]*E],B,[(b[0]-a[0])/hl,(b[1]-a[1])/hl],r), f=s=>g.f((s-hs)/(R-hs)), m=Math.max(6,Math.ceil(g.len/0.12)), p=[on(o.t0+E*(hs-0.12))]; for(let i=0;i<=m;i++) p.push(g.f(i/m)); rate(p,rest(R),r,f,hs,R,0.15*(g.len-dist(c[0],c[1],B[0],B[1])),0.1*(R-hs)/g.len); }
          o.hf[j]=best.hs; o.r[j]=best.R; o.turn[j]=best.f; o.st[j]=best.st||0.1; t.p=best.p; done.push(t); } }
      for(const o of c.m){ const {P,len,t0,sg,on,turn,hf}=o;
        if(turn[0]||turn[1]) w3dKnots(P,[-1,1].flatMap((e,j)=>{ const U=[]; if(turn[j]) for(let s=0.5+o.st[j];s<o.r[j];s+=o.st[j]){ const u=o.u+e*s; U.push(P.loop?(u+len)%len:u); } return U; }).filter(u=>u>0&&u<len),0.002);
        for(let v=0;v<P.pts.length;v++){ const s=w3dOff(P,v,o.u), du=Math.abs(s), j=s<0?0:1, R=o.r[j];
          if(du<R) P.pts[v]=!turn[j]?o.ease(P.pts[v],du,R):du<=hf[j]?on(t0+sg*s):turn[j](du); } } }); }
  for(const L of lines) if(L._p3&&L.stops.length>=2) w3dMoved(L._p3); }
// how long a path is whose points have been moved, and where its stops are on it now
function w3dMoved(P){ const c=P.cum.slice(); for(let i=1;i<P.pts.length;i++) P.cum[i]=P.cum[i-1]+dist(P.pts[i-1][0],P.pts[i-1][1],P.pts[i][0],P.pts[i][1]);
  const now=u=>{ const i=clamp(trainSeg(c,u),1,c.length-1); return lerp(P.cum[i-1],P.cum[i],clamp((u-c[i-1])/((c[i]-c[i-1])||1),0,1)); }; P.eU=P.sU.map(now); for(const v of P.eV) v.u=now(v.u); }
/* No line passes through another, and none runs at the level of the water.
   Where the paths of two lines cross at the same height (other than two tracks of one corridor weaving), one of them
   is taken a level up over the other, or underground a level deeper, easing back to its own height either side: a
   flyover, or a deeper tunnel. The line moved is the one that has far less to go, or else the one whose own stations are
   further from the crossing, and the change of height is over before it reaches them, so no platform is tilted or split
   by it.
   Where a line would meet a river or the shore at about street level (on its ramp, in a cutting), it is lifted onto
   a bridge or pushed down into a tunnel there. */
function w3dCrossings(){ const Ls=lines.filter(L=>L.stops.length>=2&&L._p3), grid=new Map(), out=[];
  // (a line that ends at a stop goes on for as far as the platforms do there)
  const E=Ls.map(({_p3:P})=>{ if(P.loop) return P; const n=P.pts.length, on=(a,b)=>{ const d=dist(a[0],a[1],b[0],b[1])||1, f=W3D_PLAT/2/d; return [a[0]+(a[0]-b[0])*f,a[1]+(a[1]-b[1])*f]; }, z=on(P.pts[n-1],P.pts[n-2]), l=P.cum[n-1]+W3D_PLAT/2; return P.jn?{pts:[...P.pts,z],cum:[...P.cum,l]}:{pts:[on(P.pts[0],P.pts[1]),...P.pts,z],cum:[-W3D_PLAT/2,...P.cum,l]}; });
  Ls.forEach((L,li)=>{ const p=E[li].pts; for(let i=1;i<p.length;i++){ const k=Math.floor((p[i][0]+p[i-1][0])/2)*4099+Math.floor((p[i][1]+p[i-1][1])/2); let c=grid.get(k); if(!c) grid.set(k,c=[]); c.push(li,i); } });
  Ls.forEach((L,li)=>{ const P=L._p3, p=E[li].pts, cp=E[li].cum; for(let i=1;i<p.length;i++){ const ax=p[i-1][0], ay=p[i-1][1], bx=p[i][0], by=p[i][1], gx=Math.floor((ax+bx)/2), gy=Math.floor((ay+by)/2), rx=bx-ax, ry=by-ay, la=Math.hypot(rx,ry); if(la<1e-6) continue;
      for(let oy=-1;oy<=1;oy++) for(let ox=-1;ox<=1;ox++){ const c=grid.get((gx+ox)*4099+gy+oy); if(!c) continue; for(let q=0;q<c.length;q+=2){ const lj=c[q], j=c[q+1]; if(lj<li||lj===li&&j<i+2) continue; const Q=Ls[lj]._p3, q0=E[lj].pts[j-1], q1=E[lj].pts[j], cx=q0[0], cy=q0[1], sx=q1[0]-cx, sy=q1[1]-cy, lb=Math.hypot(sx,sy), den=rx*sy-ry*sx; if(lb<1e-6||Math.abs(den)<1e-9) continue;
          const t=((cx-ax)*sy-(cy-ay)*sx)/den, u=((cx-ax)*ry-(cy-ay)*rx)/den; if(t<0||t>=1||u<0||u>=1) continue;
          const ua=lerp(cp[i-1],cp[i],t), ub=lerp(E[lj].cum[j-1],E[lj].cum[j],u); if(P===Q&&Math.abs(w3dGap(P,ua,ub))<0.9) continue;      /* (a line may cross itself, too) */ out.push({A:P,B:Q,ua,ub,x:ax+rx*t,y:ay+ry*t,par:Math.abs(rx*sx+ry*sy)/(la*lb)}); } } } });
  return out; }
/* The heights of the tracks. A station's come first: the platforms that lie side by side in it (see stPlan) have one height,
   whatever moves one of them moves them all, and what crosses them there is a level further from the street. The track
   is level from one end of a platform to the other, and no change of height for anything in between reaches into one, nor
   to where a branch still runs beside its line and is as high as that. */
function w3dLevelPlan(){ const HP=W3D_PLAT/2+0.1, GR=[], gOf=new Map();
  for(const C of stPlan().list){ const gs=[]; GR.push(gs); for(const c of C.cl){ const m=[c.lead,...c.m.filter(o=>o!==c.lead)].filter(o=>o.L._p3&&o.L._p3.sU&&o.L._p3.sU[o.k]!=null).map(o=>({P:o.L._p3,k:o.k})); if(!m.length) continue; const g={m}; gs.push(g); for(const q of m){ if(!gOf.has(q.P)) gOf.set(q.P,[]); gOf.get(q.P)[q.k]=g; } } }
  // the stop of a line nearest to a place on its track, and how far off that is
  const near=(P,u)=>{ const g=gOf.get(P)||[]; let b=-1, bd=9; for(let k=0;k<g.length;k++) if(g[k]){ const d=Math.abs(w3dGap(P,u,P.sU[k])); if(d<bd){ bd=d; b=k; } } return [b,bd]; }, 
    // whose height a place on a track has: where a branch lies on its line's track or beside it, the line's
    root=(P,u)=>{ for(let i=0;i<9&&P.j&&u<P.j.ut+0.12;i++){ u=jnOn(P,Math.min(u,P.j.ut)); P=P.j.Q; } return [P,u]; },
    // how far to either side of it the track may move up or down with it (k: of a stop itself)
    free=(P,u,k)=>{ const g=gOf.get(P)||[]; let a=P.j?u-P.j.ut:9, b=9; for(let i=0;i<g.length;i++) if(g[i]&&i!==k){ const d=w3dGap(P,u,P.sU[i]); if(d>0) b=Math.min(b,d-HP); else a=Math.min(a,-d-HP); if(Math.abs(d)<HP) return [0,0]; } return [a,b]; },
    move=(P,u,h,d,e)=>{ const n=P.cum[P.cum.length-1], U=[]; for(const j of [0,1]) for(const f of [0,0.25,0.5,0.75,1]){ const q=u+(j?1:-1)*(h[j]+e[j]*f); U.push(P.loop?(q%n+n)%n:q); } if(!h[0]) U.push(u); w3dKnots(P,U); for(let v=0;v<P.pts.length;v++){ const s=w3dOff(P,v,u), j=s<0?0:1, r=Math.abs(s)-h[j]; if(r<e[j]) P.Y[v]+=d[j]*(r<=0?1:1-smooth(r,0,e[j])); } },
    // the track at a place that is no stop, moved up or down there by dY: as gently as there is room for
    bump=(P,u,dY,flat,ease,min)=>{ const [a,b]=free(P,u,-1).map(q=>Math.min(q,ease)); if(Math.min(a,b)<min) return false; const f=[a,b].map(q=>Math.min(flat,q*0.5)); move(P,u,f,[dY,dY],[a-f[0],b-f[1]]); return true; },
    // one platform, level at the height y
    level=(P,k,y)=>{ const u=P.sU[k], at=d=>w3dHAt(P,P.loop?((u+d)%P.cum[P.cum.length-1]+P.cum[P.cum.length-1])%P.cum[P.cum.length-1]:u+d); if([-HP,-0.4,-0.2,0,0.2,0.4,HP].every(d=>Math.abs(at(d)-y)<0.0006)) return false;
      const d=[-HP,HP].map(q=>y-at(q)), F=free(P,u,k), e=d.map((q,j)=>Math.max(0.06,Math.min(F[j]-HP,Math.max(0.15,Math.abs(q)*28)))); move(P,u,[HP,HP],d,e); for(let v=0;v<P.pts.length;v++) if(Math.abs(w3dOff(P,v,u))<=HP+1e-6) P.Y[v]=y; return true; },
    put=(g,y)=>{ let any=false; for(const q of g.m) if(level(q.P,q.k,y)) any=true; return any; }, high=g=>w3dHAt(g.m[0].P,g.m[0].P.sU[g.m[0].k]);
  const stand=()=>{ let any=false; jnY(); for(const gs of GR){ const done=[]; for(const g of gs){ let y=high(g); if(y>-0.055&&y<0.03) y=y<-0.012?-0.068:TRK;      /* (a station half way up is put on the full viaduct, clear over any street beneath, or underground) */
      if(done.length&&done[0]>0.003&&y>0.003) y=UGY;      /* above ground, what crosses the main ones goes underground through the station: one station, its platforms on two levels */
      for(let n=0;n<8;n++){ const h=done.find(q=>Math.abs(q-y)<0.06); if(h==null) break; y=y>0.003&&h>0.003?Math.max(y,h)+0.072:Math.min(y,h)-0.068; } done.push(y); if(put(g,y)) any=true; } } return any; };
  /* Who makes way for whom, place by place: it is the same one wherever two lines cross near there, and never in a ring, or
     each would push the next one ever deeper. A branch counts as its line as long as its height follows that one's. */
  const deep=y=>y<-0.36||y>0.31, yields=[], who=(P,u)=>{ for(let i=0;i<9&&P.j&&u<P.j.ut+2.4;i++){ u=jnOn(P,Math.min(u,P.j.ut)); P=P.j.Q; } return P; },
    below=(a,b,c)=>{ const seen=new Set([a]), q=[a]; while(q.length){ const p=q.pop(); for(const y of yields) if(y.a===p&&!seen.has(y.b)&&dist(y.x,y.y,c.x,c.y)<5){ if(y.b===b) return true; seen.add(y.b); q.push(y.b); } } return false; };
  const XS=w3dCrossings().filter(c=>!jnSame(c.A,c.B,c.ua,c.ub)), sep=()=>{ let any=false; for(let pass=0;pass<5;pass++){ let n=0; jnY();
    for(const c of XS){ const [A,ua]=root(c.A,c.ua), [B,ub]=root(c.B,c.ub), ya=w3dHAt(A,ua), yb=w3dHAt(B,ub), self=A===B?Math.abs(w3dGap(A,ua,ub)):9; if(self<0.9) continue;
      const [ka,ra]=near(A,ua), [kb,rb]=near(B,ub), roof=(y,o,r,q)=>r<W3D_PLAT/2+0.27&&q>W3D_PLAT/2+0.7&&y>0.003&&o>y&&o<y+0.158; if(Math.abs(ya-yb)>=0.058&&!roof(ya,yb,ra,rb)&&!roof(yb,ya,rb,ra)) continue;
      const both=ya>0.003&&yb>0.003, ga=ka<0?null:gOf.get(A)[ka], gb=kb<0?null:gOf.get(B)[kb], flat=clamp(0.09/Math.sqrt(Math.max(1e-6,1-c.par*c.par)),0.25,1.5);      /* (flat: for how long the two are on top of one another: the smaller the angle, the longer) */
      if(ga&&gb&&Math.max(ra,rb)<W3D_PLAT/2+0.7&&ga!==gb&&Math.abs(high(ga)-high(gb))<0.058){      // both are at their platforms here (an interchange): one whole station moves a level, platforms and all
        const mA=both?ya>=yb:ya<=yb, [g,o]=mA?[ga,gb]:[gb,ga]; put(g,both?high(o)+0.072:high(o)-0.068); jnY(); n++; continue; }
      // up over it if both are in the air and the other is not higher already; otherwise down under it
      const to=(yO,rO)=>both?yO+(rO<W3D_PLAT/2+0.27?0.165:0.072):yO-0.068, by=q=>Math.abs(to(q[3],q[5])-q[2]), Q=[[A,ua,ya,yb,ra,rb],[B,ub,yb,ya,rb,ra]].sort((p,q)=>by(p)<by(q)*0.5?-1:by(q)<by(p)*0.5?1:q[4]-p[4]); let na=who(A,ua), nb=who(B,ub); if(na===nb){ na=A; nb=B; } const w=na===nb?null:below(na,nb,c)?A:below(nb,na,c)?B:0; if(w&&w!==Q[0][0]) Q.reverse();
      // (over another's platforms it has to clear their roof as well; and where there is hardly any room, a steep ramp is better than none)
      for(const [i,min] of w?[[0,0.3],[0,0.12],[1,0.3],[1,0.12]]:[[0,0.3],[1,0.3],[0,0.12],[1,0.12]]){ const [P,u,yM,yO,r,rO]=Q[i], ease=Math.min(Math.max(clamp(r-W3D_PLAT/2-0.12,0.6,3.6),flat*2),self*0.7), y=to(yO,rO); if(!deep(y)&&bump(P,u,y-yM,Math.max(flat,Math.min(0.5,ease*0.3)),ease,min)){ if(w===0) yields.push(P===A?{a:na,b:nb,x:c.x,y:c.y}:{a:nb,b:na,x:c.x,y:c.y}); jnY(P); n++; break; } } }
    if(!n) break; any=true; } jnY(); return any; }; stand(); sep();
  // nothing at water level
  for(const L of lines){ const P=L._p3; if(!P||L.stops.length<2) continue; const n=P.pts.length, wet=P.pts.map(q=>waterSD(q[0],q[1])<0.12); let a=-1;
    for(let v=0;v<=n;v++){ const bad=v<n&&wet[v]&&P.Y[v]>-0.116&&P.Y[v]<0.05; if(bad&&a<0) a=v; if(!bad&&a>=0){ const b=v-1; let ym=0; for(let k=a;k<=b;k++) ym+=P.Y[k]; ym/=(b-a+1);
        // over it or under it, whichever the line is nearer to; the points either side ease to that height, but never back into the band
        const down=ym<-0.01, T=down?-0.12:0.054, u=(P.cum[a]+P.cum[b])/2, hw=(P.cum[b]-P.cum[a])/2+0.2;
        for(let k=0;k<n;k++){ const du=Math.abs(w3dOff(P,k,u)); if(du>=hw+1.6||((k<a||k>b)&&wet[k])) continue; const ny=lerp(P.Y[k],T,1-smooth(du,hw,hw+1.6)); P.Y[k]=down?Math.min(P.Y[k],ny):Math.max(P.Y[k],ny); } a=-1; } } }
  for(let i=0;i<5;i++){ stand(); if(!sep()) break; }      /* and again, for crossings and platforms those rules brought back together */
  // Last: no part of a ramp (track too low for a street beneath it, and not yet covered) lies over a street or the railway.
  // Such a point is taken right up (to the low end of the viaduct) or right down (into the covered way), whichever it is
  // nearer, and the track between it and that end is made to keep climbing or falling, so the ramp is steeper there.
  // Tested all along the track, not only at its points: a ramp between two points can pass over a street half way along.
  // Both ends of such a stretch are moved, and the rest of the way to the viaduct (or the covered way) with them; beyond
  // it the ramp goes on at a slope (lean).
  const onIt=(x,z)=>w3dOnRoad(x,z,0.035)||railDist(x,z)<0.14;
  const ramps=()=>{ for(const L of lines){ const P=L._p3; if(!P||L.stops.length<2) continue; const n=P.pts.length, Y=P.Y, UP=0.05, DN=-0.055, lean=(v,d,s)=>{ for(let q=v+d;q>=0&&q<n;q+=d){ const y=Y[v]-s*0.35*Math.abs(P.cum[q]-P.cum[v]); if((Y[q]-y)*s>=0) break; Y[q]=y; } }, upBand=y=>y>=-0.002&&y<UP, dnBand=y=>y<-0.002&&y>DN;
    for(let pass=0;pass<4;pass++){ let moved=false;
      for(let v=1;v<n;v++){ if(P.hill&&(P.hill[v]||P.hill[v-1])) continue; const a=P.pts[v-1], b=P.pts[v], m=Math.max(1,Math.ceil(dist(a[0],a[1],b[0],b[1])/0.04)); let hy=null;
        for(let k=0;k<=m&&hy==null;k++){ const f=k/m, y=lerp(Y[v-1],Y[v],f); if(!(y<0.047&&y>-0.052)) continue; if(onIt(lerp(a[0],b[0],f),lerp(a[1],b[1],f))) hy=y; }
        if(hy==null) continue; moved=true;
        if(hy>=-0.002){ let k=v-1; while(k>=0&&upBand(Y[k])) k--; if(k>=0&&Y[k]>=UP){ for(let q=k+1;q<=v;q++) Y[q]=Math.max(Y[q],UP); lean(v,1,1); } else { let q=v; while(q<n&&upBand(Y[q])) q++; for(let r=v-1;r<q;r++) Y[r]=Math.max(Y[r],UP); lean(v-1,-1,1); } }      /* up to the viaduct, on whichever side it is */
        else { let k=v-1; while(k>=0&&dnBand(Y[k])) k--; if(k>=0&&Y[k]<=DN){ for(let q=k+1;q<=v;q++) Y[q]=Math.min(Y[q],DN); lean(v,1,-1); } else { let q=v; while(q<n&&dnBand(Y[q])) q++; for(let r=v-1;r<q;r++) Y[r]=Math.min(Y[r],DN); lean(v-1,-1,-1); } } }      /* or down into the covered way */
      if(!moved) break; } } };
  // (a ramp pushed along by a street under it can run into a platform: that is level again before anything else counts)
  for(let i=0;i<4;i++){ ramps(); const a=stand(), b=sep(); if(!a&&!b) break; } }
/* The places a city is known by, as models rather than icons: the main line railway with its tracks and a train on it,
   the central station (platforms under canopies, a hall with a clock tower, a footbridge), the coach station (a
   canopy over the bays, coaches waiting) and every airport (runways with their markings, taxiways, a terminal with
   piers, a control tower, aircraft at the stands, hangars). All of it goes into the same mesh as the metro stations. */
function w3dLandmarks(parts,spots,signs){ const T=w3d.T, B0=G.bounds, texB=w3dBoxes();
  // a block in one of the city's own facade materials, placed in a landmark's frame (centre cx,cz, turned by a)
  const texAt=(cx,cz,a,lx,lz,w,d,h,kind,hh)=>{ const ca=Math.cos(a), sa=Math.sin(a), wx=cx+ca*lx-sa*lz, wz=cz+sa*lx+ca*lz; texB.building({x:wx-w/2,y:wz-d/2,w,d,h:h/BZ3,a},0,hh||7,false,kind); };
  const frame=(x,z,a)=>{ const Fm=new T.Matrix4().makeTranslation(x,0,z).multiply(new T.Matrix4().makeRotationY(-a)); return {Fm,B:(w,h,d,lx,y,lz,c)=>{ const q=w3dBox(w,h,d,lx,y,lz,c); q.m=Fm.clone().multiply(q.m); parts.push(q); },
    R:(w,h,d,lx,y,lz,c,rot)=>{ parts.push({g:new T.BoxGeometry(w,h,d),m:Fm.clone().multiply(new T.Matrix4().makeTranslation(lx,y,lz)).multiply(rot),c}); },
    C:(r0,r1,h,lx,y,lz,c,seg,rot)=>{ let m=Fm.clone().multiply(new T.Matrix4().makeTranslation(lx,y,lz)); if(rot) m=m.multiply(rot); parts.push({g:new T.CylinderGeometry(r0,r1,h,seg||14),m,c}); }}; };
  // --- main line: ballast, two tracks, masts
  const rl=densify(railV().filter(p=>p[0]>B0[0]-3&&p[0]<B0[2]+3&&p[1]>B0[1]-3&&p[1]<B0[3]+3),0.25);
  if(rl.length>2){ const cum=[0]; for(let i=1;i<rl.length;i++) cum.push(cum[i-1]+dist(rl[i-1][0],rl[i-1][1],rl[i][0],rl[i][1]));
    // where the line crosses water it climbs onto a bridge (level again by the time it reaches a station): a deep girder on piers standing in the bed
    const RBR=0.032, wetR=rl.map(q=>waterSD(q[0],q[1])<0.06), dW=new Float32Array(rl.length).fill(1e9), sts=[G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]; { let d=1e9; for(let i=0;i<rl.length;i++){ d=wetR[i]?0:d+(i?cum[i]-cum[i-1]:0); dW[i]=d; } d=1e9; for(let i=rl.length-1;i>=0;i--){ d=wetR[i]?0:d+(i<rl.length-1?cum[i+1]-cum[i]:0); if(d<dW[i]) dW[i]=d; } }
    const lift=rl.map((q,i)=>{ let ds=1e9; for(const st of sts) ds=Math.min(ds,dist(st.x,st.y,q[0],q[1])); return RBR*(1-smooth(dW[i],0.15,1.5))*smooth(ds,0.95,1.7)+railSinkAt(q[0],q[1]); }), r3=(pts)=>pts.map((q,i)=>[q[0],q[1],TRK+lift[i]]), rl3=r3(rl);
    w3d.railP={pts:rl,cum,len:cum[cum.length-1],lift};
    const ball=new T.Mesh(w3dRibbon(rl3,0.036,0.0032,0.0032),new T.MeshStandardMaterial({color:0x8f877b,roughness:1})); ball.receiveShadow=true; w3dAddCut(ball);
    { const u=tkU('bed'), m=new T.Mesh(w3dSweep(rl3.map((q,i)=>[q[0],q[1],q[2]-TRK,cum[i]]),[[-TK_W,0.0037,TK_W,0.0037,u[0],u[1]]]),w3dTkMats().via); m.receiveShadow=true; w3dAddCut(m); }      /* the same painted track as the metro's (22-track3d) */
    { const gm=new T.MeshStandardMaterial({color:0x6f7a84,roughness:0.6,metalness:0.3}), cm=new T.MeshStandardMaterial({color:0xb5b1a8,roughness:0.9}); let a0=-1;
      for(let i=0;i<=rl.length;i++){ const up=i<rl.length&&lift[i]>0.0015; if(up&&a0<0) a0=i; if(!up&&a0>=0){ const seg=rl3.slice(Math.max(0,a0-1),i+1), off=Math.max(0,a0-1); if(seg.length>1){ const dk=w3dAdd(new T.Mesh(w3dRibbon(seg,0.04,0,0.012),cm)); dk.castShadow=true; dk.receiveShadow=true; const em=w3dAdd(new T.Mesh(w3dRibbon(seg,0.034,-0.011,0.05),cm)); em.receiveShadow=true;
            for(const sd of [1,-1]) w3dAdd(new T.Mesh(w3dRibbon(offsetPts(seg.map(q=>[q[0],q[1]]),sd*0.041).map((q,k)=>[q[0],q[1],seg[k][2]]),0.0016,0.016,0.03),gm)).castShadow=true; } a0=-1; } }
      let acc=0; for(let i=1;i<rl.length;i++){ acc+=cum[i]-cum[i-1]; if(acc<0.5||!(waterSD(rl[i][0],rl[i][1])<-0.08)) continue; acc=0; const a=Math.atan2(rl[i][1]-rl[i-1][1],rl[i][0]-rl[i-1][0]), F=frame(rl[i][0],rl[i][1],a); w3d.pierPts.push([rl[i][0],rl[i][1],0]); F.B(0.02,lift[i]-W3D_BED,0.09,0,(lift[i]+W3D_BED)/2-0.012,0,0xa9a59c); F.B(0.03,0.006,0.1,0,lift[i]-0.014,0,0xb5b1a8); } }
    let acc=0; for(let i=1;i<rl.length;i++){ acc+=cum[i]-cum[i-1]; if(acc<0.4||w3dHt(rl[i][0],rl[i][1])>0.02||lift[i]<-0.002) continue; acc=0; const a=Math.atan2(rl[i][1]-rl[i-1][1],rl[i][0]-rl[i-1][0]), F=frame(rl[i][0],rl[i][1],a), ly=lift[i]; F.B(0.0016,0.05,0.0016,0,0.025+ly,0.034,0x8a9099); F.B(0.0012,0.0012,0.068,0,0.049+ly,0,0x8a9099); }
    // where the line goes down into its tunnel under an airport: the ground is masked out over an open cutting (as for the
    // metro), a concrete trough carries the track down, and a portal frames the mouth of the tunnel
    { let a0=-1; for(let i=0;i<=rl.length;i++){ const open=i<rl.length&&lift[i]<-0.001&&lift[i]>-0.05; if(open&&a0<0) a0=i; if(!open&&a0>=0){ const pc=rl3.slice(Math.max(0,a0-1),Math.min(rl.length,i+1)); if(pc.length>1){
          const mk=new T.Mesh(w3dRibbon(pc.map(q=>[q[0],q[1]]),0.0395,0.0012,0),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:T.AlwaysStencilFunc,stencilFail:T.ReplaceStencilOp,stencilZFail:T.ReplaceStencilOp,stencilZPass:T.ReplaceStencilOp})); mk.renderOrder=-10; w3dAdd(mk);
          const tr=w3dAdd(new T.Mesh(w3dTrough(pc.map(q=>[q[0],q[1],q[2]-TRK]),0.039,0.011),new T.MeshStandardMaterial({color:0xb9b6ae,roughness:0.9,side:T.DoubleSide}))); tr.receiveShadow=true; } a0=-1; } }
      for(let i=1;i<rl.length;i++){ const d0=lift[i-1]<-0.05, d1=lift[i]<-0.05; if(d0===d1) continue; const k=d1?i:i-1, a=Math.atan2(rl[i][1]-rl[i-1][1],rl[i][0]-rl[i-1][0]), F=frame(rl[k][0],rl[k][1],a), y=lift[k];
        F.B(0.014,-y+0.01,0.012,0,y/2+0.005,0.046,0xb5b1a8); F.B(0.014,-y+0.01,0.012,0,y/2+0.005,-0.046,0xb5b1a8); F.B(0.014,-y-0.05+0.012,0.104,0,(y+0.05+0.012)/2,0,0xb5b1a8); F.B(0.016,0.004,0.11,0,0.012,0,0x8f8b82); } }
    // level crossings: where a street crosses the railway at ground level, a plank deck between the rails, and on each side
    // a warning post (crossbuck, two red lamps) at the kerb on the traffic's own side (right, or left where traffic keeps left), with a striped
    // half barrier (raised) that closes only the lane coming towards the track, so nobody is ever shut in between the arms
    if(G.rn){ const Rn=G.rn, seen=w3d.lxPts=[]; for(let i=1;i<rl.length;i++){ if(Math.abs(lift[i])>0.0015||Math.abs(lift[i-1])>0.0015) continue; const c=rnCross(Rn,rl[i-1][0],rl[i-1][1],rl[i][0],rl[i][1]); if(!c) continue;
        const e=c.e, cls=Rn.ec[e]; if(cls>=4||seen.some(q=>Math.abs(q[0]-c.x)<0.3&&Math.abs(q[1]-c.y)<0.3)) continue; if(waterSD(c.x,c.y)<0.1||w3dHt(c.x,c.y)>0.02) continue; seen.push([c.x,c.y]);
        const ra=Math.atan2(rl[i][1]-rl[i-1][1],rl[i][0]-rl[i-1][0]), pa=Rn.ea[e], pb=Rn.eb[e], b=Math.atan2(Rn.y[pb]-Rn.y[pa],Rn.x[pb]-Rn.x[pa]), w=ROAD_W[cls]/2, sn=Math.max(0.35,Math.abs(Math.sin(b-ra)));
        { const F=frame(c.x,c.y,ra); F.B(2*w/sn+0.02,0.0012,0.038,0,0.0038,0,0x4b4d52); for(const r of [W3D_TO+TK_GA,W3D_TO-TK_GA,-W3D_TO+TK_GA,-W3D_TO-TK_GA]) F.B(2*w/sn+0.02,0.0010,0.0011,0,0.0042,r,0x9a9da1); }      // the deck, level with the railheads, rails showing through it
        const F=frame(c.x,c.y,b), xo=0.019/sn+0.022, rot=t=>new T.Matrix4().makeRotationX(t);
        for(const sd of [1,-1]){ const zp=-sd*DRIVE*(w+0.01), x=sd*xo, toward=-Math.sign(zp);
          F.B(0.0018,0.034,0.0018,x,0.017,zp,0x2c2c2e);                                                    // the post
          for(const t of [0.785,-0.785]) F.R(0.0006,0.0026,0.013,x+sd*0.0012,0.031,zp,0xf2c200,rot(t));     // crossbuck, yellow
          for(const t of [0.785,-0.785]) F.R(0.0007,0.0008,0.013,x+sd*0.0013,0.031,zp,0x1d1d1f,rot(t));     // its black edge
          F.B(0.0012,0.004,0.013,x+sd*0.0011,0.0235,zp,0x1d1d1f); for(const o of [-0.0045,0.0045]) F.B(0.0008,0.0034,0.0034,x+sd*0.0019,0.0235,zp+o,0xd8262a);      // the lamps
          F.B(0.004,0.006,0.004,x,0.008,zp+toward*0.003,0x2c2c2e);                                           // the barrier's housing
          const L=Math.min(w+0.004,0.075), n=6, tl=0.17; for(let k=0;k<n;k++){ const f=(k+0.5)/n*L; F.R(0.0013,L/n,0.0013,x,0.011+Math.cos(tl)*f,zp+toward*Math.sin(tl)*f,k%2?0x1d1d1f:0xf2c200,rot(toward*tl)); } } } }      /* the arm, up */
    // an intercity train: eight long cars, white with a blue band
    const cp=[], CL=0.165; cp.push(w3dBox(CL,0.026,0.02,0,0.016,0,0xf2f3f5),w3dBox(CL*0.99,0.0045,0.0204,0,0.0105,0,0x2f5fb5),w3dBox(CL*0.92,0.007,0.0206,0,0.02,0,0x2a3644),w3dBox(CL*0.96,0.002,0.016,0,0.03,0,0xc4c9cf)); for(const e of [-1,1]) cp.push(w3dBox(0.003,0.014,0.016,e*(CL/2+0.0004),0.018,0,0x1d2530));
    for(const e of [-1,1]) cp.push(w3dBox(0.0012,0.002,0.004,e*(CL/2+0.002),0.008,0.006,0xfff3c4),w3dBox(0.0012,0.002,0.004,e*(CL/2+0.002),0.008,-0.006,0xfff3c4));
    const im=new T.InstancedMesh(w3dMerge(cp),w3d.railTM||(w3d.railTM=w3dVehMat({roughness:0.3,metalness:0.35})),8); im.castShadow=true; im.frustumCulled=false; w3dAdd(im); w3d.railT={m:im,n:8,cl:CL+0.006}; } else { w3d.railP=null; w3d.railT=null; }
  // --- central station
  w3d.hubs=[];      /* where a metro station under one of these buildings comes up: inside the building, by a passage (see the stations) */
  for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ const site=railSite(st), PL=1.5, sd=site.sd, a=site.a, c=[site.x,site.y], F=frame(c[0],c[1],a);
    for(const z of [-0.053,0.053]){ F.B(PL,0.008,0.03,0,0.004,z,0xbdbab3); F.B(PL,0.0005,0.003,0,0.0083,z-Math.sign(z)*0.0125,0xf2c200); F.B(PL*0.9,0.0025,0.036,0,0.047,z,0xe9e9e4); for(let x=-PL*0.42;x<=PL*0.42;x+=0.14) F.B(0.0025,0.039,0.0025,x,0.0275,z+Math.sign(z)*0.008,0xcfd4da); for(const x of [-0.4,0,0.4]){ F.B(0.05,0.006,0.001,x,0.036,z,0x1f3f8f); F.B(0.02,0.003,0.005,x+0.12,0.0095,z,0x6d7480); } }
    F.B(0.03,0.004,0.16,0.64,0.058,0,0xcfd2d6); F.B(0.03,0.012,0.002,0.64,0.064,-0.079,0x9aa7b3); F.B(0.03,0.012,0.002,0.64,0.064,0.079,0x9aa7b3); for(const z of [-0.075,0.075]) F.B(0.03,0.058,0.012,0.64,0.029,z,0xcfd2d6);
    // the train shed: a glazed barrel vault on iron ribs over the tracks and platforms, open at both ends, a lantern along its ridge
    { const SL=1.04, SR=0.088, SY=0.82, arch=(len,r,x,c,y0)=>parts.push({g:new T.CylinderGeometry(r,r,len,20,1,true,0,Math.PI),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(x,y0||0,0)).multiply(new T.Matrix4().makeScale(1,SY,1)).multiply(new T.Matrix4().makeRotationZ(Math.PI/2)),c});
      arch(SL,SR,0,0xa9c3d3); for(let x=-SL/2;x<=SL/2+1e-6;x+=SL/8) arch(0.008,SR+0.0012,x,0x5f6b76); arch(SL*0.9,0.02,0,0xe4edf2,SR*SY-0.012);
      for(const z of [-SR,SR]){ F.B(SL,0.004,0.006,0,0.002,z,0x6d7780); for(let x=-SL/2;x<=SL/2+1e-6;x+=SL/8) F.B(0.004,0.012,0.004,x,0.006,z,0x5f6b76); }
      for(const e of [-1,1]){ F.B(0.003,0.02,SR*2,e*SL/2,SR*SY-0.006,0,0x5f6b76); for(const z of [-SR*0.62,SR*0.62]) F.B(0.003,SR*SY*0.78,0.003,e*SL/2,SR*SY*0.39,z,0x5f6b76); } }       // footbridge and its stair towers
    const hz=sd*0.135, ca_=Math.cos(a), sa_=Math.sin(a), hs_=hashInt(Math.round(c[0]*31+c[1]*17)), wall=(lx,lz,w,d,h,kind)=>{ const wx=c[0]+ca_*lx-sa_*lz, wz=c[1]+sa_*lx+ca_*lz; texB.building({x:wx-w/2,y:wz-d/2,w,d,h:h/BZ3,a},0,hs_,false,kind); };
    // the hall in real masonry: brick wings with rows of windows either side of a rendered centre block, under tiled roofs
    wall(-0.29,hz,0.32,0.1,0.1,'brick'); wall(0.29,hz,0.32,0.1,0.1,'brick'); wall(0,hz,0.26,0.11,0.13,'plaster'); wall(-0.38,hz,0.05,0.05,0.22,'plaster');
    F.B(0.9,0.004,0.108,0,0.102,hz,0x8c4a3a); F.B(0.27,0.004,0.118,0,0.132,hz,0x8c4a3a);
    for(const x of [-0.06,0,0.06]) F.B(0.036,0.07,0.0008,x,0.045,hz+sd*0.0555,0x55697a);
    F.B(0.058,0.006,0.058,-0.38,0.223,hz,0x8c4a3a); F.C(0.0001,0.03,0.05,-0.38,0.251,hz,0x5a6068,4,new T.Matrix4().makeRotationY(Math.PI/4)); F.C(0.016,0.016,0.002,-0.38,0.19,hz+sd*0.0262,0xf7f4ea,16,new T.Matrix4().makeRotationX(Math.PI/2));
    // a portico of columns under a stepped attic on the entrance front, wings with cornices, and a forecourt with a taxi rank
    for(const x of [-0.085,-0.051,-0.017,0.017,0.051,0.085]) F.C(0.0038,0.0044,0.062,x,0.031,hz+sd*0.066,0xf1ece0,10); F.B(0.2,0.008,0.022,0,0.066,hz+sd*0.064,0xe9e2d4); F.B(0.17,0.008,0.02,0,0.074,hz+sd*0.064,0xe9e2d4); F.B(0.11,0.007,0.018,0,0.0815,hz+sd*0.064,0xe9e2d4); F.B(0.21,0.003,0.03,0,0.0015,hz+sd*0.07,0xd9d3c6);
    for(const e of [-1,1]){ F.B(0.33,0.006,0.106,e*0.29,0.095,hz,0xd8d0c0); F.B(0.012,0.1,0.104,e*0.45,0.05,hz,0xdcd4c4); }
    // the forecourt (its roads are streets: see railRoads): the pavement under the set-down deck up to the lower doors, a canopy over the deck's kerb at the upper doors, a taxi rank across the pick-up road
    F.B(1.7,0.0012,0.145,0,0.0006,sd*0.2625,0xcfc8b8); F.B(0.86,0.003,0.05,0,RAIL_DY+0.036,sd*0.215,0xe9ecef); for(let x=-0.4;x<=0.4+1e-6;x+=0.2) F.B(0.004,0.034,0.004,x,RAIL_DY+0.018,sd*0.236,0xa9b0b9);
    // the bus stop at the arrivals kerb under the deck (or, where the ramps are the plain ones, on the pavement beyond the pick-up road), and the taxi pool under the deck, off the road, its bays marked
    if(railPlan(st)){ F.B(0.2,0.0025,0.02,-0.3,0.0245,sd*0.299,0xe9ecef); for(const x of [-0.39,-0.21]) F.B(0.0025,0.0235,0.0025,x,0.012,sd*0.293,0x8a9099); } else { F.B(1.2,0.0012,0.05,0,0.0006,sd*0.48,0xcfc8b8); F.B(0.2,0.003,0.022,0.3,0.026,sd*0.488,0xe9ecef); for(const x of [0.21,0.39]) F.B(0.003,0.026,0.003,x,0.013,sd*0.496,0x8a9099); }
    F.B(0.26,0.0008,0.05,0.32,0.0016,sd*0.25,0x55585e); for(let k=0;k<=5;k++) F.B(0.0016,0.0009,0.046,0.19+k*0.052,0.0019,sd*0.25,0xe8c020);
    for(let k=0;k<5;k++){ F.B(0.026,0.007,0.012,0.216+k*0.052,0.0045,sd*0.25,k%2?0xe8c020:0xf2f2f2); F.B(0.014,0.005,0.011,0.214+k*0.052,0.0095,sd*0.25,0x2b3440); }
    const nx=-Math.sin(a), ny=Math.cos(a); spots.push({x:c[0]+nx*sd*0.07,y:c[1]+ny*sd*0.07,hx:Math.cos(a),hy:Math.sin(a),len:PL+0.1,half:0.25,h:0.26,g:1,lm:1}); w3d.hubs.push({x:c[0]+nx*sd*0.135,y:c[1]+ny*sd*0.135,r:1.7});
    signs.push({m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0,0.098,hz+sd*0.0562)).multiply(new T.Matrix4().makeRotationY(sd>0?0:Math.PI)),w:0.19,h:0.014,text:nm(st===G.fac.station?{k:'rail'}:facName(st)),c:'#3c4252'}); }
  // --- coach station
  for(const co of [G.fac.coach,...(G.fac2||[]).filter(f=>f.t==='coach')]){ const cs=coachSite(co), x=cs.x, z=cs.y, a=cs.a;
    const F=frame(x,z,a), RY=t=>new T.Matrix4().makeRotationY(t), RX=t=>new T.Matrix4().makeRotationX(t); F.B(0.6,0.0014,0.36,0,0.0007,0,0x55585e); F.B(0.6,0.003,0.006,0,0.0015,0.178,0xb9b6ae); for(const e of [-1,1]) F.B(0.006,0.003,0.36,e*0.298,0.0015,0,0xb9b6ae);
    // the hall: glass front to the street under a floating roof, a clock and a sign pylon
    texAt(x,z,a,0,-0.135,0.4,0.075,0.05,'plaster',hashInt(Math.round(x*13+z*7))); F.B(0.36,0.034,0.0008,0,0.022,-0.1732,0x4f6678); for(let k=-4;k<=4;k++) F.B(0.0025,0.036,0.0012,k*0.04,0.022,-0.1736,0xdfe3e7); F.B(0.44,0.005,0.1,0,0.0535,-0.14,0x2f6fae); F.B(0.45,0.0015,0.11,0,0.0568,-0.14,0xe9ecef);
    F.B(0.012,0.11,0.012,-0.25,0.055,-0.14,0xdfe3e7); F.B(0.05,0.03,0.014,-0.25,0.1,-0.14,0x0f7a5c);
    // seven bays set at an angle under a saw-tooth canopy, a coach in most of them
    const BC=[0xd9534f,0x2f6fae,0xf2f2f2,0x4f9e62,0xe0a030,0x7a5aa6,0xf2f2f2];
    for(let k=0;k<7;k++){ const bx=-0.24+k*0.08; F.R(0.076,0.003,0.1,bx,0.043,-0.035,k%2?0xe9ecef:0xcfd8df,new T.Matrix4().makeRotationZ(0.2)); F.B(0.002,0.012,0.1,bx+0.037,0.045,-0.035,0x7f8a96); F.B(0.003,0.04,0.003,bx-0.03,0.02,-0.075,0xa9b0b9); F.B(0.003,0.044,0.003,bx+0.03,0.022,0.015,0xa9b0b9); F.R(0.002,0.0003,0.11,bx+0.04,0.0016,0.0,0xe6e6e6,RY(0.42));
      if(k%4!==3){ F.R(0.024,0.022,0.078,bx+0.012,0.0135,0.04,BC[k],RY(0.42)); F.R(0.0245,0.008,0.07,bx+0.012,0.018,0.04,0x2b3440,RY(0.42)); F.R(0.02,0.002,0.06,bx+0.012,0.0255,0.04,0xe6e9ec,RY(0.42)); } }
    for(let k=-2;k<=2;k++) F.B(0.05,0.004,0.03,k*0.075,0.0595,-0.14,0x9fc3d9); F.B(0.03,0.01,0.03,0.17,0.0625,-0.16,0xb7bcc2); F.C(0.012,0.012,0.0016,0,0.04,-0.1745,0xf7f4ea,14,new T.Matrix4().makeRotationX(Math.PI/2)); for(const e of [-0.21,0.21]){ F.C(0.006,0.008,0.012,e,0.006,-0.19,0x8a8a86,8); F.C(0.014,0.014,0.02,e,0.022,-0.19,0x5f8f45,8); }
    F.B(0.5,0.006,0.012,0,0.0035,-0.09,0xc9c6bf);      // the passenger kerb along the bays
    // coaches waiting on the far side, the way in and out marked on the yard
    for(let k=0;k<3;k++){ F.B(0.078,0.022,0.024,-0.17+k*0.13,0.0135,0.135,BC[(k+2)%7]); F.B(0.072,0.008,0.0245,-0.17+k*0.13,0.018,0.135,0x2b3440); } for(const e of [-1,1]){ F.B(0.05,0.0003,0.004,e*0.24,0.0016,0.09,0xf2c200); F.B(0.012,0.0003,0.016,e*0.24+e*0.02,0.0016,0.09,0xf2c200); }
    spots.push({x,y:z,hx:Math.cos(a),hy:Math.sin(a),len:0.62,half:0.2,h:0.07,g:1,lm:1}); w3d.hubs.push({x:x-Math.sin(a)*-0.13,y:z+Math.cos(a)*-0.13,r:1.3});
    signs.push({m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0,0.06,-0.094)).multiply(new T.Matrix4().makeRotationY(Math.PI)),w:0.2,h:0.012,text:nm(co===G.fac.coach?{k:'coach'}:facName(co)),c:'#0f7a5c'}); }
  w3dForecourts(); w3d.apm=[]; w3d.fcLots=[]; const planes=[];
  // --- airports
  for(const ap of [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')]){ if(!ap||ap.x==null) continue; w3d.hubs.push({x:ap.term.x,y:ap.term.y,r:0,air:ap}); const a=ap.a, F=frame(ap.x,ap.y,a), ca=Math.cos(a), sa=Math.sin(a), tz=(ap.term.x-ap.x)*-sa+(ap.term.y-ap.y)*ca, ts=tz>=0?1:-1, RW=0x3a3d43, wl=0xf0f0f0;
    for(const [z,L,w] of [[-2.6,19,1.1],[2.2,15,0.9]]){ F.B(L,0.006,w,0,0.003,z,RW); for(let x=-L/2+1;x<L/2-0.8;x+=0.5) F.B(0.25,0.001,0.035,x,0.0062,z,wl); for(const e of [-1,1]){ for(let k=-3;k<=3;k++) F.B(0.35,0.001,0.05,e*(L/2-0.4),0.0062,z+k*w*0.12,wl); F.B(L,0.001,0.02,0,0.0062,z+e*(w/2-0.05),wl); } }
    F.B(0.22,0.005,4.8,-5,0.0025,-0.2,0x4a4d53); F.B(0.22,0.005,4.8,5,0.0025,-0.2,0x4a4d53); F.B(0.22,0.005,Math.abs(tz)-2.3,0,0.0025,ts*(Math.abs(tz)-2.3)/2,0x4a4d53); F.B(15,0.005,0.22,0,0.0025,tz-ts*2.3,0x4a4d53);
    F.B(14,0.0048,1.95,0,0.0024,tz-ts*1.22,0xb5b4ae);                                                               // apron
    const o=airPlan(ap), sgn=(x,y,z,w,h,text)=>signs.push({m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(x,y,z)).multiply(new T.Matrix4().makeRotationY(ts>0?0:Math.PI)),w,h,text,c:'#1d3b8f'});
    const park=(x,z,dir)=>{ const h=hashInt(Math.round((ap.x+x*7)*13)+Math.round(ap.y*17)+Math.round(z*31)); if(h%10<3) return; const q=[ap.x+ca*x-sa*z,ap.y+sa*x+ca*z]; planes.push([q[0],q[1],Math.atan2(ca*dir,-sa*dir),h>>4]); };
    // a pier out to the stands, a jet bridge off each side of it with its round head
    const pier=px=>{ F.B(0.12,0.05,0.75,px,0.04,tz-ts*0.45,0xc9d1d8); F.B(0.13,0.004,0.77,px,0.067,tz-ts*0.45,0xe9ecef); for(const s2 of [-1,1]){ F.B(0.2,0.014,0.016,px+s2*0.16,0.045,tz-ts*0.62,0xd9dee3); F.C(0.016,0.016,0.018,px+s2*0.27,0.045,tz-ts*0.62,0xc3cad1,10); F.B(0.006,0.038,0.006,px+s2*0.27,0.019,tz-ts*0.62,0x8f98a3); park(px+s2*0.302,tz-ts*0.585,ts); } };
    texAt(ap.x,ap.y,a,0,tz+ts*0.2,6,0.55,0.11,'glass',3); F.B(6.06,0.006,0.62,0,0.113,tz+ts*0.2,0xe9ecef); F.B(6,0.03,0.56,0,0.015,tz+ts*0.2,0xdfe3e7); for(let x=-2.8;x<=2.8;x+=0.4) F.B(0.02,0.11,0.56,x,0.055,tz+ts*0.2,0xd6dbe0); for(const px of [-2.2,-0.75,0.75,2.2]) pier(px);
    // T2 and T3, either side of T1, once they are open, with the glazed links between the terminals at the upper floor
    for(const [e,name,open] of [[1,'T2',o.n>=2],[-1,'T3',o.n>=3]]){ if(!open) continue; texAt(ap.x,ap.y,a,e*4.8,tz+ts*0.2,2.6,0.55,0.1,'glass',e>0?4:2); F.B(2.66,0.006,0.62,e*4.8,0.103,tz+ts*0.2,0xe9ecef); F.B(2.6,0.03,0.56,e*4.8,0.015,tz+ts*0.2,0xdfe3e7); for(let x=-1.2;x<=1.2;x+=0.4) F.B(0.02,0.1,0.56,e*4.8+x,0.05,tz+ts*0.2,0xd6dbe0);
      F.B(0.52,0.05,0.3,e*3.25,0.06,tz+ts*0.15,0x9fc0d6); F.B(0.54,0.005,0.32,e*3.25,0.088,tz+ts*0.15,0xe9ecef); for(const px of [e*4.1,e*5.5]) pier(px); F.B(0.5,0.03,0.004,e*5.5,0.135,tz+ts*0.44,0xdfe4e8); sgn(e*5.5,0.135,tz+ts*0.444,0.4,0.05,name); }
    if(o.n>1){ F.B(0.5,0.03,0.004,-2.2,0.145,tz+ts*0.44,0xdfe4e8); sgn(-2.2,0.145,tz+ts*0.444,0.4,0.05,'T1'); }
    // the satellite: a concourse out on the apron with stands along its far side. It opens with T3, and is reached by a tunnel under the aircraft (nothing of it shows on the apron but the head house where it comes up)
    if(o.n>2){ const zs=tz-ts*1.6; texAt(ap.x,ap.y,a,0,zs,4.4,0.22,0.07,'glass',3); F.B(4.46,0.006,0.28,0,0.073,zs,0xe9ecef); F.B(4.4,0.02,0.22,0,0.01,zs,0xdfe3e7);
      for(let k=0;k<5;k++){ const px=-1.8+k*0.9; F.B(0.016,0.014,0.12,px,0.045,zs-ts*0.17,0xd9dee3); F.C(0.016,0.016,0.018,px,0.045,zs-ts*0.24,0xc3cad1,10); F.B(0.006,0.038,0.006,px,0.019,zs-ts*0.24,0x8f98a3); park(px+0.03,zs-ts*0.265,ts); }
      F.B(0.3,0.03,0.12,0,0.09,zs+ts*0.03,0x9fc0d6); F.B(0.32,0.004,0.14,0,0.107,zs+ts*0.03,0xe9ecef); sgn(0,0.09,zs+ts*0.092,0.24,0.024,t('fcSat')); }
    texAt(ap.x,ap.y,a,0,tz+ts*0.32,1.2,0.3,0.15,'dglass',5); F.B(1.26,0.006,0.36,0,0.153,tz+ts*0.32,0xe9ecef);      /* the main hall, its face flush with the terminal's, where the departures deck meets it */ F.B(5.6,0.012,0.4,0,0.122,tz+ts*0.2,0xdfe4e8); F.B(4.6,0.01,0.26,0,0.133,tz+ts*0.2,0xeef1f3);
    for(let x=-2.9;x<=2.9;x+=0.2) F.B(0.006,0.085,0.004,x,0.072,tz+ts*0.477,0x6f8496);
    w3dAirFront(o,F,tz,ts,parts);      // the roads themselves are in w3dForecourts
    sgn(0,0.2,tz+ts*0.49,1.1,0.075,nm(ap===G.fac.airport?{k:'airport'}:facName(ap)));
    F.C(0.045,0.06,0.5,7.4,0.25,tz-ts*0.3,0xdfe3e7,14); F.C(0.085,0.065,0.05,7.4,0.525,tz-ts*0.3,0x2f3f4f,14); F.C(0.09,0.09,0.008,7.4,0.554,tz-ts*0.3,0xe9ecef,14); F.B(0.004,0.06,0.004,7.4,0.59,tz-ts*0.3,0xc8423a);      // control tower
    for(const hx of [-8.3,-7.4]){ texAt(ap.x,ap.y,a,hx,tz-ts*0.5,0.75,0.6,0.16,'shed',hx<-8?2:6); F.B(0.77,0.02,0.62,hx,0.17,tz-ts*0.5,0x9aa5b0); F.B(0.6,0.12,0.004,hx,0.06,tz-ts*0.5-ts*0.302,0x56616c); }
    { const nxa=-sa, nya=ca, at=(lx,lz)=>[ap.x+ca*lx+nxa*lz,ap.y+sa*lx+nya*lz]; const uM=o.F*(o.uL+o.uR)/2; let q=at(uM,tz+ts*0.3); spots.push({x:q[0],y:q[1],hx:ca,hy:sa,len:o.uR-o.uL+0.6,half:0.75,h:0.2}); q=at(7.4,tz-ts*0.3); spots.push({x:q[0],y:q[1],hx:ca,hy:sa,len:0.3,half:0.15,h:0.66});      /* the control tower stands airside, clear of the roads at the front */ q=at(-7.85,tz-ts*0.5); spots.push({x:q[0],y:q[1],hx:ca,hy:sa,len:1.8,half:0.36,h:0.22}); q=at(uM,tz-ts*0.85); spots.push({x:q[0],y:q[1],hx:ca,hy:sa,len:o.uR-o.uL,half:0.5,h:0.14}); q=at(0,tz-ts*1.6); if(o.n>2) spots.push({x:q[0],y:q[1],hx:ca,hy:sa,len:4.6,half:0.3,h:0.1}); }
    }
  w3dApmMake(); w3dPlanes(planes);
  // --- the city's developments, each a landmark of its own kind (a building site with a crane until it opens)
  for(const p of (G.projects||[])){ if(p.x<B0[0]-1||p.x>B0[2]+1||p.y<B0[1]-1||p.y>B0[3]+1) continue; const hs=hashInt(Math.round(p.x*10)*7919+Math.round(p.y*10)); let px=p.x, pz=p.y, a=(hs&3)*Math.PI/2;
    { const q=projSite(p); px=q.px; pz=q.pz; }
    const TX=(lx,lz,w,d,h,kind,y0)=>{ const ca=Math.cos(a), sa=Math.sin(a), wx=px+ca*lx-sa*lz, wz=pz+sa*lx+ca*lz; texB.building({x:wx-w/2,y:wz-d/2,w,d,h:h/BZ3,a},0,hs+Math.round(lx*97+lz*31),false,kind); }, F=frame(px,pz,a), B=F.B, C=F.C, RYm=t=>new T.Matrix4().makeRotationY(t), dome=(r,lx,y,lz,c,sy)=>parts.push({g:new T.SphereGeometry(r,14,7,0,6.2832,0,1.5708),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(lx,y,lz)).multiply(new T.Matrix4().makeScale(1,sy||1,1)),c}), cone=(r,h,lx,y,lz,c,seg)=>C(0.0001,r,h,lx,y+h/2,lz,c,seg||4,RYm(Math.PI/4));
    const vr=w3d.forceVr!=null?w3d.forceVr:(hashInt(hs*31+5)>>3)&1;      // which of its kind's two designs (forceVr: for checking them)
    let top=0.1; B(0.74,0.0026,0.74,0,0.0013,0,p.done?0xcfc8b8:0xc2b08c);                 // its plot
    if(!p.done){ top=0.3; B(0.3,0.06,0.24,-0.08,0.03,0.05,0xb8b4aa); for(let y=0.012;y<0.06;y+=0.012) B(0.304,0.0015,0.244,-0.08,y,0.05,0x8a8a86); for(const [x,z] of [[-0.23,-0.07],[0.07,-0.07],[0.07,0.17],[-0.23,0.17]]) B(0.006,0.085,0.006,x,0.0425,z,0x9a9a96);
      B(0.012,0.28,0.012,0.2,0.14,-0.18,0xe8b020); B(0.34,0.008,0.008,0.1,0.275,-0.18,0xe8b020); B(0.03,0.02,0.02,0.2,0.262,-0.18,0x3a3d43); B(0.002,0.12,0.002,-0.04,0.21,-0.18,0x33363b); B(0.03,0.012,0.03,-0.04,0.146,-0.18,0x7a7d83); B(0.1,0.03,0.04,0.2,0.015,0.2,0x2f6fae); B(0.16,0.012,0.1,-0.2,0.006,-0.22,0xb89a6a); }
    // a second design for every kind of development, chosen by where it stands (so the same plot always looks the same)
    else if(vr&&p.t==='ind'){ top=0.34; TX(-0.12,0.02,0.4,0.5,0.075,'shed'); B(0.41,0.004,0.51,-0.12,0.077,0.02,0x9aa5b0); for(let k=0;k<3;k++){ C(0.05,0.05,0.2,0.22,0.1,-0.22+k*0.12,0xd8dbde,12); dome(0.05,0.22,0.2,-0.22+k*0.12,0xc9cdd1,0.5); }
      C(0.016,0.024,0.32,0.27,0.16,0.24,0xa8452e,10); B(0.05,0.012,0.05,0.27,0.27,0.24,0xf2f2f2); for(const z of [-0.12,0.04,0.2]) B(0.09,0.03,0.035,-0.36,0.015,z,0x2f6fae); B(0.004,0.2,0.004,0.22,0.1,0.06,0x8c9aa6); }
    else if(vr&&p.t==='tech'){ top=0.34; TX(0,0,0.16,0.16,0.3,'dglass'); B(0.165,0.006,0.165,0,0.303,0,0xe9ecef); C(0.004,0.004,0.06,0,0.335,0,0xd9dde2,6);
      for(const [x,z,w,d] of [[-0.23,-0.2,0.22,0.14],[0.23,-0.2,0.22,0.14],[-0.23,0.2,0.22,0.14],[0.23,0.2,0.22,0.14]]){ TX(x,z,w,d,0.08,'glass'); B(w+0.01,0.004,d+0.01,x,0.082,z,0x6ea05a); for(let k=-1;k<=1;k++) B(0.05,0.002,d*0.7,x+k*0.06,0.086,z,0x26364a); }
      B(0.6,0.002,0.18,0,0.004,0,0x7fae63); for(const [x,z] of [[-0.12,0.02],[0.12,-0.02]]){ C(0.004,0.006,0.04,x,0.02,z,0x6b5a45,5); dome(0.03,x,0.035,z,0x4f8a43,1); } }
    else if(vr&&p.t==='univ'){ top=0.36; TX(0,-0.2,0.48,0.14,0.1,'brick'); B(0.5,0.01,0.16,0,0.105,-0.2,0x9c4a3a); TX(0,-0.2,0.09,0.09,0.26,'brick'); cone(0.08,0.09,0,0.26,-0.2,0x3d5a4a); B(0.05,0.05,0.004,0,0.2,-0.153,0xf2efe6);
      dome(0.08,-0.2,0.07,0.16,0xcbb48a,0.9); C(0.085,0.085,0.07,-0.2,0.035,0.16,0xd8cdb6,16); B(0.36,0.0022,0.26,0,0.004,0.02,0x6aa356);
      parts.push({g:new T.TorusGeometry(0.11,0.012,4,24),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0.17,0.006,0.17)).multiply(new T.Matrix4().makeScale(1,1,0.6)).multiply(new T.Matrix4().makeRotationX(Math.PI/2)),c:0xb5562f}); B(0.17,0.002,0.07,0.17,0.006,0.17,0x5b9846); }
    else if(vr&&p.t==='beach'){ top=0.4; TX(-0.16,-0.12,0.18,0.3,0.36,'balcony'); B(0.19,0.008,0.31,-0.16,0.364,-0.12,0xeceff1); TX(0.1,-0.24,0.26,0.12,0.14,'balcony'); B(0.44,0.0025,0.24,0.08,0.004,0.17,0xe9d9a6);
      B(0.16,0.004,0.1,0.14,0.006,-0.02,0x3fa7c9); for(let k=0;k<6;k++){ const x=-0.04+(k%3)*0.13, z=0.1+Math.floor(k/3)*0.14; C(0.003,0.005,0.08,x,0.04,z,0x7a5c3e,5); cone(0.04,0.03,x,0.08,z,0x3f8f4a,6); }
      for(let k=0;k<5;k++) cone(0.022,0.014,-0.08+k*0.08,0.022,0.3,[0xe85a4a,0xf2c33a,0x3f8fd0,0xf2f2f2,0xe85a4a][k],8); }
    else if(vr&&p.t==='scenic'){ top=0.2; B(0.4,0.003,0.3,0.06,0.003,0.04,0x5c9fc0); C(0.004,0.004,0.06,-0.2,0.03,-0.18,0xa33b2e,6); for(const [x,z] of [[-0.25,-0.23],[-0.15,-0.23],[-0.25,-0.13],[-0.15,-0.13]]) C(0.006,0.006,0.08,x,0.04,z,0xa33b2e,6);
      cone(0.11,0.06,-0.2,0.08,-0.18,0x34393f,6); cone(0.06,0.04,-0.2,0.13,-0.18,0x34393f,6); parts.push({g:new T.TorusGeometry(0.1,0.008,4,16,Math.PI),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0.06,0.002,0.04)),c:0xc9b28a});
      for(const [x,z,r] of [[0.25,-0.2,0.05],[0.28,0.24,0.04],[-0.26,0.22,0.06]]) dome(r,x,0.003,z,0x8c8f86,0.7); for(const [x,z] of [[0.18,-0.28],[-0.3,0.05],[0.3,0.05],[-0.1,0.3]]){ C(0.004,0.006,0.05,x,0.025,z,0x6b5a45,5); dome(0.04,x,0.05,z,0x3f7d3a,1.2); } }
    else if(vr&&p.t==='theme'){ top=0.38; B(0.36,0.08,0.24,-0.04,0.04,-0.06,0xe8e0d0); for(const [x,z,h] of [[-0.22,-0.18,0.2],[0.14,-0.18,0.2],[-0.22,0.06,0.17],[0.14,0.06,0.17],[-0.04,-0.06,0.27]]){ C(0.035,0.035,h,x,h/2,z,0xefe8da,10); cone(0.045,0.09,x,h,z,(x===-0.04?0x2f5fae:0xc8423a),10); }
      C(0.012,0.016,0.36,0.27,0.18,0.24,0xd9dde2,8); B(0.06,0.02,0.06,0.27,0.3,0.24,0xe84a7a); B(0.5,0.0022,0.16,0,0.004,0.26,0x7fae63); }
    else if(vr&&p.t==='hist'){ top=0.2; B(0.62,0.02,0.5,0,0.01,0,0xc9c2b0); B(0.4,0.08,0.2,0,0.06,-0.1,0x8a3324); cone(0.32,0.1,0,0.1,-0.1,0x3d4248,4); B(0.44,0.006,0.24,0,0.1,-0.1,0x3d4248);
      for(const x of [-0.09,0.09]) C(0.01,0.01,0.12,x,0.06,0.25,0xa8382e,8); B(0.26,0.014,0.02,0,0.12,0.25,0x2d2d2d); B(0.22,0.01,0.016,0,0.1,0.25,0xa8382e); for(const x of [-0.22,0.22]){ B(0.1,0.05,0.1,x,0.045,0.1,0x9c4a3a); cone(0.09,0.05,x,0.07,0.1,0x3d4248,4); } }
    else if(vr&&p.t==='spa'){ top=0.14; for(const [x,z] of [[-0.2,-0.2],[0.2,-0.2],[-0.2,0.18]]){ B(0.18,0.05,0.14,x,0.025,z,0x8a6a4a); cone(0.15,0.06,x,0.05,z,0x4a4f55,4); }
      B(0.2,0.004,0.16,0.18,0.006,0.16,0x7fc2c9); B(0.22,0.006,0.18,0.18,0.003,0.16,0x9a948a); for(const [x,z] of [[0.04,0.02],[-0.02,0.24],[0.32,0.0]]) dome(0.03,x,0.004,z,0x8c8f86,0.6); for(const [x,z] of [[0,-0.02],[0.06,0.3]]){ C(0.004,0.006,0.05,x,0.025,z,0x6b5a45,5); dome(0.04,x,0.05,z,0x5a8a3e,1.1); } }
    else if(vr&&p.t==='port'){ top=0.34; B(0.7,0.003,0.3,0,0.003,-0.18,0x9a9d9f); B(0.5,0.06,0.1,0,0.03,0.25,0x2c3e50); B(0.5,0.01,0.1,0,0.065,0.25,0xa1262c); B(0.12,0.06,0.08,0.18,0.09,0.25,0xeceff1);
      for(const x of [-0.18,0.12]){ for(const [dx,dz] of [[-0.05,-0.08],[0.05,-0.08],[-0.05,0.04],[0.05,0.04]]) B(0.01,0.24,0.01,x+dx,0.12,dz+0.02,0x2f6f8f); B(0.12,0.02,0.42,x,0.24,0.08,0x2f6f8f); B(0.05,0.03,0.04,x,0.22,0.2,0x3a3d43); }
      const CC2=[0xb5562f,0x2f6f8f,0x9a9d68,0xd9b84a]; for(let i=0;i<6;i++) for(let j=0;j<2;j++) B(0.08,0.03,0.035,-0.28+i*0.1,0.018+j*0.031,-0.22,CC2[hashInt(hs+i*5+j*11)%4]); }
    else if(vr&&p.t==='ent'){ top=0.2; B(0.56,0.03,0.4,0,0.015,0,0xd9d4cc); dome(0.2,-0.06,0.03,-0.04,0xe9ecef,0.45); dome(0.13,0.16,0.03,0.08,0xdfe3e7,0.55); TX(0.2,-0.2,0.18,0.12,0.09,'ribbon'); B(0.14,0.06,0.004,0.2,0.06,-0.138,0x2a2540); B(0.12,0.045,0.005,0.2,0.06,-0.137,0xe84a7a); }
    else if(vr&&p.t==='fin'){ top=0.86; B(0.5,0.05,0.5,0,0.025,0,0xd9dde2); TX(0,0,0.24,0.24,0.36,'dglass'); TX(0,0,0.18,0.18,0.62,'glass'); TX(0,0,0.11,0.11,0.78,'dglass'); B(0.115,0.01,0.115,0,0.785,0,0x9fc0d4); C(0.004,0.012,0.12,0,0.85,0,0xd9dde2,6); B(0.3,0.012,0.05,0,0.37,0,0x9fc0d4); }
    else if(vr&&p.t==='gov'){ top=0.5; B(0.6,0.016,0.48,0,0.008,0,0xe9e6dc); TX(0,-0.06,0.5,0.2,0.08,'plaster'); B(0.51,0.006,0.21,0,0.083,-0.06,0xd9d4c8);      /* a city hall of two towers on a podium */
      for(const x of [-0.13,0.13]){ TX(x,-0.08,0.14,0.14,0.44,'plaster'); B(0.145,0.012,0.145,x,0.446,-0.08,0xb9b3a4); B(0.06,0.03,0.06,x,0.467,-0.08,0xc9c3b4); } B(0.12,0.04,0.06,0,0.32,-0.08,0x9fb0bf);
      B(0.4,0.003,0.16,0,0.018,0.17,0xd2cbbb); for(const x of [-0.12,0,0.12]){ B(0.004,0.16,0.004,x,0.096,0.22,0xd9dde2); B(0.05,0.03,0.002,x+0.025,0.16,0.22,[0xc8423a,0x2f5fae,0x3f8f4a][Math.round(x/0.12)+1]); } }
    else if(vr&&p.t==='arena'){ top=0.2; for(const [w,d,h,c] of [[0.66,0.5,0.1,0xd9dde2],[0.6,0.44,0.075,0x8f98a3],[0.54,0.38,0.05,0xb9bec4]]){ B(w,h,(d-0.38)/2+0.01,0,h/2,(d+0.38)/4,c); B(w,h,(d-0.38)/2+0.01,0,h/2,-(d+0.38)/4,c); B((w-0.5)/2+0.01,h,d,(w+0.5)/4,h/2,0,c); B((w-0.5)/2+0.01,h,d,-(w+0.5)/4,h/2,0,c); }
      B(0.48,0.002,0.36,0,0.0052,0,0x5b9846); B(0.002,0.0022,0.34,0,0.0054,0,0xffffff); for(const [x,z] of [[-0.33,-0.25],[0.33,-0.25],[0.33,0.25],[-0.33,0.25]]){ B(0.006,0.2,0.006,x,0.1,z,0xb9bec4); B(0.05,0.016,0.02,x,0.204,z,0xf7f4ea); } }
    else if(p.t==='hosp'){ top=0.3;      /* a medical centre: the ward block on its podium, a lower wing, the helipad on the roof, the ambulance bay in front */
      TX(0,0.07,0.52,0.24,0.06,'plaster'); TX(0.02,-0.14,0.42,0.13,0.25,'ribbon'); B(0.43,0.006,0.14,0.02,0.253,-0.14,0xe9ecef); TX(-0.2,0.0,0.1,0.26,0.15,'ribbon'); B(0.11,0.005,0.27,-0.2,0.153,0,0xe9ecef);
      C(0.052,0.052,0.004,0.12,0.258,-0.14,0x3f6f8f,18); B(0.05,0.0012,0.012,0.12,0.2606,-0.14,0xf7f4ea); B(0.012,0.0012,0.05,0.12,0.2606,-0.14,0xf7f4ea);
      for(const s of [0,1]){ B(s?0.016:0.05,s?0.05:0.016,0.002,0.02,0.2,-0.0745,0xc8423a); } B(0.2,0.004,0.07,0.02,0.032,0.225,0xe9ecef); for(const x of [-0.07,0.11]) B(0.004,0.03,0.004,x,0.015,0.255,0xb9bec4); B(0.04,0.016,0.018,-0.04,0.01,0.3,0xf7f4ea); B(0.012,0.004,0.018,-0.04,0.02,0.3,0xc8423a); }
    else if(p.t==='expo'){ top=0.14;      /* an exhibition centre: three long vaulted halls behind a glazed concourse, flags at the door */
      for(let k=0;k<3;k++){ const x=-0.22+k*0.22; B(0.19,0.05,0.44,x,0.025,-0.07,0xe4e7ea); for(const s of [-1,1]) F.R(0.108,0.004,0.44,x+s*0.047,0.066,-0.07,0xf5f6f7,new T.Matrix4().makeRotationZ(-s*0.36)); B(0.02,0.004,0.44,x,0.0835,-0.07,0x9fb4c2); }
      TX(0,0.21,0.62,0.09,0.075,'glass'); B(0.64,0.005,0.11,0,0.078,0.21,0xe9ecef); B(0.3,0.004,0.06,0,0.05,0.285,0xdfe3e7); for(const [x,c] of [[-0.2,0xc8423a],[-0.1,0x2f5fae],[0,0xe8c020],[0.1,0x3f8f4a],[0.2,0xc8423a]]){ B(0.003,0.12,0.003,x,0.06,0.32,0xd9dde2); B(0.035,0.02,0.002,x+0.018,0.108,0.32,c); } }
    else if(p.t==='logi'){ top=0.1;      /* a logistics park: two big sheds with their dock doors, lorries on the apron, boxes stacked by the gate */
      for(const [z,c] of [[-0.22,0x2f6fae],[0.03,0xd9883a]]){ B(0.6,0.06,0.19,0,0.03,z,0xdfe3e7); B(0.602,0.012,0.192,0,0.05,z,c); B(0.61,0.003,0.2,0,0.0615,z,0xb9bec4); for(let j=-5;j<=5;j++) B(0.03,0.024,0.002,j*0.052,0.014,z+0.096,0x55585e); }
      for(const [x,z,c] of [[-0.24,0.2,0xc8423a],[-0.12,0.2,0x2f6fae],[0.02,0.2,0xf7f4ea],[0.2,0.16,0x3f8f4a]]){ B(0.026,0.022,0.07,x,0.014,z,0xf2f3f5); B(0.024,0.018,0.018,x,0.012,z+0.046,c); }
      const CC3=[0xb5562f,0x2f6f8f,0x9a9d68,0xd9b84a]; for(let i=0;i<4;i++) for(let j=0;j<1+(hashInt(hs+i*7)%3);j++) B(0.07,0.02,0.03,0.16+((i%2)*0.08),0.0126+j*0.02,0.26+Math.floor(i/2)*0.04,CC3[hashInt(hs+i*5+j*11)%4]); B(0.05,0.03,0.04,-0.3,0.015,0.3,0xe9e3d7); }
    else if(p.t==='zoo'){ top=0.14;      /* a zoo: the gate, a glass aviary, sandy paddocks with their fences, a pond and a rock for the mountain goats */
      B(0.7,0.002,0.7,0,0.0034,0,0x86b866); for(const x of [-0.06,0.06]) B(0.02,0.06,0.02,x,0.03,0.33,0xd9c68a); B(0.16,0.014,0.024,0,0.067,0.33,0xb5553f); B(0.012,0.003,0.5,0,0.005,0.08,0xd9cfb8); B(0.5,0.003,0.012,0,0.005,0.02,0xd9cfb8);
      dome(0.105,-0.18,0.0036,-0.16,0xcfe3ee,0.75); C(0.105,0.105,0.012,-0.18,0.006,-0.16,0xb9bec4,18);
      for(const [x,z,w,d] of [[0.18,-0.17,0.24,0.18],[0.19,0.16,0.22,0.16]]){ B(w,0.0024,d,x,0.0048,z,0xd9c68a); for(const s of [-1,1]){ B(w,0.012,0.003,x,0.009,z+s*d/2,0x8a6a4a); B(0.003,0.012,d,x+s*w/2,0.009,z,0x8a6a4a); } B(0.05,0.03,0.04,x+w*0.3,0.015,z-d*0.3,0xb08a5a); cone(0.04,0.02,x+w*0.3,0.03,z-d*0.3,0x7a5a3a,4); }
      C(0.07,0.07,0.003,-0.17,0.005,0.17,0x4fb3d4,16); cone(0.08,0.09,-0.3,0.0034,0.02,0x9a958a,6); cone(0.05,0.06,-0.25,0.0034,0.06,0xaaa69a,5); B(0.07,0.035,0.05,0.07,0.0175,0.27,0xf1e9d8); cone(0.055,0.025,0.07,0.035,0.27,0x3f8a4a,4); }
    else if(p.t==='wetland'){ top=0.08;      /* a wetland park: open water among the reeds, a boardwalk over it, a hide for watching the birds */
      B(0.72,0.002,0.72,0,0.0034,0,0x8fb46a); for(const [x,z,r,s] of [[-0.14,-0.12,0.15,0.7],[0.16,0.05,0.13,0.8],[-0.1,0.2,0.1,0.6],[0.2,-0.22,0.08,0.9]]) parts.push({g:new T.CylinderGeometry(r,r,0.002,18),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(x,0.0052,z)).multiply(new T.Matrix4().makeScale(1,1,s)),c:0x5fa9c4});
      for(let k=0;k<26;k++){ const hq=hashInt(hs+k*131), x=-0.33+(hq%660)/1000, z=-0.33+((hq>>>10)%660)/1000; B(0.004,0.014+(hq>>>20)%8*0.001,0.004,x,0.011,z,(hq>>>5)&1?0x6f9a4a:0x9aa85a); }
      B(0.56,0.004,0.016,0,0.009,0.03,0xb08a5a); B(0.016,0.004,0.3,-0.05,0.009,-0.1,0xb08a5a); for(let x=-0.26;x<=0.26;x+=0.065) B(0.004,0.008,0.004,x,0.004,0.03,0x7a5a3a);
      B(0.07,0.03,0.05,-0.05,0.022,-0.26,0x9a7a52); for(const s of [-1,1]) F.R(0.08,0.003,0.036,-0.05,0.043,-0.26+s*0.015,0x5a4a3a,new T.Matrix4().makeRotationX(s*0.5)); TX(0.25,0.28,0.16,0.08,0.035,'plaster'); B(0.17,0.004,0.09,0.25,0.037,0.28,0x6b4a3a); }
    else if(p.t==='wind'){ top=0.62;      /* a wind farm: three turbines and the switch house */
      B(0.72,0.002,0.72,0,0.0034,0,0x9ab878); for(const [k,x,z] of [[0,-0.2,-0.18],[1,0.08,0.02],[2,0.26,-0.24]]){ const hy=0.42+k*0.03, a0=(hashInt(hs+k*17)%628)/100; C(0.02,0.026,0.006,x,0.003,z,0xb9bec4,10); C(0.006,0.013,hy,x,hy/2,z,0xf4f5f6,10); B(0.016,0.016,0.04,x,hy+0.004,z,0xe9ecef); C(0.008,0.008,0.012,x,hy+0.004,z+0.024,0xdfe3e7,8,new T.Matrix4().makeRotationX(Math.PI/2));
        for(let b=0;b<3;b++){ const an=a0+b*2.0944; F.R(0.012,0.2,0.004,x+Math.sin(an)*-0.1,hy+0.004+Math.cos(an)*0.1,z+0.03,0xf7f8f9,new T.Matrix4().makeRotationZ(an)); } }
      B(0.09,0.035,0.06,-0.26,0.0175,0.26,0xd9dde2); B(0.1,0.004,0.07,-0.26,0.037,0.26,0x7f8a96); for(const x of [-0.16,-0.12]) B(0.004,0.05,0.004,x,0.025,0.26,0x8a8a86); B(0.07,0.003,0.004,-0.14,0.05,0.26,0x8a8a86); }
    else if(p.t==='farm'){ top=0.13;      /* a farming base: glasshouses in a row, strips of crops, a red barn and its silos */
      for(let k=0;k<4;k++){ const z=-0.29+k*0.085; B(0.5,0.02,0.062,-0.08,0.0126,z,0xdcefe6); for(const s of [-1,1]) F.R(0.5,0.003,0.036,-0.08,0.0285,z+s*0.0155,0xf2faf6,new T.Matrix4().makeRotationX(s*0.42)); for(let j=-2;j<=2;j++) B(0.003,0.022,0.064,-0.08+j*0.1,0.0136,z,0x9fb4a8); }
      const CR=[0x8fb85a,0xd9c268,0x6fa055,0xb9cf7a,0xc9a95a]; for(let k=0;k<5;k++) B(0.42,0.0022,0.05,-0.12,0.0038,0.07+k*0.058,CR[(hs+k)%5]); for(let k=0;k<5;k++) for(let j=0;j<9;j++) B(0.012,0.004,0.04,-0.3+j*0.045,0.0066,0.07+k*0.058,k%2?0x5f9148:0x7aa752);
      B(0.14,0.055,0.11,0.25,0.0275,-0.2,0xa8443a); for(const s of [-1,1]) F.R(0.15,0.004,0.07,0.25,0.07,-0.2+s*0.028,0x5a4a44,new T.Matrix4().makeRotationX(s*0.55)); B(0.04,0.036,0.002,0.25,0.018,-0.144,0xf1e9d8);
      for(const [x,z] of [[0.2,-0.05],[0.27,-0.05]]){ C(0.024,0.024,0.11,x,0.055,z,0xd9dde2,12); dome(0.024,x,0.11,z,0xb9c0c8,0.9); } B(0.1,0.03,0.07,0.25,0.015,0.08,0xe9e3d7); B(0.11,0.004,0.08,0.25,0.032,0.08,0x7f8a96); B(0.03,0.016,0.05,0.2,0.008,0.2,0x3f8a4a); B(0.022,0.02,0.02,0.2,0.012,0.185,0x3a3d43); }
    else if(p.t==='resort'){ top=0.16;      /* a resort: the main lodge, cottages round a pool, parasols on the lawn */
      B(0.7,0.002,0.7,0,0.0034,0,0x8fbf72); TX(-0.08,-0.22,0.4,0.13,0.085,'balcony'); for(const s of [-1,1]) F.R(0.42,0.005,0.085,-0.08,0.097,-0.22+s*0.036,0x8a4a36,new T.Matrix4().makeRotationX(s*0.45)); B(0.1,0.03,0.05,-0.08,0.015,-0.135,0xe9e3d7); B(0.12,0.004,0.07,-0.08,0.032,-0.13,0x8a4a36);
      B(0.26,0.002,0.15,0.02,0.0046,0.04,0xe9e3d7); B(0.2,0.0024,0.1,0.02,0.0052,0.04,0x4fb3d4); B(0.05,0.0026,0.03,0.09,0.0054,0.04,0x8fd4e8);
      for(const [x,z,r] of [[-0.27,0.02,0],[-0.27,0.14,1],[-0.2,0.26,2],[-0.06,0.29,0],[0.09,0.29,1],[0.24,0.25,2],[0.29,0.12,0]]){ B(0.075,0.032,0.06,x,0.016,z,[0xf4ecd8,0xe9dcc4,0xf1e4cf][r]); cone(0.062,0.03,x,0.032,z,[0xb5553f,0x8a4a36,0x9a5a3a][r],4); }
      for(let k=0;k<6;k++){ const x=-0.1+(k%3)*0.075, z=0.145+Math.floor(k/3)*0.045; B(0.002,0.016,0.002,x,0.012,z,0x8a8a86); cone(0.02,0.009,x,0.02,z,[0xd9534f,0xf1e9d8,0x2f6fae,0xe8c020][k%4],8); }
      C(0.03,0.03,0.05,0.27,0.025,-0.2,0xf1e9d8,12); cone(0.04,0.03,0.27,0.05,-0.2,0x8a4a36,12); }
    else if(p.t==='ind'){ top=0.2; for(let k=0;k<3;k++){ TX(0,-0.2+k*0.2,0.56,0.15,0.045,'shed'); for(let j=-3;j<=3;j++) F.R(0.07,0.004,0.15,j*0.08,0.052,-0.2+k*0.2,0x8c9aa6,new T.Matrix4().makeRotationZ(0.35)); } C(0.012,0.016,0.2,0.3,0.1,0.28,0xb5553f,10); B(0.018,0.004,0.018,0.3,0.201,0.28,0xe9e6dc); C(0.03,0.03,0.07,-0.3,0.035,0.29,0xd9dde2,12); C(0.03,0.03,0.07,-0.22,0.035,0.29,0xd9dde2,12); }
    else if(p.t==='tech'){ top=0.2; TX(-0.16,-0.18,0.3,0.16,0.09,'glass'); B(0.31,0.004,0.17,-0.16,0.092,-0.18,0xe9ecef); TX(0.2,-0.14,0.16,0.16,0.15,'dglass'); B(0.165,0.004,0.165,0.2,0.152,-0.14,0xe9ecef); TX(0.05,0.2,0.36,0.14,0.06,'ribbon'); B(0.37,0.003,0.15,0.05,0.0615,0.2,0x6ea05a); dome(0.075,-0.2,0.0026,0.14,0xdfe9ef,0.8); for(const x of [-0.05,0.08,0.21]) B(0.05,0.002,0.09,x,0.064,0.2,0x26364a); }
    else if(p.t==='univ'){ top=0.22; for(const [x,z,w,d] of [[0,-0.24,0.56,0.1],[0,0.24,0.56,0.1],[-0.24,0,0.1,0.38],[0.24,0,0.1,0.38]]){ TX(x,z,w,d,0.07,'brick'); B(w+0.01,0.012,d+0.01,x,0.076,z,0x5a6068); } B(0.36,0.002,0.36,0,0.0036,0,0x6fa055); B(0.07,0.2,0.07,0,0.1,-0.24,0xb5654a); cone(0.055,0.05,0,0.2,-0.24,0x5a6068); C(0.018,0.018,0.002,0,0.16,-0.204,0xf7f4ea,14,new T.Matrix4().makeRotationX(Math.PI/2)); }
    else if(p.t==='beach'){ top=0.24; TX(-0.26,0,0.12,0.3,0.22,'balcony'); B(0.4,0.0025,0.5,0.1,0.004,0,0xe9d9a6); for(let k=0;k<8;k++){ const x=-0.04+(k%4)*0.1, z=-0.12+Math.floor(k/4)*0.2; B(0.002,0.016,0.002,x,0.012,z,0x8a8a86); cone(0.022,0.01,x,0.02,z,[0xd9534f,0x2f6fae,0xe8c020,0x4f9e62][k%4],8); } B(0.08,0.0025,0.16,0.2,0.0052,0.1,0x4aa3c9); }
    else if(p.t==='scenic'){ top=0.36; C(0.014,0.022,0.28,0,0.14,0,0xd9dde2,10); C(0.05,0.03,0.03,0,0.285,0,0x55697a,14); C(0.052,0.052,0.004,0,0.302,0,0xe9ecef,14); B(0.003,0.05,0.003,0,0.33,0,0xc8423a); B(0.22,0.03,0.12,-0.2,0.015,0.2,0xc9b38d); B(0.24,0.006,0.14,-0.2,0.033,0.2,0x6b4a3a); }
    else if(p.t==='theme'){ top=0.3; parts.push({g:new T.TorusGeometry(0.12,0.004,6,28),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(-0.16,0.15,-0.12)),c:0xe9ecef}); for(let k=0;k<12;k++){ const an=k*0.5236; F.R(0.12,0.0015,0.0015,-0.16+Math.cos(an)*0.06,0.15+Math.sin(an)*0.06,-0.12,0xcfd4da,new T.Matrix4().makeRotationZ(an)); B(0.014,0.012,0.012,-0.16+Math.cos(an)*0.12,0.15+Math.sin(an)*0.12-0.008,-0.12,[0xd9534f,0xe8c020,0x2f6fae,0x4f9e62][k%4]); } for(const e of [-1,1]) F.R(0.006,0.17,0.006,-0.16+e*0.04,0.078,-0.12,0x8a9099,new T.Matrix4().makeRotationZ(e*0.25));
      B(0.12,0.08,0.1,0.2,0.04,-0.2,0xe8d6e6); for(const [x,z] of [[0.14,-0.25],[0.26,-0.25],[0.14,-0.15],[0.26,-0.15]]){ C(0.014,0.014,0.13,x,0.065,z,0xf1e6f1,8); cone(0.02,0.04,x,0.13,z,0x7a5aa6,8); } cone(0.07,0.07,0.1,0.0026,0.2,0xd9534f,8); cone(0.05,0.05,-0.12,0.0026,0.24,0xe8c020,8); }
    else if(p.t==='hist'){ top=0.26; B(0.26,0.02,0.26,0,0.01,0,0xb9b3a4); for(let k=0;k<4;k++){ const w=0.2-k*0.035, y=0.02+k*0.05; B(w,0.036,w,0,y+0.018,0,0xa8382e); B(w+0.07,0.006,w+0.07,0,y+0.04,0,0x3f4a57); } cone(0.07,0.05,0,0.22,0,0x3f4a57); B(0.003,0.03,0.003,0,0.275,0,0xd9b84a); B(0.5,0.02,0.02,0,0.01,0.33,0xe9e3d7); B(0.12,0.05,0.03,0,0.025,0.33,0xa8382e); B(0.16,0.006,0.05,0,0.053,0.33,0x3f4a57); }
    else if(p.t==='spa'){ top=0.12; TX(-0.1,-0.2,0.34,0.16,0.06,'brick'); F.R(0.36,0.006,0.11,-0.1,0.078,-0.245,0x6b4a3a,new T.Matrix4().makeRotationX(-0.5)); F.R(0.36,0.006,0.11,-0.1,0.078,-0.155,0x6b4a3a,new T.Matrix4().makeRotationX(0.5)); for(const [x,z,r] of [[0.12,0.1,0.09],[-0.14,0.16,0.06],[0.24,-0.1,0.05]]){ C(r+0.012,r+0.012,0.006,x,0.0056,z,0x9a958a,16); C(r,r,0.0064,x,0.0058,z,0x6fc3d9,16); } }
    else if(p.t==='port'){ top=0.22; const CC2=[0xb5562f,0x2f6f8f,0x9a9d68,0xd9b84a,0x4f6f52,0x8c3a2e]; for(let i=0;i<5;i++) for(let j=0;j<3;j++){ const n=1+(hashInt(hs+i*7+j*13)%3); for(let k=0;k<n;k++) B(0.09,0.02,0.036,-0.24+i*0.11,0.0126+k*0.02,-0.26+j*0.05,CC2[hashInt(hs+i*31+j*17+k)%6]); }
      for(const x of [-0.16,0.16]){ for(const z of [0.1,0.26]) B(0.012,0.16,0.012,x,0.08,z,0xe8b020); B(0.02,0.012,0.3,x,0.163,0.18,0xe8b020); B(0.014,0.012,0.4,x,0.178,0.2,0xd9a010); B(0.03,0.02,0.03,x,0.15,0.3,0x3a3d43); } TX(0,-0.02,0.5,0.1,0.05,'shed'); B(0.51,0.004,0.11,0,0.052,-0.02,0x7f8a96); }
    else if(p.t==='ent'){ top=0.2; TX(0,-0.06,0.4,0.3,0.11,'ribbon'); B(0.42,0.006,0.32,0,0.113,-0.06,0x2a2540); B(0.3,0.06,0.004,0,0.075,0.092,0xe84a7a); B(0.26,0.04,0.005,0,0.075,0.0925,0xf7e9b0); B(0.34,0.004,0.08,0,0.036,0.13,0xe8c020); for(const x of [-0.15,0.15]) B(0.006,0.036,0.006,x,0.018,0.165,0xd9dde2); C(0.07,0.07,0.16,-0.25,0.08,0.2,0x554a7a,14); dome(0.07,-0.25,0.16,0.2,0xe84a7a,0.6); }
    else if(p.t==='fin'){ top=0.62; for(const [x,z,h,c] of [[-0.14,-0.1,0.5,'glass'],[0.14,0.1,0.58,'dglass']]){ TX(x,z,0.16,0.16,h,c); B(0.12,0.03,0.12,x,h+0.015,z,0x9fc0d4); B(0.004,0.05,0.004,x,h+0.055,z,0xd9dde2); } B(0.5,0.03,0.5,0,0.015,0,0xd9dde2); B(0.2,0.012,0.05,0,0.3,0,0x9fc0d4); }
    else if(p.t==='gov'){ top=0.26; B(0.56,0.014,0.4,0,0.007,0,0xe9e6dc); TX(0,-0.04,0.5,0.26,0.09,'plaster'); B(0.52,0.008,0.28,0,0.108,-0.04,0xe1dccf); for(let x=-0.2;x<=0.2001;x+=0.05) C(0.008,0.009,0.08,x,0.054,0.105,0xf7f4ea,10); B(0.46,0.012,0.04,0,0.1,0.105,0xe9e6dc); C(0.08,0.08,0.05,0,0.137,-0.04,0xf1ede2,18); dome(0.075,0,0.162,-0.04,0x7fa69a,1.0); B(0.004,0.04,0.004,0,0.255,-0.04,0xd9b84a); for(const x of [-0.24,0.24]) B(0.003,0.1,0.003,x,0.05,0.24,0xcfd4da); }
    else if(p.t==='arena'){ top=0.16; const ring=(ro,ri,h,y,c)=>{ const sh=new T.Shape(); sh.absarc(0,0,ro,0,Math.PI*2,false); const ho=new T.Path(); ho.absarc(0,0,ri,0,Math.PI*2,true); sh.holes.push(ho); const g=new T.ExtrudeGeometry(sh,{depth:h,bevelEnabled:false,curveSegments:32}); g.rotateX(-Math.PI/2); parts.push({g,m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0,y,0)).multiply(new T.Matrix4().makeScale(1,1,0.78)),c}); };
      // stands rising in tiers (solid, with a facade round the outside), the roof ring on its columns, the pitch in the middle
      ring(0.3,0.27,0.1,0,0xd9dde2); ring(0.27,0.24,0.08,0,0x8f98a3); ring(0.24,0.215,0.055,0,0xb9bec4); ring(0.215,0.19,0.032,0,0x8f98a3); for(let k=0;k<24;k++){ const an=k/24*Math.PI*2; F.B(0.004,0.07,0.004,Math.cos(an)*0.302,0.045,Math.sin(an)*0.302*0.78,0x6f8496); }
      parts.push({g:new T.TorusGeometry(0.3,0.012,6,32),m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0,0.102,0)).multiply(new T.Matrix4().makeScale(1,1,0.78)).multiply(new T.Matrix4().makeRotationX(Math.PI/2)),c:0xf2f3f5});
      B(0.3,0.002,0.19,0,0.0052,0,0x5b9846); B(0.26,0.0022,0.002,0,0.0054,0,0xffffff); for(const [x,z] of [[-0.3,-0.26],[0.3,-0.26],[0.3,0.26],[-0.3,0.26]]){ B(0.006,0.16,0.006,x,0.08,z,0xb9bec4); B(0.04,0.012,0.02,x,0.164,z,0xf7f4ea); } }
    spots.push({x:px,y:pz,hx:Math.cos(a),hy:Math.sin(a),len:0.8,half:0.4,h:top,g:1,lm:1}); if(p.done) w3d.hubs.push({x:px,y:pz,r:1.3});      /* a metro station under the development is entered from it */
    if(p.done) signs.push({m:F.Fm.clone().multiply(new T.Matrix4().makeTranslation(0,0.03,0.372)),w:0.26,h:0.016,text:nm(projName(p)),c:'#7a4a9a'}); }
  for(const m of texB.meshes(true)) w3dAdd(m);
}
// the intercity train runs up and down the main line
function w3dRailTick(dt){ const P=w3d.railP, Tn=w3d.railT; if(!P||!Tn) return; const T=w3d.T, L=Math.max(1,P.len-Tn.n*Tn.cl-0.4), per=2*L+24; w3d.railU=((w3d.railU||0)+dt*0.9)%per; let u=w3d.railU, dir=1; if(u>L+12){ u=Math.max(0,per-u-12); dir=-1; } else u=Math.min(u,L);
  const M=w3dRailTick.M||(w3dRailTick.M=new T.Matrix4()), Q=w3dRailTick.Q||(w3dRailTick.Q=new T.Quaternion()), V=w3dRailTick.V||(w3dRailTick.V=new T.Vector3()), S1=w3dRailTick.S||(w3dRailTick.S=new T.Vector3(1,1,1)), up=w3dRailTick.U||(w3dRailTick.U=new T.Vector3(0,1,0)), off=dir*W3D_TO*DRIVE, rel=w3dRel(Tn.m);
  for(let c=0;c<Tn.n;c++){ const uc=0.2+u+(c+0.5)*Tn.cl, p=polyAt(P.pts,P.cum,uc), h=polyHead(P.pts,P.cum,uc,0.06); Q.setFromAxisAngle(up,-Math.atan2(h[1],h[0])); { const k=clamp(trainSeg(P.cum,uc),1,P.cum.length-1), f=clamp((uc-P.cum[k-1])/((P.cum[k]-P.cum[k-1])||1),0,1), ly=P.lift?lerp(P.lift[k-1],P.lift[k],f):0; M.compose(V.set(p[0]-h[1]*off-rel[0],0.0046+ly,p[1]+h[0]*off-rel[1]),Q,S1); } Tn.m.setMatrixAt(c,M); } Tn.m.instanceMatrix.needsUpdate=true; }
// where each stop of a line lies along its 3D path (searched near where it is expected, so stops stay in order)
const W3D_PLAT=0.8;                       // platform length in cells (120 m: a six-car train)
function w3dStopsOn(L){ const P=L._p3, len=P.cum[P.cum.length-1], sc=stopCum(L), tot=sc[sc.length-1]||1, out=[];
  L.stops.forEach((id,k)=>{ const s0=stById(id), [sx3,sy3]=st3(s0), s={x:sx3,y:sy3}, e=P.eU?P.eU[k]:sc[k]/tot*len, w=P.eU?0.4:2; let bd=1e9, bu=e; for(let i=1;i<P.pts.length;i++){ if(P.cum[i]<e-w||P.cum[i-1]>e+w) continue; const a=P.pts[i-1], b=P.pts[i], dx=b[0]-a[0], dy=b[1]-a[1], l2=dx*dx+dy*dy||1e-9, q=clamp(((s.x-a[0])*dx+(s.y-a[1])*dy)/l2,0,1), d=(a[0]+dx*q-s.x)**2+(a[1]+dy*q-s.y)**2; if(d<bd){ bd=d; bu=P.cum[i-1]+q*(P.cum[i]-P.cum[i-1]); } }
    out.push(k&&bu<out[k-1]?out[k-1]:bu); });
  if(L.loop) out.push(len); if(P.j) out[0]=0; P.sU=out; P.sched=P.schedR=null; return out; }
// the parts of a polyline outside some intervals of its length
function w3dSubPolys(pts,cum,cuts){ const out=[], len=cum[cum.length-1], keep=[]; let u=0; for(const [a,b] of cuts.slice().sort((p,q)=>p[0]-q[0])){ if(a>u) keep.push([u,a]); u=Math.max(u,b); } if(u<len) keep.push([u,len]);
  for(const [a,b] of keep){ if(b-a<0.02) continue; const pc=[polyAt(pts,cum,a)]; for(let i=0;i<pts.length;i++) if(cum[i]>a&&cum[i]<b) pc.push(pts[i]); pc.push(polyAt(pts,cum,b)); out.push(pc); } return out; }
// the other trains keep a timetable: they brake into every station, wait, and pull away again, there and back
function w3dSched(L,rev){ const P=L._p3, sv=P.sv; if(rev?P.schedR:P.sched) return rev?P.schedR:P.sched; const sU=P.sU||w3dStopsOn(L), v=isRapid(L)?W_SPD.rapid:W_SPD.ride, a=isRapid(L)?W_ACC.rapid:W_ACC.ride, dw=isRapid(L)?6:W_DWELL, legs=[];
  const leg=(u0,u1)=>{ const d=Math.abs(u1-u0); if(d<1e-4) return; legs.push({u0,u1,d,run:runTime(d,v,a),dw}); };
  if(!rev) for(let i=0;i<sU.length-1;i++) leg(sU[i],sU[i+1]); if(rev||!L.loop) for(let i=sU.length-1;i>0;i--) leg(sU[i],sU[i-1]);      /* rev: a loop the other way round */
  if(sv&&legs.length){ const E=legs[(legs.length>>1)-1], Z=legs[legs.length-1]; E.dw+=sv.wE; Z.dw+=sv.wT; E.turn=Z.turn=1; }      /* a service waits at both its ends until there is room between the line's own trains */
  let T=0; for(const l of legs){ l.t0=T; T+=l.run+l.dw; } const S={legs,T,v,a}; if(rev) P.schedR=S; else P.sched=S; return S; }
// ---- buildings and trees round the viewer, rebuilt as the train travels
/* The surroundings follow the train, but nothing the viewer can see may change while they do. So: the next stretch is
   prepared in the background well before its edge comes into view (everything it adds lies in the haze), its pieces
   are shown a couple a frame while the old ones are still there (where the two overlap they are identical, so the
   hand-over cannot be seen), and the city itself is frozen for the length of a ride: growth, new streets and the new
   year only reach the 3D view at a cut, when the camera jumps to another train or passenger anyway. */
function w3dLocal(cx,cy){
  const j=w3d.lj;
  if(j){ // a rebuild is under way: keep at it, unless the viewer has jumped far from where it started
    if(dist(j.c[0],j.c[1],cx,cy)<20){ if(w3dRun(j,w3d.fps>=60?3:5)){ w3d.lj=null; w3dFreeze(j.grp); } return; }
    j.it.return(); w3dClear([j.grp]); w3d.lj=null; }
  const far=!w3d.bc||!w3d.local.length||dist(w3d.bc[0],w3d.bc[1],cx,cy)>20||w3d.forceCut; w3d.forceCut=false;
  if(!far&&!w3d.bcStale&&dist(w3d.bc[0],w3d.bc[1],cx,cy)<6) return;
  w3d.bc=[cx,cy]; w3d.bcStale=false; const grp=new w3d.T.Group(); grp.visible=false; w3d.S.add(grp);
  w3d.parked=[];
  const nj={it:w3dLocalGen(cx,cy,grp,far),grp,c:[cx,cy]};
  // a cut: the city catches up, and everything is built at once (the view changes anyway)
  if(far){ bldFreeze=false; w3d.cutYear=Math.floor(months/12); w3d.pjSig=null; w3d.cut=true; try{ w3dRun(nj,Infinity); w3dFreeze(grp); } finally { bldFreeze=true; } }
  else if(!w3dRun(nj,w3d.fps>=60?3:5)) w3d.lj=nj; else w3dFreeze(grp); }
function* w3dLocalGen(cx,cy,grp,far){
  const T=w3d.T, dark=w3dDark(), wood=w3dTreeList(), add=m=>{ if(!m.renderOrder) m.renderOrder=10+grp.children.length; for(const c of w3dChunk(m)) grp.add(c); return m; }; w3dTextures();
  if(!w3d.tF) w3dTerrain();
  // the plots of the city are worked out tile by tile the first time they are asked for: do that for everything this
  // rebuild will look at now, a few tiles a step, instead of all at once in the middle of placing buildings or parks
  { const r=Math.max(W3D_Q.R,W3D_Q.feats,W3D_Q.far)+1, sl=w3dSlicer(); for(let ty=Math.floor((cy-r)/BLD_T);ty<=Math.floor((cy+r)/BLD_T);ty++) for(let tx=Math.floor((cx-r)/BLD_T);tx<=Math.floor((cx+r)/BLD_T);tx++){ if(tx<0||ty<0||tx*BLD_T>=W||ty*BLD_T>=H) continue; bldTile(tx,ty); if(sl()){ yield; sl.r(); } } }
  // viaducts run over streets: keep buildings off the track corridor
  const near=new Set(); for(const L of lines){ if(L.stops.length<2||!L._p3) continue; const pts=L._p3.pts, Yv=L._p3.Y; for(let i=1;i<pts.length;i++){ if(Yv&&Yv[i]<-0.058&&Yv[i-1]<-0.058) continue; const a=pts[i-1], b=pts[i], n=Math.ceil(dist(a[0],a[1],b[0],b[1])*8);      /* the open trench ends at -0.05 (see cutS); below that the line is in its tunnel (at UGY, -0.075), and the city stands on top of it as usual. (This said -0.13 for a while, deeper than any tunnel, so no building stood over any.) */ for(let k=0;k<=n;k++){ const x=lerp(a[0],b[0],k/n), y=lerp(a[1],b[1],k/n); if(Math.abs(x-cx)>34||Math.abs(y-cy)>34) continue; near.add(Math.floor(x*8)*100000+Math.floor(y*8)); } } }
  // stations are wider than the viaduct: keep their footprint clear too
  for(const z of (w3d.stSpots||[])){ if(Math.abs(z.x-cx)>34||Math.abs(z.y-cy)>34) continue; const nx=-z.hy, ny=z.hx;
    for(let a=-z.len/2;a<=z.len/2;a+=0.06) for(let c=-z.half;c<=z.half;c+=0.06){ const x=z.x+z.hx*a+nx*c, y=z.y+z.hy*a+ny*c; near.add(Math.floor(x*8)*100000+Math.floor(y*8)); } }
  yield* w3dHubsG(); w3dHubClear(cx,cy,near); yield;
  const hit=b=>{ const m=b.a?0.04+Math.abs(b.w-b.d)*0.5:0.04; for(let yy=Math.floor((b.y-m)*8);yy<=Math.floor((b.y+b.d+m)*8);yy++) for(let xx=Math.floor((b.x-m)*8);xx<=Math.floor((b.x+b.w+m)*8);xx++) if(near.has(xx*100000+yy)) return true; return false; };
  // the ground: a garden or a yard is laid out only where its house or block will stand (one that makes way for a track or a station leaves no empty hedges)
  yield* w3dLocalGround(cx,cy,add,b=>dist(b.x,b.y,cx,cy)>W3D_Q.R||hit(b)); yield;
  // Buildings are drawn in full only as far as the haze lets them be seen, and only those close enough to throw a shadow the viewer could
  // see are given to the shadow pass (it draws every instance of a mesh it is given, in view or not): near ones with roof details in one
  // set, the rest plainer in another.
  const R=W3D_Q.R, RN=W3D_Q.RN, house=[], spires=[], ind=[], bx=w3dBoxes(), bxM=w3dBoxes();
  const HR=6, HN=2*(R+2)*HR, hg={x0:cx-R-2,y0:cy-R-2,res:HR,n:HN,a:new Float32Array(HN*HN)};
  const doors=[], door=(b,d,grand)=>{ if(d>0.3&&W3D_Q.det>0&&dist(b.x,b.y,cx,cy)<W3D_Q.det) doors.push([b,w3dUnder(b),grand]); };
  const keys=new Set(), prevK=w3d.bKeys, prevC=w3d.bKC, hgrow=[]; let nBorn=0;
  const place=b=>{ if(dist(b.x,b.y,cx,cy)>R||hit(b)) return;
    const bk=Math.round(b.x*40)*200003+Math.round(b.y*40), isNew=!!prevK&&!prevK.has(bk)&&dist(b.x,b.y,prevC[0],prevC[1])<R-2; keys.add(bk); if(isNew) nBorn++; const nearB=dist(b.x,b.y,cx,cy)<=RN, B_=nearB?bx:bxM; B_.setBorn(isNew); const h0=house.length;
    { const q=bldCorners(b), hv=b.h*BZ3+w3dHt(b.x+b.w/2,b.y+b.d/2), i0=Math.max(0,Math.floor((Math.min(q[0],q[2],q[4],q[6])-hg.x0)*HR)), i1=Math.min(HN-1,Math.floor((Math.max(q[0],q[2],q[4],q[6])-hg.x0)*HR)), j0=Math.max(0,Math.floor((Math.min(q[1],q[3],q[5],q[7])-hg.y0)*HR)), j1=Math.min(HN-1,Math.floor((Math.max(q[1],q[3],q[5],q[7])-hg.y0)*HR));
      for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) if(hg.a[j*HN+i]<hv) hg.a[j*HN+i]=hv; } const i=Math.round(b.y)*W+Math.round(b.x), d=G.D[i]||0, hm=b.h*150, hh=hashInt(i*13+Math.round(b.x*97)+Math.round(b.y*61));
    if(b.sp==='church'){ house.push({x:b.x,y:b.y,w:b.w,d:b.d,h:b.h*1.25,r:(hh&~0xf0)|0x20,a:b.a||0,px:b.x+b.w/2,pz:b.y+b.d/2,wall:0xe9e3d7}); spires.push(b); return; }
    if(b.sp==='mall'){ B_.mall(b,hh); return; } if(b.sp==='school'){ B_.building(b,d,hh,nearB,'brick'); door(b,d,true); return; }
    if(b.sp==='library'){ house.push({x:b.x,y:b.y,w:b.w,d:b.d,h:b.h*1.3,r:(hh&~0xf0)|0x40,a:b.a||0,px:b.x+b.w/2,pz:b.y+b.d/2,wall:0xe6dfd0}); return; }
    if(b.sp==='gym'){ B_.building(b,d,hh,nearB,'shed'); return; } if(b.sp==='gov'||b.sp==='hospital'){ B_.building(b,d,hh,nearB,'plaster'); return; }
    if(ind.some(p=>dist(p.x,p.y,b.x,b.y)<6)&&hm<30){ B_.shed(b,hh); return; }
    if(hm<14&&d<0.5){ const nx=Math.max(1,Math.round(b.w/0.1)), ny=Math.max(1,Math.round(b.d/0.09)), sx=b.w/nx, sy=b.d/ny;   // a plot of detached houses
      for(let a=0;a<nx;a++) for(let c=0;c<ny;c++){ const r=hashInt(hh+a*31+c*7), one=nx*ny===1; house.push({born:isNew,x:b.x+a*sx+(one?0:sx*0.12),y:b.y+c*sy+(one?0:sy*0.12),w:one?sx:sx*(0.62+(r&15)/80),d:one?sy:sy*(0.6+((r>>4)&15)/80),h:b.h*(0.8+((r>>8)&15)/40),r,a:b.a||0,px:b.x+b.w/2,pz:b.y+b.d/2}); } return; }
    B_.building(b,d,hh,nearB); door(b,d,hm>45); };
  { const BL=[], sl=w3dSlicer(); bldInRect(cx-R,cy-R,cx+R,cy+R,b=>{ BL.push(b); }); for(const b of BL){ place(b); if(sl()){ yield; sl.r(); } } }
  for(const m of yield* w3dHubBuild(cx,cy,R,RN,bx,bxM,(x,z,y)=>{ const i=Math.floor((x-hg.x0)*HR), j=Math.floor((z-hg.y0)*HR); if(i>=0&&j>=0&&i<HN&&j<HN&&hg.a[j*HN+i]<y) hg.a[j*HN+i]=y; })) add(m);
  { const put=(x,z,hv)=>{ const i=Math.floor((x-hg.x0)*HR), j=Math.floor((z-hg.y0)*HR); if(i>=0&&j>=0&&i<HN&&j<HN&&hg.a[j*HN+i]<hv) hg.a[j*HN+i]=hv; };
    for(const q of (w3d.stSpots||[])){ if(!q.h||Math.abs(q.x-cx)>R+8||Math.abs(q.y-cy)>R+8) continue; const nx=-q.hy, ny=q.hx; for(let a=-q.len/2;a<=q.len/2;a+=0.1) for(let c=-q.half;c<=q.half;c+=0.1) put(q.x+q.hx*a+nx*c,q.y+q.hy*a+ny*c,q.h); }
    for(const L of lines){ const P=L._p3; if(L.stops.length<2||!P) continue; for(let i=0;i<P.pts.length;i++){ const y=P.Y[i]; if(y<0.004) continue; const p=P.pts[i]; if(Math.abs(p[0]-cx)>R||Math.abs(p[1]-cy)>R) continue; for(const [ax,az] of [[0,0],[0.1,0],[-0.1,0],[0,0.1],[0,-0.1]]) put(p[0]+ax,p[1]+az,y+0.05); } } }
  yield;
  // houses: plastered or sided walls under pitched roofs in tile, slate or sheet metal, the ridge along the longer side
  for(const [house_,cast] of [[house.filter(o=>dist(o.x,o.y,cx,cy)<=RN),true],[house.filter(o=>dist(o.x,o.y,cx,cy)>RN),false]]) if(house_.length){ const house=house_; for(const o of house) if(o.gy==null) o.gy=w3dUnder(o); const  M=new T.Matrix4(), R=new T.Matrix4(), Pv=new T.Matrix4(), col=new T.Color(), mats=w3dMats(), hg0=w3dUnit(), hrep=new Float32Array(house.length*3), hw=new T.InstancedMesh(hg0,mats.house,house.length), turn=o=>{ if(o.a){ R.makeRotationY(-o.a); Pv.makeTranslation(o.px,0,o.pz); M.premultiply(Pv.clone().invert()).premultiply(R).premultiply(Pv); } };
    house.forEach(o=>{ if(o.rt==null){ const t=(o.r>>>17)&7; o.rt=o.wall?0:t<4?0:t<7?1:2; o.wf=o.rt===2?0.86:0.7; } });      /* the roof: gable (half), hipped, or none: a modern house with a flat roof and walls the full height */
    house.forEach((o,i)=>{ hrep[i*3]=Math.max(1,Math.round(o.w*150/4.2)); hrep[i*3+1]=Math.max(1,Math.round(o.h*150*o.wf/2.9)); hrep[i*3+2]=Math.max(1,Math.round(o.d*150/4.2)); });
    hg0.setAttribute('aRep',new T.InstancedBufferAttribute(hrep,3));
    house.forEach((o,i)=>{ M.makeScale(o.w,o.h*BZ3*o.wf,o.d).setPosition(o.x,o.gy,o.y); turn(o); hw.setMatrixAt(i,M); if(o.born) hgrow.push(f=>{ M.makeScale(o.w,Math.max(o.h*BZ3*o.wf*f,1e-4),o.d).setPosition(o.x,o.gy,o.y); turn(o); hw.setMatrixAt(i,M); hw.instanceMatrix.needsUpdate=true; }); col.set(o.wall||(o.rt===2?W3D_HOUSE_M[o.r%W3D_HOUSE_M.length]:W3D_HOUSE[o.r%W3D_HOUSE.length])); hw.setColorAt(i,col); }); hw.castShadow=cast; hw.receiveShadow=true; add(hw);
    for(const ax of [0,1]) for(const hip of [0,1]){ const L=house.filter(o=>o.rt===hip&&(o.w>=o.d)===(ax===0)); if(!L.length) continue; const rm=new T.InstancedMesh(w3dRoofGeo(ax,hip),mats.houseRoof,L.length);
      L.forEach((o,i)=>{ const ex=0.012; M.makeScale(o.w+ex,o.h*BZ3*(0.4+((o.r>>14)&7)/40),o.d+ex).setPosition(o.x-ex/2,o.gy+o.h*BZ3*0.7,o.y-ex/2); turn(o); rm.setMatrixAt(i,M); if(o.born) hgrow.push(f=>{ M.makeScale(o.w+ex,Math.max(o.h*BZ3*(0.4+((o.r>>14)&7)/40)*smooth(f,0.7,1),1e-4),o.d+ex).setPosition(o.x-ex/2,o.gy+o.h*BZ3*0.7*f,o.y-ex/2); turn(o); rm.setMatrixAt(i,M); rm.instanceMatrix.needsUpdate=true; }); col.set(W3D_ROOF[(o.r>>>4)%W3D_ROOF.length]); rm.setColorAt(i,col); });
      rm.castShadow=cast; rm.receiveShadow=true; add(rm); yield; } yield; }
  yield;
  // blocks and towers, grouped by facade so each kind is one draw call
  for(const m of bx.meshes(true)){ add(m); yield; } for(const m of bxM.meshes(false)){ m.receiveShadow=true; add(m); yield; }
  // trees: in parks and woods, and lining residential streets
  const M=new T.Matrix4(), col=new T.Color(), trees=[]; const r2=W3D_Q.trees;
  for(let y=Math.floor(cy-r2);y<=cy+r2;y++) for(let x=Math.floor(cx-r2);x<=cx+r2;x++){ if(x<0||y<0||x>=W||y>=H) continue; const i=y*W+x; if(G.water[i]||(G.air&&G.air[i])) continue; const pk=G.pk[i], d=G.D[i];
    const wood=pk>0.27, n=wood?17:pk>0.255?6:(pk>0.12&&d<0.05)?7:d>0.06&&d<0.45?7:d>0.025&&d<=0.06&&w3dFieldAt(x,y)<0?2:0;   /* woods and the edges of parks thick with trees; the odd garden tree among the houses; the rest of the town's trees are planted (streets, parks) */ for(let k=0;k<n;k++){ const h=hashInt(i*59+k*7919), tx=x-0.5+(h&1023)/1023, ty=y-0.5+((h>>10)&1023)/1023; if(dist(tx,ty,cx,cy)>r2||near.has(Math.floor(tx*8)*100000+Math.floor(ty*8))) continue; trees.push([tx,ty,(0.7+((h>>20)&255)/255*0.7)*(wood?1.45:d>0.06?1.15:1),h]); } }
  for(let y=Math.floor(cy-r2);y<=cy+r2;y++) for(let x=Math.floor(cx-r2);x<=cx+r2;x++){ const hf=w3dFieldAt(x,y); if(hf<0) continue; const eE=w3dFieldAt(x+1,y)>>3!==hf>>3, eS=w3dFieldAt(x,y+1)>>3!==hf>>3;
    for(let k=0;k<5;k++){ const q=hashInt(hf+k*131+x*17+y); if((q&3)>1) continue; const tt=((q>>4)&255)/255-0.5; let tx,ty; if(eE&&(k&1)){ tx=x+0.5; ty=y+tt; } else if(eS){ tx=x+tt; ty=y+0.5; } else continue; if(dist(tx,ty,cx,cy)<r2&&!near.has(Math.floor(tx*8)*100000+Math.floor(ty*8))) trees.push([tx,ty,0.8+((q>>12)&63)/90,q]); } }
  yield;
  // streets as real surfaces near the viewer, the grounds and furniture of parks, squares and the rest, parked cars
  { const rm=yield* w3dRoadMesh(cx,cy,W3D_Q.roads); if(rm) for(const q of rm){ add(q); yield; } }
  for(const q of (w3d.exDeck||[])){ const l=Math.hypot(q[3]-q[0],q[4]-q[1]); for(let sd=0;sd<=l;sd+=0.1){ const t=sd/(l||1), x=lerp(q[0],q[3],t), z=lerp(q[1],q[4],t), y=lerp(q[2],q[5],t)+0.025, i=Math.floor((x-hg.x0)*hg.res), j=Math.floor((z-hg.y0)*hg.res); if(i>=0&&j>=0&&i<hg.n&&j<hg.n&&hg.a[j*hg.n+i]<y) hg.a[j*hg.n+i]=y; } }
  yield;
  if(w3d.rLift){ const Rn=G.rn; for(const [e,lf] of w3d.rLift){ const a=Rn.ea[e], b=Rn.eb[e], l=Math.hypot(Rn.x[b]-Rn.x[a],Rn.y[b]-Rn.y[a]); for(let sd=0;sd<=l;sd+=0.1){ const x=lerp(Rn.x[a],Rn.x[b],sd/l), z=lerp(Rn.y[a],Rn.y[b],sd/l), y=lf(sd)+0.02, i=Math.floor((x-hg.x0)*hg.res), j=Math.floor((z-hg.y0)*hg.res); if(i>=0&&j>=0&&i<hg.n&&j<hg.n&&hg.a[j*hg.n+i]<y) hg.a[j*hg.n+i]=y; } } }
  yield;
  const mark0=(x,z,y)=>{ const i=Math.floor((x-hg.x0)*hg.res), j=Math.floor((z-hg.y0)*hg.res); if(i>=0&&j>=0&&i<hg.n&&j<hg.n&&hg.a[j*hg.n+i]<y) hg.a[j*hg.n+i]=y; };
  for(const m of yield* w3dStreetThings(cx,cy,near,mark0,doors,wood)) add(m); yield;
  for(const m of w3dTowers(cx,cy,mark0)) add(m); { const m=w3dPylons(cx,cy); for(const o of m) add(o); } yield;
  { const fp=yield* w3dFeatures(cx,cy,W3D_Q.feats,(x,y,sc,h)=>{ if(!near.has(Math.floor(x*8)*100000+Math.floor(y*8))) trees.push([x,y,sc,h]); },spires,hit); for(const m of fp) add(m); } yield;
  yield* w3dBoats(cx,cy,add); yield;
  { const cm=yield* w3dCountry(cx,cy,(x,y,sc,h)=>{ if(!near.has(Math.floor(x*8)*100000+Math.floor(y*8))) trees.push([x,y,sc,h]); }); if(cm) add(cm); } yield;
  // nothing grows in the roadway, through a building or on the railway
  { const keepT=[], hq=(x,z)=>{ const i=Math.floor((x-hg.x0)*hg.res), j=Math.floor((z-hg.y0)*hg.res); return i<0||j<0||i>=hg.n||j>=hg.n?0:hg.a[j*hg.n+i]; }, rl=railV(); let c=0;
    for(const t of trees){ if(++c%2500===0) yield; if(hq(t[0],t[1])>0||hq(t[0]+0.03,t[1])>0||hq(t[0],t[1]+0.03)>0||w3dOnRoad(t[0],t[1],0.012)||waterSD(t[0],t[1])<0.09) continue; if(t[4]==null){ const ws=waterSD(t[0],t[1]); if(ws<0.4&&((t[3]>>>5)&1)===0) t[4]=3; }      /* by the water, willows */ let bad=false; for(let i=0;i<rl.length;i+=2) if(Math.abs(rl[i][0]-t[0])<0.9&&Math.abs(rl[i][1]-t[1])<0.9&&dist(rl[i][0],rl[i][1],t[0],t[1])<0.16){ bad=true; break; } if(!bad) keepT.push(t); }
    trees.length=0; for(const t of keepT) trees.push(t); }
  if(trees.length){ const greens=dark?[0x2e4a2c,0x34522f,0x2a4230]:[0x5f8f45,0x6e9a4c,0x4f7f3f,0x7aa356,0x587f3a], V=new T.Vector3(), Q=new T.Quaternion(), Sc=new T.Vector3(), up=new T.Vector3(0,1,0);
    // five kinds of tree (see 22-trees3d.js); the number a tree carries picks its kind and its green
    const kindOf=p=>{ if(p[4]!=null) return p[4]; const k=(p[3]>>>3)%20; return k<12?0:k<14?4:k<18?1:2; }, GR=[greens,dark?[0x24402a,0x2a4630]:[0x3f6f45,0x4a7a4c,0x356338],dark?[0x2e4a2c]:[0x6a9a4a,0x7aa356],dark?[0x3a5230,0x41582f]:[0x8fae4a,0x9db85a,0x86a64a],dark?[0x2c4629,0x31502e]:[0x4f7a3c,0x5d8a45,0x55803f]];
    // a few broad trees whose leaves are another colour all year: copper beech and purple plum, golden locust
    const ACC=dark?[0x40292c,0x4b5528]:[0x7a3b3f,0x6b3448,0xa8b84a], tint=(p,kind)=>{ const a=(p[3]>>>20)%29; col.set(kind===0&&p[4]==null&&a<ACC.length?ACC[a]:GR[kind][(p[3]>>>11)%GR[kind].length]); col.offsetHSL(((p[3]>>>24)&15)/15*0.03-0.015,0,((p[3]>>>16)&15)/15*0.07-0.035); };      /* and no two quite the same green */
    let c=0; for(const p of trees){ if(++c%2500===0) yield; const kind=kindOf(p); tint(p,kind); wood.put(kind,p[0],w3dHt(p[0],p[1]),p[1],(p[3]&255)/40,p[2]*1.5,p[2]*1.5*(0.9+((p[3]>>8)&63)/150),col,true); } }
  yield;
  // the skyline further out: the same facades, without shadows, softened by the haze
  { const fb=w3dBoxes(), FL=[], sl=w3dSlicer(); bldInRect(cx-W3D_Q.far,cy-W3D_Q.far,cx+W3D_Q.far,cy+W3D_Q.far,b=>{ if(b.h>0.13){ const dd=dist(b.x,b.y,cx,cy); if(dd>R&&dd<W3D_Q.far) FL.push(b); } });
    for(const b of FL){ const i=Math.round(b.y)*W+Math.round(b.x); fb.block(b,hashInt(i*13+Math.round(b.x*97)+Math.round(b.y*61))); if(sl()){ yield; sl.r(); } }
    for(const m of fb.meshes(false)){ add(m); yield; } }
  // traffic on the streets near the line
  yield; const cars=far||!w3d.cars?w3dCars(cx,cy,m=>w3d.S.add(m)):w3d.cars;      /* the traffic carries on across rebuilds */
  // what was not here at the last look goes up over a quarter of a minute rather than appearing between two frames
  const grove=wood.done(), G2=nBorn>0&&nBorn<700?{t:0,bx:{growTo:f=>{ bx.growTo(f); bxM.growTo(f); }},hgrow}:null; if(G2){ G2.bx.growTo(0); hgrow.forEach(f=>f(0)); }
  return ()=>{ const old=w3d.local.slice(), drop=l=>{ for(const g of l){ g.visible=false; w3dTrash([...g.children,g]); } }, hidePools=l=>{ for(const g of l) for(const k of g.children) if(k.userData.pool) k.visible=false; }; if(w3d.reveal){ old.push(...w3d.reveal.old); w3d.reveal=null; }
    grp.visible=true; w3d.local=[grp]; w3d.wood=grove; if(far||!old.length) drop(old); else { const kids=grp.children.slice(); kids.forEach(k=>{ k.visible=false; }); w3d.reveal={kids,old,drop,hidePools}; }
    if(cars!==w3d.cars){ if(w3d.cars) w3dTrash(w3d.cars.all); w3d.cars=cars; } w3d.hg=hg; w3d.bKeys=keys; w3d.bKC=[cx,cy]; w3d.grow=G2; }; }
// Streets near the viewer as geometry rather than paint: pavements, a roadway inside them, junctions rounded off,
// centre and lane lines, zebra crossings on the bigger roads. Drawn straight over the ground in three passes
// (pavement, roadway, paint), so every edge is sharp at any distance and angle.
// a street's height at one of its junctions: on the ground, or up on the bridge deck where the junction is over water
const W3D_BR=0.03;      // a road bridge's deck above street level
// which junctions are flyovers (an expressway over lesser streets) and which expressway pieces climb over them
/* Flyovers. Only in the built-up town, and only where a lesser street truly crosses a main road that runs straight on:
   the main road rises over the crossing and the street passes beneath. Everywhere else the roads meet in an ordinary
   junction: a side street that ends at the main road (a T) has to join it, so it is never bridged over, and out in the
   suburbs and the country crossings stay level, as real ones do. The ramp either side runs along the main road for its
   full length (FLY_RAMP), over as many short pieces of road as it takes; a flyover whose ramp would meet another
   junction before reaching the ground is not built, so a raised deck never ends in a step. */
const FLY_H=0.036, FLY_RAMP=0.14+0.95;
function w3dFlySet(es,no){ const Rn=G.rn, flyI=new Map(), seenN=new Set(), C=new Set(), E=w3dElev(), exH=E.hi;      /* no: junctions that are on a slope already */
  const town=n=>{ let s=0, k=0; const x0=Math.round(Rn.x[n]), y0=Math.round(Rn.y[n]); for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const x=clamp(x0+dx,0,W-1), y=clamp(y0+dy,0,H-1); s+=G.D[y*W+x]; k++; } return s/k>=0.5; };
  const dir=(n,f)=>{ const o=Rn.ea[f]===n?Rn.eb[f]:Rn.ea[f], l=Math.hypot(Rn.x[o]-Rn.x[n],Rn.y[o]-Rn.y[n])||1; return [(Rn.x[o]-Rn.x[n])/l,(Rn.y[o]-Rn.y[n])/l]; };
  const straight=(n,list)=>{ for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++){ const a=dir(n,list[i]), b=dir(n,list[j]); if(a[0]*b[0]+a[1]*b[1]<-0.8) return true; } return false; };
  for(const e of es) for(const n of [Rn.ea[e],Rn.eb[e]]){ if(seenN.has(n)) continue; seenN.add(n); const ad=Rn.adj[n]; if(ad.length<4) continue;
    const hw=ad.filter(f=>Rn.ec[f]>=4), lo=ad.filter(f=>Rn.ec[f]<4);
    if(hw.length===2&&lo.length>=2&&straight(n,hw)&&straight(n,lo)&&town(n)&&waterSD(Rn.x[n],Rn.y[n])>0.5&&!keepAt(Rn.x[n],Rn.y[n],0.3)&&!exH.get(n)&&!hw.some(f=>E.up.has(f)||exH.get(Rn.ea[f]===n?Rn.eb[f]:Rn.ea[f]))&&!(no&&no.has(n))) C.add(n); }
  // each ramp, walked from the junction along the main road: [edge, distance from the junction at the edge's start, +1 if the edge runs away from it]
  const walk=(n,set)=>{ const out=[]; for(const f0 of Rn.adj[n]){ if(Rn.ec[f0]<4) continue; let cur=n, f=f0, d=0;
      for(let guard=0;guard<40;guard++){ const away=Rn.ea[f]===cur, m=away?Rn.eb[f]:Rn.ea[f], l=Math.hypot(Rn.x[m]-Rn.x[cur],Rn.y[m]-Rn.y[cur]); if(E.up.has(f)||no&&no.has(m)) return null; for(let t=0;t<=l;t+=0.1){ const y=FLY_H*(1-smooth(d+t,0.14,FLY_RAMP)); if(y>0.003&&w3dClearHit(lerp(Rn.x[cur],Rn.x[m],t/l),lerp(Rn.y[cur],Rn.y[m],t/l),ROAD_W[4]/2,y-0.008,y+0.03)) return null; }      /* (nor through a station or a metro viaduct) */ out.push([f,d,away?1:-1]); d+=l;
        if(d>=FLY_RAMP||set.has(m)) break; const nx=Rn.adj[m].filter(g=>g!==f); if(nx.length!==1||Rn.ec[nx[0]]<4||exH.get(m)) return null; cur=m; f=nx[0]; } }
    return out; };
  let changed=true; while(changed){ changed=false; for(const n of [...C]) if(!walk(n,C)){ C.delete(n); changed=true; } }
  for(const n of C) for(const [f,d,sg] of walk(n,C)){ let a=flyI.get(f); if(!a) flyI.set(f,a=[]); a.push([d,sg]); }
  return {flyN:C,flyI}; }
// (where the expressways go up on a viaduct: 22-elevated3d.js)
const W3D_EXH=0.145;
// would a road pier at (x,z) stand on the railway or on a metro line (its viaduct, cutting or tunnel just below)?
function w3dPierClash(x,z,w){ if(railDist(x,z)<0.075+w) return true;
  for(const L of lines){ const P=L._p3; if(!P||L.stops.length<2) continue; for(let v=1;v<P.pts.length;v++){ const a=P.pts[v-1], b=P.pts[v]; if(Math.max(a[0],b[0])<x-0.5||Math.min(a[0],b[0])>x+0.5||Math.max(a[1],b[1])<z-0.5||Math.min(a[1],b[1])>z+0.5) continue; const dx=b[0]-a[0], dz=b[1]-a[1], t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1); if(Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<DECK+0.02+w*0.5&&lerp(P.Y[v-1],P.Y[v],t)>-0.12) return true; } } return false; }
function* w3dRoadMesh(cx,cy,R){
  const T=w3d.T, Rn=G.rn, sl=w3dSlicer(); if(!Rn) return null; const hid=fcAll().hide, adj=n=>{ const l=Rn.adj[n]; return hid.size&&l.some(f=>hid.has(f))?l.filter(f=>!hid.has(f)):l; }, Ls=[[],[],[]], Cs=[[],[],[]], col=new T.Color(), Y=0.0007;
  // a strip of road: cut into half-cell lengths, each end set on the ground under it, so a street follows a slope instead of spanning it
  const quad=(L,ax0,az0,bx0,bz0,hw,c,lat,ya,yb,fn)=>{ let dx=bx0-ax0, dz=bz0-az0; const l=Math.hypot(dx,dz); if(l<1e-5) return; dx/=l; dz/=l; const nx=-dz, nz=dx, o=lat||0, n=Math.max(1,Math.ceil(l/(fn?0.12:0.5))); col.set(c);
    for(let q=0;q<n;q++){ const t0=q/n, t1=(q+1)/n, cax=ax0+(bx0-ax0)*t0, caz=az0+(bz0-az0)*t0, cbx=ax0+(bx0-ax0)*t1, cbz=az0+(bz0-az0)*t1, Ya=Y+(fn?fn(t0):lerp(ya||0,yb||0,t0))+w3dHt(cax,caz), Yb=Y+(fn?fn(t1):lerp(ya||0,yb||0,t1))+w3dHt(cbx,cbz), ax=cax+nx*o, az=caz+nz*o, bx=cbx+nx*o, bz=cbz+nz*o;
      Ls[L].push(ax+nx*hw,Ya,az+nz*hw, bx+nx*hw,Yb,bz+nz*hw, bx-nx*hw,Yb,bz-nz*hw, ax+nx*hw,Ya,az+nz*hw, bx-nx*hw,Yb,bz-nz*hw, ax-nx*hw,Ya,az-nz*hw); for(let k=0;k<6;k++) Cs[L].push(col.r,col.g,col.b); } };
  const disc=(L,x,z,r,c,yn)=>{ const Yn=Y+(yn||0)+w3dHt(x,z); col.set(c); for(let k=0;k<24;k++){ const a0=k*Math.PI/12, a1=(k+1)*Math.PI/12; Ls[L].push(x,Yn,z, x+Math.cos(a1)*r,Yn,z+Math.sin(a1)*r, x+Math.cos(a0)*r,Yn,z+Math.sin(a0)*r); for(let q=0;q<3;q++) Cs[L].push(col.r,col.g,col.b); } };
  const es=[], seen=new Set(), nodes=new Map(); for(let gy=Math.floor((cy-R)/RN_G);gy<=Math.floor((cy+R)/RN_G);gy++) for(let gx=Math.floor((cx-R)/RN_G);gx<=Math.floor((cx+R)/RN_G);gx++){ const l=Rn.eg.get(rnKey(gx,gy)); if(l) for(const e of l) if(!seen.has(e)&&!hid.has(e)){ seen.add(e); es.push(e); } }
  // a bridge begun is a bridge finished: one that is half within reach is laid whole, with the street beyond it as far as its slope runs
  { const wet=e=>{ const a=Rn.ea[e], b=Rn.eb[e], n=Math.max(2,Math.ceil(Math.hypot(Rn.x[b]-Rn.x[a],Rn.y[b]-Rn.y[a])/0.1)); for(let k=0;k<=n;k++) if(waterSD(lerp(Rn.x[a],Rn.x[b],k/n),lerp(Rn.y[a],Rn.y[b],k/n))<0.03) return true; return false; }, todo=[]; for(const e of es){ if(Math.max(Math.abs(Rn.x[Rn.ea[e]]-cx),Math.abs(Rn.y[Rn.ea[e]]-cy),Math.abs(Rn.x[Rn.eb[e]]-cx),Math.abs(Rn.y[Rn.eb[e]]-cy))>R-1.5&&wet(e)) todo.push([Rn.ea[e],0],[Rn.eb[e],0]); }
    let more=0; while(todo.length&&more<160){ const [n,d]=todo.pop(); for(const e of Rn.adj[n]){ if(seen.has(e)||hid.has(e)) continue; seen.add(e); es.push(e); more++; const m=Rn.ea[e]===n?Rn.eb[e]:Rn.ea[e], q=wet(e)?0:d+Math.hypot(Rn.x[m]-Rn.x[n],Rn.y[m]-Rn.y[n]); if(q<1) todo.push([m,q]); } } }
  if(!es.length) return null; const PAVE=0xcbc8c0, ASPH=[0x4f5258,0x4f5258,0x4f5258,0x4f5258,0x4f5258], hwP=c=>ROAD_W[c]/2, hwA=c=>c===4?ROAD_W[c]/2-0.004:ROAD_W[c]/2-0.014;
  for(const e of es){ const c=Rn.ec[e]; for(const n of [Rn.ea[e],Rn.eb[e]]){ const o=nodes.get(n); if(!o) nodes.set(n,{p:hwP(c),a:hwA(c),c,y:0}); else { o.p=Math.max(o.p,hwP(c)); o.a=Math.max(o.a,hwA(c)); o.c=Math.max(o.c,c); } } }
  /* Bridges. A street that crosses water (whether or not one of its junctions stands in it) rises to a deck clear of the
     water, on a ramp either side, with piers standing in the bed. The rise is worked out along each street: the stretch
     over the water is at full height, and it falls away over RAMP cells beyond; junctions pass the height on to the
     streets that meet there, so a ramp can run on into the next street. */
  const lamps=[], br=[], BRC=0xbdb9b1, RAMP=0.95, wetI=new Map(), geo=e=>{ const a=Rn.ea[e], b=Rn.eb[e]; return [Rn.x[a],Rn.y[a],Rn.x[b],Rn.y[b],Math.hypot(Rn.x[b]-Rn.x[a],Rn.y[b]-Rn.y[a])]; };
  for(const e of es){ if(sl()){ yield; sl.r(); } const [ax,az,bx,bz,l]=geo(e); if(l<1e-4) continue; let s0=-1, s1=-1; const n=Math.max(2,Math.ceil(l/0.08)); for(let k=0;k<=n;k++){ const t=k/n; if(waterSD(ax+(bx-ax)*t,az+(bz-az)*t)<0.03){ if(s0<0) s0=t*l; s1=t*l; } } if(s0>=0) wetI.set(e,[s0,s1]); }
  /* Flyovers. Where an expressway meets lesser streets at a junction, it does not stop at lights: it is carried over on a
     deck, coming down again on a ramp either side, and the streets below cross under it at ground level. */
  yield; sl.r();
  const EL=yield* w3dElevG(), exUp=new Set(), decks=EL.decks.filter(d=>d.nodes.some(n=>Math.abs(Rn.x[n]-cx)<R+1&&Math.abs(Rn.y[n]-cy)<R+1)); for(const [e,q] of EL.on) if(decks.includes(q[0])) exUp.add(e);
  /* a street crossing the railway where the railway is on a bridge goes over it, well clear of the trains */
  yield; sl.r();
  const railX=new Map(); if(w3d.railP&&w3d.railP.lift){ const RP=w3d.railP, liftAt=(x,z)=>{ let bd=1e9, bl=0; for(let k=0;k<RP.pts.length;k++){ const q=RP.pts[k]; if(Math.abs(q[0]-x)>0.4||Math.abs(q[1]-z)>0.4) continue; const d=dist(q[0],q[1],x,z); if(d<bd){ bd=d; bl=RP.lift[k]; } } return bl; };
    // wherever the street comes near the railway on its bridge (across it, or alongside it), it is carried over, well clear of the trains
    for(const e of es){ if(sl()){ yield; sl.r(); } const [ax,az,bx,bz,l]=geo(e); if(l<1e-4) continue; for(let sd=0;sd<=l;sd+=0.05){ const x=lerp(ax,bx,sd/l), z=lerp(az,bz,sd/l); if(railDist(x,z)>0.12) continue; const lift=liftAt(x,z); if(lift>0.002||(Rn.ec[e]>=4&&railDist(x,z)<0.03&&railSinkAt(x,z)>-0.01)){ let a=railX.get(e);      /* a main road crossing the line where it does not dip: over it on a bridge, at the crossing only */ if(!a) railX.set(e,a=[]); a.push([sd,lift]); } } } }
  /* how the rise goes on from there into the streets that meet it (see w3dRise); a flyover never stands on such a slope */
  yield; sl.r();
  const esS=new Set(es), seeds=[]; for(const [e,w] of [...wetI]){ const l=geo(e)[4], a=Rn.ea[e], b=Rn.eb[e], [ax,az,bx,bz]=geo(e); if(adj(a).length<2||adj(b).length<2){ let real=false; for(let sd=w[0];sd<=w[1];sd+=0.05) if(waterSD(lerp(ax,bx,sd/l),lerp(az,bz,sd/l))<-0.02) real=true; if(!real){ wetI.delete(e); continue; } }      /* a street that only comes down to the water's edge and stops there is no bridge */ seeds.push([a,W3D_BR,w[0]],[b,W3D_BR,l-w[1]]); }
  for(const [e,rx] of railX){ const l=geo(e)[4]; for(const [sc,lift] of rx) seeds.push([Rn.ea[e],lift+0.075,Math.max(0,sc-0.12)],[Rn.eb[e],lift+0.075,Math.max(0,l-sc-0.12)]); }
  const rise=w3dRise(seeds,esS,RAMP), {flyN,flyI}=w3dFlySet(es,rise), riseAt=(n,d)=>{ const q=rise.get(n); return q?q[0]*(1-smooth(q[1]+d,0,RAMP)):0; };
  const own=(e,sd)=>{ let v=0, last=0; const l=geo(e)[4], a=Rn.ea[e], b=Rn.eb[e], da=adj(a).length===1, db=adj(b).length===1, up=da?l-sd:sd; { const rx=railX.get(e); if(rx) for(const [sc,lift] of rx){ v=Math.max(v,(lift+0.075)*(1-smooth(Math.abs(sd-sc),0.12,0.12+RAMP))); last=Math.max(last,(da?l-sc:sc)+0.1); } } const w=wetI.get(e); if(w){ const d=sd<w[0]?w[0]-sd:sd>w[1]?sd-w[1]:0; v=Math.max(v,W3D_BR*(1-smooth(d,0,RAMP))); last=Math.max(last,da?l-w[0]:w[1]); } v=Math.max(v,riseAt(a,sd),riseAt(b,l-sd));
    if((da||db)&&v>0) v*=1-smooth(up,Math.min(last,l*0.6),l);      /* a street that ends is on the ground where it ends */
    const f=flyI.get(e); if(f) for(const [d0,sg] of f){ const d=d0+(sg>0?sd:l-sd); v=Math.max(v,FLY_H*(1-smooth(d,0.14,FLY_RAMP))); } return v; };
  yield; sl.r();
  const DK=airDecks().filter(q=>Math.max(q[0],q[3])>cx-R-1&&Math.min(q[0],q[3])<cx+R+1&&Math.max(q[1],q[4])>cy-R-1&&Math.min(q[1],q[4])<cy+R+1), deckY=(x,z)=>{ let y=-1; for(const q of DK){ const dx=q[3]-q[0], dz=q[4]-q[1], t=clamp(((x-q[0])*dx+(z-q[1])*dz)/(dx*dx+dz*dz||1),0,1); if(Math.hypot(x-q[0]-dx*t,z-q[1]-dz*t)<0.03) y=Math.max(y,lerp(q[2],q[5],t)); } return y; };
  for(const [n,o] of nodes) o.y=0; for(const [n,o] of nodes){ const dy=deckY(Rn.x[n],Rn.y[n]); if(dy>0) o.y=dy; o.deck=dy>=0; }
  yield; sl.r();
  const deckE=new Set(); for(const e of es) if(nodes.get(Rn.ea[e]).deck&&nodes.get(Rn.eb[e]).deck) deckE.add(e);
  for(const [n,o] of nodes) o.dy=o.y; for(const n of rise.keys()){ const o=nodes.get(n); if(o&&!flyN.has(n)&&adj(n).length>1) o.y=Math.max(o.y,riseAt(n,0)); }
  // at a flyover junction the ground disc is the size of the streets below, not of the expressway passing over it
  for(const n of flyN){ const o=nodes.get(n); if(!o) continue; let p=0, q=0, c=0; for(const f of Rn.adj[n]) if(Rn.ec[f]<4){ p=Math.max(p,hwP(Rn.ec[f])); q=Math.max(q,hwA(Rn.ec[f])); c=Math.max(c,Rn.ec[f]); } o.p=p; o.a=q; o.c=c; }
  const stE=[], lifts=new Map(), pierL=[];      /* handed over at the end: the traffic reads them every frame, and this is built over several */
  w3d.flyN=flyN;
  for(const e of es){ if(sl()){ yield; sl.r(); } const c=Rn.ec[e], a=Rn.ea[e], b=Rn.eb[e], [ax,az,bx,bz,l]=geo(e); if(l<1e-4) continue; const dx=(bx-ax)/l, dz=(bz-az)/l, ex=exUp.has(e), ya=nodes.get(a).dy, yb=nodes.get(b).dy, lf=sd=>Math.max(own(e,sd),ya+(yb-ya)*sd/l), fn=t=>lf(t*l), up=ya>0||yb>0||rise.has(a)||rise.has(b)||wetI.has(e)||flyI.has(e)||deckE.has(e)||railX.has(e); if(up) lifts.set(e,lf);
    quad(0,ax,az,bx,bz,hwP(c),PAVE,0,0,0,up&&fn); quad(1,ax,az,bx,bz,hwA(c),ASPH[c],0,0,0,up&&fn);
    if(up){ const w=hwP(c), P2=[], n=Math.max(1,Math.ceil(l/0.2)); for(let k=0;k<=n;k++){ const sd=l*k/n, x=ax+dx*sd, z=az+dz*sd, y=lf(sd); P2.push([x,z,TRK+y+w3dHt(x,z)]); }
      br.push({g:w3dRibbon(P2,w+0.004,-0.0004,0.006),c:BRC}); for(const sd of [1,-1]) br.push({g:w3dRibbon(offsetPts(P2,sd*(w+0.0025)).map((q,i)=>[q[0],q[1],P2[i][2]]),0.0014,0.0075,0.008),c:0xcfcbc3});
      // piers in the water, abutments where the deck leaves the bank
      for(let sd=0.2;sd<l;sd+=0.42){ const x=ax+dx*sd, z=az+dz*sd, y=lf(sd), wsd=waterSD(x,z); if(y<0.012||(wsd>0.05&&y<W3D_BR*0.6)) continue; { let blocked=false; for(const o of [-w*0.7,0,w*0.7]){ const h=rnNearEdge(Rn,x-dz*o,z+dx*o,0.3); if(h&&h.e!==e&&h.d<ROAD_W[Rn.ec[h.e]]/2+0.01&&!wetI.has(h.e)){ blocked=true; break; } } if(blocked) continue; if(w3dPierClash(x,z,w)) continue; } pierL.push([x,z,0]); const bot=wsd<0?W3D_BED:0, q=w3dBox(0.014,y-bot,w*1.5,0,(y+bot)/2-0.004,0,0xaeaaa2); q.m=new T.Matrix4().makeTranslation(x,0,z).multiply(new T.Matrix4().makeRotationY(-Math.atan2(dz,dx))).multiply(q.m); br.push(q); } }
    /* Street lamps stand at the kerb with their arms reaching out over the roadway (the arm points from the lamp towards the
       middle of the street), staggered side to side on wider streets, close enough that the pools of light they throw
       overlap and leave no dark stretch. */
    if(!up&&Math.hypot(ax-cx,az-cy)<R*0.7){ const SP=c>=3?0.2:c>=2?0.22:c>=1?0.26:0.3, both=c>=2; for(let sd=SP*0.5;sd<l-0.06;sd+=SP){ const x=ax+dx*sd, z=az+dz*sd, o=hwP(c)-0.004, k=both?(Math.round(sd/SP)&1?1:-1):1, lx=x-dz*o*k, lz=z+dx*o*k, h=rnNearEdge(Rn,lx,lz,0.25);
        if(!h||h.e===e||h.d>ROAD_W[Rn.ec[h.e]]/2+0.006) lamps.push([lx,lz,Math.atan2(dz,dx)+(k>0?-Math.PI/2:Math.PI/2),Math.min(0.008+hwA(c)*0.55,0.03),Math.max(ROAD_W[c]*1.25,(both?2*SP:SP)*1.45),0,c>=2?1:0.8]); } }      /* the last figure: how wide its pool of light is, enough to reach across the road and meet the next one */
    const da=flyN.has(a)&&c>=4?2:adj(a).length, db=flyN.has(b)&&c>=4?2:adj(b).length, zeb=c>=2&&c<4,
      // how far back from a junction this street's markings stop: past the widest of the other streets there (and its pavement)
      cross=n=>{ // far enough back that this street's full width is clear of every other street at the junction, however sharp the angle between them
        const ux=(n===a?bx-ax:ax-bx)/l, uz=(n===a?bz-az:az-bz)/l; let w=0; for(const f of adj(n)){ if(f===e) continue; const o=Rn.ea[f]===n?Rn.eb[f]:Rn.ea[f], fl=Math.hypot(Rn.x[o]-Rn.x[n],Rn.y[o]-Rn.y[n])||1, vx=(Rn.x[o]-Rn.x[n])/fl, vz=(Rn.y[o]-Rn.y[n])/fl, cs=ux*vx+uz*vz, sn=Math.max(0.2,Math.sqrt(Math.max(0,1-cs*cs))); w=Math.max(w,cs>0.2?(hwP(Rn.ec[f])+hwP(c)*Math.abs(cs))/sn:hwP(Rn.ec[f])); } return w+0.004; }, ta=da>=3?cross(a)+(zeb?0.022:0.004):0, tb=db>=3?cross(b)+(zeb?0.022:0.004):0; if(l-ta-tb<0.03) continue;
    const seg=(s0,s1,hw,cc,lat)=>quad(2,ax+dx*s0,az+dz*s0,ax+dx*s1,az+dz*s1,hw,cc,lat,0,0,up&&(t=>lf(s0+(s1-s0)*t))), dash=(lat,cc)=>{ for(let q=ta;q<l-tb-0.02;q+=0.07) seg(q,Math.min(q+0.03,l-tb),0.0011,cc,lat); };
    const med=c===3&&W3D_Q.det>0&&!up&&!ex&&l-ta-tb>0.2&&!railX.has(e)&&(G.D[clamp(Math.round((az+bz)/2),0,H-1)*W+clamp(Math.round((ax+bx)/2),0,W-1)]||0)>0.12;      /* in town the main roads have a planted strip down the middle */
    if(!up) stE.push([e,c,ax,az,dx,dz,l,ta,tb,med]);
    if(med){ seg(ta+0.012,l-tb-0.012,STR_MED,0xbdb9b0); seg(ta+0.014,l-tb-0.014,STR_MED-0.0012,0x6f9a52); }
    if(c<=1) dash(0,0xdedede); else if(c===2){ dash(0,0xe6e6e6); seg(ta,l-tb,0.0008,0xe6e6e6,hwA(c)-0.003); seg(ta,l-tb,0.0008,0xe6e6e6,-hwA(c)+0.003); }      /* every street has its centre line; from a district road up, edge lines too */ else { const yo=med?STR_MED+0.0016:0.0018; seg(ta,l-tb,0.001,0xe3c04a,yo); seg(ta,l-tb,0.001,0xe3c04a,-yo); dash(hwA(c)*0.5,0xe6e6e6); dash(-hwA(c)*0.5,0xe6e6e6); if(c===4){ seg(ta,l-tb,0.001,0xe6e6e6,hwA(c)-0.004); seg(ta,l-tb,0.001,0xe6e6e6,-hwA(c)+0.004); } }
    if(c>=1) for(const [dg,n,s0,sg] of [[da,a,0,1],[db,b,l,-1]]){ if(dg<3) continue; const cr=cross(n); if(cr>Math.min(0.6,l*0.45)) continue; const at=s0+sg*cr;
        if(zeb) for(let o=-hwA(c)+0.005;o<hwA(c)-0.003;o+=0.008) seg(Math.min(at,at+sg*0.016),Math.max(at,at+sg*0.016),0.0018,0xe9e9e9,o);      // the crosswalk, just outside the street it crosses
        const sl=at+sg*(zeb?0.02:0.003); seg(Math.min(sl,sl+sg*0.002),Math.max(sl,sl+sg*0.002),hwA(c)/2,0xf2f2f2,-sg*DRIVE*hwA(c)/2); } }      // the stop line, across the half traffic arrives on (the left half where traffic keeps left)
    for(const [n,o] of nodes){ if(sl()){ yield; sl.r(); }
    o.c=Math.min(o.c,3); const x=Rn.x[n], z=Rn.y[n], head=Rn.adj[n].length===1&&adj(n).length===1&&o.c<=2&&waterSD(x,z)>0.3?1.75:1;      /* a cul-de-sac ends in a turning head */
    if(o.c<4) disc(0,x,z,o.p*head,PAVE,o.y); disc(1,x,z,o.a*head,ASPH[o.c],o.y); }
  yield; sl.r();
  /* The elevated expressway: its own deck above the ground road (which keeps its junctions), piers standing in a median
     strip down the middle of the road below, and where it ends a ramp in the middle lanes that climbs from the street. */
  const exRamps=[], exDeck=[], exPier=[], exCh=[], DW=EL_HW, RW=0.034, WHT=0xe6e6e6;
  // the deck is laid as one smooth ribbon along each run of elevated road (no joints to show), its corners rounded off
  const cumC_=pc=>{ const arr=[0]; for(let k=1;k<pc.length;k++) arr.push(arr[k-1]+Math.hypot(pc[k][0]-pc[k-1][0],pc[k][1]-pc[k-1][1])); const t=arr[arr.length-1]; return Object.assign(new Number(t),{arr}); }, atCh=(pc,u)=>{ const arr=cumC_(pc).arr; let k=1; while(k<pc.length-1&&arr[k]<u) k++; const f=clamp((u-arr[k-1])/((arr[k]-arr[k-1])||1),0,1); return [lerp(pc[k-1][0],pc[k][0],f),lerp(pc[k-1][1],pc[k][1],f),lerp(pc[k-1][2],pc[k][2],f)]; };
  const y3=(q,dy)=>[q[0],q[1],TRK+q[2]+w3dHt(q[0],q[1])+(dy||0)], offs=(pc,o)=>offsetPts(pc,o).map((q,i)=>[q[0],q[1],pc[i][2]]);
  for(const dk of decks){ if(sl()){ yield; sl.r(); } const line=w3dDeckLine(dk), full=line.map(q=>[q[0],q[1],elY(dk,q[2])]); { const cu=cumC_(full).arr; const W=full.map((q,k)=>[q[0],q[1],q[2],cu[k]]); W.ends=[dk.nodes[0],dk.nodes[dk.nodes.length-1]]; W.ramps=[]; exCh.push(W); }
    let k0=full.findIndex(q=>q[2]>0.0012), k1=full.length-1; while(k1>k0&&full[k1][2]<=0.0012) k1--; if(k0<0||k1-k0<4) continue; const pc=full.slice(k0,k1+1), P3=pc.map(q=>y3(q)), cut0=exCh[exCh.length-1][k0][3]; for(let k=1;k<pc.length;k++) exDeck.push([pc[k-1][0],pc[k-1][1],pc[k-1][2],pc[k][0],pc[k][1],pc[k][2]]);
    br.push({g:w3dRibbon(P3,EL_HW,-0.0004,0.008),c:BRC},{g:w3dRibbon(P3,EL_HW-0.006,0.0002,0.0006),c:ASPH[4]});
    // where it comes down: earth between walls, a face of concrete where the deck leaves it, striped posts at the noses, and the lines that part the lanes on the street leading up to it
    for(const e of [0,1]){ const Q=e?pc.slice().reverse():pc, F=[]; for(const q of Q){ F.push([q[0],q[1],q[2]-0.004+w3dHt(q[0],q[1]),w3dHt(q[0],q[1])]); if(q[2]>0.062) break; } if(F.length>2){ br.push({g:w3dRampFoot(F,EL_HW-0.0012),c:0xb3afa6}); }
      const Lk=e?full.slice(k1).concat(): full.slice(0,k0+1).reverse(); let acc=0; for(let k=1;k<Lk.length&&acc<0.42;k++){ const a=Lk[k-1], b=Lk[k]; acc+=Math.hypot(b[0]-a[0],b[1]-a[1]); for(const o of [1,-1]) quad(2,a[0],a[1],b[0],b[1],0.0013,WHT,o*(EL_HW-0.002),0,0); }
      { const q=Q[2]||Q[0], p=Q[0], hx=q[0]-p[0], hz=q[1]-p[1], hl=Math.hypot(hx,hz)||1, g=w3dHt(p[0],p[1]); for(const o of [1,-1]) for(let k=0;k<3;k++) br.push(w3dBox(0.0045,0.004,0.0045,p[0]-hz/hl*o*(EL_HW-0.002),g+0.002+k*0.004,p[1]+hx/hl*o*(EL_HW-0.002),k&1?0x1d1d1f:0xf2c200)); } }
    for(const o of [0,-0.03,0.03]){ const L=offs(P3,o); if(o===0) br.push({g:w3dRibbon(L.map(q=>[q[0],q[1],q[2]+0.0009]),0.0012,0,0.0002),c:0xe3c04a}); else for(let k=1;k<L.length;k+=4) br.push({g:w3dRibbon([L[k-1],L[k]].map(q=>[q[0],q[1],q[2]+0.0009]),0.0009,0,0.0002),c:WHT}); }
    if(sl()){ yield; sl.r(); } { let acc=0, k=0; for(let i=1;i<pc.length;i++){ acc+=Math.hypot(pc[i][0]-pc[i-1][0],pc[i][1]-pc[i-1][1]); if(acc<0.2) continue; acc=0; k++; const q=pc[i], hx=pc[i][0]-pc[i-1][0], hz=pc[i][1]-pc[i-1][1], hl=Math.hypot(hx,hz)||1, nx=-hz/hl, nz=hx/hl, sd=k&1?1:-1, o=DW-0.004;
        lamps.push([q[0]+nx*o*sd,q[1]+nz*o*sd,Math.atan2(hz,hx)+(sd>0?-Math.PI/2:Math.PI/2),0.026,0.42,q[2]+0.0003,1]); } }      /* lamps on the deck's parapets, their light on the deck */
    // piers in the median strip of the street below, every half cell, clear of the railway, the metro and cross streets
    if(sl()){ yield; sl.r(); } let acc=0.25; for(let k=1;k<pc.length;k++){ acc+=Math.hypot(pc[k][0]-pc[k-1][0],pc[k][1]-pc[k-1][1]); if(acc<0.5||pc[k][2]<0.07) continue; const x=pc[k][0], z=pc[k][1], h=pc[k][2]; if(w3dPierClash(x,z,0.01)) continue; const hh=rnNearEdge(Rn,x,z,0.2); if(hh&&Rn.ec[hh.e]<4&&hh.d<ROAD_W[Rn.ec[hh.e]]/2+0.02) continue; acc=0;
      const a=Math.atan2(pc[k][1]-pc[k-1][1],pc[k][0]-pc[k-1][0]), q=w3dBox(0.03,h,0.012,0,h/2-0.004,0,0xaeaaa2); q.m=new T.Matrix4().makeTranslation(x,w3dHt(x,z),z).multiply(new T.Matrix4().makeRotationY(-a)).multiply(q.m); br.push(q); exPier.push([x,z]); }
    /* Ways on and off, as they are built. A ramp leaves from the deck's own outer lane: the deck widens by a lane, the
       ramp runs beside the through lanes at deck height for a while (no barrier between), parts from them, comes down
       beside the street and lands in the street's outer lane in the same direction of travel. Each side has its own,
       pointing the way that side's traffic goes (which depends on which side of the road traffic keeps to). The deck's
       parapet opens where the ramp leaves, the gore between them is hatched, and on the street below the lane under
       the ramp is closed off until it lands. Ramps only where no cross street meets the road beneath. */
    if(sl()){ yield; sl.r(); } const tot=cumC_(pc), atC=u=>atCh(pc,u), RL=1.3, DIV=0.5, gW=ROAD_W[4]/2, ramps=[];
    let nr=0; for(let u0=1.2;u0+RL+DIV<tot-1.0;u0+=3.6){ if(sl()){ yield; sl.r(); } let ok=true; for(let u=u0-0.2;u<=u0+RL+DIV+0.2&&ok;u+=0.1){ const q=atC(u); if(q[2]<W3D_EXH-0.001||w3dClearHit(q[0],q[1],EL_HW+0.04,0.002,W3D_EXH+0.035)) ok=false; const h=rnNearEdge(Rn,q[0],q[1],0.35); if(h&&Rn.ec[h.e]<4&&h.d<ROAD_W[Rn.ec[h.e]]/2+gW) ok=false; } if(!ok) continue;
      const on=nr++%2===1; for(const sd of [1,-1]){ const way=sd*DRIVE, o=on?-way:way; ramps.push({sd,o,on,way,top:o>0?u0:u0+RL+DIV,u0}); } }      /* ways off and ways on by turns; o: which way along the deck the ramp runs down, way: which way its traffic goes */
    // the deck's parapets, open where a ramp leaves
    if(sl()){ yield; sl.r(); } for(const sd of [1,-1]){ const cut=ramps.filter(r=>r.sd===sd).map(r=>[Math.min(r.top,r.top+r.o*(DIV+0.25)),Math.max(r.top,r.top+r.o*(DIV+0.25))]); const pcS=offs(P3,sd*(DW-0.002)), cum=cumC_(pc).arr; let seg=[];
      const flush=()=>{ if(seg.length>1) br.push({g:w3dRibbon(seg,0.002,0.008,0.009),c:0xcfcbc3}); seg=[]; }; for(let k=0;k<pcS.length;k++){ const u=cum[k]; if(cut.some(c=>u>c[0]&&u<c[1])){ flush(); continue; } seg.push(pcS[k]); } flush(); }
    for(const r of ramps){ if(sl()){ yield; sl.r(); } const {sd,o,top}=r, Lt=DIV+RL, R3=[], N=22;
      for(let k=0;k<=N;k++){ const s0=Lt*k/N, u=top+o*s0, q=atC(u), q2=atC(u+0.05), hx=q2[0]-q[0], hz=q2[1]-q[1], hl=Math.hypot(hx,hz)||1, nx=-hz/hl, nz=hx/hl;
        const side=s0<DIV?lerp(DW-RW/2-0.003,DW+RW/2+0.004,smooth(s0,0.1,DIV)):lerp(DW+RW/2+0.004,gW-RW/2,smooth(s0,DIV,DIV+RL*0.6)), y=s0<DIV?q[2]:W3D_EXH*(1-smooth(s0,DIV,Lt));
        R3.push([q[0]+nx*side*sd,q[1]+nz*side*sd,TRK+y+w3dHt(q[0],q[1]),s0]); }
      exRamps.push([R3[N][0],R3[N][1],R3[0][0],R3[0][1]]); { let c=0; const W=R3.map((q,k)=>{ if(k) c+=Math.hypot(q[0]-R3[k-1][0],q[1]-R3[k-1][1]); return [q[0],q[1],q[2]-TRK-w3dHt(q[0],q[1]),c]; }); exCh[exCh.length-1].ramps.push({W,on:r.on,way:r.way,top:top+cut0,L:c}); }
      br.push({g:w3dRibbon(R3,RW/2+0.003,-0.0004,0.007),c:BRC},{g:w3dRibbon(R3,RW/2-0.002,0.0002,0.0006),c:0x4a4d53});
      // its parapets: the outer one all the way, the inner one only once it has left the deck
      br.push({g:w3dRibbon(offs(R3,sd*(RW/2+0.002)),0.0015,0.007,0.008),c:0xcfcbc3}); { const inn=offs(R3,-sd*(RW/2+0.002)).filter((q,k)=>R3[k][3]>DIV*0.95); if(inn.length>1) br.push({g:w3dRibbon(inn,0.0015,0.007,0.008),c:0xcfcbc3}); }
      for(let k=2;k<R3.length-1;k++) if(R3[k][2]-TRK>0.03&&R3[k][3]>DIV) br.push(w3dBox(0.012,R3[k][2]-TRK,0.012,R3[k][0],(R3[k][2]-TRK)/2,R3[k][1],0xaeaaa2));
      // the gore on the deck: chevrons between the through lanes and the ramp as they part
      for(let k=0;k<5;k++){ const s0=DIV*(0.35+k*0.13), u=top+o*s0, q=atC(u), q2=atC(u+0.05), hx=q2[0]-q[0], hz=q2[1]-q[1], hl=Math.hypot(hx,hz)||1, nx=-hz/hl, nz=hx/hl, off=sd*(DW-0.002+ (k+1)*0.002), y=TRK+q[2]+w3dHt(q[0],q[1])+0.0012;
        br.push({g:w3dRibbon([[q[0]+nx*off-hx/hl*0.008*o,q[1]+nz*off-hz/hl*0.008*o,y],[q[0]+nx*(off+sd*0.012)+hx/hl*0.004*o,q[1]+nz*(off+sd*0.012)+hz/hl*0.004*o,y]],0.0009,0,0.0002),c:WHT}); }
      // on the street: the outer lane closed under the ramp (hatched, edged), then the ramp's lane joining it
      for(let k=1;k<R3.length;k++){ const p0=R3[k-1], p1=R3[k]; if(Math.min(p0[2],p1[2])-TRK<0.004||p0[3]<DIV) continue; quad(2,p0[0],p0[1],p1[0],p1[1],RW/2,0x5a5d63,0,0.0008,0.0008); for(const e of [1,-1]) quad(2,p0[0],p0[1],p1[0],p1[1],0.0012,WHT,e*RW/2,0.0009,0.0009);
        if(k%2===0){ const mx=(p0[0]+p1[0])/2, mz=(p0[1]+p1[1])/2, dx=p1[0]-p0[0], dz=p1[1]-p0[1], dl=Math.hypot(dx,dz)||1; quad(2,mx-dx/dl*0.012-dz/dl*RW*0.45,mz-dz/dl*0.012+dx/dl*RW*0.45,mx+dx/dl*0.012+dz/dl*RW*0.45,mz+dz/dl*0.012-dx/dl*RW*0.45,0.0014,WHT,0,0.0009,0.0009); } } } }

  // the median strip on the ground under the deck
  for(const e of exUp){ if(sl()){ yield; sl.r(); } const a=Rn.ea[e], b=Rn.eb[e], n=20; let from=-1; for(let k=0;k<=n+1;k++){ const on=k<=n&&w3dDeckOver(EL,e,k/n)>0.066; if(on&&from<0) from=k; if(!on&&from>=0){ if(k-1>from) quad(2,lerp(Rn.x[a],Rn.x[b],from/n),lerp(Rn.y[a],Rn.y[b],from/n),lerp(Rn.x[a],Rn.x[b],(k-1)/n),lerp(Rn.y[a],Rn.y[b],(k-1)/n),0.016,0xbdb9b1,0,0.0007,0.0007); from=-1; } } }
  yield; sl.r();
  fcLamps(cx,cy,R,lamps);
  const cat=A=>{ const r=new Float32Array(A[0].length+A[1].length+A[2].length); r.set(A[0],0); r.set(A[1],A[0].length); r.set(A[2],A[0].length+A[1].length); return r; }, pos=cat(Ls), cl=cat(Cs), nor=new Float32Array(pos.length); for(let i=1;i<nor.length;i+=3) nor[i]=1;
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.BufferAttribute(pos,3)); g.setAttribute('normal',new T.BufferAttribute(nor,3)); g.setAttribute('color',new T.BufferAttribute(cl,3));
  g.userData.layers=[Ls[0].length/9,(Ls[0].length+Ls[1].length)/9];
  const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:0.93,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,...w3dCut()})); m.renderOrder=-3; m.receiveShadow=true;
  const out=[m]; if(br.length){ const bm=new T.Mesh(yield* w3dMergeG(br),new T.MeshStandardMaterial({vertexColors:true,roughness:0.9})); bm.renderOrder=-3.5; bm.castShadow=true; bm.receiveShadow=true; out.unshift(bm); }
  if(lamps.length){ const pg=w3dMerge([{g:new T.CylinderGeometry(0.0005,0.0009,0.032,6),m:new T.Matrix4().makeTranslation(0,0.016,0),c:0x4f555d},w3dBox(0.0026,0.002,0.0026,0,0.001,0,0x6a7078)]), ag=w3dMerge([w3dBox(1,0.0009,0.0009,0.5,0.0318,0,0x4f555d)]), hg=w3dMerge([w3dBox(0.0075,0.0014,0.0034,-0.0025,0.0322,0,0x3a3f46)]), lgg=new T.BoxGeometry(0.0065,0.0005,0.0028); lgg.translate(-0.0025,0.0313,0);
    // the pool of light on the road: a soft warm disc under each head, added to whatever is beneath it, at night only
    if(!w3d.poolTex){ const cv=document.createElement('canvas'); cv.width=cv.height=64; const g=cv.getContext('2d'), gr=g.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.35,'rgba(255,255,255,.7)'); gr.addColorStop(0.7,'rgba(255,255,255,.28)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,64,64); w3d.poolTex=new T.CanvasTexture(cv); }
    const pmL=w3d.poolM||(w3d.poolM=new T.MeshBasicMaterial({map:w3d.poolTex,color:0xffdcb0,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,fog:false})); pmL.userData.keep=true;
    const plg=new T.PlaneGeometry(1,1); plg.rotateX(-Math.PI/2); const pool=new T.InstancedMesh(plg,pmL,lamps.length); pool.renderOrder=-1; pool.userData.pool=true;      /* light adds up: two sets of these must never show at once */
    const pm=new T.InstancedMesh(pg,new T.MeshStandardMaterial({vertexColors:true,roughness:0.6}),lamps.length), lm=w3d.lampM||(w3d.lampM=new T.MeshStandardMaterial({color:0xfff2d0,emissive:0xffd59a,emissiveIntensity:0})), hm=new T.InstancedMesh(hg,new T.MeshStandardMaterial({vertexColors:true,roughness:0.5}),lamps.length), hl2=new T.InstancedMesh(lgg,lm,lamps.length), am=new T.InstancedMesh(ag,pm.material,lamps.length), M=new T.Matrix4(), Q=new T.Quaternion(), V=new T.Vector3(), up=new T.Vector3(0,1,0), one=new T.Vector3(1,1,1);
    lm.userData.keep=true; const Sc=new T.Vector3(), M2=new T.Matrix4();
    lamps.forEach((q,i)=>{ const arm=q[3]||0.012, ux=Math.cos(q[2]), uz=Math.sin(q[2]), gy=w3dHt(q[0],q[1])+(q[5]||0), sz=q[6]||1, Sz=new T.Vector3(sz,sz,sz); Q.setFromAxisAngle(up,-q[2]);
      M.compose(V.set(q[0],gy,q[1]),Q,Sz); pm.setMatrixAt(i,M); M2.makeScale(arm/sz,1,1); M.multiply(M2); am.setMatrixAt(i,M);          // the pole, and its arm reaching out over the street
      M.compose(V.set(q[0]+ux*arm,gy,q[1]+uz*arm),Q,Sz); hm.setMatrixAt(i,M); hl2.setMatrixAt(i,M);                                                   // the lamp head at its end
      const r=q[4]||0.3; M.compose(V.set(q[0]+ux*arm,gy+0.0016+(q[5]?0.0006:0),q[1]+uz*arm),new T.Quaternion(),Sc.set(r,1,r)); pool.setMatrixAt(i,M); });
    for(const o of [pm,am,hm,hl2,pool]){ o.instanceMatrix.needsUpdate=true; o.computeBoundingSphere&&o.computeBoundingSphere(); } pm.castShadow=true; am.userData=hm.userData={cell:5,far:8}; hl2.userData={cell:5,far:14}; out.push(pm,am,hm,hl2,pool); }      /* (arms and heads are thinner than a dot of the picture from there on, see w3dPrep) */
  Object.assign(w3d,{rdC:[cx,cy],stE,exCh,exUp,exEl:EL,exUpR:Rn,rLift:lifts,pierPts2:pierL,exRamps,exDeck,exPier});
  return out; }
const w3dCarGeo=()=>w3dMerge([w3dBox(0.028,0.0052,0.012,0,0.0046,0,0xffffff),w3dBox(0.0155,0.004,0.0108,-0.0018,0.0092,0,0x2a2c2e),w3dBox(0.014,0.0009,0.01,-0.0018,0.0116,0,0xffffff),w3dBox(0.0012,0.0016,0.0102,0.0138,0.0052,0,0xfff3c4),w3dBox(0.0012,0.0016,0.0102,-0.0138,0.0052,0,0xb3261e),...[-0.0088,0.0088].flatMap(x=>[-0.0054,0.0054].map(z=>w3dBox(0.005,0.0038,0.0018,x,0.0019,z,0x15171a)))]);
// What stands in the parks, squares, playgrounds, pitches, car parks and churchyards near the viewer. Everything is
// placed from the plot's own number, so a place looks the same every time it is passed.
function* w3dFeatures(cx,cy,R,addTree,spires,hidden){
  const T=w3d.T, parts=[], flat=[], cars=[], out=[];
  const GC={park:0x6fa055,play:0xd9bd84,plaza:0xcfc8b8,pitch:0x5b9846,lot:0x55585e,school:0xc9b38d,church:0x6fa055,mall:0x55585e,library:0xcfc8b8,gov:0xd6d0c2,hospital:0xcfd2d4,gym:0xb9b3a4,stadium:0xb9b6ae,pool:0xd6d0c2,tennis:0x4f8a4a,market:0xcfc8b8,fire:0xb9b6ae,cemetery:0x6a9a52};
  const one=f=>{ const fx=f.x+f.w/2, fz=f.y+f.d/2; if(dist(fx,fz,cx,cy)>R) return;
    const hw=f.w/2, hd=f.d/2, tr=Math.max(hw,hd,0.15), sx=(w3dHt(fx+tr,fz)-w3dHt(fx-tr,fz))/(2*tr), sz=(w3dHt(fx,fz+tr)-w3dHt(fx,fz-tr))/(2*tr), gm=(w3dHt(fx+tr,fz)+w3dHt(fx-tr,fz)+w3dHt(fx,fz+tr)+w3dHt(fx,fz-tr)+2*w3dHt(fx,fz))/6;
    const Fm=new T.Matrix4().makeTranslation(fx,gm,fz).multiply(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-sx,1,-sz).normalize()))).multiply(new T.Matrix4().makeRotationY(-f.a));
    // the height of the roof of the plot's main building, above this frame's ground (null when that building is not drawn here):
    // what stands on a roof (a dome, a helipad, a vault) sits on the building as it is, not where the plot alone would put it
    const roofTop=mul=>{ let best=null; bldInRect(f.x-0.25,f.y-0.25,f.x+f.w+0.25,f.y+f.d+0.25,b=>{ if(b.sp===f.k&&!(hidden&&hidden(b))&&(!best||b.h>best.h)) best=b; }); return best?w3dUnder(best)+best.h*BZ3*(mul||1)-gm:null; };
    const B=(w,h,d,x,y,z,c,list)=>{ const q=w3dBox(w,h,d,x,y,z,c); q.m=Fm.clone().multiply(q.m); (list||parts).push(q); }, Gd=(w,d,x,z,c,y)=>B(w,0.0004,d,x,(y||0.0012),z,c,flat);
    const Cy=(r,h,x,y,z,c,seg,sx,sz)=>{ parts.push({g:new T.CylinderGeometry(r,r,h,seg||14),m:Fm.clone().multiply(new T.Matrix4().makeTranslation(x,y+h/2,z)).multiply(new T.Matrix4().makeScale(sx||1,1,sz||1)),c}); };
    let h=f.r; const rnd=()=>{ h=hashInt(h); return (h&0xffff)/65536; };
    Gd(f.w,f.d,0,0,GC[f.k]);
    const lamp=(x,z)=>{ B(0.0012,0.028,0.0012,x,0.014,z,0x5a6068); B(0.005,0.0015,0.0025,x,0.0285,z,0xf2efe2); }, bench=(x,z,r)=>B(r?0.004:0.014,0.003,r?0.014:0.004,x,0.0025,z,0x7a5a3c);
    if(f.k==='park'||f.k==='church'){ for(const [u,v,sz,hq] of featTrees(f)){ const c=featPt(f,u,v); addTree(c[0],c[1],sz,hq); }
      if(f.k==='park'){ // a clipped hedge round it with gaps at the gates, lawns mown in two greens, flower beds where the paths cross, a bandstand in the bigger ones
        for(const sd of [-1,1]){ for(const e of [-1,1]){ B(f.w*0.42,0.0045,0.006,e*f.w*0.27,0.00225,sd*(hd-0.004),0x3f6b35); B(0.006,0.0045,f.d*0.42,sd*(hw-0.004),0.00225,e*f.d*0.27,0x3f6b35); } }
        for(const [u,v] of [[-0.5,-0.5],[0.5,0.5]]) Gd(f.w*0.36,f.d*0.36,u*hw,v*hd,0x7aab5c,0.0014);
        for(const [u,v,cc] of [[-0.16,-0.16,0xd9547a],[0.16,-0.16,0xe6b93c],[-0.16,0.16,0xe6b93c],[0.16,0.16,0xd9547a]]) Cy(0.012,0.002,u*hw,0.0012,v*hd,cc,10);
        if(f.w>0.6){ const gx=-hw*0.5, gz=hd*0.5; Cy(0.022,0.003,gx,0.0012,gz,0xd9d3c4,8); for(let k=0;k<6;k++) B(0.0014,0.02,0.0014,gx+Math.cos(k*1.047)*0.019,0.013,gz+Math.sin(k*1.047)*0.019,0xf2efe6); parts.push({g:new T.ConeGeometry(0.027,0.012,8),m:Fm.clone().multiply(new T.Matrix4().makeTranslation(gx,0.029,gz)),c:0x8c4a3a}); } }
      if(f.k==='park'){ Gd(f.w,0.014,0,0,0xd8cfb6,0.0016); Gd(0.014,f.d,0,0,0xd8cfb6,0.0016); bench(hw*0.5,0.012); bench(-hw*0.5,-0.012); bench(0.012,hd*0.5,1); lamp(0.012,0.012); lamp(-hw*0.7,0.012); lamp(hw*0.7,-0.012);
        if(f.w>0.7){ Cy(f.w*0.14,0.0008,hw*0.45,0.0012,hd*0.45,0x4f88b5,18,1,f.d*0.12/(f.w*0.14)); } else if(rnd()<0.5){ Cy(0.016,0.004,hw*0.4,0.0012,-hd*0.4,0xbdb8ad,12); B(0.02,0.012,0.02,hw*0.4,0.01,-hd*0.4,0x8a5a3c); } }
      else { B(0.004,0.006,f.d*0.9,-hw+0.004,0.003,0,0xb9b3a6); B(0.004,0.006,f.d*0.9,hw-0.004,0.003,0,0xb9b3a6); } }
    else if(f.k==='pool'){ // an open-air pool: the basin with its lanes, a paddling pool, sunbeds on the grass, a diving board
      B(f.w*0.74,0.003,f.d*0.5,0,0.0015,hd*0.25,0xe9ecef); B(f.w*0.7,0.0032,f.d*0.44,0,0.0017,hd*0.25,0x4fb3d9); for(let k=-2;k<=2;k++) B(f.w*0.7,0.0002,0.0015,0,0.0034,hd*0.25+k*f.d*0.073,0xf2f2f2); Cy(0.02,0.003,-hw*0.7,0.0012,-hd*0.25,0x7fcbe6,14);
      B(0.004,0.012,0.004,hw*0.62,0.006,hd*0.25,0xcfd4da); B(0.02,0.0012,0.005,hw*0.58,0.0125,hd*0.25,0xf2f2f2); for(let k=0;k<5;k++) B(0.006,0.0015,0.014,-hw*0.3+k*0.022,0.0022,-hd*0.3,[0xf2c200,0xe84a7a,0x2f6fae][k%3]); Gd(f.w*0.5,f.d*0.2,-hw*0.1,-hd*0.3,0x7aab5c,0.0014); }
    else if(f.k==='tennis'){ // two courts behind a wire fence
      for(const u of [-0.48,0.48]){ Gd(f.w*0.4,f.d*0.8,u*hw,0,0xb5553f,0.0014); Gd(f.w*0.3,f.d*0.62,u*hw,0,0x3f7a4a,0.0016); for(const e of [-1,1]){ Gd(0.0012,f.d*0.62,u*hw+e*f.w*0.15,0,0xf2f2f2,0.0018); Gd(f.w*0.3,0.0012,u*hw,e*f.d*0.31,0xf2f2f2,0.0018); } Gd(f.w*0.3,0.0012,u*hw,0,0xf2f2f2,0.0018); B(f.w*0.31,0.004,0.0006,u*hw,0.004,0,0xe9ecef); }
      for(const e of [-1,1]){ B(f.w,0.012,0.0006,0,0.006,e*(hd-0.002),0x8a9099); B(0.0006,0.012,f.d,e*(hw-0.002),0.006,0,0x8a9099); } }
    else if(f.k==='market'){ // a market square: rows of stalls under striped awnings, crates and a clock
      const AW=[0xd9534f,0xf2f2f2,0x3f7fbf,0xe0a030,0x4f9e62,0xf2f2f2]; let q=0; for(const v of [-0.55,0,0.55]) for(let u=-0.78;u<=0.79;u+=0.26){ const x=u*hw, z=v*hd; B(0.03,0.008,0.016,x,0.004,z,0x9a7b54); B(0.036,0.0015,0.022,x,0.0135,z,AW[(q++)%6]); for(const e of [-1,1]) B(0.001,0.013,0.001,x+e*0.015,0.0065,z+0.009,0x6d7480); }
      B(0.004,0.03,0.004,hw*0.9,0.015,hd*0.85,0x5a6068); Cy(0.006,0.002,hw*0.9,0.03,hd*0.85,0xf7f4ea,10); lamp(-hw*0.9,-hd*0.85); lamp(-hw*0.9,hd*0.85); }
    else if(f.k==='fire'){ // a fire station: the appliance bays with red doors on the forecourt side, engines out front, a drill tower
      for(let k=-1;k<=1;k++){ B(f.w*0.16,0.016,0.001,-f.w*0.08+k*f.w*0.2,0.008,-hd*0.4+f.d*0.212,0xc8322a); B(f.w*0.16,0.002,0.0012,-f.w*0.08+k*f.w*0.2,0.012,-hd*0.4+f.d*0.213,0xf2f2f2); }
      for(const k of [-1,0]){ B(0.036,0.012,0.014,-f.w*0.08+k*f.w*0.2,0.007,hd*0.3,0xc8322a); B(0.012,0.006,0.0142,-f.w*0.08+k*f.w*0.2+0.011,0.011,hd*0.3,0x26303a); B(0.02,0.002,0.004,-f.w*0.08+k*f.w*0.2-0.004,0.0142,hd*0.3,0xcfd4da); }
      B(0.03,0.09,0.03,hw*0.72,0.045,-hd*0.5,0xb9b3a6); for(let y=0.02;y<0.09;y+=0.022) B(0.031,0.003,0.031,hw*0.72,y,-hd*0.5,0x8a8a86); B(0.034,0.003,0.034,hw*0.72,0.0915,-hd*0.5,0xc8322a); Gd(f.w*0.9,f.d*0.3,0,hd*0.6,0x6a6d73,0.0014); }
    else if(f.k==='cemetery'){ // rows of headstones between gravel walks, yews, a wall round it
      Gd(f.w,0.01,0,0,0xd8cfb6,0.0016); Gd(0.01,f.d,0,0,0xd8cfb6,0.0016); for(let u=-0.86;u<=0.86;u+=0.11) for(const v of [-0.72,-0.5,-0.28,0.28,0.5,0.72]){ if(Math.abs(u)<0.08||(u<-0.4&&v<-0.2)) continue; const hq=hashInt(f.r+Math.round(u*50)*31+Math.round(v*50)); if((hq&7)===0) continue; B(0.004,0.004+(hq>>4&3)*0.001,0.0012,u*hw,0.003,v*hd,(hq>>8)&1?0xb9b6ae:0x8f8d86); }
      for(const [u,v] of [[-0.9,0.9],[0.9,0.9],[0.9,-0.9],[0.5,0],[-0.5,0.1]]){ const c=featPt(f,u,v); addTree(c[0],c[1],0.9,(hashInt(f.r+u*9+v*5)&~7)|1); } for(const e of [-1,1]){ B(f.w,0.005,0.002,0,0.0025,e*(hd-0.002),0xb9b3a6); B(0.002,0.005,f.d,e*(hw-0.002),0.0025,0,0xb9b3a6); } }
    else if(f.k==='plaza'){ const r=Math.min(f.w,f.d)*0.2; for(let k=-2;k<=2;k++){ Gd(f.w,0.002,0,k*f.d/5.2,0xbdb6a5,0.0015); Gd(0.002,f.d,k*f.w/5.2,0,0xbdb6a5,0.0015); }
      if(rnd()<0.6){ Cy(r,0.005,0,0.0012,0,0xbdb8ad,18); Cy(r*0.86,0.0054,0,0.0012,0,0x5a9ac8,18); Cy(r*0.14,0.02,0,0.0012,0,0xcfcac0,10); Cy(r*0.34,0.002,0,0.02,0,0xcfcac0,10); }
      else { B(r*0.9,0.01,r*0.9,0,0.006,0,0xbdb8ad); B(r*0.28,0.05,r*0.28,0,0.036,0,0x8f9aa3); Cy(r*0.2,0.006,0,0.061,0,0x7d8791,8); }
      for(const [u,v] of [[-0.7,-0.7],[0.7,-0.7],[0.7,0.7],[-0.7,0.7]]){ const c=featPt(f,u,v); addTree(c[0],c[1],0.8,hashInt(f.r+u*7+v*13)); lamp(u*hw*0.5,v*hd*0.9); } bench(hw*0.55,0); bench(-hw*0.55,0); bench(0,hd*0.6,1); bench(0,-hd*0.6,1);
      for(let k=0;k<3;k++) B(0.012,0.0012,0.012,(rnd()-0.5)*f.w*0.6,0.011,hd*0.82,[0xd9534f,0x3f7fbf,0xe0a030][k]); }       /* market umbrellas along one side */
    else if(f.k==='play'){ const x1=-hw*0.45, z1=-hd*0.2; for(const sx of [-0.012,0.012]){ B(0.0012,0.016,0.0012,x1+sx,0.008,z1-0.006,0xd9534f); B(0.0012,0.016,0.0012,x1+sx,0.008,z1+0.006,0xd9534f); } B(0.026,0.0012,0.0012,x1,0.016,z1,0xd9534f); B(0.004,0.0008,0.003,x1-0.005,0.006,z1,0x2f3440); B(0.004,0.0008,0.003,x1+0.006,0.006,z1,0x2f3440);
      const x2=hw*0.4, z2=hd*0.3; B(0.012,0.014,0.012,x2,0.007,z2,0x3f7fbf); B(0.014,0.003,0.014,x2,0.0155,z2,0xe0a030); { const q=w3dBox(0.03,0.0012,0.007,0,0,0,0xe0c040); q.m=Fm.clone().multiply(new T.Matrix4().makeTranslation(x2-0.019,0.0075,z2)).multiply(new T.Matrix4().makeRotationZ(0.42)).multiply(q.m); parts.push(q); }
      parts.push({g:new T.IcosahedronGeometry(0.011,0),m:Fm.clone().multiply(new T.Matrix4().makeTranslation(-hw*0.1,0.004,hd*0.5)),c:0x4f9e62}); B(0.024,0.0015,0.003,hw*0.1,0.004,-hd*0.55,0x7a5aa6); B(0.002,0.004,0.004,hw*0.1,0.002,-hd*0.55,0x5a6068);
      Gd(f.w*0.3,f.d*0.3,hw*0.45,-hd*0.5,0xe6d3a3,0.0016); bench(-hw*0.75,hd*0.7); const c=featPt(f,0.6,-0.6); addTree(c[0],c[1],0.9,f.r); B(f.w,0.004,0.0008,0,0.002,-hd,0x8fa37a); B(f.w,0.004,0.0008,0,0.002,hd,0x8fa37a); }
    else if(f.k==='pitch'){ const big=f.w>0.5, wl=0xf2f2f2, m=0.9; if(!big) Gd(f.w*0.92,f.d*0.9,0,0,(f.r&1)?0x3f6fa8:0xb5553c,0.0016); else for(let k=0;k<6;k+=2) Gd(f.w*m/6,f.d*m,(-2.5+k)*f.w*m/6,0,0x66a550,0.0015);
      const ln=(w,d,x,z)=>Gd(w,d,x,z,wl,0.002); ln(f.w*m,0.0025,0,-hd*m); ln(f.w*m,0.0025,0,hd*m); ln(0.0025,f.d*m,-hw*m,0); ln(0.0025,f.d*m,hw*m,0); ln(0.0025,f.d*m,0,0);
      for(const sx of [-1,1]){ const x=sx*hw*m; if(big){ B(0.0012,0.012,0.0012,x,0.006,-0.024,wl); B(0.0012,0.012,0.0012,x,0.006,0.024,wl); B(0.0012,0.0012,0.05,x,0.012,0,wl); ln(f.w*0.14,0.0025,x-sx*f.w*0.07,-hd*0.45); ln(f.w*0.14,0.0025,x-sx*f.w*0.07,hd*0.45); ln(0.0025,f.d*0.45,x-sx*f.w*0.14,0); } else { B(0.0012,0.02,0.0012,x,0.01,0,0x5a6068); B(0.001,0.007,0.01,x-sx*0.003,0.019,0,wl); } }
      if(big){ B(f.w*0.5,0.008,0.012,0,0.004,-hd-0.01,0x9aa3ad); B(f.w*0.5,0.008,0.008,0,0.01,-hd-0.016,0x8a939d); for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){ B(0.0016,0.05,0.0016,u*hw,0.025,v*hd,0x6a7078); B(0.01,0.003,0.006,u*hw,0.051,v*hd,0xf4f1e4); } } }
    else if(f.k==='lot'||f.k==='mall'){ const v0=f.k==='mall'?0.38:-0.82, rows=[[v0,1]], n=Math.max(3,Math.round(f.w/0.035)); if(Math.abs((0.86-0.15)-(v0+0.15))*hd>=0.036) rows.push([0.86,-1]);      /* a second row only where it does not reach into the first (a car is 0.028 long) */
      for(const [v,sd] of rows) for(let k=0;k<=n;k++){ const u=-0.92+1.84*k/n; Gd(0.0016,f.d*0.15,u*hw,(v+sd*0.15)*hd,0xe6e6e6,0.0016); if(k<n&&rnd()<0.62) cars.push([...featPt(f,u+0.92/n,v+sd*0.15),f.a+(sd>0?1:-1)*Math.PI/2,(h>>>8)&7]); }
      lamp(0,(v0+0.86)/2*hd); if(f.k==='lot') B(0.014,0.012,0.01,-hw+0.012,0.006,-hd+0.01,0xe0a030); }
    else if(f.k==='library'){ const H1=roofTop(1.3*0.7), zf=-f.d*0.1+f.d*0.29; B(f.w*0.5,0.004,0.03,0,0.002,zf+0.016,0xd9d3c4); B(f.w*0.42,0.008,0.02,0,0.004,zf+0.011,0xdcd6c8);       /* steps, a row of columns under the gable, lamps and trees */
      if(H1!=null){ for(let k=0;k<6;k++) Cy(0.0032,H1-0.008,(-0.5+k/5)*f.w*0.5,0.008,zf+0.008,0xefeadf,8); B(f.w*0.56,0.004,0.014,0,H1,zf+0.007,0xe6dfd0); } lamp(-hw*0.8,hd*0.7); lamp(hw*0.8,hd*0.7); for(const u of [-0.8,0.8]){ const c=featPt(f,u,0.75); addTree(c[0],c[1],0.9,f.r+u*10); } bench(-hw*0.4,hd*0.75); bench(hw*0.4,hd*0.75); }
    else if(f.k==='gym'){ const H1=roofTop(), bw=f.w*0.86, bd=f.d*0.78, z0=-f.d*0.04; if(H1!=null) for(let k=0;k<4;k++){ const sc=1-k*0.2; B(bw*1.01,0.004,bd*sc,0,H1+0.002+k*0.004,z0,k%2?0x3f6fa8:0x4a7bb5); }      /* a vaulted roof in bands, an entrance canopy, a court outside */
      B(bw*0.3,0.003,0.03,0,0.022,z0+bd/2+0.015,0xeeeeea); for(const ex of [-1,1]) B(0.002,0.022,0.002,ex*bw*0.13,0.011,z0+bd/2+0.028,0xa9b0b9); Gd(f.w*0.3,f.d*0.12,hw*0.55,hd*0.86,0xb5553c,0.0016); lamp(-hw*0.85,hd*0.85); }
    else if(f.k==='stadium'){ const wl=0xf2f2f2, pw=f.w*0.5, pd=f.d*0.5; for(let k=0;k<6;k+=2) Gd(pw/6,pd,(-2.5+k)*pw/6,0,0x66a550,0.0015); Gd(pw,pd,0,0,0x5b9846,0.0013);
      const ln=(w,d,x,z)=>Gd(w,d,x,z,wl,0.002); ln(pw,0.003,0,-pd/2); ln(pw,0.003,0,pd/2); ln(0.003,pd,-pw/2,0); ln(0.003,pd,pw/2,0); ln(0.003,pd,0,0);
      // stands: rising tiers on all four sides, roofs over the long sides, floodlight masts at the corners
      for(let k=0;k<5;k++){ const hgt=0.008+k*0.009, off=0.03+k*0.026; for(const sd of [-1,1]){ B(pw+0.1+k*0.05,hgt,0.026,0,hgt/2,sd*(pd/2+off),k%2?0xb9bec4:0x8f98a3); B(0.026,hgt,pd+0.02+k*0.05,sd*(pw/2+off),hgt/2,0,k%2?0xb9bec4:0x8f98a3); } }
      for(const sd of [-1,1]){ B(pw+0.3,0.004,0.12,0,0.075,sd*(pd/2+0.12),0xeef0f2); for(const ex of [-1,-0.33,0.33,1]) B(0.003,0.075,0.003,ex*(pw/2+0.1),0.0375,sd*(pd/2+0.17),0x9aa3ad); }
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){ B(0.004,0.13,0.004,u*hw*0.94,0.065,v*hd*0.94,0x6a7078); B(0.03,0.012,0.004,u*hw*0.94,0.134,v*hd*0.94,0xf4f1e4); } }
    else if(f.k==='gov'){ const H1=roofTop(), zb=-f.d*0.16, zf=zb+f.d*0.21; if(H1!=null){ Cy(f.w*0.09,0.03,0,H1,zb,0xe6e0d2,16); parts.push({g:new T.SphereGeometry(f.w*0.085,16,10,0,Math.PI*2,0,Math.PI/2),m:Fm.clone().multiply(new T.Matrix4().makeTranslation(0,H1+0.03,zb)),c:0x7fa59a}); B(0.002,0.03,0.002,0,H1+0.03+f.w*0.085+0.015,zb,0xc9ced4); }   /* a dome, a portico, steps, flags and a forecourt */
      B(f.w*0.3,0.006,0.03,0,0.003,zf+0.015,0xd9d3c4); if(H1!=null){ for(let k=0;k<6;k++) Cy(0.0035,H1*0.6,(-0.5+k/5)*f.w*0.26,0.006,zf+0.01,0xf0ebe0,8); B(f.w*0.3,0.006,0.02,0,H1*0.6+0.009,zf+0.01,0xe6e0d2); }
      for(const ex of [-1,0,1]){ B(0.001,0.05,0.001,ex*f.w*0.22,0.025,hd*0.55,0xc9ced4); B(0.014,0.008,0.0006,ex*f.w*0.22+0.007,0.045,hd*0.55,[0xd9534f,0x3f7fbf,0xe0a030][ex+1]); } for(const u of [-0.8,-0.4,0.4,0.8]){ const c=featPt(f,u,0.8); addTree(c[0],c[1],0.85,f.r+u*10); } lamp(-hw*0.6,hd*0.4); lamp(hw*0.6,hd*0.4);
      for(let k=-2;k<=2;k++) Gd(f.w,0.002,0,hd*0.2+k*f.d/9,0xc2bbab,0.0015); }
    else if(f.k==='hospital'){ const H1=roofTop(), zb=-f.d*0.22; if(H1!=null){ B(0.02,0.02,0.0008,0,H1*0.85,zb+f.d*0.141,0xd9342f); B(0.006,0.02,0.001,0,H1*0.85,zb+f.d*0.1412,0xffffff); B(0.02,0.006,0.001,0,H1*0.85,zb+f.d*0.1412,0xffffff);      /* a red sign with its cross, a helipad on the roof, an ambulance bay, a car park */
      Cy(0.035,0.0015,-f.w*0.25,H1,zb,0x4a5560,18); B(0.03,0.0006,0.005,-f.w*0.25,H1+0.0018,zb,0xffffff); for(const ex of [-1,1]) B(0.005,0.0006,0.03,-f.w*0.25+ex*0.0125,H1+0.0018,zb,0xffffff); }
      B(0.1,0.003,0.04,0,0.022,zb+f.d*0.14+0.02,0xeeeeea); for(const ex of [-0.045,0.045]) B(0.002,0.022,0.002,ex,0.011,zb+f.d*0.14+0.036,0xa9b0b9); B(0.028,0.011,0.012,0.02,0.0065,zb+f.d*0.14+0.022,0xf4f4f4); B(0.028,0.002,0.0124,0.02,0.0085,zb+f.d*0.14+0.022,0xd9342f);
      Gd(f.w*0.5,f.d*0.3,0,hd*0.62,0x55585e,0.0016); for(let k=0;k<=8;k++){ const u=-0.22+0.44*k/8; Gd(0.0016,f.d*0.1,u*f.w,hd*0.5,0xe6e6e6,0.002); if(k<8&&rnd()<0.6) cars.push([...featPt(f,(u+0.0275)*2,0.5),f.a+Math.PI/2,(h>>>8)&7]); } lamp(-hw*0.8,hd*0.8); lamp(hw*0.8,hd*0.8); }
    else if(f.k==='school'){ Gd(f.w*0.5,f.d*0.42,hw*0.4,hd*0.42,0x3f6fa8,0.0016); for(const sx of [-1,1]){ B(0.0012,0.02,0.0012,hw*0.4+sx*f.w*0.23,0.01,hd*0.42,0x5a6068); } B(0.001,0.045,0.001,-hw*0.1,0.0225,hd*0.2,0xc9ced4); B(0.012,0.007,0.0006,-hw*0.1+0.006,0.041,hd*0.2,0xd9534f);
      B(f.w,0.006,0.001,0,0.003,hd,0x7d8791); B(0.001,0.006,f.d,hw,0.003,0,0x7d8791); const c=featPt(f,0.8,-0.1); addTree(c[0],c[1],1,f.r); const c2=featPt(f,-0.2,0.8); addTree(c2[0],c2[1],0.9,f.r+3); } };
  { const FL=[]; bldFeatInRect(cx-R,cy-R,cx+R,cy+R,f=>{ FL.push(f); }); const sl=w3dSlicer(); for(const f of FL){ one(f); if(sl()){ yield; sl.r(); } } }
  // church towers and spires
  for(const b of spires){ const Fm=new T.Matrix4().makeTranslation(b.x+b.w/2,w3dUnder(b),b.y+b.d/2).multiply(new T.Matrix4().makeRotationY(-(b.a||0))), hN=b.h*BZ3*1.25, tw=Math.min(b.w,0.045), q=w3dBox(tw,hN*1.7,tw,0,hN*0.85,b.d/2-tw/2,0xe4ded2); q.m=Fm.clone().multiply(q.m); parts.push(q);
    parts.push({g:new T.ConeGeometry(tw*0.78,hN*0.9,4),m:Fm.clone().multiply(new T.Matrix4().makeTranslation(0,hN*1.7+hN*0.45,b.d/2-tw/2)).multiply(new T.Matrix4().makeRotationY(Math.PI/4)),c:0x5a6068}); }
  if(flat.length){ const m=new T.Mesh(yield* w3dMergeG(flat),w3dSee(new T.MeshStandardMaterial({vertexColors:true,roughness:0.95,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,...w3dCut()}))); m.receiveShadow=true; m.renderOrder=-2; m.geometry.userData.coarse=true; out.push(m); }
  yield;
  if(parts.length){ const m=new T.Mesh(yield* w3dMergeG(parts),w3dDetail(new T.MeshStandardMaterial({vertexColors:true,roughness:0.7,metalness:0.05}))); m.castShadow=true; m.receiveShadow=true; out.push(m); }
  yield;
  if(cars.length){ const cols=[0xf2f2f2,0x1f2329,0xb7bcc3,0xa1262c,0x2c4d7a,0x6c7076,0xe0e0dc,0x3b3f45], m=new T.InstancedMesh(w3dCarGeo(),w3dCarMat(),cars.length), M=new T.Matrix4(), Q=new T.Quaternion(), V=new T.Vector3(), up=new T.Vector3(0,1,0), one=new T.Vector3(1,1,1), col=new T.Color();
    (w3d.parked||(w3d.parked=[])).push(...cars.map(c=>[c[0],c[1],c[2]]));
    cars.forEach((c,i)=>{ Q.setFromAxisAngle(up,-c[2]); M.compose(V.set(c[0],0.0012+w3dHt(c[0],c[1]),c[1]),Q,one); m.setMatrixAt(i,M); col.set(cols[c[3]]); m.setColorAt(i,col); }); m.castShadow=true; m.receiveShadow=true; out.push(m); }
  return out; }
/* Boats: sailing boats and ferries on the open water, barges and launches on the rivers. Where a boat is depends only
   on its place and the time of day, so they are the same boats, in the same places, however the viewer got there. */
function* w3dBoats(cx,cy,add){ const sl=w3dSlicer(); const T=w3d.T, R=W3D_Q.boats, K=[[],[],[]], PP=[...(w3d.pierPts||[]),...(w3d.pierPts2||[])].filter(q=>Math.abs(q[0]-cx)<R+4&&Math.abs(q[1]-cy)<R+4), pierAt=(x,y)=>{ for(const q of PP) if(Math.abs(q[0]-x)<0.09&&Math.abs(q[1]-y)<0.09) return true; return false; };      /* no boat's course passes within a boat's length of a pier */
  for(let y=Math.floor(cy-R);y<=cy+R;y++){ if(sl()){ yield; sl.r(); } for(let x=Math.floor(cx-R);x<=cx+R;x++){ if(x<2||y<2||x>=W-2||y>=H-2) continue; const wv=G.water[y*W+x]; if(!wv) continue; const riv=wv===2, h=hashInt(x*7349+y*9151+G.seed*31); if((h&255)>(riv?56:26)) continue;
    const px=x+((h>>8)&255)/255-0.5, py=y+((h>>16)&255)/255-0.5, side=riv?0.14:0.6; if(waterSD(px,py)>-0.1) continue; let dx, dy;
    if(riv){ const gx=bilinear(G.rivSD,px+0.25,py)-bilinear(G.rivSD,px-0.25,py), gy=bilinear(G.rivSD,px,py+0.25)-bilinear(G.rivSD,px,py-0.25), l=Math.hypot(gx,gy); if(l<1e-4) continue; dx=-gy/l; dy=gx/l; } else { const an=((h>>20)&255)/255*6.283; dx=Math.cos(an); dy=Math.sin(an); }
    // how far it can go each way and stay in deep water
    const open=t=>{ const qx=px+dx*t, qy=py+dy*t; return !pierAt(qx,qy)&&waterSD(qx,qy)<-0.1&&waterSD(qx-dy*side,qy+dx*side)<-0.02&&waterSD(qx+dy*side,qy-dx*side)<-0.02; }; if(!open(0)) continue;
    let t0=0, t1=0; while(t1<3&&open(t1+0.25)) t1+=0.25; while(t0>-3&&open(t0-0.25)) t0-=0.25; t1-=0.2; t0+=0.2; if(t1-t0<0.5) continue;
    const kind=riv?((h>>28)&1?2:1):((h>>28)&3)===0?1:0; K[kind].push({x:px+dx*(t0+t1)/2,y:py+dy*(t0+t1)/2,dx,dy,amp:(t1-t0)/2,ph:(h>>4)&1023,w:(kind===0?0.05:kind===1?0.09:0.045)/((t1-t0)/2)}); } }
  yield;
  const mats=new T.MeshStandardMaterial({vertexColors:true,roughness:0.55,metalness:0.05}), cone=(r,h2,sx,sz,x,y,z,c)=>({g:new T.ConeGeometry(r,h2,4),m:new T.Matrix4().makeTranslation(x,y,z).multiply(new T.Matrix4().makeScale(sx,1,sz)),c});
  const geos=[ // a sailing boat; a ferry; a barge
    ()=>w3dMerge([w3dBox(0.034,0.004,0.011,0,0.002,0,0xf4f4f0),w3dBox(0.012,0.003,0.008,-0.004,0.0055,0,0xd9d4c8),w3dBox(0.0008,0.04,0.0008,0.003,0.024,0,0x8a8a86),cone(0.014,0.036,1,0.05,-0.0045,0.026,0,0xffffff),cone(0.008,0.026,1,0.05,0.0095,0.02,0,0xf0ede4)]),
    ()=>w3dMerge([w3dBox(0.1,0.008,0.026,0,0.004,0,0xf2f3f5),w3dBox(0.1,0.002,0.0265,0,0.0035,0,0x2f5fb5),w3dBox(0.07,0.009,0.021,-0.004,0.0125,0,0xe6e9ec),w3dBox(0.071,0.004,0.0212,-0.004,0.013,0,0x2b3a4a),w3dBox(0.03,0.006,0.016,0.006,0.02,0,0xf2f3f5),w3dBox(0.006,0.01,0.006,-0.02,0.022,0,0xc8423a)]),
    ()=>w3dMerge([w3dBox(0.12,0.006,0.022,0,0.003,0,0x3b4048),w3dBox(0.12,0.0015,0.0225,0,0.0052,0,0x8c3a2e),w3dBox(0.026,0.008,0.016,-0.03,0.01,0,0xb5562f),w3dBox(0.026,0.008,0.016,0.0,0.01,0,0x2f6f8f),w3dBox(0.026,0.008,0.016,0.03,0.01,0,0x9a9d68),w3dBox(0.014,0.012,0.016,-0.05,0.012,0,0xe9e6dc)])];
  const out=[]; K.forEach((L,k)=>{ if(!L.length) return; const m=new T.InstancedMesh(geos[k](),mats,L.length); m.frustumCulled=false; m.receiveShadow=true; add(m); out.push({m,L}); });
  if(out.length){ (w3d.boats||(w3d.boats=[])).push(...out); w3dBoatsTick(); } }
function w3dBoatsTick(){ const B=w3d.boats; if(!B||!B.length) return; const T=w3d.T, t=performance.now()/1000, M=new T.Matrix4(), Q=new T.Quaternion(), Q2=new T.Quaternion(), V=new T.Vector3(), up=new T.Vector3(0,1,0), fw=new T.Vector3(1,0,0), one=new T.Vector3(1.3,1.3,1.3);
  for(let i=B.length-1;i>=0;i--){ const b=B[i]; if(!b.m.parent){ B.splice(i,1); continue; } if(!b.m.parent.parent&&b.done) continue; b.done=true;
    b.L.forEach((o,j)=>{ const ang=t*o.w+o.ph, sn=Math.sin(ang), cs=Math.cos(ang), s=cs>=0?1:-1, x=o.x+o.dx*o.amp*sn, y=o.y+o.dy*o.amp*sn;
      Q.setFromAxisAngle(up,-Math.atan2(o.dy*s,o.dx*s)); Q2.setFromAxisAngle(fw,Math.sin(t*1.3+o.ph)*0.035); Q.multiply(Q2); M.compose(V.set(x,W3D_WAT-0.0012+Math.sin(t*1.7+o.ph)*0.0005,y),Q,one); b.m.setMatrixAt(j,M); });
    b.m.instanceMatrix.needsUpdate=true; } }
/* The country beyond the town: orchards in rows, greenhouses, solar farms, hay bales on the pasture, a barn and a silo to
   every few fields; wind turbines on the high ground; a lighthouse here and there on the coast. Placed by position alone. */
function* w3dCountry(cx,cy,addTree){ const sl=w3dSlicer(), T=w3d.T, parts=[], R=15,
    // nothing of a farm (a greenhouse, a row of panels, a barn, a silo) stands in a roadway or on the railway: it is left out there
    clear=(x,z,hw,hd)=>{ const nu=Math.max(1,Math.ceil(hw/0.05)), nv=Math.max(1,Math.ceil(hd/0.05)); for(let i=-nu;i<=nu;i++) for(const j of (nv>1?[-nv,0,nv]:[-1,0,1])){ const a=hw*i/nu, b=hd*j/Math.max(1,nv); if(w3dOnRoad(x+a,z+b,0.006)||railDist(x+a,z+b)<0.05) return false; } for(let j=-nv;j<=nv;j++) for(const i of [-nu,nu]){ if(w3dOnRoad(x+hw*i/nu,z+hd*j/nv,0.006)) return false; } return true; },
    put=(g,x,y,z,c,rot,sc)=>{ if(!clear(x,z,0.012,0.012)) return; let m=new T.Matrix4().makeTranslation(x,y,z); if(rot) m=m.multiply(rot); if(sc) m=m.multiply(sc); parts.push({g,m,c}); }, box=(w,h,d,x,y,z,c,rot)=>{ const r=Math.max(w,d)/2; if(!clear(x,z,rot?r:w/2,rot?r:d/2)) return; let m=new T.Matrix4().makeTranslation(x,y,z); if(rot) m=m.multiply(rot); parts.push({g:new T.BoxGeometry(w,h,d),m,c}); }, RY=a=>new T.Matrix4().makeRotationY(a);
  for(let y=Math.floor(cy-R);y<=cy+R;y++){ if(sl()){ yield; sl.r(); } for(let x=Math.floor(cx-R);x<=cx+R;x++){ if(x<2||y<2||x>=W-2||y>=H-2||dist(x,y,cx,cy)>R) continue; const i=y*W+x, gy=w3dHt(x,y);
    const h=w3dFieldAt(x,y); if(h>=0){ const fk=w3dFieldKind(h), vert=(h>>6)&1, hc=hashInt(i*7717+3);
      if(fk===1){ for(let a=0;a<4;a++) for(let b=0;b<4;b++) addTree(x-0.375+a*0.25,y-0.375+b*0.25,0.55,(hashInt(i+a*7+b*13)&~7)); }
      else if(fk===5){ for(let k=0;k<4;k++){ const o=-0.36+k*0.24, gx=vert?x+o:x, gz=vert?y:y+o; box(vert?0.16:0.86,0.018,vert?0.86:0.16,gx,gy+0.009,gz,0xdcebee); box(vert?0.02:0.86,0.006,vert?0.86:0.02,gx,gy+0.021,gz,0xf2f8f9); } }
      else if(fk===6){ for(let k=0;k<7;k++){ const o=-0.42+k*0.14; box(vert?0.07:0.9,0.002,vert?0.9:0.07,vert?x+o:x,gy+0.016,vert?y:y+o,0x25365a,vert?new T.Matrix4().makeRotationZ(0.4):new T.Matrix4().makeRotationX(-0.4)); box(vert?0.004:0.9,0.014,vert?0.9:0.004,vert?x+o:x,gy+0.007,vert?y:y+o,0x8a9099); } }
      else if(fk===7&&(hc&3)===0){ for(let k=0;k<4;k++){ const q=hashInt(hc+k*31); put(new T.CylinderGeometry(0.011,0.011,0.016,10),x-0.4+(q&255)/320,gy+0.011,y-0.4+((q>>8)&255)/320,0xd9c27a,new T.Matrix4().makeRotationZ(Math.PI/2).multiply(RY((q>>16&7)*0.4))); } }
      // a farmstead where a block of fields begins: a barn, a house, a silo
      if(((h>>>17)&15)===0&&(x%3)===0&&(y&1)===0&&fk!==5&&fk!==6){ const a=(h>>>21&3)*0.785, fx=x+0.2, fz=y+0.2; box(0.11,0.045,0.07,fx,gy+0.0225,fz,0xa8382e,RY(a)); put(new T.CylinderGeometry(0.0001,0.05,0.03,4),fx,gy+0.06,fz,0x5a4a44,RY(a+0.785),new T.Matrix4().makeScale(1.55,1,1)); put(new T.CylinderGeometry(0.018,0.018,0.075,10),fx+0.09,gy+0.0375,fz+0.03,0xcfd4da); put(new T.SphereGeometry(0.018,10,5,0,6.2832,0,1.5708),fx+0.09,gy+0.075,fz+0.03,0xb7bcc2); box(0.05,0.03,0.045,fx-0.1,gy+0.015,fz+0.05,0xe9e3d7,RY(a)); box(0.056,0.012,0.05,fx-0.1,gy+0.036,fz+0.05,0x7d4436,RY(a)); } }
    // wind turbines along the high ground
    if(!G.water[i]&&G.D[i]<0.02&&G.e[i]>0.4&&G.e[i]<0.66&&gy>0.25&&hashInt(i*5381+17)%53===0){ const a=(hashInt(i*31)&63)/10, th=0.3; put(new T.CylinderGeometry(0.005,0.009,th,8),x,gy+th/2,y,0xf2f3f5); box(0.03,0.012,0.012,x,gy+th+0.004,y,0xe6e9ec,RY(0.6)); for(let k=0;k<3;k++) box(0.006,0.13,0.002,x+Math.cos(0.6)*0.016,gy+th+0.004,y-Math.sin(0.6)*0.016,0xf7f8f9,RY(0.6).multiply(new T.Matrix4().makeRotationX(a+k*2.094)).multiply(new T.Matrix4().makeTranslation(0,0.065,0))); }
    // a lighthouse on a headland
    if(!G.water[i]&&G.D[i]<0.5&&(G.water[i+1]===1||G.water[i-1]===1||G.water[i+W]===1||G.water[i-W]===1)&&hashInt(i*9176+G.seed)%83===0&&waterSD(x,y)>0.12&&!(G.air&&G.air[i])&&!w3dOnRoad(x,y,0.08)){ put(new T.CylinderGeometry(0.014,0.022,0.14,12),x,gy+0.07,y,0xf7f4ea); for(const yy of [0.035,0.09]) put(new T.CylinderGeometry(0.0185,0.0205,0.022,12),x,gy+yy,y,0xc8322a); put(new T.CylinderGeometry(0.02,0.02,0.004,12),x,gy+0.142,y,0x3a3d43); put(new T.CylinderGeometry(0.011,0.011,0.018,10),x,gy+0.153,y,0xfff3c4); put(new T.ConeGeometry(0.016,0.016,10),x,gy+0.17,y,0xc8322a); box(0.05,0.022,0.035,x+0.04,gy+0.011,y,0xf1ece2); box(0.054,0.006,0.039,x+0.04,gy+0.025,y,0x8c4a3a); } }
  }
  if(!parts.length) return null; const m=new T.Mesh(yield* w3dMergeG(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:0.7,metalness:0.05})); m.castShadow=true; m.receiveShadow=true; return m; }
// near the viewer the ground is redrawn sharp: 56 px per cell (about 2.7 m a pixel) so kerbs, lane markings and paths read from the train
function* w3dLocalGround(cx,cy,add,gone){
  const T=w3d.T, B=G.bounds, S=32, K=52, x0=Math.max(B[0]-0.5,Math.round(cx)-S/2-0.5), y0=Math.max(B[1]-0.5,Math.round(cy)-S/2-0.5), sw=Math.min(S,B[2]-0.5-x0), sh=Math.min(S,B[3]-0.5-y0); if(sw<=0||sh<=0) return;
  const dark=w3dDark(), GK=6, gc=w3d.groundCanvas; if(!gc) return;
  // texture: grain in grass and paving
  if(!w3d.noise){ const n=document.createElement('canvas'); n.width=n.height=128; const ng=n.getContext('2d'), id=ng.createImageData(128,128); for(let i=0;i<id.data.length;i+=4){ const v=128+((hashInt(i)&255)-128)*0.5; id.data[i]=id.data[i+1]=id.data[i+2]=v; id.data[i+3]=255; } ng.putImageData(id,0,0); w3d.noise=n; }
  if(G.rn) yield* w3dElevG();
  const Rg=G.rn, dryC=new Map(), esL=Rg?w3dEdgesIn(x0-1,y0-1,x0+sw+1,y0+sh+1):[], flyE=new Set(Rg?[...w3dFlySet(esL).flyI.keys()]:[]), dryEdge=e=>{ let v=dryC.get(e); if(v==null){ const a=Rg.ea[e], b=Rg.eb[e], l=Math.hypot(Rg.x[b]-Rg.x[a],Rg.y[b]-Rg.y[a]), n=Math.max(2,Math.ceil(l/0.1)); v=!flyE.has(e); if(v){ for(const q of airDecks()){ const mx=(Rg.x[a]+Rg.x[b])/2, my=(Rg.y[a]+Rg.y[b])/2, dx=q[3]-q[0], dz=q[4]-q[1], t=clamp(((mx-q[0])*dx+(my-q[1])*dz)/(dx*dx+dz*dz||1),0,1); if(Math.hypot(mx-q[0]-dx*t,my-q[1]-dz*t)<0.03&&lerp(q[2],q[5],t)>0.004){ v=false; break; } } } for(let k=0;k<=n&&v;k++) if(waterSD(lerp(Rg.x[a],Rg.x[b],k/n),lerp(Rg.y[a],Rg.y[b],k/n))<0.32) v=false; dryC.set(e,v); } return v; };
  const E=w3dEdgesIn(x0,y0,x0+sw,y0+sh), wc=dark?'#1c3550':'#3f7aa8', wd=ROAD_W.map(w=>w-0.03), pave=dark?'#5d5f66':'#d6d3cb', asph=dark?'#2a2c31':'#55585f'; yield;
  yield* w3dTiles(x0,y0,sw,sh,0.0004,5,K,(g,tx0,ty0,tw,th,k)=>{ const cv=g.canvas;
      g.drawImage(gc,(tx0-(B[0]-0.5))*GK,(ty0-(B[1]-0.5))*GK,tw*GK,th*GK,0,0,cv.width,cv.height);
      g.globalAlpha=0.07; g.globalCompositeOperation='overlay'; g.fillStyle=g.createPattern(w3d.noise,'repeat'); g.fillRect(0,0,cv.width,cv.height); g.globalAlpha=1; g.globalCompositeOperation='source-over';
      g.setTransform(k,0,0,k,-tx0*k,-ty0*k); w3dRock(g,tx0,ty0,tw,th,true); g.lineCap='butt'; w3dFields(g,tx0,ty0,tx0+tw,ty0+th,true); g.lineCap='round'; g.lineJoin='round';
      // gardens: each detached house on its own lawn, mown a shade greener than the verge, hedged round
      { const lawn=dark?'rgba(56,86,48,.5)':'rgba(122,170,82,.42)', hedge=dark?'rgba(24,44,26,.8)':'rgba(52,92,44,.75)', L=(q,u,v)=>[lerp(lerp(q[0],q[2],u),lerp(q[6],q[4],u),v),lerp(lerp(q[1],q[3],u),lerp(q[7],q[5],u),v)];
        g.fillStyle=lawn; g.strokeStyle=hedge; g.lineWidth=0.011;
        bldInRect(tx0-0.3,ty0-0.3,tx0+tw+0.3,ty0+th+0.3,b=>{ if(b.sp||b.h*150>=14||(G.D[Math.round(b.y)*W+Math.round(b.x)]||0)>=0.5||gone(b)) return; const q=bldCorners(b), nx=Math.max(1,Math.round(b.w/0.1)), ny=Math.max(1,Math.round(b.d/0.09)), e=0.025;
          g.beginPath(); for(let a=0;a<nx;a++) for(let c=0;c<ny;c++){ const u0=(a+e)/nx, u1=(a+1-e)/nx, v0=(c+e)/ny, v1=(c+1-e)/ny, P=[L(q,u0,v0),L(q,u1,v0),L(q,u1,v1),L(q,u0,v1)]; g.moveTo(P[0][0],P[0][1]); for(let k=1;k<4;k++) g.lineTo(P[k][0],P[k][1]); g.closePath(); } g.fill(); g.stroke(); }); }
      // in town the ground round the blocks is laid out too: lawns, forecourts, a car park here and there (see yardOf in 22-streets3d)
      bldInRect(tx0-0.4,ty0-0.4,tx0+tw+0.4,ty0+th+0.4,b=>{ const y=yardOf(b); if(!y||gone(b)) return; const e=0.05, q=bldCorners({x:b.x-e,y:b.y-e,w:b.w+2*e,d:b.d+2*e,a:b.a}), P=()=>{ g.beginPath(); g.moveTo(q[0],q[1]); for(let k=2;k<8;k+=2) g.lineTo(q[k],q[k+1]); g.closePath(); };
        P(); g.fillStyle=YARD_C[y]; g.fill(); if(y<3){ g.strokeStyle='#d3cec1'; g.lineWidth=0.012; g.stroke(); } });
      { const segs=w3dRivIx().segs.filter(q=>Math.max(q[0],q[2])>tx0-3&&Math.min(q[0],q[2])<tx0+tw+3&&Math.max(q[1],q[3])>ty0-3&&Math.min(q[1],q[3])<ty0+th+3), pass=(extra,col)=>{ g.strokeStyle=col; for(const q of segs){ const w=q[4]+q[5]+extra; if(w<=0.02) continue; g.lineWidth=w; g.beginPath(); g.moveTo(q[0],q[1]); g.lineTo(q[2],q[3]); g.stroke(); } };
        // a green bank with a riverside path along it (walkers and cyclists), grass down to the water, then the water itself
        pass(0.62,dark?'#36543a':'#7fae62'); pass(0.40,dark?'#5d5a4c':'#d9d2bd'); pass(0.33,dark?'#3a5c3e':'#86b468'); pass(-0.2,dark?'#17304a':'#356d94'); }
      // under the trees of a wood the ground is dark: leaf litter and shade, not lawn
      for(let y=Math.floor(ty0)-1;y<ty0+th+1;y++) for(let x=Math.floor(tx0)-1;x<tx0+tw+1;x++){ if(x<0||y<0||x>=W||y>=H) continue; const i=y*W+x; if(G.water[i]||G.pk[i]<=0.27) continue; for(let q=0;q<5;q++){ const hq=hashInt(i*211+q*977), px=x-0.5+(hq&255)/255, py=y-0.5+((hq>>8)&255)/255, gr=g.createRadialGradient(px,py,0,px,py,0.5); gr.addColorStop(0,dark?'rgba(20,40,22,.5)':'rgba(52,86,44,.5)'); gr.addColorStop(1,'rgba(52,86,44,0)'); g.fillStyle=gr; g.fillRect(px-0.5,py-0.5,1,1); } }
      // footpaths wandering through the parks
      g.strokeStyle=dark?'#4d4a40':'#d8cfb6'; g.lineWidth=0.018; g.beginPath();
      for(let y=Math.floor(ty0);y<ty0+th+1;y++) for(let x=Math.floor(tx0);x<tx0+tw+1;x++){ if(x<0||y<0||x>=W||y>=H) continue; const i=y*W+x; if(G.water[i]||G.pk[i]<0.27) continue; const h=hashInt(i*17+3); if((h>>20)&3) continue;      /* a path here and there */
        g.moveTo(x-0.5,y-0.5+((h&255)/255)); g.bezierCurveTo(x-0.1,y-0.3,x+0.1,y+0.3,x+0.5,y-0.5+(((h>>8)&255)/255)); } g.stroke();
      if(P2.rail){ g.strokeStyle=dark?'#4a443e':'#9a8f84'; g.lineWidth=0.09; g.stroke(P2.rail); g.strokeStyle=dark?'#2a2a2a':'#4a4440'; g.lineWidth=0.006; for(const o of [-0.012,0.012]){ g.save(); g.translate(0,o); g.stroke(P2.rail); g.restore(); } }
      w3dStreets(g,w3dEdgesIn(tx0,ty0,tx0+tw,ty0+th,E).filter(dryEdge),wd,[[0.034,pave],[0.006,dark?'#3a3c42':'#777a80'],[0,asph],[-0.0035,k=>k===4?'#e8c547':'rgba(255,255,255,.85)',k=>k===4?[]:[0.025,0.03],0]]); },
    null,tx=>w3dGrain(new T.MeshStandardMaterial({map:tx,roughness:0.95,...w3dCutNear()})),m=>{ m.renderOrder=-6; add(m); });
  // the water surface, wherever there is water within this piece of ground
  { const pos=[], uv=[], idx=[], X0=Math.floor(x0), Y0=Math.floor(y0), nx=Math.ceil(sw)+1, ny=Math.ceil(sh)+1, id=new Int32Array((nx+1)*(ny+1)).fill(-1), wt=new Uint8Array((nx+1)*(ny+1));
    for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) wt[j*(nx+1)+i]=waterSD(X0+i,Y0+j)<0.75?1:0;
    const vert=(i,j)=>{ const k=j*(nx+1)+i; if(id[k]<0){ id[k]=pos.length/3; pos.push(clamp(X0+i,x0,x0+sw),W3D_WAT,clamp(Y0+j,y0,y0+sh)); uv.push((X0+i)*5.5,(Y0+j)*5.5); } return id[k]; };
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ if(!(wt[j*(nx+1)+i]||wt[j*(nx+1)+i+1]||wt[(j+1)*(nx+1)+i]||wt[(j+1)*(nx+1)+i+1])) continue; const a=vert(i,j), b=vert(i+1,j), c=vert(i+1,j+1), d=vert(i,j+1); idx.push(a,d,c,a,c,b); }
    if(idx.length){ const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals();
      const m=new T.Mesh(g,w3dWaterMat()); m.renderOrder=-5.5; m.receiveShadow=true; add(m); } } }
/* The water: one material for sea, lakes and rivers. Two layers of ripples (the same normal map at two scales, drifting
   across each other) break up the reflection of the sky, the sun glints on them, and the water is clearer and greener
   seen from above, more of a mirror towards the horizon. */
function w3dWaterMat(){ if(w3d.watM) return w3d.watM; const T=w3d.T, N=128, c=document.createElement('canvas'); c.width=c.height=N; const g=c.getContext('2d'), im=g.createImageData(N,N), hf=new Float32Array(N*N);
  // a tiling height field of a few wave trains, turned into a normal map
  // a tiling height field: a few octaves of smooth noise (no regular wave trains, which show as a lattice from far off)
  for(const [P,am] of [[6,0.5],[11,0.3],[19,0.2],[37,0.12]]){ const lat=new Float32Array(P*P); for(let i=0;i<P*P;i++) lat[i]=(hashInt(i*7919+P*104729)&65535)/65535;
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const fx=x/N*P, fy=y/N*P, ix=Math.floor(fx), iy=Math.floor(fy); let tx=fx-ix, ty=fy-iy; tx=tx*tx*(3-2*tx); ty=ty*ty*(3-2*ty); const a0=lat[iy*P+ix], a1=lat[iy*P+(ix+1)%P], b0=lat[((iy+1)%P)*P+ix], b1=lat[((iy+1)%P)*P+(ix+1)%P]; hf[y*N+x]+=am*(lerp(lerp(a0,a1,tx),lerp(b0,b1,tx),ty)*2-1)*2.2; } }
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const dx=hf[y*N+(x+1)%N]-hf[y*N+(x+N-1)%N], dy=hf[((y+1)%N)*N+x]-hf[((y+N-1)%N)*N+x], l=Math.hypot(dx*6,dy*6,1), o=(y*N+x)*4; im.data[o]=128-dx*6/l*127; im.data[o+1]=128-dy*6/l*127; im.data[o+2]=1/l*255; im.data[o+3]=255; }
  g.putImageData(im,0,0); const nt=new T.CanvasTexture(c); nt.wrapS=nt.wrapT=T.RepeatWrapping; nt.colorSpace=T.NoColorSpace; nt.anisotropy=4;
  const m=new T.MeshStandardMaterial({color:0x2f6f96,roughness:0.16,metalness:0.0,normalMap:nt,normalScale:new T.Vector2(0.55,0.55),transparent:true,opacity:0.82,envMapIntensity:1.5,depthWrite:false}); m.userData.keep=true; m.userData.uT={value:0};
  m.onBeforeCompile=sh=>{ sh.uniforms.uT=m.userData.uT;
    sh.fragmentShader='uniform float uT;\n'+sh.fragmentShader.replace('#include <normal_fragment_maps>',`
      { vec2 wu=vNormalMapUv; vec3 n1=texture2D(normalMap,wu+vec2(uT*0.021,uT*0.013)).xyz*2.0-1.0, n2=texture2D(normalMap,mat2(0.76,0.65,-0.65,0.76)*wu*2.3+vec2(-uT*0.034,uT*0.027)).xyz*2.0-1.0, n3=texture2D(normalMap,mat2(0.91,-0.41,0.41,0.91)*wu*0.19+vec2(uT*0.004,-uT*0.003)).xyz*2.0-1.0; n2.xy=mat2(0.76,-0.65,0.65,0.76)*n2.xy; n3.xy=mat2(0.91,0.41,-0.41,0.91)*n3.xy; float wf=1.0/(1.0+length(vViewPosition)*0.22);
        vec3 mapN=normalize(vec3((n1.xy*wf+n2.xy*0.6*wf+n3.xy*0.6)*normalScale,2.2)); normal=normalize(tbn*mapN); }`)
      .replace('#include <opaque_fragment>',`{ float fr=pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),3.0); outgoingLight=mix(outgoingLight,outgoingLight*1.12+vec3(0.05,0.07,0.08),fr); diffuseColor.a=mix(diffuseColor.a,0.97,fr); }
      #include <opaque_fragment>`); };
  return w3d.watM=m; }
// a point a given fraction along a line's 3D path (with its bundle offset)
function w3dOn(L,f,dir){ const P=L._p3; if(!P||P.pts.length<2){ const g=trainAt(L,0); return {x:g.x,y:g.y,hx:1,hy:0}; } const len=P.cum[P.cum.length-1], u=clamp(f,0,1)*len, i=Math.max(1,trainSeg(P.cum,u)), q=(u-P.cum[i-1])/((P.cum[i]-P.cum[i-1])||1), a=P.pts[i-1], b=P.pts[i];
  const hx=(b[0]-a[0])*(dir||1), hy=(b[1]-a[1])*(dir||1), hl=Math.hypot(hx,hy)||1; return {x:lerp(a[0],b[0],q),y:lerp(a[1],b[1],q),hx:hx/hl,hy:hy/hl}; }
// the other trains in 3D: same timetable-free shuttle as the map, at the calm viewing pace
function w3dTrainPos(tr,k){ const lp=tr.L.loop, P=tr.L._p3, S=w3dSched(tr.L,lp&&k%2===1), len=P.cum[P.cum.length-1]; if(!S.legs.length){ const p=polyAt(P.pts,P.cum,0), h=polyHead(P.pts,P.cum,0); return {x:p[0],y:p[1],hx:h[0],hy:h[1],f:0,dir:1,u:0,o:0}; }
  const sv=P.sv, tt=(((w3d.tt||0)+(sv?-sv.off-k*sv.gap:lp?(k>>1)*S.T/((tr.n+1)>>1):k*S.T/tr.n))%S.T+S.T)%S.T; let lg=S.legs[S.legs.length-1]; for(const l of S.legs) if(tt<l.t0+l.run+l.dw){ lg=l; break; }
  const r=tt-lg.t0, way=lg.u1>=lg.u0?1:-1, dir=lg.turn&&r>lg.run+lg.dw/2?-way:way, u=r<lg.run?lg.u0+way*runAt(lg.d,S.v,S.a,r)[0]:lg.u1, uu=lp?((u%len)+len)%len:clamp(u,0,len), p=polyAt(P.pts,P.cum,uu), h=polyHead(P.pts,P.cum,uu,0.15);      /* (standing at the far end is not standing at the start: only a ring comes round) */
  const st=r-lg.run, hf=lg.turn?lg.dw/2:lg.dw, sh=st>hf?st-hf:st; return {x:p[0],y:p[1],hx:h[0]*dir,hy:h[1]*dir,f:uu/len,dir,u:uu,o:st>0?pdOpen(sh,hf-sh):0}; }      /* o: how far open its doors are */
// the cars of one train, each set on the track at its own place and heading, so the train bends through curves and ramps
function w3dSetCars(mesh,base,L,u,dir){ const rel=w3dRel(mesh), off=(dir<0?-1:1)*W3D_TO*DRIVE; const T=w3d.T, P=L._p3, len=P.cum[P.cum.length-1], M=w3dSetCars.M||(w3dSetCars.M=new T.Matrix4()), Q=w3dSetCars.Q||(w3dSetCars.Q=new T.Quaternion()), V=w3dSetCars.V||(w3dSetCars.V=new T.Vector3()), Sc=w3dSetCars.S||(w3dSetCars.S=new T.Vector3(1,1,1)), E=w3dSetCars.E||(w3dSetCars.E=new T.Euler(0,0,0,'YZX'));
  for(let c=0;c<W3D_CARS;c++){ let uc=u+(c-(W3D_CARS-1)/2)*(W3D_CAR+W3D_GAP); const uo=uc; uc=L.loop?((uc%len)+len)%len:clamp(uc,0,len);      /* (where a line ends the train stands half beyond the end of its path, on the last of the track) */
    const p=L.loop?polyAt(P.pts,P.cum,uc):tkAt(P,uo), h=polyHead(P.pts,P.cum,uc,0.05), y=w3dHAt(P,uc), sl=(w3dHAt(P,Math.min(len,uc+0.05))-w3dHAt(P,Math.max(0,uc-0.05)))/0.1;
    E.set(0,-Math.atan2(h[1],h[0]),Math.atan(sl)); Q.setFromEuler(E); M.compose(V.set(p[0]-h[1]*off-rel[0],y,p[1]+h[0]*off-rel[1]),Q,Sc); mesh.setMatrixAt(base+c,M); } }
function w3dTap(cx,cy){ const r=w3d.R.domElement.getBoundingClientRect(), T=w3d.T, v=new T.Vector3(); let best=null, bd=40;
  for(const tr of (w3d.trains||[])){ if(!tr.L._p3) continue; for(let k=0;k<tr.n;k++){ const p=w3dTrainPos(tr,k); v.set(p.x,w3dHAt(tr.L._p3,p.u)+0.015,p.y).project(w3d.cam3); if(v.z>1) continue; const sx=(v.x+1)/2*r.width+r.left, sy=(1-v.y)/2*r.height+r.top, d=Math.hypot(sx-cx,sy-cy); if(d<bd){ bd=d; best={L:tr.L,p}; } } }
  if(best){ const L=best.L, sc=L._p3.sU||stopCum(L), u=L._p3.sU?best.p.u:best.p.f*sc[sc.length-1]; let k0=0; if(best.p.dir>0){ for(let j=0;j<sc.length;j++) if(sc[j]<=u) k0=j; } else { k0=sc.length-1; for(let j=sc.length-1;j>=0;j--) if(sc[j]>=u) k0=j; }
    const s=pickTrain(L,Math.min(k0,L.stops.length-1),best.p.dir); if(s){ watch.subj=s; watch.user=0; renderWatchBar(); } } }
  // the time of day: morning, noon, a long golden evening, night, dawn. Only the light changes, never what is there.
/* Colours are shown as they are, and only what is brighter than the screen can show is eased towards white (the "neutral"
   curve of the Khronos Group, made for goods in shops, whose colours must be right). The film curve used before browns and
   darkens everything a little, which with a warm sun on pale concrete looked like an old photograph. */
const W3D_EXP=1.12;
function w3dTone(T){ T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; float p = max( color.r, max( color.g, color.b ) ); if ( p < 0.76 ) return color; float n = 1.0 - 0.0576 / ( p - 0.52 ); return mix( vec3( n ), color * ( n / p ), 1.0 / ( 0.15 * ( p - n ) + 1.0 ) ); }`); }
/* The hours: a nearly white sun by day, a short dusk in which the light turns to rose gold and the shade to violet (never the
   whole land to brown), and a night lit a little by the moon. */
function w3dTod(dt){ w3d.tod=w3d.todFix!=null?w3d.todFix:((w3d.tod==null?0.12:w3d.tod)+dt/360)%1; const td=w3d.tod, n=td<0.55?0:td<0.68?smooth(td,0.55,0.68):td<0.9?1:1-smooth(td,0.9,0.98); W3D_NIGHT.value=n;
  const gold=smooth(td,0.51,0.59)*(1-smooth(td,0.6,0.68)), mix3=(a,b,f)=>a.map((v,i)=>lerp(v,b[i],f)), sc=mix3(mix3([1,0.97,0.92],[1,0.80,0.64],gold),[0.55,0.70,1],smooth(n,0.35,0.9)); w3d.sun.intensity=3.15*(1-n*0.89); w3d.sun.color.setRGB(...sc);
  w3d.hemi.intensity=0.42+0.25*gold-0.12*n; w3d.hemi.color.setRGB(...mix3(mix3([0.86,0.91,0.98],[0.82,0.76,1],gold),[0.30,0.42,0.78],n));
  w3d.R.toneMappingExposure=W3D_EXP*(1-n*0.45); if(w3d.stM) w3d.stM.GA.color.setScalar(0.78-0.3*n); if(w3d.S.fog) w3d.S.fog.color.setRGB(0.87-n*0.79+gold*0.06,0.91-n*0.82-gold*0.04,0.94-n*0.77-gold*0.06); if(w3d.lampM) w3d.lampM.emissiveIntensity=n*3; if(w3d.poolM) w3d.poolM.opacity=smooth(n,0.35,0.9)*0.24; if(w3d.watM) w3d.watM.envMapIntensity=1.5*(1-n*0.8); }
function w3dFrame(dt){ w3d.runMs=0;
  if(!w3d.active||!w3d.ready) return; if(w3d.hold>0){ w3d.hold--; return; }      /* let the veil be painted first */
  if(w3d.veil&&!w3d.lj&&!w3d.gj&&w3d.local.length&&!w3d.forceCut){ w3dVeil(false); if(!w3d.ctlHint&&!watch.win){ w3d.ctlHint=true; toast(t(touchMode?'w3dCtlT':'w3dCtl')); } }      /* the city round the viewer is ready */
  bldFreeze=true; w3d.seeDt=dt; w3dBuild(); const T=w3d.T, R=w3d.R, box=$('#cv3d'), now0=performance.now(); if(!(now0-w3d.boxAt<250)){ w3d.boxAt=now0; w3d.bw=box.clientWidth; w3d.bh=box.clientHeight; } const bw=w3d.bw, bh=w3d.bh;      /* (asked for every picture, the page would be laid out anew each time) */
  if(R.domElement.width!==Math.round(bw*R.getPixelRatio())||R.domElement.height!==Math.round(bh*R.getPixelRatio())){ R.setSize(bw,bh,false); w3d.cam3.aspect=bw/bh; w3d.cam3.updateProjectionMatrix(); }
  const st=watch.st, M=new T.Matrix4(), Q=new T.Quaternion(), V=new T.Vector3(), up=new T.Vector3(0,1,0), one=new T.Vector3(1,1,1);
  // the other trains glide along at the same calm pace as yours
  w3d.tt=(w3d.tt||0)+dt; w3dCarsTick(dt); w3dRailTick(dt); w3dApmTick(); w3dBoatsTick();
  if(w3d.grow){ const g=w3d.grow; g.t+=dt; const f=motionLow()?1:smooth(g.t,0,15); g.bx.growTo(f); g.hgrow.forEach(fn=>fn(f)); if(f>=1) w3d.grow=null; }
  // streets added since the land was drawn: redraw it in the background now and then, never while the surroundings are being built
  const now=performance.now(); if(w3d.cut){ w3d.cut=false; if(!w3d.gj&&G.rn&&G.rn.ver!==w3d.gRn){ w3d.gRn=G.rn.ver; w3d.gAt=now; w3d.gj={it:w3dGroundGen(),tag:"ground"}; } }      /* new streets reach the land only at a cut */
  if(w3d.reveal){ const r=w3d.reveal; if(!r.rate) r.rate=Math.max(2,Math.ceil(r.kids.length/120)); for(let k=0;k<r.rate&&r.kids.length;k++){ const kid=r.kids.shift(); if(kid.userData.pool&&r.hidePools) r.hidePools(r.old); kid.visible=true; } if(!r.kids.length){ r.drop(r.old); w3d.reveal=null; } }
  if(w3d.gj&&!w3d.lj&&w3dRun(w3d.gj,4)) w3d.gj=null;
  if(w3d.look){ const q=w3d.look; w3d.vp=[q.x,q.z]; w3dLocal(q.x,q.z); w3d.cam3.position.set(q.x+Math.cos(q.az)*q.d,q.h,q.z+Math.sin(q.az)*q.d); w3d.cam3.lookAt(q.x,q.ty||0.03,q.z); if(w3d.sky){ w3d.sky.position.copy(w3d.cam3.position); w3d.sky.material.uniforms.uT.value=performance.now()/1000; } if(w3d.watM) w3d.watM.userData.uT.value=performance.now()/1000%4000;
    w3dTod(0); w3d.sun.target.position.set(q.x,0,q.z); w3d.sun.position.set(q.x-8,14,q.z+10); R.shadowMap.needsUpdate=true; w3d.down=w3d.inside=false; w3dGround(true); w3dDeep(''); w3dNearTick(null,0,1,0); w3dPrep(null); R.render(w3d.S,w3d.cam3); w3dEmpty(); return; }      /* a fixed look at a place (debugging) */
  if(!st){ // no metro to ride yet: a slow turn above the city centre, so there is still a city to look at (and the veil lifts)
    const c=G.centers[0], tt=performance.now()/1000*0.05; w3d.vp=[c.x,c.y]; w3dLocal(c.x,c.y); w3dTod(dt); if(w3d.veil&&!w3d.lj&&!w3d.gj&&w3d.local.length&&!w3d.forceCut) w3dVeil(false);
    w3d.cam3.position.set(c.x+Math.cos(tt)*2.2,0.9,c.y+Math.sin(tt)*2.2); w3d.cam3.lookAt(c.x,0.05,c.y); if(w3d.sky){ w3d.sky.position.copy(w3d.cam3.position); w3d.sky.material.uniforms.uT.value=performance.now()/1000; } w3d.sun.target.position.set(c.x,0,c.y); w3d.sun.position.set(c.x-8,14,c.y+10); w3d.down=w3d.inside=false; w3dNearTick(null,0,1,0); w3dPrep(null); w3dRender(); w3dEmpty(); return; }
  const P3=st.L&&st.L._p3, ru=!P3?null:st.mode==='thru'&&st.ride&&st.ride.L===st.L?w3dRideU({mode:'ride',q:st.ride,L:st.L,u:0}):w3dRideU(st); let x, z, u3, hx=st.hx, hz=st.hy, sg=1;
  if(ru){ u3=ru.u; sg=ru.sg; w3d.lastSg=sg; const p=polyAt(P3.pts,P3.cum,u3), h=polyHead(P3.pts,P3.cum,u3,0.08); x=p[0]; z=p[1]; hx=h[0]*sg; hz=h[1]*sg; }
  else { { const q=st3(st); [x,z,u3]=st.L?w3dNear(st.L,q[0],q[1]):[q[0],q[1],0]; } if(P3){ const hd=polyHead(P3.pts,P3.cum,u3,0.05); sg=(hd[0]*hx+hd[1]*hz)>=0?1:-1; } }
  const nx=-hz*DRIVE, nz=hx*DRIVE; w3d.vp=[x,z]; w3dLocal(x,z);      /* towards the side of the line this train runs on: the right, or the left where traffic keeps left */
  /* Between two rides (changing trains, running through onto another line, the end of the trip) the train just ridden is
     still there, standing where it stopped, and when it runs through the viewer stays aboard. */
  const aboard=!!P3&&(st.mode==='ride'||st.mode==='thru'), last=aboard||!st.prev||!st.prev.L._p3||!lineById((st.prev.L.own||st.prev.L).id)?null:w3dRideU({mode:'ride',q:st.prev,L:st.prev.L,u:st.prev.stopU[st.prev.stopU.length-1]}), tq=aboard?{L:st.L,sg,u:u3}:last?{L:st.prev.L,sg:last.sg,u:last.u}:null;
  // the line's own timetable would put another train where the watched one is: that one is left out while it is near
  const own=tq&&{...tq,key:watch.subj,o:pdRide(st)};
  const yT=P3&&P3.Y?w3dHAt(P3,u3):TRK, inHill=!!(P3&&P3.hill&&P3.hill[clamp(trainSeg(P3.cum,u3),0,P3.hill.length-1)]), under=yT<-0.01, len3=P3?P3.cum[P3.cum.length-1]:0; if(aboard){ x+=nx*W3D_TO; z+=nz*W3D_TO; }
  const seat=watch.win, mine=w3d.myTrain;
  { const on=aboard?st.L.id:''; if(seat&&w3d.wasAb!=null&&w3d.wasAb!==on){ w3d.camPos=null; w3dBlink(); } w3d.wasAb=on; }      /* getting off or on: a cut, not a swing of the head */
  if(mine){ mine.visible=!!tq&&!(seat&&aboard); if(mine.visible){ const tr=w3d.trains.find(o=>o.L===tq.L); if(tr&&mine.geometry!==tr.geo) mine.geometry=tr.geo; w3dSetCars(mine,0,tq.L,tq.u,tq.sg); pdCars(mine,0,own.o*tq.sg*DRIVE); mine.instanceMatrix.needsUpdate=true; } }
  let cp, ct, kp, kt; const sw=st.speed?Math.sin(performance.now()/260)*0.00025:0;
  if(watch.win===1&&aboard){ cp=[x+nx*0.0040+hx*0.01,yT+0.017+sw,z+nz*0.0040+hz*0.01]; ct=[x+nx*1+hx*0.22,yT+0.017-(under?0.02:0.13),z+nz*1+hz*0.22]; kp=kt=12; }   /* at the window: looking out and a little down, as you do from a viaduct */
  else if(watch.win===2&&aboard){ // in the driver's cab: at the very front of the first car, looking along the track as it bends
    const wrap=v=>st.L.loop?((v%len3)+len3)%len3:clamp(v,-TK_END,len3+TK_END), un=wrap(u3+sg*(W3D_CARS*W3D_CAR/2+(W3D_CARS-1)*W3D_GAP/2-0.012)), at=(uu,o)=>{ const p=st.L.loop?polyAt(P3.pts,P3.cum,uu):tkAt(P3,uu), h=polyHead(P3.pts,P3.cum,clamp(uu,0,len3),0.05); return [p[0]-h[1]*sg*DRIVE*o,w3dHAt(P3,uu),p[1]+h[0]*sg*DRIVE*o,h[0]*sg,h[1]*sg]; };
    const a=at(un,W3D_TO), b=at(wrap(un+sg*0.55),W3D_TO), far=0.55; let dx=b[0]-a[0], dz=b[2]-a[2]; if(dx*dx+dz*dz<0.02){ dx=a[3]*far; dz=a[4]*far; }
    cp=[a[0],a[1]+0.0185+sw,a[2]]; ct=[a[0]+dx,a[1]+0.006+(b[1]-a[1]),a[2]+dz]; kp=60; kt=14; }
  else if(seat){ cp=[x+nx*(DECK+0.02),yT+0.017,z+nz*(DECK+0.02)]; ct=[x-nx*1+hx*0.35,yT+0.01,z-nz*1+hz*0.35]; kp=kt=6; }   // on the platform, facing the tracks
  else {
    /* The following camera flies like a small drone chasing the train, and it looks where it is going. Each frame it
       weighs a handful of places it could be, from well left of the line to well right: for each, how high it would
       have to fly to clear everything on the way ahead (buildings, stations, viaducts, airport buildings, hills) and
       to keep the train in sight. It takes the one that lets it stay low, which is the street or the gap between
       two blocks, not the roof; it only climbs when there is no way through, and starts in good time because it
       looks more than a block ahead. Where it flies and how high are both carried by soft springs, it drifts gently
       up and down on its own, and when the train stands at a platform it all but hovers. */
    const C=w3d.cc||(w3d.cc={t:Math.random()*50,slow:0,ug:0,s:0.15}); C.slow+=((st.speed>0.02?0:1)-C.slow)*Math.min(1,dt*0.7); C.t+=dt*(1-0.8*C.slow); C.ug+=((yT<0.02?1:0)-C.ug)*Math.min(1,dt*1.2);
    const calm=1-0.85*C.slow, back=lerp(0.5+0.08*Math.sin(C.t*0.17+2),0.42,C.slow), sPref=(0.2*Math.sin(C.t*0.26)+0.07*Math.sin(C.t*0.11+1.3))*calm*(1-0.5*C.ug);
    const base=Math.max(yT,0)+lerp(0.075+0.045*(0.5+0.5*Math.sin(C.t*0.19+0.5))*calm+0.02*Math.sin(C.t*0.47)*calm,0.3,C.ug), ty=Math.max(yT,-0.02)+0.012, top=(px,pz)=>Math.max(w3dHgt(px,pz),w3dHt(px,pz));
    // Its place is on the track the train has just run over, a set distance back, not straight behind the train's nose:
    // through a curve it follows the curve at the train's own pace instead of being swung round like a tail.
    const slot=(sv,d)=>{ if(!P3) return [x-hx*(back-d)+nx*sv,z-hz*(back-d)+nz*sv,hx,hz]; const uu=clamp(u3+sg*(d-back),0,len3), p=polyAt(P3.pts,P3.cum,uu), h=polyHead(P3.pts,P3.cum,uu,0.25), ax=h[0]*sg, az=h[1]*sg, o=(sv+W3D_TO)*DRIVE; return [p[0]-az*o,p[1]+ax*o,ax,az]; };
    // how high a place s to the side of the line would have to be flown, now and for the next block and a half
    const needAt=sv=>{ let nd=base, w0=null;
      for(const d of [-0.12,0,0.15,0.32,0.5,0.75,1.0,1.3,1.6]){ const q=slot(sv,d); if(d===0) w0=q; for(const e of [-0.06,0,0.06]){ const g=top(q[0]-q[3]*e,q[1]+q[2]*e); if(g>0&&g+0.035>nd) nd=g+0.035; } }
      // a mountain is seen coming from further off than a building: it starts to climb (or picks a way round) in good time
      for(const d of [2.2,3,4,5.2]){ const q=slot(sv,d), gh=w3dHt(q[0],q[1]); if(gh<0.4) continue; const g=gh+0.06-(d-1.6)*0.22; if(g>nd) nd=g; }
      if(C.ug<0.5||inHill) for(let q=4;q<=9;q++){ const f=q/10, g=top(x+(w0[0]-x)*f,z+(w0[1]-z)*f); if(g>0){ const yn=ty+(g+0.02-ty)/f; if(yn>nd) nd=yn; } }
      return Math.min(nd,2.2); };
    let bestS=C.s, bestC=1e9, bestN=base; const lanes=[-0.46,-0.32,-0.2,-0.1,0,0.1,0.2,0.32,0.46]; if(w3dHt(x+hx*2,z+hz*2)>0.5||w3dHt(x+hx*4,z+hz*4)>0.5||w3dHt(x,z)>0.5) lanes.push(-1.6,-1.1,-0.75,0.75,1.1,1.6);      /* in the hills it may swing much wider, round a shoulder of the mountain */
    for(const sv of lanes){ const nd=needAt(sv), cost=(nd-base)*4+Math.abs(sv-sPref)*0.5+Math.abs(sv-(C.sT==null?C.s:C.sT))*1.1;      /* it changes its place across the line only for a clear gain */ if(cost<bestC){ bestC=cost; bestS=sv; bestN=nd; } }
    C.sT=bestS; const sl=slot(C.s,0), wx=sl[0], wz=sl[1], need=Math.max(bestN,needAt(C.s));      /* on the way across to the chosen place it clears what is under it now */
    if(!C.p||dist(C.p[0],C.p[2],wx,wz)>2){ C.s=bestS; C.sv=0; const q=slot(bestS,0); C.p=[q[0],need,q[1]]; C.v=[0,0,0]; C.jump=true; C.hd=Math.atan2(q[3],q[2]); C.roll=0; }
    // soft springs all round: it drifts across the line, trails the train with a little give, rises a touch quicker than it sinks; a firm push only if it actually touches something
    /* The springs are stepped in even slices of 1/120 s, the place they pull towards moving evenly from where it was last
       frame to where it is now. Stepped once per frame instead, how far the drone trails the train would depend on how long
       each frame took, and where frames come unevenly (a phone at 30 a second) the train would twitch to and fro on screen. */
    { const ks=0.45, hit=top(C.p[0],C.p[2])+0.012, ky=C.p[1]<hit?24:need>C.p[1]?1.5:0.8, g0=C.g&&!C.jump?C.g:[wx,wz,need], n=Math.min(24,Math.max(1,Math.ceil(dt*120))), h=dt/n; C.jump=false;
      const sp=(i,tg,k)=>{ const a=k*(tg-C.p[i])-2*Math.sqrt(k)*C.v[i]; C.v[i]+=a*h; C.p[i]+=C.v[i]*h; };
      for(let j=1;j<=n;j++){ const f=j/n, as=ks*(C.sT-C.s)-2*Math.sqrt(ks)*(C.sv||0); C.sv=(C.sv||0)+as*h; C.s+=C.sv*h;
        sp(0,g0[0]+(wx-g0[0])*f,3.6); sp(2,g0[1]+(wz-g0[1])*f,3.6); sp(1,g0[2]+(need-g0[2])*f,ky); }
      C.g=[wx,wz,need]; if(C.p[1]<hit-0.02) C.p[1]=hit-0.02;
      // and never, whatever else, inside the ground: the camera is always a clear margin above the hillside under it
      { const gr=w3dHt(C.p[0],C.p[2])+0.04; if(C.p[1]<gr){ C.p[1]=gr; if(C.v[1]<0) C.v[1]=0; } } }
    cp=C.p.slice(); ct=[x+hx*0.16,ty,z+hz*0.16]; kp=60; kt=3.2;
    // banking: it leans into a turn as far as the turn is tight and its speed is high, and into each move across the line
    { const hd=Math.atan2(sl[3],sl[2]); let dh=hd-(C.hd==null?hd:C.hd); dh=Math.atan2(Math.sin(dh),Math.cos(dh)); C.hd=hd; const rate=dt>0?dh/dt:0; C.yr=(C.yr||0)+(clamp(rate,-1.5,1.5)-(C.yr||0))*Math.min(1,dt*2.5);
      C.roll=(C.roll||0)+(clamp(C.yr*0.55+(C.sv||0)*1.6,-0.32,0.32)-(C.roll||0))*Math.min(1,dt*2.2); } }
  /* The player's own hand on the drone: drag to look round the train, wheel to come in or stand off, WASD to fly the
     drone aside within a short leash of where it would be. The drone keeps following the train underneath all that, and
     never goes into a building, a hill or the ground. R puts it back. */
  if(!seat&&w3d.uv){ const U=w3d.uv, idle=(performance.now()-(U.t||0))/1000;
    // three seconds after the last touch the drone takes over again: the player's turn, zoom and offset ease away to nothing
    if(idle>3&&!U.keys.size){ const k=1-Math.exp(-dt*1.6); U.yaw-=Math.atan2(Math.sin(U.yaw),Math.cos(U.yaw))*k; U.pitch-=U.pitch*k; U.zoom+=(1-U.zoom)*k; U.off[0]-=U.off[0]*k; U.off[1]-=U.off[1]*k; }
    if(U.keys.size){ U.t=performance.now(); const fx=ct[0]-cp[0], fz=ct[2]-cp[2], fl=Math.hypot(fx,fz)||1, ux=fx/fl, uz=fz/fl, sp=0.9*dt; let mx=0, mz=0;
      if(U.keys.has('w')){ mx+=ux; mz+=uz; } if(U.keys.has('s')){ mx-=ux; mz-=uz; } if(U.keys.has('d')){ mx-=uz; mz+=ux; } if(U.keys.has('a')){ mx+=uz; mz-=ux; }
      U.off[0]+=mx*sp; U.off[1]+=mz*sp; const ol=Math.hypot(U.off[0],U.off[1]); if(ol>W3D_LEASH){ U.off[0]*=W3D_LEASH/ol; U.off[1]*=W3D_LEASH/ol; } U.idle=0; } else U.idle=(U.idle||0)+dt;
    const vx=cp[0]-ct[0], vy=cp[1]-ct[1], vz=cp[2]-ct[2], r=Math.hypot(vx,vy,vz)||0.3; let az=Math.atan2(vz,vx)+U.yaw, el=clamp(Math.asin(clamp(vy/r,-1,1))+U.pitch,0.06,1.45); const rr=r*U.zoom;
    cp=[ct[0]+Math.cos(az)*Math.cos(el)*rr+U.off[0],ct[1]+Math.sin(el)*rr,ct[2]+Math.sin(az)*Math.cos(el)*rr+U.off[1]]; ct=[ct[0]+U.off[0],ct[1],ct[2]+U.off[1]];
    // while the player steers, the drone goes where it is sent (through a roof if need be, never below the ground); as control
    // passes back it rises clear of buildings again, gently
    const hand=1-smooth(idle,3,4.5), floorB=Math.max(w3dHgt(cp[0],cp[2]),w3dHt(cp[0],cp[2]))+0.03, floorG=w3dHt(cp[0],cp[2])+0.012, floor=lerp(floorB,floorG,hand); if(cp[1]<floor) cp[1]=floor; kp=Math.max(kp,8); }
  /* The camera eases after where it should be. Worked out exactly for a target moving at an even pace between frames, it
     trails a moving train by the same distance however long each frame took, so uneven frames do not shake the picture. */
  const snap=!w3d.camPos||!w3d.cpRaw||dist(w3d.camPos[0],w3d.camPos[2],cp[0],cp[2])>1.8, ease=(cur,T0,T1,k)=>{ if(!(dt>0)) return cur.slice(); const a=Math.exp(-k*dt); return cur.map((v,i)=>{ const c=(T1[i]-T0[i])/(k*dt); return T1[i]-c-(T0[i]-v-c)*a; }); };
  w3d.camPos=snap?cp.slice():ease(w3d.camPos,w3d.cpRaw,cp,kp); w3d.camTgt=snap||!w3d.camTgt?ct.slice():ease(w3d.camTgt,w3d.ctRaw,ct,kt); w3d.cpRaw=cp.slice(); w3d.ctRaw=ct.slice();
  if(!seat){ const gr=w3dHt(w3d.camPos[0],w3d.camPos[2])+0.03; if(w3d.camPos[1]<gr) w3d.camPos[1]=gr; }
  // Depth is measured most finely near the camera's near plane. At the window seat things pass within a few metres, so it must be close;
  // from the air nothing is nearer than a few tens of metres, and pushing it out is what stops distant surfaces that lie close together from flickering.
  { const nr=watch.win===1?0.006:watch.win===2?0.008:seat?0.006:0.02, fv=watch.win===2?68:seat?84:60; if(w3d.cam3.near!==nr||w3d.cam3.fov!==fv){ w3d.cam3.near=nr; w3d.cam3.fov=fv; w3d.cam3.updateProjectionMatrix(); } }      /* the window seat looks out wide, as the eye does from a carriage */
  w3d.cam3.position.set(...w3d.camPos); w3d.cam3.lookAt(...w3d.camTgt); if(!seat&&w3d.cc&&w3d.cc.roll) w3d.cam3.rotateZ(-w3d.cc.roll); if(w3d.sky){ w3d.sky.position.copy(w3d.cam3.position); w3d.sky.material.uniforms.uT.value=performance.now()/1000; } if(w3d.watM) w3d.watM.userData.uT.value=performance.now()/1000%4000;
  // how strongly the underground shows through (see w3dRender): on while the watched train is below ground and seen from outside, fading in and out
  { w3d.seeOn=!seat&&!!P3&&(inHill||(yT<0?true:yT>0.03?false:!!w3d.seeOn)); w3d.seeW=seat?0:clamp((w3d.seeW||0)+(w3d.seeOn?1:-1)*dt*2.5,0,1); w3d.seeAt=P3?[x,yT,z,u3,sg,P3,len3]:null; }
  w3dTod(dt);
  w3dSunAt(x+nx*0.6+hx*0.3,z+nz*0.6+hz*0.3);
  // the picture stays as the settings put it (sharpness, frame rate, shadows every frame): nothing is turned down on the fly
  // deep in a tunnel with no mouth near there is nothing of the city to be seen, nor any shadow of the sun's
  w3d.down=!!P3&&w3d.camPos[1]<-0.02; w3d.inside=w3d.down&&!w3dOpenAt(w3d.camPos[0],w3d.camPos[2],9); w3dGround(w3d.camPos[1]>0); if(w3d.ep){ const e=w3d.ep; e.visible=w3d.camPos[1]<0.02&&!w3d.inside&&!!P3; e.position.x=Math.round(w3d.camPos[0]); e.position.z=Math.round(w3d.camPos[2]); } w3dNearTick(st.L&&P3?st.L:null,u3||0,sg,seat); w3dSpeed(u3||0,dt,!!P3&&st.mode==='ride');
  R.shadowMap.autoUpdate=false; R.shadowMap.needsUpdate=w3d.sun.castShadow&&!w3d.inside;
  w3dPrep(own); w3dRender(); w3dEmpty(); w3dLabels(); if(!w3d.veil) mm3Draw(x,z,hx,hz); }
// Where the watched train is along its line's 3D track. The ride knows which two stops it is between and how far along;
// that maps straight onto the track, so the position can only move forward (searching for the nearest piece of track
// jumped back and forth wherever the line bends close to itself or is drawn aside into a station).
function w3dRideU(st){ const L=st.L, P=L&&L._p3; if(!P||!P.sU) return null; const n=L.stops.length;
  if(st.mode==='ride'&&st.q&&st.q.L===L){ const q=st.q, S=q.stopU; let j=0; while(j<S.length-2&&st.u>S[j+1]) j++; const a=q.ks[j], b=q.ks[j+1]; let ua, ub;
    if(L.loop){ if(b===(a+1)%n){ ua=P.sU[a]; ub=P.sU[a+1]; } else if(a===(b+1)%n){ ua=P.sU[b+1]; ub=P.sU[b]; } else return null; } else { ua=P.sU[a]; ub=P.sU[b]; }
    if(ua==null||ub==null) return null; const f=clamp((st.u-S[j])/((S[j+1]-S[j])||1),0,1); return {u:ua+(ub-ua)*f,sg:ub>=ua?1:-1}; }
  const k=st.st?L.stops.indexOf(st.st.id):-1; return k<0||P.sU[k]==null?null:{u:P.sU[k],sg:w3d.lastSg||1}; }
// is this point on a street (within m of its edge)?
function w3dOnRoad(x,z,m){ return w3dStreetAt(x,z,m)||fcOn(x,z,m); }
// how high the buildings stand at a point near the viewer (0 where there are none): a coarse grid filled when the surroundings are built
function w3dHgt(x,z){ const g=w3d.hg; if(!g) return 0; const i=Math.floor((x-g.x0)*g.res), j=Math.floor((z-g.y0)*g.res); return i<0||j<0||i>=g.n||j>=g.n?0:g.a[j*g.n+i]; }
// station names over the nearest platforms
function w3dLabels(){
  const T=w3d.T, box=$('#cv3d'), v=new T.Vector3(), cp=w3d.cam3.position, near=(w3d.usedV===netVersion?w3d.used:(w3d.usedV=netVersion,w3d.used=stations.filter(s=>lines.some(L=>L.stops.length>=2&&L.stops.includes(s.id))))).map(s=>({s,d:dist(s.x,s.y,cp.x,cp.z)})).filter(o=>o.d<4).sort((a,b)=>a.d-b.d).slice(0,6);
  while(w3d.labels.length<near.length){ const el=document.createElement('div'); el.className='lbl'; box.appendChild(el); w3d.labels.push({el}); }
  w3d.labels.forEach((l,i)=>{ const o=near[i]; if(!o){ l.el.style.display='none'; return; } { const sy=w3d.stY&&w3d.stY.get(o.s.id); const q=st3(o.s); v.set(q[0],sy!=null&&sy<0?(w3d.cam3.position.y<0?sy+0.04:0.045):TRK+0.06,q[1]).project(w3d.cam3); } if(v.z>1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.1){ l.el.style.display='none'; return; }
    const L=lines.find(q=>q.stops.length>=2&&q.stops.includes(o.s.id)); l.el.style.display=''; l.el.style.left=((v.x+1)/2*w3d.bw)+'px'; l.el.style.top=((1-v.y)/2*w3d.bh)+'px';
    const txt=nm(o.s.name); if(l.el.textContent!==txt) l.el.textContent=txt; l.el.style.setProperty('--c',L?lineColor(L):'#888'); }); }
