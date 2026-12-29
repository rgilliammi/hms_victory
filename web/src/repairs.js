import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
import { axisProbe } from './axisProbe.js'
import { gunGear } from './gunGear.js'
import { ridingBitts } from './ridingBitts.js'
import { framing, hatchPillars } from './framing.js'
import { joinery } from './cabinJoinery.js'
import { orlopSide, seatKneeFeet } from './orlopSide.js'
import { orlopJoinery } from './orlopJoinery.js'
import { lowerBattery } from './lowerBattery.js'
import { magazine } from './magazine.js'
import { hearthFit } from './hearthFit.js'
import { sickBay } from './sickBay.js'
import { caskLashings } from './caskLashings.js'
import { carronadeBeds } from './carronadeSlide.js'

// Dimensions in metres, ship coordinates. X forward, Y up, Z to starboard.
const lime = [0.49, 0.29, 0.09],
  wash = [0.62, 0.57, 0.45],
  pitch = [0.017, 0.015, 0.013],
  linen = [0.37, 0.32, 0.235],
  hemp = [0.17, 0.115, 0.06],
  sacking = [0.37, 0.275, 0.165]
const near = (a, b) => Math.abs(a - b) < 0.003
const wobble = (n) => {
  const v = Math.sin(n * 12.9898) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}

// Triangles of the outer shell near the stern, for fitting work inside it.
function shell(node, M) {
  const list = []
  for (const o of node.Static_outside.children) {
    if (o.material !== M.hull || !o.geometry.index) continue
    list.push(axisProbe(o.geometry, 2, 3, -22))
  }
  return (from, dir) => {
    let best = Infinity
    for (const probe of list) best = Math.min(best, probe(from, dir[2]))
    return best
  }
}

// A skin through rows of points, front face towards the bow.
function skin(rows) {
  const g = new T.BufferGeometry(),
    n = rows[0].length,
    index = []
  g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(rows.length * n * 2), 2))
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < n; i++) {
      const d = j * n + i,
        a = d - n - 1
      index.push(a, d - 1, a + 1, a + 1, d - 1, d)
    }
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function stern(cast, deckY, add, stats) {
  // Gunroom. Plank the inside of the counter so the bare shell no longer shows.
  // The counter rakes aft as it rises. Follow that rake a little inboard of the shell.
  const rake = [
    [1.9, -27.76],
    [2.5, -28.02],
    [3.6, -28.54],
    [4.3, -28.7],
    [5.0, -28.8],
  ]
  const face = (y) => {
    const k = Math.min(
      rake.length - 1,
      Math.max(
        1,
        rake.findIndex(([h]) => h > y)
      )
    )
    const [a, b] = [rake[k - 1], rake[k]]
    return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0])
  }
  // The side is measured clear of the sternpost. Aft of the last frame the width carries on.
  const width = (y) => {
    for (let x = face(y) + 0.24; x < -26; x += 0.1) {
      const w = 0.5 + Math.min(cast([x, y, 0.5], [0, 0, 1]), cast([x, y, -0.5], [0, 0, -1]))
      if (Number.isFinite(w) && w > 1.5) return w - 0.03
    }
    return null
  }
  const course = (y, lift = 0) => {
    const w = width(y)
    if (!w) return null
    return Array.from({ length: 25 }, (_, i) => {
      const z = (i / 12 - 1) * w,
        top = Math.min(y, deckY(face(y), 2.9, z) - 0.03)
      // The shell comes forward at the quarters, so the planking bows with it.
      return [face(top) + lift + 0.24 * (z / w) ** 2, top, z]
    })
  }
  const foot = deckY(-28.1, 0.62) - 0.25,
    head = deckY(-29.2, 2.9)
  const rows = Array.from({ length: 19 }, (_, j) => course(foot + ((head - foot) * j) / 18)).filter(Boolean)
  stats.counterRows = rows.length
  if (rows.length > 1) add('paint', skin(rows), lime)
  // Transoms cross the stern timbers. Each has a flat top and a squared face.
  for (const [h, w, depth] of [
    [0.78, 0.26, 0.15],
    [1.68, 0.2, 0.12],
  ]) {
    const y = deckY(-28.4, 0.62) + h
    const lo = course(y - w / 2),
      hi = course(y + w / 2)
    if (!lo || !hi) continue
    const out = (row) => row.map(([x, b, z]) => [x + depth, b, z])
    add('paint', skin([lo, out(lo)]), wash)
    add('paint', skin([out(lo), out(hi)]), wash)
    add('paint', skin([out(hi), hi]), wash)
  }

  // Bread room. A boarded bulkhead closes the narrow run aft of the sacks.
  const x = -25.28,
    y0 = deckY(x, -1.75) - 0.35,
    y1 = deckY(x, 0.62) + 0.02
  const wall = [],
    at = (y, lift) => {
      const w = Math.min(cast([x, y, 0], [0, 0, 1]), cast([x, y, 0], [0, 0, -1])) - 0.05
      return Number.isFinite(w)
        ? [-1, -0.5, 0, 0.5, 1].map((t) => [x + lift, Math.min(y, deckY(x, 0.62, t * w) - 0.16), t * w])
        : null
    }
  for (let j = 0; j <= 18; j++) {
    const row = at(y0 + ((y1 - y0) * j) / 18, 0)
    if (row) wall.push(row)
  }
  stats.breadRoomRows = wall.length
  if (wall.length > 1) {
    add('wood', skin(wall), [0.24, 0.155, 0.085])
    for (let y = y0 + 0.12; y < y1; y += 0.236) {
      const a = at(y, 0.004),
        b = at(y + 0.008, 0.004)
      if (a && b) add('paint', skin([a, b]), pitch)
    }
  }
}

