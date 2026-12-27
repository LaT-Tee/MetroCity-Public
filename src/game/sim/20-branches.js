/* ================= branches (支线) =================
   A line may have branches: tracks that leave it at one of its stations and end somewhere else, served by some of the
   line's own trains, so that nobody has to change (the way Keio's trains run on to the racecourse).
   In the data a branch is a record like any line's, kept among `lines` (or `parked`), with `br` = the id of the line it
   belongs to. That is always the line itself, never another branch, even where the track leaves from one: a line and its
   branches are one flat family, there is nothing to walk along and no ring can arise. Its first stop is the junction, a
   stop of the line or of another branch. The stops and the track are its own; the number, the colour and the kind are the
   line's and only ever follow it (brCheck).
   Whatever counts lines (the budget, how many lines meet at a station, achievements) counts families, so a junction is no
   interchange and a branch spends no line. Whatever runs the network takes the record as it is: its trains run through at
   the junction by the rule lines have always had (see throughRunning), and nothing else about the game is different.
   A version of the game from before branches opens such a city as well: there the branch is an ordinary line. */
const BR_MAX=6, REC_MAX=60;      // branches of one line; lines and branches of a city, taken together
const lineKey=L=>L.br||L.id;      // the family a record belongs to
const lineOrd=(a,b)=>a.num-b.num||(a.br?1:0)-(b.br?1:0);      // by number, a line before its branches
function brRoot(L){ if(!L||!L.br) return L; const R=lineById(L.br); return R&&!R.br?R:L; }
function brKids(R){ return lines.filter(l=>l.br===R.id); }
// the record a branch's track leaves from: the line itself, or another of its branches (not one that leaves from the same station; of several the one nearest to the line, so that the way back to it never goes round in a ring)
function brParent(L,pool){ const R=brRoot(L), J=L.stops[0]; if(R===L) return null; if(R.stops.includes(J)) return R; for(const M of brTied(R,pool||lines)) if(M!==L&&M!==R&&M.stops.indexOf(J)>0) return M; return null; }
// which records hang together with the line R: a branch does when it leaves from a stop of one that does
function brTied(R,recs){ const on=new Set(R.stops), ok=new Set([R]); for(let more=true;more;){ more=false;
    for(const L of recs) if(L.br===R.id&&!ok.has(L)&&!L.loop&&on.has(L.stops[0])){ ok.add(L); for(const id of L.stops) on.add(id); more=true; } } return ok; }
// what would be left hanging without L: all its branches for a line, for a branch the ones that leave from it
function brNeeds(L){ const all=[...lines,...parked].filter(M=>M!==L); if(!L.br) return all.filter(M=>M.br===L.id); const R=brRoot(L), was=brTied(R,[...all,L]), ok=brTied(R,all); return all.filter(M=>M.br===L.br&&was.has(M)&&!ok.has(M)); }
// a branch becomes a line of its own: a number and a colour of its own too, unless the old ones have nobody left to belong to
function brFree(L){ delete L.br; delete L.pr; if([...lines,...parked].some(M=>M!==L&&!M.br&&M.num===L.num)){ L.num=L.ci=-1; delete L.col; const f=freeLine(); L.num=f.num; L.ci=f.ci; nextLineNum=Math.max(nextLineNum,f.num+1); } }
/* Keeps every family sound after any edit. A branch whose line is gone, or that no longer touches it (the station it left
   from was taken away), is a line of its own from then on; where its other end still touches the line it is simply turned
   round. The rest take their line's number, colour and kind. Returns the branches that became lines. */
function brCheck(){ const freed=[], all=[...lines,...parked]; if(!all.some(L=>L.br)) return freed;
  // what no longer belongs: whichever nothing else of it hangs from becomes the line, and the ones that leave from it stay its branches
  const loosen=set=>{ while(set.length){ const T=set.find(L=>!set.some(M=>M!==L&&M.stops.indexOf(L.stops[0])>0))||set[0], id=T.br; brFree(T); freed.push(T); for(const M of set) if(M!==T) M.br=T.id; const ok=T.loop?new Set([T]):brTied(T,set); for(const M of set) if(!ok.has(M)) M.br=id; set=set.filter(M=>!ok.has(M)); } };
  for(const id of new Set(lines.filter(L=>L.br).map(L=>L.br))){ const R=lines.find(M=>M.id===id&&!M.br&&M.stops.length>1), mine=lines.filter(L=>L.br===id); if(!R){ loosen(mine); continue; }
    let ok=brTied(R,mine); for(const L of mine){ const e=L.stops[L.stops.length-1]; if(!ok.has(L)&&!L.loop&&L.stops.length>1&&[...ok].some(M=>M.stops.includes(e))){ reverseLine(L); ok=brTied(R,mine); } }
    loosen(mine.filter(L=>!ok.has(L)));
    for(const L of mine) while(L.br&&L.stops.length>2&&brAlong(L)){ L.stops.shift(); L.paths.shift(); } }      /* it leaves its line where the tracks part, not a station earlier */
  for(const L of parked) if(L.br&&!all.some(M=>M.id===L.br&&!M.br)){ const id=L.br; brFree(L); freed.push(L); for(const M of parked) if(M.br===id) M.br=L.id; }
  for(const L of all) if(L.br){ const R=brRoot(L); L.num=R.num; L.ci=R.ci; if(R.col) L.col=R.col; else delete L.col; if(L.svc) L.svc=0; if(L.xs) L.xs=null; if(isRapid(R)) L.kind='rapid'; else delete L.kind; }
  if(freed.length) lines.sort(lineOrd); return freed; }
