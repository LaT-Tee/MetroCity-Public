/* ---------- metro line geometry (cached) ---------- */
let geomKey='';
function offsetPts(pts,off){
  const n=pts.length, o=[];
  for(let i=0;i<n;i++){
    let nx=0, ny=0;
    for(const [a,b] of [[i-1,i],[i,i+1]]){ if(a<0||b>=n) continue; const dx=pts[b][0]-pts[a][0], dy=pts[b][1]-pts[a][1], l=Math.hypot(dx,dy)||1; nx+=-dy/l; ny+=dx/l; }
    const l=Math.hypot(nx,ny)||1; o.push([pts[i][0]+nx/l*off,pts[i][1]+ny/l*off]);
  }
  return o;
}
function lineGeometry(lwW){
  const key=netVersion+'|'+Math.round(lwW*40)+'|'+Math.floor(months/12); if(key===geomKey) return; geomKey=key;
  const groups=new Map(), kk=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  for(const L of lines){ ensurePaths(L); const n=L.stops.length; for(let i=0;i<segCount(L);i++){ const k=kk(L.stops[i],L.stops[(i+1)%n]); if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(L.id); } }
  for(const L of lines){
    const p=new Path2D(), n=L.stops.length, pA=new Path2D(), pU=new Path2D(), lv=L.stops.length>=2?lineLevels(L):null; let hasU=false;
    for(let i=0;i<segCount(L);i++){
      const a=L.stops[i], b=L.stops[(i+1)%n], g=groups.get(kk(a,b));
      let off=(g.indexOf(L.id)-(g.length-1)/2)*lwW*0.92; if(a>b) off=-off;
      const pts=off?offsetPts(L.paths[i],off):L.paths[i];
      if(i===0) p.moveTo(pts[0][0],pts[0][1]); else p.lineTo(pts[0][0],pts[0][1]);
      for(let j=1;j<pts.length;j++) p.lineTo(pts[j][0],pts[j][1]);
      // the same stretch split where the line goes underground, for the close-up map
      if(lv){ const raw=L.paths[i]; let u=lv.sU[i];
        for(let j=1;j<pts.length;j++){ const dl=Math.hypot(raw[j][0]-raw[j-1][0],raw[j][1]-raw[j-1][1]), a=pts[j-1], b=pts[j], cuts=[0]; for(const x of lv.bd) if(x>u&&x<u+dl) cuts.push((x-u)/dl); cuts.push(1);
          for(let c=1;c<cuts.length;c++){ const t0=cuts[c-1], t1=cuts[c], under=levelDep(lv,u+dl*(t0+t1)/2)>0.5, q=under?pU:pA; if(under) hasU=true; q.moveTo(a[0]+(b[0]-a[0])*t0,a[1]+(b[1]-a[1])*t0); q.lineTo(a[0]+(b[0]-a[0])*t1,a[1]+(b[1]-a[1])*t1); }
          u+=dl; } }
    }
    L._path=p; L._pA=pA; L._pU=hasU?pU:null;
  }
}
/* ---------- where a station stands in 3D ----------
   The map puts a station where the player clicked. In 3D two things move it a little:
   - a station by a railway station, an airport terminal or a coach station is drawn beneath that building (the
     nearest station to each building, if it is close enough), so passengers change under one roof;
   - a station on the main-line railway is moved off the tracks, to the side it is already on.
   The track does not kink at the station: it bends gently all the way from the stops either side (see st3Bend), so it
   arrives at the platform already pointing the right way. Nothing in the game changes, only what the 3D view draws. */
