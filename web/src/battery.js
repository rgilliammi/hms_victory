import { inhaul, carriageShade, boreHeight, trucks } from './gunBay.js'
import { breechingLoop, capKey, neck } from './cascabel.js'
import { tackleBlock } from './tackle.js'
import { seatCarronade, carronadeSlide } from './carronadeSlide.js'
import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
// Most fittings keep a single dye, light and finish over an indexed
// primitive. Expand directly into the joined material stream. If a caller
// edits an individual piece (lashings, carving, wear), give it its own
// full, writable set of attributes on first access.
const recipe = Symbol('workshop')
const widths = { position: 3, normal: 3, color: 3, uv: 2, uv1: 2 }
function allocate(n) {
  const a = {}
  for (const [k, d] of Object.entries(widths)) a[k] = new T.BufferAttribute(new Float32Array(n * d), d)
  return a
}
function fillChannel(array, offset, n, value) {
  if (!n) return
  const start = offset * value.length,
    end = start + n * value.length
  array.set(value, start)
  for (let step = value.length; start + step < end; step *= 2)
    array.copyWithin(start + step, start, Math.min(start + step, end - step))
}
function emit(attrs, offset, r) {
  const { index, position, normal } = r
  const p = attrs.position.array,
    q = attrs.normal.array
  for (let i = 0, t = offset * 3; i < index.length; i++, t += 3) {
    const j = index[i] * 3
    p[t] = position[j]
    p[t + 1] = position[j + 1]
    p[t + 2] = position[j + 2]
    q[t] = normal[j]
    q[t + 1] = normal[j + 1]
    q[t + 2] = normal[j + 2]
  }
  fillChannel(attrs.color.array, offset, index.length, r.color)
  fillChannel(attrs.uv.array, offset, index.length, r.uv)
  fillChannel(attrs.uv1.array, offset, index.length, r.uv1)
}
const access = {
  configurable: true,
  enumerable: true,
  get() {
    const r = this[recipe]
    const a = allocate(r.index.length)
    emit(a, 0, r)
    this.attributes = a
    return a
  },
  set(value) {
    this[recipe] = null
    Object.defineProperty(this, 'attributes', { configurable: true, enumerable: true, writable: true, value })
  },
}
function fitting(src, color, uv, uv1) {
  const { position, normal } = src.attributes
  const compact =
    src.index &&
    color.length === 3 &&
    position &&
    normal &&
    position.itemSize === 3 &&
    normal.itemSize === 3 &&
    !position.isInterleavedBufferAttribute &&
    !normal.isInterleavedBufferAttribute &&
    !position.normalized &&
    !normal.normalized &&
    position.array instanceof Float32Array &&
    normal.array instanceof Float32Array &&
    Object.keys(src.attributes).every((k) => k === 'position' || k === 'normal' || k === 'uv') &&
    !Object.keys(src.morphAttributes).length
  if (compact) {
    const g = new T.BufferGeometry()
    // Snapshot at part() time. The source can be repositioned and reused.
    g[recipe] = {
      index: src.index.array.slice(),
      position: position.array.slice(),
      normal: normal.array.slice(),
      color,
      uv,
      uv1,
    }
    Object.defineProperty(g, 'attributes', access)
    for (const { start, count, materialIndex } of src.groups) g.addGroup(start, count, materialIndex)
    return g
  }
  const g = src.index ? src.toNonIndexed() : src
  const n = g.attributes.position.count
  for (const [k, v] of Object.entries({ color, uv, uv1 })) {
    const a = new Float32Array(n * v.length)
    fillChannel(a, 0, n, v)
    g.setAttribute(k, new T.BufferAttribute(a, v.length))
  }
  return g
}
function join(parts) {
  let n = 0
  for (const g of parts) {
    const r = g[recipe]
    if (r) {
      n += r.index.length
      continue
    }
    const a = g.attributes
    if (
      g.index ||
      Object.keys(a).length !== 5 ||
      Object.keys(g.morphAttributes).length ||
      Object.entries(widths).some(
        ([k, d]) =>
          a[k]?.itemSize !== d ||
          a[k].isInterleavedBufferAttribute ||
          a[k].normalized ||
          !(a[k].array instanceof Float32Array) ||
          a[k].count !== a.position.count
      )
    )
      return mergeGeometries(parts)
    n += a.position.count
  }
  const out = new T.BufferGeometry()
  const a = (out.attributes = allocate(n))
  let offset = 0
  for (const g of parts) {
    const r = g[recipe]
    if (r) {
      emit(a, offset, r)
      offset += r.index.length
    } else {
      for (const k in widths) a[k].array.set(g.attributes[k].array, offset * widths[k])
      offset += g.attributes.position.count
    }
  }
  return out
}
export function workshop() {
  const bins = {}
  function part(type, geo, color, rough = 0.53, metal = 0, sky = 1) {
    const g = fitting(geo, color.map(Math.sqrt), [Math.sqrt(sky), 1], [rough, 1 - metal])
    ;(bins[type] ??= []).push(g)
    return g
  }
  function box(x, y, z, w, h, d, c, r = 0.009, type = 'wood', sky = 1) {
    return part(type, new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z), c, 0.42, 0, sky)
  }
  function finish() {
    return Object.entries(bins).map(([type, p]) => [type, join(p)])
  }
  return { part, box, finish }
}

