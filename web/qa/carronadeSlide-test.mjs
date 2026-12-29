import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { battery, mount, ordnance } from '../src/battery.js'
import { lining } from '../src/broadside.js'
import { carronadeBeds, clearCarronadeCoil } from '../src/carronadeSlide.js'
import { deckY } from '../src/deckLevel.js'
import { reeve } from '../src/outfit.js'
import { Walker } from '../src/walk.js'

const V = (...args) => new T.Vector3(...args)
const ship = (name) => readFileSync(new URL('../public/ship/' + name, import.meta.url))
const J = JSON.parse(ship('ship.json'))
const guns = battery(J, new T.Group(), {}, deckY)
const pair = guns.filter((g) => g.k === 'carronade')
const beds = []
const count = carronadeBeds({ guns, add: (type, g) => beds.push({ type, g }) })
const bounds = (g) => new T.Box3().setFromBufferAttribute(g.attributes.position)
const centre = (g) => bounds(g).getCenter(V())
const stroke = 1.25 * 0.93
const close = (a, b, eps = 0.0001) => assert(Math.abs(a - b) < eps, a + ' differs from ' + b)

test('both moving tiers carry the short tube, sliding carriage and bolt without long-gun trucks', () => {
  assert.deepEqual(
    pair.map((g) => g.name),
    ['CAR_P01', 'CAR_S01']
  )
  assert.equal(count, 2)
  for (const far of [false, true]) {
    const parts = new Map(ordnance(true, far))
    assert.equal(parts.size, 2)
    for (const [name, g] of parts) {
      for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite))
      // The portable exporter follows the shadow caster back to its moving mesh.
      if (far)
        assert(pair[0].ms.some((m) => m.geometry.attributes.position.count === g.attributes.position.count))
      const b = bounds(g)
      if (name === 'wood') {
        close(b.min.y, -0.606)
        close(b.min.x, -0.561)
        close(b.max.x, 0.722)
      } else {
        close(b.max.x, 1.56)
        close(b.min.y, -0.8105)
        const p = g.attributes.position
        let inner = Infinity
        for (let i = 0; i < p.count; i++)
          if (p.getX(i) > 1.39) inner = Math.min(inner, Math.hypot(p.getY(i), p.getZ(i)))
        close(inner * 2, 8.05 * 0.0254)
      }
    }
  }
})

function localBed(gun) {
  const inv = gun.m.clone().invert()
  return beds.filter(({ g }) => centre(g).z * gun.side > 0).map(({ g }) => g.clone().applyMatrix4(inv))
}

test('the moving bolt clears the open slot and the rider stays on the bed for the full shot', () => {
  const walker = Object.create(Walker.prototype)
  walker.guns = pair
  for (const gun of pair) {
    const parts = localBed(gun)
    const track = parts.find((g) => bounds(g).max.x - bounds(g).min.x > 2.6)
    const mesh = new T.Mesh(track, new T.MeshBasicMaterial({ side: T.DoubleSide }))
    const top = (x, z) => new T.Raycaster(V(x, 0, z), V(0, -1, 0)).intersectObject(mesh)[0]?.point.y
    const inv = gun.m.clone().invert()
    const foot = V(-1.55, -0.99, 0).applyMatrix4(gun.m)
    for (let i = 0; i <= 32; i++) {
      const back = (stroke * i) / 32
      const local = mount(gun, back, new T.Matrix4()).premultiply(inv)
      const bolt = V(0.133, -0.7, 0).applyMatrix4(local)
      const toe = V(-0.556, -0.606, 0.204).applyMatrix4(local)
      const heel = V(0.558, -0.606, -0.204).applyMatrix4(local)
      close(bolt.x, 0.133 - back)
      close(bolt.z, 0)
      for (const off of [-0.043, 0, 0.043]) assert.equal(top(bolt.x, bolt.z + off), undefined)
      for (const end of [toe, heel]) close(end.y, top(end.x, end.z), 0.003)
      assert(walker.gun(foot.x, foot.y, foot.z, 1.34), 'fixed slide lost collision during recoil')
    }
    mount(gun, 0, new T.Matrix4())
  }
})

test('front chocks and traversing wheels sit on the forecastle camber', () => {
  let chocks = 0,
    wheels = 0
  for (const { g } of beds) {
    const wheel = g.type === 'CylinderGeometry' && g.parameters.radiusTop === 0.096
    const chock = g.type === 'RoundedBoxGeometry' && g.parameters.width === 0.39
    if (!wheel && !chock) continue
    const p = g.attributes.position
    let gap = Infinity
    for (let i = 0; i < p.count; i++) gap = Math.min(gap, p.getY(i) - deckY(p.getX(i), J.decks.QD, p.getZ(i)))
    assert(gap > -0.004 && gap < 0.001, 'bearing gap ' + gap)
    if (wheel) wheels++
    else chocks++
  }
  assert.equal(chocks, 2)
  assert.equal(wheels, 4)
})

test('training rings hang through the forged eyes on both rear rails', () => {
  for (const gun of pair) {
    const iron = localBed(gun).filter((g) => g.type === 'TorusGeometry')
    const rings = iron.filter((g) => g.parameters.radius === 0.064)
    assert.equal(rings.length, 2)
    for (const ring of rings) {
      const p = ring.attributes.position
      const c = centre(ring)
      const eye = iron.find((g) => g.parameters.radius === 0.027 && centre(g).z * c.z > 0)
      assert(eye)
      const crown = V(c.x, c.y + ring.parameters.radius * Math.cos(0.19), centre(eye).z)
      assert(crown.distanceTo(centre(eye)) < 0.005)
      assert(bounds(ring).min.y < -0.82)
      for (let i = 0; i < p.count; i++) assert(Math.abs(p.getZ(i)) > 0.409)
    }
  }
})

