// Visual regression: the same city, the same things done to it, the same instants on a clock the test owns, pictured
// scene by scene. Two builds are compared pixel by pixel.
//   node tests/visual.mjs --dist <build dir> --out <shots dir> [--dsf 2]     take the pictures
//   node tests/visual.mjs --compare <A1,A2,…> <B1,B2,…>                      compare the runs of two builds
// The pictures depend on the machine's fonts and rasteriser, so the baseline is made on the same machine from the build
// being compared against (see docs/perf-baseline.md), not kept in the repository.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { open, arg, playwright } from './lib.mjs'

const ci = process.argv.indexOf('--compare')
if (ci > 0) { process.exit(await compare(process.argv[ci + 1], process.argv[ci + 2])) }

const OUT = resolve(arg('out', 'shots')), DSF = +arg('dsf', 1), VP = DSF === 1 ? { width: 1000, height: 640 } : { width: 720, height: 460 }
mkdirSync(OUT, { recursive: true })
const ray = (a, n, step, bend) => Array.from({ length: n }, (_, k) => { const r = (k - (n - 1) / 2) * step, b = Math.sin(k * 0.6 + a * 3) * (bend || 0); return [Math.cos(a) * r - Math.sin(a) * b, Math.sin(a) * r + Math.cos(a) * b] })

const S = await open({ dist: resolve(arg('dist', 'dist')), viewport: VP, dsf: DSF }), { page, tick } = S, ev = f => page.evaluate(f)
let n = 0
// The map canvas itself is what is kept (the panels are HTML, which the drawing code does not touch, and their CSS
// transitions run on the real clock). The lines' side-by-side offsets are worked out afresh first: the game keeps them
// from the last time the line width changed by a step, so they would otherwise depend on how the camera got here.
const shot = async name => { await ev(() => __mc.dbg.op.regeom()); await tick(1200); await tick(1200); writeFileSync(`${OUT}/${String(++n).padStart(2, '0')}-${name}.png`, Buffer.from((await ev(() => document.querySelector('#map').toDataURL('image/png'))).split(',')[1], 'base64')) }
const view = async (s, dx = 0, dy = 0) => { await page.evaluate(([s, dx, dy]) => { const c = __mc.G.centers[0]; __mc.cam.x = c.x + dx; __mc.cam.y = c.y + dy; __mc.cam.s = s }, [s, dx, dy]); await tick(300) }
const line = async pts => { await page.evaluate(([pts]) => { const c = __mc.G.centers[0], q = pts.map(p => [c.x + p[0], c.y + p[1]]).filter(p => __mc.isLand(p[0], p[1])); if (q.length >= 2) __mc.dbg.lineVia(q) }, [pts]); await tick(400) }
const months = async k => { const to = (await ev(() => __mc.dbg.months)) + k; for (let q = 0; q < 2000 && (await ev(() => __mc.dbg.months)) < to; q++) await tick(250); await tick(500) }

