/* ---------- settings: picture, frame rate, shadows, motion, sound, music ---------- */
const SET_ROWS=[['setPic',[['quality','setQ'],['fps','setFps'],['shadows','setShadow']]],['setAnim',[['motion','setMotion'],['sound','setSound'],['music','setMusic']]]];
function renderSettings(){ const O=t('setOpt'), X=t('setOptX'), el=$('#setBody'); let h='';
  for(const [sec,rows] of SET_ROWS){ h+=`<div class="set-sec">${t(sec)}</div>`;
    for(const [k,lbl] of rows){ const tg=k==='music'||k==='sound', opts=tg?['on','off']:SET_OPT[k], cur=k==='music'?(musicOn?'on':'off'):k==='sound'?(soundOn?'on':'off'):SET[k];
      h+=`<div class="set-row"><span class="set-l">${t(lbl)}</span><div class="seg" role="group" aria-label="${t(lbl)}">${opts.map(v=>`<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${v===cur}">${k==='fps'&&v!=='auto'?v:(k==='motion'&&v==='auto'?O.sys:(X[k]&&X[k][v])||O[v])}</button>`).join('')}</div></div>`; } }
  h+=`<p class="set-note">${t('setNote')}</p><div class="set-sec">${t('svSec')}</div><div class="set-row"><span class="set-l">${t('svRow')}</span><button class="btn" type="button" id="svOpenB">${t('svRowB')}</button></div>`; el.innerHTML=h; }
function openSettings(){ renderSettings(); showHide($('#setModal'),true); }
$('#setBody').addEventListener('click',e=>{ const b=e.target.closest('button[data-k]'); if(!b) return; const k=b.dataset.k, v=b.dataset.v;
  if(k==='music') setMusic(v==='on'); else if(k==='sound'){ const ac=audio(); if(ac&&ac.state==='suspended') ac.resume(); setSound(v==='on'); if(soundOn) SFX.station(); } else { SET[k]=v; saveSet(); if(k==='quality') qCapSet(null); if(k==='motion') document.body.classList.toggle('calm',motionLow()); else w3dSettings(); }
  renderSettings(); });
$('#setBtn').addEventListener('click',openSettings);
$('#wSet').addEventListener('click',openSettings);
$('#setClose').addEventListener('click',()=>showHide($('#setModal'),false));
$('#setModal').addEventListener('click',e=>{ if(e.target.id==='setModal') showHide($('#setModal'),false); });
document.body.classList.toggle('calm',motionLow());
