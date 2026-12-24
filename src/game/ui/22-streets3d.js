/* ---------- what stands along the streets in 3D ----------
   Near the viewer (W3D_Q.det cells; nothing on the light picture) a street has what a street has: hedges and small trees on the
   middle strip of the main roads, flower boxes, benches, bus shelters, vending machines and cabinets on
   the pavement, footbridges over the widest roads, steps and canopies at the doors. Each thing is one small model drawn many
   times over, spaced to stand between the lamps. All of it follows from where the street is, so it is the same on every visit.
   w3d.stE: the streets of the present surroundings as w3dRoadMesh laid them, [edge, class, ax, az, dx, dz, length, from, to, middle strip]. */
const STR_MED=0.0052;      // half the width of the middle strip
function strGeos(){ if(w3d.strG) return w3d.strG; const T=w3d.T, B=w3dBox, at=(g,x,y,z,c,rot)=>{ let m=new T.Matrix4().makeTranslation(x,y,z); if(rot) m=m.multiply(rot); return {g,m,c}; }, RY=a=>new T.Matrix4().makeRotationY(a), RZ=a=>new T.Matrix4().makeRotationZ(a);
  const flower=(a,b2)=>w3dMerge([B(0.022,0.0036,0.0062,0,0.0018,0,0xb7b1a5),B(0.0208,0.0016,0.005,0,0.0042,0,0x4f7d3a),B(0.006,0.0014,0.0036,-0.0066,0.0054,0,a),B(0.006,0.0016,0.0036,0.0002,0.0055,0,b2),B(0.006,0.0014,0.0036,0.0068,0.0054,0,a)]);
  const seat=()=>w3dMerge([B(0.0125,0.0006,0.0034,-0.003,0.0036,0,0x8a6242),B(0.0125,0.0026,0.0005,-0.003,0.0058,0.0018,0x8a6242),B(0.0008,0.0034,0.003,-0.0082,0.0017,0,0x4a4f57),B(0.0008,0.0034,0.003,0.0022,0.0017,0,0x4a4f57),B(0.0032,0.0068,0.0032,0.0085,0.0034,0,0x47604f)]);
  const bus=()=>w3dMerge([B(0.028,0.0007,0.0094,0,0.0202,0,0xe6e9ec),B(0.026,0.0145,0.0004,0,0.0115,0.0042,0x9fb9c6),B(0.0007,0.0145,0.008,-0.0133,0.0115,0.0003,0x9fb9c6),B(0.0014,0.0155,0.0082,0.0133,0.0095,0.0003,0x2b3a4a),B(0.0003,0.012,0.0066,0.0122,0.0098,0.0003,0xf0c95a),B(0.0006,0.02,0.0006,-0.013,0.01,0.004,0x5a6068),B(0.0006,0.02,0.0006,0.013,0.01,0.004,0x5a6068),B(0.017,0.0006,0.0026,-0.002,0.0038,0.0026,0x8a6242),B(0.0006,0.024,0.0006,-0.019,0.012,-0.0028,0x5a6068),B(0.0005,0.0042,0.0042,-0.019,0.0225,-0.0028,0x2f6fae)]);
  const vend=()=>w3dMerge([B(0.0064,0.0148,0.0048,-0.0036,0.0074,0,0xd03a34),B(0.0052,0.0062,0.0003,-0.0036,0.0098,-0.0025,0xe9f1f5),B(0.0064,0.0148,0.0048,0.0036,0.0074,0,0x2f66a8),B(0.0052,0.0062,0.0003,0.0036,0.0098,-0.0025,0xe9f1f5),B(0.0034,0.0066,0.0034,0.0096,0.0033,0,0x8b9199)]);
  const sign=()=>w3dMerge([B(0.0006,0.022,0.0006,-0.008,0.011,-0.002,0x6a7078),B(0.0005,0.0046,0.0044,-0.008,0.0205,-0.002,0x2f6fae),B(0.007,0.0086,0.0032,0.002,0.0043,0.001,0x9fa69c),B(0.0072,0.0005,0.0034,0.002,0.0088,0.001,0x7d847b),B(0.0022,0.0062,0.0022,0.009,0.0031,-0.002,0xc8322a),B(0.003,0.0012,0.003,0.009,0.0068,-0.002,0xc8322a)]);
  const post=()=>w3dMerge([-2,-1,0,1,2].map(k=>B(0.0011,0.0062,0.0011,k*0.0088,0.0031,-0.0035,0x4a4f57)).concat([B(0.03,0.0016,0.005,0,0.0008,0.0015,0x9d978a),B(0.029,0.0046,0.0042,0,0.0036,0.0015,0x44713a)]));
  // a small tree for the middle strip, round or upright
  const tree=()=>w3dMerge([at(new T.CylinderGeometry(0.0007,0.0009,0.012,5,1,true),0,0.006,0,0x6b5440),at(new T.IcosahedronGeometry(0.0062,0),0,0.0165,0,0x639148,new T.Matrix4().makeScale(0.82,1.05,0.82))]);
  // the trees of an avenue: a round crown (plane, camphor), an upright one (gingko, zelkova), a pale small one in leaf of another green; far off, the crown alone
  const crown=(r,x,y,z,c,sx,sy,q)=>at(new T.IcosahedronGeometry(r,q||0),x,y,z,c,new T.Matrix4().makeScale(sx,sy,sx)), trunk=h=>at(new T.CylinderGeometry(0.0008,0.0012,h,4,1,true),0,h/2,0,0x6d5a47);
  const av=[[()=>w3dMerge([trunk(0.02),crown(0.0112,0,0.0285,0,0x5d8a45,1,0.86),crown(0.0076,0.0044,0.0345,0.0022,0x6f9c52,1,0.86)]),()=>w3dMerge([crown(0.0118,0.0005,0.0295,0,0x5f8c46,1,0.98)])],
    [()=>w3dMerge([trunk(0.017),crown(0.0092,0,0.0285,0,0x6e9a48,0.92,1.32),crown(0.0056,-0.001,0.0395,0.001,0x82ab58,0.9,1.1)]),()=>w3dMerge([crown(0.0094,0,0.0295,0,0x739e4c,0.92,1.45)])],
    [()=>w3dMerge([trunk(0.015),crown(0.0088,0.001,0.0225,0,0x7fa65a,1.1,0.8),crown(0.0062,-0.0042,0.0262,-0.002,0x8fb466,1,0.8)]),()=>w3dMerge([crown(0.0092,0,0.0232,0,0x84aa5d,1.12,0.92)])]];
  // doors: a glazed entrance under a canopy; and a flight of steps up to a wider one, with handrails and tubs. The wall is at z 0, the street towards +z
  const door=()=>w3dMerge([B(0.017,0.0165,0.0009,0,0.0083,0.0005,0x2b3a4a),B(0.0006,0.0165,0.0012,0,0.0083,0.0006,0xc9ced4),B(0.022,0.0011,0.0105,0,0.0182,0.0053,0xe3e1da),B(0.019,0.0006,0.008,0,0.0004,0.004,0xa9a49a)]);
  const steps=()=>{ const P=[]; for(let k=0;k<4;k++) P.push(B(0.034+0.0018*(3-k),0.0013,0.0148-k*0.0024,0,0.00065+k*0.0013,(0.0148-k*0.0024)/2,k&1?0xcfcabe:0xc2bcb0)); P.push(B(0.026,0.02,0.0009,0,0.0152,0.0006,0x2b3a4a)); for(const x of [-0.0065,0,0.0065]) P.push(B(0.0006,0.02,0.0013,x,0.0152,0.0007,0xc9ced4)); P.push(B(0.036,0.0016,0.0098,0,0.0266,0.005,0xe8e6df)); for(const x of [-0.0168,0.0168]) P.push(B(0.0011,0.0214,0.0011,x,0.0155,0.0084,0xd6d9dd)); for(const x of [-0.0105,0.0105]){ P.push(B(0.0004,0.0004,0.0085,x,0.0098,0.0108,0x8a9099),B(0.0004,0.0068,0.0004,x,0.0066,0.0146,0x8a9099)); }
    for(const x of [-0.0232,0.0232]) P.push(B(0.006,0.0042,0.006,x,0.0021,0.0085,0xa8a295),B(0.0052,0.0042,0.0052,x,0.0062,0.0085,0x4b7a3c)); return w3dMerge(P); };
  // a footbridge over a main road (x across it), a stair down along the pavement at each end, one each way
  const bridge=()=>{ const h=0.0445, P=[], e=0.099, st=14, run=0.078; P.push(B(2*e+0.012,0.0032,0.0145,0,h,0,0xd8d6cf)); for(const s of [-1,1]){ P.push(B(2*e+0.012,0.0085,0.0006,0,h+0.0055,s*0.0069,0x6f9c8d),B(2*e+0.012,0.0008,0.0011,0,h+0.01,s*0.0069,0xe6e9ec));
      P.push(B(0.0052,h,0.0095,s*(e+0.001),h/2-0.001,0,0xb7b4ac)); for(let k=0;k<st;k++) P.push(B(0.0108,0.0011,run/st*1.15,s*e,h*(1-(k+0.6)/st),s*(0.0072+run*(k+0.5)/st),0xc9c6be));
      const l=Math.hypot(run,h), a=Math.atan2(h,run)*s; for(const x of [-0.0056,0.0056]) P.push({g:w3d.box1,m:new T.Matrix4().makeTranslation(s*e+x,h/2+0.0045,s*(0.0072+run/2)).multiply(new T.Matrix4().makeRotationX(a)).multiply(new T.Matrix4().makeScale(0.0006,0.0075,l)),c:0x6f9c8d}); P.push(B(0.003,h*0.5,0.003,s*e,h*0.25,s*(0.0072+run*0.5),0xb7b4ac)); }
    return w3dMerge(P); };
  const G2={fl0:flower(0xe0567c,0xf2f0e6),fl1:flower(0xe8b53a,0xd9573a),fl2:flower(0x9a6ac8,0xf2f0e6),seat:seat(),bus:bus(),vend:vend(),sign:sign(),post:post(),tree:tree(),door:door(),steps:steps(),bridge:bridge()}; av.forEach((q,k)=>{ G2['av'+k]=q[0](); G2['av'+k+'f']=q[1](); });
  return w3d.strG=G2; }