// These boards share one ochre pigment. Value varies between steps.
export const tubeFinish = 0.331
export const carriageOchre = [0.492, 0.232, 0.052]

// x runs outboard. The origin is on the bore axis, the wheel contact plane at -height.
const height = (short) => (short ? 0.99 : boreHeight)
export function ordnance(short, far = false, fitted = false) {
  const { part, box: rounded, finish } = workshop()
  if (short) return carronadeSlide({ part, finish, far })
  // At the far tier a 9 mm edge bevel is approximately one pixel. Keep
  // the carriage dimensions and colour but omit its hidden bevel strips.
  const box = far
    ? (x, y, z, w, h, d, c, r, type = 'wood', sky = 1) => {
        part(type, new T.BoxGeometry(w, h, d).translate(x, y, z), c, 0.42, 0, sky)
      }
    : rounded
  const iron = [0.016, 0.017, 0.018],
    strap = [0.085, 0.076, 0.064],
    oak = carriageOchre,
    end = [0.35, 0.138, 0.027],
    brass = [0.57, 0.32, 0.081]
  // The tube finish identifies the casting separately from the raised bands.
  const lathe = (profile, c = iron, rough = tubeFinish) =>
    part(
      'metal',
      new T.LatheGeometry(
        profile.map(([x, r]) => new T.Vector2(r, x)),
        far ? 24 : 64
      ).rotateZ(-Math.PI / 2),
      c,
      rough,
      0.64
    )
  const spindle = (x, y, z, r, l, c = strap, wood = false) =>
    part(
      wood ? 'wood' : 'metal',
      new T.CylinderGeometry(r, r, l, r < 0.035 ? (far ? 6 : 10) : far ? 16 : 40)
        .rotateX(Math.PI / 2)
        .translate(x, y, z),
      c,
      0.37,
      wood ? 0 : 0.6
    )
  const ring = (x, y, z, r, t, c = strap) =>
    (!far || r > 0.09) &&
    part(
      'metal',
      new T.TorusGeometry(r, t, r < 0.04 ? 5 : 7, r < 0.04 ? 14 : 32).translate(x, y, z),
      c,
      0.32,
      0.63
    )
  const h = height(short),
    tr = short ? 0.62 : 1.18
  // Preserve the split corners of the optional P09 atlas exactly.
  const blomefield = !short && !fitted
  const tube = lathe([
    ...(blomefield
      ? neck(far)
      : [
          [-0.34, 0],
          [-0.33, 0.047],
          [-0.3, 0.078],
          [-0.26, 0.089],
          [-0.222, 0.077],
          [-0.193, 0.048],
          [-0.155, 0.065],
        ]),
    [-0.142, 0.13],
    [-0.115, 0.19],
    [-0.079, 0.235],
    [-0.04, 0.27],
    [0, 0.282],
    ...(short
      ? [
          [0.28, 0.306],
          [0.34, 0.283],
          [1.24, 0.224],
          [1.43, 0.221],
          [1.51, 0.268],
          [1.56, 0.244],
          [1.56, 0.134],
          [1.48, 0.128],
          [1.31, 0.128],
          [0.55, 0.128],
          [0.55, 0],
        ]
      : [
          [0.075, 0.263],
          [0.63, 0.25],
          [1.32, 0.223],
          [2.53, 0.163],
          [2.68, 0.169],
          [2.82, 0.211],
          [2.86, 0.214],
          [2.91, 0.195],
          [2.93, 0.17],
          [2.93, 0.086],
          [2.91, 0.081],
          [2.74, 0.081],
          [1.91, 0.081],
          [1.91, 0],
        ]),
  ])
  if (blomefield) part('metal', breechingLoop(far), iron, tubeFinish, 0.64)
  // Ambient visibility in the bore falls off within about one diameter.
  // Bake before stretching the chase so all four barrel lengths share the same lip.
  const { position, uv } = tube.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    if (x < 0.53 || Math.hypot(position.getY(i), position.getZ(i)) > 0.135) continue
    const depth = (short ? 1.56 : 2.93) - x
    const radius = short ? 0.128 : 0.081
    uv.setX(i, (radius * radius) / (radius * radius + depth * depth))
  }
  for (const [x, r, w] of short
    ? [
        [0, 0.289, 0.045],
        [0.3, 0.305, 0.04],
        [1.23, 0.235, 0.038],
        [1.49, 0.258, 0.024],
      ]
    : [
        [0, 0.28, 0.045],
        [0.09, 0.263, 0.015],
        [0.59, 0.254, 0.034],
        [0.68, 0.25, 0.012],
        [1.32, 0.224, 0.03],
        [1.39, 0.224, 0.009],
        [2.53, 0.165, 0.025],
        [2.61, 0.17, 0.01],
        [2.84, 0.211, 0.021],
      ])
    if (!far || w > 0.02)
      lathe(
        [
          // The base ring crosses the domed breech. Sink its aft lip
          // into the casting so a backlight cannot shine through the joint.
          [x - w, r - (blomefield && x === 0 ? 0.019 : 0.009)],
          [x - w * 0.84, r + 0.01],
          [x - w * 0.5, r + 0.017],
          ...(!far && w > 0.02
            ? [
                [x - w * 0.39, r + 0.018],
                [x - w * 0.28, r + 0.015],
                [x - w * 0.17, r + 0.017],
                [x + w * 0.35, r + 0.017],
              ]
            : []),
          [x + w * 0.5, r + 0.016],
          [x + w * 0.84, r + 0.01],
          [x + w, r - 0.009],
        ],
        [0.047, 0.043, 0.039],
        0.29
      )
  // Cut profiles across the carriage. Keep the shoulder and axle seats
  // at the same heights in both tiers, omitting tiny arrises at distance.
  function profile(points, z, width, pigment, metal = false) {
    // Widen the worn radius inwards, retaining the outline of the fitted
    // shoulders. The trunnion seat, quoin and bed keep their original fit.
    const eased = fitted && !metal && z !== 0
    const edge = far ? 0 : metal ? 0.002 : eased ? 0.013 : 0.005
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    const geo = new T.ExtrudeGeometry(shape, {
      depth: width - edge * 2,
      bevelEnabled: !far,
      bevelSegments: eased ? 4 : 1,
      bevelOffset: eased ? 0.005 - edge : 0,
      bevelThickness: edge,
      bevelSize: edge,
    }).translate(0, 0, z - width / 2 + edge)
    // Keep the iron strap smooth around the bearing without softening
    // the corners of its two flat seats or its side bevels.
    const shapeWithNormals = metal && blomefield ? toCreasedNormals(geo, Math.PI / 8) : geo
    part(metal ? 'metal' : 'wood', shapeWithNormals, pigment, metal ? 0.34 : 0.45, metal ? 0.63 : 0)
  }
  spindle(tr, -0.054, 0, 0.081, 0.96, iron)
  if (!short) {
    // A tapered quoin rides on the bed. The handle enters its thick end.
    profile(
      [
        [-0.2, -0.379],
        [0.35, -0.379],
        [0.35, -0.348],
        [0.04, -0.291],
        [-0.2, -0.273],
      ],
      0,
      0.205,
      end
    )
    box(0.135, -0.412, 0, 0.56, 0.068, 0.51, oak)
    box(0.215, -0.531, 0, 0.42, 0.174, 0.57, end)
    box(0.82, -0.637, 0, 0.89, 0.122, 0.54, end)
    box(-0.12, -0.692, 0, 0.122, 0.231, 0.57, end)
  }
  if (short) {
    box(0.19, -0.65, 0, 1.29, 0.18, 0.74, end)
    box(0.26, -0.48, 0, 1.07, 0.17, 0.56, oak)
    box(0.34, -0.31, 0, 0.92, 0.17, 0.46, end)
  }
  for (const [x, r] of short
    ? [
        [-0.055, 0.145],
        [0.545, 0.145],
      ]
    : trucks) {
    const y = r - h
    box(x, y + 0.032, 0, 0.186, 0.164, 0.92, end)
    spindle(x, y, 0, 0.066, 1.26)
    for (const s of [-1, 1]) {
      // Turned wooden trucks have eased edges and a plain iron washer.
      // Mirroring the local axis keeps the outside face on the pin side.
      const wood = short ? oak : [0.165, 0.081, 0.034]
      if (far) spindle(x, y, 0.488 * s, r, 0.162, wood, true)
      else {
        const rim = [
          [0.407, 0],
          [0.407, r - 0.014],
          [0.42, r],
          [0.553, r],
          [0.566, r - 0.006],
          [0.571, r - 0.016],
          [0.571, 0.092],
          [0.578, 0.081],
          [0.578, 0],
        ]
        part(
          'wood',
          new T.LatheGeometry(
            rim.map(([a, b]) => new T.Vector2(b, a)),
            40
          )
            .rotateX((s * Math.PI) / 2)
            .translate(x, y, 0),
          wood,
          0.51
        )
      }
      spindle(x, y, 0.586 * s, 0.083, 0.021, iron)
      spindle(x, y, 0.618 * s, 0.053, 0.045, iron)
      if (far) continue
      ring(x, y, 0.596 * s, 0.077, 0.005, strap)
      part(
        'metal',
        new T.CylinderGeometry(0.009, 0.014, 0.185, 10).rotateZ(0.24).translate(x, y, s * 0.612),
        strap,
        0.32,
        0.61
      )
      ring(x - 0.023, y + 0.098, s * 0.612, 0.016, 0.005)
      for (let i = 0; i < 4; i++) {
        const angle = 0.63 + (i * Math.PI) / 2
        spindle(
          x + r * 0.66 * Math.sin(angle),
          y + r * 0.66 * Math.cos(angle),
          0.571 * s,
          0.011,
          0.013,
          strap
        )
      }
    }
  }
  for (const s of [-1, 1]) {
    const z = s * 0.327
    if (!short) {
      // Two fitted cheek timbers with a relieved underside between the
      // axles. The upper timber is stepped in one piece up to the bearing.
      profile(
        [
          [-0.375, -0.52],
          [-0.375, -0.813],
          [-0.35, -0.83],
          [0.105, -0.83],
          [0.19, -0.774],
          [0.305, -0.753],
          [0.89, -0.753],
          [1.01, -0.775],
          [1.085, -0.83],
          [1.525, -0.83],
          [1.555, -0.804],
          [1.555, -0.52],
        ],
        z,
        0.154,
        oak
      )
      profile(
        [
          [0, -0.52],
          [0, -0.425],
          [0.055, -0.406],
          [0.35, -0.406],
          [0.35, -0.312],
          [0.376, -0.298],
          [0.68, -0.298],
          [0.68, -0.204],
          [0.705, -0.19],
          [0.97, -0.19],
          [0.97, -0.096],
          [0.996, -0.082],
          [tr - 0.077, -0.082],
          [tr - 0.053, -0.115],
          [tr, -0.134],
          [tr + 0.053, -0.115],
          [tr + 0.077, -0.082],
          [1.518, -0.082],
          [1.55, -0.128],
          [1.55, -0.52],
        ],
        z,
        0.153,
        oak.map((v) => v * 0.94)
      )
      if (far) continue
      for (const x of [-0.17, 0.12, 0.56, 1.1, 1.4])
        for (const y of [-0.723, -0.586]) spindle(x, y, s * 0.41, 0.024, 0.03)
      for (const x of [-0.05, 1.24]) box(x, -0.679, s * 0.413, 0.068, 0.303, 0.023, strap, 0.005, 'metal')
    } else {
      // Carry the short cheeks aft to seat both tackle fittings on timber.
      profile(
        [
          [0.064, -0.551],
          [0.064, -0.388],
          [0.313, -0.388],
          [0.365, -0.335],
          [0.443, -0.335],
          [0.443, -0.082],
          [0.776, -0.082],
          [0.797, -0.111],
          [0.797, -0.551],
        ],
        z,
        0.149,
        oak
      )
    }
    // The long carriage has its pivot aft and the captive key forward.
    if (!far) {
      const arc = (r, i) => [tr + r * Math.cos((i * Math.PI) / 12), -0.054 + r * Math.sin((i * Math.PI) / 12)]
      const cap = [
        [tr - 0.173, -0.081],
        [tr - 0.173, -0.055],
      ]
      for (let i = 12; i >= 0; i--) cap.push(arc(0.104, i))
      cap.push([tr + 0.173, -0.055], [tr + 0.173, -0.081], [tr + 0.081, -0.081])
      for (let i = 0; i <= 12; i++) cap.push(arc(0.081, i))
      cap.push([tr - 0.081, -0.081])
      profile(cap, z, 0.174, strap, true)
      const hinge = tr + (blomefield ? -0.145 : 0.145)
      const keeper = tr + (blomefield ? 0.14 : -0.14)
      spindle(hinge, -0.055, z, 0.024, 0.191, iron)
      for (const x of [keeper, hinge]) {
        box(x, -0.108, s * 0.406, 0.048, 0.111, 0.02, iron, 0.005, 'metal')
        spindle(x, -0.139, s * 0.42, 0.014, 0.018, strap)
      }
      part(
        'metal',
        new T.CylinderGeometry(0.021, 0.021, 0.032, 6).translate(keeper, -0.043, z),
        iron,
        0.38,
        0.6
      )
      spindle(tr, -0.054, s * 0.481, 0.062, 0.012, strap)
      if (blomefield) capKey(s, tr, (geometry) => part('metal', geometry, strap, 0.36, 0.61))
    }
    spindle(0.15, -0.42, s * 0.407, 0.045, 0.09)
    ring(0.15, -0.455, s * 0.457, 0.061, 0.014)
    if (blomefield && !far) {
      // The rope runs along the carriage. Turn the eye across its lead
      // and project it beyond the strap so the bight clears the timber.
      spindle(0.38, -0.247, s * 0.41, 0.019, 0.05, iron)
      part(
        'metal',
        new T.TorusGeometry(0.064, 0.014, 8, 32)
          .rotateY(Math.PI / 2 - s * 0.16)
          .translate(0.38, -0.247, s * 0.484),
        strap,
        0.32,
        0.63
      )
    } else ring(0.38, -0.247, s * 0.412, 0.077, 0.015)
    box(0.38, -0.35, s * 0.397, 0.044, 0.22, 0.034, strap, 0.006, 'metal')
  }
  if (far) return finish()
  if (!short)
    for (const s of [-1, 1]) {
      // Breeching eye, shank, washer and fore and aft through-bolts.
      spindle(0.006, -0.61, s * 0.412, 0.038, 0.031, strap)
      ring(0.006, -0.665, s * 0.445, 0.054, 0.01)
      for (const x of [0.26, 0.91]) {
        spindle(x, -0.63, s * 0.412, 0.032, 0.021, strap)
        spindle(x, -0.63, s * 0.429, 0.017, 0.023, iron)
      }
    }
  // Quoin and its turned handle, breech vent and stepped cap squares.
  if (!short) {
    inhaul(T, (geo) => part('metal', geo, strap, 0.36, 0.64))
    // The handle axis runs below the bore.
    part(
      'wood',
      new T.LatheGeometry(
        [
          [-0.52, 0],
          [-0.516, 0.024],
          [-0.493, 0.036],
          [-0.47, 0.033],
          [-0.446, 0.021],
          [-0.395, 0.019],
          [-0.377, 0.026],
          [-0.36, 0.022],
          [-0.34, 0.016],
          [-0.191, 0.016],
        ].map(([x, r]) => new T.Vector2(r, x)),
        28
      )
        .rotateZ(-Math.PI / 2)
        .translate(0, -0.32, 0),
      end,
      0.49,
      0
    )
    box(0.127, 0.258, 0, 0.122, 0.019, 0.094, strap, 0.006, 'metal')
    part(
      'metal',
      new T.CylinderGeometry(0.013, 0.012, 0.005, 18).translate(0.136, 0.269, 0),
      [0.002, 0.002, 0.002],
      0.75,
      0
    )
    for (const s of [-1, 1]) {
      // Small standing eye on the exposed rear step.
      const z = s * 0.327
      box(-0.232, -0.519, z, 0.085, 0.012, 0.067, strap, 0.003, 'metal')
      ring(-0.232, -0.479, z, 0.036, 0.009, iron)
      if (blomefield) tackleBlock(part, s)
      else {
        // Preserve the UV corner order of the optional foundry atlas.
        const block = new T.SphereGeometry(1, 18, 10)
          .scale(0.098, 0.071, 0.054)
          .rotateY(-s * 0.33)
          .translate(0.268, -0.455, s * 0.501)
        part('wood', block, [0.267, 0.11, 0.031], 0.42, 0)
        part(
          'metal',
          new T.TorusGeometry(0.069, 0.009, 8, 26)
            .scale(1.39, 1, 1)
            .rotateY(-s * 0.33)
            .translate(0.268, -0.455, s * 0.501),
          strap,
          0.38,
          0.54
        )
        spindle(0.257, -0.455, s * 0.548, 0.016, 0.036, brass)
      }
      // Iron roves and peened ends tie the cheeks to the bed.
      for (const x of [-0.17, 0.56, 1.1])
        for (const y of [-0.723, -0.586]) {
          ring(x, y, s * 0.416, 0.032, 0.004, strap)
          part(
            'metal',
            new T.CylinderGeometry(0.014, 0.017, 0.012, 6).rotateX(Math.PI / 2).translate(x, y, s * 0.428),
            strap,
            0.32,
            0.67
          )
        }
      for (const x of [0.43, 0.78, 1.43]) spindle(x, -0.475, s * 0.407, 0.018, 0.023, strap)
    }
  }
  return finish()
}

