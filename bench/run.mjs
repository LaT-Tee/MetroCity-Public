// Performance benchmark on a large city: what each frame draws (counted on a test clock, the same on any machine) and
// how long frames take in real time (this machine's numbers: with no graphics card they say little about a phone).
//   node bench/run.mjs [--dist dir] [--out file.json] [--secs 6] [--only <scene>] [--counted-only | --timed-only]
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { open, arg } from '../tests/lib.mjs'

const DIST = resolve(arg('dist', 'dist')), SECS = +arg('secs', 6), VP = { width: 1280, height: 800 }
const ray = (a, n, step, bend) => Array.from({ length: n }, (_, k) => { const r = (k - (n - 1) / 2) * step, b = Math.sin(k * 0.6 + a * 3) * (bend || 0); return [Math.cos(a) * r - Math.sin(a) * b, Math.sin(a) * r + Math.cos(a) * b] })
// the same big city every time: the whole map open, 24 lines across it, a year gone by
const build = async S => { const { page, tick } = S; await S.load(); await S.city(35263, 'coast')
  for (let k = 0; k < 3; k++) { await page.evaluate(() => __mc.dbg.expand()); await tick(600) }
  for (let i = 0; i < 24; i++) { await page.evaluate(([pts]) => { const c = __mc.G.centers[0], q = pts.map(p => [c.x + p[0], c.y + p[1]]).filter(p => __mc.isLand(p[0], p[1])); if (q.length >= 2) __mc.dbg.lineVia(q) }, [ray(i * Math.PI / 12 + 0.13, 11, 6.5, 4).map(p => [p[0] + (i % 5) * 3 - 6, p[1] + (i % 3) * 4 - 4])]); await tick(400) }
  await page.evaluate(() => { for (let k = 0; k < 12; k++) __mc.doGrowth() }); await tick(3000)
  return page.evaluate(() => ({ lines: __mc.dbg.lines.length, stations: __mc.dbg.stations.length, people: __mc.G.agents.length, roadNodes: __mc.G.rn.x.length, months: __mc.dbg.months })) }
const view = (page, s, dx = 0) => page.evaluate(([s, dx]) => { const c = __mc.G.centers[0]; __mc.cam.x = c.x + dx; __mc.cam.y = c.y; __mc.cam.s = s }, [s, dx])
const SCENES = [
  ['at rest, whole city', async S => { await S.page.evaluate(() => __mc.fit()) }],
  ['at rest, district', async S => { await view(S.page, 7) }],
  ['at rest, street level', async S => { await view(S.page, 16) }],
  ['at rest, closest zoom', async S => { await view(S.page, 40, 6) }],
  ['paused, street level', async S => { await view(S.page, 16); await S.page.evaluate(() => __mc.dbg.op.pause(true)) }, async S => { await S.page.evaluate(() => __mc.dbg.op.pause(false)) }],
  ['paused, a line selected', async S => { await view(S.page, 16, 26); await S.page.evaluate(() => { __mc.dbg.op.pause(true); __mc.dbg.op.select(__mc.dbg.lines[0].id) }) }, async S => { await S.page.evaluate(() => { __mc.dbg.op.finish(); __mc.dbg.op.pause(false) }) }],      // its ends pulse: every frame is painted, over a city that stands still
  ['paused, nothing animating', async S => { await view(S.page, 16, 26); await S.page.evaluate(() => __mc.dbg.op.pause(true)) }, async S => { await S.page.evaluate(() => __mc.dbg.op.pause(false)) }],      // away from the commission's pulsing ring
  ['panning, district', async S => { await view(S.page, 7) }, null, (S, k) => view(S.page, 7, Math.sin(k / 20) * 14)],
  ['panning, street level', async S => { await view(S.page, 16) }, null, (S, k) => view(S.page, 16, Math.sin(k / 20) * 8)],
  ['zooming', async S => { await view(S.page, 7) }, null, (S, k) => view(S.page, 4 + 9 * (0.5 + 0.5 * Math.sin(k / 15)))],
  ['4× speed, district', async S => { await view(S.page, 7); await S.page.click('#speedBtn'); await S.page.click('#speedBtn') }, async S => { await S.page.click('#speedBtn') }],
]
{ const only = arg('only'); if (only) for (let k = SCENES.length - 1; k >= 0; k--) if (!SCENES[k][0].includes(only)) SCENES.splice(k, 1) }      // --only <part of a scene's name>
const out = { build: DIST, viewport: VP, city: null, counted: {}, timed: {}, startup: null }

