import { textureContext } from './texels.js'
import { BALLAST } from './hold.js'
import { plankDepth } from './deckLevel.js'
import { binnacleX, binnacleBase } from './helmLayout.js'
import { finishes } from './finishes.js'
import { chairDrape } from './cabinDetails.js'
import { clothProbe } from './axisProbe.js'
import { openCockpit } from './orlopJoinery.js'
import { cotRecess, slungCots } from './slungCots.js'
import { cotShell, leafCenter, diningLinen, diningSurface } from './cabinFit.js'
import { hatches, buildGrate } from './hatches.js'
import { curtains } from './applied.js'
import yardData from './materials/yard.json'
import messEyes from './materials/messEyes.json'
import hangers from './materials/hangers.json'
import { battensAt, boredBoard, bush, slingSpacing } from './messBoards.js'
import linen from './materials/cloth.json'
import { wool, patterns } from './woolD.js'
import { fittings } from './walk.js'
// Dimensions in ship coordinates.
import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture, uv } from 'three/tsl'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
import { S } from './sky.js'
const V = (...v) => new T.Vector3(...v)
const pitch = [0.018, 0.016, 0.015],
  iron = [0.039, 0.034, 0.026],
  oak = [0.24, 0.126, 0.056],
  bronze = [0.45, 0.241, 0.068],
  dark = [0.061, 0.023, 0.011]
const bone = [0.62, 0.575, 0.45],
  rope = [0.49, 0.378, 0.225],
  chalk = [0.456, 0.549, 0.546],
  blue = [0.022, 0.035, 0.054],
  white = [0.72, 0.685, 0.582]
