import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Matrix4, Frustum, BufferGeometry, Float32BufferAttribute } from 'three/webgpu'
import { clusterStream, casterVolume } from '../src/clusterStream.js'

const at = (x, width = 2) =>
  new Frustum().setFromProjectionMatrix(new Matrix4().makeOrthographic(x - width, x + width, 3, -3, 0.1, 40))
function fixture() {
  const g = new BufferGeometry()
  const points = []
  for (let i = -60; i <= 60; i++) {
    points.push(i, 0, -3, i + 0.3, 0.1, -3, i, 0.7, -3)
  }
  // The centroid is off-screen but the triangle crosses the entire view.
  points.push(-55, 1, -4, 55, 1, -4, 50, 2, -4)
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i))
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
const indices = (g) => (g ? Array.from(g.index.array.subarray(0, g.drawRange.count)) : [])
const open = () => false
test('camera compaction keeps original face order, partial tail blocks and crossing faces', () => {
  const g = fixture(),
    original = indices(g),
    select = clusterStream(g, 3),
    eye = new Vector3()
  const frame = select(at(0), eye, open),
    ids = indices(frame)
  assert.ok(ids.length < original.length * 0.2)
  assert.equal(ids.length % 3, 0)
  assert.deepEqual(ids.slice(-3), original.slice(-3))
  assert.deepEqual(
    ids,
    ids.slice().sort((a, b) => a - b)
  )
  assert.equal(frame.attributes.position, g.attributes.position)
  assert.equal(select(at(200), eye, open), null)
  assert.equal(select(at(0, 90), eye, open), g)
  assert.deepEqual(indices(select(at(0), eye, open)), ids)
  assert.deepEqual(indices(g), original)
})
test('small motion reuses GPU indices, budget exhaustion never exposes a stale crop', () => {
  const g = fixture(),
    select = clusterStream(g, 1),
    eye = new Vector3()
  const first = select(at(0), eye, open)
  const version = first.index.version
  const near = select(at(0.01), eye, open)
  assert.equal(first, near)
  assert.equal(near.index.version, version)
  assert.equal(select(at(18), eye, open, { remaining: 0 }), g)
  for (let j = 0; j < 600; j++) {
    const x = 35 * Math.sin(j * 0.008),
      frustum = at(x)
    const chosen = new Set(indices(select(frustum, eye, open)))
    for (let i = 0; i <= 120; i++) {
      if (i - 60 + 0.3 >= x - 2 && i - 60 <= x + 2) assert.ok(chosen.has(i * 3))
    }
  }
})
test('the sun volume retains off-camera casters for all sampled visible receivers', () => {
  const volume = new Frustum(),
    view = at(0),
    dir = new Vector3()
  for (let j = 0; j < 80; j++) {
    dir.set(Math.sin(j), 0.33, Math.cos(j)).normalize()
    casterVolume(volume, view, dir)
    for (const x of [-2, 0, 2])
      for (const z of [-39, -3, -0.1])
        for (const t of [0, 1, 25, 120]) {
          const caster = new Vector3(x, 1, z).addScaledVector(dir, t)
          assert.ok(volume.containsPoint(caster))
        }
  }
  const select = clusterStream(fixture(), 2)
  casterVolume(volume, view, dir.set(1, 0, 0))
  const visible = indices(select(volume, null, null))
  assert.ok(visible.includes(300))
  assert.ok(!visible.includes(0))
  assert.ok(!view.containsPoint(new Vector3(40, 0, -3)))
})
