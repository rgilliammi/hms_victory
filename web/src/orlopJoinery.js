import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import { deskCentre, deskSurface } from './cockpitDesk.js'

// The camera surveys show the construction of the fittings. Their sizes,
// tool selection and colours here are interpretations, registered to the
// partitions and stores in the ship model. Keep the cockpit's blue-grey
// separate from the paler workshop paint. Neither finish is certain for 1805.
const blue = [0.31, 0.386, 0.421]
const light = [0.367, 0.445, 0.464]
const wash = [0.518, 0.521, 0.455]
const white = [0.593, 0.589, 0.522]
const tar = [0.022, 0.021, 0.018]
const iron = [0.068, 0.061, 0.051]
const bright = [0.146, 0.129, 0.106]
const oak = [0.255, 0.133, 0.055]
const worn = [0.354, 0.212, 0.109]
const V = (x, y, z) => new T.Vector3(x, y, z)
const box = (x, y, z, w, h, d) => new T.BoxGeometry(w, h, d).translate(x, y, z)
const near = (a, b) => Math.abs(a - b) < 0.003
const tone = (c, v) => c.map((n) => n * v)
const turn = (profile, steps = 10) =>
  new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    steps
  )
function pin(a, b, r, n = 8) {
  const axis = b.clone().sub(a)
  const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.clone().normalize())
  return new T.CylinderGeometry(r, r, axis.length(), n)
    .applyQuaternion(q)
    .translate(...axis.multiplyScalar(0.5).add(a))
}

// A fixed screen and a shut leaf to each berth. Leave the original posts
// and rails behind them. The openings pass through the entire partition.
const centre = (i) => -19.875 + i * 1.05
const sill = 1,
  head = 1.82
export function openCockpit(painted) {
  const panels = components(painted, (r, g) => near(r, 0.7874) && near(g, 0.755))
  let fixed = 0,
    doors = 0
  replaceParts(painted, panels, ({ mid: [x, y, z], size: [w, h, d] }) => {
    const i = Math.round((x - centre(0)) / 1.05)
    if (
      i < 0 ||
      i > 7 ||
      !near(x, centre(i)) ||
      !near(Math.abs(z), 2.6) ||
      Math.abs(y) > 0.55 ||
      !near(w, 1.05) ||
      !near(d, 0.06) ||
      h < 2.1
    )
      return false
    if (i % 2) doors++
    else fixed++
    return true
  })
  if (fixed !== 8 || doors !== 8) throw Error('Check orlop berth fronts')
  return fixed
}

// A full turned section instead of a flat carved blade. The fixed lights
// retain the original centre bar, pitch and clear inspection sightlines.
export function cockpitBars(side, deckY, part) {
  const H = head - sill
  const baluster = turn(
    [
      [0.023, -0.009],
      [0.023, 0.046],
      [0.026, 0.05],
      [0.026, 0.061],
      [0.017, 0.068],
      [0.015, 0.091],
      [0.022, 0.159],
      [0.021, 0.216],
      [0.015, 0.33],
      [0.013, H - 0.156],
      [0.015, H - 0.124],
      [0.023, H - 0.098],
      [0.023, H - 0.082],
      [0.018, H - 0.072],
      [0.018, H - 0.058],
      [0.025, H - 0.054],
      [0.025, H - 0.044],
      [0.021, H - 0.04],
      [0.021, H + 0.009],
    ],
    8
  )
  for (let i = 0; i < 8; i++) {
    const x = centre(i),
      z = side * 2.54
    const y = deckY(x, -1.75, z)
    const count = i % 2 ? 4 : 5
    for (let j = -count; j <= count; j++)
      part(
        baluster.clone().translate(x + j * (i % 2 ? 0.073 : 0.067), y + sill, side * 2.501),
        tar,
        'paint',
        0.03
      )
  }
  return 4
}

