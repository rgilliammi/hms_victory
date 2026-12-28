import { packTransport } from './probeLayout.js'
import { hangingKnee } from './framing.js'
import { transport } from './transport.js'
import { apertures } from './apertures.js'
import { channels } from './texels.js'
import { fairRun, lineHold } from './trim.js'
import { trophies, planking, windowSeats, turnery } from './applied.js'
import * as T from 'three/webgpu'
import { paneTexture } from './paneTexture.js'
import {
  attribute,
  modelWorldMatrixInverse,
  vec4,
  texture3D,
  texture,
  vec2,
  vec3,
  normalize,
  normalWorld,
  cameraPosition,
  positionWorld,
  dot,
  abs,
  mix,
  pow,
  sin,
  smoothstep,
  screenUV,
  positionGeometry,
  uv,
  normalMap,
} from 'three/tsl'
import { components, replaceParts } from './components.js'
import { workshop } from './battery.js'
import { S } from './sky.js'
import data from './materials/yard.json'
import probes from './materials/probes.bin?url'
import interior from './materials/interior.bin?url'
import occlusion from './materials/occlusion.bin?url'
import lights from './materials/pointLights.json'
import worn from './materials/rough_wood_Diffuse.jpg'
import sawn from './materials/sawn.webp'
import stroke from './materials/brush.png'
import oak from './materials/oak_veneer_01_Diffuse.jpg'
import stock from './materials/fine_grained_wood_Diffuse.jpg'
import relief from './materials/carving.png'

const V = (...v) => new T.Vector3(...v)
export async function yardMaps(load) {
  // Extract each data map as it arrives. No full RGB copy is needed after
  // decoding. The two cabin woods use the source green channel for grain.
  const scalar = (url, mode) => load(url).then((t) => channels(T, t, mode))
  const compressed = (url) =>
    fetch(url).then((r) => {
      if (!r.ok) throw Error('Missing inboard lighting')
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    })
  const [wood, detail, brush, veneer, heart, carving, rooms, bytes, volume, shadows] = await Promise.all([
    load(worn, 'boards'),
    load(sawn),
    load(stroke),
    scalar(oak, 'green'),
    scalar(stock, 'green'),
    load(relief),
    transport(T),
    fetch(probes).then((r) => r.arrayBuffer()),
    compressed(interior),
    compressed(occlusion),
  ])
  if (bytes.byteLength !== 320 * 80 * 100 * 4) throw Error('Light probe grid size')
  if (volume.byteLength !== 320 * 80 * 300 * 4) throw Error('Ambient cube grid size')
  const slice = 320 * 80 * 4
  const depth = 480 + lights.length * 4
  if (shadows.byteLength !== (depth - 480) * slice) throw Error('Lamp shadow grid size')
  const data = new Uint8Array(slice * depth)
  data.set(packTransport(new Uint8Array(bytes), rooms))
  data.set(new Uint8Array(volume), slice * 180)
  data.set(new Uint8Array(shadows), slice * 480)
  const field = new T.Data3DTexture(data, 320, 80, depth)
  field.minFilter = field.magFilter = T.LinearFilter
  field.needsUpdate = true
  return { wood, detail, brush, veneer, heart, carving, field }
}
export function irradiance(field, p, n) {
  const q = p.add(n.mul(0.119))
  const sample = texture3D(
    field,
    q.xzy
      .add(vec3(33, 8, 7))
      .div(vec3(64, 16, field.image.depth / 5))
      .min(vec3(1, 1, 99.5 / field.image.depth))
  ).level(0)
  return sample.mul(sample)
}
// Shell position, sight line height, spacing, tumblehome, rake and clear half-height.
const rows = [
  [-31.52, 6.424, 1.205, 0.0163, 0.31, 0.515],
  [-31.955, 8.569, 1.193, 0.0173, 0.19, 0.519],
  [-32.413, 10.601, 1.111, 0.0197, 0.226, 0.464],
]
// Clip the backing sheet, preserving the painted mouldings and the original vertex attributes.
function openStern(g, sides) {
  const groups = components(g),
    shell = groups.find((b) => b.mid[0] < -29 && b.size[2] > 9 && b.size[1] > 6)
  if (!shell) throw Error('Stern backing not identified')
  const faces = new Set(shell.faces),
    idx = g.index.array
  const flank = new Map()
  for (const b of groups.filter((b) => Math.abs(b.mid[2]) > 4.9 && b.mid[0] < -25 && b.size[1] > 6))
    for (const face of b.faces) flank.set(face, Math.sign(b.mid[2]))
  const attrs = Object.entries(g.attributes),
    pos = g.attributes.position
  if (attrs.some(([, a]) => a.isInterleavedBufferAttribute))
    throw Error('Deinterleave the stern mesh before cutting')
  const joined = Object.fromEntries(attrs.map(([k, a]) => [k, Array.from(a.array)]))
  const indices = []
  const cut = (a, b, t) => {
    const i = joined.position.length / 3
    for (const [key, attr] of attrs) {
      const out = joined[key],
        n = attr.itemSize
      for (let j = 0; j < n; j++) out.push(out[n * a + j] * (1 - t) + out[n * b + j] * t)
    }
    return i
  }
  const openings = []
  for (const [x, y, s, k, r, h] of rows)
    for (let i = -4; i <= 4; i++) {
      const z = s * i
      openings.push([z, y - 0.002 * z * z, s * 0.291, h])
    }
  const axis = (i, c) => joined.position[3 * i + c]
  const returns = sides.map(({ mid: [x, y, z], size: [w, h] }) => [x, y, 0.347, h * 0.402, Math.sign(z)])
  for (let j = 0; j < idx.length; j += 3) {
    let polys = [[idx[j], idx[j + 1], idx[j + 2]]]
    if (faces.has(j) || flank.has(j)) {
      const dir = flank.get(j),
        axisId = dir ? 0 : 2
      const z = polys[0].map((i) => axis(i, axisId)),
        y = polys[0].map((i) => pos.getY(i))
      for (const [Z, Y, w, h, side] of dir ? returns : openings) {
        if (side !== dir) continue
        if (
          Math.min(...z) > Z + w ||
          Math.max(...z) < Z - w ||
          Math.min(...y) > Y + h ||
          Math.max(...y) < Y - h
        )
          continue
        const next = []
        for (let inside of polys) {
          for (const [dim, edge, sign] of [
            [axisId, Z - w, 1],
            [axisId, Z + w, -1],
            [1, Y - h, 1],
            [1, Y + h, -1],
          ]) {
            const outer = [],
              inner = []
            for (let i = 0; i < inside.length; i++) {
              const a = inside[i],
                b = inside[(i + 1) % inside.length]
              const da = (axis(a, dim) - edge) * sign,
                db = (axis(b, dim) - edge) * sign
              if (da <= 0) outer.push(a)
              if (da >= 0) inner.push(a)
              if (da * db < 0) {
                const c = cut(a, b, da / (da - db))
                outer.push(c)
                inner.push(c)
              }
            }
            if (outer.length >= 3) next.push(outer)
            inside = inner
            if (inside.length < 3) break
          }
        }
        polys = next
      }
    }
    for (const p of polys) for (let i = 1; i < p.length - 1; i++) indices.push(p[0], p[i], p[i + 1])
  }

  for (const [k, a] of attrs)
    g.setAttribute(k, new T.BufferAttribute(new a.array.constructor(joined[k]), a.itemSize, a.normalized))
  g.setIndex(indices)
  return joined.position.length / 3 - pos.count
}

