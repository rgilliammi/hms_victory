import assert from 'node:assert/strict'
import test from 'node:test'
import { seaState, target } from './sea-state.mjs'
import { height, spec, spectrum } from '../src/spectrum.js'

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

test('swell adds its own variance without changing the wind sea', () => {
  const calm = seaState(13),
    swell = seaState(13, 1)
  // Nominally 0.067 m^2 per unit of the control squared. The blob is narrower
  // than one bin of the 397 m patch, so a few random bins set the real value.
  const added = swell.variance - calm.variance
  assert.ok(added > 0.067 / 3 && added < 0.067 * 3, `Swell added ${added} m^2`)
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
