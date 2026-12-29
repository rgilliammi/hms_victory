// node qa/finish-book.mjs CAPTURE_PARENT NEW_DIRECTORY
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { captureWriter } from '../../scripts/capture-budget.mjs'
const [root, out] = process.argv.slice(2)
const read = (dir) => JSON.parse(fs.readFileSync(path.join(root, dir, 'report.json'), 'utf8'))
const a = read('FinishBefore'),
  b = read('FinishAfter'),
  old = read('AfterDesktopR'),
  live = read('FinishLive')
for (const key of [
  'mode',
  'viewport',
  'chrome',
  'device',
  'args',
  'count',
  'passes',
  'depth',
  'lenses',
  'dt',
])
  assert.deepEqual(a[key], b[key], key)
assert.equal(a.results.length, b.results.length)
for (const [index, run] of a.results.entries()) {
  const paired = b.results[index]
  assert.equal(run.name, paired.name)
  assert.equal(run.pass, paired.pass)
  assert.deepEqual(run.state.weather, paired.state.weather)
}
const variants = { daycot: 'WardFinishGeoRender', coil: 'IronFinishGeoRender', haze: 'BeamFinishGeoRender' }
const order = ['haze', 'meridian', 'tools', 'coil', 'daycot', 'vault', 'lights', 'log']
const rows = order.map((id) => {
  const frame = live.results.find((r) => r.source.key === id)
  const key = frame.name
  const prior = old.results.find((r) => r.name === key)
  if (!prior || JSON.stringify(prior.pose) !== JSON.stringify(frame.pose) || prior.fov !== frame.fov)
    throw Error(key)
  const images = [
    'AfterDesktopR/' + key + '.jpg',
    'FinishLive/' + key + '.jpg',
    frame.source.folder + '/' + id + '.png',
  ]
  if (variants[id]) images.push(variants[id] + '/' + id + '.png')
  for (const image of images) if (!fs.statSync(path.join(root, image)).size) throw Error(image)
  const fps = [a, b].map((d) => {
    const tests = d.results.filter((r) => r.name === key)
    if (
      tests.length !== 2 ||
      tests.some((r) => r.measured.axisError > 0.0001 || r.measured.sunError > 0.0001)
    )
      throw Error(key)
    return (1000 * d.count * tests.length) / tests.reduce((s, r) => s + r.total, 0)
  })
  return { id, key, title: frame.source.caption, images, fps }
})
const save = captureWriter(path.join(root, out))
save('views.json', JSON.stringify(rows, null, 2))
save(
  'index.html',
  `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Victory · Light and surface</title>
<style>body{background:#0f191b;color:#f8edd8;margin:3vw;font:16px system-ui}h1,h2{font:normal clamp(28px,3vw,56px) Georgia;margin:.5em 0}h2{font-size:29px}small,a{color:#e9bd7f}a{text-decoration:none}a:hover{text-decoration:underline}nav{display:flex;gap:1em;flex-wrap:wrap}section{margin-top:3em;border-top:1px solid #43504e}div{display:grid;grid-template-columns:1fr 1fr;gap:1em}img{display:block;width:100%;margin-top:.5em}span{color:#b6c4c4;font:15px system-ui}p{max-width:75ch;color:#b6c4c4} @media(max-width:760px){div{grid-template-columns:1fr}}</style>
<small>HMS VICTORY &nbsp; / &nbsp; 1805</small><h1>Light and surface</h1>
<p>Desktop WebGPU at 3840 × 2160, high quality, 4× MSAA. FPS covers two uncapped runs of 120 frames per view. Open any frame at full size. Revised Cycles frames use 192 samples at 4K. The originals have higher sample counts and resolutions.</p>
<p>Four views of the <a href="../LeatherReview/fittings-01.jpg">fire buckets</a> and <a href="../MessReview/fittings-01.jpg">mess table</a>.</p>
<nav>${rows.map((r) => '<a href="#' + r.id + '">' + r.title + '</a>').join('')}</nav>
${rows.map((r) => '<section id="' + r.id + '"><h2>' + r.title + ' &nbsp; <span>' + r.fps.map((f) => f.toFixed(1)).join(' → ') + ' FPS</span></h2><div>' + r.images.map((im, i) => '<a href="../' + im + '">' + ['Viewer · before', 'Viewer · revised', 'Cycles · original', 'Cycles · revised'][i] + ' ↗<img loading="lazy" src="../' + im + '" alt="' + r.title + '"></a>').join('') + '</div></section>').join('')}</html>`
)