function cockpit(add, deckY, stats) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = centre(i),
        z = s * 2.54,
        y = deckY(x, -1.75, z)
      const door = i % 2 === 1
      const half = door ? 0.348 : 0.39
      const w = door ? 0.908 : 0.977
      const paint = (u, h, a, b, c, depth = 0.105, plane = 2.568) =>
        add('paint', box(x + u, y + h, s * plane, a, b, depth), c, 0.51, 0.045)
      // Horizontal boards set into the stiles below and above the light.
      for (let k = 0; k < 4; k++)
        paint(0, 0.114 + 0.218 * k, w, 0.215, tone(blue, 0.99 + 0.025 * Math.cos(k * 9 + i)))
      paint(0, 0.065, w, 0.113, tar, 0.124)
      paint(0, 0.932, w, 0.137, light, 0.144, 2.552)
      paint(0, 1.89, w, 0.141, light, 0.144, 2.552)
      for (const k of [-1, 1])
        paint((k * (w / 2 + half)) / 2, (head + sill) / 2, w / 2 - half, head - sill, blue, 0.122, 2.551)
      for (const h of [sill - 0.018, head + 0.018]) paint(0, h, half * 2 + 0.029, 0.035, blue, 0.155, 2.548)
      // The crown of the lower gun deck rises aft. Close up to its
      // underside without carrying a square cap through the deck planks.
      const cap = Math.min(deckY(x + 0.527, 0.62, z), deckY(x - 0.527, 0.62, z)) - y - 0.042
      const rows = Math.ceil((cap - 1.95) / 0.226)
      const height = (cap - 1.95) / rows
      for (let k = 0; k < rows; k++) paint(0, 1.95 + (k + 0.5) * height, 1.049, height - 0.003, blue)
      if (door) {
        // The leaf is shut. Shallow L straps, clenched pins and a sliding
        // bolt on the passage side keep the full width of the cockpit.
        const ironwork = (g, c = iron) => add('metal', g, c, 0.48, 0.045, 0.54)
        const p = (u, h, a) => V(x + u, y + h, s * a)
        const strap = (u, h, a, b, plane, d) => ironwork(box(...p(u, h, plane), a, b, d))
        for (const dir of [-1, 1]) {
          const h = dir < 0 ? 0.176 : 1.861
          strap(0.423, h - 0.057 * dir, 0.035, 0.157, 2.487, 0.062)
          strap(0.342, h, 0.232, 0.041, 2.472, 0.034)
          ironwork(pin(p(0.453, h - 0.046, 2.452), p(0.453, h + 0.046, 2.452), 0.012))
          for (const u of [0.255, 0.344, 0.421]) ironwork(pin(p(u, h, 2.458), p(u, h, 2.45), 0.007), bright)
        }
        strap(-0.368, 0.905, 0.144, 0.069, 2.474, 0.014)
        strap(-0.489, 0.905, 0.052, 0.063, 2.472, 0.031)
        for (const u of [-0.483, -0.418, -0.322]) strap(u, 0.905, 0.019, 0.041, 2.456, 0.022)
        ironwork(pin(p(-0.51, 0.905, 2.454), p(-0.281, 0.905, 2.454), 0.009), bright)
        ironwork(pin(p(-0.281, 0.905, 2.454), p(-0.281, 0.843, 2.454), 0.009))
        stats.leaves++
      }
      for (const k of i === 0 ? [-1, 1] : [1]) {
        const u = k * 0.525
        paint(u, cap / 2, 0.134, cap, light, 0.117, 2.554)
        paint(u, 0.065, 0.139, 0.119, tar, 0.135, 2.554)
      }
    }
  }
}

// A plank is swept along its grain. A 2 mm eased arris on each face
// catches the lantern light. The centre stays solid between courses.
function plank(length, h, depth) {
  const a = depth / 2,
    b = h / 2,
    r = 0.0025
  const section = new T.Shape(
    [
      [-a + r, -b],
      [a - r, -b],
      [a, -b + r],
      [a, b - r],
      [a - r, b],
      [-a + r, b],
      [-a, b - r],
      [-a, -b + r],
    ].map(([u, v]) => new T.Vector2(u, v))
  )
  return new T.ExtrudeGeometry(section, { depth: length, bevelEnabled: false }).translate(0, 0, -length / 2)
}

