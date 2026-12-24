/* ---------- saves: what they look like, where they are kept, how every older kind is read ----------
   A save is a snapshot of the city, not a list of what the player did: replaying the years from the seed takes minutes on
   a phone, comes out differently in another browser (Math.exp and its like differ in the last place, and a city is
   sensitive to it) and would turn every old save into another city whenever the rules of growth are tuned. What the seed
   does give for certain (the land, the first map) is made again from it; the rest is predicted as far as it goes and
   only what the prediction misses is written (06- and 07-save-codec).

   Format 8:  "MC8\0"  format (1 byte)  oldest format whose reader can read it (1 byte)  number of blocks (2 bytes)
              then each block: name (4 letters)  length (4 bytes)  contents;  last, a checksum of all that (4 bytes).
   The block HEAD is the game as JSON; where a big block belongs it says {"$b":"its name"}. A reader looks up the blocks
   it is told of and passes over any it has not heard of, so a block (or a field) can be added without a new format:
   a field nobody wrote is undefined, and newCity has a default for each. Only a change that would mislead an older
   reader raises SAVE_NEED. Each big block begins with a version number of its own.

   Every format there has been is read, through the one table SAVE_KINDS; whatever was read is saved as the newest.
   To add a format: a new row in the table (the old ones stay), and a save made by the old game in tests/saves. */
const SAVE_FMT=8, SAVE_NEED=8;
const svErr=k=>Object.assign(new Error(k),{sv:k});
const isRef=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&k in v&&Object.keys(v).length===1;
const fnv=(u8,n)=>{ let h=0x811c9dc5; for(let i=0;i<n;i++) h=Math.imul(h^u8[i],0x01000193); return h>>>0; };
// the stations as a table: a hundred columns' worth of the same few names said once. A field a table cannot hold exactly stays as it was
const ST_COL=[['id',1],['x',100],['y',100],['tod',1e4],['xt',1],['lv',1]];
function stPack(sts){ const n=sts.length, cols=[], use=[], rest=sts.map(s=>{ const o={}; for(const k in s) if(k[0]!=='_') o[k]=s[k]; return o; });
  for(const [k,q] of ST_COL){ if(!n||!rest.every(s=>s[k]===undefined||typeof s[k]==='number'&&Math.abs(s[k]*q)<1e9&&Math.round(s[k]*q)/q===s[k]&&Math.round(s[k]*q)>=0)) continue; if(rest.every(s=>s[k]===undefined)) continue; use.push([k,q]); cols.push(rest.map(s=>s[k]===undefined?0:Math.round(s[k]*q)+1)); rest.forEach(s=>{ delete s[k]; }); }
  const ks=[], nm=rest.map(s=>s.name&&typeof s.name==='object'&&Object.keys(s.name).every(k=>k==='k'||k==='s')&&typeof s.name.k==='string'&&(s.name.s===undefined||Number.isInteger(s.name.s)&&s.name.s>=0&&s.name.s<4294967296)?s.name:null);
  if(n){ cols.push(nm.map(m=>{ if(!m) return 0; let i=ks.indexOf(m.k); if(i<0) i=ks.push(m.k)-1; return i+1; }),nm.map(m=>m&&m.s!==undefined?(m.s>>>16)+1:0),nm.map(m=>m&&m.s!==undefined?m.s&65535:0)); rest.forEach((s,i)=>{ if(nm[i]) delete s.name; }); }
  const c=acEnc(); acTable(c,cols); return {tb:c.done(),n,use,ks,...(rest.some(s=>Object.keys(s).length)?{rest}:{})}; }
