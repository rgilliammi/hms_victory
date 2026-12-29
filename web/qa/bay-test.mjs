import test from 'node:test'
import { fittings as racks } from '../src/walk.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import { components } from '../src/components.js'
import { cotShell, originalCotLine, diningLinen, diningSurface, leafEnd } from '../src/cabinFit.js'
import { clearBatteryScreens } from '../src/apertures.js'
import { dressBattery, messTrestle } from '../src/batteryJoinery.js'
import { fittings } from '../src/fleet.js'
import { fixedCordage, closeBreeching } from '../src/breeching.js'
import { battery, mount, carriageOchre } from '../src/battery.js'
import { shell, outerCorners, courseLeads, headEyes, anchorCables } from '../src/broadside.js'
import { counterFascia } from '../src/transom.js'
import { channels } from '../src/channels.js'
import { shroudBanks } from '../src/shrouds.js'
import { ratlines, bindNets, lashBoats, fairCanvas, seatSwab } from '../src/exterior.js'
import { deckY } from '../src/deckLevel.js'

test('mess trestles follow the sheer and have outward brace faces on both ends', () => {
  for (const level of [0.62, 2.9])
    for (const side of [-1, 1])
      for (const x of [-14, 6, 20]) {
        const z = side * 5.65,
          top = deckY(x, level, z) + 0.4
        const parts = []
        messTrestle(
          { part: (_, g) => parts.push(g) },
          { mid: [x, top + 0.02, z], lo: [0, top, 0], hi: [0, top + 0.04, 0] },
          side,
          deckY
        )
        const [plank, brace] = parts
        const p = plank.attributes.position
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i)
          if (y < top - 0.1) assert(Math.abs(y - deckY(p.getX(i), level, p.getZ(i))) < 0.005)
          else assert(Math.abs(y - top) < 0.002)
        }
        const b = brace.attributes.position,
          centre = new T.Vector3()
        const v = (i) => new T.Vector3().fromBufferAttribute(b, i)
        for (let i = 0; i < b.count; i++) centre.addScaledVector(v(i), 1 / b.count)
        for (let i = 0; i < brace.index.count; i += 3) {
          const [a, c, d] = [0, 1, 2].map((j) => v(brace.index.getX(i + j)))
          const n = new T.Triangle(a, c, d).getNormal(new T.Vector3())
          assert(n.dot(a.sub(centre)) > 0.01)
        }
      }
})
import { trucks, boreHeight, gunFittings, fallContact } from '../src/gunBay.js'
import { looseFall, bindTackle, drawTackle } from '../src/gunLines.js'

test('one continuous damask perimeter seats the dinner service and clears both leaves', () => {
  const { damask } = JSON.parse(readFileSync(new URL('../src/materials/cloth.json', import.meta.url)))
  const { point, count, rows } = diningLinen(damask)
  for (let j = 0; j <= rows; j++) {
    assert.deepEqual(point(0, j), point(count, j))
    for (let i = 0; i < count; i++) {
      const [x, y, z] = point(i, j)
      if (!j) assert.equal(y, diningSurface)
      else assert(y < point(i, j - 1)[1])
      assert(x <= -23.3 || x >= leafEnd || Math.abs(z) >= 0.675)
      const next = point(i + 1, j)
      assert(Math.hypot(next[0] - x, next[1] - y, next[2] - z) < 0.13)
    }
  }
})

test('simulated cot sides close against the ends and underside', () => {
  const { linen } = JSON.parse(readFileSync(new URL('../src/materials/yard.json', import.meta.url)))
  const { cols, rows, end, base, side } = cotShell(linen, 0, 0, 0)
  const joined = (a, b) => assert(Math.hypot(...a.map((v, i) => v - b[i])) < 0.00001)
  for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : cols,
      v = s < 0 ? 0 : 1
    for (let j = 0; j <= rows; j++) for (const q of [-1, 1]) joined(end(s, (q + 1) / 2, j + 2), side(q, i, j))
    for (let k = 0; k <= cols; k++) joined(base(k, v), side(s, k, rows))
    for (let k = 0; k <= 16; k++) joined(base(i, k / 16), end(s, k / 16, rows + 2))
  }
})

test('each superseded bridle is paired with one of the fitted cot bodies', async () => {
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  const lines = []
  for (let i = 0; i < f.length; i += 12) if (originalCotLine(f, i)) lines.push(i)
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const primitive = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
    .find((m) => m.getMaterial().getName() === 'W_cloth')
  const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(primitive.getIndices().getArray(), 1))
  for (const [key, attr] of [
    ['position', 'POSITION'],
    ['color', 'COLOR_0'],
  ]) {
    const a = primitive.getAttribute(attr)
    g.setAttribute(key, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
  }
  const cots = components(g).filter((b) => b.size.every((w, j) => Math.abs(w - [1.9, 0.34, 0.72][j]) < 0.004))
  assert.equal(cots.length, 21)
  assert.equal(lines.length, cots.length * 6)
  for (const {
    mid: [x, y, z],
  } of cots)
    for (const side of [-1, 1]) {
      const fan = lines.filter(
        (i) =>
          Math.abs(f[i] - x - side * 0.95) < 0.002 &&
          Math.abs(f[i + 1] - y - 0.17) < 0.002 &&
          Math.abs(f[i + 6] - z) < 0.002
      )
      assert.equal(fan.length, 3)
    }
})

