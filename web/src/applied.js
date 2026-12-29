import { textureContext } from './texels.js'
import { plankDepth } from './deckLevel.js'
import { binnacleX, screenX } from './helmLayout.js'
import { finishes } from './finishes.js'
import { fitLeaf } from './cabinFit.js'
import { leadSeat, standOffset } from './steering.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import assets from './materials/fittings.json'

const vec = (...a) => new T.Vector3(...a)
const brass = [0.46, 0.245, 0.071],
  cord = [0.56, 0.412, 0.209],
  dark = [0.082, 0.026, 0.012],
  ivory = [0.81, 0.759, 0.631]
const tau = Math.PI * 2

// Keep the same simulated cloth topology in Blender and the game. Interpolate
// stitched details in the actual triangles so the embroidery follows the folds.
function surface(profile, transform) {
  const [n, m, pts] = profile
  const g = new T.PlaneGeometry(1, 1, n, m)
  const p = g.attributes.position
  pts.forEach((pt, k) => p.setXYZ(k, ...transform(...pt)))
  g.computeVertexNormals()
  const point = (u, v, lift = 0) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(u * n))),
      j = Math.min(m - 1, Math.max(0, Math.floor(v * m)))
    const s = Math.min(1, Math.max(0, u * n - i)),
      t = Math.min(1, Math.max(0, v * m - j))
    const k = i + j * (n + 1),
      l = k + n + 1
    const a =
      s + t < 1
        ? [
            [k, 1 - s - t],
            [k + 1, s],
            [l, t],
          ]
        : [
            [l + 1, s + t - 1],
            [k + 1, 1 - t],
            [l, 1 - s],
          ]
    const result = vec()
    for (const [q, w] of a)
      result.addScaledVector(
        vec()
          .fromBufferAttribute(p, q)
          .addScaledVector(vec().fromBufferAttribute(g.attributes.normal, q), lift),
        w
      )
    return result
  }
  return { g, point, n, m }
}
const series = (k, fn) => Array.from({ length: k + 1 }, (_, i) => fn(i / k))
export function curtains({ add, rod, ring, lathe, deckY, stats }) {
  stats.curtains = 0
  const sew = (points, r, color, segments = points.length) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points), Math.max(4, segments), r, 6), color, 'cloth')
  for (const [x, z, L, c] of [
    [-16.9, 3.4, 5.1, [0.022, 0.056, 0.065]],
    [-22, 3.2, 7.25, [0.248, 0.315, 0.215]],
  ]) {
    const top = deckY(x, L, z) + 1.714,
      green = L > 6,
      edge = green ? [0.42, 0.415, 0.269] : [0.45, 0.26, 0.078]
    // The admiral's deep cloth tester has a piped scalloped edge.
    // Keep the other cabin's varnished poles and embroidered linen exposed.
    if (!green) {
      const braid = [0.69, 0.375, 0.085]
      const trim = (u, v) => {
        const t = u * 2 - 1,
          fall = 0.255 - 0.115 * Math.sqrt(Math.max(0, 1 - (t / 0.476) ** 2))
        return [fall + 0.012 * Math.cos(t * 8), 0.007 * Math.sin(t * 36 + v) * v * (1 - t * t)]
      }
      const panel = (n, point) => {
        const cloth = new T.PlaneGeometry(1, 1, n, 6)
        const p = cloth.attributes.position
        for (let j = 0; j <= 6; j++)
          for (let i = 0; i <= n; i++) p.setXYZ(j * (n + 1) + i, ...point(i / n, j / 6))
        cloth.computeVertexNormals()
        add(cloth, c, 'cloth')
        sew(
          series(n, (u) => point(u, 1)),
          0.0055,
          braid
        )
        sew(
          series(n, (u) => point(u, 0)),
          0.0035,
          braid
        )
      }
      for (const side of [-1, 1]) {
        const hem = (u, v) => {
          const [drop, flutter] = trim(u, v)
          return vec(x + 2.16 * (u - 0.5), top + 0.045 - v * drop, z + side * (0.545 + flutter))
        }
        panel(64, hem)
        rod(
          [x - 1.08, top + 0.044, z + side * 0.545],
          [x + 1.08, top + 0.044, z + side * 0.545],
          0.011,
          dark,
          'wood'
        )
        for (const q of [-1, 1]) {
          const hanger = hem(0.5 + q * 0.202, 1)
          const tip = hanger.clone().add(vec(0.015 * q, -0.234, 0.007 * side))
          sew(
            [
              hanger,
              hanger
                .clone()
                .lerp(tip, 0.45)
                .add(vec(0.006, 0, 0.004)),
              tip,
            ],
            0.0036,
            braid,
            8
          )
          lathe(
            ...tip,
            [
              [0, -0.078],
              [0.018, -0.078],
              [0.019, -0.074],
              [0.009, -0.028],
              [0.007, -0.018],
              [0.012, -0.01],
              [0.012, 0.002],
              [0, 0.011],
            ],
            braid,
            'cloth',
            14
          )
        }
        const end = (u, v) =>
          vec(
            x + side * 1.08,
            top + 0.045 - v * (trim(1, 1)[0] + 0.026 * Math.sin(Math.PI * u)),
            z + 1.09 * (u - 0.5)
          )
        panel(28, end)
        rod(
          [x + side * 1.08, top + 0.044, z - 0.545],
          [x + side * 1.08, top + 0.044, z + 0.545],
          0.011,
          dark,
          'wood'
        )
        for (const q of [-1, 1])
          rod(
            [x + side * 0.985, top, z + q * 0.396],
            [x + side * 0.985, top + 0.044, z + q * 0.545],
            0.009,
            dark,
            'wood'
          )
      }
      // A shallow sag keeps the canopy off the ring runners.
      const crown = new T.PlaneGeometry(2.16, 1.09, 24, 12).rotateX(-Math.PI / 2).translate(x, top + 0.045, z)
      const p = crown.attributes.position
      for (let i = 0; i < p.count; i++)
        p.setY(
          i,
          p.getY(i) - 0.03 * (1 - ((p.getX(i) - x) / 1.08) ** 2) * (1 - ((p.getZ(i) - z) / 0.545) ** 2)
        )
      crown.computeVertexNormals()
      add(crown, c, 'cloth')
    }
    for (const s of [-1, 1]) {
      const a = z + s * 0.396
      const reach = green ? 1.118 : 1.06
      rod([x - reach, top, a], [x + reach, top, a], 0.021, dark, 'wood', 28)
      for (const q of [-1, 1]) {
        const X = x + q * 0.985
        rod([X, top, a], [X, deckY(X, L === 5.1 ? 7.25 : 9.45, a) - 0.024, a], 0.009, cord, 'cloth')
        rod([X, top, a], [X, top, z], 0.015, dark, 'wood', 20)
        if (green)
          for (const [dx, r, w, tint] of [
            [1.05, 0.029, 0.032, dark],
            [1.076, 0.027, 0.012, brass],
            [1.114, 0.042, 0.047, dark],
            [1.153, 0.017, 0.014, brass],
          ])
            add(
              new T.SphereGeometry(1, 24, 16).scale(w, r, r).translate(x + q * dx, top, a),
              tint,
              tint === dark ? 'wood' : 'metal'
            )
        const { g, point, n, m } = surface(assets.drape, (u, d, h) => [
          x + q * (0.963 - u),
          top - 0.052 + h,
          a + s * (d - 0.01),
        ])
        const outward = point(0.5, 0.5, 0.01).z > point(0.5, 0.5).z ? 1 : -1
        const on = (u, v, h = 0.001) => point(u, v, h * s * outward)
        add(g, c, 'cloth')
        stats.curtains++
        for (let i = 0; i <= 6; i++) {
          const b = on(i / 6, 0),
            X = b.x
          ring(X, top, a, 0.031, 0.0048, brass, Math.PI / 2)
          sew([vec(X, top - 0.028, a + s * 0.011), vec(X, top - 0.038, (a + b.z) * 0.5), b], 0.005, cord)
        }
        for (const v of [0, 1, 0.969])
          sew(
            series(n, (u) => on(u, v)),
            v === 0.969 ? 0.0019 : 0.003,
            edge,
            n * 2
          )
        for (const u of [0, 1])
          sew(
            series(m, (v) => on(u, v)),
            0.003,
            edge,
            m * 2
          )
        // Braid rounds the front of the bundle, returns behind it and ties off.
        const V = 26 / m,
          mid = on(0.5, V),
          first = on(0, V),
          last = on(1, V)
        const loop = new T.CatmullRomCurve3(
          [
            vec(first.x + 0.018 * q, mid.y, a + s * 0.09),
            vec(first.x, mid.y, a + s * 0.209),
            vec(mid.x, mid.y, a + s * 0.221),
            vec(last.x, mid.y, a + s * 0.203),
            vec(last.x - 0.019 * q, mid.y, a + s * 0.114),
            vec(mid.x, mid.y, a + s * 0.052),
          ],
          true
        )
        add(new T.TubeGeometry(loop, 44, 0.009, 10, true), edge, 'cloth')
        const knot = loop.getPoint(3 / 6)
        add(new T.SphereGeometry(0.017, 14, 9).translate(...knot), edge, 'cloth')
        for (const t of [-1, 1]) {
          const b = knot.clone().add(vec(t * 0.018, -0.153 + t * 0.027, 0.018 * s))
          sew([knot, knot.clone().add(vec(t * 0.019, -0.047, 0.01 * s)), b], 0.0048, edge, 10)
          lathe(
            ...b,
            [
              [0.021, -0.063],
              [0.012, -0.024],
              [0.006, -0.015],
              [0.012, -0.007],
              [0.009, 0.007],
              [0, 0.011],
            ],
            edge,
            'cloth'
          )
        }
        if (green) {
          // Repeated small sprays, embroidered into the lower skirt.
          for (const [u, v] of [
            [0.18, 0.847],
            [0.48, 0.89],
            [0.809, 0.826],
            [0.38, 0.7],
            [0.73, 0.746],
          ]) {
            const sage = [0.109, 0.156, 0.044],
              petal = [0.62, 0.291, 0.052]
            sew(
              series(10, (t) => on(u + 0.032 * Math.sin(t * 3), v + 0.047 * t)),
              0.00165,
              sage
            )
            for (const sign of [-1, 1])
              sew(
                series(8, (t) => on(u + 0.024 + t * 0.044 * sign, v + 0.024 - 0.014 * t)),
                0.0028,
                sage
              )
            for (let i = 0; i < 5; i++) {
              const theta = (tau * i) / 5
              sew(
                series(5, (t) =>
                  on(
                    u + (0.004 + t * 0.021) * Math.cos(theta),
                    v + (0.001 + t * 0.008) * Math.sin(theta),
                    0.0016
                  )
                ),
                0.0032,
                petal
              )
            }
            add(new T.SphereGeometry(0.0049, 9, 6).translate(...on(u, v, 0.003)), cord, 'cloth')
          }
        }
      }
    }
  }
}

