import * as T from 'three/webgpu'

const rind = [0.632, 0.55, 0.387],
  butter = [0.731, 0.593, 0.318],
  glaze = [0.621, 0.565, 0.423],
  red = [0.283, 0.092, 0.037],
  rim = [0.464, 0.201, 0.059],
  oak = [0.233, 0.118, 0.047],
  iron = [0.033, 0.03, 0.027],
  twine = [0.24, 0.147, 0.072],
  crust = [0.384, 0.168, 0.042],
  crumb = [0.558, 0.324, 0.12],
  green = [0.081, 0.107, 0.028]
const darkTin = [0.039, 0.033, 0.029]
// These two workshop channels identify small stores within the paint batch.
export const stockFinish = { rough: 0.59, sky: 0.179 }
const tau = 2 * Math.PI
export function provisions({ box, part }, top, base) {
  const stock = (geo, c, type = 'paint') => {
    const g = part(
      type,
      geo,
      c,
      type === 'metal' ? 0.291 : stockFinish.rough,
      type === 'metal' ? 0.609 : 0,
      stockFinish.sky
    )
    // The foot of each vessel catches less of the overhead than its lip.
    const { position: p, color } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const f = 0.66 + 0.34 * T.MathUtils.smoothstep(p.getY(i) - top, 0.001, 0.064)
      color.setXYZ(i, color.getX(i) * f, color.getY(i) * f, color.getZ(i) * f)
    }
    return g
  }
  const ball = (x, y, z, a, b, d, c, turn = 0, type) =>
    stock(new T.SphereGeometry(1, 16, 11).scale(a, b, d).rotateZ(turn).translate(x, y, z), c, type)
  const turn = (x, y, z, path, c, type, from = 0, len = tau) =>
    stock(
      new T.LatheGeometry(
        path.map(([r, h]) => new T.Vector2(r, h)),
        32,
        from,
        len
      ).translate(x, y, z),
      c,
      type
    )
  const ring = (x, y, z, r, t, c, type) =>
    stock(new T.TorusGeometry(r, t, 6, 26).rotateX(Math.PI / 2).translate(x, y, z), c, type)
  const thread = (points, r, c = twine, type = 'wood') => {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    stock(new T.TubeGeometry(line, Math.max(4, points.length * 2), r, 5, false), c, type)
  }
  // The 2022 cook's side and the 2019 return both show pale cheese,
  // a biscuit tray, bowls and a crowded row of handled vessels at the sill.
  const feet = []
  const sit = (x, z, rx, rz = rx, rect = false) => feet.push([x, z, rx, rz, rect])
  // A narrow stained board and an exposed face in the cloth-bound rind.
  const bx0 = 20.003,
    bz0 = 0.362
  box(bx0, top + 0.012, bz0, 0.366, 0.024, 0.375, oak, 0.008, 'wood', 0.14)
  sit(bx0, bz0, 0.18, 0.185, true)
  const foot = top + 0.024,
    angle = 4.3,
    span = tau - 0.73
  turn(
    bx0,
    foot,
    bz0,
    [
      [0, 0],
      [0.136, 0],
      [0.143, 0.008],
      [0.143, 0.107],
      [0.139, 0.114],
      [0, 0.114],
    ],
    butter,
    'paint',
    angle,
    span
  )
  for (const a of [angle, angle + span]) {
    const x = Math.sin(a),
      z = Math.cos(a)
    stock(
      new T.PlaneGeometry(0.143, 0.114)
        .rotateY(a - Math.PI / 2)
        .translate(bx0 + x * 0.0715, foot + 0.057, bz0 + z * 0.0715),
      butter
    )
  }
  turn(
    bx0,
    foot,
    bz0,
    [
      [0.135, 0.001],
      [0.146, 0.006],
      [0.147, 0.047],
      [0.145, 0.099],
      [0.141, 0.114],
      [0.135, 0.115],
      [0.134, 0.113],
    ],
    rind,
    'paint',
    angle,
    span
  )
  box(bx0 - 0.061, foot + 0.005, 0.526, 0.193, 0.005, 0.022, [0.242, 0.247, 0.212], 0.002, 'metal', 0.22)
  box(bx0 + 0.092, foot + 0.011, 0.526, 0.118, 0.021, 0.029, [0.091, 0.046, 0.019], 0.005, 'wood', 0.18)
  for (const x of [bx0 + 0.061, bx0 + 0.124])
    ball(x, foot + 0.022, 0.526, 0.003, 0.002, 0.003, iron, 0, 'metal')
  // Earthenware interspersed with tinned copper measures.
  for (const [x, z, r, h, c, handle] of [
    [20.26, -1.408, 0.074, 0.203, glaze, false],
    [20.253, -0.736, 0.077, 0.168, red, true],
    [20.26, -0.364, 0.068, 0.155, glaze, false],
    [20.264, 0.005, 0.059, 0.131, red, true],
    [20.264, 0.592, 0.053, 0.173, glaze, false],
    [19.924, -1.405, 0.073, 0.152, glaze, true],
  ]) {
    const shape = [
      [0, 0],
      [0.7, 0],
      [0.74, 0.045],
      [0.87, 0.084],
      [1, 0.498],
      [0.97, 0.627],
      [0.77, 0.731],
      [0.64, 0.79],
      [0.64, 0.942],
      [0.71, 0.969],
      [0.71, 1],
      [0.58, 1],
      [0.54, 0.8],
      [0.81, 0.56],
      [0.69, 0.08],
      [0, 0.08],
    ]
    turn(
      x,
      top,
      z,
      shape.map(([a, b]) => [r * a, h * b]),
      c
    )
    ring(x, top + h * 0.78, z, 0.676 * r, 0.0045, c === red ? rim : oak)
    if (handle)
      thread(
        [
          [x - r * 0.68, top + h * 0.84, z],
          [x - r * 1.39, top + h * 0.87, z],
          [x - r * 1.523, top + h * 0.59, z],
          [x - r * 0.915, top + h * 0.38, z],
        ],
        0.009,
        c,
        'paint'
      )
    sit(x, z, r * 0.85)
  }
  const copper = [0.367, 0.159, 0.069],
    brass = [0.409, 0.223, 0.09]
  for (const [i, z] of [-0.555, -0.194, 0.196, 0.397, 0.791].entries()) {
    const x = 20.264,
      h = [0.179, 0.211, 0.119, 0.179, 0.135][i]
    const cup = i % 2 ? brass : copper
    const w = i === 2 ? 0.067 : 0.058
    turn(
      x,
      top,
      z,
      [
        [0, 0],
        [w, 0],
        [w + 0.003, 0.007],
        [w, 0.015],
        [i % 2 ? w + 0.004 : w * 0.702, h],
        [w * 0.647, h - 0.004],
        [w * 0.85, 0.011],
        [0, 0.011],
      ],
      cup,
      'metal'
    )
    ring(x, top + 0.011, z, w, 0.0038, rim, 'metal')
    ring(x, top + h - 0.002, z, i % 2 ? w + 0.002 : w * 0.688, 0.0033, brass, 'metal')
    thread(
      [
        [x - w * 0.64, top + h - 0.022, z],
        [x - w * 1.413, top + h - 0.021, z],
        [x - w * 1.599, top + h * 0.57, z],
        [x - w, top + 0.035, z],
      ],
      0.006,
      cup,
      'metal'
    )
    sit(x, z, w)
  }
  // Iron-hooped staves and separate heads. The bands follow the swelling
  // stave profile. Both little barrels sit directly on the work surface.
  for (const [x, z, r, h] of [
    [20.184, 1.331, 0.148, 0.388],
    [20.27, 1.066, 0.091, 0.26],
  ]) {
    const scale = (y) => r * (0.871 + 0.129 * Math.sin(Math.PI * y))
    for (let i = 0; i < 18; i++) {
      const a = (tau * i) / 18
      turn(
        x,
        top,
        z,
        [0, 0.22, 0.5, 0.78, 1].map((t) => [scale(t), h * t]),
        oak.map((v) => v * (0.826 + 0.206 * Math.sin(i * 19.42))),
        'wood',
        a,
        tau / 18 - 0.006
      )
    }
    turn(
      x,
      top,
      z,
      [
        [0, h - 0.006],
        [scale(1), h - 0.006],
      ],
      oak,
      'wood'
    )
    ring(x, top + h - 0.004, z, scale(1) - 0.003, 0.0044, oak, 'wood')
    for (const t of [0.05, 0.294, 0.72, 0.946]) {
      const d = 0.009 / h
      turn(
        x,
        top,
        z,
        [
          [scale(t - d) + 0.002, h * t - 0.009],
          [scale(t + d) + 0.002, h * t + 0.009],
        ],
        iron,
        'metal'
      )
    }
    sit(x, z, r * 0.9)
  }
  // Two deeply scored round rolls. The skin is compressed along each score.
  const roll = (x, y, z, phase) => {
    const g = new T.SphereGeometry(1, 72, 19)
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i),
        v = a.getY(i),
        w = a.getZ(i)
      const p = Math.atan2(w, u) + phase + v * 0.15
      const f = 1 - 0.117 * Math.pow(0.5 + 0.5 * Math.sin(11 * p), 4)
      a.setXYZ(i, x + u * 0.109 * f, y + v * 0.054 * (f + 0.07), z + w * 0.102 * f)
    }
    g.computeVertexNormals()
    stock(g, [0.49, 0.258, 0.073])
  }
  roll(20.023, top + 0.056, 0.036, 0.33)
  roll(20.039, top + 0.157, 0.015, 1.68)
  sit(20.023, 0.036, 0.078)
  // Ship's biscuits in a lipped tray. Each pierced disc has a different
  // rim and toasting. The pinpricks follow its upper face and rotate with it.
  const tx = 19.985,
    tz = -0.481
  box(tx, top + 0.01, tz, 0.367, 0.02, 0.508, darkTin, 0.003, 'metal', 0.179)
  for (const s of [-1, 1]) {
    box(tx + s * 0.181, top + 0.029, tz, 0.008, 0.044, 0.51, iron, 0.002, 'metal', 0.179)
    box(tx, top + 0.029, tz + s * 0.251, 0.364, 0.044, 0.008, iron, 0.002, 'metal', 0.179)
  }
  sit(tx, tz, 0.183, 0.254, true)
  for (const [i, [x, y, z]] of [
    [-0.078, 0, -0.157],
    [0.071, 0, -0.162],
    [-0.079, 0, 0],
    [0.079, 0, 0.017],
    [-0.073, 0, 0.16],
    [0.078, 0, 0.164],
    [-0.021, 0.024, -0.077],
    [0.009, 0.025, 0.091],
  ].entries()) {
    const center = [tx + x, top + 0.021 + y, tz + z],
      biscuit = i * 3.311
    const disk = new T.CylinderGeometry(0.069, 0.073, 0.024, 29, 2, false)
    const p = disk.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j),
        v = p.getY(j),
        w = p.getZ(j),
        a = Math.atan2(w, u)
      const radial = 1 + 0.021 * Math.sin(5 * a + biscuit) + 0.017 * Math.cos(12 * a)
      p.setXYZ(j, u * radial, v + (0.00114 * Math.sin(8 * a + i) * Math.hypot(u, w)) / 0.073, w * radial)
    }
    disk.computeVertexNormals()
    stock(disk.translate(center[0], center[1] + 0.012, center[2]), [
      0.451 + 0.053 * Math.sin(i),
      0.296,
      0.142,
    ])
    for (let j = 0; j < 19; j++) {
      const r = j === 0 ? 0 : j <= 6 ? 0.025 : 0.049
      const a = (j * tau) / (j <= 6 ? 6 : 12) + biscuit
      stock(
        new T.CircleGeometry(0.0024 + (j % 3) * 0.0002, 6)
          .rotateX(-Math.PI / 2)
          .translate(center[0] + r * Math.cos(a), center[1] + 0.0251, center[2] + r * Math.sin(a)),
        [0.065, 0.031, 0.014]
      )
    }
  }
  // Shallow, woven bread basket. The ends of every stave meet both hoops.
  const bx = 20.039,
    bz = -1.035
  sit(bx, bz, 0.145)
  turn(
    bx,
    top,
    bz,
    [
      [0, 0.001],
      [0.138, 0.001],
      [0.199, 0.126],
      [0.185, 0.123],
      [0.13, 0.023],
      [0, 0.023],
    ],
    oak,
    'wood'
  )
  for (let j = 0; j < 12; j++)
    ring(bx, top + 0.013 + 0.01 * j, bz, 0.145 + j * 0.00496, 0.0055, j % 4 ? crumb : oak, 'wood')
  for (let j = 0; j < 30; j++) {
    const a = (j * tau) / 30
    thread(
      [0.021, 0.121].map((h) => [
        bx + (0.142 + 0.49 * h) * Math.cos(a),
        top + h,
        bz + (0.142 + 0.49 * h) * Math.sin(a),
      ]),
      0.0044,
      oak
    )
  }
  for (const [x, y, z] of [
    [-0.076, 0.087, -0.06],
    [0.077, 0.088, -0.042],
    [0.018, 0.088, 0.08],
    [-0.048, 0.202, 0.028],
    [0.064, 0.19, -0.047],
  ]) {
    const X = bx + x,
      Y = top + y,
      Z = bz + z
    ball(
      X,
      Y,
      Z,
      0.084,
      0.071,
      0.075,
      crust.map((v) => v * (1.03 + x * 2))
    )
    for (const i of [-1, 0, 1])
      ball(X + i * 0.031, Y + 0.067 - 0.005 * Math.abs(i), Z, 0.005, 0.004, 0.041, crumb, -i * 0.22)
  }
  // Split peas in a copper bowl by the window.
  const cx = 20.025,
    cz = 0.869
  sit(cx, cz, 0.09)
  turn(
    cx,
    top,
    cz,
    [
      [0, 0],
      [0.077, 0],
      [0.132, 0.05],
      [0.157, 0.129],
      [0.152, 0.134],
      [0.146, 0.127],
      [0.129, 0.072],
      [0, 0.048],
    ],
    red,
    'metal'
  )
  ring(cx, top + 0.131, cz, 0.156, 0.006, rim, 'metal')
  ball(cx, top + 0.094, cz, 0.142, 0.033, 0.14, [0.536, 0.433, 0.182])
  for (let i = 0; i < 144; i++) {
    const a = i * 2.399963,
      r = Math.sqrt((i + 0.5) / 144)
    stock(
      new T.IcosahedronGeometry(0.008, 0).translate(
        cx + 0.139 * r * Math.cos(a),
        top + 0.098 + 0.031 * Math.sqrt(1 - r * r),
        cz + 0.138 * r * Math.sin(a)
      ),
      i % 4 === 0 ? crumb : butter
    )
  }
  // Onion ropes knotted over eyes fixed to the beam, clear of the hanging
  // lantern, sash and the food below. Each stem returns to the central braid.
  const roof = base + 1.866
  for (const [index, z] of [-1.281, -0.727, 0.685, 1.309].entries()) {
    const x = 20.116,
      h = roof - 0.082
    stock(
      new T.TorusGeometry(0.027, 0.006, 7, 15).rotateY(Math.PI / 2).translate(x, h + 0.035, z),
      iron,
      'metal'
    )
    stock(new T.CylinderGeometry(0.008, 0.007, 0.08, 8).translate(x, h + 0.091, z), iron, 'metal')
    const length = index === 1 ? 8 : index === 3 ? 7 : 5
    thread(
      [
        [x, h + 0.06, z],
        [x + 0.02, h + 0.032, z],
        [x, h, z],
        [x - 0.003, h - length * 0.056, z + 0.009],
      ],
      0.005
    )
    for (let j = 0; j < length; j++) {
      const a = index * 2.15 + j * 2.7
      const u = x + 0.052 * Math.cos(a),
        v = z + 0.052 * Math.sin(a),
        y = h - 0.065 - j * 0.056
      thread(
        [
          [x, y + 0.081, z],
          [u, y + 0.062, v],
          [u, y + 0.013, v],
        ],
        0.004,
        green
      )
      const c = (index % 2 === 0 ? crumb : [0.321, 0.096, 0.048]).map(
        (q) => q * (1 + Math.sin(j * 32) * 0.26)
      )
      ball(u, y, v, 0.045, 0.046, 0.045, c)
      ball(u, y + 0.037, v, 0.019, 0.022, 0.017, crumb)
      for (let k = -1; k < 2; k++)
        thread(
          [
            [u, y - 0.042, v],
            [u + 0.009 * k, y - 0.059, v + 0.006],
          ],
          0.0013,
          twine
        )
    }
  }
  topBoards(part, top, feet)
  return {
    stoneware: 6,
    copper: 5,
    peas: 1,
    biscuits: 8,
    barrels: 2,
    basket: 1,
    cheese: 1,
    strings: 4,
    footprints: feet.length,
  }
}

