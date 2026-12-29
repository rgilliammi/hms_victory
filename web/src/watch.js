import { fitLeaf, frameZ, diningSurface } from './cabinFit.js'
import { deskShift, onCockpitDesk, looseStock } from './cockpitDesk.js'
import { clearanceAt } from './trim.js'
import { facsimile } from './bellin.js'
import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
import art from './materials/velde.jpg'
const V = (...p) => new T.Vector3(...p)
const oak = [0.243, 0.127, 0.055],
  walnut = [0.128, 0.041, 0.013],
  brass = [0.52, 0.283, 0.071],
  iron = [0.093, 0.09, 0.077],
  steel = [0.213, 0.211, 0.19],
  linen = [0.685, 0.616, 0.459]
const tau = 2 * Math.PI
function shift(g, b, x, z, rise = 0) {
  const p = g.attributes.position,
    ids = new Set()
  for (const j of b.faces) for (let k = 0; k < 3; k++) ids.add(g.index.array[j + k])
  for (const i of ids) p.setXYZ(i, p.getX(i) + x, p.getY(i) + rise, p.getZ(i) + z)
  p.needsUpdate = true
}
export function refurnish(node, M) {
  const audit = { frame: 0, telescope: 0, letters: 0, table: 0, cutlery: 0 }
  let portion = 0
  // Move the entire writing table before extracting movable objects and light fixtures.
  for (const o of node.Static_inside.children) {
    const g = o.geometry
    if (!g.index) continue
    const extra = []
    for (const b of components(g)) {
      const [x, y, z] = b.mid,
        [w, h, d] = b.size
      if (
        x > -23 &&
        x < -20 &&
        Math.abs(z) > 0.31 &&
        Math.abs(z) < 0.53 &&
        Math.abs(y - 7.05) < 0.004 &&
        w < 0.025 &&
        d > 0.045 &&
        d < 0.125 &&
        b.faces.length === 12
      ) {
        extra.push(b)
        audit.cutlery++
        continue
      }
      if (
        o.material === M.cloth &&
        x > -22.7 &&
        x < -20 &&
        Math.abs(y - 7.066) < 0.002 &&
        Math.abs(Math.abs(z) - 0.25) < 0.002
      ) {
        // Lay the folded napkins between settings clear of the wine stems.
        const centre = x > -20.4 ? -20.39 : x - 0.45
        shift(g, b, centre - x, Math.sign(z) * 0.17, diningSurface + (x > -20.4 ? 0.009 : 0) - b.lo[1])
        continue
      }
      // The garnish pass made three extra dishes off-centre on top
      // of the original dinner service. Keep their food on the china.
      if (
        o.material === M.metal &&
        Math.abs(y - 7.064) < 0.002 &&
        Math.abs(w - 0.23) < 0.002 &&
        Math.abs(Math.abs(z) - 0.42) < 0.002 &&
        x > -23 &&
        x < -20
      ) {
        extra.push(b)
        continue
      }
      if (
        o.material === M.paint &&
        b.faces.length === 70 &&
        Math.abs(y - 7.076) < 0.002 &&
        Math.abs(Math.abs(z) - 0.42) < 0.06 &&
        x > -23 &&
        x < -20
      ) {
        const centre = x < -22 ? -22.74 : x < -21 ? -21.5 : -20.88
        const a = ((portion++ % 3) * 2 * Math.PI) / 3
        shift(
          g,
          b,
          centre + 0.035 * Math.cos(a) - x,
          Math.sign(z) * 0.42 + 0.035 * Math.sin(a) - z,
          diningSurface + 0.006 - b.lo[1]
        )
        continue
      }
      // Move the miniature sails and hull that formed the original background too.
      if (Math.abs(x + 18.979) < 0.003 && Math.abs(z) < 0.24 && y > 7.28 && y < 7.53 && w < 0.007) {
        shift(g, b, 0, frameZ)
        continue
      }
      // Keep the canvas, stretcher and gilt moulding together on an empty wall panel.
      if (
        Math.abs(x + 18.98) < 0.025 &&
        Math.abs(y - 7.366) < 0.01 &&
        Math.abs(z) < 0.01 &&
        w < 0.06 &&
        h > 0.49 &&
        h < 0.68
      ) {
        shift(g, b, 0, frameZ)
        audit.frame++
        continue
      }
      // Shorten the forward leaf, apron and linen. Keep the settings away from the mizzen partners.
      if (Math.abs(x + 21.5) < 0.025 && Math.abs(z) < 0.02 && y > 6.85 && y < 7.06 && w > 3.1 && w < 3.65) {
        const p = g.attributes.position,
          ids = new Set()
        for (const j of b.faces) for (let k = 0; k < 3; k++) ids.add(g.index.array[j + k])
        for (const i of ids) {
          const a = p.getX(i)
          p.setX(i, fitLeaf(a))
        }
        p.needsUpdate = true
        audit.table++
        continue
      }
      if (x > -20.38 && x < -19.95 && y > 7.038 && y < 7.36 && Math.abs(z) < 0.6 && w < 0.3) {
        shift(g, b, -0.13, 0)
        continue
      }
      // The six telescope components were modelled on the wardroom floor.
      if (
        x > -21.41 &&
        x < -20.78 &&
        Math.abs(y - 4.037) < 0.004 &&
        Math.abs(z + 1.95) < 0.16 &&
        w < 0.32 &&
        h < 0.07
      ) {
        shift(g, b, -1.58, 1.982)
        audit.telescope++
        const ids = new Set()
        for (const j of b.faces) for (let k = 0; k < 3; k++) ids.add(g.index.array[j + k])
        const p = g.attributes.position
        for (const i of ids) p.setY(i, p.getY(i) + 1.058)
        continue
      }
      // Two sealed packets and the partly overlapping sheet occupied the same plane.
      if (
        o.material === M.paint &&
        Math.abs(y - 7.517) < 0.007 &&
        ((Math.abs(x + 26.48) < 0.005 && Math.abs(z + 1.48) < 0.005) ||
          (Math.abs(x + 26.6) < 0.005 && Math.abs(z + 1.4) < 0.005))
      ) {
        shift(g, b, x > -26.55 ? 0.03 : 0, 0)
        audit.letters++
        const p = g.attributes.position,
          ids = new Set()
        for (const j of b.faces) for (let k = 0; k < 3; k++) ids.add(g.index.array[j + k])
        for (const i of ids) p.setY(i, p.getY(i) + 0.012)
        continue
      }
      if (Math.abs(x + 18.3) < 0.01 && Math.abs(z) < 0.02 && h > 2.6 && h < 2.8) {
        shift(g, b, 0, -0.54)
        continue
      }
      if (onCockpitDesk(b)) {
        if (looseStock(b, o.material === M.paint ? 'paint' : o.material === M.cloth ? 'cloth' : ''))
          extra.push(b)
        else shift(g, b, deskShift, 0)
      }
    }
    replaceParts(g, extra, () => true)
  }
  return audit
}
export function inspectFit(body, node, M, mask, deckY, moving = []) {
  let shop = workshop()
  const report = { muskets: 0, onions: 0, frames: 0 }
  const part = (g, c, t = 'metal', sky = 0.148) =>
    shop.part(t, g, c, t === 'metal' ? 0.32 : 0.59, t === 'metal' ? 0.63 : 0, sky)
  const box = (x, y, z, w, h, d, c, t = 'wood') => shop.box(x, y, z, w, h, d, c, 0.003, t, 0.164)
  function line(points, r, c, t = 'metal') {
    const p = points.map((q) => V(...q)),
      curve = p.length === 2 ? new T.LineCurve3(...p) : new T.CatmullRomCurve3(p)
    part(new T.TubeGeometry(curve, p.length === 2 ? 1 : p.length * 4, r, 9), c, t)
  }
  const geo = (t) => node.Static_inside.children.find((o) => o.material === M[t]).geometry
  const wood = geo('wood'),
    paint = geo('paint')
  const gilt = geo('gold')
  replaceParts(
    gilt,
    components(gilt),
    (b) =>
      Math.abs(b.mid[2] - 0.275) < 0.025 &&
      Math.abs(Math.abs(b.mid[0] + 16.6) - 0.05) < 0.009 &&
      b.mid[1] > 4.67 &&
      b.mid[1] < 5.22 &&
      b.size[0] < 0.023
  )
  const inside = (b) =>
    Math.abs(b.mid[0] + 13.93) < 0.117 &&
    Math.abs(b.mid[2] + 3) < 0.52 &&
    b.lo[1] > 5.741 &&
    b.hi[1] < 7.21 &&
    b.size[2] < 0.084
  const stocks = components(wood).filter((b) => inside(b) && Math.abs(b.size[1] - 0.9) < 0.004)
  if (stocks.length) {
    for (const t of ['wood', 'paint', 'gold', 'metal']) {
      const g = geo(t)
      replaceParts(g, components(g), inside)
    }
  }
  for (const b of stocks) {
    const [x, h, z] = b.mid,
      y = h - 0.9
    report.muskets++
    // Sculpted walnut stock, brass furniture, rammer, lock plate and cock.
    const shape = new T.Shape()
    const outline = [
      [0.003, 0.006],
      [0.087, 0.01],
      [0.082, 0.115],
      [0.046, 0.299],
      [0.044, 0.368],
      [0.029, 0.427],
      [0.013, 0.504],
      [0.005, 1.207],
      [-0.016, 1.207],
      [-0.022, 0.446],
      [-0.023, 0.329],
      [-0.004, 0.197],
    ]
    outline.forEach(([a, b], i) => (i ? shape.lineTo(a, b) : shape.moveTo(a, b)))
    shape.closePath()
    part(
      new T.ExtrudeGeometry(shape, {
        depth: 0.027,
        bevelSize: 0.005,
        bevelThickness: 0.004,
        bevelSegments: 3,
      }).translate(x, y, z - 0.0135),
      walnut,
      'wood'
    )
    const rod = (X, Y, H, R, c) =>
      part(new T.CylinderGeometry(R * 0.89, R, H, 28).translate(x + X, y + Y + H / 2, z), c)
    rod(-0.023, 0.396, 0.998, 0.013, steel)
    rod(0.008, 0.505, 0.744, 0.0034, iron)
    rod(-0.023, 1.394, 0.001, 0.008, [0.006, 0.005, 0.003])
    for (const H of [0.52, 0.745, 1.036, 1.159]) {
      rod(0.008, H, 0.026, 0.006, brass)
      box(x - 0.006, y + H, z, 0.033, 0.013, 0.038, brass, 'metal')
    }
    box(x + 0.044, y + 0.007, z, 0.093, 0.012, 0.041, brass, 'metal')
    box(x + 0.002, y + 0.386, z + 0.019, 0.044, 0.126, 0.006, steel, 'metal')
    line(
      [
        [x - 0.002, y + 0.354, z + 0.024],
        [x - 0.042, y + 0.381, z + 0.024],
        [x - 0.051, y + 0.369, z + 0.024],
        [x - 0.057, y + 0.421, z + 0.024],
      ],
      0.006,
      iron
    )
    box(x - 0.052, y + 0.421, z + 0.024, 0.033, 0.014, 0.02, iron, 'metal')
    line(
      [
        [x + 0.032, y + 0.408, z],
        [x + 0.06, y + 0.371, z],
        [x + 0.062, y + 0.341, z],
        [x + 0.047, y + 0.308, z],
      ],
      0.004,
      brass
    )
    line(
      [
        [x + 0.035, y + 0.376, z],
        [x + 0.052, y + 0.362, z],
        [x + 0.049, y + 0.352, z],
      ],
      0.0025,
      iron
    )
    for (const H of [0.341, 0.424])
      part(new T.SphereGeometry(0.005, 12, 8).translate(x, y + H, z + 0.023), brass)
  }
  // Rebuild the plaits with necks binding each bulb to the core and a beam fixing.
  const bulbs = components(paint).filter(
    (b) =>
      Math.abs(Math.abs(b.mid[2]) - 2.2) < 0.084 &&
      b.mid[0] > 20.49 &&
      b.mid[0] < 21.3 &&
      b.mid[1] > 4.36 &&
      b.mid[1] < 5.53 &&
      Math.abs(b.size[1] - 0.072) < 0.004
  )
  const discard = new Set(bulbs)
  replaceParts(paint, bulbs, (b) => discard.has(b))
  for (const s of [-1, 1])
    for (const x of [20.6, 20.9, 21.2]) {
      const z = s * 2.2,
        group = bulbs.filter((b) => Math.abs(b.mid[0] - x) < 0.11 && Math.sign(b.mid[2]) === s)
      if (!group.length) continue
      const bottom = Math.min(...group.map((b) => b.mid[1])),
        top = deckY(x, 5.1, z)
      box(x, top, z, 0.075, 0.079, 0.075, walnut)
      const fixed = shop
      shop = workshop()
      line(
        [
          [x, bottom - 0.042 * (1 + Math.sin(x * 9 + z)), z],
          [x, top, z],
        ],
        0.009,
        oak,
        'cloth'
      )
      // Bind the neck below the beam, with the short end returning into the hitch.
      line(
        [
          [x, top - 0.11, z],
          [x - 0.038, top - 0.07, z],
          [x, top - 0.018, z],
          [x + 0.038, top - 0.07, z],
          [x, top - 0.11, z],
        ],
        0.006,
        oak,
        'cloth'
      )
      for (let j = 0; j < 3; j++)
        part(
          new T.TorusGeometry(0.012, 0.004, 6, 14)
            .rotateX(Math.PI / 2)
            .translate(x, top - 0.108 - j * 0.008, z),
          oak,
          'cloth'
        )
      for (const [i, b] of group.entries()) {
        const [X, height, Z] = b.mid
        const seed = 19 * x + 7 * z + i * 2.27
        const scale = 0.96 + 0.112 * Math.cos(seed)
        const Y = height - 0.042 * (1 + Math.sin(x * 9 + z)) + 0.004 * Math.sin(seed)
        const g = new T.SphereGeometry(0.036, 24, 14),
          p = g.attributes.position
        for (let j = 0; j < p.count; j++) {
          const v = p.getY(j) / 0.036,
            q = (1 - 0.22 * v) * (1 + 0.037 * Math.cos(9 * Math.atan2(p.getX(j), p.getZ(j))))
          p.setXYZ(j, q * p.getX(j), 0.038 * v + 0.012 * Math.max(0, v) ** 5, q * p.getZ(j))
        }
        g.computeVertexNormals()
        g.scale(scale, scale, scale)
          .rotateY(seed)
          .rotateZ(0.18 * Math.sin(seed))
        part(g.translate(X, Y, Z), i % 3 ? [0.482, 0.232, 0.065] : [0.31, 0.113, 0.041], 'paint')
        line(
          [
            [X, Y + 0.027 * scale, Z],
            [X, Y + 0.055, Z],
            [x, Y + 0.086, z],
          ],
          0.0055,
          [0.36, 0.24, 0.081],
          'cloth'
        )
        for (let j = -1; j <= 1; j++)
          line(
            [
              [X, Y - 0.032 * scale, Z],
              [X + 0.006 * j, Y - 0.046, Z + 0.005 * Math.sin(i + j)],
            ],
            0.0012,
            oak,
            'cloth'
          )
        report.onions++
      }
      const hook = new T.Group()
      hook.position.set(x, top, z)
      for (const [key, g] of shop.finish()) {
        const mesh = new T.Mesh(g.translate(-x, -top, -z), M[key])
        mesh.castShadow = mesh.receiveShadow = true
        hook.add(mesh)
      }
      body.add(hook)
      moving.push({ x, y: bottom, z, hook })
      shop = fixed
    }
  // Canvas and chart are mounted just behind the original gilded mouldings.
  const artMap = new T.TextureLoader().load(art)
  artMap.colorSpace = T.SRGBColorSpace
  artMap.anisotropy = 8
  for (const [z, y, w, h, isMap] of [
    [frameZ, 7.366, 0.712, 0.54, 0],
    [-3.3, 7.335, 0.49, 0.54, 0],
    [3.3, 7.335, 0.49, 0.54, 0],
    [2.45, 7.329, 0.723, 0.552, 1],
  ]) {
    const mat = new T.MeshStandardNodeMaterial({
      map: artMap,
      roughness: 0.68,
      emissiveMap: artMap,
      emissive: 0x888888,
      side: T.DoubleSide,
    })
    if (isMap || z < -3)
      facsimile('bellin').bind((t) => {
        mat.map = mat.emissiveMap = t
      })
    mat.maskNode = mask()
    const print = new T.Mesh(new T.PlaneGeometry(w, h).rotateY(-Math.PI / 2), mat)
    // Crop the side prints in their UVs so all three share one GPU texture.
    if (!isMap && z > 3) {
      const uv = print.geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.59 + (z < 0 ? 0 : 0.41))
    }
    print.position.set(isMap ? -18.959 : -18.986, y, z)
    print.receiveShadow = true
    body.add(print)
    report.frames++
  }

  // Fit the inboard planking to the exported section table. Leave the exterior ports clear.
  const sections = [
    [22.76, -1.96, 1.49],
    [25.19, 1.12, 3.88],
    [25.97, 3.61, 6.1],
  ]
  for (const [x, base, top] of sections) {
    const n = Math.ceil((top - base) / 0.216),
      h = (top - base) / n
    const width = (y) =>
      x < 23
        ? Math.min(4.03 + 0.43 * (y + 2), clearanceAt(x + 0.061, y - h / 2) - 0.11)
        : x < 25.5
          ? Math.min(4.27, 3.74 + 0.35 * (y - 1))
          : 3.69
    for (let i = 0; i < n; i++) {
      const y = base + (i + 0.5) * h,
        r = width(y)
      box(
        x,
        y,
        0,
        0.117,
        h + 0.001,
        r * 2,
        [0.285, 0.174, 0.088].map((v) => v * (0.93 + 0.145 * Math.sin(8.37 * i)))
      )
      box(x - 0.059, y - h / 2, 0, 0.005, 0.006, r * 2, walnut)
      for (let j = -3; j <= 3; j++)
        if (i % 2 === 1)
          line(
            [
              [x - 0.058, y, j * r * 0.29],
              [x - 0.065, y, j * r * 0.29],
            ],
            0.013,
            iron
          )
    }
    for (const z of [-3.09, -1.02, 1.02, 3.09]) {
      box(x - 0.122, (base + top) / 2, z, 0.139, top - base, 0.162, oak)
      for (const y of [base + 0.28, top - 0.39]) box(x - 0.196, y, z, 0.016, 0.053, 0.174, iron, 'metal')
    }
    if (x > 23)
      for (const s of [-1, 1]) {
        const z = 1.73 * s,
          y = base + 0.67
        part(
          new T.CylinderGeometry(0.126, 0.126, 0.01, 40).rotateZ(Math.PI / 2).translate(x - 0.066, y, z),
          iron
        )
        part(new T.TorusGeometry(0.135, 0.026, 10, 44).rotateY(Math.PI / 2).translate(x - 0.087, y, z), brass)
        line(
          [
            [x - 0.065, y, z],
            [x - 0.246, y - 0.04, z],
            [x - 0.39, base + 0.23, z],
            [x - 0.39, base + 0.04, z],
          ],
          0.064,
          oak,
          'cloth'
        )
      }
  }
  for (const [type, g] of shop.finish()) {
    const o = new T.Mesh(g, M[type])
    o.castShadow = o.receiveShadow = true
    o.name = 'Watch ' + type
    body.add(o)
  }
  return report
}
