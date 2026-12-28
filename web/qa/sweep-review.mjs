import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { captureWriter } from '../../scripts/capture-budget.mjs'
const [root, source, grid, out] = process.argv.slice(2)
for (const s of [source, grid, out]) assert.match(s, /^[\w-]+$/)
const read = (folder, file) => JSON.parse(fs.readFileSync(path.join(root, folder, file + '.json'), 'utf8'))
const meta = read(source, 'sweep')
assert.deepEqual(meta.device.buffer, [4531, 2548])
assert.ok(meta.device.quality === 2 && meta.device.msaa === 4 && !meta.device.auto)
const save = captureWriter(path.join(root, out))
const data = {}
for (const { key, count, batchSize, steps } of meta.lengths) {
  const rows = []
  for (let i = 0; i < count; i += batchSize) rows.push(...read(source, key + i))
  assert.equal(rows.length, count)
  assert.ok(steps === 3 && rows.every((r) => r.ms > 0 && r.tri > 0 && r.calls > 0 && r.local.length === 16))
  data[key] = rows
}
const { walk, orbit } = data
const original = read(grid, 'probes')
const decks = [...new Set(original.map((p) => p.source.deck))]
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length
const pct = (a, q) => a.slice().sort((x, y) => x - y)[Math.ceil(q * a.length) - 1]
const med = (a) => pct(a, 0.5)
const times = (a) => a.map((v) => v.ms)
const sort = (a, k) => a.slice().sort((a, b) => b[k] - a[k])
// Predict the duration baseline from geometry alone, holding each entire
// deck out. Only compare identical pitch and FOV to the source proxy.
const probes = []
for (const deck of decks) {
  const fit = walk.filter((v) => v.deck !== deck && v.pitch === -0.12)
  const x = avg(fit.map((v) => v.predicted)),
    y = avg(times(fit))
  const slope =
    fit.reduce((s, v) => s + (v.predicted - x) * (v.ms - y), 0) /
    fit.reduce((s, v) => s + (v.predicted - x) ** 2, 0)
  const local = walk.filter((v) => v.deck === deck)
  for (const v of local) {
    v.extra = v.pitch === -0.12 ? v.ms - (y + slope * (v.predicted - x)) : null
  }
  // Spatial neighbours with a similar heading provide a robust priority
  // when a single measurement is interrupted by scheduling or compilation.
  for (const v of local) {
    const close = local.filter(
      (q) => Math.abs(v.x - q.x) <= 2 && Math.abs(v.z - q.z) <= 2 && Math.cos(q.yaw - v.yaw) > 0.69
    )
    v.near = close.length >= 3 ? med(times(close)) : null
  }
  const hot = sort(
    local.filter((v) => v.near !== null),
    'near'
  )[0]
  const surprise = sort(
    local.filter((v) => v.extra !== null && v !== hot),
    'extra'
  )[0]
  for (const [kind, v] of [
    ['cluster', hot],
    ['outlier', surprise],
  ]) {
    const ref = original.find((p) => p.source.deck === deck)
    probes.push({
      name: deck + '_' + kind,
      source: ref.source,
      pose: [...v.eye, v.yaw, v.pitch],
      fov: v.fov,
      ms: v.ms,
      near: v.near,
      extra: v.extra,
    })
  }
}
save('probes.json', JSON.stringify(probes, null, 2))
save('samples.json', JSON.stringify(data))
const overview = []
function summary(name, rows) {
  const ms = times(rows)
  const q = {
    name,
    count: rows.length,
    median: med(ms),
    p95: pct(ms, 0.95),
    peak: Math.max(...ms),
    tri: med(rows.map((r) => r.tri)) / 1e6,
    under: (100 * ms.filter((x) => x < 10).length) / ms.length,
  }
  overview.push(q)
  return (
    '<tr><td>' +
    name +
    '</td><td>' +
    q.count +
    '</td><td>' +
    q.median.toFixed(1) +
    '</td><td>' +
    q.p95.toFixed(1) +
    '</td><td>' +
    q.peak.toFixed(1) +
    '</td><td>' +
    q.tri.toFixed(1) +
    'M</td><td>' +
    q.under.toFixed(1) +
    '%</td></tr>'
  )
}
const table =
  decks
    .map((k) =>
      summary(
        k,
        walk.filter((v) => v.deck === k)
      )
    )
    .join('') +
  [46, 88, 145]
    .map((k) =>
      summary(
        k + ' m orbit',
        orbit.filter((v) => v.distance === k)
      )
    )
    .join('')
