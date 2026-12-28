// node qa/poly-book.mjs ROOT OUTPUT BASE NEW BASE_FRAMES NEW_FRAMES
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { compareRuns, flags } from './poly-audit.mjs'
const [root, out, base, next, images, after] = process.argv.slice(2)
for (const dir of [out, base, next, images, after])
  if (!/^[a-zA-Z0-9_-]+$/.test(dir)) throw Error('Use sibling capture names')
const load = (folder, file) => JSON.parse(fs.readFileSync(path.join(root, folder, file), 'utf8'))
const rows = compareRuns(load, base, next)
const python = process.platform === 'win32' ? 'python' : 'python3'
const result = spawnSync(
  python,
  [
    '-B',
    fileURLToPath(new URL('./poly-pixels.py', import.meta.url)),
    path.join(root, images),
    path.join(root, after),
  ],
  { encoding: 'utf8' }
)
if (result.status !== 0) throw Error(result.stderr)
const pixels = JSON.parse(result.stdout)
const frames = load(after, 'report.json')
const meta = load(next, 'report.json')
if (JSON.stringify(meta.shaders) !== JSON.stringify(frames.shaders)) throw Error('Candidate build changed')
for (const row of rows) {
  const { key, before, after: cur } = row
  const frame = frames.results.find((v) => v.name === key)
  if (key && (!frame || !pixels[key])) throw Error('Missing frame ' + key)
  row.title = key ? frame.source.caption : 'All views'
  row.pixels = pixels[key]
  row.flags = flags(row)
  row.hotspots = Object.entries(cur.groups)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, n]) => [name, before.groups[name] ?? 0, n])
  console.log(
    key || 'All',
    before.fps.toFixed(1),
    cur.fps.toFixed(1),
    before.totalTriangles.toFixed(),
    cur.totalTriangles.toFixed(),
    row.flags
  )
}
const m = (n) => (n / 1e6).toFixed(2) + 'M',
  f = (n) => n.toFixed(1)
const pair = (row, k, format = f) => format(row.before[k]) + ' → ' + format(row.after[k])
const bar = (r) =>
  '<div class="bar"><b style="width:' +
  r.camera / 160000 +
  '%"></b><i style="width:' +
  r.sun / 160000 +
  '%"></i></div>'
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const html = `<!doctype html><html lang="en"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Geometry and timing</title>
<style>body{background:#0f1a1e;color:#f8e9cd;font:16px system-ui;margin:4vw auto;width:92vw;max-width:1350px}h1,h2{font:normal clamp(29px,4vw,54px) Georgia;margin:.45em 0}h2{font-size:31px}a,small,th{color:#e7b574}p{color:#bdd1d4;max-width:85ch;line-height:1.55}article{margin:4em 0;border-top:1px solid #455659}table{font-variant-numeric:tabular-nums;width:100%;border-collapse:collapse}td,th{padding:12px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #34494e}td:first-child,th:first-child{text-align:left}.scroll{overflow:auto}.shots{display:grid;grid-template-columns:1fr 1fr;gap:15px}img{width:100%;display:block;margin-top:8px}.bar{display:flex;height:7px;background:#20373b;margin:.35em 0;min-width:140px}.bar b{background:#68c5bd}.bar i{background:#e3a856}summary{cursor:pointer;color:#e7b574}details{margin:18px 0}@media(max-width:700px){.shots{grid-template-columns:1fr}}</style>
<small>HMS VICTORY &nbsp; / &nbsp; 1805 &nbsp; / &nbsp; DESKTOP WEBGPU</small>
<h1>Geometry and frame time</h1>
<p>High · 3840 × 2160 · 4531 × 2548 internal · 4× MSAA · ${escape(meta.device.vendor + ' ' + meta.device.architecture)} · Chrome ${meta.chrome}. ${meta.passes} passes of ${meta.count} moving frames per camera, in alternating order. Automatic scaling and frame limits off.</p>
<p>Each pair shows the original above the revision. <span style="color:#68c5bd">Teal shows camera work</span> and <span style="color:#e3a856">gold shows shadow work</span>. Triangle counts average the two end-of-run samples. FPS covers all frames and the GPU queue drain. GPU time is the median hardware sample. P95 measures submission intervals.</p>
<div class=scroll><table><tr><th>View</th><th>Triangles by pass</th><th>Total triangles</th><th>FPS</th><th>GPU ms</th><th>P95 ms</th><th>Draws</th></tr>
${rows.map((r) => '<tr><td>' + (r.key ? '<a href="#' + r.key + '">' + r.title + '</a>' : r.title) + '</td><td>' + bar(r.before) + bar(r.after) + '</td><td>' + pair(r, 'totalTriangles', m) + '</td><td>' + pair(r, 'fps') + '</td><td>' + pair(r, 'gpu') + '</td><td>' + pair(r, 'submit95') + '</td><td>' + pair(r, 'calls') + '</td></tr>').join('')}</table></div>
<p>Full-resolution JPEG checks use the largest RGB channel change at each pixel on a 0–255 scale. The local check examines every 16 × 16 tile. Small timing differences can be run variation. <a href="audit.json">Download audit data</a></p>
${rows
  .slice(1)
  .map(
    (r) =>
      '<article id="' +
      r.key +
      '"><h2>' +
      r.title +
      '</h2><p>Camera ' +
      pair(r, 'camera', m) +
      ' · Shadows ' +
      pair(r, 'sun', m) +
      ' · Peak sampled frame ' +
      pair(r, 'peak', m) +
      '</p><div class=shots>' +
      [images, after]
        .map(
          (dir, i) =>
            '<a href="../' +
            dir +
            '/' +
            r.key +
            '.jpg">' +
            (i ? 'Optimized' : 'Original') +
            ' ↗<img alt="' +
            r.title +
            '" loading=lazy src="../' +
            dir +
            '/' +
            r.key +
            '.jpg"></a>'
        )
        .join('') +
      '</div><p>Mean change ' +
      r.pixels.mean.toFixed(2) +
      ' · Worst tile ' +
      r.pixels.worst.toFixed(2) +
      ' at (' +
      r.pixels.x +
      ', ' +
      r.pixels.y +
      ') · ' +
      r.pixels.changed +
      ' pixels changed by more than 20 levels. ' +
      (r.flags.length ? 'Review ' + r.flags.join(', ') + '.' : '') +
      '</p><details><summary>Ten largest remaining groups</summary><div class=scroll><table><tr><th>Pass / group / material</th><th>Before</th><th>After</th></tr>' +
      r.hotspots
        .map(
          ([key, a, b]) =>
            '<tr><td>' +
            escape(key) +
            '</td><td>' +
            Math.round(a).toLocaleString('en-US') +
            '</td><td>' +
            Math.round(b).toLocaleString('en-US') +
            '</td></tr>'
        )
        .join('') +
      '</table></div></details></article>'
  )
  .join('')}</html>`
const save = captureWriter(path.join(root, out))
save(
  'audit.json',
  JSON.stringify({ meta: { ...meta, results: undefined }, base, next, images, after, rows }, null, 2)
)
save('index.html', html)
if (rows.some((r) => r.flags.length)) process.exitCode = 1
