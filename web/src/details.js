import { diningSurface } from './cabinFit.js'
import { finishes } from './finishes.js'
import { compassFace } from './bearing.js'
import * as T from 'three/webgpu'
import {
  vec3,
  sin,
  positionGeometry,
  texture,
  uv,
  normalWorld,
  cameraPosition,
  positionWorld,
  dot,
  normalize,
  abs,
  pow,
} from 'three/tsl'
import { components, replaceParts } from './components.js'
import { workshop } from './battery.js'
import { S } from './sky.js'
const V = (...v) => new T.Vector3(...v)
const iron = [0.049, 0.039, 0.03],
  copper = [0.38, 0.144, 0.047],
  brass = [0.54, 0.28, 0.06],
  oak = [0.231, 0.109, 0.043],
  bone = [0.65, 0.518, 0.312],
  blue = [0.026, 0.083, 0.137]
function mesh(body, g, m, decor = true) {
  const o = new T.Mesh(g, m)
  o.userData.decorative = decor
  body.add(o)
  return o
}
export function dial(body, cutMask, x, y, z, r, mode, U) {
  const canvas = compassFace()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const mat = new T.MeshBasicNodeMaterial()
  mat.colorNode = texture(map, uv()).rgb.mul(S.day.mul(0.39).add(U.lamps.mul(0.21)).add(0.016))
  mat.maskNode = cutMask()
  const card = mesh(body, new T.CircleGeometry(r, 64).rotateX(-Math.PI / 2), mat)
  card.position.set(x, y, z)
  // Thin polished cover seated inside the brass retaining ring. Keep the card legible.
  const cover = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const view = normalize(cameraPosition.sub(positionWorld))
  const glint = pow(abs(dot(view, normalize(vec3(0.27, 0.92, 0.32)))), 64)
  const rim = pow(abs(dot(view, normalWorld)).oneMinus(), 3)
  cover.colorNode = vec3(0.68, 0.82, 0.86)
    .mul(S.day.mul(0.79).add(0.037))
    .add(vec3(0.96, 0.67, 0.37).mul(U.lamps).mul(0.12))
  cover.opacityNode = rim.mul(0.53).add(glint.mul(0.23)).add(0.052)
  cover.maskNode = cutMask()
  const lens = mesh(body, new T.CircleGeometry(r, 72).rotateX(-Math.PI / 2), cover)
  lens.position.set(x, y + 0.003, z)
  lens.renderOrder = 4
  return card
}
function mark(body, cutMask, x, y, z, r, h, text, angle, U) {
  const cv = document.createElement('canvas')
  cv.width = 512
  cv.height = 220
  const c = cv.getContext('2d')
  c.fillStyle = '#ccb17b'
  c.fillRect(0, 0, 512, 220)
  c.strokeStyle = '#613b25'
  c.lineWidth = 4
  c.strokeRect(13, 13, 486, 194)
  c.lineWidth = 2
  c.strokeRect(20, 20, 472, 180)
  c.fillStyle = '#32251c'
  c.textAlign = 'center'
  c.font = 'bold 29px Georgia'
  c.fillText('H. M. S.   V I C T O R Y', 256, 65)
  c.font = 'italic 55px Georgia'
  c.fillText(text, 256, 132)
  c.font = '25px Georgia'
  c.fillText('✦     1805     ✦', 256, 176)
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  mat.colorNode = texture(map, uv())
    .rgb.mul(
      dot(normalWorld, normalize(cameraPosition.sub(positionWorld)))
        .abs()
        .mul(0.25)
        .add(0.16)
    )
    .mul(U.lamps.add(S.day.mul(0.2)).add(0.028))
  mat.maskNode = cutMask()
  mesh(body, new T.CylinderGeometry(r, r, h, 32, 1, true, angle - 1.03, 2.06).translate(x, y, z), mat)
}
export function details({ node, body, M, deckY, cutMask, U, time, lightwork }) {
  const shop = workshop(),
    frame = workshop()
  const metal = (g, c = brass) => shop.part('metal', g, c, 0.242, 0.74, 0.046)
  const paint = (g, c) => shop.part('paint', g, c, 0.36, 0, 0.047)
  const box = (x, y, z, w, h, d, c = oak, r = 0.003, t = 'wood') => shop.box(x, y, z, w, h, d, c, r, t, 0.046)
  const ring = (x, y, z, r, t, c = brass) =>
    metal(new T.TorusGeometry(r, t, 7, 48).rotateX(Math.PI / 2).translate(x, y, z), c)
  const spindle = (x, y, z, profile, n = 48) =>
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      n
    ).translate(x, y, z)
  const inside = (m) => node.Static_inside.children.find((o) => o.material === m).geometry
  // Offset the port-side jamb from the foot of the forward ladder.
  for (const m of [M.metal, M.wood]) {
    const g = inside(m),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      if (Math.abs(x - 15) < 0.092 && y < -2.17 && y > -6.03 && Math.abs(z + 0.52) < 0.064)
        p.setZ(i, z - 0.96)
    }
    p.needsUpdate = true
  }
  frame.box(15, -3.04, -0.476, 0.109, 1.68, 1.9, copper, 0.003, 'metal', 0.01)
  frame.box(15, -3.88, -0.477, 0.193, 0.133, 2.09, oak, 0.012, 'wood', 0.015)
  for (const side of [-1, 1])
    for (const z of [-1.48, 0.52]) {
      for (let j = 0; j < 5; j++)
        metal(
          new T.CylinderGeometry(0.026, 0.026, 0.022, 12)
            .rotateZ(1.571)
            .translate(15 + side * 0.087, -5.76 + j * 0.425, z)
        )
    }
  // Dunnage beneath the stowed casks. Chocks take the load off the hoops.
  for (const o of body.children)
    if (o.isInstancedMesh && o.material === M.woodI && o.userData.cooperage === 'near' && o.count > 20) {
      const mat = new T.Matrix4()
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, mat)
        const { x, y, z } = V().setFromMatrixPosition(mat)
        if (y > -3 || x > 14) continue
        const r = y < -5 ? 0.53 : y < -4 ? 0.47 : 0.41
        for (const s of [-1, 1]) box(x, y - 0.913 * r, z + s * 0.205, r * 2.18, 0.073, 0.087, oak, 0.007)
      }
    }
  function cutlery(x, z) {
    const side = Math.sign(z)
    const silver = [0.606, 0.592, 0.541]
    for (const tool of [-1, 1]) {
      const u = x - side * tool * 0.162
      const y = diningSurface + 0.008
      const shaft = (profile, c, t = 'metal') => {
        const g = new T.LatheGeometry(
          profile.map(([r, h]) => new T.Vector2(r, h)),
          12
        )
        g.rotateX(Math.PI * 0.5 * side).translate(u, y, z)
        shop.part(t, g, c, t === 'wood' ? 0.34 : 0.22, t === 'wood' ? 0 : 0.83, 0.062)
      }
      if (tool === 1) {
        shaft(
          [
            [0, 0.002],
            [0.006, 0.005],
            [0.008, 0.021],
            [0.007, 0.046],
            [0.008, 0.091],
            [0.007, 0.098],
            [0, 0.099],
          ],
          oak,
          'wood'
        )
        shaft(
          [
            [0, -0.007],
            [0.0065, -0.007],
            [0.008, -0.004],
            [0.008, 0.008],
            [0, 0.008],
          ],
          brass
        )
        const outline = new T.Shape()
        outline.moveTo(-0.006, 0)
        outline.lineTo(-0.009, 0.106)
        outline.quadraticCurveTo(-0.009, 0.128, 0.007, 0.114)
        outline.lineTo(0.011, 0.009)
        outline.lineTo(0.005, 0)
        outline.closePath()
        const blade = new T.ExtrudeGeometry(outline, {
          depth: 0.0016,
          bevelThickness: 0.0006,
          bevelSize: 0.0006,
          bevelSegments: 1,
          curveSegments: 5,
        })
        metal(
          blade
            .rotateX((-side * Math.PI) / 2)
            .rotateX(-side * 0.052)
            .translate(u, y, z),
          silver
        )
      } else {
        shaft(
          [
            [0, -0.072],
            [0.003, -0.065],
            [0.0028, -0.032],
            [0.004, 0.007],
            [0.003, 0.04],
            [0.006, 0.082],
            [0.008, 0.096],
            [0, 0.1],
          ],
          silver
        )
        metal(new T.BoxGeometry(0.018, 0.003, 0.008).translate(u, y, z - side * 0.061), silver)
        for (const dir of [-1, 1]) {
          const tine = new T.ConeGeometry(0.002, 0.052, 8)
          metal(tine.rotateX((-side * Math.PI) / 2).translate(u + dir * 0.007, y, z - side * 0.087), silver)
        }
      }
    }
  }
  const glaze = (geo, c) => shop.part('paint', geo, c, finishes.porcelain[0], 0, 0.068)
  // Replace the polygonal silver placeholders with raised porcelain, cobalt and gilt rims.
  const g = inside(M.metal)
  replaceParts(
    g,
    components(g, (r, g) => Math.abs(r - 0.866) < 0.003),
    (b) => {
      const [w, h, d] = b.size
      if (Math.abs(w - 0.25) > 0.003 || Math.abs(d - 0.25) > 0.003 || Math.abs(h - 0.018) > 0.003)
        return false
      const [x, , z] = b.mid,
        mess = x < -20 && x > -23 && Math.abs(b.lo[1] - diningSurface) < 0.002,
        y = mess ? diningSurface : b.lo[1]
      if (mess) cutlery(x, z)
      glaze(
        spindle(
          x,
          y,
          z,
          [
            [0, 0.001],
            [0.054, 0.003],
            [0.056, 0],
            [0.062, 0],
            [0.063, 0.002],
            [0.071, 0.003],
            [0.083, 0.004],
            [0.109, 0.015],
            [0.124, 0.017],
            [0.125, 0.02],
            [0.11, 0.02],
            [0.098, 0.016],
            [0.082, 0.008],
            [0.069, 0.006],
            [0, 0.006],
          ],
          64
        ),
        [0.84, 0.855, 0.805]
      )
      glaze(new T.TorusGeometry(0.118, 0.0019, 6, 64).rotateX(Math.PI / 2).translate(x, y + 0.0204, z), blue)
      ring(x, y + 0.019, z, 0.124, 0.001, brass)
      glaze(new T.TorusGeometry(0.099, 0.001, 6, 64).rotateX(Math.PI / 2).translate(x, y + 0.016, z), blue)
      for (let j = 0; j < 24; j++) {
        const a = (j * Math.PI) / 12
        paint(
          new T.SphereGeometry(0.002, 6, 4)
            .scale(1, 0.38, 2)
            .rotateY(a)
            .translate(x + 0.111 * Math.sin(a), y + 0.0203, z + 0.111 * Math.cos(a)),
          blue
        )
      }
      return true
    }
  )
  // Pewter mugs with rolled lips, recessed feet and raised mouldings.
  const pewter = [0.326, 0.303, 0.262]
  replaceParts(
    g,
    components(g, (r, g) => Math.abs(r - 0.566) < 0.004),
    (b) => {
      const [w, h, d] = b.size
      if (Math.abs(h - 0.1) > 0.002 || w < 0.081 || w > 0.09 || d < 0.081 || d > 0.09) return false
      const [x, , z] = b.mid,
        y = b.lo[1]
      metal(
        spindle(
          x,
          y,
          z,
          [
            [0, 0],
            [0.041, 0],
            [0.043, 0.003],
            [0.039, 0.01],
            [0.041, 0.077],
            [0.044, 0.096],
            [0.044, 0.1],
            [0.039, 0.1],
            [0.036, 0.01],
            [0, 0.01],
          ],
          32
        ),
        pewter
      )
      for (const h of [0.005, 0.012, 0.079, 0.097])
        ring(x, y + h, z, h > 0.075 ? 0.043 : 0.041, 0.0018, pewter)
      paint(new T.CylinderGeometry(0.037, 0.035, 0.002, 32).translate(x, y + 0.055, z), [0.038, 0.014, 0.004])
      return true
    }
  )
  // Wax seals and printed apothecary labels. The shelf faces aft.
  for (const [x, y, z] of lightwork.targets.bottles) {
    if (x < -13.8 && x > -14.2)
      mark(body, cutMask, x, y - 0.047, z, 0.0456, 0.041, x < -14 ? 'Tinctura' : 'Aqua', 0, U)
    if (x > 22.7 && x < 23.2 && y > 7.6)
      mark(
        body,
        cutMask,
        x,
        y - 0.036,
        z,
        0.0364,
        0.034,
        'No. ' + Math.round(1 + (z - 2.45) / 0.13),
        -1.57,
        U
      )
  }
  // Turned ivory grips, ferrules, scalpel edges and an open instrument tray.
  const sy = -0.8007
  for (let j = 0; j < 5; j++) {
    const x = -14.58 + 0.068 * j,
      z = [0.181, 0.162, 0.18, 0.178, 0.159][j]
    const L = [0.189, 0.091, 0.153, 0.129, 0.115][j]
    const width = [0.012, 0.005, 0.009, 0.003, 0.008][j]
    const sweep = [-0.027, 0.002, 0.015, 0.022, -0.005][j]
    const outline = new T.Shape()
    outline.moveTo(-0.004, 0)
    outline.lineTo(0.004, 0)
    outline.lineTo(width, L * 0.28)
    outline.quadraticCurveTo(width * 1.4, L * 0.78, sweep, L)
    outline.quadraticCurveTo(-width * 1.2, L * 0.81, -width * 0.65, L * 0.32)
    outline.closePath()
    const blade = new T.ExtrudeGeometry(outline, {
      depth: 0.0018,
      bevelSegments: 2,
      bevelSize: 0.0006,
      bevelThickness: 0.0004,
    })
    metal(
      blade
        .rotateX(-Math.PI / 2)
        .rotateZ(0.09)
        .rotateX(-0.008 / L)
        .translate(x, sy + 0.009, z - 0.06),
      [0.231, 0.226, 0.207]
    )
    paint(
      new T.LatheGeometry(
        [
          [0, -0.046],
          [0.009, -0.046],
          [0.011, -0.041],
          [0.0115, -0.032],
          [0.0085, 0.006],
          [0.009, 0.034],
          [0, 0.034],
        ].map(([r, h]) => new T.Vector2(r, h)),
        18
      )
        .rotateX(-Math.PI / 2)
        .translate(x, sy + 0.011, z - 0.031),
      j % 2 ? bone : iron
    )
    for (const k of [0, 1])
      metal(
        new T.CylinderGeometry(0.0115, 0.0115, 0.004, 26).rotateX(1.57).translate(x, sy + 0.01, z - k * 0.06)
      )
  }
  const cy = deckY(-13.5, -1.75, 0) + 0.91
  for (const s of [-1, 1]) {
    box(-13.5, cy + 0.016, -1.3 + s * 0.226, 1.09, 0.055, 0.023)
    box(-13.5 + 0.533 * s, cy + 0.016, -1.3, 0.02, 0.055, 0.45)
    for (let k = 0; k < 3; k++)
      box(-13.5, cy - 0.185 - 0.257 * k, -1.3 + s * 0.303, 1.036, 0.238, 0.028, [0.185, 0.051, 0.012])
    for (let k = 0; k < 3; k++)
      for (const q of [-1, 1])
        metal(
          new T.TorusGeometry(0.038, 0.006, 7, 24).translate(
            -13.5 + 0.28 * q,
            cy - 0.185 - 0.257 * k,
            -1.3 + s * 0.328
          )
        )
  }
  // Firebox, smoke-blackened doors, ash pan, masonry and copper pot handles.
  const y = deckY(16.9, 2.9, 0)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 8; j++) {
      box(
        18.354,
        y + 0.03 + i * 0.059,
        (j - 3.5) * 0.31,
        0.018,
        0.054,
        0.302,
        [0.216 + 0.035 * Math.cos(j * 3 + i), 0.069, 0.034],
        0.004,
        'paint'
      )
    }
  for (let j = 0; j < 8; j++)
    for (const s of [-1, 1])
      box(
        16.9 + (j - 3.5) * 0.36,
        y + 0.184,
        1.056 * s,
        0.353,
        0.017,
        0.376,
        [0.283, 0.086 + 0.016 * Math.cos(j), 0.036],
        0.004,
        'paint'
      )
  // The exposed hearth in front of the ash drawer has the same quarry
  // tiles as the sides. Leave narrow joints down to the brick plinth.
  for (let j = 0; j < 6; j++)
    box(
      18.111,
      y + 0.184,
      (j - 2.5) * 0.287,
      0.446,
      0.017,
      0.281,
      [0.182 + 0.015 * Math.sin(j * 4), 0.059, 0.03],
      0.003,
      'paint'
    )
  const glow = new T.MeshBasicNodeMaterial()
  glow.name = 'Galley fire'
  glow.maskNode = cutMask()
  // Irregular dark fuel against the hot bed, independent of the pitch of the bars.
  const u = positionGeometry.z,
    v = positionGeometry.y.sub(deckY(18.34, 2.9) + 0.49)
  const f = u.mul(39).add(time.mul(4))
  const fissure = sin(u.mul(81).add(v.mul(113))).add(sin(v.mul(72).sub(u.mul(137))))
  const clinker = sin(u.mul(65).add(v.mul(14)).add(fissure.mul(0.74)))
    .mul(sin(v.mul(82).add(u.mul(16)).sub(fissure.mul(0.39))))
    .add(sin(u.mul(99).sub(v.mul(42))).mul(0.33))
    .add(sin(u.mul(17)).mul(0.44))
    .add(
      sin(u.mul(222).add(v.mul(145)))
        .mul(sin(v.mul(191).sub(u.mul(81))))
        .mul(0.41)
    )
    .sub(v.mul(7.5))
  const coals = clinker.mul(0.63).add(0.34).clamp(0.013, 1)
  glow.colorNode = vec3(1, coals.mul(coals).mul(0.175).add(0.025), 0.009)
    .mul(coals.mul(coals))
    .mul(
      sin(f)
        .mul(0.36)
        .add(sin(f.mul(1.67)).mul(0.16))
        .add(1.14)
    )
    .mul(U.lamps)
    .mul(2.47)
  mesh(body, new T.BoxGeometry(0.026, 0.215, 0.96).translate(17.872, y + 0.49, 0), glow)
  for (let j = -6; j <= 6; j++) box(17.9, y + 0.49, j * 0.082, 0.024, 0.255, 0.028, iron, 0.006, 'metal')
  for (const h of [0.346, 0.631, 1.203]) box(17.885, y + h, 0, 0.089, 0.05, 1.42, iron, 0.008, 'metal')
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      metal(
        new T.TorusGeometry(0.086, 0.012, 8, 32)
          .rotateY(1.57)
          .translate(16.45 + q * 0.363, y + 1.506, s * 0.4),
        copper
      )
    }
    ring(16.45, y + 1.575, s * 0.4, 0.377, 0.008, copper)
  }
  // Box compass on the captain's chart desk.
  const X = -26.6,
    Z = 0,
    H = 9.6315
  const dx = X + 0.738,
    dz = Z - 0.312
  box(dx, H + 0.036, dz, 0.237, 0.072, 0.235, [0.146, 0.042, 0.018], 0.009)
  metal(
    spindle(dx, H + 0.068, dz, [
      [0.106, 0],
      [0.11, 0.012],
      [0.105, 0.032],
      [0.096, 0.04],
      [0.091, 0.04],
      [0.091, 0.016],
    ])
  )
  ring(dx, H + 0.078, dz, 0.11, 0.0023, [0.146, 0.072, 0.017])
  ring(dx, H + 0.103, dz, 0.1, 0.0028, [0.158, 0.087, 0.022])
  ring(dx, H + 0.108, dz, 0.096, 0.0025)
  ring(dx, H + 0.107, dz, 0.091, 0.0015, [0.061, 0.038, 0.012])
  const card = dial(body, cutMask, dx, H + 0.105, dz, 0.092, 'rose', U)
  // Fixed lubber line on the forward edge of the case.
  paint(new T.BoxGeometry(0.022, 0.002, 0.003).translate(dx + 0.094, H + 0.112, dz), [0.42, 0.015, 0.008])
  metal(new T.SphereGeometry(0.004, 18, 10).translate(dx, H + 0.106, dz))
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      metal(
        new T.CylinderGeometry(0.006, 0.006, 0.004, 10).translate(dx + a * 0.098, H + 0.073, dz + b * 0.098)
      )
  for (const [k, g] of shop.finish()) {
    const o = mesh(body, g, M[k])
    o.receiveShadow = true
  }
  for (const [k, g] of frame.finish()) {
    const o = mesh(body, g, M[k], false)
    o.castShadow = o.receiveShadow = true
  }
  return card
}
