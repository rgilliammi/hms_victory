import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three/webgpu'
import { pendantDraws } from '../src/pendantDraws.js'
function workshop() {
  const body = new T.Group()
  const finish = new T.MeshStandardNodeMaterial(),
    shell = new T.MeshBasicNodeMaterial({ transparent: true })
  const lamps = []
  for (let j = 0; j < 5; j++) {
    const hook = new T.Group()
    const obj = new T.Group()
    const pivot = new T.Vector3(j * 4, 2, 0)
    hook.position.copy(pivot)
    obj.position.copy(pivot).negate()
    hook.add(obj)
    const frame = new T.Mesh(new T.BoxGeometry(0.6, 1, 0.6).translate(j * 4, 1, 0), finish)
    const wax = new T.Mesh(new T.BoxGeometry(0.2, 0.5, 0.2).translate(j * 4, 0.8, 0).toNonIndexed(), finish)
    const glass = new T.Mesh(new T.BoxGeometry(0.22, 0.43, 0.25).translate(j * 4, 0.8, 0), shell)
    obj.add(frame, wax, glass)
    body.add(hook)
    lamps.push({ hook, obj, frame, wax, glass })
  }
  return { body, lamps }
}
const accepts = { intersectsBox: () => true }
const eye = new T.Vector3(0, 4, -3)
test('Swinging fittings keep distinct materials, pivots and inspection objects', () => {
  const { lamps, body } = workshop()
  const update = pendantDraws(body, lamps)
  const draws = body.children.filter((m) => m.userData.drawOnly)
  assert.equal(draws.length, 2)
  update(eye, false, () => false, accepts)
  for (const { frame, wax, glass } of lamps) {
    assert.equal(frame.layers.mask, 4)
    assert.equal(wax.layers.mask, 4)
    assert.equal(glass.layers.mask, 1)
  }
  for (const { geometry: g } of draws) {
    const ids = g.attributes.hookIndex.array
    assert.equal(g.drawRange.count, 36 * 5)
    for (let i = 0; i < 5; i++) {
      for (const corner of g.index.array.slice(i * 36, i * 36 + 36)) {
        assert.equal(ids[corner], i)
        assert.ok(Math.abs(g.attributes.position.getX(corner) - 4 * i) < 0.31)
      }
    }
  }
  const serial = draws.map((m) => m.geometry.index.version)
  lamps[1].hook.rotation.z = 0.31
  let pivot
  update(
    eye,
    false,
    (x, y) => {
      if (x > 3 && x < 5) pivot = { x, y }
      return false
    },
    accepts
  )
  assert.ok(Math.abs(pivot.x - 4 - Math.sin(0.31)) < 1e-5)
  assert.ok(Math.abs(pivot.y - 2 + Math.cos(0.31)) < 1e-5)
  assert.deepEqual(
    draws.map((m) => m.geometry.index.version),
    serial
  )
})
test('Only visible lantern frames reach the camera index list', () => {
  const { lamps, body } = workshop()
  const update = pendantDraws(body, lamps)
  const draws = body.children.filter((m) => m.userData.drawOnly)
  lamps[2].hook.visible = false
  lamps[3].obj.visible = false
  update(eye, false, (x) => x < 2, { intersectsBox: (box) => box.min.x < 14 })
  for (const { geometry: g } of draws) {
    assert.equal(g.drawRange.count, 36)
    for (const i of g.index.array.slice(0, 36)) assert.equal(g.attributes.hookIndex.getX(i), 1)
  }
  assert.deepEqual(
    lamps.map((l) => l.glass.layers.isEnabled(0)),
    [false, true, false, false, false]
  )
  update(eye, false, () => true, accepts)
  assert.ok(draws.every((m) => !m.visible))
  assert.ok(lamps.every((l) => !l.glass.layers.isEnabled(0)))
  update(eye, true, () => true, accepts)
  assert.ok(lamps.every((l) => l.glass.layers.isEnabled(0)))
  update(eye, false, () => false, accepts)
  assert.ok(draws.every((m) => m.visible && m.geometry.drawRange.count === 108))
  update(eye, true, () => false, accepts)
  assert.ok(draws.every((m) => !m.visible))
  assert.ok(lamps.every((l) => l.frame.layers.isEnabled(0) && l.wax.layers.isEnabled(0)))
  update(eye, false, () => false, accepts)
  assert.ok(lamps.every((l) => !l.frame.layers.isEnabled(0) && !l.wax.layers.isEnabled(0)))
  assert.ok(draws.every((m) => m.visible && m.geometry.drawRange.count === 108))
})

test('A flame that can move into view keeps the lantern and refractor', () => {
  const { lamps, body } = workshop()
  const fire = new T.Mesh(
    new T.BoxGeometry(0.02, 0.02, 0.02).translate(0.29, 1, 0),
    new T.MeshBasicNodeMaterial({ transparent: true })
  )
  const source = new Float32Array(fire.geometry.attributes.position.count * 4)
  for (let k = 3; k < source.length; k += 4) source[k] = 0.16
  fire.geometry.setAttribute('source', new T.BufferAttribute(source, 4))
  fire.material.positionNode = {}
  lamps[0].obj.add(fire)
  const update = pendantDraws(body, lamps)
  const inside = (edge) => update(eye, false, () => false, { intersectsBox: (b) => b.max.x > edge })
  inside(0.32)
  assert(fire.layers.isEnabled(0) && lamps[0].glass.layers.isEnabled(0))
  inside(0.36)
  assert(!fire.layers.isEnabled(0) && !lamps[0].glass.layers.isEnabled(0))
})