test('only the loose port coil moves, clearing both trucks and keeping all segments joined', () => {
  const bytes = ship('ropes.bin')
  const original = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
  const F = original.slice()
  assert.equal(clearCarronadeCoil(F, deckY), 123)
  const inv = pair[0].m.clone().invert()
  const turns = []
  let previous = -1
  for (let i = 0; i < F.length; i += 12) {
    for (const j of [3, 7, 8, 9, 10, 11]) assert.equal(F[i + j], original[i + j])
    if (F[i] === original[i]) {
      for (let j = 0; j < 7; j++) assert.equal(F[i + j], original[i + j])
      continue
    }
    if (turns.length) {
      assert.equal(i, previous + 12)
      for (let j = 0; j < 3; j++) assert.equal(F[i + j], F[previous + 4 + j])
    }
    previous = i
    turns.push(new T.Line3(V().fromArray(F, i), V().fromArray(F, i + 4)))
    for (const j of [i, i + 4]) {
      const p = V().fromArray(F, j)
      const h = p.y - deckY(p.x, 7.25, p.z)
      assert(h > 0.013 && h < 0.05)
      assert(p.applyMatrix4(inv).z < -0.61)
    }
  }
  assert.equal(turns.length, 123)
  const p = V(),
    q = V()
  for (let i = 0; i < turns.length; i++)
    for (let j = 0; j < i - 1; j++)
      for (let k = 0; k <= 8; k++) {
        turns[i].at(k / 8, p)
        assert(turns[j].closestPointToPoint(p, true, q).distanceTo(p) > 0.032)
      }
  assert.equal(clearCarronadeCoil(F, deckY), 0)
})

async function forecastle() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(ship('ship.glb'))
  const mesh = doc
    .getRoot()
    .listNodes()
    .find((q) => q.getName() === 'Static_outside')
    .getMesh()
  const children = mesh.listPrimitives().map((primitive) => {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(new T.BufferAttribute(primitive.getIndices().getArray(), 1))
    for (const [id, key] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = primitive.getAttribute(key)
      if (a)
        geometry.setAttribute(id, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return { material: primitive.getMaterial().getName(), geometry }
  })
  return { Static_outside: { children } }
}

test('slides clear exported bulwarks, stores and port openings, with tackle on the moving eyes', async () => {
  const node = await forecastle()
  const layout = lining(node, { paint: 'W_paint' })
  const a = [],
    b = [],
    phase = []
  const update = reeve(pair, a, b, [], phase, layout)
  const rP = new T.Float32BufferAttribute(a, 4),
    rQ = new T.Float32BufferAttribute(b, 4),
    rY = new T.Float32BufferAttribute(phase, 4)
  for (const gun of pair) {
    const inv = gun.m.clone().invert()
    const envelopes = [
      [
        [-1.79, -0.82, -0.44],
        [0.924, -0.61, 0.44],
      ],
      [
        [-1.75, -0.61, -0.53],
        [0.74, -0.29, 0.53],
      ],
      [
        [-1.61, -0.295, -0.28],
        [1.56, 0.292, 0.28],
      ],
      [
        [0.52, -0.976, -0.385],
        [0.918, -0.789, 0.385],
      ],
      [
        [-1.72, -0.977, -0.375],
        [-1.416, -0.85, 0.375],
      ],
    ].map(([lo, hi]) => new T.Box3(V(...lo), V(...hi)))
    for (const { geometry: g, material } of node.Static_outside.children) {
      const p = g.attributes.position,
        idx = g.index.array,
        tri = new T.Triangle()
      for (let i = 0; i < idx.length; i += 3) {
        const j = idx[i]
        if (p.getY(j) < 5 || Math.abs(p.getX(j) - gun.base.x) > 6 || Math.abs(p.getZ(j) - gun.base.z) > 7)
          continue
        tri.a.fromBufferAttribute(p, j).applyMatrix4(inv)
        tri.b.fromBufferAttribute(p, idx[i + 1]).applyMatrix4(inv)
        tri.c.fromBufferAttribute(p, idx[i + 2]).applyMatrix4(inv)
        if (envelopes.some((box) => box.intersectsTriangle(tri))) assert.fail(gun.name + ' clips ' + material)
      }
    }
    for (const back of [0, stroke / 2, stroke]) {
      mount(gun, back, new T.Matrix4())
      update({ rP, rQ, rY })
      for (const [i, s] of [-1, 1].entries()) {
        const start = gun.first + i * 26
        for (const [j, x, y, z] of [
          [0, -0.194, 0.077, 0],
          [6, 0.38, -0.247, 0.412],
          [18, 0.15, -0.455, 0.457],
        ]) {
          const actual = V().fromBufferAttribute(rP, start + j)
          close(actual.distanceTo(V(x, y, z * s).applyMatrix4(gun.live)), 0)
        }
        close(
          V()
            .fromBufferAttribute(rQ, start + 13)
            .distanceTo(gun.ends[i * 2]),
          0
        )
      }
    }
    mount(gun, 0, new T.Matrix4())
  }
})
