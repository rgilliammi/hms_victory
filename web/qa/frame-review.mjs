import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { timing } from './lighting-performance.mjs'
import { target } from './frame-target.mjs'
const [root, out, walk, orbit, ...extra] = process.argv.slice(2)
const names = [walk, orbit, ...extra]
for (const k of [out, ...names]) assert.ok(k && /^[a-zA-Z0-9_-]+$/.test(k))
const read = (f, file) => JSON.parse(fs.readFileSync(path.join(root, f, file), 'utf8'))
const base = read(walk, 'report.json')
assert.equal(base.device.quality, 2)
assert.equal(base.device.msaa, 4)
assert.deepEqual(base.device.buffer, [4531, 2548])
assert.equal(base.device.auto, false)
assert.equal(base.mode, 'standard')
const groups = names.map((folder, index) => {
  const meta = read(folder, 'report.json')
  for (const k of ['device', 'viewport', 'mode', 'chrome', 'dt', 'depth', 'shaders', 'args'])
    assert.deepEqual(meta[k], base[k], k)
  assert.ok(meta.passes >= 2 && meta.count >= 120 && meta.lenses.length)
  assert.equal(new Set(meta.lenses).size, meta.lenses.length)
  if (index === 0)
    for (const deck of ['POOP', 'QD', 'UGD', 'MGD', 'LGD', 'ORL', 'HOLD'])
      for (const k of ['low', 'mid', 'peak']) assert.ok(meta.lenses.includes(deck + '_' + k))
  if (index === 1)
    for (const k of [
      'portrait',
      'quarter',
      'headwork',
      'entryport',
      'bow',
      'beam',
      'galleries',
      'stern',
      'dive',
      'wave',
      'high',
      'section',
    ])
      assert.ok(meta.lenses.includes(k))
  const rows = meta.lenses
    .map((name) => {
      const runs = Array.from({ length: meta.passes }, (_, pass) => {
        const r = read(folder, 'p' + pass + '_' + name + '.json')
        assert.equal(r.name, name)
        assert.equal(r.pass, pass)
        assert.equal(!!r.measured.exterior, index === 1)
        assert.deepEqual(r.motion.draw, base.device.buffer)
        assert.equal(r.frames.length, meta.count)
        assert.ok(r.gpuSamples.length > 0)
        return r
      })
      const trials = runs.map((r) => target(r.frames, r.total))
      return {
        name,
        pass: trials.every((t) => t.pass),
        trials,
        ...timing(runs),
        triangles: runs.reduce((s, r) => s + r.motion.triangles, 0) / runs.length,
      }
    })
    .sort((a, b) => a.fps - b.fps)
  console.log(
    folder,
    rows.filter((r) => r.pass).length,
    '/',
    rows.length,
    'passed. FPS range',
    rows[0].fps.toFixed(1),
    rows.at(-1).fps.toFixed(1)
  )
  return {
    folder,
    title:
      ['First person · walking samples', 'Third person · sea presets'][index] ?? 'First person · ' + folder,
    rows,
  }
})
const ok = groups.every((g) => g.rows.every((r) => r.pass))
const pct = (r, k) => (100 * Math.min(...r.trials.map((t) => t[k]))).toFixed(1) + '%'
const save = captureWriter(path.join(root, out))
save('target.json', JSON.stringify({ ok, groups }, null, 2))
save(
  'index.html',
  `<!DOCTYPE html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · 100 FPS</title>
<style>body{max-width:1260px;margin:4vw auto;padding:0 3vw;background:#101c20;color:#faeacd;font:16px/1.55 system-ui}h1,h2{font:normal 42px Georgia}h2{font-size:30px;margin-top:2em}p{max-width:88ch;color:#bbd1d3}b,th,a{color:#ffc37f}section{overflow:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:9px;white-space:nowrap;border-bottom:1px solid #364954}td:first-child,th:first-child{text-align:left}strong{color:#70dfc8}</style>
<b>HMS VICTORY &nbsp; / &nbsp; HIGH &nbsp; / &nbsp; 3840 × 2160 &nbsp; / &nbsp; 4× MSAA</b>
<h1>${groups.flatMap((g) => g.rows).filter((r) => r.pass).length} of ${groups.flatMap((g) => g.rows).length} sampled views meet the target</h1>
<p>Every camera must sustain more than 100 FPS for at least 95% of the time. For each repeat, require at least 95% of both intervals and elapsed submission time below 10 ms, plus throughput above 100 FPS including final queue drain. The two percentages show the weaker repeat.</p>
<p>Headless WebGPU with three frames allowed in flight. Submission intervals include queue stalls and can bunch together. They are a warning signal, not physical display timings. GPU p95 is sampled separately. Presets and fixed viewpoints with animated ship motion cannot certify every position or transition. <a href="target.json">Raw results by pass</a></p>
${groups.map((g) => '<h2>' + g.title + '</h2><section><table><tr><th>Camera</th><th>Triangles</th><th>FPS</th><th>GPU p95 ms</th><th>Submit p95 ms</th><th>Frames &lt;10 ms</th><th>Time &lt;10 ms</th><th>Result</th></tr>' + g.rows.map((r) => '<tr><td>' + r.name + '</td><td>' + (r.triangles / 1e6).toFixed(2) + 'M</td><td>' + r.fps.toFixed(1) + '</td><td>' + r.gpu95.toFixed(1) + '</td><td>' + r.submit95.toFixed(1) + '</td><td>' + pct(r, 'fraction') + '</td><td>' + pct(r, 'time') + '</td><td>' + (r.pass ? '<strong>Pass</strong>' : '<b>Miss</b>') + '</td></tr>').join('') + '</table></section>').join('')}</html>`
)
if (!ok) process.exitCode = 1