/* ---- 1. what a frame draws: counted over 120 frames on the test clock ---- */
if (!process.argv.includes('--timed-only')) { const S = await open({ dist: DIST, viewport: VP, dsf: 1 }), { page, tick } = S
  await page.addInitScript(() => { const P = CanvasRenderingContext2D.prototype, N = window.__n = {}, add = (k, v) => { N[k] = (N[k] || 0) + (v == null ? 1 : v) }; window.__cnt = false
    const area = (c, a) => { const m = c.getTransform(), w = a.length >= 9 ? a[7] : a.length >= 5 ? a[3] : a[0].width, h = a.length >= 9 ? a[8] : a.length >= 5 ? a[4] : a[0].height, x = a.length >= 9 ? a[5] : a[1], y = a.length >= 9 ? a[6] : a[2], x0 = m.a * x + m.e, y0 = m.d * y + m.f, x1 = x0 + m.a * w, y1 = y0 + m.d * h, W = c.canvas.width, H = c.canvas.height; return Math.max(0, Math.min(W, Math.max(x0, x1)) - Math.max(0, Math.min(x0, x1))) * Math.max(0, Math.min(H, Math.max(y0, y1)) - Math.max(0, Math.min(y0, y1))) }
    for (const k of ['drawImage', 'fill', 'stroke', 'fillText', 'strokeText', 'arc', 'fillRect']) { const o = P[k]; P[k] = function (...a) { if (window.__cnt) { const t = this.canvas.id === 'map' ? 'screen ' : 'offscreen '; add(t + k); if (k === 'drawImage') add(t + 'px blitted', area(this, a)); if (this.canvas.id === 'map') window.__drew = 1 } return o.apply(this, a) } }
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { if (window.__cnt) { add('frames'); window.__drew = 0 } f(t); if (window.__cnt && window.__drew) add('frames drawn') }) })
  out.city = await build(S)
  for (const [name, pre, post, step] of SCENES) { await pre(S); await tick(16000); await page.evaluate(() => { for (const k in __n) delete __n[k]; window.__f0 = __mc.dbg.clock.frameN; window.__cnt = true })
    if (step) for (let k = 0; k < 120; k++) { await step(S, k); await tick(16) } else await tick(120 * 16)
    const n = await page.evaluate(() => { window.__cnt = false; return { ...__n, gf: __mc.dbg.clock.frameN - window.__f0, mp: document.querySelector('#map').width * document.querySelector('#map').height } }); if (post) await post(S); await tick(500)
    const d = n['frames drawn'] || 0, per = (...ks) => d ? +(ks.reduce((t, k) => t + (n[k] || 0), 0) / d).toFixed(1) : 0
    out.counted[name] = { 'draws per second': +(d / ((n.gf || 120) * 0.016)).toFixed(1), 'screens blitted per draw': per('screen px blitted', 'offscreen px blitted') && +(((n['screen px blitted'] || 0) + (n['offscreen px blitted'] || 0)) / n.mp / d).toFixed(2), 'image draws': per('screen drawImage', 'offscreen drawImage'), 'strokes': per('screen stroke', 'offscreen stroke'), 'fills': per('screen fill', 'offscreen fill'), 'arcs': per('screen arc'), 'text draws': per('screen fillText', 'screen strokeText') } }
  if (S.errs.length) console.error('page errors:', S.errs.slice(0, 3)); await S.browser.close() }