// The small lanterns were exported with only the first length of cord.
// Complete the existing strip, without giving a separate line a second end.
export function lanternLeads(f) {
  const seats = []
  for (let i = 0; i < f.length; i += 12) {
    if (
      Math.abs(f[i + 3] - 0.006) > 0.0001 ||
      Math.abs(f[i] - f[i + 4]) > 0.003 ||
      Math.abs(f[i + 2] - f[i + 6]) > 0.002
    )
      continue
    const span = f[i + 5] - f[i + 1]
    if (Math.min(Math.abs(span - 0.15), Math.abs(span - 0.18)) > 0.002 || f[i + 5] > 8.5) continue
    const eye = hangers.find(([x, , z]) => Math.abs(x - f[i]) < 0.001 && Math.abs(z - f[i + 2]) < 0.001)
    if (!eye || eye[1] - f[i + 1] < 0.13 || eye[1] - f[i + 1] > 0.88) throw Error('Unseated lantern')
    f[i + 5] = eye[1] - 0.065
    seats.push({ eye, foot: [f[i], f[i + 1] + 0.019, f[i + 2]], end: f[i + 5] })
  }
  if (seats.length !== hangers.length) throw Error('Missing suspended lanterns')
  return seats
}
export function survey({ body, node, M, J, deckY, cutMask, U, paintings, hold }) {
  const { part, finish } = workshop(),
    stats = { posts: [], pillars: 0, messes: 0, buckets: 0, chairs: 0 },
    labels = []
  let sky = 0.055
  const add = (g, c, type = 'wood') =>
    part(type, g, c, type === 'metal' ? 0.34 : 0.47, type === 'metal' ? 0.64 : 0, sky)
  const box = (x, y, z, w, h, d, c = dark, t) => add(new T.BoxGeometry(w, h, d).translate(x, y, z), c, t)
  const rod = (a, b, r, c, t = 'wood', n = 14) => {
    const v = V(...b).sub(V(...a))
    const g = new T.CylinderGeometry(r, r, v.length(), n).applyQuaternion(
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize())
    )
    add(g.translate(...a.map((x, i) => (x + b[i]) / 2)), c, t)
  }
  const ring = (x, y, z, r, th, c = bronze, rot = 0) =>
    add(new T.TorusGeometry(r, th, 9, 32).rotateY(rot).translate(x, y, z), c, 'metal')
  const lathe = (x, y, z, profile, c, t = 'wood', n = 32) =>
    add(
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        n
      ).translate(x, y, z),
      c,
      t
    )
  function attach(g, m, shadow = true) {
    const o = new T.Mesh(g, m)
    o.castShadow = shadow
    o.receiveShadow = true
    o.userData.decorative = true
    body.add(o)
  }
  stats.grates = []
  stats.coamingsRemoved = 0
  for (const o of node.Static_outside.children) {
    if (!o.geometry.index || ![M.grating, M.wood].includes(o.material)) continue
    const g = o.geometry
    replaceParts(g, components(g), (b) => {
      const [x, y, z] = b.mid
      const spec = hatches.find(([cx, deck, w, d]) => {
        const pad = o.material === M.wood ? 0.24 : 0
        return (
          Math.abs(x - cx) < 0.005 &&
          Math.abs(z) < 0.005 &&
          Math.abs(y - deckY(x, deck)) < 0.24 &&
          Math.abs(b.size[0] - w - pad) < 0.005 &&
          Math.abs(b.size[2] - d - pad) < 0.005
        )
      })
      if (!spec) return false
      if (o.material === M.grating) stats.grates.push(buildGrate(spec, deckY, box))
      else stats.coamingsRemoved++
      return true
    })
  }
  const inside = node.Static_inside.children
  const near = (a, b) => Math.abs(a - b) < 0.004
  // Fit a turned shaft between the existing beam and the stepped foot.
  const peg = inside.find((o) => o.material === M.wood).geometry.attributes.position
  for (let i = 0; i < peg.count; i++) {
    const x = peg.getX(i),
      y = peg.getY(i),
      z = peg.getZ(i)
    if (Math.abs(x - 22.5) < 0.016 && z > 0.06 && z < 0.18 && y > 7.44 && y < 7.51) peg.setZ(i, z + 0.85)
  }
  peg.needsUpdate = true
  const painted = inside.find((o) => o.material === M.paint).geometry
  const trim = components(painted, (r, g) => near(r, 0.721) && near(g, 0.548))
  replaceParts(painted, trim, (b) => {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    if (
      Math.abs(z) > 0.015 ||
      w < 0.202 ||
      w > 0.24 ||
      h < 1.5 ||
      h > (near(w, 0.225) && near(d, 0.214) && b.lo[1] < -1.43 ? 3.28 : 2.5) ||
      d > 0.24
    )
      return false
    const base = b.lo[1]
    // Shift the entire turned post, peg and coat clear of the bowsprit heel.
    const station = Math.abs(x - 22.5) < 0.02 && base > 5 ? 0.85 : 0
    const c = y < 0 ? blue : dark
    box(x, base + 0.16, station, 0.205, 0.32, 0.205, c)
    box(x, base + 0.028, station, 0.22, 0.056, 0.22, pitch)
    box(x, base + h - 0.117, station, 0.21, 0.25, 0.21, c)
    box(x, base + h - 0.023, station, 0.252, 0.05, 0.252, pitch)
    lathe(
      x,
      base,
      station,
      [
        [0.094, 0.306],
        [0.102, 0.32],
        [0.102, 0.345],
        [0.083, 0.37],
        [0.088, 0.385],
        [0.089, 0.406],
        [0.079, 0.425],
        [0.09, h * 0.49],
        [0.074, h - 0.372],
        [0.094, h - 0.36],
        [0.094, h - 0.332],
        [0.077, h - 0.32],
        [0.077, h - 0.284],
        [0.106, h - 0.267],
        [0.11, h - 0.236],
      ],
      c
    )
    // The master leaves 300 mm to the *top* of the next deck. Fit
    // both the head and its wider bearer to the rising underside.
    const floor = base + h + 0.3
    const level = [0.62, 2.9, 5.1, 7.25].find((t) => Math.abs(deckY(x, t) - floor) < 0.005)
    if (level === undefined) throw Error('Check post head level at ' + x)
    const head = (width, depth, drop) => {
      const g = box(x, floor - drop / 2, station, width, drop, depth, c)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) > floor - 0.001) {
          p.setY(i, deckY(p.getX(i), level, p.getZ(i)) - plankDepth + 0.012)
        }
    }
    head(0.193, 0.193, 0.302)
    head(0.39, 0.245, 0.131)
    box(x, floor - 0.13, station, 0.3, 0.031, 0.22, pitch)
    stats.posts.push({ x, z: station, lo: base, level })
    stats.pillars++

    return true
  })
  // scripts/yard/slings.py traces the clear leads and the underside of
  // the actual knee or overhead timber at each eye. Preserve the table
  // bored through the batten, with a stopper at its lower end.
  stats.messLeads = []
  const eyes = workshop()
  const eyeBolt = (a, b, c, rot) => {
    const mount = (g) => eyes.part('metal', g, iron, 0.47, 0.57, 0.08)
    mount(new T.CylinderGeometry(0.025, 0.021, 0.024, 10).translate(a, b - 0.004, c))
    mount(new T.TorusGeometry(0.021, 0.006, 6, 14).rotateY(rot).translate(a, b - 0.034, c))
    add(
      new T.TorusGeometry(0.014, 0.006, 6, 12).rotateY(rot + Math.PI / 2).translate(a, b - 0.06, c),
      rope,
      'cloth'
    )
  }
  for (const [x, y, z] of hangers) {
    eyeBolt(x, y, z, 0)
    rod([x, y - 0.087, z], [x, y - 0.064, z], 0.0085, rope, 'cloth', 9)
  }
  for (const o of inside)
    if (o.material === M.deck) {
      for (const b of components(o.geometry)) {
        const [w, h, d] = b.size,
          [x, y, z] = b.mid
        if (!near(w, 0.62) || !near(d, 2) || !near(h, 0.04) || Math.abs(z) < 2.5) continue
        const station = Math.round(x * 10)
        const key = station + '/' + Math.sign(z)
        const hooks = messEyes[key]
        if (!hooks) throw Error('Unfitted mess station ' + key)
        for (const s of [-1, 1]) {
          const q = battensAt(x, z)[(s + 1) / 2]
          for (const side of [-1, 1]) {
            const corner = s + 1 + (side + 1) / 2
            const [a, b, c] = hooks[corner]
            const end = b - 0.065,
              foot = x + side * slingSpacing
            const anchor = [a, end, c]
            stats.messLeads.push({ key, corner, eye: hooks[corner], foot: [foot, y + 0.031, q] })
            eyeBolt(a, b, c, Math.atan2(q - c, a - foot))
            const lashing = [foot, y + 0.031, q]
            rod(lashing, anchor, 0.011, rope, 'cloth', 10)
            const hitch = (t) => anchor.map((v, i) => v + ((lashing[i] - v) * t) / (end - y - 0.031))
            for (const t of [0.012, 0.018, 0.024]) rod(hitch(t), hitch(t + 0.005), 0.0138, rope, 'cloth', 9)
            rod([foot, y - 0.034, q], lashing, 0.011, rope, 'cloth', 10)
            add(bush(foot, y, q), iron, 'metal')
            // The line runs through the board and batten before the stopper.
            const stop = foot
            rod([foot, y - 0.029, q], [foot, y - 0.113, q], 0.011, rope, 'cloth', 10)
            for (const shift of [-1, 1])
              add(
                new T.TorusGeometry(0.014, 0.008, 6, 12)
                  .rotateX(Math.PI * 0.5 + shift * 0.45)
                  .translate(stop, y - 0.087 + shift * 0.005, q),
                rope,
                'cloth'
              )
          }
          add(boredBoard(x, y - 0.044, q, 0.62, 0.049, 0.077, [q], 0.003), oak)
        }
        // The eased tabletop now includes the edge strip in its outer width.
        stats.messes++
      }
    }
  for (const [type, geometry] of eyes.finish()) {
    const mesh = new T.Mesh(geometry, M[type])
    mesh.name = 'Mess suspension eyes'
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
  // Rows of black leather buckets on iron hooks with a painted crown and royal cypher.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = textureContext(canvas)
  ctx.fillStyle = ctx.strokeStyle = '#d6a853'
  // Interlaced brush strokes below the crown, with a long returning tail.
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [weight, stroke] of [
    [9, 'M139 143 C154 108 110 104 81 132 C52 159 49 209 90 206 C113 204 130 181 134 164'],
    [5, 'M103 167 Q128 160 153 164 M134 164 C123 206 105 228 78 226 C53 225 45 211 56 204'],
    [
      8,
      'M107 204 C141 205 147 120 172 119 M128 132 C175 95 220 116 197 148 C187 161 163 167 145 165 C185 162 165 219 201 207',
    ],
    [4, 'M201 207 Q211 201 204 194 M64 150 Q57 171 74 170 Q85 168 81 158 M145 165 C99 187 90 157 108 152'],
  ]) {
    ctx.lineWidth = weight
    ctx.stroke(new Path2D(stroke))
  }
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(84, 84)
  ctx.lineTo(65, 36)
  ctx.quadraticCurveTo(108, 25, 103, 65)
  ctx.lineTo(128, 23)
  ctx.lineTo(153, 65)
  ctx.quadraticCurveTo(148, 25, 191, 36)
  ctx.lineTo(172, 84)
  ctx.closePath()
  ctx.stroke()
  ctx.fillRect(82, 91, 92, 6)
  ctx.fillRect(125, 3, 6, 22)
  ctx.fillRect(117, 9, 22, 5)
  ctx.lineWidth = 3
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(128, 25)
    ctx.bezierCurveTo(128 + s * 35, 11, 128 + s * 32, 58, 128 + s * 18, 82)
    ctx.stroke()
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath()
      ctx.arc(128 + s * i * 8, 78, 2.6, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  // Small losses in the painted stamp, stable across recaptures.
  for (let i = 0; i < 280; i++) ctx.clearRect((i * 83) % 256, (i * i * 17 + i * 31) % 251, 2, 2)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  paintings?.set('bucket', map)
  function bucket(x, y, z, across = false) {
    lathe(
      x,
      y,
      z,
      [
        [0, 0],
        [0.097, 0],
        [0.102, 0.014],
        [0.098, 0.026],
        [0.131, 0.249],
        [0.137, 0.253],
        [0.137, 0.272],
        [0.123, 0.272],
        [0.117, 0.241],
        [0.088, 0.027],
        [0, 0.027],
      ],
      [0.032, 0.023, 0.021],
      'paint',
      48
    )
    // Rotate the leather, handle and brass lugs together about the hook.
    const turn = across ? Math.PI / 2 : Math.sign(z) * (0.095 + 0.2 * Math.sin(7 * x))
    for (const s of [-1, 1]) {
      const at = (r, h) => [x + s * r * Math.cos(turn), y + h, z - s * r * Math.sin(turn)]
      // Fold a broad leather bail onto the pair of suspension rings.
      const strap = (bottom, top) => {
        const delta = V(...top).sub(V(...bottom))
        const centre = V(...top).lerp(V(...bottom), 0.5)
        const strip = new T.BoxGeometry(0.006, delta.length(), 0.027)
          .rotateZ(-Math.atan2(delta.x * Math.cos(turn) - delta.z * Math.sin(turn), delta.y))
          .rotateY(turn)
          .translate(...centre.toArray())
        add(strip, [0.032, 0.023, 0.021], 'paint')
      }
      strap(at(0.124, 0.261), at(-0.003, 0.42))
      strap(at(0.134, 0.222), at(0.134, 0.253))
      rod(at(0.115, 0.243), at(0.143, 0.243), 0.009, bronze, 'metal')
      ring(...at(0.132, 0.245), 0.019, 0.004, bronze, Math.PI / 2 + turn)
      const g = new T.CylinderGeometry(
        0.128,
        0.1055,
        0.155,
        24,
        1,
        true,
        s < 0 ? Math.PI - 0.68 : -0.68,
        1.36
      )
      g.rotateY(turn)
      labels.push(g.translate(x, y + 0.143, z))
    }
    ring(x, y + 0.426, z, 0.024, 0.005, iron, Math.PI / 2)
    for (const [h, r] of [
      [0.021, 0.101],
      [0.237, 0.13],
      [0.264, 0.136],
    ])
      add(
        new T.TorusGeometry(r, 0.003, 6, 44).rotateX(Math.PI / 2).translate(x, y + h, z),
        [0.075, 0.046, 0.026],
        'paint'
      )
    for (const [h, r] of [
      [0.019, 0.101],
      [0.259, 0.137],
    ])
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10 + turn
        add(
          new T.IcosahedronGeometry(0.0036, 0).translate(x + r * Math.cos(a), y + h, z + r * Math.sin(a)),
          bronze,
          'metal'
        )
      }
    // Overlap down one side of the taper, between the two bands.
    for (let j = 0; j < 9; j++) {
      const h = 0.04 + j * 0.024
      const r = 0.098 + (0.033 * (h - 0.026)) / 0.223
      const a = turn + 0.24
      add(
        new T.IcosahedronGeometry(0.0038, 0).translate(x + r * Math.cos(a), y + h, z - r * Math.sin(a)),
        iron,
        'metal'
      )
    }
    stats.buckets++
  }
  function rack(x0, x1, y, z, spacing) {
    rod([x0, y(x0), z], [x1, y(x1), z], 0.023, iron, 'metal')
    for (const x of [x0 + 0.06, x1 - 0.06]) rod([x, y(x), z], [x, y(x) + 0.331, z], 0.011, iron, 'metal')
    for (let x = x0 + 0.32; x < x1 - 0.2; x += spacing) bucket(x, y(x) - 0.434, z)
  }
  fittings(deckY, () => {}, rack)
  // 06-06 and the Hisgett wheel study. Keep the stair openings free.
  const frontPaint = node.Static_outside.children.find((o) => o.material === M.paint).geometry
  const oldPails = components(frontPaint).filter(
    (b) => Math.abs(b.mid[0] + 16.38) < 0.01 && b.faces.length === 140 && Math.abs(b.size[0] - 0.26) < 0.01
  )
  replaceParts(frontPaint, oldPails, () => true)
  sky = 0.89
  rod([-16.351, 10.733, -3.25], [-16.351, 10.733, 3.25], 0.022, iron, 'metal')
  for (let i = -7; i <= 7; i++) {
    const z = i * 0.421
    rod([-16.6, 10.733, z + 0.21], [-16.35, 10.733, z + 0.21], 0.014, iron, 'metal')
    bucket(-16.35, 10.3, z, true)
  }
  sky = 0.055
  const mark = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  mark.name = 'Royal cypher'
  mark.userData.stamp = canvas
  const ink = texture(map, uv())
  mark.maskNode = cutMask().and(ink.a.greaterThan(0.45))
  mark.colorNode = ink.rgb.mul(S.day.mul(0.27).add(U.lamps.mul(0.135)).add(0.003))
  attach(mergeGeometries(labels), mark, false)
  // Dark coamings and knotted diamond netting. Leave the ladder ends open.
  function rail(a, b, level, z, net = true) {
    const y = (x) => deckY(x, level, z)
    const n = Math.ceil((b - a) / 0.156),
      dx = (b - a) / n
    const v = (i, j) => [a + dx * i, y(a + dx * i) + 0.105 + j * 0.13066, z]
    for (const x of [a, b]) {
      lathe(
        x,
        y(x),
        z,
        [
          [0.048, 0],
          [0.048, 0.11],
          [0.032, 0.14],
          [0.032, 0.79],
          [0.049, 0.81],
          [0.049, 0.84],
          [0.04, 0.853],
          [0.04, 0.922],
          [0.024, 0.943],
          [0, 0.946],
        ],
        pitch,
        'metal',
        14
      )
      ring(x, y(x) + 0.882, z, 0.042, 0.008, pitch, Math.PI / 2)
    }
    rod(v(0, 0), v(n, 0), 0.014, rope, 'cloth')
    rod(v(0, 6), v(n, 6), 0.023, rope, 'cloth')
    if (net)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 6; j++) {
          const k = (i + j) % 2
          rod(v(i, j + k), v(i + 1, j + 1 - k), 0.007, rope, 'cloth', 7)
          if (k === 0 && i > 0 && j > 0)
            add(new T.SphereGeometry(0.013, 7, 5).translate(...v(i, j)), [0.383, 0.276, 0.157], 'cloth')
        }
  }
  fittings(
    deckY,
    (a, b, d, z) => {
      sky = d > 7 ? 0.85 : 0.045
      rail(a, b, d, z)
    },
    () => {}
  )
  for (const s of [-1, 1]) {
    for (const level of [2.9, 0.62]) {
      for (const [a, b, z] of [
        [-9.36, -7.15, 1.095],
        [4.04, 7.12, 1.31],
      ]) {
        const count = Math.floor((b - a) / 0.184)
        for (let i = 0; i < count; i++) {
          const x = a + ((i + 0.5) * (b - a)) / count,
            y = deckY(x, level, z)
          box(x, y + 0.042, s * z, (b - a) / count + 0.002, 0.094, 0.16, dark)
          add(
            new T.SphereGeometry(0.074, 24, 16).translate(x, y + 0.134, s * z),
            [0.032, 0.032, 0.034],
            'metal'
          )
        }
      }
    }
  }
  // Dining furniture, turned chair splats and the two fielded sideboards.
  sky = 0.064
  const timber = inside.find((o) => o.material === M.wood).geometry
  const seats = []
  for (const [cx, step, n, z, level] of [
    [-22.9, 0.7, 5, 1.05, 5.1],
    [-26.2, 0.8, 6, 0.98, 2.9],
  ]) {
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const x = cx + i * step,
          y = deckY(x, level, z)
        seats.push([x, y, s * z])
        const pos = (h) => s * (z + 0.2 + 0.117 * (h - 0.44))
        for (const u of [-0.13, -0.065, 0, 0.065, 0.13]) {
          const X = x + u
          rod([X, y + 0.461, pos(0.461)], [X, y + 0.926, pos(0.926)], 0.011, dark)
          for (const h of [0.53, 0.837])
            lathe(
              X,
              y + h,
              pos(h),
              [
                [0.012, -0.038],
                [0.018, -0.023],
                [0.019, 0.002],
                [0.013, 0.024],
              ],
              dark,
              'wood',
              10
            )
        }
        box(x, y + 0.49, pos(0.49), 0.425, 0.044, 0.031, dark)
        for (const q of [-1, 1]) {
          box(x + q * 0.201, y + 0.414, s * z, 0.036, 0.059, 0.425, dark)
          rod([x + 0.2 * q, y + 0.17, s * z - 0.2], [x + 0.2 * q, y + 0.17, s * z + 0.2], 0.013, dark)
        }
        for (const a of [-0.2, 0.2])
          for (const b of [-0.2, 0.2]) {
            const X = x + a,
              Z = s * z + b,
              h = deckY(X, level, Z)
            lathe(
              X,
              h,
              Z,
              [
                [0.021, -0.005],
                [0.026, 0.003],
                [0.026, 0.016],
                [0.024, 0.019],
                [0.024, 0.041],
                [0.028, 0.048],
                [0.023, 0.061],
                [0.017, 0.063],
              ],
              dark
            )
          }
        // Recessed top rail and individual brass pins.
        box(x, y + 0.913, pos(0.913), 0.413, 0.042, 0.028, dark)
        for (const q of [-1, 1])
          rod(
            [x + q * 0.16, y + 0.913, pos(0.913)],
            [x + q * 0.16, y + 0.913, pos(0.913) + s * 0.019],
            0.007,
            bronze,
            'metal'
          )
        stats.chairs++
      }
  }
  replaceParts(
    timber,
    components(timber, (r, g) => near(r, 0.4243) && near(g, 0.2408)),
    (b) => {
      const [x, y, z] = b.mid
      return (
        near(b.size[0], 0.42) &&
        near(b.size[1], 0.07) &&
        seats.some(
          ([a, h, c]) => near(x, a) && Math.abs(z - c) < 0.29 && (near(y - h, 0.62) || near(y - h, 0.78))
        )
      )
    }
  )
  for (const s of [-1, 1]) {
    const y = deckY(-23, 5.1, 2.8)
    for (let i = -1; i < 2; i++) {
      const z = s * 2.8 + i * 0.417
      for (const [h, H] of [
        [0.36, 0.564],
        [0.766, 0.167],
      ]) {
        box(-22.715, y + h, z, 0.025, H, 0.39, dark)
        box(-22.698, y + h, z, 0.021, H - 0.055, 0.34, [0.168, 0.038, 0.012])
        const a = h === 0.36 ? y + 0.55 : y + h
        ring(-22.663, a, z, 0.027, 0.004, bronze, Math.PI / 2)
        rod([-22.7, a + 0.025, z], [-22.66, a + 0.025, z], 0.008, bronze, 'metal')
      }
    }
  }

  // Fit the Blender cloth bake to the original attachment points.
  const fabric = inside.find((o) => o.material === M.cloth).geometry
  const textiles = components(fabric)
  const selectSize = ([a, b, c], w, h, d) => near(a, w) && near(b, h) && near(c, d)
  function patch(n, m, fn) {
    const geo = new T.PlaneGeometry(1, 1, n, m),
      p = geo.attributes.position
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) p.setXYZ(j * (n + 1) + i, ...fn(i / n, j / m, j * (n + 1) + i))
    geo.computeVertexNormals()
    return geo
  }
  function bind(points, r, c, t = 'cloth') {
    const g = new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((p) => V(...p))),
      Math.max(8, points.length * 2),
      r,
      7,
      false
    )
    add(g, c, t)
  }
  const sewing = [0.383, 0.276, 0.157]
  const slingBodies = textiles.filter((b) => near(b.size[0], 1.944) && near(b.size[2], 0.66))
  const berths = textiles.filter((b) => selectSize(b.size, 1.9, 0.34, 0.72))
  const remove = new Set([...slingBodies, ...berths])
  const tablecloth = textiles.find(
    (b) =>
      Math.abs(b.mid[0] - leafCenter) < 0.015 &&
      Math.abs(b.mid[1] - 7.033) < 0.003 &&
      Math.abs(b.size[2] - 1.3) < 0.005 &&
      b.size[0] > 3
  )
  if (tablecloth) {
    remove.add(tablecloth)
    const { point, count, rows } = diningLinen(linen.damask)
    // Keep the top flat under the plate feet. Split the normal at the
    // rolled edge so the vertical folds cannot shade across a place setting.
    const cap = [],
      faces = []
    for (let i = 0; i < count; i++) cap.push(...point(i, 0))
    cap.push(leafCenter, diningSurface, 0)
    for (let i = 0; i < count; i++) faces.push(count, (i + 1) % count, i)
    const top = new T.BufferGeometry()
    top.setAttribute('position', new T.Float32BufferAttribute(cap, 3))
    top.setIndex(faces)
    top.computeVertexNormals()
    const damask = (geo) => part('cloth', geo, [0.683, 0.652, 0.566], finishes.damask[0], 0, sky)
    damask(top)
    const skirt = patch(count, rows, (_, __, k) => point(k % (count + 1), Math.floor(k / (count + 1))))
    damask(skirt)
    for (const j of [rows - 1, rows]) {
      const hem = Array.from({ length: count }, (_, i) => V(...point(i, j)))
      add(
        new T.TubeGeometry(new T.CatmullRomCurve3(hem, true), count, 0.0019, 5, true),
        j === rows ? white : sewing,
        'cloth'
      )
    }
  }
  for (const b of slingBodies) {
    const [x, y, z] = b.mid,
      full = b.size[1] > 0.305
    const blanket = textiles.find(
      (q) =>
        near(q.size[0], 1.62) &&
        near(q.mid[0], x) &&
        Math.abs(q.mid[2] - z) < 0.06 &&
        Math.abs(q.mid[1] - y) < 0.1
    )
    if (blanket) remove.add(blanket)
    const [n, m, pts] = linen.cot
    const level = b.hi[1] - (full ? 0.1 : 0.05)
    const surface = (i, j, blank = false) => {
      const [a, d, h] = pts[j * (n + 1) + i]
      return [
        x + a,
        level +
          h * (full ? 1 : 0.85) +
          (blank ? 0.011 + 0.077 * Math.sin((j / m) * Math.PI) * Math.sin((i / n) * Math.PI) : 0),
        z + d * (blank ? 0.91 : 1),
      ]
    }
    add(
      patch(n, m, (u, v, k) => surface(k % (n + 1), Math.floor(k / (n + 1)))),
      bone,
      'cloth'
    )
    if (blanket) {
      const wrap = (i, j) => {
        const p = surface(i, j, true)
        const edge = Math.min(j, m - j, i - 2, n - 2 - i)
        p[1] -= 0.012 * Math.max(0, 1 - edge)
        p[1] += 0.009 * Math.sin(0.83 * i + 0.36 * j) * Math.sin((Math.PI * j) / m)
        return p
      }
      add(
        patch(n - 4, m, (u, v, k) => wrap((k % (n - 3)) + 2, Math.floor(k / (n - 3)))),
        [blanket.r ** 2, blanket.g ** 2, blanket.b ** 2],
        'cloth'
      )
      for (const i of [3, 4, n - 4, n - 3])
        bind(
          Array.from({ length: m + 1 }, (_, j) => wrap(i, j)),
          0.004,
          sewing
        )
    }
    for (const j of [0, m])
      bind(
        Array.from({ length: n + 1 }, (_, i) => surface(i, j)),
        0.006,
        sewing
      )
    for (const s of [-1, 1]) {
      const X = x + s * 1.35,
        loop = level + 0.33
      ring(X, loop, z, 0.024, 0.005, iron)
      rod([X, loop + 0.018, z], [X, deckY(X, y > 3 ? 5.1 : 2.9, z) - 0.036, z], 0.012, rope, 'cloth')
      for (let j = 2; j < m; j += 4)
        rod(surface(s < 0 ? 0 : n, j), [X, loop - 0.014, z], 0.0038, rope, 'cloth', 6)
    }
  }
  for (const b of berths) {
    const [x, y, z] = b.mid
    const linen = textiles.find(
      (q) => near(q.size[0], 1.843) && near(x, q.mid[0]) && near(z, q.mid[2]) && near(q.mid[1], y + 0.18)
    )
    const pillow = textiles.find(
      (q) =>
        near(q.size[0], 0.34) && near(q.mid[0], x + 0.722) && near(z, q.mid[2]) && near(q.mid[1], y + 0.23)
    )
    if (linen) remove.add(linen)
    if (pillow) remove.add(pillow)
    const quilt =
      x < -20
        ? [0.415, 0.197, 0.101]
        : x < -15
          ? [0.279, 0.028, 0.018]
          : linen
            ? [linen.r ** 2, linen.g ** 2, linen.b ** 2]
            : bone
    const lift = (t) => 0.061 * t * t - 0.059
    const ticking = [0.574, 0.471, 0.329]
    const admiral = Math.abs(x + 16.9) < 0.01 && Math.abs(z - 3.4) < 0.01
    const shell = cotShell(yardData.linen, x, y, z)
    const sink = cotRecess(b.mid)
    const { cols, rows } = shell
    const across = admiral ? 48 : 24
    const along = admiral ? 144 : 48
    // Shallow channels meet in a diamond pattern on the red quilt.
    const loft = (u, v) => {
      if (!admiral) return 0
      const a = 14 * u + 0.045 * Math.sin(v * 5),
        b = 5 * v + 0.05 * Math.sin(u * 8)
      return (
        0.008 *
        Math.sqrt(Math.abs(Math.sin(Math.PI * (a + b)) * Math.sin(Math.PI * (a - b)))) *
        Math.min(1, 30 * u, 30 * (1 - u), 14 * v, 14 * (1 - v))
      )
    }
    const top = (u, v) => [
      x + u * 1.888 - 0.944,
      y +
        (0.211 - sink) +
        loft(u, v) +
        lift(2 * u - 1) -
        0.031 * (2 * v - 1) ** 4 +
        0.006 * Math.sin(41 * u + 7 * v) * Math.sin(13 * v) -
        0.0035 * Math.cos(61 * u - 9 * v) * Math.sin(12 * v) +
        0.006 * Math.sin(23 * v + u) * Math.sin(11 * u),
      z + 0.688 * (v - 0.5),
    ]
    if (sink) b.cotSurface = top
    add(patch(along, across, top), quilt, 'cloth')
    for (const s of [-1, 1]) {
      const panel = (i) => shell.side(s, i % (cols + 1), Math.floor(i / (cols + 1)))
      add(
        patch(cols, rows, (_, v, i) => panel(i)),
        ticking,
        'cloth'
      )
      for (const j of [0, rows - 1])
        bind(
          Array.from({ length: cols + 1 }, (_, i) => panel(j * (cols + 1) + i)),
          0.004,
          sewing
        )
      // Shape the rolled edge between exactly the same vertices as the
      // quilt and the side seam, including the two narrow corner gussets.
      const rolled = (u, v) => {
        const w = u * cols,
          i = Math.min(cols - 1, Math.floor(w))
        const a = top(u, s < 0 ? 0 : 1)
        const b = shell.side(s, i, 0),
          c = shell.side(s, i + 1, 0)
        return a.map(
          (q, k) =>
            q + v * (b[k] + (w - i) * (c[k] - b[k]) - q) + (k === 1 ? 0.009 * Math.sin(v * Math.PI) : 0)
        )
      }
      add(patch(along, 4, rolled), quilt, 'cloth')
      add(
        patch(across, 4, (u, v) => {
          const t = s < 0 ? 0 : 1
          const a = top(t, u)
          const edge0 = rolled(t, v),
            edge1 = rolled(t, 1)
          return [
            edge0[0],
            a[1] * (1 - v) + edge1[1] * v + 0.009 * Math.sin(v * Math.PI),
            z + Math.abs(edge0[2] - z) * (2 * u - 1),
          ]
        }),
        quilt,
        'cloth'
      )
      const X = x + s * 0.95
      const head = (u, v) => shell.end(s, u, v * (rows + 2))
      add(patch(16, rows + 2, head), bone, 'cloth')
      for (const v of [0.033, 0.161, 0.93])
        bind(
          Array.from({ length: 13 }, (_, i) => head(i / 12, v)),
          0.0018,
          sewing
        )
      rod([X, y + 0.259, z - 0.378], [X, y + 0.259, z + 0.378], 0.014, oak, 'wood', 18)
      const upper = X + s * 0.12
      for (let j = -3; j <= 3; j++) {
        const [a, h, Z] = head(0.5 + j * 0.142, 0.096)
        add(
          new T.TorusGeometry(0.008, 0.0026, 5, 14).rotateY(Math.PI / 2).translate(a + s * 0.001, h, Z),
          sewing,
          'cloth'
        )
        const end = [upper + s * j * 0.004, y + 1.129 + 0.002 * Math.abs(j), z]
        const start = [X + s * 0.02, y + 0.27, Z]
        bind([[a, h, Z], [X + s * 0.018, h + 0.006, Z], start], 0.0035, rope)
        rod(start, end, 0.0035, rope, 'cloth', 7)
      }
      ring(upper, y + 1.15, z, 0.025, 0.005, iron)
      const ceiling = [0.62, 2.9, 5.1, 7.25, 9.45].map((h) => deckY(upper, h, z)).find((h) => h > y + 1.16)
      if (ceiling) {
        rod([upper, y + 1.17, z], [upper, ceiling - 0.02, z], 0.009, rope, 'cloth')
        rod([upper, ceiling - 0.04, z], [upper, ceiling, z], 0.014, iron, 'metal')
      }
    }
    add(
      patch(cols, 16, (u, v) => shell.base(Math.round(u * cols), v)),
      ticking,
      'cloth'
    )
    for (const v of [0.045, 0.955])
      bind(
        Array.from({ length: 51 }, (_, i) => top(i / 50, v)),
        0.0024,
        sewing
      )
    for (const u of [0.054, 0.069])
      bind(
        Array.from({ length: 23 }, (_, i) => top(u, i / 22)),
        0.0024,
        sewing
      )
    const pad = new T.SphereGeometry(1, 48, 32),
      p = pad.attributes.position
    const puff = (t) => Math.sign(t) * Math.abs(t) ** 0.56
    for (let i = 0; i < p.count; i++) {
      const a = puff(p.getX(i)),
        d = puff(p.getZ(i))
      p.setXYZ(
        i,
        x + 0.71 + 0.19 * a,
        y + 0.248 - sink + 0.068 * puff(p.getY(i)) + 0.023 * a + 0.005 * Math.sin(d * 18 + a * 4),
        z + 0.281 * d
      )
    }
    pad.computeVertexNormals()
    add(pad, white, 'cloth')
  }
  stats.slungCots = slungCots({ berths, linen: yardData.linen, add, deckY })
  // Dress a single deforming garment rather than placing fixed trim in world space.
  const hardware = inside.find((o) => o.material === M.gold).geometry
  const goldParts = components(hardware),
    retired = new Set()
  stats.coats = 0
  stats.buttons = 0
  stats.marineCoats = 0
  for (const mid of wool) {
    const b = textiles.find((o) => o.mid.every((v, i) => near(v, mid[i])))
    if (!b) continue
    const high = b.hi[1],
      along = b.size[2] > b.size[0] ? 2 : 0,
      across = 2 - along
    const nearby = (o) =>
      Math.abs(o.mid[along] - mid[along]) < 0.38 &&
      Math.abs(o.mid[across] - mid[across]) < 0.22 &&
      o.mid[1] > high - 0.71 &&
      o.mid[1] < high + 0.05
    const arms = textiles.filter((o) => nearby(o) && o.size[1] > 0.55 && o.size[1] < 0.61 && near(o.r, b.r))
    if (arms.length !== 2) continue
    const chair = b.size[along] > 0.55
    const dir = (chair ? -1 : 1) * Math.sign(arms[0].mid[across] + arms[1].mid[across] - mid[across] * 2) || 1
    const collar = textiles.find((o) => nearby(o) && near(o.size[0], 0.17) && near(o.size[1], 0.05))
    const anchor = [...(collar?.mid ?? mid)]
    if (Math.abs(mid[0] - 22.51) < 0.02) anchor[2] += 0.85
    const center = anchor[along],
      back = anchor[across],
      dye = b.r > b.b ? [b.r ** 2, b.g ** 2, b.b ** 2] : [0.036, 0.061, 0.136]
    if (b.r > b.b) stats.marineCoats++
    const facing = b.r > b.b ? blue : dye.map((c) => c * 0.64)
    const world = (x, y, z) =>
      along === 0 ? [center + x, y, back + dir * z] : [back + dir * z, y, center + x]
    remove.add(b)
    for (const arm of arms) remove.add(arm)
    if (collar) remove.add(collar)
    for (const piece of [...textiles, ...goldParts]) {
      if (!nearby(piece)) continue
      const [w, h, d] = piece.size
      const cuff = near(h, 0.112) && Math.abs(w - 0.13) < 0.013 && Math.abs(d - 0.13) < 0.013
      const trim = piece.r > 0.87 && piece.r < 0.89 && Math.max(w, h, d) < 0.13 && h < 0.08
      if (trim || cuff) (trim || piece.r > 0.87 ? retired : remove).add(piece)
    }
    // The seated pattern returns over the top rail and hangs behind the splats.
    // Use the imported collar centre to register each cut of cloth.
    const top = collar ? anchor[1] - (chair ? 0.097 : 0.005) : high - (chair ? 0.092 : 0)
    const palette = { cloth: dye, facing, stud: bronze, lace: [0.58, 0.339, 0.083] }
    const atDesk = chair && Math.abs(center + 26.9) < 0.02 && Math.abs(back + 0.58) < 0.02
    const cut = (x, y, z, piece = 0) => {
      const [a, b, d] = atDesk ? chairDrape(x, y, z, piece) : [x, y, z]
      return world(a, top + b, d)
    }
    const fabric = (g, c) => part('cloth', g, c, atDesk ? finishes.wool[0] : 0.47, 0, sky)
    let dress
    for (const [piece, [kind, xyz, index]] of patterns[Number(chair)].entries()) {
      const g = new T.BufferGeometry()
      const points = new Float32Array(xyz.length)
      for (let i = 0; i < xyz.length; i += 3) {
        // The front flap must follow the rake of the wooden chair back.
        const depth = xyz[i + 2]
        const tuck =
          chair && depth < 0
            ? Math.min(1, -depth / 0.019) * Math.min(0.031, Math.max(0, -xyz[i + 1]) * 0.145)
            : 0
        points.set(cut(xyz[i], xyz[i + 1], depth - tuck, piece), i)
      }
      g.setAttribute('position', new T.BufferAttribute(points, 3))
      g.setIndex(index)
      // The cabin rows face opposite ways, so a reflected cut needs its
      // winding reversed. The index buffer is private to this garment.
      if ((along === 0 ? dir : -dir) < 0) {
        const f = g.index.array
        for (let i = 0; i < f.length; i += 3) {
          const start = f[i]
          f[i] = f[i + 1]
          f[i + 1] = start
        }
      }
      g.computeVertexNormals()
      if (!dress) dress = g
      if (kind === 'stud') add(g, palette[kind], 'metal')
      else fabric(g, palette[kind])
    }
    // Probe the finished front from outside. Every button and braid shares that surface.
    const probe = clothProbe(dress, across, dir)
    const surface = (x, drop, lift) => probe(cut(x, -drop, 0.5), lift)
    if (!chair) {
      // The hanging loop actually wraps the end of the peg. Cabin screens
      // have no original pegs, so extend a hardwood pin from the partition.
      if (Math.abs(back) > 2.5) rod(world(0, top + 0.02, -0.125), world(0, top + 0.049, 0.004), 0.012, oak)
      bind(
        [world(-0.031, top - 0.005, 0), world(0, top + 0.059, -0.014), world(0.031, top - 0.005, 0)],
        0.006,
        dye
      )
    }
    for (const side of [-1, 1]) {
      const marine = b.r > b.b
      const lapel = (u, v, lift) => {
        const x = 0.006 + 0.018 * (1 - v) + 0.012 * Math.sin(Math.PI * v) + (0.082 - 0.033 * v) * u
        return surface(side * x, 0.096 + 0.298 * v + 0.025 * u * (1 - v), lift)
      }
      fabric(
        patch(8, 36, (u, v) => lapel(u, v, 0.003)),
        facing
      )
      bind(
        Array.from({ length: 37 }, (_, i) => lapel(1, i / 36, 0.004)),
        0.0016,
        marine ? bone : bronze
      )
      const count = marine ? 8 : 9
      for (let j = 0; j < count; j++) {
        const v = marine ? 0.065 + Math.floor(j / 2) * 0.258 + (j % 2) * 0.093 : 0.05 + j * 0.112
        bind(
          Array.from({ length: 6 }, (_, i) => lapel(0.11 + i * 0.144, v, 0.005)),
          marine ? 0.0027 : 0.0015,
          marine ? bone : dye
        )
        const pos = lapel(0.72, v, 0.007)
        if (!pos) throw new Error('Detached lapel button')
        const button = new T.SphereGeometry(0.009, 12, 8).scale(1, 1, 0.61)
        if (along === 2) button.rotateY(Math.PI / 2)
        add(button.translate(...pos), bronze, 'metal')
        stats.buttons++
      }
    }
    stats.coats++
  }
  replaceParts(hardware, goldParts, (o) => retired.has(o))
  stats.hammocks = slingBodies.length
  stats.cots = berths.length

  // Reconcile the two sets of mess props in the source export.
  const tables = []
  for (const o of inside)
    if (o.material === M.deck)
      for (const b of components(o.geometry))
        if (selectSize(b.size, 0.62, 0.04, 2) && Math.abs(b.mid[2]) > 2.5) tables.push(b)
  const onMess = (b) =>
    tables.find(
      (t) =>
        Math.abs(t.mid[0] - b.mid[0]) < 0.32 &&
        Math.abs(t.mid[2] - b.mid[2]) < 1 &&
        Math.abs(b.lo[1] - t.hi[1]) < 0.013
    )
  // The exported sewing cloth is wider than the free space between cups.
  // Fold it over a long edge. Choose the least obstructed side for each table.
  const swatches = textiles.filter(
    (b) => near(b.r, Math.sqrt(0.2)) && b.size[0] > 0.4 && b.size[2] > 0.4 && b.size[1] < 0.04
  )
  const patches = swatches.map((b) => ({ b, table: onMess(b), objects: [] })).filter((p) => p.table)
  for (const { b } of patches) remove.add(b)
  replaceParts(fabric, textiles, (b) => remove.has(b))
  let settings = 0
  for (const o of inside) {
    if (![M.wood, M.metal, M.paint].includes(o.material)) continue
    const g = o.geometry
    replaceParts(g, components(g), (b) => {
      const [x, y, z] = b.mid,
        [w, h, d] = b.size
      if (h > 0.21 || w > 0.3 || !onMess(b)) return false
      for (const patch of patches) if (onMess(b) === patch.table) patch.objects.push(b)
      if (selectSize(b.size, 0.28, 0.2, 0.28) || selectSize(b.size, 0.1, 0.13, 0.1)) return true
      if (!selectSize(b.size, 0.22, 0.02, 0.209)) return false
      const table = onMess(b),
        offset = (z - table.mid[2]) * Math.sign(z)
      // Leave the middle for the cloth and candle and the after end for the cups.
      if (offset < -0.58 || offset > 0.62) {
        const Y = table.hi[1] + 0.0004
        const Z = table.mid[2] + Math.sign(z) * (offset < 0 ? -0.659 : 0.732)
        const X = table.mid[0] + 0.126
        const pewter = [0.226, 0.219, 0.187]
        if (offset < 0) {
          lathe(
            X,
            Y,
            Z,
            [
              [0, 0],
              [0.058, 0],
              [0.061, 0.006],
              [0.076, 0.009],
              [0.105, 0.021],
              [0.109, 0.024],
              [0.108, 0.028],
              [0.098, 0.027],
              [0.077, 0.017],
              [0.068, 0.012],
              [0, 0.012],
            ],
            pewter,
            'metal',
            48
          )
          lathe(
            X,
            Y,
            Z,
            [
              [0.095, 0.025],
              [0.097, 0.0268],
              [0.099, 0.025],
            ],
            [0.112, 0.103, 0.079],
            'metal',
            48
          )
          const A = X - 0.171
          add(
            new T.SphereGeometry(1, 20, 10).scale(0.024, 0.005, 0.037).translate(A, Y + 0.006, Z - 0.054),
            pewter,
            'metal'
          )
          rod([A, Y + 0.008, Z - 0.031], [A - 0.018, Y + 0.006, Z + 0.105], 0.006, pewter, 'metal')
        } else {
          lathe(
            X,
            Y,
            Z,
            [
              [0, 0],
              [0.055, 0],
              [0.056, 0.009],
              [0.092, 0.044],
              [0.105, 0.068],
              [0.104, 0.074],
              [0.094, 0.074],
              [0.082, 0.049],
              [0.045, 0.013],
              [0, 0.013],
            ],
            oak,
            'wood',
            40
          )
          lathe(
            X,
            Y,
            Z,
            [
              [0.103, 0.066],
              [0.106, 0.068],
              [0.106, 0.071],
              [0.103, 0.073],
            ],
            dark,
            'wood',
            40
          )
        }
        settings++
      }
      return true
    })
  }
  for (const { table, objects } of patches) {
    const [cx, , cz] = table.mid
    let best
    for (const side of [-1, 1])
      for (const dz of [0.024, -0.045, 0.092, 0.16]) {
        const x = cx + side * 0.252,
          z = cz + dz
        let cost = 0
        for (const b of objects) {
          const dx = Math.min(b.hi[0], x + 0.072) - Math.max(b.lo[0], x - 0.072)
          const depth = Math.min(b.hi[2], z + 0.086) - Math.max(b.lo[2], z - 0.086)
          if (dx > 0 && depth > 0) cost += dx * depth * (b.size[1] > 0.05 ? 8 : 1)
        }
        if (!best || cost < best.cost) best = { side, z, cost }
      }
    const { side, z } = best
    const points = [
      [0.185, 0.003],
      [0.192, 0.007],
      [0.235, 0.008],
      [0.279, 0.005],
      [0.301, 0.006],
      [0.31, 0.004],
      [0.315, -0.003],
      [0.317, -0.034],
      [0.319, -0.083],
      [0.318, -0.11],
      [0.322, -0.115],
      [0.324, -0.108],
    ]
    const g = new T.PlaneGeometry(1, 1, points.length - 1, 24)
    const attr = g.attributes.position
    for (let i = 0; i < attr.count; i++) {
      const u = i % points.length,
        v = Math.floor(i / points.length) / 24
      const [x, y] = points[u]
      const ripple = Math.sin(v * 17 + u * 0.23) + 0.52 * Math.cos(v * 32 - u * 0.07)
      attr.setXYZ(
        i,
        cx + side * (x + Math.max(0, u - 6) * 0.0019 * ripple),
        table.hi[1] + y + 0.0015 * ripple + Math.min(0, y) * 0.047 * Math.sin(9 * v),
        z + side * (v - 0.5) * 0.163
      )
    }
    g.computeVertexNormals()
    add(g, [0.126, 0.185, 0.276], 'cloth')
  }
  stats.placeSettings = settings

  // Inventory the loose gear by footprint. A few stations in the export
  // have a second pail in the same spot, sometimes inside a canvas sack.
  const shot = [],
    pails = []
  const obstacles = textiles.filter(
    (b) => b.size[1] > 0.39 && b.size[1] < 0.72 && b.size[0] > 0.25 && b.size[0] < 0.6
  )
  for (const o of inside)
    if ([M.paint, M.metal, M.wood].includes(o.material)) {
      const g = o.geometry
      replaceParts(g, components(g), (b) => {
        const [x, y, z] = b.mid,
          [w, h, d] = b.size
        if (
          o.material === M.wood &&
          near(h, 0.18) &&
          near(z, 0) &&
          [1.16, 1.48, 1.4].some((v) => near(v, w)) &&
          near(b.r, 0.49)
        ) {
          const r = w * 0.5
          lathe(
            x,
            y,
            z,
            [
              [r * 0.68, -0.123],
              [r - 0.012, -0.123],
              [r, -0.09],
              [r, 0.043],
              [r - 0.004, 0.061],
              [r - 0.024, 0.081],
              [r - 0.049, 0.09],
              [r * 0.58, 0.09],
            ],
            oak,
            'wood',
            80
          )
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6,
              A = x + (r - 0.069) * Math.cos(a),
              B = z + (r - 0.069) * Math.sin(a)
            rod([A, y + 0.089, B], [A, y + 0.094, B], 0.014, dark, 'wood', 14)
          }
          return true
        }
        if (Math.abs(z) < 2.8 || y < 0.42 || y > 7.3) return false
        if (near(b.r, 0.1732) && selectSize(b.size, 0.156, 0.156, 0.156)) {
          shot.push(b)
          return true
        }
        if (near(b.r, 0.2236) && near(h, 0.28) && w > 0.243 && w < 0.276 && d > 0.24 && d < 0.277) {
          pails.push(b)
          return true
        }
        if (near(b.r, 0.1414) && near(h, 0.135) && Math.max(w, d) > 0.18 && Math.max(w, d) < 0.29) {
          return true
        }
        return false
      })
    }
  const used = []
  const overlaps = (a, b, r) => Math.abs(a[1] - b[1]) < 0.36 && Math.hypot(a[0] - b[0], a[2] - b[2]) < r
  const gearFloor = (x, y, z) =>
    [0.62, 2.9, 5.1, 7.25]
      .map((h) => deckY(x, h, z))
      .reduce((a, b) => (Math.abs(a - y) < Math.abs(b - y) ? a : b))
  for (const b of shot) {
    const [x, y, z] = b.mid,
      base = gearFloor(x, y - 0.12, z)
    if (obstacles.some((q) => overlaps(b.mid, q.mid, 0.253))) continue
    box(x, base + 0.021, z, 0.168, 0.054, 0.157, dark)
    add(new T.SphereGeometry(0.078, 20, 14).translate(x, base + 0.116, z), [0.029, 0.028, 0.026], 'metal')
  }
  for (const b of pails) {
    const [x, h, z] = b.mid,
      y = gearFloor(x, h - 0.14, z)
    if (
      used.some((p) => overlaps(p, b.mid, 0.285)) ||
      obstacles.some((q) => overlaps(b.mid, q.mid, 0.326)) ||
      shot.some((q) => overlaps(b.mid, q.mid, 0.218))
    )
      continue
    used.push(b.mid)
    lathe(
      x,
      y,
      z,
      [
        [0, 0],
        [0.103, 0],
        [0.105, 0.014],
        [0.13, 0.267],
        [0.132, 0.274],
        [0.13, 0.28],
        [0.12, 0.28],
        [0.094, 0.017],
        [0, 0.017],
      ],
      [0.052, 0.023, 0.012],
      'paint',
      40
    )
    for (const [h, r] of [
      [0.02, 0.107],
      [0.253, 0.13],
    ])
      lathe(
        x,
        y,
        z,
        [
          [r - 0.006, h - 0.011],
          [r + 0.002, h - 0.009],
          [r + 0.002, h + 0.009],
          [r - 0.004, h + 0.011],
        ],
        pitch,
        'metal',
        40
      )
    const a = 1.15 * x
    bind(
      Array.from({ length: 17 }, (_, i) => {
        const t = (i * Math.PI) / 16
        return [
          x + 0.132 * Math.cos(t) * Math.cos(a),
          y + 0.253 + 0.153 * Math.sin(t),
          z + 0.132 * Math.cos(t) * Math.sin(a),
        ]
      }),
      0.008,
      pitch,
      'paint'
    )
    for (const s of [-1, 1])
      add(
        new T.SphereGeometry(0.013, 10, 8).translate(
          x + s * 0.132 * Math.cos(a),
          y + 0.253,
          z + s * 0.132 * Math.sin(a)
        ),
        bronze,
        'metal'
      )
  }
  stats.pails = used.length
  stats.conflictingPails = pails.length - used.length
  stats.roundShot = shot.length

  // Cot curtains are exported from the editable Blender cloth rig.
  curtains({ add, rod, ring, lathe, deckY, stats })
  // Orlop cockpit. Finish the bulkheads around the existing cubicles.
  sky = 0.021
  stats.openGrilles = openCockpit(painted)
  // Later fitting operations replace the index streams. Keep only the
  // small bed footprint, in the original order for deterministic scatter.
  const bed = []
  for (const o of inside) {
    const { position: p } = o.geometry.attributes,
      idx = o.geometry.index.array
    for (let j = 0; j < idx.length; j += 3) {
      const a = idx[j],
        b = idx[j + 1],
        c = idx[j + 2]
      if (
        Math.abs(p.getY(a) + 6.13) > 0.21 ||
        Math.abs(p.getY(b) + 6.13) > 0.21 ||
        Math.abs(p.getY(c) + 6.13) > 0.21 ||
        Math.abs(p.getX(a) - p.getX(b)) > 0.48
      )
        continue
      for (const i of [a, b, c]) bed.push(p.getX(i), p.getY(i), p.getZ(i))
    }
  }
  hold.add((group) => scatterBed(group, M, bed, stats), BALLAST)
  // Round the original mast partners without covering up the new iron eyes.
  for (const o of node.Static_outside.children) {
    const g = o.geometry
    if (!g.index || !g.attributes.color) continue
    replaceParts(
      g,
      components(g, (r, g) => near(r, 0.3162) && near(g, 0.3)),
      (b) => {
        const [x, y, z] = b.mid,
          [w, h, d] = b.size
        if (!near(h, 0.34) || Math.abs(z) > 0.005 || ![1.06, 1.545, 1.435].some((a) => near(a, w)))
          return false
        sky = 0.86
        const r = w * 0.5
        lathe(
          x,
          y,
          z,
          [
            [r * 0.61, -0.16],
            [r - 0.014, -0.16],
            [r, -0.13],
            [r, 0.025],
            [r - 0.016, 0.045],
            [r * 0.73, 0.109],
            [r * 0.66, 0.11],
          ],
          pitch,
          'paint',
          80
        )
        return true
      }
    )
  }
  // Roll the dressings around an exposed linen core. Seat the tools directly on the cloth.
  sky = 0.048
  const Y0 = -0.8007
  for (const o of inside)
    if ([M.metal, M.paint, M.cloth].includes(o.material)) {
      const g = o.geometry
      replaceParts(g, components(g), (b) => {
        const [x, y, z] = b.mid,
          [w, h, d] = b.size
        if (y < -0.82 || y > -0.7 || x < -15.6 || x > -14.2 || Math.abs(z) > 0.4) return false
        if (near(w, 0.07) && near(h, 0.07) && near(z, 0.28)) {
          lathe(
            x,
            Y0,
            z,
            [
              [0, 0],
              [0.032, 0],
              [0.035, 0.003],
              [0.035, 0.067],
              [0.032, 0.07],
              [0.008, 0.07],
              [0.008, 0.06],
              [0, 0.06],
            ],
            white,
            'cloth',
            40
          )
          const coil = []
          for (let i = 0; i < 72; i++) {
            const a = i * 0.36,
              r = 0.009 + 0.000336 * i
            coil.push([x + r * Math.cos(a), Y0 + 0.0702, z + r * Math.sin(a)])
          }
          bind(coil, 0.00062, sewing)
          return true
        }
        if (near(x, -15.5) && near(z, 0.15) && near(w, 0.26)) {
          lathe(
            x,
            Y0,
            z,
            [
              [0, 0],
              [0.064, 0],
              [0.068, 0.007],
              [0.106, 0.023],
              [0.125, 0.055],
              [0.131, 0.069],
              [0.128, 0.074],
              [0.122, 0.074],
              [0.118, 0.06],
              [0.1, 0.027],
              [0.05, 0.01],
              [0, 0.01],
            ],
            [0.281, 0.276, 0.231],
            'metal',
            56
          )
          return true
        }
        if (near(x, -15.5) && near(z, 0.15) && near(w, 0.229)) {
          add(
            new T.CylinderGeometry(0.114, 0.112, 0.003, 56).translate(x, Y0 + 0.053, z),
            [0.067, 0.004, 0.002],
            'paint'
          )
          return true
        }
        return near(w, 0.016) && near(h, 0.014) && near(d, 0.221) && near(z, -0.01)
      })
    }
  // Mast coat, iron eyes, timber partners, skylight and helm cabinet.
  sky = 0.86
  const y = deckY(-19.6, 9.45)
  lathe(
    -19.6,
    y,
    0,
    [
      [0.515, -0.04],
      [0.513, 0.043],
      [0.456, 0.085],
      [0.378, 0.117],
      [0.359, 0.44],
      [0.365, 0.47],
      [0.32, 0.48],
    ],
    pitch,
    'paint',
    48
  )
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    ring(-19.6 + 0.466 * Math.cos(a), y + 0.107, 0.466 * Math.sin(a), 0.048, 0.011, iron, -a)
    const X = -19.6 + 0.467 * Math.cos(a),
      Z = 0.467 * Math.sin(a)
    rod([X, y + 0.036, Z], [X, y + 0.076, Z], 0.017, iron, 'metal', 20)
  }
  for (const h of [0.126, 0.414]) {
    lathe(
      -19.6,
      y + h,
      0,
      [
        [0.357, -0.018],
        [0.371, -0.013],
        [0.371, 0.014],
        [0.358, 0.019],
      ],
      iron,
      'metal',
      64
    )
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      add(
        new T.SphereGeometry(0.008, 10, 8).translate(-19.6 + 0.372 * Math.cos(a), y + h, 0.372 * Math.sin(a)),
        bronze,
        'metal'
      )
    }
  }
  for (const h of [0.53, 1.21, 1.92])
    lathe(
      -19.6 - 0.0419 * h,
      y + h,
      0,
      [
        [0.32, 0],
        [0.356, 0.003],
        [0.356, 0.052],
        [0.32, 0.055],
      ],
      bone,
      'paint',
      40
    )
  const roof = deckY(-24.5, 9.45)
  for (const s of [-1, 1]) {
    for (const h of [0.082, 0.525]) box(-24.5, roof + h, s * 1.011, 3.05, 0.06, 0.047, pitch)
    for (let i = -3; i <= 3; i++) box(-24.5 + i * 0.47, roof + 0.302, s * 1.012, 0.042, 0.41, 0.04, pitch)
    for (let i = 1; i <= 3; i++)
      box(-24.5, roof + 1.149 - i * 0.132, s * i * 0.245, 2.94, 0.022, 0.022, bronze, 'metal')
    for (const q of [-1, 1]) {
      const x = -24.5 + q * 1.463
      rod([x, roof + 0.572, s * 1.017], [x, roof + 1.128, 0], 0.036, dark)
    }
  }
  box(-24.5, roof + 1.132, 0, 3.03, 0.079, 0.095, dark)
  const X = binnacleX,
    H = binnacleBase
  for (const s of [-1, 1]) {
    for (const q of [-1, 0, 1]) {
      const z = q * 0.552
      box(X + s * 0.307, H + 0.653, z, 0.026, 1.018, 0.501, dark)
      box(X + s * 0.324, H + 0.653, z, 0.016, 0.941, 0.438, [0.166, 0.046, 0.014])
      box(X + s * 0.338, H + 0.852, z, 0.022, 0.285, 0.356, pitch)
      for (let j = -3; j <= 3; j++) box(X + s * 0.352, H + 0.85 + j * 0.036, z, 0.024, 0.015, 0.349, oak)
      ring(X + s * 0.36, H + 0.52, z, 0.035, 0.006, bronze, Math.PI / 2)
      rod([X + s * 0.332, H + 0.554, z], [X + s * 0.361, H + 0.554, z], 0.009, bronze, 'metal')
    }
    for (const q of [-1, 1]) box(X + 0.29 * q, H + 0.593, s * 0.843, 0.057, 1.181, 0.051, bronze, 'metal')
  }
  // Complete the gate posts and fit a slim black handrail to the existing hatch edges.
  sky = 0.06
  for (const level of [5.1, 2.9, 0.62, -1.75]) {
    for (const [a, b] of level === 5.1
      ? [[-9.37, -7.13]]
      : [
          [-9.37, -7.13],
          [12.83, 14.97],
        ]) {
      for (const s of [-1, 1]) {
        const z = s * 0.97
        for (const x of [a, b]) {
          const y = deckY(x, level, z)
          box(x, y + 0.124, z, 0.082, 0.248, 0.082, pitch, 'paint')
          lathe(
            x,
            y,
            z,
            [
              [0.047, 0.235],
              [0.062, 0.251],
              [0.064, 0.27],
              [0.043, 0.29],
              [0.044, 0.68],
              [0.056, 0.713],
              [0.051, 0.742],
              [0.041, 0.758],
            ].map(([r, h]) => [r * 0.74, h]),
            pitch,
            'paint'
          )
          add(new T.SphereGeometry(0.034, 14, 9).translate(x, y + 0.93, z), pitch, 'paint')
        }
        rod([a, deckY(a, level, z) + 0.918, z], [b, deckY(b, level, z) + 0.918, z], 0.02, pitch, 'paint', 12)
      }
    }
  }
  // The single gathered valance and its drops are fitted in yard.js.
  // Fielded panels below the stern lights. Fit to the forward face of each raked panel.
  stats.fields = 0
  for (const b of components(painted, (r, g) => near(r, 0.7874) && near(g, 0.755))) {
    if (
      b.mid[0] > -29 ||
      b.size[2] < 0.85 ||
      b.size[2] > 1.35 ||
      b.faces.length !== 12 ||
      ![5.698, 7.789, 9.895].some((y) => Math.abs(b.mid[1] - y) < 0.065)
    )
      continue
    const pt = (i) => V().fromBufferAttribute(painted.attributes.position, painted.index.getX(i))
    const points = []
    for (const j of b.faces) {
      const a = pt(j),
        d = pt(j + 1),
        e = pt(j + 2)
      if (d.clone().sub(a).cross(e.clone().sub(a)).normalize().x > 0.8) points.push(a, d, e)
    }
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([z, y]) => points.find((v) => (v.z - b.mid[2]) * z > 0 && (v.y - b.mid[1]) * y > 0))
    if (corners.some((v) => !v)) continue
    for (const [u, v, r, c] of [
      [0.09, 0.194, 0.018, b.mid[1] < 6 ? [0.071, 0.021, 0.007] : chalk],
      [0.106, 0.23, 0.007, b.mid[1] < 6 ? [0.385, 0.189, 0.056] : white],
    ]) {
      const pts = [
        [u, v],
        [1 - u, v],
        [1 - u, 1 - v],
        [u, 1 - v],
      ].map(([s, t]) =>
        corners[0]
          .clone()
          .lerp(corners[1], s)
          .lerp(corners[3].clone().lerp(corners[2], s), t)
          .add(V(0.005, 0, 0))
      )
      pts.forEach((a, i) => rod(a.toArray(), pts[(i + 1) % 4].toArray(), r, c, 'paint'))
    }
    stats.fields++
  }

  // Beaded mouldings on the lower fields of the glazed dining partition.
  const panels = components(painted, (r, g) => near(r, 0.7874) && near(g, 0.755))
  for (const p of panels) {
    const [x, y, z] = p.mid,
      [w, h, d] = p.size
    if (x > -18 || y < 5.9 || y > 10 || !near(w, 0.07) || d < 0.55 || d > 1.21 || !near(h, 0.9)) continue
    for (const s of [-1, 1])
      for (const q of [-1, 1]) {
        box(x + s * 0.041, y + q * 0.309, z, 0.022, 0.033, d - 0.206, chalk, 'paint')
        box(x + s * 0.041, y, z + q * (d / 2 - 0.118), 0.022, 0.622, 0.034, chalk, 'paint')
      }
    stats.panels = (stats.panels || 0) + 1
  }
  // Copper-bound instrument chests in the cockpit.
  for (const a of [-0.5, 0.5])
    for (const s of [-1, 1]) {
      const x = -18.4 + a,
        y = deckY(-18.4, -1.75),
        z = s * 0.85
      for (const q of [-1, 1]) {
        box(x + q * 0.359, y + 0.46, z, 0.032, 0.008, 0.491, iron, 'metal')
        box(x + q * 0.359, y + 0.212, z + s * 0.226, 0.034, 0.377, 0.012, iron, 'metal')
      }
      box(x, y + 0.368, z + s * 0.249, 0.076, 0.116, 0.012, bronze, 'metal')
      ring(x, y + 0.346, z + s * 0.265, 0.029, 0.005, iron)
      for (const q of [-1, 1]) {
        for (const h of [0.065, 0.21, 0.373])
          rod(
            [x + q * 0.359, y + h, z + s * 0.229],
            [x + q * 0.359, y + h, z + s * 0.24],
            0.009,
            bronze,
            'metal'
          )
        rod(
          [x + q * 0.017, y + 0.385, z + s * 0.259],
          [x + q * 0.017, y + 0.385, z + s * 0.247],
          0.007,
          iron,
          'metal'
        )
      }
    }
  // Planked operating table with pegged corner joints and a foot stretcher.
  const dy = deckY(-14.8, -1.75)
  // Narrow hardwood edging outside the cloth, with pegged ends.
  for (const side of [-1, 1]) {
    box(-14.8, dy + 0.749, side * 0.444, 2.304, 0.055, 0.016, dark)
    box(-14.8 + side * 1.146, dy + 0.749, 0, 0.014, 0.055, 0.874, dark)
    for (const end of [-1, 1]) {
      const x = -14.8 + end * 1.084
      rod([x, dy + 0.75, side * 0.448], [x, dy + 0.75, side * 0.454], 0.006, bronze, 'metal')
    }
  }
  for (const s of [-1, 1]) {
    const stock = [0.123, 0.055, 0.018]
    box(-14.8, dy + 0.64, s * 0.373, 2.034, 0.09, 0.06, stock)
    box(-14.8 + 0.989 * s, dy + 0.64, 0, 0.071, 0.094, 0.72, stock)
    box(-14.8 + 0.989 * s, dy + 0.176, 0, 0.051, 0.063, 0.714, stock)
    box(-14.8, dy + 0.176, s * 0.36, 1.91, 0.063, 0.04, stock)
    for (const q of [-1, 1]) {
      const x = -14.8 + q * 0.989
      box(x, dy + 0.348, s * 0.36, 0.086, 0.712, 0.085, stock)
      rod([x, dy + 0.59, s * 0.397], [x, dy + 0.59, s * 0.409], 0.012, dark)
    }
  }
  // The support in the hold has a square casing and a rope hung from a peg.
  sky = 0.014
  const post = 0.4
  box(post, -4.135, 0, 0.278, 4.14, 0.278, oak)
  for (const h of [-5.86, -3.05, -2.24]) box(post, h, 0, 0.313, 0.057, 0.313, iron, 'metal')
  rod([post + 0.11, -4.06, 0], [post + 0.337, -4.018, 0], 0.03, dark)
  for (let i = 0; i < 6; i++) {
    const g = new T.TorusGeometry(0.185, 0.017, 7, 40)
      .scale(1, 1.82, 1)
      .rotateY(Math.PI / 2)
      .rotateX(0.115 * Math.sin(i * 3.3))
    add(g.translate(post + 0.17 + i * 0.027, -4.349, 0.015 * Math.cos(i)), rope, 'cloth')
  }
  // The cream upper spars rise from tarred leather mast coats.
  for (const [x, r] of [
    [-3.1, 0.5],
    [21.3, 0.467],
  ]) {
    const deck = deckY(x, 7.25)
    lathe(
      x,
      deck,
      0,
      [
        [r + 0.154, -0.036],
        [r + 0.159, 0.035],
        [r + 0.103, 0.089],
        [r + 0.034, 0.127],
        [r + 0.018, 0.44],
        [r + 0.024, 0.475],
        [r - 0.019, 0.49],
      ],
      pitch,
      'paint',
      48
    )
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      ring(x + (r + 0.129) * Math.cos(a), deck + 0.096, (r + 0.129) * Math.sin(a), 0.055, 0.012, iron, -a)
    }
  }
  // Dark fife rails at the foot of the mizzen, with polished pins.
  for (const o of node.Static_outside.children)
    if (o.material === M.wood) {
      const { position: p, color: c } = o.geometry.attributes
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          h = p.getY(i) - y,
          z = Math.abs(p.getZ(i))
        if (
          Math.min(Math.abs(x + 20.9), Math.abs(x + 18.5)) < 0.151 &&
          z <= 1.36 &&
          h > -0.05 &&
          h < 1.233 &&
          near(c.getX(i), 0.49)
        )
          c.setXYZ(i, 0.145, 0.139, 0.134)
      }
      c.needsUpdate = true
    }
  // Weather deck ironwork. Dark bibbs, fife rails and eye bolts alongside the mizzen.
  sky = 0.92
  for (const dx of [-1.3, 1.1]) {
    const X = -19.6 + dx
    for (const q of [-1, 1]) {
      box(X, y + 1.218, q * 0.9, 0.302, 0.094, 0.302, pitch)
      box(X, y + 1.28, q * 0.9, 0.249, 0.044, 0.249, iron)
      box(X, y + 0.11, q * 0.9, 0.314, 0.152, 0.314, pitch)
      for (const s of [-1, 1])
        rod([X + 0.137 * s, y + 0.95, q * 0.9], [X + 0.159 * s, y + 0.95, q * 0.9], 0.029, iron, 'metal')
    }
  }
  for (const s of [-1, 1]) {
    const a = -14.99,
      b = -16.51,
      z = s * 3.9
    for (const q of [-1, 1]) {
      const Z = z + q * 0.412,
        h = deckY(a, 7.25, z),
        H = deckY(b, 9.45, z)
      rod([a, h, Z], [a, h + 0.817, Z], 0.039, dark)
      rod([b, H - 0.08, Z], [b, H + 0.817, Z], 0.04, dark)
      rod([a, h + 0.81, Z], [b, H + 0.81, Z], 0.041, dark)
      for (const [x, t] of [
        [a, h],
        [b, H],
      ])
        add(new T.SphereGeometry(0.056, 12, 10).translate(x, t + 0.829, Z), bronze, 'metal')
    }
  }

  // Bracket cheeks under the helm cabinet top and a raised brass foot rail.
  for (const q of [-1, 1]) {
    for (const side of [-1, 1]) {
      const a = X + 0.254 * q,
        b = 0.777 * side,
        h = deckY(a, 7.25, b)
      box(a, (H + h) / 2 + 0.021, b, 0.109, H - h + 0.053, 0.128, dark)
      box(a, h + 0.011, b, 0.141, 0.04, 0.145, bronze, 'metal')
      rod([a, h + 0.063, b], [a + q * 0.061, h + 0.063, b], 0.014, bronze, 'metal')
    }
    box(X + q * 0.313, H + 0.11, 0, 0.058, 0.064, 1.701, dark)
    for (const s of [-1, 1]) {
      rod(
        [X + q * 0.313, H + 0.118, s * 0.704],
        [X + q * 0.376, H + 0.118, s * 0.704],
        0.018,
        bronze,
        'metal'
      )
      box(X + q * 0.306, H + 1.158, s * 0.775, 0.074, 0.08, 0.091, dark)
    }
    rod([X + q * 0.373, H + 0.118, -0.716], [X + q * 0.373, H + 0.118, 0.716], 0.017, bronze, 'metal')
  }
  for (const [type, g] of finish()) attach(g, M[type])
  return stats
}

