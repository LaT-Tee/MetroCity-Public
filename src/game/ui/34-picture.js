/* ---------- a closer look at the exported map ----------
   Zooming the page itself makes the browser keep the whole enlarged picture in memory, which a phone may not survive. Here
   the enlarged part is drawn on a canvas no bigger than the window it is seen through, so looking closer costs nothing more.
   Unzoomed, the plain picture shows, so it can still be saved with a long press or the right button. */
const EXV={z:1,x:0.5,y:0.5,raf:0,p:new Map(),pin:null};      // z: times the fitted size; x, y: the point of the picture in the middle
function exvBox(){ const im=$('#exImg'), w=im.clientWidth, h=im.clientHeight, iw=im.naturalWidth||1, ih=im.naturalHeight||1, f=Math.min(w/iw,h/ih); return {w,h,iw,ih,f}; }
function exvStop(){ EXV.z=1; EXV.x=EXV.y=0.5; EXV.p.clear(); EXV.pin=null; const c=$('#exCv'); c.hidden=true; c.width=c.height=0; $('#exView').classList.remove('in'); $('#exZoom').hidden=true; }
function exvSet(z,x,y){ const b=exvBox(), max=Math.max(4,2/(b.f*Math.min(devicePixelRatio||1,2))); EXV.z=clamp(z,1,max); const hw=Math.min(0.5,b.w/(2*b.iw*b.f*EXV.z)), hh=Math.min(0.5,b.h/(2*b.ih*b.f*EXV.z)); EXV.x=clamp(x,hw,1-hw); EXV.y=clamp(y,hh,1-hh);
  $('#exView').classList.toggle('in',EXV.z>1.001); if(!EXV.raf) EXV.raf=requestAnimationFrame(()=>{ EXV.raf=0; exvDraw(); }); }
function exvDraw(){ const c=$('#exCv'), im=$('#exImg'); if(!im.naturalWidth||EXV.z<=1.001){ if(!c.hidden){ c.hidden=true; c.width=c.height=0; } return; }
  const b=exvBox(), d=Math.min(devicePixelRatio||1,2), cw=Math.round(b.w*d), ch=Math.round(b.h*d); if(c.width!==cw||c.height!==ch){ c.width=cw; c.height=ch; } c.style.cssText=`left:${im.offsetLeft}px;top:${im.offsetTop}px;width:${im.offsetWidth}px;height:${im.offsetHeight}px`; c.hidden=false;
  const g=c.getContext('2d'), s=b.f*EXV.z*d, vw2=cw/s, vh2=ch/s, x0=EXV.x*b.iw-vw2/2, y0=EXV.y*b.ih-vh2/2, sx=Math.max(0,x0), sy=Math.max(0,y0), ex=Math.min(b.iw,x0+vw2), ey=Math.min(b.ih,y0+vh2);
  g.fillStyle='#eef7fc'; g.fillRect(0,0,cw,ch); g.imageSmoothingQuality='high'; g.drawImage(im,sx,sy,ex-sx,ey-sy,(sx-x0)*s,(sy-y0)*s,(ex-sx)*s,(ey-sy)*s); }
// zoom to z keeping the point under the finger or the pointer (page coordinates) where it is
function exvAt(z,px,py){ const r=$('#exImg').getBoundingClientRect(), b=exvBox(), z0=EXV.z, dx=px-(r.left+r.width/2), dy=py-(r.top+r.height/2), u=EXV.x+dx/(b.iw*b.f*z0), v=EXV.y+dy/(b.ih*b.f*z0); const max=Math.max(4,2/(b.f*Math.min(devicePixelRatio||1,2))); z=clamp(z,1,max); exvSet(z,u-dx/(b.iw*b.f*z),v-dy/(b.ih*b.f*z)); }
{ const v=$('#exView'), im=$('#exImg');
  im.addEventListener('load',()=>{ $('#exZoom').hidden=false; for(const b of $('#exZoom').children) b.setAttribute('aria-label',t(b.dataset.z==='in'?'zoomIn':'zoomOut')); });
  im.addEventListener('dragstart',e=>e.preventDefault());
  v.addEventListener('wheel',e=>{ if(!im.naturalWidth) return; e.preventDefault(); exvAt(EXV.z*Math.exp(-e.deltaY*(e.ctrlKey?0.01:0.0016)),e.clientX,e.clientY); },{passive:false});
  v.addEventListener('dblclick',e=>{ if(!im.naturalWidth||e.target.closest('.ex-zoom')) return; e.preventDefault(); if(EXV.z>1.01) exvSet(1,0.5,0.5); else exvAt(3,e.clientX,e.clientY); });
  v.addEventListener('pointerdown',e=>{ if(!im.naturalWidth||e.target.closest('.ex-zoom')||(e.pointerType==='mouse'&&e.button)) return; EXV.p.set(e.pointerId,[e.clientX,e.clientY]); if(EXV.z>1.001) try{ v.setPointerCapture(e.pointerId); }catch(x){} EXV.pin=null; });
  v.addEventListener('pointermove',e=>{ const q=EXV.p.get(e.pointerId); if(!q) return; const P=EXV.p, b=exvBox(), o=[...P.values()];
    if(P.size===2){ const [a,c]=o, d0=Math.hypot(a[0]-c[0],a[1]-c[1]), m0=[(a[0]+c[0])/2,(a[1]+c[1])/2]; q[0]=e.clientX; q[1]=e.clientY; const d1=Math.hypot(a[0]-c[0],a[1]-c[1]), m1=[(a[0]+c[0])/2,(a[1]+c[1])/2], k=b.f*EXV.z; EXV.x-=(m1[0]-m0[0])/(b.iw*k); EXV.y-=(m1[1]-m0[1])/(b.ih*k); exvAt(EXV.z*d1/Math.max(20,d0),m1[0],m1[1]); return; }
    if(P.size===1&&EXV.z>1.001){ const k=b.f*EXV.z; exvSet(EXV.z,EXV.x-(e.clientX-q[0])/(b.iw*k),EXV.y-(e.clientY-q[1])/(b.ih*k)); } q[0]=e.clientX; q[1]=e.clientY; });
  const up=e=>{ EXV.p.delete(e.pointerId); }; v.addEventListener('pointerup',up); v.addEventListener('pointercancel',up);
  $('#exZoom').addEventListener('click',e=>{ const b=e.target.closest('button'); if(b) exvSet(EXV.z*(b.dataset.z==='in'?1.6:1/1.6),EXV.x,EXV.y); });
  // Safari's own page zoom, inside this window only
  for(const k of ['gesturestart','gesturechange']) $('#exportModal').addEventListener(k,e=>e.preventDefault(),{passive:false});
  addEventListener('resize',()=>{ if(!$('#exportModal').hidden&&EXV.z>1.001) exvSet(EXV.z,EXV.x,EXV.y); }); }