function glazing(body, node, M, mask, shop, stats, deckY, lamps) {
  const outside = node.Static_outside.children,
    inside = node.Static_inside.children
  const paint = outside.find((o) => o.material === M.paint).geometry

  const front = outside.find((o) => o.material === M.glass)
  const back = inside.find((o) => o.material === M.pane)
  const outer = components(front.geometry).filter(
    (b) => b.mid[0] < -29 && Math.abs(b.mid[2]) < 5.4 && b.size[1] > 0.8
  )
  const sides = components(front.geometry).filter(
    (b) => b.mid[0] < -27 && Math.abs(b.mid[2]) > 5.6 && b.size[1] > 0.8
  )
  if (sides.length !== 18) throw Error('Gallery return count')
  stats.cutVertices = openStern(paint, sides)
  const inner = components(back.geometry)
  if (outer.length !== 27 || inner.length !== 27) throw Error('Sash count')
  back.visible = false
  const wall = inside.find((o) => o.material === M.paint).geometry
  stats.muntins = 0
  replaceParts(wall, components(wall), (b) => {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    const light = inner.find(
      (q) => Math.abs(q.mid[0] - x) < 0.184 && Math.abs(q.mid[1] - y) < 0.34 && Math.abs(q.mid[2] - z) < 0.18
    )
    if (!light || b.faces.length !== 12) return false
    const bar = (h < 0.075 && d > 0.729 && d < 0.872) || (d < 0.045 && h > 0.93 && h < 1.13)
    if (bar) stats.muntins++
    return bar
  })
  // Use a single layer of optics. Join the raked outer and inner openings with tapered jambs.
  const keep = [],
    glass = [],
    g = front.geometry
  const extra = components(g).filter((b) => !outer.concat(sides).some((a) => a.faces[0] === b.faces[0]))
  const other = apertures(body, node, M, shop, extra, sides, deckY)
  const lights = new Set([...outer, ...sides, ...extra].flatMap((b) => b.faces))
  for (let i = 0; i < g.index.count; i += 3)
    if (!lights.has(i)) keep.push(g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2))
  const quad = (a, b, c, d, verts) => verts.push(...a, ...b, ...c, ...a, ...c, ...d)
  function panel(verts) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((verts.length * 2) / 3), 2))
    geo.computeVertexNormals()
    return geo
  }
  for (const b of outer) {
    const [x, y, z] = b.mid,
      level = rows.findIndex((v) => Math.abs(y - v[1]) < 0.3)
    const a = inner.find((q) => Math.abs(q.mid[1] - y) < 0.2 && Math.abs(q.mid[2] - z) < 0.13)
    const [, , s, k, r, h] = rows[level]
    const pts = (X, Y, Z, w, H) =>
      [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ].map(([u, v]) => [X - r * v * H + k * (2 * Z * u * w + w * w), Y + v * H, Z + u * w])
    const f = pts(x - 0.014, y, z, s * 0.302, h + 0.012)
    quad(...f, glass)
    // Return the inner glazing bead over the raw edge of the pierced hull.
    const trim = level === 0 ? [0.146, 0.058, 0.033] : [0.464, 0.51, 0.462]
    const lip = pts(a.mid[0] + 0.026, a.mid[1], a.mid[2], s * 0.289, h - 0.026)
    // Cover the edge of the backing sheet, including the widely raked
    // upper outer lights, without shrinking the transmitted glass.
    const rebateEnd = pts(x - 0.008, y, z, s * 0.277, h - 0.021)
    const rim = pts(a.mid[0] + 0.02, a.mid[1], a.mid[2], s * 0.372, h + 0.058)
    const rebate = []
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(lip[i], lip[j], rim[j], rim[i], rebate)
      quad(lip[i], lip[j], rebateEnd[j], rebateEnd[i], rebate)
      const A = V(...lip[i]),
        B = V(...lip[j]),
        dir = B.clone().sub(A)
      const fillet = new T.CylinderGeometry(0.013, 0.013, dir.length() + 0.014, 12)
      fillet.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()))
      shop.part('paint', fillet.translate(...A.lerp(B, 0.5)), trim, 0.44, 0, 0.193)
    }
    shop.part('paint', panel(rebate), trim, 0.54, 0, 0.189)
  }
  // Quarter galleries have their own planked sides inboard of the glass.
  // Follow the original skew of each individual frame to avoid a plane poking through the architrave.
  for (const b of sides) {
    const [x, y, z] = b.mid,
      sign = Math.sign(z),
      pos = g.attributes.position
    const verts = b.faces.flatMap((i) =>
      [0, 1, 2].map((j) => V().fromBufferAttribute(pos, g.index.getX(i + j)))
    )
    const f = [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ].map(([u, v]) =>
      verts
        .filter((p) => Math.sign(p.x - x) === u && Math.sign(p.y - y) === v)
        .sort((a, b) => sign * (b.z - a.z))[0]
        .toArray()
    )
    quad(...f, glass)
    const jambs = [],
      rear = f.map(([a, h, d]) => [a, h, d - sign * 0.33])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(f[i], rear[i], rear[j], f[j], jambs)
    }
    shop.part('wood', panel(jambs), [0.127, 0.061, 0.037], 0.45, 0, 0.145)
  }
  stats.returns = sides.length
  g.setIndex(keep)
  front.visible = keep.length > 0
  const mat = new T.MeshBasicNodeMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
  })
  const p = positionGeometry,
    eye = normalize(cameraPosition.sub(positionWorld))
  // Crown glass. Off-axis arcs of the spun disc distort the image
  // along the radius. Shorter striae run across those arcs.
  const u = p.z.add(p.x.mul(0.79)),
    v = p.y.add(p.z.mul(0.21))
  const radius = vec2(u.mod(0.91).add(0.68), v.mod(1.1).sub(0.36)).length()
  const arc = sin(radius.mul(61).add(sin(u.mul(12))))
  const wave = arc.mul(0.024).add(sin(v.mul(103).add(u.mul(7))).mul(0.006))
  const crossWave = sin(u.mul(31).add(v.mul(18)))
    .mul(0.019)
    .add(arc.mul(0.013))
  const n = normalize(normalWorld.add(vec3(crossWave, wave, crossWave.mul(-0.73))))
  const ray = n.mul(dot(n, eye).mul(2)).sub(eye)
  const shipEye = normalize(modelWorldMatrixInverse.mul(vec4(eye, 0)).xyz)
  const outsideLook = mix(
    smoothstep(0.03, -0.24, shipEye.x),
    smoothstep(0.04, 0.35, shipEye.z.mul(p.z.sign())),
    smoothstep(5.39, 5.65, abs(p.z))
  )
  const mirror = mix(vec3(0.026, 0.061, 0.076), mix(S.hor, S.zen, 0.34), smoothstep(-0.06, 0.02, ray.y))
  // Two air/glass interfaces, IOR 1.52. Fresnel with internal bounces.
  const cosine = abs(dot(eye, n)).clamp(0, 1)
  const frontR = pow(cosine.oneMinus(), 5).mul(0.9574).add(0.0426)
  const fresnel = frontR.mul(2).div(frontR.add(1))
  const pathLength = cosine.mul(cosine).mul(0.433).add(0.567).sqrt().reciprocal()
  const offset = vec2(crossWave, wave).mul(pathLength).mul(0.054)
  // The cabin screen stands at arm's length. A strong bend tore its glazing bars.
  const nearOffset = offset.mul(0.09)
  const transmitted = paneTexture(screenUV.add(nearOffset).clamp(0.001, 0.999)).rgb.mul(
    pow(vec3(0.83, 0.957, 0.925), vec3(pathLength))
  )
  // Keep the striae below the width of the glazing bars as the
  // window recedes. Each raked sash samples a different strip of sky.
  const scale = positionWorld.sub(cameraPosition).length().max(5)
  const behind = paneTexture(screenUV.add(offset.mul(scale.reciprocal().mul(4))).clamp(0.001, 0.999)).rgb
  const head = smoothstep(0.74, 1, uv().y)
  const lean = uv().x
  const band = ray.y.add(lean)
  const sky = mix(S.hor, S.zen, smoothstep(0.02, 0.68, band))
  const reflectionLight = mix(vec3(0.028, 0.044, 0.063), sky.mul(0.76), smoothstep(-0.028, 0.057, band))
    .mul(S.day)
    .mul(head.mul(-0.47).add(1))
  // Look through the pane into the cabin. The warm lobe follows the line
  // of sight to a real table light. Keep the dark mullions and shut screens.
  const through = (centre) => {
    const d = p.sub(centre)
    const depth = dot(d, shipEye)
    const miss = d.sub(shipEye.mul(depth))
    return smoothstep(0.21, 1.07, depth)
      .mul(smoothstep(2.62, 0.6, d.y.abs()))
      .div(dot(miss, miss).mul(1.38).add(0.32))
  }
  const wick = through(vec3(-26.4, 7.99, -1.9))
    .add(through(vec3(-27.3, 10.1, 0.3)))
    .add(through(vec3(-25.35, 5.54, 0)))
    .mul(lamps)
    .mul(outsideLook)
    .mul(S.night)
  mat.colorNode = mix(
    behind
      .mul(pow(vec3(0.906, 0.949, 0.928), vec3(pathLength)))
      .mul(outsideLook.mul(-0.45).add(1))
      .add(vec3(0.175, 0.065, 0.016).mul(wick)),
    reflectionLight,
    fresnel
  )
  mat.opacityNode = fresnel.mul(0.19).add(0.56).add(outsideLook.mul(0.26))
  mat.maskNode = mask()
  const lightsGeometry = panel(glass)
  for (let i = 0; i < glass.length / 3; i++) {
    const j = i % 6
    const lean = Math.sin(Math.floor(i / 6) * 2.39) * 0.065
    lightsGeometry.attributes.uv.setXY(i, lean, j === 1 || j === 2 || j === 4 ? 1 : 0)
  }
  const pane = new T.Mesh(lightsGeometry, mat)
  pane.name = 'Gallery lights'
  pane.renderOrder = 1
  body.add(pane)
  const local = mat.clone()
  // The old pass blended an almost clear viewport sample over the same
  // pixels again. Keep the reflected light visible at normal incidence.
  const sheen = smoothstep(0.16, 0, abs(ray.y.sub(0.22).add(wave.mul(2.4))))
  const reflection = mirror
    .add(S.hor.mul(0.54))
    .add(S.zen.mul(sheen).mul(0.85))
    .mul(S.day.mul(0.95).add(0.05))
  const silver = fresnel.add(sheen.mul(0.16)).add(arc.mul(0.023)).clamp(0, 1)
  local.colorNode = mix(transmitted.mul(vec3(0.845, 0.963, 0.92)), reflection, silver)
  local.opacityNode = fresnel.mul(0.08).add(0.92)
  local.maskNode = mask()
  const screen = new T.Mesh(panel(other), local)
  screen.name = 'Cabin lights'
  screen.renderOrder = 1
  body.add(screen)
  stats.lights = outer.length
}