function forwardScreens(wood, painted, deckY, add, stats) {
  const forward = (g, red) => {
    const p = g.attributes.position
    return components(
      g,
      (r, _g, _b, i) =>
        near(r, red) && p.getX(i) > 15.45 && p.getX(i) < 20.6 && p.getY(i) > -1.85 && p.getY(i) < 1.4
    )
  }
  const panels = forward(wood, 0.4899)
  replaceParts(wood, panels, (b) => {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    const cross = near(x, 15.6) && (near(w, 0.07) || near(w, 0.09)) && d > 0.9
    const lengthwise = near(z, 0) && near(d, 0.06) && near(w, 1.15) && h > 2.4
    if (!cross && !lengthwise) return false
    const header = near(h, 0.28)
    if (!header && h < 2.4) return false
    const length = cross ? d : w
    const courses = header ? 1 : Math.round(h / 0.218)
    for (let j = 0; j < courses; j++) {
      const g = plank(length, h / courses, header ? 0.09 : cross ? 0.07 : 0.06)
      if (!cross) g.rotateY(Math.PI / 2)
      const p = g.attributes.position
      for (let k = 0; k < p.count; k++) {
        const X = x + p.getX(k),
          Z = z + p.getZ(k)
        const lo = deckY(X, -1.75, Z) - 0.002
        const hi = deckY(X, 0.62, Z) - 0.042
        const t = (j + 0.5) / courses + p.getY(k) / h
        p.setXYZ(k, X, header ? y + p.getY(k) : lo + (hi - lo) * t, Z)
      }
      g.computeVertexNormals()
      // The paint shader takes negative roughness as a transverse grain
      // flag, as on the beams. Every board's grain should follow its length.
      add(
        'paint',
        g,
        tone(wash, 0.974 + 0.042 * Math.cos(5.43 * j + x * 9 - z * 7)),
        cross ? -0.58 : 0.58,
        0.047
      )
      stats.boards++
    }
    if (!header) {
      const skirt = box(x, 0, z, cross ? 0.102 : w, 0.082, cross ? d : 0.094)
      const p = skirt.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + deckY(p.getX(i), -1.75, p.getZ(i)) + 0.041)
      add('paint', skirt, tar, 0.64, 0.031)
    }
    stats.screens++
    return true
  })
  // Keep the four doorway jambs and all their neighbours exactly where
  // the collision export places them. Retire only the ochre mid rails.
  const c = painted.attributes.color
  replaceParts(painted, forward(painted, 0.7211), (b) => {
    const [x, , z] = b.mid,
      [w, h, d] = b.size
    // passageWorks brings uprights 5 mm proud and sets the rails back
    // 3 mm per face. Recognise both stock and fitted sections.
    const cross = near(x, 15.6) && w > 0.097 && w < 0.133
    const lengthwise = near(z, 0) && d > 0.097 && d < 0.113 && (near(w, 1.15) || near(w, 0.08))
    if (!cross && !lengthwise) return false
    if ((near(h, 0.07) && cross) || (near(h, 0.06) && lengthwise)) return true
    const rgb = (near(h, 0.1) ? tar : white).map(Math.sqrt)
    for (const j of b.faces) for (let i = j; i < j + 3; i++) c.setXYZ(painted.index.getX(i), ...rgb)
    if (near(w, 0.13) && h > 2.4) stats.jambs++
    return false
  })
  c.needsUpdate = true
}

