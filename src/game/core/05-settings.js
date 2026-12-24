/* ---------- the player's settings: picture and motion (kept in this browser only) ---------- */
const SET_OPT={quality:['auto','low','mid','high'],fps:['auto','60','30'],shadows:['on','off'],motion:['auto','full','low']};
const SET=(()=>{ let s={}; try{ s=JSON.parse(localStorage.getItem('mc-set')||'{}')||{}; }catch(e){}
  const o={quality:'auto',fps:'auto',shadows:'on',motion:'auto'}; for(const k in SET_OPT) if(SET_OPT[k].includes(s[k])) o[k]=s[k]; return o; })();
function saveSet(){ try{ localStorage.setItem('mc-set',JSON.stringify(SET)); }catch(e){} }
// fewer moving extras: no confetti, camera moves cut straight to where they end, buildings in 3D stand at full height at once
function motionLow(){ if(SET.motion==='low') return true; if(SET.motion==='full') return false; try{ return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return false; } }
/* The most the 3D picture may ask of this machine, whatever is chosen: set for a week after the view has crashed it (see
   ui/33-recover.js), and lifted as soon as the player picks a quality again. */
const Q_ORD=['low','mid','high']; let qCap=null; try{ const c=JSON.parse(localStorage.getItem('mc-qcap')||'null'); if(c&&Q_ORD.includes(c.q)&&Date.now()-c.t<7*864e5) qCap=c.q; }catch(e){}
function qLimit(q){ return qCap&&Q_ORD.indexOf(q)>Q_ORD.indexOf(qCap)?qCap:q; }
function qCapSet(q){ qCap=q; try{ if(q) localStorage.setItem('mc-qcap',JSON.stringify({q,t:Date.now()})); else localStorage.removeItem('mc-qcap'); }catch(e){} }
