/* ================= development projects: a new industrial estate, science park, resort or university pulls people in ================= */
// pull: how strongly it draws new homes; jobs: workplaces it adds; d: distance band from the centre; max: per city; late: needs a bigger city
const PROJ={
  ind:{pull:0.9,sg:7,jobs:0.7,d:[35,85],max:3}, tech:{pull:1.1,sg:7,jobs:0.85,d:[25,55],max:2}, univ:{pull:1.0,sg:6,jobs:0.45,d:[25,60],max:2},
  beach:{pull:0.8,sg:6,jobs:0.3,d:[20,90],max:1}, scenic:{pull:0.6,sg:6,jobs:0.25,d:[30,100],max:1}, theme:{pull:0.85,sg:6,jobs:0.4,d:[25,60],max:1},
  hist:{pull:0.6,sg:5,jobs:0.25,d:[25,90],max:1}, spa:{pull:0.55,sg:5,jobs:0.25,d:[35,100],max:1}, port:{pull:0.7,sg:7,jobs:0.65,d:[30,85],max:1},
  ent:{pull:1.0,sg:6,jobs:0.6,d:[12,32],max:1,late:1,dense:0.9}, fin:{pull:1.2,sg:7,jobs:1.3,d:[14,34],max:1,late:1,dense:1.1},
  gov:{pull:1.3,sg:8,jobs:1.0,d:[28,52],max:1,late:1}, arena:{pull:0.7,sg:6,jobs:0.35,d:[18,45],max:1,late:1},
  hosp:{pull:0.9,sg:6,jobs:0.8,d:[14,40],max:1}, expo:{pull:0.7,sg:6,jobs:0.5,d:[18,50],max:1,late:1}, logi:{pull:0.5,sg:7,jobs:0.7,d:[30,90],max:2,dense:0.3}, zoo:{pull:0.6,sg:6,jobs:0.25,d:[22,60],max:1},
  farm:{pull:0.6,sg:7,jobs:0.35}, resort:{pull:0.75,sg:6,jobs:0.3}, wetland:{pull:0.5,sg:6,jobs:0.1}, wind:{pull:0.1,sg:4,jobs:0.1},      /* only in the countryside: see RURAL_TYPES */
  air:{pull:0.8,sg:9}, rail:{pull:0.95,sg:6}, coach:{pull:0.5,sg:5}};
// a port or a beach needs the sea itself, not a river bank; inland maps have neither
function seaNear(x,y,r){ if(G.geo==='inland') return false; x=Math.round(x); y=Math.round(y); for(let yy=Math.max(0,y-r);yy<=Math.min(H-1,y+r);yy++) for(let xx=Math.max(0,x-r);xx<=Math.min(W-1,x+r);xx++) if(G.water[yy*W+xx]===1&&(xx-x)**2+(yy-y)**2<=r*r) return true; return false; }
const PROJ_TYPES=['ind','tech','univ','beach','scenic','theme','hist','spa','port','ent','fin','gov','arena','hosp','expo','logi','zoo'];
const PROJ_BUILD=12;   // months under construction
/* The countryside is developed too, and goes on being: a resort by a lake, a scenic area in the hills, hot springs, an
   industrial estate on a main road, a farming base on the plain. Any of them may be started, some months, near a
   village well out of town; there is no count of them, only room (they keep apart). Each brings work and people to
   the village beside it, which can then grow into a town and beyond without waiting for a metro. */
