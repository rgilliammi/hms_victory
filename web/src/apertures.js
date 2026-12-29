import { screenDX, screenDY, doorX, doorY, doorZ } from './helmLayout.js'
import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import { registerOpenings } from './deckSight.js'
import { helmFront } from './steering.js'

// The two aftermost upper battery carriages run directly through the
// outboard screens in the original export. Strike those removable panels
// while retaining the door jambs and the pair of centre lights.
export function clearBatteryScreens(group, M, deckY) {
  let screens = 0,
    boards = 0,
    charts = 0
  for (const { geometry: g, material } of group.children) {
    if (![M.paint, M.wood, M.cloth, M.metal].includes(material)) continue
    const p = g.attributes.position
    const parts = components(
      g,
      (_r, _g, _b, i) => Math.abs(p.getX(i) + 24.1) < 1 && Math.abs(p.getY(i) - 7.2) < 1.7
    )
    // Take the sideboards and chart tub, including the loose objects on
    // them, outside the entire swept volume of the trucks at closed ports.
    for (const b of parts) {
      const [x, y, z] = b.mid
      if (y < 6.15 || y > 7.75) continue
      const chart = Math.abs(x + 24.6) < 0.26 && Math.abs(z - 3.7) < 0.28
      const board = Math.abs(x + 23.6) < 0.38 && Math.abs(Math.abs(z) - 2.8) < 0.75
      if (!chart && !board) continue
      if (chart) charts++
      else boards++
      const dy = chart
        ? deckY(-25.2, 5.1, 4.05) - deckY(-24.6, 5.1, 3.7)
        : deckY(-23, 5.1, 2.8) - deckY(-23.6, 5.1, 2.8)
      const vertices = new Set()
      for (const j of b.faces) for (let k = j; k < j + 3; k++) vertices.add(g.index.getX(k))
      for (const i of vertices)
        p.setXYZ(i, p.getX(i) + (chart ? -0.6 : 0.6), p.getY(i) + dy, p.getZ(i) + (chart ? 0.35 : 0))
    }
    if (material === M.paint)
      replaceParts(g, parts, (b) => {
        const remove =
          Math.abs(b.mid[0] + 24.1) < 0.006 &&
          b.mid[1] > 5.75 &&
          b.mid[1] < 8.55 &&
          Math.abs(b.mid[2]) > 1.82 &&
          b.faces.length === 12
        if (remove) screens++
        return remove
      })
  }
  return { screens, boards, charts }
}