function racks(node, M, add, deckY, stats) {
  const deck = node.Static_inside.children.find((o) => o.material === M.deck).geometry
  const p = deck.attributes.position
  const shelves = components(
    deck,
    (_r, _g, _b, i) =>
      p.getX(i) > 16.24 &&
      p.getX(i) < 20.14 &&
      Math.abs(Math.abs(p.getZ(i)) - 2.9) < 0.31 &&
      p.getY(i) > -1.5 &&
      p.getY(i) < 0.3
  ).filter(
    ({ mid: [x, , z], size: [w, h, d] }) =>
      near(x, 18.2) && near(Math.abs(z), 2.9) && near(w, 3.8) && near(h, 0.035) && near(d, 0.6)
  )
  const wood = (g, c = oak) => add('wood', g, c, 0.56, 0.045)
  const metal = (g) => add('metal', g, iron, 0.39, 0.042, 0.54)
  for (const s of [-1, 1]) {
    const stack = shelves.filter((b) => s * b.mid[2] > 0).sort((a, b) => a.mid[1] - b.mid[1])
    if (stack.length !== 4) throw Error('Check orlop store shelves')
    const top = stack.at(-1).hi[1] + 0.107
    // Ends, feet and brackets fit within the rack footprint. The
    // shallow front lip lets the contents be lifted out for use.
    for (const x of [16.34, 20.06]) {
      for (const offset of [2.644, 3.156]) {
        const z = s * offset,
          floor = deckY(x, -1.75, z)
        wood(box(x, (floor + top) / 2, z, 0.072, top - floor, 0.072))
        wood(box(x, floor + 0.041, z, 0.079, 0.082, 0.079), worn)
      }
      for (const b of stack) {
        wood(box(x, b.lo[1] - 0.033, s * 2.9, 0.063, 0.067, 0.495), worn)
        const up = b.lo[1] - 0.062
        if (up - deckY(x, -1.75, 3.14) > 0.22) {
          const strut = box(0, 0, 0, 0.047, 0.046, 0.285).rotateX((s * Math.PI) / 4)
          wood(strut.translate(x, up - 0.094, s * 3.031))
        }
        metal(pin(V(x, b.mid[1], s * 2.614), V(x, b.mid[1], s * 2.602), 0.009))
      }
    }
    for (const b of stack) {
      for (const offset of [2.621, 3.179]) {
        const lip = plank(3.734, 0.054, 0.026).rotateY(Math.PI / 2)
        wood(lip.translate(18.2, b.hi[1] + 0.024, s * offset), worn)
      }
      stats.shelves++
    }
  }
  // Fit brass drop pulls and narrow cover strips to the actual square
  // wooden boxes, leaving the round cans and all rope bays untouched.
  const stock = node.Static_inside.children.find((o) => o.material === M.wood).geometry
  for (const b of components(stock, (r) => near(r, 0.4899))) {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    if (!near(Math.abs(z), 2.9) || x < 16.5 || x > 19.85 || !near(w, 0.3) || !near(h, 0.24) || !near(d, 0.4))
      continue
    const s = Math.sign(z)
    const face = s * (Math.abs(z) - d / 2)
    wood(box(x, y + 0.018, face, 0.277, 0.168, 0.018), tone(worn, 0.78 + 0.11 * Math.cos(x * 12 + y)))
    wood(box(x, y + 0.104, face, 0.299, 0.022, 0.027))
    for (const k of [-1, 1])
      metal(pin(V(x + k * 0.104, y + 0.104, face), V(x + k * 0.104, y + 0.104, face - s * 0.016), 0.006))
    const brass = (g) => add('metal', g, [0.395, 0.23, 0.073], 0.4, 0.047, 0.65)
    brass(pin(V(x, y + 0.046, face), V(x, y + 0.046, face - 0.026 * s), 0.012))
    brass(new T.TorusGeometry(0.022, 0.0034, 6, 16).translate(x, y + 0.024, face - 0.023 * s))
    stats.pulls++
  }
  // Retain the distinction between the wooden, lead and iron stock.
  // The original ten-sided vessels have no base and a single sharp rim.
  for (const { geometry: g, material } of node.Static_inside.children) {
    if (![M.paint, M.wood, M.metal].includes(material)) continue
    const p = g.attributes.position
    const cans = components(
      g,
      (_r, _g, _b, i) =>
        Math.abs(Math.abs(p.getZ(i)) - 2.9) < 0.16 &&
        p.getX(i) > 16.4 &&
        p.getX(i) < 19.96 &&
        p.getY(i) > -1.4 &&
        p.getY(i) < 0.52
    )
    replaceParts(g, cans, (b) => {
      const [x, , z] = b.mid,
        [w, h, d] = b.size
      if (
        b.faces.length !== 56 ||
        !near(w, 0.3) ||
        !near(d, 0.285) ||
        !near(h, 0.3) ||
        !near(Math.abs(z), 2.9)
      )
        return false
      const floor = shelves.find(
        (s) => Math.sign(s.mid[2]) === Math.sign(z) && Math.abs(s.hi[1] - b.lo[1]) < 0.005
      )?.hi[1]
      if (floor == null) return false
      const tint = [b.r * b.r, b.g * b.g, b.b * b.b]
      const vessel = new T.CylinderGeometry(0.15, 0.14, 0.299, 24).translate(x, floor + 0.1495, z)
      if (material === M.wood) wood(vessel, tint)
      else add('metal', vessel, tint, 0.51, 0.047, 0.47)
      for (const height of [0.037, 0.263]) {
        const radius = 0.14 + height / 30
        const hoop = turn(
          [
            [radius - 0.001, -0.009],
            [radius + 0.003, -0.007],
            [radius + 0.003, 0.007],
            [radius - 0.001, 0.009],
          ],
          24
        )
        add(
          'metal',
          hoop.translate(x, floor + height, z),
          material === M.wood ? iron : bright,
          0.43,
          0.047,
          0.6
        )
      }
      metal(new T.TorusGeometry(0.147, 0.005, 5, 24).rotateX(Math.PI / 2).translate(x, floor + 0.297, z))
      stats.vessels++
      return true
    })
  }
}

