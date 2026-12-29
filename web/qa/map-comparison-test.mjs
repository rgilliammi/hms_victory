import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareMaps } from './map-comparison.mjs'

function route() {
  const config = { lenses: ['battery', 'beam'], passes: 2 }
  const rows = ['battery', 'beam', 'beam', 'battery'].map((name, i) => ({
    name,
    pass: i < 2 ? 0 : 1,
    warm: 36,
    measured: { exterior: name === 'beam', quality: 2 },
    state: { weather: { wind: 13 }, world: [i], fov: 65, exposure: 1.61, elapsed: 8 },
    motion: { camera: [i], draw: [4531, 2548], triangles: 300, calls: 2 },
    total: 801,
    frames: Array(100).fill(8),
  }))
  return { config, rows }
}
test('one stalled pass disqualifies the camera even when pooled timing would pass', () => {
  const next = route()
  next.rows[3].frames[21] = 43
  next.rows[3].total += 35
  const { before, after } = compareMaps(route(), next)
  assert.equal(before.firstPerson.passed, 1)
  assert.equal(after.firstPerson.pass, true)
  assert.equal(after.firstPerson.passed, 0)
  assert.equal(after.exterior.passed, 1)
  assert.equal(after.sites[0].allPassed, false)
  assert.equal(after.all.fps, 400000 / (801 * 4 + 35))
})
test('moving a single lens or sun invalidates the map even if all frame times agree', () => {
  for (const change of [
    (r) => r.state.weather.wind++,
    (r) => r.motion.camera[0]++,
    (r) => r.motion.draw[1]--,
    (r) => r.state.fov--,
    (r) => r.state.elapsed++,
    (r) => r.state.exposure++,
    (r) => r.warm++,
  ]) {
    const current = route()
    change(current.rows[1])
    assert.throws(() => compareMaps(route(), current), /mismatch at beam/)
  }
})

test('performance groups pool wall time including queue drain across cameras', () => {
  const candidate = route()
  // Eight millisecond callbacks can still leave a queue to drain.
  candidate.rows[2].total += 300
  const { after } = compareMaps(route(), candidate)
  assert.equal(after.exterior.p95, 8)
  assert.equal(after.exterior.fps, 200000 / 1902)
  assert.equal(after.exterior.passed, 0)
  assert.equal(after.firstPerson.passed, 1)
  assert.equal(after.all.fps, 400000 / 3504)
})
