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
    if (max.y - min.y > 2 && Math.abs(min.z) > 1) uprights.push(b)
  }
  assert.equal(uprights.length, 8)
  for (const { min, max } of uprights)
    for (let i = 0; i < 7; i++) {
      const center = 15.9 + i * 0.52
      assert(max.x < center - 0.21 || min.x > center + 0.21)
    }
})

test('all magazine seams have continuous backing and finish in a jamb', () => {
  const boards = []
  magazine((type, g) => {
    g.computeBoundingBox()
    boards.push({ type, b: g.boundingBox })
  }, ship.lamps)
  const laps = boards.filter(({ b }) => Math.abs(b.max.y - b.min.y - 0.018) < 0.001 && b.max.z - b.min.z > 1)
  assert.equal(laps.length, 20)
  for (const { b } of laps) {
    assert(
      boards.some(
        ({ b: q }) =>
          q.min.y < b.min.y &&
          q.max.y > b.max.y &&
          q.min.z < b.min.z &&
          q.max.z > b.max.z &&
          b.intersectsBox(q)
      )
    )
    assert(boards.some(({ type, b: q }) => type === 'wood' && q.max.y - q.min.y > 3 && b.intersectsBox(q)))
  }
})
