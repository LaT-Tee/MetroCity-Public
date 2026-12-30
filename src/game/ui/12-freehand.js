/* ---------- freehand drawing ---------- */
// what a stretch drawn out of a station carries on (a line that ends there, the one in hand first), or else becomes a branch of
function strokeBase(st){ const act=lineById(activeLineId); if(act&&(isEnd(act,st.id)&&!forceNew||act.stops.length===0)) return {L:act,br:null};
  const L=forceNew?null:lines.find(l=>l.stops.length>=2&&isEnd(l,st.id))||null; return {L,br:L?null:brFrom(st)}; }
function beginStroke(wx,wy,type,sx,sy){
  const hit=stationAt(wx,wy); let L=null, br=null, from=null;
  const act=lineById(activeLineId);
  if(hit){ ({L,br}=strokeBase(hit)); from=hit; }
  else {
    if(!isLand(wx,wy)) return {invalid:true,drawing:false,at:[wx,wy]};
    from={x:wx,y:wy,isNew:true};
    if(act&&act.stops.length===0) L=act;
  }
  if(L&&L.loop) L=null;
  return {L,br,from,raw:[],pen:[wx,wy],drawing:false,type,sx,sy,lastMove:performance.now(),held:false,undoPushed:false,
    needReverse:!!(L&&L.stops.length>1&&L.stops[0]===from.id)};
}
function strokePlace(wx,wy){
  const s=stroke; if(!s||!s.from) return false;
  const hit=stationAt(wx,wy);
  const target=hit||(isLand(wx,wy)?{x:wx,y:wy,isNew:true}:null);
  if(!target){ toast(whyNot(wx,wy)); return false; }
  if(hit&&!s.from.isNew&&hit.id===s.from.id) return false;
  const path=smoothPath(s.raw,s.from,target);
  if(plen(path)<1.2) return false;
  let L=s.L;
  // closing a loop: from one end of a line back to its other end. The line is found from both ends, so it works even when the
  // start station is also the end of another line, and a release just beside the far end still counts (busy interchanges)
  if(!s.from.isNew){ const r=Math.max(1.4,13/cam.s)*1.6, cands=lines.filter(M=>!M.br&&M.stops.length>=3&&isEnd(M,s.from.id));
    if(L&&cands.includes(L)){ cands.splice(cands.indexOf(L),1); cands.unshift(L); }
    for(const M of cands){ const farId=M.stops[0]===s.from.id?M.stops[M.stops.length-1]:M.stops[0], fs=stById(farId); if(!fs||farId===s.from.id) continue;
      const df=dist(fs.x,fs.y,wx,wy);
      if((hit&&hit.id===farId)||(df<=r&&(!hit||df<dist(hit.x,hit.y,wx,wy)+1.2))){
        pushUndo(); if(M.stops[0]===s.from.id) reverseLine(M); s.L=M; s.needReverse=false;
        M.paths.push(smoothPath(s.raw,s.from,fs)); M.loop=true; s.done=true; activeLineId=M.id; changed(); toast(t('toastLoop',{l:lineName(M)})); SFX.line(); updateBuildHint(); return true; } } }
  if(hit&&L&&L.stops.includes(hit.id)){
    toast(t('toastOnLine')); return false;
  }
  if(!L&&!s.br&&activeLineCount()>=MAX_LINES){ toast(t('toastMax',{n:MAX_LINES})); return false; }
  pushUndo(); if(!L){ L=brBegin(s.from); s.L=L; }
  activeLineId=L.id; forceNew=false;
  if(L.stops.length===0){ const st0=s.from.isNew?newStation(s.from.x,s.from.y):s.from; L.stops.push(st0.id); if(s.from.isNew){ s.newStart=st0; path[0]=[st0.x,st0.y]; } s.from=st0; }      /* (a station put down at the water's edge stands a little further ashore: the line goes to where it stands) */
  else if(s.needReverse){ reverseLine(L); s.needReverse=false; }
  const st1=target.isNew?newStation(target.x,target.y):hit; if(target.isNew) path[path.length-1]=[st1.x,st1.y];
  L.stops.push(st1.id); L.paths.push(path);
  if(s.newStart){ joinCrossing(s.newStart,L); s.newStart=null; }
  const jn=target.isNew?joinCrossing(st1,L):[], xs=crossInterchange(L,L.paths.length-1); (jn.length||xs.length||!target.isNew)?SFX.xfer():SFX.station();
  if(xs.length){ const x=xs[xs.length-1]; const ls=lineNames(lines.filter(M=>M.stops.includes(x.id)&&M.stops.length>=2)); if(ls.length>1) toast(t('toastXfer',{s:nm(x.name),ls:ls.join(t('sep'))})); const now=performance.now(); xs.forEach((o,k)=>floats.push({x:o.x,y:o.y,txt:nm(o.name),t0:now+k*200,big:true})); }
  s.from=st1; s.raw=[];
  changed(); updateBuildHint();
  return true;
}
function strokeFrame(dt,ts){
  const s=stroke, edge=44; let vx=0, vy=0;
  if(s.sx<edge) vx=-(edge-s.sx)/edge; else if(s.sx>vw-edge) vx=(s.sx-(vw-edge))/edge;
  if(s.sy<edge) vy=-(edge-s.sy)/edge; else if(s.sy>vh-edge) vy=(s.sy-(vh-edge))/edge;
  if(vx||vy){ cam.x+=vx*520*dt/cam.s; cam.y+=vy*520*dt/cam.s; clampCam(); strokeMove(s.sx,s.sy,true); }
  if(s.type==='touch'&&!s.held&&ts-s.lastMove>650&&!s.done){ s.held=true; strokePlace(s.pen[0],s.pen[1]); }
}
function strokeMove(sx,sy,auto){
  const s=stroke; const [wx,wy]=toWorld(sx,sy); s.sx=sx; s.sy=sy; s.pen=[wx,wy];
  const l=s.raw.length?s.raw[s.raw.length-1]:[s.from.x,s.from.y];
  if(dist(wx,wy,l[0],l[1])>=0.35){ s.raw.push([wx,wy]); if(!auto){ s.lastMove=performance.now(); s.held=false; } }
}
function endStroke(){
  const s=stroke; stroke=null; if(!s||!s.drawing||s.done) return;
  const len=plen([[s.from.x,s.from.y],...s.raw]);
  if(len>=1.5) { stroke=s; strokePlace(s.pen[0],s.pen[1]); stroke=null; }
  const L=s.L; if(L&&L.stops.length>=2&&!L.loop){ toast(L.br&&s.br?t('toastBranch',{l:lineName(L),s:nm(stById(L.stops[0]).name)}):t('toastBuilt',{l:lineName(L),n:L.stops.length})); SFX.line(); }
}