function knees(node, M, shop, stats, liningAt) {
  const g = node.Static_inside.children.find((o) => o.material === M.paint).geometry
  const tables = node.Static_inside.children
    .filter((o) => o.material === M.deck && o.geometry.index)
    .flatMap((o) => components(o.geometry, (r) => Math.abs(r - 0.65) < 0.012))
    .filter((b) => b.size.every((v, i) => Math.abs(v - [0.62, 0.04, 2][i]) < 0.002))
  const list = components(g),
    [vertices, faces] = data.knee
  const metal = [0.071, 0.061, 0.047],
    wash = [0.62, 0.57, 0.45]
  stats.knees = 0
  replaceParts(g, list, (b) => {
    const [x, , z] = b.mid,
      [w, h, d] = b.size
    if (
      b.faces.length !== 12 ||
      Math.abs(w - 0.18) > 0.002 ||
      d < 0.998 ||
      d > 1.52 ||
      Math.abs(z) < 2.5 ||
      // The clearance cut varies with camber and is shallower at the side entry.
      (Math.abs(h - 1.01) > 0.003 && (h < 0.257 || h > 0.305))
    )
      return false
    if (hangingKnee(b, shop, liningAt, tables)) {
      stats.knees++
      return true
    }
    const side = Math.sign(z),
      top = b.hi[1],
      start = Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) + 1
    // Near the ends the foot can lie inboard of the head. Follow the
    // original landing instead of stretching it out through the planking.
    let foot = 0
    for (const face of b.faces) {
      for (let j = 0; j < 3; j++) {
        const i = g.index.array[face + j]
        if (g.attributes.position.getY(i) < top - 0.24)
          foot = Math.max(foot, Math.abs(g.attributes.position.getZ(i)))
      }
    }
    const loc = (u, y, inset) => {
      const t = -y / 1.01
      // Keep the throat thick enough for its fastenings over the ports.
      const drop = h < 0.31 ? Math.min(t * 0.82, 0.092 + t * (h - 0.092)) : t * h
      // The Blender head slopes down 40 mm inboard. Reverse that fall
      // and seat it on the cambered underside, keeping the foot fixed.
      const rise = inset * (0.04 + (0.16 * (2 * start - inset)) / (7.5 * 7.5)) * (1 - t)
      return V(x + u, top + rise - drop, side * (start - inset + (foot - start) * t))
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        vertices.flatMap((v) => loc(...v).toArray()),
        3
      )
    )
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(vertices.length * 2), 2))
    geo.setIndex(faces.flatMap(([a, b, c]) => (side > 0 ? [a, c, b] : [a, b, c])))
    geo.computeVertexNormals()
    shop.part('paint', geo, wash, 0.51, 0, 0.098)
    for (const [inset, y] of [
      [0.058, -0.55],
      [0.185, -0.15],
      [0.57, -0.073],
    ]) {
      const p = loc(0, h < 0.31 && y === -0.15 ? -0.09 : y, inset)
      shop.part(
        'metal',
        new T.CylinderGeometry(0.021, 0.021, 0.19, 12).rotateZ(Math.PI / 2).translate(...p),
        metal,
        0.42,
        0.54,
        0.071
      )
    }
    stats.knees++
    return true
  })
}
function reliefs(body, mask, maps) {
  const m = new T.MeshStandardNodeMaterial({ color: 0xdba264, roughness: 0.46, metalness: 0.28 })
  m.maskNode = mask()
  m.normalNode = normalMap(texture(maps.carving, uv()), vec2(0.84))
  const parts = new T.InstancedMesh(new T.CircleGeometry(0.066, 40), m, 54)
  let i = 0
  for (const [x, y, s, k, r, h] of rows)
    for (let j = -4; j <= 4; j++)
      for (const side of [-1, 1]) {
        const z = j * s + side * (s * 0.5 - 0.091),
          X = x + k * z * z - 0.096,
          Y = y - k * z * z * 0.111
        const n = V(-1, -r, 2 * k * z).normalize()
        parts.setMatrixAt(
          i++,
          new T.Matrix4()
            .makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n))
            .setPosition(X, Y, z)
        )
      }
  parts.receiveShadow = true
  parts.name = 'Carved paterae'
  body.add(parts)
}
// Three laid strands around the existing standing rope core. Use a common low cost
// silhouette at a distance and instance only the nearby lengths of heavy standing rigging.
function lay(body, ropes, M, stats) {
  const { rP: p, rQ: q, rY: y, rX: t } = ropes.geometry.attributes
  const spans = [],
    up = V(0, 1, 0)
  for (let i = 0; i < p.count; i++) {
    if (t.getX(i) > 0.00001 || y.getX(i) || y.getY(i) || p.getW(i) < 0.026) continue
    const a = V().fromBufferAttribute(p, i),
      b = V().fromBufferAttribute(q, i),
      r = p.getW(i)
    const L = a.distanceTo(b)
    if (L < 0.96 || Math.min(a.y, b.y) > 14 || Math.min(a.y, b.y) < 6) continue
    const count = Math.ceil(L / (r * 44))
    const curve = (u) =>
      a
        .clone()
        .lerp(b, u)
        .addScaledVector(up, -4 * u * (1 - u) * q.getW(i) * L)
    for (let j = 0; j < count; j++) {
      const start = curve(j / count),
        end = curve((j + 1) / count),
        v = end.clone().sub(start),
        h = v.length()
      const mat = new T.Matrix4().makeRotationFromQuaternion(
        new T.Quaternion().setFromUnitVectors(up, v.normalize())
      )
      spans.push([start, mat.scale(V(r, h, r)).setPosition(start), y.getZ(i)])
    }
  }
  const capacity = Math.min(196, spans.length)
  const shop = workshop()
  for (let strand = 0; strand < 3; strand++) {
    const points = Array.from({ length: 49 }, (_, i) => {
      const u = i / 48,
        a = Math.PI * 2 * (u * 4 + strand / 3)
      return V(0.62 * Math.cos(a), u, 0.62 * Math.sin(a))
    })
    // The template axis is longer during extrusion so the fibres have circular sections.
    points.forEach((p) => (p.y *= 44))
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(points), 48, 0.543, 6)
    shop.part('cloth', tube.scale(1, 1 / 44, 1), [0.19, 0.139, 0.084], 0.83, 0, 0.92)
  }
  const geo = shop.finish()[0][1]
  const values = new Float32Array(capacity * 2)
  for (let i = 0; i < capacity; i++) values[i * 2] = 0.91
  geo.setAttribute('iLight', new T.InstancedBufferAttribute(values, 2))
  const mesh = new T.InstancedMesh(geo, M.clothI, capacity)
  mesh.name = 'Close standing rigging'
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  body.add(mesh)
  stats.lengths = spans.length
  const last = V(1e3, 0, 0)
  if (capacity) mesh.setColorAt(0, new T.Color(1, 1, 1))
  return (camera) => {
    const eye = body.worldToLocal(camera.position.clone())
    if (eye.distanceToSquared(last) < 0.025) return
    last.copy(eye)
    const nearby = spans
      .filter(([p]) => p.distanceToSquared(eye) < 30)
      .sort(([a], [b]) => a.distanceToSquared(eye) - b.distanceToSquared(eye))
    mesh.count = Math.min(nearby.length, capacity)
    for (let i = 0; i < mesh.count; i++) {
      const [, matrix, c] = nearby[i]
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, new T.Color().setScalar(c === 1 || c === 6 ? 0.16 : c === 0 ? 1.45 : 0.82))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
}
export function finishYard(node, M, body, mask, maps, ropes, deckY, desk, liningAt, lamps) {
  const shop = workshop(),
    stats = {}
  fairBody(node, M, stats)
  stats.scribed = lineHold(node.Static_inside, M)
  trophies(node, M, shop, stats)
  planking(node, M, body, stats)
  windowSeats(node, M, shop, stats, deckY)
  turnery(node, M, shop, stats, deckY)
  fastenings(node, M, shop, stats, deckY)
  joiner(node, M, shop, stats)
  cooperage(node, M, shop, stats, deckY)
  chairs(node, M, shop, stats)
  valance(shop)
  const press = ornaments(body, M, shop, stats, deckY)
  knees(node, M, shop, stats, liningAt)
  glazing(body, node, M, mask, shop, stats, deckY, lamps)
  reliefs(body, mask, maps)
  for (const [type, g] of shop.finish()) {
    const mesh = new T.Mesh(g, M[type])
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Shipwright ' + type
    body.add(mesh)
  }
  const detail = lay(body, ropes, M, stats),
    shade = contactPatches(body, mask, desk)
  return {
    stats,
    press,
    step(camera) {
      detail(camera)
      shade()
    },
  }
}

