import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import plan from './materials/gunGear.json' with { type: 'json' }

// Loose gear for working the guns, stowed as it would be at sea. Dimensions in metres.
// Gun coordinates: u runs outboard along the bore from the origin of the carriage, v to
// the side of it (positive is aft to port, forward to starboard), heights from the deck.
const V = (x, y, z) => new T.Vector3(x, y, z)
const tarred = [0.021, 0.018, 0.016],
  hemp = [0.4, 0.31, 0.19],
  fleece = [0.56, 0.49, 0.36],
  staff = [0.135, 0.066, 0.034],
  boxwood = [0.47, 0.235, 0.075],
  ash = [0.31, 0.2, 0.105],
  iron = [0.03, 0.028, 0.026],
  bracket = [0.6, 0.56, 0.45]
const wobble = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

// Deck above and bore of each battery, and the after limit of its open part.
// Cabins, the wardroom and the gunroom keep their guns clear.
export const batteries = {
  LGD: { over: 2.9, bore: 0.081, aft: -21.5 },
  MGD: { over: 5.1, bore: 0.074, aft: -17 },
  UGD: { over: 7.25, bore: 0.0585, aft: -15.5 },
}
// Chests, tubs, shot and mess benches crowd the spaces between the guns, so every station
// has its own clear places. Each row holds the rope [u, v, lift], the horn [u, v], one or two levers
// at v and the depth of the made-up fall under each block. Null leaves that item out.
export function stations(guns, table = plan) {
  const list = []
  for (const gun of guns) {
    const deck = batteries[gun.deck],
      row = table[gun.name]
    if (!deck || !row || gun.k !== 'gun') continue
    const { x, z, dx, dz, scale, level, deckY } = gun.base
    const at = (u, v) => [x + dx * u * scale - dz * v, z + dz * u * scale + dx * v]
    const [rope, horn, pikes, falls] = row
    list.push({
      gun,
      deck,
      at,
      floor: (p) => deckY(p[0], level, p[1]),
      head: (p) => deckY(p[0], deck.over, p[1]),
      rope: rope && at(rope[0], rope[1]),
      // A shorter rope hangs clear above a mess bench.
      lift: rope?.[2] ?? 0,
      horn: horn && [at(horn[0] - 0.26, horn[1]), at(horn[0] + 0.26, horn[1])],
      pikes,
      falls,
    })
  }
  return list
}

