/* ---------- trees ----------
   A tree is a solid thing: a trunk that runs up into its crown, and a crown modelled as one lumpy closed surface, not a set of
   pictures turned to the eye (those looked flat, came away from the trunk, and had to be tested leaf by leaf by the graphics card
   behind one another). What makes it foliage is a small picture of leaves laid over the surface, light and dark with a slope
   of its own, so the sun picks out the clumps; the light is less in the hollows and underneath.

   All the trees round the viewer are kept in one list. Every so often, as the viewer moves or turns, those in sight are sorted by
   distance into three makes (some 250 triangles for the few close by, 70 further off, 8 far away) and only those are handed over: one draw for
   each kind and make, however many trees there are, and none for the trees behind the viewer's back. */
const TREE_L=[1.3,4.6], TREE_N=9, LFN=128;
function w3dLeafTex(){ if(w3d.leafTex) return w3d.leafTex; const T=w3d.T, N=LFN, c=document.createElement('canvas'); c.width=c.height=N; const g=c.getContext('2d',{willReadFrequently:true}), R=mulberry32(90210);
  g.fillStyle='#4a4a4a'; g.fillRect(0,0,N,N); const n=900; for(let k=0;k<n;k++){ const q=k/n, x=R()*N, y=R()*N, l=9+R()*7, w=4+R()*3, a=R()*6.283, v=Math.round(255*clamp(0.16+q*0.62+(R()-0.5)*0.34,0,1)); g.fillStyle=`rgb(${v},${v},${v})`; for(const ox of [0,x<12?N:x>N-12?-N:0]) for(const oy of [0,y<12?N:y>N-12?-N:0]){ g.save(); g.translate(x+ox,y+oy); g.rotate(a); g.beginPath(); g.moveTo(-l/2,0); g.quadraticCurveTo(0,-w,l/2,0); g.quadraticCurveTo(0,w,-l/2,0); g.fill(); g.restore(); } }
  const px=g.getImageData(0,0,N,N).data, D=new Uint8Array(N*N*4), at=(x,y)=>px[(((y+N)%N)*N+(x+N)%N)*4]; let m=0; for(let i=0;i<px.length;i+=4) m+=px[i]; m/=N*N;
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const i=(y*N+x)*4; D[i]=clamp(px[i]-m+128,0,255); D[i+1]=clamp(128+(at(x-1,y)-at(x+1,y))*0.6,0,255); D[i+2]=clamp(128+(at(x,y-1)-at(x,y+1))*0.6,0,255); D[i+3]=255; }
  const tx=new T.DataTexture(D,N,N,T.RGBAFormat); tx.wrapS=tx.wrapT=T.RepeatWrapping; tx.magFilter=T.LinearFilter; tx.minFilter=T.LinearMipmapLinearFilter; tx.generateMipmaps=true; tx.anisotropy=W3D_LITE?1:4; tx.needsUpdate=true; return w3d.leafTex=tx; }
/* The kinds. 0 broad, 1 conifer, 2 tall and narrow, 3 willow, 4 spreading; 5 to 7 the trees of an avenue (round, upright, small), 8 the
   small one of a middle strip. Crowns are an egg [middle, half width, half height, how lumpy] or a profile [height, radius] from the top down. */
const TREE_K=[
  {t:[0.0145,0.0010,0x86755f],e:[0.0180,0.0104,0.0092,0.17]},
  {t:[0.0120,0.0009,0x7c6853],p:[[0.0322,0],[0.0262,0.0030],[0.0252,0.0018],[0.0182,0.0050],[0.0171,0.0031],[0.0092,0.0070],[0.0102,0]],l:0.07},
  {t:[0.0125,0.0008,0x86755f],e:[0.0203,0.0046,0.0122,0.10]},
  {t:[0.0170,0.0011,0x7a6854],p:[[0.0250,0],[0.0232,0.0050],[0.0192,0.0084],[0.0136,0.0099],[0.0074,0.0102],[0.0140,0]],l:0.10,hem:0.0026},
  {t:[0.0225,0.0011,0x96866f],e:[0.0250,0.0138,0.0064,0.20]},
  {t:[0.0240,0.0012,0x7d6a57],e:[0.0300,0.0120,0.0110,0.16]},
  {t:[0.0220,0.0012,0x7d6a57],e:[0.0302,0.0092,0.0132,0.13]},
  {t:[0.0195,0.0010,0x7d6a57],e:[0.0236,0.0099,0.0078,0.15]},
  {t:[0.0135,0.0008,0x7a6350],e:[0.0168,0.0058,0.0066,0.13]} ];
