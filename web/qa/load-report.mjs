import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { timing } from './lighting-performance.mjs'
import { groupDraws } from './poly-audit.mjs'
const [root, out, scan, run] = process.argv.slice(2)
for (const key of [out, scan, run]) assert.ok(key && /^[a-zA-Z0-9_-]+$/.test(key))
const read = (f, file) => JSON.parse(fs.readFileSync(path.join(root, f, file), 'utf8'))
const data = read(scan, 'map.json'),
  probes = read(scan, 'probes.json'),
  meta = read(run, 'report.json')
const { grid, rows, stats } = data
const training = read(data.fleet, 'report.json')
for (const k of ['device', 'shaders', 'mode', 'chrome', 'viewport']) assert.deepEqual(meta[k], training[k])
assert.deepEqual(
  meta.lenses,
  probes.map((p) => p.name)
)
assert.ok(meta.passes >= 2 && meta.count >= 120)
const samples = probes.map((p) => {
  const series = meta.results.filter((r) => r.name === p.name)
  assert.equal(series.length, meta.passes)
  let camera = 0,
    sun = 0,
    calls = 0
  const raw = series.map((r) => {
    const file = 'p' + r.pass + '_' + r.name
    const trial = read(run, file + '.json')
    assert.equal(trial.total, r.total)
    assert.equal(trial.frames.length, meta.count)
    assert.ok(Math.abs(r.state.fov - p.fov) < 1e-5)
    assert.ok(r.measured.local.slice(12, 15).every((v, i) => Math.abs(v - p.pose[i]) < 1e-5))
    assert.ok(Math.abs(r.measured.local[0] - Math.sin(p.pose[3])) < 1e-5)
    assert.ok(Math.abs(r.measured.local[2] - Math.cos(p.pose[3])) < 1e-5)
    assert.ok(Math.abs(r.measured.local[9] + Math.sin(p.pose[4])) < 1e-5)
    assert.ok(r.measured.sun.every((v, i) => Math.abs(v - data.sun[i]) < 1e-5))
    const w = groupDraws(read(run, file + '_draws.json'))
    assert.ok(Math.abs(w.camera + w.sun - r.motion.triangles) < 0.02 * r.motion.triangles)
    camera += w.camera / meta.passes
    sun += w.sun / meta.passes
    calls += w.calls / meta.passes
    return trial
  })
  return { ...p, ...timing(raw), camera, sun, calls, total: camera + sun, error: camera + sun - p.predicted }
})
const mean = (f) => samples.reduce((s, r) => s + f(r), 0) / samples.length
function correlation(f, g) {
  const a = mean(f),
    b = mean(g)
  return (
    mean((r) => (f(r) - a) * (g(r) - b)) /
    Math.sqrt(mean((r) => (f(r) - a) ** 2) * mean((r) => (g(r) - b) ** 2))
  )
}
for (const trial of samples) {
  // A high cost at normal geometry is a separate warning. Exclude the
  // full deck, including both repetitions, from its timing reference.
  const train = samples.filter((t) => t.source.deck !== trial.source.deck)
  const x = train.reduce((n, t) => n + t.total, 0) / train.length
  const y = train.reduce((n, t) => n + t.gpu, 0) / train.length
  const slope =
    train.reduce((n, t) => n + (t.total - x) * (t.gpu - y), 0) /
    train.reduce((n, t) => n + (t.total - x) ** 2, 0)
  trial.gpuExcess = trial.gpu - (y + slope * (trial.total - x))
}
const checks = {
  mae: mean((r) => Math.abs(r.error)),
  bias: mean((r) => r.error),
  geometry: correlation(
    (r) => r.predicted,
    (r) => r.total
  ),
  time: correlation(
    (r) => r.predicted,
    (r) => r.ms
  ),
}
console.log(checks)
const save = captureWriter(path.join(root, out))
save('trials.json', JSON.stringify({ scan, run, stats, checks, samples }, null, 2))
const m = (n) => (n / 1e6).toFixed(2) + 'M',
  sec = (n) => (n / 1000).toFixed(1)
