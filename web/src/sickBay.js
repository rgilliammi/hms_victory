import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { components, replaceParts } from './components.js'

// scripts/clutter.py, galley_sick: retain the fittings and their station.
// The 1808 Regulations, sick berth XI and XIII, mention separate bedding,
// clothing and bedside utensils. The finishes and folds are interpretations.
const V = (...a) => new T.Vector3(...a)
const leather = [0.032, 0.023, 0.017],
  welt = [0.054, 0.032, 0.018],
  sole = [0.019, 0.014, 0.011],
  oak = [0.278, 0.157, 0.071],
  horn = [0.317, 0.174, 0.064],
  alloy = [0.417, 0.267, 0.104]
const near = (a, b, tol = 0.003) => Math.abs(a - b) < tol
const turn = (profile, n = 24) =>
  new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    n
  )
const rounded = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 1, r)

// Folds, shoe soles and leg ends all meet the deck camber and sheer.
function floor(g, deckY) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + deckY(p.getX(i), 5.1, p.getZ(i)))
  return g
}

function shoes(parts, remove, deckY, add) {
  let count = 0
  const black = parts.paint.filter((b) => near(b.r, 0.1414) && near(b.mid[2], 2.65, 0.095) && b.mid[1] < 5.9)
  const collars = black.filter((b) => near(b.size[1], 0.045) && near(b.size[0], 0.089))
  const buckles = parts.metal.filter(
    (b) => near(b.r, 0.866) && near(b.size[1], 0.005) && b.faces.length === 12
  )
  for (const body of black.filter((b) => near(b.size[1], 0.07) && b.faces.length === 120)) {
    const [x, y, z] = body.mid
    const at = (b, r) => near(Math.hypot(b.mid[0] - x, b.mid[2] - z), r)
    // contacts() seats uppers and heels independently, leaving metal in
    // place. Identify the complete shoe by its plan and component topology.
    const collar = collars.find((b) => at(b, 0.06) && b.faces.length === 76 && near(b.mid[1], y, 0.03))
    const buckle = buckles.find((b) => at(b, 0.02) && near(b.mid[1] - y, 0.038, 0.014))
    if (!collar || !buckle) continue
    remove.add(body).add(collar).add(buckle)
    // Recover the direction from the heel. Don't straighten all three pairs.
    const angle = Math.atan2(collar.mid[2] - z, x - collar.mid[0])
    const set = (g, c, type = 'paint') =>
      add(
        type,
        floor(g.rotateY(angle).translate(x, 0, z), deckY),
        c,
        type === 'metal' ? 0.34 : 0.524,
        0.066,
        type === 'metal' ? 0.53 : 0
      )
    const leatherWork = (rows, c) => {
      const n = 24,
        g = new T.PlaneGeometry(1, 1, n, rows.length - 1),
        p = g.attributes.position
      for (let j = 0; j < rows.length; j++) {
        const [offset, length, width, h, slope] = rows[j]
        for (let i = 0; i <= n; i++) {
          const t = (2 * Math.PI * i) / n,
            u = Math.cos(t)
          const breadth = width * Math.sin(t) * (1 + 0.05 * u + 0.42 * u * u)
          p.setXYZ(j * (n + 1) + i, offset + u * length, h + slope * u, breadth)
        }
      }
      g.computeVertexNormals()
      set(g, c)
    }
    leatherWork(
      [
        [0, 0.124, 0.045, -0.001, 0],
        [0, 0.129, 0.047, 0.002, 0],
        [0, 0.129, 0.047, 0.009, 0],
        [0, 0.124, 0.045, 0.013, 0],
      ],
      welt
    )
    leatherWork(
      [
        [0, 0.124, 0.045, 0.012, 0],
        [0, 0.125, 0.045, 0.028, -0.004],
        [-0.004, 0.118, 0.044, 0.045, -0.006],
        [-0.011, 0.11, 0.043, 0.056, -0.013],
        [-0.033, 0.084, 0.041, 0.064, -0.012],
        [-0.048, 0.065, 0.036, 0.072, 0.005],
        [-0.061, 0.051, 0.033, 0.074, 0.009],
        [-0.061, 0.048, 0.029, 0.073, 0.009],
      ],
      leather
    )
    leatherWork(
      [
        [-0.061, 0.048, 0.029, 0.073, 0.009],
        [-0.061, 0.045, 0.027, 0.016, 0],
      ],
      sole
    )
    set(new T.CylinderGeometry(0.033, 0.033, 0.012, 20).scale(1.64, 1, 1).translate(-0.061, 0.012, 0), welt)
    // Pierced instep buckle and a flattened leather strap in place of
    // the white solid in the export. The tang runs through the opening.
    function strap(g, c, x, y, z) {
      set(g.translate(x, y, z).rotateZ(-0.395).translate(0.015, 0.08, 0), c, c === alloy ? 'metal' : 'paint')
    }
    strap(rounded(0.033, 0.01, 0.047, 0.004), welt, 0, -0.006, 0)
    for (const s of [-1, 1]) {
      strap(rounded(0.004, 0.004, 0.035, 0.0015), alloy, 0.013 * s, 0, 0)
      strap(rounded(0.026, 0.004, 0.004, 0.0015), alloy, 0, 0, 0.016 * s)
    }
    strap(rounded(0.003, 0.003, 0.034, 0.001), alloy, 0.002, 0.001, 0)
    count++
  }
  return count
}

