import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { workshop } from '../src/battery.js'
import { anchorCables, catheads, entrySkin } from '../src/broadside.js'
import { fitCapstan } from '../src/capstan.js'
import { ridingBitts } from '../src/ridingBitts.js'
import { bittStations } from '../src/bittStations.js'
import { deskShift, fittedLamp, onCockpitDesk, looseStock } from '../src/cockpitDesk.js'
import { components } from '../src/components.js'
import { deckY } from '../src/deckLevel.js'
import { bindNets } from '../src/exterior.js'
import { wheelPivot, wheelRadius, screenDX, screenDY } from '../src/helmLayout.js'
import { wheelRims } from '../src/joinery.js'
import { bindRolls, poopFalls } from '../src/poop.js'
import { helmFront, helmStands, leadSeat, tillerLine } from '../src/steering.js'
import { counterLetters } from '../src/counterLetters.js'
import { outsideBars } from '../src/transom.js'

const read = (name) => readFileSync(new URL(`../public/ship/${name}`, import.meta.url))
const J = JSON.parse(read('ship.json'))
const io = new NodeIO()
  .registerExtensions([KHRDracoMeshCompression])
  .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
const doc = await io.readBinary(read('ship.glb'))
test('the crosspieces stay at the cable bearing and the standards land on both deck slopes', () => {
  const wood = new T.MeshBasicMaterial()
  const geometry = load('W_wood', 'Static_inside')
  const points = geometry.attributes.position
  for (const b of components(geometry)) {
    if (!b.size.every((v, i) => Math.abs(v - [0.42, 1.5, 0.42][i]) < 0.002)) continue
    for (const t of b.faces)
      for (let j = 0; j < 3; j++) {
        const i = geometry.index.getX(t + j)
        if (points.getY(i) < b.mid[1]) points.setY(i, deckY(points.getX(i), 0.62, points.getZ(i)) - 0.001)
      }
  }
  const initial = geometry.index.count
  const node = { Static_inside: { children: [{ geometry, material: wood }] } }
  const fitted = []
  const stats = ridingBitts({
    node,
    M: { wood },
    deckY,
    add: (type, g) => {
      if (type === 'wood') {
        g.computeBoundingBox()
        fitted.push(g)
      }
    },
  })
  assert.deepEqual(stats, { standards: 4, posts: 4, beams: 2, bolts: 16 })
  assert.equal(initial - geometry.index.count, 6 * 36)
  assert.equal(fitted.length, 10)
  bittStations((x, z) => {
    const rail = fitted.find((g) =>
      g.boundingBox.containsPoint(new T.Vector3(x - 0.3, deckY(x, 0.62) + 0.85, z))
    )
    assert.ok(Math.abs(rail.boundingBox.max.y - deckY(x, 0.62) - 1.03) < 0.002)
    const foot = fitted.find((g) =>
      g.boundingBox.containsPoint(new T.Vector3(x + 1, deckY(x + 1, 0.62, z) + 0.15, z))
    )
    const p = foot.attributes.position
    let bearing = Infinity
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i),
        Z = p.getZ(i)
      assert(Math.abs(Z - z) < 0.135)
      bearing = Math.min(bearing, p.getY(i) - deckY(X, 0.62, Z))
    }
    assert(bearing <= 0 && bearing > -0.021)
  })
})
function load(material, group = 'Static_outside') {
  const m = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === group)
    .getMesh()
    .listPrimitives()
    .find((p) => p.getMaterial().getName() === material)
  const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
  for (const [key, name] of [
    ['position', 'POSITION'],
    ['color', 'COLOR_0'],
    ['normal', 'NORMAL'],
  ]) {
    const a = m.getAttribute(name)
    g.setAttribute(key, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
  }
  return g
}

test('the 45 exterior windows retain their inside paint and the name follows the counter', () => {
  const paint = load('W_paint').clone()
  const { color, normal, position } = paint.attributes
  const before = color.clone()
  assert.equal(outsideBars(paint), 45 * 5 * 4)
  for (let i = 0; i < color.count; i++) {
    if (color.getX(i) === before.getX(i)) continue
    const z = position.getZ(i)
    assert.ok(position.getX(i) < -26)
    assert.ok((Math.abs(z) > 5.6 ? normal.getZ(i) * Math.sign(z) : -normal.getX(i)) > 0.75)
  }
  const letters = counterLetters(
    (z, y, x) => new T.Vector3(-31.038 - 0.34 * y + 0.0143 * z * z - x, 4.9 + y - 0.00152 * z * z, z)
  )
  assert.equal(letters.length, 7)
  let last = -4.7
  for (const g of letters) {
    assert.ok(g.boundingBox.min.z - last > 0.28)
    last = g.boundingBox.max.z
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) - 4.9 + 0.00152 * p.getZ(i) ** 2
      assert.ok(Math.abs(h) < 0.36)
      assert.ok(Math.abs(p.getX(i) + 31.045 + 0.34 * h - 0.0143 * p.getZ(i) ** 2) < 0.00001)
      assert.ok(g.attributes.normal.getX(i) < -0.8)
    }
  }
  assert.ok(last < 4.45)
})

