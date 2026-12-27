/* ---------- sim scheduling + UI ---------- */
// the network is measured in one task, the panels and rewards follow in the next, so no single task grows long enough to stutter
function scheduleSim(){ clearTimeout(simTimer); simTimer=setTimeout(()=>{ if(scheduleSim.busy){ scheduleSim.again=true; return; } scheduleSim.busy=true;
  jobs.push(function*(){ const pf=window.__mcProf, T=[performance.now()], m=()=>{ if(pf) T.push(performance.now()); };
    try{ const v=netVersion, g=runSimGen(); let r; while(!(r=g.next()).done){ yield; if(netVersion!==v){ scheduleSim.again=true; return; } }
      const tm=(n,f)=>{ const a=performance.now(); f(); const d=performance.now()-a; if(pf&&d>8) pf.push(['ui',n,Math.round(d)]); };
      sim=r.value; railNotice(); yield; tm('metrics',updateMetrics); yield; tm('lines',renderLines); yield;
      if(heatMode==='commute') tm('cheat',buildCommuteHeat); if(pendingImpact){ const pi=pendingImpact; pendingImpact=null; tm('impact',()=>showImpact(pi)); } yield; tm('sugg',renderSuggestions); yield; tm('thru',()=>announceThrough(!progressReady)); yield; tm('prog',()=>progressCheck(!progressReady)); progressReady=true; }
    catch(e){ pendingImpact=null; throw e; }      /* the city waits for an edit to be measured: a measurement that failed must not hold it for ever */
    finally { scheduleSim.busy=false; if(scheduleSim.again){ scheduleSim.again=false; scheduleSim(); } } }); },60); }
const KB=4, kw=Math.ceil(W/KB), kh=Math.ceil(H/KB);
function blockGrid(val){ const sum=new Float64Array(kw*kh), n=new Float64Array(kw*kh); G.agents.forEach((a,i)=>{ const k=clamp(Math.floor(a.hy/KB),0,kh-1)*kw+clamp(Math.floor(a.hx/KB),0,kw-1); sum[k]+=val(a,i); n[k]++; }); return {sum,n}; }
function blurGrid(v,w){ const o=new Float64Array(v.length), on=new Float64Array(v.length); for(let y=0;y<kh;y++) for(let x=0;x<kw;x++) for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=kw||Y>=kh) continue; const f=(dx||dy)?0.5:1; o[y*kw+x]+=v[Y*kw+X]*f; on[y*kw+x]+=w[Y*kw+X]*f; } return [o,on]; }
function gridCanvas(colorAt){ const c=document.createElement('canvas'); c.width=kw; c.height=kh; const x=c.getContext('2d'), im=x.createImageData(kw,kh); for(let i=0;i<kw*kh;i++){ const col=colorAt(i); if(!col) continue; im.data.set(col,i*4); } x.putImageData(im,0,0); return c; }
function buildCommuteHeat(){
  if(!sim) return; const {sum,n}=blockGrid(a=>a.t); const [bs,bn]=blurGrid(sum,n);
  const ramp=[[44,180,110],[240,200,60],[230,100,60],[170,30,60]];
  if(!G.landFrac){ const lf=new Float32Array(kw*kh); for(let y=0;y<H;y++) for(let x=0;x<W;x++) if(!G.water[y*W+x]) lf[Math.floor(y/KB)*kw+Math.floor(x/KB)]+=1/(KB*KB); G.landFrac=lf; }
  heatVer++; commuteCanvas=gridCanvas(i=>{ if(bn[i]<0.6||G.landFrac[i]<0.15) return null; const tv=clamp((bs[i]/bn[i]-18)/45,0,1)*(ramp.length-1), k=Math.min(ramp.length-2,Math.floor(tv)), f=tv-k; const c=ramp[k].map((v,j)=>v+(ramp[k+1][j]-v)*f); return [c[0],c[1],c[2],Math.min(220,60+bn[i]*16)*Math.min(1,G.landFrac[i]*1.3)]; });
}
function showImpact(before){
  const dA=sim.avg-before.avg, dS=(sim.share-before.share)*100, dC=(sim.cover-before.cover)*100;
  if(Math.abs(dA)<0.05&&Math.abs(dS)<0.05&&Math.abs(dC)<0.5) return;
  const f=(v,unit,goodNeg)=>{ const good=goodNeg?v<0:v>0; return `<b class="${Math.abs(v)<0.05?'':good?'good':'bad'}">${v>0?'+':v<0?'−':'±'}${Math.abs(v).toFixed(1)}${unit}</b>`; };
  const el=$('#impact'); el.innerHTML=`<span class="ttl">${t('impTitle')}</span><span class="it"><span>${t('impAvg')}</span>${f(dA,' '+t('min'),true)}</span><span class="it"><span>${t('impShare')}</span>${f(dS,'%')}</span><span class="it"><span>${t('impWalk')}</span>${f(dC,'%')}</span>`;
  el.hidden=false; clearTimeout(showImpact.tm); showImpact.tm=setTimeout(()=>el.hidden=true,5000);
  // where it changed: per-block change in commute time of the people living there
  const {sum,n}=blockGrid((a,i)=>before.h[i]===a.hx+a.wy*7?(before.t[i]||a.t)-a.t:0); const [bs,bn]=blurGrid(sum,n);
  heatVer++; flashCanvas=gridCanvas(i=>{ if(bn[i]<0.6) return null; const v=bs[i]/bn[i]; if(Math.abs(v)<0.3) return null; const a=Math.min(230,Math.abs(v)/6*230); return v>0?[30,200,110,a]:[230,60,60,a]; });
  flashAt=performance.now();
}
let markAt=0, markOnly=null, aLabAt=0, aLabOnly=null;      // see markFade
/* What the map has already shown. The suggestions and the assistant's plans are worked out again every month, and the
   same one comes back a little moved, in another place in the list, or after missing a month; each is matched to what
   was shown before (same kind, same lines, ends within a few cells, seen in the last three years) and only one with
   no match counts as new: its marker alone comes up, then fades. Before, any change brought every number back. */
function seenMemo(){ return {list:[], primed:false}; }
function markSeen(mem,o,same,now){ for(const e of mem.list) if(same(e.o,o)){ e.o=o; e.m=months; return e; }
  const e={o, m:months, m0:months, at:now}; mem.list.push(e); return e; }
function seenTidy(mem){ mem.list=mem.list.filter(e=>months-e.m<=36&&months>=e.m0).slice(-300); mem.primed=true; }
const near=(ax,ay,bx,by,r)=>ax!=null&&bx!=null&&Math.hypot(ax-bx,ay-by)<r;
const sameSugg=(a,b)=>a.type===b.type&&near(a.x,a.y,b.x,b.y,10)&&(a.x2==null&&b.x2==null||near(a.x2,a.y2,b.x2,b.y2,10))&&(a.line||'')===(b.line||'')&&(a.st==null||a.st===b.st)
  &&(a.a==null||a.a===b.a&&a.b===b.b||a.a===b.b&&a.b===b.a);
