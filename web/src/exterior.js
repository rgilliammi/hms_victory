import { broadside } from './broadside.js'
import { transom } from './transom.js'
import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { channels } from './channels.js'
const V = (...v) => new T.Vector3(...v),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1)
const tar = [0.016, 0.014, 0.012],
  iron = [0.042, 0.039, 0.032],
  honey = [0.554, 0.308, 0.102],
  gilt = [0.69, 0.418, 0.121],
  oak = [0.253, 0.116, 0.038],
  flax = [0.318, 0.224, 0.124]
const PI = Math.PI,
  TAU = 2 * PI
// The rig master exports each ratline in two halves with the slack
// sampled at the centre. Reuse the strip shader's pinned parabola and
// keep the ends on the actual shrouds after the channel adjustments.
export function ratlines(f, emit) {
  const skip = new Set(),
    stays = []
  const read = (i) => V().fromArray(f, i)
  for (let i = 0; i < f.length; i += 12) {
    if (f[i + 10] !== 1 || f[i + 5] - f[i + 1] < 9) continue
    const a = read(i),
      d = read(i + 4).sub(a)
    stays.push({ a, d, r: f[i + 3] })
  }
  const tie = (p) => {
    for (const { a, d, r } of stays) {
      const t = (p.y - a.y) / d.y
      if (t < 0 || t > 1 || Math.abs(a.x + t * d.x - p.x) > 0.002 || Math.abs(a.z + t * d.z - p.z) > 0.002)
        continue
      if (p.y < 20) {
        const offset = d.clone().setLength(0.022)
        emit(p.clone().sub(offset), p.clone().add(offset), r + 0.014 * Math.min(1, (20 - p.y) / 5), 0, 1)
      }
      return
    }
  }
  let last
  for (let i = 0; i + 24 <= f.length; i += 12) {
    const r = f[i + 3]
    if (
      f[i + 10] !== 1 ||
      f[i + 22] !== 1 ||
      r !== f[i + 15] ||
      f[i + 1] < 8 ||
      (Math.abs(r - 0.0125) > 1e-6 && Math.abs(r - 0.011) > 1e-6) ||
      f[i + 8] ||
      f[i + 9] ||
      f[i + 20] ||
      f[i + 21]
    )
      continue
    const a = read(i),
      mid = read(i + 4),
      b = read(i + 16)
    const drop = (a.y + b.y) / 2 - mid.y
    if (
      !mid.equals(read(i + 12)) ||
      drop < 0.024 ||
      drop > 0.076 ||
      Math.abs(mid.z - (a.z + b.z) / 2) > 0.001
    )
      continue
    if (!last?.equals(a)) tie(a)
    tie(b)
    last = b
    emit(a, b, r, Math.min(0.076, drop / a.distanceTo(b)), a.y < 16 ? 4 : 2)
    skip.add(i / 12)
    skip.add(i / 12 + 1)
    i += 12
  }
  return skip
}

