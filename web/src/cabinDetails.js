import * as T from 'three/webgpu'
import { smoothstep, uv } from 'three/tsl'
import { components } from './components.js'

export const chartTableY = 7.4756

// The lathe in the export has a 15 mm crown. The desk, loose tools and
// drinks share one horizontal collision surface. Plane the actual wood to
// that height, keeping the underside and both brass bands in place.
export function levelChartTable(node, M) {
  const g = node.Static_inside.children.find((o) => o.material === M.wood).geometry
  const { position, normal } = g.attributes
  const tops = components(
    g,
    (r, _g, _b, i) => Math.abs(r - 0.4243) < 0.002 && Math.abs(position.getY(i) - 7.45) < 0.04
  ).filter(
    ({ mid: [x, , z], size: [w, h, d] }) =>
      Math.hypot(x + 26.8, z - 1.7) < 0.003 &&
      Math.abs(w - 1.26) < 0.002 &&
      Math.abs(d - 1.26) < 0.002 &&
      Math.abs(h - 0.045) < 0.002
  )
  if (tops.length !== 1) throw Error('Check round chart table')
  const [
    {
      mid: [x, y, z],
      lo,
      size: [w],
      faces,
    },
  ] = tops
  const slope = -0.01 / (chartTableY - lo[1])
  const n = new T.Vector3()
  const ids = new Set(faces.flatMap((j) => [0, 1, 2].map((k) => g.index.getX(j + k))))
  for (const i of ids) {
    if (position.getY(i) > y) position.setY(i, chartTableY)
    if (normal.getY(i) > 0.9) normal.setXYZ(i, 0, 1, 0)
    else if (normal.getY(i) > -0.9) {
      n.set(position.getX(i) - x, (slope * w) / 2, position.getZ(i) - z).normalize()
      normal.setXYZ(i, ...n)
    }
  }
  position.needsUpdate = normal.needsUpdate = true
}

// Centre held under the instruments. The free corners of the rag paper
// can still turn up, with the strongest curl beside the sextant.
export function chartRise(u, v) {
  return (
    0.00024 +
    0.00004 * Math.cos(17 * v + 4 * u) +
    u ** 18 * T.MathUtils.smoothstep(Math.abs(u), 0.85, 1) * (0.0012 + 0.004 * (v * 0.5 + 0.5) ** 6) +
    0.00032 * Math.max(0, v) ** 12
  )
}

// Ease the spare coat over one end of the writing chair. Pin the return of
// the yoke above the top rail, draw the skirts towards the side and let the
// right sleeve hang lower. The lapel probe must follow the same fall.
export function chairDrape(x, y, z, piece = 0) {
  const shoulder = T.MathUtils.smoothstep(-y, 0.005, 0.18)
  const fall = T.MathUtils.smoothstep(-y, 0.015, 0.56)
  const hem = T.MathUtils.smoothstep(-y, 0.48, 0.82)
  const draw = x * (0.78 - 0.16 * fall) - 0.041 - 0.097 * fall + 0.03 * hem
  const drop = y - (0.078 + 0.455 * x) * shoulder + 0.061 * hem - 0.015
  const fold = 0.011 * Math.sin(31 * x - 8 * y) + 0.006 * Math.sin(48 * x + 5 * y)
  const press = T.MathUtils.smoothstep(z, 0, 0.055) * shoulder
  const depth = z + press * (fold - 0.4 * (z - 0.041))
  // Seated cut order from tailor.py: body, yoke, then a collar leaf,
  // sleeve, turned cuff, braid and three studs for each side. Turn the
  // upright leaves over the front of the rail, one folded over the other.
  if (piece === 2 || piece === 9) {
    const side = piece === 2 ? -1 : 1
    return [
      draw - 0.37 * (z - 0.04) - side * 0.009,
      -0.023 - 1.08 * (z - 0.045) + 0.14 * y - 0.25 * x,
      0.078 + 0.86 * (y + 0.03) + 0.46 * (z - 0.04) + 0.006 * side,
    ]
  }
  // One sleeve is caught across the front. Move all its applied trim
  // through the same arc, leaving the other cuff to hang at full length.
  if (piece >= 3 && piece <= 8) {
    const cross = T.MathUtils.smoothstep(-y, 0.139, 0.66)
    return [
      draw + 0.191 * cross,
      drop + 0.122 * cross,
      depth + 0.04 * Math.sin(3.1 * cross) - 0.011 * cross ** 2,
    ]
  }
  if (piece !== 1) return [draw, drop, depth]
  // Only the yoke crosses the rail. Level its original shoulder curve
  // over the wood and blend back into the freely hanging front.
  const front = T.MathUtils.smoothstep(z, 0.015, 0.07)
  return [
    T.MathUtils.lerp(x * 0.88 - 0.032, draw, front),
    T.MathUtils.lerp(y + 0.048 * (x / 0.153) ** 2 - 0.006, drop, front),
    depth,
  ]
}

