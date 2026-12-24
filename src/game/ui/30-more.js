/* ---------- phones: every button says what it does, and every feature is at most two taps away ----------
   The toolbar keeps the tools you use every minute, each with its name under the icon. Everything else — map layers,
   the report, the exported map, achievements, a new city, time, settings, help and language — is one
   "More" button away, laid out as labelled tiles in a bottom sheet within reach of the thumb. Desktop is unchanged. */
Object.assign(T.zh,{more:'更多',mSecMap:'地图图层',mSecCity:'城市',mSecTime:'时间',mSecEtc:'其他',mHelp:'玩法说明',mSet:'设置',mLang:'语言',mPause:'暂停',mPlay:'继续',mSpeed:'速度 {s}',mAch:'成就',mReport:'规划报告',mExport:'导出线路图',mTip:'图层、报告、设置都在这里',mClose:'收起'});
Object.assign(T.en,{more:'More',mSecMap:'Map layer',mSecCity:'City',mSecTime:'Time',mSecEtc:'Other',mHelp:'How to play',mSet:'Settings',mLang:'Language',mPause:'Pause',mPlay:'Resume',mSpeed:'Speed {s}',mAch:'Achievements',mReport:'Report',mExport:'Export map',mTip:'Map layers, the report and settings are in here',mClose:'Close'});
Object.assign(T.ja,{more:'その他',mSecMap:'地図レイヤー',mSecCity:'街',mSecTime:'時間',mSecEtc:'その他',mHelp:'遊び方',mSet:'設定',mLang:'言語',mPause:'一時停止',mPlay:'再開',mSpeed:'速度 {s}',mAch:'実績',mReport:'レポート',mExport:'路線図',mTip:'レイヤー・レポート・設定はここ',mClose:'閉じる'});
const MI=(d,fill)=>`<svg viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="${fill?'none':'currentColor'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const MICON={
  more:MI('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',1),
  pop:MI('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20c0-2.6-1.6-4.8-4-5.6"/>'),
  commute:MI('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
  demand:MI('<path d="M4 17c4 0 4-10 8-10s4 10 8 10"/><path d="M17 4l3 3-3 3"/>'),
  off:MI('<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M4 4l16 16"/>'),
  report:MI('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>'),
  export:MI('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-4 4 3 3-2 6 5"/><circle cx="16" cy="9" r="1.5"/>'),
  ach:MI('<circle cx="12" cy="9" r="5"/><path d="M8.5 13l-1.5 8 5-3 5 3-1.5-8"/>'),
  city:MI('<path d="M3 21V10l5-3v14M8 21V4l7 3v14M15 21V11l6 2v8M2 21h20"/>'),
  pause:MI('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',1),
  play:MI('<path d="M7 5l12 7-12 7z"/>',1),
  speed:MI('<path d="M4 6l8 6-8 6zM12 6l8 6-8 6z"/>',1),
  set:MI('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
  help:MI('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>'),
};
// the button, last in the toolbar where the thumb rests
const moreBtn=document.createElement('button'); moreBtn.className='tool more-btn'; moreBtn.type='button'; moreBtn.id='moreBtn';
moreBtn.innerHTML=MICON.more+'<span class="tl"></span>'; document.querySelector('.toolbar').appendChild(moreBtn);
document.body.insertAdjacentHTML('beforeend','<div class="more-wrap" id="moreWrap" hidden><div class="more-sheet" id="moreSheet" role="dialog" aria-modal="true"><div class="more-grab"></div><div id="moreBody"></div></div></div><div class="more-tip" id="moreTip" hidden></div>');
const mTile=(act,icon,label,on)=>`<button type="button" class="m-tile${on?' on':''}" data-m="${act}" aria-pressed="${on?'true':'false'}">${MICON[icon]}<span>${label}</span></button>`;
function renderMore(){ const sec=(k,tiles)=>`<section class="m-sec"><h4>${t(k)}</h4><div class="m-grid">${tiles}</div></section>`;
  let h=sec('mSecMap',[['pop','heatPop'],['commute','heatCommute'],['demand','heatDemand'],['off','heatOff']].map(([k,l])=>mTile('heat:'+k,k,t(l),heatMode===k)).join(''));
  h+=sec('mSecCity',mTile('report','report',t('mReport'))+mTile('export','export',t('mExport'))+mTile('ach','ach',t('mAch')+` ${unlocked.size}/${ACH.length}`)+mTile('newcity','city',t('newCity')));
  h+=`<section class="m-sec"><h4>${t('mSecTime')} <b class="m-clock">${$('#clockLbl').textContent}</b></h4><div class="m-grid">`+mTile('play',paused?'play':'pause',t(paused?'mPlay':'mPause'))+mTile('speed','speed',t('mSpeed',{s:speedMul+'×'}))+'</div></section>';
  h+=`<section class="m-sec"><h4>${t('mSecEtc')}</h4><div class="m-grid">`+mTile('set','set',t('mSet'))+mTile('help','help',t('mHelp'))+`<div class="m-lang" role="group" aria-label="${t('mLang')}">${['zh','en','ja'].map(l=>`<button type="button" data-m="lang:${l}" aria-pressed="${LANG===l}">${{zh:'中文',en:'EN',ja:'日本語'}[l]}</button>`).join('')}</div></div></section>`;
  h+=`<button type="button" class="m-close" data-m="close">${t('mClose')}</button>`;
  $('#moreBody').innerHTML=h; moreBtn.querySelector('.tl').textContent=t('more'); }
function openMore(){ renderMore(); showHide($('#moreWrap'),true); moreBtn.setAttribute('aria-pressed','true'); hideMoreTip(); }
function closeMore(){ showHide($('#moreWrap'),false,190); moreBtn.setAttribute('aria-pressed','false'); }
moreBtn.addEventListener('click',()=>{ const w=$('#moreWrap'); w.hidden||w._hideT?openMore():closeMore(); });
$('#moreWrap').addEventListener('click',e=>{ if(e.target.id==='moreWrap'){ closeMore(); return; } const b=e.target.closest('[data-m]'); if(!b) return; const [a,v]=b.dataset.m.split(':');
  // switches stay open and show their new state; anything that opens its own page closes the sheet first
  if(a==='heat'){ const hb=document.querySelector(`#heatSeg [data-heat="${v}"]`); if(hb) hb.click(); renderMore(); return; }
  if(a==='play'){ togglePlay(); renderMore(); return; }
  if(a==='speed'){ $('#speedBtn').click(); renderMore(); return; }
  if(a==='lang'){ const lb=document.querySelector(`#langs [data-lang="${v}"]`); if(lb) lb.click(); renderMore(); return; }
  closeMore();
  if(a==='report') $('#reportBtn').click(); else if(a==='export') $('#exportBtn').click(); else if(a==='ach') $('#achBtn').click(); else if(a==='newcity') $('#newCity').click();
  else if(a==='set') openSettings(); else if(a==='help'){ $('#help').hidden=false; placeHelp(); }
});
addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#moreWrap').hidden) closeMore(); });
// the label follows the language; a one-time pointer to the button once the first-run help is put away
{ const lbl=()=>{ moreBtn.querySelector('.tl').textContent=t('more'); if(!$('#moreWrap').hidden) renderMore(); }; lbl(); new MutationObserver(lbl).observe(document.documentElement,{attributes:true,attributeFilter:['lang']}); }
function hideMoreTip(){ $('#moreTip').hidden=true; try{ localStorage.setItem('mc-more-tip','1'); }catch(e){} }
function showMoreTip(){ if(!document.body.classList.contains('phone')) return; try{ if(localStorage.getItem('mc-more-tip')) return; }catch(e){}
  const tip=$('#moreTip'), r=moreBtn.getBoundingClientRect(); if(!r.width) return; tip.textContent=t('mTip'); tip.hidden=false;
  tip.style.right=Math.max(8,innerWidth-r.right-4)+'px'; tip.style.bottom=(innerHeight-r.top+10)+'px'; setTimeout(hideMoreTip,7000); }
$('#moreTip').addEventListener('click',hideMoreTip);
// it is put away as soon as anything else is pressed: it pointed at a button, it must not sit on top of whatever just opened
document.addEventListener('pointerdown',e=>{ const tip=$('#moreTip'); if(tip&&!tip.hidden&&!tip.contains(e.target)) hideMoreTip(); },true);
for(const id of ['#helpClose','#helpGo']) $(id).addEventListener('click',()=>setTimeout(showMoreTip,600));
// the tip about 更多 follows the guide being closed (above), so it never covers the guide
