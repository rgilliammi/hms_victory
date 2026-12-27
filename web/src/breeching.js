import * as T from 'three'

// A transported frame carries the three lobes around the bight. Build the
// expensive cross section only for nearby guns, from the live recoil path.
const sides = 18,
  steps = 144,
  capacity = 8
// Blender raycast of a three-strand lay, averaged over each existing ring
// sector (qa/bay-detail.py). Mirror the two flanks to suppress sampling noise.
const radius = [0.6957, 0.8736, 1.018, 1.065, 1.018, 0.8736]
const visibility = [0.603, 0.918, 0.998, 1, 0.998, 0.918]
const ring = sides + 1 // duplicate seam for continuous yarn coordinates
const fallSteps = 64
const stride = (steps + 1 + 3 * (fallSteps + 1)) * ring
const slotIndices = (steps + 3 * fallSteps) * sides * 6
function layRings({ normal, color, finish, offsets, centres }, curve, offset, samples, gauge, fall, crown) {
  const point = new T.Vector3()
  const tangent = new T.Vector3(),
    u = new T.Vector3(),
    v = new T.Vector3(),
    radial = new T.Vector3()

  const length = curve.getLength()
  u.set(1, 0, 0)
  for (let j = 0; j <= samples; j++) {
    const t = j / samples
    curve.getPointAt(t, point)
    curve.getTangentAt(t, tangent)
    // Both halves share the same cross section over the cascabel.
    // Opposite tangent directions give reversed but coincident rings.
    if (crown && j === 0) tangent.copy(crown)
    if (Math.abs(u.dot(tangent)) > 0.98) u.set(0, 1, 0)
    v.crossVectors(tangent, u).normalize()
    u.crossVectors(v, tangent).normalize()
    const run = t * length
    point.toArray(centres, 3 * (offset / ring + j))
    for (let k = 0; k <= sides; k++) {
      const i = offset + j * ring + k
      // Follow the helix with triangle edges. Sampling it on fixed axial
      // rings smears the valleys when the breeching pays out.
      const phase = (k * Math.PI * 6) / sides
      const theta = (phase + (run * (fall ? 1.93 : 2.37)) / gauge - 0.15 * Math.sin(run * 17)) / 3
      // Negative roughness tags the dedicated laid-hemp branch of M.cloth.
      finish.setXY(i, -1 - run * (fall ? 2 : 1), phase)
      const sector = k % 6
      // Keep the line within its fitted diameter at the cascabel and eye.
      const dressing = 1 + 0.016 * Math.cos(run * 84 + theta * 4) + 0.009 * Math.cos(run * 53 - theta)
      const r = gauge * radius[sector] * dressing
      radial.copy(u).multiplyScalar(Math.cos(theta)).addScaledVector(v, Math.sin(theta))
      radial.toArray(offsets, i * 3)
      offsets[i * 3] *= r
      offsets[i * 3 + 1] *= r
      offsets[i * 3 + 2] *= r
      // Gradient of the three-lobed section, including the helix pitch.
      const slope = (radius[(k + 1) % 6] - radius[(k + 5) % 6]) / (2 * Math.sin(Math.PI / 9) * radius[sector])
      radial
        .addScaledVector(u, slope * Math.sin(theta))
        .addScaledVector(v, -slope * Math.cos(theta))
        .addScaledVector(tangent, slope * (fall ? 0.643 : 0.79) * radius[sector])
        .normalize()
      normal.setXYZ(i, radial.x, radial.y, radial.z)
      const shade =
        visibility[sector] *
        (0.91 + 0.067 * Math.sin(phase * 2) * Math.sin(run * 13) + 0.041 * Math.cos(run * 41 + theta))
      color.setXYZ(i, 0.53 * shade, 0.456 * shade, 0.357 * shade)
    }
  }
}