// Original clutter was laid out on a horizontal plane using one height for
// both stacks. Across this chart the sole rises 90 mm. Keep the page blocks,
// spines and brass as rigid assemblies, even when split across materials.
const weights = [
  [-25.85, -0.37],
  [-24.93, 0.11],
]
export function seatPapers(node, M, deckY) {
  // Each book contributes two covers, a page block, a spine and a brass
  // inset. The roll includes its hollow core and binding, the letter its seal.
  const groups = [
    ...weights.map(([x, z]) => ({ x, z, name: 'books', count: 10, bed: 0.0141 })),
    { x: -25.2, z: -0.95, name: 'roll', count: 3, bed: 0.0128 },
    { x: -26.2, z: -0.7, name: 'letter', count: 2, bed: 0.0128 },
  ].map((group) => ({ ...group, parts: [] }))
  for (const mesh of node.Static_inside.children) {
    if (![M.paint, M.metal, M.cloth].includes(mesh.material)) continue
    const g = mesh.geometry,
      p = g.attributes.position
    const list = components(
      g,
      (r, _g, _b, i) =>
        Math.abs(r - 0.1732) > 0.003 &&
        Math.abs(p.getX(i) + 25.5) < 1.1 &&
        Math.abs(p.getZ(i) + 0.5) < 0.9 &&
        Math.abs(p.getY(i) - 6.63) < 0.14
    )
    for (const b of list) {
      const [a, , c] = b.mid
      const target = groups.find(({ x, z }) => Math.abs(a - x) < 0.125 && Math.abs(c - z) < 0.115)
      if (
        !target ||
        (target.name === 'roll' ? b.faces.length < 28 : b.faces.length !== 12 && b.faces.length !== 56)
      )
        continue
      target.parts.push({
        g,
        ids: new Set(b.faces.flatMap((j) => [0, 1, 2].map((k) => g.index.getX(j + k)))),
      })
    }
  }
  for (const { x, z, name, count, bed, parts } of groups) {
    if (parts.length !== count) throw Error('Check cabin ' + name + ' at ' + x)
    const base = deckY(x, 5.1, z)
    const slope = new T.Vector3(
      base - deckY(x + 0.01, 5.1, z),
      0.01,
      base - deckY(x, 5.1, z + 0.01)
    ).normalize()
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), slope)
    const origin = new T.Vector3(x, base, z),
      v = new T.Vector3()
    let gap = Infinity
    for (const { g, ids } of parts) {
      const { position, normal } = g.attributes
      for (const k of ids) {
        v.fromBufferAttribute(position, k).sub(origin).applyQuaternion(q).add(origin)
        gap = Math.min(gap, v.y - deckY(v.x, 5.1, v.z))
        position.setXYZ(k, ...v)
        normal.setXYZ(k, ...v.fromBufferAttribute(normal, k).applyQuaternion(q))
      }
    }
    for (const { g, ids } of parts) {
      const { position, normal } = g.attributes
      for (const k of ids) position.setY(k, position.getY(k) + bed - gap)
      position.needsUpdate = normal.needsUpdate = true
    }
  }
}

// Give flat, rolled, curled and bound pages one vertex layout. Flat
// sheets use a negative marker so their multiplier stays exactly one
// even after perspective interpolation. Shaped pages interpolate folds
// and contact shading, including any fully black contacts.
export function paperMesh(g, material, shade = new Float32Array(g.attributes.position.count).fill(-1)) {
  g.setAttribute('pageShade', new T.BufferAttribute(shade, 1))
  return new T.Mesh(g, material)
}

export function cabinChart(deckY, print, cutMask) {
  const plane = (edge, w, h) =>
    new T.PlaneGeometry(1.15 + edge, 0.818 + edge, w, h)
      .rotateX(-Math.PI / 2)
      .rotateY(0.5)
      .translate(-25.35, 0, -0.25)
  const g = plane(0, 48, 32)
  const p = g.attributes.position
  const shade = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    const u = 2 * g.attributes.uv.getX(i) - 1,
      v = 2 * g.attributes.uv.getY(i) - 1
    const distance = Math.min(...weights.map(([a, b]) => Math.hypot(x - a, z - b)))
    const free = T.MathUtils.smoothstep(distance, 0.165, 0.265)
    const curl = free * (0.0007 * (1 + Math.sin(14 * u + 6 * v)) + 0.006 * u ** 14 * (0.4 + 0.6 * v ** 8))
    p.setY(i, deckY(x, 5.1, z) + 0.0137 + curl)
    shade[i] = (0.64 + 0.095 * u - 0.035 * v) * (0.42 + 0.58 * T.MathUtils.smoothstep(distance, 0.073, 0.173))
  }
  g.computeVertexNormals()
  const sheet = paperMesh(g, print, shade)
  // A narrow penumbra on the receiving floorcloth. Keep the textured paper
  // itself opaque and independent of the tabletop prints and interactive roll.
  const receiver = plane(0.04, 10, 8)
  const q = receiver.attributes.position
  for (let i = 0; i < q.count; i++) q.setY(i, deckY(q.getX(i), 5.1, q.getZ(i)) + 0.01295)
  const shadow = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x130e0a })
  shadow.maskNode = cutMask()
  const edge = uv().sub(0.5).abs().mul(2)
  shadow.opacityNode = smoothstep(1, 0.954, edge.x.max(edge.y)).mul(0.44)
  sheet.add(new T.Mesh(receiver, shadow))
  sheet.userData.decorative = true
  return sheet
}
