// Deterministic replays: a fixed city, a fixed list of what the player does and when, the game's own frame loop run on
// a clock the test owns. At each checkpoint the whole state is hashed, part by part, and compared with tests/golden.
//   node tests/replay.mjs [--dist dir] [--only name] [--update]
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { open, arg, ROOT, distOf } from './lib.mjs'

const GOLD = ROOT + 'tests/golden/', UPDATE = process.argv.includes('--update'), ONLY = arg('only')

// runs in the page: every part of the state that the rules read or write, hashed (FNV-1a, two seeds) part by part
function hashState() {
  const h = [0x811c9dc5, 0x01000193 ^ 0x5bd1e995], buf = new Float64Array(1), u8 = new Uint8Array(buf.buffer)
  const byte = b => { h[0] = Math.imul(h[0] ^ b, 16777619); h[1] = Math.imul(h[1] ^ b, 0x5bd1e995) + 1 | 0 }
  const num = v => { buf[0] = v; for (let k = 0; k < 8; k++) byte(u8[k]) }
  const str = s => { for (let k = 0; k < s.length; k++) { const c = s.charCodeAt(k); byte(c & 255); byte(c >> 8) } }
  const arr = a => { if (!a) { num(-1); return } num(a.length); if (a.BYTES_PER_ELEMENT) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let k = 0; k < b.length; k++) byte(b[k]) } else for (let k = 0; k < a.length; k++) num(a[k] == null ? -7 : +a[k]) }
  const done = () => { const s = (h[0] >>> 0).toString(16).padStart(8, '0') + (h[1] >>> 0).toString(16).padStart(8, '0'); h[0] = 0x811c9dc5; h[1] = 0x01000193 ^ 0x5bd1e995; return s }
  const rep = (k, v) => k[0] === '_' ? undefined : v, G = __mc.G, d = __mc.dbg, gr = d.gr(), sim = d.sim, o = {}
  const ids = s => s.replace(/\bL(\d+)_[0-9a-z]+/g, 'L$1')      // a line's id ends in a random tag (L3_x9k): the number is its identity
  str(ids(JSON.stringify({ st: d.stations, ln: d.lines, pk: d.parked }, rep))); o.net = done()
  for (const a of G.agents) { num(a.hx); num(a.hy); num(a.wx); num(a.wy); num(a.t == null ? -1 : a.t); num(a.t0 == null ? -1 : a.t0); num(a.tm === Infinity ? -2 : a.tm == null ? -1 : a.tm); num(a.bo == null ? -1 : a.bo); num(a.bd == null ? -1 : a.bd); str(a.kind || ''); num(a.fun ? 1 : 0) } o.people = done()
  arr(G.D); num(G.popTotal); o.homes = done()
  arr(G.J); arr(gr.J0); o.jobs = done()
  for (const p of [...G.centers, ...G.villages]) { num(p.x); num(p.y); str(p.name.k); num(p.name.s || 0); num(p.gone ? 1 : 0) } o.places = done()
  str(JSON.stringify([G.projects || [], G.fac2 || [], G.lastProj || 0, G.lastRural || 0])); o.projects = done()
  const R = G.rn; if (R) { arr(R.x); arr(R.y); arr(R.ea); arr(R.eb); arr(R.ec) } arr(G.roadUse); o.roads = done()
  if (sim) { num(sim.avg); num(sim.share); num(sim.cover); num(sim.riders); str(ids(JSON.stringify([sim.lineRide, sim.stBoard, sim.expRide || null]))) } o.sim = done()
  num(d.months); num(G.stage || 0); arr(G.bounds); num(gr.pop0); str(JSON.stringify([...__mc.unlocked].sort())); o.meta = done()
  return o
}

