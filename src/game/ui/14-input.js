/* ---------- input ---------- */
const pointers=new Map(); let drag=null, pinch=null;
const rel=e=>{ const r=cvs.getBoundingClientRect(); return [e.clientX-r.left,e.clientY-r.top]; };
// two fingers on the map: what the view is measured from, again whenever which two they are has changed
function pinchFrom(){ if(pointers.size!==2) return; const [a,b]=[...pointers.values()]; pinch={d:Math.max(1,dist(a.x,a.y,b.x,b.y)),s:cam.s,mx:(a.x+b.x)/2,my:(a.y+b.y)/2,cx:cam.x,cy:cam.y}; }
function dropStroke(){ const s=stroke; stroke=null; drag=null; if(s&&s.drawing&&!s.done) netVersion++; }
cvs.addEventListener('pointerdown',e=>{ lastInteract=performance.now();
  if(e.pointerType==='touch'&&!touchMode){ touchMode=true; applyTouchTexts(); }
  try{ cvs.setPointerCapture(e.pointerId); }catch(err){} pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}); const ac=audio(); if(ac&&ac.state==='suspended') ac.resume();
  if(pointers.size>=2){ unpinTip(); pinchFrom(); dropStroke(); return; }      /* (a third finger, or the palm, does nothing of its own) */
  const [sx,sy]=rel(e), [wx,wy]=toWorld(sx,sy), panBtn=e.button===1||e.button===2;
  camAnim=null; drag={sx:e.clientX,sy:e.clientY,cx:cam.x,cy:cam.y,moved:false,btn:e.button,pan:tool!=='build'||panBtn};
  if(tool==='build'&&!panBtn) stroke=beginStroke(wx,wy,e.pointerType,sx,sy);
});
cvs.addEventListener('pointermove',e=>{ lastInteract=performance.now();
  const [mx,my]=rel(e);
  if(pointers.has(e.pointerId)) pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&pointers.size===2){ const [a,b]=[...pointers.values()]; cam.s=clamp(pinch.s*dist(a.x,a.y,b.x,b.y)/pinch.d,minS(),28);
    cam.x=pinch.cx-((a.x+b.x)/2-pinch.mx)/cam.s; cam.y=pinch.cy-((a.y+b.y)/2-pinch.my)/cam.s; clampCam(); return; }
  if(drag){
    const dx=e.clientX-drag.sx, dy=e.clientY-drag.sy;
    if(!drag.moved&&Math.hypot(dx,dy)>5){ drag.moved=true; $('#tip').hidden=true; tipPinned=false;
      if(stroke){ if(stroke.invalid) stroke.wet=true; else stroke.drawing=true; }      /* begun on the water: the line starts where the finger first reaches land (see below) */
      if(drag.pan) cvs.classList.add('dragging'); }
    if(drag.moved&&drag.pan){ if(watch.on) watch.user=performance.now(); cam.x=drag.cx-dx/cam.s; cam.y=drag.cy-dy/cam.s; clampCam(); return; }
    if(stroke&&stroke.wet){ const [wx,wy]=toWorld(mx,my); if(isLand(wx,wy)&&!stationAt(wx,wy)){ const s2=beginStroke(wx,wy,stroke.type,mx,my); if(!s2.invalid){ s2.drawing=true; stroke=s2; } } return; }
    if(stroke&&stroke.drawing) strokeMove(mx,my,false);
  }
  if(e.pointerType==='touch') return;      /* a finger does not hover: what it touched is shown when it lifts (endPtr) */
  // watching on the map: the pointer says what a click would do (board the train under it, or put a train on the line there)
  if(watch.on){ const el=$('#tip'), k=watch.view!=='3d'&&!drag?watchHit(...toWorld(mx,my)):null; cvs.classList.toggle('w-train',k==='train'); cvs.classList.toggle('w-place',k==='line');
    if(k&&!touchMode){ setHTML(el,`<div class="f" style="background:none;font-size:12.5px;color:var(--ink)">${t(k==='train'?'wTipTrain':'wTipPlace')}</div>`); el.hidden=false; const w=el.offsetWidth,h=el.offsetHeight; el.style.left=clamp(mx+16,8,vw-w-8)+'px'; el.style.top=clamp(my-h-12,8,vh-h-8)+'px'; } else el.hidden=true; return; }
  const ph=(stroke&&stroke.drawing)?null:pinAt(mx,my); if(ph!==pinHover){ pinHover=ph; markHot(); }
  if(pinHover!=null){ const o=lastSugg[pinHover], el=$('#tip'); setHTML(el,`<div class="f" style="text-align:left;background:none;font-size:12.5px;color:var(--ink)">${o.text}<br><span style="color:var(--ink-3)">${o.how}</span></div>`); el.hidden=false; const w=el.offsetWidth,h=el.offsetHeight; el.style.left=clamp(mx+16,8,vw-w-8)+'px'; el.style.top=clamp(my-h-12,8,vh-h-8)+'px'; hoverWorld=toWorld(mx,my); return; }
  hoverWorld=toWorld(mx,my); hover=stationAt(...hoverWorld); hoverRail=!hover&&!stroke?railAt(mx,my):null; hoverFlow=(heatMode==='demand'&&!stroke&&!hover&&!hoverRail)?flowAt(...hoverWorld):null; showTip(mx,my);
});
const endPtr=e=>{
  pointers.delete(e.pointerId); cvs.classList.remove('dragging');
  if(pinch){ if(pointers.size<2) pinch=null; else pinchFrom(); drag=null; return; }
  if(e.type==='pointercancel'){ dropStroke(); return; }      /* the system took the touch away (a gesture of its own, a call): that is not a tap */
  const [sx,sy]=rel(e), [wx,wy]=toWorld(sx,sy);
  if(watch.on){ if(drag&&!drag.moved) watchTap(wx,wy); drag=null; return; }
  if(stroke&&stroke.wet){ toast(whyNot(...stroke.at)); stroke=null; drag=null; return; }      /* a drag that never left the water */
  /* a tap on a suggestion's number shows that suggestion, except where the selected line can make an interchange: the
     number for a missing interchange sits right on the crossing, and a tap there (the way to add it on a touch screen) must add it */
  const xferHere=()=>{ if(!lineById(activeLineId)) return false; const hw=hoverWorld; hoverWorld=[wx,wy]; const sn=snapTarget(); hoverWorld=hw; return !!sn&&sn.kind==='xfer'; };
  if(stroke&&!stroke.drawing&&drag&&!drag.moved&&pinAt(sx,sy)!=null&&!xferHere()){ stroke=null; focusSuggestion(lastSugg[pinAt(sx,sy)]); drag=null; return; }
  if(stroke){ if(stroke.drawing) endStroke(); else { stroke=null; if(drag&&!drag.moved){ const Lh=lineAt(wx,wy), SLc=lineById(activeLineId); hoverWorld=[wx,wy];
        if(SLc&&SLc.stops.length>=2&&(Lh===SLc||(snapTarget()&&snapTarget().kind==='xfer'))) spaceInsert();      /* a tap at a crossing makes the interchange, whichever of the two lines it lands nearer */
        else if(Lh&&Lh.id!==activeLineId&&!stationAt(wx,wy)) selectLine(Lh); else buildClick(wx,wy); } } drag=null; return; }
  if(drag&&!drag.moved&&drag.btn===0&&pinAt(sx,sy)!=null){ focusSuggestion(lastSugg[pinAt(sx,sy)]); drag=null; return; }
  if(drag&&!drag.moved&&tool==='pan'&&e.pointerType==='touch'){   // double-tap zooms in where you tapped
    const now=performance.now(), lt=endPtr.lastTap; endPtr.lastTap={t:now,x:sx,y:sy};
    if(lt&&now-lt.t<320&&dist(lt.x,lt.y,sx,sy)<30){ endPtr.lastTap=null; const s1=Math.min(28,cam.s*1.9); camAnim={x0:cam.x,y0:cam.y,s0:cam.s,x1:wx+(cam.x-wx)*cam.s/s1,y1:wy+(cam.y-wy)*cam.s/s1,s1,t0:now,dur:320}; drag=null; return; } }
  if(drag&&!drag.moved){
    if(drag.btn===2){ if(tool==='build') finishLine(); }
    else if(tool==='erase') eraseClick(wx,wy);
    else if(tool==='pan'&&heatMode==='demand'&&!(e.pointerType==='touch'?stationAtTap(wx,wy):stationAt(wx,wy))&&flowAt(wx,wy)){ const f=flowAt(wx,wy); focusSuggestion({type:'corr',...f}); if(e.pointerType==='touch'){ hover=null; hoverFlow=f; pinTip(sx,sy); } }
    else if(tool==='pan'){ const sh=e.pointerType==='touch'?stationAtTap(wx,wy):stationAt(wx,wy); if(e.pointerType==='touch'){ const rf=sh?null:railAt(sx,sy,true); if(sh||rf){ hover=sh; hoverRail=rf; hoverFlow=null; pinTip(sx,sy); } else unpinTip(); } const L=lineAt(wx,wy)||(sh&&lines.find(l=>l.stops.includes(sh.id)&&l.stops.length>=2)); if(L) selectLine(L); else if(activeLineId){ activeLineId=null; renderLines(); updateBuildHint(); } }
  }
  drag=null;
};
cvs.addEventListener('pointerup',endPtr); cvs.addEventListener('pointercancel',endPtr);
// a tap anywhere else (the panel, the toolbar) puts a pinned station card away too
document.addEventListener('pointerdown',e=>{ if(tipPinned&&e.target!==cvs) unpinTip(); },true);
cvs.addEventListener('pointerleave',e=>{ if(e.pointerType==='touch'&&tipPinned) return;      /* a finger lifting off also 'leaves' the canvas: the card it pinned stays */
  if(!stroke){ hoverWorld=null; hover=null; hoverRail=null; } $('#tip').hidden=true; });