// does the branch start out along the very stretch its line runs on: from the junction to the next station of both?
function brAlong(L){ const P=brParent(L); if(!P) return false; ensurePaths(L); const n=P.stops.length, k=P.stops.indexOf(L.stops[0]), j=P.stops.indexOf(L.stops[1]); return j>=0&&(Math.abs(j-k)===1||P.loop&&Math.abs(j-k)===n-1); }
/* A station is about to be taken away. A branch that leaves from it leaves from the next one along the way its trains
   run: the track stays where it is, as it does for any line that passed the station. */
function brReseat(id){ const all=[...lines,...parked]; for(const L of all){ if(!L.br||L.stops[0]!==id||L.stops.length<2) continue; const q=brThru(L,isParked(L)?all:lines), B=q&&lineById(q.b); if(!B) continue; ensurePaths(L);
    const k=B.stops.indexOf(id), n=B.stops.length, p=(q.dir>0?B.paths[k]:B.paths[(k-1+n)%n]).map(o=>o.slice()); if(q.dir>0) p.reverse(); L.stops.unshift(q.next); L.paths.unshift(p); } }
/* Which way along its line a branch's trains run on from the junction: the way that bends least, leaning a little towards
   the longer side where neither is clearly straighter; from a branch of a branch always back towards the line itself. */
function brThru(A,pool){ const B=brParent(A,pool), J=A.stops[0], s=stById(J), p=stById(A.stops[1]); if(!B||!s||!p) return null; ensurePaths(B); const n=B.stops.length, kb=B.stops.indexOf(J), seg=B.paths.map(plen), tot=seg.reduce((x,y)=>x+y,0)||1; let best=null;
  for(const dir of B.br?[-1]:[1,-1]){ let kn=kb+dir; if(B.loop) kn=(kn+n)%n; else if(kn<0||kn>=n) continue; const nx=B.stops[kn], q=stById(nx); if(!q||A.stops.includes(nx)) continue;
    const c=((s.x-p.x)*(q.x-s.x)+(s.y-p.y)*(q.y-s.y))/((dist(p.x,p.y,s.x,s.y)||1)*(dist(s.x,s.y,q.x,q.y)||1)), far=B.loop?0.5:(dir>0?seg.slice(kb):seg.slice(0,kb)).reduce((x,y)=>x+y,0)/tot, v=c+0.25*far;
    if(!best||v>best.v) best={a:A.id,b:B.id,st:J,next:nx,dir,c,v,br:1}; }
  return best; }
/* The line a stretch drawn from this station would be a branch of: the selected line if it stops here, else the line that
   does if there is only one. A station where a line ends is no place for a branch: drawing from there carries the line on. */
function brBase(id){ const act=lineById(activeLineId), on=lines.filter(l=>l.stops.length>=2&&l.stops.includes(id)); if(!on.length) return null;
  const R=act&&!isParked(act)&&on.some(l=>lineKey(l)===lineKey(act))?brRoot(act):new Set(on.map(lineKey)).size===1?brRoot(on[0]):null;
  return R&&!isParked(R)&&!on.some(l=>lineKey(l)===R.id&&lineEnds(l).includes(id))&&brRoom(R)?R:null; }
function brRoom(R){ return [...lines,...parked].filter(l=>l.br===R.id).length<BR_MAX&&lines.length+parked.length<REC_MAX; }
// the lines this one could be a branch of as it stands: one of its ends is a station of theirs, on the way
function brHosts(L){ if(L.br||L.loop||L.stops.length<2||isParked(L)) return []; const out=[]; for(const id of [L.stops[0],L.stops[L.stops.length-1]]) for(const M of lines){ if(M===L||M.stops.length<2||!M.stops.includes(id)||lineEnds(M).includes(id)) continue; const R=brRoot(M); if(R!==L&&!out.includes(R)&&brRoom(R)) out.push(R); } return out; }
// the stops a line can be carried on from: both its ends, but only the far one of a branch
function lineEnds(L){ const n=L.stops.length; return !n||L.loop?[]:L.br&&n>1?[L.stops[n-1]]:[L.stops[0],L.stops[n-1]]; }
// a line becomes a branch of R, and its own branches with it (its first stop has to be the junction)
function brJoin(L,R){ const fam=[...brTied(R,lines)], on=id=>fam.some(M=>M.stops.includes(id)); if(L===R||R.br||L.loop) return false; if(!on(L.stops[0])){ if(!on(L.stops[L.stops.length-1])) return false; reverseLine(L); }
  for(const M of [...lines,...parked]) if(M.br===L.id) M.br=R.id; L.br=R.id; brCheck(); lines.sort(lineOrd); return true; }
// a new record for a branch of R (its first stop, the junction, is put in by whoever draws it)
function newBranch(R){ const L={id:'L'+R.num+'_'+Math.floor(Math.random()*1e6).toString(36),num:R.num,ci:R.ci,stops:[],paths:[],loop:false,br:R.id}; if(R.col) L.col=R.col; if(isRapid(R)){ L.kind='rapid'; L.svc=0; L.xs=null; } lines.push(L); lines.sort(lineOrd); return L; }
