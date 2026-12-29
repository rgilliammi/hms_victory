import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { bool, vec3 } from 'three/tsl'
import {
  chairDrape,
  seatPapers,
  cabinChart,
  paperMesh,
  levelChartTable,
  chartTableY,
  chartRise,
} from '../src/cabinDetails.js'
import { deckY } from '../src/deckLevel.js'
import { patterns } from '../src/woolD.js'

test('both desk coat lapels and all their buttons land on the slumped wool', () => {
  const [, cut, index] = patterns[1][0]
  const points = new Float32Array(cut.length)
  for (let i = 0; i < cut.length; i += 3) points.set(chairDrape(cut[i], cut[i + 1], cut[i + 2]), i)
  const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(points, 3)).setIndex(index)
  const probe = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  const project = (side, u, v) => {
    const x = side * (0.006 + 0.018 * (1 - v) + 0.012 * Math.sin(Math.PI * v) + (0.082 - 0.033 * v) * u)
    const drop = 0.096 + 0.298 * v + 0.025 * u * (1 - v)
    ray.set(new T.Vector3(...chairDrape(x, -drop, 0.5)), new T.Vector3(0, 0, -1))
    assert(ray.intersectObject(probe, false).length > 0, 'Unseated trim')
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 36; j++) project(side, i / 8, j / 36)
    for (let j = 0; j < 9; j++) project(side, 0.72, 0.05 + j * 0.112)
  }
  // Check that the return straddles the chair rail, and the hem clears the sole.
  const yoke = patterns[1][1][1]
  const support = new T.Box3()
  for (let i = 0; i < yoke.length; i += 3) {
    const z = yoke[i + 2]
    const tuck = z < 0 ? Math.min(1, -z / 0.019) * Math.min(0.031, Math.max(0, -yoke[i + 1]) * 0.145) : 0
    const v = new T.Vector3(...chairDrape(yoke[i], yoke[i + 1], z - tuck, 1))
    if (Math.abs(v.z + 0.0017) < 0.0125) assert(v.y > -0.0125, 'Yoke through chair rail')
    if (v.z < 0.012) assert(Math.abs(v.x) < 0.18, 'Yoke through chair post')
    if (v.y > -0.012) support.expandByPoint(v)
  }
  assert(support.min.z < -0.014 && support.max.z > 0.014 && support.max.x - support.min.x > 0.1)
  for (let i = 0; i < points.length; i += 3)
    assert(7.724 + points[i + 1] > deckY(-26.9 + points[i], 5.1, -0.58 + points[i + 2]))
})

test('the collar folds forward and the caught cuff rests across the coat', () => {
  const pieces = patterns[1].map(([, xyz], piece) => {
    const points = []
    for (let i = 0; i < xyz.length; i += 3) {
      const v = new T.Vector3(...chairDrape(xyz[i], xyz[i + 1], xyz[i + 2], piece))
      assert(7.724 + v.y > deckY(-26.9 + v.x, 5.1, -0.58 + v.z), 'Cloth through floor')
      points.push(v)
    }
    return points
  })
  const bounds = pieces.map((p) => new T.Box3().setFromPoints(p))
  const meets = (a, b, distance) =>
    pieces[a].some((v) => pieces[b].some((p) => p.distanceToSquared(v) < distance * distance))
  for (const leaf of [2, 9]) {
    assert(bounds[leaf].max.y < 0 && bounds[leaf].max.z > 0.12)
    assert(meets(leaf, 0, 0.005), 'Detached collar')
  }
  assert(meets(4, 0, 0.01), 'Unsupported cuff')
  assert(bounds[11].min.y < bounds[4].min.y - 0.2)
  for (const cuff of [4, 11]) {
    assert(meets(cuff, cuff - 1, 0.003))
    for (let i = 1; i <= 4; i++) assert(meets(cuff, cuff + i, 0.008), 'Detached cuff trim')
  }
})

async function cabin() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const source = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
  const M = { paint: 'W_paint', metal: 'W_metal', cloth: 'W_cloth', wood: 'W_wood' }
  const children = Object.values(M).map((material) => {
    const m = source.find((p) => p.getMaterial().getName() === material)
    const geometry = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
    for (const [name, attr] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
      ['normal', 'NORMAL'],
    ]) {
      const a = m.getAttribute(attr)
      geometry.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return { material, geometry }
  })
  return { M, children }
}