// A thin writing surface over the exported top closes the 10 mm gap below
// the movable mugs and volume. Lay out the existing eight cards and five
// biscuits with each layer in contact. The hands are conjectural.
function writingTable(add) {
  const fit = (g, c, t = 'paint') => add(t, g.translate(deskCentre, deskSurface, 0), c, 0.66, 0.047)
  for (let i = -1; i <= 1; i++)
    fit(box(0, -0.0053, i * 0.2666, 1.899, 0.0106, 0.2659), tone(oak, 1 + 0.06 * i), 'wood')
  const pip = [0.298, 0.018, 0.009]
  const card = (x, z, a, level, points) => {
    const lay = (g, c) => fit(g.rotateY(a).translate(x, 0.00064 * level, z), c)
    lay(box(0, 0.00032, 0, 0.059, 0.00064, 0.089), tone(white, 1 + 0.025 * level))
    for (const [u, v] of points)
      lay(
        new T.BoxGeometry(0.007, 0.00015, 0.007)
          .rotateY(Math.PI / 4)
          .scale(0.82, 1, 1.21)
          .translate(u, 0.0007, v),
        pip
      )
  }
  for (let i = 0; i < 4; i++) {
    card(0.063 + i * 0.012, 0.167 + i * 0.012, 0.12 + i * 0.18, i, [
      [0, 0],
      [-0.014, -0.026],
      [0.014, 0.026],
    ])
    card(-0.103 + i * 0.002, 0.28 - i * 0.012, -0.84 + i * 0.23, i, [
      [-0.014, -0.026],
      [0.014, 0.026],
      [-0.014, 0.026],
      [0.014, -0.026],
    ])
  }
  for (let i = 0; i < 5; i++) {
    const x = 0.153 + 0.007 * Math.sin(i * 4),
      z = -0.237 + 0.006 * Math.cos(i * 3)
    const colour = tone([0.466, 0.259, 0.099], 1 + 0.06 * Math.cos(3 * i))
    fit(
      turn(
        [
          [0.046, 0],
          [0.049, 0.004],
          [0.048, 0.009],
          [0.046, 0.012],
        ],
        18
      )
        .rotateY(i * 0.59)
        .translate(x, i * 0.012, z),
      colour
    )
    fit(
      new T.CylinderGeometry(0.046, 0.046, 0.012, 18, 1, false)
        .rotateY(i * 0.59)
        .translate(x, i * 0.012 + 0.006, z),
      colour
    )
    if (i === 4)
      for (let j = -2; j <= 2; j++)
        for (let k = -2; k <= 2; k++) {
          if (j * j + k * k > 5) continue
          fit(
            new T.CylinderGeometry(0.0016, 0.002, 0.0003, 6).translate(x + 0.015 * j, 0.0601, z + 0.015 * k),
            tone(oak, 0.39)
          )
        }
  }
}

