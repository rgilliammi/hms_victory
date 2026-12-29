import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BufferAttribute, BufferGeometry } from 'three'
import { components, releaseWelds } from '../src/components.js'

// Split normals give each face its own seam vertex. The Z coordinate
// at the join differs slightly but still quantises to the same key.
function twoFaces(n) {
  const data = new Float32Array(n * 3)
  data.set([0, 2, 0, 1, 2, 0, 0, 2, 2, 0, 2, 0.00003, -2, 2, 0, -2, 3, -2])
  const colors = new Float32Array(n * 3)
  colors[9] = 1
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(data, 3))
  g.setAttribute('color', new BufferAttribute(colors, 3))
  g.setIndex([0, 1, 2, 3, 4, 5])
  return g
}
test('welds follow changed faces, colours and unannounced in-place moves', () => {
  const big = twoFaces(26000),
    small = twoFaces(9)
  function compare(f) {
    const result = components(big, f)
    assert.deepEqual(result, components(small, f))
    return result.map((v) => v.faces)
  }
  assert.deepEqual(compare(), [[0, 3]])
  assert.deepEqual(
    compare((r) => r === 1),
    [[3]]
  )
  for (const g of [big, small]) {
    g.attributes.color.setX(0, 1)
    g.setIndex([3, 4, 5, 0, 1, 2])
  }
  assert.deepEqual(
    compare((r) => r === 1),
    [[0, 3]]
  )
  for (const g of [big, small]) g.attributes.position.setZ(3, 0.00006)
  assert.deepEqual(compare(), [[0], [3]])
  for (const g of [big, small]) g.attributes.position.setZ(3, 0)
  assert.deepEqual(compare(), [[0, 3]])
  releaseWelds()
  assert.deepEqual(compare(), [[0, 3]])
})