function stUnpack(p){ const cols=acTable(acDec(p.tb),null), out=[]; for(let i=0;i<p.n;i++){ const s={}; p.use.forEach(([k,q],j)=>{ const v=cols[j][i]; if(v) s[k]=(v-1)/q; }); const j=p.use.length, k=cols[j][i]; if(k){ s.name=cols[j+1][i]?{s:(cols[j+1][i]-1)*65536+cols[j+2][i],k:p.ks[k-1]}:{k:p.ks[k-1]}; } out.push(p.rest?Object.assign(s,p.rest[i]):s); } return out; }
function saveBytes(o,heavy){ const blocks=[], te=new TextEncoder(), put=(key,u)=>{ let name=(key+'    ').slice(0,4); for(let i=2;blocks.some(b=>b[0]===name);i++) name=(key+'  ').slice(0,3)+i; blocks.push([name,u]); return {$b:name}; };
  const js=JSON.stringify({...o,stations:stPack(o.stations),places:{...o.places,...heavy}},(k,v)=>k[0]==='_'?undefined:v instanceof Uint8Array?put(k,v):v), c=acEnc(); acText(c,te.encode(js)); blocks.unshift(['HEAD',c.done()]);
  let n=12; for(const b of blocks) n+=8+b[1].length; const u=new Uint8Array(n), dv=new DataView(u.buffer); u.set([77,67,56,0,SAVE_FMT,SAVE_NEED]); dv.setUint16(6,blocks.length,true);
  let p=8; for(const [name,b] of blocks){ for(let i=0;i<4;i++) u[p+i]=name.charCodeAt(i); dv.setUint32(p+4,b.length,true); u.set(b,p+8); p+=8+b.length; } dv.setUint32(p,fnv(u,p),true); return u; }
function saveParse(u8){ if(u8.length<20) throw svErr('cut'); const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); if(u8[5]>SAVE_FMT) throw svErr('ver'); if(dv.getUint32(u8.length-4,true)!==fnv(u8,u8.length-4)) throw svErr('sum');
  const at=new Map(); let p=8; for(let k=dv.getUint16(6,true);k>0;k--){ const n=dv.getUint32(p+4,true); if(p+8+n>u8.length-4) throw svErr('cut'); at.set(String.fromCharCode(...u8.subarray(p,p+4)),u8.slice(p+8,p+8+n)); p+=8+n; }
  if(!at.has('HEAD')) throw svErr('bad'); const o=JSON.parse(new TextDecoder().decode(acText(acDec(at.get('HEAD')),null)),(k,v)=>isRef(v,'$b')?at.get(v.$b):v); o.stations=stUnpack(o.stations); return o; }

/* The formats before it.
   7 ("MC7\0", from 2026-12-15): JSON, then the blocks it points to by number ({"$b":0}), streets in the order they were laid.
   6 (from 2026-11): plain JSON, big blocks as base64 text inside it; the later ones deflated.
   In the browser's store, 6 and 7 were deflated and packed 15 bits to a character ("\u0001Z1:" and "\u0001Z2:"), or, written while
   the page was closing, plain JSON with blocks as {"$64":"base64"}; as a code to copy, "MC1Z" (deflated) or "MC1P". */
const ZPRE='\u0001Z1:', ZPRE2='\u0001Z2:', ZPRE8='\u0001Z8:';
function pack15(u8){ const out=[]; let acc=0, nb=0; for(let k=0;k<u8.length;k++){ acc=(acc<<8)|u8[k]; nb+=8; if(nb>=15){ nb-=15; out.push(0x4E00+((acc>>nb)&0x7FFF)); acc&=(1<<nb)-1; } }      /* 15 bits to a character, code points U+4E00..U+CDFF, never a surrogate */
  if(nb) out.push(0x4E00+((acc<<(15-nb))&0x7FFF)); let s=''; for(let k=0;k<out.length;k+=8192) s+=String.fromCharCode.apply(null,out.slice(k,k+8192)); return s; }
function unpack15(str,from,n){ const u8=new Uint8Array(n); let acc=0, nb=0, o=0;
  for(let k=from;k<str.length&&o<n;k++){ acc=(acc<<15)|(str.charCodeAt(k)-0x4E00); nb+=15; while(nb>=8&&o<n){ nb-=8; u8[o++]=(acc>>nb)&255; } acc&=(1<<nb)-1; } if(o<n) throw svErr('cut'); return u8; }
const parsePlain=s=>JSON.parse(s,(k,v)=>isRef(v,'$64')?unb64(v.$64):v);
function unbox(u8){ const td=new TextDecoder(); if(u8[0]!==77||u8[1]!==67||u8[2]!==55) return JSON.parse(td.decode(u8));
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength), n=dv.getUint32(4,true), blobs=[]; for(let o=8+n;o+4<=u8.length;){ const m=dv.getUint32(o,true); blobs.push(u8.subarray(o+4,o+4+m)); o+=4+m; }
  return JSON.parse(td.decode(u8.subarray(8,8+n)),(k,v)=>isRef(v,'$b')?blobs[v.$b]:v); }
