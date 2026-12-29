import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { axisProbe, clothProbe } from '../src/axisProbe.js'
import { patterns } from '../src/woolD.js'
import { components, replaceParts } from '../src/components.js'
import { primeShip } from '../src/primer.js'
import { opticalBounds, refitOptics, trimOptics } from '../src/glassBounds.js'
import { surfacePacker } from '../src/sectors.js'
import { workshop } from '../src/battery.js'
import { restoreField } from '../src/packedField.js'
import { packField } from '../pack-fields.mjs'
import { BALLAST, behindShell, canSeeHold, cargoHold, holdSight } from '../src/hold.js'
import { weld, splitSurface } from '../src/sectorData.js'
import { prepareSurfaces, stageSurfaces } from '../src/sectorJobs.js'
import { shell } from '../src/broadside.js'

test('Port linings preserve the outermost face, station and row edges, and open gaps', () => {
  // Two sides and two independently sloping layers on each side.
  const positions = []
  for (const side of [-1, 1])
    for (const width of [2, 3])
      for (const [lo, hi] of [
        [-1.2, 1],
        [1.5, 6.25],
      ])
        for (const [x, y] of [
          [-3, lo],
          [-3, hi],
          [4, lo],
          [4, lo],
          [-3, hi],
          [4, hi],
        ])
          positions.push(x, y, side * (width + 0.05 * x + 0.02 * y))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i))
  const distance = shell(g, -2)
  for (const side of [-1, 1])
    for (const x of [-3, -1, 0, 0.25, 3, 4]) {
      assert.equal(distance(x, 1.25, side), 0)
      for (const y of [-1.2, -0.5, 0, 1, 1.5, 4, 6.25])
        assert(Math.abs(distance(x, y, side) - (3 + 0.05 * x + 0.02 * y)) < 0.00001)
    }
})

test('Sector welding preserves every corner including split UVs, dye, finish and normal seams', () => {
  const mesh = workshop().part('cloth', new T.BoxGeometry(1, 1, 1), [0.25, 0.32, 0.4])
  const attrs = mesh.attributes
  for (let i = 0; i < attrs.uv1.count; i += 7) attrs.uv1.setXY(i, -1.18, 210 + i)
  const faces = Array.from({ length: attrs.position.count / 3 }, (_, i) => i * 3)
  const { buffers, indices } = weld(attrs, faces)
  for (const [name, attr] of Object.entries(attrs))
    for (let j = 0; j < indices.length; j++)
      for (let k = 0; k < attr.itemSize; k++)
        assert.equal(buffers[name][indices[j] * attr.itemSize + k], attr.array[j * attr.itemSize + k], name)
})

test('Every component can break a weld and new attributes still participate', () => {
  // Fourteen unique corners and one repeat. Change just one of the
  // thirteen values at each corner, including both packed map channels.
  const attrs = {}
  let next = 1
  for (const [name, d] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['uv', 2],
    ['uv1', 2],
  ]) {
    const array = new Float32Array(d * 15)
    for (let k = 0; k < d; k++) array[next++ * d + k] = 0.25
    attrs[name] = { array, itemSize: d }
  }
  const faces = [0, 3, 6, 9, 12]
  const expected = Array.from({ length: 15 }, (_, i) => i % 14)
  const fast = weld(attrs, faces)
  assert.deepEqual([...fast.indices], expected)
  attrs.mask = { array: new Float32Array(4 * 15), itemSize: 4 }
  const slow = weld(attrs, faces)
  assert.deepEqual(fast.indices, slow.indices)
  for (const key of Object.keys(fast.buffers)) assert.deepEqual(fast.buffers[key], slow.buffers[key])
  attrs.mask.array[59] = 1
  const last = weld(attrs, faces)
  assert.equal(last.indices[14], 14)
  assert.deepEqual(last.buffers.mask, attrs.mask.array)
})