/* ---- 2. how long it takes: real time, CPU profile ---- */
if (!process.argv.includes('--counted-only')) { const S = await open({ dist: DIST, viewport: VP, dsf: 1, clock: false }), { page } = S, cdp = await S.ctx.newCDPSession(page)
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
  const t0 = Date.now(); await S.load(); out.startup = { 'ms to first playable city': Date.now() - t0 }
  await build(S)
  await page.evaluate(() => { window.__ft = []; window.__lt = []; let last = 0; const f = t => { if (last) __ft.push(t - last); last = t; requestAnimationFrame(f) }; requestAnimationFrame(f); try { new PerformanceObserver(l => { for (const e of l.getEntries()) __lt.push(e.duration) }).observe({ entryTypes: ['longtask'] }) } catch (e) {} })
  for (const [name, pre, post, step] of SCENES) { await pre(S); await page.waitForTimeout(2500)
    await page.evaluate(() => { __ft.length = 0; __lt.length = 0; window.__h = performance.memory ? performance.memory.usedJSHeapSize : 0; window.__hm = 0; window.__hi = setInterval(() => { if (performance.memory) __hm = Math.max(__hm, performance.memory.usedJSHeapSize) }, 100) })
    await cdp.send('Profiler.start'); const a = Date.now(); let k = 0
    while (Date.now() - a < SECS * 1000) { if (step) { await step(S, k++); await page.waitForTimeout(8) } else await page.waitForTimeout(200) }
    const { profile } = await cdp.send('Profiler.stop'); if (post) await post(S)
    const r = await page.evaluate(() => { clearInterval(__hi); const v = __ft.slice().sort((x, y) => x - y), q = f => v.length ? +v[Math.min(v.length - 1, Math.floor(v.length * f))].toFixed(1) : 0; return { frames: v.length, avg: +(v.reduce((s, x) => s + x, 0) / Math.max(1, v.length)).toFixed(1), p95: q(0.95), p99: q(0.99), long: __lt.length, longMax: Math.round(Math.max(0, ...__lt)), heap: Math.round(__hm / 1e6), draw: +__mc.drawStats().ema } })
    const by = new Map(profile.nodes.map(n => [n.id, n])); let tot = 0, js = 0, gc = 0, idle = 0
    profile.samples.forEach((id, i) => { const n = by.get(id), d = profile.timeDeltas[i] || 0; tot += d; const fn = n.callFrame.functionName; if (fn === '(idle)') idle += d; else if (fn === '(garbage collector)') gc += d; else if (n.callFrame.url && n.callFrame.url.startsWith('http')) js += d })
    out.timed[name] = { 'frame ms avg': r.avg, 'frame ms p95': r.p95, 'frame ms p99': r.p99, 'draw ms (game\'s own average)': r.draw, 'long tasks': r.long, 'longest task ms': r.longMax, 'game script % of time': +(js / tot * 100).toFixed(1), 'GC % of time': +(gc / tot * 100).toFixed(2), 'main thread busy %': +((tot - idle) / tot * 100).toFixed(0), 'heap peak MB': r.heap } }
  if (S.errs.length) console.error('page errors:', S.errs.slice(0, 3)); await S.browser.close() }

const file = arg('out'); if (file) writeFileSync(resolve(file), JSON.stringify(out, null, 1) + '\n')
const table = (title, o) => { const cols = Object.keys(Object.values(o)[0]); console.log(`\n### ${title}\n\n| scene | ${cols.join(' | ')} |\n|---|${cols.map(() => '---:').join('|')}|`); for (const [k, v] of Object.entries(o)) console.log(`| ${k} | ${cols.map(c => v[c]).join(' | ')} |`) }
console.log(`city: ${JSON.stringify(out.city)}   startup: ${JSON.stringify(out.startup)}`); if (Object.keys(out.counted).length) table('What is drawn (2 s of game time on the test clock; counts are per drawn frame)', out.counted); if (Object.keys(out.timed).length) table(`How long it takes (${SECS} s each, real time, this machine)`, out.timed)