function folded(parts, remove, deckY, add) {
  let layers = 0
  for (const [z0, count] of [
    [3, 5],
    [3.5, 4],
  ]) {
    const stack = parts.cloth
      .filter(
        ({ mid: [x, , z], size: [w, h, d] }) =>
          near(x, 15.75, 0.02) &&
          near(z, z0, 0.02) &&
          near(w, 0.427, 0.012) &&
          near(h, 0.048, 0.009) &&
          near(d, 0.314, 0.013)
      )
      .sort((a, b) => a.mid[1] - b.mid[1])
    if (stack.length !== count) continue
    for (const [i, b] of stack.entries()) {
      const [x, , z] = b.mid,
        a = Math.sin(i * 4.12 + z0 * 17) * 0.046
      const c = [b.r ** 2, b.g ** 2, b.b ** 2]
      const present = (g, k) => {
        const p = g.attributes.position
        for (let j = 0; j < p.count; j++) {
          const u = p.getX(j),
            v = p.getZ(j),
            y = p.getY(j)
          const curl = 0.0032 * Math.sin(u * 36 + z0 * 9) * Math.cos(v * 25)
          p.setY(j, y + 0.045 * i + Math.min(1, i + y / 0.032) * curl)
          p.setX(j, u + 0.004 * Math.sin(12 * v + i * 4))
        }
        add(
          'cloth',
          floor(g.rotateY(a).translate(x, 0, z), deckY),
          c.map((v) => v * k),
          0.72,
          0.062
        )
      }
      // The two thin leaves turn back on one edge. Offset the free edge
      // and carry the same warp through each fold so the layers touch.
      present(new RoundedBoxGeometry(0.413, 0.0255, 0.292, 2, 0.011).translate(0, 0.0117, 0), 0.87)
      present(
        new RoundedBoxGeometry(0.408, 0.025, 0.289, 2, 0.011).translate(-0.003, 0.034, 0.003 * Math.sin(i)),
        1
      )
      present(rounded(0.032, 0.037, 0.276, 0.015).translate(-0.194, 0.0225, 0), 0.98)
      layers++
      remove.add(b)
    }
  }
  return layers
}

function stool(seat, legs, deckY, add) {
  const [x, , z] = seat.mid,
    y = seat.hi[1]
  const timber = (g) => add('wood', g, oak, 0.51, 0.079)
  timber(
    turn(
      [
        [0, -0.04],
        [0.159, -0.04],
        [0.168, -0.037],
        [0.171, -0.033],
        [0.175, -0.008],
        [0.174, -0.004],
        [0.17, 0],
        [0, 0],
      ],
      40
    ).translate(x, y, z)
  )
  for (const leg of legs) {
    const dir = V(leg.mid[0] - x, 0, leg.mid[2] - z).normalize()
    const heel = V(x, 0, z).addScaledVector(dir, 0.17)
    heel.y = deckY(heel.x, 5.1, heel.z) - 0.002
    const socket = V(x, y - 0.02, z).addScaledVector(dir, 0.1)
    const axis = socket.sub(heel),
      h = axis.length()
    const g = turn(
      [
        [0, 0],
        [0.017, 0],
        [0.019, 0.004],
        [0.019, 0.022],
        [0.016, 0.041],
        [0.015, 0.07],
        [0.018, h - 0.078],
        [0.022, h - 0.059],
        [0.021, h - 0.05],
        [0.019, h - 0.047],
        [0.023, h - 0.042],
        [0.023, h],
      ],
      12
    )
    timber(
      g
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()))
        .translate(...heel.toArray())
    )
  }
}