const RURAL_TYPES=['farm','resort','scenic','spa','ind','beach','wetland','wind'], RURAL_MAX={farm:2,resort:2,scenic:2,spa:1,ind:2,beach:1,wetland:2,wind:2}, RURAL_NEAR=12;
// how many the open country has room for: about ten on the whole map, each well apart from every other development
function ruralCap(){ const B=G.bounds; return Math.ceil((B[2]-B[0])*(B[3]-B[1])/(W*H)*10); }
function ruralNear(x,y,r){ return (G.projects||[]).some(p=>p.r&&p.done&&dist(p.x,p.y,x,y)<(r||RURAL_NEAR)); }
function siteRural(type,R){
  const B=G.bounds, M=G.centers[0], ps=allPlaces(), pj=G.projects||[], RAc=growth.roadAcc, vs=G.villages.filter(v=>!v.gone&&inB(v.x,v.y,4)), big=G.centers.filter(c=>c===M||c.cbd||c.name.k==='shi'); let best=null, bs=-1e9;
  for(let tr=0;tr<700;tr++){
    const x=B[0]+8+R()*(B[2]-B[0]-16), y=B[1]+8+R()*(B[3]-B[1]-16), i=Math.round(y)*W+Math.round(x);
    if(G.water[i]||growth.S[i]<0.2||G.D[i]>0.14) continue;                              // open country
    if(big.some(c=>dist(c.x,c.y,x,y)<(c===M?38:24))) continue;                           // well out of town
    if(ps.some(p=>dist(p.x,p.y,x,y)<3.5)||pj.some(p=>dist(p.x,p.y,x,y)<26)) continue;
    if(dist(x,y,G.fac.airport.x,G.fac.airport.y)<16||(G.fac2||[]).some(f=>dist(f.x,f.y,x,y)<14)) continue;
    let vd=1e9; for(const v of vs) vd=Math.min(vd,dist(v.x,v.y,x,y)); if(type==='wind'?(vd<5||vd>16):vd>10) continue;   // beside a village: it is the village that gains (turbines stand off from the houses)
    const ra=RAc?RAc[i]:0.5, e=G.e[i], dw=G.dw[i], pk=G.pk[i], flat=1-smooth(e,0.3,0.6), by=1-vd/10; let sc;
    if(type==='farm'){ if(e>0.42||pk>0.3) continue; sc=1.1*flat+0.5*ra+0.6*by+0.3*(dw<8?1:0); }
    else if(type==='resort'){ if(dw>9&&pk<0.16) continue; sc=0.9*(dw<9?1-Math.abs(dw-3.5)/6:0)+0.7*smooth(pk,0.1,0.26)+0.4*ra+0.4*by; }
    else if(type==='scenic'){ if(e<0.38) continue; sc=0.8*smooth(e,0.38,0.6)+0.6*smooth(pk,0.15,0.3)+0.3*ra+0.3*by; }
    else if(type==='spa'){ if(e<0.42) continue; sc=smooth(e,0.42,0.7)+0.3*ra+0.3*smooth(pk,0.1,0.25)+0.3*by; }
    else if(type==='beach'){ if(dw>7||dw<2||!seaNear(x,y,8)) continue; sc=1-Math.abs(dw-3.5)/4+0.4*ra+0.3*by; }
    else if(type==='wetland'){ if(dw>5||dw<1||e>0.32) continue; sc=1-Math.abs(dw-2.5)/4+0.5*smooth(pk,0.05,0.2)+0.3*by+0.2*ra; }      // low ground by a lake, a river or the shore
    else if(type==='wind'){ const coast=dw<5&&seaNear(x,y,7); if(e<0.45&&!coast) continue; sc=smooth(e,0.45,0.7)+(coast?0.7:0)+0.2*ra; }      // a ridge, or an open shore
    else sc=1.3*ra+0.8*flat+0.5*by;                                                       // ind: on a road, on the flat
    sc+=R()*0.35; if(sc>bs){ bs=sc; best={x,y}; }
  }
  return best;
}
// one may be started this month: more often the more country is open, never two within fourteen months, none in the first two years
function* ruralTick(ev){
  if(months<30||months-(G.lastRural||0)<20||months-(G.lastProj||0)<8||G.projects.filter(p=>!p.done).length>=1) return;
  const B=G.bounds, open=(B[2]-B[0])*(B[3]-B[1])/(W*H), nr=G.projects.filter(p=>p.r).length, R=mulberry32((G.seed*131+nr*17+months*7919)>>>0);
  if(nr>=ruralCap()||R()>=0.035+0.045*open) return;
  const have=t=>G.projects.filter(p=>p.r&&p.t===t).length, last=G.projects.filter(p=>p.r).slice(-2).map(p=>p.t), tries=RURAL_TYPES.filter(t=>have(t)<RURAL_MAX[t]).map(t=>[t,R()+(last.includes(t)?-0.8:0)-0.4*have(t)]).sort((a,b)=>b[1]-a[1]).map(o=>o[0]);
  for(const t of tries){ yield; const site=siteRural(t,R); if(!site) continue; yield;
    const p={t,x:Math.round(site.x*10)/10,y:Math.round(site.y*10)/10,s:freshSeed(site.x,site.y),m0:months,done:false,r:1};
    G.projects.push(p); G.lastRural=months; const np=nearestPlace(p.x,p.y); if(np&&dist(np.x,np.y,p.x,p.y)>3) routeRoad(p,np,'art'); yield; if(G.rn) yield* rnPruneAirG(); ev.push({type:'start',p}); break; }
}
function projName(p){ return {k:'p_'+p.t,s:p.s}; }
function projDone(p){ return months-p.m0>=PROJ_BUILD; }
function siteProject(type,R){
  const B=G.bounds, M=G.centers[0], ps=allPlaces(), pj=G.projects||[], RAc=growth.roadAcc, P=PROJ[type]; let best=null, bs=-1e9;
  for(let tr=0;tr<800;tr++){
    const x=B[0]+8+R()*(B[2]-B[0]-16), y=B[1]+8+R()*(B[3]-B[1]-16), i=Math.round(y)*W+Math.round(x);
    if(G.water[i]||growth.S[i]<0.2||G.D[i]>(P.dense||0.45)) continue;
    const dm=dist(x,y,M.x,M.y); if(dm<P.d[0]||dm>P.d[1]) continue;
    if(ps.some(p=>dist(p.x,p.y,x,y)<(type==='hist'?2.5:6))||pj.some(p=>dist(p.x,p.y,x,y)<18)) continue;
    if(dist(x,y,G.fac.airport.x,G.fac.airport.y)<16||(G.fac2||[]).some(f=>dist(f.x,f.y,x,y)<14)) continue;
    const ra=RAc?RAc[i]:0.5, e=G.e[i], dw=G.dw[i], pk=G.pk[i], flat=1-smooth(e,0.3,0.6), mid=1-Math.abs(dm-(P.d[0]+P.d[1])/2)/(P.d[1]-P.d[0]); let sc;
    if(type==='ind') sc=1.4*ra+0.8*flat+0.5*mid;
    else if(type==='tech'){ let near=0; for(const c of G.centers) if(c!==M){ const d=dist(c.x,c.y,x,y); if(d>8&&d<34) near=Math.max(near,1-d/34); } sc=ra+1.2*near+0.4*mid; }
    else if(type==='univ') sc=0.9*smooth(pk,0.12,0.3)+0.6*ra+0.5*mid;
    else if(type==='beach'){ if(dw>7||dw<2||!seaNear(x,y,8)) continue; sc=1-Math.abs(dw-3.5)/4+0.5*ra; }
    else if(type==='scenic'){ if(e<0.4) continue; sc=0.8*smooth(e,0.4,0.6)+0.6*smooth(pk,0.15,0.3)+0.4*ra; }
    else if(type==='theme') sc=0.9*flat+0.8*ra+0.4*(dw<10?1:0)+0.4*mid;
    else if(type==='hist'){ const v=G.villages.find(v=>!v.born&&dist(v.x,v.y,x,y)<6); if(!v) continue; sc=0.6*smooth(e,0.3,0.55)+0.5*(dw<6?1:0)+0.4*smooth(pk,0.1,0.25)+0.3*ra; }
    else if(type==='spa'){ if(e<0.45) continue; sc=smooth(e,0.45,0.7)+0.3*ra+0.3*smooth(pk,0.1,0.25); }
    else if(type==='port'){ if(dw>5||dw<1.5||!seaNear(x,y,6)) continue; sc=0.8*flat+0.8*ra+0.3*mid; }
    else if(type==='ent') sc=0.8*(dw<6?1:0)+0.7*ra+0.4*mid;
    else if(type==='fin'){ let rl=1e9; for(let k=0;k<G.rail.length;k+=3) rl=Math.min(rl,dist(x,y,G.rail[k][0],G.rail[k][1])); sc=0.7*(dw<6?1:0)+0.6*(rl<6?1:0)+0.8*ra+0.3*mid; }
    else if(type==='gov') sc=0.9*flat+0.6*ra+0.5*mid+0.3*smooth(pk,0.1,0.25)-0.6*Math.min(1,G.D[i]*3);
    else if(type==='hosp') sc=0.9*flat+1.0*ra+0.5*mid+0.5*smooth(G.D[i],0.08,0.3);                       // a medical centre: on a main road at the edge of where people already live
    else if(type==='expo'||type==='logi'){ let da=dist(x,y,G.fac.airport.term.x,G.fac.airport.term.y); for(const f of (G.fac2||[])) if(f.t==='air') da=Math.min(da,dist(x,y,f.term.x,f.term.y)); const ap=da>10&&da<40?1-Math.abs(da-22)/22:0;
      if(type==='expo') sc=0.9*flat+0.9*ra+0.9*ap+0.3*mid;                                                // exhibition halls: flat ground, a motorway, the airport a short drive off
      else { let rl=1e9; for(let k=0;k<G.rail.length;k+=3) rl=Math.min(rl,dist(x,y,G.rail[k][0],G.rail[k][1])); sc=1.2*ra+0.8*flat+0.7*ap+0.5*(rl<8?1:0)+0.3*mid; } }      // a logistics park: roads above all, then the airport and the railway
    else if(type==='zoo'){ if(pk<0.08) continue; sc=0.9*smooth(pk,0.08,0.26)+0.5*ra+0.4*mid+0.3*flat; }          // a zoo: wooded ground on the edge of town
    else sc=0.9*flat+0.9*ra+0.4*mid;
    sc+=R()*0.35; if(sc>bs){ bs=sc; best={x,y}; }
  }
  return best;
}
/* Not everything that opens lasts.
   A place that lives on visitors (a resort, hot springs, a beach, a theme park, a zoo, exhibition halls, an
   entertainment quarter, an arena) needs people able to reach it: a metro station within a kilometre, or enough
   living round it. With neither, three years after opening it is in trouble (the city is told), and a year and a half
   later, if nothing has changed, it shuts. A line there saves it.
   And the country does not stay country: when the town has grown round a farming base, a wind farm, a resort or hot
   springs, the ground is worth more as streets and houses, and it makes way for them. */
