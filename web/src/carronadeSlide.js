import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { tackleBlock } from './tackle.js'

// Forecastle study 2019 023906, 025068 and 2022 008871, 009270. The screw,
// gudgeon, fighting bolt and traversing wheels follow Falkirk Local History
// Society, A History of Falkirk in 10½ Objects, no. 9, pp. 28–31.
// Gun frame in metres, X toward the muzzle, Y up, deck at Y = -0.99.
const V = (...values) => new T.Vector3(...values)
const iron = [0.019, 0.019, 0.02],
  rim = [0.049, 0.045, 0.041],
  strap = [0.073, 0.065, 0.056],
  oak = [0.492, 0.232, 0.052],
  // The desktop carriage shader identifies this ochre by its R:G ratio.
  pale = oak.map((c) => c * 1.04),
  black = [0.032, 0.025, 0.018],
  brass = [0.291, 0.176, 0.063]
const rail = -0.608,
  sole = -0.606,
  table = -0.442,
  rear = -1.79,
  nose = 0.924

// The original tube origins leave only 0.77 / 0.58 m to the lining at
// the height of the slide. Set the fighting bolts just abaft both sills.
export function seatCarronade(base, name) {
  const set = name === 'CAR_P01' ? 0.21 : 0.4
  base.x -= set * base.scale * base.dx
  base.z -= set * base.scale * base.dz
}

// A loose coil and its lead were laid across the port traversing truck.
// Match the entire independent run before moving either end of any segment.
// Keep the rope, colour, thickness, spar IDs and ordering in both streams.
export function clearCarronadeCoil(F, deckY) {
  const count = 123
  for (let start = 0; start + count * 12 <= F.length; start += 12) {
    if (Math.abs(F[start] - 17.1651) > 0.001 || Math.abs(F[start + 2] + 2.8276) > 0.001) continue
    for (let j = 0; j < count; j++) {
      const i = start + 12 * j
      if (
        Math.abs(F[i + 3] - 0.016) > 0.0001 ||
        F[i + 7] !== 0 ||
        F[i + 1] < 7.69 ||
        F[i + 1] > 7.87 ||
        (j > 0 && [0, 1, 2].some((k) => F[i + k] !== F[i - 8 + k]))
      )
        return 0
    }
    const last = start + 12 * (count - 1)
    if (Math.abs(F[last + 4] - 18.3798) > 0.001 || Math.abs(F[last + 6] + 3.3702) > 0.001) return 0
    // Lay three loose turns flat. The tail crosses the earlier turns and
    // comes down on deck again toward the port side.
    const bights = [
      [0.104, 0.687],
      [0.042, 0.581],
      [-0.13, 0.476],
      [-0.224, 0.35],
      [-0.231, 0.13],
      [-0.22, -0.12],
      [-0.126, -0.304],
      [0.01, -0.35],
      [0.165, -0.26],
      [0.232, -0.054],
      [0.186, 0.177],
      [0.076, 0.29],
      [-0.057, 0.282],
      [-0.158, 0.147],
      [-0.17, -0.06],
      [-0.095, -0.244],
      [0.021, -0.27],
      [0.136, -0.166],
      [0.171, 0.02],
      [0.119, 0.168],
      [0.028, 0.231],
      [-0.081, 0.169],
      [-0.116, 0.008],
      [-0.064, -0.171],
      [0.018, -0.191],
      [0.098, -0.074],
      [0.105, 0.079],
      [0.039, 0.149],
      [-0.037, 0.093],
      [-0.044, -0.03],
      [0.051, -0.201],
      [0.138, -0.334],
      [0.142, -0.42],
      [0.068, -0.518],
    ]
    const path = new T.CatmullRomCurve3(bights.map(([x, z]) => V(16.97 + x, 0, -3.675 + z)))
    const points = path.getSpacedPoints(count)
    // Work back from the end until it reaches the centre of the coil.
    // Bridge the three turns by one rope diameter, allowing 2 mm extra
    // for the straight chords between samples on either shoulder.
    let tail = true
    for (let j = count; j >= 0; j--) {
      const p = points[j]
      const d = -p.z - 3.675
      if (d < 0) tail = false
      const rise = tail
        ? T.MathUtils.smoothstep(d, 0.082, 0.17) * T.MathUtils.smoothstep(0.405 - d, 0, 0.093)
        : 0
      p.y = deckY(p.x, 7.25, p.z) + 0.015 + 0.034 * rise
    }
    for (let j = 0; j < count; j++) {
      points[j].toArray(F, start + j * 12)
      points[j + 1].toArray(F, start + j * 12 + 4)
    }
    return count
  }
  return 0
}

