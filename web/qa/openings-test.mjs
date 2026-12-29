import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import * as T from 'three/webgpu'
import { deckY } from '../src/deckLevel.js'
import { Walker } from '../src/walk.js'
import { openTimber } from '../src/openTimber.js'
import { doors } from '../src/thresholds.js'
import { beds, bedY } from '../src/capstanBeds.js'

const field = gunzipSync(readFileSync(new URL('../public/ship/passages.vox', import.meta.url)))
function walk() {
  return new Walker(Uint8Array.from(field))
}
function move(w, n, x, z) {
  const from = { ...w.p }
  for (let i = 0; i < n; i++) {
    const old = { ...w.p }
    w.step(1 / 60, x, z, false)
    assert(!w.air && !w.outside(), 'No jumping or recovery on the route')
    assert(Math.abs(w.p.y - old.y) <= 0.32, 'Unexpected vertical step')
    assert(Math.hypot(w.p.x - old.x, w.p.z - old.z) < 0.04, 'Relocation during a walk')
  }
  return Math.hypot(w.p.x - from.x, w.p.z - from.z)
}

test('walk from below the forecastle out onto both head gratings and back', () => {
  for (const z of doors) {
    const w = walk()
    assert(w.put(23.38, deckY(23.38, 5.1, z), z))
    assert(Math.abs(w.p.x - 23.38) < 0.03 && Math.abs(w.p.z - z) < 0.04)
    assert(move(w, 193, 1.31, 0) > 4)
    assert(w.p.x > 27.28 && w.p.y > 6.93 && w.p.y < 7.22)
    assert(move(w, 193, -1.31, 0) > 3.98)
    assert(w.p.x < 23.6 && Math.abs(w.p.z - z) < 0.04)
    assert(w.at(25.635, 7.31, z + 0.473) && w.at(25.635, 7.31, z - 0.473), 'Must keep the jambs')
    assert(w.at(25.63, 7.99, z), 'Keep a lintel above each opening')
    assert(!w.at(25.636, 7.41, z), 'A visible door cannot be backed by a wall')
  }
})

test('step through both galley entrances and up to the dresser without walking into it', () => {
  for (const s of [-1, 1]) {
    const w = walk()
    assert(w.put(17.16, deckY(17.16, 2.9, s * 2.21), s * 2.21))
    assert(move(w, 54, 0, -s * 1.2) > 0.93)
    assert(move(w, 29, -1, 0) > 0.382)
    assert(move(w, 98, 0, -s) > 1.529)
    assert(w.p.z * s < 0, 'Cannot reach the centre of the counter')
    assert(w.at(15.78, 4.6, 0), 'Screen')
    assert(w.at(16.27, 4.08, 0), 'Dresser')
    assert(w.at(18.34, 4.28, 0), 'Stove')
  }
})

test('both capstans sit in solid bearings surrounded by walkable grating', () => {
  const w = walk()
  for (const [x, a, b] of beds) {
    assert(w.at(x, bedY(x, x) + 0.83, 0))
    for (const u of [a / 2, b / 2])
      for (const z of [-0.67, 0.67]) {
        const y = bedY(x, x + u)
        assert(w.at(x + u, y - 0.037, z))
        assert(!w.at(x + u, y + 0.093, z), 'No phantom obstacle on the grate')
      }
  }
})

test('openings clip through crossed triangles while preserving the shading attributes', () => {
  const g = new T.PlaneGeometry(5, 3)
  const grey = new T.Uint8BufferAttribute(
    Array.from({ length: 12 }, () => 184),
    3,
    true
  )
  g.setAttribute('color', grey)
  const cut = openTimber(g, [
    [
      [-1.5, -0.83, -0.1],
      [-0.55, 0.76, 0.1],
    ],
    [
      [0.66, -0.55, -0.1],
      [1.326, 0.71, 0.1],
    ],
  ])
  assert(cut > 0)
  const shape = new T.Mesh(g, new T.MeshBasicMaterial())
  const ray = new T.Raycaster()
  for (let y = -1.487; y < 1.5; y += 0.061)
    for (let x = -2.46; x < 2.5; x += 0.068) {
      ray.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1))
      const hit = ray.intersectObject(shape)[0]
      const hole =
        (x > -1.5 && x < -0.55 && y > -0.83 && y < 0.76) || (x > 0.66 && x < 1.326 && y > -0.55 && y < 0.71)
      assert.equal(!!hit, !hole)
      if (hit) {
        assert(Math.abs(hit.uv.x - (x + 2.5) / 5) < 1e-5)
        assert(Math.abs(hit.uv.y - (y + 1.5) / 3) < 1e-5)
        assert.equal(g.attributes.color.getX(hit.face.a), 184 / 255)
      }
    }
})

test('an empty cut keeps its original index and does not reallocate the planks', () => {
  const g = new T.PlaneGeometry(4, 2, 11, 9)
  const {
    index,
    attributes: { position },
  } = g
  assert.equal(
    openTimber(g, [
      [
        [3, -1, -1],
        [4, 1, 1],
      ],
    ]),
    0
  )
  assert.equal(g.index, index)
  assert.equal(g.attributes.position, position)
})

test('a sloping bore and an adjacent hatch preserve interpolants and both sides of the edge', () => {
  const g = new T.PlaneGeometry(5, 3, 8, 11)
  const turns = [1, -1].flatMap((s) => [
    [s, s, 0, -0.87],
    [s, -s, 0, -0.87],
  ])
  openTimber(g, [
    [[-1, -1, -0.1], [1, 1, 0.1], turns],
    [
      [1.1, -0.64, -0.1],
      [1.4, 0.68, 0.1],
    ],
  ])
  const shape = new T.Mesh(g, new T.MeshBasicMaterial())
  const ray = new T.Raycaster()
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= 6; j++) {
      const x = (i + 0.03) * 0.21,
        y = (j - 0.07) * 0.18
      ray.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1))
      const hit = ray.intersectObject(shape)[0]
      const through = Math.abs(x) + Math.abs(y) < 0.87 || (x >= 1.1 && x <= 1.4 && y >= -0.64 && y <= 0.68)
      assert.equal(!hit, through)
      if (hit) assert(Math.abs(hit.uv.x - (x + 2.5) / 5) < 1e-5 && Math.abs(hit.uv.y - (y + 1.5) / 3) < 1e-5)
    }
})
