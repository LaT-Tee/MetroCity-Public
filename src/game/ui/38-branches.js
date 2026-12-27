/* ================= branches: drawing, naming and changing them =================
   A stretch drawn out of a station a line already stops at becomes a branch of that line (see sim/20-branches): same
   number, same colour, some of its trains. While it is being built the hint bar has a button to make it a line of its
   own instead, and the other way round; what was chosen last is what the next one starts as. The type menu in the list
   changes any branch, or any line that leaves from another one's station, at any time. */
function brPick(v){ if(v!==undefined){ brPick.v=v; try{ localStorage.setItem('mc-branch',v); }catch(e){} } if(brPick.v===undefined){ brPick.v='branch'; try{ brPick.v=localStorage.getItem('mc-branch')||'branch'; }catch(e){} } return brPick.v; }
// the line that a stretch begun at this station becomes a branch of (null: it becomes a line of its own, as before)
function brFrom(st){ return !st||st.isNew||forceNew||brPick()==='line'?null:brBase(st.id); }
// the record for what is being drawn from this station: a branch, or a new line; the hint bar offers the other of the two
function brBegin(st){ const R=brFrom(st), L=R?newBranch(R):newLine(); brAlt.id=st&&!st.isNew&&!forceNew&&(R||brBase(st.id))?L.id:null; return L; }
// what the hint bar offers for the line in hand: 'line' (make it one of its own), 'br:<id>' (make it a branch of that line), or nothing
function brAlt(L){ if(!L||L.id!==brAlt.id||L.stops.length<2) return null; if(L.br) return brRoot(L)===L?null:'line'; const H=brHosts(L); return H.length?'br:'+H[0].id:null; }
// clicked together stop by stop: said once, when the branch gets its first stretch of track
function brBuilt(L,was){ if(L.br&&was===1&&L.stops.length===2) toast(t('toastBranch',{l:lineName(L),s:nm(stById(L.stops[0]).name)})); }
function brSplit(L){ if(!L||!L.br||isParked(L)) return; if(activeLineCount()>=MAX_LINES){ toast(t('toastMax',{n:MAX_LINES})); return; } pushUndo(); const dep=brNeeds(L); brFree(L); for(const M of dep) M.br=L.id; lines.sort(lineOrd); netVersion++; changed(); updateBuildHint(); toast(t('toastBrLine',{l:lineName(L)})); }
function brMerge(L,R){ if(!L||!R||isParked(L)) return; pushUndo(); if(!brJoin(L,R)){ undoStack.pop(); return; } netVersion++; changed(); updateBuildHint(); toast(t('toastBrJoin',{l:lineName(R)})); SFX.xfer(); }
/* What comes back into service with this record: a line with the branches that stopped when it did; a branch with
   whatever lies between it and the line, the line too if need be. */
function brBack(L){ const all=[...lines,...parked], out=new Set([L]); let M=L; while(M&&M.br){ const P=brParent(M,all)||brRoot(M); if(P===M||out.has(P)||!isParked(P)) break; out.add(P); M=P; }
  for(let more=true;more;){ more=false; for(const K of parked) if(K.br&&K.pr&&!out.has(K)&&[...out].some(P=>P.id===K.br||P.br===K.br&&P.stops.indexOf(K.stops[0])>0)){ out.add(K); more=true; } }
  return [...out]; }
/* A branch goes by its line's name; where the line has several, by where each of them goes as well. */
function branchName(L){ const R=brRoot(L); if(R===L) return t('lineName',{n:L.num}); const l=lineName(R), e=L.stops.length>1?stById(L.stops[L.stops.length-1]):null, one=[...lines,...parked].filter(M=>M.br===L.br&&M.stops.length>1).length<2;
  return one||!e?t('brName',{l}):t('brNameTo',{l,s:nm(e.name)}); }
// the lines among these records, each named once: a branch counts as its line
const lineNames=ls=>[...new Set(ls.map(brRoot))].map(lineName);
if(window.ResizeObserver) new ResizeObserver(()=>{ const h=$('#buildHint').offsetHeight; document.documentElement.style.setProperty('--hinth',(h?h+8:0)+'px'); }).observe($('#buildHint'));      // the room the hint bar takes up: the figures of the last change are shown below it, and on a phone messages above it
document.querySelector('#buildHint').addEventListener('click',e=>{ const b=e.target.closest('.br-alt'), L=b&&lineById(activeLineId); if(!L) return; const k=b.dataset.k; if(k!==brAlt(L)) return; brPick(k==='line'?'line':'branch'); if(k==='line') brSplit(L); else brMerge(L,lineById(k.slice(3))); });
