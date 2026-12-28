// Reuse the same angle, movement, weather and capture sequence for both builds.
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { target } from './frame-target.mjs'
import { compareRuns } from './poly-audit.mjs'

const [root, out, ...pairs] = process.argv.slice(2)
assert.ok(out && pairs.length === 12)
for (const f of [out, ...pairs]) assert.match(f, /^[a-zA-Z0-9_-]+$/)
const read = (f, n) => JSON.parse(fs.readFileSync(path.join(root, f, n), 'utf8'))
const report = (f) => read(f, 'report.json')
const ctrl = report(pairs[1])
const groups = []
for (const title of ['Walkable decks', 'Exterior ship views', 'Gallery controls']) {
  const [a, b, old, now] = pairs.splice(0, 4)
  const ref = report(a),
    cur = report(b)
  assert.deepEqual(cur.shaders, ctrl.shaders)
  assert.deepEqual(report(old).shaders, ref.shaders)
  assert.deepEqual(report(now).shaders, cur.shaders)
  assert.deepEqual(report(now).lenses, cur.lenses)
  const pixels = spawnSync(
    process.platform === 'win32' ? 'python' : 'python3',
    [
      '-B',
      fileURLToPath(new URL('./poly-pixels.py', import.meta.url)),
      path.join(root, old),
      path.join(root, now),
    ],
    { encoding: 'utf8' }
  )
  if (pixels.status !== 0) throw Error(pixels.stderr)
  const errors = JSON.parse(pixels.stdout)
  const rows = compareRuns(read, a, b)
  for (const r of rows.slice(1)) {
    r.pixels = errors[r.key]
    assert.ok(r.pixels)
    const { mean, worst, changed } = r.pixels
    r.image = mean <= 1 && worst <= 4 && changed <= 16
    r.timing = cur.results
      .filter((x) => x.name === r.key)
      .map((x) => {
        const raw = read(b, 'p' + x.pass + '_' + r.key + '.json')
        return target(raw.frames, raw.total)
      })
    r.passed = r.timing.every((t) => t.pass)
    r.name = report(now).results.find((x) => x.name === r.key).source.caption
    if (title !== 'Gallery controls') r.name = r.key
    if (!r.image || r.after.fps < r.before.fps * 0.95) console.log(r.key, r.before.fps, r.after.fps, r.pixels)
  }
  const all = rows.shift()
  rows.sort((a, b) => a.after.fps - b.after.fps)
  console.log(
    title,
    all.before.fps,
    all.after.fps,
    rows.filter((r) => r.passed).length,
    rows.filter((r) => r.image).length
  )
  groups.push({ title, a, b, old, now, rows, all })
}
const list = groups.flatMap((g) => g.rows)
const save = captureWriter(path.join(root, out))
save('results.json', JSON.stringify(groups, null, 2))
const m = (n) => (n / 1e6).toFixed(2) + 'M'
const f = (n) => n.toFixed(1)
const pair = (r, k, fmt = f) => fmt(r.before[k]) + ' → ' + fmt(r.after[k])
const sheet = (group, r) =>
  '<tr><td><a href="#' +
  r.key +
  '">' +
  r.name +
  '</a></td><td>' +
  pair(r, 'fps') +
  '</td><td>' +
  pair(r, 'gpu') +
  '</td><td>' +
  pair(r, 'submit95') +
  '</td><td>' +
  pair(r, 'totalTriangles', m) +
  '</td><td>' +
  pair(r, 'calls', Math.round) +
  '</td><td>' +
  (r.image ? 'Pass' : 'Review') +
  '</td><td>' +
  (r.passed ? 'Pass' : 'Miss') +
  '</td></tr>'
const card = ({ old, now }, r) =>
  '<article id="' +
  r.key +
  '"><h3>' +
  r.name +
  ' · ' +
  pair(r, 'fps') +
  ' FPS</h3><p>Camera ' +
  pair(r, 'camera', m) +
  ' including depth-only ' +
  pair(r, 'depthOnly', m) +
  ' · Sun ' +
  pair(r, 'sun', m) +
  ' · Worst tile ' +
  r.pixels.worst.toFixed(2) +
  ' · Mean change ' +
  r.pixels.mean.toFixed(3) +
  ' · ' +
  r.pixels.changed +
  ' pixels over 20</p><div class=grid>' +
  [old, now]
    .map(
      (folder, i) =>
        '<a href="../' +
        folder +
        '/' +
        r.key +
        '.jpg">' +
        (i ? 'After' : 'Before') +
        ' ↗<img loading=lazy alt="' +
        r.name +
        '" src="../' +
        folder +
        '/' +
        r.key +
        '.jpg"></a>'
    )
    .join('') +
  '</div><p><a href="#index">Back to results</a></p></article>'
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Fixed High performance</title>
<style>body{background:#101c20;color:#f6ebd2;font:16px/1.5 system-ui;margin:4vw auto;padding:0 3vw;max-width:1450px}h1,h2,h3{font:normal 42px Georgia}h2{font-size:30px;margin:1.5em 0 .45em}h3{font-size:27px}section{overflow:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:9px;white-space:nowrap;border-bottom:1px solid #375053}td:first-child,th:first-child{text-align:left}th,b,a{color:#fac182}p{color:#c3d8d8;max-width:88ch}article{padding:1em 0;border-top:1px solid #486064;margin-top:3em}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}img{width:100%;display:block;margin-top:5px}@media(max-width:720px){.grid{grid-template-columns:1fr}}</style>
<b id=index>HMS VICTORY &nbsp; / &nbsp; HIGH &nbsp; / &nbsp; DESKTOP WEBGPU</b>
<h1>Frame time and image quality</h1>
<p>3840 × 2160 · 4531 × 2548 internal · 4× MSAA · ${ctrl.device.vendor} ${ctrl.device.architecture} · Chrome ${ctrl.chrome} · automatic scaling off. Two animated repeats per camera in opposite order. Camera positions are fixed during each trial. Select a name to compare the full-resolution frames.</p>
<p>${list.filter((r) => r.image).length} of ${list.length} image checks passed. ${list.filter((r) => r.after.fps > 100).length} views averaged over 100 FPS. ${list.filter((r) => r.passed).length} met the pacing goal in both runs. <a href="results.json">Measurements</a></p>
<p>FPS includes queue drain. GPU time is the median hardware sample. P95 describes submission intervals in headless Chrome with up to three frames in flight. The goal requires more than 100 FPS and intervals below 10 ms for at least 95% of frames and elapsed submission time in every repeat. Presentation on a physical display remains unverified.</p>
<p>Triangles include the new depth draws. Image checks compare all pixels using the largest channel difference on a scale of 0–255, with limits of 1 for the frame mean, 4 for every 16 × 16 tile mean and 16 pixels above 20. Small differences in exposure can affect JPEG measurements.</p>
${groups.map((g) => '<h2>' + g.title + ' · ' + pair(g.all, 'fps') + ' FPS</h2><section><table><tr><th>Camera</th><th>FPS</th><th>GPU ms</th><th>P95 ms</th><th>Triangles</th><th>Draws</th><th>Image</th><th>Goal</th></tr>' + g.rows.map((r) => sheet(g, r)).join('') + '</table></section>').join('')}
${groups.map((g) => g.rows.map((r) => card(g, r)).join('')).join('')}</html>`
)
if (list.some((r) => !r.image || !r.passed)) process.exitCode = 1