// Carved trophies. The old low-resolution appliques share a mesh with other
// carvings. Match the complete set first, so another GLB can't lose its trim.
export function trophies(node, M, shop, stats) {
  const exterior = node.Static_outside.children
  const g = exterior.find((o) => o.material === M.carved).geometry
  const all = components(g)
  const beads = all
    .filter(
      (b) =>
        b.mid[0] < -32 &&
        b.mid[1] > 11.4 &&
        Math.abs(b.mid[2]) < 4.7 &&
        Math.abs(b.size[1] - 0.084) < 0.004 &&
        b.size[0] < 0.09 &&
        b.faces.length <= 81
    )
    .sort((a, b) => a.mid[2] - b.mid[2])
  const relief = all.filter(
    (b) =>
      b.mid[1] > 12.25 && b.mid[0] < -31 && Math.abs(b.mid[2]) < 2.68 && b.size[2] > 0.158 && b.size[2] < 2
  )
  if (beads.length !== 92 || relief.length !== 27) throw Error('Check stern geometry after changes')
  const old = new Set([...beads, ...relief])
  replaceParts(g, all, (b) => old.has(b))
  // The separate iron shot under the old guns otherwise hangs in free space.
  let shot = 0
  for (const mesh of exterior) {
    if (mesh.material !== M.metal) continue
    const balls = components(mesh.geometry, (_r, _g, _b, i) => {
      const p = mesh.geometry.attributes.position
      return p.getX(i) < -32.7 && p.getY(i) > 12.55 && p.getY(i) < 12.95 && Math.abs(p.getZ(i)) < 2.1
    }).filter((b) => b.size.every((v) => Math.abs(v - 0.17) < 0.016) && Math.abs(b.mid[2]) > 1.3)
    replaceParts(mesh.geometry, balls, () => true)
    shot += balls.length
  }
  const obsidian = [0.019, 0.018, 0.018],
    gold = [0.59, 0.323, 0.067],
    ochre = [0.612, 0.346, 0.179],
    blue = [0.021, 0.077, 0.176],
    red = [0.346, 0.019, 0.014]
  const add = (geo, c, metal = false) =>
    shop.part(metal ? 'metal' : 'carved', geo, c, metal ? 0.33 : 0.48, metal ? 0.58 : 0, 0.98)
  const wire = (pts, r, c, metal = false, n = 14) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, r, 8), c, metal)
  const bead = (centre, r, c) => add(new T.SphereGeometry(r, 16, 10).translate(...centre), c, true)
  function turned(A, B, profile, c, metal = true) {
    const d = B.clone().sub(A),
      h = d.length()
    const obj = new T.LatheGeometry(
      profile.map(([u, r]) => new T.Vector2(r, u * h)),
      36
    )
    add(
      obj.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), d.normalize())).translate(...A),
      c,
      metal
    )
  }
  // Sample the old curved rail itself to retain the sweep and rake near the ends.
  for (let j = 0; j < 46; j++) {
    const a = vec(...beads[2 * j].mid),
      b = vec(...beads[2 * j + 1].mid)
    const dir = b.clone().sub(a),
      base = a.lerp(b, 0.5)
    const point = (u, v) =>
      base
        .clone()
        .addScaledVector(dir, (u - 0.5) * 2.012)
        .add(
          vec(
            0.038 * v - 0.033,
            0.113 - v * (0.057 + 0.107 * (1 - Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)))),
            0
          )
        )
    const geo = new T.PlaneGeometry(1, 1, 16, 2)
    for (let i = 0; i < 51; i++)
      geo.attributes.position.setXYZ(i, ...point((i % 17) / 16, Math.floor(i / 17) / 2))
    geo.computeVertexNormals()
    add(geo, ochre)
    wire(
      series(16, (t) => point(t, 1)),
      0.0095,
      [0.45, 0.225, 0.103],
      false,
      18
    )
  }
  // The middle feather projects ahead of the outside pair. A keel, ribs
  // and curved return edge carry specular light even under a grazing sky.
  for (const side of [-1, 1, 0]) {
    const scale = side ? 0.84 : 1.05,
      angle = side * 0.52
    const d = vec(-0.194, 0.981, 0)
    const up = d
      .clone()
      .multiplyScalar(Math.cos(angle))
      .add(vec(0, 0, Math.sin(angle)))
    const axis = vec(0, 0, Math.cos(angle)).addScaledVector(d, -Math.sin(angle))
    const normal = vec(-0.981, -0.194, 0)
    const anchor = vec(-33.203 - (side ? 0 : 0.128), 12.985, side * 0.107)
    const { g: plume, point } = surface(assets.feather, (w, h, u) =>
      anchor
        .clone()
        .addScaledVector(up, u * scale)
        .addScaledVector(normal, h)
        .addScaledVector(axis, w * scale)
    )
    add(plume, ivory)
    const raised = (u, v, h = 0.004) => point(u, v).addScaledVector(normal, h)
    wire(
      series(48, (v) => raised(0.5, v, 0.003)),
      0.0095,
      [0.9, 0.842, 0.71],
      false,
      55
    )
    for (const s of [-1, 1]) {
      wire(
        series(48, (v) => raised(0.5 + s * 0.499, v, 0)),
        0.009,
        ivory,
        false,
        56
      )
      for (let k = 1; k < 17; k++)
        wire(
          series(12, (u) => raised(0.5 + s * (0.025 + 0.464 * u), 0.059 + k * 0.046 - 0.022 * u)),
          0.0046,
          [0.73, 0.643, 0.492]
        )
    }
  }
  // Pierced coronet and raised studs over the foot of the plumage.
  const centre = vec(-33.203, 12.922, 0)
  const crown = (profile, c) =>
    add(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        64
      )
        .scale(0.64, 1, 1)
        .translate(...centre),
      c,
      true
    )
  crown(
    [
      [0.18, -0.14],
      [0.207, -0.126],
      [0.209, -0.099],
      [0.25, -0.062],
      [0.252, -0.036],
      [0.29, 0.024],
      [0.292, 0.055],
      [0.276, 0.061],
    ],
    gold
  )
  crown(
    [
      [0.207, -0.099],
      [0.261, -0.056],
      [0.25, -0.056],
    ],
    ivory
  )
  // Bound feather stems projecting below the coronet.
  for (const i of [-1, 0, 1]) {
    const root = centre.clone().add(vec(-0.115, -0.128, i * 0.074))
    turned(
      root,
      root.clone().add(vec(0.022, -0.158 + 0.034 * Math.abs(i), -i * 0.031)),
      [
        [0, 0.044],
        [0.7, 0.032],
        [1, 0.014],
        [1, 0],
      ],
      ivory,
      false
    )
  }
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.258
    bead(centre.clone().add(vec(-0.168 * Math.cos(a), -0.029, 0.25 * Math.sin(a))), 0.017, ivory)
    bead(centre.clone().add(vec(-0.142 * Math.cos(a), -0.104, 0.212 * Math.sin(a))), 0.013, obsidian)
  }
  for (const s of [-1, 1]) {
    // Curved bas-relief flags sewn to the staffs. Each stripe meets its
    // neighbour at the same edge instead of layering coplanar colour patches.
    const place = (z, h, depth) => vec(-32.967 - 0.206 * (h - 12.72) + 0.004 * z * z - depth, h, s * z)
    for (const [index, bands] of [
      [0, [ivory, red, ivory]],
      [1, [red, red, red]],
      [2, [blue, ivory, red, ivory, blue]],
    ]) {
      const outer = index === 0,
        inner = index === 1
      const fabric = (u, v) => {
        const t = index * 1.86 + 14 * u + v * 2.8
        const z =
          (outer ? 1.69 : inner ? 0.159 : 0.87) +
          u * (outer ? 0.83 : inner ? 1.1 : 0.96) +
          0.066 * Math.sin(4.2 * v + u * 2)
        const fall = (outer ? 0.41 : inner ? 0.435 : 0.51) * (1 - 0.24 * u)
        const y =
          (outer ? 13.43 : inner ? 13.24 : 13.31) +
          u * (outer ? -0.23 : inner ? 0.257 : 0.384) -
          v * fall +
          0.057 * Math.cos(t) +
          0.046 * Math.cos(6 * v + 7 * u)
        return place(
          z,
          y,
          (outer ? 0.131 : inner ? 0.184 : 0.253) +
            0.062 * Math.sin(t) +
            0.023 * Math.sin(9 * v + 8 * u) +
            0.08 * Math.sin(v * Math.PI)
        )
      }
      if (inner) {
        // Raised gilt edging follows the folds of the red centre pennant.
        for (const v of [0.09, 0.91])
          wire(
            series(34, (u) => fabric(0.08 + u * 0.84, v).add(vec(-0.008, 0, 0))),
            0.007,
            gold,
            true,
            35
          )
      }
      bands.forEach((c, k) => {
        const geo = new T.PlaneGeometry(1, 1, 32, 7)
        for (let i = 0; i < 264; i++)
          geo.attributes.position.setXYZ(
            i,
            ...fabric((i % 33) / 32, (k + Math.floor(i / 33) / 7) / bands.length)
          )
        geo.computeVertexNormals()
        // Cut the cross into the same folded grid. Paint shares the exact
        // crease vertices, so there is no extra surface to flicker at range.
        const groups = new Map()
        for (let f = 0; f < geo.index.count; f += 3) {
          const column = Math.min(...[0, 1, 2].map((j) => geo.index.getX(f + j) % 33))
          const distance = Math.abs(column - 16.5)
          const paint = inner ? c : distance < 3 ? red : !outer && distance < 5 && c !== red ? ivory : c
          if (!groups.has(paint)) groups.set(paint, [])
          for (let j = 0; j < 3; j++) groups.get(paint).push(geo.index.getX(f + j))
        }
        for (const [paint, faces] of groups) add(geo.clone().setIndex(faces), paint)
      })
      if (inner)
        for (const u of [0.32, 0.52, 0.72]) {
          wire(
            series(24, (t) =>
              fabric(u + 0.052 * Math.cos(t * tau), 0.5 + 0.17 * Math.sin(t * tau)).add(vec(-0.009, 0, 0))
            ),
            0.009,
            gold,
            true,
            24
          )
        }
      for (const j of [0, 1])
        wire(
          series(32, (u) => fabric(u, j)),
          0.011,
          bands[0],
          false,
          34
        )
    }
    const A = place(1.21, 13.084, 0.304),
      B = place(2.153, 12.954, 0.309)
    turned(
      A,
      B,
      [
        [0, 0],
        [0.04, 0.104],
        [0.13, 0.152],
        [0.22, 0.155],
        [0.25, 0.139],
        [0.73, 0.124],
        [0.78, 0.145],
        [0.88, 0.161],
        [0.97, 0.159],
        [1, 0.14],
        [1, 0.088],
        [0.91, 0.079],
        [0.91, 0],
      ],
      obsidian
    )
    for (const t of [0.22, 0.66, 0.87])
      turned(
        A,
        B,
        [
          [t - 0.014, 0.116],
          [t, 0.161],
          [t + 0.022, 0.161],
          [t + 0.036, 0.12],
        ],
        brass
      )
    // Smaller gilded astragals and a second splayed barrel behind the colours.
    const breech = place(0.41, 13.13, 0.214),
      muzzle = place(1.42, 13.725, 0.185)
    turned(
      breech,
      muzzle,
      [
        [0, 0],
        [0.12, 0.103],
        [0.54, 0.086],
        [0.87, 0.073],
        [0.92, 0.096],
        [1, 0.091],
        [1, 0.05],
        [0.94, 0],
      ],
      obsidian
    )
    for (const t of [0.44, 0.78, 0.93])
      turned(
        breech,
        muzzle,
        [
          [t - 0.012, 0.07],
          [t, 0.101],
          [t + 0.021, 0.101],
          [t + 0.03, 0.066],
        ],
        gold
      )
  }
  stats.trophies = { plumes: 3, scallops: 46, shot }
}