function w3dTreeGeo(kind,lod){ const G0=w3d.treeG||(w3d.treeG={}), id=kind*4+lod; if(G0[id]) return G0[id]; const T=w3d.T, S=TREE_K[kind], P=[], N=[], U=[], C=[], F=[], I=[], c=new T.Color(), seg=[15,8,4][lod], R=mulberry32(700+kind*13), ph=[R()*6.283,R()*6.283,R()*6.283], lump=S.e?S.e[3]:S.l;
  let rows; if(S.p){ rows=S.p; if(lod===2) rows=[rows[0],rows[rows.length-2],rows[rows.length-1]]; else if(lod===1&&kind===3) rows=[rows[0],rows[2],rows[4],rows[5]]; } else { const [cy,rx,ry]=S.e, n=[9,5,2][lod]; rows=[]; for(let k=0;k<=n;k++){ const a=Math.PI*k/n; rows.push([cy+ry*Math.cos(a),k===0||k===n?0:rx*Math.pow(Math.sin(a),0.85)]); } }
  /* An egg is drawn round a heap of balls, its boughs: seen from the middle, the surface is the outermost ball that way, so it swells
     where a bough is and folds in between two. q: how far out (1) or in (0) a point lies. */
  const ball=[]; if(S.e){ const R2=mulberry32(90+kind*7), nb=kind===2||kind===8?9:12, br=0.50; for(let k=0;k<nb;k++){ const y=1-2*(k+0.5)/nb, r=Math.sqrt(1-y*y), a=k*2.39996+R2()*0.7, d=0.60+R2()*0.10; ball.push([Math.cos(a)*r*d,y*d,Math.sin(a)*r*d,br*(0.86+R2()*0.28)]); } }
  const out=(x,y,z)=>{ let m=0.62; for(const b of ball){ const t=x*b[0]+y*b[1]+z*b[2], k=t*t-(b[0]*b[0]+b[1]*b[1]+b[2]*b[2])+b[3]*b[3]; if(k>0) m=Math.max(m,t+Math.sqrt(k)); } return m; };
  const y1=rows[0][0], y0=Math.min(...rows.map(q=>q[0])), last=rows.length-1;
  // the crown, row by row; the first column comes again at the end so the leaves run on round it
  const at=(j,i)=>{ const [y,r]=rows[j], a=i/seg*6.283+(j&1)*3.1416/seg, h=(y-y0)/(y1-y0); if(S.e&&lod<2){ const [cy,rx,ry]=S.e, vy=(y-cy)/ry, vr=Math.sqrt(Math.max(0,1-vy*vy))*(r?1:0), j0=r?0.04*Math.sin(i*12.9+j*78.2+kind):0, m=out(Math.cos(a)*vr,vy,Math.sin(a)*vr)*(1+j0); return [Math.cos(a)*vr*rx*m,cy+vy*ry*m,Math.sin(a)*vr*rx*m,h,(m-0.93)*5]; } if(!r) return [0,y,0,h,0]; const q=Math.sin(a*3+ph[0]+h*5)*0.5+Math.sin(a*5+ph[1]-h*7)*0.32+Math.sin(a*2+ph[2]+h*11)*0.3, f=1+lump*(lod===2?0:q); return [Math.cos(a)*r*f,y+(S.hem&&j===last-1&&lod<2?S.hem*(Math.sin(a*5)+Math.sin(a*3+1.7))*0.5:0),Math.sin(a)*r*f,h,q]; };
  const mid=(y0+y1)/2; for(let j=0;j<=last;j++) for(let i=0;i<=seg;i++){ const v=at(j,i%seg), nx=v[0], nz=v[2], ny=(v[1]-mid)*(S.e?Math.min(1.6,(S.e[1]/S.e[2])**2):0.35)+(S.p?0.0022:0), l=Math.hypot(nx,ny,nz)||1; P.push(v[0],v[1],v[2]); N.push(nx/l,ny/l,nz/l); U.push(i/seg*(kind===2||kind===8?3:4),(y1-v[1])*62); /* deeper in and lower down the light is less */ const s=(0.50+0.46*v[3])*clamp(1+(lod===2?0:v[4]*(S.e?0.42:0.16)),0.45,1.25)*(j===last&&S.p?0.6:1); C.push(s,s,s*(0.93+0.07*v[3])); F.push(1); }
  /* the light falls on the boughs, not on one smooth egg: the slope of the surface itself, half and half with that of the whole */
  const w=seg+1; if(lod<2){ const A=new Float32Array(P.length), add=(a,b,c)=>{ const u=[0,1,2].map(k=>P[b*3+k]-P[a*3+k]), v=[0,1,2].map(k=>P[c*3+k]-P[a*3+k]), n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; for(const q of [a,b,c]) for(let k=0;k<3;k++) A[q*3+k]+=n[k]; };
    for(let j=0;j<last;j++) for(let i=0;i<seg;i++){ const a=j*w+i, b=a+1, d=a+w, e=d+1; add(a,b,d); add(b,e,d); } for(let j=0;j<=last;j++){ const p=j*w*3, q=p+seg*3; for(let k=0;k<3;k++) A[p+k]=A[q+k]=A[p+k]+A[q+k]; } for(let k=0;k<A.length;k+=3){ const l=Math.hypot(A[k],A[k+1],A[k+2]), sg=l&&A[k]*N[k]+A[k+1]*N[k+1]+A[k+2]*N[k+2]<0?-1:1; if(!l) continue; const m=[0,1,2].map(q=>N[k+q]*0.45+sg*A[k+q]/l*0.8), ml=Math.hypot(...m)||1; for(let q=0;q<3;q++) N[k+q]=m[q]/ml; } }
  for(let j=0;j<last;j++) for(let i=0;i<seg;i++){ const a=j*w+i, b=a+1, d=a+w, e=d+1; if(rows[j][1]) I.push(a,b,(j&1)?e:d); if(rows[j+1][1]) I.push(...((j&1)?[a,e,d]:[b,e,d])); }
  // the trunk, well up into the crown
  { const [th,tr,tc]=S.t, n=lod===2?3:lod===1?4:5, o=P.length/3; c.set(tc); for(let k=0;k<n;k++){ const a=k/n*6.283, x=Math.cos(a), z=Math.sin(a); for(const [y,r] of [[-0.001,1.45],[th,0.8]]){ P.push(x*tr*r,y,z*tr*r); N.push(x,0,z); U.push(0,0); C.push(c.r,c.g,c.b); F.push(0); } } for(let k=0;k<n;k++){ const a=o+k*2, b=o+((k+1)%n)*2; I.push(a,a+1,b,b,a+1,b+1); } }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.setAttribute('normal',new T.Float32BufferAttribute(N,3)); g.setAttribute('uv',new T.Float32BufferAttribute(U,2)); g.setAttribute('color',new T.Float32BufferAttribute(C,3)); g.setAttribute('aL',new T.Float32BufferAttribute(F,1)); g.setIndex(I); return G0[id]=g; }
