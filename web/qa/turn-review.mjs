import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { target } from './frame-target.mjs'
const [root, folder, out] = process.argv.slice(2)
for (const k of [folder, out]) assert.ok(k && /^[a-zA-Z0-9_-]+$/.test(k))
const load = (k) => JSON.parse(fs.readFileSync(path.join(root, folder, k + '.json'), 'utf8'))
const meta = load('report')
assert.ok(
  meta.turn && meta.count >= 240 && meta.passes === 1 && meta.device.quality === 2 && !meta.device.auto
)
assert.deepEqual(meta.device.buffer, [4531, 2548])
assert.ok(meta.results.some((r) => r.measured.exterior) && meta.results.some((r) => !r.measured.exterior))
const rows = meta.results.map(({ name }) => {
  const t = load(name),
    trace = load(name + '_turn')
  assert.equal(trace.length, meta.count)
  assert.equal(t.frames.length, meta.count)
  assert.equal(trace.at(-1)[0], 360)
  const result = target(t.frames, t.total)
  const sums = [0, 0, 0],
    bars = []
  let peak = 0,
    worst = 0,
    waitStalls = 0
  for (const [i, [angle, queue, raf, render, tri]] of trace.entries()) {
    const ms = t.frames[i]
    if (ms >= 10 && queue + raf >= 10) waitStalls++
    if (ms > t.frames[worst]) worst = i
    if (tri > trace[peak][4]) peak = i
    const x = (1000 * i) / trace.length
    let y = 150
    for (const [j, value] of [render, raf, queue].entries()) {
      sums[j] += value
      y -= value * 4
      bars.push(
        '<rect x="' +
          x +
          '" y="' +
          y +
          '" width="' +
          1000 / trace.length +
          '" height="' +
          4 * value +
          '" fill="' +
          ['#67c9b5', '#f6ba66', '#eb7364'][j] +
          '"/>'
      )
    }
    assert.ok(angle > 0 && angle <= 360 && tri > 0)
  }
  const chart =
    '<svg role="img" aria-label="Time for each frame over one full turn" viewBox="0 0 1000 150">' +
    bars.join('') +
    '<path stroke="white" stroke-width="1" d="M0 110H1000"/></svg>'
  return {
    name,
    chart,
    waitStalls,
    peakDegrees: trace[peak][0],
    peakTris: trace[peak][4],
    slowDegrees: trace[worst][0],
    slowMs: t.frames[worst],
    average: sums.map((n) => n / trace.length),
    ...result,
  }
})
const save = captureWriter(path.join(root, out))
save(
  'turns.json',
  JSON.stringify(
    rows.map(({ chart, ...v }) => v),
    null,
    2
  )
)
const f = (n) => n.toFixed(1)
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Camera motion</title>
<style>body{background:#101c20;color:#faeacd;font:16px/1.5 system-ui;margin:4vw auto;padding:0 3vw;max-width:1150px}p{color:#c5d6d7;max-width:89ch}a{color:#ffc37f}h1,h2{font:normal 40px Georgia}h2{font-size:27px;margin:2em 0 .5em}svg{background:#091418;width:100%}section{display:flex;justify-content:space-between}</style>
<h1>Frame pacing through a full turn</h1><p>High · UHD · 4× MSAA. ${meta.count} frames per revolution. The beam camera orbits the ship. Deck cameras rotate in place. The white line marks 10 ms. Bars above 37.5 ms are clipped for readability. <a href="turns.json">Measurements</a></p>
<p><b style="color:#67c9b5">Viewer frame</b> includes JavaScript and WebGPU submission. <b style="color:#f6ba66">Browser wait</b> is time to the next animation callback. ${meta.depth === 'animationLoop' ? 'The live animation loop drains the queue at trial boundaries only.' : '<b style="color:#eb7364">Queue wait</b> measures waiting for the oldest of three frames.'} ${meta.reverse ? 'Rotation is reversed.' : ''} These intervals do not isolate GPU time or physical screen presentation.</p>
${rows.map((r) => '<h2>' + r.name + ' · ' + f(r.fps) + ' FPS · ' + f(r.p95) + ' ms P95</h2>' + r.chart + '<section><span>0°</span><span>90°</span><span>180°</span><span>270°</span><span>360°</span></section><p>' + f(100 * r.time) + '% of submission time below 10 ms. ' + r.waitStalls + ' frames had already missed the deadline before the viewer began work. Peak geometry ' + f(r.peakTris / 1e6) + 'M at ' + f(r.peakDegrees) + '°. Longest interval ' + f(r.slowMs) + ' ms at ' + f(r.slowDegrees) + '°.</p>').join('')}</html>`
)
console.table(
  rows.map(({ name, fps, p95, waitStalls, average }) => ({
    name,
    fps,
    p95,
    waitStalls,
    average: average.map(f).join('/'),
  }))
)
if (rows.some((r) => !r.pass)) process.exitCode = 1
