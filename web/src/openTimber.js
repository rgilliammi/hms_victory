import * as T from 'three/webgpu'
import { deckY } from './deckLevel.js'

// All deck openings pass through both the planks and their separately
// assembled soffit. The reveal is hidden inside the coaming or sill.
export function openPlanks({ node, M, body }, bounds) {
  const layers = { top: 0, soffit: 0 }
  for (const mesh of [...node.Static_outside.children, ...node.Static_inside.children])
    if (mesh.material === M.deck) layers.top += openTimber(mesh.geometry, bounds)
  for (const mesh of body.children)
    if (mesh.name === 'Planking soffit and hatch reveals') layers.soffit += openTimber(mesh.geometry, bounds)
  if (!layers.top || !layers.soffit) throw Error('An opening missed a layer of planking')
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
  const split = (i, j, a, v) => {
    const t = (v - coord(i, a)) / (coord(j, a) - coord(i, a))
    const pos = [0, 1, 2].map((k) => (k === a ? v : coord(i, k) * (1 - t) + coord(j, k) * t))
    return count + extra.push({ i, j, t, pos }) - 1
  }
  let tris = geo.index.array,
    changed = 0
  for (const [lo, hi] of bounds) {
    const retained = []
    face: for (let k = 0; k < tris.length; k += 3) {
      const i = tris[k],
        j = tris[k + 1],
        l = tris[k + 2]
      for (let a = 0; a < 3; a++) {
        const x = coord(i, a),
          y = coord(j, a),
          z = coord(l, a)
        if (Math.max(x, y, z) <= lo[a] || Math.min(x, y, z) >= hi[a]) {
          retained.push(i, j, l)
          continue face
        }
      }
      changed++
      let inside = [i, j, l]
      for (let a = 0; a < 3 && inside.length >= 3; a++)
        for (const side of [1, -1]) {
          const v = side === 1 ? lo[a] : hi[a],
            out = [],
            keep = []
          let u = inside.at(-1)
          for (const w of inside) {
            const du = (coord(u, a) - v) * side,
              dw = (coord(w, a) - v) * side
            if (du * dw < 0) {
              const s = split(u, w, a, v)
              out.push(s)
              keep.push(s)
            }
            if (dw <= 0) out.push(w)
            if (dw >= 0) keep.push(w)
            u = w
          }
          if (out.some((t) => coord(t, a) !== v))
            for (let t = 1; t < out.length - 1; t++) retained.push(out[0], out[t], out[t + 1])
          inside = keep
          if (inside.length < 3) break
        }
    }
    tris = retained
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
  geo.setIndex(tris)
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return changed
}