// The exporter samples the two faces of each hammock net, then both
// headropes. Bind the five rows to the actual sag of those headropes.
// Keep packed indices intact for moving lines and use the same strip batch.
export function bindNets(f, edge) {
  const line = (i, type, r) => f[i + 10] === type && Math.abs(f[i + 3] - r) < 1e-5
  let faces = 0
  for (let start = 0; start < f.length; start += 12) {
    if (!line(start, 2, 0.0075)) continue
    let head = start
    while (line(head, 2, 0.0075)) head += 12
    let end = head
    while (line(end, 1, 0.016)) end += 12
    const width = (head - start) / 2,
      span = (end - head) / 2
    if (!span || span % 12 || width % 12) continue
    // Six samples per crane bay. Recover the rail centre from the
    // mirrored faces and lead the rope through the five turns in weather.js.
    for (let i = head; i < head + span; i += 12) {
      const other = i + span
      for (const k of [0, 4]) {
        const z = (f[i + k + 2] + f[other + k + 2]) / 2
        const bulge = Math.sin((Math.PI * ((i - head) / 12 + k / 4)) / 6) ** 2
        const half = Math.sign(z) * 0.305 + bulge * (f[i + k + 2] - z - Math.sign(z) * 0.305) * 0.55
        f[i + k + 2] = z + half
        f[other + k + 2] = z - half
        // Vary the loaded span, retaining the two crane lashings exactly.
        // Sample by station so both ends of each segment agree.
        const drop = 0.009 + bulge * (0.013 + 0.011 * Math.sin(f[i + k] * 1.93 + z * 0.38))
        f[i + k + 1] -= drop
        f[other + k + 1] -= drop
      }
      for (const h of [i, other]) {
        f[h + 3] = 0.021
        f[h + 10] = 0
      }
    }
    for (let side = 0; side < 2; side++) {
      const first = head + span * side,
        last = first + span - 12
      const onLine = (x, k) => {
        let h = first
        while (h < last && f[h + 4] < x) h += 12
        const t = Math.max(0, Math.min(1, (x - f[h]) / (f[h + 4] - f[h])))
        return f[h + k] + t * (f[h + k + 4] - f[h + k])
      }
      const rows = [[], [], [], [], []]
      for (let i = start + width * side; i < start + width * (side + 1); i += 12) {
        for (const j of [i, i + 4]) {
          const row = Math.round((onLine(f[j], 1) - f[j + 1]) / 0.165)
          if (!rows[row]) throw Error('Check hammock net row')

          rows[row].push(j)
        }
      }
      // Jitter was applied per diagonal. Share a single knot between
      // every coincident pair of legs, including at the intermediate rows.
      for (const row of rows) {
        row.sort((a, b) => f[a] - f[b])
        for (let lo = 0; lo < row.length; ) {
          let hi = lo + 1
          while (hi < row.length && f[row[hi]] - f[row[lo]] < 0.035) hi++
          for (let k = 0; k < 3; k++) {
            let v = 0
            for (let j = lo; j < hi; j++) v += f[row[j] + k]
            for (let j = lo; j < hi; j++) f[row[j] + k] = v / (hi - lo)
          }
          lo = hi
        }
      }
      for (const j of rows[0]) for (let k = 0; k < 3; k++) f[j + k] = onLine(f[j], k)
      const foot = rows[4].filter((j, n, a) => !n || f[j] !== f[a[n - 1]])
      const rim = [
        ...rows.slice(0, 4).map((row) => row[0]),
        ...foot,
        ...rows
          .slice(0, 4)
          .reverse()
          .map((row) => row.at(-1)),
      ]
      for (let n = 1; n < rim.length; n++) edge(rim[n - 1], rim[n])
      faces++
    }
    start = end - 12
  }
  return faces
}

// Match hull.py boat_mesh at the chocks. Replace the slack ellipse with
// straight spans over the gunwales, taking the strain at the corners.
export function lashBoats(f, eye, onGripe) {
  const boats = [
    [6.6, 0, 10.4, 3.1, 1.35],
    [7.1, -2.75, 9.6, 2, 0.95],
    [6.8, 2.8, 8.6, 2.1, 0.95],
  ]
  const placed = new Set()
  for (let i = 0; i + 16 * 12 <= f.length; i += 12) {
    if (f[i + 10] !== 0 || Math.abs(f[i + 3] - 0.03) > 0.00001 || f[i] !== f[i + 4]) continue
    const x = f[i],
      mid = i + 8 * 12
    for (const [cx, z, length, beam, depth] of boats) {
      const dx = x - cx
      if (
        Math.min(Math.abs(dx + 2.6), Math.abs(dx - 2.4)) > 0.001 ||
        Math.abs(f[mid + 2] - z) > 0.001 ||
        placed.has(x)
      )
        continue
      if (Math.abs(f[i + 2] - z - beam * 0.52 * Math.sin(2.25)) > 0.001) continue
      const s = Math.abs((2 * dx) / length)
      const half = beam * 0.5 * (dx > 0 ? 1 - s ** 3.2 : 1 - 0.42 * s ** 2.6)
      const base = f[mid + 1] - 0.28,
        sheer = 0.32 * depth * s ** 2.2
      const post = beam * 0.36 + 0.04
      // The broader launch bears against the line below the rail.
      const lead = (t) => [
        half + 0.089 + (post - half - 0.089) * t + (beam > 3 ? 0.039 : 0),
        (sheer - 0.046) * (1 - t) + (-depth + 0.07) * t,
      ]
      const halfPath = [
        [0, sheer + 0.073],
        [half * 0.56, sheer + 0.074],
        [half + 0.05, sheer + 0.074],
        [half + 0.079, sheer + 0.066],
        [half + 0.091, sheer + 0.042],
        [half + 0.089, sheer - 0.046],
        lead(0.33),
        lead(0.66),
        [post, -depth + 0.07],
      ]
      for (let j = -8; j <= 8; j++) {
        const [width, y] = halfPath[Math.abs(j)]
        const point = [x, base + y, z - Math.sign(j) * width]
        if (j < 8) f.set(point, mid + j * 12)
        if (j > -8) f.set(point, mid + j * 12 - 8)
        if (Math.abs(j) === 8) eye(V(...point), -Math.sign(j))
      }
      if (onGripe) {
        const points = Array.from({ length: 17 }, (_, j) => V().fromArray(f, i + (j === 16 ? 184 : j * 12)))
        onGripe(i / 12, new T.CatmullRomCurve3(points))
      }
      placed.add(x)
      i += 15 * 12
      break
    }
  }
  return placed.size
}

