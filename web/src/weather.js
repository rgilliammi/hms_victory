import { binnacleX, binnacleBase, bowlY } from './helmLayout.js'
import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
import { dial } from './details.js'
import { helmStands, leadSeat, tillerLine } from './steering.js'
import { bindRolls, poopFalls } from './poop.js'
const V = (...p) => new T.Vector3(...p),
  pi = Math.PI,
  tau = pi * 2
const black = [0.016, 0.014, 0.013],
  iron = [0.053, 0.045, 0.037],
  gold = [0.59, 0.327, 0.096],
  brass = [0.355, 0.174, 0.044],
  lead = [0.112, 0.119, 0.108]
const oak = [0.209, 0.092, 0.027],
  red = [0.38, 0.161, 0.074],
  dark = [0.081, 0.029, 0.012],
  hemp = [0.434, 0.328, 0.212],
  pale = [0.595, 0.506, 0.347]
export function weatherDeck({
  J,
  F,
  node,
  M,
  body,
  parts,
  deckY,
  cutMask,
  U,
  liningAt,
  paintings,
  sourceWheel,
}) {
  const shop = workshop(),
    bell = workshop(),
    stats = { pins: 0, falls: 0, eyes: 0, lashings: 0 },
    cards = []
  let bench = shop
  const add = (g, c, t = 'paint') =>
    bench.part(t, g, c, t === 'metal' ? 0.31 : 0.54, t === 'metal' ? 0.69 : 0, 0.89)
  const box = (x, y, z, w, h, d, c = black, t = 'wood', bevel = 0.004) =>
    bench.box(x, y, z, w, h, d, c, bevel, t, 0.88)
  const rod = (a, b, r, c = iron, t = 'metal', n = 12) => {
    const v = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5)
    add(
      new T.CylinderGeometry(r, r, v.length(), n)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()))
        .translate(...p.toArray()),
      c,
      t
    )
  }
  const ring = (p, axis, r, w, c = iron, t = 'metal', n = 32) =>
    add(
      new T.TorusGeometry(r, w, 7, n)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), axis.clone().normalize()))
        .translate(...p.toArray()),
      c,
      t
    )
  const ball = (p, r, c = gold, t = 'metal') =>
    add(new T.SphereGeometry(r, 10, 7).translate(...p.toArray()), c, t)
  const line = (pts, w, c = hemp, t = 'cloth', n = 24) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, w, 7), c, t)
  const path = (count, fn) => Array.from({ length: count + 1 }, (_, k) => fn(k / count))
  const turn = (x, y, z, pr, c, t = 'metal', n = 40) =>
    add(
      new T.LatheGeometry(
        pr.map(([r, h]) => new T.Vector2(r, h)),
        n
      ).translate(x, y, z),
      c,
      t
    )
  const X = V(1, 0, 0),
    Y = V(0, 1, 0),
    Z = V(0, 0, 1)
  const outside = node.Static_outside.children,
    get = (mat) => outside.find((o) => o.material === mat).geometry
  const wood = get(M.wood),
    metal = get(M.metal),
    paint = get(M.paint)
  // Match each fall to its own turned pin, keeping the spar end animated.
  const woods = components(wood)
  const pins = woods.filter(
    (b) =>
      b.faces.length === 20 && Math.abs(b.size[1] - 0.48) < 0.006 && b.mid[1] > 8 && Math.abs(b.mid[2]) < 1.21
  )
  // The binnacle straddles the poop break. Move the chest, its cap,
  // the loose instruments, both gimbals and both live cards as one unit.
  const chest = woods.find(
    (b) =>
      Math.abs(b.mid[0] + 13.1) < 0.003 &&
      Math.abs(b.mid[1] - 8.556) < 0.005 &&
      Math.abs(b.size[2] - 1.7) < 0.005
  )
  const lid = woods.find(
    (b) =>
      Math.abs(b.mid[0] + 13.1) < 0.003 &&
      Math.abs(b.mid[1] - 9.195) < 0.003 &&
      Math.abs(b.size[2] - 1.8) < 0.002
  )
  if (!chest || !lid) throw Error('Check master binnacle position')
  const posts = helmStands(woods, J.wheel, shop, deckY, sourceWheel)
  if (posts.length !== 2) throw Error('Check axle standards')
  replaceParts(wood, [...pins, ...posts, lid, chest], () => true)
  box(binnacleX, binnacleBase + 0.6, 0, 0.6, 1.2, 1.7, [0.089, 0.026, 0.012], 'wood', 0.012)
  box(binnacleX, binnacleBase + 1.236, 0, 0.68, 0.076, 1.8, [0.13, 0.045, 0.02], 'wood', 0.009)
  for (const s of [-1, 1]) {
    // survey() seats the cabinet feet and bronze shoes on the camber.
    // Each guy reeves through the end ring and an eyebolt in the deck.
    // The short return and seizing close the eye at each end.
    const a = V(binnacleX + 0.204, binnacleBase + 0.919, s * 0.879)
    const b = V(binnacleX + 0.56, deckY(binnacleX + 0.56, 7.25, 1.182) + 0.043, s * 1.182)
    rod(a.clone().addScaledVector(Z, -s * 0.056), a, 0.019, brass)
    rod(b.clone().addScaledVector(Y, -0.064), b, 0.018, brass)
    const u = b.clone().sub(a).normalize(),
      v = u.clone().cross(Y).normalize()
    const point = (p, t, k) => p.clone().addScaledVector(u, t).addScaledVector(v, k)
    for (const [p, t] of [
      [a, 1],
      [b, -1],
    ]) {
      ring(p, v, 0.043, 0.009, brass)
      line(
        [
          point(p, 0.18 * t, -0.013),
          point(p, 0.066 * t, -0.016),
          point(p, 0.043 * t, -0.021),
          point(p, 0.025 * t, 0),
          point(p, 0.044 * t, 0.019),
          point(p, 0.092 * t, 0.01),
        ],
        0.011,
        hemp,
        'cloth',
        14
      )
      for (let n = 0; n < 6; n++)
        ring(point(p, t * (0.107 + 0.008 * n), -0.002), u, 0.021, 0.0043, dark, 'cloth', 12)
    }
    rod(point(a, 0.08, 0.01), point(b, -0.08, 0.01), 0.011, hemp, 'cloth', 8)
  }
  // A copper flue from the central lamp chamber, clear of the
  // instruments on the lid. A spun cap shelters the opening.
  {
    const x = binnacleX + 0.427,
      copper = [0.43, 0.161, 0.064]
    line(
      [
        V(binnacleX + 0.27, bowlY - 0.141, 0),
        V(x - 0.039, bowlY - 0.141, 0),
        V(x, bowlY - 0.102, 0),
        V(x, bowlY + 0.091, 0),
      ],
      0.039,
      copper,
      'metal',
      12
    )
    ring(V(x, bowlY + 0.086, 0), Y, 0.041, 0.007, brass)
    turn(
      x,
      bowlY,
      0,
      [
        [0, 0.09],
        [0.039, 0.09],
        [0.039, 0.092],
        [0, 0.092],
      ],
      black
    )
    for (const q of [-1, 1]) rod(V(x, bowlY + 0.08, q * 0.037), V(x, bowlY + 0.14, q * 0.037), 0.005, copper)
    turn(
      x,
      bowlY,
      0,
      [
        [0, 0.124],
        [0.066, 0.124],
        [0.067, 0.132],
        [0.025, 0.16],
        [0, 0.166],
      ],
      copper
    )
  }
  for (const x of [-20.9, -18.5, -4.4, -2, 20, 22.4]) {
    const list = pins.filter((b) => Math.abs(b.mid[0] - x) < 0.01).sort((a, b) => a.mid[2] - b.mid[2])
    const falls = []
    for (let j = 0; j < F.length; j += 12) {
      if (
        Math.abs(F[j + 4] - x) < 0.02 &&
        F[j + 9] === 0 &&
        F[j + 1] > 13 &&
        Math.abs(F[j + 6]) < 1.4 &&
        Math.abs(F[j + 5] - (list[0]?.mid[1] ?? 0)) < 0.35
      )
        falls.push(j)
    }
    falls.sort((a, b) => F[a + 6] - F[b + 6])
    const sign = x === -20.9 || x === -4.4 || x === 20 ? -1 : 1
    const assigned = list.map(() => [])
    // Balance shared falls between neighbouring pins, preserving port/starboard order.
    falls.forEach((j, k) => {
      const i = falls.length === 1 ? 3 : Math.round((k * (list.length - 1)) / (falls.length - 1))
      assigned[i].push(j)
    })
    for (const [i, b] of list.entries()) {
      const [, h, z] = b.mid,
        y = h + 0.09
      turn(
        x,
        h,
        z,
        [
          [0, -0.243],
          [0.017, -0.243],
          [0.023, -0.224],
          [0.026, 0.108],
          [0.036, 0.115],
          [0.037, 0.129],
          [0.029, 0.14],
          [0.032, 0.174],
          [0.039, 0.217],
          [0.032, 0.247],
          [0.022, 0.255],
          [0, 0.257],
        ],
        dark,
        'wood',
        24
      )
      ring(V(x, h + 0.127, z), Y, 0.036, 0.004, brass)
      stats.pins++
      const point = (u, v, w) => V(x + sign * u, y + v, z + w)
      for (const [slot, j] of assigned[i].entries()) {
        F[j + 4] = x + sign * 0.05
        F[j + 5] = y + 0.055
        F[j + 6] = z + slot * 0.022
        if (slot)
          line([point(0.05, 0.055, slot * 0.022), point(0.045, 0.04, 0.04), point(0, 0.027, 0.05)], 0.014)
        stats.falls++
      }
      if (assigned[i].length) {
        line(
          path(48, (t) =>
            point(0.051 * Math.cos(4 * pi * t), 0.055 - 0.042 * t, 0.051 * Math.sin(4 * pi * t))
          ),
          0.012,
          hemp,
          'cloth',
          48
        )
      }
      if (!assigned[i].length && i % 2) continue
      const phase = x * 2.75 + i * 5.91,
        r = (x < -10 ? 0.072 : 0.104) * (0.94 + 0.08 * Math.cos(phase)),
        drop = 0.177 + 0.065 * Math.sin(x * 3 + i * 2) ** 2
      // Bind the hanging coil with a pair of tight frapping turns and a tucked bight.
      for (const v of [-0.009, 0.009])
        line(
          path(32, (t) =>
            point(
              0.171 + 0.064 * Math.cos(tau * t),
              -0.121 + v + 0.014 * Math.sin(tau * t),
              0.073 * Math.sin(tau * t)
            )
          ),
          0.009,
          hemp,
          'cloth',
          32
        )
      line(
        [
          point(0.228, -0.116, 0.018),
          point(0.246, -0.14, 0),
          point(0.247, -0.174, -0.018),
          point(0.215, -0.135, -0.027),
          point(0.192, -0.112, 0),
        ],
        0.01,
        pale,
        'cloth',
        19
      )
      const start = point(0.043, 0.053, 0)
      line(
        [
          start,
          point(0.11, 0.025, 0.019),
          point(0.152, -0.048, 0.018),
          point(0.152, -0.109, -0.018),
          point(0.097, -0.21, 0),
          point(0.029, -0.214, 0.005),
        ],
        0.012
      )
      for (let k = 0; k < 3 + (i % 3); k++) {
        line(
          path(46, (t) => {
            const a = tau * t,
              w = 1 - Math.cos(a),
              s = Math.sin(a),
              neck = 1 - 0.39 * Math.exp(-(((w - 0.245) * 6) ** 2))
            return point(
              0.139 + 0.019 * k + 0.017 * Math.sin(2 * a) + 0.012 * w * Math.cos(phase),
              -0.076 - (drop + 0.006 * k) * w + 0.007 * Math.sin(3 * a + phase) * w,
              neck * (r + 0.003 * k) * s + 0.009 * Math.sin(3 * a + x) + 0.011 * w * Math.sin(phase)
            )
          }),
          0.0115,
          k % 2 ? hemp : pale,
          'cloth',
          46
        )
        if (k === 0)
          line(
            path(40, (t) =>
              point(
                0.173 + 0.054 * Math.cos(tau * t),
                -0.119 + 0.037 * Math.sin(2 * tau * t),
                0.054 * Math.sin(tau * t)
              )
            ),
            0.008,
            hemp,
            'cloth',
            40
          )
      }
      line(
        [
          point(0.159, -0.128, 0),
          point(0.215, -0.081, 0.005),
          point(0.157, -0.054, 0),
          point(0.115, 0.022, 0),
          start,
        ],
        0.012
      )
      for (let k = 0; k < 3; k++) ring(point(0, -0.213 - 0.018 * k, 0), Y, 0.034, 0.011, hemp, 'cloth', 16)
    }
    if (x > -10)
      for (const side of [-1, 1]) {
        const p = woods.find(
          (b) => Math.abs(b.mid[0] - x) < 0.005 && Math.abs(b.size[1] - 1.25) < 0.01 && b.mid[2] * side > 1.2
        )
        if (!p) continue
        const z = p.mid[2],
          y = p.hi[1]
        box(x, y + 0.012, z, 0.307, 0.054, 0.307, black, 'paint')
        box(x, y + 0.053, z, 0.268, 0.042, 0.268, oak)
        for (const dx of [-1, 1]) rod(V(x + dx * 0.133, y - 0.291, z), V(x + dx * 0.157, y - 0.291, z), 0.035)
        for (const dz of [-1, 1]) ball(V(x, y + 0.075, z + dz * 0.088), 0.012)
      }
  }
  // Aft skylight. Panel the coaming and bed the opening lights in metal hinges.
  const H = deckY(-24.5, 9.45)
  for (const s of [-1, 1]) {
    const x = -24.5 + 1.504 * s
    for (const z of [-0.498, 0.498]) {
      box(x, H + 0.302, z, 0.035, 0.393, 0.885, dark)
      box(x + 0.021 * s, H + 0.302, z, 0.018, 0.332, 0.812, oak)
      for (const d of [-1, 1])
        box(x + 0.028 * s, H + 0.302 + d * 0.167, z, 0.019, 0.022, 0.833, brass, 'metal')
    }
    for (const z of [-0.95, 0, 0.95]) box(x, H + 0.311, z, 0.065, 0.565, 0.082, dark)
    for (const y of [0.037, 0.563]) box(x, H + y, 0, 0.089, 0.071, 2.058, dark)
    // Gable follows the real pitch of the two glazed planes.
    const tri = new T.Shape()
    tri.moveTo(-0.991, 0)
    tri.lineTo(0, 0.53)
    tri.lineTo(0.991, 0)
    tri.closePath()
    add(
      new T.ExtrudeGeometry(tri, { depth: 0.043, bevelEnabled: false })
        .rotateY(pi / 2)
        .translate(x - 0.033, H + 0.56, 0),
      dark,
      'wood'
    )
    for (let j = -4; j <= 4; j++) box(x + s * 0.026, H + 0.68, j * 0.134, 0.023, 0.134, 0.032, brass, 'metal')
    for (const dx of [-1.19, -0.47, 0.47, 1.19]) {
      rod(
        V(-24.5 + dx - 0.103, H + 1.146, s * 0.072),
        V(-24.5 + dx + 0.103, H + 1.146, s * 0.072),
        0.019,
        brass
      )
      rod(V(-24.5 + dx, H + 1.146, s * 0.072), V(-24.5 + dx, H + 1.035, s * 0.244), 0.018, brass)
    }
  }
  // Poop breast rail and net. Leave both stair mouths unobstructed.
  const front = (z, h) => V(-16.6, 10.29 + h, z)
  for (let k = -3; k <= 3; k++) {
    const z = k * 1.079
    rod(front(z, 0.855), front(z, 1.303), 0.022, black)
    ball(front(z, 1.311), 0.031, iron)
    for (let i = 0; i < 4; i++) ring(front(z, 0.967 + i * 0.019), Y, 0.026, 0.01, pale, 'cloth', 14)
  }
  for (let k = -3; k < 3; k++) {
    const p = (u, v) => front((k + u) * 1.079, 0.966 + v * (0.327 - 0.056 * Math.sin(pi * u)))
    line(
      path(12, (t) => p(t, 1)),
      0.021,
      pale
    )
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 3; j++) {
        const q = (i + j) % 2
        rod(p(i / 8, (j + q) / 3), p((i + 1) / 8, (j + 1 - q) / 3), 0.007, hemp, 'cloth', 6)
        if (j === 0 && q === 0) ring(front((k + i / 8) * 1.079, 0.902), Z, 0.083, 0.008, hemp, 'cloth', 18)
      }
  }
  for (const s of [-1, 1]) {
    const lo = -14.99,
      hi = -16.51,
      z = 3.9 * s,
      a = deckY(lo, 7.25, z) + 0.81,
      b = deckY(hi, 9.45, z) + 0.81
    for (const d of [-1, 1]) {
      const rail = (t, u) => V(lo + (hi - lo) * t, a + (b - a) * t - u, z + d * 0.412)
      for (let j = 0; j <= 10; j++) {
        const t = j / 10
        if (j % 2 === 0) ring(rail(t, 0), rail(1, 0).sub(rail(0, 0)), 0.047, 0.01, pale, 'cloth', 18)
        if (j === 10) continue
        for (let k = 0; k < 5; k++) {
          const q = (j + k) % 2
          rod(rail(t, (k + q) * 0.132), rail(t + 0.1, (k + 1 - q) * 0.132), 0.008, pale, 'cloth', 6)
        }
      }
      rod(rail(0, 0.66), rail(1, 0.66), 0.016, hemp, 'cloth')
    }
  }
  // The export placed the traverse board and sandglasses inside the cabinet.
  // Re-seat complete assemblies together, leaving room for the two compass bowls.
  for (const g of [wood, paint, metal]) {
    const p = g.attributes.position,
      seen = new Set()
    for (const b of components(g)) {
      const [x, y, z] = b.mid
      if (Math.abs(x + 13.1) > 0.307 || Math.abs(z) > 0.51 || y < 9.109 || y > 9.32 || b.size[2] > 0.5)
        continue
      const scope = g === metal || (x > -12.94 && Math.abs(y - 9.15) < 0.014 && b.size[2] > 0.2)
      const big = x < -13.24
      const dx = scope ? (big ? -0.023 : 0.091) : 0
      const dz = scope ? (big ? 0.045 : -0.142) : 0
      const dy = scope ? (big ? 0.157 : 0.113) : 0.1107
      for (const j of b.faces)
        for (let k = 0; k < 3; k++) {
          const i = g.index.getX(j + k)
          if (!seen.has(i)) {
            p.setXYZ(
              i,
              p.getX(i) + dx + binnacleX + 13.1,
              p.getY(i) + dy + binnacleBase - 7.9554 - (big ? (p.getZ(i) + 0.232) * 0.146 : 0),
              p.getZ(i) + dz
            )
            seen.add(i)
          }
        }
    }
    p.needsUpdate = true
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
  // Lid frame, strap hinges, velvet divisions, corner shoes and drop handles.
  const bx = -11.6
  for (const side of [-1, 1]) {
    const x = bx + side * 0.54
    for (const z of [2.844, 3.347]) {
      box(x, 7.751, z, 0.088, 0.078, 0.06, brass, 'metal')
      ball(V(x, 7.756, z + (z < 3 ? -0.03 : 0.03)), 0.01)
    }
    for (const y of [7.765, 8.086]) box(bx + side * 0.574, y, 3.1, 0.023, 0.042, 0.548, iron, 'metal')
    const end = bx + side * 0.592
    for (const k of [-1, 1]) {
      rod(V(end - 0.037 * side, 7.952, 3.1 + k * 0.091), V(end, 7.952, 3.1 + k * 0.091), 0.017, brass)
    }
    line(
      [
        V(end, 7.952, 3.009),
        V(end + 0.021 * side, 7.86, 3.025),
        V(end + 0.021 * side, 7.857, 3.175),
        V(end, 7.952, 3.191),
      ],
      0.012,
      iron,
      'metal'
    )
    rod(V(x, 8.101, 3.078), V(x, 8.475, 3.344), 0.013, brass)
    box(x, 8.406, 3.362, 0.042, 0.514, 0.051, dark)
    for (const h of [8.21, 8.57]) ball(V(x, h, 3.322), 0.012, brass)
    const pivot = bx + 0.42 * side
    rod(V(pivot - 0.074, 8.145, 3.348), V(pivot + 0.074, 8.145, 3.348), 0.019, brass)
    box(pivot, 8.233, 3.34, 0.051, 0.175, 0.031, brass, 'metal')
  }
  for (const y of [8.18, 8.634]) box(bx, y, 3.344, 1.07, 0.043, 0.036, dark)
  box(bx, 7.994, 2.818, 0.114, 0.126, 0.022, brass, 'metal')
  rod(V(bx, 8.008, 2.792), V(bx, 8.008, 2.811), 0.017, black)
  box(bx, 7.986, 2.804, 0.016, 0.044, 0.013, black)
  for (const x of [-12.072, -11.966, -11.86, -11.755]) {
    ball(V(x, 8.163, 3.003), 0.018, brass)
    ring(V(x + 0.039, 8.162, 3.084), Y, 0.024, 0.004, brass)
  }
  for (let i = 0; i < 4; i++) {
    const x = -11.5906 + i * 0.1298
    rod(V(x, 8.172, 2.89), V(x, 8.172, 3.012), 0.022, dark, 'wood', 20)
    for (let k = 0; k < 6; k++) ring(V(x, 8.172, 2.898 + 0.019 * k), Z, 0.022, 0.003, brass, 'metal', 14)
    line(
      [
        V(x + 0.025, 8.173, 3.015),
        V(x + 0.044, 8.173, 2.981),
        V(x + 0.043, 8.173, 2.913),
        V(x, 8.173, 2.885),
      ],
      0.007,
      brass,
      'metal'
    )
    box(x, 8.176, 3.016, 0.082, 0.017, 0.018, brass, 'metal')
    box(x + 0.064, 8.152, 3.104, 0.011, 0.017, 0.417, dark)
  }
  // Compass hoods with the open side towards the helmsman, lubber line and gimbal pivots.
  replaceParts(
    metal,
    components(metal),
    (b) => Math.abs(b.mid[0] + 13.1) < 0.01 && Math.abs(b.mid[1] - 9.345) < 0.01 && b.faces.length === 156
  )
  for (const s of [-1, 1]) {
    const x = binnacleX,
      z = s * 0.55,
      y = bowlY
    turn(
      x,
      y,
      z,
      [
        [0, 0],
        [0.192, 0],
        [0.192, 0.021],
        [0.165, 0.032],
        [0.154, 0.105],
        [0.159, 0.119],
        [0.154, 0.129],
        [0.138, 0.129],
        [0.134, 0.112],
        [0, 0.109],
      ],
      brass
    )
    for (const [r, h] of [
      [0.182, 0.022],
      [0.162, 0.064],
      [0.157, 0.122],
    ])
      ring(V(x, y + h, z), Y, r, 0.006, gold)
    const hood = [
      [0.162, 0.111],
      [0.16, 0.157],
      [0.149, 0.198],
      [0.117, 0.232],
      [0.074, 0.254],
      [0, 0.266],
    ]
    add(
      new T.LatheGeometry(
        hood.map(([r, h]) => new T.Vector2(r, h)),
        42,
        0,
        pi
      ).translate(x, y, z),
      gold,
      'metal'
    )
    for (const d of [-1, 1]) {
      line(
        hood.map(([r, h]) => V(x, y + h, z + d * r)),
        0.006,
        brass,
        'metal'
      )
      rod(V(x, y + 0.073, z + d * 0.144), V(x, y + 0.073, z + d * 0.183), 0.018, gold)
    }
    cards.push(dial(body, cutMask, x, y + 0.114, z, 0.138, paintings, U))
    box(x + 0.126, y + 0.119, z, 0.023, 0.006, 0.004, [0.58, 0.022, 0.009], 'paint', 0.001)
    ball(V(x, y + 0.119, z), 0.007)
  }
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) ball(V(binnacleX + s * 0.302, bowlY + 0.005, q * 0.86), 0.013)
    for (const h of [binnacleBase + 0.265, binnacleBase + 1.102]) {
      const x = binnacleX + s * 0.32
      rod(V(x, h, -0.843), V(x, h, 0.843), 0.014, brass)
      for (const q of [-1, 1]) {
        const z = q * 0.831
        rod(V(x - s * 0.028, h, z), V(x, h, z), 0.021, brass)
        ball(V(x, h, z), 0.022, brass)
      }
    }
  }
  // Tiller rope leads to paired deck fairleads from the rotating drum.
  const tiller = new T.Mesh(tillerLine(J.wheel, deckY), M.cloth)
  tiller.name = 'Tiller rope'
  tiller.castShadow = tiller.receiveShadow = true
  body.add(tiller)
  for (const s of [-1, 1]) {
    const [x, z] = leadSeat(J.wheel, s)
    const y = deckY(x, 7.25, z)
    turn(
      x,
      y,
      z,
      [
        [0.091, -0.025],
        [0.096, 0.021],
        [0.086, 0.034],
        [0.06, 0.051],
        [0.055, 0.071],
        [0.03, 0.069],
        [0.026, 0.063],
        [0.026, 0],
      ],
      brass
    )
    ring(V(x, y + 0.032, z), Y, 0.084, 0.005, iron)
  }
  // Lamp hooks under the poop overhang. The lanterns use the ship's existing flame shader.
  for (const side of [-1, 1]) {
    const z = side * 1.952
    box(-16.818, 9.842, z, 0.063, 0.251, 0.11, black, 'metal')
    rod(V(-16.8, 9.845, z), V(-16.38, 9.845, z), 0.019, black)
    rod(V(-16.8, 9.69, z), V(-16.51, 9.845, z), 0.014, black)
    rod(V(-16.39, 9.85, z), V(-16.39, 9.797, z), 0.011, iron)
    ring(V(-16.39, 9.775, z), X, 0.041, 0.009, brass)
  }
  // Recessed deck rings. Reproduce the paired rows at the quarterdeck stations.
  for (const x of [-12.02, -10.31, -8.61, -6.93, -5.22, 14.96, 17.86, 20.2])
    for (const s of [-1, 1]) {
      const z = s * (x > 0 ? 2.74 : 2.27),
        y = deckY(x, 7.25, z)
      const dy = deckY(x + 0.5, 7.25, z) - deckY(x - 0.5, 7.25, z)
      const up = V(-dy, 1, (0.32 * z) / 56.25).normalize()
      ring(V(x, y + 0.013, z), up, 0.066, 0.011, iron)
      rod(V(x - 0.065, y - 0.013, z), V(x - 0.065, y + 0.022, z), 0.016, black)
      ring(V(x - 0.065, y + 0.021, z), Z, 0.018, 0.006, iron)
      stats.eyes++
    }
  // Bronze bell with a turned sound bow, clapper, harness and knotted sally.
  node.Bell.visible = false
  bench = bell
  turn(
    0,
    0,
    0,
    [
      [0.032, 0],
      [0.044, -0.051],
      [0.142, -0.091],
      [0.178, -0.13],
      [0.184, -0.18],
      [0.204, -0.304],
      [0.242, -0.421],
      [0.282, -0.49],
      [0.304, -0.511],
      [0.303, -0.533],
      [0.266, -0.539],
      [0.222, -0.468],
      [0.178, -0.357],
      [0.149, -0.215],
      [0.133, -0.156],
      [0.028, -0.128],
    ],
    gold,
    'metal',
    84
  )
  for (const [h, r] of [
    [-0.142, 0.18],
    [-0.162, 0.182],
    [-0.193, 0.187],
    [-0.417, 0.241],
    [-0.434, 0.25],
    [-0.51, 0.298],
  ])
    ring(V(0, h, 0), Y, r, 0.006, brass, 'metal', 64)
  rod(V(0, -0.092, 0), V(0, -0.593, 0), 0.019)
  ball(V(0, -0.467, 0), 0.059, iron)
  ring(V(0, -0.607, 0), Z, 0.035, 0.009, iron)
  rod(V(0, -0.635, 0), V(0, -1.159, 0), 0.019, pale, 'cloth')
  for (let i = 0; i < 4; i++) {
    const h = -0.678 - 0.143 * i
    for (let j = -2; j <= 2; j++)
      ring(
        V(0, h + j * 0.011, 0),
        Y,
        0.024 + 0.009 * Math.cos(j * 0.82),
        0.008,
        j === 0 ? red : pale,
        'cloth',
        18
      )
  }
  for (let k = 0; k < 17; k++) {
    const a = (k * tau) / 17
    rod(
      V(0, -1.142, 0),
      V(0.047 * Math.cos(a), -1.244 - 0.014 * Math.cos(3 * a), 0.047 * Math.sin(a)),
      0.007,
      hemp,
      'cloth',
      6
    )
  }
  bench = shop
  // Forecastle belfry knees and moulded roof. The hood is fixed while the bell swings.
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const x = 12.75 + d * 0.45,
        z = 0.7 * s
      for (const h of [7.768, 9.624, 9.942, 10.014]) box(x, h, z, 0.159, 0.04, 0.159, black, 'metal')
      rod(V(x, 9.63, z), V(x - d * 0.325, 10.033, z), 0.046, oak, 'wood')
      for (const h of [9.622, 9.944]) ball(V(x + d * 0.08, h, z), 0.013, brass)
    }
    box(12.75, 10.052, s * 0.916, 1.432, 0.108, 0.094, black)
    rod(V(12.04, 10.022, s * 0.96), V(13.46, 10.022, s * 0.96), 0.015, gold)
    const x = 12.75 + s * 0.702
    const roof = (t) => V(x, 10.63 - 0.509 * Math.pow(Math.abs(t), 1.79), t * 0.95)
    line(
      path(30, (t) => roof(2 * t - 1)),
      0.032,
      black,
      'wood',
      40
    )
    line(
      path(30, (t) => roof(2 * t - 1).add(V(0.016 * s, -0.013, 0))),
      0.009,
      gold,
      'metal',
      40
    )
  }
  // Fit hoops and a riveted lip to the galley flue.
  for (const [h, r] of [
    [7.834, 0.321],
    [8.112, 0.321],
    [9.241, 0.36],
  ])
    ring(V(16.9, h, 0), Y, r, 0.019, black)
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16
    ball(V(16.9 + 0.364 * Math.cos(a), 9.241, 0.364 * Math.sin(a)), 0.014, iron)
  }
  // Station 06 and National Historic Ships 499/6. A removable canvas
  // companion hood. The full centre of the ladder remains open at both ends.
  const sail = [0.695, 0.625, 0.489],
    binding = [0.472, 0.365, 0.218]
  const canopy = (u, v, side) => {
    const x = -9.411 + 2.327 * u,
      y = deckY(x, 7.25, 0)
    const ripple = Math.sin(u * 27 + 0.6 * Math.sin(v * 5)) * 0.009 + Math.sin(u * 53 + v * 3) * 0.005
    const drape = 0.052 * Math.sin(pi * u) ** 2
    if (!side) {
      const f = v * 2 - 1
      return V(x, y + 2.015 - 0.163 * Math.abs(f) - drape + ripple * (1 - f * f), f * 1.072)
    }
    return V(
      x,
      y + 1.852 - v * 1.702 - drape * (1 - v) + ripple * v,
      side * (1.072 + 0.027 * Math.sin(v * pi) + ripple * 2.9 * v - 0.035 * v)
    )
  }
  for (const side of [0, -1, 1]) {
    const g = new T.PlaneGeometry(1, 1, 64, 24),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = canopy(p.getX(i) + 0.5, 0.5 - p.getY(i), side)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    add(g, sail, 'cloth')
    for (const u of [0, 0.333, 0.667, 1])
      line(
        path(32, (v) => canopy(u, v, side)),
        0.006,
        binding,
        'cloth',
        36
      )
    for (const h of [0, 1])
      line(
        path(50, (u) => canopy(u, h, side)),
        0.009,
        binding,
        'cloth',
        58
      )
  }
  for (const u of [0, 1]) {
    const top = canopy(u, 0.5, 0)
    for (const side of [-1, 1]) {
      const corner = canopy(u, 0, side)
      const foot = V(corner.x, deckY(corner.x, 7.25, side * 0.993), side * 0.993)
      rod(foot, corner, 0.023, dark, 'wood')
      rod(corner, top, 0.024, oak, 'wood')
      for (let i = 0; i < 4; i++)
        ring(foot.clone().lerp(corner, 0.952 + i * 0.01), Y, 0.026, 0.01, hemp, 'cloth', 16)
    }
  }
  for (const side of [-1, 1])
    for (let j = 0; j <= 8; j++) {
      const v = canopy(j / 8, 0.978, side)
      ring(v, X.clone().cross(Y), 0.018, 0.005, brass)
      line([v, V(v.x, v.y - 0.086, side * 1.005), V(v.x, v.y - 0.087, side * 0.968)], 0.005, hemp, 'cloth', 8)
    }
  // Iron hammock cranes with lashings at the top and through bolts at the foot.
  stats.rolls = bindRolls(get(M.cloth), add)
  stats.poop = poopFalls(F, woods, deckY, { rod, line, ring })
  const cranes = components(metal).filter(
    (b) => b.faces.length === 56 && Math.abs(b.size[1] - 0.773) < 0.005 && Math.abs(b.mid[2]) > 4
  )
  for (const b of cranes) {
    const [x, y, z] = b.mid,
      s = Math.sign(z)
    for (const d of [-1, 1]) {
      const p = V(x, y + 0.377, z + d * 0.305)
      if (x < -16.7) {
        // A black eye carries the headrope between paired seizings (07-03).
        p.y -= 0.01
        ring(p, X, 0.043, 0.013, black, 'metal', 18)
        for (const dx of [-0.053, -0.036, 0.036, 0.053])
          ring(p.clone().add(V(dx, 0, 0)), X, 0.029, 0.009, pale, 'cloth', 14)
      } else {
        for (let i = -2; i <= 2; i++)
          ring(p.clone().add(V(0.017 * i, 0, 0)), X, 0.031, 0.009, pale, 'cloth', 14)
      }
      stats.lashings++
    }
    // Inboard plate and strengthening strap down the face of the bulwark.
    const foot = V(x, y - 0.259, z - s * 0.278)
    const end = foot.clone().add(V(0, -0.456, s * 0.034))
    rod(foot, end, 0.023, black)
    for (const h of [0.16, 0.8])
      ball(
        foot
          .clone()
          .lerp(end, h)
          .add(V(0, 0, -s * 0.021)),
        0.014,
        iron
      )
  }
  // Raised black work on the sides between the light guns. Sample the inside skin.
  for (const s of [-1, 1])
    for (const [a, b] of [
      [-14.52, -9.83],
      [-7.89, -6.48],
      [15.9, 17.03],
      [19.44, 22.33],
    ]) {
      const at = (x, h, d) => {
        const y = deckY(x, 7.25, 5.8) + h
        return V(x, y, s * (liningAt(x, y, s) - d))
      }
      const pts = path(20, (t) => at(a + (b - a) * t, 1.116, 0.021))
      if (pts.some((v) => Math.abs(v.z) < 4.1)) continue
      line(pts, 0.045, black, 'paint')
      line(
        pts.map((p) => p.clone().add(V(0, 0.062, 0))),
        0.026,
        black,
        'paint'
      )
      for (const x of [a + 0.087, b - 0.087]) {
        const u = at(x, 1.149, 0.027),
          v = at(x, 1.407, 0.043)
        if (Math.abs(v.z) < 4.1) continue
        rod(u, v, 0.045, black, 'paint')
        for (const t of [0.12, 0.84])
          ball(
            u
              .clone()
              .lerp(v, t)
              .add(V(0, 0, -s * 0.041)),
            0.018,
            iron
          )
      }
    }
  // Both stair nets have a doubled boltrope and a wrapping at each end.
  for (const s of [-1, 1]) {
    const a = deckY(-14.99, 7.25, s * 3.9) + 0.81,
      b = deckY(-16.51, 9.45, s * 3.9) + 0.81
    for (const d of [-1, 1]) {
      const z = s * 3.9 + d * 0.412
      const start = V(-14.99, a, z),
        end = V(-16.51, b, z)
      const axis = end.clone().sub(start).normalize(),
        n = axis.clone().cross(Z)
      for (let i = 0; i < 3; i++)
        line(
          path(150, (t) => {
            const ang = t * tau * 23 + (i * tau) / 3
            return start
              .clone()
              .lerp(end, t)
              .addScaledVector(n, 0.019 * Math.sin(ang))
              .addScaledVector(Z, 0.019 * Math.cos(ang))
              .add(V(0, 0.054, 0))
          }),
          0.018,
          pale,
          'cloth',
          152
        )
    }
  }
  // Forecastle roundhouses and head of the beakhead bulkhead.
  for (const s of [-1, 1]) {
    for (const h of [8.204, 8.69, 9.026]) ring(V(25.75, h, s * 3.15), Y, 0.622, 0.023, iron)
    for (let j = 0; j < 9; j++) {
      const a = pi * (0.65 + j * 0.088)
      const p = V(25.75 + 0.622 * Math.cos(a), 8.69, s * (3.15 + 0.622 * Math.sin(a)))
      ball(p, 0.019, brass)
    }
    for (let j = 1; j <= 4; j++) {
      const z = 0.74 * j * s
      box(25.593, 9.758, z, 0.078, 0.173, 0.18, black, 'metal')
      for (const y of [8.878, 9.756]) rod(V(25.579, y, z), V(25.531, y, z), 0.027, brass)
    }
    box(25.57, 9.785, 1.56 * s, 0.09, 0.074, 2.982, oak)
    box(25.561, 8.877, 1.56 * s, 0.067, 0.041, 2.988, brass, 'metal')
  }
  // Copper cowl, rolled lip, securing dogs and lap seams.
  for (const h of [9.35, 9.397, 9.787])
    ring(V(16.9, h, 0), Y, 0.459, 0.014, h === 9.397 ? brass : iron, 'metal', 64)
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24,
      x = 16.9 + 0.46 * Math.cos(a),
      z = 0.46 * Math.sin(a)
    for (const h of [9.378, 9.758]) ball(V(x, h, z), 0.011, iron)
    if (j % 6 === 0) rod(V(x, 9.367, z), V(x, 9.79, z), 0.011, brass)
  }
  // Lash the net edge to the guard rope at each diamond.
  for (let k = -3; k < 3; k++)
    for (let j = 1; j < 8; j += 2) {
      const u = j / 8,
        z = (k + u) * 1.079
      const p = front(z, 1.293 - 0.056 * Math.sin(pi * u))
      for (let i = -1; i <= 1; i++)
        ring(p.clone().add(V(0.014 * i, 0, 0)), Z, 0.028, 0.008, hemp, 'cloth', 14)
    }
  // Seal the coaming against the sloped poop deck with a scribed skirt.
  for (const s of [-1, 1])
    for (let i = 0; i < 30; i++) {
      const x = -25.95 + i * 0.1,
        y = deckY(x, 9.45, s * 0.995),
        h = H + 0.065 - y
      if (h > 0) box(x, y + h / 2 - 0.007, s * 0.993, 0.102, h + 0.017, 0.058, dark, 'wood', 0.001)
    }
  // Scribed waterway at the aft edge of the poop. Lower edge of the
  // transom is raked and sweeps forward on both quarters.
  const aft = (z, y) =>
    -32.554 + 0.0046 * z * z + 0.026 * Math.max(0, Math.abs(z) - 2) ** 2 - 0.205 * (y - 11.76)
  const rim = (z) => deckY(-31.6, 9.45, z)
  for (let i = 0; i < 42; i++) {
    const z = (i - 20.5) * 0.216,
      y = rim(z),
      end = aft(z, y)
    const g = new T.BoxGeometry(1, 1, 1),
      p = g.attributes.position
    for (let k = 0; k < p.count; k++) {
      const Z = z + p.getZ(k) * 0.2164,
        front = p.getX(k) > 0
      const Y = rim(Z) + (p.getY(k) > 0 ? 0.016 : -0.071)
      p.setXYZ(k, front ? -31.575 : aft(Z, Y) - 0.012, Y, Z)
    }
    g.computeVertexNormals()
    add(g, oak, 'deck')
  }
  for (const h of [0.098, 0.162, 0.535, 0.905]) {
    const points = path(54, (t) => {
      const z = (t - 0.5) * 8.85,
        y = rim(z) + h
      return V(aft(z, y) + 0.014, y, z)
    })
    line(points, h < 0.16 ? 0.083 : 0.038, h < 0.16 ? dark : oak, 'wood', 66)
  }
  for (let k = -6; k <= 6; k++) {
    const z = k * 0.71,
      y = rim(z)
    const start = V(aft(z, y + 0.106) + 0.056, y + 0.106, z)
    const end = V(aft(z, y + 0.931) + 0.056, y + 0.931, z)
    rod(start, end, 0.064, dark, 'wood')
    for (const h of [0.09, 0.5, 0.929])
      ball(
        start
          .clone()
          .lerp(end, h)
          .add(V(0.064, 0, 0)),
        0.017,
        brass
      )
  }
  // Stretched flags in the divisions are held behind retaining lips.
  for (let j = 0; j < 3; j++) {
    const y = 11.484 + j * 0.3167
    box(-29.992, y, 0, 0.036, 0.055, 2.43, dark)
    for (let k = -4; k <= 4; k++) ball(V(-29.973, y, k * 0.3), 0.008, brass)
  }
  for (const s of [-1, 1]) {
    const z = s * 1.201
    for (const x of [-30.367, -30.028]) box(x, 11.92, z, 0.077, 0.96, 0.049, dark)
    for (const h of [11.541, 12.315]) {
      box(-30.203, h, z, 0.394, 0.049, 0.057, brass, 'metal')
      for (const x of [-30.33, -30.08]) ball(V(x, h, z + s * 0.03), 0.012)
    }
  }
  // Reefing points and sewn hem on each side of the canvas hood.
  for (const side of [-1, 1]) {
    for (const v of [0.045, 0.961])
      line(
        path(54, (t) => canopy(t, v, side)),
        0.004,
        pale,
        'cloth',
        56
      )
    for (const u of [0.002, 0.998]) {
      const corner = canopy(u, 0.002, side)
      for (let j = 0; j < 4; j++)
        ring(corner.clone().add(V(0, -0.023 * j, -side * 0.007)), Y, 0.035, 0.009, hemp, 'cloth', 16)
    }
  }
  for (const [set, parent] of [
    [shop, body],
    [bell, parts.bell],
  ])
    for (const [t, g] of set.finish()) {
      const obj = new T.Mesh(g, M[t])
      obj.castShadow = obj.receiveShadow = true
      obj.userData.decorative = true
      parent.add(obj)
    }
  return { cards, stats }
}
