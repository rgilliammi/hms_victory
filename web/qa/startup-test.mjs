import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { axisProbe, clothProbe } from '../src/axisProbe.js'
import { patterns } from '../src/woolD.js'
import { components, replaceParts } from '../src/components.js'
import { workshop } from '../src/battery.js'
import { restoreField } from '../src/packedField.js'
import { packField } from '../pack-fields.mjs'
import { behindShell, canSeeHold, cargoHold } from '../src/hold.js'
import { weld, splitSurface } from '../src/sectorData.js'
import { prepareSurfaces } from '../src/sectorJobs.js'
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
    assert.deepEqual(result.get(a), expected)
    assert.deepEqual(result.get(b), expected)
  }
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
  for (const name of ['probes', 'interior', 'chisel', 'ropes']) {
    const plain = name === 'chisel' || name === 'ropes'
    const file = files.filter(
      (n) => n.startsWith((plain ? 'packed-' : 'planes-') + name + '-') && n.endsWith('.bin')
    )
    assert.equal(file.length, 1, name)
    const bytes = readFileSync(new URL(file[0], dir))
    const path = name === 'ropes' ? '../public/ship/' : '../src/materials/'
    const input = readFileSync(new URL(path + name + '.bin', import.meta.url))
    const expected = name === 'interior' ? gunzipSync(input) : input
    const raw = gunzipSync(bytes)
    const restored = plain ? raw : Buffer.from(restoreField(raw))
    assert(restored.equals(expected), name + ' lost fidelity')
    assert(bytes.length < input.length * 0.8, name + ' transfer increased')
  }
  const wrap = Buffer.from([255, 0, 1, 2, 0, 255, 255, 0, 0, 1, 0, 255])
  assert(Buffer.from(restoreField(gunzipSync(packField(wrap)))).equals(wrap))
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
