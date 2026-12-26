import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
export function workshop() {
  const bins = {}
  function part(type, geo, color, rough = 0.53, metal = 0, sky = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo
    const count = g.attributes.position.count
    const attr = (key, data) => {
      const a = new Float32Array(count * data.length)
      for (let i = 0; i < count; i++) a.set(data, i * data.length)
      g.setAttribute(key, new T.BufferAttribute(a, data.length))
    }
    attr('color', color.map(Math.sqrt))
    attr('uv', [Math.sqrt(sky), 1])
    attr('uv1', [rough, 1 - metal])
    ;(bins[type] ??= []).push(g)
  }
  function box(x, y, z, w, h, d, c, r = 0.009, type = 'wood', sky = 1) {
    part(type, new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z), c, 0.42, 0, sky)
  }
  function finish() {
    return Object.entries(bins).map(([type, p]) => [type, mergeGeometries(p)])
  }
  return { part, box, finish }
}

// x runs outboard. The origin is on the bore axis, the wheel contact plane at -height.
const height = (short) => (short ? 0.99 : 1.105)
function ordnance(short, far = false) {
  const { part, box: rounded, finish } = workshop()
  // At the far tier a 9 mm edge bevel is approximately one pixel. Keep
  // the carriage dimensions and colour but omit its hidden bevel strips.
  const box = far
    ? (x, y, z, w, h, d, c, r, type = 'wood', sky = 1) => {
        part(type, new T.BoxGeometry(w, h, d).translate(x, y, z), c, 0.42, 0, sky)
      }
    : rounded
  const iron = [0.016, 0.017, 0.018],
    strap = [0.085, 0.076, 0.064],
    oak = [0.536, 0.285, 0.087],
    end = [0.398, 0.178, 0.042],
    brass = [0.57, 0.32, 0.081]
  const lathe = (profile, c = iron, rough = 0.33) =>
    part(
      'metal',
      new T.LatheGeometry(
        profile.map(([x, r]) => new T.Vector2(r, x)),
        far ? 24 : 64
      ).rotateZ(-Math.PI / 2),
      c,
      rough,
      0.64
    )
  const spindle = (x, y, z, r, l, c = strap, wood = false) =>
    part(
      wood ? 'wood' : 'metal',
      new T.CylinderGeometry(r, r, l, far ? 16 : 40).rotateX(Math.PI / 2).translate(x, y, z),
      c,
      0.37,
      wood ? 0 : 0.6
    )
  const ring = (x, y, z, r, t, c = strap) =>
    (!far || r > 0.09) &&
    part('metal', new T.TorusGeometry(r, t, far ? 4 : 8, far ? 18 : 36).translate(x, y, z), c, 0.32, 0.63)
  const h = height(short),
    tr = short ? 0.62 : 1.18
  lathe([
    [-0.34, 0],
    [-0.33, 0.047],
    [-0.3, 0.078],
    [-0.26, 0.089],
    [-0.222, 0.077],
    [-0.193, 0.048],
    [-0.155, 0.065],
    [-0.142, 0.13],
    [-0.115, 0.19],
    [-0.079, 0.235],
    [-0.04, 0.27],
    [0, 0.282],
    ...(short
      ? [
          [0.28, 0.306],
          [0.34, 0.283],
          [1.24, 0.224],
          [1.43, 0.221],
          [1.51, 0.268],
          [1.56, 0.244],
          [1.56, 0.134],
          [1.48, 0.128],
          [0.55, 0.128],
          [0.55, 0],
        ]
      : [
          [0.075, 0.263],
          [0.63, 0.25],
          [1.32, 0.223],
          [2.53, 0.163],
          [2.68, 0.169],
          [2.82, 0.211],
          [2.86, 0.214],
          [2.91, 0.195],
          [2.93, 0.17],
          [2.93, 0.086],
          [2.91, 0.081],
          [1.91, 0.081],
          [1.91, 0],
        ]),
  ])
  for (const [x, r, w] of short
    ? [
        [0, 0.289, 0.045],
        [0.3, 0.305, 0.04],
        [1.23, 0.235, 0.038],
        [1.49, 0.258, 0.024],
      ]
    : [
        [0, 0.28, 0.045],
        [0.09, 0.263, 0.015],
        [0.59, 0.254, 0.034],
        [0.68, 0.25, 0.012],
        [1.32, 0.224, 0.03],
        [1.39, 0.224, 0.009],
        [2.53, 0.165, 0.025],
        [2.61, 0.17, 0.01],
        [2.84, 0.211, 0.021],
      ])
    if (!far || w > 0.02)
      lathe(
        [
          [x - w, r - 0.009],
          [x - w * 0.84, r + 0.01],
          [x - w * 0.5, r + 0.017],
          [x + w * 0.5, r + 0.017],
          [x + w * 0.84, r + 0.01],
          [x + w, r - 0.009],
        ],
        strap,
        0.25
      )
  spindle(tr, -0.054, 0, 0.081, 0.96)
  box(0.19, -0.34, 0, 0.46, 0.17, 0.4, end)
  if (!short) {
    box(0.215, -0.51, 0, 0.42, 0.213, 0.57, oak)
    box(0.82, -0.637, 0, 0.89, 0.122, 0.54, end)
    box(-0.12, -0.692, 0, 0.122, 0.231, 0.57, end)
  }
  box(0.02, -0.27, 0, 0.16, 0.055, 0.17, oak)
  if (short) {
    box(0.19, -0.65, 0, 1.29, 0.18, 0.74, end)
    box(0.26, -0.48, 0, 1.07, 0.17, 0.56, oak)
    box(0.34, -0.31, 0, 0.92, 0.17, 0.46, end)
  }
  for (const x of [-0.055, short ? 0.545 : 1.24]) {
    const r = short ? 0.145 : x < 0 ? 0.19 : 0.216,
      y = r - h
    box(x, y + 0.032, 0, 0.186, 0.164, 0.92, end)
    spindle(x, y, 0, 0.066, 1.26)
    for (const s of [-1, 1]) {
      // Dished nave, iron linchpin and raised end-grain rim on each truck.
      ring(x, y, 0.563 * s, r - 0.012, 0.008, end)
      spindle(x, y, 0.488 * s, r, 0.162, oak, true)
      spindle(x, y, 0.57 * s, r * 0.77, 0.012, end, true)
      ring(x, y, 0.58 * s, r * 0.72, 0.009)
      spindle(x, y, 0.59 * s, 0.083, 0.044, strap)
      spindle(x, y, 0.626 * s, 0.043, 0.026, brass)
      part(
        'metal',
        new T.CylinderGeometry(0.009, 0.014, 0.151, 12).rotateZ(0.24).translate(x, y, s * 0.617),
        strap,
        0.32,
        0.61
      )
      ring(x - 0.018, y + 0.083, s * 0.617, 0.018, 0.005)
      for (let i = 0; i < 5; i++)
        spindle(
          x + r * 0.52 * Math.sin(i * 1.2566),
          y + r * 0.52 * Math.cos(i * 1.2566),
          0.58 * s,
          0.011,
          0.019,
          strap
        )
    }
  }
  for (const s of [-1, 1]) {
    const z = s * 0.327
    if (!short) {
      box(0.59, -0.675, z, 1.94, 0.315, 0.154, oak)
      for (const [i, a] of [0.0, 0.35, 0.68, 0.97].entries())
        box((1.55 + a) / 2, -0.475 + i * 0.112, z, 1.55 - a, 0.112, 0.156 - i * 0.002, oak)
      if (far) continue
      for (const x of [-0.17, 0.12, 0.56, 1.1, 1.4])
        for (const y of [-0.723, -0.586]) spindle(x, y, s * 0.41, 0.024, 0.03)
      for (const x of [-0.05, 1.24]) box(x, -0.679, s * 0.413, 0.068, 0.303, 0.023, strap, 0.005, 'metal')
    } else box(tr, -0.245, z, 0.355, 0.37, 0.14, oak)
    ring(tr, -0.054, s * 0.341, 0.088, 0.019)
    spindle(tr, -0.054, s * 0.481, 0.06, 0.014, iron)
    // Trunnion end and square retaining washers, flush on the cheek.
    ring(tr, -0.054, s * 0.487, 0.047, 0.003, strap)
    for (const x of [tr - 0.129, tr + 0.129]) {
      box(x, -0.083, s * 0.416, 0.058, 0.053, 0.014, iron, 0.004, 'metal')
      spindle(x, -0.083, s * 0.428, 0.016, 0.015, strap)
    }
    box(tr, -0.081, z, 0.37, 0.046, 0.18, strap, 0.007, 'metal')
    spindle(0.15, -0.42, s * 0.407, 0.045, 0.09)
    ring(0.15, -0.455, s * 0.457, 0.061, 0.014)
    ring(0.38, -0.247, s * 0.412, 0.077, 0.015)
    box(0.38, -0.35, s * 0.397, 0.044, 0.22, 0.034, strap, 0.006, 'metal')
  }
  if (far) return finish()
  if (!short)
    for (const s of [-1, 1]) {
      // Breeching eye, shank, washer and fore and aft through-bolts.
      spindle(0.006, -0.61, s * 0.412, 0.038, 0.031, strap)
      ring(0.006, -0.665, s * 0.445, 0.054, 0.01)
      for (const x of [0.26, 0.91]) {
        spindle(x, -0.63, s * 0.412, 0.032, 0.021, strap)
        spindle(x, -0.63, s * 0.429, 0.017, 0.023, iron)
      }
    }
  // Quoin and its turned handle, breech vent and stepped cap squares.
  if (!short) {
    box(-0.035, -0.323, 0, 0.34, 0.087, 0.192, end)
    // The handle axis runs below the bore.
    part(
      'wood',
      new T.LatheGeometry(
        [
          [-0.52, 0],
          [-0.516, 0.024],
          [-0.493, 0.036],
          [-0.47, 0.033],
          [-0.446, 0.021],
          [-0.395, 0.019],
          [-0.377, 0.026],
          [-0.36, 0.022],
          [-0.34, 0.016],
          [-0.191, 0.016],
        ].map(([x, r]) => new T.Vector2(r, x)),
        28
      )
        .rotateZ(-Math.PI / 2)
        .translate(0, -0.32, 0),
      end,
      0.49,
      0
    )
    box(0.127, 0.258, 0, 0.122, 0.019, 0.094, strap, 0.006, 'metal')
    part(
      'metal',
      new T.CylinderGeometry(0.013, 0.012, 0.005, 18).translate(0.136, 0.269, 0),
      [0.002, 0.002, 0.002],
      0.75,
      0
    )
    for (const s of [-1, 1]) {
      const z = s * 0.33
      part(
        'metal',
        new T.TorusGeometry(0.091, 0.014, 9, 24, Math.PI).translate(tr, -0.054, z),
        strap,
        0.31,
        0.64
      )
      for (const x of [tr - 0.143, tr + 0.143]) {
        box(x, -0.109, z, 0.048, 0.077, 0.193, strap, 0.006, 'metal')
        part(
          'metal',
          new T.CylinderGeometry(0.026, 0.026, 0.031, 8).translate(x, -0.056, z),
          strap,
          0.38,
          0.6
        )
      }
      // Timber cheeks with hooked iron strops for the hauling falls.
      const block = new T.SphereGeometry(1, 18, 10)
        .scale(0.098, 0.071, 0.054)
        .rotateY(-s * 0.33)
        .translate(0.268, -0.455, s * 0.501)
      part('wood', block, [0.267, 0.11, 0.031], 0.42, 0)
      part(
        'metal',
        new T.TorusGeometry(0.069, 0.009, 8, 26)
          .scale(1.39, 1, 1)
          .rotateY(-s * 0.33)
          .translate(0.268, -0.455, s * 0.501),
        strap,
        0.38,
        0.54
      )
      spindle(0.257, -0.455, s * 0.548, 0.016, 0.036, brass)
      // Iron roves and peened ends tie the cheeks to the bed.
      for (const x of [-0.17, 0.56, 1.1])
        for (const y of [-0.723, -0.586]) {
          ring(x, y, s * 0.416, 0.032, 0.004, strap)
          part(
            'metal',
            new T.CylinderGeometry(0.014, 0.017, 0.012, 6).rotateX(Math.PI / 2).translate(x, y, s * 0.428),
            strap,
            0.32,
            0.67
          )
        }
      for (const x of [0.43, 0.78, 1.43]) spindle(x, -0.475, s * 0.407, 0.018, 0.023, strap)
    }
  }
  return finish()
}

