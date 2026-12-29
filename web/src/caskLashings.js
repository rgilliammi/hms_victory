import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { components, replaceParts } from './components.js'

// The temporary stores in clutter.py, separate from the hold and magazine.
// Keep the aft end of the upper pile clear when P05 is run in. S03 limits
// the outboard length of the after middle-deck casks with its port shut.
const piles = [
  { x: -10.4, z: -3.2, level: 5.1, start: 0.744, length: 0.78, count: 2 },
  { x: 3, z: 2.6, level: 2.9, start: 0.08, length: 0.78, count: 3 },
  { x: -16.4, z: 2.7, level: 2.9, start: 0.08, length: 0.65, count: 3 },
]
const V = (...p) => new T.Vector3(...p)
const oak = [0.222, 0.126, 0.062],
  iron = [0.047, 0.038, 0.03],
  pitch = [0.052, 0.026, 0.011],
  hemp = [0.278, 0.192, 0.11]
const shade = (c, s) => c.map((v) => v * s)
const step = 0.54,
  spacing = 0.526,
  rise = Math.sqrt(spacing ** 2 - (step / 2) ** 2),
  thickness = 0.057
const radius = (t) => 0.257 - 0.18 * t ** 2

// Separate staves over a dark backing. The hoop tapers to meet the changing
// diameter at each edge. Head boards are recessed inside the chime.
function cooper(fit, x, y, length, seed) {
  const phase = seed * 2.39996
  const turn = (section, segments, from = 0, angle = Math.PI * 2) =>
    new T.LatheGeometry(
      section.map(([t, r]) => new T.Vector2(r, length * t)),
      segments,
      from,
      angle
    )
      .rotateX(Math.PI / 2)
      .translate(x, y, 0)
  const rings = [-0.5, -0.36, -0.25, 0, 0.25, 0.36, 0.5]
  fit(
    'wood',
    turn(
      rings.map((t) => [t, radius(t) - 0.002]),
      48
    ),
    pitch
  )
  const stave = [
    [-0.464, 0.19],
    [-0.5, 0.194],
    ...rings.map((t) => [t, radius(t)]),
    [0.5, 0.194],
    [0.464, 0.19],
  ]
  for (let j = 0; j < 24; j++) {
    const a = phase + (j * Math.PI) / 12
    fit(
      'wood',
      turn(stave, 2, a, Math.PI / 12 - 0.005),
      shade(oak, 1 + 0.16 * Math.cos(j * 24.3 + phase) + 0.09 * Math.sin(seed))
    )
  }
  for (const side of [-1, 1]) {
    for (const t of [0.23, 0.426]) {
      const a = t * side - 0.018 / length,
        b = t * side + 0.018 / length
      const band = [
        [a, radius(a) - 0.002],
        [a + 0.002, radius(a) + 0.007],
        [b - 0.002, radius(b) + 0.007],
        [b, radius(b) - 0.002],
      ]
      fit('metal', turn(band, 48), iron)
      const angle = phase + side + t * 21
      const r = radius(t) + 0.007
      fit(
        'metal',
        new T.SphereGeometry(0.008, 8, 5).translate(
          x + r * Math.sin(angle),
          y + r * Math.cos(angle),
          t * side * length
        ),
        shade(iron, 1.6)
      )
    }
    const face = (g, depth = 0) => g.rotateZ(phase).translate(x, y, side * (length * 0.468 + depth))
    fit(
      'wood',
      face(new T.CylinderGeometry(0.195, 0.195, 0.016, 48).rotateX(Math.PI / 2), -0.008),
      shade(oak, 1.23)
    )
    for (const h of [-0.124, -0.043, 0.048, 0.121]) {
      const width = 2 * Math.sqrt(0.19 ** 2 - h ** 2)
      fit('wood', face(new T.BoxGeometry(width, 0.0022, 0.0018).translate(0, h, 0)), pitch)
    }
    fit(
      'wood',
      face(new T.CylinderGeometry(0.021, 0.022, 0.008, 16).rotateX(Math.PI / 2).translate(0.042, -0.082, 0)),
      shade(oak, 0.48)
    )
  }
}

