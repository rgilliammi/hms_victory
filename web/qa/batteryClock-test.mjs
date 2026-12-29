import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { batteryClock } from '../src/batteryClock.js'
import { movePacket, impactSpray } from '../src/sprayMotion.js'

const deck = 'MGD',
  guns = Array.from({ length: 52 }, (_, id) => ({ id, deck }))
test('a paused or partly closed gun deck holds a ripple without duplicates, impacts outlast an order', () => {
  const b = batteryClock()
  const fired = [],
    sea = []
  let thumps = 0,
    time = 40
  const tick = (dt = 0, open = true) => {
    time += dt
    b.step(
      time,
      open,
      (g) => {
        fired.push(g.id)
        b.strike(time + 1.4, g.id, 'east')
      },
      (id, dir) => sea.push([id, dir]),
      () => thumps++
    )
  }
  b.ports(time, () => 0.5)
  b.order(guns, time, true, () => 0)
  b.order(guns, time, true, () => 0)
  for (let i = 0; i < 120; i++) tick(0, false)
  assert.equal(thumps, 0)
  tick(1.71, false)
  assert.equal(thumps, 14)
  assert.deepEqual(fired, [])
  tick(0.01)
  assert.deepEqual(fired, [0])
  for (let i = 0; i < 120; i++) tick()
  assert.deepEqual(fired, [0])
  tick(0.19)
  assert.deepEqual(fired, [0, 1, 2, 3])
  b.cancel()
  tick(4, false)
  tick(4, true)
  assert.deepEqual(sea, [
    [0, 'east'],
    [1, 'east'],
    [2, 'east'],
    [3, 'east'],
  ])
  assert.deepEqual(fired, [0, 1, 2, 3])
})
test('a whole broadside survives slow frames and the open deck does not wait for a lid', () => {
  const b = batteryClock(),
    fired = []
  b.queue({ deck: 'FC', id: -1 }, 5)
  b.order(guns, 5, false, () => 0)
  b.step(5, false, (g) => fired.push(g.id))
  assert.deepEqual(fired, [-1])
  for (let i = 0; i <= 40; i++) b.step(5 + i * 0.1, true, (g) => fired.push(g.id))
  assert.deepEqual(fired, [-1, ...guns.map((g) => g.id)])
})
test('each hit throws a directional crown and falling beads which return to the point of entry level', () => {
  const at = new Vector3(31, 0.3, -78),
    d = new Vector3(1, 0, 0),
    air = new Vector3(0, 0, 5)
  const list = []
  impactSpray(
    at,
    d,
    air,
    (q) => list.push(q),
    () => 0.5
  )
  assert.ok(list.some((q) => q.k === 3))
  assert.ok(list.some((q) => q.k === 1))
  assert.ok(list.length * 52 < 1500)
  assert.ok(list.reduce((sum, q) => sum + q.v.x, 0) > list.length)
  for (const q of list) {
    const half = q.life / 2
    movePacket(q, half)
    assert.ok(Math.abs(q.v.y) < 1e-8)
    assert.ok(q.p.y > at.y)
    movePacket(q, half)
    assert.ok(Math.abs(q.p.y - at.y) < 1e-9)
  }
  assert.deepEqual(at.toArray(), [31, 0.3, -78])
})
test('wave spray, sparks and muzzle jets keep their motion and size at different frame rates', () => {
  function travel(wind, n) {
    const air = new Vector3(2, 0, 3)
    const q = {
      age: 0,
      p: new Vector3(),
      v: new Vector3(-7, 3, 10),
      size: 0.1,
      grow: 0.36,
      g: 9.81,
      drag: 2.7,
      ...(wind === 'jet' ? { wind: air } : wind === 'spray' ? { breeze: air } : {}),
    }
    for (let i = 0; i < n; i++) {
      q.age += 0.5 / n
      movePacket(q, 0.5 / n)
    }
    return q
  }
  for (const kind of ['jet', 'spray', 'spark']) {
    const a = travel(kind, 60),
      b = travel(kind, 5)
    assert.ok(a.p.distanceTo(b.p) < 1e-8)
    assert.ok(a.v.distanceTo(b.v) < 1e-8)
    assert.ok(Math.abs(a.size - b.size) < 1e-8)
  }
})
