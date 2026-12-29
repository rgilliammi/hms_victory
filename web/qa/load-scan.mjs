import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { sites, viewAt, estimator, fit, validate } from './load-field.mjs'
import { groupDraws } from './poly-audit.mjs'
const [root, out, model, fleet] = process.argv.slice(2)
for (const key of [out, model, fleet]) assert.ok(key && /^[a-zA-Z0-9_-]+$/.test(key))
const read = (f, file) => JSON.parse(fs.readFileSync(path.join(root, f, file), 'utf8'))
const meta = read(fleet, 'report.json'),
  build = read(model, 'run.json')
assert.deepEqual(build.device, meta.device)
assert.ok(build.shaders.every((k) => meta.shaders.includes(k)))
const boxes = read(model, 'boxes.json')
const estimate = estimator(boxes)
const rows = meta.results.map((r) => {
  const { camera, sun } = groupDraws(read(fleet, r.name + '_draws.json'))
  const raw = estimate(r.measured.local, r.state.fov, r.measured.sun)
  return { name: r.name, family: r.name.split('_')[0], raw, camera, sun }
})
const stats = validate(rows),
  predict = fit(rows)
console.log('Held out by family', stats)
const sun = meta.results.find((r) => r.name === 'Skylight_vault').measured.sun
const start = performance.now(),
  grid = sites(),
  scan = performance.now()
const fov = 65,
  pitch = -0.12
const probes = []
for (const cell of grid) {
  cell.cost = Array.from({ length: 8 }, (_, i) => {
    const [camera, shadow] = predict(estimate(viewAt(cell.eye, (i * Math.PI) / 4, pitch), fov, sun))
    return camera + shadow
  })
  cell.worst = Math.max(...cell.cost)
}
const finish = performance.now()
for (const deck of new Set(grid.map((v) => v.deck))) {
  const poses = grid
    .filter((v) => v.deck === deck)
    .flatMap((v) => v.cost.map((predicted, i) => ({ eye: v.eye, i, predicted })))
    .sort((a, b) => a.predicted - b.predicted)
  for (const [kind, q] of [
    ['low', 0.15],
    ['mid', 0.5],
    ['peak', 1],
  ]) {
    const { eye, i, predicted } = poses[Math.round((poses.length - 1) * q)]
    probes.push({
      name: deck + '_' + kind,
      pose: [...eye, (i * Math.PI) / 4, pitch],
      fov,
      source: { deck, sun },
      predicted,
    })
  }
}
const info = {
  stats,
  rows,
  grid,
  model,
  fleet,
  fov,
  pitch,
  sun,
  boxes: boxes.length,
  gridMs: scan - start,
  scanMs: finish - scan,
}
console.log(grid.length, grid.length * 8, 'poses', info.gridMs, info.scanMs)
const save = captureWriter(path.join(root, out))
save('map.json', JSON.stringify(info))
save('probes.json', JSON.stringify(probes, null, 2))
