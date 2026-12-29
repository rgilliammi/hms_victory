import test from 'node:test'
import assert from 'node:assert/strict'
import { acrossSide } from '../src/sideSight.js'
import { sheer } from '../src/deckLevel.js'

test('Outer planking hides interior details, leaving both batteries and the entry port open', () => {
  for (const side of [-1, 1]) {
    const visible = (x, y) => !acrossSide({ x, y, z: side * 40 }, x, y, side * 2, 0.12, 0.1, 0.18)
    // Midway between lower and middle ports the opposite lamp is fully behind timber.
    assert(!visible(-1.3, 2.11))
    assert(!visible(5.5, 4.3))
    for (const [first, height] of [
      [-24.2, 1.8],
      [-22.5, 4],
      [-24.2, 6.16],
      [-22.5, 8.12],
    ]) {
      for (let i = 0; i < 15; i++) {
        const x = first + i * 3.4
        assert(visible(x, height + sheer(x)))
      }
    }
    assert(visible(3, 3.2))
    assert(visible(3, 4.8))
    assert(visible(26, 4))
    assert(visible(-26, 8))
    assert(visible(1, 9))
    assert(!acrossSide({ x: 2, y: 1, z: side * 7.95 }, 2, 1, 0, 0, 0, 0))
    assert(!acrossSide({ x: 2, y: 1, z: side * 72 }, 2, 1, side * 6.9, 0, 0, 0))
  }
})

test('Allow a projected corner, an oblique view and cached motion around an open port', () => {
  const p = { x: 3.7, y: 1.8, z: 64 }
  const occluded = (r, guard) => acrossSide(p, p.x, p.y, -5, r, 0.02, 0.18, guard)
  assert(occluded(0, 0))
  assert(!occluded(0.35, 0))
  assert(!occluded(0, 0.125))
  // Look from each rail towards a point well to one side of the aperture.
  // At the shell the ray passes through the middle of the lower port.
  for (const sign of [-1, 1]) {
    const eye = { x: 14, y: 2.55, z: sign * 28 }
    const t = (28 - 7.8) / (28 + 3)
    const x = eye.x + (3 - eye.x) / t
    const y = eye.y + (1.85 - eye.y) / t
    assert(!acrossSide(eye, x, y, -3 * sign, 0, 0, 0))
  }
})

test('Raised quarters leave the aftermost port and the full stern gallery clear', () => {
  for (const side of [-1, 1]) {
    const at = (x, y, r = 0.015) => acrossSide({ x, y, z: side * 40 }, x, y, 0, r, r, r)
    assert(at(-27.17, 9.69))
    assert(at(-26.52, 6.25))
    assert(!at(-25.9, 8.35 + sheer(-25.9)))
    assert(!at(-24.2, 6.1 + sheer(-24.2)))
    assert(!at(-27.17, 9.69, 1.05))
    assert(!at(-29.56, 9.64))
  }
})

test('The tapered shell hides both orlop books but preserves cutouts and close views', () => {
  for (const side of [-1, 1]) {
    const eye = { x: 1.934, y: 19.496, z: side * 145.36 }
    assert(acrossSide(eye, -6.35, -0.78, 3.35, 0.28, 0.05, 0.25))
    assert(acrossSide(eye, -18.1, -0.79, 0.1, 0.31, 0.05, 0.25))
    const at = (x, y, z, r = 0.01) => acrossSide({ x, y, z: side * 40 }, x, y, z * side, r, r, r)
    assert(!at(-19, -1, 4.62))
    assert(!at(14, -2.3, 2.7))
    assert(!at(-21, -1.6, 0))
    assert(!at(-25.9 + 0.47, 8.05 + sheer(-25.9), 0))
    assert(at(-25.9 + 0.57, 8.05 + sheer(-25.9), 0))
    assert(!at(18.3 + 0.55, 8.01 + sheer(18.3), 0))
  }
})
