// Run after npm run build. Probe actual fitted obstacles, including moving
// gun transforms and furniture, with the live controller in a disposable page.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { deckY } from '../src/deckLevel.js'
import { piles } from '../src/caskStations.js'

const regions = [
  ['forecastle', 7.25, 17, 26, -6, 6],
  ['beakhead', 6.12, 25.6, 32, -4, 4],
  ['dining', 5.1, -27, -16, -5, 5],
  ['hammocks', 0.62, -5, 5, -3.7, 3.7],
  ['middle hammocks', 2.9, -6, 6, -3.7, 3.7],
  ['hold', -6.15, -4, 9, -3, 3],
  ...piles.map((p) => ['casks ' + p.x, p.level, p.x - 1, p.x + 2, p.z - 1.2, p.z + 1.2]),
]
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const mode of process.argv.length > 2 ? process.argv.slice(2) : ['standard', 'aboard']) {
    assert(['standard', 'aboard'].includes(mode))
    const page = await browser.newPage()
    await page.goto(server.resolvedUrls.local[0] + '?render=' + mode)
    await page.locator('#go').click({ timeout: 300000 })
    await page.waitForFunction(() => !!(window.aboard?.game ?? window.victory)?.walker)
    await page.waitForTimeout(1200)
    const failures = []
    for (const [name, h, x0, x1, z0, z1] of regions) {
      const samples = []
      const stride = name.startsWith('casks') ? 0.3 : 0.58
      for (let x = x0; x < x1; x += stride)
        for (let z = z0; z < z1; z += stride) samples.push([x, h < -5 ? h : deckY(x, h, z), z])
      const result = await page.evaluate(
        ({ samples, name }) => {
          const game = window.aboard?.game ?? window.victory
          const w = game.walker
          const dirs = Array.from({ length: 8 }, (_, i) => [
            Math.cos((i * Math.PI) / 4),
            Math.sin((i * Math.PI) / 4),
          ])
          const report = {
            guns: w.guns.length,
            attempts: 0,
            moved: 0,
            low: 0,
            stuck: 0,
            climbs: 0,
            examples: [],
          }
          for (const [x, ref, z] of samples) {
            const y = w.stable(x, ref, z, 1.34)
            if (y === null) continue
            for (const [dx, dz] of dirs) {
              report.attempts++
              Object.assign(w.p, { x, y, z })
              w.vx = w.vy = w.vz = 0
              w.air = false
              w.eye = 1.57
              w.crouch = name.endsWith('hammocks')
              const speed = w.crouch ? 1 : 2.36
              for (let i = 0; i < (w.crouch ? 65 : 31); i++) w.step(1 / 60, dx * speed, dz * speed, false)
              w.crouch = false
              const end = { ...w.p }
              const travel = Math.hypot(end.x - x, end.z - z)
              if (travel < 0.03) continue
              report.moved++
              if (w.roof(end.x, end.y, end.z) < 1.34) report.low++
              const climb = (name === 'hold' || name.startsWith('casks')) && end.y - y > 0.45
              if (climb) report.climbs++
              // A wall slide can change the return heading. A real trap prevents
              // departure even when backing away or steering around a corner.
              let escaped = false
              for (const [u, v] of [[-dx, -dz], ...dirs]) {
                Object.assign(w.p, end)
                w.vx = w.vz = 0
                for (let i = 0; i < 27; i++) w.step(1 / 60, u * 2.36, v * 2.36, false)
                if (Math.hypot(w.p.x - end.x, w.p.z - end.z) > Math.min(0.3, travel * 0.85)) {
                  escaped = true
                  break
                }
              }
              if (!escaped) report.stuck++
              if ((climb || !escaped) && report.examples.length < 3)
                report.examples.push([x, y, z, dx, dz, end.x, end.y, end.z].map((n) => +n.toFixed(3)))
            }
          }
          return report
        },
        { samples, name }
      )
      console.log(mode, name, JSON.stringify(result))
      if (
        result.guns !== 104 ||
        result.moved < 50 ||
        (name.endsWith('hammocks') && !result.low) ||
        result.stuck ||
        result.climbs
      )
        failures.push(name)
    }
    await page.close()
    assert.deepEqual(failures, [])
  }
} finally {
  await browser?.close()
  await server.close()
}