function w3dTreeMat(far){ const k=far?'treeF':'treeN'; if(w3d[k]) return w3d[k]; const T=w3d.T, m=new T.MeshStandardMaterial({map:far?null:w3dLeafTex(),vertexColors:true,roughness:0.92,metalness:0}); m.userData.keep=true;
  m.onBeforeCompile=sh=>{ sh.uniforms.uNight=W3D_NIGHT; sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float aL;\nvarying float vL;').replace('#include <color_vertex>','#include <color_vertex>\n\tvL = aL; if( aL < 0.5 ) vColor = color;');
    let f=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNight;\nvarying float vL;')
      /* leaves let some of the light through: a tree against the sun is dark green, never black */
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 1.0, 0.8 ) * vL * mix( 0.13, 0.02, uNight );');
    if(!far) f=f.replace('#include <map_fragment>','vec4 lf = texture2D( map, vMapUv ) - 0.502; diffuseColor.rgb *= 1.0 + vL * lf.r * 1.9;')
      .replace('#include <normal_fragment_maps>','{ vec3 lt = normalize( cross( viewMatrix[ 1 ].xyz, normal ) + vec3( 1e-4, 0.0, 0.0 ) ); normal = normalize( normal + vL * 1.5 * ( lt * lf.g + cross( normal, lt ) * lf.b ) ); }');
    sh.fragmentShader=f; };
  m.customProgramCacheKey=()=>'tr2'+k; return m; }