// The forward workshop film at 15m15 shows both a heavy trestle bench
// and drawer storage. Condense these into the free bay between the posts.
function bench(wood, metal, deckY) {
  const top = deckY(18, -1.75, 0) + 0.825
  for (let i = 0; i < 3; i++) {
    wood(box(18.245, top - 0.035, -0.227 - i * 0.15, 1.407, 0.07, 0.149), tone(worn, 1 - 0.085 * i))
  }
  for (const x of [17.629, 18.852]) {
    for (const z of [-0.234, -0.526]) {
      const floor = deckY(x, -1.75, z)
      wood(box(x, (top - 0.07 + floor) / 2, z, 0.098, top - 0.07 - floor, 0.092))
      for (const h of [0.157, 0.655])
        wood(pin(V(x, floor + h, z - 0.05), V(x, floor + h, z - 0.044), 0.011), worn)
    }
    wood(box(x, top - 0.667, -0.38, 0.063, 0.083, 0.203))
  }
  wood(box(18.24, top - 0.671, -0.38, 1.235, 0.081, 0.069))
  wood(box(18.24, top - 0.148, -0.517, 1.126, 0.156, 0.052))
  // A small chest on the right end, below the suspended bowls.
  wood(box(18.62, top + 0.145, -0.35, 0.548, 0.29, 0.372), tone(oak, 0.72))
  wood(box(18.62, top + 0.302, -0.35, 0.566, 0.024, 0.396), worn)
  for (const x of [18.49, 18.75])
    for (let i = 0; i < 3; i++) {
      const y = top + 0.055 + i * 0.09
      wood(box(x, y, -0.546, 0.254, 0.084, 0.024), tone(worn, 0.86 + 0.06 * Math.sin(17 * x + i)))
      wood(
        turn(
          [
            [0.013, 0],
            [0.009, 0.013],
            [0.018, 0.022],
            [0.017, 0.031],
            [0.004, 0.036],
          ],
          12
        )
          .rotateX(-Math.PI / 2)
          .translate(x, y, -0.558),
        tone(oak, 0.62)
      )
    }
  for (let i = 0; i < 4; i++) {
    const x = 17.67 + i * 0.149,
      y = top + 0.019,
      z = -0.393 + 0.026 * Math.cos(i * 4)
    wood(
      turn(
        [
          [0.01, 0],
          [0.019, 0.009],
          [0.019, 0.082],
          [0.015, 0.106],
          [0.015, 0.13],
        ],
        10
      )
        .rotateX(-Math.PI / 2)
        .translate(x, y, z + 0.138),
      tone(oak, 1 + i * 0.12)
    )
    metal(pin(V(x, y, z + 0.025), V(x, y, z + 0.006), 0.017), bright)
    metal(pin(V(x, y, z + 0.007), V(x, y, z - 0.058), 0.006))
    metal(
      new T.BoxGeometry(0.017 + 0.006 * i, 0.007, 0.102).rotateX(-0.167).translate(x, y - 0.007, z - 0.096),
      bright
    )
  }
}