function scatterBed(body, M, bed, stats) {
  // Shingle ballast follows the triangulated bed. Fixed seed for stable close views.
  const stones = new T.DodecahedronGeometry(1, 0),
    rock = workshop()
  rock.part('paint', stones, [0.371, 0.302, 0.239], 0.93, 0, 0.025)
  const geo = rock.finish()[0][1],
    locations = []
  let seed = 1765
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let j = 0; j < bed.length; j += 9) {
    const A = V().fromArray(bed, j),
      B = V()
        .fromArray(bed, j + 3)
        .sub(A),
      C = V()
        .fromArray(bed, j + 6)
        .sub(A)
    const area = Math.abs(B.x * C.z - C.x * B.z) * 0.5
    if (area < 0.014 || area > 0.145) continue
    for (let k = 0; k < area * 89; k++) {
      let u = rand(),
        v = rand()
      if (u + v > 1) {
        u = 1 - u
        v = 1 - v
      }
      locations.push(A.clone().addScaledVector(B, u).addScaledVector(C, v))
    }
  }
  if (locations.length) {
    const n = locations.length,
      light = new Float32Array(n * 2)
    geo.setAttribute('iLight', new T.InstancedBufferAttribute(light, 2))
    const im = new T.InstancedMesh(geo, M.paintI, n)
    const t = new T.Object3D()
    locations.forEach((p, i) => {
      const r = 0.045 + 0.043 * rand()
      t.position.copy(p)
      t.rotation.set(rand() * 0.26, rand() * 6.28, rand() * 0.25)
      t.scale.set(r, r * 0.47, r * 0.8)
      t.updateMatrix()
      im.setMatrixAt(i, t.matrix)
      light[i * 2] = 0.45 + rand() * 0.55
    })
    // Spatially coherent bins instead of a single ship-length bounding sphere.
    const groups = new Map()
    locations.forEach((p, i) => {
      const k = Math.floor(p.x / 3.6)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push(i)
    })
    const matrix = new T.Matrix4()
    for (const batch of groups.values()) {
      const g = geo.clone(),
        o = new T.InstancedMesh(g, M.paintI, batch.length)
      const weights = new T.InstancedBufferAttribute(new Float32Array(batch.length * 2), 2)
      g.setAttribute('iLight', weights)
      batch.forEach((i, j) => {
        im.getMatrixAt(i, matrix)
        o.setMatrixAt(j, matrix)
        weights.setXY(j, light[i * 2], light[i * 2 + 1])
      })
      o.name = 'Shingle'
      o.receiveShadow = true
      o.userData.shingle = o.userData.decorative = true
      o.computeBoundingSphere()
      body.add(o)
    }
  }
  stats.stones = locations.length
}
