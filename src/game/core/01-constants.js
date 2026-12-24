/* ================= constants ================= */
const W = 600, H = 420, BS = (typeof matchMedia!=='undefined'&&matchMedia('(pointer: coarse)').matches)?4:5;
// playable area grows in stages; the whole world is generated once from the seed
const STAGES=[[100,70,500,350],[50,35,550,385],[0,0,600,420]], STAGE_AGENTS=[7000,9000,11000];
const AIR_MAX=3;      // airports on the whole map, every expansion and neighbouring city included
// metro-region cities (gv 2) open toward their neighbours: first the home city, then a step that reaches out to the next city, then the next, then the whole map
const STAGE0_SZ=[330,230];
function stage0Around(cx,cy){ const [w,h]=STAGE0_SZ, x0=Math.round(Math.max(0,Math.min(cx-w/2,600-w))), y0=Math.round(Math.max(0,Math.min(cy-h/2,420-h))); return [x0,y0,x0+w,y0+h]; }
function stageToward(b,p,m){ return [Math.max(0,Math.min(b[0],Math.round(p.x-m))),Math.max(0,Math.min(b[1],Math.round(p.y-m))),Math.min(600,Math.max(b[2],Math.round(p.x+m))),Math.min(420,Math.max(b[3],Math.round(p.y+m)))]; }
function stageAgents(B){ return Math.round(6500+4500*Math.max(0,Math.min(1,((B[2]-B[0])*(B[3]-B[1])-STAGE0_SZ[0]*STAGE0_SZ[1])/(600*420-STAGE0_SZ[0]*STAGE0_SZ[1])))); }
const POP_START = 2.6e6, POP_ALL = 4.4e6;  // gv 4: people in the first area opened, and on the whole map, the same for every city
const CELL_KM = 0.15;                      // one cell = 150 m
const ST_COST = 4, TRACK_COST = 0.9;       // 亿 per station, per cell of track (reported, not limited)
const WALK_V = 0.65, WALK_F = 1.2, WALK_R = 11;
const METRO_V = 5.6, DWELL = 0.5, WAIT = 2.5, ALIGHT = 1;
// regional rapid lines (市郊快线): far fewer stops, faster trains, less frequent service, dearer track
const RAPID_V = 9.2, RAPID_WAIT = 4, RAPID_DWELL = 0.8, RAPID_COST = 1.35;
// the main-line railway (国铁/JR): fast, few trains; reached on foot, or by changing from a metro station within RAIL_XR of its station
const RAIL_V = 13, RAIL_WAIT = 7, RAIL_DWELL = 1.2, RAIL_XR = 5, RAIL_XFER = 3;
// … and few trains: past RAIL_CAP trips a day per stretch between two stations they fill up, and the wait grows (RAIL_CROWD minutes at capacity)
const RAIL_CAP = 40000, RAIL_CROWD = 6;
// through-running: a change between two lines that share track is across the platform
const XFER_CROSS = 1.3;
// a commute the best imaginable rail line still can't bring under this many minutes is out of reach (远郊通勤)
const FAR_MIN = 55;
const CAR_V = 4.4, CONG = 3.4, CAR_OVERHEAD = 5;
const N_AGENTS = 7000, MAX_LINES = 40;    // a real budget: the assistant plans with it (extend before adding), one colour per line
const LINE_COLORS = ['#2f55ff','#ff2d43','#18d83a','#ff8a00','#a100ff','#ff19d9','#00d5e8','#ffc400','#ff9ee9','#0b9a3c','#4677b0','#b1a03c','#b98ad6','#00a8f5','#5fbe6a','#a5784b','#2a8f7a','#1fb61f','#2c0a42','#ee9300','#8e1f45','#00897b','#d81b60','#5c6bc0','#8d6e63','#9e9d24','#e65100','#26c6da','#6a1b9a','#c9a227','#1565c0','#e57373','#2e7d32','#f48fb1','#00695c','#bf360c','#7cb342','#ba68c8','#546e7a','#0277bd'];
const STORE_KEY = 'mc-state-v6';
