import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { deckY } from '../src/deckLevel.js'
import { deckPlan, acrossDeck, registerOpenings } from '../src/deckSight.js'
import { openPlanks } from '../src/openTimber.js'
import { cargoHold } from '../src/hold.js'
import { hatches } from '../src/hatches.js'
import { mastWays, beds } from '../src/capstanBeds.js'
import { skylights } from '../src/pantry.js'

// Use the same cutting operation as the ship. Independent, small sheets stand
// in for the very large roof and floor meshes.
function sheets(h) {
  const body = new T.Group()
  const M = { deck: new T.MeshBasicMaterial() }
  const sheet = (name, down) => {
    const g = new T.PlaneGeometry(56, 12, 28, 6).rotateX(-Math.PI / 2).translate(0, h - down, 0)
    const o = new T.Mesh(g, M.deck)
    o.name = name
    return o
  }
  body.add(sheet('Planking soffit and hatch reveals', 0.064))
  return {
    body,
    M,
    node: { Static_inside: { children: [sheet('Deck', 0)] }, Static_outside: { children: [] } },
  }
}
function vertical(plan, level, x, z, r = 0.004) {
  const slab = plan.find((d) => d.h === level)
  const up = slab.high + 0.36,
    down = slab.low - 0.36
  const shot = (y, Y) => acrossDeck(plan, { x, y, z }, x, Y, z, r, r, r)
  assert.equal(shot(up, down), shot(down, up))
  return shot(up, down)
}
test('Fitted ventilation cuts survive deck culling in both directions', () => {
  const cases = [
    ...hatches.map(([x, h, w, d]) => [x, h, 0, w, d]),
    ...mastWays.map(({ x, deck, w, d }) => [x, deck, 0, w, d]),
    ...beds.map(([x]) => [x - 1.1, 2.9, 0, 0.48, 0.65]),
    ...skylights.map(([x, z, w, d]) => [x, 5.1, z, w, d]),
  ]
  let changed = 0
  for (const [x, h, z, w, d] of cases) {
    const y = deckY(x, h, z),
      ship = sheets(y),
      plan = deckPlan(ship.body)
    if (vertical(plan, h, x, z)) changed++
    openPlanks(ship, [
      [
        [x - w / 2, y - 0.25, z - d / 2],
        [x + w / 2, y + 0.2, z + d / 2],
      ],
    ])
    for (const side of [-0.49, 0, 0.49])
      assert.equal(vertical(plan, h, x + side * w, z + side * d), false, [x, h, z].join('/'))
    assert.equal(vertical(plan, h, 2, 3), h !== 7.25)
  }
  assert(changed >= 8)
})
test('The taper and old hatch trunks stay clear, including a grazing footprint', () => {
  const plan = deckPlan({})
  assert(!vertical(plan, -1.75, -23, 3.4))
  assert(vertical(plan, -1.75, -9, 4.68))
  for (const { h } of plan) {
    assert.equal(vertical(plan, h, -8.1, 0), false)
    if (h < 7) assert.equal(vertical(plan, h, 14.5, 0.86), false)
  }
  assert(vertical(plan, 2.9, -5.55, 0))
  assert(!vertical(plan, 2.9, -5.55, 0, 1.35))
})
test('A new through hatch also wakes the right cargo in a narrow camera cone', () => {
  const ship = new T.Group()
  const h = cargoHold(ship, true)
  let called = 0
  h.add(() => called++)
  h.seal()
  // The hold is sealed before cutting the upper decks, so read the
  // finished set of openings at the visibility pass, not at seal().
  const x = 1.86,
    z = -2.52
  const camera = new T.PerspectiveCamera(2, 1, 0.01, 80)
  camera.position.set(x, 10, z)
  camera.lookAt(x, -6, z)
  camera.updateMatrixWorld()
  const f = new T.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  )
  const control = cargoHold(new T.Group(), true)
  control.seal()
  assert(!control.step(camera.position, false, f))
  for (const y of [-1.75, 0.62, 2.9, 5.1])
    registerOpenings(ship, [
      [
        [x - 0.21, y - 0.1, z - 0.21],
        [x + 0.21, y + 0.32, z + 0.21],
      ],
    ])
  assert(h.step(camera.position, false, f))
  assert.equal(called, 1)
})

test('After decks follow the sheer without hiding a view through the glazed skylight', () => {
  const body = {}
  const plan = deckPlan(body)
  const sight = (x, z, r = 0.01) => acrossDeck(plan, { x, y: 15, z }, x, 9.7, z, r, r, r)
  assert(sight(-26.7, 0))
  assert(sight(-24.5, 0))
  registerOpenings(body, [
    [
      [-25.885, 10.606, -0.89],
      [-23.115, 11.114, 0.89],
    ],
  ])
  assert(!sight(-24.5, 0))
  assert(!sight(-26.3, 0, 0.52))
  assert(sight(-26.7, 0))
  assert(!sight(-26.7, 5.8))
  assert(!sight(-16.6, 0))
})