// Taut gripes remain visible from both gangways. Use the same measured
// hemp section as the running tackle, with no moving or duplicated core.
export function fixedCordage(paths) {
  const count = paths.reduce((n, path) => n + path.samples + 1, 0)
  const geo = new T.BufferGeometry()
  function attr(name, size) {
    const a = new T.BufferAttribute(new Float32Array(count * ring * size), size)
    geo.setAttribute(name, a)
    return a
  }
  const pos = attr('position', 3),
    normal = attr('normal', 3),
    color = attr('color', 3),
    finish = attr('uv1', 2),
    light = attr('uv', 2)
  const offsets = pos.array,
    centres = new Float32Array(count * 3),
    indices = []
  let start = 0
  for (const { curve, samples, gauge = 0.03 } of paths) {
    layRings({ normal, color, finish, offsets, centres }, curve, start, samples, gauge, false, null)
    for (let j = 0; j <= samples; j++)
      for (let k = 0; k < ring; k++) {
        const i = start + j * ring + k,
          c = 3 * (start / ring + j)
        pos.setXYZ(i, pos.getX(i) + centres[c], pos.getY(i) + centres[c + 1], pos.getZ(i) + centres[c + 2])
        light.setXY(i, 0.89, 1)
        if (k < sides && j < samples) indices.push(i, i + 1, i + ring, i + 1, i + ring + 1, i + ring)
      }
    start += (samples + 1) * ring
  }
  return geo.setIndex(indices)
}
export function closeBreeching(body, material, guns, attributes) {
  const { rP: p, rQ: q, rY: y } = attributes
  const geo = new T.BufferGeometry()
  const attr = (name, size) => {
    const a = new T.BufferAttribute(new Float32Array(capacity * stride * size), size)
    geo.setAttribute(name, a)
    return a
  }
  const pos = attr('position', 3),
    normal = attr('normal', 3),
    color = attr('color', 3)
  const light = attr('uv', 2),
    finish = attr('uv1', 2)
  const indices = []
  for (let i = 0; i < capacity * stride; i++) {
    light.setXY(i, 0.16, 0.94)
    const row = Math.floor((i % stride) / ring)
    if (row === steps || (row > steps && (row - steps) % (fallSteps + 1) === 0) || i % ring === sides)
      continue
    indices.push(i, i + 1, i + ring, i + 1, i + ring + 1, i + ring)
  }
  geo.setIndex(indices)
  const mesh = new T.Mesh(geo, material)
  mesh.name = 'Laid breeching'
  mesh.userData.rig = { stride, slotIndices, heavyIndices: steps * sides * 6 }
  mesh.receiveShadow = true
  mesh.visible = mesh.frustumCulled = false
  body.add(mesh)
  const eye = new T.Vector3(),
    last = new T.Vector3(Infinity, 0, 0)
  const point = new T.Vector3()
  const path = Array.from({ length: 15 }, () => new T.Vector3())
  // Separate distance fading from spline construction. A moving eye changes
  // only the radii, while a moving carriage changes the actual rope paths.
  const active = new Map()
  const centres = new Float32Array(((capacity * stride) / ring) * 3)
  const offsets = new Float32Array(pos.array.length)
  const slots = []
  let version = -1
  const fallPath = path.slice(0, 5)
  const sampleGun = guns.find((gun) => gun.trial)
  function draw(first, slot, lead, crown) {
    const fall = lead >= 0
    const samples = fall ? fallSteps : steps
    const gauge = fall ? 0.012 : 0.032
    const offset = slot * stride + (fall ? (steps + 1 + lead * (fallSteps + 1)) * ring : 0)
    path[0].fromBufferAttribute(p, first)
    for (let i = 0; i < (fall ? 4 : 14); i++) path[i + 1].fromBufferAttribute(q, first + i)
    const curve = new T.CatmullRomCurve3(fall ? fallPath : path)
    layRings(
      { normal, color, finish, offsets, centres },
      curve,
      offset,
      samples,
      gauge,
      fall,
      fall ? null : crown
    )
    if (sampleGun && first >= sampleGun.first && first < sampleGun.first + 52) {
      // Four turns preserve the cosine phase while marking this line for finer yarn.
      for (let i = offset; i < offset + (samples + 1) * ring; i++)
        finish.setY(i, finish.getY(i) + 8 * Math.PI)
    }
  }
  const crown = new T.Vector3(),
    opposite = new T.Vector3()
  return (camera) => {
    body.worldToLocal(eye.copy(camera.position))
    if (version === p.version && eye.distanceToSquared(last) < 0.0025) return
    const moved = version !== p.version
    version = p.version
    if (moved) slots.length = 0
    last.copy(eye)
    const near = []
    for (const gun of guns) {
      const d = point.fromBufferAttribute(p, gun.first).distanceTo(eye)
      if (d < 3.65) near.push([gun.first, d])
    }
    near.sort((a, b) => a[1] - b[1])
    near.length = Math.min(near.length, capacity / 2)
    if (!near.length && !active.size) return
    if (
      !moved &&
      near.length === active.size &&
      near.every(([first, d]) => active.get(first) === T.MathUtils.smoothstep(3.65 - d, 0, 0.95))
    )
      return
    for (const first of active.keys())
      for (const offset of [0, 26]) for (let j = 0; j < 26; j++) y.setZ(first + offset + j, 0)
    active.clear()
    let rebuilt = false
    for (const [first, d] of near) {
      const weight = T.MathUtils.smoothstep(3.65 - d, 0, 0.95)
      for (const offset of [0, 26]) {
        const slot = active.size * 2 + offset / 26
        if (moved || slots[slot] !== first + offset) {
          slots[slot] = first + offset
          rebuilt = true
          crown
            .fromBufferAttribute(q, first + offset)
            .sub(opposite.fromBufferAttribute(q, first + 26 - offset))
            .normalize()
          draw(first + offset, slot, -1, crown)
          for (let lead = 0; lead < 3; lead++) draw(first + offset + 14 + 4 * lead, slot, lead, crown)
        }
        const start = 3 * stride * slot
        for (let i = start, j = start / ring; i < start + 3 * stride; j += 3) {
          for (let k = 0; k < ring; k++, i += 3) {
            pos.array[i] = centres[j] + offsets[i] * weight
            pos.array[i + 1] = centres[j + 1] + offsets[i + 1] * weight
            pos.array[i + 2] = centres[j + 2] + offsets[i + 2] * weight
          }
        }
        for (let j = 0; j < 26; j++) y.setZ(first + offset + j, -weight)
      }
      active.set(first, weight)
    }
    const count = near.length * 2
    geo.setDrawRange(0, count * slotIndices)
    mesh.visible = count > 0
    for (const a of rebuilt ? [pos, normal, color, finish] : [pos]) {
      a.clearUpdateRanges()
      if (count) {
        a.addUpdateRange(0, count * stride * a.itemSize)
        a.needsUpdate = true
      }
    }
    y.clearUpdateRanges()
    y.addUpdateRange(guns[0].first * 4, guns.length * 52 * 4)
    y.needsUpdate = true
  }
}
