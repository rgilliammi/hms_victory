import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupDraws, flags } from './poly-audit.mjs'
test('depth work remains in the triangle budget and is independently reported', () => {
  const w = groupDraws([
    { key: 'persp/Depth batch//MeshBasicNodeMaterial', n: 2, tri: 500 },
    { key: 'persp/Sector batch//metal', n: 1, tri: 1500 },
  ])
  assert.equal(w.camera, 2000)
  assert.equal(w.depthOnly, 500)
  assert.equal(w.calls, 3)
})
test('count both passes and aggregate numbered sectors without losing draw multiplicity', () => {
  const work = groupDraws([
    { key: 'persp/Section 16//cloth', n: 2, tri: 44000 },
    { key: 'persp/Section 27//cloth', n: 1, tri: 16000 },
    { key: 'ortho/Sun proxy//cloth', n: 1, tri: 39000 },
  ])
  assert.equal(work.groups['camera / Sections / cloth'], 60000)
  assert.equal(work.camera, 60000)
  assert.equal(work.sun, 39000)
  assert.equal(work.calls, 4)
})
test('a faster image cannot pass by losing a small fitting, or trading triangles for excessive draws', () => {
  const before = { totalTriangles: 1000, calls: 100, fps: 80, gpu: 12, submit95: 25 }
  const after = { ...before, totalTriangles: 700, fps: 86 }
  assert.deepEqual(flags({ before, after }), [])
  const pixels = { mean: 0.01, worst: 12, changed: 9 }
  assert.deepEqual(flags({ before, after, pixels }), ['image mismatch'])
  assert.deepEqual(flags({ before, after: { ...after, calls: 108 } }), ['draw growth'])
  assert.deepEqual(flags({ before, after: { ...after, totalTriangles: 1090, fps: 70, submit95: 31 } }), [
    'triangle growth',
    'timing regression',
    'frame pacing',
  ])
})
