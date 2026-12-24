/* ---------- the round map in the 3D view ----------
   The way the train is heading is up, so what lies to the left of it on the map is on the left of it outside; the map turns under
   the arrow as the line bends, and the mark for north travels round the rim. On it: water, parks, the main roads, every line in
   its colour, the stations. A press switches between the neighbourhood and
   the wider district. The ground under it is painted on a sheet of its own, and again only when the train has moved some way
   or the network has changed; ten times a second (thirty while it turns) that sheet is laid under the arrow, which costs next to nothing. */
Object.assign(T.zh,{wSeats:['车窗','驾驶窗','航拍'],wSub3:['跟在{l}后面飞行','坐在{l}的窗边','站在{l}的驾驶室'],wTo2:'平面地图',wTo3:'立体实景',mm3:'小地图（点一下放大或缩小）',mmN:'北'});
Object.assign(T.en,{wSeats:['Window','Cab','Drone'],wSub3:['Flying along behind {l}','At the window on {l}','In the driver\'s cab of {l}'],wTo2:'Map',wTo3:'City',mm3:'Small map (press to zoom)',mmN:'N'});
Object.assign(T.ja,{wSeats:['車窓','前面展望','空撮'],wSub3:['{l}を空から追いかけています','{l}の窓際に座っています','{l}の運転台にいます'],wTo2:'地図',wTo3:'実景',mm3:'小さな地図（押すと拡大・縮小）',mmN:'北'});
const MM3={R:11,at:0,a:null,key:'',x:0,y:0,sheet:null};
function mm3Sheet(cx,cy,px){ const pad=MM3.R*1.35, s=px/(2*MM3.R), n=Math.ceil(pad*2*s), c=MM3.sheet||(MM3.sheet=document.createElement('canvas')); c.width=c.height=n; const g=c.getContext('2d'), x0=cx-pad, y0=cy-pad, x1=cx+pad, y1=cy+pad;
  g.fillStyle='#eef0ea'; g.fillRect(0,0,n,n); g.setTransform(s,0,0,s,-x0*s,-y0*s); g.lineCap=g.lineJoin='round';
  for(let y=Math.max(0,Math.floor(y0));y<=Math.min(H-1,Math.ceil(y1));y++) for(let x=Math.max(0,Math.floor(x0));x<=Math.min(W-1,Math.ceil(x1));x++){ const i=y*W+x; const col=G.water[i]?'#a9cfe8':G.pk[i]>0.262?'#cfe3bd':G.D[i]>0.35?'#dfddd6':null; if(col){ g.fillStyle=col; g.fillRect(x-0.52,y-0.52,1.04,1.04); } }
  g.strokeStyle='#a9cfe8'; for(const r of (P2.rivers||[])){ g.lineWidth=Math.max(r.w,0.3); g.stroke(r.p); }
  const rn=G.rn; if(rn){ g.strokeStyle='#ffffff'; g.lineWidth=0.2; g.beginPath(); const hid=fcAll().hide; for(const e of rn.ea.keys()){ if(rn.ec[e]<2||hid.has(e)) continue; const a=rn.ea[e], b=rn.eb[e]; if(Math.max(rn.x[a],rn.x[b])<x0||Math.min(rn.x[a],rn.x[b])>x1||Math.max(rn.y[a],rn.y[b])<y0||Math.min(rn.y[a],rn.y[b])>y1) continue; g.moveTo(rn.x[a],rn.y[a]); g.lineTo(rn.x[b],rn.y[b]); } g.stroke(); }
  if(P2.rail){ g.strokeStyle='#8a8f98'; g.lineWidth=1.2/s; g.stroke(P2.rail); }
  for(const L of lines){ if(L.stops.length<2||!L._path) continue; g.strokeStyle=lineColor(L); g.lineWidth=3/s*(px/220+0.5); g.stroke(L._path); }
  const on=new Set(), more=new Set(); for(const L of lines) if(L.stops.length>=2) for(const id of L.stops) (on.has(id)?more:on).add(id);
  for(const st of stations){ if(!on.has(st.id)||st.x<x0||st.x>x1||st.y<y0||st.y>y1) continue; const r=(more.has(st.id)?4.2:2.8)/s*(px/300+0.5); g.beginPath(); g.arc(st.x,st.y,r,0,6.3); g.fillStyle='#fff'; g.fill(); g.lineWidth=r*0.45; g.strokeStyle='#2a3040'; g.stroke(); }
  MM3.x=cx; MM3.y=cy; MM3.s=s; MM3.x0=x0; MM3.y0=y0; }