test('A worker failure leaves all workshop buffers usable for inline completion', async () => {
  const g = workshop().part('wood', new T.PlaneGeometry(4, 4, 48, 48), [0.1, 0.13, 0.08])
  const a = { geometry: g },
    b = { geometry: g }
  const expected = await splitSurface(g.attributes, [])
  assert(expected.some((s) => s.reduced))
  for (const live of [false, true]) {
    const report = {}
    let terminated = 0
    const result = await prepareSurfaces([{ parent: a }, { parent: b }], [], live, report, () => ({
      postMessage(payload, transfer) {
        structuredClone(payload, { transfer })
        throw Error('No worker asset')
      },
      terminate() {
        terminated++
      },
    }))
    assert.equal(terminated, report.workers)
    assert.equal(report.fallback, live)
    assert.equal(report.work.length, 2)
    for (const task of report.work) {
      assert.equal(task.faces, g.attributes.position.count / 3)
      assert.ok(task.start <= task.end)
      assert.ok([task.bins, task.reduce, task.weld].every((t) => Number.isFinite(t) && t >= 0))
    }
    assert.deepEqual(result.get(a), expected)
    assert.deepEqual(result.get(b), expected)
  }
})

test('Overlapped assembly keeps only matching surfaces and retries changed or added pieces', async () => {
  const make = () => ({
    parent: { geometry: new T.BoxGeometry(0.4, 0.7, 1, 4, 5, 8).toNonIndexed() },
    protect: false,
  })
  const jobs = Array.from({ length: 6 }, make)
  const early = stageSurfaces(jobs, [], () => ({
    postMessage({ attributes, leads }) {
      const times = {}
      splitSurface(attributes, leads, times).then(
        (parts) => this.onmessage({ data: { parts, times } }),
        (error) => this.onmessage({ data: { error: String(error) } })
      )
    },
    terminate() {},
  }))
  const position = jobs[1].parent.geometry.attributes.position
  position.setX(3, 12)
  position.needsUpdate = true
  const normal = jobs[2].parent.geometry.attributes.normal
  normal.array = normal.array.slice()
  normal.array[0] = 0.83
  jobs[3].parent.geometry = make().parent.geometry
  jobs[4].protect = true
  const removed = jobs.pop()
  jobs.push(make())
  const report = {}
  const parts = await early(jobs, report)
  assert.equal(report.fallback, false)
  assert.equal(report.overlapped, 1)
  assert.equal(report.work.length, 11)
  assert(!parts.has(removed.parent))
  for (const job of jobs) {
    const expected = await splitSurface(job.parent.geometry.attributes, [])
    assert.deepEqual(parts.get(job.parent), expected)
  }
  assert.equal(stageSurfaces(jobs, [], null), undefined)
})

test('Cargo stays cold at sea, appears on the first slice, and survives a return trip', () => {
  for (const live of [true, false]) {
    const body = new T.Group()
    const hold = cargoHold(body, live)
    let built = 0
    hold.add((group) => {
      built++
      const rock = new T.Object3D(),
        keg = new T.Object3D()
      rock.userData.shingle = true
      keg.userData.cooperage = 'near'
      rock.count = 10
      keg.count = 3
      group.add(rock, keg)
    })
    hold.seal()
    assert.equal(built, live ? 0 : 1)
    const sea = new T.Vector3(38, 4, 127)
    for (const p of [sea, new T.Vector3(2, 14, 146), new T.Vector3(28, -4.8, 14)]) {
      assert.equal(hold.step(p, false), !live)
      assert.equal(built, live ? 0 : 1)
    }
    assert(hold.step(sea, true))
    assert.equal(hold.stats.instances, 13)
    assert.equal(hold.casks.length, 1)
    assert.equal(hold.ballast.length, 1)
    const owner = hold.casks[0].parent
    if (!live) assert.equal(owner, body)
    hold.step(sea, false)
    assert.equal(owner.visible, !live)
    assert(hold.step(new T.Vector3(7, -4.4, 0), false))
    assert(owner.visible)
    assert.equal(built, 1)
  }
})