const PROJ_LIVE=new Set(['resort','spa','beach','theme','zoo','expo','ent','arena']), PROJ_RURAL=new Set(['farm','wind','resort','spa']);
function projLonely(p){ if(petNearest(p.x,p.y).d<=6.5) return false; return popAround(p.x,p.y,7)<2.5e4; }
function projUrban(p){ let s=0, k=0; for(let y=Math.max(0,Math.round(p.y)-5);y<=Math.min(H-1,Math.round(p.y)+5);y++) for(let x=Math.max(0,Math.round(p.x)-5);x<=Math.min(W-1,Math.round(p.x)+5);x++){ const d2=(x-p.x)**2+(y-p.y)**2; if(d2>25||d2<1.5||G.water[y*W+x]) continue; s+=G.D[y*W+x]; k++; } return k>20&&s/k>=0.42; }
function projClose(p){ G.projects=G.projects.filter(q=>q!==p); if(p.done) boostJobs(p.x,p.y,-PROJ[p.t].jobs); for(const a of G.agents) if(a.fun&&dist(a.wx,a.wy,p.x,p.y)<1.6){ a.fun=0; a.kind='commute'; } }      /* those who came here for the day go back to ordinary lives (and find work elsewhere as they move) */
function projLife(ev){ const pt=typeof petition!=='undefined'&&petition?petition:null;
  for(const p of G.projects.slice()){ if(!p.done||(months+(p.s>>>0))%12||!inB(p.x,p.y)||(pt&&dist(pt.x,pt.y,p.x,p.y)<1)) continue; const open=months-p.m0-PROJ_BUILD;      /* each looked at once a year, in its own month */
    if(PROJ_RURAL.has(p.t)&&open>=24&&projUrban(p)){ projClose(p); ev.push({type:'gone',p,why:'urban'}); continue; }
    if(!PROJ_LIVE.has(p.t)||open<36) continue;
    if(!projLonely(p)){ if(p.warn) delete p.warn; continue; }
    if(!p.warn){ p.warn=months; ev.push({type:'warn',p}); } else if(months-p.warn>=18){ projClose(p); ev.push({type:'gone',p,why:'empty'}); } } }