test('the round top supports the glass, decanter and chart at their interaction height', async () => {
  const { M, children } = await cabin()
  const g = children.find((o) => o.material === M.wood).geometry
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  function gap(x, z) {
    // Cast below the original wooden ruler, separated later by charts().
    ray.set(new T.Vector3(x, chartTableY + 0.0002, z), new T.Vector3(0, -1, 0))
    return chartTableY - ray.intersectObject(mesh, false)[0].point.y
  }
  assert(gap(-27.26, 1.75) > 0.01)
  levelChartTable({ Static_inside: { children } }, M)
  for (const [x, z] of [
    [-27.27, 1.65],
    [-27.22, 1.95],
    [-26.73, 2.081],
    [-26.835, 1.52],
    [-26.59, 1.78],
    [-26.8, 1.7],
  ]) {
    assert(Math.abs(gap(x, z)) < 0.00001)
  }
  for (let j = 0; j <= 32; j++)
    for (let i = 0; i <= 60; i++) {
      const u = i / 30 - 1,
        v = j / 16 - 1
      const h = 0.0004 + chartRise(u, v)
      assert(h >= 0.0006 && h < 0.0063)
      if (Math.abs(u) < 0.85 && v < 0) assert(h < 0.0007, 'Paper through parallel rule')
      if (Math.abs(u) < 0.7 && Math.abs(v) < 0.86) assert(Math.abs(h - 0.0007) < 0.00011)
    }
})

test('the chart rests on the cambered floorcloth and the stationary props follow its slope', async () => {
  const { M, children } = await cabin()
  const pos = children[0].geometry.attributes.position
  // The bottom cover of each stack should touch the chart. One used to
  // project through the floor and the other hovered several cm above.
  const covers = [[], []]
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    if (Math.abs(pos.getY(i) - 6.6304) > 0.003) continue
    if (Math.abs(children[0].geometry.attributes.color.getX(i) - 0.4) > 0.001) continue
    if (Math.abs(x + 25.85) < 0.15 && Math.abs(z + 0.37) < 0.16) covers[0].push(i)
    if (Math.abs(x + 24.93) < 0.15 && Math.abs(z - 0.11) < 0.16) covers[1].push(i)
  }
  const offset = (p, i) => p.getY(i) - deckY(p.getX(i), 5.1, p.getZ(i))
  const gaps = () => covers.map((ids) => Math.min(...ids.map((i) => offset(pos, i))))
  assert(gaps()[0] < 0 && gaps()[1] > 0.04)
  seatPapers({ Static_inside: { children } }, M, deckY)
  for (const gap of gaps()) assert(Math.abs(gap - 0.0141) < 0.001)
  const chart = cabinChart(deckY, { colorNode: vec3(1), userData: { print: 'bellin' } }, () => bool(true))
  assert.equal(chart.material.userData.print, 'bellin')
  const p = chart.geometry.attributes.position
  const shade = chart.geometry.attributes.pageShade
  assert.equal(shade.count, p.count)
  assert.ok(shade.array.every((x) => x >= 0))
  assert.ok(Math.min(...shade.array) < 0.35 && Math.max(...shade.array) > 0.6)
  const flat = paperMesh(new T.PlaneGeometry(2, 1, 8, 3), chart.material)
  assert.equal(flat.material, chart.material)
  assert.equal(flat.geometry.attributes.pageShade.count, flat.geometry.attributes.position.count)
  assert.ok(flat.geometry.attributes.pageShade.array.every((x) => x < 0))
  for (let i = 0; i < p.count; i++) {
    const h = offset(p, i)
    assert(h > 0.013 && h < 0.022)
    if (Math.hypot(p.getX(i) + 25.85, p.getZ(i) + 0.37) < 0.15) assert(h < 0.014)
  }
  const shadow = chart.children[0].geometry.attributes.position
  for (let i = 0; i < shadow.count; i++) assert(Math.abs(offset(shadow, i) - 0.01295) < 0.00001)
})