test('the photographic starboard infill spans both cut edges between the wales', () => {
  const skin = entrySkin(load('W_hull'))
  const ray = new T.Raycaster()
  const mesh = new T.Mesh(skin, new T.MeshBasicMaterial())
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 19; j++) {
      const y = 3.05 + 0.1 * j
      ray.set(new T.Vector3(2.6 + 0.1 * i, y, 9), new T.Vector3(0, 0, -1))
      const hit = ray.intersectObject(mesh)[0]
      assert(hit && hit.point.z > 7.07 && hit.point.z < 7.75)
    }
})

test('cockpit writing table, legs and contents clear both the mizzen and partner', () => {
  let removed = 0
  let legs = 0,
    top = 0,
    flames = 0
  for (const type of ['wood', 'deck', 'paint', 'cloth', 'metal', 'flame']) {
    const g = load('W_' + type, 'Static_inside')
    for (const piece of components(g).filter(onCockpitDesk)) {
      if (looseStock(piece, type)) removed++
      if (type === 'deck' && piece.size[1] > 0.6) legs++
      if (type === 'deck' && piece.size[0] > 1.89) top++
      if (type === 'flame') flames++
      for (const f of piece.faces)
        for (let k = 0; k < 3; k++) {
          const p = new T.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(f + k))
          const axis = -19.6 - Math.tan((2.4 * Math.PI) / 180) * (p.y - 9.6)
          assert(Math.hypot(p.x + deskShift - axis, p.z) > (p.y < -1.41 ? 0.58 : 0.34) + 0.03)
          assert(p.x + deskShift < -16.58)
        }
    }
  }
  assert.equal(legs, 4)
  assert.equal(removed, 13)
  assert.equal(top, 1)
  assert.equal(flames, 4)
  const moved = J.lamps.map(fittedLamp).filter(([x], i) => J.lamps[i][0] !== x)
  assert.equal(moved.length, 1)
  assert.deepEqual(moved[0].slice(0, 2), [-18.4 + deskShift, -0.2868])
  assert.equal(Math.abs(moved[0][2]), 0)
  assert.deepEqual(moved.map(fittedLamp), moved)
})

test('both rotating capstans keep twelve working bars or expose twelve recessed sockets when stowed', () => {
  for (const [key, x] of Object.entries(J.capstans))
    for (const stowed of [true, false]) {
      const node = new T.Group()
      const M = {}
      for (const type of ['metal', 'paint', 'wood']) M[type] = new T.MeshBasicMaterial({ side: T.DoubleSide })
      for (const type of ['wood', 'paint']) node.add(new T.Mesh(load('W_' + type, 'Capstan_' + key), M[type]))
      const { y, socket, bars } = fitCapstan(node, M, x, stowed)
      assert.equal(bars, stowed ? 0 : 12)
      const ray = new T.Raycaster()
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        const radial = new T.Vector3(Math.sin(a), 0, Math.cos(a))
        ray.set(new T.Vector3(x, y + socket, 0).addScaledVector(radial, 4), radial.negate())
        const hit = ray.intersectObject(node)[0]
        assert(hit)
        const radius = 4 - hit.distance
        if (i % 2) assert(Math.abs(radius - 0.65) < 0.002)
        else if (stowed) assert(Math.abs(radius - 0.51) < 0.002)
        else assert(radius > 1.7)
      }
    }
})