// Counter and provisions share one list of footprints. Resolve contacts at
// a much finer scale than the 20 cm room light cells, in the counter's frame.
function topBoards(part, top, feet) {
  for (let row = 0; row < 3; row++) {
    const x = 19.881 + row * 0.213
    const geo = new T.BoxGeometry(0.212, 0.066, 3.105, 12, 1, 154).translate(x, top - 0.033, 0)
    const c = [0.336, 0.248, 0.165].map((q) => q * (1 - 0.064 * row))
    const g = part('wood', geo, c, 0.58, 0, 0.162)
    const { position: p, color } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getZ(i)
      if (p.getY(i) < top - 0.05) continue
      const edge = Math.abs(u - x) > 0.105 || Math.abs(v) > 1.55
      if (edge) p.setY(i, top - 0.003)
      let occ = (edge ? 0.61 : 1) * (0.44 + 0.56 * T.MathUtils.smoothstep(20.378 - u, 0, 0.113))
      for (const [a, b, rx, rz, rect] of feet) {
        const dx = Math.abs(u - a) / rx,
          dz = Math.abs(v - b) / rz
        const dist = Math.max(0, (rect ? Math.max(dx, dz) : Math.hypot(dx, dz)) - 1) * Math.min(rx, rz)
        if (dist < 0.16) occ *= 1 - 0.71 * Math.exp(-dist * 33)
      }
      const light = Math.sqrt(Math.max(0.072, occ))
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light)
    }
  }
}
