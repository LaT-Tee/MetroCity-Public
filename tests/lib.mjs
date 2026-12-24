// Shared by the replay, visual and benchmark scripts: open the built game in headless Chromium.
// Playwright is not a dependency of the game: it is taken from the project if installed there, else from PLAYWRIGHT_PATH
// or the global install.
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'

export const ROOT = fileURLToPath(new URL('..', import.meta.url))
export async function playwright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_PATH, '/opt/node22/lib/node_modules/playwright/index.mjs'].filter(Boolean)) {
    try { return await import(p) } catch (e) {}
  }
  throw new Error('Playwright not found: npm i -D playwright, or set PLAYWRIGHT_PATH')
}
export function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def }
export function distOf() { const d = resolve(arg('dist', ROOT + 'dist')); if (!existsSync(d + '/index.html')) throw new Error('no build at ' + d + ' (run npm run build)'); return d }

/* A page on a clock the test owns. Time stands still unless the test moves it (tick), so every frame, timer and
   month of the game happens at the same instant on every run: the frame loop, its job queue and the drawing all run
   for real, and the result is the same every time. */
export async function open({ dist, viewport = { width: 480, height: 320 }, dsf = 1, locale = 'zh-CN', scheme = 'light', clock = true, args = [], tz = 'Asia/Shanghai' } = {}) {
  const { chromium } = await playwright()
  // the build is served from this machine, not opened as a file: a page opened as a file does not reliably find its own saved game again after a reload
  const root = dist || distOf(), TYPES = { html: 'text/html; charset=utf-8', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', svg: 'image/svg+xml' }
  const server = createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html', f = resolve(root, p)
    if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(readFileSync(f)) })      /* the page and what it loads beside it (its fonts) */
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${server.address().port}/index.html`
  // on a test clock the 2D canvas is drawn in software only: the same pixels every run (the accelerated path is not, quite)
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', ...(clock ? ['--disable-accelerated-2d-canvas', '--disable-gpu-rasterization'] : []), ...args] })
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, locale, timezoneId: tz, colorScheme: scheme })
  const page = await ctx.newPage(), errs = []
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()) })
  // in the tests only: chance is the same every time (confetti, the tag on a line's id), so two runs can be compared
  // … and no music: its notes are chosen by chance on the sound card's real clock, which would use up that chance differently each run
  await page.addInitScript(() => { try { localStorage.setItem('mc-music', '0') } catch (e) {} let a = 0x2545f491; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } })
  if (clock) { await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') }); await page.clock.pauseAt(new Date('2026-01-01T00:00:10Z'))
    // the page's own stopwatch is read off the same clock (left alone it starts a real millisecond or so early or late)
    // and each frame is told that same time (a game mixes the two: an animation started on one and stepped on the other)
    await page.addInitScript(() => { window.__t0 = Date.now(); const raf = window.requestAnimationFrame.bind(window); performance.now = () => Date.now() - window.__t0; window.requestAnimationFrame = f => raf(() => f(performance.now())) }) }
  // time moves a whole number of frames at a time, and (see load) every such step ends half way between two frames:
  // whether the frame on the boundary has run yet never depends on a real millisecond here or there
  const tick = async ms => { if (clock) await page.clock.runFor(Math.ceil(ms / 16) * 16); else await page.waitForTimeout(ms) }
  const ready = async () => { for (let k = 0; k < 4000; k++) { if (await page.evaluate(() => !!(window.__mc && __mc.ready))) return; await tick(160) }      /* ten frames at a time: however long the real world takes to load, the game's frames stay on the same beat */ throw new Error('game did not start') }
  const load = async () => { await page.goto(url); await ready(); await page.evaluate(() => { const h = document.querySelector('#help'); if (h) h.hidden = true }) }
  // the month clock and the trains start from nought: what went before (loading, which waits on the real world) leaves no trace
  // … and the test's steps are set half way between two of the game's frames (the game's first frame comes whenever loading
  // finished, so where its frames fall is found out here, not assumed)
  const zero = async () => { await page.evaluate(() => { const h = document.querySelector('#help'); if (h) h.hidden = true })
    // the stopwatch reads the same at this point on every run (loading took however many steps it took): what pulses or fades by the clock is then at the same point of its cycle in every picture
    if (clock) { await page.clock.runFor(32); const ph = await page.evaluate(() => (((performance.now() - __mc.dbg.clock.lastTs) % 16) + 16) % 16); await page.clock.runFor(Math.round((8 - ph + 32) % 16) || 16) }
    await page.evaluate(() => { if (window.__t0 != null) window.__t0 = Date.now() - 600000; __mc.dbg.op.clock0() }) }
  const city = async (seed, geo) => { await page.evaluate(([s, g]) => __mc.newCity(s, null, g), [seed, geo]); await ready(); await zero(); await tick(400) }
  const close = async () => { await browser.close(); server.close() }
  return { url, browser: { close }, ctx, page, errs, tick, ready, load, city, zero }
}