// Subtract convex volumes from only the triangles in their bounding boxes.
// Interpolate every exported attribute so new edges retain grain and illumination.
function pierce(g, cuts) {
  const idx = g.index.array,
    attrs = Object.entries(g.attributes)
  const data = Object.fromEntries(attrs.map(([key, a]) => [key, Array.from(a.array)]))
  const p = data.position,
    out = []
  function split(a, b, t) {
    const i = p.length / 3
    for (const [key, attr] of attrs) {
      const n = attr.itemSize,
        d = data[key]
      for (let j = 0; j < n; j++) d.push(d[n * a + j] * (1 - t) + d[n * b + j] * t)
    }
    return i
  }
  for (let j = 0; j < idx.length; j += 3) {
    const a = idx[j],
      b = idx[j + 1],
      c = idx[j + 2]
    let polys
    for (const { min, max, planes, backing } of cuts) {
      let skip = false
      for (let k = 0; k < 3; k++) {
        const x = p[a * 3 + k],
          y = p[b * 3 + k],
          z = p[c * 3 + k]
        if (Math.min(x, y, z) >= max[k] || Math.max(x, y, z) <= min[k]) {
          skip = true
          break
        }
      }
      if (skip) continue
      // The gallery window frames and all five glazing bars are in
      // the very same paint batch as the sheet behind them.
      if (backing && g.attributes.color.getX(a) > 0.2) continue
      const next = []
      for (let poly of polys ?? [[a, b, c]]) {
        for (const [nx, ny, nz, d] of planes) {
          const distance = (i) => p[3 * i] * nx + p[3 * i + 1] * ny + p[3 * i + 2] * nz - d
          const inside = [],
            outside = []
          for (let k = 0; k < poly.length; k++) {
            const i = poly[k],
              l = poly[(k + 1) % poly.length],
              u = distance(i),
              v = distance(l)
            if (u <= 0) inside.push(i)
            if (u >= 0) outside.push(i)
            if (u * v < 0) {
              const q = split(i, l, u / (u - v))
              inside.push(q)
              outside.push(q)
            }
          }
          if (outside.length > 2) next.push(outside)
          poly = inside
          if (inside.length < 3) break
        }
      }
      polys = next
    }
    if (!polys) out.push(a, b, c)
    else
      for (const poly of polys)
        for (let k = 1; k < poly.length - 1; k++) out.push(poly[0], poly[k], poly[k + 1])
  }
  for (const [key, attr] of attrs)
    g.setAttribute(
      key,
      new T.BufferAttribute(new attr.array.constructor(data[key]), attr.itemSize, attr.normalized)
    )
  g.setIndex(out)
  g.computeBoundingBox()
  g.computeBoundingSphere()
}
function volume(center, w, h, d, a = 0) {
  const U = [Math.cos(a), 0, Math.sin(a)],
    V = [0, 1, 0],
    W = [-Math.sin(a), 0, Math.cos(a)]
  const planes = []
  for (const [axis, r] of [
    [U, w],
    [V, h],
    [W, d],
  ])
    for (const sign of [-1, 1]) {
      const v = axis.map((x) => x * sign)
      planes.push([...v, v.reduce((t, x, i) => t + x * center[i], r)])
    }
  const radius = [Math.abs(U[0]) * w + Math.abs(W[0]) * d, h, Math.abs(U[2]) * w + Math.abs(W[2]) * d]
  return { min: center.map((x, i) => x - radius[i]), max: center.map((x, i) => x + radius[i]), planes }
}
// The ship narrows faster at the head of the stern lights than the frame.
// Flare just the inner lining into the outboard reveal. Its paired backing
// follows it so cutting a deeper opening cannot expose the unpainted skin.
export function fitSternReturns(g, lining) {
  const { position: p, color: c } = g.attributes
  const taper = (low, high, v) => T.MathUtils.smoothstep(v, low, high)
  let count = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (x > -29.65 || y < 7.68 || y > 11.42 || Math.abs(z) < 4.4) continue
    if (lining && (Math.abs(c.getX(i) - 0.7) > 0.003 || Math.abs(c.getY(i) - 0.539) > 0.003)) continue
    const high = y > 9.5
    const edge = high ? 4.803 : 5.135
    const centre = high ? 10.57 : 8.53
    const inside = Math.abs(z)
    const change =
      (edge - inside + (lining ? 0 : 0.005)) *
      taper(0, 1.26, -29.65 - x) *
      taper(0, 0.32, 0.88 - Math.abs(y - centre))
    if (change <= 0) continue
    p.setZ(i, z + Math.sign(z) * change)
    count++
  }
  if (count) {
    p.needsUpdate = true
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
  return count
}