// Filled bag lying on its side. The seam is gathered into two ears at one end.
function sack(w, h, d, seed) {
  const g = new T.SphereGeometry(1, 26, 16),
    p = g.attributes.position
  const round = (v, e) => Math.sign(v) * Math.abs(v) ** e
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      b = p.getY(i),
      c = p.getZ(i)
    // A pillow section: broad flanks, a settled base and a slack upper face.
    const gather = 1 - 0.24 * Math.max(0, c) ** 5
    const fold =
      0.022 * Math.sin(c * 9 + a * 4 + seed) * (1 - c * c) + 0.014 * Math.sin(a * 17 + c * 5 + seed * 3)
    const y = b < 0 ? Math.max(-0.74, round(b, 0.7)) : round(b, 0.82) * (0.9 + 0.07 * Math.sin(c * 4 + seed))
    p.setXYZ(
      i,
      round(a, 0.56) * (w / 2) * gather * (1 + fold),
      ((y + 0.74) / 1.7) * h * (1 + fold * 1.6),
      round(c, 0.52) * (d / 2)
    )
  }
  g.computeVertexNormals()
  const ears = [-1, 1].map((s) =>
    new T.ConeGeometry(0.036, 0.1, 9)
      .rotateX(0.9)
      .rotateY(s * 0.7)
      .translate(s * w * 0.28, h * 0.45, d * 0.475)
  )
  return [g, ...ears]
}