// Lead the rope through an eye at each end. Each short end returns up the
// standing part and is seized to it. The straight spans are common tangents.
function lashing(fit, last, y, r, z) {
  const rope = 0.012,
    outside = r + rope - 0.001,
    d = 0.29,
    eye = 0.113
  const a = Math.acos(outside / Math.hypot(d, y - eye)) - Math.atan2(y - eye, d)
  const b = Math.asin(step / (2 * spacing))
  const half = (s) => {
    const x = s === -1 ? 0 : last
    const root = V(x + s * d, eye, z)
    const up = V(-s * Math.sin(a), Math.cos(a), 0)
    const offset = V(s * Math.cos(a), Math.sin(a), 0)
    const at = (t, q) => root.clone().addScaledVector(up, t).addScaledVector(offset, q)
    const points = [at(0.126, 0.026), at(0.058, 0.026), at(0.019, 0.037)]
    // The return passes under the crown, in a plane normal to the iron eye.
    for (let k = 0; k <= 6; k++) {
      const t = (k * Math.PI) / 6
      points.push(at(-0.019 * Math.sin(t), 0.019 * (1 + Math.cos(t))))
    }
    points.push(at(0.045, 0), at(0.108, 0))
    for (const [u, v, start, end] of [
      [x, y, a, b],
      [x - (s * step) / 2, y + rise, b, Math.PI / 2],
    ]) {
      for (let i = 0; i <= 9; i++) {
        const angle = start + ((end - start) * i) / 9
        points.push(V(u + s * outside * Math.cos(angle), v + outside * Math.sin(angle), z))
      }
    }
    const anchor = at(-0.054, 0.019).x
    fit(
      'metal',
      new T.TorusGeometry(0.027, 0.007, 7, 20)
        .rotateY(Math.PI / 2)
        .rotateZ(s * a)
        .translate(...at(-0.027, 0.019).toArray()),
      iron
    )
    fit('metal', new T.CylinderGeometry(0.012, 0.012, 0.018, 10).translate(anchor, 0.061, z), iron)
    fit(
      'metal',
      new T.CylinderGeometry(0.021, 0.021, 0.006, 10).translate(anchor, thickness + 0.002, z),
      iron
    )
    for (let i = 0; i < 5; i++) {
      const center = at(0.071 + 0.007 * i, 0.013)
      fit(
        'cloth',
        new T.TorusGeometry(0.024, 0.0037, 5, 12)
          .scale(1, 0.56, 1)
          .rotateX(Math.PI / 2)
          .rotateZ(s * a)
          .translate(...center.toArray()),
        shade(hemp, 0.83)
      )
    }
    fit('cloth', new T.SphereGeometry(0.0118, 8, 4).translate(...points[0].toArray()), hemp)
    return points
  }
  const left = half(-1),
    right = half(1)
  if (last === step) right.pop()
  const path = new T.CatmullRomCurve3([...left, ...right.reverse()])
  path.arcLengthDivisions = 600
  const length = path.getLength()
  const steps = Math.ceil(length / 0.014)
  const g = new T.TubeGeometry(path, steps, rope, 9)
  const { position, normal } = g.attributes
  for (let i = 0; i <= steps; i++) {
    const run = (length * i) / steps
    for (let j = 0; j <= 9; j++) {
      const k = i * 10 + j
      const phase = j * ((2 * Math.PI) / 3) + run * 163
      const n = V().fromBufferAttribute(normal, k)
      const p = V()
        .fromBufferAttribute(position, k)
        .addScaledVector(n, 0.0012 * Math.cos(phase))
      n.applyAxisAngle(g.tangents[i], -0.3 * Math.sin(phase))
      position.setXYZ(k, p.x, p.y, p.z)
      normal.setXYZ(k, n.x, n.y, n.z)
    }
  }
  fit('cloth', g, hemp)
}