// Outline in plan. The eased corners are part of the silhouette at both
// levels of detail. A slot in the lower bed stays open beneath the rider.
function slab(lo, hi, top, bottom, half, r, slot = false, far = false) {
  const s = new T.Shape()
  s.moveTo(lo + 0.045, -half)
  s.lineTo(hi - r, -half)
  s.quadraticCurveTo(hi, -half, hi, -half + r)
  s.lineTo(hi, half - r)
  s.quadraticCurveTo(hi, half, hi - r, half)
  s.lineTo(lo + 0.045, half)
  s.quadraticCurveTo(lo, half, lo, half - 0.045)
  s.lineTo(lo, -half + 0.045)
  s.quadraticCurveTo(lo, -half, lo + 0.045, -half)
  if (slot) {
    const cut = new T.Path()
    cut.moveTo(-1.274, -0.059)
    cut.lineTo(-1.274, 0.059)
    cut.lineTo(0.546, 0.059)
    cut.lineTo(0.546, -0.059)
    cut.closePath()
    s.holes.push(cut)
  }
  const b = far ? 0 : 0.005
  return new T.ExtrudeGeometry(s, {
    depth: top - bottom - 2 * b,
    bevelEnabled: !far,
    bevelSize: b,
    bevelThickness: b,
    bevelOffset: -b,
    bevelSegments: 1,
    curveSegments: far ? 2 : 5,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, bottom + b, 0)
}

function casting(part, far) {
  const metal = (g, c = iron) => part('metal', g, c, 0.331, 0.64)
  // 8.05 in bore, recessed chamber, muzzle cup and two prominent breech
  // mouldings. The button is bored vertically to receive the screw.
  const lathe = (profile, c) =>
    metal(
      new T.LatheGeometry(
        profile.map(([x, r]) => new T.Vector2(r, x)),
        far ? 24 : 64
      ).rotateZ(-Math.PI / 2),
      c
    )
  const bore = 0.10224
  const tube = lathe([
    [-0.141, 0],
    [-0.136, 0.09],
    [-0.116, 0.151],
    [-0.085, 0.201],
    [-0.044, 0.241],
    [-0.015, 0.259],
    [0.02, 0.266],
    [0.323, 0.269],
    [0.367, 0.253],
    [0.405, 0.245],
    [1.265, 0.201],
    [1.327, 0.194],
    [1.529, 0.19],
    [1.555, 0.185],
    [1.56, 0.168],
    [1.56, 0.132],
    [1.545, 0.126],
    [1.441, 0.124],
    [1.408, bore],
    [1.34, bore],
    [0.55, bore],
    [0.361, bore],
    [0.313, 0.071],
    [0.146, 0.071],
    [0.126, 0],
  ])
  const { position: p, uv } = tube.attributes
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < 0.12 || Math.hypot(p.getY(i), p.getZ(i)) > 0.133) continue
    const depth = 1.56 - p.getX(i)
    uv.setX(i, bore ** 2 / (bore ** 2 + depth ** 2))
  }
  for (const [x, r, w] of [
    [0, 0.266, 0.037],
    [0.308, 0.268, 0.036],
    [0.387, 0.25, 0.018],
    [1.288, 0.202, 0.034],
  ]) {
    lathe(
      [
        [x - w, r - 0.012],
        [x - w * 0.83, r + 0.008],
        [x - w * 0.57, r + 0.016],
        [x + w * 0.53, r + 0.016],
        [x + w * 0.86, r + 0.01],
        [x + w, r - 0.015],
      ],
      rim
    )
  }
  // Leave an open path across the breech for the live gunLines bight.
  metal(new RoundedBoxGeometry(0.302, 0.121, 0.141, far ? 1 : 3, 0.031).translate(-0.251, -0.04, 0))
  metal(new T.TorusGeometry(0.064, 0.021, far ? 6 : 12, far ? 16 : 40).translate(-0.192, 0.078, 0))
  metal(new T.CylinderGeometry(0.066, 0.068, 0.133, far ? 12 : 32).translate(-0.327, -0.039, 0), rim)
  if (far) return
  metal(new RoundedBoxGeometry(0.103, 0.031, 0.078, 1, 0.008).translate(0.101, 0.268, 0), rim)
  metal(new T.CylinderGeometry(0.012, 0.013, 0.008, 14).translate(0.098, 0.284, 0), brass)
  metal(new T.CylinderGeometry(0.005, 0.005, 0.002, 10).translate(0.098, 0.288, 0), [0.002, 0.001, 0.001])
  metal(new RoundedBoxGeometry(0.044, 0.025, 0.023, 1, 0.004).translate(1.305, 0.221, 0))
}