function tools(add, deckY, stats) {
  const wood = (g, c = oak) => add('wood', g, c, 0.54, 0.043)
  const metal = (g, c = iron) => add('metal', g, c, 0.45, 0.048, 0.56)
  const height = deckY(18, -1.75, 0) + 1.76
  bench(wood, metal, deckY)
  // Land the battens between the existing stiles and the black pillars at
  // x=17.4 and x=19.1. Keep the handle ends and the bowls in the same bays.
  for (const [a, b] of [
    [17.002, 17.295],
    [17.506, 18.051],
    [18.147, 18.994],
  ]) {
    wood(box((a + b) / 2, height, -0.047, b - a, 0.094, 0.039))
    for (const u of [a + 0.027, b - 0.027]) metal(pin(V(u, height, -0.063), V(u, height, -0.073), 0.009))
  }
  for (let i = 0; i < 3; i++) {
    const x = [17.15, 17.639, 17.914][i],
      y = height + 0.019,
      z = -0.114
    const length = 0.598 + 0.091 * (i === 1 ? 2 : i / 2)
    const handle = turn(
      [
        [0.015, -0.147],
        [0.021, -0.141],
        [0.023, -0.128],
        [0.018, -0.07],
        [0.02, 0],
        [0.018, 0.07],
        [0.023, 0.128],
        [0.021, 0.141],
        [0.015, 0.147],
      ],
      12
    )
      .scale(1, 0.86, 1)
      .rotateZ(Math.PI / 2)
      .translate(x, y, z)
    wood(handle, i === 1 ? oak : worn)
    for (const dir of [-1, 1]) {
      const u = x + dir * 0.089
      metal(pin(V(u, height, -0.06), V(u, height, -0.146), 0.006))
      metal(pin(V(u, height, -0.146), V(u, height + 0.021, -0.146), 0.006))
      wood(pin(V(x + dir * 0.124, y, z), V(x + dir * 0.127, y, z), 0.015), worn)
    }
    metal(pin(V(x - 0.027, y, z), V(x + 0.027, y, z), 0.024))
    metal(pin(V(x, y, z), V(x, y - length, z), 0.009))
    metal(pin(V(x, y - 0.013, z), V(x, y - 0.067, z), 0.014))
    const flute = Array.from({ length: 55 }, (_, k) => {
      const a = (k / 54) * Math.PI * 9
      const r = 0.011 * Math.min(1, (55 - k) / 4)
      return V(x + r * Math.sin(a), y - length + 0.164 * (1 - k / 54), z + r * Math.cos(a))
    })
    metal(new T.TubeGeometry(new T.CatmullRomCurve3(flute), 64, 0.005, 6), bright)
    metal(new T.ConeGeometry(0.009, 0.034, 8).rotateZ(Math.PI).translate(x, y - length - 0.016, z))
    stats.augers++
  }
  for (let i = 0; i < 5; i++) {
    const x = 18.231 + i * 0.171,
      z = -0.103,
      r = 0.074 - i * 0.005
    const y = height - 0.54 + 0.039 * (i % 3)
    metal(pin(V(x, height, -0.055), V(x, height, -0.126), 0.007))
    metal(new T.TorusGeometry(0.017, 0.004, 6, 14).translate(x, height - 0.007, z))
    metal(pin(V(x, height - 0.023, z), V(x, y + r * 0.75, z), 0.0064))
    const bowl = turn(
      [
        [0.004, 0],
        [0.42 * r, 0.004],
        [0.76 * r, 0.014],
        [0.96 * r, 0.029],
        [r, 0.037],
        [r, 0.043],
        [r - 0.004, 0.043],
        [r - 0.006, 0.033],
        [0.68 * r, 0.016],
        [0.32 * r, 0.008],
        [0.004, 0.005],
      ],
      16
    )
      .rotateX(-Math.PI / 2)
      .translate(x, y, z + 0.028)
    metal(bowl, tar)
    metal(pin(V(x, y, z + 0.024), V(x, y, z + 0.028), 0.005), tar)
    stats.ladles++
  }
}

// Only unrigged 40 mm line in the two existing shelf runs. This same
// predicate removes the corresponding camera-facing strips in ship.js.
export function shelfCord(F, i) {
  return (
    F[i] > 16.25 &&
    F[i] < 20.14 &&
    Math.abs(Math.abs(F[i + 2]) - 2.9) < 0.23 &&
    F[i + 1] > -1.35 &&
    F[i + 1] < 0.5 &&
    Math.abs(F[i + 3] - 0.02) < 0.00001 &&
    !F[i + 8] &&
    !F[i + 9]
  )
}