// Falconer, Dictionary of the Marine, BED and QUOINS. Bear on the quarters,
// with a gap at the bilge. The positions of the lashings are reconstructed.
function rack({ x, z, level, start, length, count }, deckY, add) {
  x += start
  if (length < 0.7) z -= 0.06
  const mid = x + ((count - 1) * step) / 2
  const dx = deckY(mid + 0.5, level, z) - deckY(mid - 0.5, level, z)
  const dz = deckY(mid, level, z + 0.5) - deckY(mid, level, z - 0.5)
  const up = V(-dx, 1, -dz).normalize(),
    along = V(1, dx, 0).normalize()
  const frame = new T.Matrix4()
    .makeBasis(along, up, V().crossVectors(along, up))
    .setPosition(x, deckY(x, level, z), z)
  const fit = (type, g, c) =>
    add(
      type,
      g.applyMatrix4(frame),
      c,
      type === 'metal' ? 0.47 : 0.68,
      level > 5 ? 0.15 : 0.08,
      type === 'metal' ? 0.48 : 0
    )
  const last = (count - 1) * step
  // At the bearing line the staves interpolate between the two lathe rings.
  const r = radius(0.25) * 0.5 + radius(0.36) * 0.5
  const y = thickness + r - 0.001
  for (let j = 0; j < count; j++) {
    cooper(fit, j * step, y, length, j + x)
    if (j < count - 1) cooper(fit, (j + 0.5) * step, y + rise, length, j + x + 3)
  }
  for (const s of [-1, 1]) {
    const q = s * length * 0.305
    const bearer = new RoundedBoxGeometry(last + 0.684, thickness + 0.004, 0.076, 1, 0.005).translate(
      last / 2,
      (thickness - 0.004) / 2,
      q
    )
    // Scribe the bottom face to the camber without moving the bearing face.
    const p = bearer.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i).applyMatrix4(frame)
      if (p.getY(i) < 0.012)
        p.setY(i, p.getY(i) + deckY(v.x, level, v.z) - v.y - 0.002 + Math.max(0, p.getY(i) + 0.004))
    }
    fit('wood', bearer, shade(oak, 0.72))
    for (let i = 0; i < count; i++) {
      for (const side of [-1, 1]) {
        // A bevelled face against the lower quarter of the stave.
        const shape = new T.Shape()
        shape.moveTo(0.087, 0)
        shape.lineTo(0.234, 0)
        shape.lineTo(0.234, 0.1)
        shape.lineTo(0.21, 0.1)
        shape.lineTo(0.087, 0.012)
        const wedge = new T.ExtrudeGeometry(shape, {
          depth: 0.064,
          bevelThickness: 0.002,
          bevelSize: 0.002,
          bevelSegments: 1,
        })
        if (side < 0) wedge.rotateY(Math.PI)
        fit('wood', wedge.translate(i * step, thickness, q - side * 0.032), oak)
      }
      if (i === count - 1) continue
      for (const side of [-1, 1]) {
        const block = new RoundedBoxGeometry(0.118, spacing - 2 * r + 0.004, 0.062, 1, 0.004)
        block
          .rotateZ(-side * Math.asin(step / (2 * spacing)))
          .translate((i + 0.5 - side * 0.25) * step, y + rise / 2, q)
        fit('wood', block, shade(oak, 0.8))
      }
    }
    lashing(fit, last, y, r, q)
  }
}

export function caskLashings({ node, M, deckY, add }) {
  const stats = { stacks: 0, casks: 0, beds: 0, lashings: 0 }
  const groups = []
  for (const type of ['wood', 'metal']) {
    const g = node.Static_inside.children.find((o) => o.material === M[type])?.geometry
    if (!g?.index) return stats
    const p = g.attributes.position
    const parts = components(
      g,
      (red, _green, _blue, i) =>
        Math.abs(red - (type === 'wood' ? 0.539 : 0.212)) < 0.004 &&
        piles.some(
          ({ x, z, level }) =>
            Math.abs(p.getX(i) - x - 0.62) < 0.94 &&
            Math.abs(p.getZ(i) - z) < 0.42 &&
            Math.abs(p.getY(i) - deckY(x, level, z) - 0.56) < 0.68
        )
    )
    groups.push({ type, g, parts, remove: new Set() })
  }
  for (const pile of piles) {
    const { x, z, level } = pile
    const matches = []
    // Match both tiers and every original hoop before changing either batch.
    for (let i = 0; i < 5; i++) {
      const X = x + (i < 3 ? i : i - 2.5) * 0.62,
        Y = deckY(x, level, z) + (i < 3 ? 0.3 : 0.82)
      for (const group of groups) {
        const wood = group.type === 'wood'
        for (const dz of wood ? [0] : [-0.336, -0.2, 0.2, 0.336]) {
          const part = group.parts.find(
            ({ mid, size, faces }) =>
              faces.length === (wood ? 248 : 52) &&
              Math.abs(size[2] - (wood ? 0.8 : 0.044)) < 0.003 &&
              Math.abs(mid[0] - X) < 0.002 &&
              // contacts() seats lower staves on the crown before this pass.
              Math.abs(mid[1] - Y) < (i < 3 ? 0.11 : 0.002) &&
              Math.abs(mid[2] - z - dz) < 0.002
          )
          if (part) matches.push([group, part])
        }
      }
    }
    if (matches.length !== 25) continue
    for (const [group, part] of matches) group.remove.add(part)
    rack(pile, deckY, add)
    stats.stacks++
    stats.casks += 2 * pile.count - 1
    stats.beds += 2
    stats.lashings += 2
  }
  for (const { g, parts, remove } of groups) replaceParts(g, parts, (p) => remove.has(p))
  return stats
}