// Recompute the tangent plane at the axle midpoint even while running in or recoiling.
export function mount(g, back, out) {
  const { x, z, dx, dz, scale, level, deckY } = g.base,
    mid = g.k === 'gun' ? 0.5925 : 0.245
  const a = x + (mid - back) * scale * dx,
    b = z + (mid - back) * scale * dz
  const fx = deckY(a + 0.5, level, b) - deckY(a - 0.5, level, b)
  const fz = deckY(a, level, b + 0.5) - deckY(a, level, b - 0.5)
  const up = V(-fx, 1, -fz).normalize(),
    fwd = V(dx, dx * fx + dz * fz, dz).normalize()
  const p = V(a, deckY(a, level, b) - 0.0019, b)
    .addScaledVector(fwd, -mid * scale)
    .addScaledVector(up, height(g.k === 'carronade') * scale)
  out
    .makeBasis(fwd, up, V().crossVectors(fwd, up))
    .scale(V(scale, scale, scale))
    .setPosition(p)
  g.live.copy(out)
  return out
}

export function battery(J, body, M, deckY) {
  const guns = [],
    batteries = []
  const projection = new T.Matrix4(),
    frustum = new T.Frustum(),
    sphere = new T.Sphere()
  guns.cull = (p, blocked, camera, body) => {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(body.matrixWorld)
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth)
    const total = [0, 0]
    for (const update of batteries) {
      const n = update(p, blocked)
      total[0] += n[0]
      total[1] += n[1]
    }
    return total
  }
  // Clear the narrowing lower deck at each end. Measurements are in
  // gun-local metres on the exported 1805 hull, from the forward trucks.
  const setback = (n) =>
    n.startsWith('LGD') ? ({ 1: 1.46, 2: 0.94, 3: 0.38, 15: 0.38 }[Number(n.slice(-2))] ?? 0) : 0
  for (const [k, shift] of [
    ['gun', 0],
    ['gun', 0.38],
    ['gun', 0.94],
    ['gun', 1.46],
    ['carronade', 0],
  ]) {
    const group = [],
      ms = []
    for (const { n, m, l } of J.guns.filter((q) => q.k === k && setback(q.n) === shift)) {
      const deck = n.split('_')[0],
        level = J.decks[deck] ?? J.decks.QD,
        norm = Math.hypot(m[0], m[2])
      const base = {
        x: m[12],
        z: m[14],
        dx: m[0] / norm,
        dz: m[2] / norm,
        scale: Math.hypot(...m.slice(0, 3)),
        level,
        deckY,
      }
      base.x -= shift * base.scale * base.dx
      base.z -= shift * base.scale * base.dz
      const g = {
        name: n,
        k,
        deck,
        shift,
        side: /_S/.test(n) ? 1 : -1,
        rec: 0,
        i: group.length,
        ms,
        base,
        l,
        m: new T.Matrix4(),
        live: new T.Matrix4(),
      }
      mount(g, 0, g.m)
      group.push(g)
      guns.push(g)
    }
    const tiers = []
    for (const far of [false, true])
      for (const [type, geo] of ordnance(k === 'carronade', far)) {
        if (shift && type === 'metal') {
          // Lengthen the chase alone, keeping the muzzle mouldings and trunnions intact.
          const p = geo.attributes.position
          for (let i = 0; i < p.count; i++) if (p.getX(i) > 1.65) p.setX(i, p.getX(i) + shift)
        }
        geo.setAttribute(
          'iLight',
          new T.InstancedBufferAttribute(new Float32Array(group.flatMap((g) => g.l)), 2)
        )
        const im = new T.InstancedMesh(geo, M[type + 'I'], group.length)
        im.frustumCulled = false
        im.castShadow = false
        im.receiveShadow = true
        im.instanceMatrix.setUsage(T.DynamicDrawUsage)
        group.forEach((g) => im.setMatrixAt(g.i, g.m))
        if (far) {
          // Muzzles and chase can project outside a port. Shadow even when the
          // camera sees only the opposite battery. Recoil updates these matrices.
          const caster = new T.InstancedMesh(geo, M[type + 'I'], group.length)
          group.forEach((g) => caster.setMatrixAt(g.i, g.m))
          caster.castShadow = true
          caster.frustumCulled = false
          caster.layers.set(2)
          caster.name = 'Ordnance shadows'
          ms.push(caster)
          body.add(caster)
        }
        tiers.push({ im, far })
        body.add(im)
      }
    if (tiers.length) {
      // Pack the two instance streams from the live recoil matrices. Keep a
      // small hysteresis band so the ships motion cannot flicker the detail.
      const point = V(),
        nearSet = new Set()
      batteries.push((p, blocked) => {
        const counts = [0, 0]
        let changed = false
        for (const g of group) {
          const near = point.setFromMatrixPosition(g.live).distanceToSquared(p) < (nearSet.has(g) ? 225 : 169)
          const e = g.live.elements
          const reach = 1.18 + shift * 0.5
          sphere.center.copy(point).addScaledVector(V(e[0], e[1], e[2]), reach)
          sphere.center.y -= 0.38
          sphere.radius = 1.4 + (1.88 + shift * 0.5) * g.base.scale
          if (
            !frustum.intersectsSphere(sphere) ||
            blocked(
              sphere.center.x,
              sphere.center.y,
              sphere.center.z,
              0.78 + (1.87 + shift * 0.5) * Math.abs(e[0]),
              1.02,
              0.78 + (1.87 + shift * 0.5) * Math.abs(e[2])
            )
          ) {
            if (!g.hidden) changed = true
            g.hidden = true
            continue
          }
          if (g.hidden || near !== nearSet.has(g)) changed = true
          g.hidden = false
          if (near) nearSet.add(g)
          else nearSet.delete(g)
          const index = counts[+!near]++
          for (const { im, far } of tiers)
            if (far !== near) {
              im.setMatrixAt(index, g.live)
              im.geometry.attributes.iLight.setXY(index, ...g.l)
            }
        }
        for (const { im, far } of tiers) {
          im.count = counts[+far]
          im.visible = im.count > 0
          im.instanceMatrix.needsUpdate = true
          if (changed) im.geometry.attributes.iLight.needsUpdate = true
        }
        return counts
      })
    }
  }
  return guns
}