function elevation(part, far) {
  const x = -0.327
  const collar = (r, y, h, c = strap) => {
    part('metal', new T.CylinderGeometry(r, r, h, far ? 12 : 28).translate(x, y, 0), c, 0.39, 0.58)
  }
  // The screw runs down to a dished bearing on the upper carriage.
  part('metal', new T.BoxGeometry(0.197, 0.018, 0.21).translate(x, table + 0.008, 0), strap, 0.43, 0.58)
  collar(0.067, table + 0.031, 0.028, brass)
  collar(0.046, table + 0.052, 0.021)
  collar(0.024, -0.118, 0.543, iron)
  collar(0.041, 0.033, 0.023, brass)
  collar(0.042, 0.109, 0.066, iron)
  collar(0.046, 0.145, 0.013)
  if (far) return
  const thread = []
  for (let i = 0; i <= 240; i++) {
    const angle = (i * Math.PI) / 6
    thread.push(V(x + 0.024 * Math.sin(angle), -0.368 + 0.0011 * i, 0.024 * Math.cos(angle)))
  }
  part('metal', new T.TubeGeometry(new T.CatmullRomCurve3(thread), 240, 0.0042, 5), strap, 0.33, 0.67)
  part(
    'metal',
    new T.CylinderGeometry(0.011, 0.011, 0.245, 12).rotateX(Math.PI / 2).translate(x, 0.108, 0),
    strap,
    0.36,
    0.65
  )
  for (const s of [-1, 1])
    part('metal', new T.SphereGeometry(0.016, 12, 8).translate(x, 0.108, s * 0.12), iron, 0.36, 0.65)
}