let suggMem=seenMemo(), asgMem=seenMemo();
let lastSugg=[], listHover=null, pinHover=null, suggMinH=0, suggHKey='';
const SUGG_COL={xfer:'#2b62e8',gap:'#e0812e',corr:'#d3384a',slow:'#b0479a',busy:'#6b4fd8',weak:'#8a90a2',exp:'#c7323f',proj:'#c08a12'};
const SVC_COL=['','#2f8f5b','#e07b1f','#d0303e'];
const hoverSugg=()=>pinHover!=null?pinHover:listHover;
// with the assistant on, every suggestion shows what its best concrete fix would actually achieve
const suggSig=list=>list.map(o=>o.type+Math.round(o.x/8)+','+Math.round(o.y/8)).join(';');
function assistTag(i,list){
  if(!assistOn||!assist.bySrc||assist.sig!==suggSig(list)) return '';
  const r=assist.bySrc[i+1];
  if(!r) return `<span class="ast none">${t('assistTagNone')}</span>`;
  return `<span class="ast">${t('assistTag',{t:t('assistKind')[r.type],m:fmtMin(r.dAvg)})}</span>`;
}
function fmtMin(d){ const a=Math.abs(d); return (a<0.1?a.toFixed(2):a.toFixed(1)); }
function renderSuggestions(){
  if(!sim) return; const list=analyze(); lastSugg=list;
  const nameOf=o=>nm(placeName(o.x,o.y)), ln=id=>{ const L=lineById(id); return L?lineName(L):''; };
  const col=SUGG_COL, now=performance.now(), primed=suggMem.primed;
  list.forEach(o=>{ const e=markSeen(suggMem,o,sameSugg,now); o._pinAt=e.at; o._fresh=primed&&months-e.m0<=1; }); seenTidy(suggMem);
  const html=list.map((o,i)=>{ let tx,how;
    if(o.type==='xfer'&&o.st!=null&&stById(o.st)){ const S=stById(o.st), A=lineById(o.a), N=A&&A.stops.includes(S.id)?o.b:o.a; tx=t('sugXferAt',{a:ln(o.a),b:ln(o.b),s:nm(S.name),n:ln(N)}); how=tTouch('sugXferAtHow',{n:ln(N),s:nm(S.name)}); }
    else if(o.type==='xfer'){ tx=t('sugXfer',{a:ln(o.a),b:ln(o.b),p:nameOf(o)}); how=tTouch('sugXferHow',{a:ln(o.a)}); }
    else if(o.type==='gap'){ tx=t('sugGap',{p:nameOf(o),n:fmtN(o.pop)}); how=t('sugGapHow'); }
    else if(o.type==='corr'){ tx=t('sugCorr',{n:fmtN(o.people),a:nameOf(o),b:nm(placeName(o.x2,o.y2)),m:Math.round(o.avg)}); how=t('sugCorrHow'); }
    else if(o.type==='slow'){ tx=t('sugSlow',{n:fmtN(o.people),a:nameOf(o),b:nm(placeName(o.x2,o.y2)),m:Math.round(o.avg)}); how=t(o.why==='rapid'?'slowRapid':o.why==='none'?'slowNoMetro':o.why==='detour'?'slowDetour':'slowWeak'); }
    else if(o.type==='exp'){ const L=lineById(o.line); tx=t('sugExp',{l:ln(o.line),m:Math.round(o.mins)}); how=tTouch('sugExpHow',{l:ln(o.line),s:t('svcShort')[o.next]}); }
    else if(o.type==='proj'){ tx=t('sugProj',{p:nm(projName(o.proj)),s:t('projState')[o.proj.done?1:0],n:fmtN(o.pop)}); how=t('sugProjHow'); }
    else if(o.type==='busy'){ const st=stById(o.st); tx=t('sugBusy',{s:st?nm(st.name):'',n:fmtN(o.people)}); how=t('sugBusyHow'); }
    else { tx=t('sugWeak',{l:ln(o.line),r:o.ratio}); how=t('sugWeakHow'); }
    o.text=tx; o.how=how; const fresh=o._fresh; how+=assistTag(i,list);
    return `<button type="button" data-sg="${i}" class="${fresh?'fresh':''}${hoverSugg()===i?' hot':''}"><i style="background:${col[o.type]}">${i+1}</i><span>${fresh?`<span class="nb">${t('newBadge')}</span>`:''}${tx}<span class="how">${how}</span></span></button>`; }).join('');
  const key=LANG+activeLineCount()+html; if(key===suggKey) return; suggKey=key;
  // the box never shrinks between refreshes (so the line list below doesn't jump up and down); it is re-measured only
  // when the network itself changes, the language changes or the panel is resized
  const el=$('#suggList'), hk=LANG+netVersion+'|'+el.clientWidth; if(hk!==suggHKey){ suggHKey=hk; suggMinH=0; }
  setHTML(el,(activeLineCount()?'':`<div class="none">${t('sugStart')}</div>`)+(html||`<div class="none">${t('sugNone')}</div>`));
  el.style.minHeight=''; suggMinH=Math.max(suggMinH,el.offsetHeight); el.style.minHeight=suggMinH+'px';
  if(list.some(o=>o._pinAt===now)) markOnly=null;      /* something new to suggest: its number comes up on the map */
}
/* The numbered markers of the suggestions (and the assistant's plans) are shown when something new comes up, then fade
   away after a few seconds so they do not sit on the map for good; each keeps its own time (see seenMemo). Picking one
   in the list brings that one back, with the camera on it, and it fades again. A marker under the pointer in the list
   is shown regardless. */
