import { leadFromHawse } from './hawse.js'
import { wheelRadius } from './helmLayout.js'
import { leafCenter, leafWidth } from './cabinFit.js'
import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
const V = (...p) => new T.Vector3(...p)
const amber = [0.65, 0.366, 0.095],
  mahogany = [0.224, 0.066, 0.019],
  ebony = [0.041, 0.025, 0.018]
function install(shop, parent, M) {
  for (const [type, geo] of shop.finish()) {
    const o = new T.Mesh(geo, M[type])
    o.castShadow = o.receiveShadow = true
    parent.add(o)
  }
}

export function wheelRims(wheel, M, J, body, deckY) {
  const wheelShop = workshop(),
    cabin = workshop()
  const brass = (g) => wheelShop.part('metal', g, amber, 0.24, 0.74, 0.82)
  const xring = (x, r, t) => brass(new T.TorusGeometry(r, t, 8, 72).rotateY(Math.PI / 2).translate(x, 0, 0))
  // Keep the original axle. Replace both the original hoops and the
  // rough spokes: their tips once projected beyond the new handgrips.
  const radial = wheelRadius / 1.028
  for (const mesh of wheel.getObjectByName('Wheel').children) {
    const g = mesh.geometry
    const old = components(g).filter((b) => Math.abs(Math.abs(b.mid[0] - J.wheel[0]) - 0.42) < 0.003)
    replaceParts(g, old, () => true)
  }
  const rim = [
    [0.708, -0.049],
    [0.717, -0.059],
    [0.726, -0.059],
    [0.731, -0.053],
    [0.808, -0.053],
    [0.814, -0.059],
    [0.824, -0.059],
    [0.835, -0.051],
  ]
  const rimProfile = [
    ...rim,
    ...rim
      .slice()
      .reverse()
      .map(([r, h]) => [r, -h]),
    rim[0],
  ]
  for (const s of [-1, 1]) {
    const x = 0.42 * s
    wheelShop.part(
      'wood',
      new T.LatheGeometry(
        rimProfile.map(([r, h]) => new T.Vector2(r * radial, h)),
        80
      )
        .rotateZ(-Math.PI / 2)
        .translate(x, 0, 0),
      [0.146, 0.042, 0.015],
      0.32
    )

    // A dark cap over the bearing. Keep the bright metal to the edge
    // and fasteners, as seen from the quarterdeck in 014378.
    wheelShop.part(
      'paint',
      new T.CylinderGeometry(0.16, 0.172, 0.042, 48).rotateZ((-s * Math.PI) / 2).translate(0.696 * s, 0, 0),
      ebony,
      0.34,
      0,
      0.68
    )
    xring(s * 0.716, 0.151, 0.004)
    wheelShop.part(
      'metal',
      new T.CylinderGeometry(0.037, 0.042, 0.022, 8).rotateZ((-s * Math.PI) / 2).translate(0.727 * s, 0, 0),
      [0.076, 0.057, 0.034],
      0.39,
      0.61
    )
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      brass(
        new T.SphereGeometry(0.0075, 8, 5).translate(s * 0.716, 0.133 * Math.sin(a), -0.133 * Math.cos(a))
      )
      const turn = (g) =>
        g
          .scale(1, radial, 1)
          .rotateX(a - Math.PI / 2)
          .translate(x, 0, 0)
      const profile = [
        [0.128, 0.055],
        [0.186, 0.048],
        [0.2, 0.056],
        [0.215, 0.056],
        [0.229, 0.042],
        [0.26, 0.036],
        [0.354, 0.046],
        [0.381, 0.046],
        [0.42, 0.032],
        [0.65, 0.033],
        [0.71, 0.052],
        [0.746, 0.052],
        [0.85, 0.043],
        [0.877, 0.029],
        [0.914, 0.028],
        [0.963, 0.042],
        [0.991, 0.043],
        [1.017, 0.031],
        [1.028, 0],
      ]
      const grip = wheelShop.part(
        'wood',
        turn(
          new T.LatheGeometry(
            profile.map(([u, r]) => new T.Vector2(r, u)),
            18
          )
        ),
        mahogany,
        0.285,
        0,
        0.72
      )
      // Pale rubbed ends, leaving the protected necks dark.
      const { position, color } = grip.attributes
      for (let k = 0; k < position.count; k++) {
        const reach = position.getY(k) * Math.sin(a) - position.getZ(k) * Math.cos(a)
        const wear = T.MathUtils.smoothstep(reach / radial, 0.9, 1.02) * (0.22 + 0.07 * Math.sin(i * 7.5 + s))
        color.setXYZ(k, color.getX(k) + wear * 0.55, color.getY(k) + wear * 0.52, color.getZ(k) + wear * 0.28)
      }
      for (const h of [0.211, 0.69, 0.853])
        wheelShop.part(
          'wood',
          turn(
            new T.CylinderGeometry(h > 0.8 ? 0.049 : 0.059, h > 0.8 ? 0.049 : 0.059, 0.014, 18).translate(
              0,
              h,
              0
            )
          ),
          [0.107, 0.032, 0.013],
          0.3
        )
      brass(
        new T.SphereGeometry(0.012, 10, 6)
          .scale(0.45, 1, 1)
          .translate(x + s * 0.053, 0.78 * radial * Math.sin(a), -0.78 * radial * Math.cos(a))
      )
    }
  }
  wheelShop.part('wood', new T.CylinderGeometry(0.161, 0.161, 0.754, 48).rotateZ(Math.PI / 2), mahogany, 0.39)
  install(wheelShop, wheel, M)
  const metal = (g) => cabin.part('metal', g, amber, 0.26, 0.77, 0.07)
  const rail = (x, y, z, w, h, d, c = mahogany) => cabin.box(x, y, z, w, h, d, c, 0.004, 'wood', 0.04)
  // Cabinet drawer fronts, framed aprons and brass pulls. Coordinates in ship space.
  for (const [x, z, level, w, d] of [
    [-26.9, -1.6, 5.1, 1.5, 0.8],
    [-26.6, 0, 7.25, 1.9, 1.1],
    [leafCenter, 0, 5.1, leafWidth, 1.35],
    [-24.2, 0, 2.9, 5, 1.25],
  ]) {
    const y = deckY(x === leafCenter ? -21.5 : x, level, z) + 0.74
    for (const s of [-1, 1]) {
      rail(x, y - 0.034, z + s * d * 0.486, w * 0.99, 0.023, 0.027, ebony)
      rail(x, y - 0.048, z + s * d * 0.482, w * 0.986, 0.009, 0.018, amber)
      // Full turned supports and fitted ferrules are built by turnery().
      if (w < 2)
        for (let i = -1; i <= 1; i++) {
          const a = x + w * 0.263 * i,
            b = z + s * d * 0.44
          rail(a, y - 0.103, b, w * 0.249, 0.131, 0.055)
          rail(a, y - 0.103, b + 0.032 * s, w * 0.226, 0.095, 0.013, [0.283, 0.09, 0.022])
          metal(new T.TorusGeometry(0.023, 0.004, 6, 18).translate(a, y - 0.105, b + 0.047 * s))
          metal(new T.SphereGeometry(0.012, 12, 8).translate(a, y - 0.083, b + 0.047 * s))
        }
    }
  }
  const cx = -26.8,
    cz = 1.7,
    cy = deckY(cx, 5.1, cz)
  for (const [r, h, t] of [
    [0.628, 0.72, 0.009],
    [0.612, 0.695, 0.011],
    [0.109, 0.67, 0.012],
    [0.062, 0.585, 0.008],
    [0.076, 0.123, 0.013],
    [0.27, 0.032, 0.009],
  ])
    metal(new T.TorusGeometry(r, t, 9, 80).rotateX(Math.PI / 2).translate(cx, cy + h, cz))
  cabin.part(
    'wood',
    new T.CylinderGeometry(0.19, 0.104, 0.067, 48).translate(cx, cy + 0.674, cz),
    mahogany,
    0.32,
    0,
    0.06
  )
  // Batten seams and fasteners in the magazine lining.
  for (const side of [-1, 1])
    for (let j = 0; j < 6; j++) {
      if (side < 0 && j < 4) continue
      const z = side * (0.54 + j * 0.287)
      rail(15.059, -4.125, z, 0.022, 3.74, 0.025, ebony)
      for (let i = 0; i < 6; i++)
        metal(new T.SphereGeometry(0.013, 8, 6).translate(15.076, -5.81 + i * 0.655, z))
    }
  install(cabin, body, M)
}