save('summary.json', JSON.stringify(overview, null, 2))
console.table(overview.map((v) => [v.name, v.count, v.median.toFixed(1), v.p95.toFixed(1)]))
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Camera survey</title>
<style>
body{background:#0d191c;color:#ede8dc;margin:4vw auto;max-width:1180px;padding:0 4vw;font:16px/1.55 system-ui}
h1,h2{font:normal 40px Georgia;margin-bottom:10px}h2{font-size:27px}b,a,th{color:#efc585}p{max-width:84ch;color:#c1d2d2}
header{background:#0d191c;position:sticky;top:0;padding:10px 0;border-bottom:1px solid #335252}
canvas{display:block;width:100%;image-rendering:pixelated;background:#132426}
output{min-height:3em;display:block;font-variant-numeric:tabular-nums;margin:8px 0}
select{font:inherit;color:white;background:#25393b;padding:.3em;border:1px solid #52767b}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.55em;border-bottom:1px solid #375053}td:first-child,th:first-child{text-align:left}
section{overflow:auto}span{padding:3px 8px;color:#101c20;font-size:14px;display:inline-block}
</style>
<b>HMS VICTORY &nbsp; / &nbsp; WEBGPU &nbsp; / &nbsp; HIGH</b>
<h1>Where the frame budget goes</h1>
<p>${walk.length} deck cells · ${orbit.length} orbit views · 3840 × 2160 · 4× MSAA. Each site gets three frames including queue drain after a camera jump. This stresses visibility changes. It cannot establish steady-state FPS or certify the 95% target. Blank cells were not sampled.</p>
<header><label>Colour by <select id="metric"><option value="ms">Frame cost · ms</option><option value="tri">Triangles · millions</option><option value="cpu">Viewer call · ms</option><option value="extra">Unexpected cost · ms</option></select></label> <i id="scale"></i>
<output id="detail">Move across a map for eye position, direction and measured load.</output></header>
<div id="maps"></div>
<h2>Orbit · 24 headings per row</h2>
<p>Each group of eight rows uses one radius, nearest first. Elevations increase from the horizon to 68° with 34° and 58° lenses at each elevation. Camera controls can clamp the requested position. Recorded transforms are in the samples file.</p>
<div id="orbits"></div>
<h2>Variation across positions</h2>
<section><table><tr><th>Area</th><th>Poses</th><th>Median ms</th><th>P95 ms</th><th>Max ms</th><th>Median tris</th><th>Sites &lt;10 ms</th></tr>${table}</table></section>
<p>Bow to the right. The heading with the highest predicted geometry load was used for three quarters of deck cells. Other cells test alternate headings. One in five varies pitch. Unexpected cost is measured time minus a linear estimate from predicted triangles fitted on the other decks, shown only for matching pitches. A single stall can distort a short sample.</p>
<p><a href="probes.json">Recheck cameras</a> · <a href="samples.json">All measured transforms</a> · <a href="summary.json">Area statistics</a></p>
<script>
const decks=${JSON.stringify(decks)},walk=${JSON.stringify(walk.map(({ local, ...r }) => r))},orbit=${JSON.stringify(orbit.map(({ local, ...r }) => r))}
const $=s=>document.getElementById(s)
const colors=['#5cbfb3','#a6c8ae','#e1ce85','#eea065','#ed7b67']
const ramp={ms:[14,16,19,22],cpu:[8,10,12,15],extra:[-3,-1,1,3],tri:[13,15,17,18]}
function plot(rows,where,title,W,H,orbitMode){
  const heading=document.createElement('h2');heading.textContent=title;where.append(heading)
  const c=document.createElement('canvas');c.width=W*16;c.height=H*(orbitMode?5:16)
  const g=c.getContext('2d'),sites={}
  const k=$('metric').value
  rows.forEach((r,i)=>{
    const x=orbitMode?i%24:r.x,y=orbitMode?Math.floor(i/24):r.z
    const v=k==='tri'?r.tri/1e6:r[k];if(v==null)return
    g.fillStyle=colors[ramp[k].filter(a=>v>=a).length]
    g.fillRect(x*16,y*(orbitMode?5:16),15,orbitMode?4:15);sites[x+','+y]=r
  })
  c.onpointermove=e=>{
    const b=c.getBoundingClientRect(),r=sites[Math.floor((e.clientX-b.left)/b.width*W)+','+Math.floor((e.clientY-b.top)/b.height*H)]
    $('detail').textContent=r?(orbitMode?r.distance+' m orbit':title+' · eye '+r.eye.map(n=>n.toFixed(2)).join(', '))+' · yaw '+Math.round(r.yaw*180/Math.PI)+'° · pitch '+Math.round(r.pitch*180/Math.PI)+'° · '+r.ms.toFixed(2)+' ms · '+(r.tri/1e6).toFixed(2)+'M triangles · '+r.calls+' draws'+(r.extra==null?'':' · excess '+r.extra.toFixed(1)+' ms'):'Unsampled'
  }
  where.append(c)
}
function draw(){
 $('maps').replaceChildren();$('orbits').replaceChildren()
 const k=$('metric').value,t=ramp[k]
 $('scale').innerHTML=colors.map((col,i)=>'<span style="background:'+col+'">'+(i===0?'&lt;'+t[0]:i===4?'≥'+t[3]:t[i-1]+' to '+t[i])+'</span>').join('')
 for(const d of decks)plot(walk.filter(r=>r.deck===d),$('maps'),d,64,16,false)
 if(k!=='extra')plot(orbit,$('orbits'),'46 · 88 · 145 metres',24,24,true)
 else $('orbits').textContent='The geometry model covers decks only.'
}
$('metric').onchange=draw;draw()
</script></html>`
)