test('the two cathead casings seat on the exported diagonal beams and end before the cap', () => {
  const g = load('W_paint')
  const beams = components(g).filter(
    (b) => Math.abs(b.mid[0] - 25.37) < 0.01 && Math.abs(b.mid[1] - 10.19) < 0.01 && b.faces.length === 12
  )
  assert.equal(beams.length, 2)
  const fitted = []
  const blocks = []
  const hooks = []
  catheads({
    add: (mesh, c, t) => (t === 'wood' ? blocks : fitted).push(mesh),
    rod() {},
    line(points, r) {
      if (r > 0.02) hooks.push(points)
    },
  })
  assert.equal(blocks.length, 6)
  assert.equal(hooks.length, 2)
  const cloth = load('W_cloth')
  const rings = components(cloth).filter(
    (b) => Math.abs(b.mid[0] - 26.921) < 0.01 && Math.abs(b.mid[1] - 9.305) < 0.01
  )
  assert.equal(rings.length, 2)
  const raw = read('ropes.bin')
  const cables = anchorCables(new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4))
  assert.equal(cables.length, 2)
  for (const hook of hooks) {
    const ring = rings.find((b) => b.mid[2] * hook[0].z > 0)
    const tris = ring.faces.map(
      (i) =>
        new T.Triangle(
          ...[i, i + 1, i + 2].map((j) =>
            new T.Vector3().fromBufferAttribute(cloth.attributes.position, cloth.index.getX(j))
          )
        )
    )
    const path = new T.CatmullRomCurve3(hook).getPoints(144)
    const clearance = path.map(
      (p) => Math.min(...tris.map((t) => t.closestPointToPoint(p, new T.Vector3()).distanceTo(p))) - 0.027
    )
    assert(Math.min(...clearance) > -0.002 && Math.min(...clearance) < 0.003)
    assert(clearance.at(-1) > 0.012)
    const { curve, gauge } = cables.find(({ curve }) => curve.points[0].z * hook[0].z > 0)
    const bend = curve.getPoints(1000).slice(0, 175)
    const gap =
      Math.min(
        ...bend.map((p) =>
          Math.min(...tris.map((t) => t.closestPointToPoint(p, new T.Vector3()).distanceTo(p)))
        )
      ) - gauge
    assert(gap >= -0.002 && gap < 0.009, 'Cable must bear on the forward arc')
    assert(bend.every((p) => path.every((q) => p.distanceTo(q) > gauge + 0.032)))
  }
  for (const b of beams) {
    const pts = b.faces.flatMap((i) =>
      [i, i + 1, i + 2].map((j) =>
        new T.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(j))
      )
    )
    const center = new T.Vector3(...b.mid)
    const far = pts.filter((p) => Math.abs(p.z) > 6)
    const end = new T.Box3().setFromPoints(far).getCenter(new T.Vector3())
    const axis = end.clone().sub(center).normalize()
    let cheeks = 0
    for (const geo of fitted) {
      geo.computeBoundingBox()
      const mid = geo.boundingBox.getCenter(new T.Vector3())
      if (mid.z * center.z < 0) continue
      assert(mid.distanceTo(center) < 2.3)
      const p = geo.attributes.position
      for (let i = 0; i < p.count; i++) {
        const d = new T.Vector3().fromBufferAttribute(p, i).sub(end)
        assert(d.dot(axis) < -0.019)
      }
      if (geo.parameters.width === 0.02 && geo.parameters.depth === 2.62) {
        const dist = mid.sub(center).cross(axis).length()
        assert(Math.abs(dist - 0.21) < 0.003)
        cheeks++
      }
    }
    assert.equal(cheeks, 2)
  }
})

test('both wheels turn above the deck while the helm line stays between them and enters both leads', () => {
  const wheel = new T.Group()
  const original = new T.Group()
  original.name = 'Wheel'
  const g = load('W_wood', 'Wheel')
  const delta = new T.Vector3(...wheelPivot).sub(new T.Vector3(...J.wheel))
  g.translate(...delta.toArray())
  original.add(new T.Mesh(g))
  wheel.add(original)
  wheelRims(wheel, {}, { wheel: wheelPivot }, new T.Group(), deckY)
  // Only the 52-face axle is retained. Count referenced faces rather
  // than vertices because indices discard the original handgrips.
  assert.equal(g.index.count, 52 * 3)
  const reaches = [0, 0]
  // Sweep the whole circle about X, including the turned handgrips.
  for (const o of wheel.children.filter((o) => o.isMesh)) {
    const p = o.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const reach = Math.hypot(p.getY(i), p.getZ(i))
      const side = p.getX(i) > 0 ? 1 : 0
      reaches[side] = Math.max(reaches[side], reach)
      const low = wheelPivot[1] - reach
      assert(wheelPivot[1] + reach < deckY(wheelPivot[0] + p.getX(i), 9.45) - 0.206)
      assert(low > deckY(wheelPivot[0] + p.getX(i), J.decks.QD) + 0.07)
    }
  }
  for (const r of reaches) assert(Math.abs(r - wheelRadius) < 0.001)
  const rope = tillerLine(wheelPivot, deckY)
  const p = rope.attributes.position
  const out = new T.Box3().setFromBufferAttribute(p)
  assert(out.min.x > wheelPivot[0] - 0.16 && out.max.x < wheelPivot[0] + 0.16)
  for (const side of [-1, 1]) {
    const [x, z] = leadSeat(wheelPivot, side)
    const y = deckY(x, J.decks.QD, z)
    let seated = false
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) * side <= 0 || p.getY(i) > y + 0.07) continue
      assert(Math.hypot(p.getX(i) - x, p.getZ(i) - z) < 0.026)
      if (p.getY(i) < y + 0.025) seated = true
    }
    assert(seated)
  }
})

