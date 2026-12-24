/* ---------- loop ---------- */
let clockUIt=0, lastDt=0;
function clockShow(){ const e=$('#clockLbl'), s=t('year',{y:Math.floor(months/12)+1,m:months%12+1}); if(e.textContent!==s) e.textContent=s; }
// whatever goes wrong in one frame, the next one is still asked for: a mistake costs a frame, not the game (see 33-recover)
function frame(ts){ try{ frameStep(ts); }catch(e){ frameErr(e); } finally { requestAnimationFrame(frame); } }
function frameStep(ts){
  /* A screen that refreshes 90, 120 or 144 times a second would have everything drawn more often for no visible gain, and
     the machine runs hot for it: frames are held to sixty a second. They are counted on a beat of 1/60 s rather than by
     a fixed gap: a gap of 14.5 ms let a 144 Hz screen through only every third refresh (48 a second) and a 90 Hz one
     every other (45). A screen of about 70 Hz or less has every refresh drawn, as before. */
  { const raw=ts-(frame.seen||ts); frame.seen=ts; if(raw>0&&raw<100) frame.iv=frame.iv?frame.iv*0.9+raw*0.1:raw;
    const iv=frame.iv||16.7;
    if(iv<14){ const due=(frame.due||0)-iv*0.5; if(ts<due){ return; } frame.due=ts-(frame.due||0)>50?ts+16.667:frame.due+16.667; } }
  // in 3D, frames are held to the rate the view runs at (60 or 30 a second: see W3D_Q), on a steady beat. A frame that came late
  // moves the beat on from itself rather than being made up by one that follows straight after: 33, 50, 16 ms is a stutter
  if(watch.on&&watch.view==='3d'&&w3d.ready&&w3d.fps<60){ const iv=1000/w3d.fps; if(!(w3d.beat>0)||ts-w3d.beat>iv*3) w3d.beat=ts; if(ts<w3d.beat-4){ return; } w3d.beat=Math.max(w3d.beat+iv,ts+iv-6); }
  const raw=ts-lastTs, dt=Math.min(0.1,raw/1000||0); lastTs=ts; lastDt=dt;
  if(!paused){ trainT+=dt*5*speedMul; if(!watch.on){ growthAcc+=dt*speedMul; if(growthAcc>=3){ growthAcc=0; doGrowth(); } } }      /* while watching the city holds still: it grows again on the way out */
  if(jobs.length) runJobs(6);
  if(stroke&&stroke.drawing){ strokeFrame(dt,ts); updateLiveEst(ts); }
  if(watch.on) watchTick(dt,ts); else assistTick();
  { const show=touchMode&&tool==='build'&&!!(stroke&&stroke.drawing&&!stroke.done); const fb=$('#fab'); if(fb.hidden===show) fb.hidden=!show; }
  if(camAnim&&motionLow()) camAnim.dur=1;
  if(camAnim){ const f=clamp((ts-camAnim.t0)/camAnim.dur,0,1), e=f<0.5?2*f*f:1-Math.pow(-2*f+2,2)/2; cam.x=lerp(camAnim.x0,camAnim.x1,e); cam.y=lerp(camAnim.y0,camAnim.y1,e); cam.s=lerp(camAnim.s0,camAnim.s1,e); clampCam(); if(f>=1) camAnim=null; }
  if(baseJob&&baseRows(baseJob,30)){ if(base2.width!==base.width){ base2.width=base.width; base2.height=base.height; } b2ctx.putImageData(baseJob.img,0,0); baseJob=null; baseFadeAt=ts; }
  frameN++; const busy=!!(stroke&&stroke.drawing)||!!camAnim||ts-lastInteract<400;
  if(watch.on&&watch.view==='3d'&&w3d.ready){ const t0=performance.now(); w3dFrame(dt); const d=performance.now()-t0; if(window.__mcProf&&d>14) window.__mcProf.push(['w3dFrame',Math.round(d),w3d.veil?'veil':w3d.lj?'build':w3d.reveal?'reveal':w3d.gj?'ground':'-']); }
  else if(busy||watch.on||W3D_Q.fps>=60||frameN%2===0){      /* the map is drawn at the frame rate chosen in the settings (on its own, a phone's 30); at 30, while nothing is being dragged or drawn it is redrawn every other frame */
    const sig=drawDirty+'|'+cam.x+','+cam.y+','+cam.s+','+cvs.width+','+cvs.height+','+layerVer+'|'+netVersion+'|'+months+'|'+tool+'|'+heatMode+'|'+LANG+'|'+(G.stage||0)+'|'+(G.rn?G.rn.ver:0)+'|'+P2.ver+'|'+bldVer+'|'+activeLineId+'|'+(hover?hover.id:'')+'|'+(hoverWorld?hoverWorld[0]+','+hoverWorld[1]:'')+'|'+(hoverFlow&&sim&&sim.flows?sim.flows.indexOf(hoverFlow):'')+'|'+(sim?sim.riders+','+sim.avg:'')+'|'+lastSugg.length+':'+lastSugg.map(o=>o.type+(o.x|0)+','+(o.y|0)).join(';')+'|'+(G.projects||[]).length+'|'+paused;
    if(!busy&&!watch.on&&!drawBusy&&!jobs.length&&sig===drawSig&&ts-drawAt<1000){ if(ts-clockUIt>250){ clockUIt=ts; clockShow(); } return; }      /* it would be the same picture: left as it is */
    drawSig=sig; drawAt=ts; const t0=performance.now(); draw(); if(jobs.length) drawBusy=true; const dd=performance.now()-t0; drawEMA=drawEMA*0.9+dd*0.1; if(window.__mcProf&&dd>12) window.__mcProf.push(['draw',Math.round(dd)]); }
  if(ts-clockUIt>250){ clockUIt=ts; clockShow(); }
}
// one simulated month, split into steps; the frame loop runs them a few milliseconds at a time
function doGrowth(sync){
  if((jobs.length||pendingImpact)&&!sync) return;    // previous month still settling, or an edit is being measured: wait
  months++;
  const used=stations.filter(st=>lines.some(L=>L.stops.length>=2&&L.stops.includes(st.id))); let before=null, trRand=null;
  const steps=[
    function*(){ before=used.map(catchment); const d=yield* growthGen(); growth.active=stations.length>0||d>0.3;
      const gains=used.map((st,i)=>({st,g:catchment(st)-before[i]})).filter(o=>o.g>250).sort((a,b)=>b.g-a.g).slice(0,5);
      const now=performance.now(); gains.slice(0,speedMul>1?2:4).forEach((o,i)=>{ if(floats.some(f=>f.sid===o.st.id&&now-f.t0<2600)) return; floats.push({sid:o.st.id,x:o.st.x,y:o.st.y,txt:'+'+fmtN(o.g),t0:now+i*160}); });
      yearReview();
      { const ev=growth.todEv||[]; growth.todEv=null; ev.slice(0,3).forEach((o,i)=>{ if(floats.some(f=>f.sid===o.st.id&&now-f.t0<2600)) return; floats.push({sid:o.st.id,x:o.st.x,y:o.st.y,txt:o.type==='grade'?t('todGrade')[o.g]:t('svcName')[o.tier],t0:now+600+i*300,big:true}); });
        const o=ev[0]; if(o){ news(o.type==='grade'?t('todUp',{s:nm(o.st.name),g:t('todGrade')[o.g]}):t('todExp',{s:nm(o.st.name),v:t('svcName')[o.tier]}),1); SFX.up(); persistSoon(); } } },
    ()=>{ const now=performance.now();
      if(months%12===0) bldBump();
      if(months%12===0&&sim){ const fs=checkFacilities(cityLevel(sim.riders)); if(fs.length){ bldBump(); buildPaths(); const f=fs[0], pt=facPoint(f); news(t('facNew',{f:nm(facName(f))}),3); SFX.level(); floats.push({x:pt.x,y:pt.y,txt:nm(facName(f)),t0:now,big:true}); burst(60,vw/2,140,1.6); persistSoon(); } } },
    ()=>{ petEvent(petitionCheck(true)); petCard(); },
    function*(){ if(months%6!==3||!sim) return; const up=yield* autoOps(); if(up.length){ const L=up[0], [t0,t1,n]=svcTimes(L), a=stById(L.stops[0]), b=stById(L.stops[L.stops.length-1]); news(t('svcAuto')+t('svcUp',{l:lineName(L),s:t('svcName')[L.svc],a:nm(a.name),b:nm(b.name),m0:Math.round(t0),m1:Math.round(t1),n}),1); SFX.up(); changed(); } },
    function*(){ const pe=yield* projectsTick(), now=performance.now(); if(pe.length){ yield; let nr=false; pe.forEach(o=>{ if(o.type==='start'||o.type==='gone') nr=true; }); if(nr){ if(pe.some(o=>o.type==='gone')){ G._keepK=null; bldBump(); if(typeof w3d!=='undefined'&&w3d) w3d.pjSig=null; } buildPaths(); }
        pe.forEach((o,i)=>floats.push({x:o.p.x,y:o.p.y,txt:nm(projName(o.p)),t0:now+i*300,big:true}));
        for(const o of pe) news(t(o.type==='start'?'projStart':o.type==='done'?'projDone':o.type==='warn'?'projWarn':o.why==='urban'?'projUrban':'projShut',{p:nm(projName(o.p))}),o.type==='start'?1:2,'proj:'+o.p.s); const o=pe[pe.length-1]; if(o.type==='done'){ SFX.level(); burst(40,vw/2,140,1.2); } else SFX.up(); persistSoon(); } },
    function*(){ const now=performance.now(), wasK=cityKey(); const ev=evolvePlaces(); if(ev.length){ yield; let nr=false; ev.forEach(o=>{ if(roadForPlace(o.x,o.y,o.tier)) nr=true; }); if(nr){ yield; buildPaths(); } ev.forEach((o,i)=>{ floats.push({x:o.x,y:o.y,txt:nm(o.to),t0:now+i*300,big:true}); }); const o=ev[0];
        const cu=ev.find(o=>o.tier===4); if(cu){ refreshSign(); news(t('cityUp',{a:nm(cu.from),b:nm(cu.to),r:nm({k:cityKey()}),n:regionCities().length}),3); SFX.level(); burst(60,vw/2,140,1.4); if(wasK!==cityKey()) news(t('becameRegion',{c:nm({k:'city'}),r:nm({k:'region'})}),3); }
        else news(o.type==='new'?t('placeNew',{b:nm(o.to)}):t(nm(o.from)===nm(o.to)?'placeUp2':'placeUp',{a:nm(o.from),b:nm(o.to),t:t('tierName')[o.tier]}),1); SFX.up(); persistSoon(); } },
    // the month's street work in pieces, so no single piece is long enough to be felt
    ()=>{ if(G.rn) rnGrow(G.rn,140); }, ()=>{ if(G.rn) rnGrow(G.rn,140); }, ()=>{ if(G.rn) rnGrow(G.rn,140); },
    // … and the year's: each on its own, in the same order as ever (together they were the longest single piece of the month)
    // the month's twenty trips on the streets, five at a time off one run of the dice: the same twenty as ever
    ()=>{ trRand=G.rn?simRand(37):null; if(trRand) rnTraffic(G.rn,5,trRand); }, ()=>{ if(trRand&&G.rn) rnTraffic(G.rn,5,trRand); }, ()=>{ if(trRand&&G.rn) rnTraffic(G.rn,5,trRand); }, ()=>{ if(trRand&&G.rn) rnTraffic(G.rn,5,trRand); trRand=null; },
    ()=>{ if(G.rn&&months%12===0) rnWiden(G.rn); },
    ()=>{ if(G.rn&&months%12===0) rnTidy(G.rn); }, ()=>{ if(G.rn&&months%12===0) rnWaterTidy(G.rn); }, ()=>{ if(G.rn&&months%12===0) airAccess(); }, ()=>{ if(G.rn&&months%12===0) facAccess(); }, ()=>{ if(G.rn&&months%12===0) facReach(); }, ()=>{ if(G.rn&&months%12===6) rnBridges(G.rn); },
    ()=>{ relocate(0.03); },
    ()=>{ buildHeat(); updatePop(); if(months%6===0) persistSoon(); },
    ()=>{ scheduleSim(); }
  ];
  if(sync){ steps.forEach(f=>{ const r=f(); if(r&&r.next) while(!r.next().done); }); return; }
  jobs.push(...steps);
}
function runJobs(budget){ const t0=performance.now(), pf=window.__mcProf;
  // a job is a function, or a generator that yields between its heavier stages
  while(jobs.length){ const j=jobs[0], a=performance.now(); if(j.next){ if(j.next().done) jobs.shift(); } else { jobs.shift(); const r=j(); if(r&&r.next) jobs.unshift(r); }
    if(pf){ const d=performance.now()-a; if(d>4) pf.push(['job',(j.next?'gen':String(j).slice(0,50)),Math.round(d)]); } if(performance.now()-t0>budget) break; } }
function updatePop(){
  $('#popLbl').textContent=fmtN(G.popTotal);
  const dp=G.popTotal-growth.pop0; $('#popDelta').textContent=Math.abs(dp)>=5000?(dp>0?'+':'−')+fmtN(Math.abs(dp)):'';
  $('#popDelta').style.color=dp<0?'var(--bad)':'var(--good)';
}