test('No sightline through a possible hold opening is culled', () => {
  for (const z of [-8, 0, 8])
    for (const x of [-22, 0, 22])
      for (const y of [-7, -3])
        for (const i of [-34, 0, 34])
          for (const j of [-9, 0, 9])
            for (const distance of [0.9, 1, 2, 12, 50]) {
              const eye = new T.Vector3(x, y, z).lerp(new T.Vector3(i, 0.4, j), distance)
              assert(canSeeHold(eye, false), eye.toArray().join(','))
            }
})

test('Cargo can be seen along the full aperture of each hatch from either rendering convention', () => {
  for (const coordinateSystem of [T.WebGLCoordinateSystem, T.WebGPUCoordinateSystem]) {
    const cam = new T.PerspectiveCamera(34, 1.78, 0.05, 600)
    cam.coordinateSystem = coordinateSystem
    cam.updateProjectionMatrix()
    const f = new T.Frustum(),
      m = new T.Matrix4()
    for (const [x, w, r] of [
      [-8.25, 1.05, 0.9],
      [5.6, 1.6, 1.2],
      [13.9, 1, 0.9],
    ])
      for (const side of [-1, 1])
        for (const edge of [-1, 1])
          for (const y of [-2, 0, 2, 4.5, 7, 11, 44, 200]) {
            // Through opposite corners of the hatch trunk at y=5.45
            // and y=-1.6. Include rays nearly grazing the coaming.
            const at = (h) =>
              new T.Vector3(x + (side * w * (h - 1.92)) / 3.99, h, (edge * r * (h - 1.92)) / 3.99)
            const p = cam.position.copy(at(y))
            cam.lookAt(at(-6.2))
            cam.updateMatrixWorld(true)
            f.setFromProjectionMatrix(
              m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
              coordinateSystem
            )
            assert.equal(holdSight(p, false, f), 3, [x, side, edge, y].join(','))
          }
  }
})

test('A sightline through a theoretical hatch pair still has to clear the lower hull', () => {
  const h = cargoHold(new T.Group(), true)
  const seen = []
  h.add(() => seen.push('stone'), BALLAST)
  h.add(() => seen.push('cask'))
  h.seal()
  for (const [x, y, z] of [
    [-36, 2, 12],
    [36, 2, 12],
    [38, 2, 0],
    [38, 2, 4],
    [-38, 2, 16],
  ])
    for (const sign of [-1, 1]) {
      const p = new T.Vector3(x, y, sign * z)
      assert.equal(h.step(p, false), false, p.toArray().join(','))
      assert.deepEqual(seen, [])
      assert.equal(holdSight(p, true), 3)
    }
})

test('Hidden rock does not build with the barrels, and slice and deck views can alternate', () => {
  const ship = new T.Group()
  const h = cargoHold(ship, true)
  const seen = []
  h.add(() => seen.push('rock'), BALLAST)
  h.add(() => seen.push('barrels'))
  h.seal()
  const eye = (...a) => new T.Vector3(...a)
  const helm = eye(-17, 9.7, 1.33)
  const bay = eye(-50.93, 8.09, 6.7)
  const p = eye(5.4, 4.82, 0.55)
  const camera = new T.PerspectiveCamera(45, 16 / 9, 0.02, 2000)
  camera.position.copy(p)
  camera.lookAt(5.4, 8, 1)
  camera.updateMatrixWorld()
  const f = new T.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  )
  for (const q of [helm, eye(-24.6, 8.13, 2.85), eye(-83.08, 99.22, -73.96)]) assert(!h.step(q, false))
  assert(!h.step(p, false, f))
  assert.deepEqual(seen, [])
  assert(h.step(bay, false))
  assert.deepEqual(seen, ['barrels'])
  assert(!h.stats.stonesLoaded)
  assert(h.step(p, false))
  assert.deepEqual(seen, ['barrels', 'rock'])
  assert(h.stats.stonesActive)
  assert(!h.step(helm, false))
  assert(h.step(helm, true, f))
  assert(h.stats.stonesActive && h.stats.casksActive)
  assert(!h.step(helm, false))
  assert.deepEqual(seen, ['barrels', 'rock'])
})