// Interpolate light over the pressure belly without moving the cloth or
// its attachments. Use mesh neighbours so patch edges stay disconnected.
export function fairCanvas(geometry) {
  const normals = geometry.attributes.normal,
    index = geometry.index.array
  const count = normals.count
  const original = normals.clone()
  const sum = new Float32Array(3 * count)
  const v = V(),
    authored = V()
  for (let pass = 0; pass < 8; pass++) {
    sum.fill(0)
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2]
      v.set(
        normals.getX(a) + normals.getX(b) + normals.getX(c),
        normals.getY(a) + normals.getY(b) + normals.getY(c),
        normals.getZ(a) + normals.getZ(b) + normals.getZ(c)
      )
      for (let j = i; j < i + 3; j++) {
        const k = 3 * index[j]
        sum[k] += v.x
        sum[k + 1] += v.y
        sum[k + 2] += v.z
      }
    }
    for (let i = 0; i < count; i++) {
      v.fromArray(sum, 3 * i)
      if (v.lengthSq() > 0.001) {
        v.normalize()
        // Preserve sharp turns under the yard and around doubled cloth.
        authored.fromBufferAttribute(original, i)
        const keep = T.MathUtils.smoothstep(v.dot(authored), 0.62, 0.88)
        if (keep < 1) v.lerp(authored, 1 - keep).normalize()
        normals.setXYZ(i, v.x, v.y, v.z)
      }
    }
  }
  normals.needsUpdate = true
}

