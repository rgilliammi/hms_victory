import { looseFall } from './gunLines.js'
// Trace the same deck-following centreline on both renderers. A soft
// ribbon avoids a solid dark oval in the open centre of the coil.
export function fallContact(T, guns) {
  const points = []
  looseFall(guns, (_, b) => points.push(b))
  if (!points.length) return null
  const gun = guns.find((g) => g.name === 'MGD_P09')
  const deck = (x, z) => gun.base.deckY(x, gun.base.level, z)
  const pos = [],
    uv = [],
    idx = []
  let previous = false
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.y - deck(p.x, p.z) > 0.026) {
      previous = false
      continue
    }
    const d = points[Math.min(i + 1, points.length - 1)].clone().sub(points[i - 1] ?? p)
    const k = 0.029 / Math.max(0.001, Math.hypot(d.x, d.z))
    const j = pos.length / 3
    for (const s of [-1, 1]) {
      const x = p.x + s * d.z * k,
        z = p.z - s * d.x * k
      pos.push(x, deck(x, z) + 0.0025, z)
      uv.push((s + 1) / 2, 0.5)
    }
    if (previous) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
    previous = true
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  const data = new Uint8Array(32 * 4)
  for (let i = 0; i < 32; i++) data[i * 4 + 3] = Math.round(175 * Math.exp(-(((i - 15.5) / 8.5) ** 2)))
  const map = new T.DataTexture(data, 32, 1)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const mat = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(geo, mat)
  mesh.name = 'Loose fall contact'
  return mesh
}

// Soft ambient occlusion in the gun's moving tangent frame. The wide lobe
// belongs to the bed, the four tight contact patches belong to the trucks.
export const trucks = [
  [-0.055, 0.19],
  [1.24, 0.216],
]
export const boreHeight = 1.105
export function carriageShade(T, parent, guns) {
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (((i % size) + 0.5) / size - 0.5) * 2.75 + 0.5925,
      z = Math.abs((Math.floor(i / size) + 0.5) / size - 0.5) * 2.04
    let a = 0.62 * Math.exp(-(((x - 0.59) / 0.96) ** 4 + (z / 0.565) ** 4) * 1.7)
    for (const [cx] of trucks) {
      const d = ((x - cx) / 0.134) ** 2 + ((z - 0.488) / 0.11) ** 2
      a += 0.63 * Math.exp(-d) + 0.33 * Math.exp(-d * 0.185)
    }
    pixels[4 * i + 3] = Math.round(255 * Math.min(0.89, a))
  }
  const map = new T.DataTexture(pixels, size, size)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  const plane = new T.PlaneGeometry(2.75, 2.04)
    .rotateX(-Math.PI / 2)
    .translate(0.5925, -boreHeight + 0.006, 0)
  const mesh = new T.InstancedMesh(plane, material, guns.length)
  mesh.name = 'Moving truck contacts'
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(mesh)
  let fall
  // The fall depends on the fitted tackle. Wait for that layout before
  // measuring it even when precompiling the first gun deck view.
  function prepare() {
    if (fall === undefined) {
      fall = fallContact(T, guns)
      if (fall) {
        fall.visible = false
        parent.add(fall)
      }
    }
  }
  function update(eye) {
    prepare()
    if (fall) fall.visible = eye.y > 2.85 && eye.y < 5.4
    let count = 0
    for (const g of guns) {
      if (g.k !== 'gun' || g.hidden) continue
      const m = g.live.elements
      if (Math.abs(eye.y - m[13]) > 2 || Math.hypot(eye.x - m[12], eye.z - m[14]) > 19) continue
      mesh.setMatrixAt(count++, g.live)
    }
    mesh.count = count
    mesh.visible = count > 0
    mesh.instanceMatrix.needsUpdate = count > 0
  }
  update.prepare = prepare
  return update
}