async function exteriorGeometry() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const source = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_outside')
    .getMesh()
    .listPrimitives()
  function load(material) {
    const m = source.find((q) => q.getMaterial().getName() === material)
    const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
    for (const [attr, key] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = m.getAttribute(key)
      g.setAttribute(attr, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return g
  }
  return load
}

test('all six head rails carry continuous mouldings and the ten hull leads engage the fixed ends', async () => {
  const load = await exteriorGeometry()
  const g = load('W_paint')
  const rails = components(g).filter(
    (b) =>
      b.mid[0] > 27 &&
      Math.abs(b.mid[2]) > 1.5 &&
      b.size[0] > 5 &&
      b.size[0] < 8 &&
      b.mid[1] < 10 &&
      b.mid[1] > 6
  )
  assert.equal(rails.length, 6)
  for (const b of rails) {
    const top = b.mid[1] > 8
    const profile = outerCorners(g, b, top ? 0.26 : 0.18)
    assert.equal(profile.length, top ? 37 : 46)
    for (let i = 1; i < profile.length; i++) assert.ok(profile[i - 1].mid.distanceTo(profile[i].mid) < 0.32)
  }
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  const leads = []
  const hull = load('W_hull')
  courseLeads(f, shell(hull), (p) => leads.push(p))
  assert.equal(leads.length, 10)
  const eyes = []
  headEyes(f, shell(hull), (p) => eyes.push(p))
  assert.equal(eyes.length, 10)
  const cables = anchorCables(f)
  assert.equal(cables.length, 2)
  assert.ok(fixedCordage(cables).index.count / 3 < 20000)
  for (const b of components(g).filter(
    (b) => b.mid[0] > 27 && Math.abs(b.mid[2]) > 1.5 && b.size[0] > 5 && b.size[0] < 8 && b.mid[1] < 6
  )) {
    assert.equal(outerCorners(g, b, b.mid[1] < 5 ? 0.26 : 0.22, 0.3).length, 29)
  }
  const mesh = new T.Mesh(hull, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  for (const p of leads) {
    const s = Math.sign(p.z)
    ray.set(new T.Vector3(p.x, p.y, s * 10), new T.Vector3(0, 0, -s))
    assert.ok(ray.intersectObject(mesh)[0].point.distanceTo(p) < 0.001)
    const i = f.findIndex((x, j) => j % 12 === 4 && x === p.x && f[j + 1] === p.y)
    assert.ok(i >= 0 && Math.abs((f[i + 2] - p.z) * s - 0.079) < 0.001)
  }
})

test('counter fascia seats into both raked rails all the way to the quarter galleries', async () => {
  const load = await exteriorGeometry()
  const g = load('W_paint')
  const parts = components(g).filter(
    (b) => b.size[2] > 9.7 && b.size[1] < 0.25 && b.mid[1] > 11.3 && b.mid[1] < 11.7
  )
  assert.equal(parts.length, 2)
  g.setIndex(parts.flatMap((b) => b.faces.flatMap((i) => [0, 1, 2].map((j) => g.index.getX(i + j)))))
  const rails = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  const side = new T.Vector3(1, 0, 0)
  for (let j = 0; j <= 80; j++)
    for (const end of [0, 1]) {
      const p = counterFascia(0.004 + (0.992 * j) / 80, 0, end)
      ray.set(p.clone().addScaledVector(side, -1), side)
      const hits = ray.intersectObject(rails)
      assert.ok(
        hits.some((h) => h.distance < 0.99) && hits.some((h) => h.distance > 1.01),
        `rail ${end} at ${p.toArray()} misses fascia`
      )
    }
})

test('both headropes pass through each crane lashing', async () => {
  const load = await exteriorGeometry()
  const cranes = components(load('W_metal')).filter(
    (b) => b.faces.length === 56 && Math.abs(b.size[1] - 0.773) < 0.005 && Math.abs(b.mid[2]) > 4
  )
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  bindNets(f, () => {})
  const points = []
  for (let j = 0; j < f.length; j += 12)
    if (f[j + 10] === 0 && Math.abs(f[j + 3] - 0.021) < 1e-5) {
      points.push(new T.Vector3().fromArray(f, j), new T.Vector3().fromArray(f, j + 4))
    }
  assert.equal(cranes.length, 70)
  for (const {
    mid: [x, y, z],
  } of cranes)
    for (const side of [-1, 1]) {
      const p = new T.Vector3(x, y + 0.377, z + side * 0.305)
      const d = Math.min(...points.map((q) => q.distanceTo(p)))
      assert.ok(d < 0.006, `lashing misses headrope by ${d}m at ${p.toArray()}`)
    }
})

test('all thwart corners land between the inner and outer skins of each boat', async () => {
  const load = await exteriorGeometry()
  const wood = load('W_wood'),
    paint = load('W_paint')
  const surfaces = components(paint).filter(
    ({ mid: [x, y], size: [w] }) => x > 6 && x < 8 && y > 8 && y < 8.6 && w > 8
  )
  assert.equal(surfaces.length, 6)
  paint.setIndex(
    surfaces.flatMap((b) => b.faces.flatMap((j) => [0, 1, 2].map((k) => paint.index.getX(j + k))))
  )
  const hull = new T.Mesh(paint, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const empty = new T.BufferGeometry()
    .setIndex([])
    .setAttribute('position', new T.Float32BufferAttribute([], 3))
  const node = {
    Static_outside: { children: [{ geometry: wood, material: 'wood' }] },
    Static_inside: { children: ['wood', 'paint'].map((material) => ({ material, geometry: empty })) },
  }
  const { thwarts, gunwales } = fittings(new T.Group(), { wood: 'wood', paint: 'paint' }, node, deckY)
  assert.equal(thwarts, 21)
  assert.equal(gunwales, 6)
  let count = 0
  for (const {
    mid: [x, y, z],
    size: [w, h, d],
    faces,
  } of components(wood)) {
    if (
      x < 2 ||
      x > 11 ||
      y < 8.18 ||
      y > 8.75 ||
      Math.abs(w - 0.24) > 0.004 ||
      Math.abs(h - 0.045) > 0.004 ||
      d < 1.2
    )
      continue
    const corners = new Set(faces.flatMap((j) => [0, 1, 2].map((k) => wood.index.getX(j + k))))
    for (const i of corners) {
      const v = new T.Vector3().fromBufferAttribute(wood.attributes.position, i)
      const ray = new T.Raycaster(new T.Vector3(v.x, v.y, z), new T.Vector3(0, 0, Math.sign(v.z - z)))
      const [inside, outside] = ray.intersectObject(hull)
      const depth = Math.abs(v.z - z)
      assert.ok(depth > inside.distance && depth < outside.distance, 'seat at ' + v.toArray())
    }
    count++
  }
  assert.equal(count, 21)
})

test('the quarterdeck swab rests on the planks at every free end', () => {
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  const ends = seatSwab(f, deckY)
  assert.equal(ends.length, 17)
  for (const i of ends) assert.ok(Math.abs(f[i + 5] - deckY(f[i + 4], 7.25, f[i + 6]) - f[i + 3]) < 0.002)
})

test('boat lashings clear the curved sides and sit on the gunwales', () => {
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  let eyes = 0
  const paths = []
  assert.equal(
    lashBoats(
      f,
      () => eyes++,
      (i, curve) => paths.push({ curve, samples: Math.ceil(curve.getLength() * 25) })
    ),
    6
  )
  assert.equal(eyes, 12)
  assert.equal(paths.length, 6)
  const mesh = fixedCordage(paths)
  const { position, normal, uv1 } = mesh.attributes
  assert.ok(mesh.index.count / 3 < 32000)
  let first = 0
  for (const { curve, samples } of paths) {
    for (let j = 0; j <= samples; j++) {
      const center = curve.getPointAt(j / samples)
      const p = new T.Vector3().fromBufferAttribute(position, first)
      assert(p.distanceTo(new T.Vector3().fromBufferAttribute(position, first + 18)) < 0.00001)
      for (let i = first; i < first + 19; i++) {
        const v = new T.Vector3().fromBufferAttribute(position, i)
        assert(v.distanceTo(center) > 0.019 && v.distanceTo(center) < 0.034)
        assert(Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) < 0.001)
        assert(uv1.getX(i) <= -1)
      }
      first += 19
    }
  }
  assert.equal(first, position.count)
  for (let [j, c, z, L, B, H] of [
    [25353, 6.6, 0, 10.4, 3.1, 1.35],
    [25385, 7.1, -2.75, 9.6, 2, 0.95],
    [25417, 6.8, 2.8, 8.6, 2.1, 0.95],
  ])
    for (let i of [j * 12, (j + 16) * 12]) {
      const dx = f[i] - c,
        s = Math.abs((2 * dx) / L),
        half = B * 0.5 * (dx > 0 ? 1 - s ** 3.2 : 1 - 0.42 * s ** 2.6),
        sheer = 0.32 * H * s ** 2.2,
        base = f[i + 1] + H - 0.07
      let min = 1
      for (let t = 0; t <= 1; t += 0.002) {
        const a = (t * Math.PI) / 2,
          y = base - H * Math.cos(a) ** 0.8 + sheer * (t * 0.7 + 0.3),
          w = half * Math.sin(a) ** 0.75
        for (let k = i; k < i + 8 * 12; k += 12) {
          const r = (y - f[k + 1]) / (f[k + 5] - f[k + 1])
          if (r >= 0 && r <= 1) min = Math.min(min, f[k + 2] + r * (f[k + 6] - f[k + 2]) - z - w)
        }
      }
      assert.ok(min >= 0.03)
      assert.ok(Math.abs(f[i + 8 * 12 + 1] - base - sheer - 0.075) < 0.004)
      for (let k = i; k < i + 15 * 12; k += 12)
        assert.deepEqual(f.slice(k + 4, k + 7), f.slice(k + 12, k + 15))
    }
})

test('ratlines stay pinned between shrouds with shallow sag at the mastheads', () => {
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  const rows = new Map()
  let ties = 0
  const skip = ratlines(f, (a, b, r, sag, count) => {
    if (count === 1) {
      ties++
      assert.ok(Math.abs(a.distanceTo(b) - 0.044) < 1e-6)
      return
    }
    assert.ok(sag > 0 && sag <= 0.076 && count === (a.y < 16 ? 4 : 2))
    assert(Math.abs(2 * Math.PI * r - 0.0381) < 0.0001, 'Check ratline circumference')
    assert.equal(a.y.toFixed(5), b.y.toFixed(5))
    const mast = a.x > 10 ? 'fore' : a.x < -12 ? 'mizzen' : 'main'
    const key = mast + '/' + Math.sign(a.z) + (a.y > 24.5 ? '/top' : '')
    if (!rows.has(key)) rows.set(key, new Map())
    const bank = rows.get(key),
      y = a.y.toFixed(5)
    if (!bank.has(y)) bank.set(y, [a])
    const pts = bank.get(y)
    assert(pts.at(-1).distanceTo(a) < 0.0001)
    pts.push(b)
  })
  assert.equal(skip.size, 5324, 'Each original half of a rung must be removed')
  assert(ties > 1200)
  assert.equal(rows.size, 12)
  for (const [key, { legs, top }] of shroudBanks(f)) {
    const levels = [...rows.get(key).values()].sort((a, b) => a[0].y - b[0].y)
    assert(levels.length >= 30)
    for (const [i, row] of levels.entries()) {
      const y = row[0].y
      const gap = !top && (i < 6 || i >= levels.length - 6) ? 1 : 0
      assert.equal(row.length, legs.length - 2 * gap)
      if (i) assert(Math.abs(y - levels[i - 1][0].y - 0.3302) < 0.0001)
      for (const [k, point] of row.entries()) {
        const { a, b } = legs[k + gap]
        assert(
          a
            .clone()
            .lerp(b, (point.y - a.y) / (b.y - a.y))
            .distanceTo(point) < 0.0001
        )
      }
    }
  }
})

test('all hammock nets have continuous bound edges and meet their headropes', () => {
  const f = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  let count = 0
  const faces = bindNets(f, (a, b) => {
    const d = Math.hypot(f[a] - f[b], f[a + 1] - f[b + 1], f[a + 2] - f[b + 2])
    assert.ok(d > 0.12 && d < 0.25)
    count++
  })
  assert.equal(faces, 16)
  assert.equal(count, 1184)
  const head = new T.Line3()
  const p = new T.Vector3(),
    q = new T.Vector3()
  let ties = 0
  for (let j = 0; j < f.length; j += 12) {
    if (f[j + 10] !== 2 || Math.abs(f[j + 3] - 0.0075) > 0.00001) continue
    p.fromArray(f, j + 4)
    let h = j + 12
    while (f[h + 10] === 2) h += 12
    for (; f[h + 10] === 0 && Math.abs(f[h + 3] - 0.021) < 1e-5; h += 12) {
      if (p.x < f[h] || p.x > f[h + 4]) continue
      head.start.fromArray(f, h)
      head.end.fromArray(f, h + 4)
      if (head.closestPointToPoint(p, true, q).distanceTo(p) < 0.00001) {
        ties++
        break
      }
    }
  }
  assert.equal(ties, 2116)
})

test('P09 fitted atlas stays registered and the bight clears both rear trucks during recoil', () => {
  const data = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
  const uv = readFileSync(new URL('../src/materials/fitting.bin', import.meta.url))
  const body = new T.Group()
  const guns = battery(data, body, {}, deckY, new Uint16Array(uv.buffer, uv.byteOffset, uv.length / 2))
  assert.equal(guns.length, 104)
  assert.deepEqual(
    guns.filter((g) => g.trial).map((g) => g.name),
    ['MGD_P09']
  )
  const fitted = body.children.filter((o) => o.geometry.attributes.fitting)
  assert.equal(fitted.length, 2)
  for (const m of fitted) {
    const a = m.geometry.attributes
    assert.equal(a.fitting.count, a.position.count)
    assert.equal(m.count, 1)
  }
  const g = guns.find((g) => g.trial)
  g.first = 0
  g.ends = [-1, 1].flatMap((s) =>
    [new T.Vector3(1.6, -0.24, s * 0.91), new T.Vector3(1.6, -0.46, s * 1.05)].map((v) => v.applyMatrix4(g.m))
  )
  const a = new T.BufferAttribute(new Float32Array(52 * 3), 3)
  const b = a.clone()
  let gap = Infinity
  for (let i = 0; i <= 35; i++) {
    mount(g, i * 0.05, g.live)
    drawTackle([g], a, b)
    const inv = g.live.clone().invert()
    for (const j of [0, 26]) {
      const path = [new T.Vector3().fromBufferAttribute(a, j)]
      for (let k = 0; k < 14; k++) path.push(new T.Vector3().fromBufferAttribute(b, j + k))
      for (const pt of new T.CatmullRomCurve3(path).getSpacedPoints(512)) {
        pt.applyMatrix4(inv)
        for (const [x, r] of trucks) {
          const radial = Math.hypot(pt.x - x, pt.y + boreHeight - r) - r
          const axial = Math.abs(Math.abs(pt.z) - 0.489) - 0.082
          gap = Math.min(gap, Math.hypot(Math.max(0, radial), Math.max(0, axial)) - 0.036)
        }
      }
    }
  }
  assert(gap > 0.002, 'breeching clearance ' + gap)
})

test('every gun tier keeps the lip lit, bore occluded and steps painted', () => {
  const data = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
  const body = new T.Group()
  const metalI = new T.MeshBasicMaterial(),
    woodI = new T.MeshBasicMaterial()
  battery(data, body, { metalI, woodI }, deckY)
  let barrels = 0,
    stairs = 0
  for (const m of body.children) {
    if (m.castShadow) continue
    const { position: v, uv, color } = m.geometry.attributes
    if (m.material === metalI) {
      m.geometry.computeBoundingBox()
      const end = m.geometry.boundingBox.max.x
      if (end < 1.55) continue
      let dark = 0,
        lip = 0,
        throat = 0
      for (let i = 0; i < v.count; i++) {
        const d = end - v.getX(i),
          r = Math.hypot(v.getY(i), v.getZ(i))
        if (d < 0.001 && r > 0.14) {
          assert(uv.getX(i) > 0.99)
          lip++
        }
        if (d > 1 && d < 1.03 && r < 0.136) {
          assert(uv.getX(i) < 0.14)
          dark++
        }
        if (d > 0.18 && d < 0.26 && r < 0.136) {
          assert(uv.getX(i) < 0.5)
          throat++
        }
      }
      assert(dark && lip && throat)
      barrels++
    }
    if (m.material === woodI) {
      const steps = new Set(),
        ledges = [new Set(), new Set()]
      for (let i = 0; i < v.count; i++) {
        const value = color.getX(i) ** 2 / carriageOchre[0]
        if (
          value >= 0.85 &&
          value <= 1.1 &&
          Math.abs(color.getY(i) ** 2 - value * carriageOchre[1]) < 0.003
        ) {
          steps.add(Math.round(value * 100))
          if (Math.abs(value - 0.94) < 0.001 && Math.abs(v.getZ(i)) > 0.23)
            for (const y of [-0.406, -0.298, -0.19, -0.082])
              if (Math.abs(v.getY(i) - y) < 0.006) ledges[Number(v.getZ(i) > 0)].add(y)
        }
      }
      if (steps.size > 1) {
        // Each cheek is now two actual planks. Check the painted
        // four-step silhouette on both sides instead of five box colours.
        assert.deepEqual(
          [...steps].sort((a, b) => a - b),
          [94, 100]
        )
        for (const side of ledges) assert.equal(side.size, 4)
        stairs++
      }
    }
  }
  assert.equal(barrels, 10)
  assert.equal(stairs, 8)
})

test('middle battery fire bucket clears the gun through the complete running-in stroke', () => {
  const ship = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
  const guns = battery(ship, new T.Group(), {}, deckY)
  const gun = guns.find((g) => g.name === 'MGD_P09')
  const buckets = []
  racks(
    deckY,
    () => {},
    (a, b, y, z, step) => {
      for (let x = a + 0.32; x < b - 0.2; x += step)
        if (z < 0 && x > 1 && x < 6) buckets.push(new T.Vector3(x, y(x) - 0.434, z))
    }
  )
  assert.equal(buckets.length, 3)
  const v = new T.Vector3()
  let nearest = Infinity
  for (let i = 0; i <= 35; i++) {
    mount(gun, i * 0.05, gun.live)
    for (const m of gun.ms) {
      const vertices = m.geometry.attributes.position
      for (let j = 0; j < vertices.count; j++) {
        v.fromBufferAttribute(vertices, j).applyMatrix4(gun.live)
        for (const p of buckets)
          if (Math.hypot(p.x - v.x, p.z - v.z) < 0.19) nearest = Math.min(nearest, p.y - v.y)
      }
    }
  }
  console.log('Minimum bucket clearance', nearest)
  assert(Number.isFinite(nearest) && nearest > 0.025)
})

test('aftmost upper guns clear the struck screens, chart tub and sideboards throughout recoil', () => {
  const data = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
  const aft = battery(data, new T.Group(), {}, deckY).filter((g) => g.deck === 'UGD' && g.base.x < -23)
  assert.equal(aft.length, 2)
  const p = new T.Vector3()
  for (const gun of aft)
    for (const back of [0, 0.5, 1, 1.25, 1.5, 1.75]) {
      mount(gun, back, gun.live)
      const swept = new T.Box3()
      for (const m of gun.ms) {
        const v = m.geometry.attributes.position
        for (let i = 0; i < v.count; i++)
          swept.expandByPoint(p.fromBufferAttribute(v, i).applyMatrix4(gun.live))
      }
      assert(swept.min.x > -25 && swept.max.x < -23.3)
      assert(swept.min.z > 1.9 || swept.max.z < -1.9)
    }
})

test('deployed guns clear both deadeyes and the full span of each lanyard', () => {
  const data = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
  const guns = battery(data, new T.Group(), {}, deckY)
  const lines = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  const eyes = []
  channels(
    lines,
    { Static_outside: { children: [] } },
    {},
    (g) => {
      if (g.type !== 'ExtrudeGeometry') return
      g.computeBoundingSphere()
      eyes.push(g.boundingSphere)
    },
    {}
  )
  assert.equal(eyes.length, 112)
  assert.equal(guns.length, 104)
  for (const g of guns) {
    const inv = g.live.clone().invert(),
      short = g.k === 'carronade'
    // Conservative chase diameter, including the muzzle mouldings. Sweep a
    // deadeye-sized sphere along the falls, reserving half a sample for error.
    for (let i = 0; i < eyes.length; i += 2) {
      const a = eyes[i],
        b = eyes[i + 1]
      const margin = a.center.distanceTo(b.center) / 64 + Math.max(a.radius, b.radius)
      for (let j = 0; j <= 32; j++) {
        const p = a.center
          .clone()
          .lerp(b.center, j / 32)
          .applyMatrix4(inv)
        const axial = Math.max(0, p.x - (short ? 1.56 : 2.93 + g.shift), 1 - p.x)
        const radial = Math.max(0, Math.hypot(p.y, p.z) - (short ? 0.282 : 0.232))
        assert(Math.hypot(axial, radial) * g.base.scale > margin, g.name + ' station ' + i / 2)
      }
    }
  }
})

test('portable print surfaces and vessel silhouettes survive packing', () => {
  const data = gunzipSync(readFileSync(new URL('../src/materials/walkship.bin', import.meta.url)))
  const { prints, vessels } = JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)))
  assert.equal(prints.length, 13)
  assert.equal(prints.filter(([key]) => key === 'bellin').length, 3)
  for (const [key, w, h, grid] of prints) {
    assert.match(String(key), /^(bellin|[0-9]+)$/)
    assert.ok(readFileSync(new URL('../src/materials/folios/' + key + '.webp', import.meta.url)).length)
    assert.equal(grid.length, (w + 1) * (h + 1) * 3)
    assert.ok(grid.every(Number.isInteger))
  }
  const physic = vessels.filter(
    (v) => v.type === 'bottle' && Math.abs(v.x + 14) < 0.12 && Math.abs(v.z + 0.22) < 0.02
  )
  assert.equal(physic.length, 2)
  assert.equal(vessels.length, 78)
  for (const { r, h, profile } of vessels) {
    assert.ok(r > 0 && h > 0 && profile.length > 5)
    const heights = profile.map((p) => p[1])
    assert.ok(Math.min(...heights) < 0.04 && Math.max(...heights) > 0.94)
  }
})
test('packed battery, moving blocks and truck contact with cambered decks', () => {
  const data = gunzipSync(readFileSync(new URL('../src/materials/walkship.bin', import.meta.url)))
  const { guns, ropes } = JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)))
  const src = new Float32Array(data.buffer, data.byteOffset + data.length - ropes * 52, ropes * 13)
  assert.equal(guns.length, 104)
  const start = bindTackle(guns, src)
  const a = new T.BufferAttribute(new Float32Array(ropes * 3), 3),
    b = a.clone()
  const vec = (attr, i) => new T.Vector3().fromBufferAttribute(attr, i)
  let error = 0
  for (const g of guns) {
    g.live = new T.Matrix4()
    g.base.deckY = deckY
  }
  const body = new T.Group()
  const dye = new T.BufferAttribute(new Float32Array(ropes * 4), 4)
  const target = guns.find((g) => g.name === 'MGD_P09')
  const update = closeBreeching(body, new T.MeshBasicMaterial(), [target], { rP: a, rQ: b, rY: dye })
  const mesh = body.children[0]
  for (const back of [0, 0.6, 1.25, 1.75]) {
    for (const g of guns) mount(g, back, g.live)
    const run = new Float32Array(ropes)
    drawTackle(guns, a, b, (i, d) => {
      run[i] = d
    })
    a.needsUpdate = true
    const eye = { position: vec(a, target.first) }
    update(eye)
    assert(mesh.visible)
    assert.equal(dye.getZ(target.first), -1)
    assert.equal(dye.getZ(target.first + 14), -1)
    const pos = mesh.geometry.attributes.position
    const normal = mesh.geometry.attributes.normal
    const count = mesh.geometry.drawRange.count
    for (let t = 0; t < count; t += 3) {
      const i = mesh.geometry.index.getX(t)
      assert(Number.isFinite(vec(pos, i).length()))
      assert(Math.abs(vec(normal, i).length() - 1) < 0.001)
    }
    // The baked valley is recessed but cannot collapse to a hollow strand.
    // Check a whole ring at every recoil position, including occluded flanks.
    const radii = Array.from({ length: 18 }, (_, i) => vec(pos, i).distanceTo(eye.position))
    const valley = Math.min(...radii)
    const crest = Math.max(...radii)
    assert(valley > 0.021 && valley < 0.024 && crest > 0.033 && crest < 0.035)
    const finish = mesh.geometry.attributes.uv1
    for (let i = 0; i < count; i += 18 * 6) {
      const first = mesh.geometry.index.getX(i)
      assert(vec(pos, first).distanceTo(vec(pos, first + 18)) < 1e-6)
      assert(finish.getX(first) <= -1)
      assert(Math.abs(finish.getY(first + 18) - finish.getY(first) - 6 * Math.PI) < 1e-5)
      assert(finish.getX(first + 19) < finish.getX(first))
    }
    const { stride, heavyIndices, slotIndices } = mesh.userData.rig
    assert.equal(count, 2 * slotIndices)
    for (let k = 0; k <= 18; k++) {
      const opposite = stride + 18 - k
      assert(vec(pos, k).distanceTo(vec(pos, opposite)) < 1e-5)
      assert(vec(normal, k).distanceTo(vec(normal, opposite)) < 1e-5)
    }
    for (let side = 0; side < 2; side++)
      for (let lead = 0; lead < 3; lead++) {
        const start = target.first + 26 * side + 14 + lead * 4
        const idx = slotIndices * side + heavyIndices + ((slotIndices - heavyIndices) * lead) / 3
        const left = mesh.geometry.index.getX(idx)
        const right = mesh.geometry.index.getX(idx + (slotIndices - heavyIndices) / 3 - 18 * 6) + 19
        for (const [j, centre] of [
          [left, vec(a, start)],
          [right, vec(b, start + 3)],
        ]) {
          for (let k = 0; k < 18; k++) {
            const radius = vec(pos, j + k).distanceTo(centre)
            assert(radius > 0.008 && radius < 0.0132)
          }
        }
      }
    const colors = mesh.geometry.attributes.color
    for (let i = 0; i < 18; i += 6) assert(colors.getX(i) < colors.getX(i + 3))
    const version = normal.version
    update({ position: eye.position.clone().add(new T.Vector3(0, 3.175, 0)) })
    assert.equal(normal.version, version)
    assert(Math.abs(dye.getZ(target.first + 14) + 0.5) < 1e-5)
    assert(Math.abs(vec(pos, 0).distanceTo(eye.position) - 0.5 * radii[0]) < 1e-5)
    update({ position: new T.Vector3(40, 60, 20) })
    assert(!mesh.visible)
    assert.equal(dye.getZ(target.first), 0)
    assert.equal(dye.getZ(target.first + 25), 0)
    for (const g of guns) {
      const local = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(g.live)
      for (const [j, s] of [-1, 1].entries()) {
        const k = g.first + 26 * j
        if (back === 0)
          assert(local(-0.195, 0, 0).distanceTo(new T.Vector3().fromArray(src, 13 * k)) < 0.1, g.name)
        assert(vec(a, k).distanceTo(local(-0.194, 0.077, 0)) < 1e-5)
        assert(vec(b, k + 13).distanceTo(g.ends[2 * j]) < 1e-5)
        assert(vec(b, k + 21).distanceTo(g.ends[2 * j + 1]) < 1e-5)
        for (let i = 0; i < 26; i++) {
          if ([0, 14, 18, 22].includes(i)) assert.equal(run[k + i], 0)
          else {
            const j = k + i - 1
            assert(vec(a, j + 1).equals(vec(b, j)))
            assert(Math.abs(run[j + 1] - run[j] - vec(a, j).distanceTo(vec(b, j))) < 0.00001)
          }
        }
        if (g.k !== 'gun') continue
        assert(vec(a, k + 18).distanceTo(local(0.268, -0.455, s * 0.501)) < 1e-5)
        for (const [x] of trucks) {
          const p = local(x, -boreHeight, 0.488 * s)
          error = Math.max(error, Math.abs(p.y - deckY(p.x, g.base.level, p.z)))
        }
      }
    }
  }
  let prev
  const turns = []
  looseFall(guns, (a, b) => {
    if (prev) assert(a.equals(prev))
    const floor = deckY(b.x, 2.9, b.z)
    assert(b.y >= floor + 0.01199)
    turns.push(b)
    prev = b
  })
  assert(prev)
  // Ignore adjacent segments along the same turn.
  for (let i = 17; i < turns.length; i++)
    for (let j = i + 5; j < turns.length; j++)
      assert(turns[i].distanceTo(turns[j]) >= 0.024, 'overlapping turns')
  assert.equal(fallContact(T, []), null)
  const contact = fallContact(T, guns).geometry.attributes.position
  assert(contact.count >= 192)
  for (let i = 0; i < contact.count; i++) {
    const lift = contact.getY(i) - deckY(contact.getX(i), 2.9, contact.getZ(i))
    assert(lift > 0.002 && lift < 0.003)
  }
  console.log('Worst wheel-plane residual (mm)', error * 1000)
  assert(error < 0.005)
  src[start * 13 + 3] = 0
  assert.throws(() => bindTackle(guns, src), /packing/)
})
test('portable gun detail includes blocks at both fall terminations', () => {
  const g = gunFittings(T)
  for (const side of [-1, 1]) {
    const end = new T.Vector3(0.268, -0.455, 0.501 * side)
    let distance = Infinity
    for (let i = 0; i < g.attributes.position.count; i++) {
      if (g.attributes.grain.getW(i) === 1)
        distance = Math.min(
          distance,
          end.distanceTo(new T.Vector3().fromBufferAttribute(g.attributes.position, i).divideScalar(450))
        )
    }
    assert(distance < 0.06)
  }
  assert(g.attributes.position.count / 3 < 1800)
})

