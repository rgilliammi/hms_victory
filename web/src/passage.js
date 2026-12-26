import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
import { drape } from './trim.js'
const V = (...p) => new T.Vector3(...p)
const brass = [0.57, 0.292, 0.059],
  copper = [0.489, 0.158, 0.059],
  steel = [0.25, 0.254, 0.233],
  iron = [0.036, 0.031, 0.026]
const oak = [0.241, 0.129, 0.051],
  elm = [0.382, 0.228, 0.116],
  dark = [0.103, 0.031, 0.012],
  paint = [0.42, 0.395, 0.296],
  bone = [0.69, 0.577, 0.373]
const linen = [0.702, 0.65, 0.535],
  blue = [0.023, 0.036, 0.065]
function kit(sky = 0.1) {
  const shop = workshop()
  const add = (g, c, t = 'metal') =>
    shop.part(t, g, c, t === 'metal' ? 0.32 : 0.61, t === 'metal' ? 0.68 : 0, sky)
  const box = (x, y, z, w, h, d, c = oak, t = 'wood', r = 0.004) => shop.box(x, y, z, w, h, d, c, r, t, sky)
  const loop = (x, y, z, r, b, c = brass, axis = 'z') =>
    add(
      new T.TorusGeometry(r, b, 8, 30)
        .rotateX(axis === 'y' ? Math.PI / 2 : 0)
        .rotateY(axis === 'x' ? Math.PI / 2 : 0)
        .translate(x, y, z),
      c
    )
  function rod(points, r, c, t = 'metal') {
    const curve =
      points.length === 2
        ? new T.LineCurve3(...points.map((p) => V(...p)))
        : new T.CatmullRomCurve3(points.map((p) => V(...p)))
    add(new T.TubeGeometry(curve, points.length === 2 ? 1 : points.length * 5, r, 10), c, t)
  }
  function turn(x, y, z, path, c, t = 'metal', seg = 40) {
    add(
      new T.LatheGeometry(
        path.map((p) => new T.Vector2(...p)),
        seg
      ).translate(x, y, z),
      c,
      t
    )
  }
  return { add, box, loop, rod, turn, finish: shop.finish }
}
function tools(k) {
  const { box, rod, loop, turn, add } = k
  // Removable joiner's screen with tenoned rails, backed by tongue-and-groove deal.
  // Continuous recessed tongue closes the 1 mm butt gaps without flattening the bevels.
  box(-1.4, 6.548, 3.794, 1.864, 0.89, 0.024, dark, 'paint', 0)
  for (let i = 0; i < 13; i++)
    box(-2.27 + 0.145 * i, 6.548, 3.794, 0.144, 0.9, 0.04, i % 3 ? paint : [0.395, 0.356, 0.265], 'paint')
  for (const x of [-2.313, -0.49]) {
    box(x, 6.549, 3.745, 0.066, 0.904, 0.087, dark)
    box(x, 6.548, 3.568, 0.03, 0.9, 0.334, oak)
    for (const y of [6.18, 6.952]) box(x, y, 3.566, 0.04, 0.055, 0.345, dark)
  }
  for (const y of [6.137, 6.968]) box(-1.403, y, 3.746, 1.775, 0.079, 0.057, dark)
  // Frame saw, twisted cord, toggle, brass tensioners and set teeth.
  const u = -1.657
  for (const s of [-1, 1]) {
    const x = u + s * 0.318
    turn(
      x,
      6.347,
      3.701,
      [
        [0, 0],
        [0.021, 0],
        [0.019, 0.046],
        [0.012, 0.098],
        [0.022, 0.174],
        [0.015, 0.3],
        [0.021, 0.34],
        [0.021, 0.365],
        [0, 0.37],
      ],
      elm,
      'wood'
    )
    rod(
      [
        [x, 6.38, 3.678],
        [x, 6.38, 3.724],
      ],
      0.01,
      brass
    )
    rod(
      [
        [x, 6.487, 3.774],
        [x, 6.487, 3.654],
        [x, 6.51, 3.65],
      ],
      0.008,
      iron
    )
    for (const a of [-1, 1])
      rod(
        [
          [u, 6.666, 3.701],
          [x, 6.689, 3.701 + 0.014 * a],
        ],
        0.003,
        bone,
        'cloth'
      )
  }
  box(u, 6.52, 3.701, 0.617, 0.046, 0.03, oak)
  box(u + 0.035, 6.617, 3.701, 0.017, 0.173, 0.014, oak)
  const blade = new T.Shape()
  blade.moveTo(0, 0.026)
  blade.lineTo(0.636, 0.026)
  for (let i = 106; i > 0; i--) {
    blade.lineTo(i * 0.006, 0)
    blade.lineTo(i * 0.006 - 0.002, -0.004)
  }
  blade.lineTo(0, 0)
  add(
    new T.ExtrudeGeometry(blade, { depth: 0.002, bevelEnabled: false }).translate(u - 0.318, 6.363, 3.678),
    steel
  )
  // Mortise chisels and iron dogs
  box(-0.888, 6.466, 3.732, 0.556, 0.036, 0.08, oak)
  for (let i = 0; i < 6; i++) {
    const x = -1.104 + i * 0.084
    turn(
      x,
      6.476,
      3.718,
      [
        [0.014, 0],
        [0.016, 0.021],
        [0.024, 0.045],
        [0.019, 0.086],
        [0.024, 0.115],
        [0.024, 0.131],
        [0, 0.135],
      ],
      i % 2 ? dark : elm,
      'wood'
    )
    turn(
      x,
      6.466,
      3.718,
      [
        [0.016, 0],
        [0.019, 0.006],
        [0.019, 0.021],
        [0.017, 0.022],
      ],
      brass
    )
    box(x, 6.39, 3.718, 0.009 + i * 0.003, 0.16, 0.008, steel, 'metal', 0.001)
  }
  for (const x of [-0.73, -0.94]) {
    rod(
      [
        [x, 6.817, 3.775],
        [x, 6.817, 3.672],
        [x, 6.831, 3.67],
      ],
      0.006,
      iron
    )
    rod(
      [
        [x + 0.05, 6.827, 3.704],
        [x - 0.032, 6.827, 3.704],
        [x - 0.045, 6.7, 3.704],
        [x + 0.052, 6.7, 3.704],
      ],
      0.014,
      iron
    )
    rod(
      [
        [x + 0.02, 6.659, 3.704],
        [x + 0.02, 6.774, 3.704],
      ],
      0.008,
      brass
    )
    rod(
      [
        [x - 0.03, 6.663, 3.704],
        [x + 0.07, 6.663, 3.704],
      ],
      0.007,
      iron
    )
  }
  // Shielded candle on a pinned bracket.
  const x = -2.193,
    z = 3.58
  rod(
    [
      [x, 6.882, 3.78],
      [x, 6.882, z],
      [x, 6.845, z],
    ],
    0.012,
    iron
  )
  loop(x, 6.844, z, 0.024, 0.005, iron)
  for (const y of [6.624, 6.684, 6.745, 6.794]) loop(x, y, z, 0.066, 0.004, iron, 'y')
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3,
      X = x + 0.065 * Math.cos(a),
      Z = z + 0.065 * Math.sin(a)
    rod(
      [
        [X, 6.624, Z],
        [X, 6.795, Z],
      ],
      0.0038,
      iron
    )
  }
  turn(
    x,
    6.611,
    z,
    [
      [0, 0],
      [0.068, 0],
      [0.069, 0.02],
      [0, 0.02],
    ],
    iron
  )
  turn(
    x,
    6.63,
    z,
    [
      [0, 0],
      [0.017, 0],
      [0.016, 0.057],
      [0, 0.055],
    ],
    bone,
    'cloth'
  )
  turn(
    x,
    6.682,
    z,
    [
      [0, 0],
      [0.009, 0.013],
      [0.013, 0.03],
      [0, 0.068],
    ],
    [1, 0.344, 0.061],
    'flame'
  )
  turn(
    x,
    6.794,
    z,
    [
      [0.069, 0],
      [0.033, 0.031],
      [0.023, 0.031],
      [0.023, 0.04],
      [0, 0.04],
    ],
    iron
  )
  // Smock draped over the outside of the screen on a timber peg rail.
  rod(
    [
      [-1.72, 6.745, 3.802],
      [-1.72, 6.745, 3.903],
      [-1.13, 6.745, 3.903],
      [-1.13, 6.745, 3.802],
    ],
    0.014,
    oak,
    'wood'
  )
  add(
    drape('smock', (x, d, h) => [-1.424 + x, 6.764 + h, 3.903 + d]),
    blue,
    'cloth'
  )
}
function galley(k) {
  const { box, rod, loop, turn, add } = k
  for (const s of [-1, 1]) {
    // Brodie firebox rail end supports. Hangers turn back around the bar.
    rod(
      [
        [17.83, 4.154, 0.746 * s],
        [18.1, 4.154, 0.746 * s],
      ],
      0.019,
      iron
    )
    for (const j of [0, 1]) {
      const z = (0.483 + j * 0.188) * s
      rod(
        [
          [18.082, 4.139, z],
          [18.082, 4.174, z],
          [18.119, 4.178, z],
          [18.134, 4.15, z],
          [18.16, 3.86, z],
        ],
        0.008,
        iron
      )
      loop(18.145, 4.027, z, 0.011, 0.003, brass, 'y')
      if (j) {
        add(
          new T.SphereGeometry(0.069, 32, 16, 0, Math.PI * 2, 0, 1.58)
            .rotateZ(Math.PI / 2)
            .scale(0.46, 1, 1)
            .translate(18.181, 3.81, z),
          copper
        )
        loop(18.181, 3.81, z, 0.069, 0.004, brass, 'x')
      } else {
        box(18.16, 3.811, z, 0.012, 0.109, 0.063, steel, 'metal')
        for (let i = -1; i <= 1; i++) box(18.16, 3.733, z + i * 0.023, 0.011, 0.062, 0.006, steel, 'metal')
      }
    }
    for (let j = 0; j < 3; j++) {
      const x = 18.942 + 0.313 * j,
        y = 4.212,
        z = 3.067 * s
      const material = j === 1 ? steel : copper
      turn(
        x,
        y,
        z,
        [
          [0, 0],
          [0.083, 0],
          [0.099, 0.009],
          [0.112, 0.034],
          [0.116, 0.115],
          [0.109, 0.15],
          [0.114, 0.158],
          [0.105, 0.158],
          [0.1, 0.139],
          [0.102, 0.04],
          [0.083, 0.014],
          [0, 0.014],
        ],
        material,
        'metal',
        56
      )
      loop(x, y + 0.15, z, 0.112, 0.0045, brass, 'y')
      loop(x, y + 0.026, z, 0.108, 0.0025, material, 'y')
      for (const sign of [-1, 1]) {
        const Z = z + 0.112 * sign
        rod(
          [
            [x - 0.037, y + 0.113, Z],
            [x - 0.032, y + 0.148, Z + 0.033 * sign],
            [x + 0.032, y + 0.148, Z + 0.033 * sign],
            [x + 0.037, y + 0.113, Z],
          ],
          0.006,
          iron
        )
        for (const X of [x - 0.037, x + 0.037])
          add(new T.SphereGeometry(0.009, 12, 8).translate(X, y + 0.113, Z), brass)
      }
      if (j !== 1) {
        turn(
          x,
          y + 0.157,
          z,
          [
            [0, 0],
            [0.116, 0],
            [0.109, 0.008],
            [0.045, 0.034],
            [0, 0.035],
          ],
          material
        )
        rod(
          [
            [x - 0.04, y + 0.03 + 0.157, z],
            [x - 0.028, y + 0.222, z],
            [x + 0.028, y + 0.222, z],
            [x + 0.04, y + 0.187, z],
          ],
          0.007,
          iron
        )
      }
    }
    // Shelf, bins and timber battens underneath the cook's table.
    box(19.4, 3.715, 3.1 * s, 1.39, 0.041, 0.627, oak)
    for (const x of [18.994, 19.42, 19.846]) {
      box(x, 3.753, 3.1 * s, 0.37, 0.034, 0.452, elm)
      for (const t of [-1, 1]) {
        box(x + t * 0.176, 3.853, 3.1 * s, 0.018, 0.198, 0.448, elm)
        for (const y of [3.802, 3.903]) box(x, y, 3.1 * s + t * 0.217, 0.334, 0.078, 0.016, oak)
      }
    }
  }
  // Nested wicker bowls and provisions on the working edge.
  for (const s of [-1, 1]) {
    const x = 18.741,
      z = s * 2.941,
      y = 4.212
    turn(
      x,
      y,
      z,
      [
        [0, 0],
        [0.087, 0],
        [0.116, 0.034],
        [0.126, 0.083],
        [0.12, 0.088],
        [0.111, 0.065],
        [0.083, 0.007],
        [0, 0.007],
      ],
      oak,
      'wood'
    )
    for (let j = 0; j < 8; j++) {
      const path = Array.from({ length: 81 }, (_, i) => {
        const t = (i * Math.PI) / 40,
          r = 0.094 + 0.032 * Math.sqrt(j / 7) + 0.002 * Math.cos(20 * t + j * Math.PI)
        return [x + Math.cos(t) * r, y + 0.006 + 0.011 * j, z + Math.sin(t) * r]
      })
      rod(path, 0.0045, j % 2 ? elm : oak, 'wood')
    }
    for (let j = 0; j < 7; j++) {
      const t = (Math.PI * j) / 3,
        r = j === 6 ? 0 : 0.069
      const a = new T.SphereGeometry(0.038, 18, 12)
        .scale(1, 0.82, 0.81)
        .rotateY(-t + 0.48)
        .translate(x + r * Math.cos(t), y + (j === 6 ? 0.081 : 0.053), z + r * Math.sin(t))
      add(a, j % 2 ? [0.38, 0.239, 0.114] : [0.473, 0.338, 0.175], 'paint')
    }
  }
  // Lift-out ash tray and hammered rivets.
  box(17.949, 3.57, 0, 0.258, 0.035, 1.287, iron, 'metal')
  for (let i = 0; i < 13; i++) {
    const z = -0.6 + 0.1 * i
    for (const y of [3.638, 4.592]) add(new T.SphereGeometry(0.014, 12, 8).translate(17.878, y, z), steel)
  }
}
export function passageWorks(body, node, M, deckY, guns) {
  const timber = node.Static_inside.children.find((o) => o.material === M.wood).geometry
  const metal = node.Static_inside.children.find((o) => o.material === M.metal).geometry
  const near = (a, b) => Math.abs(a - b) < 0.004,
    within = (v, l, h) => v >= l && v <= h
  const fixtures = [],
    moving = [],
    groups = [],
    stats = {}
  // The imported removable screens had flush intersecting rails and stiles.
  // Bring the upright stock 5 mm proud on each face, matching the joinery
  // in interior.py. Match the old section only so a new export is idempotent.
  stats.raisedStiles = 0
  for (const mesh of node.Static_inside.children) {
    if (mesh.material !== M.paint) continue
    const g = mesh.geometry,
      p = g.attributes.position
    for (const b of components(g)) {
      const [w, h, d] = b.size
      if (h < 1.65 || h > 3.5 || b.faces.length !== 12) continue
      const axis = near(w, 0.11) && near(d, 0.08) ? 0 : near(d, 0.1) && near(w, 0.08) ? 2 : -1
      if (axis === -1) continue
      const vertices = new Set()
      for (const f of b.faces) for (let k = 0; k < 3; k++) vertices.add(g.index.getX(f + k))
      for (const i of vertices) {
        const value = p.getComponent(i, axis)
        p.setComponent(i, axis, value + 0.005 * Math.sign(value - b.mid[axis]))
        p.setY(i, p.getY(i) - 0.004 * Math.sign(p.getY(i) - b.mid[1]))
      }
      stats.raisedStiles++
    }
    // Stop the panels just inside the top and bottom rails. In the old
    // export their end grain shared the horizontal faces of the rails.
    for (const b of components(g)) {
      const [w, h, d] = b.size
      if (b.faces.length !== 12 || d < 0.69 || d > 1.45) continue
      const rail = near(w, 0.11) && (near(h, 0.1) || near(h, 0.07) || near(h, 0.08))
      const lintel = near(w, 0.09) && near(h, 0.28)
      const panel = near(w, 0.07) && h >= 0.34 && h <= 3.5
      if (!rail && !lintel && !panel) continue
      const ids = new Set()
      for (const f of b.faces) for (let k = 0; k < 3; k++) ids.add(g.index.getX(f + k))
      for (const id of ids) {
        if (rail) p.setX(id, p.getX(id) - Math.sign(p.getX(id) - b.mid[0]) * 0.003)
        if (lintel || panel) p.setY(id, p.getY(id) - Math.sign(p.getY(id) - b.mid[1]) * 0.003)
        // Housings hide the ends of each tenon behind the upright.
        if (lintel) p.setZ(id, p.getZ(id) - Math.sign(p.getZ(id) - b.mid[2]) * 0.009)
      }
    }
    p.needsUpdate = true
  }
  const casks = body.children.filter((o) => o.userData.cooperage)
  function install(k, name, at, radius, parent = body) {
    const group = new T.Group()
    group.name = name
    for (const [type, g] of k.finish()) {
      const o = new T.Mesh(g, M[type])
      o.name = name + ' ' + type
      o.receiveShadow = true
      o.castShadow = type !== 'flame'
      group.add(o)
    }
    parent.add(group)
    if (radius) groups.push([group, V(...at), radius * radius])
    return group
  }
  const region = (x, y, z, w, h, d) =>
    new T.Box3(V(x - w / 2, y - h / 2, z - d / 2), V(x + w / 2, y + h / 2, z + d / 2))
  function fit(k, name, pivot, axis, amount, box) {
    const object = install(k, name, null, 0)
    const start = V(...pivot)
    const o = {
      object,
      name,
      amount,
      goal: 0,
      t: 0,
      box,
      inv: new T.Matrix4(),
      pose(t) {
        object.position.copy(start)
        if (axis === 'slide') object.position.z += amount * t
        else object.rotation[axis] = amount * t
        object.updateMatrix()
        this.inv.copy(object.matrix).invert()
      },
    }
    o.pose(0)
    o.rest = o.inv.clone()
    moving.push(o)
  }
  // Remove both original solids. Preserve side handgrips. New sides, interior
  // and lid use the measured centre and height of each individual export.
  const lids = []
  replaceParts(timber, components(timber), (b) => {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    if (!near(Math.abs(z), 3) || (!near(x, -13.35) && !near(x, -15.45))) return false
    if (near(w, 0.84) && near(h, 0.06)) {
      lids.push(b)
      return true
    }
    return near(w, 0.8) && near(h, 0.404)
  })
  const store = kit(0.035),
    { box, loop, rod, turn } = store
  for (const b of lids) {
    const [x, , z] = b.mid,
      s = -Math.sign(z),
      y = b.lo[1]
    box(x, y - 0.382, z, 0.8, 0.045, 0.45, oak)
    for (const e of [-1, 1]) {
      box(x + e * 0.382, y - 0.18, z, 0.036, 0.362, 0.445, dark)
      box(x, y - 0.18, z + e * 0.209, 0.734, 0.362, 0.034, oak)
      for (let j = 0; j < 4; j++)
        box(x + e * 0.376, y - 0.042 - j * 0.083, z - s * 0.224, 0.044, 0.04, 0.006, elm)
      box(x + e * 0.273, y - 0.181, z - s * 0.228, 0.039, 0.353, 0.008, iron, 'metal')
      for (const dy of [0.031, 0.322])
        rod(
          [
            [x + e * 0.273, y - dy, z - s * 0.227],
            [x + e * 0.273, y - dy, z - s * 0.239],
          ],
          0.009,
          brass
        )
    }
    box(x, y - 0.049, z - s * 0.231, 0.063, 0.088, 0.011, brass, 'metal')
    box(x, y - 0.042, z - s * 0.239, 0.011, 0.029, 0.004, iron, 'metal')
    for (let j = 0; j < 4; j++) {
      const X = x - 0.257 + 0.17 * j
      for (let i = 0; i < 4; i++)
        box(X, y - 0.322 + i * 0.062, z, 0.156, 0.062, 0.333, i === 3 && j % 2 ? bone : linen, 'cloth', 0.021)
      box(X, y - 0.102, z, 0.022, 0.007, 0.333, oak, 'cloth')
    }
    const lid = kit(0.047)
    lid.box(0, 0.03, -s * 0.228, 0.84, 0.059, 0.49, dark)
    lid.box(0, 0.059, -s * 0.228, 0.78, 0.009, 0.42, oak)
    for (const e of [-1, 1]) {
      lid.box(e * 0.273, 0.063, -s * 0.228, 0.042, 0.01, 0.466, iron, 'metal')
      lid.rod(
        [
          [e * 0.273 - 0.037, 0, 0],
          [e * 0.273 + 0.037, 0, 0],
        ],
        0.012,
        brass
      )
      for (const d of [0.019, 0.412])
        lid.rod(
          [
            [e * 0.273, 0.06, -s * d],
            [e * 0.273, 0.073, -s * d],
          ],
          0.007,
          brass
        )
    }
    fit(
      lid,
      'sea chest',
      [x, y, z + s * 0.228],
      'x',
      s * 1.43,
      region(0, 0.034, -s * 0.228, 0.84, 0.075, 0.49)
    )
  }
  stats.chests = lids.length
  // Linen, tourniquet tapes and a pair of sprung forceps in the clear end of the table.
  for (let i = 0; i < 3; i++)
    box(-15.753, -0.7847 + i * 0.032, -0.249, 0.26, 0.032, 0.238, linen, 'cloth', 0.012)
  for (const s of [-1, 1]) {
    const z = -0.249 + 0.019 * s
    rod(
      [
        [-15.833, -0.684, z],
        [-15.76, -0.684, -0.249],
        [-15.693, -0.684, -0.249 + 0.008 * s],
        [-15.666, -0.681, -0.249 + 0.003 * s],
      ],
      0.004,
      steel
    )
    loop(-15.851, -0.684, z, 0.018, 0.003, steel, 'y')
  }
  turn(
    -15.759,
    -0.686,
    -0.249,
    [
      [0.004, 0],
      [0.005, 0.009],
      [0, 0.009],
    ],
    brass
  )
  install(store, 'Sick berth', [-14.5, -0.9, 0], 24)
  const shop = kit(0.152)
  tools(shop)
  fixtures.push(region(-1.4, 6.54, 3.765, 1.89, 0.896, 0.125))
  for (const s of [-1, 1]) fixtures.push(region(-1.405 + s * 0.912, 6.54, 3.55, 0.064, 0.897, 0.378))
  // Small fitted cupboard on the existing shelf. Slide the shallow top drawer clear of the door.
  const cx = -1.802
  for (const s of [-1, 1]) shop.box(cx + 0.319 * s, 5.764, 3.479, 0.031, 0.484, 0.447, dark)
  shop.box(cx, 5.765, 3.686, 0.61, 0.476, 0.022, oak)
  for (const y of [5.538, 5.837, 5.986]) shop.box(cx, y, 3.47, 0.617, 0.03, 0.427, oak)
  for (let i = 0; i < 6; i++) {
    const x = cx - 0.244 + i * 0.097
    shop.turn(
      x,
      5.553,
      3.377,
      [
        [0, 0],
        [0.032, 0],
        [0.041, 0.012],
        [0.041, 0.119],
        [0.035, 0.137],
        [0.035, 0.182],
        [0, 0.182],
      ],
      i % 2 ? elm : dark,
      'wood'
    )
    shop.loop(x, 5.704, 3.377, 0.035, 0.003, brass, 'y')
  }
  const door = kit(0.116)
  door.box(0.3, 0, 0, 0.6, 0.26, 0.027, dark)
  door.box(0.295, 0, -0.015, 0.511, 0.194, 0.018, oak)
  for (const y of [-0.098, 0.098]) door.box(0.026, y, -0.018, 0.055, 0.027, 0.011, brass, 'metal')
  door.rod(
    [
      [0.54, 0.02, -0.022],
      [0.54, 0.02, -0.045],
    ],
    0.009,
    brass
  )
  door.loop(0.54, -0.009, -0.044, 0.03, 0.004)
  fit(door, 'tool cupboard', [cx - 0.3, 5.688, 3.248], 'y', 1.41, region(0.3, 0, -0.017, 0.603, 0.268, 0.063))
  const drawer = kit(0.131)
  drawer.box(0, 0, 0, 0.596, 0.112, 0.027, dark)
  drawer.box(0, -0.041, 0.193, 0.561, 0.019, 0.367, elm)
  for (const s of [-1, 1]) {
    drawer.box(0.284 * s, 0, 0.198, 0.02, 0.092, 0.377, oak)
    drawer.loop(0.16 * s, -0.008, -0.031, 0.021, 0.004)
    drawer.rod(
      [
        [0.16 * s, 0.013, -0.014],
        [0.16 * s, 0.013, -0.034],
      ],
      0.008,
      brass
    )
  }
  drawer.box(0, 0, 0.383, 0.564, 0.09, 0.018, oak)
  for (let i = 0; i < 9; i++) {
    const X = -0.226 + 0.056 * i
    drawer.rod(
      [
        [X, -0.018, 0.069],
        [X, -0.018, 0.181],
      ],
      0.014,
      i % 2 ? dark : oak,
      'wood'
    )
    drawer.rod(
      [
        [X, -0.018, 0.179],
        [X, -0.018, 0.315],
      ],
      0.005,
      steel
    )
  }
  fit(drawer, 'tool drawer', [cx, 5.911, 3.239], 'slide', -0.322, region(0, 0, 0.174, 0.597, 0.114, 0.436))
  install(shop, 'Joinery', [-1.4, 6.4, 3.5], 29)
  // Replace the simple conical bowls on the two galley tables.
  let count = 0
  replaceParts(metal, components(metal), (b) => {
    const [x, y, z] = b.mid
    if (near(Math.abs(z), 3.1) && near(y, 4.292) && near(b.size[0], 0.26) && within(x, 18.97, 19.72)) {
      count++
      return true
    }
    return false
  })
  stats.coppers = count
  const cook = kit(0.14)
  galley(cook)
  install(cook, 'Coppers', [17.9, 4.15, 0], 27)
  const tmp = V()
  function contains(x, y, z) {
    if (
      !(
        (y > 5.1 && y < 7.2 && x > -2.7 && x < -0.15 && z > 2.25 && z < 4.1) ||
        (y > -1.68 && y < -0.53 && x > -16.1 && x < -12.7 && Math.abs(z) > 2.46)
      )
    )
      return false
    if (fixtures.some((b) => b.containsPoint(tmp.set(x, y, z)))) return true
    for (const o of moving) if (o.box.containsPoint(tmp.set(x, y, z).applyMatrix4(o.inv))) return true
    return false
  }
  return {
    stats,
    moving,
    contains,
    pick(r, prior = { distance: Infinity }) {
      for (const o of moving) {
        const cast = (inv) => {
          const ray = r.clone().applyMatrix4(inv)
          return ray.intersectBox(o.box, tmp) ? tmp.distanceTo(ray.origin) : Infinity
        }
        const distance = Math.min(cast(o.inv), o.goal ? cast(o.rest) : Infinity)
        if (distance < prior.distance)
          prior = { distance, t: (o.goal ? 'Close ' : 'Open ') + o.name, f: () => (o.goal = 1 - o.goal) }
      }
      return prior
    },
    tick(dt, walker, props) {
      for (const o of moving) {
        if (o.t === o.goal) continue
        const p = walker.p
        const n = Math.max(1, Math.ceil(dt * 65))
        for (let j = 0; j < n; j++) {
          const next = o.t + T.MathUtils.clamp(o.goal - o.t, (-dt * 1.36) / n, (dt * 1.36) / n)
          o.pose(next * next * (3 - 2 * next))
          const nearPlayer = [0.23, 0.44, 0.66, 0.84, 1.03, 1.24, 1.42].some(
            (y) =>
              y <= walker.eye + 0.1 &&
              o.box.distanceToPoint(tmp.set(p.x, p.y + y, p.z).applyMatrix4(o.inv)) < 0.18
          )
          if (
            nearPlayer ||
            props.some(
              (q) => o.box.distanceToPoint(tmp.copy(q.group.position).applyMatrix4(o.inv)) < q.half.length()
            )
          ) {
            o.pose(o.t * o.t * (3 - 2 * o.t))
            break
          }
          o.t = next
        }
      }
    },
    step(camera, cut) {
      const p = body.worldToLocal(camera.getWorldPosition(tmp))
      // Hide only when the full projected bounds pass through a closed deck patch.
      // Include the range of deck camber and sheer in the projection. Cutaways bypass it.
      let hidden = 0
      const blocked = (x, y, z, rx, ry, rz) => {
        if (cut) return false
        for (const h of [-1.75, 0.62, 2.9, 5.1, 7.25]) {
          const low = h - 0.05,
            high = h + (h < 0 ? 0.22 : 1.52)
          if (!((p.y > high && y + ry < low) || (p.y < low && y - ry > high))) continue
          let a = Infinity,
            b = -Infinity,
            c = Infinity,
            d = -Infinity
          for (const H of [low, high])
            for (const Y of [y - ry, y + ry]) {
              const u = (H - p.y) / (Y - p.y),
                X = p.x + u * (x - p.x),
                Z = p.z + u * (z - p.z)
              a = Math.min(a, X - u * rx)
              b = Math.max(b, X + u * rx)
              c = Math.min(c, Z - u * rz)
              d = Math.max(d, Z + u * rz)
            }
          if (a < -24 || b > 21 || c < -4.4 || d > 4.4) continue
          if (a < -6.78 && b > -9.75 && c < 1.32 && d > -1.32) continue
          if (a < 15.46 && b > 12.48 && c < 1.32 && d > -1.32) continue
          if (a < 7.64 && b > 3.6 && c < 1.6 && d > -1.6) continue
          if (h === 7.25 && b > 0 && a < 13) continue
          hidden++
          return true
        }
        return false
      }
      this.visibility?.(camera, p, cut, blocked)
      stats.guns = guns.cull?.(p, blocked, camera, body)
      for (const mesh of casks) mesh.userData.cull?.(p, blocked, camera)
      stats.occluded = hidden
      stats.closeCasks = casks.filter((o) => o.userData.cull).reduce((n, o) => n + o.count, 0)
      for (const [group, c, r] of groups) group.visible = p.distanceToSquared(c) < r
    },
  }
}