cvs.addEventListener('contextmenu',e=>e.preventDefault());
cvs.addEventListener('wheel',e=>{ lastInteract=performance.now(); if(watch.on) watch.user=performance.now();
  e.preventDefault(); camAnim=null; const [mx,my]=rel(e), [wx,wy]=toWorld(mx,my);
  cam.s=clamp(cam.s*Math.exp(-e.deltaY*0.0015),minS(),28); cam.x=wx-(mx-vw/2)/cam.s; cam.y=wy-(my-vh/2)/cam.s; clampCam();
  if(stroke&&stroke.drawing) strokeMove(stroke.sx,stroke.sy,true);
},{passive:false});
/* Railway stations: a card says whether the metro reaches it and how many change trains there, or how to link it. */
let hoverRail=null;
function railAt(mx,my,touch){ if(!G||!G.fac||!G.fac.station) return null; const R=touch?22:13; let best=null, bd=R;
  for(const [f,pt,nmo] of [[G.fac.station,G.fac.station,{k:'rail'}],...(G.fac2||[]).filter(f=>f.t==='rail').map(f=>[f,facPoint(f),facName(f)])]){
    if(!inB(f.x,f.y,0)) continue; const [x,y]=toScreen(pt.x,pt.y-1.8), d=dist(x,y-12,mx,my); if(d<bd){ bd=d; best={f,nmo}; } }
  return best; }