test('square canvas normals remain unit length and preserve the original facing', async () => {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const { sails } = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
  let tested = 0
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getName().startsWith('Sail_') || sails[node.getName().slice(5)]?.type !== 'square') continue
    const mesh = node.getMesh().listPrimitives()[0],
      attr = mesh.getAttribute('NORMAL')
    const geometry = new T.BufferGeometry().setIndex(new T.BufferAttribute(mesh.getIndices().getArray(), 1))
    const normals = new T.BufferAttribute(attr.getArray(), 3, attr.getNormalized()),
      before = normals.clone()
    geometry.setAttribute('normal', normals)
    fairCanvas(geometry)
    const a = new T.Vector3(),
      b = new T.Vector3()
    let changed = 0
    for (let i = 0; i < normals.count; i++) {
      a.fromBufferAttribute(normals, i)
      b.fromBufferAttribute(before, i)
      assert.ok(Math.abs(a.length() - 1) < 0.002)
      assert.ok(a.dot(b) > 0.8)
      if (a.dot(b) < 0.99) changed++
    }
    assert.ok(changed > 0)
    tested++
  }
  assert.equal(tested, Object.values(sails).filter((s) => s.type === 'square').length)
})

test('battery profiles preserve the deck bearing, winding and closed cross sections', async () => {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const inside = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
  const group = new T.Group(),
    body = new T.Group()
  const M = { paint: 'W_paint', deck: 'W_deck', wood: 'W_wood', metal: 'W_metal', cloth: 'W_cloth' }
  const stock = new Set()
  for (const primitive of inside.getMesh().listPrimitives()) {
    const material = primitive.getMaterial().getName()
    if (!Object.values(M).includes(material)) continue
    const g = new T.BufferGeometry()
    for (const [key, name] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = primitive.getAttribute(name)
      g.setAttribute(key, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    g.setIndex(new T.BufferAttribute(primitive.getIndices().getArray(), 1))
    group.add(new T.Mesh(g, material))
    if (material === M.paint)
      for (let i = 0; i < g.attributes.position.count; i++)
        stock.add(new T.Vector3().fromBufferAttribute(g.attributes.position, i).toArray().join(','))
  }
  const positions = group.children.map((o) => o.geometry.attributes.position.clone())
  const fit = clearBatteryScreens(group, M, deckY)
  // A move must translate every corner of each triangle equally, including
  // parts sharing a batch with the removed screens.
  group.children.forEach(({ geometry: g }, index) => {
    const a = positions[index],
      b = g.attributes.position
    for (let t = 0; t < g.index.count; t += 3) {
      const i = g.index.getX(t)
      for (let axis = 0; axis < 3; axis++) {
        const delta = b.getComponent(i, axis) - a.getComponent(i, axis)
        for (let j = 1; j < 3; j++) {
          const k = g.index.getX(t + j)
          assert(Math.abs(b.getComponent(k, axis) - a.getComponent(k, axis) - delta) < 0.00001)
        }
      }
    }
  })
  assert.deepEqual(fit, { screens: 96, boards: 31, charts: 9 })
  // Exercise the installed geometry too. The contact pass trims the
  // bottom corners of each support to the sloping deck before joinery.
  for (const { geometry: g, material } of group.children)
    if (material === M.deck) {
      const p = g.attributes.position
      for (const b of components(g)) {
        if (!b.size.every((v, i) => Math.abs(v - [0.2, 0.4, 0.04][i]) < 0.002)) continue
        for (const t of b.faces)
          for (let j = 0; j < 3; j++) {
            const id = g.index.getX(t + j)
            if (p.getY(id) < b.mid[1]) p.setY(id, b.lo[1] + 0.018)
          }
      }
    }
  const stats = dressBattery(group, M, body, deckY)
  assert.deepEqual(stats, { beams: 71, tables: 40, benches: 80, trestles: 160 })
  const {
    position: p,
    normal: n,
    uv1,
  } = body.children.find((o) => o.material === M.paint).geometry.attributes
  assert.equal(uv1.count, p.count)
  for (let j = 0; j < p.count; j++) assert(Math.abs(uv1.getX(j) + 0.43) < 0.0001)
  const edges = new Map()
  const v = (attr, i) => new T.Vector3().fromBufferAttribute(attr, i)
  for (let i = 0; i < p.count; i += 3) {
    const pts = [0, 1, 2].map((k) => v(p, i + k))
    const face = new T.Triangle(...pts).getNormal(new T.Vector3())
    const ids = pts.map((q) => q.toArray().join(','))
    for (let j = 0; j < 3; j++) {
      const normal = v(n, i + j)
      assert(face.dot(normal) > 0.8)
      if (normal.y > 0.95) assert(stock.has(ids[j]))
      const a = ids[j],
        b = ids[(j + 1) % 3],
        key = [a, b].sort().join('/')
      edges.set(key, (edges.get(key) || 0) + 1)
    }
  }
  for (const count of edges.values()) assert.equal(count, 2)
})