// Recompute the tangent plane at the axle midpoint even while running in or recoiling.
export function mount(g, back, out) {
  const { x, z, dx, dz, scale, level, deckY } = g.base,
    mid = g.k === 'gun' ? 0.5925 : 0.245
  // The rider follows the fixed straight slide through recoil. Trucks
  // follow the camber of the deck under their current position.
  const run = g.k === 'carronade' ? 0 : back
  const a = x + (mid - run) * scale * dx,
    b = z + (mid - run) * scale * dz
  const fx = deckY(a + 0.5, level, b) - deckY(a - 0.5, level, b)
  const fz = deckY(a, level, b + 0.5) - deckY(a, level, b - 0.5)
  const up = V(-fx, 1, -fz).normalize(),
    fwd = V(dx, dx * fx + dz * fz, dz).normalize()
  const p = V(a, deckY(a, level, b) - 0.0019, b)
    .addScaledVector(fwd, -mid * scale)
    .addScaledVector(up, height(g.k === 'carronade') * scale)
  if (g.k === 'carronade') p.addScaledVector(fwd, -back * scale)
  out
    .makeBasis(fwd, up, V().crossVectors(fwd, up))
    .scale(V(scale, scale, scale))
    .setPosition(p)
  g.live.copy(out)
  return out
}

