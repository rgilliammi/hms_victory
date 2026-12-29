import { Matrix4, Vector3 } from 'three'
import { hawse } from '../src/hawse.js'
import { fittedPatch, probeSite } from './fit-clearance.mjs'

// Move actual lid instances via the simulation. Reading just the requested
// angle could let a missing portable batch or a broken instance update pass.
function gates() {
  const mobile = window.aboard?.game
  const { ship, sim } = mobile || window.victory
  const leaves = ship.lids.filter((l) => l.m.elements[12] > 23.7 && Math.abs(l.m.elements[13] - 4.85) < 0.16)
  if (leaves.length !== 4 || new Set(leaves.map((l) => l.im)).size !== 1)
    throw Error('Missing split port shutters')
  if (!mobile && (ship.openings.length !== 90 || ship.J.lids.length !== 88))
    throw Error('Check secondary bow openings')
  const g = leaves[0].im.geometry,
    p = g.attributes.position,
    ids = g.index?.array
  const verts = new Float32Array((ids?.length ?? p.count) * 3),
    scale = mobile ? 450 : 1
  for (let i = 0; i < verts.length / 3; i++) {
    const k = ids ? ids[i] : i
    for (let a = 0; a < 3; a++) verts[i * 3 + a] = p.getComponent(k, a) / scale
  }
  const original = sim.ports,
    want = sim.portsWant
  function state(e) {
    sim.portsWant = sim.ports = e
    sim.pose(0)
    return leaves.map((l) => {
      const m = l.m.clone()
      l.im.getMatrixAt(l.i, m)
      return m.invert().toArray()
    })
  }
  try {
    return {
      vertices: new Uint8Array(verts.buffer).toBase64(),
      closed: state(0),
      swing: state(0.55),
      open: state(1),
    }
  } finally {
    state(original)
    sim.portsWant = want
  }
}

export async function checkBow(page, low = false) {
  const { vertices, closed, swing, open } = await page.evaluate(gates)
  const leaf = probeSite([{ object: 'shutter', material: 'paint', vertices }])
  const hits = (state, a, b) =>
    state.some((matrix) => {
      const m = new Matrix4().fromArray(matrix)
      return leaf(a.clone().applyMatrix4(m).toArray(), b.clone().applyMatrix4(m).toArray()).length > 0
    })
  const pass = probeSite(await page.evaluate(fittedPatch, [23.42, 4.25, -5.95, 25.3, 5.4, 5.95, low]))
  const through = probeSite(await page.evaluate(fittedPatch, [26.7, 3.16, -2.53, 28.95, 4.41, 2.53, low]))
  const samples = { ports: 0, cables: 0, liners: 0 }
  for (const side of [-1, 1]) {
    const c = new Vector3(24.39, 4.848, 4.895 * side)
    const out = new Vector3(0.435, 0.147, 0.888 * side).normalize()
    const t = out
        .clone()
        .cross(new Vector3(0, 1, 0))
        .normalize(),
      u = t.clone().cross(out)
    const pt = (x, y, z) => c.clone().addScaledVector(out, x).addScaledVector(u, y).addScaledVector(t, z)
    for (const z of [-0.35, -0.22, -0.04, 0.04, 0.22, 0.35])
      for (const y of [-0.292, -0.14, 0, 0.14, 0.292]) {
        const a = pt(-0.59, y, z),
          b = pt(0.68, y, z)
        const hit = pass(a.toArray(), b.toArray())[0]
        if (hit) throw Error('Timber across the bow port ' + JSON.stringify({ side, y, z, hit }))
        if (!hits(closed, a, b) || hits(open, a, b) || (Math.abs(z) < 0.2 && hits(swing, a, b)))
          throw Error('Check travel of split shutters ' + JSON.stringify({ side, y, z }))
        samples.ports++
      }
    // Require timber around the clear aperture. A deleted side panel is
    // just as serious as a surviving sheet across an apparent opening.
    for (const [y, z] of [
      [0.37, 0],
      [-0.37, 0],
      [0, -0.435],
      [0, 0.435],
    ]) {
      const hit = pass(pt(-0.59, y, z).toArray(), pt(0.33, y, z).toArray())
      if (hit.length < 2) throw Error('Missing jamb or sill ' + JSON.stringify({ side, y, z }))
    }
    for (const spare of [false, true]) {
      const { at } = hawse(side, spare)
      for (let i = 0; i < 12; i++) {
        const theta = (i * Math.PI) / 6
        const along = (r) =>
          through(
            at(-0.86, r * Math.sin(theta), r * Math.cos(theta)).toArray(),
            at(0.28, r * Math.sin(theta), r * Math.cos(theta)).toArray()
          )
        const edge = along(0.218)
        if (edge.length < 2 || edge[0].distance > 0.3 || edge.at(-1).distance < 0.92)
          throw Error('Missing hawse lining ' + JSON.stringify({ side, spare, i, edge }))
        const bore = along(0.143)
        // The spare has a recessed plug. The silhouette of a painted
        // black disk at the outer lip is not a hawse hole.
        if (
          spare
            ? bore.length !== 2 ||
              Math.abs(bore[0].distance - 0.517) > 0.015 ||
              Math.abs(bore[1].distance - 0.682) > 0.015
            : bore.length
        )
          throw Error('Blind or obstructed hawse ' + JSON.stringify({ side, spare, i, bore }))
        samples.liners++
      }
      if (spare) continue
      for (let j = 0; j < 54; j++) {
        const d = -0.796 + 0.021 * j
        const section = through(at(d, -0.168).toArray(), at(d, 0.168).toArray())
        const first = section[0]?.distance,
          last = section.at(-1)?.distance
        if (!(first > 0.008 && first < 0.114 && last > 0.22 && last < 0.328 && last - first > 0.14))
          throw Error('Anchor cable gap or inner obstruction ' + JSON.stringify({ side, d, section }))
        samples.cables++
      }
    }
  }
  return samples
}