const MARK_HOLD=5000, MARK_FADE=1500;
function markFade(at){ const d=performance.now()-at; return d<MARK_HOLD?1:Math.max(0,1-(d-MARK_HOLD)/MARK_FADE); }
function pinAlpha(o,i){ if(hoverSugg()===i) return 1; if(markOnly) return markOnly.type===o.type&&markOnly.x===o.x&&markOnly.y===o.y?markFade(markAt):0; return markFade(o._pinAt||0); }
function pinPos(o){ const q=toScreen(o.x,o.y); return o.type==='proj'?[q[0]+17,q[1]-24]:q; }
function drawPins(){
  { const now=performance.now(), T=MARK_HOLD+MARK_FADE; if(now-markAt<T||lastSugg.some(o=>now-(o._pinAt||0)<T)) drawBusy=true; }
  lastSugg.forEach((o,i)=>{ const [x,y]=pinPos(o); if(x<-20||y<-20||x>vw+20||y>vh+20) return; const al=pinAlpha(o,i); if(al<0.01) return; ctx.globalAlpha=al; const hot=hoverSugg()===i, r=hot?13:10.5;
    ctx.beginPath(); ctx.arc(x,y,r+2,0,Math.PI*2); ctx.fillStyle=C['card-solid']; ctx.fill();
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=SUGG_COL[o.type]; ctx.fill();
    ctx.fillStyle='#fff'; ctx.font=`700 ${hot?14:12}px "Barlow Condensed", sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(String(i+1),x,y+0.5); ctx.globalAlpha=1; });
}
function pinAt(sx,sy){ for(let i=0;i<lastSugg.length;i++){ if(pinAlpha(lastSugg[i],i)<0.3) continue; const [x,y]=pinPos(lastSugg[i]); if(Math.hypot(x-sx,y-sy)<14) return i; } return null; }      /* a marker that has faded cannot be clicked */
function flyTo(x,y,s){ camAnim={x0:cam.x,y0:cam.y,s0:cam.s,x1:x,y1:y,s1:Math.max(cam.s,s||5),t0:performance.now(),dur:650}; }
function focusSuggestion(o){
  if(o.type==='corr'||o.type==='slow') flyTo((o.x+o.x2)/2,(o.y+o.y2)/2,Math.min(cam.s,Math.max(3,Math.min(vw,vh)*0.5/Math.max(10,dist(o.x,o.y,o.x2,o.y2)))));
  else flyTo(o.x,o.y,6);
  focus={...o,until:performance.now()+7000}; markAt=performance.now(); markOnly=o;
  if(o.type==='xfer'){ const L=lineById(o.a); if(L){ if(tool==='erase') setTool('pan'); activeLineId=L.id; renderLines(); updateBuildHint(); } }
  if(o.type==='weak'||o.type==='exp'){ const L=lineById(o.line); if(L){ if(tool==='erase') setTool('pan'); selectLine(L); } }
  if(window.innerWidth<760||(touchMode&&window.innerHeight<540)) $('#panel').classList.add('collapsed');
}
function drawFocus(){
  const now=performance.now(); if(focus&&now>focus.until) focus=null;
  const hv=hoverSugg()!=null?lastSugg[hoverSugg()]:null;
  if(focus) drawMarker(focus,now); if(hv&&hv!==focus) drawMarker(hv,now);
}
function drawMarker(focus,now){
  const pulse=0.5+0.5*Math.sin(now/220), px=1/cam.s; ctx.save();
  const col=SUGG_COL[focus.type]||C.accent;
  ctx.strokeStyle=col; ctx.lineWidth=2.5*px;
  if(focus.type==='corr'||focus.type==='slow'){
    const mx=(focus.x+focus.x2)/2-(focus.y2-focus.y)*0.18, my=(focus.y+focus.y2)/2+(focus.x2-focus.x)*0.18;
    ctx.setLineDash([8*px,6*px]); ctx.lineDashOffset=-now/40*px; ctx.beginPath(); ctx.moveTo(focus.x,focus.y); ctx.quadraticCurveTo(mx,my,focus.x2,focus.y2); ctx.stroke(); ctx.setLineDash([]);
    for(const [x,y] of [[focus.x,focus.y],[focus.x2,focus.y2]]){ ctx.beginPath(); ctx.arc(x,y,(5+pulse*2.5),0,Math.PI*2); ctx.stroke(); }
    const ang=Math.atan2(focus.y2-my,focus.x2-mx), hx=focus.x2-Math.cos(ang)*(5+pulse*2.5), hy=focus.y2-Math.sin(ang)*(5+pulse*2.5);
    ctx.fillStyle=col; ctx.beginPath(); ctx.moveTo(hx,hy); ctx.lineTo(hx-Math.cos(ang-0.5)*2.4,hy-Math.sin(ang-0.5)*2.4); ctx.lineTo(hx-Math.cos(ang+0.5)*2.4,hy-Math.sin(ang+0.5)*2.4); ctx.closePath(); ctx.fill();
  } else {
    if(focus.type==='exp'){ const L=lineById(focus.line); if(L&&L._path){ ctx.globalAlpha=0.35+0.3*pulse; ctx.lineWidth=(10+4*pulse)*px; ctx.stroke(L._path); ctx.globalAlpha=1; } }
    const big=focus.type==='gap'||focus.type==='proj', r=focus.type==='proj'?9:big?7:2.2; ctx.beginPath(); ctx.arc(focus.x,focus.y,r+pulse*(big?2:1.2),0,Math.PI*2); ctx.stroke();
    if(big){ ctx.fillStyle=col; ctx.globalAlpha=0.08; ctx.fill(); }
  }
  ctx.restore();
}
function changed(save=true){ if(sim&&!pendingImpact) pendingImpact={avg:sim.avg,share:sim.share,cover:sim.cover,t:G.agents.map(a=>a.t),h:G.agents.map(a=>a.hx+a.wy*7)}; cleanup(); netVersion++; renderLines(); scheduleSim(); if(save) persist(); for(const L of cleanup.freed||[]) news(t('brLost',{l:lineName(L)}),3); }
// one running animation per number; the text is only touched when the shown value changes
const tweens={};
function tween(key,to,fmt,el){
  const cur=tweens[key]; if(cur&&cur.to===to) return; const from=cur?cur.v:uiShown[key];
  if(from===to||!isFinite(from)){ uiShown[key]=to; setHTML(el,String(fmt(to))); return; }
  const tw={to,v:from,t0:performance.now()}; tweens[key]=tw; const dur=650;
  const step=(tt)=>{ if(tweens[key]!==tw) return; const f=Math.min(1,Math.max(0,(tt-tw.t0)/dur)), e=1-Math.pow(1-f,3); tw.v=from+(to-from)*e; setHTML(el,String(fmt(tw.v)));
    if(f<1) requestAnimationFrame(step); else { uiShown[key]=to; delete tweens[key]; } };
  requestAnimationFrame(step);
}
// efficiency leaves out commutes no rail line could ever make short (远郊通勤)
function efficiency(){ if(!sim||!baseline) return 40; const b=baseline.avgN||baseline.avg, s=sim.avgN||sim.avg; return clamp(Math.round(40+(b-s)/b*100*1.8),0,100); }
function jamIdx(f){ return f<1.5?0:f<1.8?1:f<2.1?2:f<2.45?3:4; }
const JAMC=['var(--good)','var(--good)','var(--warn)','var(--warn)','var(--bad)'];
function updateMetrics(){
  if(!sim) return;
  tween('avg',sim.avg,v=>v.toFixed(1),$('#mAvg'));
  const dlt=baseline.avg-sim.avg, dEl=$('#mDelta');
  dEl.textContent=(dlt>0.05?'−':dlt<-0.05?'+':'±')+Math.abs(dlt).toFixed(1); dEl.classList.toggle('good',dlt>0.05); dEl.classList.toggle('bad',dlt<-0.05);
  const dp=G.popTotal-growth.pop0;
  setHTML($('#mNote'),(activeLineCount()<1?t('noteNone'):dlt>0.05?t('noteSaved',{h:fmtN(dlt*G.popTotal*0.55*2/60)})+(dp>5000?t('noteGrow',{p:fmtN(dp)}):''):t('noteWeak'))+(sim.farPeople>2e4?' '+t('noteFar',{n:fmtN(sim.farPeople)}):''));
  tween('share',sim.share*100,v=>v.toFixed(1),$('#mShare'));
  tween('cover',sim.cover*100,v=>v.toFixed(0)+'<small>%</small>',$('#mCover'));
  tween('riders',sim.riders,v=>fmtN(v),$('#mRiders'));
  const ji=jamIdx(sim.jam); setHTML($('#mJam'),`<span style="color:${JAMC[ji]}">${t('jam')[ji]}</span>`);
  $('#mInvest').textContent=fmtMoney(sim.cost);
  const ef=efficiency(); tween('eff',ef,v=>Math.round(v),$('#mEff')); $('#mEff').classList.toggle('good',ef>=70);
}
function renderStripe(){ setHTML($('#stripe'),lines.filter(L=>L.stops.length>=2&&!L.br).map(L=>`<i style="background:${lineColor(L)}"></i>`).join('')); }
const ICONS={
  extend:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 17c3 0 4-8 8-8s4 5 8 5"/><path d="M19 10v8M15 14h8"/></svg>',
  del:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  pen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  ok:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};
// a line goes by the name the player gave it, if any; else by its number (by its own name in Japanese)
const autoLineName=L=>L.br?branchName(L):LANG==='ja'&&L.stops.length>=2?jaLineName(L)||t('lineName',{n:L.num}):t('lineName',{n:L.num});
const lineName=L=>L.nm||autoLineName(L);
/* Naming a line: the pen by its title turns the title into a text box (a big one on a phone, and 16 px type so the
   phone does not zoom in); Enter, the tick or a press anywhere else keeps the name, Esc leaves it as it was, and an
   empty box gives the line its own name back. What was typed is what is kept: a name that happens to be the line's own
   as well stays when the line is renumbered or the language changes, nothing the box takes is cut off afterwards, and
   the characters that could break the page's markup turn into the ones that look the same. Only a name the player gave
   is saved (a few bytes on that line). */
let renameOpen=null; const NAME_MAX=40;
const nameSafe=s=>String(s||'').replace(/(^|[\s([{（「『【])"/g,'$1“').replace(/[<>&"'`\\]/g,c=>({'<':'＜','>':'＞','&':'＆','"':'”',"'":'’','`':'‘'})[c]||'＼');
const cleanName=s=>[...nameSafe(s).replace(/[\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim()].slice(0,NAME_MAX).join('').trim();
function renameDone(keep){ const L=lineById(renameOpen), inp=$('#lineList .ln-input'); renameOpen=null;
  if(L&&keep&&inp){ const v=cleanName(inp.value); if(v!==(L.nm||'')){ pushUndo(); if(v) L.nm=v; else delete L.nm; drawDirty++; geomKey=''; netVersion++; persistSoon(); } }
  if(inp) inp.blur(); renderLines(); }
function renameKeep(){ if(renameOpen) renameDone(true); }      /* a name typed but not yet confirmed counts, too, when the city is saved, copied out or left */
/* Japanese lines are named, not numbered, and the way a line is named depends on what it is, as in real Japanese cities:
   - loops:                     環状線 / 外環状線 / 〇〇環状線                       (大阪環状線)
   - airport links:             空港線 / 〇〇空港線 / 空港アクセス線                  (福岡空港線)
   - along the shore:           臨海線 / 湾岸線                                       (りんかい線)
   - subway lines through the centre: by direction (東西線, 南北線), after the big place they pass (銀座線, 御堂筋線 style),
                                中央線, or 副都心線 when they serve a sub-centre
   - radials and suburban lines: after the outer terminus (目黒線), one character from each end with the central end
                                first (京葉線 = 東京 + 千葉), or under a private railway company that serves that side of
                                the city: 〇〇本線 for its first line, then company + terminus (東急田園都市線, 西武池袋線)
   Which of the fitting styles a line gets is decided by the city seed and the line number. The name is given once,
   when the line is first finished, and stored on the line: extending it or moving stations never renames it. */
function jaLineName(L){
  if(L.jaName) return L.jaName;
  const taken=new Set(lines.filter(o=>o!==L&&o.jaName).map(o=>o.jaName)), name=jaNameFor(L,taken);
  const building=(stroke&&stroke.L===L&&!stroke.done)||(tool==='build'&&activeLineId===L.id);   // still being drawn: name it once it is finished
  if(name&&!building) L.jaName=name; return name;
}
// the place a facility stop stands in (the nearest district, town or village; never another station)
function jaArea(x,y){ let best={k:'downtown'}, bd=1e9; for(const p of [...G.centers,...G.plazas,...G.inds,...G.villages]){ if(p.name.s==null) continue; const d=dist(p.x,p.y,x,y); if(d<bd){ bd=d; best={s:p.name.s,k:'plain'}; } } return best; }
function jaNameFor(L,taken){
  const ss=L.stops.map(stById).filter(Boolean); if(ss.length<2) return null;
  const M=G.centers[0], dc=s=>dist(s.x,s.y,M.x,M.y), jn=st=>{ const o=KEY_ST.has(st.name.k)||/^(st_|air|rail|coach)/.test(st.name.k)?jaArea(st.x,st.y):st.name; return nm(o,'ja').replace(/(駅|空港|バスターミナル前?|中央|三丁目)$/,'')||nm(o,'ja'); };   // a facility stop is named after the area it is in
  const DIRC='新北南東西上下中大小', head=s=>{ const c=[...s]; if(c.length>2&&DIRC.includes(c[0])) c.shift(); return c[0]||''; };
  const city=cityRoot(G.citySeed,'ja'), h=k=>hashInt(G.citySeed*131+L.num*17+k);
  const a=ss[0], b=ss[ss.length-1], [inner,outer]=dc(a)<=dc(b)?[a,b]:[b,a], mid=ss.slice(1,-1);
  const hIn=dc(inner)<6?head(city):head(jn(inner)), hOut=head(jn(outer)), ini=hIn&&hOut&&hIn!==hOut?hIn+hOut+'線':null;   // 京葉線: the central end stands for the city itself (京 of 東京)
  const thru=mid.some(s=>dc(s)<6), radial=!thru&&dc(inner)<7, ang=Math.abs(Math.atan2(b.y-a.y,b.x-a.x)), ew=ang<Math.PI*0.27||ang>Math.PI*0.73, ns=ang>Math.PI*0.35&&ang<Math.PI*0.65;
  const airport=ss.some(s=>/^st_airport/.test(s.name.k)||s.name.k==='air2'||s.name.k==='airport');
  const seaShare=ss.filter(s=>{ for(let dy=-4;dy<=4;dy+=2) for(let dx=-4;dx<=4;dx+=2){ const x=Math.round(s.x)+dx, y=Math.round(s.y)+dy; if(x>=0&&y>=0&&x<W&&y<H&&G.water[y*W+x]===1) return true; } return false; }).length/ss.length;
  const sub=G.centers.slice(1).find(c=>dist(c.x,c.y,M.x,M.y)>10&&mid.some(s=>dist(s.x,s.y,c.x,c.y)<5));
  const cnt=lineCounts(), big=mid.filter(s=>dc(s)>=3).sort((p,q)=>stopScore(q.id,cnt)-stopScore(p.id,cnt))[0];
  // a private railway company per side of the city (eight sectors), so lines heading the same way share an operator
  const sector=Math.round((Math.atan2(outer.y-M.y,outer.x-M.x)+Math.PI)/(Math.PI/4))%8;
  const CO1=['西','北','北','東','東','南','南','西'][sector], CO2='急武王鉄成葉浜阪総相電'[hashInt(G.citySeed*7+sector)%11];
  const co=(hashInt(G.citySeed+sector)%3===0?head(city):CO1)+CO2, coHas=lines.some(o=>o!==L&&o.jaName&&o.jaName.startsWith(co));
  const pick=list=>{ const ok=list.filter(Boolean); if(!ok.length) return []; const k=h(1)%ok.length; return [...ok.slice(k),...ok.slice(0,k)]; };   // the seed chooses among fitting styles, the rest are fallbacks
  let cands=[];
  // themed names some cities give their lines, chosen by the city and the line so they stay put
  const NAT=['さくら','みどり','あおぞら','けやき','いちょう','ひかり','かもめ','はなみずき','つばさ','あさひ'], nat=NAT[h(5)%NAT.length]+'線', suf=['本線','線','線'][h(6)%3];
  if(L.loop) cands=pick(['環状線',city+'環状線',head(jn(ss.reduce((x,y)=>dc(y)>dc(x)?y:x)))+'環状線','循環線',city+'循環線','山手線']).concat(['外環状線','新環状線','内環状線']);
  else {
    if(isRapid(L)) cands.push(...pick([co+'急行線',jn(outer)+'快速線',co+jn(outer)+'線','新'+jn(outer)+'線']));
    if(airport&&dc(outer)>12) cands.push(...pick(['空港線',co+'空港線','空港アクセス線','空港快速線',jn(outer)+'空港線']));
    if(seaShare>0.5) cands.push(...pick(['臨海線','湾岸線',city+'臨海線','海岸線','港線','みなと線']));
    if(thru) cands.push(...pick([ew&&'東西線',ns&&'南北線',big&&jn(big)+'線','中央線',sub&&'副都心線','都心線',big&&jn(big)+'筋線','大通線',nat,sub&&'新都心線']));
    else if(radial) cands.push(...pick([jn(outer)+'線',ini,coHas?co+jn(outer)+'線':co+'本線',jn(outer)+suf,nat,jn(outer)+'街道線']));
    else cands.push(...pick([coHas?co+jn(outer)+'線':co+'本線',ini,big&&jn(big)+'線',jn(outer)+'線',nat,jn(inner)+jn(outer)+'線',big&&jn(big)+'支線']));
    cands.push(ew&&'東西線',ns&&'南北線','中央線',big&&jn(big)+'線',jn(outer)+'線',co+jn(outer)+'線',jn(inner)+jn(outer)+'線');
    cands.push(...['新','第二'].flatMap(p=>[ew&&p+'東西線',ns&&p+'南北線'])); }
  return cands.find(c=>c&&!taken.has(c))||null;
}
Object.assign(T.zh,{toastSelectFirstE:'先选中一条线，再按 E 开行快车'}); Object.assign(T.en,{toastSelectFirstE:'Select a line first, then press E for faster trains'}); Object.assign(T.ja,{toastSelectFirstE:'先に路線を選んでから E キーで速達列車'});
Object.assign(T.zh,{sugXferAt:'{a}和{b}在{s}交叉，但{n}经过这里不停车',sugXferAtHow:'选中{n}，把鼠标移到{s}站上按空格，让它也停这一站（不用拆站重建）'});
Object.assign(T.en,{sugXferAt:'{a} and {b} cross at {s}, but {n} passes without stopping',sugXferAtHow:'Select {n}, point at {s} and press Space: it will call there too (no need to rebuild the station)'});
Object.assign(T.ja,{sugXferAt:'{a}と{b}は{s}で交差していますが、{n}は通過しています',sugXferAtHow:'{n}を選び、{s}駅にカーソルを合わせてスペースキー。この駅にも停まるようになります（駅を作り直す必要はありません）'});
Object.assign(T.zh,{kindL:'类型',kindOff:'停运',kindD:{metro:'站距短，班次密',rapid:'站少，约快 65%',off:'暂停运营，线路保留'},offTip:'停运：线路和车站都保留，但不再开车，导出的线路图里也没有它；随时可以切回地铁或市郊快线恢复运营',toastOff:'{l}停运：不再开车，导出的线路图里也没有它，随时可以恢复',toastOn:'{l}恢复运营（{k}）',offSub:'停运中 · {n} 站 · {km} km',offTap:'这条线停运中：在下面选“地铁”或“市郊快线”就能恢复运营',colorTip:'线路颜色',colorAny:'自选',colorReset:'恢复默认'});
Object.assign(T.en,{kindL:'Type',kindOff:'Suspended',kindD:{metro:'Close stops, frequent trains',rapid:'Few stops, about 65% faster',off:'Out of service, track kept'},offTip:'Suspended: the line and its stations stay, but no trains run and it is left off the exported map. Switch it back to Metro or Rapid to reopen it',toastOff:'{l} suspended: no trains, and left off the exported map. It can be reopened any time',toastOn:'{l} back in service ({k})',offSub:'Suspended · {n} stations · {km} km',offTap:'This line is suspended: choose Metro or Rapid below to reopen it',colorTip:'Line colour',colorAny:'Any colour',colorReset:'Default'});
Object.assign(T.ja,{kindL:'種別',kindOff:'運休',kindD:{metro:'駅間が短く、本数が多い',rapid:'駅が少なく、約65%速い',off:'運行を止め、線路は残す'},offTip:'運休：路線と駅は残しますが列車は走らず、書き出す路線図にも載りません。地下鉄か近郊快速に戻せば再開します',toastOff:'{l}を運休しました：列車は走らず、書き出す路線図にも載りません。いつでも再開できます',toastOn:'{l}の運転を再開しました（{k}）',offSub:'運休中 · {n}駅 · {km} km',offTap:'この路線は運休中です。下の「地下鉄」か「近郊快速」で再開できます',colorTip:'路線の色',colorAny:'自由に選ぶ',colorReset:'元に戻す'});
Object.assign(T.zh,{renameTip:'给线路起名或改名',renameOk:'保存名字'});
Object.assign(T.en,{renameTip:'Name or rename this line',renameOk:'Save the name'});
Object.assign(T.ja,{renameTip:'路線名をつける・変更する',renameOk:'名前を保存'});
/* branches (see sim/20-branches and ui/38-branches) */
Object.assign(T.zh,{brTag:'支线',brEnds:'支线到{s}',brName:'{l}支线',brNameTo:'{l}{s}支线',brToLine:'改为独立新线',brToBr:'改为{l}支线',kindDBr:'同一条线，部分列车直接开进来',kindDLine:'另起编号和颜色，单独发车',kindDJoin:'同号同色，部分列车直接开进来',
  hintBrLine:'首末站拖出延伸，中间站拖出支线，线上按<b>空格</b>或点击加站，<b>Esc</b> 取消选择',hintBrLineT:'首末站拖出延伸，中间站拖出支线，点这条线加站',hintLoop:'车站拖出支线，线上按<b>空格</b>或点击加站，<b>Esc</b> 取消选择',hintLoopT:'车站拖出支线，点这条线加站',hintBranch:'末站拖出延伸，线上按<b>空格</b>或点击加站',hintBranchT:'末站拖出延伸，点线上加站',
  tagBranch:'拖出{l}支线',toastBranch:'{l}：部分列车在{s}直接开进来，不用换乘',toastBrLine:'已改为独立的{l}',toastBrJoin:'已并入{l}，成为它的支线',brLost:'和原线断开的支线改成了{l}',toastDelBr:'{l}和它的 {n} 条支线已拆除，可撤销',toastOffBr:'{l}和它的 {n} 条支线停运，随时可以恢复',toastHasBr:'这里已经有车站了。按住它拖出，可以画支线',
  svcBr:'支线列车每站都停，快车只在干线上开',lineRideBr:'&ensp;日客流 {r}（含支线）',extendHintBr:'从「{b}」按住拖出，继续画{l}',tipBranch:'支线从这里分出：部分列车开往{s}',tipOnBr:'支线：与干线直通'});
Object.assign(T.en,{brTag:'Branch',brEnds:'branch to {s}',brName:'{l} branch',brNameTo:'{l} {s} branch',brToLine:'Make it a line of its own',brToBr:'Make it a branch of {l}',kindDBr:'The same line: some of its trains run on to it',kindDLine:'Its own number and colour, with trains of its own',kindDJoin:'Same number and colour; some trains run on to it',
  hintBrLine:'Drag an end to extend, a station on the way to branch. <b>Space</b> or a click on the line adds a stop, <b>Esc</b> deselects',hintBrLineT:'Drag an end to extend, a station on the way to branch. Tap the line to add a stop',hintLoop:'Drag a station to branch. <b>Space</b> or a click on the line adds a stop, <b>Esc</b> deselects',hintLoopT:'Drag a station to branch. Tap the line to add a stop',hintBranch:'Drag its far end to extend. <b>Space</b> or a click on the track adds a stop',hintBranchT:'Drag its far end to extend. Tap the track to add a stop',
  tagBranch:'Drag out a branch of {l}',toastBranch:'{l}: some trains turn off at {s}, no change needed',toastBrLine:'Now a line of its own: {l}',toastBrJoin:'Now a branch of {l}',brLost:'A branch cut off from its line is now {l}',toastDelBr:'{l} removed with its branches ({n}). Undo is available',toastOffBr:'{l} suspended with its branches ({n}). It can be reopened any time',toastHasBr:'There is a station here already. Drag out of it to draw a branch',
  svcBr:'Branch trains call at every station; faster trains stay on the main line',lineRideBr:'&ensp;{r} riders/day with branches',extendHintBr:'Drag out of {b} to keep drawing {l}',tipBranch:'Branch: some trains turn off here for {s}',tipOnBr:'Branch: trains run through to the main line'});
Object.assign(T.ja,{brTag:'支線',brEnds:'支線は{s}まで',brName:'{l}支線',brNameTo:'{l}{s}支線',brToLine:'独立した路線にする',brToBr:'{l}の支線にする',kindDBr:'同じ路線。一部の列車が乗り入れる',kindDLine:'別の番号と色。列車も別に走る',kindDJoin:'同じ番号と色。一部の列車が乗り入れる',
  hintBrLine:'両端からドラッグで延伸、途中駅からは支線。線上で<b>スペース</b>かクリックで駅を追加、<b>Esc</b>で選択解除',hintBrLineT:'両端からドラッグで延伸、途中駅からは支線。路線をタップで駅を追加',hintLoop:'駅からドラッグで支線。線上で<b>スペース</b>かクリックで駅を追加、<b>Esc</b>で選択解除',hintLoopT:'駅からドラッグで支線。路線をタップで駅を追加',hintBranch:'終点からドラッグで延伸、線上で<b>スペース</b>かクリックで駅を追加',hintBranchT:'終点からドラッグで延伸、線上をタップで駅を追加',
  tagBranch:'ドラッグで{l}の支線',toastBranch:'{l}：一部の列車が{s}から直接乗り入れ、乗り換えなし',toastBrLine:'独立した{l}になりました',toastBrJoin:'{l}の支線になりました',brLost:'本線から離れた支線は{l}になりました',toastDelBr:'{l}と支線{n}本を撤去しました（元に戻せます）',toastOffBr:'{l}と支線{n}本を運休しました。いつでも再開できます',toastHasBr:'ここにはすでに駅があります。ドラッグすると支線を描けます',
  svcBr:'支線は各駅停車のみ。速い列車は本線だけで走ります',lineRideBr:'&ensp;1日 {r}（支線を含む）',extendHintBr:'{b}からドラッグして{l}を延伸',tipBranch:'ここから支線：一部の列車は{s}行き',tipOnBr:'支線：本線と直通'});
// the third choice: 停运. The line is taken out of service as it stands (its stations, track and kind are kept) and put back the same way
function parkLine(L){ if(L.stops.length<2||isParked(L)) return; pushUndo(); const dep=brNeeds(L).filter(M=>!isParked(M)), msg=t(dep.length?'toastOffBr':'toastOff',{l:lineName(L),n:dep.length}); delete L.pr; for(const M of dep) M.pr=1;      /* the branches that hang from it stop with it (pr: and start again with it) */
  const gone=new Set([L,...dep]); lines=lines.filter(M=>!gone.has(M)); parked.push(...gone); if([...gone].some(M=>M.id===activeLineId)) activeLineId=null; colorOpen=null; toast(msg); netVersion++; changed(); updateBuildHint(); }
function unparkLine(L,k){ if(!isParked(L)) return; const back=brBack(L); if(back.some(M=>!M.br)&&activeLineCount()>=MAX_LINES){ toast(t('toastMax',{n:MAX_LINES})); return; } pushUndo(); parked=parked.filter(M=>!back.includes(M)); if(!L.br){ if(k==='rapid'){ L.kind='rapid'; L.svc=0; L.xs=null; } else delete L.kind; } for(const M of back) delete M.pr; lines.push(...back); lines.sort(lineOrd); toast(t('toastOn',{l:lineName(L),k:t(isRapid(brRoot(L))?'kindRapid':'kindMetro')})); netVersion++; changed(); }
function setLineKind(L,k){ if(k==='off') return parkLine(L); if(k==='line') return brSplit(L); if(k.startsWith('br:')) return brMerge(L,lineById(k.slice(3))); if(isParked(L)) return unparkLine(L,k); if(k!=='br'&&(k==='rapid')!==isRapid(L)) toggleKind(L); }
// the line's colour: one from the palette, any colour at all, or back to the one it was given
let colorOpen=null, kindOpen=null;      /* which line's colour or type menu is open: kept here, so the list can be redrawn under it without closing it */
function setLineColor(L,c){ L=brRoot(L);      /* a branch is always in its line's colour */ if((L.col||null)===(c||null)) return; pushUndo(); if(c) L.col=c; else delete L.col; netVersion++; if(typeof w3d!=='undefined'&&w3d) w3d.sig=''; changed(); }
function toggleKind(L){ if(L.stops.length<2) return; pushUndo(); if(isRapid(L)){ delete L.kind; toast(t('toastMetro',{l:lineName(L)})); } else { L.kind='rapid'; L.svc=0; L.xs=null; toast(t('toastRapid',{l:lineName(L)})); } netVersion++; changed(); }
// announce through-running the moment it starts
let thruSeen=null;
function announceThrough(silent){ const T=throughRunning().thru.filter(o=>!o.br), keys=new Set(T.map(o=>[o.a,o.b].sort().join('~')));
  if(thruSeen&&!silent){ for(const o of T){ const k=[o.a,o.b].sort().join('~'); if(thruSeen.has(k)) continue; const A=lineById(o.a), B=lineById(o.b), s=stById(o.st); if(A&&B&&s){ toast(t('toastThru',{a:lineName(A),b:lineName(B),s:nm(s.name)})); SFX.xfer(); } break; } }
  thruSeen=keys; }
function cycleSvc(L){
  if(L.br){ toast(t('svcBr')); return; } if(L.loop){ toast(t('svcLoop')); return; } if(isRapid(L)) return;   // rapid lines have no express tiers
  // upgrades only go up: at the top tier (or short of stations for the next) a click explains why and changes nothing
  const cur=L.svc||0, nx=cur+1; if(nx>3){ toast(t('svcTop',{l:lineName(L),s:t('svcName')[cur]})); return; }
  if(L.stops.length<SVC_MIN[nx]){ toast(t('svcNeed',{l:lineName(L),n:SVC_MIN[nx],s:t('svcName')[nx]})); return; }
  pushUndo(); L.svc=nx; refreshExpress(true);
  if(!L.xs||L.xs.length<nx){ undoStack.pop(); L.svc=cur; refreshExpress(true); toast(t(cur?'svcTop':'svcNeed',{l:lineName(L),s:t('svcName')[cur||nx],n:SVC_MIN[nx]})); return; }   // no stops left to skip
  { const [t0,t1,n]=svcTimes(L), a=stById(L.stops[0]), b=stById(L.stops[L.stops.length-1]); toast(t('svcUp',{l:lineName(L),s:t('svcName')[L.svc],a:nm(a.name),b:nm(b.name),m0:Math.round(t0),m1:Math.round(t1),n})); SFX.up(); }
  netVersion++; changed();
}
function renderLines(){
  renderStripe(); for(const L of lines) if(L.stops.length>=2&&!L.jaName&&!L.br) jaLineName(L);   // every finished line gets its Japanese name now, whatever the language shown
  if(renameOpen&&document.activeElement&&document.activeElement.classList.contains('ln-input')) return;      // not while a name is being typed: the box would be lost
  const box=$('#lineList'); $('#lineCount').textContent=lines.length?' '+activeLineCount():'';
  if(!lines.length&&!parked.length){ setHTML(box,`<div class="empty">${tTouch('empty')}</div>`); return; }
  setHTML(box,[...lines,...parked].sort(lineOrd).map(L=>{ const off=isParked(L), br=L.br&&brRoot(L)!==L, kids=!br&&!off&&lines.some(M=>M.br===L.id), RD=sim&&(kids&&sim.famRide||sim.lineRide);
    const km=(lineLength(L)*CELL_KM).toFixed(1), rd=RD&&RD[L.id]!=null?fmtN(RD[L.id]):null, nst=L.stops.length-(br?1:0);      /* (the station a branch leaves from is its line's) */
    const first=stById(L.stops[0]), last=stById(L.stops[L.stops.length-1]);
    // Japanese lines, and lines the player named, go by their names, the ends after; other lines by their ends
    const ends=L.stops.length<2?'':L.loop?(LANG==='ja'&&!L.nm?'':t('loopTitle',{a:nm(first.name)})):t('lineTitle',{a:nm(first.name),b:nm(last.name)});
    const title=L.stops.length<2?lineName(L):LANG==='ja'||L.nm?lineName(L)+(ends?`<span class="ends">${ends}</span>`:''):ends;
    const tRow=renameOpen===L.id?`<div class="nm-edit"><input class="ln-input" type="text" maxlength="${NAME_MAX}" enterkeyhint="done" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${t('renameTip')}" placeholder="${autoLineName(L)}" value="${L.nm||''}"><button type="button" class="icon-btn nm-ok" data-act="nmok" aria-label="${t('renameOk')}" title="${t('renameOk')}">${ICONS.ok}</button></div>`
      :`<div class="t-row"><div class="t">${title}</div><button type="button" class="nm-btn" data-act="rename" title="${t('renameTip')}" aria-label="${t('renameTip')}">${ICONS.pen}</button></div>`;
    const sub=L.stops.length<2?t('building'):off?t('offSub',{n:`<b>${nst}</b>`,km:`<b>${km}</b>`}):t('lineSub',{n:`<b>${nst}</b>`,km:`<b>${km}</b>`})+(rd!=null?t(kids?'lineRideBr':'lineRide',{r:`<b>${rd}</b>`}):'');
    const lv=L.svc||0, xr=lv&&sim&&sim.expRide&&sim.expRide[L.id]?t('expRide',{r:`<b>${fmtN(sim.expRide[L.id])}</b>`}):'';
    const TR=off?{thru:[],pairs:[]}:throughRunning(), kin=id=>{ const M=lineById(id); return !!M&&lineKey(M)===lineKey(L); }, mates=[...new Set(TR.thru.filter(o=>o.a===L.id||o.b===L.id).map(o=>o.a===L.id?o.b:o.a))].filter(id=>!kin(id)), sh=[...new Set(TR.pairs.filter(o=>o[0]===L.id||o[1]===L.id).map(o=>o[0]===L.id?o[1]:o[0]))].filter(id=>!mates.includes(id)&&!kin(id));
    const tags=[...mates.map(id=>lineById(id)).filter(Boolean).map(M=>`<span class="thru-tag" style="--c:${lineColor(M)}">${t('thruTag',{l:lineName(M)})}</span>`),...sh.map(id=>lineById(id)).filter(Boolean).map(M=>`<span class="thru-tag shared" style="--c:${lineColor(M)}">${t('sharedTag',{l:lineName(M)})}</span>`)].join('');
    /* three rows: what kind of line it is, what its trains do, what it runs through to */
    const rp=isRapid(L), kv=off?'off':rp?'rapid':'metro', kn=k=>t(k==='metro'?'kindMetro':k==='rapid'?'kindRapid':'kindOff'), ko=kindOpen===L.id;
    /* the line's type: a button showing what it is now; pressed, it opens the three choices (metro, rapid, 停运) in a small window over the list (see linePop) */
    const kindB=`<div class="kind-row"><span class="row-k">${t('kindL')}</span><button type="button" class="kind-btn k-${kv}" data-act="kindmenu" aria-expanded="${ko}" title="${t(off?'offTip':br?'kindDBr':'kindTip')}">${br&&!off?t('brTag'):kn(kv)}</button></div>`;
    /* every kind of train the line runs: a line with fast trains still runs its all-stations trains (and one with
       express trains its semi-fast ones too), at other times; a rapid line's trains call at all of its few stations.
       The operator decides these; they are not set by hand. */
    const top_=rp||L.loop?0:lv, svcB=`<span class="svc-chips">${t('svcName').slice(0,top_+1).map((nmS,k)=>`<span class="svc-chip" data-lv="${k}">${nmS}</span>`).join('')}</span>`;
    const svc=L.stops.length>=2&&off?kindB:L.stops.length>=2?`${kindB}${br?'':`<div class="svc-row"><span class="row-k">${t('trainsL')}</span>${svcB}${xr?`<span class="xr">${xr}</span>`:''}</div>`}${tags?`<div class="thru-row"><span class="row-k">${t('thruL')}</span><span class="thru-tags">${tags}</span></div>`:''}`:'';
    const cur=lineColor(L);
    return `<div class="line-item${L.id===activeLineId?' active':''}${off?' parked':''}${br?' br':''}" data-id="${L.id}" role="button" tabindex="0">
      ${br?`<svg class="br-arm" viewBox="0 0 30 24" style="color:${cur}" aria-hidden="true"><path d="M4 0V6Q4 14 14 14H30"/></svg>`:`<button type="button" class="swatch sw-btn" data-act="color" style="background:${cur}" title="${t('colorTip')}" aria-label="${t('colorTip')}" aria-expanded="${colorOpen===L.id}"></button><span class="lnum">${L.num}</span>`}
      <div class="info">${tRow}<div class="s">${sub}</div>${svc}</div>
      <div class="acts">${off?'':`<button class="icon-btn" type="button" data-act="extend" aria-label="extend">${ICONS.extend}</button>`}<button class="icon-btn" type="button" data-act="del" aria-label="delete">${ICONS.del}</button></div>
    </div>`;
  }).join(''));
  linePop();
  if(renameOpen){ const inp=box.querySelector('.ln-input'); if(inp&&document.activeElement!==inp){ inp.focus(); inp.select(); } }
}
/* A line's colour and type are chosen in a small window laid over the list, next to the button that opened it: the
   card it belongs to keeps its height, so nothing below it moves. It follows its button when the list is redrawn or
   scrolled, closes when anything else is pressed, and is not rebuilt while the colour picker inside it is open. */
function linePop(){ let el=$('#linePop'); if(!el){ el=document.createElement('div'); el.id='linePop'; el.className='line-pop'; el.hidden=true; document.body.appendChild(el); }
  const id=colorOpen||kindOpen, L=id&&lineById(id), item=L&&$('#lineList').querySelector(`.line-item[data-id="${id}"]`), btn=item&&item.querySelector(colorOpen?'[data-act="color"]':'[data-act="kindmenu"]');
  if(!btn){ colorOpen=kindOpen=null; el.hidden=true; el.dataset.k=''; return; }
  const off=isParked(L), br=!!L.br&&brRoot(L)!==L, kv=off?'off':br?'br':isRapid(L)?'rapid':'metro', cur=lineColor(L), hosts=colorOpen||off?[]:brHosts(L).slice(0,3), opts=br?['br',...(off?[]:['line']),'off']:['metro','rapid','off',...hosts.map(R=>'br:'+R.id)];
  const kn=k=>k==='line'?t('brToLine'):k[0]==='b'?k==='br'?t('brTag'):t('brToBr',{l:lineName(lineById(k.slice(3)))}):t(k==='metro'?'kindMetro':k==='rapid'?'kindRapid':'kindOff'), kd=k=>k==='line'?t('kindDLine'):k==='br'?t('kindDBr'):k[0]==='b'?t('kindDJoin'):t('kindD')[k], key=id+'|'+(colorOpen?'c':'k')+'|'+kv+'|'+cur+'|'+(L.col||'')+'|'+LANG+'|'+opts.map(kn).join('/');
  const f=document.activeElement, keep=f&&el.contains(f)&&f.type==='color';
  if(el.dataset.k!==key&&!keep){ el.dataset.k=key; el.dataset.id=id;
    setHTML(el,colorOpen?`<div class="col-pop" role="group" aria-label="${t('colorTip')}">${LINE_COLORS.slice(0,18).map(c=>`<button type="button" class="col-chip" data-act="setcol" data-c="${c}" style="background:${c}" aria-pressed="${c===cur}" aria-label="${c}"></button>`).join('')}<label class="col-any" data-act="pickcol" title="${t('colorAny')}"><input type="color" data-act="pickcol" value="${/^#[0-9a-f]{6}$/i.test(cur)?cur:'#888888'}"><span>${t('colorAny')}</span></label>${L.col?`<button type="button" class="col-reset" data-act="setcol" data-c="">${t('colorReset')}</button>`:''}</div>`
      :`<div class="kind-menu" role="menu">${opts.map(k=>`<button type="button" role="menuitemradio" class="kind-opt k-${k.split(':')[0]}" data-act="kindset" data-k="${k}" aria-checked="${k===kv}"><b>${kn(k)}</b><span>${kd(k)}</span></button>`).join('')}</div>`); }
  el.hidden=false; const r=btn.getBoundingClientRect(), w=el.offsetWidth, h=el.offsetHeight, pad=8;
  let x=colorOpen?r.left:r.left, y=r.bottom+4; if(y+h>innerHeight-pad) y=Math.max(pad,r.top-4-h); x=Math.max(pad,Math.min(x,innerWidth-w-pad));
  el.style.left=Math.round(x)+'px'; el.style.top=Math.round(y)+'px'; }
let toastT=null;
/* Messages. What the player has just done is answered at once (toast). News of the city (news) waits its turn: each is
   shown long enough to be read, the most important first; only a few wait at a time, and minor news (a station or a
   village moving up a grade, a timetable change) is let go rather than piled up when a lot is happening, as it does at
   four times speed. pri: 1 minor, 2 ordinary, 3 a milestone. */
const toastQ=[]; let toastUntil=0;
const toastMs=msg=>clamp(1800+String(msg).length*55,2600,6500);
function toastShow(msg){ const el=$('#toast'); el.textContent=msg; showHide(el,true); clearTimeout(toastT); const ms=toastMs(msg); toastUntil=performance.now()+ms; toastT=setTimeout(()=>{ showHide(el,false); toastUntil=0; setTimeout(newsNext,180); },ms); }
function toast(msg){ toastShow(msg); }
/* The railway, told as it starts to matter: when it takes changes at all (two stations open; once in a browser, so a city
   saved before it did learns it too), when the metro first reaches one of its stations, and when its trains fill up. */
function railNotice(){ const on=railNet().length>=2, x=on&&!!(runSim.gr&&runSim.gr.RX), full=x&&(runSim.railC||0)>=8, st=railNotice.st;
  if(!st||st.G!==G){ railNotice.st={G,x,full}; if(on&&!railTipSeen()) railTell(x?'railLinked':'railOpen',x?3:2); return; }      /* a save from before trains took changes, or a new game: tell it once per browser */
  if(toastQ.length>=2) return;      /* a busy moment (a map expansion brings several news at once): say it at the next measurement, so it is not pushed out of the queue */
  if(x&&!st.x){ st.x=true; railTell('railLinked',3); return; }      /* the "trains full" news waits for a later measurement, not on top of this one */
  if(on&&!x&&!railTipSeen()){ railTell('railOpen',2); return; }
  if(full&&!st.full){ st.full=true; news(t('railFull'),2); } }
function railTipSeen(){ try{ return !!localStorage.getItem('mc-railtip'); }catch(e){ return true; } }
function railTell(k,pri){ news(t(k),pri); try{ localStorage.setItem('mc-railtip','1'); }catch(e){} }
function news(msg,pri,key){ pri=pri||2; if(toastQ.some(o=>o.msg===msg)||$('#toast').textContent===msg&&performance.now()<toastUntil) return;
  if(key){ for(let i=toastQ.length-1;i>=0;i--) if(toastQ[i].key===key) toastQ.splice(i,1); }      /* later news of the same thing (a commission met, a development opened) replaces what was still waiting about it */
  toastQ.push({msg,pri,key,at:performance.now()});
  while(toastQ.length>3){ let k=0; for(let i=1;i<toastQ.length;i++) if(toastQ[i].pri<toastQ[k].pri) k=i; toastQ.splice(k,1); }      /* the least important (the oldest of those) goes */
  if(performance.now()>=toastUntil) newsNext(); }
function newsNext(){ const now=performance.now(); for(let i=toastQ.length-1;i>=0;i--) if(toastQ[i].pri<2&&now-toastQ[i].at>8000) toastQ.splice(i,1);      /* minor news that waited too long is no longer news */
  if(!toastQ.length) return; let k=0; for(let i=1;i<toastQ.length;i++) if(toastQ[i].pri>toastQ[k].pri) k=i; toastShow(toastQ.splice(k,1)[0].msg); }
function setTool(tl){ unpinTip();
  tool=tl; document.querySelectorAll('.tool[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===tl));
  cvs.classList.toggle('build',tl==='build'); cvs.classList.toggle('erase',tl==='erase');
  cvs.classList.toggle('sel',!!activeLineId&&tl!=='erase');
  if(tl!=='build'){ forceNew=false; const L=lineById(activeLineId); if(L&&(L.stops.length<2||tl==='erase')){ activeLineId=null; if(L.stops.length<2) changed(); else renderLines(); } }
  updateBuildHint();
}
/* On a touch screen there is no hovering: a tap on a station (or a busy corridor) pins its card above the finger, and it
   stays until the next tap somewhere else, a drag or a pinch, so there is time to read it. */
function pinTip(sx,sy){ clearTimeout(tipTimer); tipPinned=true; showTip(sx,sy); }
function unpinTip(){ if(!tipPinned) return; tipPinned=false; $('#tip').hidden=true; hover=null; hoverFlow=null; hoverRail=null; }
// a fingertip is wider than a pointer: a tap finds the station within about 26 px of it
function stationAtTap(wx,wy){ const r=Math.max(1.4,26/cam.s); let best=null,bd=r; for(const s of stations){ const d=dist(s.x,s.y,wx,wy); if(d<bd){bd=d;best=s;} } return best; }
/* Words for fingers. A hint that names a key (2, Space, E) has a touch version; tTouch() picks it on a touch screen. */
const tTouch=(k,v)=>t(touchMode&&T[LANG]&&T[LANG][k+'T']!=null?k+'T':k,v);
Object.assign(T.zh,{emptyT:'还没有线路。点「建线」，<b>单指拖动</b>画出第一条线。',sugExpHowT:'打开助手，采纳「{l}开行{s}」；客流再涨，运营方也会自己加开',sugXferHowT:'已帮你选中{a}，在建线模式下<b>点一下交叉点</b>',sugXferAtHowT:'选中{n}，在建线模式下<b>点一下{s}站</b>，让它也停这一站（不用拆站重建）',toastSelectFirstT:'先点一下线路选中它，再在线上点一下加站',toastMoveOntoT:'要点在{l}的线上才能加站'});
Object.assign(T.en,{emptyT:'No lines yet. Tap Draw and <b>drag one finger</b> to draw your first line.',sugExpHowT:'Open the assistant and adopt “{s} trains on {l}”; as ridership grows the operator adds them anyway',sugXferHowT:'{a} is selected. In Draw mode, <b>tap the crossing</b>',sugXferAtHowT:'Select {n} and, in Draw mode, <b>tap {s}</b>: it will call there too (no need to rebuild the station)',toastSelectFirstT:'Tap a line to select it, then tap on it to add a stop',toastMoveOntoT:'Tap on {l} itself to add a stop'});
Object.assign(T.ja,{emptyT:'まだ路線がありません。「建設」を押して<b>指でドラッグ</b>し、最初の路線を描きましょう。',sugExpHowT:'アシストを開いて「{l}に{s}」を採用。利用が増えれば事業者も自ら増発します',sugXferHowT:'{a}を選択しました。建設モードで<b>交差点をタップ</b>',sugXferAtHowT:'{n}を選び、建設モードで<b>{s}駅をタップ</b>。この駅にも停まるようになります（駅を作り直す必要はありません）',toastSelectFirstT:'路線をタップして選び、線上をタップすると駅を追加',toastMoveOntoT:'{l}の線上をタップすると駅を追加できます'});
/* the guide's second half: what else there is to do, one line each */
Object.assign(T.zh,{hmHead:'还可以这样玩',hmName:'<b>改名</b>点线路名右边的小图标起名',hmColor:'<b>换色</b>点线路前的色块，即时生效',hmWatch:'<b>观景</b>坐到 3D 列车的窗边看城市',hmJump:'<b>传送</b>观景时切到 2D，点线上任意处直达',hmExport:'<b>导出</b>线路图分「地图」「示意图」两种',hmRail:'<b>火车</b>在火车站旁建站，乘客就能换乘火车',hmAssist:'<b>助手</b>替你规划新线，一键采纳'});
Object.assign(T.en,{hmHead:'More to try',hmName:'<b>Rename</b>the pen beside a line\'s name',hmColor:'<b>Colour</b>the swatch before a line, live',hmWatch:'<b>Watch</b>ride by a 3D train window',hmJump:'<b>Jump</b>in Watch, go 2D and pick any spot on a line',hmExport:'<b>Export</b>as a map or as a diagram',hmRail:'<b>Railway</b>a station by a railway station lets riders change to trains',hmAssist:'<b>Assist</b>plans lines for you, adopt in one go'});
Object.assign(T.ja,{hmHead:'ほかにも',hmName:'<b>名前</b>路線名の横のペンで名付け',hmColor:'<b>色</b>路線の色見本からすぐ変更',hmWatch:'<b>眺める</b>3D の車窓から街を見る',hmJump:'<b>ワープ</b>眺める中に 2D にして線上の好きな所へ',hmExport:'<b>書き出し</b>「地図」か「路線図」で',hmRail:'<b>鉄道</b>鉄道駅のそばに駅を作ると列車に乗換',hmAssist:'<b>アシスト</b>新線を提案、ワンタップで採用'});
function applyTouchTexts(){
  const h=document.querySelectorAll('#help li'); if(h.length>=3){ h[0].innerHTML=t(touchMode?'helpT1':'help1'); h[1].innerHTML=t(touchMode?'helpT2':'help2'); h[2].innerHTML=t(touchMode?'helpT3':'help3'); }
  $('#langCycle').textContent=({zh:'中',en:'EN',ja:'日'})[LANG];
  if(G) updateBuildHint();
}
$('#fab').addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation(); if(stroke&&stroke.drawing&&!stroke.done){ strokePlace(stroke.pen[0],stroke.pen[1]); stroke.held=true; } });
$('#langCycle').addEventListener('click',()=>setLang(({zh:'en',en:'ja',ja:'zh'})[LANG]));
function updateBuildHint(){
  const el=$('#buildHint');
  if(tool==='build'){ const L=lineById(activeLineId), alt=L&&brAlt(L); setHTML(el,L?`<span class="swatch" style="background:${lineColor(L)}"></span><span class="lnum" style="font-size:18px;color:var(--ink)">${L.num}</span>${L.br?`<b class="br-tag">${t('brTag')}</b>`:''}<span>${tTouch(L.br?'hintBranch':brPick()==='line'?'hintBuildLine':L.loop?'hintLoop':'hintBrLine')}</span>${alt?`<button type="button" class="br-alt" data-k="${alt}">${alt==='line'?t('brToLine'):t('brToBr',{l:lineName(lineById(alt.slice(3)))})}</button>`:''}`:`<span>${t(touchMode?'hintBuildT':'hintBuild')}</span>`); el.hidden=false; }
  else if(tool==='erase'){ setHTML(el,t('hintErase')); el.hidden=false; }
  else if(lineById(activeLineId)){ const L=lineById(activeLineId); setHTML(el,`<span class="swatch" style="background:${lineColor(L)}"></span><span class="lnum" style="font-size:18px;color:var(--ink)">${L.num}</span><span>${t(touchMode?'hintPanT':'hintPan')}</span>`); el.hidden=false; }
  else el.hidden=true;
  cvs.classList.toggle('sel',!!activeLineId&&tool!=='erase'&&!watch.on);
}
function stationAt(wx,wy){ const r=Math.max(1.4,13/cam.s); let best=null,bd=r; for(const s of stations){ const d=dist(s.x,s.y,wx,wy); if(d<bd){bd=d;best=s;} } return best; }
const isEnd=(L,id)=>lineEnds(L).includes(id);      // where a line can be carried on (a branch: only at its far end)
