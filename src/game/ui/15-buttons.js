/* ---------- buttons ---------- */
document.querySelectorAll('.tool[data-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
$('#undoBtn').addEventListener('click',undo);
$('#redoBtn').addEventListener('click',redo);
$('#newLineBtn').addEventListener('click',()=>{ if(activeLineCount()>=MAX_LINES){ toast(t('toastMax',{n:MAX_LINES})); return; } setTool('build'); activeLineId=null; forceNew=true; renderLines(); updateBuildHint(); toast(t('toastNewLine',{l:t('lineName',{n:freeLine().num})})); if(document.body.classList.contains('phone')) setPanelOpen(false);      /* the line is drawn on the map: the sheet makes room for it */ });
$('#lineList').addEventListener('click',e=>{
  const item=e.target.closest('.line-item'); if(!item) return; const L=lineById(item.dataset.id); if(!L) return; const act=e.target.closest('[data-act]')?.dataset.act;
  if(act==='rename'){ renameOpen=L.id; colorOpen=kindOpen=null; renderLines(); return; }
  if(act==='nmok'){ renameDone(true); return; }
  if(e.target.closest('.nm-edit')) return;
  if(act==='kind'){ const k=e.target.closest('[data-k]')?.dataset.k; if(k) setLineKind(L,k); return; }      // the switch: pressing the choice already on does nothing
  if(act==='color'){ colorOpen=colorOpen===L.id?null:L.id; kindOpen=null; renderLines(); return; }
  if(act==='kindmenu'){ kindOpen=kindOpen===L.id?null:L.id; colorOpen=null; renderLines(); return; }
  if(act==='del'){ pushUndo(); const dep=brNeeds(L), gone=new Set([L,...dep]), msg=t(dep.length?'toastDelBr':'toastLineDel',{l:lineName(L),n:dep.length}); lines=lines.filter(l=>!gone.has(l)); parked=parked.filter(l=>!gone.has(l)); if([...gone].some(l=>l.id===activeLineId)) activeLineId=null; toast(msg); changed(); updateBuildHint(); return; }
  if(isParked(L)){ toast(t('offTap')); return; }
  if(tool==='erase') setTool('build');
  if(L.stops.length>=2) selectLine(L); else { activeLineId=L.id; renderLines(); updateBuildHint(); }
});
// the colour and type window (linePop): its choices, and closing it when anything else is pressed
linePop(); { const pop=$('#linePop');
  pop.addEventListener('click',e=>{ const L=lineById(pop.dataset.id), act=e.target.closest('[data-act]')?.dataset.act; if(!L||!act) return;
    if(act==='kindset'){ const k=e.target.closest('[data-k]').dataset.k; kindOpen=null; const was=isParked(L)?'off':L.br?'br':isRapid(L)?'rapid':'metro'; if(k!==was) setLineKind(L,k); renderLines(); return; }
    if(act==='setcol'){ setLineColor(L,e.target.closest('[data-c]').dataset.c); return; } });
  // any colour: the line takes it as the picker moves (on the map and its swatch), and it is kept, with one step to undo, when the picker closes
  let orig;      /* the colour before the picker opened: undefined while not previewing */
  pop.addEventListener('input',e=>{ const inp=e.target.closest('[data-act="pickcol"]'), L=lineById(pop.dataset.id); if(!inp||!L) return; if(orig===undefined) orig=L.col||null; for(const M of [...lines,...parked]) if(lineKey(M)===lineKey(L)){ M.col=inp.value; const sw=$('#lineList').querySelector(`.line-item[data-id="${M.id}"] :is(.sw-btn,.br-arm)`); if(sw) sw.style[M.br?'color':'background']=inp.value; } drawDirty++; geomKey=''; });
  pop.addEventListener('change',e=>{ const inp=e.target.closest('[data-act="pickcol"]'), L=lineById(pop.dataset.id); if(!inp||!L) return; if(orig!==undefined){ if(orig) L.col=orig; else delete L.col; orig=undefined; } setLineColor(L,inp.value); });
  document.addEventListener('pointerdown',e=>{ if(!(colorOpen||kindOpen)||pop.contains(e.target)||e.target.closest('[data-act="color"],[data-act="kindmenu"]')) return; colorOpen=kindOpen=null; renderLines(); },true);
  addEventListener('keydown',e=>{ if(e.key==='Escape'&&(colorOpen||kindOpen)){ e.stopImmediatePropagation(); colorOpen=kindOpen=null; renderLines(); } },true);      /* (Escape shuts the menu, and only that) */
  const sc=document.querySelector('.panel-scroll'); if(sc) sc.addEventListener('scroll',()=>{ if(colorOpen||kindOpen) linePop(); },{passive:true}); addEventListener('resize',()=>{ if(colorOpen||kindOpen) linePop(); }); }
$('#lineList').addEventListener('keydown',e=>{
  // in the name box: Enter keeps the name (but not while an input method is still putting a word together), Esc does not
  if(e.target.classList.contains('ln-input')){ if(e.isComposing||e.keyCode===229) return; if(e.key==='Enter'){ e.preventDefault(); renameDone(true); } else if(e.key==='Escape'){ e.preventDefault(); renameDone(false); } return; }
  if(e.key==='Enter'&&e.target.classList.contains('line-item')) e.target.click(); });
$('#lineList').addEventListener('input',e=>{ const b=e.target; if(!b.classList.contains('ln-input')||e.isComposing) return; const v=b.value, c=nameSafe(v); if(c!==v){ const k=b.selectionStart; b.value=c; b.setSelectionRange(k,k); } });
$('#lineList').addEventListener('focusout',e=>{ if(renameOpen&&e.target.classList.contains('ln-input')) renameDone(true); });
$('#heatSeg').addEventListener('click',e=>{ const b=e.target.closest('[data-heat]'); if(!b) return; heatMode=b.dataset.heat; document.querySelectorAll('#heatSeg button').forEach(c=>c.setAttribute('aria-pressed',c===b)); if(heatMode==='commute') buildCommuteHeat(); updateLegend(); });
function updateLegend(){ const lg=$('#heatLegend'); lg.classList.toggle('off',heatMode==='off'); $('#legBar').classList.toggle('commute',heatMode==='commute'); $('#legBar').classList.toggle('demand',heatMode==='demand'); $('#legL').textContent=heatMode==='commute'?t('short'):heatMode==='demand'?t('dLegL'):t('sparse'); $('#legR').textContent=heatMode==='commute'?t('long'):heatMode==='demand'?t('dLegR'):t('crowded'); }
function markHot(){ document.querySelectorAll('#suggList button').forEach(b=>b.classList.toggle('hot',+b.dataset.sg===hoverSugg())); }
$('#suggList').addEventListener('mouseover',e=>{ const b=e.target.closest('[data-sg]'); const v=b?+b.dataset.sg:null; if(v!==listHover){ listHover=v; markHot(); } });
$('#suggList').addEventListener('mouseleave',()=>{ listHover=null; markHot(); });
$('#suggList').addEventListener('click',e=>{ const b=e.target.closest('[data-sg]'); if(!b) return; const o=lastSugg[+b.dataset.sg]; if(o) focusSuggestion(o); });
function togglePlay(){ paused=!paused; $('#playIcon').innerHTML=paused?'<path d="M7 5l12 7-12 7z"/>':'<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'; }
$('#playBtn').addEventListener('click',togglePlay);
$('#speedBtn').addEventListener('click',()=>{ speedMul=speedMul===1?2:speedMul===2?4:1; $('#speedBtn').textContent=speedMul+'×'; });
function newCityAsync(seed,cb,geo){ const ld=$('#loading'); ld.textContent=t('generating'); ld.hidden=false; setTimeout(()=>{ newCity(seed,null,geo||pickGeo()); ld.hidden=true; if(cb) cb(); },30); }
/* A new city: the player picks the lie of the land (or leaves it to chance) and may type a number to get a city again */
function pickGeo(){ const r=Math.random(); return r<0.5?'coast':r<0.75?'inland':'island'; }
let ncGeo='any';
function openNewCity(){ const el=$('#ncBody'), G3=['any',...GEOS];
  el.innerHTML=`<div class="nc-geo" role="radiogroup" aria-label="${t('ncGeo')}">${G3.map(g=>`<button type="button" role="radio" data-g="${g}" aria-checked="${g===ncGeo}"><b>${t('ncGeoN')[g]}</b><span>${t('ncGeoD')[g]}</span></button>`).join('')}</div>
    <label class="nc-seed"><span>${t('ncSeed')}</span><input id="ncSeedIn" inputmode="numeric" maxlength="6" placeholder="${t('ncSeedPh')}"></label><p class="set-note">${t('ncNote',{s:G?G.seed:''})}</p>`;
  showHide($('#ncModal'),true); }
$('#ncBody').addEventListener('click',e=>{ const b=e.target.closest('button[data-g]'); if(!b) return; ncGeo=b.dataset.g; $('#ncBody').querySelectorAll('button[data-g]').forEach(x=>x.setAttribute('aria-checked',x.dataset.g===ncGeo)); });
$('#ncGo').addEventListener('click',()=>{ const v=parseInt(($('#ncSeedIn')||{}).value,10), seed=v>0&&v<1e6?v:Math.floor(Math.random()*99999)+1; showHide($('#ncModal'),false);
  newCityAsync(seed,()=>toast(t('toastNewCity',{c:nm({k:'city'})})+' · '+t('ncGeoN')[G.geo]),ncGeo==='any'?pickGeo():ncGeo); });
$('#ncClose').addEventListener('click',()=>showHide($('#ncModal'),false));
$('#ncModal').addEventListener('click',e=>{ if(e.target.id==='ncModal') showHide($('#ncModal'),false); });
$('#newCity').addEventListener('click',openNewCity);
$('#panelToggle').addEventListener('click',()=>{ const P=$('#panel'); setPanelOpen(P.classList.contains('collapsed')||P.classList.contains('closing')); });
const hideHelp=()=>{ showHide($('#help'),false); try{ localStorage.setItem('mc-help','1'); }catch(e){} };
$('#helpClose').addEventListener('click',hideHelp);
$('#helpGo').addEventListener('click',()=>{ hideHelp(); setTool('build'); });
$('#reportBtn').addEventListener('click',openReport);
$('#achBtn').addEventListener('click',openAch);
$('#expandBtn').addEventListener('click',doExpand);
$('#petCard').querySelector('.pet-btn').addEventListener('click',()=>petShow());
$('#achClose').addEventListener('click',()=>showHide($('#achModal'),false));
$('#achModal').addEventListener('click',e=>{ if(e.target.id==='achModal') showHide($('#achModal'),false); });
$('#exportBtn').addEventListener('click',exportMap);
$('#exClose').addEventListener('click',exClose);
$('#exStyle').addEventListener('click',e=>{ const b=e.target.closest('[data-exs]'); if(!b||b.dataset.exs===exStyle) return; exStyle=b.dataset.exs; try{ localStorage.setItem('mc-ex-style',exStyle); }catch(e){} exportMap(); });
$('#exNm').addEventListener('click',()=>{ exNames=!exNames; try{ localStorage.setItem('mc-ex-names',exNames?'1':'0'); }catch(e){} exportMap(); });
$('#exportModal').addEventListener('click',e=>{ if(e.target.id==='exportModal') exClose(); });
$('#repClose').addEventListener('click',()=>showHide($('#report'),false));
$('#repNew').addEventListener('click',()=>{ showHide($('#report'),false); openNewCity(); });
$('#report').addEventListener('click',e=>{ if(e.target.id==='report') showHide($('#report'),false); });
$('#langs').addEventListener('click',e=>{ const b=e.target.closest('[data-lang]'); if(b) setLang(b.dataset.lang); });
