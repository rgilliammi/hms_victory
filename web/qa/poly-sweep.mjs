// Rank all captured cameras. A short sweep is for finding work, not timing claims.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { groupDraws } from './poly-audit.mjs'

const [root, out, run, baseline] = process.argv.slice(2)
for (const name of [out, run, baseline].filter(Boolean)) assert.match(name, /^[a-z0-9_-]+$/i)
const load = (folder, file) => JSON.parse(fs.readFileSync(path.join(root, folder, file), 'utf8'))
const meta = load(run, 'report.json')
assert.equal(meta.passes, 1)
assert.equal(meta.device.auto, false)
assert.equal(meta.device.quality, 2)
assert.equal(meta.device.msaa, 4)
assert.deepEqual(meta.device.buffer, [4531, 2548])
assert.deepEqual(
  meta.results.map((r) => r.name),
  meta.lenses
)
const old = baseline && load(baseline, 'report.json')
if (old)
  for (const k of [
    'lenses',
    'device',
    'viewport',
    'mode',
    'watch',
    'chrome',
    'count',
    'dt',
    'passes',
    'args',
  ])
    assert.deepEqual(meta[k], old[k], k)
const rows = meta.results
  .map((r, i) => {
    const work = groupDraws(load(run, r.name + '_draws.json'))
    const total = work.camera + work.sun
    assert.ok(Math.abs(total - r.motion.triangles) < 0.02 * total, r.name)
    const largest = Object.entries(work.groups)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
    const reasons = []
    if (total >= 10000000) reasons.push('10M total')
    if (work.sun >= 5000000) reasons.push('5M sun')
    if (work.calls >= 500) reasons.push('500 draws')
    const reference = old?.results[i]
    if (reference) {
      assert.deepEqual(r.measured, reference.measured)
      for (const k of ['camera', 'final', 'draw', 't0', 't1'])
        assert.deepEqual(r.motion[k], reference.motion[k])
      if (total > reference.motion.triangles * 1.05) reasons.push('growth')
    }
    return { name: r.name, total, camera: work.camera, sun: work.sun, calls: work.calls, largest, reasons }
  })
  .sort((a, b) => b.total - a.total)
const save = captureWriter(path.join(root, out))
save('sweep.json', JSON.stringify({ run, baseline, rows }, null, 2))
const num = (n) => n.toLocaleString('en-US')
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><title>Victory · All cameras</title>
<style>body{background:#0f1a1e;color:#f8e9cd;font:16px system-ui;margin:4vw}h1{font:40px Georgia}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{padding:10px;text-align:right;border-bottom:1px solid #34494e}td:first-child,td:last-child{text-align:left}b,a,summary{color:#e7b574}summary{cursor:pointer}th{position:sticky;top:0;background:#183039}</style>
<h1>Victory · ${rows.length} views ranked by submitted triangles</h1>
<p>High · UHD · 4× MSAA · ${meta.count} moving frames per view. One separate draw sample at the end of each run. Expand a camera for its five largest groups. <a href="sweep.json">Data</a></p>
<p>Review markers identify expensive scenes. They do not set limits on visible detail.</p>
<table><tr><th>View</th><th>Total</th><th>Camera</th><th>Sun</th><th>Draws</th><th>Review</th></tr>
${rows.map((r) => '<tr><td><details><summary>' + escape(r.name) + '</summary>' + r.largest.map(([k, n]) => escape(k) + ' · ' + num(n)).join('<br>') + '</details></td><td>' + num(r.total) + '</td><td>' + num(r.camera) + '</td><td>' + num(r.sun) + '</td><td>' + r.calls + '</td><td><b>' + r.reasons.join(', ') + '</b></td></tr>').join('')}</table></html>`
)
console.table(rows.slice(0, 10).map(({ largest, ...rest }) => rest))
if (rows.some((r) => r.reasons.includes('growth'))) process.exitCode = 1