// Rope whose surface vertices follow the lay, so three strands stay crisp with few rings.
export function laid(curve, radius, { lay = radius * 7.6, step = lay / 5.4, sides = 9, seed = 0 } = {}) {
  const length = curve.getLength(),
    rows = Math.max(2, Math.ceil(length / step)),
    ring = sides + 1
  const { tangents, normals, binormals } = curve.computeFrenetFrames(rows, false)
  const pos = [],
    index = [],
    p = V(0, 0, 0)
  for (let j = 0; j <= rows; j++) {
    curve.getPointAt(j / rows, p)
    const turn = (((j / rows) * length) / lay) * 2 * Math.PI + seed
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * 2 * Math.PI,
        r = radius * (0.74 + 0.26 * Math.abs(Math.sin(a * 1.5))),
        c = Math.cos(a + turn) * r,
        s = Math.sin(a + turn) * r
      pos.push(
        p.x + normals[j].x * c + binormals[j].x * s,
        p.y + normals[j].y * c + binormals[j].y * s,
        p.z + normals[j].z * c + binormals[j].z * s
      )
      if (j && i) {
        const d = j * ring + i
        index.push(d - ring - 1, d - ring, d - 1, d - ring, d, d - 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  g.userData.end = tangents[rows].clone()
  return g
}

// Profiles may be written from either end. Lathes face outward only when rising.
const lathe = (profile, n = 20) => {
  const points = profile.map(([r, h]) => new T.Vector2(r, h))
  if (points[0].y > points[points.length - 1].y) points.reverse()
  return new T.LatheGeometry(points, n)
}
const cord = (points, r, n = 8, sides = 6) => new T.TubeGeometry(new T.CatmullRomCurve3(points), n, r, sides)

// Heads are built hanging: the staff enters at the top, y = 0, and the face looks down.
export function spongeHead(r, seed = 0) {
  const g = new T.SphereGeometry(1, 32, 22),
    p = g.attributes.position,
    length = r * 3.1
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.atan2(z, x)
    // Lambskin is drawn over a wooden former. Its ends stay blunt and the locks clump.
    // Fade the clumps at the poles, where one point is shared by every meridian.
    const flat = Math.hypot(x, z),
      full = flat ? (flat ** 0.42 / flat) * (0.94 + 0.06 * Math.cos(y * 2.4)) : 0,
      lock =
        1 +
        Math.min(1, flat * 2) *
          (0.073 * Math.sin(a * 5 + y * 9 + seed) +
            0.052 * Math.sin(a * 8 - y * 15 + seed * 2.3) +
            0.061 * Math.sin(a * 13 + y * 32 + seed) * Math.cos(21 * y - a * 2))
    p.setXYZ(i, x * full * lock * r, (y - 1) * length * 0.5, z * full * lock * r)
  }
  g.computeVertexNormals()
  return g
}
export const rammerHead = (r) =>
  lathe([
    [0.001, 0.012],
    [r * 0.44, 0.012],
    [r * 0.5, 0],
    [r * 0.46, -r * 0.35],
    [r * 0.62, -r * 0.62],
    [r * 0.6, -r * 0.8],
    [r * 0.94, -r * 1.12],
    [r, -r * 1.5],
    [r * 0.99, -r * 2.25],
    [r * 0.9, -r * 2.42],
    [r * 0.55, -r * 2.46],
    [r * 0.45, -r * 2.36],
    [0.001, -r * 2.36],
  ])
// Two opposed spirals on an iron socket, for drawing a charge or burning cloth.
export function worm(r) {
  const socket = lathe(
    [
      [0.001, 0.03],
      [r * 0.4, 0.03],
      [r * 0.42, 0],
      [r * 0.3, -0.09],
      [0.001, -0.095],
    ],
    12
  )
  const spirals = [0, Math.PI].map((phase) => {
    const pts = Array.from({ length: 26 }, (_, i) => {
      const t = i / 25,
        a = phase + t * 2.15 * 2 * Math.PI,
        w = r * (0.2 + 0.68 * Math.min(1, t * 2.2))
      return V(Math.cos(a) * w, -0.07 - t * 0.21, Math.sin(a) * w)
    })
    return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.0075, 6)
  })
  return [socket, ...spirals]
}

// A cow horn curving in a vertical plane. x runs from the plugged butt to the spout.
export function powderHorn() {
  const spine = new T.CatmullRomCurve3([
    V(-0.27, 0.02, 0),
    V(-0.16, -0.035, 0.004),
    V(-0.02, -0.052, 0.01),
    V(0.12, -0.014, 0.012),
    V(0.23, 0.068, 0.006),
    V(0.285, 0.142, 0),
  ])
  const rows = 26,
    sides = 14,
    ring = sides + 1,
    pos = [],
    tone = [],
    index = []
  const { normals, binormals } = spine.computeFrenetFrames(rows, false)
  const p = V(0, 0, 0)
  const radius = (t) => 0.047 * (1 - t) ** 0.72 + 0.0085 + 0.0022 * Math.exp(-(((t - 0.93) / 0.012) ** 2))
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    spine.getPointAt(t, p)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * 2 * Math.PI,
        c = Math.cos(a) * radius(t),
        s = Math.sin(a) * radius(t) * 0.92
      pos.push(
        p.x + normals[j].x * c + binormals[j].x * s,
        p.y + normals[j].y * c + binormals[j].y * s,
        p.z + normals[j].z * c + binormals[j].z * s
      )
      // Pale, streaked horn at the butt darkens into a nearly black tip.
      const dark = T.MathUtils.smoothstep(t, 0.42, 0.97),
        streak = 0.88 + 0.12 * Math.sin(a * 3 + t * 6) + 0.06 * Math.sin(a * 7 - t * 19)
      tone.push(
        [0.36, 0.285, 0.18].map((v, k) => (v * (1 - dark) + [0.035, 0.028, 0.022][k] * dark) * streak)
      )
      if (j && i) {
        const d = j * ring + i
        index.push(d - ring - 1, d - ring, d - 1, d - ring, d, d - 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return { body: g, tone: index.map((i) => tone[i]), spine, radius }
}

// Ash lever: square and bevelled at the working end, rounded to a grip above.
export function handspike(length = 1.62) {
  const rows = [
    [0, 0.034, 0.008, 0.18],
    [0.09, 0.036, 0.031, 0.18],
    [0.44, 0.034, 0.033, 0.18],
    [0.52, 0.031, 0.031, 0.5],
    [0.6, 0.029, 0.029, 1],
    [length - 0.05, 0.021, 0.021, 1],
    [length - 0.015, 0.02, 0.02, 1],
    [length, 0.011, 0.011, 1],
  ]
  const sides = 16,
    ring = sides + 1,
    pos = [],
    index = []
  for (const [j, [y, w, d, round]] of rows.entries())
    for (let i = 0; i <= sides; i++) {
      const a = ((i + 0.5) / sides) * 2 * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a),
        square = 1 / Math.max(Math.abs(c), Math.abs(s)),
        k = round + (1 - round) * square
      pos.push(c * k * w, y, s * k * d)
      if (j && i) {
        const q = j * ring + i
        index.push(q - ring - 1, q - 1, q - ring, q - ring, q - 1, q)
      }
    }
  for (const [row, up] of [
    [0, false],
    [rows.length - 1, true],
  ]) {
    const c = pos.length / 3
    pos.push(0, rows[row][0], 0)
    for (let i = 0; i < sides; i++) {
      const a = row * ring + i
      index.push(c, ...(up ? [a + 1, a] : [a, a + 1]))
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// Where a lever can lean: foot on the deck, head against the inner planking.
export function lean(x, side, floor, liningAt, length = 1.62) {
  const heights = [0.12, 0.35, 0.6, 0.85, 1.1, 1.35, length - 0.06]
  const wall = heights.map((h) => liningAt(x, floor + h, side))
  const top = wall[wall.length - 1]
  // A missing sample is a port or the end of the planking.
  if (wall.some((w) => !w || Math.abs(w - top) > 0.6)) return null
  const head = top - 0.03
  let foot = head - 0.2
  for (const [i, h] of heights.entries()) {
    const t = h / heights[heights.length - 1]
    // Keep the shaft clear of planking that falls inboard below the head.
    if (t < 1) foot = Math.min(foot, (wall[i] - 0.045 - head * t) / (1 - t))
  }
  return head - foot > 0.75 ? null : { foot, head }
}

// Replace the plain staves over the lower batteries, keeping their stations.
function racks(node, M, deckY, take) {
  const found = [],
    near = (a, b, e = 0.006) => Math.abs(a - b) < e
  const staves = (b) => near(b.size[0], 2.6) && b.size[1] < 0.08 && b.size[2] < 0.08
  const heads = (b) => near(b.size[0], 0.32) && near(b.size[1], 0.17, 0.02) && near(b.size[2], 0.17, 0.02)
  for (const o of node.Static_inside.children) {
    const wood = o.material === M.wood
    if ((!wood && o.material !== M.cloth) || !o.geometry.index) continue
    const tint = wood ? [0.71, 0.54, 0.35] : [0.75, 0.7, 0.6]
    const parts = components(
      o.geometry,
      (r, g, b) => near(r, tint[0], 0.01) && near(g, tint[1], 0.01) && near(b, tint[2], 0.01)
    )
    replaceParts(o.geometry, parts, (b) => {
      if (b.mid[1] < 2 || b.mid[1] > 5.4 || Math.abs(b.mid[2]) < 3.4) return false
      if (wood && staves(b)) found.push(b.mid)
      else if (!heads(b)) return false
      return true
    })
  }
  // Three staves share each pair of hooks.
  const sets = new Map()
  for (const m of found) {
    // The decks rise towards both ends, so compare with the planking above, not a fixed height.
    const deck = ['LGD', 'MGD'].find(
      (d) => Math.abs(deckY(m[0], batteries[d].over, m[2]) - 0.45 - m[1]) < 0.2
    )
    const key = [deck, m[0].toFixed(1), Math.sign(m[2])].join()
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(m)
  }
  for (const [key, list] of sets) {
    list.sort((a, b) => Math.abs(a[2]) - Math.abs(b[2]))
    const x = list.reduce((s, m) => s + m[0], 0) / list.length,
      z = list.reduce((s, m) => s + m[2], 0) / list.length
    take(x, z, key.split(',')[0], list.length)
  }
}

export function gunGear({ node, M, J, deckY, guns, liningAt, add, table = plan }) {
  const stats = { sites: [], racks: 0, staves: 0, ropes: 0, horns: 0, handspikes: 0, falls: 0 }
  const up = V(0, 1, 0)
  const metal = (g, c = iron, rough = 0.42) => add('metal', g, c, rough, 0.055, 0.5)
  const between = (a, b, r, n = 10, r2 = r) => {
    const d = b.clone().sub(a)
    return new T.CylinderGeometry(r2, r, d.length(), n)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.clone().normalize()))
      .translate(...a.clone().lerp(b, 0.5).toArray())
  }
  // Turn a hanging head to face along dir and seat it at a point.
  const face = (g, at, dir) =>
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, -1, 0), dir)).translate(at.x, at.y, at.z)

  // Overhead staves lie fore and aft in forged hooks under the beams.
  // The exported stations ran through the hanging knees, so the table moves each rack clear.
  function rack(x, start, deck, count, seed) {
    const site = `${deck} ${x.toFixed(1)} ${start < 0 ? 'P' : 'S'}`,
      z = table.racks?.[site] ?? start
    stats.sites.push([site, x, start, deck, count])
    const { over, bore } = batteries[deck],
      gap = Math.max(0.125, bore * 2 + 0.018),
      half = 1.36,
      r = deck === 'UGD' ? 0.021 : 0.024
    const y = (t, q) => deckY(t, over, q) - 0.45
    const ends = [-0.86, 0.86]
    const lanes = Array.from({ length: count }, (_, i) => z + (i - (count - 1) / 2) * gap)
    for (const d of ends) {
      const wide = ((count - 1) * gap) / 2 + 0.05,
        bed = y(x + d, z) - r - 0.009
      const a = V(x + d, bed, z - wide),
        b = V(x + d, bed, z + wide)
      metal(between(a, b, 0.009, 8), bracket, 0.55)
      for (const e of [a, b]) {
        metal(between(e, e.clone().add(V(0, 0.06, 0)), 0.009, 8), bracket, 0.55)
        metal(new T.SphereGeometry(0.0125, 8, 6).translate(e.x, e.y + 0.062, e.z), bracket, 0.55)
      }
      // The shank runs up beside the beam to the plank above.
      const top = V(x + d, deckY(x + d, over, z) - 0.05, z + gap / 2)
      metal(between(V(x + d, bed, z + gap / 2), top, 0.0105, 8), bracket, 0.55)
    }
    const kinds = count > 2 ? ['rammer', 'sponge', 'worm'] : ['rammer', 'sponge']
    lanes.forEach((q, i) => {
      const n = seed * 3 + i,
        slide = 0.07 * wobble(n),
        way = seed % 2 ? -1 : 1
      const a = V(x - way * half + slide, 0, q),
        b = V(x + way * (half - 0.16) + slide, 0, q)
      // Follow the two hooks, not the curve of the deck.
      const slope = (y(x + ends[1], z) - y(x + ends[0], z)) / (ends[1] - ends[0])
      for (const p of [a, b]) p.y = y(x + ends[0], z) + (p.x - x - ends[0]) * slope
      const dir = b.clone().sub(a).normalize()
      const shade = 1 + 0.16 * wobble(n + 31)
      add(
        'wood',
        between(a, b, r, 12, r * 0.96),
        staff.map((c) => c * shade),
        0.44
      )
      const kind = kinds[i]
      if (kind === 'sponge') add('cloth', face(spongeHead(bore * 0.93, n), b, dir), fleece, 0.95)
      if (kind === 'rammer') add('wood', face(rammerHead(bore * 0.94), b, dir), boxwood, 0.36)
      if (kind === 'worm') for (const g of worm(bore * 0.8)) metal(face(g, b, dir))
      stats.staves++
    })
    stats.racks++
  }
  let seed = 0
  racks(node, M, deckY, (x, z, deck, count) => rack(x, z, deck, count, ++seed))
  // The upper battery keeps a shorter pair over each open port.
  for (const p of J.lids) {
    const [x, , z] = p.h
    if (p.t === 'UGD' && x > -13 && x < -0.8) rack(x, z - Math.sign(z) * 0.92, 'UGD', 2, ++seed)
  }

  const list = stations(guns, table)
  // Flexible sponge and rammer: one tarred rope staff doubled over a hook under the beams.
  // It can be worked from inboard with the port lid lowered in a seaway.
  function flexible({ gun, deck, rope, lift, floor, head }, n) {
    const [x, z] = rope,
      base = floor(rope),
      crown = head(rope) - 0.37,
      r = deck.bore * 0.93
    const { dx, dz } = gun.base,
      apart = 0.062
    const P = (s, y, w = 0) => V(x + dx * s - dz * w, y, z + dz * s + dx * w)
    const low = base + lift + 0.27 + 0.03 * wobble(n) + r * 3.1,
      high = base + lift + 0.36 + 0.03 * wobble(n + 3) + r * 2.4
    const drift = 0.012 * wobble(n + 7)
    const curve = new T.CatmullRomCurve3([
      P(-apart - 0.03, low),
      P(-apart - 0.026, low + 0.25, drift),
      P(-apart - 0.008, (low + crown) / 2, -drift),
      P(-apart, crown - 0.13),
      P(-apart * 0.72, crown - 0.022),
      P(0, crown + 0.022),
      P(apart * 0.72, crown - 0.022),
      P(apart, crown - 0.13),
      P(apart + 0.008, (high + crown) / 2, drift),
      P(apart + 0.026, high + 0.25, -drift),
      P(apart + 0.03, high),
    ])
    add('cloth', laid(curve, 0.024, { seed: n }), tarred, 0.5)
    const sponge = P(-apart - 0.03, low + 0.01),
      ram = P(apart + 0.03, high + 0.01)
    // Whipping and a tarred collar where each head is seized to the rope.
    for (const p of [sponge, ram])
      add(
        'cloth',
        lathe(
          [
            [0.02, 0.07],
            [0.027, 0.066],
            [0.026, 0.05],
            [0.028, 0.04],
            [0.027, 0.024],
            [0.034, 0.012],
            [0.03, -0.016],
          ],
          12
        ).translate(p.x, p.y, p.z),
        tarred,
        0.55
      )
    add('cloth', spongeHead(r, n).rotateY(n).translate(sponge.x, sponge.y, sponge.z), fleece, 0.95)
    add('wood', rammerHead(r).translate(ram.x, ram.y, ram.z), [0.05, 0.036, 0.028], 0.4)
    // Forged hook, with its shank let into the deck above.
    const bed = crown - 0.012
    metal(between(P(0, bed, -0.05), P(0, bed, 0.045), 0.011))
    metal(between(P(0, bed, -0.05), P(0, bed + 0.045, -0.066), 0.011, 10, 0.007))
    metal(between(P(0, bed, 0.045), P(0, head(rope) - 0.04, 0.045), 0.011))
    stats.ropes++
  }

  // Priming horn slung at the cheek, inside reach of the gun captain and clear of recoil.
  const horn = powderHorn()
  function priming({ gun, horn: hooks, head }, n) {
    const scale = 1 + 0.07 * wobble(n + 11),
      flip = n % 3 === 0 ? -1 : 1
    const mid = [0, 1].map((k) => (hooks[0][k] + hooks[1][k]) / 2)
    const yaw = Math.atan2(-gun.base.dz, gun.base.dx) + (flip < 0 ? Math.PI : 0) + 0.09 * wobble(n + 2)
    const place = new T.Matrix4()
      .makeRotationY(yaw)
      .multiply(new T.Matrix4().makeRotationZ(0.1 * wobble(n + 5)))
      .scale(V(scale, scale, scale))
      .setPosition(mid[0], gun.m.elements[13] + 0.06 + 0.035 * wobble(n), mid[1])
    const body = add('paint', horn.body.clone().applyMatrix4(place), [0.36, 0.285, 0.18], 0.34)
    const colour = body.attributes.color
    horn.tone.forEach((c, i) => colour.setXYZ(i, ...c.map((v) => Math.sqrt(Math.max(0, v)))))
    // Turned plug in the butt, stopper in the spout.
    const cap = (t, g, c, type = 'wood') => {
      const p = horn.spine.getPointAt(t),
        d = horn.spine.getTangentAt(t).multiplyScalar(t ? 1 : -1)
      const q = new T.Quaternion().setFromUnitVectors(up, d)
      add(type, g.applyQuaternion(q).translate(p.x, p.y, p.z).applyMatrix4(place), c, 0.42)
    }
    cap(
      0,
      lathe(
        [
          [0.056, -0.006],
          [0.0575, 0.004],
          [0.05, 0.014],
          [0.022, 0.02],
          [0.013, 0.028],
          [0.019, 0.04],
          [0.014, 0.052],
          [0.001, 0.055],
        ],
        18
      ),
      [0.085, 0.043, 0.023]
    )
    cap(
      1,
      lathe(
        [
          [0.0095, -0.004],
          [0.0095, 0.006],
          [0.006, 0.011],
          [0.0085, 0.02],
          [0.001, 0.026],
        ],
        10
      ),
      [0.24, 0.13, 0.055]
    )
    for (const [k, t] of [0.13, 0.64].entries()) {
      const p = horn.spine.getPointAt(t),
        d = horn.spine.getTangentAt(t)
      const r = horn.radius(t)
      // A grommet round the horn carries the lanyard.
      const grommet = new T.TorusGeometry(r + 0.002, 0.0048, 6, 16)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), d))
        .translate(p.x, p.y, p.z)
        .applyMatrix4(place)
      add('cloth', grommet, hemp, 0.85)
      const foot = p
        .clone()
        .add(V(0, r, 0))
        .applyMatrix4(place)
      const spot = (flip < 0 ? 1 - k : k) ? hooks[1] : hooks[0]
      const eye = V(spot[0], head(spot) - 0.36, spot[1])
      const slack = foot.clone().lerp(eye, 0.5)
      slack.y -= 0.006
      add('cloth', cord([foot, slack, eye], 0.0058), hemp, 0.85)
      // Served splice above the horn.
      add('cloth', between(foot, foot.clone().lerp(eye, 0.06), 0.0085, 8, 0.0065), hemp, 0.85)
      metal(new T.TorusGeometry(0.015, 0.0045, 6, 14).translate(eye.x, eye.y + 0.012, eye.z))
      metal(between(eye.clone().add(V(0, 0.026, 0)), V(eye.x, head(spot) - 0.04, eye.z), 0.0055, 8))
    }
    stats.horns++
  }

  // Handspikes stand in a rope becket by the port so they cannot shift in a roll.
  const spike = handspike()
  function levers(s, n) {
    const { gun, pikes, at, floor } = s
    const side = Math.sign(gun.m.elements[14]),
      stood = []
    for (const [i, v] of pikes.entries()) {
      // Step outboard to the planking at this fore-and-aft station.
      const [x] = at(1.9, v),
        z0 = at(1.9, v)[1],
        base = floor([x, z0])
      const seat = lean(x, side, base, liningAt)
      if (!seat) continue
      const foot = V(x, floor([x, side * seat.foot]) + 0.002, side * seat.foot),
        top = V(x + 0.035 * wobble(n + i), foot.y + 1.62, side * seat.head)
      const q = new T.Quaternion().setFromUnitVectors(up, top.clone().sub(foot).normalize())
      const turn = new T.Quaternion().setFromAxisAngle(up, 0.5 * wobble(n * 2 + i))
      add(
        'wood',
        spike.clone().applyQuaternion(turn).applyQuaternion(q).translate(foot.x, foot.y, foot.z),
        ash.map((c) => c * (1 + 0.17 * wobble(n * 5 + i))),
        0.5
      )
      stood.push([foot, top])
      stats.handspikes++
    }
    if (!stood.length) return
    const h = 1.24 / 1.62,
      [p, q = p] = stood.map(([a, b]) => a.clone().lerp(b, h))
    const wide = (Math.sign(p.x - q.x) || 1) * 0.05
    const wall = (x) => V(x, p.y, side * (liningAt(x, p.y, side) - 0.004))
    const a = wall(p.x + wide),
      b = wall(q.x - wide)
    if (Math.abs(a.z) < 2 || Math.abs(b.z) < 2) return
    const clear = (v, dx) => V(v.x + dx, v.y, v.z - side * 0.03)
    const becket = [a, clear(p, wide * 0.4), clear(p.clone().lerp(q, 0.5), 0), clear(q, -wide * 0.4), b]
    add('cloth', cord(becket, 0.0085, 20), hemp, 0.85)
    for (const e of [a, b])
      metal(new T.TorusGeometry(0.017, 0.005, 6, 14).translate(e.x, e.y, e.z - side * 0.008))
  }

  // Hauling ends of the side tackles, made up in short bights and frapped below each block.
  function fall(gun, block, drop, n) {
    const { dx, dz } = gun.base,
      side = Math.sign(block.z)
    const top = block.clone().addScaledVector(V(dx, 0, dz), -0.02)
    const P = (x, y, z) => V(top.x + x, top.y - y, top.z - side * z)
    if (gun.purchase) {
      const lead = new T.CatmullRomCurve3([block, block.clone().add(V(0, -0.027, 0)), P(0, 0.055, 0.018)])
      add('cloth', new T.TubeGeometry(lead, 6, 0.0115, 6), hemp, 0.86)
    }
    const bights = 4
    for (let j = 0; j < bights; j++) {
      const w = 0.03 + 0.017 * j,
        d = drop * (0.94 + 0.05 * wobble(n * 4 + j)),
        z = 0.016 + 0.015 * (j % 2) + 0.004 * wobble(n + j),
        lean = 0.012 * wobble(n * 7 + j)
      const loop = new T.CatmullRomCurve3(
        [
          P(0, 0.055, z),
          P(w * 0.8, 0.1, z),
          P(w * 0.36, drop * 0.36, z),
          P(w * 0.4, drop * 0.54, z),
          P(w + lean, d * 0.82, z),
          P(lean, d, z),
          P(-w + lean, d * 0.82, z),
          P(-w * 0.4, drop * 0.54, z),
          P(-w * 0.36, drop * 0.36, z),
          P(-w * 0.8, 0.1, z),
        ],
        true
      )
      add(
        'cloth',
        new T.TubeGeometry(loop, 22, 0.0105, 4, true),
        hemp.map((c) => c * (1 + 0.1 * wobble(n + j * 3))),
        0.86
      )
    }
    // Riding turns bind the hank at its waist. Grooves between turns are modelled.
    const turns = 5,
      rows = []
    for (let i = 0; i <= turns * 3; i++) {
      const t = i / (turns * 3)
      rows.push([0.022 + 0.0095 * Math.abs(Math.sin(t * turns * Math.PI)), t * turns * 0.0205])
    }
    add(
      'cloth',
      lathe(rows, 12)
        .scale(1.32, 1, 0.94)
        .translate(top.x, top.y - drop * 0.36 - turns * 0.0205, top.z - side * 0.024),
      hemp,
      0.86
    )
    // The end is left hanging with a whipping.
    const tail = [P(0.022, drop * 0.36, 0.05), P(0.045, drop * 0.55, 0.058), P(0.04, drop * 0.78, 0.05)]
    add('cloth', new T.TubeGeometry(new T.CatmullRomCurve3(tail), 8, 0.0105, 5), hemp, 0.86)
    add('cloth', between(tail[2].clone().add(V(0, 0.022, 0)), tail[2], 0.0125, 8), tarred, 0.6)
    stats.falls++
  }

  for (const [i, s] of list.entries()) {
    const n = i + 1
    if (s.rope) flexible(s, n)
    if (s.horn) priming(s, n)
    if (s.pikes) levers(s, n)
    // The working bay already has a loose fall coiled down on deck.
    for (const [j, drop] of s.falls.entries())
      if (drop && !(s.gun.name === 'MGD_P09' && !j))
        fall(s.gun, s.gun.purchase?.[j].tail ?? s.gun.ends[j * 2 + 1], drop, n * 2 + j)
  }
  return stats
}