function railTipHTML(o){ const RL=railNet(), i=RL.findIndex(r=>dist(r.x,r.y,o.f.x,o.f.y)<2), linked=i>=0&&railLinkedAt(o.f.x,o.f.y);
  const n=linked&&sim&&sim.railX&&RL===runSim.rail?sim.railX[i]||0:0;
  const txt=RL.length<2?t('railTipAlone'):!linked?t('railTipNone'):(n>=50?t('railTipLinked',{n:`<b>${fmtN(n)}</b>`}):t('tipRailCan'))+(linked&&(runSim.railC||0)>=8?'<br>'+t('railTipFull'):'');
  return `<div class="n" style="font-size:15px;letter-spacing:.04em">${nm(o.nmo)}</div><div class="f">${txt}</div>`; }
function showTip(mx,my){
  const el=$('#tip');
  if(!hover&&hoverFlow&&!(stroke&&stroke.drawing)){ setHTML(el,flowTipHTML(hoverFlow)); el.hidden=false; const w=el.offsetWidth,h=el.offsetHeight; el.style.left=clamp(mx+16,8,vw-w-8)+'px'; el.style.top=clamp(my-h-12,8,vh-h-8)+'px'; return; }
  if(!hover&&hoverRail&&!(stroke&&stroke.drawing)){ setHTML(el,railTipHTML(hoverRail)); el.hidden=false; const w=el.offsetWidth,h=el.offsetHeight; el.style.left=clamp(mx+16,8,vw-w-8)+'px'; el.style.top=clamp(my-h-12,8,vh-h-8)+'px'; return; }
  if(!hover||(stroke&&stroke.drawing)){ el.hidden=true; return; }
  const at=lines.filter(L=>L.stops.includes(hover.id)&&L.stops.length>=2), ls=at.filter(L=>!L.br||at.find(M=>lineKey(M)===L.br)===L), b=sim&&sim.stBoard[hover.id]!=null?sim.stBoard[hover.id]:0;
  setHTML(el,`<div class="n">${nm(hover.name)}</div><div class="lines-of">${ls.map(L=>`<span><i class="swatch" style="background:${lineColor(L)}"></i><span class="lnum">${L.num}</span></span>`).join('')}</div><div class="f">${ls.length>1?t('transfer')+'  ':''}${t('entries',{x:`<b>${fmtN(b)}</b>`})}<br>${t('catch',{n:`<b>${fmtN(catchment(hover))}</b>`})}${at.filter(L=>L.br&&L.stops[0]===hover.id).map(L=>'<br>'+t('tipBranch',{s:`<b>${nm(stById(L.stops[L.stops.length-1]).name)}</b>`})).join('')}${ls.length?'<br>'+t('todTip',{g:`<b>${t('todGrade')[todGrade(hover.tod)]}</b>`,p:Math.round(Math.min(1,(hover.tod||0)/1.6)*100)}):''}${ls.length&&railLinkedSt(hover)?'<div class="rl"><i></i>'+((sim&&sim.stRail&&sim.stRail[hover.id]||0)>=50?t('tipRailX',{n:`<b>${fmtN(sim.stRail[hover.id])}</b>`}):t('tipRailCan'))+'</div>':''}${(()=>{ /* which trains of each line call here: one row a line, so nobody reads a line that has no faster trains as one that passes by */
    if(!ls.length) return ''; const nmS=t('svcShort');      /* shown at every station a line serves, even where all of them run all-stations trains only */
    const rows=ls.map(L=>{ const top=L.svc&&L.xs?L.xs.length:0, k=top?svcOf(L,hover.id):0;
      const txt=!top?t('svcAllOnly'):nmS.slice(0,k+1).join('·')+(k<top?' '+t('svcSkip',{s:nmS.slice(k+1,top+1).join('·')}):'');
      return `<div class="sv"><span class="lnum">${L.num}</span>${txt}</div>`; });
    return `<div class="svh">${t('svcStops')}</div>${rows.join('')}`; })()}</div>`);
  el.hidden=false; const w=el.offsetWidth, h=el.offsetHeight; el.style.left=clamp(mx+16,8,vw-w-8)+'px'; el.style.top=clamp(my-h-12,8,vh-h-8)+'px';
}
// a window open over the map has the keys to itself: Escape closes it, and nothing happens to the city behind it
const MODALS=[['#svModal',()=>svClose()],['#setModal'],['#achModal'],['#exportModal',()=>exClose()],['#report'],['#ncModal']];
window.addEventListener('keydown',e=>{
  if(!$('#moreWrap').hidden) return;      /* (the sheet of further buttons closes itself, see 30-more) */
  { const m=MODALS.find(([id])=>{ const el=$(id); return !el.hidden&&!el._hideT; }); if(m){ if(e.key==='Escape'&&!e.isComposing){ if(m[1]) m[1](); else showHide($(m[0]),false); } return; } }
  if(e.target.closest&&e.target.closest('input,textarea')) return;
  if(watch.on&&watch.view==='3d'&&!watch.win&&w3d.ready&&!e.ctrlKey&&!e.metaKey&&!e.altKey){ const k=e.key.toLowerCase(); if('wasd'.includes(k)&&k.length===1){ e.preventDefault(); if(!w3d.uv) w3dUvReset(); w3d.uv.keys.add(k); return; } if(k==='r'){ w3dUvReset(); return; } }
  if(watch.on){ if(e.key==='Escape'||e.key==='v'||e.key==='V'){ setWatch(false); return; } if(e.key==='n'||e.key==='N'){ nextSubject(); return; } if(e.key===' '||e.code==='Space'){ e.preventDefault(); togglePlay(); } return; }
  if((e.key==='v'||e.key==='V')&&!e.ctrlKey&&!e.metaKey){ setWatch(true); return; }
  if(e.key===' '||e.code==='Space'){ e.preventDefault(); if(e.repeat) return; if(stroke&&stroke.drawing) strokePlace(stroke.pen[0],stroke.pen[1]); else if(tool!=='erase') spaceInsert(); return; }
  if((e.key==='a'||e.key==='A')&&!e.ctrlKey&&!e.metaKey){ setAssist(!assistOn); return; }
  if(e.key==='Tab'&&assistOn&&assist.top.length&&!(stroke&&stroke.drawing)){ e.preventDefault(); assist.focus=(assist.focus+(e.shiftKey?assist.top.length-1:1))%assist.top.length; aLabAt=performance.now(); aLabOnly=assist.focus; renderAssist(); return; }
  if(e.key==='Enter'&&assistOn&&assist.top.length&&!(stroke&&stroke.drawing)&&!(e.target.closest&&e.target.closest('button,.line-item'))){ e.preventDefault(); adoptAssist(); return; }
  if(e.key==='['){ cycleLine(-1); return; } if(e.key===']'){ cycleLine(1); return; }
  if((e.ctrlKey||e.metaKey)&&(e.key.toLowerCase()==='y'||(e.shiftKey&&e.key.toLowerCase()==='z'))){ e.preventDefault(); redo(); return; }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){ e.preventDefault(); undo(); return; }
  if(e.key==='1') setTool('pan'); else if(e.key==='2') setTool('build'); else if(e.key==='3') setTool('erase');
  else if(e.key==='p'||e.key==='P') togglePlay();
  else if((e.key==='e'||e.key==='E')&&!e.ctrlKey&&!e.metaKey){ const L=lineById(activeLineId); if(L&&L.stops.length>=2&&!isParked(L)) cycleSvc(L); else toast(t('toastSelectFirstE')); }      /* faster trains on the selected line (the hint and the suggestions say so) */
  else if(e.key==='Escape'){ if(activeLineId) finishLine(); else setTool('pan'); }
});

window.addEventListener('keyup',e=>{ if(typeof w3d!=='undefined'&&w3d.uv) w3d.uv.keys.delete(e.key.toLowerCase()); });
window.addEventListener('blur',()=>{ if(typeof w3d!=='undefined'&&w3d.uv) w3d.uv.keys.clear(); });
