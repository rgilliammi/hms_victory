import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  stations,
  sprayBand,
  hullWidth,
  wakeRates,
  SternTrack,
  impactRate,
  sprayLaunch,
  patchStep,
  waterMark,
} from '../src/wake.js'

test('Spray spans the entire bow with a continuous measured contact line', () => {
  const bytes = readFileSync(new URL('../public/ship/hull.bin', import.meta.url))
  const grid = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
  for (const [i, x] of stations.entries()) {
    const [lo, hi] = sprayBand(i)
    assert(lo < x && x < hi)
    if (i) assert.equal(hi, sprayBand(i - 1)[0])
    for (let j = 0; j <= 25; j++) {
      const p = lo + ((hi - lo) * j) / 25
      const beam = hullWidth(grid, p, 0)
      assert(beam > 0 && beam < 9)
      assert(Math.abs(beam - hullWidth(grid, p + 0.0001, 0)) < 0.01)
    }
  }
})
test('chop disperses bubbles faster while retaining a longer trail than foam', () => {
  for (const near of [true, false]) {
    const [, , calm] = wakeRates(0.1, near, 0)
    const [, foam, bubbles] = wakeRates(0.1, near, 1.5)
    assert(calm > bubbles && bubbles > foam)
    assert(bubbles ** 200 > 0.32 && bubbles ** 200 < 0.5)
  }
})
test('pressure patch respects 2D CFL and limits catch-up', () => {
  for (const hz of [1, 10, 20, 24, 30, 60, 120, 144]) {
    const [count, t, diff, grad] = patchStep(1 / hz, 0.375)
    assert(count >= 1 && count <= 2)
    assert(Math.abs(count * t - Math.min(0.1, 1 / hz)) < 1e-9)
    assert(diff * 4 <= 1 && Math.abs(diff - grad * 3.2) < 1e-10)
  }
  assert.deepEqual(patchStep(0, 0.375), [1, 0, 0, 0])
})
test('stains wet instantly, pause exactly and drain independently of frame rate', () => {
  assert.equal(waterMark(0.1, 1, 0.01), 1)
  assert.equal(waterMark(0.1, 1, 0), 0.1)
  for (const hz of [10, 30, 144]) {
    let level = 1
    for (let i = 0; i < hz * 7; i++) level = waterMark(level, 0, 1 / hz)
    assert(Math.abs(level - Math.exp(-1)) < 1e-10)
  }
})
test('foam is bounded and frame-rate independent at a fixed source', () => {
  for (const near of [true, false]) {
    const values = [30, 60, 120].map((hz) => {
      let surface = 0,
        air = 0
      const [d, f, b, k] = wakeRates(1 / hz, near)
      assert(d >= 0 && d * 4 <= 1)
      for (let i = 0; i < 6 * hz; i++) {
        surface *= f
        air *= b
        if (i < hz) {
          surface += (1 - surface) * k
          air += (1 - air) * k
        }
      }
      assert(surface > 0 && surface < air && air < 1)
      return surface
    })
    assert(Math.max(...values) / Math.min(...values) < 1.05)
    const [d, f, b, k] = wakeRates(0, near)
    assert(d === 0 && k === 0 && f === 1 && b === 1)
    assert(wakeRates(0.1, near)[0] * 4 <= 1)
  }
})
test('spray stops at rest and when clear of water and responds to rising waves', () => {
  assert.equal(sprayLaunch(4, -1), sprayLaunch(4, 0))
  assert(sprayLaunch(4, 1) > sprayLaunch(4, 0))
  assert.equal(sprayLaunch(8, 19), 4.9)
  assert.equal(impactRate(0, 3, 0.2), 0)
  assert.equal(impactRate(5, 3, -1), 0)
  assert(impactRate(4, 1, 0) > impactRate(4, -1, 0))
  assert.equal(impactRate(8, 19, 1), 45)
})
test('stern history stays behind through a turn and clears after a relocation', () => {
  const t = new SternTrack()
  for (let i = 0; i < 150; i++) assert.deepEqual(t.update(i, 0, 0), [0, 0, 0])
  assert(t.points.length <= 100)
  const offset = t.update(150, 0, 0.04)
  assert(offset.every((x) => x < 0))
  assert.deepEqual(t.update(600, 400, 0.53), [0, 0, 0])
})
test('track offsets agree for the same turn at different frame rates', () => {
  const sample = (hz) => {
    const t = new SternTrack()
    let offsets
    for (let i = 0; i <= 30 * hz; i++) {
      const a = (i / hz) * 0.02
      offsets = t.update(180 * Math.sin(a), 180 * (Math.cos(a) - 1), a)
    }
    return offsets
  }
  const a = sample(30),
    b = sample(120)
  assert(a.every((v, i) => Math.abs(v - b[i]) < 0.05))
})