// The exported planking has one face. Grow its exact underside down to the
// beam heads. Boundary edges include open hatchways, the waist and the rails.
export function planking(node, M, body, stats) {
  let decks = 0,
    faces = 0,
    returns = 0
  for (const group of [node.Static_outside, node.Static_inside]) {
    const src = group.children.find((o) => o.material === M.deck).geometry
    const parts = components(src).filter(
      (b) => b.size[0] > 13 && b.size[2] > 9 && b.size[1] < 2.2 && b.faces.length > 2000
    )
    const attrs = Object.entries(src.attributes),
      p = src.attributes.position
    const values = Object.fromEntries(attrs.map(([key]) => [key, []])),
      indices = []
    function vertex(i, h, n) {
      const out = values.position.length / 3
      for (const [key, attr] of attrs) {
        for (let j = 0; j < attr.itemSize; j++) {
          const v = attr.getComponent(i, j)
          values[key].push(
            key === 'position' && j === 1 ? v - h : key === 'normal' && n ? n.getComponent(j) : v
          )
        }
      }
      return out
    }
    for (const b of parts) {
      const thickness = plankDepth,
        back = new Map(),
        edges = new Map()
      const lower = (i) => {
        if (!back.has(i)) back.set(i, vertex(i, thickness))
        return back.get(i)
      }
      for (const j of b.faces) {
        const v = [0, 1, 2].map((k) => src.index.getX(j + k))
        // Same winding as the original to preserve the underside paint shader.
        indices.push(...v.map(lower))
        for (let t = 0; t < 3; t++) {
          const x = v[t],
            y = v[(t + 1) % 3],
            key = Math.min(x, y) * p.count + Math.max(x, y)
          if (!edges.delete(key)) edges.set(key, [x, y])
        }
      }
      for (const [x, y] of edges.values()) {
        const n = vec(p.getZ(x) - p.getZ(y), 0, p.getX(y) - p.getX(x)).normalize()
        const a = vertex(x, 0, n),
          c = vertex(y, 0, n),
          e = vertex(y, thickness, n),
          f = vertex(x, thickness, n)
        indices.push(a, c, e, a, e, f)
      }
      decks++
      faces += b.faces.length
      returns += edges.size
    }
    const g = new T.BufferGeometry()
    for (const [key, attr] of attrs)
      g.setAttribute(key, new T.Float32BufferAttribute(values[key], attr.itemSize))
    g.setIndex(indices)
    const mesh = new T.Mesh(g, M.deck)
    mesh.name = 'Planking soffit and hatch reveals'
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.decorative = true
    body.add(mesh)
  }
  stats.planking = { decks, faces, returns }
}