// unpacked piece by piece, and no further than a save could ever be long: a code pasted in may come from anybody
const SAVE_MAX=48e6;
async function inflate(u8){ if(!window.DecompressionStream) throw svErr('old'); const rd=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts=[]; let n=0; for(;;){ const {done,value}=await rd.read(); if(done) break; n+=value.length; if(n>SAVE_MAX){ rd.cancel(); throw svErr('bad'); } parts.push(value); }
  const o=new Uint8Array(n); let k=0; for(const p of parts){ o.set(p,k); k+=p.length; } return o; }
const saveFromBytes=u8=>u8[0]===77&&u8[1]===67&&u8[2]===56&&u8[3]===0?saveParse(u8):unbox(u8);
const zBody=(s,pre)=>{ const c=s.indexOf(':',pre.length); return unpack15(s,c+1,+s.slice(pre.length,c)); };
const SAVE_KINDS=[
  {is:s=>s.startsWith(ZPRE8), read:s=>{ const m=/^\u0001Z8:(\d+):(\d+):/.exec(s); if(!m) throw svErr('cut'); return saveFromBytes(unpack15(s,m[0].length,+m[2])); }},
  {is:s=>s.startsWith(ZPRE2), read:async s=>unbox(await inflate(zBody(s,ZPRE2)))},
  {is:s=>s.startsWith(ZPRE), read:async s=>unbox(await inflate(zBody(s,ZPRE)))},
  {is:s=>s[0]==='{', read:parsePlain},
  {is:s=>s[0]==='\u0001', read:()=>{ throw svErr('ver'); }}];      /* a kind this game has never heard of */
async function saveRead(raw){ const k=SAVE_KINDS.find(k=>k.is(raw)); if(!k) throw svErr('bad'); return k.read(raw); }

/* Where they are kept. Two places, written in turn: whatever happens while one is being written (the browser closed, the
   phone out of battery, no room), the other still holds the save before it. Each says how recent it is and is checked
   as it is read. The one place formats 6 and 7 used is only read, and only if neither of the two will do. */
const SLOTS=['mc-save-8a','mc-save-8b'], KEY_NEWER='mc-save-newer';
const lsGet=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, lsSet=(k,v)=>{ try{ localStorage.setItem(k,v); return true; }catch(e){ return false; } }, saveDrop=k=>{ try{ localStorage.removeItem(k); }catch(e){} };
const slotSeq=s=>{ const m=s&&/^\u0001Z\d+:(\d+):/.exec(s.slice(0,40)); return m?+m[1]:0; };
function slotWrite(u8){ const q=SLOTS.map(k=>slotSeq(lsGet(k))), i=q[0]<=q[1]?0:1, v=ZPRE8+(Math.max(q[0],q[1])+1)+':'+u8.length+':'+pack15(u8);
  if(lsSet(SLOTS[i],v)) return true; saveDrop(STORE_KEY+'-bad'); if(lsSet(SLOTS[i],v)) return true; saveDrop(SLOTS[i]); return lsSet(SLOTS[i],v)||lsSet(SLOTS[1-i],v); }      /* no room: first the copy put aside goes, then the older of the two; at the very last the newest is written over (which either succeeds or leaves it as it was) */
function savesKept(){ const l=[]; const nw=lsGet(KEY_NEWER); if(nw&&!sessionNewer()) l.push({key:KEY_NEWER,raw:nw}); SLOTS.map(k=>({key:k,raw:lsGet(k)})).filter(s=>s.raw).sort((a,b)=>slotSeq(b.raw)-slotSeq(a.raw)).forEach(s=>l.push(s)); const old=lsGet(STORE_KEY); if(old&&old.length>40) l.push({key:STORE_KEY,raw:old}); return l; }
const saveAside=raw=>{ lsSet(STORE_KEY+'-bad',raw); };
/* A save from a newer game than this (an old page still in the browser's cache): the page is fetched again, once. If the
   game that comes is still too old, the save is set apart until one that can read it comes along, and is then the one
   that is opened. */
const sessionNewer=()=>{ try{ return sessionStorage.getItem('mc-newer')==='1'; }catch(e){ return true; } };
function saveNewer(raw){ if(!sessionNewer()){ try{ sessionStorage.setItem('mc-newer','1'); if(sessionStorage.getItem('mc-newer')==='1'){ location.reload(); return true; } }catch(e){} } lsSet(KEY_NEWER,raw); return false; }