function ornaments(body, M, shop, stats, deckY) {
  const mahogany = [0.144, 0.044, 0.017],
    brass = [0.52, 0.293, 0.082],
    iron = [0.046, 0.04, 0.036],
    cream = [0.71, 0.57, 0.34]
  const V2 = (x, y) => new T.Vector2(x, y)
  const part = (g, c, t = 'wood', bench = shop) =>
    bench.part(t, g, c, t === 'metal' ? 0.3 : 0.46, t === 'metal' ? 0.63 : 0, 0.054)
  const box = (x, y, z, w, h, d, c = mahogany, bench = shop, t = 'wood') =>
    bench.box(x, y, z, w, h, d, c, 0.003, t, 0.057)
  const knob = (x, y, z, r, c = brass, bench = shop) =>
    part(new T.SphereGeometry(r, 16, 10).translate(x, y, z), c, 'metal', bench)
  const turn = (x, y, z, curve, c, t = 'wood') =>
    part(
      new T.LatheGeometry(
        curve.map((q) => V2(...q)),
        32
      ).translate(x, y, z),
      c,
      t
    )
  const rail = (points, r, c, t = 'metal') =>
    part(new T.TubeGeometry(new T.CatmullRomCurve3(points), 22, r, 8), c, t)
  // Cockpit medicine press. The pin, catch, hinges, moving leaf and collision use one pivot.
  const x = -14.625,
    y = -0.228,
    z = -2.397
  box(x, y, z - 0.141, 0.756, 0.704, 0.032)
  for (const side of [-1, 1]) {
    box(x + 0.36 * side, y, z - 0.075, 0.038, 0.693, 0.166)
    box(x, y + side * 0.34, z - 0.073, 0.796, 0.038, 0.209)
  }
  for (const v of [-0.115, 0.1]) {
    box(x, y + v, z - 0.069, 0.7, 0.016, 0.15)
    box(x, y + v + 0.025, z + 0.001, 0.696, 0.05, 0.012)
  }
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 6; i++) {
      if (j === 1 && i === 3) continue
      const X = x + (i - 2.5) * 0.111,
        Y = y + [-0.321, -0.107, 0.108][j],
        Z = z - 0.07
      const r = 0.036 + 0.006 * Math.cos(i * 7 + j),
        h = 0.116 + 0.027 * Math.sin(i + j * 3) ** 2
      const dye = [
        [0.013, 0.042, 0.021],
        [0.116, 0.037, 0.01],
        [0.033, 0.071, 0.061],
      ][(i + j) % 3]
      turn(
        X,
        Y,
        Z,
        [
          [0, 0],
          [r, 0],
          [r, 0.008],
          [r, h * 0.75],
          [r * 0.93, h * 0.82],
          [0.016, h * 0.91],
          [0.015, h],
          [0.019, h],
          [0.019, h + 0.008],
          [0, h + 0.008],
        ],
        dye,
        'metal'
      )
      turn(
        X,
        Y + h + 0.008,
        Z,
        [
          [0.012, 0],
          [0.014, 0.018],
          [0, 0.018],
        ],
        [0.236, 0.125, 0.053]
      )
      part(
        new T.CylinderGeometry(r + 0.0006, r + 0.0006, 0.039, 18, 1, true, -1.04, 2.08).translate(
          X,
          Y + 0.057,
          Z
        ),
        cream,
        'paint'
      )
      for (const d of [0, 0.008]) box(X, Y + 0.053 + d, Z + r + 0.0008, 0.019 + d, 0.0019, 0.002, iron)
    }
  const leaf = workshop(),
    hinge = V(x - 0.362, y, z + 0.03)
  for (const d of [-1, 1]) {
    box(x + d * 0.318, y, z + 0.03, 0.079, 0.636, 0.032, mahogany, leaf)
    box(x, y + d * 0.279, z + 0.03, 0.561, 0.078, 0.032, mahogany, leaf)
    box(x, y + d * 0.24, z + 0.049, 0.56, 0.01, 0.006, brass, leaf, 'metal')
    box(x - 0.336, y + d * 0.207, z + 0.051, 0.091, 0.035, 0.007, brass, leaf, 'metal')
    for (const q of [-0.021, 0.021]) knob(x - 0.336 + q, y + d * 0.207, z + 0.054, 0.005, iron, leaf)
    turn(
      x - 0.362,
      y + d * 0.207,
      z + 0.043,
      [
        [0, -0.039],
        [0.01, -0.039],
        [0.01, 0.039],
        [0, 0.039],
      ],
      brass,
      'metal'
    )
  }
  box(x, y, z + 0.022, 0.566, 0.485, 0.019, [0.095, 0.025, 0.009], leaf)
  box(x, y, z + 0.035, 0.5, 0.414, 0.022, mahogany, leaf)
  knob(x + 0.313, y, z + 0.054, 0.023, brass, leaf)
  const door = new T.Group()
  door.name = 'Medicine press door'
  door.position.copy(hinge)
  for (const [type, g] of leaf.finish()) {
    const mesh = new T.Mesh(g.translate(...hinge.clone().negate()), M[type])
    mesh.castShadow = mesh.receiveShadow = true
    door.add(mesh)
  }
  body.add(door)
  // Land the pull beside the new bolt on each leaf's lower rail.
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const X = -18.825 + i * 2.1 - 0.211,
        Y = deckY(X, -1.75, 2.54) + 0.917,
        Z = s * 2.51
      box(X, Y, Z, 0.126, 0.046, 0.07, iron)
      knob(X, Y, Z - 0.047 * s, 0.023, brass)
    }
  // Glazed earthenware tankards on the galley side tables.
  for (const s of [-1, 1]) {
    const X = 19.05,
      Z = 3.1 * s,
      Y = 4.204
    for (let j = 0; j < 2; j++) {
      const u = X - 0.22 + 0.18 * j,
        v = Z + s * 0.24
      turn(
        u,
        Y,
        v,
        [
          [0, 0],
          [0.057, 0],
          [0.068, 0.01],
          [0.067, 0.098],
          [0.071, 0.108],
          [0.062, 0.108],
          [0.058, 0.024],
          [0, 0.024],
        ],
        [0.375, 0.174, 0.079]
      )
      turn(
        u,
        Y,
        v,
        [
          [0, 0.071],
          [0.06, 0.071],
          [0.06, 0.076],
          [0, 0.076],
        ],
        [0.043, 0.018, 0.006]
      )
      rail(
        [
          V(u + 0.062, Y + 0.025, v),
          V(u + 0.098, Y + 0.024, v),
          V(u + 0.1, Y + 0.072, v),
          V(u + 0.064, Y + 0.083, v),
        ],
        0.006,
        iron
      )
    }
  }

  return {
    door,
    hinge,
    goal: 0,
    contains(X, Y, Z, a = door.rotation.y, pad = 0) {
      if (Math.abs(Y - y) > 0.36 + pad || Math.abs(X - x) > 1.2 + pad || Math.abs(Z - z) > 1.1 + pad)
        return false
      if (Math.abs(X - x) < 0.39 + pad && Z > z - 0.19 - pad && Z < z + 0.02 + pad) return true
      const dx = X - hinge.x,
        dz = Z - hinge.z
      return (
        Math.abs(Math.cos(a) * dx - Math.sin(a) * dz - 0.36) < 0.37 + pad &&
        Math.abs(Math.sin(a) * dx + Math.cos(a) * dz) < 0.053 + pad
      )
    },
    tick(dt, walker, props) {
      const d = this.goal - door.rotation.y
      if (!dt || Math.abs(d) < 0.0001) return
      const next = door.rotation.y + T.MathUtils.clamp(d, -2.25 * dt, 2.25 * dt)
      const p = walker.p
      if (p.y < y + 0.4 && p.y + 1.64 > y - 0.36 && this.contains(p.x, y, p.z, next, 0.197)) return
      for (const prop of props) {
        const q = prop.group.position
        if (this.contains(q.x, q.y, q.z, next, prop.half.length())) return
      }
      door.rotation.y = next
    },
    pick(ray) {
      const p = ray.intersectBox(
        new T.Box3(V(x - 0.41, y - 0.37, z - 0.16), V(x + 0.39, y + 0.37, z + 0.08)),
        V()
      )
      const d = p ? p.distanceTo(ray.origin) : Infinity
      const swung = ray
        .clone()
        .applyMatrix4(
          new T.Matrix4()
            .makeRotationY(-door.rotation.y)
            .multiply(new T.Matrix4().makeTranslation(-hinge.x, -hinge.y, -hinge.z))
        )
      const q = swung.intersectBox(new T.Box3(V(-0.025, -0.329, -0.04), V(0.75, 0.329, 0.045)), V())
      const distance = Math.min(d, q ? q.distanceTo(swung.origin) : Infinity)
      return {
        distance,
        t: this.goal ? 'Close medicine press' : 'Open medicine press',
        f: () => {
          this.goal = this.goal ? 0 : -1.48
        },
      }
    },
  }
}