function bench() {
  const { part, finish } = workshop()
  const add = (g, c, t = 'paint') =>
    part(t, g, c, t === 'metal' ? 0.32 : 0.49, t === 'metal' ? 0.59 : 0, 0.96)
  const orient = (g, axis, p) =>
    g
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, axis.clone().normalize()))
      .translate(...p.toArray())
  function rod(a, b, r, c = iron, t = 'metal', n = 12) {
    const d = b.clone().sub(a)
    add(orient(new T.CylinderGeometry(r, r, d.length(), n), d, a.clone().lerp(b, 0.5)), c, t)
  }
  function hoop(p, axis, r, t, c = iron, mat = 'metal', n = 32) {
    add(orient(new T.TorusGeometry(r, t, 7, n).rotateX(-PI / 2), axis, p), c, mat)
  }
  function line(pts, r, c = tar, t = 'cloth', n = 20) {
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, r, 8), c, t)
  }
  const ball = (p, r, c = gilt, t = 'metal') =>
    add(new T.SphereGeometry(r, 14, 10).translate(...p.toArray()), c, t)
  function turn(a, b, profile, c = oak, t = 'wood', n = 18) {
    const d = b.clone().sub(a),
      l = d.length()
    add(
      orient(
        new T.LatheGeometry(
          profile.map(([h, r]) => new T.Vector2(r, h * l)),
          n
        ),
        d,
        a
      ),
      c,
      t
    )
  }
  function flush(parent, M) {
    for (const [type, g] of finish()) {
      const mesh = new T.Mesh(g, M[type])
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData.decorative = true
      parent.add(mesh)
    }
  }
  return { add, rod, hoop, line, turn, ball, flush }
}
// The handle leans against the screen. The free yarn ends follow the
// crown and sheer instead of rotating rigidly with that handle.
export function seatSwab(f, deckY) {
  const feet = []
  for (let i = 0; i < f.length; i += 12) {
    if (
      f[i + 10] !== 3 ||
      Math.abs(f[i] + 16.55) > 0.21 ||
      Math.abs(f[i + 2] - 2.2) > 0.25 ||
      Math.abs(f[i + 3] - 0.011) > 0.0001
    )
      continue
    const floor = deckY(f[i + 4], 7.25, f[i + 6])
    if (Math.abs(f[i + 5] - floor) > 0.046 || f[i + 1] <= f[i + 5]) continue
    f[i + 5] = floor + f[i + 3] * 0.85
    feet.push(i)
  }
  return feet
}
export function exterior(F, J, node, body, M, deckY, onGripe) {
  const stats = { balusters: 0, robands: 0, blocks: J.blocks.length }
  const { add, rod, hoop, line, turn, ball, flush } = bench()
  stats.boatLashings = lashBoats(
    F,
    (p, side) => {
      rod(p.clone().addScaledVector(Z, -0.063 * side), p, 0.018)
      hoop(p.clone().addScaledVector(Y, 0.032), V(1, 0, 0), 0.036, 0.01, iron, 'metal', 12)
      // The chock feet span open air between the exported athwartship skids.
      // Seat each end on a short fore-and-aft timber let into those skids.
      const [aft, forward] = p.x > 8 ? [8.2, 10.6] : p.x > 4.4 ? [4.4, 5.8] : [2.9, 4.4]
      const bearing = p.y - 0.24
      const supportZ = p.z - side * 0.204
      add(
        new T.BoxGeometry(forward - aft - 0.25, 0.156, 0.157).translate(
          (aft + forward) / 2,
          bearing - 0.075,
          supportZ
        ),
        oak,
        'wood'
      )
    },
    onGripe
  )
  broadside(J, node, M, { add, rod, hoop, line, turn, ball }, stats, F, deckY)
  channels(F, node, M, add, stats)
  transom(node, M, { add, rod, hoop, line, turn, ball }, stats)
  // Secure the signal locker against the deck camber. A retaining batten
  // along each shelf stops the rolled flags working forward in a seaway.
  for (const z of [-1.143, 0, 1.143]) {
    const a = V(-30.18, 11.415, z),
      b = V(-30.18, 11.46, z)
    turn(
      a,
      b,
      [
        [0, 0.041],
        [1, 0.041],
      ],
      oak
    )
  }
  for (const h of [11.475, 11.792, 12.109]) {
    rod(V(-29.933, h + 0.026, -1.194), V(-29.933, h + 0.026, 1.194), 0.011, honey, 'wood')
    for (let i = -4; i <= 4; i++) rod(V(-30.033, h, i * 0.3), V(-29.933, h + 0.026, i * 0.3), 0.009, iron)
  }
  // Lantern leadwork, rolled edges, vents and supporting knees.
  for (const [z, h, s] of [
    [0, 15.6, 1.25],
    [2.9, 14.75, 1],
    [-2.9, 14.75, 1],
  ]) {
    const at = (r, y, a) => V(-33.4406 + s * r * Math.cos(a), h + y * s, z + s * r * Math.sin(a))
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3,
        b = a + PI / 3
      for (const y of [-0.16, 0.038, 0.235, 0.406, 0.465]) {
        const r = y > 0.42 ? 0.457 : 0.298 + 0.215 * (y + 0.18)
        rod(at(r, y, a), at(r, y, b), s * (y > 0.39 ? 0.014 : 0.008), gilt)
      }
      for (const t of [0.333, 0.667]) {
        const mid = (r, y) => at(r, y, a).lerp(at(r, y, b), t)
        rod(mid(0.298, -0.18), mid(0.43, 0.42), 0.007 * s, iron)
      }
      line([at(0.451, 0.485, a), at(0.331, 0.638, a), at(0.2, 0.75, a), at(0.101, 0.798, a)], 0.014 * s, gilt)
      ball(at(0.447, 0.477, a), 0.023 * s)
      for (const t of [0.28, 0.5, 0.72])
        ball(at(0.394, 0.566, a).lerp(at(0.394, 0.566, b), t), 0.021 * s, tar, 'paint')
    }
    ball(at(0, 1.055, 0), 0.05 * s)
    for (const side of [-1, 1]) {
      const end = V(-32.83, h - 1.37, z + 0.29 * side)
      line([at(0, -0.445, 0), V(-33.25, h - 0.89, z + 0.17 * side), end], 0.031, iron, 'metal')
      rod(end, V(-32.33, h - 1.53, z + 0.29 * side), 0.03, iron)
    }
  }
  // A knotted safety net along each sweep of the head rail.
  for (const side of [-1, 1]) {
    const foot = new T.CatmullRomCurve3(
      [
        [25.6, 9.86, 4.15],
        [26.9, 8.35, 3.55],
        [28.7, 7.72, 2.35],
        [30.6, 7.65, 1.3],
        [31.4, 8.02, 0.84],
      ].map(([x, y, z]) => V(x, y, z * side)),
      false,
      'catmullrom',
      0.5
    )
    const point = (j, k) => {
      const t = 0.18 + (0.812 * j) / 32
      const p = foot.getPoint(t),
        f = k / 5
      p.y += 0.035 + (0.69 + 0.23 * Math.sin(t * PI)) * f
      p.z -= side * 0.085 * f
      return p
    }
    for (let j = 0; j <= 32; j += 8) {
      const a = point(j, 0),
        b = point(j, 5)
      rod(a, b, 0.027, tar)
      ball(b, 0.039, gilt)
      rod(a.clone().addScaledVector(Y, -0.105), a, 0.037, iron)
    }
    for (const j of [0, 5])
      line(
        Array.from({ length: 33 }, (_, k) => point(k, j)),
        0.017,
        flax,
        'cloth',
        64
      )
    for (let j = 0; j < 32; j++)
      for (let k = 0; k < 5; k++) {
        const q = (j + k) % 2
        rod(point(j, k + q), point(j + 1, k + 1 - q), 0.0075, flax, 'cloth', 6)
      }
  }
  // Boom irons and the saddle beneath the jibboom, in the original spar frame.
  const A = V(Math.sqrt(0.75), 0.5, 0),
    N = V(-0.5, Math.sqrt(0.75), 0)
  const bs = (x, y = 0, z = 0) => V(27.5, 8.9, z).addScaledVector(A, x).addScaledVector(N, y)
  const rad = (x) =>
    0.46 -
    0.01 * Math.min(1, x / 4) -
    0.04 * Math.max(0, Math.min(1, (x - 4) / 5)) -
    0.1 * Math.max(0, (x - 9) / 8.6)
  for (const x of [2.2, 5]) {
    const r = rad(x)
    for (let j = 0; j < 9; j++) hoop(bs(x + j * 0.075), A, r + 0.026, 0.037, tar, 'cloth', 44)
    for (const side of [-1, 1])
      for (const d of [-0.094, 0.692]) {
        const P = bs(x + d, 0.26, side * 0.344)
        rod(P, bs(x + d, 0.398, side * 0.303), 0.057, oak, 'wood')
      }
  }
  for (const x of [1.2, 4.2, 7.2, 8.7, 10.2, 11.7, 13.2, 14.7, 16.2]) {
    const r = rad(x)
    for (const d of [-0.055, 0.055]) hoop(bs(x + d), A, r + 0.016, 0.009, honey, 'paint', 48)
    for (let i = 0; i < 8; i++)
      ball(
        bs(x, (r + 0.019) * Math.cos((i * PI) / 4), (r + 0.019) * Math.sin((i * PI) / 4)),
        0.014,
        honey,
        'paint'
      )
  }
  for (const [a, b, offset, r] of [
    [11.62, 16.86, 0.68, 0.205],
    [21.14, 27.13, 0.98, 0.114],
  ]) {
    for (const x of [a, b]) {
      const base = offset > 0.8 ? 0.68 : 0,
        lower = base ? 0.19 : rad(x)
      hoop(bs(x, offset), A, r, 0.022, iron)
      hoop(bs(x, base), A, lower + 0.012, 0.022, iron)
      for (const side of [-1, 1]) rod(bs(x, base, side * lower), bs(x, offset, side * r), 0.025, iron)
      for (let i = 0; i < 4; i++) hoop(bs(x + 0.055 + 0.031 * i, offset), A, r - 0.003, 0.016, flax, 'cloth')
    }
  }
  for (const [x, y, r] of [
    [17.35, 0, 0.327],
    [17.35, 0.68, 0.204],
    [27.6, 0.68, 0.143],
    [27.6, 0.98, 0.112],
  ]) {
    for (const q of [-1, 1]) hoop(bs(x + q * (x > 20 ? 0.11 : 0.19), y), A, r, 0.022, iron)
  }
  for (const s of [-1, 1]) {
    for (const x of [15.72, 16.18, 16.75]) {
      rod(bs(x, 0.2, s * 0.32), bs(x, 0.2, s * 0.562), 0.035, iron)
      ball(bs(x, 0.2, s * 0.554), 0.046, honey, 'paint')
    }
    for (const x of [17.12, 17.56])
      for (const y of [-0.28, 0.36, 0.91]) ball(bs(x, y, s * 0.396), 0.039, iron)
  }
  for (const [x, h, r] of [
    [27.8, 0.68, 0.156],
    [31.66, 0.98, 0.081],
    [34.03, 0.98, 0.064],
    [34.31, 0.98, 0.061],
  ]) {
    for (let j = -2; j <= 2; j++) hoop(bs(x + 0.024 * j, h), A, r, 0.013, tar, 'cloth', 28)
  }
  // End fitting and turned collar on the dolphin striker.
  const toe = bs(17.6, 0.1).add(V(0.35, -5, 0))
  for (const h of [0.035, 0.12, 0.3, 0.377])
    hoop(toe.clone().add(V(-h * 0.07, h, 0)), V(-0.07, 1, 0), 0.077, 0.012, iron)
  ball(toe, 0.081, tar, 'paint')
  for (const [x, y, r] of [
    [13.6, -0.62, 0.165],
    [25, 0.42, 0.1],
  ]) {
    for (let j = -3; j <= 3; j++) {
      const off = j * 0.048
      line(
        [
          bs(x + off, y, r),
          bs(x + off, y - 0.8 * r, 0),
          bs(x + off, y, -r),
          bs(x + off, y * 0.48, -0.26),
          bs(x + off, x < 20 ? 0.366 : 0.88, 0),
          bs(x + off, y * 0.48, 0.26),
          bs(x + off, y, r),
        ],
        0.024,
        tar,
        'cloth',
        32
      )
    }
  }
  flush(body, M)
  // Attach to the live yard nodes, following both bracing and vertical travel.
  for (const mast of J.masts)
    for (const [k, yard] of Object.entries(mast.yards)) {
      const parent = node['Spar_' + mast.name + '_' + k]
      if (!parent) continue
      const { rod, hoop, line, flush } = bench(),
        u = V(...yard.u).normalize(),
        c = V(...yard.c),
        n = V(-u.z, 0, u.x).normalize()
      const pt = (x, y = 0, d = 0) =>
        c.clone().addScaledVector(u, x).addScaledVector(Y, y).addScaledVector(n, d)
      const radius = (x) => {
        const t = (Math.abs(x) * 2) / yard.L
        const r = [0, 0.25, 0.5, 0.75, 0.94, 1],
          f = [1, 0.97, 0.875, 0.7, 0.46, 0.42]
        const i = Math.max(
          1,
          r.findIndex((a) => a >= t)
        )
        return yard.d * 0.5 * T.MathUtils.lerp(f[i - 1], f[i], (t - r[i - 1]) / (r[i] - r[i - 1]))
      }
      const sail = J.sails[mast.name + '_' + (k === 'c' ? 'course' : k)]
      if (sail) {
        const count = Math.ceil((2 * sail.hw) / 0.65)
        for (let j = 0; j <= count; j++) {
          const x = sail.hw * ((j / count) * 2 - 1),
            r = radius(x) + 0.013
          const foot = pt(x, sail.o[1] - yard.c[1] - 0.008)
          const pts = [foot]
          for (let i = 0; i <= 12; i++) {
            const a = -0.39 * PI + (i * 1.78 * PI) / 12
            pts.push(pt(x, r * Math.sin(a), r * Math.cos(a)))
          }
          pts.push(foot)
          line(pts, 0.014, flax, 'cloth', 22)
          stats.robands++
        }
      }
      for (const s of [-1, 1]) {
        for (const t of [0.475, 0.775, 0.92, 0.982]) {
          const x = (s * t * yard.L) / 2
          for (let q = -1; q <= 1; q++) hoop(pt(x + 0.032 * q), u, radius(x) + 0.008, 0.016, tar, 'cloth', 20)
        }
        if ('ct'.includes(k) && !(mast.name === 'mizzen' && k === 'c')) {
          for (const t of [0.66, 0.985]) {
            const x = (s * t * yard.L) / 2
            rod(pt(x, 0, radius(x) * 0.8), pt(x, 0.34 * yard.d, 0.62 * yard.d), 0.032, iron)
            hoop(pt(x, 0.34 * yard.d, 0.62 * yard.d), u, yard.d * 0.145, 0.023, iron)
          }
        }
      }
      flush(parent, M)
    }
  return stats
}
