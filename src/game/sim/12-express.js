/* ================= express services: semi-fast, fast and express trains skip the smaller stops ================= */
const SVC_MIN=[0,5,7,8], SVC_WAIT=[WAIT,3.2,4,5], SVC_SPEED=[1,1.1,1.2,1.3];
const KEY_ST=new Set(['st_airport','st_airport2','st_rail','st_coach','rail2','rail2b','coach2','air2']);
// how many lines meet at each station (a line with its branches is one line: a junction is no interchange)
function lineCounts(){ const c=new Map(), fam=lines.some(L=>L.br)?new Set():null; lines.forEach(L=>{ if(L.stops.length>=2) L.stops.forEach(id=>{ if(fam){ const k=lineKey(L)+'@'+id; if(fam.has(k)) return; fam.add(k); } c.set(id,(c.get(id)||0)+1); }); }); return c; }
function stopScore(id,cnt){ const st=stById(id); const b=sim&&sim.stBoard&&sim.stBoard[id]!=null?sim.stBoard[id]+(sim.stAlight?sim.stAlight[id]||0:0):catchment(st)*0.6;
  const core=G.centers.some(c=>(c.type==='main'||c.name.k==='core'||c.name.k==='downtown'||c.name.k==='twincity')&&dist(c.x,c.y,st.x,st.y)<5)?3e5:0; return b+core+((cnt.get(id)||1)-1)*1.2e5+(KEY_ST.has(st.name.k)?6e5:0)+(st.tod||0)*1.5e5; }      /* a station that has grown into a big one is where the faster trains stop */
// which stops each faster service calls at — chosen automatically from ridership, interchanges and key facilities
function expStops(L){
  const n=L.stops.length, cnt=lineCounts(), out=[]; if(L.loop||n<SVC_MIN[1]) return out;
  const must=new Set([L.stops[0],L.stops[n-1]]), hasAp=L.stops.some(id=>stById(id).name.k==='st_airport');
  L.stops.forEach(id=>{ const k=stById(id).name.k; if(KEY_ST.has(k)&&!(k==='st_airport2'&&hasAp)) must.add(id); });
  const ranked=L.stops.filter(id=>!must.has(id)).map(id=>[id,stopScore(id,cnt)]).sort((a,b)=>b[1]-a[1]).map(o=>o[0]);
  let prev=new Set(L.stops);
  for(let tr=1;tr<=Math.min(3,L.svc||0);tr++){
    if(n<SVC_MIN[tr]) break;
    const keep=new Set(must);
    if(tr===1){ ranked.forEach(id=>{ if((cnt.get(id)||1)>1) keep.add(id); }); ranked.slice(0,Math.ceil(ranked.length*0.5)).forEach(id=>keep.add(id)); }
    else if(tr===2) ranked.slice(0,Math.max(1,Math.ceil(ranked.length*0.25))).forEach(id=>keep.add(id));
    else { ranked.slice(0,Math.min(2,Math.max(0,Math.floor(n/6)))).forEach(id=>keep.add(id)); const c=centreStop(L); if(c) keep.add(c); }      /* the commuter express is for people going to work downtown: it always calls there */
    for(const id of [...keep]) if(!prev.has(id)) keep.delete(id);
    if(keep.size>=prev.size){ const drop=ranked.filter(id=>keep.has(id)&&!must.has(id)); if(drop.length) keep.delete(drop[drop.length-1]); }
    if(keep.size<2||keep.size>=prev.size) break;
    out.push(L.stops.filter(id=>keep.has(id))); prev=keep;
  }
  return out;
}
function refreshExpress(force){ for(const L of lines){ if(!L.svc||L.loop||isRapid(L)){ L.xs=null; continue; } const key=L.stops.join(',')+'|'+L.svc;
  if(force||L.xsKey!==key||months-(L.xsM||0)>=12||!L.xs){ L.xs=expStops(L); L.xsKey=key; L.xsM=months; } } }
function svcOf(L,id){ let t=0; (L.xs||[]).forEach((ids,i)=>{ if(ids.includes(id)) t=i+1; }); return t; }
// end-to-end minutes for the all-stations train and for the fastest service
function svcTimes(L){
  ensurePaths(L); const seg=L.paths.map(p=>plen(p)/lineV(L)), tot=seg.reduce((a,b)=>a+b,0), t0=tot+(L.stops.length-1)*lineDwell(L);
  const xs=L.xs||[]; if(!xs.length) return [t0,t0,L.stops.length];
  const top=xs.length, ids=xs[top-1]; return [t0,tot/SVC_SPEED[top]+(ids.length-1)*DWELL,ids.length];
}

/* Operations run themselves. Twice a year every line is looked at: if running faster trains on it (skipping the quieter
   stations) would save its riders time, they start, and the line is told so. Tiers only ever go up. The player builds
   the network; the operator runs it. */
// the line's station in a city centre (the main one or a neighbouring city's), if it has one
function centreStop(L){ let best=null, bd=6; for(const c of G.centers){ if(!(c===G.centers[0]||c.cbd||c.name.k==='shi')) continue; for(const id of L.stops){ const o=stById(id), d=o?dist(o.x,o.y,c.x,c.y):1e9; if(d<bd){ bd=d; best=id; } } } return best; }
/* (each line is worked out in a step of its own: the frame loop draws in between; an edit made meanwhile ends the round) */
function* autoOps(){ const out=[], v0=netVersion; let base=null;
  for(const L of lines){ const nx=(L.svc||0)+1; if(L.stops.length<2||L.loop||L.br||isRapid(L)||nx>3||L.stops.length<SVC_MIN[nx]||nx===3&&!centreStop(L)) continue;      /* a commuter express only on a line into a city centre; the time it saves (below) is the commuters' */
    const xs=expStops({stops:L.stops,loop:false,svc:nx}); if(xs.length<nx) continue; const ids=xs[nx-1]; ensurePaths(L);
    const cumL=[0]; L.paths.forEach((p,k)=>cumL.push(cumL[k]+plen(p)/METRO_V)); const pos=ids.map(id=>L.stops.indexOf(id)), segT=[]; for(let q=1;q<pos.length;q++) segT.push((cumL[pos[q]]-cumL[pos[q-1]])/SVC_SPEED[nx]+DWELL);
    yield; if(netVersion!==v0) break; if(!base){ base=estBase(); yield; if(netVersion!==v0) break; } const e=quickEstimate(base,ids.map(id=>({id})),{segT,wait:SVC_WAIT[nx]}); if(!e||!(e.dAvg<-0.04)) continue;
    L.svc=nx; refreshExpress(true); if(!L.xs||L.xs.length<nx){ L.svc=nx-1; refreshExpress(true); continue; } out.push(L); if(out.length>=2) break; }
  if(out.length) netVersion++; return out; }
