// Aggregate raw trials, never the rounded values in an HTML table.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { target } from './frame-target.mjs'
const [
  root,
  out,
  maps,
  liveBefore,
  liveAfter,
  motionBefore,
  motionAfter,
  reverse,
  sentinel,
  display,
  gallery,
  goal,
  chart,
] = process.argv.slice(2)
const folders = [
  out,
  maps,
  liveBefore,
  liveAfter,
  motionBefore,
  motionAfter,
  reverse,
  sentinel,
  display,
  gallery,
  goal,
  chart,
]
for (const k of folders) assert.match(k, /^[\w-]+$/)
const load = (k, file) => JSON.parse(fs.readFileSync(path.join(root, k, file + '.json'), 'utf8'))
const meta = (k) => load(k, 'report')
const sample = (k, m, name, pass) => load(k, (m.passes > 1 ? 'p' + pass + '_' : '') + name)
const base = meta(liveAfter)
const total = (a) => a.reduce((s, x) => s + x, 0)

const read = (k) => {
  const m = meta(k)
  for (const f of ['device', 'mode', 'args', 'dt', 'chrome', 'viewport', 'depth'])
    assert.deepEqual(m[f], base[f], f)
  assert.ok(m.device.quality === 2 && !m.device.auto && m.depth === 'animationLoop')
  assert.deepEqual(m.device.buffer, [4531, 2548])
  const rows = []
  for (const key of m.lenses) {
    const trials = []
    for (let pass = 0; pass < m.passes; pass++) {
      const raw = sample(k, m, key, pass)
      assert.equal(raw.frames.length, m.count)
      assert.deepEqual(raw.motion.draw, m.device.buffer)
      assert.ok(raw.motion.gpuIds.every((x) => x >= 0 && x < m.count))
      const trial = target(raw.frames, raw.total)
      const sorted = raw.frames.slice().sort((a, b) => a - b)
      trials.push({
        ...trial,
        total: raw.total,
        tail: raw.motion.tail,
        triangles: raw.motion.triangles,
        p99: sorted[Math.ceil(0.99 * sorted.length) - 1],
        worst: sorted.at(-1),
        samples: raw.motion.gpuIds.length,
      })
    }
    const frames = m.count * m.passes
    rows.push({
      key,
      frames,
      total: total(trials.map((r) => r.total)),
      fps: (1000 * frames) / total(trials.map((r) => r.total)),
      tail: Math.max(...trials.map((r) => r.tail)),
      p95: Math.max(...trials.map((r) => r.p95)),
      p99: Math.max(...trials.map((r) => r.p99)),
      worst: Math.max(...trials.map((r) => r.worst)),
      samples: total(trials.map((r) => r.samples)),
      time: Math.min(...trials.map((r) => r.time)),
      fraction: Math.min(...trials.map((r) => r.fraction)),
      pass: trials.every((r) => r.pass),
      trials,
    })
  }
  return rows
}
const paired = (x, y) => {
  const a = meta(x),
    b = meta(y)
  for (const f of ['count', 'passes', 'lenses', 'turn']) assert.deepEqual(a[f], b[f], f)
  for (const [i, r] of a.results.entries()) {
    const t = b.results[i]
    for (const f of ['name', 'pass', 'warm']) assert.deepEqual(r[f], t[f])
    for (const f of ['world', 'weather', 'fov']) assert.deepEqual(r.state[f], t.state[f])
    for (const f of ['draw', 'camera', 't0', 't1', 'final']) assert.deepEqual(r.motion[f], t.motion[f])
  }
  const old = read(x)
  return read(y).map((r, i) => ({ ...r, old: old[i] }))
}
const live = paired(liveBefore, liveAfter),
  turns = paired(motionBefore, motionAfter),
  back = read(reverse)