export function apertures(body, node, M, shop, panes, returns, deckY) {
  const outside = node.Static_outside.children
  const geometry = (type) => outside.find((o) => o.material === M[type]).geometry
  const paint = geometry('paint'),
    oak = [0.32, 0.162, 0.058],
    trim = [0.49, 0.29, 0.09],
    cream = [0.62, 0.57, 0.45]
  const lights = []
  function plane(center, u, v) {
    const point = (a, b) => center.map((x, i) => x + a * u[i] + b * v[i])
    const a = point(-1, -1),
      b = point(-1, 1),
      c = point(1, 1),
      d = point(1, -1)
    lights.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  const box = (x, y, z, w, h, d, c) => shop.box(x, y, z, w, h, d, c, 0.003, 'paint', 0.42)
  const wheel = panes.filter((b) => Math.abs(b.mid[0] + 16.85) < 0.02)
  const bow = panes.filter((b) => b.mid[0] > 26)
  const roof = panes.filter((b) => Math.abs(b.mid[0] + 24.5) < 0.01)
  if (wheel.length !== 10 || bow.length !== 6 || roof.length !== 2) throw Error('Unexpected glazing layout')
  helmFront(shop, wheel, deckY)
  // Replace the three solid bays and the solid skylight curb with framed openings.
  const timbers = components(paint)
  // The outer bays remain by the ladders. Move the centre lights and
  // passage doors aft as a complete screen behind the wheel and mizzen.
  const pScreen = paint.attributes.position,
    moved = new Set()
  let drops = 0
  for (const {
    mid: [x, y, z],
    size: [w, h],
    faces,
  } of timbers) {
    const k = Math.abs(z)
    const leaf =
      Math.abs(x + 17.37) < 0.003 &&
      Math.abs(k - 1.917) < 0.003 &&
      Math.abs(w - 0.78) < 0.003 &&
      Math.abs(h - 1.78) < 0.003
    const sill = Math.abs(x + 16.83) < 0.025 && k < 1.05 && y > 8.8 && y < 9.825
    const jamb = Math.abs(x + 16.87) < 0.005 && Math.abs(y - 9.073) < 0.005 && k < 1.1
    const lintel = Math.abs(x + 16.95) < 0.005 && Math.abs(y - 10.003) < 0.005 && Math.abs(k - 1.466) < 0.005
    if (!(leaf || sill || jamb || lintel)) continue
    drops++
    for (const f of faces)
      for (let j = 0; j < 3; j++) {
        const i = paint.index.getX(f + j)
        if (moved.has(i)) continue
        moved.add(i)
        pScreen.setXYZ(
          i,
          pScreen.getX(i) + (leaf ? doorX - x : screenDX),
          pScreen.getY(i) + (leaf ? doorY - y : screenDY),
          pScreen.getZ(i) +
            (leaf
              ? Math.sign(z) * doorZ - z
              : lintel && Math.abs(pScreen.getZ(i)) > 1.75
                ? Math.sign(z) * 0.044
                : 0)
        )
      }
  }
  if (drops !== 23) throw Error('Check helm screen joinery')
  pScreen.needsUpdate = true
  paint.computeBoundingBox()
  paint.computeBoundingSphere()
  const panels = timbers.filter(
    ({ mid: [x, y], size: [w, h] }) =>
      (Math.abs(x + 16.95) < 0.005 && Math.abs(h - 2.05) < 0.005 && w < 0.13) ||
      (Math.abs(x + 24.5) < 0.005 && Math.abs(y - 11.169) < 0.01 && w > 2.99)
  )
  if (panels.length !== 4) throw Error('Check wheel bulkhead and skylight backing')
  replaceParts(paint, panels, () => true)
  for (const {
    mid: [x, y, z],
    size: [w, h, d],
  } of panels) {
    if (x < -20) continue
    const dx = Math.abs(z) < 0.1 ? screenDX : 0,
      dy = Math.abs(z) < 0.1 ? screenDY : 0
    const fitBox = (a, b, ...rest) => box(a + dx, b + dy, ...rest)
    const sill = 8.901,
      head = 9.745,
      lo = y - h / 2,
      hi = y + h / 2
    fitBox(x, (lo + sill) / 2, z, w, sill - lo, d, trim)
    fitBox(x, (hi + head) / 2, z, w, hi - head, d, trim)
    let edge = z - d / 2
    for (const b of wheel.filter((b) => Math.abs(b.mid[2] - z) < d / 2).sort((a, b) => a.mid[2] - b.mid[2])) {
      const k = b.mid[2],
        left = k - 0.269
      fitBox(x, 9.323, (edge + left) / 2, w, 0.85, left - edge, trim)
      edge = k + 0.269
      plane([-16.85 + dx, 9.323 + dy, k], [0, 0, 0.276], [0, 0.426, 0])
      for (const sign of [-1, 1]) {
        fitBox(-16.93, 9.323, k + sign * 0.281, 0.197, 0.889, 0.034, oak)
        fitBox(-16.93, 9.323 + sign * 0.432, k, 0.2, 0.035, 0.597, oak)
      }
    }
    fitBox(x, 9.323, (edge + z + d / 2) / 2, w, 0.85, z + d / 2 - edge, trim)
  }
  const cuts = []
  for (const {
    mid: [x, y, z],
  } of bow) {
    const a = Math.atan2(z - Math.sign(z) * 3.15, x - 25.75),
      c = Math.cos(a),
      s = Math.sin(a)
    cuts.push(volume([x, y, z], 0.16, 0.151, 0.109, a))
    plane([x, y, z], [-s * 0.121, 0, c * 0.121], [0, 0.17, 0])
    for (const k of [-1, 1])
      for (const side of [true, false]) {
        const off = side ? k * 0.12 : 0
        const frame = new T.BoxGeometry(0.096, side ? 0.358 : 0.024, side ? 0.024 : 0.26).rotateY(-a)
        shop.part('paint', frame.translate(x - s * off, y + (side ? 0 : k * 0.164), z + c * off), oak)
      }
  }
  // Remove only the shell crossing the clear area of each lower side light.
  for (const b of returns) {
    const [x, y, z] = b.mid
    if (y < 7) cuts.push({ ...volume(b.mid, 0.395, 0.454, 0.154), backing: true })
    // Allow for the angled upper sill after vertex quantization.
    if (y > 10 && Math.abs(x + 29.57) < 0.1)
      cuts.push({ ...volume([x + 0.335, y - 0.37, z], 0.055, 0.05, 0.155), backing: true })
  }
  pierce(paint, cuts)
  const deckCut = volume([-24.5, 10.86, 0], 1.385, 0.254, 0.89)
  registerOpenings(body, [[deckCut.min, deckCut.max]])
  for (const g of [
    geometry('deck'),
    ...body.children.filter((o) => o.name === 'Planking soffit and hatch reveals').map((o) => o.geometry),
  ])
    pierce(g, [deckCut])
  for (const k of [-1, 1]) {
    box(-24.5, 11.11, k * 0.945, 3, 0.718, 0.11, trim)
    box(-24.5 + k * 1.442, 11.11, 0, 0.116, 0.718, 1.78, trim)
  }
  for (const {
    mid: [x, y, z],
  } of roof)
    plane([x, y, z], [1.451, 0, 0], [0, -Math.sign(z) * 0.276, 0.505])
  fitSternReturns(paint, true)
  fitSternReturns(geometry('hull'), false)
  // Only the four outboard stern lights meet an extra layer of hull.
  const stern = []
  for (const sign of [-1, 1])
    for (const [x, y, z] of [
      [-31.77, 10.56, 4.444],
      [-31.39, 8.52, 4.772],
    ])
      stern.push(volume([x, y, sign * z], 0.325, 0.437, 0.305))
  pierce(geometry('hull'), stern)
  for (const [x, deck, spacing, offset] of [
    [-23.8, 7.25, 0.962, 1],
    [-24.1, 5.1, 0.92, 0.5],
  ]) {
    for (const sign of [-1, 1])
      for (let i = 0; i < (x === -24.1 ? 1 : 5); i++) {
        const z = sign * (i + offset) * spacing
        if (Math.abs(z) > 5.2) continue
        // End the outermost lights one course lower under the sloping knees.
        const full = x === -23.8 ? 0.446 : 0.42
        const outer = i === 4
        const h = outer ? full * 0.75 : full
        if (outer) box(x, deckY(x, deck, z) + 0.9 + 1.75 * full, z, 0.036, full * 0.5, spacing, cream)
        plane([x, deckY(x, deck, z) + 0.9 + h, z], [0, 0, spacing / 2], [0, h, 0])
      }
  }
  return lights
}