/* The list. put adds a tree: its place, its turn, its width and height and its green; big: whether it throws a shadow. */
function w3dTreeList(){ const T=w3d.T, M=[], C=[], K=[], A=new T.Matrix4(), Q=new T.Quaternion(), V=new T.Vector3(), Sc=new T.Vector3(), up=new T.Vector3(0,1,0);
  return { put(kind,x,y,z,a,sw,sh,col,cast){ Q.setFromAxisAngle(up,a); A.compose(V.set(x,y,z),Q,Sc.set(sw,sh,sw)); for(let i=0;i<16;i++) M.push(A.elements[i]); C.push(col.r,col.g,col.b); K.push(kind+(cast?0:16)); },
    done(){ return {n:K.length,M:new Float32Array(M),C:new Float32Array(C),K:new Uint8Array(K)}; } }; }
// the meshes the trees in sight are handed over in, made with room to spare and made again when it runs out
function w3dTreeMesh(o,kind,lod,n){ const T=w3d.T, id=kind*4+lod; let m=o[id]; if(m&&m._cap>=n) return m; if(m){ if(m.parent) m.parent.remove(m); m.dispose(); } const cap=Math.ceil(n*1.4)+16; m=o[id]=new T.InstancedMesh(w3dTreeGeo(kind,lod),w3dTreeMat(lod===2),cap); m._cap=cap; m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3),3); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); m.frustumCulled=false; m.matrixAutoUpdate=false; m.castShadow=o===w3d.woodS; m.receiveShadow=lod<2; m.renderOrder=12+lod; return m; }
function w3dTreeFill(o,B,add){ for(const id in B){ const L=B[id], n=L.length, W3=w3d.wood, m=w3dTreeMesh(o,id>>2,id&3,n), a=m.instanceMatrix, c=m.instanceColor; if(add&&!m.parent) add(m); for(let k=0;k<n;k++){ const i=L[k]; for(let q=0,s=i*16,d=k*16;q<16;q++) a.array[d+q]=W3.M[s+q]; c.array[k*3]=W3.C[i*3]; c.array[k*3+1]=W3.C[i*3+1]; c.array[k*3+2]=W3.C[i*3+2]; }
    m.count=n; m.visible=n>0; for(const [at,w] of [[a,16],[c,3]]){ at.clearUpdateRanges(); at.addUpdateRange(0,n*w); at.needsUpdate=true; } } }
function w3dTreesTick(pl){ const W3=w3d.wood; if(!W3) return; const e=w3d.cam3.matrixWorld.elements, a=w3d.woodAt||(w3d.woodAt=[]), O=w3d.woodM||(w3d.woodM={});
  // (what is in sight is taken with a margin that covers a tenth of a cell and a few degrees, and taken again when the viewer has used that up)
  if(a[0]===W3&&Math.abs(e[12]-a[1])<0.1&&Math.abs(e[14]-a[2])<0.1&&Math.abs(e[13]-a[3])<0.1&&e[8]*a[4]+e[9]*a[5]+e[10]*a[6]>0.9992&&e[0]*a[7]+e[1]*a[8]+e[2]*a[9]>0.9992) return; w3d.woodAt=[W3,e[12],e[14],e[13],e[8],e[9],e[10],e[0],e[1],e[2]];
  const B={}, M=W3.M, K=W3.K, x0=e[12], z0=e[14], far=(w3d.S.fog?w3d.S.fog.far:1e9)+0.5; for(const id in O) B[id]=[];
  for(let i=0;i<W3.n;i++){ const x=M[i*16+12], y=M[i*16+13]+0.02, z=M[i*16+14], d=Math.hypot(x-x0,z-z0); if(d>far) continue; const r=0.17+d*0.075; let ok=true; for(let k=0;k<5;k++){ const p=pl[k], q=p.normal; if(q.x*x+q.y*y+q.z*z+p.constant<-r){ ok=false; break; } } if(!ok) continue; const id=(K[i]&15)*4+(d<TREE_L[0]?0:d<TREE_L[1]?1:2); (B[id]||(B[id]=[])).push(i); }
  w3dTreeFill(O,B,m=>w3d.S.add(m)); }
// those that throw a shadow the sun's map reaches (see 22-shadows3d.js)
function w3dTreeCast(inSun){ const W3=w3d.wood, O=w3d.woodS||(w3d.woodS={}); if(!W3) return []; const B={}; for(const id in O) B[id]=[]; for(let i=0;i<W3.n;i++){ if(W3.K[i]&16) continue; const q=i*16; if(!inSun(W3.M[q+12],W3.M[q+13]+0.02,W3.M[q+14],0.05)) continue; const id=(W3.K[i]&15)*4+1; (B[id]||(B[id]=[])).push(i); } w3dTreeFill(O,B); return Object.values(O).filter(m=>m.visible); }
