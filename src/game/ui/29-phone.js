/* ---------- phones: a compact header, the city's numbers as a pill that opens into a sheet ---------- */
let phWas=null;
function phoneLayout(){ const ph=(touchMode||vw<=760)&&Math.min(vw,vh)<=600, land=ph&&vw>vh; document.body.classList.toggle('phone',ph); document.body.classList.toggle('land',land);
  // on becoming a phone layout, or on turning, the numbers go back to their pill: a sheet laid out for the other way round blocks the map
  const k=ph?(land?'L':'P'):null; if(ph&&k!==phWas) $('#panel').classList.add('collapsed'); phWas=k;
  const tb=document.querySelector('.toolbar'), r=tb&&tb.getBoundingClientRect(); if(r&&r.height>0) document.documentElement.style.setProperty('--tb',Math.round(innerHeight-r.top+8)+'px');
  { let x=0; for(const el of document.querySelectorAll('.sign,#petCard')){ if(el.hidden) continue; const q=el.getBoundingClientRect(); if(q.width) x=Math.max(x,q.right); } document.documentElement.style.setProperty('--signr',Math.round(x)+'px'); } }      /* --signr: where the city's card (and the commission under it) ends on the left */
addEventListener('resize',phoneLayout); setTimeout(phoneLayout,0); setTimeout(phoneLayout,600);
/* Opening and closing the numbers: the sheet grows out of the pill and shrinks back into it (on a wider screen the
   rows under the headline figure fade in and out). Closing plays first, then the panel is collapsed; opening again
   while it plays calls the closing off. */
function setPanelOpen(open){ const P=$('#panel'); clearTimeout(P._clT); P.classList.remove('closing');
  if(open){ P.classList.remove('collapsed'); return; } if(P.classList.contains('collapsed')) return;
  if(document.body.classList.contains('calm')){ P.classList.add('collapsed'); return; }
  P.classList.add('closing'); P._clT=setTimeout(()=>{ P.classList.remove('closing'); P.classList.add('collapsed'); },170); }
// the closed pill opens wherever it is tapped; a tap on the map puts the open sheet away
// (closed when the tap began, that is: a press inside that puts the sheet away must not open it again on its way up)
$('#panel').addEventListener('click',()=>{ const P=$('#panel'); P._shut=P.classList.contains('collapsed'); },true);
$('#panel').addEventListener('click',e=>{ const P=$('#panel'); if(document.body.classList.contains('phone')&&P._shut&&!e.target.closest('#panelToggle')) setPanelOpen(true); });
cvs.addEventListener('pointerdown',()=>{ if(document.body.classList.contains('phone')) setPanelOpen(false); });

// some browsers turn the page after laying it out and do not always say so with a resize event (or say so before the new
// size is in): measure again whenever the map's own size changes, and a little after a turn
let phRaf=0;
function phoneRelayout(){ if(phRaf) return; phRaf=requestAnimationFrame(()=>{ phRaf=0; resize(); clampCam(); placeHelp(); phoneLayout(); }); }
if(window.ResizeObserver) new ResizeObserver(phoneRelayout).observe(cvs);
addEventListener('orientationchange',()=>{ for(const ms of [60,300,800,1600]) setTimeout(phoneRelayout,ms); });
if(window.visualViewport) visualViewport.addEventListener('resize',phoneRelayout);