function sacks(node, M, add, stats, pillars, cast) {
  for (const o of node.Static_inside.children) {
    if (o.material !== M.cloth || !o.geometry.index) continue
    let n = 0
    replaceParts(
      o.geometry,
      components(o.geometry, (r, g, b) => near(r, 0.648) && near(g, 0.583) && near(b, 0.458)),
      (b) => {
        const [w, h, d] = b.size
        if (b.faces.length < 60) return h < 0.16 && w < 0.2 && d < 0.2
        if (h < 0.3 || h > 0.64 || Math.max(w, d) > 0.9 || Math.min(w, d) < 0.34) return false
        n++
        const turned = w > d,
          tall = Math.min(h, 0.33)
        let [x, , z] = b.mid
        // Two stacks were threaded by the pillars. Bed those bags against the side of the post.
        const post = pillars.find((q) => Math.abs(q.x - x) < w / 2 + 0.11 && q.lo < b.lo[1] + 0.2)
        if (post && Math.abs(z) < d / 2 + 0.11) z = (n % 2 ? 1 : -1) * (d / 2 + 0.135)
        const yaw = (turned ? Math.PI / 2 : 0) + wobble(n) * 0.19 + (n % 2 ? Math.PI : 0)
        const tint = sacking.map((v) => v * (1 + 0.14 * wobble(n + 40)))
        for (const g of sack(Math.min(w, d) * 0.98, tall, Math.max(w, d) * 0.98, n)) {
          g.rotateY(yaw).translate(x, b.lo[1], z)
          if (x < -23.3 && Math.abs(z) > 1) {
            // The bottom tier bears against the return of the counter.
            const p = g.attributes.position
            const side = Math.sign(z)
            for (let i = 0; i < p.count; i++) {
              const a = cast([p.getX(i), p.getY(i), 0], [0, 0, side]) - 0.073
              const d = side * p.getZ(i)
              if (d > a - 0.14 && a > 0.3) p.setZ(i, side * (a - 0.14 * Math.exp((a - 0.14 - d) / 0.14)))
            }
            g.computeVertexNormals()
          }
          add('cloth', g, tint)
        }
        return true
      }
    )
    stats.sacks += n
  }
}

// A hammock with its bedding rolled inside, drawn tight by six turns of the lashing.
function hammocks(node, M, add, stats) {
  const turns = 6,
    around = 10
  for (const o of node.Static_outside.children) {
    if (o.material !== M.cloth || !o.geometry.index) continue
    const pos = o.geometry.attributes.position,
      idx = o.geometry.index.array
    replaceParts(
      o.geometry,
      components(o.geometry, (r, g, b) => near(r, 0.548) && near(g, 0.5) && near(b, 0.412)),
      (b) => {
        if (b.size[1] < 0.55 || b.size[1] > 1 || b.size[0] > 0.6 || b.size[2] > 0.6) return false
        const n = ++stats.hammocks
        const ends = [new T.Vector3(), new T.Vector3()],
          count = [0, 0],
          v = new T.Vector3()
        for (const f of b.faces)
          for (let j = 0; j < 3; j++) {
            v.fromBufferAttribute(pos, idx[f + j])
            const k = v.y < b.mid[1] ? 0 : 1
            ends[k].add(v)
            count[k]++
          }
        ends.forEach((e, k) => e.divideScalar(count[k]))
        const lean = ends[1].sub(ends[0])
        lean.divideScalar(lean.y).multiplyScalar(0.55)
        // Keep the netted height while easing the ragged tops into one line.
        const base = b.lo[1],
          tall = 0.76 + (b.size[1] - 0.76) * 0.35,
          fat = 0.127 * (1 + 0.07 * wobble(n)),
          squash = 0.9 + 0.08 * wobble(n + 9),
          twist = wobble(n + 5) * 3
        const rows = [[0.012, 0.32, 0]]
        rows.push([0.03, 0.76, 0])
        for (let j = 0; j < turns; j++) {
          const c = 0.1 + (0.8 * j) / (turns - 1)
          rows.push([c - 0.017, 0.965, 0], [c, 0.9, 1], [c + 0.017, 0.965, 0])
          if (j < turns - 1) rows.push([c + 0.08, 1.035 + 0.03 * wobble(n * 3 + j), 0])
        }
        rows.push([0.968, 0.78, 0], [0.99, 0.36, 0])
        const P = [],
          C = [],
          I = []
        rows.forEach(([t, r, cord], j) => {
          const cx = b.mid[0] + lean.x * tall * (t - 0.5),
            cz = b.mid[2] + lean.z * tall * (t - 0.5)
          for (let i = 0; i <= around; i++) {
            const a = (i / around) * Math.PI * 2 + twist
            // The lashing rides over the overlapped edge of the canvas.
            const edge = 1 + 0.07 * Math.max(0, Math.cos(a - twist - 1.1)) ** 6
            P.push(
              cx + Math.cos(a) * fat * r * edge,
              base + tall * t + (cord ? 0.012 * Math.sin(a) : 0),
              cz + Math.sin(a) * fat * r * squash * edge
            )
            C.push(cord)
            if (j && i) {
              const d = j * (around + 1) + i,
                q = d - around - 2
              I.push(q, d - 1, q + 1, q + 1, d - 1, d)
            }
          }
        })
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
        g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(C.length * 2), 2))
        g.setIndex(I)
        g.computeVertexNormals()
        const shade = 1 + 0.13 * wobble(n + 70)
        const made = add(
          'cloth',
          g,
          linen.map((c) => c * shade),
          0.86,
          0.9
        )
        const colour = made.attributes.color
        I.forEach((k, i) => {
          if (C[k]) colour.setXYZ(i, ...hemp.map(Math.sqrt))
        })
        return true
      }
    )
  }
}