// The aft edge of the painted canvas follows the lockers. Continue the
// actual 620 mm squares and handedness of the exported cloth on each deck.
export function windowSeats(node, M, shop, stats, deckY) {
  const geo = node.Static_inside.children.find((o) => o.material === M.paint).geometry
  const parts = components(geo)
  const leather = parts.filter(
    (b) =>
      b.mid[0] < -28 &&
      Math.abs(b.size[0] - 0.56) < 0.003 &&
      Math.abs(b.size[1] - 0.1) < 0.003 &&
      b.size[2] > 1 &&
      b.size[2] < 1.12 &&
      b.faces.length === 12
  )
  if (leather.length !== 27) throw Error('Check window seats after changes')
  const remove = new Set(leather)
  replaceParts(geo, parts, (b) => remove.has(b))
  stats.seats = leather.length
  function line(points, r, tint, mat = 'paint', n = 32) {
    shop.part(mat, new T.TubeGeometry(new T.CatmullRomCurve3(points), n, r, 7), tint, 0.48, 0, 0.111)
  }
  for (const b of leather) {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    const hide = [b.r * b.r, b.g * b.g, b.b * b.b]
    const cushion = new RoundedBoxGeometry(w, h, d, 5, 0.023)
    const p = cushion.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        u = p.getY(i),
        v = p.getZ(i)
      const pinch = Math.pow(Math.abs(a) / 0.28, 8) * Math.pow(Math.abs(v) / (0.5 * d), 6)
      const crinkle = Math.sin(126 * v + 91 * a + 42 * u) * Math.cos(u * 39 + 47 * a)
      p.setXYZ(
        i,
        a + pinch * crinkle * 0.0045,
        u + 0.0024 * Math.sin(26 * v + 3.6 * x) * Math.max(0, u * 20),
        v
      )
    }
    const r = 0.018,
      half = 0.5 * d
    shop.part('paint', cushion.translate(x, y, z), hide, finishes.seatHide[0], 0, 0.074)
    const trim = hide.map((v) => v * 1.23 + 0.006)
    for (const side of [-1, 1]) {
      // Fit a welt around the rounded corner of each cushion.
      const loop = new T.CurvePath()
      const hx = 0.276,
        hz = half - 0.004
      const curve = []
      for (const [sx, sz, alpha] of [
        [1, 1, 0],
        [-1, 1, 1],
        [-1, -1, 2],
        [1, -1, 3],
      ]) {
        for (let j = 0; j <= 6; j++) {
          const a = (alpha + j / 6) * Math.PI * 0.5
          curve.push(
            vec(x + sx * (hx - r) + r * Math.cos(a), y + side * 0.039, z + sz * (hz - r) + r * Math.sin(a))
          )
        }
      }
      for (let j = 0; j < curve.length; j++)
        loop.add(new T.LineCurve3(curve[j], curve[(j + 1) % curve.length]))
      shop.part('paint', new T.TubeGeometry(loop, 192, 0.0034, 6, true), trim, 0.53, 0, 0.151)
    }
    // Quirk and bead around the original panelled locker faces. Keep the
    // recessed drawer handles clear of the upper and lower mouldings.
    const width = (d * 0.8) / 0.97,
      bright = y < 6 ? [0.217, 0.073, 0.026] : [0.405, 0.474, 0.433]
    const depth = y < 6 ? [0.063, 0.021, 0.008] : [0.198, 0.232, 0.211]
    const frame = (a, t, s) => vec(x + 0.306 + a, y - 0.27 + t, z + s)
    for (const side of [-1, 1]) {
      for (const [a, rad, margin, c] of [
        [-0.004, 0.012, 0, bright],
        [0.002, 0.004, 0.013, depth],
        [0.002, 0.005, 0.022, bright],
      ]) {
        const h = 0.147 - margin,
          q = 0.5 * width - margin - 0.005
        line([frame(a, h * side, -q), frame(a, h * side, q)], rad, c, 'paint', 2)
        line([frame(a, -h, q * side), frame(a, h, q * side)], rad, c, 'paint', 2)
      }
    }
    const H = y > 8 ? 7.25 : y > 6 ? 5.1 : 2.9
    if (y < 6) {
      // The middle tier is set forward of the stern by half a metre.
      // Scribe the rear ledge and its upstand into the curved lower field.
      const span = 1.137
      for (const up of [false, true]) {
        const shelf = new T.BoxGeometry(1, 1, span, 1, 1, 4)
        const pos = shelf.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const u = z + pos.getZ(i),
            aft = -30.858 + 0.01636 * u * u
          const forward = up ? aft + 0.066 : x - 0.211
          const t = 5.337 - 0.00455 * u * u
          pos.setXYZ(
            i,
            pos.getX(i) < 0 ? aft : forward,
            pos.getY(i) < 0 ? t - (up ? 0.034 : 0.06) : up ? 5.46 - 0.002 * u * u : t,
            u
          )
        }
        shelf.computeVertexNormals()
        shop.part('wood', shelf, [0.122, 0.042, 0.015], 0.46, 0, 0.095)
      }
    }
    // Mount the drop ring on the existing drawer. Its front is 305 mm from the seat centre.
    const brass = (geometry) => shop.part('metal', geometry, [0.61, 0.333, 0.082], 0.32, 0.78, 0.095)
    const stud = frame(0.016, 0.03, 0)
    brass(
      new T.CylinderGeometry(0.024, 0.024, 0.009, 20).rotateZ(Math.PI / 2).translate(x + 0.308, stud.y, z)
    )
    brass(new T.SphereGeometry(0.014, 14, 10).translate(...stud))
    brass(
      new T.TorusGeometry(0.034, 0.0048, 8, 24)
        .rotateY(Math.PI / 2)
        .translate(stud.x + 0.006, stud.y - 0.034, z)
    )
    // Shaped toe board closes the triangular gap caused by the rise aft.
    const skirt = new T.BoxGeometry(0.07, 0.092, d + 0.012)
    const pos = skirt.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const a = x + 0.238 + pos.getX(i),
        v = z + pos.getZ(i)
      pos.setXYZ(i, a, pos.getY(i) < 0 ? deckY(a, H, v) + 0.001 : y - 0.416, v)
    }
    shop.part('paint', skirt, depth, 0.63, 0, 0.048)
  }
  stats.tiles = 0
  for (const [X, H, N, wall] of [
    [-29.4, 5.1, 8, -31.071],
    [-29.8, 7.25, 7, -31.508],
  ]) {
    for (let j = -N; j < N; j++)
      for (let k = 1; k <= 3; k++) {
        const tile = (i, l) => {
          const z = (j + l) * 0.62,
            x = Math.max(X - i * 0.62, wall + 0.016 * z * z + 0.108)
          return [x, deckY(x, H, z) + 0.012, z]
        }
        const corners = [tile(k, 0), tile(k, 1), tile(k - 1, 1), tile(k - 1, 0)]
        if (corners[2][0] - corners[1][0] < 0.001 && corners[3][0] - corners[0][0] < 0.001) continue
        const tileGeo = new T.BufferGeometry()
        tileGeo.setAttribute('position', new T.Float32BufferAttribute(corners.flat(), 3))
        tileGeo.setIndex([0, 1, 2, 2, 3, 0])
        tileGeo.computeVertexNormals()
        shop.part('paint', tileGeo, (j - k) % 2 ? [0.6, 0.56, 0.46] : [0.022, 0.022, 0.022], 0.35, 0, 0.052)
        stats.tiles++
      }
  }
}