function broth(seat, add) {
  const [x, , z] = seat.mid,
    y = seat.hi[1]
  const pewter = [0.295, 0.287, 0.252]
  const set = (g) => add('metal', g.translate(x, y, z), pewter, 0.316, 0.093, 0.65)
  set(
    turn(
      [
        [0, 0.004],
        [0.033, 0.004],
        [0.036, 0],
        [0.043, 0],
        [0.044, 0.005],
        [0.058, 0.011],
        [0.07, 0.02],
        [0.081, 0.037],
        [0.088, 0.058],
        [0.089, 0.069],
        [0.085, 0.069],
        [0.084, 0.058],
        [0.077, 0.037],
        [0.066, 0.021],
        [0.052, 0.013],
        [0, 0.01],
      ],
      48
    )
  )
  set(new T.TorusGeometry(0.087, 0.0025, 7, 48).rotateX(Math.PI / 2).translate(0, 0.069, 0))
  add(
    'paint',
    turn(
      [
        [0.084, 0.054],
        [0.08, 0.052],
        [0, 0.052],
      ],
      44
    ).translate(x, y, z),
    [0.173, 0.082, 0.023],
    0.225,
    0.081
  )
  // Keep the spoon on the stool instead of passing the handle through the bowl.
  const place = (g) => add('paint', g.translate(x, y, z - 0.119), horn, 0.39, 0.08)
  place(
    turn(
      [
        [0, 0],
        [0.012, 0.001],
        [0.017, 0.006],
        [0.018, 0.009],
        [0.016, 0.009],
        [0.012, 0.004],
        [0, 0.002],
      ],
      20
    )
      .scale(1.5, 1, 1)
      .translate(0.058, 0, 0)
  )
  place(rounded(0.128, 0.005, 0.011, 0.0024).rotateZ(0.044).translate(-0.026, 0.0053, 0))
}

export function sickBay({ node, M, deckY, add }) {
  const remove = new Set(),
    parts = {},
    source = {}
  for (const type of ['paint', 'metal', 'cloth', 'wood']) {
    const g = node.Static_inside.children.find((o) => o.material === M[type])?.geometry
    if (!g?.index) continue
    const p = g.attributes.position
    source[type] = g
    parts[type] = components(
      g,
      (_r, _g, _b, i) =>
        Math.abs(p.getX(i) - 19.3) < 3.94 &&
        Math.abs(p.getY(i) - 5.9) < 0.55 &&
        Math.abs(p.getZ(i) - 3) < 0.75
    )
  }
  const stats = { shoes: 0, layers: 0, stools: 0, bowls: 0 }
  if (!parts.paint || !parts.metal || !parts.wood || !parts.cloth) return stats
  stats.shoes = shoes(parts, remove, deckY, add)
  stats.layers = folded(parts, remove, deckY, add)
  for (const x of [18.45, 20.65, 22.85]) {
    const seat = parts.wood.find(
      (b) => near(b.mid[0], x) && near(b.mid[2], 2.75) && near(b.size[1], 0.04) && near(b.size[0], 0.35)
    )
    if (!seat) continue
    const legs = parts.wood.filter(
      (b) =>
        near(Math.hypot(b.mid[0] - x, b.mid[2] - 2.75), 0.135) &&
        b.faces.length === 20 &&
        near(b.hi[1], seat.mid[1], 0.01)
    )
    if (legs.length === 3) {
      stool(seat, legs, deckY, add)
      remove.add(seat)
      for (const leg of legs) remove.add(leg)
      stats.stools++
    }
    if (x !== 18.45) continue
    const bowl = parts.metal.find((b) => near(b.mid[0], x) && near(b.mid[2], 2.75) && near(b.size[0], 0.18))
    const soup = parts.paint.find((b) => near(b.mid[0], x) && near(b.mid[2], 2.75) && near(b.size[0], 0.158))
    const spoon = parts.paint.filter(
      (b) => near(b.r, 0.7071) && near(b.mid[2], 2.7) && near(b.mid[0], 18.5, 0.06)
    )
    if (!bowl || !soup || spoon.length !== 2) continue
    remove.add(bowl).add(soup)
    for (const b of spoon) remove.add(b)
    broth(seat, add)
    stats.bowls++
  }
  for (const [type, g] of Object.entries(source)) replaceParts(g, parts[type], (b) => remove.has(b))
  return stats
}
