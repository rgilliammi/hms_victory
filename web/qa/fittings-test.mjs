import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { grateBars, fairShield } from '../src/bowJoinery.js'
import { swing, lampReturn } from '../src/hanging.js'

test('oppositely wound armorial faces share outward shading and continuous sky exposure', () => {
  const g = new T.BufferGeometry()
  const p = [],
    n = [],
    uv = []
  for (const sign of [1, -1]) {
    for (const [y, z] of [
      [0, 0],
      [0.05, 0],
      [0, 0.05],
    ]) {
      const d = 0.3 * Math.sqrt(1 - 0.86 * ((y / 0.84) ** 2 + (z / 0.6) ** 2))
      p.push(33.44 + d * Math.cos(0.1) - y * Math.sin(0.1), 9.62 + d * Math.sin(0.1) + y * Math.cos(0.1), z)
      n.push(sign, 0, 0)
      uv.push(sign > 0 ? 0.9 : 0.1, 1)
    }
  }
  for (const [k, v, m] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(v, m))
  g.setIndex([0, 1, 2, 3, 5, 4])
  assert.equal(fairShield(g), 6)
  assert.deepEqual([...g.index.array], [0, 1, 2, 3, 4, 5])
  for (const k of ['uv', 'normal']) {
    const data = g.attributes[k].array
    assert.deepEqual(data.slice(0, data.length / 2), data.slice(data.length / 2))
  }
})
test('deep open grating leaves both stairs clear', () => {
  let across = 0,
    along = 0
  grateBars((a, b, width, depth) => {
    assert(depth >= 0.08 && width < 0.15 && Number.isFinite(a.distanceTo(b)))
    if (a.x === b.x) across++
    else along++
    if (Math.min(a.x, b.x) < 26.32)
      for (const z of [-3.15, 3.15])
        assert(
          Math.max(a.z, b.z) + width / 2 < z - 0.34 || Math.min(a.z, b.z) - width / 2 > z + 0.34,
          'Grating enters a roundhouse'
        )
    if (Math.min(a.x, b.x) < 26.88)
      for (const z of [-1.48, 1.48])
        assert(Math.max(a.z, b.z) + width / 2 < z - 0.39 || Math.min(a.z, b.z) - width / 2 > z + 0.39)
  })
  assert(across > 44 && along > 300)
})
test('pendant swings away from contact, settles, and clears a low visitor', () => {
  const a = { hook: new T.Group(), x: 0, y: 1.35, z: 0 }
  a.hook.position.y = 1.78
  const visitor = { p: { x: -0.1, y: 0, z: 0.1 }, eye: 0.8 }
  const tick = (v) => swing(a, 1 / 60, { x: 0, z: 0 }, v)
  tick(visitor)
  assert.equal(a.pitch, 0)
  visitor.eye = 1.57
  for (let i = 0; i < 16; i++) tick(visitor)
  assert(a.pitch > 0.1 && a.roll > 0.1)
  for (let i = 0; i < 300; i++) tick(null)
  assert(Math.abs(a.pitch) + Math.abs(a.roll) < 0.002)
})
test('lamp return falls off locally without contaminating directional light or shadow layers', () => {
  const width = 20,
    height = 20,
    data = new Uint8Array(4 * width * height * 484)
  const field = { image: { width, height, data } }
  lampReturn(field, [[-30.9, -4.9, -5.9]])
  const at = (x) => 4 * (390 * width * height + 10 * width + x) + 3
  assert(data[at(10)] > data[at(14)] && data[at(14)] > 0)
  assert.equal(data[at(18)], 0)
  assert(data.every((v, i) => !v || (i % 4 === 3 && i >= 380 * 1600 && i < 480 * 1600)))
})
