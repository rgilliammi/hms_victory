import { readFileSync } from 'node:fs'
import { bracePlan } from '../src/braces.js'
import { fittedPatch, probeSite } from './fit-clearance.mjs'

// Read the submitted attributes. A correct procedural plan does not
// guarantee that a thin run or a moving shell survived the export.
function installed({ expected, shells }) {
  const portable = window.aboard?.game
  const { ship, sim } = portable || window.victory
  const runs = portable ? ship.ropes.map(({ o }) => o) : [ship.ropes]
  const groups = portable ? [ship.blocks] : ship.rig.children.filter((o) => o.geometry?.attributes?.bP)
  const matches = (p, i, v) => Math.hypot(p.getX(i) - v.x, p.getY(i) - v.y, p.getZ(i) - v.z) < 0.032
  let strips = 0
  for (const mesh of runs) {
    const { rP, rQ, rX, rY, A, B, L } = mesh.geometry.attributes
    const a = A || rP,
      b = B || rQ
    for (let i = 0; i < a.count; i++) {
      if ((L || rX).getX(i) > 0) continue
      if (Math.max(a.getY(i), b.getY(i)) < 7.3) continue
      const u = L ? L.getZ(i) : rY.getX(i)
      const v = L ? L.getW(i) : rY.getY(i)
      if (u > 12 || v > 12) continue
      const long = Math.abs(a.getY(i) - b.getY(i)) > 6
      if (
        long &&
        a.getY(i) > 18 &&
        b.getY(i) < 10 &&
        Math.abs(Math.abs(b.getZ(i)) - 0.45) < 0.0002 &&
        (Math.abs(b.getX(i) + 2) < 0.002 || Math.abs(b.getX(i) - 22.4) < 0.002)
      )
        throw Error('Superseded brace still drawn')
      for (const line of expected) {
        if (line.found || u !== line.i || v !== line.j || Math.abs(a.getW(i) - line.r) > 0.0001) continue
        if (matches(a, i, line.a) && matches(b, i, line.b)) {
          line.found = true
          strips++
          break
        }
      }
    }
  }
  if (strips !== expected.length)
    throw Error('Missing rope ' + JSON.stringify(expected.find((r) => !r.found)))
  const brace = { ...sim.brace },
    sheet = sim.sheet
  const point = ship.root.position.clone()
  let travel = 0,
    frames = 0
  const initial = new Map()
  try {
    for (const angle of [-0.8, -0.4, 0, 0.4, 0.8]) {
      for (const k in sim.brace) sim.brace[k] = angle
      sim.sheet = angle
      sim.pose(0)
      if (!portable) ship.rig.userData.sortBlocks(window.victory.camera)
      for (const { p, bone } of shells) {
        let found = false
        for (const { geometry: g } of groups) {
          const { bP, bC } = g.attributes
          for (let i = 0; i < g.instanceCount; i++) {
            if (bC.getX(i) !== bone || !matches(bP, i, p)) continue
            point.fromBufferAttribute(bP, i).applyMatrix4(sim.bones[bone])
            if (!frames) initial.set(p, point.clone())
            else if (angle === 0.8 && bone) {
              if (!(initial.get(p).distanceTo(point) > 3)) throw Error('Static block on moving spar')
              travel++
            } else if (!bone && initial.get(p).distanceTo(point) > 0.0001)
              throw Error('Guide left its fitting')
            found = true
            break
          }
          if (found) break
        }
        if (!found) throw Error('Missing block ' + JSON.stringify({ p, bone }))
      }
      frames++
    }
  } finally {
    Object.assign(sim.brace, brace)
    sim.sheet = sheet
    sim.pose(0)
    if (!portable) ship.rig.userData.sortBlocks(window.victory.camera)
  }
  if (travel !== 24) throw Error('Check moving blocks')
  return { strips, frames, travel }
}

export async function checkBraces(page, distant = false) {
  const data = (path) => readFileSync(new URL('../public/ship/' + path, import.meta.url))
  const bytes = data('ropes.bin')
  const { routes, runs } = bracePlan(
    new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4),
    JSON.parse(data('ship.json'))
  )
  const shells = routes.flatMap(({ k, guide, pendant }) => [
    { p: guide, bone: k >= 10 ? 12 : 0 },
    ...(pendant ? [{ p: pendant, bone: k }] : []),
  ])
  const result = await page.evaluate(installed, {
    expected: runs.filter(({ a, b, i, j }) => i || j || a.distanceTo(b) > 1),
    shells,
  })
  // A line ending at an outboard block or passing through uncut
  // bulwarks would still look credible from far away.
  for (const { k, s, guide: p } of routes) {
    if (k !== 5) continue
    const x = p.x,
      y = p.y,
      z = p.z
    const patch = await page.evaluate(fittedPatch, [
      x - 0.14,
      y - 0.15,
      s > 0 ? z - 0.71 : z - 0.1,
      x + 0.14,
      y + 0.15,
      s > 0 ? z + 0.1 : z + 0.71,
      distant,
    ])
    const ray = probeSite(patch)
    for (const off of [-0.021, 0, 0.021]) {
      const hits = ray([x + off, y, z - s * 0.101], [x + off, y, z - s * 0.611])
      if (hits.length) throw Error('Plugged main brace chase ' + JSON.stringify(hits[0]))
    }
    const solid = ray([x + 0.128, y, z - 0.73 * s], [x + 0.128, y, z + 0.04 * s])
    if (solid.length < 2) throw Error('No wall beside the chase')
  }
  return result
}
