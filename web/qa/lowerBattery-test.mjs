import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import * as T from 'three'
import { workshop } from '../src/battery.js'
import { deckY } from '../src/deckLevel.js'
import { layCable } from '../src/joinery.js'
import { companionways } from '../src/ladders.js'
import { lowerBattery } from '../src/lowerBattery.js'
import { Walker } from '../src/walk.js'

const source = (name) => readFileSync(new URL('../public/ship/' + name, import.meta.url))
const J = JSON.parse(source('ship.json'))
const M = { cloth: new T.MeshBasicMaterial(), metal: new T.MeshBasicMaterial() }
const body = new T.Group()
const F = source('ropes.bin')
layCable(new Float32Array(F.buffer, F.byteOffset, F.length / 4), body, M)
const cables = body.children.slice()
const original = cables.map((m) => m.geometry.attributes.position.array.slice())

// Use the same split-corner spheres as survey, plus a second deck and a
// nearby unrelated fitting in the same metal batch.
const kit = workshop()
const rows = []
for (const s of [-1, 1]) {
  for (const level of [J.decks.LGD, J.decks.MGD]) {
    for (const [a, b, z] of [
      [-9.36, -7.15, 1.095],
      [4.04, 7.12, 1.31],
    ]) {
      const n = Math.floor((b - a) / 0.184)
      for (let i = 0; i < n; i++) {
        const x = a + ((i + 0.5) * (b - a)) / n,
          y = deckY(x, level, z)
        const shot = new T.SphereGeometry(0.074, 24, 16).translate(x, y + 0.134, s * z)
        kit.part('metal', shot, [0.032, 0.032, 0.034], 0.34, 0.64, 0.045)
        rows.push({ x, level, z: s * z })
      }
    }
  }
}
kit.part('metal', new T.BoxGeometry(0.01, 0.01, 0.01).translate(4.11, 0.96, -1.31), [0.032, 0.032, 0.034])
const shot = new T.Mesh(kit.finish()[0][1], M.metal)
shot.userData.decorative = true
const prior = shot.geometry.attributes.position.array.slice()
body.add(shot)
const added = []
function add(type, geo) {
  geo.computeBoundingBox()
  added.push({ type, geo })
}
const board = new T.BoxGeometry(0.14, 1, 10).translate(23.4, 1.8, 0)
M.wood = new T.MeshBasicMaterial()
const node = { Static_inside: { children: [{ material: M.wood, geometry: board }] } }
const stats = lowerBattery({ body, node, M, J, deckY, add })
test('each cable has a framed opening at the manger', () => {
  assert(board.index.count > 36)
  assert.equal(
    added.filter(
      ({ type, geo }) =>
        type === 'wood' && Math.abs(geo.boundingBox.getCenter(new T.Vector3()).x - 23.4) < 0.001
    ).length,
    8
  )
})

test('the two cables clear the main coaming without moving the tiers', () => {
  assert.equal(stats.cables, 2)
  let gap = Infinity
  const lip = deckY(5.6, 0.62) + 0.2
  function check(g) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      if (x > 7.42 && y > 0) assert(y >= deckY(x, 0.62, z) - 0.001)
      for (const [cx, base] of [
        [16.3, 1.707],
        [18.5, 1.796],
      ]) {
        if (Math.abs(x - cx) < 0.17) assert(y < base || y > base + 0.361, 'cable passes through a crosspiece')
        if (Math.abs(x - cx - 0.3) < 0.21 && y > 1) assert(Math.abs(z) > 1.41, 'cable rubs an upright')
      }
      const d = Math.max(Math.abs(x - 7.27) - 0.07, y - lip, lip - 0.36 - y, Math.abs(z) - 1.2)
      gap = Math.min(gap, d)
    }
  }
  for (const [i, m] of cables.entries()) {
    const { position: p, color, uv1 } = m.geometry.attributes
    const { n, k } = m.userData.cableGrid
    assert.equal(m.geometry.index.count, 6 * (n * k + k - 2))
    if (m.geometry.parameters.path.points[0].y < 0) {
      assert.deepEqual(p.array, original[i])
      continue
    }
    check(m.geometry)
    assert.deepEqual(p.array.subarray(740 * (k + 1) * 3), original[i].subarray(740 * (k + 1) * 3))
    assert(color.array.every(Number.isFinite) && uv1.array.every(Number.isFinite))
    for (let row = 0; row < 650; row++) {
      const j = row * (k + 1)
      assert(uv1.getX(j) < -0.5 && uv1.getY(j) > 1)
      assert(Math.abs(color.getX(j) - color.getX(j + k)) < 0.0001)
    }
  }
  for (const { type, geo } of added) if (type === 'cloth') check(geo)
  assert(gap > -0.001 && gap < 0.003, 'canvas should bear on the lip')
})