// Project fixed joinery and furniture onto each cabin floor once, at load.
// The three height bands soften with distance from the floor. Movable props
// retain their own dynamic contact shadow and never leave a baked silhouette.
export function shadowAtlas() {
  const c = document.createElement('canvas')
  c.width = 1152
  c.height = 768
  const t = new T.CanvasTexture(c)
  t.flipY = false
  t.anisotropy = 4
  return t
}

export function cabinetShadows(node, M, deckY, texture, stats, helm, rope, mop) {
  const canvas = texture.image,
    size = canvas.height,
    scale = size / 14
  const ctx = textureContext(canvas)
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, canvas.width, size)
  const levels = [2.9, 5.1, 7.25],
    tints = ['#ff0000', '#00ff00', '#0000ff']
  const layers = levels.map(() => [new Path2D(), new Path2D(), new Path2D()])
  // Appending directly to a 20,000-face canvas path can copy an ever
  // growing contour on every edit. Append small closed paths in order.
  // Fill and stroke the union only once to retain the original winding,
  // overlap and soft edges. Keep the wheel and open rope strokes last.
  const pieces = []
  let faces = 0,
    batches = 0
  function nextPath(tier, band) {
    const id = tier * 3 + band
    let piece = pieces[id]
    if (!piece || piece.count === 64) {
      if (piece) layers[tier][band].addPath(piece.path)
      piece = pieces[id] = { path: new Path2D(), count: 0 }
      batches++
    }
    piece.count++
    faces++
    return piece.path
  }
  // Additive layers must leave some reflected light below a wide
  // object even where all three masks coincide.
  const shapes = [0.94, 3.1, 9.6],
    weights = [0.46, 0.24, 0.16]
  let count = 0
  for (const mesh of [...node.Static_inside.children, ...node.Static_outside.children]) {
    if (![M.paint, M.wood].includes(mesh.material)) continue
    const g = mesh.geometry,
      p = g.attributes.position
    for (const b of components(g)) {
      const [x, y, z] = b.mid,
        [w, h, d] = b.size
      if (x < -32 || x > -11 || y < 3.4 || y > 10.6 || Math.abs(z) > 5.6 || h < 0.018 || w > 6 || d > 6)
        continue
      const tier = levels.findIndex((f) => {
        const gap = b.lo[1] - deckY(x, f, z)
        return gap > -0.22 && gap < 1
      })
      if (tier === -1) continue
      const level = levels[tier],
        bottom = deckY(x, level, z)
      if (b.hi[1] - bottom < 0.034 || b.lo[1] - bottom > 0.91) continue
      count++
      const projected = new Map()
      const vertex = (i) => {
        if (!projected.has(i)) {
          const a = p.getX(i),
            c = p.getZ(i)
          projected.set(i, [(a + 32) * scale, (c + 7) * scale, p.getY(i) - deckY(a, level, c)])
        }
        return projected.get(i)
      }
      for (const j of b.faces) {
        const a = vertex(g.index.getX(j)),
          b1 = vertex(g.index.getX(j + 1)),
          c = vertex(g.index.getX(j + 2))
        const h0 = Math.min(a[2], b1[2], c[2]),
          h1 = Math.max(a[2], b1[2], c[2])
        if (h1 < -0.012 || h0 > 0.93) continue
        const dir = (b1[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b1[1] - a[1])
        for (let l = h0 < 0.083 ? 0 : h0 < 0.43 ? 1 : 2; l < 3; l++) {
          const path = nextPath(tier, l)
          path.moveTo(a[0], a[1])
          const u = dir < 0 ? c : b1,
            v = dir < 0 ? b1 : c
          path.lineTo(u[0], u[1])
          path.lineTo(v[0], v[1])
          path.closePath()
        }
      }
    }
  }
  pieces.forEach(({ path }, i) => layers[Math.floor(i / 3)][i % 3].addPath(path))
  stats.shadowPaths = { faces, batches }
  // The rotating wheel and running rope are absent from the static
  // timber batches. Project only the lower arcs and the swab on the deck.
  const bearing = (x, z, w, d, layer) => {
    for (let j = layer; j < 3; j++)
      layers[2][j].rect((x + 32 - w / 2) * scale, (z + 7 - d / 2) * scale, w * scale, d * scale)
  }
  for (const side of [-1, 1]) {
    bearing(helm[0] + side * 0.42, 0, 0.137, 0.88, 1)
    bearing(helm[0] + side * 0.42, 0, 0.23, 1.48, 2)
    bearing(helm[0] + side * standOffset, 0, 0.14, 0.4, 0)
    bearing(...leadSeat(helm, side), 0.16, 0.16, 0)
    for (const direction of [-1, 1]) bearing(binnacleX + side * 0.254, direction * 0.777, 0.141, 0.145, 0)
  }
  // The helm bulkhead ends at the two passage openings.
  for (const z of [-2.69, 0, 2.69]) bearing(z === 0 ? screenX : -16.89, z, 0.27, z === 0 ? 2.1 : 1.6, 0)
  bearing(-16.55, 2.5, 0.146, 0.15, 0)
  for (const i of mop) {
    const path = layers[2][0]
    path.moveTo((rope[i] + 32) * scale, (rope[i + 2] + 7) * scale)
    path.lineTo((rope[i + 4] + 32) * scale, (rope[i + 6] + 7) * scale)
  }
  const buffer = document.createElement('canvas')
  buffer.width = canvas.width
  buffer.height = size
  const pad = textureContext(buffer)
  ctx.globalCompositeOperation = 'lighter'
  for (let tier = 0; tier < 3; tier++)
    for (let i = 0; i < 3; i++) {
      pad.clearRect(0, 0, canvas.width, size)
      pad.fillStyle = pad.strokeStyle = tints[tier]
      pad.lineWidth = i === 0 ? 1.15 : 2.35
      pad.fill(layers[tier][i])
      pad.stroke(layers[tier][i])
      ctx.filter = 'blur(' + shapes[i] + 'px)'
      ctx.globalAlpha = weights[i]
      ctx.drawImage(buffer, i * 0.86, 0)
    }
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.globalCompositeOperation = 'source-over'
  texture.needsUpdate = true
  stats.shadowSources = count
}