test('both shifted helm standards meet the axle and land on the new deck camber', () => {
  const shop = workshop()
  const stands = helmStands(components(load('W_wood')), wheelPivot, shop, deckY, J.wheel)
  assert.equal(stands.length, 2)
  const boxes = stands.map((b) =>
    new T.Box3(new T.Vector3(...b.lo).setY(7.9), new T.Vector3(...b.hi))
      .translate(new T.Vector3(...wheelPivot).sub(new T.Vector3(...J.wheel)))
      .expandByScalar(1e-5)
  )
  const contact = new Set()
  const v = new T.Vector3()
  for (const [, geometry] of shop.finish()) {
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const box = boxes.find((b) => b.containsPoint(v))
      assert(box)
      const clearance = v.y - deckY(v.x, J.decks.QD, v.z)
      assert(clearance > -0.011)
      if (clearance <= 0) contact.add(box)
    }
  }
  assert.equal(contact.size, 2)
})

test('helm mouldings clear every light and the full width of both passage openings', () => {
  const panes = components(load('W_glass')).filter((b) => Math.abs(b.mid[0] + 16.85) < 0.02)
  assert.equal(panes.length, 10)
  const openings = panes.map((b) =>
    new T.Box3().setFromCenterAndSize(
      new T.Vector3(...b.mid).add(
        Math.abs(b.mid[2]) < 1 ? new T.Vector3(screenDX, screenDY, 0) : new T.Vector3()
      ),
      new T.Vector3(0.5, 0.84, 0.53)
    )
  )
  for (const s of [-1, 1]) {
    openings.push(
      new T.Box3().setFromCenterAndSize(
        new T.Vector3(-16.7 + screenDX, 8.97 + screenDY, s * 1.466),
        new T.Vector3(1.3, 1.85, 0.84)
      )
    )
  }
  const shop = workshop()
  helmFront(shop, panes, deckY)
  const triangle = new T.Triangle()
  for (const [, geometry] of shop.finish()) {
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; i += 3) {
      triangle.setFromAttributeAndIndices(p, i, i + 1, i + 2)
      for (const box of openings) assert(!box.intersectsTriangle(triangle))
    }
  }
})

test('poop stowage preserves the headropes, ladder mouths and all unrelated rigging', () => {
  const f = new Float32Array(Uint8Array.from(read('ropes.bin')).buffer)
  const before = f.slice()
  const cloth = load('W_cloth')
  let cords = 0
  const rolls = bindRolls(cloth, (g) => {
    const p = g.attributes.position
    assert(p.array.every(Number.isFinite))
    assert(g.attributes.normal.array.every(Number.isFinite))
    const box = new T.Box3().setFromBufferAttribute(p)
    assert(box.min.z > 4.4 || box.max.z < -4.4)
    cords++
  })
  assert.equal(rolls, 162)
  assert.equal(cords, rolls)
  const stats = poopFalls(f, components(load('W_wood')), deckY, { rod() {}, line() {}, ring() {} })
  assert.equal(stats.cleats, 6)
  assert.equal(stats.occupied + stats.cleared, 43)
  assert(stats.occupied > stats.cleats && stats.cleared > 0)
  for (let j = 0; j < f.length; j += 12) {
    if (f[j + 3] === before[j + 3]) continue
    assert(before[j] < -17.4 && Math.abs(before[j + 2]) > 4.3 && before[j + 1] > 10)
    assert(before[j + 10] === 0 && before[j + 8] === 0 && before[j + 9] === 0)
    if (!f[j + 3]) continue
    for (const k of [j, j + 4]) {
      assert(Math.abs(f[k + 2]) > 4.3 && f[k] < -17.4)
      assert(f[k + 1] > deckY(f[k], J.decks.POOP, f[k + 2]) + 0.05)
    }
  }
  assert.equal(
    bindNets(f, () => {}),
    16
  )
})