// Woven floor covering under the day-cabin table. Repeat the knotted border
// around a field of small rosettes. Material coordinates follow the cambered floor.
export { floorcloth } from './floorcloth.js'
// offsets at 50 cm stations. Taper at the keel, ends and waterline in fair.py.
import sections from './materials/sections.json'
function fairBody(node, M, stats) {
  const g = node.Static_outside.children.find((m) => m.material === M.hull).geometry
  const { position: p, normal: n } = g.attributes
  let changed = 0,
    largest = 0
  function field(x, y) {
    const u = (x + 27) * 2,
      v = (y + 7) * 2
    if (u < 0 || v < 0 || u >= 110 || v >= 16) return 0
    const i = Math.floor(u),
      j = Math.floor(v)
    const at = (k) => T.MathUtils.lerp(sections[k][i], sections[k][i + 1], u - i)
    return T.MathUtils.lerp(at(j), at(j + 1), v - j)
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (y >= 0) continue
    const s = Math.sign(z),
      q = Math.abs(z) < 0.42 ? 0 : field(x, y)
    const f = (Y) => fairRun(x, Y, z + s * q)
    if (!q && f(y) === z) continue
    const v = V().fromBufferAttribute(n, i)
    v.x -= v.z * s * (field(x + 0.05, y) - field(x - 0.05, y)) * 10
    v.y -= v.z * s * (field(x, y + 0.05) - field(x, y - 0.05)) * 10
    v.y -= v.z * (f(y + 0.025) - f(y - 0.025)) * 20
    n.setXYZ(i, ...v.normalize())
    p.setZ(i, f(y))
    changed++
    largest = Math.max(largest, Math.abs(q))
  }
  stats.fairing = { changed, largest }
  p.needsUpdate = n.needsUpdate = true
  g.computeBoundingBox()
  g.computeBoundingSphere()
}

