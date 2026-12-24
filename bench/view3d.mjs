// What one frame of the 3D view hands to the graphics card: draw calls and vertices, in the picture and in the shadow
// map. Counted on the test clock with the drawing itself switched off, so the numbers are the same on any machine.
//   node bench/view3d.mjs [--dist dir] [--city small | big]
import { resolve } from 'node:path'
import { open, arg } from '../tests/lib.mjs'

const S = await open({ dist: resolve(arg('dist', 'dist')), viewport: { width: 1280, height: 800 } }), { page, tick } = S, big = arg('city', 'small') === 'big'
await page.addInitScript(() => { const P = WebGL2RenderingContext.prototype, N = window.__n = { draws: 0, vertices: 0, shadowDraws: 0, shadowVertices: 0 }; 
  // (the shadow map is the one framebuffer whose viewport is square)
  const vp = P.viewport; let square = false; P.viewport = function (x, y, w, h) { square = w === h && w >= 1024; return vp.call(this, x, y, w, h) }
  const add = (n, k) => { N[square ? 'shadowDraws' : 'draws']++; N[square ? 'shadowVertices' : 'vertices'] += n * k }
  P.drawElements = function (m, n) { add(n, 1) }; P.drawArrays = function (m, f, n) { add(n, 1) }; P.drawElementsInstanced = function (m, n, t, o, k) { add(n, k) }; P.drawArraysInstanced = function (m, f, n, k) { add(n, k) } })
const ray = (a, n, step, bend) => Array.from({ length: n }, (_, k) => { const r = (k - (n - 1) / 2) * step, b = Math.sin(k * 0.6 + a * 3) * bend; return [Math.cos(a) * r - Math.sin(a) * b, Math.sin(a) * r + Math.cos(a) * b] })
await S.load(); await S.city(35263, 'coast')
if (big) { for (let k = 0; k < 3; k++) { await page.evaluate(() => __mc.dbg.expand()); await tick(600) }
  for (let i = 0; i < 24; i++) { await page.evaluate(pts => { const c = __mc.G.centers[0], q = pts.map(p => [c.x + p[0], c.y + p[1]]).filter(p => __mc.isLand(p[0], p[1])); if (q.length >= 2) __mc.dbg.lineVia(q) }, ray(i * Math.PI / 12 + 0.13, 11, 6.5, 4).map(p => [p[0] + (i % 5) * 3 - 6, p[1] + (i % 3) * 4 - 4])); await tick(96) }
} else for (let i = 0; i < 5; i++) { await page.evaluate(() => __mc.adoptTop()); await tick(720) }
await tick(3000); await page.keyboard.press('v')
const settled = async () => { for (let k = 0; k < 900; k++) { if (await page.evaluate(() => { const s = __mc.dbg.w3dState(); return s.view === '3d' && s.active && !s.veil && !s.lj && !s.gj && !s.reveal && !!s.local })) return; await tick(208) } throw new Error('the 3D view did not settle') }
const rows = []; for (let k = 0; k < 4; k++) { await settled(); await page.evaluate(() => { for (const k in __n) __n[k] = 0; window.__f0 = __mc.dbg.clock.frameN }); await tick(960); rows.push(await page.evaluate(() => { const f = __mc.dbg.clock.frameN - __f0; return Object.fromEntries(Object.entries(__n).map(([k, v]) => [k, Math.round(v / f)])) })); await tick(4000) }
const cols = Object.keys(rows[0]); console.log(`${big ? 'big' : 'small'} city, per frame, riding (mean of 1 s at four places)\n| ${cols.join(' | ')} |\n|${cols.map(() => '---:').join('|')}|`); for (const r of rows) console.log(`| ${cols.map(c => r[c].toLocaleString('en')).join(' | ')} |`)
if (S.errs.length) console.error('page errors:', S.errs.slice(0, 3)); await S.browser.close(); process.exit(S.errs.length ? 1 : 0)
