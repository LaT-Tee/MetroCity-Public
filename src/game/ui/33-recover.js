/* ---------- when something breaks, the game picks itself up ----------
   Three things can go wrong, each with its own way back:
   - a mistake in one frame: the next frame is asked for regardless (09-frame-loop); if mistakes keep coming, the part at
     fault is set up afresh, and only then the page is loaded again, with the city as saved;
   - the graphics card drops the 3D view (short of memory, a driver restart, a phone that put the tab to sleep): the view is
     built again where the viewer was, one step lighter if it happens again, and after that the flat map takes over;
   - the browser throws the whole page away: the next visit knows (liveMark), opens the same city, and goes back to the 3D
     view with a lighter picture, or makes the exported map smaller. */
Object.assign(T.zh,{w3dBack:'3D 画面中断，正在自动恢复…',w3dGave:'这台设备跑 3D 有些吃力，先回到地图视角',crashBack:'刚才意外中断，城市已自动恢复',crash3d:'刚才意外中断，已自动恢复并降低一档画质',crashEx:'刚才意外中断，城市已自动恢复，导出图会小一些',saveBad:'旧存档无法读取，已另存备份并新建城市',saveBak:'最新的存档损坏，已恢复上一份',saveNewer:'存档来自更新的版本，已为你保留，游戏更新后会自动恢复',exFail:'这台设备的内存不够画这张图，请关掉其他标签页后再试',zoomIn:'放大',zoomOut:'缩小'});
Object.assign(T.en,{w3dBack:'The 3D view was interrupted, restoring it…',w3dGave:'3D is too much for this device right now, back to the map',crashBack:'The game was interrupted; your city has been restored',crash3d:'The game was interrupted; restored with a lighter 3D picture',crashEx:'The game was interrupted; your city is back, and exports will be smaller',saveBad:'The old save could not be read; a copy was kept and a new city started',saveBak:'The latest save was damaged; the one before it was opened',saveNewer:'Your save is from a newer version. It is kept and will come back once the game is updated',exFail:'Not enough memory to draw this map. Close some other tabs and try again',zoomIn:'Zoom in',zoomOut:'Zoom out'});
Object.assign(T.ja,{w3dBack:'3D 表示が中断しました。自動で復旧しています…',w3dGave:'この端末では 3D が重いため、地図表示に戻します',crashBack:'中断がありましたが、街は自動で復元されました',crash3d:'中断がありましたが、画質を一段下げて復元しました',crashEx:'中断がありましたが、街は復元されました。書き出す画像は小さめになります',saveBad:'以前のセーブを読めないため、控えを残して新しい街を始めました',saveBak:'最新のセーブが壊れていたため、一つ前のセーブを開きました',saveNewer:'新しい版のセーブです。保管してあり、ゲームが更新されると自動で戻ります',exFail:'メモリが足りず描けませんでした。ほかのタブを閉じてもう一度お試しください',zoomIn:'拡大',zoomOut:'縮小'});

// ---- what the page is doing that might be too much for it ('3d', 'ex'), noted where it survives the page. It is wiped on every
// orderly way out, and while the page is out of sight (a phone may drop a hidden tab whenever it likes: that is no crash)
let liveK=null;
function liveWrite(k){ try{ if(k) localStorage.setItem('mc-live',k); else localStorage.removeItem('mc-live'); }catch(e){} }
function liveMark(k){ liveK=k; if(!document.hidden) liveWrite(k); }
const liveWas=(()=>{ try{ const k=localStorage.getItem('mc-live'); localStorage.removeItem('mc-live'); return k; }catch(e){ return null; } })();
document.addEventListener('visibilitychange',()=>{ liveWrite(document.hidden?null:liveK); if(!document.hidden&&w3d.backWait){ w3d.backWait=false; w3dAgain(0); } });
addEventListener('pagehide',()=>liveWrite(null)); addEventListener('pageshow',e=>{ if(e.persisted) liveWrite(liveK); });