/* ---- what the tests can do: the same things a player can ---- */
function api(S) {
  const { page, tick } = S, ev = f => page.evaluate(f), out = []
  const T = {
    out,
    settle: () => tick(400),
    months: async n => { const to = (await ev(() => __mc.dbg.months)) + n; for (let k = 0; k < 4000 && (await ev(() => __mc.dbg.months)) < to; k++) await tick(250); await tick(400) },
    check: async label => { out.push({ at: label, month: await ev(() => __mc.dbg.months), ...(await page.evaluate(hashState)) }) },
    speed: async n => { for (let k = 0; k < 3 && +(await page.textContent('#speedBtn')).replace('×', '') !== n; k++) await page.click('#speedBtn') },
    // a line through points given as offsets from the city centre; points in water are left out
    line: async (pts, loop) => { await page.evaluate(([pts]) => { const c = __mc.G.centers[0], q = pts.map(p => [c.x + p[0], c.y + p[1]]).filter(p => __mc.isLand(p[0], p[1])); if (q.length >= 2) __mc.dbg.lineVia(q) }, [pts]); await T.settle() },
    // the same by clicking, stop by stop, as a player does with the pen; closing on the first stop makes a loop
    clicks: async (pts, close) => { await page.evaluate(([pts, close]) => { const c = __mc.G.centers[0], o = __mc.dbg.op; o.tool('build'); o.finish(); let first = null; for (const p of pts) { const x = c.x + p[0], y = c.y + p[1]; if (!__mc.isLand(x, y)) continue; o.build(x, y); if (!first) first = [x, y] } if (close && first) o.build(first[0], first[1]); o.finish(); o.tool('pan') }, [pts, close]); await T.settle() },
    // a branch, clicked out of stop k of line i (by number), through points given as offsets from that station
    branch: async (i, k, pts) => { await page.evaluate(([i, k, pts]) => { const d = __mc.dbg, o = d.op, L = d.lines.slice().sort((a, b) => a.num - b.num || (a.br ? 1 : 0) - (b.br ? 1 : 0))[i], s = L && d.stations.find(q => q.id === L.stops[k]); if (!s) return; o.tool('build'); o.finish(); o.build(s.x, s.y); for (const p of pts) if (__mc.isLand(s.x + p[0], s.y + p[1])) o.build(s.x + p[0], s.y + p[1]); o.finish(); o.tool('pan') }, [i, k, pts]); await T.settle() },
    adopt: async () => { await ev(() => __mc.adoptTop()); await T.settle() },
    kind: async (i, k) => { await page.evaluate(([i, k]) => { const L = [...__mc.dbg.lines, ...__mc.dbg.parked].sort((a, b) => a.num - b.num)[i]; if (L) __mc.dbg.op.kind(L.id, k) }, [i, k]); await T.settle() },
    color: async (i, c) => { await page.evaluate(([i, c]) => { const L = __mc.dbg.lines[i]; if (L) __mc.dbg.op.color(L.id, c) }, [i, c]); await T.settle() },
    svc: async i => { await page.evaluate(i => { const L = __mc.dbg.lines[i]; if (L) __mc.cycleSvc(L) }, i); await T.settle() },
    del: async i => { await page.evaluate(i => { const b = document.querySelectorAll('#lineList .line-item [data-act="del"]')[i]; if (b) b.click() }, i); await T.settle() },
    erase: async k => { await page.evaluate(k => { const s = __mc.dbg.stations[k]; if (s) __mc.dbg.op.erase(s.x, s.y) }, k); await T.settle() },
    eraseStop: async (i, k) => { await page.evaluate(([i, k]) => { const d = __mc.dbg, L = d.lines.slice().sort((a, b) => a.num - b.num || (a.br ? 1 : 0) - (b.br ? 1 : 0))[i], s = L && d.stations.find(q => q.id === L.stops[k]); if (s) d.op.erase(s.x, s.y) }, [i, k]); await T.settle() },
    eraseBusiest: async () => { await ev(() => { const cnt = new Map(); for (const L of __mc.dbg.lines) for (const id of L.stops) cnt.set(id, (cnt.get(id) || 0) + 1); let b = null; for (const s of __mc.dbg.stations) if (!b || (cnt.get(s.id) || 0) > (cnt.get(b.id) || 0)) b = s; if (b) __mc.dbg.op.erase(b.x, b.y) }); await T.settle() },
    undo: async () => { await page.click('#undoBtn'); await T.settle() }, redo: async () => { await page.click('#redoBtn'); await T.settle() },
    expand: async () => { await ev(() => __mc.dbg.expand()); await tick(600) },
    pause: async v => { await page.evaluate(v => __mc.dbg.op.pause(v), v); await tick(100) },
    // a freehand stroke with the mouse, as on a desktop: press, drag, release
    stroke: async pts => { const sp = await page.evaluate(([pts]) => { const c = __mc.G.centers[0], cam = __mc.cam, r = document.querySelector('#map').getBoundingClientRect(); __mc.dbg.op.tool('build'); __mc.dbg.op.finish(); return pts.map(p => [r.left + r.width / 2 + (c.x + p[0] - cam.x) * cam.s, r.top + r.height / 2 + (c.y + p[1] - cam.y) * cam.s]) }, [pts])
      await page.mouse.move(sp[0][0], sp[0][1]); await tick(50); await page.mouse.down(); await tick(50)
      for (let k = 1; k < sp.length; k++) for (let f = 1; f <= 8; f++) { await page.mouse.move(sp[k - 1][0] + (sp[k][0] - sp[k - 1][0]) * f / 8, sp[k - 1][1] + (sp[k][1] - sp[k - 1][1]) * f / 8); await tick(40) }
      await tick(900); await page.mouse.up(); await tick(200); await ev(() => { __mc.dbg.op.finish(); __mc.dbg.op.tool('pan') }); await T.settle() },
    save: async () => { await ev(() => __mc.dbg.save()); await page.waitForTimeout(700) },
    reload: async () => { const was = await ev(() => __mc.dbg.months); await page.reload(); await S.ready(); if (await ev(() => __mc.dbg.months) !== was) throw new Error('the saved game was not read back'); await S.zero(); await tick(400) },
    view: async s => { await page.evaluate(s => { const c = __mc.G.centers[0]; __mc.cam.x = c.x; __mc.cam.y = c.y; __mc.cam.s = s }, s); await tick(200) },
  }
  return T
}
const ray = (a, n, step, bend) => Array.from({ length: n }, (_, k) => { const r = (k - (n - 1) / 2) * step, b = Math.sin(k * 0.6 + a * 3) * (bend || 0); return [Math.cos(a) * r - Math.sin(a) * b, Math.sin(a) * r + Math.cos(a) * b] })

