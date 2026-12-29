// Executed in the fitted viewer after settling the camera. One triangle per 24 floats.
// Ship metres, Y up. Positions, shading normals, linear RGB, finish, metal, material ID.
// Cloth stores packed RGB per corner. Cable stores unwrapped lay per corner.
// Negative material IDs identify a rope axis and radius (first six floats and finish).
export async function section({ zone, surround }) {
  const stern = zone === 'stern'
  const { ship, camera } = window.victory
  const local = ship.root.matrixWorld.clone().invert()
  const m = local.clone()
  const v = () => ship.body.position.clone()
  const vertices = [v(), v(), v()]
  const normal = v()
  const names = new Map(Object.entries(ship.materials).map(([k, val]) => [val, k]))
  const classes = [],
    parts = {}
  let stamp
  const [low, high] = {
    forecastle: [
      [7, 6.85, -9],
      [29, 17, 9],
    ],
    hold: [
      [-21, -7.66, -8],
      [22, -1.58, 8],
    ],
    stern: [
      [-34, 5.6, -6],
      [-20, 9.25, 6],
    ],
    upper: [
      [-19, 5, -9],
      [6, 9.4, 9],
    ],
    lower: [
      [-10, -2.04, -9],
      [21, 3.55, 9],
    ],
    gunroom: [
      [-34, -0.81, -9],
      [-9, 5.15, 9],
    ],
    sickbay: [
      [8, 4.97, -9],
      [30, 9.32, 9],
    ],
    orlop: [
      [-26, -2.05, -8],
      [23, 1.18, 8],
    ],
    battery: [
      [-8, 2.55, -10],
      [23, 6.55, 9],
    ],
  }[zone]
  if (surround) {
    // Include the adjoining rooms visible through the doors behind the camera.
    if (stern) {
      low.splice(0, 3, -34, 4.98, -9)
      high.splice(0, 3, -10, 10.8, 9)
    } else if (zone === 'upper') {
      low.splice(0, 3, -29, 4.8, -9)
      high.splice(0, 3, 28, 10.6, 9)
    } else if (zone === 'battery') {
      low.splice(0, 3, -30, 2.38, -10)
      high.splice(0, 3, 28, 6.55, 9)
    } else throw Error('Surround export requires the stern, upper deck or middle battery')
  }
  const clipped = (points) =>
    ['x', 'y', 'z'].some(
      (axis, i) => points.every((p) => p[axis] < low[i]) || points.every((p) => p[axis] > high[i])
    )
  const batch = new Float32Array(24 * 8192)
  let offset = 0,
    count = 0
  async function flush() {
    const bytes = new Uint8Array(batch.buffer, 0, offset * 4)
    let data = ''
    for (let i = 0; i < bytes.length; i += 0x4000)
      data += String.fromCharCode(...bytes.subarray(i, i + 0x4000))
    await window.takeSection(btoa(data))
    offset = 0
  }
  const meshes = []
  const deskObjects = new WeakSet()
  if (zone === 'orlop') for (const { group } of ship.desk.props) group.traverse((o) => deskObjects.add(o))
  ship.root.traverseVisible((o) => {
    if (o.userData.drawOnly || o.material?.colorWrite === false) return
    // Keep off-camera cells (layer 2) as occluders. Skip their simplified
    // sun copies and the disabled source meshes that own section children.
    if (!o.layers.mask || o.name === 'Sun proxy' || o.name === 'Visibility bounds' || o.userData.ordnanceTier)
      return
    if (o.isMesh && !(zone === 'hold' && o.userData.cooperage)) meshes.push(o)
  })
  if (zone === 'hold')
    ship.root.traverse((o) => {
      if (o.isMesh && o.userData.stowage) meshes.push(o)
    })
  // Static optics are culled independently by the interactive camera.
  // A section can be photographed from a different room entirely.
  if (zone === 'sickbay') {
    const selected = new Set(meshes)
    ship.root.traverse((o) => {
      if (o.isMesh && o.userData.opticalBounds && !selected.has(o)) {
        o.updateWorldMatrix(true, false)
        meshes.push(o)
      }
    })
  }
  for (const o of meshes) {
    const g = o.userData.sectionGeometry ?? o.geometry,
      a = g.attributes,
      c = a.color,
      uv = a.uv1
    if (o === ship.ropes) {
      for (let i = 0; i < g.instanceCount; i++) {
        const r = a.rP.getW(i),
          type = a.rY.getZ(i)
        if (r <= 0 || type < -0.5) continue
        const p = vertices[0].fromBufferAttribute(a.rP, i)
        const q = vertices[1].fromBufferAttribute(a.rQ, i)
        if (clipped([p, q]) || p.distanceTo(q) > 12 || a.rX.getX(i) > 0) continue
        batch.fill(0, offset, offset + 24)
        p.toArray(batch, offset)
        q.toArray(batch, offset + 3)
        batch[offset + 21] = r
        batch[offset + 22] = a.rQ.getW(i)
        batch[offset + 23] = -1 - Math.max(0, type)
        offset += 24
        count++
        if (offset === batch.length) await flush()
      }
      continue
    }
    if (g.isInstancedBufferGeometry || !a.normal || Array.isArray(o.material)) continue
    const print = o.material.userData.print
    const fallback = o.material.color
    const cypher = o.material.name === 'Royal cypher'
    const fire = zone === 'battery' && o.material.name === 'Galley fire'
    if (cypher) stamp ??= o.material.userData.stamp.toDataURL()
    const flame =
      (zone === 'orlop' || zone === 'hold' || zone === 'battery') && a.source && o.renderOrder === 4
    const sash = zone === 'battery' && o.name === 'Galley sash glass'
    // The infirmary shares a glass batch with the lanterns. Preserve the
    // bottle tints and liquid dyes without exporting the chimney panes.
    const physic = zone === 'sickbay' && (a.drink || (o.renderOrder === 3 && a.tint))
    if (
      !c &&
      ((!stern && !physic && !cypher && !flame && !fire && !sash && !deskObjects.has(o)) || !fallback)
    )
      continue
    const cable = zone === 'lower' && o.userData.cableGrid
    const name =
      (physic
        ? a.drink
          ? 'Physic'
          : 'Bottle'
        : cable
          ? 'Cable'
          : sash
            ? 'Glazing'
            : names.get(o.material)) ??
      (fire
        ? 'Coal bed'
        : flame
          ? 'Fixed flames'
          : cypher
            ? 'Cypher'
            : a.drink
              ? 'Wine'
              : a.tint && o.renderOrder === 3
                ? 'Crystal'
                : print != null
                  ? 'paper-' + print
                  : o.name.startsWith('Fixed ')
                    ? o.name
                    : 'other')
    if (!classes.includes(name)) classes.push(name)
    const id = classes.indexOf(name)
    const mat = local.clone().multiply(o.matrixWorld)
    // The live camera may have trimmed the first and last pieces of
    // a transparent batch. A section needs the full unmodified stream.
    const range = o.userData.opticalBounds ? { start: 0, count: Infinity } : g.drawRange
    const end = Math.min(range.start + range.count, g.index?.count ?? a.position.count)
    const ids = [0, 0, 0]
    const full = zone === 'hold' && o.userData.stowage
    for (let j = 0; j < (full ? full.length / 16 : o.isInstancedMesh ? o.count : 1); j++) {
      if (o.isInstancedMesh) {
        if (full) m.fromArray(full, j * 16)
        else o.getMatrixAt(j, m)
        m.premultiply(mat)
      } else m.copy(mat)
      for (let t = range.start; t + 2 < end; t += 3) {
        for (let k = 0; k < 3; k++) {
          ids[k] = g.index ? g.index.getX(t + k) : t + k
          vertices[k].fromBufferAttribute(a.position, ids[k]).applyMatrix4(m)
        }
        if (physic && !a.drink && (physic.getW(ids[0]) > 0.5 || physic.getX(ids[0]) > 0.96)) continue
        if (clipped(vertices)) {
          // Include distant architectural occluders beyond the hero section.
          // An open slice would put the bright sky at both ends of the aisle
          // and expose the sea through hatches between the batteries.
          if (
            zone === 'stern' ||
            !['deck', 'hull', 'paint', 'wood'].includes(name) ||
            vertices.every((p) => p.y < low[1] - 2.6 || p.y > high[1] + 1.9) ||
            (name !== 'hull' &&
              name !== 'deck' &&
              vertices[0].distanceToSquared(vertices[1]) < 0.16 &&
              vertices[0].distanceToSquared(vertices[2]) < 0.16)
          )
            continue
        }
        for (let k = 0; k < 3; k++) {
          vertices[k].toArray(batch, offset + k * 3)
          normal
            .fromBufferAttribute(a.normal, ids[k])
            .transformDirection(m)
            .toArray(batch, offset + 9 + k * 3)
        }
        const first = ids[0]
        batch[offset + 18] = c ? c.getX(first) ** (uv ? 2 : 1) : fallback.r
        batch[offset + 19] = c ? c.getY(first) ** (uv ? 2 : 1) : fallback.g
        batch[offset + 20] = c ? c.getZ(first) ** (uv ? 2 : 1) : fallback.b
        // Keep the three corners of the cable relief. Each 24-bit RGB
        // triplet is exactly representable as an integer in float32.
        if (physic) {
          for (let ch = 0; ch < 3; ch++) batch[offset + 18 + ch] = physic.getComponent(first, ch)
        } else if (cable) {
          // Preserve unwrapped angle at all three corners for yarn relief.
          for (let k = 0; k < 3; k++) batch[offset + 18 + k] = uv.getY(ids[k])
        } else if (c && name.startsWith('cloth')) {
          for (let k = 0; k < 3; k++) {
            let packed = 0
            for (let channel = 0; channel < 3; channel++) {
              const val = c.getComponent(ids[k], channel)
              packed = packed * 256 + Math.round(255 * Math.min(1, Math.max(0, uv ? val : Math.sqrt(val))))
            }
            batch[offset + 18 + k] = packed
          }
        }
        batch[offset + 21] = uv ? uv.getX(first) : 0.5
        batch[offset + 22] = uv ? 1 - uv.getY(first) : 0
        batch[offset + 23] = id
        if ((print != null || cypher) && a.uv) {
          for (let i = 0; i < 3; i++) {
            batch[offset + 9 + i * 3] = a.uv.getX(ids[i])
            batch[offset + 10 + i * 3] = a.uv.getY(ids[i])
            batch[offset + 11 + i * 3] = 0
          }
        }
        parts[name] = (parts[name] || 0) + 1
        offset += 24
        count++
        if (offset === batch.length) await flush()
      }
    }
  }
  if (zone === 'sickbay' && !(parts.Physic && parts.Bottle))
    throw Error('Missing medicine bottle shells or fillings')
  if (offset) await flush()
  return {
    zone,
    lamps: ship.J.lamps,
    clothCorners: 'RGB8-sqrt',
    stamp,
    parts,
    classes,
    low,
    high,
    count,
    camera: local.multiply(camera.matrixWorld).toArray(),
    fov: camera.getEffectiveFOV(),
  }
}