export function battery(J, body, M, deckY, fitting = null) {
  const guns = [],
    batteries = []
  const projection = new T.Matrix4(),
    frustum = new T.Frustum(),
    sphere = new T.Sphere()
  guns.cull = (p, blocked, camera, body) => {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(body.matrixWorld)
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth)
    const total = [0, 0]
    for (const update of batteries) {
      const n = update(p, blocked)
      total[0] += n[0]
      total[1] += n[1]
    }
    contacts(p)
    return total
  }
  // Clear the narrowing lower deck at each end. Measurements are in
  // gun-local metres on the exported 1805 hull, from the forward trucks.
  const setback = (n) =>
    n.startsWith('LGD') ? ({ 1: 1.46, 2: 0.94, 3: 0.38, 15: 0.38 }[Number(n.slice(-2))] ?? 0) : 0
  for (const [k, shift, trial = false] of [
    ...(fitting ? [['gun', 0, true]] : []),
    ['gun', 0],
    ['gun', 0.38],
    ['gun', 0.94],
    ['gun', 1.46],
    ['carronade', 0],
  ]) {
    const group = [],
      ms = []
    for (const { n, m, l } of J.guns.filter((q) => q.k === k && setback(q.n) === shift)) {
      if (fitting && (n === 'MGD_P09') !== trial) continue
      const deck = n.split('_')[0],
        level = J.decks[deck] ?? J.decks.QD,
        norm = Math.hypot(m[0], m[2])
      const base = {
        x: m[12],
        z: m[14],
        dx: m[0] / norm,
        dz: m[2] / norm,
        scale: Math.hypot(...m.slice(0, 3)),
        level,
        deckY,
      }
      base.x -= shift * base.scale * base.dx
      base.z -= shift * base.scale * base.dz
      if (k === 'carronade') seatCarronade(base, n)
      const g = {
        name: n,
        trial,
        k,
        deck,
        shift,
        side: /_S/.test(n) ? 1 : -1,
        rec: 0,
        i: group.length,
        ms,
        base,
        l,
        m: new T.Matrix4(),
        live: new T.Matrix4(),
      }
      mount(g, 0, g.m)
      group.push(g)
      guns.push(g)
    }
    const tiers = []
    let offset = 0
    for (const far of [false, true])
      for (const [type, geo] of ordnance(k === 'carronade', far, trial)) {
        if (shift && type === 'metal') {
          // Lengthen the chase alone, keeping the muzzle mouldings and trunnions intact.
          const p = geo.attributes.position
          for (let i = 0; i < p.count; i++) if (p.getX(i) > 1.65) p.setX(i, p.getX(i) + shift)
        }
        geo.setAttribute(
          'iLight',
          new T.InstancedBufferAttribute(new Float32Array(group.flatMap((g) => g.l)), 2)
        )
        if (trial && !far) {
          const end = offset + geo.attributes.position.count * 2
          geo.setAttribute('fitting', new T.BufferAttribute(fitting.subarray(offset, end), 2, true))
          offset = end
        }
        const im = new T.InstancedMesh(geo, M[type + (trial && !far ? 'F' : 'I')], group.length)
        im.frustumCulled = false
        im.castShadow = false
        im.receiveShadow = true
        // Keep the default usage. Upload only when visibility, tier or recoil changes.
        group.forEach((g) => im.setMatrixAt(g.i, g.m))
        if (far) {
          // Muzzles and chase can project outside a port. Shadow even when the
          // camera sees only the opposite battery. Recoil updates these matrices.
          const caster = new T.InstancedMesh(geo, M[type + 'I'], group.length)
          group.forEach((g) => caster.setMatrixAt(g.i, g.m))
          caster.castShadow = true
          caster.frustumCulled = false
          caster.layers.set(2)
          caster.name = 'Ordnance shadows'
          // Offline cameras need the fine mesh at every recoil transform,
          // including guns outside the interactive camera's frustum.
          caster.userData.sectionGeometry = tiers.find(
            ({ im }) => im.material === M[type + (trial ? 'F' : 'I')]
          )?.im.geometry
          ms.push(caster)
          body.add(caster)
        }
        im.userData.ordnanceTier = true
        tiers.push({ im, far })
        body.add(im)
      }
    if (trial && offset !== fitting.length) throw Error('Rebake P09 atlas after changing the gun')
    if (tiers.length) {
      // Pack the two instance streams from the live recoil matrices. Keep a
      // small hysteresis band so the ships motion cannot flicker the detail.
      // The old broad sphere spans several decks. Follow recoil with the
      // measured envelope of both detail levels before submitting instances.
      const localBounds = new T.Box3(),
        liveBounds = new T.Box3()
      for (const { im } of tiers) {
        im.geometry.computeBoundingBox()
        localBounds.union(im.geometry.boundingBox)
      }
      localBounds.expandByScalar(0.015)
      const point = V(),
        nearSet = new Set(),
        previous = group.map(() => new T.Matrix4())
      let lastCounts = null
      batteries.push((p, blocked) => {
        let changed = !lastCounts
        for (const g of group) {
          const near = point.setFromMatrixPosition(g.live).distanceToSquared(p) < (nearSet.has(g) ? 225 : 169)
          const e = g.live.elements
          const reach = 1.18 + shift * 0.5
          sphere.center.copy(point).addScaledVector(V(e[0], e[1], e[2]), reach)
          sphere.center.y -= 0.38
          sphere.radius = 1.4 + (1.88 + shift * 0.5) * g.base.scale
          if (
            !frustum.intersectsSphere(sphere) ||
            !frustum.intersectsBox(liveBounds.copy(localBounds).applyMatrix4(g.live)) ||
            blocked(
              sphere.center.x,
              sphere.center.y,
              sphere.center.z,
              0.78 + (1.87 + shift * 0.5) * Math.abs(e[0]),
              1.02,
              0.78 + (1.87 + shift * 0.5) * Math.abs(e[2])
            )
          ) {
            if (!g.hidden) changed = true
            g.hidden = true
            continue
          }
          if (g.hidden || near !== nearSet.has(g) || !previous[g.i].equals(g.live)) changed = true
          g.hidden = false
          if (near) nearSet.add(g)
          else nearSet.delete(g)
        }
        if (!changed) return lastCounts
        const counts = [0, 0]
        for (const g of group) {
          if (g.hidden) continue
          previous[g.i].copy(g.live)
          const near = nearSet.has(g)
          const index = counts[+!near]++
          for (const { im, far } of tiers)
            if (far !== near) {
              im.setMatrixAt(index, g.live)
              im.geometry.attributes.iLight.setXY(index, ...g.l)
            }
        }
        for (const { im, far } of tiers) {
          im.count = counts[+far]
          im.visible = im.count > 0
          im.instanceMatrix.needsUpdate = true
          im.geometry.attributes.iLight.needsUpdate = true
        }
        lastCounts = counts
        return counts
      })
    }
  }
  const contacts = carriageShade(T, body, guns)
  guns.prepareContacts = contacts.prepare
  return guns
}
