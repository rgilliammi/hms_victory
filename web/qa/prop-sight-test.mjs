import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { propSight } from '../src/propSight.js'
import { acrossSide } from '../src/sideSight.js'

test('Hiding the chart table from offshore preserves the sun, the held book and the section view', () => {
  const group = new T.Group()
  const volume = new T.Mesh(new T.BoxGeometry(0.48, 0.05, 0.25))
  volume.castShadow = true
  const page = new T.Mesh()
  volume.add(page)
  const liquid = new T.Mesh()
  liquid.material.positionNode = {}
  const mug = new T.Mesh()
  mug.layers.set(2)
  group.add(volume, liquid, mug)
  const update = propSight([{ group, half: new T.Vector3(0.24, 0.025, 0.125) }])
  group.position.set(-27.28, 9.69, 0)
  const eye = { x: -27.28, y: 9.69, z: 36 }
  const hidden = (...args) => acrossSide(eye, ...args)
  assert.equal(update(hidden, false), 2)
  assert(!page.layers.isEnabled(0))
  assert(volume.layers.isEnabled(2) && volume.visible && volume.castShadow)
  assert(liquid.layers.isEnabled(0))
  assert(!mug.layers.isEnabled(0))
  assert.equal(update(hidden, true), 0)
  assert(page.layers.isEnabled(0))
  assert(!mug.layers.isEnabled(0))
  assert.equal(update(hidden, false), 2)
  group.position.set(-25.9, 9.69, 0)
  assert.equal(update(hidden, false), 0)
  assert(page.layers.isEnabled(0))
  group.position.set(-26.81, 9.69, 0)
  group.rotation.y = 0.57
  group.scale.set(1.5, 1, 0.73)
  group.updateMatrixWorld(true)
  update((x, y, z, rx, ry, rz) => {
    const b = new T.Box3(new T.Vector3(x - rx, y - ry, z - rz), new T.Vector3(x + rx, y + ry, z + rz))
    const actual = volume.geometry.attributes.position
    for (let i = 0; i < actual.count; i++)
      assert(b.containsPoint(new T.Vector3().fromBufferAttribute(actual, i).applyMatrix4(volume.matrixWorld)))
    return false
  }, false)
})