test('Enclosed workshops stay cold on approach and visible through any possible opening', () => {
  const b = new T.Box3(new T.Vector3(-24, -6.6, -7), new T.Vector3(24, 0.45, 7))
  for (const p of [new T.Vector3(38, 6.2, 127), new T.Vector3(-1, 5, -128), new T.Vector3(40, -3, 0)]) {
    assert(behindShell(p, b, false))
    assert(!behindShell(p, b, true))
  }
  for (const y of [-6.6, -1, 0.45])
    for (const x of [-24, 0, 24])
      for (const z of [-7, 0, 7])
        for (const i of [-34, 0, 34])
          for (const j of [-9, 0, 9])
            for (const t of [0.5, 1, 2, 20, 90]) {
              const eye = new T.Vector3(x, y, z).lerp(new T.Vector3(i, 1.2, j), t)
              assert(!behindShell(eye, b, false), eye.toArray().join(','))
            }
})

test('Published fields preserve every light sample and carving byte', () => {
  const dir = new URL('../dist/assets/', import.meta.url)
  const files = readdirSync(dir)
  for (const name of ['probes', 'interior', 'chisel', 'ropes', 'kelvin']) {
    const plain = name === 'chisel' || name === 'ropes'
    const file = files.filter(
      (n) =>
        n.startsWith((plain ? 'packed-' : name === 'kelvin' ? 'planes-' : 'grid320-') + name + '-') &&
        n.endsWith('.bin')
    )
    assert.equal(file.length, 1, name)
    const bytes = readFileSync(new URL(file[0], dir))
    const path = name === 'ropes' || name === 'kelvin' ? '../public/ship/' : '../src/materials/'
    const input = readFileSync(new URL(path + name + '.bin', import.meta.url))
    const expected = name === 'interior' || name === 'kelvin' ? gunzipSync(input) : input
    const raw = gunzipSync(bytes)
    const restored = plain ? raw : Buffer.from(restoreField(raw, name === 'kelvin' ? 0 : 320))
    assert(restored.equals(expected), name + ' lost fidelity')
    assert(bytes.length < input.length * 0.8, name + ' transfer increased')
  }
  const wrap = Buffer.from([255, 0, 1, 2, 0, 255, 255, 0, 0, 1, 0, 255])
  assert(Buffer.from(restoreField(gunzipSync(packField(wrap)))).equals(wrap))
  for (const width of [1, 2, 3, 5])
    assert(Buffer.from(restoreField(gunzipSync(packField(wrap, width)), width)).equals(wrap))
  assert.throws(() => restoreField(wrap.subarray(1)), /Truncated/)
})

test('Indexed garment probes hit the same fold as a complete two-sided triangle scan', () => {
  let hits = 0,
    misses = 0
  for (const [[, xyz, indices]] of patterns)
    for (const axis of [0, 2])
      for (const dir of [-1, 1]) {
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
        g.setIndex(indices)
        if (!axis) g.rotateY(Math.PI / 2)
        g.translate(-12, 8.5, 2.25)
        const fast = clothProbe(g, axis, dir)
        const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))
        const ray = new T.Raycaster()
        for (let i = -8; i <= 8; i++)
          for (const depth of [0.125, 0.25, 0.297, 0.38]) {
            const point = [-12, 8.5 - depth, 2.25]
            point[axis] += dir * 0.5
            point[2 - axis] += i / 32
            ray.set(new T.Vector3(...point), new T.Vector3().setComponent(axis, -dir))
            const hit = ray.intersectObject(mesh, false)[0]
            const p = fast(point, 0.002)
            if (hit) {
              hits++
              assert(p)
              p[axis] -= dir * 0.002
              assert(hit.point.distanceTo(new T.Vector3(...p)) < 1e-10)
            } else {
              misses++
              assert.equal(p, null)
            }
          }
      }
  assert(hits > 100 && misses > 20)
})

