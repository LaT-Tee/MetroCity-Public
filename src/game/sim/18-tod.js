/* ================= stations grow with their towns (transit-oriented development) =================
   The way Tokyo's railway towns grew: a station that many people use becomes a big station; the operator starts calling
   its faster trains there; being one stop from everywhere draws shops, offices and department stores to the station
   front; the jobs and the shops draw people to live nearby; and those people make the station busier still.
   Each served station carries a development level, st.tod (0 to about 1.6). It moves slowly towards what the station
   has earned: its riders, the lines that meet there, the fastest service that stops there, a railway or airport
   connection. It rises over a few years and falls far more slowly (a town does not empty because a timetable changed).
   The level feeds back into the city:
   - the operator picks the stops of its faster services partly by it (expStops → stopScore), so a grown station gets them;
   - a grown station pulls new residents harder and from further off (growthGen: the station's pull);
   - round a grown station, within a walk of its front, the city may build far denser (more homes to a block, towers), and
     shops and offices gather there (TOD_CORE: more jobs, and commuters who move pick their work by where the jobs are);
   - the city as a whole can hold more people for each big station it has (growthGen: the city's room). */
const TOD_GRADE=[0.4,0.75,1.15];      // levels at which a station counts as middling, big, a hub (小站 → 中站 → 大站 → 枢纽站)
function todGrade(v){ v=v||0; return v<TOD_GRADE[0]?0:v<TOD_GRADE[1]?1:v<TOD_GRADE[2]?2:3; }
// the fastest service calling at a station, over all its lines (0 all-stations only, 1–3 the faster tiers)
function todTier(id){ let t=0; for(const L of lines) if(L.svc&&L.xs&&L.stops.length>=2&&L.stops.includes(id)) t=Math.max(t,svcOf(L,id)); return t; }
// what a station has earned: riders (boarding and alighting), lines meeting there, the fastest train calling, a key connection
function todTarget(st,cnt){ const id=st.id, c=cnt.get(id)||0; if(!c) return 0;
  const b=sim&&sim.stBoard?(sim.stBoard[id]||0)+(sim.stAlight?sim.stAlight[id]||0:0):0;
  return clamp(0.3*Math.log2(1+b/3e4)+0.15*(c-1)+0.22*todTier(id)+(KEY_ST.has(st.name&&st.name.k)?0.15:0),0,1.6); }
/* One month. Returns what is worth telling the player: a station that has grown into a bigger grade, and a station where
   faster trains have started to call. */
function todTick(){ const cnt=lineCounts(), ev=[];
  for(const st of stations){ const tg=todTarget(st,cnt), v=st.tod||0, g0=todGrade(v), tier=todTier(st.id);
    st.tod=+(v+(tg-v)*(tg>v?0.035:0.008)).toFixed(4); const g1=todGrade(st.tod);
    if(g1>g0&&g1>=2) ev.push({type:'grade',st,g:g1,w:st.tod});
    if(st.xt!=null&&tier>st.xt&&(cnt.get(st.id)||0)) ev.push({type:'exp',st,tier,w:tier+st.tod});      /* not on the first look at a city saved before this was kept */
    st.xt=tier; }
  return ev.sort((a,b)=>b.w-a.w); }
/* The station fronts, as a field over the map: strongest at a grown station, fading out over about four or five
   hundred metres. It is worked out from the stations each month, so nothing more needs saving than st.tod. */
function todCore(){ const n=W*H, F=growth.TC||(growth.TC=new Float32Array(n)); F.fill(0); const sig=2.2, peak=2*Math.PI*sig*sig, B=G.bounds; let any=false;
  for(const st of stations){ const v=st.tod||0; if(v<=0.3) continue; const a=(v-0.3)*(1+0.3*todTier(st.id))*peak, x0=Math.floor(st.x), y0=Math.floor(st.y), fx=st.x-x0, fy=st.y-y0;
    if(x0<0||y0<0||x0>=W-1||y0>=H-1) continue; F[y0*W+x0]+=a*(1-fx)*(1-fy); F[y0*W+x0+1]+=a*fx*(1-fy); F[(y0+1)*W+x0]+=a*(1-fx)*fy; F[(y0+1)*W+x0+1]+=a*fx*fy; any=true; }
  if(any){ const r=2, m=3*r+2; for(let k=0;k<3;k++) boxBlur(F,r,Math.max(0,B[0]-m),Math.max(0,B[1]-m),Math.min(W,B[2]+m),Math.min(H,B[3]+m)); }
  growth.tcAny=any; return F; }
// the station front at a cell (0 where there is none), for the growth model and for the buildings drawn there
function todAt(i){ return growth&&growth.TC&&growth.tcAny?Math.min(2,growth.TC[i]):0; }
// how many more people the city as a whole can hold for its big stations
function todRoom(){ let s=0; for(const st of stations) s+=Math.max(0,(st.tod||0)-TOD_GRADE[1]); return 0.12*Math.min(5,s); }
// a city read back from a save: its station fronts' shops and offices are there at once, not regrown over two years
function todRestoreJ(){ if(!growth||!growth.J0) return; todCore(); const J=G.J, D=G.D; for(let i=0;i<W*H;i++) J[i]=growth.J0[i]+0.45*Math.max(0,D[i]-growth.D0[i])+(G.water[i]?0:1.2*todAt(i)); }