// what the ground round a block is: 0 left as it is, 1 lawn, 2 planted court, 3 forecourt, 4 car park
const YARD_C=[null,'#8fb06c','#7fa562','#cdc7ba','#8b8d90'];
function yardOf(b){ if(b.sp||b.h*150<12) return 0; const D=G.D[clamp(Math.round(b.y+b.d/2),0,H-1)*W+clamp(Math.round(b.x+b.w/2),0,W-1)]||0; if(D<0.35) return 0; const q=hashInt(Math.round(b.x*40)*7919+Math.round(b.y*40)*104729)>>>4&15; return D>0.7?(q<2?2:q<12?3:q<13?4:0):q<5?1:q<8?2:q<12?3:q<13?4:0; }      /* downtown the shops open onto paving, not onto grass */
/* near: cells the metro stands on; mark: note a height there (the drone and the trees keep clear);
   doors: the buildings that want an entrance, [building, its ground, how grand]. */
function* w3dStreetThings(cx,cy,near,mark,doors,wood){ const T=w3d.T, R=W3D_Q.det, Rn=G.rn, sl=w3dSlicer(); if(!(R>0)||!Rn) return []; const L={}, hedge=[], put=(k,x,z,a,s,y)=>{ (L[k]||(L[k]=[])).push([x,z,a,s||1,y]); }, out=[];
  const free=(x,z)=>!near.has(Math.floor(x*8)*100000+Math.floor(z*8)); let nb=0;
  for(const q of (w3d.stE||[])){ if(sl()){ yield; sl.r(); } const [e,c,ax,az,dx,dz,l,ta,tb,med]=q, mx=ax+dx*l/2, mz=az+dz*l/2; if(dist(mx,mz,cx,cy)>R+l/2) continue; const ang=Math.atan2(dz,dx), D=G.D[clamp(Math.round(mz),0,H-1)*W+clamp(Math.round(mx),0,W-1)]||0, he=hashInt(Math.round(ax*37)*7919+Math.round(az*37)*104729+Math.round(l*50));
    // the middle strip: a clipped hedge along most of it, small trees at even steps
    if(med){ const s0=ta+0.03, s1=l-tb-0.03; for(let s=s0;s<s1;s+=0.3){ const e1=Math.min(s1,s+0.26); if(e1-s<0.05) break; const m=(s+e1)/2; hedge.push([ax+dx*m,az+dz*m,ang,e1-s]); }
      for(let s=s0+0.05;s<s1;s+=0.13){ const h=hashInt(he+Math.round(s*100)); put('tree',ax+dx*s,az+dz*s,(h&63)/10,0.8+(h>>>6&15)/50); } }
    if(c<1||c>3||D<0.1) continue; const hw=ROAD_W[c]/2, SP=c>=3?0.2:c>=2?0.22:0.26, busy=D>0.6;
    // a footbridge half way along a long stretch of a wide, busy road
    if(c===3&&med&&nb<4&&busy&&l-ta-tb>0.62&&(he&3)===0){ const s=(ta+l-tb)/2, x=ax+dx*s, z=az+dz*s; let ok=true; for(const sd of [-1,1]) for(const u of [-0.09,0,0.09]){ const px=x+dx*u-dz*sd*0.099, pz=z+dz*u+dx*sd*0.099; if(!free(px,pz)||w3dOnRoad(px,pz,0.004)) ok=false; } if(!free(x,z)||(w3d.exUp&&w3d.exUp.has(e))) ok=false;
      if(ok){ nb++; put('bridge',x,z,ang+Math.PI/2,1); for(let u=-0.1;u<=0.1;u+=0.05) mark(x-dz*u,z+dx*u,0.062+w3dHt(x,z)); for(const sd of [-1,1]) for(const u of [0,0.05,0.09]) mark(x+dx*u*-sd-dz*sd*0.099,z+dz*u*-sd+dx*sd*0.099,0.05+w3dHt(x,z)); } }
    // an avenue: trees at even steps down both sides, one kind to a street, standing just behind the pavement (which plots keep clear of)
    if(D<1.6){ const kind='av'+(he>>>7)%3, to=hw+0.0055, step=c>=2?0.22:0.26; for(let s=ta+step*0.45;s<l-tb-0.02;s+=step) for(const sd of [1,-1]){ const x=ax+dx*s-dz*to*sd, z=az+dz*s+dx*to*sd, r=dist(x,z,cx,cy); if(r>R||!free(x,z)||w3dOnRoad(x,z,0.003)||waterSD(x,z)<0.09||railDist(x,z)<0.12) continue; const h=hashInt(he+Math.round(s*90)+(sd>0?0:499)); if((h&7)===0) continue;
        put(kind+(r<=4.5?'':'f'),x,z,(h&63)/10,0.86+(h>>>6&15)/45); } }
    // the pavements: one thing at a time, half way between two lamps
    if(D<0.22) continue; const o=hw-0.0072; for(let k=1;k*SP<l-tb-0.03;k++){ const s=k*SP; if(s<ta+0.03) continue; for(const sd of [1,-1]){ const h=hashInt(he+k*131+(sd>0?0:977)), r=h&127; if(r>(busy?92:D>0.4?66:34)) continue;
        const x=ax+dx*s-dz*o*sd, z=az+dz*s+dx*o*sd; const far=dist(x,z,cx,cy); if(far>R||!free(x,z)) continue; const v=h>>>8&31, a=sd>0?ang:ang+Math.PI;
        const kind=c>=2&&v<3?'bus':v<9?'seat':v<12&&busy?'vend':v<15?'sign':v<20&&busy?'post':'fl'+((he>>>4)%3); if(far>4.2&&kind!=='bus') continue; put(kind,x,z,a); } }      /* the small things only where they can be made out */ }
  yield; sl.r();
  // doors on the side of the building towards the nearest street
  for(const [b,gy,grand] of doors){ if(sl()){ yield; sl.r(); }
    // trees on the lawn behind, where nothing stands
    { const y=yardOf(b), ca=Math.cos(b.a||0), sa=Math.sin(b.a||0); if(y===1||y===2) for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){ const h=hashInt(Math.round(b.x*90)+Math.round(b.y*90)*331+u*7+v*3); if((h&3)===0) continue; const lx=u*(b.w/2+0.024)*(v>0?1:0.6+(h>>>4&7)/20), lz=v*(b.d/2+0.024), x=b.x+b.w/2+lx*ca-lz*sa, z=b.y+b.d/2+lx*sa+lz*ca; if(!free(x,z)||w3dOnRoad(x,z,0.014)||waterSD(x,z)<0.09||railDist(x,z)<0.13) continue; let hit=false; bldInRect(x-0.3,z-0.3,x+0.3,z+0.3,o=>{ if(hit) return; const c=Math.cos(o.a||0), n=Math.sin(o.a||0), px=x-o.x-o.w/2, pz=z-o.y-o.d/2; if(Math.abs(px*c+pz*n)<o.w/2+0.012&&Math.abs(-px*n+pz*c)<o.d/2+0.012) hit=true; }); if(!hit) put('av'+(h>>>8)%3+(dist(x,z,cx,cy)<=3.5?'':'f'),x,z,(h&63)/10,0.7+(h>>>12&15)/40); } }
     const x=b.x+b.w/2, z=b.y+b.d/2; if(dist(x,z,cx,cy)>4.6) continue; const h=rnNearEdge(Rn,x,z,0.5); if(!h||Rn.ec[h.e]>3) continue; const ca=Math.cos(b.a||0), sa=Math.sin(b.a||0), vx=h.px-x, vz=h.py-z, u=vx*ca+vz*sa, v=-vx*sa+vz*ca, side=Math.abs(v)/b.d>Math.abs(u)/b.w;      /* which wall the street lies beyond */
    const len=side?b.w:b.d, big=grand&&len>0.09, room=h.d-ROAD_W[Rn.ec[h.e]]/2-(side?b.d:b.w)/2; if(len<0.03||room<(big?0.012:0.004)) continue; const lx=side?0:Math.sign(u)*(b.w/2), lz=side?Math.sign(v)*(b.d/2):0, a=(b.a||0)+(side?(v>0?0:Math.PI):(u>0?-Math.PI/2:Math.PI/2));
    put(big?'steps':'door',x+lx*ca-lz*sa,z+lx*sa+lz*ca,a,1,gy); }
  yield; sl.r();
  const GE=strGeos(), M=new T.Matrix4(), Q=new T.Quaternion(), V=new T.Vector3(), Sc=new T.Vector3(), up=new T.Vector3(0,1,0), mat=w3d.strM||(w3d.strM=new T.MeshStandardMaterial({vertexColors:true,roughness:0.8,side:T.DoubleSide})); mat.userData.keep=true;
  const TK={av0:[5,1,0x6a9a4e],av1:[6,1,0x7aa650],av2:[7,1,0x88b060],av0f:[5,1,0x6a9a4e],av1f:[6,1,0x7aa650],av2f:[7,1,0x88b060],tree:[8,0,0x6a9a4e]}, tc=new T.Color();
  for(const k in L){ const P=L[k]; if(TK[k]){ const [kind,cast,gr]=TK[k]; for(const q of P){ tc.set(gr); const h=hashInt(Math.round(q[0]*400)+Math.round(q[1]*400)*977); tc.offsetHSL(((h&15)/15-0.5)*0.03,0,((h>>>4&15)/15-0.5)*0.07); wood.put(kind,q[0],(q[4]!=null?q[4]:w3dHt(q[0],q[1]))+0.0008,q[1],-q[2],q[3],q[3],tc,cast); } continue; }
    const m=new T.InstancedMesh(GE[k],mat,P.length); P.forEach((q,i)=>{ Q.setFromAxisAngle(up,-q[2]); M.compose(V.set(q[0],(q[4]!=null?q[4]:w3dHt(q[0],q[1]))+0.0008,q[1]),Q,Sc.set(q[3],q[3],q[3])); m.setMatrixAt(i,M); }); m.castShadow=/^(av\d|bus|bridge)$/.test(k);/* small things throw no shadow: drawing them a second time costs more than it shows */ m.receiveShadow=true; out.push(m); }
  if(hedge.length){ const m=new T.InstancedMesh(w3dUnit(),mat.clone(),hedge.length), col=new T.Color(); m.material.vertexColors=false; m.geometry.translate(-0.5,0,-0.5); hedge.forEach((q,i)=>{ Q.setFromAxisAngle(up,-q[2]); M.compose(V.set(q[0],w3dHt(q[0],q[1])+0.0008,q[1]),Q,Sc.set(q[3],0.0056,STR_MED*1.15)); m.setMatrixAt(i,M); m.setColorAt(i,col.set([0x4a7a3a,0x568545,0x42703a][i%3])); }); m.material.userData={}; m.receiveShadow=true; out.push(m); }
  return out; }