function st3Moves(){ const key=netVersion+'|'+Math.floor(months/12)+'|'+G.seed+'|'+(G.fac2||[]).length+'|'+(G.rail?G.rail.length:0);
  if(G._st3K===key&&G._st3) return G._st3; const out=new Map(); G._st3K=key; G._st3=out; if(w3d.noMove) return out;      // (a debugging switch to compare against)
  const used=stations.filter(s=>lines.some(L=>L.stops.length>=2&&L.stops.includes(s.id))); if(!used.length) return out;
  // how far a station may move: well under the distance to the stops either side, so the bend stays gentle
  const room=new Map(); for(const L of lines){ const n=L.stops.length; if(n<2) continue; for(let k=0;k<n;k++){ const s=stById(L.stops[k]); for(const j of [k-1,k+1]){ const o=stById(L.stops[L.loop?(j+n)%n:j]); if(!o||o===s) continue; const d=dist(s.x,s.y,o.x,o.y); room.set(s.id,Math.min(room.get(s.id)??1e9,d)); } } }
  const fits=(s,dx,dy)=>Math.hypot(dx,dy)<=0.42*(room.get(s.id)??0);
  // the buildings: the point beneath each that a metro station is entered from (the same points the 3D view uses)
  const T=[]; for(const st of [G.fac.station,...(G.fac2||[]).filter(f=>f.t==='rail')]){ if(!st) continue; const q=railSite(st); T.push({x:q.x-Math.sin(q.a)*q.sd*0.135,y:q.y+Math.cos(q.a)*q.sd*0.135,r:3.2}); }
  for(const ap of [G.fac.airport,...(G.fac2||[]).filter(f=>f.t==='air')]) if(ap&&ap.term&&ap.x!=null) T.push({x:ap.term.x,y:ap.term.y,r:4.5});
  if(G.rn) for(const co of [G.fac.coach,...(G.fac2||[]).filter(f=>f.t==='coach')]){ if(!co) continue; const q=coachSite(co); T.push({x:q.x+Math.sin(q.a)*0.13,y:q.y-Math.cos(q.a)*0.13,r:2.6}); }
  for(const t of T){ let best=null, bd=t.r; for(const s of used){ if(out.has(s.id)) continue; const d=dist(s.x,s.y,t.x,t.y); if(d<bd){ bd=d; best=s; } }
    if(best&&bd>0.05&&fits(best,t.x-best.x,t.y-best.y)) out.set(best.id,[t.x-best.x,t.y-best.y,1]); }
  // off the railway: the nearest point of the tracks, and out along the normal there to a clear distance
  // the platform's whole length counts, not only its middle: a line crossing the railway square on needs its platforms clear of it end to end
  const head=s=>{ for(const L of lines){ const k=L.stops.indexOf(s.id); if(k<0||L.stops.length<2) continue; const n=L.stops.length, a=stById(L.stops[L.loop?(k-1+n)%n:Math.max(0,k-1)]), c=stById(L.stops[L.loop?(k+1)%n:Math.min(n-1,k+1)]), dx=c.x-a.x, dy=c.y-a.y, l=Math.hypot(dx,dy); if(l>1e-6) return [dx/l,dy/l]; } return [1,0]; };
  const PH=0.45, CLR=0.24, clearAt=(x,y,h)=>{ for(let e=-PH;e<=PH+1e-6;e+=0.15) if(railDist(x+h[0]*e,y+h[1]*e)<CLR) return false; return true; };
  const rl=railV(); if(rl&&rl.length>1) for(const s of used){ if(out.has(s.id)||railDist(s.x,s.y)>PH+CLR+0.1) continue; const h=head(s); if(clearAt(s.x,s.y,h)) continue;
    let bd=1e9, px=0, py=0; for(let k=1;k<rl.length;k++){ const a=rl[k-1], b=rl[k]; if(Math.abs(a[0]-s.x)>3&&Math.abs(b[0]-s.x)>3) continue; const dx=b[0]-a[0], dy=b[1]-a[1], t=clamp(((s.x-a[0])*dx+(s.y-a[1])*dy)/(dx*dx+dy*dy||1e-9),0,1), qx=a[0]+dx*t, qy=a[1]+dy*t, d=Math.hypot(s.x-qx,s.y-qy); if(d<bd){ bd=d; px=qx; py=qy; } }
    let nx=s.x-px, ny=s.y-py, l=Math.hypot(nx,ny); if(l<1e-4){ const k=rl.findIndex(p=>dist(p[0],p[1],px,py)<1e-3), a=rl[Math.max(0,k-1)], b=rl[Math.min(rl.length-1,k+1)]; nx=-(b[1]-a[1]); ny=b[0]-a[0]; l=Math.hypot(nx,ny)||1; }
    nx/=l; ny/=l; let mv=null;
    for(const sg of [1,-1]){ for(let d=CLR;d<=PH+CLR+0.4;d+=0.06){ const x=px+nx*sg*d, y=py+ny*sg*d; if(!clearAt(x,y,h)||waterSD(x,y)<0.1) continue; if(fits(s,x-s.x,y-s.y)){ mv=[x-s.x,y-s.y,0]; break; } } if(mv) break; }
    if(mv) out.set(s.id,mv); }
  return out; }
function st3(s){ const m=st3Moves().get(s.id); return m?[s.x+m[0],s.y+m[1]]:[s.x,s.y]; }
// a stretch of track between two stops, moved with them: all of it at the stop's end, none at the far end, eased in between
function st3Bend(pp,a,b){ const M=st3Moves(), da=M.get(a), db=M.get(b); if(!da&&!db) return pp; pp=densify(pp,0.25); const cum=[0]; for(let i=1;i<pp.length;i++) cum.push(cum[i-1]+Math.hypot(pp[i][0]-pp[i-1][0],pp[i][1]-pp[i-1][1])); const len=cum[cum.length-1]||1;
  return pp.map((p,i)=>{ const s=smooth(cum[i]/len,0,1), wa=1-s; return [p[0]+(da?da[0]*wa:0)+(db?db[0]*s:0),p[1]+(da?da[1]*wa:0)+(db?db[1]*s:0)]; }); }