export function carronadeSlide({ part, finish, far }) {
  casting(part, far)
  const metal = (g, c = iron) => part('metal', g, c, 0.37, 0.64)
  part('wood', slab(-0.561, 0.722, table, sole, 0.366, 0.145, false, far), pale)
  // The guide bolt goes through the slot, not through the deck. Its flange
  // stays between the transverse supports throughout the 1.16 m stroke.
  metal(new T.CylinderGeometry(0.043, 0.043, 0.21, 16).translate(0.133, -0.7, 0))
  metal(new T.CylinderGeometry(0.086, 0.086, 0.019, 16).translate(0.133, -0.801, 0), strap)
  metal(new T.CylinderGeometry(0.049, 0.049, 0.022, 8).translate(0.133, table + 0.008, 0), strap)
  elevation(part, far)
  // A lug below the tube pivots between iron brackets on the bed.
  const x = 0.489
  metal(new RoundedBoxGeometry(0.177, 0.175, 0.127, 1, 0.022).translate(x, -0.27, 0))
  const pin = (r, len, z, c = iron) =>
    metal(new T.CylinderGeometry(r, r, len, far ? 12 : 28).rotateX(Math.PI / 2).translate(x, -0.34, z), c)
  pin(0.083, 0.13, 0)
  pin(0.044, 0.461, 0, strap)
  for (const s of [-1, 1]) {
    metal(new RoundedBoxGeometry(0.278, 0.042, 0.137, 1, 0.006).translate(x, table + 0.02, s * 0.134), rim)
    metal(new RoundedBoxGeometry(0.158, 0.085, 0.113, 1, 0.01).translate(x, -0.375, s * 0.134))
    pin(0.08, 0.112, s * 0.134)
    pin(0.054, 0.019, s * 0.2, rim)
    if (!far) {
      for (const dx of [-0.111, 0.111])
        metal(
          new T.CylinderGeometry(0.016, 0.016, 0.014, 6).translate(x + dx, table + 0.046, s * 0.134),
          strap
        )
      pin(0.032, 0.012, s * 0.232, strap)
    }
    // Keep eye and hauling block centres on the two live leads in gunLines.
    metal(
      new T.TorusGeometry(0.071, 0.014, far ? 5 : 9, far ? 14 : 30)
        .rotateY(Math.PI / 2 - 0.57 * s)
        .translate(0.38, -0.247, 0.412 * s),
      rim
    )
    metal(
      new RoundedBoxGeometry(0.051, 0.2, 0.028, 1, 0.006).rotateX(s * 0.26).translate(0.38, -0.41, s * 0.389),
      rim
    )
    metal(
      new T.CylinderGeometry(0.027, 0.027, 0.038, 12).rotateX(Math.PI / 2).translate(0.38, -0.481, s * 0.378),
      strap
    )
    // Project the bolt clear of the carriage edge so the crook can pass
    // behind its ring. The leads start between the cheeks of the block.
    const block = (g) => g.rotateY(-0.18 * s).translate(0.115, -0.455, 0.467 * s)
    if (far) {
      part('wood', block(new T.SphereGeometry(1, 10, 6).scale(0.102, 0.056, 0.041)), [0.221, 0.104, 0.037])
      part(
        'wood',
        block(new T.TorusGeometry(0.044, 0.009, 5, 16).scale(2.32, 1, 1).rotateX(Math.PI / 2)),
        [0.172, 0.123, 0.077]
      )
      metal(new T.TorusGeometry(0.026, 0.009, 5, 12).rotateX(Math.PI / 2).translate(0, -0.47, 0.43 * s))
    } else {
      const shift = (g) => block(g.translate(-0.315, 0.455, -0.518 * s).rotateY(0.31 * s))
      tackleBlock((type, g, ...attrs) => part(type, shift(g), ...attrs), s)
    }
    metal(
      new T.TorusGeometry(0.043, 0.011, far ? 5 : 7, far ? 12 : 22).translate(-0.038, -0.473, s * 0.419),
      strap
    )
    metal(
      new T.CylinderGeometry(0.022, 0.022, 0.078, 12)
        .rotateX(Math.PI / 2)
        .translate(-0.081, -0.474, s * 0.387)
    )
    metal(
      new T.TorusGeometry(0.055, 0.012, far ? 5 : 8, far ? 12 : 28)
        .rotateX(0.29 * s)
        .translate(-0.451, table + 0.032, 0.279 * s),
      rim
    )
    metal(new T.CylinderGeometry(0.031, 0.031, 0.018, 12).translate(-0.49, table + 0.006, 0.279 * s))
  }
  return finish()
}