function fastenings(node, M, shop, stats, deckY) {
  stats.feet = 0
  stats.partitions = 0
  for (const group of [node.Static_inside, node.Static_outside])
    for (const mesh of group.children) {
      if (![M.paint, M.wood, M.metal].includes(mesh.material)) continue
      const g = mesh.geometry,
        p = g.attributes.position
      const size = (a, b) => Math.abs(a - b) < 0.003
      for (const b of components(g)) {
        const [w, h, d] = b.size,
          [x, y, z] = b.mid
        if (Math.abs(z) > 6 || x < -30 || x > 25) continue
        const foot = b.lo[1]
        const post = mesh.material === M.paint && size(w, 0.08) && h > 1.99 && h < 2.17 && d < 0.14
        const stand =
          mesh.material === M.wood &&
          ((size(w, 0.1) && size(h, 0.68) && size(d, 0.1)) ||
            (size(w, 0.42) && size(h, 1.5)) ||
            (size(w, 0.28) && size(h, 1.25)))
        const rail = mesh.material === M.metal && size(w, 0.049) && size(h, 0.95) && Math.abs(z) < 1
        const base =
          (mesh.material === M.paint &&
            ((size(w, 0.55) && size(h, 0.485) && x < -29) || (size(w, 0.22) && size(h, 1.1) && x > 23))) ||
          (mesh.material === M.wood && size(w, 0.95) && size(h, 0.4) && size(x, -24.4))
        const panel =
          mesh.material === M.paint &&
          size(d, 0.06) &&
          w > 0.96 &&
          w < 1.14 &&
          size(h, 2.15) &&
          x < -20 &&
          b.faces.length === 12
        if (!(post || stand || rail || base || panel)) continue
        const level = [0.62, 2.9, 5.1, 7.25, 9.45].find((a) => Math.abs(deckY(x, a, z) - foot) < 0.224)
        if (!level) continue
        const delta = deckY(x, level, z) - foot
        if (
          panel
            ? Math.abs(delta) > 0.01
            : base
              ? Math.abs(delta) < 0.01
              : post
                ? delta > -0.016
                : delta < 0.018
        )
          continue
        if (panel) stats.partitions++
        const vs = new Set()
        for (const j of b.faces) for (let k = 0; k < 3; k++) vs.add(g.index.getX(j + k))
        for (const i of vs) {
          const f = deckY(p.getX(i), level, p.getZ(i)) - 0.001
          const v = p.getY(i)
          p.setY(i, v + (f - foot) * Math.max(0, 1 - (v - foot) / h))
        }
        p.needsUpdate = true
        stats.feet++
      }
    }
  // Lay the aft coils on the actual camber. An AABB alone cuts through
  // the surface on the steep rise of the poop, even on a well seated coil.
  stats.coils = 0
  for (const mesh of node.Static_outside.children)
    if (mesh.material === M.cloth) {
      const g = mesh.geometry,
        p = g.attributes.position
      for (const b of components(g)) {
        const [x, y, z] = b.mid
        if (
          Math.abs(x + 28.65) > 0.12 ||
          Math.abs(y - 11.32) > 0.08 ||
          Math.abs(Math.abs(z) - 0.9) > 0.01 ||
          b.faces.length !== 996
        )
          continue
        const vs = new Set()
        for (const j of b.faces) for (let k = 0; k < 3; k++) vs.add(g.index.getX(j + k))
        let gap = Infinity
        for (const i of vs) gap = Math.min(gap, p.getY(i) - deckY(p.getX(i), 9.45, p.getZ(i)))
        if (gap < 0.008 || gap > 0.04) continue
        for (const i of vs) p.setY(i, p.getY(i) - gap + 0.0004)
        p.needsUpdate = true
        stats.coils++
      }
    }
  // Pike heels sit in drilled sockets just above the deck. Support the
  // lower collars on short legs cut to the local sheer and camber.
  stats.sockets = 0
  const oak = [0.177, 0.094, 0.043],
    dark = [0.041, 0.032, 0.025],
    bronze = [0.256, 0.146, 0.045]
  for (const [group, x, r, y, d, n] of [
    [node.Static_outside, 21.3, 0.72, 8.068, 7.25, 12],
    [node.Static_outside, -3.1, 0.8, 7.622, 7.25, 16],
    [node.Static_inside, 21.3, 0.66, 5.919, 5.1, 12],
  ]) {
    const g = group.children.find((m) => m.material === M.wood).geometry
    const poles = components(g).filter(
      (b) =>
        b.faces.length === 24 &&
        Math.abs(b.lo[1] - y) < 0.004 &&
        Math.abs(Math.hypot(b.mid[0] - x, b.mid[2]) - (r - 0.035)) < 0.005
    )
    if (!poles.length) continue
    const light = d === 7.25 ? 0.86 : 0.184
    const part = (g, c, t = 'wood') =>
      shop.part(t, g.translate(x, y, 0), c, 0.49, t === 'metal' ? 0.53 : 0, light)
    const ring = (a, c, t) =>
      part(
        new T.LatheGeometry(
          a.map(([dr, h]) => new T.Vector2(r + dr, h)),
          80
        ),
        c,
        t
      )
    ring(
      [
        [-0.073, -0.061],
        [0.073, -0.061],
        [0.076, -0.057],
        [0.076, -0.006],
        [0.072, 0.001],
        [-0.07, 0.001],
        [-0.076, -0.006],
        [-0.076, -0.056],
        [-0.073, -0.061],
      ],
      oak,
      'wood'
    )
    ring(
      [
        [0.075, -0.045],
        [0.079, -0.045],
        [0.079, -0.018],
        [0.075, -0.018],
      ],
      dark,
      'metal'
    )
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        xx = Math.cos(a) * r,
        zz = Math.sin(a) * r
      part(new T.CylinderGeometry(0.022, 0.022, 0.002, 20).translate(xx, 0.001, zz), dark, 'metal')
      part(
        new T.TorusGeometry(0.022, 0.003, 6, 24).rotateX(Math.PI / 2).translate(xx, 0.003, zz),
        bronze,
        'metal'
      )
      part(
        new T.SphereGeometry(0.006, 8, 6).translate(
          (r + 0.079) * Math.cos(a),
          -0.031,
          (r + 0.079) * Math.sin(a)
        ),
        bronze,
        'metal'
      )
      if (i % (n / 4) === 0) {
        const h = y - deckY(x + xx, d, zz) - 0.058
        part(new T.CylinderGeometry(0.037, 0.043, h + 0.004, 18).translate(xx, -0.059 - h * 0.5, zz), oak)
      }
      stats.sockets++
    }
  }
  // Straps on the riding bitts.
  const tar = [0.032, 0.024, 0.017]
  for (const o of node.Static_outside.children)
    if (o.material === M.wood) {
      for (const b of components(o.geometry)) {
        const [x, y, z] = b.mid,
          [w, h, d] = b.size
        if (Math.abs(w - 0.28) > 0.003 || Math.abs(h - 1.25) > 0.003 || d > 0.29) continue
        for (const s of [-1, 1]) {
          shop.box(x, y + 0.298, z + s * 0.141, 0.276, 0.054, 0.008, tar, 0.003, 'metal', 0.65)
          for (const u of [-1, 1])
            shop.part(
              'metal',
              new T.SphereGeometry(0.012, 10, 8).translate(x + 0.093 * u, y + 0.298, z + s * 0.146),
              [0.067, 0.05, 0.042],
              0.37,
              0.61,
              0.69
            )
        }
      }
    }
}
// The entire wardroom uses one sewn fall of scarlet. Gather the lower
// folds toward brass drops on the mullions, with deeper folds at midspan.
function valance(shop) {
  const width = 240,
    height = 18
  const geo = new T.PlaneGeometry(1, 1, width, height)
  const p = geo.attributes.position
  const breadth = 10.59
  const drop = [0, ...[-3.5, -1.5, 1.5, 3.5].map((k) => 0.5 + (k * rows[0][2]) / breadth), 1]
  function pt(u, v) {
    const end = drop.findIndex((a, i) => i && a >= u)
    const span = (u - drop[end - 1]) / (drop[end] - drop[end - 1])
    const arc = Math.sin(Math.PI * span) ** 0.78
    const z = (u - 0.5) * breadth
    const depth = 0.206 + (0.221 + 0.016 * Math.cos(end * 4)) * arc + 0.22 * Math.abs(2 * u - 1) ** 30
    const ribs = Math.sin(19 * v + arc * 1.4 + Math.sin(17 * u) * 0.35)
    const y = 7.125 - 0.002 * z * z - depth * v
    const x =
      -30.942 +
      0.0164 * z * z -
      0.12 * (y - 6.9) +
      0.051 * v * arc +
      0.029 * ribs * (0.34 + arc) +
      0.008 * Math.cos(u * 182) * (0.65 + v)
    return V(x, y, z)
  }
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, ...pt((i % (width + 1)) / width, Math.floor(i / (width + 1)) / height))
  geo.computeVertexNormals()
  shop.part('cloth', geo, [0.354, 0.016, 0.006], 0.79, 0, 0.172)
  const gilt = [0.52, 0.261, 0.051]
  for (const edge of [0, 1]) {
    const path = Array.from({ length: width + 1 }, (_, i) => pt(i / width, edge))
    shop.part(
      edge ? 'cloth' : 'metal',
      new T.TubeGeometry(new T.CatmullRomCurve3(path), width, edge ? 0.007 : 0.016, 6),
      gilt,
      0.45,
      edge ? 0 : 0.7,
      0.125
    )
  }
  for (const u of drop.slice(1, -1)) {
    const q = pt(u, 1)
    const boss = pt(u, 0.84)
    shop.part(
      'metal',
      new T.SphereGeometry(0.046, 16, 10).scale(0.54, 1, 1).translate(boss.x + 0.024, boss.y, boss.z),
      gilt,
      0.32,
      0.75,
      0.14
    )
    // Cord passes through the rosette and carries a turned head and skirt.
    const top = V(boss.x + 0.032, boss.y, boss.z),
      low = V(q.x + 0.01, q.y - 0.11, q.z)
    shop.part('cloth', new T.TubeGeometry(new T.LineCurve3(top, low), 1, 0.008, 7), gilt, 0.55, 0, 0.143)
    const profile = [
      [0, -0.19],
      [0.043, -0.19],
      [0.037, -0.153],
      [0.019, -0.082],
      [0.022, -0.073],
      [0.016, -0.061],
      [0.026, -0.04],
      [0.021, -0.018],
      [0, 0.006],
    ]
    shop.part(
      'cloth',
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        16
      ).translate(...low),
      gilt,
      0.55,
      0,
      0.143
    )
  }
}