test('Welding preserves split seams, unrounded extents, material filters and face order', () => {
  const g = new T.BufferGeometry()
  const coords = [-1, 0, 0, 0, 1, 0, 0, 0, 0, -0.00002, 0, 0, 1, 0, 0, 0.5, 0.5, 0, 3, 0, 0, 4, 1, 0, 4, 0, 0]
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  const c = new Uint8Array(coords.length)
  c[9] = 255
  g.setAttribute('color', new T.Uint8BufferAttribute(c, 3, true))
  g.setIndex([0, 1, 2, 6, 7, 8, 3, 4, 5])
  const all = components(g)
  assert.deepEqual(
    all.map((o) => o.faces),
    [[0, 6], [3]]
  )
  assert.deepEqual(all[0].lo, [-1, 0, 0])
  assert.deepEqual(all[0].hi, [1, 1, 0])
  assert.equal(components(g, (r) => r > 0)[0].lo[0], Math.fround(-0.00002))
  replaceParts(g, all, (b) => b.mid[0] < 2)
  assert.deepEqual([...g.index.array], [6, 7, 8])
})

test('Fitting filters receive exact RGB channels for both packed and strided dyes', () => {
  const g = new T.BoxGeometry(1, 2, 3, 5, 6, 8)
  const n = g.attributes.position.count
  const values = Uint16Array.from({ length: 4 * n }, (_, i) => (i * 913 + 53) & 65535)
  values.set([0, 65535, 371, 543])
  const interleaved = new T.InterleavedBuffer(new Uint16Array(6 * n), 6)
  for (let j = 0; j < n; j++) interleaved.array.set(values.subarray(j * 4, j * 4 + 4), j * 6 + 1)
  const results = []
  for (const attr of [
    new T.InterleavedBufferAttribute(interleaved, 4, 1, true),
    new T.BufferAttribute(values, 4, true),
    new T.BufferAttribute(values, 4, false),
  ]) {
    g.setAttribute('color', attr)
    let count = 0
    const parts = components(g, (r, green, b, i) => {
      assert.equal(i, g.index.array[count * 3])
      count++
      assert.deepEqual([r, green, b], [attr.getX(i), attr.getY(i), attr.getZ(i)])
      return green > r && b > green
    })
    assert.equal(count, g.index.count / 3)
    assert(parts.length > 0)
    results.push(parts.map((x) => x.faces))
  }
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(results[1], results[2])
})

test('Repeated workshop attributes are exact through the final partial copy', () => {
  const { part } = workshop()
  const g = part('wood', new T.CylinderGeometry(0.1, 0.1, 0.4, 11), [0.1, 0.2, 0.3], 0.47, 0.2, 0.76)
  for (const [name, data] of [
    ['color', [0.1, 0.2, 0.3].map(Math.sqrt)],
    ['uv', [Math.sqrt(0.76), 1]],
    ['uv1', [0.47, 0.8]],
  ]) {
    const a = g.attributes[name]
    assert.equal(a.count, g.attributes.position.count)
    for (let j = 0; j < a.array.length; j++) assert.equal(a.array[j], Math.fround(data[j % data.length]))
  }
})

test('Stern probes keep the nearest shell in each direction, including bin boundaries', () => {
  const g = new T.SphereGeometry(3, 48, 32).translate(-26, 0, 0)
  const find = axisProbe(g, 2, 3, -22)
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  for (let k = -10; k <= 10; k++)
    for (let h = -10; h <= 10; h++)
      for (const d of [-1, 1]) {
        const from = [-26 + k / 3, h / 3, d * 0.5]
        ray.set(new T.Vector3(...from), new T.Vector3(0, 0, d))
        assert.equal(find(from, d), ray.intersectObject(mesh, false)[0]?.distance ?? Infinity)
      }
})