// Fit the lower slide in the run-out frame once. Both the desktop mesh and
// the packed static cells retain it while only the upper carriage recoils.
export function carronadeBeds({ guns, add }) {
  let count = 0
  for (const gun of guns) {
    if (gun.k !== 'carronade') continue
    const frame = gun.m
    const put = (type, g, c, r = 0.53, m = 0) => add(type, g.applyMatrix4(frame), c, r, gun.l[0], m)
    const metal = (g, c = iron) => put('metal', g, c, 0.42, 0.54)
    const head = (x, y, z, r, c = strap) =>
      metal(new T.CylinderGeometry(r, r, 0.011, 12).translate(x, y, z), c)
    put('paint', slab(rear, nose, rail, -0.784, 0.409, 0.156, true), oak)
    // A joint separates the two halves at the inboard end. The two lands
    // under the upper carriage are scuffed, stopping short of the ironwork.
    put('paint', new T.BoxGeometry(0.508, 0.002, 0.003).translate(-1.531, rail, 0), [0.164, 0.067, 0.021])
    for (const s of [-1, 1]) {
      put(
        'paint',
        new RoundedBoxGeometry(1.998, 0.003, 0.197, 1, 0.001).translate(-0.311, rail, s * 0.211),
        [0.425, 0.192, 0.048]
      )
      for (const x of [-1.641, -1.391]) {
        metal(
          new RoundedBoxGeometry(0.081, 0.012, 0.143, 1, 0.003).translate(x, rail - 0.0045, s * 0.227),
          rim
        )
        for (const off of [-0.047, 0.047]) head(x, rail - 0.003, s * 0.227 + off, 0.01)
      }
      // Traversing wheels run across the deck on fore-and-aft axles.
      const axle = -1.572
      const z = 0.275 * s
      const hub = V(axle, -0.894, z)
      const v = hub.clone().applyMatrix4(frame)
      hub.y += (gun.base.deckY(v.x, gun.base.level, v.z) - v.y) / gun.base.scale + 0.094
      const axlePart = (r, w, dx, c) =>
        metal(new T.CylinderGeometry(r, r, w, 26).rotateZ(Math.PI / 2).translate(axle + dx, hub.y, z), c)
      axlePart(0.096, 0.076, 0, black)
      axlePart(0.064, 0.085, 0, strap)
      axlePart(0.023, 0.162, 0, iron)
      for (const end of [-1, 1]) {
        axlePart(0.031, 0.009, end * 0.076, strap)
        metal(
          new RoundedBoxGeometry(0.026, 0.131, 0.086, 1, 0.009).translate(
            axle + 0.057 * end,
            hub.y + 0.042,
            z
          ),
          rim
        )
      }
      metal(new T.BoxGeometry(0.19, 0.016, 0.132).translate(axle, -0.79, z), rim)
      // Let the training ring hang through a forged eye at the end of
      // the bolt. Its free lower arc clears both the rail and the truck.
      metal(
        new T.CylinderGeometry(0.03, 0.03, 0.013, 16)
          .rotateX(Math.PI / 2)
          .translate(-1.617, -0.689, 0.413 * s),
        strap
      )
      metal(
        new T.CylinderGeometry(0.014, 0.014, 0.034, 12)
          .rotateX(Math.PI / 2)
          .translate(-1.617, -0.689, 0.42 * s)
      )
      metal(
        new T.TorusGeometry(0.027, 0.009, 8, 24).rotateY(Math.PI / 2).translate(-1.617, -0.689, 0.457 * s)
      )
      metal(
        new T.TorusGeometry(0.064, 0.013, 9, 32).rotateX(-0.19 * s).translate(-1.617, -0.756, 0.469 * s),
        rim
      )
      for (const x of [0.664, -1.334]) {
        metal(new T.TorusGeometry(0.036, 0.01, 7, 20).translate(x, -0.704, s * 0.427), rim)
        metal(
          new T.CylinderGeometry(0.017, 0.017, 0.052, 10)
            .rotateX(Math.PI / 2)
            .translate(x + 0.034, -0.704, s * 0.409)
        )
      }
    }
    // The forward chock seats on the actual crown of the forecastle.
    const chock = new RoundedBoxGeometry(0.39, 0.224, 0.774, 1, 0.009).translate(0.722, -0.894, 0)
    const p = chock.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i)
      if (v.y > -0.97) continue
      const depth = v.y + 1.006
      v.applyMatrix4(frame)
      p.setY(i, p.getY(i) + (gun.base.deckY(v.x, gun.base.level, v.z) - v.y) / gun.base.scale + depth - 0.002)
    }
    put('wood', chock, black)
    metal(new RoundedBoxGeometry(0.145, 0.014, 0.435, 1, 0.006).translate(0.827, rail + 0.004, 0), rim)
    for (const s of [-1, 1]) head(0.824, rail + 0.013, s * 0.17, 0.016)
    head(0.831, rail + 0.014, 0, 0.058)
    metal(new T.CylinderGeometry(0.039, 0.039, 0.034, 8).translate(0.831, rail + 0.03, 0))
    count++
  }
  return count
}
