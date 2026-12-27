import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Vector2, Vector4 } from 'three'
import { condition, hullElevation, speeds } from '../src/kelvin.js'
const atlas = gunzipSync(readFileSync(new URL('../public/ship/kelvin.bin', import.meta.url)))
const layer = new Vector2(),
  weights = new Vector4()
function h(x, z, speed = 6.5, roll = 0, sink = 0, trim = 0) {
  condition(speed * 0.514444, roll, sink, trim, layer, weights)
  return hullElevation(atlas, x, z, layer, weights)
}
test('tow field spans every speed and has a continuous idle transition', () => {
  assert.equal(atlas.length, 512 * 256 * speeds.length * 4)
  for (const speed of [0, ...speeds]) {
    assert.ok(Math.abs(h(27, 2, speed + 0.0001) - h(27, 2, speed - 0.0001)) < 0.001)
  }
  assert.equal(h(27, 2, 0), 0)
  assert.equal(h(-30, 3, -1), 0)
  assert.equal(h(28, 2, 13), h(28, 2, 12))
})
test('6.5 knot tow raises both cheeks, leaves troughs and a transverse wave train', () => {
  const track = Array.from({ length: 100 }, (_, i) => h(-33 - i / 4, 0))
  assert.ok(h(26, 3) > 0.2 && h(26, 3) < 0.72)
  assert.ok(Math.min(...track) < -0.12 && Math.max(...track) > 0.12)
  const crossings = track.flatMap((x, i) => (x > 0 && track[i - 1] <= 0 ? [i / 4] : []))
  assert.ok(crossings.length >= 3)
  const lambda = (2 * Math.PI * (6.5 * 0.514444) ** 2) / 9.81
  assert.ok(Math.abs((crossings.at(-1) - crossings[0]) / (crossings.length - 1) - lambda) < 1.2)
  for (let x = -25; x < 28; x++) assert.ok(Math.abs(h(x, -9, 6.5, -0.07) - h(x, 9, 6.5, 0.07)) < 0.02)
  assert.notEqual(h(25, 5, 6.5, 0, 0.35), h(25, 5))
})
