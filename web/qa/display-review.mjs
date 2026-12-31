// Process-local PresentMon samples for the foreground Chrome test.
// Match using CPU start time, not the eventual display time.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { target } from './frame-target.mjs'

const [root, out, ...inputs] = process.argv.slice(2)
assert.ok(inputs.length)
for (const f of [out, ...inputs]) assert.match(f, /^[\w-]+$/)
const runs = inputs.map((name) => {
  const load = (file) => fs.readFileSync(path.join(root, name, file), 'utf8')
  const meta = JSON.parse(load('report.json'))
  assert.ok(meta.display && meta.viewport.visible && meta.depth === 'animationLoop')
  assert.ok(meta.device.quality === 2 && !meta.device.auto && meta.device.msaa === 4)
  assert.deepEqual(meta.device.buffer, [4531, 2548])
  const [header, ...lines] = load('present.csv').trim().split(/\r?\n/)
  const fields = header.split(',')
  const column = (key) => {
    const i = fields.indexOf(key)
    assert.ok(i >= 0, key)
    return i
  }
  const start = column('CPUStartDateTime'),
    duration = column('DisplayedTime'),
    chain = column('SwapChainAddress'),
    busy = column('GPUBusy')
  const frames = lines.map((line) => {
    const a = line.split(',')
    const time = Date.parse(a[start].replace(' ', 'T').slice(0, 23) + 'Z')
    assert.ok(Number.isFinite(time))
    return { time, ms: Number(a[duration]), chain: a[chain], busy: Number(a[busy]) }
  })
  assert.equal(new Set(frames.map((f) => f.chain)).size, 1, 'Ambiguous display stream')
  // The local time zone conversion varies between PresentMon versions.
  // Require a matching start and end after correcting only whole quarter-hours.
  const offset = Math.round((Date.parse(meta.started) - frames[0].time) / 900000) * 900000
  const delta = frames[0].time + offset - Date.parse(meta.started)
  assert.ok(Math.abs(delta) < 2000, 'Clock mismatch')
  const rows = meta.results.map((r) => {
    const { beginUTC, endUTC } = r.motion
    const raw = frames.filter((f) => f.time + offset >= beginUTC && f.time + offset < endUTC)
    const visible = raw.filter((f) => f.ms > 0)
    const span = visible.reduce((s, f) => s + f.ms, 0)
    const missing = raw.length - visible.length
    const wall = endUTC - beginUTC
    assert.ok(
      wall > 0 && visible.length && Math.abs(span - wall) < Math.max(100, wall * 0.05),
      'Partial display trace ' + r.name
    )
    const result = target(
      visible.map((f) => f.ms),
      Math.max(wall, span)
    )
    const samples = visible
      .map((f) => f.busy)
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
    return {
      key: r.name,
      repeat: r.pass,
      viewer: r.fps,
      wall,
      span,
      shown: visible.length,
      missing,
      medianBusy: samples[Math.floor(samples.length / 2)],
      ...result,
      passTarget: result.pass && r.fps > 100,
    }
  })
  return { name, turn: meta.turn, offset, delta, rows }
})
const save = captureWriter(path.join(root, out))
save('display.json', JSON.stringify(runs, null, 2))
const f = (x) => x?.toFixed(1) ?? '—'
const rows = runs.map((r) =>
  r.rows
    .map(
      (t) =>
        '<tr><td>' +
        t.key +
        ' · ' +
        (t.repeat + 1) +
        '</td><td>' +
        f(t.viewer) +
        '</td><td>' +
        f(t.fps) +
        '</td><td>' +
        t.shown +
        '</td><td>' +
        t.missing +
        '</td><td>' +
        f(t.medianBusy) +
        '</td><td>' +
        f(t.p95) +
        '</td><td>' +
        f(t.fraction * 100) +
        '%</td><td>' +
        f(t.time * 100) +
        '%</td><td>' +
        (t.passTarget ? 'Pass' : 'Miss') +
        '</td></tr>'
    )
    .join('')
)
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Display timing</title>
<style>body{background:#101c20;color:#f6ebd2;font:16px/1.5 system-ui;margin:5vw auto;padding:0 3vw;max-width:1250px}h1,h2{font:normal 38px Georgia}h2{font-size:25px}p{max-width:80ch;color:#c3d8d8}table{border-collapse:collapse;font-variant-numeric:tabular-nums;width:100%}td,th{padding:9px;text-align:right;border-bottom:1px solid #375053}td:first-child,th:first-child{text-align:left}a,th,b{color:#fac182}section{overflow:auto}</style>
<b>HMS VICTORY &nbsp; / &nbsp; FOREGROUND WEBGPU</b>
<h1>Displayed frame intervals</h1>
<p>High · 3840 × 2160 viewport · 4531 × 2548 internal · 4× MSAA. The renderer’s FPS includes queue drain. Displayed FPS uses the time each frame stayed on screen as reported by PresentMon for this browser’s GPU process. Dropped presents are counted separately. Display timing does not measure optical output.</p>
<p>Each trial needs more than 100 FPS with at least 95% of both frames and time below 10 ms. Between 100 and 200 Hz a second refresh takes an interval past the deadline. A slow interval counts in full. The foreground and uncapped headless series have different scheduling. <a href="display.json">Measurements</a></p>
${runs.map((r, i) => '<h2>' + r.name + (r.turn ? ' · moving' : ' · fixed poses') + '</h2><section><table><tr><th>View · run</th><th>Viewer FPS</th><th>Display FPS</th><th>Shown</th><th>Dropped</th><th>Median GPU busy ms</th><th>P95 ms</th><th>Frames &lt;10 ms</th><th>Time &lt;10 ms</th><th>Display goal</th></tr>' + rows[i] + '</table></section>').join('')}</html>`
)
for (const r of runs) console.log(r.name, r.rows.filter((x) => x.passTarget).length, '/', r.rows.length)
if (runs.some((r) => r.rows.some((x) => !x.passTarget))) process.exitCode = 1
