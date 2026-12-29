import assert from 'node:assert/strict'
import { test } from 'node:test'
import { watchFailures } from './watch-quality.mjs'

test('The stationary watch flags both the interior and exterior bursts missed by the moving sweep', () => {
  const view = (peak, pose = {}) => ({ pose, records: [{}, { peak: null }, { peak }] })
  const normal = {
    lower: view({ unknown: 34, ocean: 4, core: 1 }),
    outside: view({ unknown: 389, ocean: 16, droplets: 2, low: 2 }, { view: 'headwork' }),
  }
  assert.deepEqual(watchFailures(normal), [])
  const bad = watchFailures({
    ...normal,
    upper: view({ frame: 12, x: 471, y: 284, unknown: 9168 }),
    bow: view({ frame: 122, x: 374, y: 459, unknown: 1771 }, { view: 'headwork' }),
    beam: view({ frame: 116, x: 845, y: 480, unknown: 3583 }, { view: 'beam' }),
    hold: view({ ocean: 1, low: 1 }),
    cabin: view({ droplets: 1 }),
    seams: view({ core: 75, unknown: 80 }),
  })
  assert.equal(bad.length, 6)
  assert.match(bad[0], /upper frame 12 at \(471,284\)/)
})