test('Batched workshop preserves reused sources, edited grips, non-indexed pieces and surface seams', () => {
  const { part, finish } = workshop()
  const source = new T.CylinderGeometry(0.46, 0.78, 1.5, 11, 3)
  const dye = [0.6, 0.5, 0.45]
  const original = source.toNonIndexed()
  const snap = part('wood', source, dye, 0.87, 0.002, 0.04)
  source.rotateY(0.6).translate(4, 2, -1)
  dye[0] = 0.04
  const custom = part('wood', source, dye)
  custom.translate(0, 0.5, 0)
  custom.attributes.color.setXYZ(12, 0.1, 0.2, 0.3)
  custom.attributes.uv1.setXY(13, 1.23, -1.2)
  const plank = part('wood', new T.BoxGeometry(4, 2, 1).toNonIndexed(), [0.45, 0.32, 0.27])
  const tip = part('wood', new T.SphereGeometry(0.3, 7, 5), [0.21, 0.1, 0.19])
  const [[key, result]] = finish()
  assert.equal(key, 'wood')
  assert.deepEqual(snap.attributes.position.array, original.attributes.position.array)
  assert.deepEqual(snap.attributes.normal.array, original.attributes.normal.array)
  assert.equal(snap.attributes.color.array[0], Math.fround(Math.sqrt(0.6)))
  assert.equal(snap.attributes.uv.array[0], Math.fround(0.2))
  for (const [channel, a] of Object.entries(result.attributes)) {
    assert.deepEqual(
      [...a.array],
      [snap, custom, plank, tip].flatMap((g) => [...g.attributes[channel].array])
    )
  }
  const rebuilt = finish()[0][1]
  for (const [name, a] of Object.entries(rebuilt.attributes))
    assert.deepEqual(a.array, result.attributes[name].array)
})

test('Opaque imported surfaces share RGB layouts and retain the exact paint at either source depth', () => {
  for (const ArrayType of [Uint8Array, Uint16Array]) {
    const full = ArrayType === Uint8Array ? 255 : 65535
    const factor = 65535 / full
    for (const alpha of [full, full - 1]) {
      const original = new T.BufferAttribute(
        new ArrayType([17, 42, full, full, 0, full, full - 3, alpha]),
        4,
        true
      )
      const store = surfacePacker()
      function apply(color) {
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3))
        g.setAttribute('color', color)
        store(g, true)
        return g.attributes.color
      }
      const a = apply(original)
      assert.equal(apply(original), a)
      assert.equal(a.itemSize, alpha === full ? 3 : 4)
      assert.equal(a.count, 2)
      assert.equal(a.normalized, true)
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < a.itemSize; j++)
          assert.equal(a.array[i * a.itemSize + j], original.array[i * 4 + j] * factor)
      const active = original.clone().setUsage(T.DynamicDrawUsage)
      assert.equal(apply(active), active)
    }
  }
})

test('RGB hull views share one padded source and retain alpha at both sides of the packing threshold', () => {
  for (const count of [272, 311]) {
    const values = Uint16Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? 65534 : i * 13))
    const color = new T.BufferAttribute(values, 4, true)
    const pack = surfacePacker(undefined, true)
    const apply = (a) => {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3))
      g.setAttribute('color', a)
      pack(g)
      return g.attributes.color
    }
    const rgb = apply(color)
    assert.equal(rgb.itemSize, 3)
    assert.equal(rgb.array, values)
    assert.equal(rgb.data.stride, 4)
    assert.equal(rgb, apply(color))
    assert.equal(rgb.count, count)
    for (let i = 0; i < count; i++) {
      assert.equal(values[i * 4 + 3], 65534)
      for (let j = 0; j < 3; j++) assert.equal(rgb.getComponent(i, j), color.getComponent(i, j))
    }
    if (count >= 300) {
      // Loose pieces such as the spyglass start with float dye, pack
      // after welding and must reuse the same pipeline as the hull.
      const raw = new T.Float32BufferAttribute(
        Array.from(values, (v) => v / 65535),
        4
      )
      const packed = apply(raw)
      assert.equal(packed.itemSize, 3)
      assert.deepEqual(packed.array, values)
    }
    const dynamic = color.clone().setUsage(T.DynamicDrawUsage)
    assert.equal(apply(dynamic), dynamic)
  }
})

