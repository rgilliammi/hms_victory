import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { headTimber, fairShield } from './bowJoinery.js'
import { openTimber } from './openTimber.js'
import { boomkin, doors, seats, treadEnds, roundSteps } from './thresholds.js'

const black = [0.021, 0.018, 0.015],
  oak = [0.19, 0.108, 0.054],
  edge = [0.31, 0.185, 0.083],
  ochre = [0.48, 0.261, 0.091],
  iron = [0.039, 0.035, 0.029],
  leaf = [0.067, 0.044, 0.026]
export function beakhead(group, M, body) {
  let wall = 0,
    grate = 0,
    heels = 0,
    shield = 0
  for (const o of group.children) {
    if (o.material === M.gold || o.material === M.carved) shield += fairShield(o.geometry)
    if (o.material === M.paint) {
      const p = o.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        if (x < 26 || x > 27.69 || y < 8.07 || y > 8.59) continue
        const j = x < 26.5 ? 0 : 1
        const [u, v, w] = boomkin[j],
          [a, b, c] = seats[j]
        const r = Math.hypot(x - u, y - v, Math.abs(z) - w)
        if (Math.abs(r - (j ? 0.14 : 0.16)) > 0.002) continue
        p.setXYZ(i, x + a - u, y + b - v, z + Math.sign(z) * (c - w))
        heels++
      }
      p.needsUpdate = true
      for (const side of [-1, 1]) {
        const z = side * 3.15
        openTimber(o.geometry, [
          [
            [25.07, 6.92, z - 0.36],
            [25.84, 8.7, z + 0.36],
          ],
          ...[-0.5, 0.1, 0.7].map((a) => {
            const u = 25.75 + 0.62 * Math.cos(a),
              v = z + side * 0.62 * Math.sin(a)
            return [
              [u - 0.092, 8.25, v - 0.079],
              [u + 0.087, 8.5, v + 0.079],
            ]
          }),
        ])
      }
      wall += openTimber(
        o.geometry,
        doors.map((z) => [
          [25.54, 6.75, z - 0.432],
          [25.825, 8.8, z + 0.432],
        ])
      )
    }
    if (o.material === M.grating)
      grate += openTimber(o.geometry, [
        [
          [25.54, 6.76, -4.2],
          [32.5, 7.6, 4.2],
        ],
      ])
  }
  if (!wall || !grate) throw Error('Missing beakhead or grating')
  const { part, box, finish } = workshop()
  headTimber({ part, box })
  for (const z of [-3.15, 3.15]) {
    for (const [a, b, h] of roundSteps) box((a + b) / 2, h - 0.054, z, b - a, 0.108, 0.73, edge, 0.008)
    for (const side of [-1, 1]) {
      box(25.14, 7.403, z + side * 0.394, 0.137, 1.16, 0.083, ochre, 0.008)
      part(
        'wood',
        new T.BoxGeometry(1.32, 0.155, 0.067).rotateZ(0.65).translate(24.83, 6.39, z + side * 0.348),
        edge,
        0.64,
        0,
        0.1
      )
    }
    box(25.14, 7.996, z, 0.135, 0.079, 0.86, ochre, 0.009)
  }
  function pin(x, y, z, r, depth, rotation = 0) {
    part(
      'metal',
      new T.CylinderGeometry(r, r, depth, 10).rotateX(rotation).translate(x, y, z),
      iron,
      0.39,
      0.53,
      0.23
    )
  }
  // The exported screen stops at the platform. Close the gap below the
  // platform except at the two doorways. The central timber receives the spar.
  box(25.614, 6.445, 0, 0.145, 0.91, 2.11, black, 0.005, 'paint', 0.16)
  for (const z of doors) {
    const s = Math.sign(z)
    const [heel, h, r] = seats[0]
    box(heel - 0.018, h, s * r, 0.231, 0.391, 0.423, black, 0.017, 'paint', 0.64)
    box(heel - 0.021, h - 0.216, s * r, 0.329, 0.069, 0.502, ochre, 0.011, 'paint', 0.58)
    for (const d of [-1, 1]) pin(heel + 0.101, h, s * r + d * 0.177, 0.025, 0.459)
    box(25.614, 6.46, s * 2.865, 0.145, 0.93, 1.923, black, 0.006, 'paint', 0.16)
    box(25.625, 8.36, z, 0.103, 0.912, 0.87, black, 0.004, 'paint', 0.48)
    box(25.69, 8.421, z, 0.14, 0.83, 0.139, ochre, 0.005, 'paint', 0.54)
    box(25.635, 7.999, z, 0.225, 0.143, 1.122, ochre, 0.009, 'paint', 0.39)
    box(25.748, 7.97, z, 0.041, 0.045, 1.156, edge, 0.007, 'paint', 0.43)
    for (const dir of [-1, 1]) {
      const a = z + dir * 0.476
      box(25.636, 6.978, a, 0.223, 1.928, 0.104, ochre, 0.008, 'paint', 0.36)
      box(25.739, 7.05, a, 0.049, 1.712, 0.063, edge, 0.007, 'paint', 0.45)
      box(26.301, 6.521, a, 1.255, 0.949, 0.092, oak, 0.007, 'wood', 0.31)
      box(26.32, 7.003, a, 1.279, 0.065, 0.107, edge, 0.009, 'wood', 0.51)
      for (const x of [25.845, 26.354, 26.817]) pin(x, 7.036, a, 0.014, 0.005)
    }
    box(26.929, 6.903, z, 0.099, 0.168, 0.889, oak, 0.004, 'wood', 0.41)
    for (const [a, b, y] of treadEnds) {
      box((a + b) / 2, y - 0.044, z, b - a + 0.006, 0.088, 0.875, oak, 0.007, 'wood', 0.39)
      box(a + 0.02, y - 0.031, z, 0.048, 0.063, 0.849, edge, 0.008, 'wood', 0.39)
      box(a + 0.048, y - 0.139, z, 0.036, 0.134, 0.862, leaf, 0.003, 'wood', 0.17)
      for (const d of [-1, 1]) pin(a + 0.065, y, z + d * 0.375, 0.013, 0.004)
    }
    // Rebated doors secured open against the inboard face. The hinges,
    // straps, hanging ring and threshold are readable from either approach.
    const line = z + s * 0.462
    for (let i = 0; i < 6; i++) {
      const dark = leaf.map((v) => v * (0.84 + 0.18 * Math.sin(i * 8.31)))
      box(24.74 + i * 0.14, 7.062, line, 0.139, 1.687, 0.063, dark, 0.005, 'wood', 0.137)
    }
    for (const y of [6.425, 7.694]) {
      box(25.091, y, line + s * 0.048, 0.825, 0.123, 0.039, oak, 0.006, 'wood', 0.14)
      box(25.172, y, line - s * 0.04, 0.704, 0.061, 0.02, iron, 0.004, 'metal', 0.164)
      pin(25.513, y, line, 0.032, 0.209)
      for (let i = 0; i < 4; i++) pin(24.874 + i * 0.18, y, line - s * 0.051, 0.014, 0.017, Math.PI / 2)
    }
    box(24.791, 7.079, line - s * 0.044, 0.092, 0.126, 0.026, iron, 0.006, 'metal', 0.14)
    pin(24.791, 7.108, line - s * 0.078, 0.016, 0.081, Math.PI / 2)
    part(
      'metal',
      new T.TorusGeometry(0.043, 0.007, 7, 18).translate(24.791, 7.065, line - s * 0.1),
      iron,
      0.34,
      0.57,
      0.18
    )
  }
  for (const [key, geo] of finish()) {
    const mesh = new T.Mesh(geo, M[key])
    mesh.name = 'Beakhead doors and steps'
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
  return { wall, grate, doors: doors.length, heels, shield }
}