// Rotate a three-lobed section along the centreline. The twelve samples
// around each ring include the crowns and valleys of all three strands.
// Feed the existing cordage shader the running length and strand angle.
function layLine(pts, cord) {
  const curve = new T.CatmullRomCurve3(pts)
  const length = curve.getLength()
  const n = 86,
    sides = 12
  const g = new T.TubeGeometry(curve, n, 0.02, sides)
  const { position, normal } = g.attributes
  const v = V(0, 0, 0),
    offset = V(0, 0, 0)
  for (let i = 0; i <= n; i++) {
    const spin = ((i / n) * length * 2 * Math.PI) / 0.207
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      const gap = (0.5 + 0.5 * Math.cos((j * Math.PI) / 2)) ** 2
      offset.fromBufferAttribute(normal, k)
      v.fromBufferAttribute(position, k).addScaledVector(offset, -0.02)
      offset.applyAxisAngle(g.tangents[i], spin)
      position.setXYZ(k, ...v.addScaledVector(offset, 0.0204 - 0.0038 * gap))
    }
  }
  g.computeVertexNormals()
  for (let i = 0; i <= n; i++) {
    const a = i * (sides + 1),
      b = a + sides
    v.fromBufferAttribute(normal, a).add(offset.fromBufferAttribute(normal, b)).normalize()
    normal.setXYZ(a, ...v)
    normal.setXYZ(b, ...v)
  }
  const mesh = cord(g)
  if (!mesh?.attributes.uv1) return
  const { color, uv1 } = mesh.attributes
  for (let i = 0; i < g.index.count; i++) {
    const k = g.index.getX(i)
    const phase = ((k % (sides + 1)) * Math.PI) / 2
    const gain = 1 - 0.17 * (0.5 + 0.5 * Math.cos(phase)) ** 2
    color.setXYZ(i, ...v.fromBufferAttribute(color, i).multiplyScalar(gain))
    uv1.setXY(i, -1 - (length * Math.floor(k / (sides + 1))) / n, phase)
  }
}

function shelfCoils(F, add, stats) {
  const runs = []
  let run
  for (let i = 0; i < F.length; i += 12) {
    if (!shelfCord(F, i)) continue
    const a = V(F[i], F[i + 1], F[i + 2]),
      b = V(F[i + 4], F[i + 5], F[i + 6])
    if (!run || run.at(-1).distanceTo(a) > 0.001) {
      run = [a]
      runs.push(run)
    }
    run.push(b)
  }
  for (const pts of runs) {
    const first = pts[0],
      start = first.y - 0.0125
    const fibre = tone([0.32, 0.203, 0.106], 0.89 + 0.14 * Math.sin(16 * first.x + 4 * first.y))
    const cord = (g, c = fibre) => add('cloth', g, c, 0.85, 0.036)
    // Keep the actual turns in plan. Lay the low turn on the board,
    // rising one diameter as the next turn passes the standing end.
    for (let j = 0; j < pts.length; j++) {
      const turn = (j * 18) / (pts.length - 1) / (2 * Math.PI)
      const rise = Math.floor(turn) + T.MathUtils.smoothstep(turn % 1, 0.76, 1)
      pts[j].y = start + 0.04 * rise
    }
    layLine(pts, cord)
    for (const i of [0, pts.length - 1]) {
      const p = pts[i],
        dir = p
          .clone()
          .sub(pts[i === 0 ? 1 : i - 1])
          .normalize()
      const at = (t) => p.clone().addScaledVector(dir, t)
      // Short dark whipping behind a light cut end.
      cord(pin(at(-0.019), at(0.002), 0.0206, 10), tone(fibre, 0.52))
      cord(pin(at(0.001), at(0.006), 0.0192, 10), tone(fibre, 1.23))
    }
    stats.coils++
  }
}

export function orlopJoinery({ node, M, F, deckY, add }) {
  const stats = {
    screens: 0,
    boards: 0,
    jambs: 0,
    leaves: 0,
    shelves: 0,
    pulls: 0,
    vessels: 0,
    augers: 0,
    ladles: 0,
    coils: 0,
  }
  const inside = (mat) => node.Static_inside.children.find((o) => o.material === mat).geometry
  cockpit(add, deckY, stats)
  writingTable(add)
  forwardScreens(inside(M.wood), inside(M.paint), deckY, add, stats)
  racks(node, M, add, deckY, stats)
  tools(add, deckY, stats)
  shelfCoils(F, add, stats)
  return stats
}
