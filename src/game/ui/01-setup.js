const $=s=>document.querySelector(s);
const cvs=$('#map'), mainCtx=cvs.getContext('2d'); let ctx=mainCtx;
let base=document.createElement('canvas'), bctx=base.getContext('2d'), base2=document.createElement('canvas'), b2ctx=base2.getContext('2d'), baseFadeAt=0, heatPrev=null, heatSpare=null, heatFadeAt=0, urbCanvas=null, urbPrev=null, urbSpare=null;
let stCache={v:-1}, drawEMA=8, frameN=0, lastInteract=0;
/* The map is not painted again while it would come out the same. Each painting notes whether anything in it was moving
   or still being worked on (drawBusy) and what it was a picture of (drawSig: everything the picture depends on that
   changes in steps); the next one is skipped while neither says otherwise. Once a second it is painted regardless. */
let drawBusy=true, drawSig='', drawAt=0, drawDirty=0, heatVer=0;      // heatVer: counts repaintings of the heat maps
/* What only pulses or crawls (the ring round a commission, the assistant's dashes, the ends of the line in hand) is no
   reason to paint the whole map sixty times a second for as long as the game is paused and left alone: after four
   seconds it holds still, just as it is, and goes on from there at the next touch. pulseT is the clock it goes by. */
const mapIdle=()=>paused&&performance.now()-lastInteract>4000;
let pulseOff=0, pulseAt=null;
function pulseT(){ const n=performance.now(); if(mapIdle()) return pulseAt??(pulseAt=n-pulseOff); if(pulseAt!=null){ pulseOff=n-pulseAt; pulseAt=null; } return n-pulseOff; }
let sceneLo=null, sceneUp=null, loKey='', upKey='', prevLoKey='', prevUpKey='', layerVer=0, jobs=[];
let dpr=1, vw=0, vh=0, cam={x:W/2,y:H/2,s:4}, C={}, P2={}, heatCanvas=null, heatMode='pop', commuteCanvas=null, flashCanvas=null, flashAt=0, pendingImpact=null, focus=null, camAnim=null, suggKey='';
let tool='pan', paused=false, speedMul=1, lastTs=0, trainT=0, growthAcc=0, baseJob=null;
let hover=null, hoverWorld=null, simTimer=null, uiShown={avg:0,share:0,cover:0,riders:0,eff:40};
let stroke=null, forceNew=false, touchMode=window.matchMedia('(pointer: coarse)').matches, tipTimer=null, tipPinned=false;
// shows an element, or hides it after a short closing animation (see .leaving in the styles); straight away with reduced motion
// (the windows, the More sheet, the assistant and the messages all come and go this way)
function showHide(el,on,ms=170){ if(!el) return; if(on){ if(el._hideT){ clearTimeout(el._hideT); el._hideT=0; el.classList.remove('leaving'); } el.hidden=false; return; }
  if(el.hidden||el._hideT) return; if(document.body.classList.contains('calm')){ el.hidden=true; return; }
  el.classList.add('leaving'); el._hideT=setTimeout(()=>{ el.hidden=true; el.classList.remove('leaving'); el._hideT=0; },ms); }
const FONT=()=>LANG==='ja'?'"Noto Sans JP","Hiragino Sans",sans-serif':'"Noto Sans SC","PingFang SC",sans-serif';

function readColors(){ drawDirty++;
  const cs=getComputedStyle(document.documentElement), v=k=>cs.getPropertyValue('--'+k).trim();
  const keys=['bld-roof','bld-roof2','bld-wall','bld-side','bld-shadow','sea','sea-shallow','land','urban','park','forest','hill','street','arterial','arterial-edge','highway','rail','runway','ink','ink-2','ink-3','halo','accent','card-solid','bad','good','warn'];
  const o={}; keys.forEach(k=>o[k]=v(k));
  const tmp=document.createElement('canvas').getContext('2d');
  o.rgb=k=>{ tmp.fillStyle='#000'; tmp.fillStyle=o[k]; const s=tmp.fillStyle; if(s[0]==='#') return [parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)]; const m=s.match(/[\d.]+/g); return [+m[0],+m[1],+m[2]]; };
  return o;
}
