/* ---------- the sun's shadows, drawn once and kept ----------
   Nearly everything that throws a shadow stands still, and the sun does not move across the sky (only its light changes). So
   the shadows of the city are drawn once into a map of their own and kept until the viewer has gone some way or something is
   built; each picture starts from a copy of that map, and only what moves (trains, cars) is drawn into it. The shadows of moving
   things are fresh in every picture, and those of the city cost next to nothing.
   The map lies where the sun was last put (w3dSunAt): it is moved in steps of whole texels, so no edge crawls. */
const SHC_STEP=0.55;
function w3dMovers(){ const L=[w3d.myTrain,w3d.cars&&w3d.cars.m,w3d.railT&&w3d.railT.m,w3d.apmM]; for(const tr of (w3d.trains||[])) L.push(tr.m,tr.f); return L.filter(Boolean); }
// all that stands still and throws a shadow, as one number (the rails, platforms and boards laid afresh round the viewer every few metres throw none)
function w3dStill(move){ let h=0; for(const o of w3d.S.children) if(o.visible&&(o.castShadow||o.isGroup)&&!move.has(o)) h=(h*31+o.id)|0; return h; }
function w3dShadowKey(move){ const r=w3d.reveal, g=w3d.grow; return [w3dStill(move),w3d.local&&w3d.local[0],w3d.wood,r?r.kids.length>>4:-1,g?Math.floor(g.t*3):-1,w3d.look?Math.random():0,!!w3d.down,w3d.sig]; }
function w3dShadows(R){ const SM=R.shadowMap, orig=SM.render.bind(SM), A=w3d.shc={still:null,live:null,key:[],at:null}, group=L=>{ const g=new w3d.T.Group(); g.layers.mask=-1; g.children=L; return g; };
  SM.render=(lights,scene,cam)=>{ if(!lights.length||(!SM.autoUpdate&&!SM.needsUpdate)) return; const T=w3d.T, sun=w3d.sun, sh=sun.shadow, gl=R.getContext(), mv=w3dMovers(), move=new Set(mv);
    if(sh.map!==A.live){ if(A.still) A.still.dispose(); A.still=null; A.live=sh.map; }      /* another size was chosen in the settings */
    if(!w3d.depM) w3d.depM=[0,1,2].map(()=>{ const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}); Object.defineProperty(m,'map',{get:()=>null,set(){}}); return m; });      /* one plain material for each kind of mesh (sharing one between kinds made the renderer look its program up again at every change) */
    const dep=o=>{ if(!o._dp){ o._dp=true; o.customDepthMaterial=w3d.depM[o.isInstancedMesh?(o.instanceColor?2:1):0]; } return o; };
    const key=w3dShadowKey(move), p=sun.position, moved=!A.at||A.at[0]!==p.x||A.at[1]!==p.y||A.at[2]!==p.z;
    if(!A.still||moved||key.length!==A.key.length||key.some((v,i)=>v!==A.key[i])){ A.key=key; A.at=[p.x,p.y,p.z]; const L=[], c=new T.Vector3(), tg=sun.target.position, d=new T.Vector3().subVectors(tg,p).normalize(), hl=Math.hypot(d.x,d.z), rx=-d.z/hl, rz=d.x/hl, ux=-rz*d.y, uy=rz*d.x-rx*d.z, uz=rx*d.y;
      const inSun=(x,y,z,r)=>{ x-=tg.x; y-=tg.y; z-=tg.z; return Math.abs(x*rx+z*rz)<W3D_SH+r&&Math.abs(x*ux+y*uy+z*uz)<W3D_SH+r; };
      const one=o=>{ if(!o.isMesh||!o.castShadow||!o.visible||move.has(o)) return; if(o.frustumCulled){ if(o.isInstancedMesh?!o.boundingSphere:!o.geometry.boundingSphere) (o.isInstancedMesh?o:o.geometry).computeBoundingSphere(); const b=o.isInstancedMesh?o.boundingSphere:o.geometry.boundingSphere; c.copy(b.center).applyMatrix4(o.matrixWorld); if(!inSun(c.x,c.y,c.z,b.radius*o.matrixWorld.getMaxScaleOnAxis())) return; } L.push(dep(o)); };
      for(const o of scene.children){ if(o.isGroup){ if(o.visible) o.children.forEach(one); } else one(o); }
      for(const m of w3dTreeCast(inSun)) L.push(dep(m)); sh.map=A.still; SM.needsUpdate=true; orig(lights,group(L),cam); A.still=sh.map; sh.map=A.live; }
    const was=R.clear, F=t=>R.properties.get(t).__webglFramebuffer; R.clear=()=>{ const to=F(sh.map), w=sh.map.width, h=sh.map.height; gl.bindFramebuffer(gl.READ_FRAMEBUFFER,F(A.still)); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,to); gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER,to); };
    SM.needsUpdate=true; try{ orig(lights,group(mv.filter(o=>o.visible&&o.castShadow&&(!o.isInstancedMesh||o.count>0)).map(dep)),cam); } finally { R.clear=was; } A.live=sh.map; }; }
// where the sun's map lies for a viewer at (x,z)
function w3dSunAt(x,z){ const s=w3d.sunAt, sun=w3d.sun, D=[-8,14,10]; if(s&&Math.abs(s[0]-x)<SHC_STEP&&Math.abs(s[1]-z)<SHC_STEP&&s[2]===sun.shadow.mapSize.x&&s[3]===sun.position.x) return; const ts=2*W3D_SH/sun.shadow.mapSize.x, rl=Math.hypot(D[2],D[0]), rx=D[2]/rl, rz=-D[0]/rl, dl=Math.hypot(...D), ux=-rz*D[1]/dl, uy=(rz*D[0]-rx*D[2])/dl, uz=rx*D[1]/dl;
  const pa=x*rx+z*rz, pb=x*ux+z*uz, da=Math.round(pa/ts)*ts-pa, db=Math.round(pb/ts)*ts-pb, tx=x+da*rx+db*ux, ty=db*uy, tz=z+da*rz+db*uz; sun.target.position.set(tx,ty,tz); sun.position.set(tx+D[0],ty+D[1],tz+D[2]); w3d.sunAt=[x,z,sun.shadow.mapSize.x,sun.position.x]; }