export function cable(F, i) {
  return F[i + 10] === 5 && Math.abs(F[i + 3] - 0.1) < 0.0001 && !F[i + 8] && !F[i + 9]
}
export function layCable(F, body, M) {
  const runs = []
  let run
  for (let i = 0; i < F.length; i += 12)
    if (cable(F, i)) {
      const a = V(F[i], F[i + 1], F[i + 2]),
        b = V(F[i + 4], F[i + 5], F[i + 6])
      if (!run || run.at(-1).distanceTo(a) > 0.002) {
        run = [a]
        runs.push(run)
      }
      if (a.distanceTo(b) > 0.0001) run.push(b)
    }
  // Flake the cable out and back in concentric turns. Reverse the radial
  // feed at each lift so the upper strands bear on the lower ones.
  for (const coil of runs.filter((r) => r.length > 250)) {
    const cx = coil[0].x - 1.6275,
      cz = coil[0].z,
      floor = coil[0].y - 0.036
    coil.length = 0
    for (let i = 0; i <= 360; i++) {
      const turns = i / 36,
        a = turns * Math.PI * 2
      const r = 1.535 - 0.202 * (2 - Math.abs(2 - (turns % 4)))
      const lift = Math.min(4, Math.floor((turns + 0.24) / 2))
      const ramp = lift > 0 ? T.MathUtils.smoothstep(turns, lift * 2 - 0.24, lift * 2 + 0.24) : 1
      const y = floor + 0.177 * (lift - 1 + ramp)
      coil.push(V(cx + r * 1.05 * Math.cos(a), y, cz + r * 0.9 * Math.sin(a)))
    }
  }
  for (const side of [-1, 1]) {
    const lead = runs.find((r) => Math.abs(r.at(-1).x - 9) < 0.01 && Math.sign(r.at(-1).z) === side)
    const coil = runs.find((r) => r[0].x > 11 && r[0].x < 12 && Math.sign(r[0].z) === side)
    if (!lead || !coil) throw Error('Missing forward cable tier')
    leadFromHawse(lead, side)
    // The original spline crossed the forward bitt instead of bearing on
    // its crown. Carry the full 196 mm cable over that rail and lead it
    // below the after rail, just outside the two upright timbers.
    const first = lead.findIndex((p) => p.x < 19.6)
    const last = lead.findIndex((p) => p.x < 15.6)
    if (first < 0 || last <= first) throw Error('Missing riding bitts')
    lead.splice(
      first,
      last - first,
      ...[
        [19.55, 1.76, 1.54],
        [19.2, 1.91, 1.56],
        [18.96, 2.095, 1.57],
        [18.79, 2.231, 1.57],
        [18.67, 2.267, 1.57],
        [18.5, 2.261, 1.57],
        [18.33, 2.269, 1.57],
        [18.2, 2.204, 1.57],
        [18.08, 2.139, 1.568],
        [17.89, 2.043, 1.565],
        [17.63, 1.923, 1.562],
        [17.08, 1.719, 1.565],
        [16.84, 1.657, 1.568],
        [16.61, 1.61, 1.57],
        [16.47, 1.586, 1.57],
        [16.19, 1.485, 1.56],
        [15.86, 1.377, 1.56],
      ].map(([x, y, z]) => V(x, y, side * z))
    )
    const end = coil.at(-1)
    // The lead settles onto the top layer after emerging from the hatch.
    lead.splice(lead.findIndex((p) => p.x < 7.5 && p.y < 0.1))
    lead.push(
      V(6.82, -0.27, side * 1.22),
      V(7.35, -0.91, side * 1.96),
      V(7.9, -0.92, side * 2.6),
      V(8.44, end.y + 0.186, side * 3.05),
      V(8.98, end.y + 0.183, end.z + 0.81),
      V(9.67, end.y + 0.176, end.z + 0.99),
      V(10.56, end.y + 0.183, end.z + 0.89),
      V(11.02, end.y + 0.135, end.z + 0.6),
      V(11.1, end.y + 0.055, end.z + 0.27),
      ...coil.reverse()
    )
    runs.splice(runs.indexOf(coil), 1)
  }
  // Three rounded strands following a transported frame. Analytic radial
  // modulation keeps the strands joined around the inner turns.
  for (const pts of runs) {
    const path = new T.CatmullRomCurve3(pts)
    path.arcLengthDivisions = pts.length * 4
    const len = path.getLength(),
      n = Math.ceil(len * 33),
      k = 24
    const geo = new T.TubeGeometry(path, n, 0.098, k, false)
    const { position: p, normal } = geo.attributes
    const colors = new Float32Array(p.count * 3),
      light = new Float32Array(p.count * 2),
      rm = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      const u = Math.floor(i / (k + 1)) / n,
        v = (i % (k + 1)) / k
      const a = 2 * Math.PI * (3 * v + u * len * 4.6),
        valley = Math.pow(0.5 + 0.5 * Math.sin(a), 2)
      const co = V()
        .fromBufferAttribute(p, i)
        .addScaledVector(V().fromBufferAttribute(normal, i), -0.014 * valley)
      p.setXYZ(i, ...co.toArray())
      const fibre = Math.sin(5 * a + 1.2 * Math.sin(u * len * 7))
      const m = Math.sqrt(1 - 0.55 * valley) * (0.97 + 0.05 * fibre + 0.045 * Math.sin(2.1 * u * len + a / 3))
      colors.set([0.62 * m, 0.49 * m, 0.34 * m], i * 3)
      light.set([0.028, 0.945], i * 2)
      rm.set([0.81, 1], i * 2)
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    geo.setAttribute('uv', new T.BufferAttribute(light, 2))
    geo.setAttribute('uv1', new T.BufferAttribute(rm, 2))
    geo.computeVertexNormals()
    // Close the actual fluted profile, including the exposed bitter ends.
    const faces = Array.from(geo.index.array),
      last = n * (k + 1)
    for (let j = 1; j < k - 1; j++) faces.push(0, j, j + 1, last, last + j + 1, last + j)
    geo.setIndex(faces)
    const obj = new T.Mesh(geo, M.cloth)
    obj.name = 'Anchor cable'
    obj.userData.cableGrid = { n, k }
    obj.castShadow = obj.receiveShadow = true
    body.add(obj)
  }
  return runs.length
}