const REPLAYS = {
  // a new player: a few lines by hand, an interchange, a loop, the first years
  early: { seed: 35263, geo: 'coast', run: async T => {
    await T.check('start'); await T.view(5)
    await T.clicks(ray(0.3, 7, 5, 2)); await T.months(6); await T.check('line1')
    await T.clicks(ray(1.9, 6, 5, 1)); await T.stroke([[-14, 9], [-6, 3], [4, 8], [13, 4]]); await T.months(6); await T.check('line3')
    await T.clicks([[-8, -8], [0, -11], [8, -8], [9, 0], [3, 7], [-6, 6]], true); await T.months(12); await T.check('loop')
    await T.color(0, '#12ab34'); await T.svc(0); await T.months(12); await T.check('y3')
  } },
  // the middle game: the assistant's lines, a rapid line, faster trains, the map opened twice
  mid: { seed: 2024, geo: 'inland', run: async T => {
    for (let y = 0; y < 6; y++) { await T.adopt(); await T.months(6); await T.adopt(); if (y === 1) await T.kind(1, 'rapid'); if (y === 2) { await T.svc(0); await T.expand() } if (y === 4) await T.expand(); await T.months(6); await T.check('y' + (y + 1)) }
  } },
  // a very large city: the whole map open, twenty-four lines across it
  stress: { seed: 7, geo: 'island', run: async T => {
    await T.expand(); await T.expand(); await T.expand(); await T.check('open')
    for (let i = 0; i < 24; i++) await T.line(ray(i * Math.PI / 12 + 0.13, 11, 6.5, 4).map(p => [p[0] + (i % 5) * 3 - 6, p[1] + (i % 3) * 4 - 4]))
    await T.check('built'); for (let y = 1; y <= 3; y++) { await T.months(12); await T.check('y' + y) }
  } },
  // the awkward things: deleting a line in service, removing the busiest station, suspending and reopening, undo and redo
  edge: { seed: 11, geo: 'coast', own: true, run: async T => {
    for (let i = 0; i < 5; i++) await T.line(ray(i * 0.63 + 0.2, 8, 5, 3)); await T.months(8); await T.check('five')
    await T.del(1); await T.months(2); await T.check('deleted')
    await T.eraseBusiest(); await T.erase(3); await T.months(2); await T.check('erased')
    await T.kind(0, 'off'); await T.months(3); await T.check('suspended'); await T.kind(0, 'rapid'); await T.months(3); await T.check('reopened')
    await T.undo(); await T.undo(); await T.check('undo2'); await T.redo(); await T.check('redo1'); await T.pause(true); await T.clicks(ray(2.6, 5, 6, 0)); await T.pause(false); await T.months(6); await T.check('end')
  } },
  // branches: drawn out of stations on the way, one from another branch, one from a ring; their line suspended and reopened, a junction taken away, saved and read back
  branch: { seed: 35263, geo: 'coast', run: async T => {
    for (let i = 0; i < 3; i++) await T.line(ray(i * 1.05 + 0.2, 8, 6, 2)); await T.branch(0, 3, [[-3, 9], [2, 18]]); await T.branch(0, 5, [[4, -8], [9, -16], [16, -22]]); await T.months(12); await T.check('two')
    await T.branch(2, 2, [[8, 4], [16, 6]]); await T.line(ray(0, 9, 14, 1).map((p, i) => [13 * Math.cos(i * 0.7), 10 * Math.sin(i * 0.7)]), true); await T.months(8); await T.check('sub')
    await T.kind(0, 'off'); await T.months(3); await T.check('suspended'); await T.undo(); await T.redo(); await T.kind(0, 'metro'); await T.color(0, '#aa3377'); await T.months(3); await T.check('reopened')
    await T.eraseStop(0, 3); await T.months(3); await T.check('junction'); for (let i = 0; i < 3; i++) { await T.adopt(); await T.months(2) } await T.check('adopted')
    await T.save(); await T.reload(); await T.speed(4); await T.months(6); await T.check('after')
  } },
  // a saved game read back and carried on
  load: { seed: 35263, geo: 'coast', run: async T => {
    for (let i = 0; i < 4; i++) await T.line(ray(i * 0.8 + 0.4, 8, 5, 3)); await T.kind(2, 'off'); await T.color(1, '#aa3377'); await T.expand(); await T.months(18); await T.check('before')
    await T.save(); await T.reload(); await T.check('loaded'); await T.speed(4); await T.months(18); await T.check('after')
  } },
}

