import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { magazine } from '../src/magazine.js'

const ship = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))

test('the light screen clears the magazine passage and its lamp, with the uprights between kegs', () => {
  const bounds = []
  const { lamp, screen, underside } = magazine((type, g) => {
    assert(g.attributes.position.array.every(Number.isFinite))
    g.computeBoundingBox()
    bounds.push(g.boundingBox)
  }, ship.lamps)
  assert(underside - ship.decks.HOLD - 0.16 > 2.2)
  assert(screen - lamp[0] > 0.25)
  const uprights = []
  for (const b of bounds) {
    const { min, max } = b
    if (min.z < 0.47 && max.z > -0.47) assert(min.y >= underside - 0.001)
    assert(
      max.x < lamp[0] - 0.09 ||
        min.x > lamp[0] + 0.09 ||
        min.z > 0.09 ||
        max.z < -0.09 ||
        min.y > -2.71 ||
        max.y < -3.21
    )
    if (max.y - min.y > 2) uprights.push(b)
  }
  assert.equal(uprights.length, 8)
  for (const { min, max } of uprights)
    for (let i = 0; i < 7; i++) {
      const center = 15.9 + i * 0.52
      assert(max.x < center - 0.21 || min.x > center + 0.21)
    }
})