// Eye for the inhaul tackle, bolted through the rear transom. The
// shank meets the timber at x = -.181 and the loose ring hangs from it.
export function inhaul(T, add, segments = 20) {
  add(new T.CylinderGeometry(0.047, 0.047, 0.014, segments).rotateZ(Math.PI / 2).translate(-0.184, -0.668, 0))
  add(new T.CylinderGeometry(0.017, 0.018, 0.063, 8).rotateZ(Math.PI / 2).translate(-0.211, -0.668, 0))
  add(new T.TorusGeometry(0.028, 0.009, 6, segments).translate(-0.256, -0.668, 0))
  add(new T.TorusGeometry(0.063, 0.011, 6, segments).rotateY(Math.PI / 2).translate(-0.256, -0.748, 0))
  for (const side of [-1, 1])
    add(
      new T.CylinderGeometry(0.018, 0.021, 0.015, 6)
        .rotateZ(Math.PI / 2)
        .translate(-0.185, -0.684, side * 0.185)
    )
}

// Portable long guns use the reduced shadow pattern. Restore the ironwork
// and the outboard ends of the hauling falls in a single instanced batch.
export function gunFittings(T) {
  const p = [],
    n = [],
    c = [],
    s = []
  function add(g, wood = false) {
    const a = g.attributes
    for (let j = 0; j < g.index.count; j++) {
      const i = g.index.getX(j)
      p.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i))
      n.push(a.normal.getX(i) * 127, a.normal.getY(i) * 127, a.normal.getZ(i) * 127, wood ? 1 : 3)
      c.push(...(wood ? [137, 86, 47, 213] : [54, 51, 47, 213]))
      s.push(0, wood ? 152 : 82, wood ? 0 : 158, 0)
    }
  }
  inhaul(T, add, 10)
  for (const side of [-1, 1]) {
    const box = (x, y, z, w, h, d) => add(new T.BoxGeometry(w, h, d).translate(x, y, z * side))
    const eye = (x, y, z, r, t) => add(new T.TorusGeometry(r, t, 4, 10).translate(x, y, z * side))
    for (const x of [-0.05, 1.24]) box(x, -0.679, 0.413, 0.068, 0.303, 0.023)
    for (const x of [-0.17, 0.12, 0.56, 1.1, 1.4])
      for (const y of [-0.723, -0.586])
        add(
          new T.CylinderGeometry(0.017, 0.025, 0.028, 5, 1, true)
            .rotateX(Math.PI / 2)
            .translate(x, y, side * 0.414)
        )
    box(0.38, -0.35, 0.397, 0.044, 0.22, 0.034)
    eye(0.38, -0.247, 0.412, 0.077, 0.015)
    box(0.15, -0.418, 0.413, 0.04, 0.072, 0.096)
    eye(0.15, -0.455, 0.457, 0.061, 0.014)
    add(
      new T.SphereGeometry(1, 8, 5)
        .scale(0.098, 0.071, 0.054)
        .rotateY(-side * 0.33)
        .translate(0.268, -0.455, side * 0.501),
      true
    )
    eye(0.268, -0.455, 0.501, 0.077, 0.009)
    box(1.18, -0.081, 0.327, 0.37, 0.046, 0.18)
  }
  // Quoin and its handle are omitted by the baked shadow tier.
  add(new T.BoxGeometry(0.34, 0.087, 0.192).translate(-0.035, -0.323, 0), true)
  add(new T.CylinderGeometry(0.029, 0.024, 0.32, 10).rotateZ(Math.PI / 2).translate(-0.352, -0.323, 0), true)
  const geo = new T.BufferGeometry()
  // Culling needs metres, whereas the shared portable shader expects
  // packed coordinates. Derive the bounds from the actual rounded vertices.
  for (let i = 0; i < p.length; i++) p[i] = Math.round(p[i] * 450)
  geo.setAttribute('position', new T.Int16BufferAttribute(p, 3))
  geo.computeBoundingBox()
  geo.boundingBox.min.divideScalar(450)
  geo.boundingBox.max.divideScalar(450)
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new T.Sphere())
  geo.setAttribute('grain', new T.Int8BufferAttribute(n.map(Math.round), 4))
  geo.setAttribute('paint', new T.Uint8BufferAttribute(c, 4))
  geo.setAttribute('surf', new T.Uint8BufferAttribute(s, 4))
  for (const k of ['paint', 'surf']) geo.attributes[k].normalized = true
  return geo
}