function mm3Draw(x,z,hx,hz){ const c=$('#mm3'); if(c.hidden){ c.hidden=false; c.title=t('mm3'); MM3.at=0; MM3.a=null; }
  // the turn of the map follows the train a little softly, the short way round
  const now=performance.now(), el=now-MM3.at, to=-Math.PI/2-Math.atan2(hz,hx), off=MM3.a==null?0:Math.atan2(Math.sin(to-MM3.a),Math.cos(to-MM3.a)); if(el<(Math.abs(off)>0.01?32:100)) return; MM3.at=now; MM3.a=MM3.a==null||el>1500?to:MM3.a+off*(1-Math.exp(-el/260)); const A=MM3.a;
  if(!(MM3.css>0)||now-(MM3.cssAt||0)>1000){ MM3.css=c.clientWidth||110; MM3.cssAt=now; } const px=Math.round(MM3.css*Math.min(2,dpr)); if(c.width!==px) c.width=c.height=px;
  const key=netVersion+'|'+px+'|'+MM3.R+'|'+G.seed+'|'+(G.rn?G.rn.ver:0); if(key!==MM3.key||dist(x,z,MM3.x,MM3.y)>MM3.R*0.3){ MM3.key=key; mm3Sheet(x,z,px); }
  const g=c.getContext('2d'), s=MM3.s, m=px/2; g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,px,px); g.translate(m,m); g.rotate(A); g.drawImage(MM3.sheet,(MM3.x0-x)*s,(MM3.y0-z)*s);
  // what the camera sees, as a pale fan, and the train
  const cp=w3d.camPos, ct=w3d.camTgt; if(cp&&ct){ const a=Math.atan2(ct[2]-cp[2],ct[0]-cp[0]), r=px*0.3; g.beginPath(); g.moveTo(0,0); g.arc(0,0,r,a-0.55,a+0.55); g.closePath(); g.fillStyle='rgba(40,90,220,.2)'; g.fill(); }
  g.rotate(Math.atan2(hz,hx)); const k=px/140; g.beginPath(); g.moveTo(9*k,0); g.lineTo(-6*k,5.6*k); g.lineTo(-3*k,0); g.lineTo(-6*k,-5.6*k); g.closePath(); g.fillStyle='#1f57e0'; g.fill(); g.lineWidth=1.7*k; g.strokeStyle='#fff'; g.stroke();
  // north, wherever on the rim it now is; its letter stays upright
  const q=px/150; g.setTransform(1,0,0,1,m,m); g.rotate(A); g.beginPath(); g.moveTo(0,3*q-m); g.lineTo(5.6*q,13*q-m); g.lineTo(-5.6*q,13*q-m); g.closePath(); g.fillStyle='#e0372e'; g.fill(); g.lineWidth=1.6*q; g.lineJoin='round'; g.strokeStyle='#fff'; g.stroke();
  g.setTransform(1,0,0,1,m+Math.sin(A)*(m-21*q),m-Math.cos(A)*(m-21*q)); g.font=`700 ${Math.round(14*q)}px ${FONT()}`; g.textAlign='center'; g.textBaseline='middle'; g.lineWidth=3.4*q; g.strokeText(t('mmN'),0,0); g.fillStyle='#1f2636'; g.fillText(t('mmN'),0,0); }
$('#mm3').addEventListener('click',e=>{ e.stopPropagation(); MM3.R=MM3.R===11?26:11; MM3.at=0; });