// Match the rotation of each chair from an original seat edge (including oblique ones).
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
function chairs(node, M, shop, stats) {
  const g = node.Static_inside.children.find((m) => m.material === M.paint).geometry
  const list = components(g),
    p = g.attributes.position
  stats.chairs = 0
  replaceParts(g, list, (b) => {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    if (
      x > -18 ||
      y < 3.4 ||
      w < 0.45 ||
      w > 0.657 ||
      Math.abs(w - d) > 0.003 ||
      Math.abs(h - 0.07) > 0.002 ||
      b.faces.length !== 12
    )
      return false
    const corners = b.faces.flatMap((j) =>
      [0, 1, 2].map((k) => V().fromBufferAttribute(p, g.index.getX(j + k)))
    )
    const a = corners[0],
      edge = corners.find((v) => Math.abs(v.y - a.y) < 0.003 && Math.abs(v.distanceTo(a) - 0.46) < 0.003)
    if (!edge) return false
    const yaw = Math.atan2(a.z - edge.z, edge.x - a.x)
    const mount = (geo, c, t = 'wood') =>
      shop.part(t, geo.rotateY(yaw).translate(x, y, z), c, 0.49, t === 'metal' ? 0.62 : 0, 0.079)
    const oxblood = [0.184, 0.032, 0.027],
      welt = [0.082, 0.019, 0.014]
    mount(new RoundedBoxGeometry(0.46, 0.05, 0.46, 3, 0.012).translate(0, -0.01, 0), [0.081, 0.022, 0.009])
    const pad = new RoundedBoxGeometry(0.437, 0.047, 0.437, 4, 0.022),
      v = pad.attributes.position
    for (let i = 0; i < v.count; i++)
      if (v.getY(i) > 0)
        v.setY(i, v.getY(i) + 0.012 * Math.max(0, 1 - (v.getX(i) ** 2 + v.getZ(i) ** 2) / 0.047))
    pad.computeVertexNormals()
    mount(pad.translate(0, 0.027, 0), x < -24 && y > 6.5 ? oxblood : [0.071, 0.047, 0.033], 'cloth')
    for (let j = 0; j < 4; j++) {
      const t = (j * Math.PI) / 2
      mount(
        new T.CylinderGeometry(0.003, 0.003, 0.391, 8)
          .rotateZ(Math.PI / 2)
          .translate(0, 0.025, 0.218)
          .rotateY(t),
        welt,
        'cloth'
      )
      for (let i = -3; i <= 3; i++)
        mount(
          new T.SphereGeometry(0.0055, 8, 5).translate(i * 0.055, -0.008, 0.23).rotateY(t),
          [0.42, 0.215, 0.059],
          'metal'
        )
    }
    stats.chairs++
    return true
  })
}
// Sub-centimetre contact under small loose objects falls below the screen-space AO radius.
// Anchor to the receiving table, shorten the penumbra on contact and fade as the object lifts.
function contactPatches(body, mask, desk) {
  const mat = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x100d09 })
  const d = uv().sub(0.5).mul(2)
  const softness = smoothstep(1, 0.035, dot(d, d))
  mat.opacityNode = softness.mul(0.41).mul(attribute('density', 'float'))
  mat.maskNode = mask()
  const cap = desk.props.length
  const g = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const density = new T.InstancedBufferAttribute(new Float32Array(cap), 1)
  g.setAttribute('density', density)
  const o = new T.InstancedMesh(g, mat, cap),
    m = new T.Matrix4()
  o.name = 'Object contact'
  o.frustumCulled = false
  o.renderOrder = 0
  body.add(o)
  return () => {
    let i = 0
    for (const { group, half } of desk.props) {
      const { x, y, z } = group.position
      const table = desk.tables.find(
        ([a, h, b, w, l]) =>
          Math.abs(x - a) < w / 2 && Math.abs(z - b) < l / 2 && Math.abs(y - half.y - h) < 0.108
      )
      if (!table) continue
      const [a, h, b, w, l] = table
      const lift = Math.max(0, y - half.y - h)
      const edge =
        w === 1.26
          ? 0.63 - Math.hypot(x - a, z - b)
          : Math.min(w * 0.5 - Math.abs(x - a), l * 0.5 - Math.abs(z - b))
      if (edge < 0.012) continue
      const radius = (v) => Math.min(v * 1.52 + 0.011 + lift * 0.27, Math.max(edge, v * 0.87))
      const gap = h === 9.6313 || h === 7.4756 ? 0.0022 : 0.0009
      m.makeRotationY(group.rotation.y)
        .scale(V(radius(half.x) * 2, 1, radius(half.z) * 2))
        .setPosition(x, h + gap, z)
      density.setX(i, (1 - lift / 0.108) ** 2)
      o.setMatrixAt(i++, m)
    }
    o.count = i
    o.instanceMatrix.needsUpdate = true
    density.needsUpdate = true
  }
}