// ---- the 3D view: everything it holds is let go at once (its graphics context included); what stays is where the viewer was
const W3D_KEEP=['T','uv','tod','tt','cc','ctlHint','camPos','camTgt','active','lastSg','todFix','look','noMove','noChunk','forceVr','fails','idleT','backT','backWait'];
function w3dRelease(){ const R=w3d.R; if(!R||w3d.loading) return; for(const k of Object.keys(w3d)) if(!W3D_KEEP.includes(k)) delete w3d[k];
  Object.assign(w3d,{ready:false,loading:false,sig:'',bc:null,labels:[],objs:[],local:[],gnd:[],trash:[],lj:null,gj:null}); bldFreeze=false;
  try{ R.setAnimationLoop(null); R.dispose(); R.forceContextLoss(); }catch(e){} R.domElement.remove(); $('#cv3d').innerHTML=''; }
function w3dTo2D(msg){ w3dRelease(); w3d.active=false; w3d.backWait=false; clearTimeout(w3d.backT); liveMark(null); bldFreeze=false; const box=$('#cv3d'); box.hidden=true; box.innerHTML=''; watch.view='2d'; toast(t(msg)); if(watch.on) renderWatchBar(); }
function qStepDown(){ const q=qLimit(SET.quality==='auto'?(W3D_LITE?'mid':'high'):SET.quality), i=Q_ORD.indexOf(q); if(i<=0) return false; qCapSet(Q_ORD[i-1]); w3dQApply(); return true; }
function w3dAgain(ms){ clearTimeout(w3d.backT); w3d.backT=setTimeout(()=>{ if(document.hidden){ w3d.backWait=true; return; } if(watch.on&&watch.view==='3d') w3dStart(); },ms); }
function w3dCrash(){ const now=performance.now(); if(!w3d.active){ w3dRelease(); return; }      /* not being looked at: it will be built when it next is */
  const f=w3d.fails=(w3d.fails||[]).filter(x=>now-x<6e5); if(!document.hidden) f.push(now); w3dRelease();
  if(f.length>1&&!qStepDown()&&f.length>2||f.length>4){ w3d.fails=[]; w3dTo2D('w3dGave'); return; }
  w3dVeil(true); toast(t('w3dBack')); w3dAgain(300+f.length*500); }

// ---- mistakes in the frame loop
let errT=[], errSaid=new Set(), errFix=0;
function frameErr(e){ const now=performance.now(), m=String(e&&e.stack||e); if(!errSaid.has(m)&&errSaid.size<20){ errSaid.add(m); console.error(e); }
  errT=errT.filter(x=>now-x<6000); errT.push(now);
  if(watch.on&&watch.view==='3d'&&w3d.ready){ if(errT.length>=3){ errT=[]; w3dCrash(); } return; }
  if(errT.length<20) return; errT=[]; errFix++;
  if(errFix===1){ jobs=[]; baseJob=null; stroke=null; camAnim=null; sceneLo=sceneUp=null; geomKey=''; layerVer++; drawDirty++; try{ buildPaths(); renderBase(); }catch(x){} return; }
  let ok=false; try{ const at=+sessionStorage.getItem('mc-reload')||0; if(Date.now()-at>3e5){ sessionStorage.setItem('mc-reload',Date.now()); ok=true; } }catch(x){}
  if(ok) location.reload(); }
// a flat canvas can lose what is on it as well: once it is back, everything on it is painted anew
cvs.addEventListener('contextrestored',()=>{ sceneLo=sceneUp=null; geomKey=''; layerVer++; drawDirty++; if(G) renderBase(); });

// ---- the visit after a crash: the city is back already (it is saved as it is played); now what the player was doing
function recoverBoot(){ if(!liveWas) return; let c=[]; try{ c=JSON.parse(localStorage.getItem('mc-crash')||'[]').filter(o=>Date.now()-o.t<36e5); c.push({k:liveWas,t:Date.now()}); localStorage.setItem('mc-crash',JSON.stringify(c.slice(-6))); }catch(e){}
  if(liveWas==='ex'){ try{ localStorage.setItem('mc-excap',Math.max(0.2,(+localStorage.getItem('mc-excap')||1)/2)); }catch(e){} toast(t('crashEx')); return; }
  if(liveWas!=='3d'){ toast(t('crashBack')); return; }
  const down=qStepDown(), n=c.filter(o=>o.k==='3d').length;
  if(n>1&&!down||n>2){ watch.view='2d'; toast(t('w3dGave')); return; }      /* it has gone down more than once within the hour: not again by itself */
  setTimeout(()=>{ if(watch.on) return; $('#help').hidden=true; watch.view='3d'; setWatch(true); toast(t('crash3d')); },600); }