await S.load(); await S.city(35263, 'coast')
await shot('empty-city')                                              // nothing built, nothing moving
for (let i = 0; i < 6; i++) await line(ray(i * 0.55 + 0.2, 9, 5, 3))
await ev(() => __mc.dbg.op.kind(__mc.dbg.lines[1].id, 'rapid')); await ev(() => __mc.dbg.op.kind(__mc.dbg.lines[4].id, 'off')); await ev(() => __mc.dbg.op.color(__mc.dbg.lines[2].id, '#12ab34')); await tick(600)
await ev(() => __mc.fit && __mc.fit()); await shot('fit')              // the whole open area, trains running
await shot('fit-later')                                                // the same view a little later: only the trains have moved
await view(7); await shot('district')
await view(16); await shot('street')
await view(16, 9, 5); await shot('street-moved')                       // the camera moved, then at rest again
await view(40); await shot('closest')
await view(7); await ev(() => __mc.dbg.op.heat('commute')); await shot('heat-commute')
await ev(() => __mc.dbg.op.heat('demand')); await shot('heat-demand')
await ev(() => __mc.dbg.op.heat('off')); await shot('heat-off')
await ev(() => __mc.dbg.op.heat('pop'))
await ev(() => __mc.dbg.op.select(__mc.dbg.lines[0].id)); await shot('line-selected')        // its ends pulse: an animation frozen at a known instant
await ev(() => { __mc.dbg.op.tool('build') }); await page.mouse.move(VP.width * 0.45, VP.height * 0.5); await shot('build-tool-hover')
await ev(() => { __mc.dbg.op.finish(); __mc.dbg.op.tool('pan') }); await page.mouse.move(5, 5)
await ev(() => __mc.dbg.op.pause(true)); await shot('paused'); await shot('paused-later'); await ev(() => __mc.dbg.op.pause(false))
await page.click('#speedBtn'); await page.click('#speedBtn'); await months(14); await page.click('#speedBtn'); await view(7); await shot('after-a-year')       // streets, homes and the heat map have changed under the same view
await line(ray(2.9, 7, 6, 2)); await shot('new-line')                  // the network changed with the camera at rest
await ev(() => __mc.dbg.op.erase(__mc.dbg.stations[5].x, __mc.dbg.stations[5].y)); await shot('station-removed')
await ev(() => __mc.dbg.expand()); await tick(800); await ev(() => __mc.fit && __mc.fit()); await shot('expanded')
await page.click('[data-lang="en"]'); await view(9); await shot('english')
await page.click('[data-lang="ja"]'); await shot('japanese')
await page.click('[data-lang="zh"]'); await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await shot('dark'); await view(16); await shot('dark-street')
await ev(() => document.documentElement.setAttribute('data-theme', 'light')); await shot('light-again')
await page.setViewportSize({ width: VP.width - 180, height: VP.height - 90 }); await shot('resized'); await page.setViewportSize(VP)
await page.mouse.move(VP.width / 2, VP.height / 2); await page.mouse.down(); for (let k = 1; k <= 10; k++) { await page.mouse.move(VP.width / 2 + k * 14, VP.height / 2 + k * 6); await tick(32) } await page.mouse.up(); await page.mouse.move(5, 5); await shot('after-drag')
await page.mouse.move(VP.width * 0.6, VP.height * 0.5); await page.mouse.wheel(0, -400); await tick(200); await page.mouse.wheel(0, -400); await tick(200); await page.mouse.move(5, 5); await shot('after-wheel-zoom')
console.log(`${n} scenes → ${OUT}${S.errs.length ? '  page errors: ' + S.errs.slice(0, 3).join(' | ') : ''}`)
await S.browser.close(); process.exit(S.errs.length ? 1 : 0)

/* Two runs of one build give the same pictures to the pixel (the test owns the clock, the chance and the canvas is
   drawn in software), so any pixel that differs between two builds is the code's doing. Several runs of each build
   may still be given, comma-separated: a pixel then counts as changed only if no run of the one agrees with any run
   of the other there. */
async function compare(A, B) {
  const { chromium } = await playwright(), b = await chromium.launch(), p = await b.newPage(); let bad = 0
  const As = A.split(',').map(d => resolve(d)), Bs = B.split(',').map(d => resolve(d)), names = readdirSync(As[0]).filter(f => f.endsWith('.png')).sort(), LIMIT = +arg('limit', 0)
  for (const f of names) {
    let r; try { r = await p.evaluate(async ([as, bs]) => { const img = async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height) }
      const X = [], Y = []; for (const s of as) X.push(await img(s)); for (const s of bs) Y.push(await img(s)); const w = X[0].width, h = X[0].height; if ([...X, ...Y].some(q => q.width !== w || q.height !== h)) return { size: 1 }
      let diff = 0, max = 0, noisy = 0, box = [1e9, 1e9, -1, -1]
      for (let i = 0; i < w * h * 4; i += 4) { let d = 1e9, any = 0; for (const x of X) for (const y of Y) { const e = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2])); if (e < d) d = e; if (e) any = 1 }
        if (any && !d) noisy++; if (d) { diff++; if (d > max) max = d; const px = (i / 4) % w, py = Math.floor(i / 4 / w); box = [Math.min(box[0], px), Math.min(box[1], py), Math.max(box[2], px), Math.max(box[3], py)] } }
      return { diff, max, noisy, n: w * h, box } }, [As.map(d => readFileSync(`${d}/${f}`).toString('base64')), Bs.map(d => readFileSync(`${d}/${f}`).toString('base64'))]) } catch (e) { r = { err: e.message.split('\n')[0] } }
    const ok = r && !r.err && !r.size && r.diff <= LIMIT
    if (!ok) bad++
    console.log(`${ok ? '✓' : '✗'} ${f.padEnd(26)} ${r.err ? r.err : r.size ? 'different size' : r.diff ? `${r.diff} px changed (${(r.diff / r.n * 100).toFixed(4)}%), largest step ${r.max}/255, within [${r.box}]` : 'no pixel changed'}${r.noisy ? `   (${r.noisy} px vary run to run)` : ''}`)
  }
  console.log(bad ? `${bad} of ${names.length} scenes differ` : `all ${names.length} scenes the same (${As.length}×${Bs.length} runs compared; up to ${LIMIT} stray pixels a scene allowed)`)
  await b.close(); return bad ? 1 : 0
}
