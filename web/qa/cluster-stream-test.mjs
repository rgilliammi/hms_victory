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

// A slow change of heading exposed a spike every time a single new block
// forced a multi-megabyte index upload. Replay the writes themselves as
// well as checking that the CPU buffers describe the same lit triangles.
test('the sun changes only the newly visible blocks and keeps the crossing tail last', () => {
  const g = fixture()
  const stride = 9
  const select = clusterStream(g, 3, { depthOnly: true })
  const budget = { remaining: Infinity, indices: 0 }
  const start = select(at(-3, 21), null, null, budget)
  const gpu = start.index.array.slice()
  start.index.clearUpdateRanges()
  budget.indices = 0
  const next = select(at(0, 21), null, null, budget)
  assert.equal(next, start)
  assert(
    budget.indices > 0 && budget.indices <= 2 * stride,
    'one new block rewrote ' + budget.indices + ' indices'
  )
  for (const { start, count } of next.index.updateRanges)
    gpu.set(next.index.array.subarray(start, start + count), start)
  const actual = [...gpu.subarray(0, next.drawRange.count)]
  assert.deepEqual(actual.slice(-6), indices(g).slice(-6))
  assert.deepEqual(
    actual.sort((a, b) => a - b),
    indices(clusterStream(g, 3)(at(0, 21)))
  )
})

test('depth uploads match the ordered reference across skipped submissions and cuts', () => {
  for (const block of [1, 2, 3, 7, 16]) {
    const g = fixture(),
      original = indices(g)
    const depth = clusterStream(g, block, { depthOnly: true })
    const direct = clusterStream(g, block)
    let gpu
    for (let i = 0; i < 480; i++) {
      const view =
        i % 21 === 0
          ? at(0, 90)
          : i % 13 === 0
            ? at(200)
            : at(55 * Math.sin(i * 0.19), 12 + 11 * Math.sin(i * 0.08))
      const a = depth(view),
        b = direct(view)
      if (a === g || !a) {
        assert.equal(a, b)
        continue
      }
      const expected = indices(b)
      assert.equal(a.drawRange.count, expected.length)
      if (i % 5 === 0) continue
      const { index } = a
      if (!gpu) gpu = index.array.slice()
      for (const { start, count } of index.updateRanges) {
        assert(start >= 0 && count > 0 && start + count <= gpu.length)
        gpu.set(index.array.subarray(start, start + count), start)
      }
      index.clearUpdateRanges()
      const sorted = [...gpu.subarray(0, a.drawRange.count)]
      for (let j = 0; j < sorted.length; j += 3)
        assert(
          sorted[j] % 3 === 0 && sorted[j + 1] === sorted[j] + 1 && sorted[j + 2] === sorted[j] + 2,
          'split or reversed caster'
        )
      assert.deepEqual(
        sorted.sort((x, y) => x - y),
        expected
      )
    }
    assert.deepEqual(indices(g), original)
  }
})
