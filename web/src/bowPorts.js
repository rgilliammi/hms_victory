import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { fitHawses } from './hawse.js'
import { openTimber } from './openTimber.js'

const vec = (...a) => new T.Vector3(...a)
const tar = [0.013, 0.012, 0.012],
  iron = [0.046, 0.043, 0.043],
  oxide = [0.363, 0.045, 0.016],
  oak = [0.175, 0.081, 0.032]
const centre = (side) => vec(24.39, 4.848, 4.895 * side)
const width = 0.818,
  height = 0.706
const hinge = 0.45

// A pair of side-hung shutters makes one opening per side. Include it in the
// light and sea models without inventing an extra gun or duplicating its flow.
export function bowApertures() {
  return [-1, 1].map((s) => {
    const c = centre(s)
    return { t: 'MGD', h: [c.x, c.y + height / 2 + 0.03, c.z], w: width, hh: height, open: Math.PI / 2 }
  })
}

function frame(pos, normal) {
  const n = normal.normalize()
  const t = n
    .clone()
    .cross(vec(0, 1, 0))
    .normalize()
  const u = t.clone().cross(n)
  const m = new T.Matrix4().makeBasis(n, u, t).setPosition(pos)
  const at = (x, y, z) => vec(x, y, z).applyMatrix4(m)
  return { n, t, u, m, at }
}

function ring(shop, m, x, y, z, r) {
  const part = (g, a, b, c) => shop.part('paint', g.translate(a, b, c).applyMatrix4(m), iron, 0.35, 0.52)
  part(new T.CylinderGeometry(0.012, 0.019, 0.057, 8).rotateZ(Math.PI / 2), x, y, z)
  part(new T.TorusGeometry(r, 0.009, 6, 16).rotateY(Math.PI / 2), x + 0.022, y - r, z)
}

function chase(shop, cuts, pivots, s) {
  const c = centre(s)
  const { n, t, u, m, at } = frame(c, vec(0.435, 0.147, 0.888 * s))
  // Shape the cut and the reveals in the same raked local frame. Depth
  // bounds keep the opening out of the knees and fittings further inboard.
  const planes = []
  for (const [v, a, b] of [
    [n, -0.59, 0.19],
    [u, -0.388, 0.388],
    [t, -0.45, 0.45],
  ]) {
    planes.push([...v.toArray(), v.dot(c) + a], [...v.clone().negate().toArray(), -v.dot(c) - b])
  }
  cuts.push([[23.45, 4.21, c.z - 0.94], [25.14, 5.45, c.z + 0.94], planes])
  const box = (...a) => shop.box(...a).applyMatrix4(m)
  const part = (g, color) => shop.part('metal', g.applyMatrix4(m), color, 0.42, 0.41)
  for (const k of [-1, 1]) {
    const stile = width / 2 + 0.028
    const sill = height / 2 + 0.027
    box(-0.213, 0, k * stile, 0.464, 0.795, 0.056, oxide, 0.006, 'paint', 0.4)
    box(-0.213, k * sill, 0, 0.464, 0.054, width + 0.003, oxide, 0.006, 'paint', 0.42)
    box(-0.427, k * (sill + 0.019), 0, 0.069, 0.076, 1.034, oak, 0.008, 'wood', 0.28)
    box(-0.427, 0, k * (stile + 0.021), 0.069, 0.728, 0.076, oak, 0.008, 'wood', 0.28)
    box(-0.017, k * sill, 0, 0.085, 0.061, 0.996, tar, 0.006, 'paint')
    box(-0.017, 0, k * hinge, 0.085, 0.71, 0.078, tar, 0.006, 'paint')
    for (const y of [-0.219, 0.219]) {
      box(0.064, y, k * hinge, 0.107, 0.06, 0.058, tar, 0.007, 'metal')
      part(new T.CylinderGeometry(0.016, 0.016, 0.129, 10).translate(0.124, y, k * hinge), iron)
    }
    const base = new T.Matrix4()
      .makeBasis(n, t.clone().multiplyScalar(-k), u.clone().multiplyScalar(k))
      .setPosition(at(0.124, 0, k * hinge))
    pivots.push({ m: base, shut: 0, open: -2.674, side: s })
  }
  // Bent weather moulding (rigol) with pinned feet.
  const arch = new T.CatmullRomCurve3(
    Array.from({ length: 11 }, (_, i) => {
      const v = (i - 5) / 5
      return vec(0.038, 0.476 - 0.06 * v * v, 0.562 * v)
    })
  )
  part(new T.TubeGeometry(arch, 20, 0.027, 8), tar)
  for (const k of [-1, 1]) {
    box(0.003, 0.424, 0.558 * k, 0.11, 0.071, 0.078, tar, 0.009, 'metal')
    part(new T.SphereGeometry(0.019, 8, 5).translate(0.059, 0.424, 0.558 * k), iron)
  }
}