const delta = (n) => (n > 0 ? '+' : '') + m(n)
const deckNames = {
  POOP: 'Poop',
  QD: 'Quarterdeck',
  UGD: 'Upper gun deck',
  MGD: 'Middle gun deck',
  LGD: 'Lower gun deck',
  ORL: 'Orlop',
  HOLD: 'Hold',
}
const decks = Object.keys(deckNames)
const html = `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Load map</title>
<style>body{max-width:1180px;margin:3rem auto;padding:0 4vw;background:#101c20;color:#f9efdc;font:16px/1.5 system-ui}h1,h2{font:normal 44px Georgia}h2{font-size:29px;margin:2em 0 .4em}p{max-width:87ch;color:#c3d2d4}b,small,a,th{color:#ffc37f}select{font:inherit;background:#223337;border:1px solid #688183;color:inherit;padding:.35em}canvas{width:100%;display:block;background:#091418;margin:.75em 0}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:8px;white-space:nowrap;border-bottom:1px solid #405457}td:first-child,th:first-child{text-align:left}section{overflow:auto}.scale{display:inline-block;width:160px;height:11px;background:linear-gradient(to right,#1e646a,#79c2b2,#ffcd73,#ec6242)}button{cursor:pointer;background:none;font:inherit;color:#b5dfdb;border:0;text-decoration:underline}output{display:block;min-height:3em}summary{cursor:pointer}</style>
<small>HMS VICTORY &nbsp; / &nbsp; WEBGPU HIGH &nbsp; / &nbsp; WALKING VIEWS</small>
<h1>Where the ship costs most to draw</h1>
<p>${grid.length.toLocaleString('en-US')} positions · eight headings · ${sec(data.scanMs)} seconds to score after ${sec(data.gridMs)} seconds of walkability checks. The colours estimate triangles including shadows. Only the marked trials have measured frame rates.</p>
<label>Heading <select id=direction><option value=-1>Most triangles at each location</option>${['Bow', 'Bow −Z', '−Z', 'Stern −Z', 'Stern', 'Stern +Z', '+Z', 'Bow +Z'].map((n, i) => '<option value=' + i + '>' + n + '</option>').join('')}</select></label> &nbsp; 6M <span class=scale></span> 16M
<p>Stern on the left, bow on the right. Arrows show viewing direction. White rings mark test locations. Point at a cell to see its position and predicted load.</p>
${decks.map((k) => '<h2 id="' + k + '">' + deckNames[k] + '</h2><canvas width=1280 height=320 data-deck="' + k + '"></canvas><output></output>').join('')}
<h2>Independent walking trials</h2>
<p>Each deck contributes a low (15th percentile), median and maximum predicted view. These ${samples.length} samples were selected before timing. Each ran ${meta.passes} passes of ${meta.count} animated frames at 3840 × 2160 with 4× MSAA, scaling off. Select a row name to see its exact heading and position.</p>
<p>Mean absolute error ${m(checks.mae)} · mean actual minus predicted ${delta(checks.bias)} · correlation with actual triangles ${checks.geometry.toFixed(2)} and with frame time ${checks.time.toFixed(2)}. GPU excess compares median time to a line fitted against measured triangles on the other six decks. More than 2 ms extra merits a shading or overdraw check. Bold triangle errors indicate more than a million unexpected triangles.</p>
<section><table><tr><th>Trial</th><th>Prediction</th><th>Camera</th><th>Sun</th><th>Total</th><th>Difference</th><th>Draws</th><th>GPU ms</th><th>Excess ms</th><th>FPS</th></tr>
${samples
  .slice()
  .sort((a, b) => b.ms - a.ms)
  .map(
    (r) =>
      '<tr><td><button data-trial="' +
      r.name +
      '">' +
      r.name +
      '</button></td><td>' +
      m(r.predicted) +
      '</td><td>' +
      m(r.camera) +
      '</td><td>' +
      m(r.sun) +
      '</td><td>' +
      m(r.total) +
      '</td><td>' +
      (r.error > 1e6 ? '<b>' + delta(r.error) + '</b>' : delta(r.error)) +
      '</td><td>' +
      Math.round(r.calls) +
      '</td><td>' +
      r.gpu.toFixed(1) +
      '</td><td>' +
      (r.gpuExcess > 2 ? '<b>+' + r.gpuExcess.toFixed(1) + '</b>' : r.gpuExcess.toFixed(1)) +
      '</td><td>' +
      r.fps.toFixed(1) +
      '</td></tr>'
  )
  .join('')}</table></section>
<h2>Calibration and exceptions</h2>
<p>Two linear fits estimate camera and sun work from ${data.boxes.toLocaleString('en-US')} static cluster bounds. Each gallery family was left out when predicting its own results. The ${rows.length} views gave ${m(stats.mae)} mean absolute error versus ${m(stats.baseline)} for the training mean, correlation ${stats.correlation.toFixed(2)} and ${stats.hits} of the ten highest counts. The walking map uses all gallery views for calibration. The walking trials were never used for fitting.</p>
<p>One reachable sample from the largest connected area per occupied metre square, 65° vertical field of view, pitch −6.9°, daylight from the upper hatch study. Camera movement, different sun angles, hatch occlusion, animated guns, reflections and material cost can all change the result. Do not infer FPS from the colours.</p>
<details open><summary>Gallery exceptions ordered by excess triangles</summary><section><table><tr><th>Camera</th><th>Predicted</th><th>Actual</th><th>Camera error</th><th>Sun error</th><th>Total error</th></tr>
${rows
  .sort((a, b) => b.error - a.error)
  .map(
    (r) =>
      '<tr><td>' +
      r.name +
      '</td><td>' +
      m(r.predicted) +
      '</td><td>' +
      m(r.camera + r.sun) +
      '</td><td>' +
      delta(r.camera - r.expectedCamera) +
      '</td><td>' +
      delta(r.sun - r.expectedSun) +
      '</td><td>' +
      delta(r.error) +
      '</td></tr>'
  )
  .join('')}</table></section></details>
<p><a href="trials.json">Trial data</a> · <a href="../${scan}/map.json">Full grid</a></p>
<script>
const cells=${JSON.stringify(grid)}, trials=${JSON.stringify(probes)}, dropdown=document.querySelector('select')
const colors=[[30,100,106],[121,194,178],[255,205,115],[236,98,66]]
function color(n){
 const v=Math.max(0,Math.min(2.999,(n-6e6)/1e7*3)),k=Math.floor(v)
 return 'rgb('+colors[k].map((c,i)=>Math.round(c+(v-k)*(colors[k+1][i]-c))).join(',')+')'
}
const heading=c=>+dropdown.value<0?c.cost.indexOf(c.worst):+dropdown.value
function explain(canvas,c){
 const i=heading(c)
 canvas.nextElementSibling.textContent=c?'Eye ('+c.eye.map(v=>v.toFixed(2)).join(', ')+') m · yaw '+i*45+'° · '+(c.cost[i]/1e6).toFixed(2)+'M predicted':''
}
function draw(selected){
 for(const canvas of document.querySelectorAll('canvas')){
 const deck=canvas.dataset.deck,ctx=canvas.getContext('2d'),group=cells.filter(c=>c.deck===deck)
 ctx.clearRect(0,0,1280,320)
 canvas.nextElementSibling.textContent=''
 for(const c of group){
 const i=heading(c),x=c.x*20,y=c.z*20
 ctx.fillStyle=color(c.cost[i]);ctx.fillRect(x,y,19,19)
 ctx.save();ctx.translate(x+10,y+10);ctx.rotate(-i*Math.PI/4)
 ctx.strokeStyle='#13292c';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(6,0);ctx.lineTo(2,-4);ctx.moveTo(6,0);ctx.lineTo(2,4);ctx.stroke();ctx.restore()
 }
 for(const t of trials.filter(t=>t.source.deck===deck)){
 const c=group.find(v=>v.eye.every((x,i)=>x===t.pose[i]))
 const focus=t.name===selected
 ctx.beginPath();ctx.arc(c.x*20+10,c.z*20+10,focus?16:10,0,Math.PI*2)
 ctx.strokeStyle=focus?'#ffed54':'#fff';ctx.lineWidth=focus?5:2;ctx.stroke()
 if(focus){explain(canvas,c);canvas.scrollIntoView({block:'center'})}
 }
 canvas.onpointermove=e=>{
 const box=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-box.left)/box.width*64),z=Math.floor((e.clientY-box.top)/box.height*16)
 const c=group.find(c=>c.x===x&&c.z===z)
 if(c)explain(canvas,c)
 }
 }
}
dropdown.onchange=()=>draw()
for(const b of document.querySelectorAll('button'))b.onclick=()=>{
 const trial=trials.find(t=>t.name===b.dataset.trial)
 dropdown.value=Math.round(trial.pose[3]*4/Math.PI)
 draw(trial.name)
}
draw()
</script></html>`
save('index.html', html)
