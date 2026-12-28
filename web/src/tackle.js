import * as T from 'three'

// The upper mortise in the double block is the fixed point recorded in
// the rigging stream. Build both shells and the line contacts from one frame.
const V = (x, y, z) => new T.Vector3(x, y, z)
const pitch = 0.037
const lane = 0.022
const yaw = (s) => new T.Matrix4().makeRotationY(-0.31 * s)
const single = (s) =>
  yaw(s)
    .multiply(new T.Matrix4().makeRotationX(0.54 * s))
    .setPosition(0.315, -0.455, 0.518 * s)

export function purchase(gun, s, anchor) {
  const { dx, dz } = gun.base
  const moving = single(s)
  const bore = new T.Matrix4().makeRotationY(-Math.atan2(dz, dx))
  const fixed = bore
    .clone()
    .multiply(yaw(s))
    .multiply(new T.Matrix4().makeRotationX(-0.76 * s))
    .setPosition(anchor)
    .multiply(new T.Matrix4().makeTranslation(0, -pitch, s * lane))
  const at = (x, y, z) => V(x, y, z).applyMatrix4(fixed)
  return {
    fixed,
    // Lower and upper runs round the moving sheave. The middle run
    // terminates at the becket on the nose of the moving block.
    starts: [V(0.077, -pitch, 0), V(0.111, 0, 0), V(0.077, pitch, 0)].map((p) => p.applyMatrix4(moving)),
    ends: [at(0, -pitch, -s * lane), anchor, at(0, pitch, s * lane)],
    approach: V(-1, 0, 0).transformDirection(fixed).multiplyScalar(0.094),
    // Preserve a short straight lead through the seizing as the carriage runs in.
    seized: V(-0.154, -0.014, -0.039 * s).applyMatrix4(bore),
    tail: at(pitch, -0.055, s * lane),
  }
}

// Two outer cheeks enclose an open sheave slot. A double has a central
// partition. The strop bears on the ends and follows the crown of each face.
export function tackleBlock(part, s, fixed = null) {
  const frame = fixed ?? single(s)
  const timber = [0.248, 0.108, 0.035],
    hemp = [0.213, 0.154, 0.087],
    iron = [0.038, 0.032, 0.026]
  const fit = (type, g, colour, metal = 0) =>
    part(type, g.applyMatrix4(frame), colour, metal ? 0.36 : 0.54, metal, fixed ? 0.08 : 1)
  const wheel = (r, d, z = 0) => new T.CylinderGeometry(r, r, d, 14).rotateX(Math.PI / 2).translate(0, 0, z)
  const line = (points, r, color, steps, closed = false) => {
    const curve = new T.CatmullRomCurve3(points, closed)
    const geo = new T.TubeGeometry(curve, steps, r, closed ? 12 : 6, closed)
    if (closed) {
      // Three complete turns bring the lobes back into register at the seam.
      const { position, normal } = geo.attributes
      for (let i = 0; i <= steps; i++) {
        const axis = geo.tangents[i],
          centre = curve.getPointAt(i / steps)
        for (let j = 0; j <= 12; j++) {
          const k = i * 13 + j,
            angle = (j * Math.PI) / 2
          const radial = V()
            .fromBufferAttribute(normal, k)
            .applyAxisAngle(axis, (6 * Math.PI * i) / steps)
          const point = centre.clone().addScaledVector(radial, r * (0.93 + 0.13 * Math.cos(angle)))
          position.setXYZ(k, point.x, point.y, point.z)
          radial.applyAxisAngle(axis, -0.37 * Math.sin(angle))
          normal.setXYZ(k, radial.x, radial.y, radial.z)
        }
      }
    }
    fit('wood', geo, color)
  }
  const width = fixed ? lane : 0
  const face = width + 0.039
  for (const side of [-1, 1]) {
    const shell = new T.LatheGeometry(
      [
        [0, 0.016],
        [0.91, 0.016],
        [0.986, 0.0185],
        [1, 0.022],
        [0.962, 0.0265],
        [0.85, 0.0315],
        [0.62, 0.036],
        [0.32, 0.039],
        [0, 0.04],
      ].map(([r, z]) => new T.Vector2(r, width + z)),
      fixed ? 32 : 24
    )
      .rotateX(side * Math.PI * 0.5)
      .scale(0.099, 0.058, 1)
    fit('wood', shell, timber)
  }
  for (const x of [-0.082, 0.082])
    fit('wood', new T.BoxGeometry(0.02, 0.033, 2 * (width + 0.019)).translate(x, 0, 0), timber)
  if (fixed)
    fit('wood', new T.CylinderGeometry(1, 1, 0.011, 32).rotateX(Math.PI / 2).scale(0.098, 0.057, 1), timber)
  for (const z of fixed ? [-lane, lane] : [0]) {
    fit('wood', wheel(0.027, 0.022, z), [0.065, 0.032, 0.014])
    // Pay out the outer sheave vertically. The two other bights
    // reverse direction round their axles, between the cheeks.
    const end = fixed && z * s > 0 ? Math.PI / 2 : Math.PI
    const points = Array.from({ length: 9 }, (_, i) => {
      const t = (i * end) / 8
      return V((fixed ? pitch : -pitch) * Math.sin(t), pitch * Math.cos(t), z)
    })
    if (!fixed) {
      points.unshift(V(0.077, pitch, 0))
      points.push(V(0.077, -pitch, 0))
    } else {
      // Overlap the running parts inside the slot to hide the tube ends.
      points.unshift(V(-0.012, pitch, z))
      points.push(z * s > 0 ? V(pitch, -0.055, z) : V(-0.012, -pitch, z))
    }
    line(points, 0.0118, [0.35, 0.25, 0.145], fixed ? 8 : 16)
  }
  fit('metal', wheel(0.007, 2 * (face + 0.0015)), [0.079, 0.048, 0.027], 0.47)
  const loop = []
  for (const side of [-1, 1]) {
    for (const [x, y, z] of [
      [-0.105, 0, 0],
      [-0.09, -0.004, face - 0.013],
      [-0.05, -0.014, face + 0.002],
      [0, -0.019, face + 0.005],
      [0.05, -0.014, face + 0.002],
      [0.09, -0.004, face - 0.013],
    ])
      loop.push(V(x * side, y, z * side))
  }
  line(loop, 0.009, hemp, 40, true)
  if (!fixed) {
    // Curl behind the loose ring, clear of the bolt entering the cheek.
    const hook = new T.CatmullRomCurve3([
      V(-0.105, 0, 0).applyMatrix4(frame),
      V(0.18, -0.466, s * 0.487),
      V(0.173, -0.478, s * 0.458),
      V(0.184, -0.479, s * 0.43),
      V(0.213, -0.477, s * 0.429),
      V(0.231, -0.474, s * 0.448),
      V(0.23, -0.472, s * 0.467),
    ])
    part('metal', new T.TubeGeometry(hook, 20, 0.008, 8), iron, 0.36, 0.62)
    part(
      'metal',
      new T.SphereGeometry(0.008, 8, 5).translate(...hook.getPoint(1).toArray()),
      iron,
      0.36,
      0.62
    )
    for (let i = -1; i <= 1; i++)
      fit(
        'wood',
        new T.TorusGeometry(0.0125, 0.0036, 5, 12).rotateY(Math.PI / 2).translate(0.105 + i * 0.006, 0, 0),
        hemp
      )
  }
}