assert.ok(meta(reverse).reverse)
const extra = read(sentinel)
const selected = load(maps, 'probes')
for (const row of extra) {
  const p = selected.find((q) => q.name === row.key)
  const r = meta(sentinel).results.find((r) => r.name === row.key)
  assert.ok(r.measured.local.slice(12, 15).every((x, i) => Math.abs(x - p.pose[i]) < 0.001))
  row.jump = p.ms
}
assert.deepEqual(meta(reverse).lenses, meta(motionAfter).lenses)
assert.deepEqual(meta(reverse).shaders, meta(motionAfter).shaders)
for (const k of [liveAfter, sentinel]) assert.deepEqual(meta(k).shaders, meta(motionAfter).shaders)
const sectors = turns.map(({ key }) => {
  const directions = [motionAfter, reverse].map((k, i) => {
    const t = load(k, key + '_turn')
    assert.equal(t.length, 360)
    const a = Array.from({ length: 12 }, () => ({ ms: 0, slow: 0, tri: 0, draws: 0 }))
    for (const [angle, wait, gap, cpu, tri, calls] of t) {
      const v = a[Math.floor(((i ? 360 - angle : angle) % 360) / 30)]
      const ms = wait + gap + cpu
      v.ms += ms
      if (ms >= 10) v.slow += ms
      v.tri += tri / 30
      v.draws += calls / 30
    }
    return a
  })
  return {
    key,
    bins: directions[0].map((a, i) => {
      const b = directions[1][i]
      return { start: 30 * i, a, b, shared: Math.min(a.slow / a.ms, b.slow / b.ms) }
    }),
  }
})
const blocks = sectors
  .map(
    ({ key, bins }) =>
      '<tr><td>' +
      key +
      '</td>' +
      bins
        .map(
          ({ a, b, shared, start }) =>
            '<td style="background:rgba(244,112,65,' +
            shared +
            ')" title="' +
            start +
            '° · mean triangles ' +
            ((a.tri + b.tri) / 2e6).toFixed(2) +
            'M · draws ' +
            Math.round((a.draws + b.draws) / 2) +
            '">' +
            Math.round(shared * 100) +
            '%</td>'
        )
        .join('') +
      '</tr>'
  )
  .join('')
const screens = load(display, 'display')
const stills = load(gallery, 'results').flatMap((g) => g.rows)
const saved = load(goal, 'target')
const f = (n) => n.toFixed(1)
const ok = (rows, kind = 'pass') => rows.filter((r) => r[kind]).length + '/' + rows.length
const save = captureWriter(path.join(root, out))
save('metrics.json', JSON.stringify({ live, turns, back, extra, screens, sectors }, null, 2))
const pair = (a, b) => f(a) + ' → ' + f(b)
const table = (rows, prev = false, jump = false) =>
  '<section><table><thead><tr><th>View</th>' +
  (jump ? '<th>Jump ms</th>' : '') +
  '<th>FPS</th><th>P95 ms</th><th>P99 ms</th><th>Max ms</th><th>GPU samples</th><th>Drain ms</th><th>Frames &lt;10 ms</th><th>Time &lt;10 ms</th><th>Goal</th></tr></thead><tbody>' +
  rows
    .map(
      (r) =>
        '<tr><td>' +
        r.key +
        '</td>' +
        (jump ? '<td>' + f(r.jump) + '</td>' : '') +
        '<td>' +
        (prev ? pair(r.old.fps, r.fps) : f(r.fps)) +
        '</td><td>' +
        (prev ? pair(r.old.p95, r.p95) : f(r.p95)) +
        '</td><td>' +
        f(r.p99) +
        '</td><td>' +
        f(r.worst) +
        '</td><td>' +
        r.samples +
        '</td><td>' +
        f(r.tail) +
        '</td><td>' +
        f(100 * r.fraction) +
        '%</td><td>' +
        f(100 * r.time) +
        '%</td><td class="' +
        (r.pass ? 'good' : 'miss') +
        '">' +
        (r.pass ? 'Pass' : 'Miss') +
        '</td></tr>'
    )
    .join('') +
  '</tbody></table></section>'
const card = (s, t) => '<div><strong>' + s + '</strong><br>' + t + '</div>'
const summary = (rows) => (1000 * total(rows.map((r) => r.frames))) / total(rows.map((r) => r.total))
const link = (d, t) => '<a href="../' + d + '/index.html">' + t + ' ↗</a>'
const last = screens.at(-1).rows
const final = saved.groups.flatMap((g) => g.rows)
const displaySummary =
  '<section><table><tr><th>View</th><th>Displayed FPS</th><th>P95 ms</th><th>Time &lt;10 ms</th></tr>' +
  last
    .map((t) => {
      const prev = screens[0].rows.find((r) => r.key === t.key && r.repeat === t.repeat)
      return (
        '<tr><td>' +
        t.key +
        '</td><td>' +
        pair(prev.fps, t.fps) +
        '</td><td>' +
        pair(prev.p95, t.p95) +
        '</td><td>' +
        pair(prev.time * 100, t.time * 100) +
        '%</td></tr>'
      )
    })
    .join('') +
  '</table></section>'