mkdirSync(GOLD, { recursive: true })
let bad = 0
const one = async name => { const rp = REPLAYS[name], t0 = Date.now(), S = await open({ dist: distOf() })
  try { if (rp.own) await S.ctx.addInitScript(() => { try { localStorage.setItem('mc-branch', 'line') } catch (e) {} })      // what is drawn from a station becomes a line of its own, as it always did before there were branches
    await S.load(); await S.city(rp.seed, rp.geo); const T = api(S); await T.speed(4); await rp.run(T)
    const res = { replay: name, seed: rp.seed, geo: rp.geo, checkpoints: T.out }, f = GOLD + name + '.json', secs = ((Date.now() - t0) / 1000).toFixed(0)
    if (S.errs.length) { bad++; console.log(`✗ ${name}: page errors`, S.errs.slice(0, 3)) }
    if (UPDATE || !existsSync(f)) { writeFileSync(f, JSON.stringify(res, null, 1) + '\n'); console.log(`• ${name}: golden written (${T.out.length} checkpoints, month ${T.out[T.out.length - 1].month}, ${secs} s)`); return }
    const gold = JSON.parse(readFileSync(f, 'utf8')), diff = []
    gold.checkpoints.forEach((g, i) => { const c = T.out[i]; if (!c) { diff.push(g.at + ': missing'); return } for (const k of Object.keys(g)) if (g[k] !== c[k]) diff.push(`${g.at}: ${k}`) })
    if (diff.length) { bad++; console.log(`✗ ${name}: ${diff.length} differences, first: ${diff.slice(0, 6).join(', ')}`) } else console.log(`✓ ${name}: ${T.out.length} checkpoints identical (month ${T.out[T.out.length - 1].month}, ${secs} s)`)
  } catch (e) { bad++; console.log(`✗ ${name}: ${e.message.split('\n')[0]}`) } finally { await S.browser.close() } }
await Promise.all(Object.keys(REPLAYS).filter(n => !ONLY || n === ONLY).map(one))
process.exit(bad ? 1 : 0)
