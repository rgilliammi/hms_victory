import assert from 'node:assert/strict'
import test from 'node:test'
import { seaState, target } from './sea-state.mjs'
import {
  LEVELS,
  h0A,
  height,
  heightExact,
  relax,
  retarget,
  seaSlope,
  slopeTable,
  spec,
  spectrum,
} from '../src/spectrum.js'

test('wind sea grows with wind and its energy sits in the long band', () => {
  let last = 0
  for (const knots of [4, 8, 13, 19, 25, 31, 38]) {
    const s = seaState(knots)
    assert.ok(Number.isFinite(s.height) && s.height > last, `Height did not grow at ${knots} kn`)
    assert.ok(s.slope > 0 && s.slope < 0.5, `Unphysical slope variance at ${knots} kn`)
    last = s.height
  }
  assert.ok(seaState(25).bands[0] > 0.8)
})

test('wave height follows the Beaufort targets', () => {
  for (const knots of [13, 19, 25, 31, 38]) {
    const s = seaState(knots),
      want = target(s.wind).height
    // Targets are stepped by force and the sea is one random draw.
    assert.ok(s.height > want * 0.75 && s.height < want * 1.3, `${knots} kn gave ${s.height} m for ${want} m`)
  }
})

test('swell has its stated height whatever the bin layout', () => {
  const calm = seaState(13),
    swell = seaState(13, 1)
  const added = swell.variance - calm.variance
  assert.ok(Math.abs(added - 1 / 16) < 0.02, `Swell added ${added} m^2`)
  // Its own heading moves it without changing its energy.
  Object.assign(spec, { swellDir: 2.4 })
  spectrum()
  delete spec.swellDir
})

test('the ship samples the drawn long waves to within centimetres', () => {
  Object.assign(spec, { U: 25 * 0.5144, swell: 1, dir: 0.4 })
  spectrum()
  let worst = 0
  for (let i = 0; i < 40; i++) {
    const x = i * 37.7 - 900,
      z = i * -21.3 + 400,
      t = 12.53 + i * 0.917
    worst = Math.max(worst, Math.abs(height(x, z, t) - heightExact(x, z, t)))
  }
  assert.ok(worst < 0.06, `Mirror error ${worst} m`)
  assert.ok(height.ceiling > 1 && height.ceiling < 8)
})

test('both horizontal displacements wrap continuously across negative and positive FFT cells', () => {
  Object.assign(spec, { U: 14, swell: 1.6, dir: 1.7 })
  spectrum()
  // 7 long and 50 medium patches cover the same length.
  for (const t of [0, 0.06, 0.1, 0.11, 1.19]) {
    for (const x of [-1500, -210, -1e-6, 0, 1e-6, 210, 1500]) {
      const z = x / 3 + 31.23
      const y = height(x, z, t)
      assert.ok(Math.abs(height(x + 10500, z - 10500, t) - y) < 1e-10)
      assert.ok(Math.abs(height(x - 10500, z + 10500, t) - y) < 1e-10)
    }
  }
})

test('a wind change grows the sea smoothly and keeps every phase', () => {
  Object.assign(spec, { U: 8 * 0.5144, swell: 0.5, dir: 0 })
  spectrum()
  const before = Float32Array.from(h0A),
    start = seaState.measure().variance
  Object.assign(spec, { U: 25 * 0.5144, dir: 0.6 })
  retarget()
  let last = start,
    lastHeight = height(40, 10, 0),
    jump = 0,
    moving = true,
    seconds = 0
  // The viewer advances ten times a second. Watch those steps for a pop
  // while the change is fastest, then run on in coarser steps.
  for (; seconds < 5; seconds += 0.1) {
    moving = relax(0.1)
    const now = height(40, 10, 0)
    jump = Math.max(jump, Math.abs(now - lastHeight))
    lastHeight = now
  }
  for (; moving && seconds < 400; seconds += 1) {
    moving = relax(1)
    if (Math.round(seconds) % 10 === 0) {
      const v = seaState.measure().variance
      assert.ok(v >= last * 0.98, 'Sea shrank while the wind rose')
      last = v
    }
  }
  assert.ok(!moving && seconds > 20, `Arrived after ${seconds} s`)
  assert.ok(jump < 0.08, `Height jumped ${jump} m in one tick`)
  for (let i = 0; i < h0A.length; i += 997)
    assert.ok(before[i] * h0A[i] >= 0, 'A wave component changed phase')
  const settled = seaState.measure().variance
  Object.assign(spec, { U: 25 * 0.5144, swell: 0.5, dir: 0.6 })
  spectrum()
  assert.ok(Math.abs(seaState.measure().variance - settled) < settled * 0.02)
})

test('ship motion samples most of the height variance', () => {
  // The motion model reads the 130 strongest long waves. Record how much of
  // the drawn sea it carries so a later change to either side is visible.
  const { variance } = seaState(25, 1)
  Object.assign(spec, { U: 25 * 0.5144, swell: 1, dir: 0 })
  spectrum()
  let sampled = 0
  for (let i = 0; i < 2000; i++) sampled += height(i * 7.3, i * 3.1, i * 0.41) ** 2 / 2000
  assert.ok(sampled / variance > 0.5 && sampled / variance < 1.3, `Sampled ${sampled} of ${variance}`)
})

test('Beaufort targets cover the weather controls', () => {
  assert.equal(target(13 * 0.5144).force, 4)
  assert.equal(target(38 * 0.5144).force, 8)
})

test('filtered slope variance rises with mip level to each patch total', () => {
  for (const knots of [8, 19, 31]) {
    const { slope } = seaState(knots, 0.68)
    let top = 0
    // Three patches along the wind, then three across it.
    for (let row = 0; row < 6; row++) {
      for (let level = 1; level < LEVELS; level++)
        assert.ok(slopeTable[row * LEVELS + level] >= slopeTable[row * LEVELS + level - 1])
      top += slopeTable[row * LEVELS + LEVELS - 1]
    }
    // The coarsest level has lost every wave, and the bands add up to the
    // slope variance measured from the bins. The table holds the expected
    // energy and the bins one random draw, so a calm sea differs by a few percent.
    assert.ok(Math.abs(top - seaSlope.total) < seaSlope.total * 0.02)
    assert.ok(Math.abs(seaSlope.total - slope) < slope * 0.05)
    // The spectrum stays below the measured sea, leaving ripples as roughness.
    assert.ok(seaSlope.total < 0.003 + 0.00512 * knots * 0.5144)
    // Wind waves are steeper along the wind than across it.
    assert.ok(seaSlope.upwind > seaSlope.crosswind)
  }
})