const [profiles, control, sea] = process.argv.slice(15)
let notes = ''
if (profiles) {
  assert.match(profiles, /^[\w-]+$/)
  const samples = load(profiles, 'profiles')
  const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  notes +=
    '<h2>Chrome DevTools during rotation</h2><p>Separate CPU recordings including warm-up. Percentages show where Chrome found the main thread when sampling, including idle time and native calls. They do not measure GPU cost. Click a view for the raw CPU profile. <a href="../' +
    profiles +
    '/profiles.json">Top functions and call stacks</a></p><section><table><tr><th>Camera</th><th>Samples</th><th>Most frequent active leaf functions</th></tr>'
  for (const row of samples) {
    assert.match(row.name, /^[\w-]+$/)
    assert.match(row.key, /^[\w-]+$/)
    assert.ok(row.turn && meta(row.name).passes === 1)
    assert.deepEqual(meta(row.name).shaders, meta(motionAfter).shaders)
    const labels = row.leaf
      .filter((s) => !s.f.startsWith('('))
      .slice(0, 4)
      .map((s) => esc(s.f) + ' ' + f(s.pct) + '%')
    notes +=
      '<tr><td><a href="../' +
      row.name +
      '/' +
      row.key +
      '_cpu.json">' +
      row.key +
      '</a></td><td>' +
      row.samples +
      '</td><td>' +
      labels.join(' · ') +
      '</td></tr>'
  }
  notes += '</table></section>'
}
if (control && sea) {
  for (const name of [control, sea]) assert.match(name, /^[\w-]+$/)
  assert.deepEqual(meta(sea).shaders, meta(motionAfter).shaders)
  const raw = execFileSync(
    process.platform === 'win32' ? 'python' : 'python3',
    [
      '-B',
      fileURLToPath(new URL('./poly-pixels.py', import.meta.url)),
      path.join(root, control),
      path.join(root, sea),
    ],
    { encoding: 'utf8' }
  )
  const check = Object.values(JSON.parse(raw))
  const n = check.filter((r) => r.mean <= 1 && r.worst <= 4 && r.changed <= 16).length
  save('shadow-check.json', raw)
  notes +=
    '<h2>Independent exterior control</h2><p>The earlier build could keep rope shadows from the previous lens. Against an independent control with current-lens shadows, ' +
    n +
    ' of ' +
    check.length +
    ' exterior frames passed the same limits. Worst 16 × 16 tile error ' +
    Math.max(...check.map((r) => r.worst)).toFixed(2) +
    ' levels. This second comparison leaves the original failures above intact. <a href="shadow-check.json">Per-camera errors</a></p>'
  if (n !== check.length) process.exitCode = 1
}
const visual = stills
  .filter((r) => !r.image)
  .map((r) => r.key)
  .join(', ')
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · One hour performance review</title>
<style>
body{background:#0e191d;color:#f5e9d0;font:16px/1.55 system-ui;margin:5vw auto;max-width:1250px;padding:0 4vw}
h1,h2{font:normal clamp(38px,5vw,68px)/1.14 Georgia;margin:.45em 0 .35em}h2{font-size:32px;margin-top:1.6em}p{max-width:88ch;color:#c1d0d2}a,th,b{color:#efc584}
nav{display:flex;flex-wrap:wrap;gap:1.35em;padding:1.1em 0;border-block:1px solid #345057}
article{display:grid;grid-template-columns:repeat(auto-fit,minmax(183px,1fr));margin:2em 0;gap:12px}
article div{padding:18px 20px;background:#192e32;color:#c4d5d6;border-top:2px solid #729998}
strong{font:normal 39px Georgia;color:#f9dfad}section{overflow:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;width:100%}td,th{padding:10px 9px;text-align:right;white-space:nowrap;border-bottom:1px solid #355056}td:first-child,th:first-child{text-align:left}
.miss{color:#fea992}.good{color:#80d5b2}
</style>
<b>HMS VICTORY &nbsp; / &nbsp; HIGH &nbsp; / &nbsp; RTX 5090</b>
<h1>Where frames miss 10 ms</h1>
<p>Desktop WebGPU · 3840 × 2160 viewport · 4531 × 2548 internal · 4× MSAA · auto scaling off. Target above 100 FPS and at least 95% of both intervals and elapsed interval time under 10 ms on every repeat at every position.</p>
<article>${card(ok(last, 'passTarget'), 'Foreground display passes')}${card(ok(final), 'Serial benchmark passes')}${card(ok(turns), 'Live turns passing')}${card(ok(extra), 'Map rechecks passing')}${card(ok(stills, 'image'), '4K image checks passing')}</article>
<nav>${link(display, 'Display timing')}${link(maps, 'Spatial map')}${link(chart, 'Rotation traces')}${link(goal, 'Fixed cameras')}${link(gallery, '4K comparisons')}<a href="metrics.json">Raw summaries</a></nav>
<h2>What reached the display</h2>
<p>Windows PresentMon · one browser GPU process · one observed swap chain per capture. Intermediate build → final build. The test viewport is larger than the monitor's 3440 × 1440 mode. These are operating-system presentation records. Results include the actual refresh cadence.</p>
${displaySummary}
<h2>360° motion in the live loop</h2>
<p>First instrumented motion build → final. Seven 360-frame trials with one degree of movement per frame. Aggregate throughput ${pair(summary(turns.map((t) => t.old)), summary(turns))} FPS. Cameras rotate on deck or orbit around their exterior target. The comparison starts after the first upload limits were introduced.</p>
${table(turns, true)}
<h2>Reverse motion</h2>${table(back)}
<h2>Where both directions slowed</h2>
<p>Each cell covers 30° from the starting orientation. It shows the smaller of the two percentages of time spent in intervals of 10 ms or more, aligned by direction. Warmer cells mark repeatable trouble. Hover for submitted triangles and draws. Each direction contributes just 30 frames per cell, so use this to pick longer tests.</p>
<section><table><tr><th>Start</th>${sectors[0].bins.map((v) => '<th>' + v.start + '°</th>').join('')}</tr>${blocks}</table></section>
<h2>Live loop at fixed positions</h2>
<p>Initial live-loop control → final. Each view has two 300-frame runs in opposite order. Throughput includes final queue drain. P95 and drain show the larger value across runs. Frame and time percentages show the smaller. Large drains reveal queued GPU work, so rapid submissions do not establish smooth playback.</p>
${table(live, true)}
<h2>What persisted after the jump</h2>
<p>The survey tested one direction per mapped position and sampled exterior orbits on an intermediate build. The hottest neighbourhood and an unexpected stall on each deck were selected for two 300-frame runs on the final build. Jump cost includes a queue drain every three frames. The live tests drain once at the end of each trial.</p>
${table(extra, false, true)}
<h2>Regression checks</h2>
<p>The separate ${link(goal, 'fixed-camera gate')} retains the original three-frame queue limit. The live-loop series uses the normal animation callback without that limit. Neither replaces presentation timing. The ${link(gallery, 'matched 4K pairs')} compare against the preceding optimization pass, keeping image failures visible. ${visual ? 'Flagged views include ' + visual + '.' : 'All image comparisons passed.'}</p>
${notes}
<p>Daylight, animated ship, open ports. This is sampled coverage. It leaves other eye positions, orientations, zooms, transitions, lighting and weather unverified.</p></html>`
)
console.log(
  'Fixed',
  ok(final),
  'Live',
  ok(live),
  'Turns',
  ok(turns),
  'Reverse',
  ok(back),
  'Recheck',
  ok(extra),
  'Images',
  ok(stills, 'image'),
  'Display',
  ok(last, 'passTarget')
)
if (
  !saved.ok ||
  [...turns, ...back, ...live, ...extra].some((t) => !t.pass) ||
  visual ||
  last.some((t) => !t.passTarget)
)
  process.exitCode = 1