// The lower forward pair is shown shut. The lid lies on the hull's
// return, below the cheek, on a different rake from the middle port.
function shutPort(shop, s) {
  const { m } = frame(vec(25.62, 2.53, 4.276 * s), vec(0.6, -0.159, 0.8 * s))
  const box = (...a) => shop.box(...a).applyMatrix4(m)
  box(-0.021, 0, 0, 0.127, 0.847, 0.971, tar, 0.012, 'paint')
  for (let j = 0; j < 4; j++)
    box(0.038, (j - 1.5) * 0.202, 0, 0.033, 0.201, 0.934, [0.027, 0.024, 0.02], 0.004, 'paint')
  for (const k of [-1, 1]) {
    const z = k * 0.291
    box(0.064, 0.058, z, 0.026, 0.706, 0.047, iron, 0.006, 'metal')
    box(0.012, 0.478, z, 0.117, 0.139, 0.054, iron, 0.005, 'metal')
    shop.part(
      'metal',
      new T.CylinderGeometry(0.027, 0.027, 0.151, 10)
        .rotateX(Math.PI / 2)
        .translate(0.084, 0.435, z)
        .applyMatrix4(m),
      iron,
      0.41,
      0.43
    )
    for (const y of [-0.246, -0.101, 0.195, 0.368, 0.504])
      shop.part(
        'metal',
        new T.SphereGeometry(0.014, 8, 5).translate(0.074, y, z).applyMatrix4(m),
        [0.092, 0.077, 0.054],
        0.4,
        0.48
      )
    ring(shop, m, 0.09, -0.18, z, 0.049)
  }
}

// The hinge runs along local Z so that the same port animation, shadow
// pass and portable lid matrices can handle the four moving leaves.
function shutters(body, M, lids, pivots) {
  const leaf = workshop()
  const w = hinge - 0.002
  leaf.box(-0.054, w / 2, 0, 0.078, w, 0.742, tar, 0.006, 'paint')
  for (const k of [-1, 1]) {
    const board = leaf.box(-0.091, w / 2 + k * 0.109, 0, 0.012, 0.217, 0.73, oxide, 0.003, 'paint')
    const finish = board.attributes.uv1
    for (let i = 0; i < finish.count; i++) finish.setX(i, 0.65)
    for (const y of [0.064, 0.327])
      leaf.part(
        'paint',
        new T.CylinderGeometry(0.009, 0.012, 0.008, 8).rotateZ(Math.PI / 2).translate(-0.098, y, k * 0.219),
        [0.172, 0.048, 0.019],
        0.52,
        0.12
      )
  }
  for (const z of [-0.219, 0.219]) {
    leaf.box(-0.013, 0.168, z, 0.027, 0.376, 0.046, iron, 0.004, 'paint')
    leaf.part(
      'paint',
      new T.CylinderGeometry(0.023, 0.023, 0.084, 10).rotateX(Math.PI / 2).translate(0, 0, z),
      iron,
      0.37,
      0.49
    )
    for (const y of [0.066, 0.182, 0.302])
      leaf.part(
        'paint',
        new T.SphereGeometry(0.012, 7, 5).translate(0, y, z),
        [0.088, 0.073, 0.056],
        0.42,
        0.39
      )
  }
  for (const x of [-0.123, 0.012]) {
    leaf.part(
      'paint',
      new T.CylinderGeometry(0.01, 0.012, 0.066, 8).rotateZ(Math.PI / 2).translate(x, 0.348, 0),
      iron,
      0.36,
      0.5
    )
    leaf.part(
      'paint',
      new T.TorusGeometry(0.032, 0.007, 6, 16).rotateY(Math.PI / 2).translate(x, 0.38, 0),
      iron,
      0.36,
      0.5
    )
  }
  const [[, g]] = leaf.finish()
  g.setAttribute(
    'iLight',
    new T.InstancedBufferAttribute(new Float32Array(pivots.flatMap(() => [0.95, 0])), 2)
  )
  const im = new T.InstancedMesh(g, M.paintI, pivots.length)
  im.castShadow = im.receiveShadow = true
  im.name = 'Middle deck bow shutters'
  im.frustumCulled = false
  im.instanceMatrix.setUsage(T.DynamicDrawUsage)
  body.add(im)
  for (const [i, pivot] of pivots.entries()) lids.push({ im, i, ...pivot })
}

export function fitBowPorts({ body, node, M, lids }) {
  const shop = workshop(),
    cuts = [],
    pivots = []
  fitHawses(shop, cuts)
  for (const s of [-1, 1]) {
    chase(shop, cuts, pivots, s)
    shutPort(shop, s)
  }
  const layers = {}
  for (const key of ['hull', 'paint']) {
    const layer = node.Static_outside.children.find((o) => o.material === M[key])
    layers[key] = openTimber(layer.geometry, cuts)
    if (!layers[key]) throw Error('Missed a layer of bow planking')
  }
  for (const [type, g] of shop.finish()) {
    const mesh = new T.Mesh(g, M[type])
    mesh.name = 'Bow ports and hawse bolsters'
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
  shutters(body, M, lids, pivots)
  return { layers, leaves: pivots.length }
}