// called once a month; returns events for the UI
function* projectsTick(){
  G.projects=G.projects||[]; const ev=[];
  for(const p of G.projects) if(!p.done&&projDone(p)){ p.done=true; boostJobs(p.x,p.y,PROJ[p.t].jobs); ev.push({type:'done',p}); }
  projLife(ev);
  const active=G.projects.filter(p=>!p.done).length, gap=G.projects.length?22+(hashInt(G.seed*31+G.projects.length)%13):10;      /* one at a time, two to three years apart */
  if(active<1&&months-(G.lastProj||0)>=gap){
    G.lastProj=months;
    const R=mulberry32(G.seed*97+G.projects.length*13+months), recent=G.projects.slice(-5).map(p=>p.t), big=months>=48||G.popTotal>=growth.pop0*1.2;
    const ok=PROJ_TYPES.filter(t=>(!PROJ[t].late||big)&&G.projects.filter(p=>p.t===t&&!p.r).length<PROJ[t].max);
    // never the same kind twice in a row; prefer kinds the city hasn't seen lately; big-city kinds get a nudge once unlocked
    const tries=ok.map(t=>[t,R()+(recent.includes(t)?-1.5:0)+(recent[recent.length-1]===t?-5:0)+(PROJ[t].late?0.35:0)]).sort((a,b)=>b[1]-a[1]).map(o=>o[0]);
    for(const t of tries){ yield; const site=siteProject(t,R); if(!site) continue; yield;
      const p={t,x:Math.round(site.x*10)/10,y:Math.round(site.y*10)/10,s:freshSeed(site.x,site.y),m0:months,done:false};
      G.projects.push(p); const np=nearestPlace(p.x,p.y); if(np&&dist(np.x,np.y,p.x,p.y)>5) routeRoad(p,np,'art'); yield; if(G.rn) yield* rnPruneAirG(); ev.push({type:'start',p}); break; }
  }
  if(!ev.some(o=>o.type==='start')) yield* ruralTick(ev);
  return ev;
}
// extra newcomers drawn in by projects that are being built or just opened
function projectInflow(){ let f=0; for(const p of (G.projects||[])){ const age=months-p.m0; if(age<PROJ_BUILD+36) f+=age<PROJ_BUILD?0.0002:0.00035; } return f; }
