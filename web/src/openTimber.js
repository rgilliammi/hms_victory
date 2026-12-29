import * as T from 'three/webgpu'
import { deckY } from './deckLevel.js'
import { registerOpenings } from './deckSight.js'

// All deck openings pass through both the planks and their separately
// assembled soffit. The reveal is hidden inside the coaming or sill.
export function openPlanks({ node, M, body }, bounds) {
  const layers = { top: 0, soffit: 0 }
  for (const mesh of [...node.Static_outside.children, ...node.Static_inside.children])
    if (mesh.material === M.deck) layers.top += openTimber(mesh.geometry, bounds)
  for (const mesh of body.children)
    if (mesh.name === 'Planking soffit and hatch reveals') layers.soffit += openTimber(mesh.geometry, bounds)
  if (!layers.top || !layers.soffit) throw Error('An opening missed a layer of planking')
  registerOpenings(body, bounds)
  return layers
}
export function openHatches(ship, hatches) {
  return openPlanks(
    ship,
    hatches.map(([x, d, w, l]) => {
      const y = deckY(x, d)
      return [
        [x - w / 2 - 0.004, y - 0.217, -l / 2 - 0.004],
        [x + w / 2 + 0.004, y + 0.181, l / 2 + 0.004],
      ]
    })
  )
}

// Cut a rectangular opening through indexed, already shaded planking. Split
// crossing triangles at each face of the opening. Keep every exterior piece,
// carrying normals, colour, UVs and baked illumination through the same cut.
// The caller supplies solid jambs and coamings to finish the exposed edges.
export function openTimber(geo, bounds) {
  if (!geo.index || !bounds.length) return 0
  const p = geo.attributes.position,
    count = p.count
  const attrs = Object.entries(geo.attributes),
    extra = []
  const coord = (i, a) => (i < count ? p.getComponent(i, a) : extra[i - count].pos[a])
  let tris = geo.index.array,
    changed = 0
  for (const [lo, hi, planes] of bounds) {
    // Only collect replaced triangles. With seven small hatchways the
    // overwhelming majority of the ship is unchanged on every cut.
    const patches = []
    let length = tris.length
    face: for (let k = 0; k < tris.length; k += 3) {
      const i = tris[k],
        j = tris[k + 1],
        l = tris[k + 2]
      for (let a = 0; a < 3; a++) {
        const x = coord(i, a),
          y = coord(j, a),
          z = coord(l, a)
        if (Math.max(x, y, z) <= lo[a] || Math.min(x, y, z) >= hi[a]) continue face
      }
      // Additional inward-facing planes allow a splayed jamb or
      // polygonal bore. The box above is then only a broad-phase bound.
      if (planes) {
        for (const [x, y, z, d] of planes) {
          if (coord(i, 0) * x + coord(i, 1) * y + coord(i, 2) * z > d) continue
          if (coord(j, 0) * x + coord(j, 1) * y + coord(j, 2) * z > d) continue
          if (coord(l, 0) * x + coord(l, 1) * y + coord(l, 2) * z <= d) continue face
        }
      }
      let inside = [i, j, l]
      const retained = []
      for (let n = 0; n < (planes?.length ?? 6) && inside.length >= 3; n++) {
        const a = n >> 1,
          side = n % 2 === 0 ? 1 : -1
        const v = planes ? 0 : side === 1 ? lo[a] : hi[a]
        const plane = planes?.[n]
        const distance = plane
          ? (t) => coord(t, 0) * plane[0] + coord(t, 1) * plane[1] + coord(t, 2) * plane[2] - plane[3]
          : (t) => (coord(t, a) - v) * side
        const out = [],
          keep = []
        let u = inside.at(-1),
          du = distance(u)
        for (const w of inside) {
          const dw = distance(w)
          if (du * dw < 0) {
            const t = plane ? du / (du - dw) : (v - coord(u, a)) / (coord(w, a) - coord(u, a))
            const pos = [0, 1, 2].map((c) =>
              !plane && c === a ? v : coord(u, c) * (1 - t) + coord(w, c) * t
            )
            const s = count + extra.push({ i: u, j: w, t, pos }) - 1
            out.push(s)
            keep.push(s)
          }
          if (dw <= 0) out.push(w)
          if (dw >= 0) keep.push(w)
          u = w
          du = dw
        }
        if (out.length >= 3 && out.some((t) => distance(t) !== 0))
          for (let t = 1; t < out.length - 1; t++) retained.push(out[0], out[t], out[t + 1])
        inside = keep
      }
      patches.push({ k, retained })
      length += retained.length - 3
    }
    if (!patches.length) continue
    changed += patches.length
    const Index = count + extra.length >= 65535 ? Uint32Array : Uint16Array
    const next = new Index(length)
    let a = 0,
      b = 0
    for (const { k, retained } of patches) {
      if (k > a) next.set(tris.subarray(a, k), b)
      b += k - a
      next.set(retained, b)
      b += retained.length
      a = k + 3
    }
    next.set(tris.subarray(a), b)
    tris = next
  }
  if (!changed) return 0
  if (extra.length)
    for (const [name, src] of attrs) {
      const n = src.itemSize,
        data = new src.array.constructor((count + extra.length) * n)
      const dst = new T.BufferAttribute(data, n, src.normalized)
      if (src.isInterleavedBufferAttribute) {
        for (let i = 0; i < count; i++)
          for (let a = 0; a < n; a++) dst.setComponent(i, a, src.getComponent(i, a))
      } else data.set(src.array)
      extra.forEach(({ i, j, t }, k) => {
        for (let a = 0; a < n; a++)
          dst.setComponent(count + k, a, dst.getComponent(i, a) * (1 - t) + dst.getComponent(j, a) * t)
      })
      geo.setAttribute(name, dst)
    }
  geo.setIndex(new T.BufferAttribute(tris, 1))
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return changed
}