test('garlands seat only the intended lower battery shot', () => {
  assert.equal(stats.shot, 56)
  const p = shot.geometry.attributes.position
  const size = 24 * 15 * 6
  for (const [i, { x, level, z }] of rows.entries()) {
    const j = i * size
    if (x < 0 || level === 2.9) {
      assert.deepEqual(p.array.subarray(j * 3, (j + size) * 3), prior.subarray(j * 3, (j + size) * 3))
      continue
    }
    const centre = new T.Vector3(x, deckY(5.6, level) + 0.294, Math.sign(z) * 1.275)
    for (let k = j; k < j + size; k++) {
      const v = new T.Vector3().fromBufferAttribute(p, k)
      assert(Math.abs(v.distanceTo(centre) - 0.074) < 0.00001)
      assert(v.y > deckY(5.6, level) + 0.2)
    }
  }
  assert.deepEqual(p.array.subarray(-108), prior.subarray(-108))
})

test('both companionways keep space for the walker in either direction', () => {
  assert.equal(stats.rails, 8)
  const w = new Walker(gunzipSync(source('passages.vox')))
  const stairs = companionways(w, J, deckY)
  const links = stairs.links.filter((l) => [l.a.deck, l.b.deck].includes('LGD'))
  assert.equal(links.length, 4)
  for (const { geo } of added) {
    assert(geo.attributes.position.array.every(Number.isFinite))
    assert(geo.attributes.normal.array.every(Number.isFinite))
  }
  for (const link of links) {
    for (const down of [true, false]) {
      for (const lateral of [-0.025, 0, 0.025]) {
        const from = down ? link.b : link.a,
          to = down ? link.a : link.b
        const tr = stairs.begin(from, { link, down, to })
        assert(tr)
        do {
          const done = stairs.step(tr, 1 / 60, lateral)
          for (const { geo } of added) {
            const box = geo.boundingBox
            // A landing tread may touch the feet, never the torso or head.
            const landing = geo.userData.landing
            if (landing && box.max.y <= w.p.y + 0.32) continue
            if (box.max.y < w.p.y || box.min.y > w.p.y + w.eye) continue
            const dx = Math.max(0, box.min.x - w.p.x, w.p.x - box.max.x)
            const dz = Math.max(0, box.min.z - w.p.z, w.p.z - box.max.z)
            assert(
              Math.hypot(dx, dz) > (landing ? 0.166 : 0.29),
              'fitting crowds transit at ' + JSON.stringify(w.p) + JSON.stringify(box)
            )
          }
          if (done) break
        } while (tr.u < 1)
        assert.equal(w.p.x, to.x)
      }
    }
  }
})

test('each of nine lips closes both cheeks and meets its last riser', () => {
  const lands = added.filter(({ geo }) => geo.userData.landing).map(({ geo }) => geo.boundingBox)
  assert.equal(lands.length, 36)
  const lips = lands.filter((b) => b.max.z - b.min.z > 1 && b.max.y - b.min.y < 0.09)
  assert.equal(lips.length, 9)
  for (const lip of lips) {
    const touching = lands.filter((b) => b !== lip && lip.intersectsBox(b))
    assert.equal(touching.length, 3)
    const riser = touching.find((b) => b.max.z - b.min.z > 1)
    assert(riser && lip.max.y - riser.min.y >= 0.2)
    for (const sign of [-1, 1])
      assert(touching.some((b) => sign * (b.min.z + b.max.z) > 1.3 && b.min.y <= riser.min.y + 0.001))
  }
})