test('Hull primer covers each layout once, handles a failed list and leaves no temporary geometry in the scene', async () => {
  const scene = new T.Scene()
  const m = new T.MeshBasicMaterial()
  const M = new Proxy(
    {},
    { get: (materials, key) => (materials[key] ??= new T.MeshBasicMaterial({ name: key })) }
  )
  const sea = new T.Mesh(new T.PlaneGeometry(20, 20, 12, 12), m)
  for (const failed of [true, false]) {
    const seen = new Set()
    let errors = 0,
      lists = 0
    const pass = {
      async compileAsync() {
        const group = scene.children[0]
        for (const mesh of group.children) {
          if (!mesh.visible) continue
          if (seen.has(mesh) || mesh.geometry.attributes.position.count !== 3) errors++
          seen.add(mesh)
        }
        if (++lists === 2 && failed) throw Error('Unavailable GPU pipeline')
      },
    }
    const done = primeShip({}, scene, pass, M, null, [sea])
    // The next pass can start before the driver has finished this one.
    assert.equal(scene.children[0].visible, false)
    if (failed) await assert.rejects(done, /Unavailable/)
    else (await done)()
    assert.equal(errors, 0)
    assert.equal(seen.size, 24)
    assert.equal(lists, 4)
    const samples = [...seen]
    assert.equal(samples.filter((o) => o.material === m).length, 1)
    assert.ok(sea.geometry.attributes.position.count > 3)
    for (const material of ['cloth', 'flame']) {
      const raw = samples.find(
        (o) => o.material.name === material && o.geometry.attributes.color.array instanceof Float32Array
      )
      assert.equal(raw.geometry.attributes.color.itemSize, 3)
    }
    assert.equal(scene.children.length, 0)
  }
})

test('Fixed panes follow late refits and crop only whole ends, preserving the transparent draw order', () => {
  for (const indexed of [false, true]) {
    const g = new T.BufferGeometry()
    const part = () => new T.BoxGeometry(1, 1, 1)
    const pieces = []
    const points = []
    for (let i = 0; i < 5; i++) {
      const p = part()
        .translate(i * 3, 0, 0)
        .toNonIndexed()
      p.computeBoundingBox()
      pieces.push(p)
      points.push(...p.attributes.position.array)
    }
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    if (indexed) g.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i))
    g.computeBoundingBox()
    const mesh = new T.Mesh(g)
    const bounds = (mesh.userData.opticalBounds = opticalBounds(g, pieces, true))
    const retained = bounds.panes[1]
    const shown = new Set([retained, bounds.panes[3]])
    const visible = (box) => shown.has(box)
    assert.equal(trimOptics(mesh, visible, false), true)
    assert.deepEqual(g.drawRange, { start: 36, count: 108 })
    const p = g.attributes.position
    for (let i = 36; i < 72; i++) p.setX(i, p.getX(i) + 30)
    g.computeBoundingBox()
    refitOptics(g, bounds)
    assert.equal(bounds.panes[1], retained)
    assert(retained.containsPoint(new T.Vector3(33, 0, 0)))
    assert(!retained.containsPoint(new T.Vector3(3, 0, 0)))
    assert(bounds.box.containsBox(retained))
    shown.delete(retained)
    assert(trimOptics(mesh, visible, false))
    assert.deepEqual(g.drawRange, { start: 108, count: 36 })
    shown.clear()
    assert.equal(trimOptics(mesh, visible, false), false)
    assert(trimOptics(mesh, visible, true))
    assert.deepEqual(g.drawRange, { start: 0, count: Infinity })
  }
})
