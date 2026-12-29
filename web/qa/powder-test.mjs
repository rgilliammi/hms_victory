import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three/webgpu'
import { aboardPowder } from '../src/aboardPowder.js'
import { makePowder } from '../src/powder.js'
import { advance, billows, capacity, discharge, shadeCloud } from '../src/powderMotion.js'

const v = (...xyz) => new Vector3(...xyz)
const shot = (wind = v(1, 0, -2)) => [v(3, 2, -9), v(0, 0, -1), v(2, 0, 0), wind, v(0, 1, 0), () => 0.5]
function load() {
  const list = []
  discharge(list, ...shot())
  return list
}

test('a powder train travels the same distance through a hitch and follows a changed wind', () => {
  const one = load(),
    many = load()
  assert.equal(one.length, billows + 1)
  advance(one, 0.75)
  for (let i = 0; i < 90; i++) advance(many, 1 / 120)
  for (const [i, q] of one.entries()) {
    assert.ok(q.center.distanceTo(many[i].center) < 1e-10)
    assert.ok(q.velocity.distanceTo(many[i].velocity) < 1e-10)
    assert.ok(q.density > 0 && q.radius > 0)
  }
  const last = one.at(-1)
  assert.ok(last.lock)
  assert.equal(last.center.x, 0)
  assert.ok(last.center.y > 1)
  assert.equal(last.center.z, 0)
  const was = one[0].center.clone()
  advance(one, 0)
  assert.ok(was.equals(one[0].center))
  one[0].wind.set(-8, 0, 0)
  advance(one, 1.5)
  assert.equal(one.length, billows)
  assert.ok(one[0].center.x < was.x)
  assert.equal(advance(one, 13.5), 0)
})

test('both full batteries can fire twice before the oldest smoke is retired', () => {
  const list = []
  for (let i = 0; i < 208; i++) discharge(list, ...shot())
  assert.equal(list.length, capacity)
  const oldest = list[0]
  discharge(list, ...shot())
  assert.equal(list.length, capacity)
  assert.ok(!list.includes(oldest))
  assert.equal(advance(list, 30), 0)
  const [p, d, s, w] = shot()
  discharge(list, p, d, s, w)
  assert.equal(list.length, billows)
  assert.ok(list.every((q) => !q.lock))
})

test('neighbouring parcels shade the far side only, independent of camera and list order', () => {
  const list = load()
  advance(list, 0.2)
  const [below, above, away] = list
  above.center.copy(below.center).y += 3
  away.center.copy(below.center).x += 20
  const local = list.at(-1)
  local.center.copy(above.center)
  const sweep = []
  for (const sign of [1, -1]) {
    shadeCloud([above, local, below, away], v(0, sign, 0), sweep)
    assert.equal(sweep.length, 3)
    assert.equal(away.target, 1)
    assert.equal((sign > 0 ? above : below).target, 1)
    assert.ok((sign > 0 ? below : above).target < 0.8)
  }
})

test('offscreen smoke costs no draw. Re-entry is ordered and the lock follows the deck', () => {
  const camera = new PerspectiveCamera(52, 1.65, 0.05, 500)
  camera.updateMatrixWorld()
  const m = makePowder(),
    g = m.geometry,
    world = new Matrix4().makeTranslation(0, -1, -4)
  assert.equal(g.instanceCount, 0)
  assert.equal(m.visible, false)
  m.shot(...shot())
  m.advance(0.16)
  m.prepare(camera, world)
  assert.equal(g.instanceCount, billows + 1)
  assert.equal(m.visible, true)
  const p = g.attributes.cloudBound,
    state = g.attributes.cloudState
  let distance = Infinity
  for (let i = 0; i < g.instanceCount; i++) {
    const q = v().fromBufferAttribute(p, i)
    assert.ok(q.lengthSq() < distance)
    distance = q.lengthSq()
  }
  assert.equal(p.getZ(billows), -4)
  assert.equal(state.getW(billows), -1)
  assert.equal(p.updateRanges[0].count, g.instanceCount * 4)
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  m.prepare(camera, world)
  assert.equal(g.instanceCount, 0)
  assert.equal(m.visible, false)
  camera.rotation.y = 0
  camera.updateMatrixWorld()
  m.prepare(camera, world.makeTranslation(0, -1, -5))
  assert.equal(p.getZ(billows), -5)
  assert.equal(m.visible, true)
  assert.equal(m.advance(15), 0)
  assert.equal(g.instanceCount, 0)
  assert.equal(m.visible, false)
})

test('gun flash and foam use finite projected areas and retire independently of plume visibility', () => {
  const m = makePowder(),
    camera = new PerspectiveCamera(60, 1.5, 0.05, 500)
  camera.updateMatrixWorld()
  const world = new Matrix4().makeTranslation(0, -1, -4)
  m.shot(...shot())
  m.advance(0.04)
  m.prepare(camera, world)
  assert.equal(m.marks.geometry.instanceCount, 2)
  assert.equal(m.marks.visible, true)
  m.advance(0.25)
  m.prepare(camera, world)
  assert.equal(m.marks.visible, false)
  m.advance(15)
  m.marks.strike(v(0, 0, -80), v(0, 0, -1))
  m.advance(0.5)
  m.prepare(camera, world)
  assert.equal(m.visible, false)
  assert.equal(m.marks.geometry.instanceCount, 1)
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  m.prepare(camera, world)
  assert.equal(m.marks.visible, false)
  camera.rotation.y = 0
  camera.updateMatrixWorld()
  m.prepare(camera, world)
  assert.equal(m.marks.visible, true)
  m.advance(2.5)
  assert.equal(m.marks.visible, false)
  assert.equal(m.marks.geometry.instanceCount, 0)
})

test('portable salvos share one bounded draw, keep older puffs and stop uploading at rest', () => {
  const m = aboardPowder({ day: { value: 1 }, photoGain: { value: 1 } })
  const [p, d, , , vent] = shot(),
    air = v(-3, 0, 4),
    eye = v(0, 1, 0)
  const state = m.geometry.attributes.fleck
  const trigger = () => m.shot(p, d, vent)
  assert.equal(m.visible, false)
  trigger()
  m.step(0.041, air, eye)
  assert.equal(m.geometry.instanceCount, 20)
  assert.equal(m.geometry.attributes.bound.updateRanges[0].count, 80)
  m.step(0.99, air, eye)
  assert.equal(m.geometry.instanceCount, 8)
  trigger()
  m.step(0.02, air, eye)
  assert.equal(m.geometry.instanceCount, 28)
  for (let i = 0; i < 300; i++) trigger()
  m.step(0.03, air, eye)
  assert.ok(m.geometry.instanceCount <= state.count)
  m.step(14, air, eye)
  assert.equal(m.visible, false)
  assert.equal(m.geometry.instanceCount, 0)
  const version = state.version
  m.step(0.02, air, eye)
  assert.equal(state.version, version)
})
