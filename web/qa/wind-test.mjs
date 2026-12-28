import assert from 'node:assert/strict'
import test from 'node:test'
import { carried, carry, gust } from '../src/wind.js'

test('gusts stay within bounds, average to the mean wind and vary smoothly', () => {
  let sum = 0,
    low = 9,
    high = 0,
    step = 0
  const n = 20000
  for (let i = 0; i < n; i++) {
    const x = (i % 200) * 37.3,
      z = ((i / 200) | 0) * 41.7,
      g = gust(x, z, 0.6)
    sum += g
    low = Math.min(low, g)
    high = Math.max(high, g)
    step = Math.max(step, Math.abs(gust(x + 1, z, 0.6) - g))
  }
  assert.ok(low >= 0.78 && high <= 1.22)
  assert.ok(high - low > 0.25)
  assert.ok(Math.abs(sum / n - 1) < 0.02)
  // No more than a few percent of wind speed per metre.
  assert.ok(step < 0.02)
})

test('the gust field travels downwind at the wind speed', () => {
  const direction = 1.1,
    before = gust(120, -40, direction)
  carry(10, direction, 8)
  assert.ok(Math.abs(Math.hypot(carried.x, carried.z) - 80) < 1e-9)
  const after = gust(120 + 80 * Math.cos(direction), -40 + 80 * Math.sin(direction), direction)
  assert.ok(Math.abs(after - before) < 1e-9)
})
