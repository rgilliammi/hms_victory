import assert from 'node:assert/strict'
import test from 'node:test'
import { daylight } from '../src/atmos.js'

// Clear-sky fits from SERI TR-254-1703, in kilolux: the direct beam on a
// surface facing the sun and the sky's light on a level surface.
const beam = (h) => 127.5 * Math.exp(-0.21 / Math.sin(h))
const fromSky = (h) => 0.8 + 15.5 * Math.sqrt(Math.sin(h))
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

test('sun and sky light match measured clear-sky daylight', () => {
  for (const el of [15, 25, 40]) {
    const h = (el * Math.PI) / 180,
      { sun, sky } = daylight(el),
      direct = 127.5 * lum(sun),
      diffuse = 127.5 * lum(sky)
    assert.ok(Math.abs(direct / beam(h) - 1) < 0.12, `direct sun at ${el} degrees: ${direct.toFixed(1)} klx`)
    assert.ok(Math.abs(diffuse / fromSky(h) - 1) < 0.25, `sky at ${el} degrees: ${diffuse.toFixed(1)} klx`)
    // Sunlit level ground against its own shadow.
    const ratio = (direct * Math.sin(h)) / diffuse
    assert.ok(Math.abs(ratio / ((beam(h) * Math.sin(h)) / fromSky(h)) - 1) < 0.3, `ratio ${ratio.toFixed(2)}`)
  }
})

test('the low sun is dim and red', () => {
  const { sun } = daylight(3)
  assert.ok(127.5 * lum(sun) < 15)
  assert.ok(sun[0] > 2 * sun[1] && sun[1] > 4 * sun[2])
})
