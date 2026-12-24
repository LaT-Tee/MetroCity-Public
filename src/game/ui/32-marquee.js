/* ---------- text that does not fit scrolls instead of being cut off ----------
   A line's ends ("星溪 至 机场"), a plan's name, a message, a train's caption, a long city name: anything in one of these
   boxes that is wider than its box slides slowly to show its end, rests, and slides back, over and over (CSS animation
   .mq, see the styles), instead of ending in "…". Only boxes whose text has changed, or every box after a resize, are
   measured again, once a frame at most; the observer watches only the parts of the page these boxes are in, so the
   numbers that change every frame elsewhere cost nothing. With reduced motion the text is cut off as before. */
const MQ_SEL='.line-item .t,.svc-row .xr,.assist-card .row .nm,.toast,.watch .cap b,.watch .cap small,.sign h1,.kind-seg button,.svc-btn,.pet-b';
let mqAll=true, mqRaf=0; const mqDirty=new Set();
function mqFit(el){
  if(!el.isConnected||document.body.classList.contains('calm')) return;
  let inner=el.firstElementChild&&el.firstElementChild.classList.contains('mq-in')&&el.childNodes.length===1?el.firstElementChild:null;
  if(!inner) for(const old of el.querySelectorAll(':scope>.mq-in')) old.replaceWith(...old.childNodes);      /* something was added beside it: unwrap, measure afresh */
  const w=el.clientWidth; if(!w) return;
  if(!inner){ if(el.scrollWidth<=w+1){ el.classList.remove('mq'); return; }
    inner=document.createElement('span'); inner.className='mq-in'; while(el.firstChild) inner.appendChild(el.firstChild); el.appendChild(inner); }
  const dx=Math.ceil(inner.scrollWidth-w+2);
  /* the slide keeps time with one clock for the whole page: a list redrawn every few seconds gets new boxes, and a box
     that started its slide afresh each time would never get past the start */
  if(dx>2){ const T=(4+dx/28).toFixed(1)+'s'; el.style.setProperty('--mq-dx',-dx+'px');
    if(!el.classList.contains('mq')||el.style.getPropertyValue('--mq-t')!==T){ el.style.setProperty('--mq-t',T); el.style.setProperty('--mq-d',-((performance.now()/1000)%parseFloat(T)).toFixed(2)+'s'); }
    el.classList.add('mq'); }
  else el.classList.remove('mq');
}
function mqRun(){ mqRaf=0; if(mqAll){ mqAll=false; mqDirty.clear(); document.querySelectorAll(MQ_SEL).forEach(mqFit); return; }
  const els=[...mqDirty]; mqDirty.clear(); for(const el of els) mqFit(el); }
function mqSoon(){ if(!mqRaf) mqRaf=requestAnimationFrame(mqRun); }
// a change inside one of the watched parts: the boxes it touched (or that hold it) are measured again
const mqObs=new MutationObserver(recs=>{ for(const r of recs){ const n=r.target.nodeType===1?r.target:r.target.parentElement; if(!n) continue;
    const own=n.closest(MQ_SEL); if(own) mqDirty.add(own); if(r.type==='childList') for(const a of r.addedNodes) if(a.nodeType===1){ if(a.matches(MQ_SEL)) mqDirty.add(a); a.querySelectorAll&&a.querySelectorAll(MQ_SEL).forEach(e=>mqDirty.add(e)); } }
  if(mqDirty.size) mqSoon(); });
for(const id of ['panel','assistCard','toast','watchCap','petCard']){ const el=document.getElementById(id); if(el) mqObs.observe(el,{childList:true,subtree:true,characterData:true}); }
{ const h=document.querySelector('.sign h1'); if(h) mqObs.observe(h,{childList:true,subtree:true,characterData:true}); }
addEventListener('resize',()=>{ mqAll=true; mqSoon(); });
// a box can change width without its text changing (the panel opening, a font arriving): look again now and then
if(window.ResizeObserver){ const ro=new ResizeObserver(()=>{ mqAll=true; mqSoon(); }); for(const id of ['panel','assistCard','watchCap']){ const el=document.getElementById(id); if(el) ro.observe(el); } }
if(document.fonts) document.fonts.ready.then(()=>{ mqAll=true; mqSoon(); });
mqSoon();
