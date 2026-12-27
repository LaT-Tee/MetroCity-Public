/* ---------- the notices at the top of the map ----------
   What the last change did, a message (while the assistant's card has the bottom of a phone), an achievement, the word that the
   phone may be turned: each has its place in the styles, but on a small screen, or when several come at once, those places run
   into each other. Whenever one of them appears, goes or says something else, they are set one under another in that order;
   one that is clear of the rest stays where the styles put it. The word about turning the phone matters least: it steps aside
   while there is anything else to read (another notice, the assistant's card, the panel) and comes back after. */
const NOTES=['impact','toast','achPop'].map(id=>document.getElementById(id));
let ntRaf=0;
function notesRun(){ ntRaf=0; for(const el of NOTES) if(el.style.top) el.style.top=el.style.bottom=''; const put=[];
  for(const el of NOTES){ if(el.hidden||!el.offsetHeight||el.offsetTop>innerHeight*0.6) continue;      /* (a message in its usual place, low on the screen, is no part of this) */
    const x0=el.getBoundingClientRect().left, x1=x0+el.offsetWidth, h=el.offsetHeight, y0=el.offsetTop; let y=y0; for(let k=0;k<put.length;k++) for(const o of put) if(x0<o[1]&&x1>o[0]&&y<o[3]+6&&y+h+6>o[2]) y=o[3]+6;
    if(y!==y0){ el.style.top=y+'px'; el.style.bottom='auto'; }      /* (held at both ends it would be squeezed) */
    put.push([x0,x1,y,y+h]); }
  const rh=$('#rotateHint'); if(!rh.hidden) rh.style.visibility=put.length||!$('#assistCard').hidden||!$('#panel').classList.contains('collapsed')?'hidden':''; }
function notesSoon(){ if(!ntRaf) ntRaf=requestAnimationFrame(notesRun); }
{ const ob=new MutationObserver(notesSoon); for(const el of NOTES) ob.observe(el,{attributes:true,attributeFilter:['hidden'],childList:true}); for(const [id,a] of [['#assistCard','hidden'],['#panel','class'],['#rotateHint','hidden']]) ob.observe($(id),{attributes:true,attributeFilter:[a]}); }
if(window.ResizeObserver) new ResizeObserver(notesSoon).observe(document.querySelector('.sign')); addEventListener('resize',notesSoon);