function joiner(node, M, shop, stats) {
  // Match the two distinct parts of the old saw before substituting either.
  const find = (mat, x, y, span) => {
    const g = node.Static_inside.children.find((m) => m.material === mat).geometry
    const b = components(g).find(
      (p) =>
        Math.abs(p.mid[0] - x) < 0.004 &&
        Math.abs(p.mid[1] - y) < 0.004 &&
        Math.abs(p.mid[2] - 3.34) < 0.03 &&
        Math.abs(p.size[0] - span) < 0.003
    )
    return b && [g, b]
  }
  const plate = find(M.paint, -0.946, 6.103, 0.605),
    grip = find(M.wood, -0.586, 6.11, 0.142)
  if (!plate || !grip) return
  for (const [geo, b] of [plate, grip]) replaceParts(geo, [b], () => true)
  const steel = [0.21, 0.205, 0.187],
    iron = [0.042, 0.033, 0.026],
    nut = [0.37, 0.194, 0.057],
    stock = [0.118, 0.031, 0.012]
  const tool = (g, c, t = 'metal') =>
    shop.part(
      t,
      g.rotateY(Math.PI + 0.1).translate(-0.648, 6.098, 3.321),
      c,
      0.37,
      t === 'metal' ? 0.67 : 0,
      0.184
    )
  const blade = new T.Shape()
  blade.moveTo(0, -0.053)
  blade.lineTo(0.593, -0.026)
  blade.quadraticCurveTo(0.6, -0.025, 0.6, -0.017)
  blade.lineTo(0.6, 0.025)
  for (let i = 79; i >= 0; i--) {
    const x = i * 0.0075,
      e = 0.052 - 0.045 * x
    blade.lineTo(x + 0.002, e + 0.005)
    blade.lineTo(x, e)
  }
  blade.closePath()
  tool(
    new T.ExtrudeGeometry(blade, { depth: 0.002, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, 0.003, 0),
    steel
  )
  const hand = new T.Shape()
  hand.moveTo(0.026, -0.055)
  hand.lineTo(-0.098, -0.054)
  hand.bezierCurveTo(-0.147, -0.054, -0.118, -0.025, -0.132, 0.024)
  hand.bezierCurveTo(-0.144, 0.075, -0.085, 0.049, -0.035, 0.046)
  hand.lineTo(0.026, 0.041)
  hand.closePath()
  const slot = new T.Path()
  slot.absellipse(-0.064, -0.003, 0.043, 0.03, 0, Math.PI * 2, true, 0.09)
  hand.holes.push(slot)
  tool(
    new T.ExtrudeGeometry(hand, {
      depth: 0.018,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 4,
      curveSegments: 18,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, 0.003, 0),
    stock,
    'wood'
  )
  for (const [x, z] of [
    [0.009, -0.025],
    [-0.007, 0.001],
    [0.008, 0.033],
  ]) {
    tool(new T.CylinderGeometry(0.0058, 0.0067, 0.002, 24).translate(x, 0.024, z), nut)
    tool(new T.BoxGeometry(0.007, 0.0006, 0.0009).rotateY(z * 92).translate(x, 0.025, z), iron)
  }
  // Bench face vise with a shouldered screw head and sliding tommy bar.
  const axis = (g, c, type = 'metal') =>
    shop.part(type, g.translate(-1.1, 5.98, 3.11), c, 0.43, type === 'metal' ? 0.63 : 0, 0.166)
  const round = (r, h, z, c, t) =>
    axis(new T.CylinderGeometry(r, r, h, 32).rotateX(Math.PI / 2).translate(0, 0, z), c, t)
  round(0.061, 0.009, -0.004, iron)
  round(0.033, 0.038, -0.027, nut)
  round(0.047, 0.089, -0.082, stock, 'wood')
  for (const z of [-0.05, -0.118]) round(0.048, 0.01, z, iron)
  axis(
    new T.CylinderGeometry(0.011, 0.011, 0.295, 18).translate(0, -0.039, -0.083).rotateZ(0.39),
    [0.255, 0.119, 0.052],
    'wood'
  )
  for (const y of [-0.185, 0.109])
    axis(new T.SphereGeometry(0.018, 20, 12).translate(0, y, -0.083).rotateZ(0.39), nut)
  stats.joiner = true
}

function cooperage(node, M, shop, stats, deckY) {
  const wood = node.Static_inside.children.find((m) => m.material === M.wood).geometry
  const metal = node.Static_inside.children.find((m) => m.material === M.metal).geometry
  const fittings = components(metal),
    discard = new Set()
  const iron = [0.041, 0.031, 0.022],
    oak = [0.29, 0.161, 0.067],
    end = [0.21, 0.132, 0.066],
    copper = [0.39, 0.146, 0.073],
    shade = [0.043, 0.024, 0.014]
  const tau = Math.PI * 2
  stats.casks = 0
  replaceParts(wood, components(wood), (b) => {
    const [x, y, z] = b.mid
    if (
      Math.abs(b.size[0] - 0.6) > 0.003 ||
      Math.abs(b.size[1] - 0.9) > 0.003 ||
      b.faces.length !== 248 ||
      Math.abs(z) < 5.4 ||
      Math.abs(y - 5.8) > 0.3
    )
      return false
    const pieces = fittings.filter(
      (q) =>
        Math.abs(q.mid[0] - x) < 0.075 &&
        Math.abs(q.mid[1] - y) < 0.6 &&
        Math.abs(q.mid[2] - z) < 0.01 &&
        [52, 36, 96].includes(q.faces.length)
    )
    if (pieces.length !== 6 || pieces.filter((q) => q.faces.length === 52).length !== 4) return false
    pieces.forEach((q) => discard.add(q))
    const floor = deckY(x, 5.1, z),
      up = V(
        deckY(x - 0.5, 5.1, z) - deckY(x + 0.5, 5.1, z),
        1,
        deckY(x, 5.1, z - 0.5) - deckY(x, 5.1, z + 0.5)
      ).normalize()
    const origin = V(x, floor, z)
      .addScaledVector(up, -0.45)
      .add(V(0, 0.45 / up.y, 0))
    const orientation = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), up)
    const piece = (g, c, t = 'wood', r = 0.54) =>
      shop.part(t, g.applyQuaternion(orientation).translate(...origin), c, r, t === 'metal' ? 0.64 : 0, 0.21)
    const spin = (a, c, t = 'wood', r = 0.54, n = 64, start = 0, length = tau) =>
      piece(
        new T.LatheGeometry(
          a.map((v) => new T.Vector2(...v)),
          n,
          start,
          length
        ),
        c,
        t,
        r
      )
    const radius = (h) => 0.3 - 0.054 * ((h - 0.45) / 0.45) ** 2
    const stave = Array.from({ length: 13 }, (_, i) => [radius(i * 0.075), i * 0.075])
    spin([[0, 0], ...stave.map(([r, h]) => [r - 0.005, h]), [0.229, 0.9], [0.229, 0.868], [0, 0.868]], shade)
    for (let j = 0; j < 24; j++) {
      const tint = 0.91 + 0.119 * Math.sin(x * 23 + 1.41 * j)
      spin(
        [[0.23, 0], ...stave, [0.225, 0.9], [0.225, 0.868]],
        oak.map((v) => v * tint),
        'wood',
        0.55,
        3,
        (j * tau) / 24,
        tau / 24 - 0.006
      )
    }
    spin(
      [
        [0.226, 0.867],
        [0.226, 0.871],
        [0, 0.871],
      ],
      end
    )
    for (const q of [-0.143, -0.052, 0.038, 0.133]) {
      const w = 2 * Math.sqrt(0.225 ** 2 - q * q)
      piece(new T.BoxGeometry(w, 0.0007, 0.0017).translate(0, 0.871, q), shade)
    }
    for (const h of [0.07, 0.225, 0.675, 0.83]) {
      const a = radius(h - 0.021),
        d = radius(h + 0.021)
      spin(
        [
          [a - 0.002, h - 0.021],
          [a + 0.005, h - 0.021],
          [a + 0.007, h - 0.019],
          [d + 0.007, h + 0.019],
          [d + 0.005, h + 0.021],
          [d - 0.002, h + 0.021],
        ],
        iron,
        'metal',
        0.43
      )
      for (const t of [0, 0.081])
        piece(
          new T.SphereGeometry(0.006, 10, 8).translate(0, h, radius(h) + 0.007).rotateY(t + x),
          [0.093, 0.063, 0.039],
          'metal'
        )
    }
    spin(
      [
        [0, 0.871],
        [0.042, 0.871],
        [0.044, 0.875],
        [0.04, 0.88],
        [0.043, 0.965],
        [0.045, 0.969],
        [0.044, 0.972],
        [0.04, 0.972],
        [0.036, 0.881],
        [0, 0.881],
      ],
      copper,
      'metal',
      0.31,
      40
    )
    const arc = new T.CatmullRomCurve3([
      V(0.04, 0.956, 0),
      V(0.067, 0.963, 0),
      V(0.077, 0.939, 0),
      V(0.066, 0.909, 0),
      V(0.039, 0.892, 0),
    ])
    piece(new T.TubeGeometry(arc, 20, 0.005, 10).rotateY(z > 0 ? Math.PI : 0), copper, 'metal', 0.38)
    stats.casks++
    return true
  })
  replaceParts(metal, fittings, (b) => discard.has(b))
}