// Correct visible faults in the exported ship before it is divided into sectors.
export function repairs({ body, node, M, J, F, deckY, guns, liningAt, pillars = [] }) {
  const { part, finish } = workshop(),
    stats = { sacks: 0, hammocks: 0 }
  const add = (type, g, c, rough = 0.62, sky = 0.055, metal = 0) => part(type, g, c, rough, metal, sky)
  // The studio needs intact components even when a finished object
  // crosses several visibility cells. Retain them only for that run.
  const study = new URLSearchParams(globalThis.location?.search).has('artStudy')
  const collect = (name) => {
    if (!study) return add
    const parts = []
    ;(body.artStudy ??= {})[name] = parts
    return (...args) => {
      const g = add(...args)
      g.computeBoundingBox()
      parts.push(new T.Mesh(g, M[args[0]]))
      return g
    }
  }
  const cast = shell(node, M)
  stern(cast, deckY, add, stats)
  sacks(node, M, add, stats, pillars, cast)
  hammocks(node, M, add, stats)
  stats.gear = gunGear({ node, M, J, deckY, guns, liningAt, add })
  stats.carronadeBeds = carronadeBeds({ guns, add: collect('bed') })
  stats.framing = framing({ J, liningAt, add })
  stats.hatchPillars = hatchPillars(collect('pillar'))
  stats.lowerBattery = lowerBattery({ body, node, M, deckY, add, J })
  stats.bitts = ridingBitts({ node, M, deckY, add: collect('bitts') })
  stats.magazine = magazine(add, J.lamps)
  stats.hearth = hearthFit({ body, node, M, add, deckY })
  stats.sickBay = sickBay({ node, M, deckY, add: collect('sickBay') })
  stats.caskLashings = caskLashings({ node, M, deckY, add })
  stats.kneeFeet = seatKneeFeet(
    node.Static_inside.children.find((o) => o.material === M.wood).geometry,
    liningAt
  )
  stats.orlopSide = orlopSide({ add, deckY, liningAt })
  stats.joinery = joinery({ node, M, deckY, liningAt, add })
  stats.orlopJoinery = orlopJoinery({ node, M, F, deckY, add })
  // Still photography only. Bridge the starboard aperture across the actual
  // rake of the lining. The retained port opening is a provisional choice.
  if (new URLSearchParams(globalThis.location?.search).has('dayWatch')) {
    for (let i = 0; i < 8; i++) {
      const y = 2.865 + (i + 0.5) * 0.274
      const board = new T.BoxGeometry(1.46, 0.274, 0.16)
      const p = board.attributes.position
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j) + 3,
          h = p.getY(j) + y
        const inner = (liningAt(2.26, h, 1) + liningAt(3.74, h, 1)) * 0.5
        if (!(inner > 6 && inner < 8)) throw Error('Starboard entry lining not located')
        p.setXYZ(j, x, h, inner + 0.067 + p.getZ(j))
      }
      board.computeVertexNormals()
      add('paint', board, lime)
    }
  }
  for (const [type, g] of finish()) {
    const mesh = new T.Mesh(g, M[type])
    mesh.name = 'Repairs ' + type
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.decorative = true
    body.add(mesh)
  }
  return stats
}