// Keep each apron fixed. The angle and length of the leg depend on its
// individual point of contact with the cambered deck and painted canvas.
export function turnery(node, M, shop, stats, deckY) {
  const g = node.Static_inside.children.find((o) => o.material === M.wood).geometry
  const parts = components(g)
  const legs = parts.filter(
    (b) =>
      b.mid[0] < -18 &&
      b.size[1] > 0.45 &&
      Math.abs(b.size[0] - 0.1) < 0.006 &&
      Math.abs(b.size[2] - 0.1) < 0.006 &&
      Math.abs(b.mid[2]) < 2 &&
      b.faces.length === 76
  )
  if (legs.length !== 16) throw Error('Check table layout after geometry changes')
  const discard = new Set(legs)
  replaceParts(g, parts, (b) => discard.has(b))
  stats.legs = legs.length
  for (const b of legs) {
    const [station, y, z] = b.mid
    const x = Math.abs(station + 19.952) < 0.01 ? fitLeaf(station) : station
    // The square tenon has to bear against a real leaf, including after a refit.
    const leaf = parts.find(
      (q) =>
        q.size[0] > 1.4 &&
        q.size[2] > 0.75 &&
        q.size[1] < 0.06 &&
        Math.abs(q.lo[1] - b.hi[1]) < 0.08 &&
        x > q.lo[0] + 0.052 &&
        x < q.hi[0] - 0.052 &&
        z > q.lo[2] + 0.052 &&
        z < q.hi[2] - 0.052
    )
    if (!leaf) throw Error('Unsupported table leg at ' + [x, y, z].join(', '))
    const H = y < 5.4 ? 2.9 : y < 8 ? 5.1 : 7.25
    const foot = deckY(x, H, z) + (H > 3 ? 0.011 : 0.001)
    const h = leaf.lo[1] + 0.002 - foot
    const turned = (profile, material, c, flute = false) => {
      const part = new T.LatheGeometry(
        profile.map(([u, r]) => new T.Vector2(r, u * h)),
        60
      )
      const p = part.attributes.position
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i),
          v = p.getY(i),
          t = p.getZ(i)
        const slope = deckY(x + a, H, z + t) - deckY(x, H, z)
        const f = flute
          ? 1 -
            0.075 *
              Math.pow(0.5 + 0.5 * Math.cos(12 * Math.atan2(a, t)), 2) *
              Math.max(0, 1 - ((v / h - 0.428) / 0.234) ** 4)
          : 1
        p.setXYZ(i, a * f, v + slope * Math.max(0, 1 - v / (0.1 * h)), t * f)
      }
      part.computeVertexNormals()
      shop.part(
        material,
        part.translate(x, foot, z),
        c,
        material === 'metal' ? 0.36 : 0.427,
        material === 'metal' ? 0.61 : 0,
        0.077
      )
    }
    const timber = [b.r * b.r, b.g * b.g, b.b * b.b]
    turned(
      [
        [0, 0],
        [0, 0.028],
        [0.008, 0.03],
        [0.021, 0.031],
        [0.033, 0.03],
        [0.051, 0.025],
        [0.075, 0.037],
        [0.087, 0.039],
        [0.099, 0.038],
        [0.114, 0.035],
        [0.138, 0.027],
        [0.145, 0.028],
        [0.157, 0.032],
        [0.175, 0.032],
        [0.186, 0.028],
        [0.206, 0.027],
        [0.45, 0.033],
        [0.64, 0.038],
        [0.656, 0.043],
        [0.675, 0.044],
        [0.686, 0.038],
        [0.706, 0.035],
        [0.744, 0.034],
        [0.772, 0.039],
        [0.793, 0.046],
        [0.813, 0.047],
        [0.839, 0.041],
        [0.86, 0.036],
        [0.886, 0.039],
        [0.905, 0.045],
        [0.924, 0.048],
        [0.94, 0.044],
        [1, 0.044],
      ],
      'wood',
      timber,
      true
    )
    for (const [u, r] of [
      [0.02, 0.032],
      [0.162, 0.033],
      [0.662, 0.045],
      [0.916, 0.049],
    ])
      turned(
        [
          [u - 0.009, r - 0.003],
          [u - 0.006, r],
          [u + 0.005, r],
          [u + 0.008, r - 0.002],
        ],
        'metal',
        brass
      )
  }
}
