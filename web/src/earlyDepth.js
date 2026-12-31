import * as T from 'three/webgpu'

// Keep the squared cross product and comparison in JS double precision.
// Surface streams share indices across near, far and shadow passes. Scan
// their positions directly instead of routing millions of them through
// Vector3. Respect accessors on compressed and interleaved attributes.
function largeFaces(p, ids) {
  const subset = []
  if (
    p.itemSize === 3 &&
    !p.normalized &&
    !p.isInterleavedBufferAttribute &&
    p.array instanceof Float32Array
  ) {
    const xyz = p.array
    for (let i = 0; i < ids.length; i += 3) {
      const a = 3 * ids[i],
        b = 3 * ids[i + 1],
        c = 3 * ids[i + 2]
      const ax = xyz[a],
        ay = xyz[a + 1],
        az = xyz[a + 2]
      const x = xyz[b] - ax,
        y = xyz[b + 1] - ay,
        z = xyz[b + 2] - az
      const u = xyz[c] - ax,
        v = xyz[c + 1] - ay,
        w = xyz[c + 2] - az
      const i0 = y * w - z * v,
        i1 = z * u - x * w,
        i2 = x * v - y * u
      if (i0 * i0 + i1 * i1 + i2 * i2 >= 0.000036) subset.push(ids[i], ids[i + 1], ids[i + 2])
    }
  } else {
    const tmp = new T.Vector3(),
      a = new T.Vector3(),
      b = new T.Vector3()
    for (let i = 0; i < ids.length; i += 3) {
      tmp.fromBufferAttribute(p, ids[i])
      a.fromBufferAttribute(p, ids[i + 1]).sub(tmp)
      b.fromBufferAttribute(p, ids[i + 2]).sub(tmp)
      if (a.cross(b).lengthSq() >= 0.000036) subset.push(ids[i], ids[i + 1], ids[i + 2])
    }
  }
  return subset
}

// Populate depth from large opaque faces before the expensive surface shaders.
// Reuse actual positions and indices, including holes, camber and open ports.
// A small bias places the depth behind its owning triangle.
export function earlyDepth(cells, node, M) {
  const material = new T.MeshBasicNodeMaterial({
    colorWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetUnits: 4,
  })
  // The hull skins are drawn from one side. Match them, or their hidden
  // backs would still fill the depth buffer.
  const front = material.clone()
  front.side = T.FrontSide
  function faces(src) {
    const p = src.attributes.position
    const subset = largeFaces(p, src.index.array)
    if (!subset.length) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', p)
    g.setIndex(subset)
    g.boundingSphere = src.boundingSphere
    g.boundingBox = src.boundingBox
    return g
  }
  for (const c of cells) {
    const { mesh, geo, low } = c
    if (
      !mesh.name.startsWith('Section ') ||
      mesh.material.transparent ||
      (mesh.material.side !== T.DoubleSide && mesh.material !== M.lining) ||
      mesh.material.positionNode ||
      !mesh.material.depthWrite
    )
      continue
    const near = faces(geo),
      far = geo === low ? near : faces(low)
    if (!near && !far) continue
    const item = new T.Mesh(near || far, mesh.material === M.lining ? front : material)
    item.name = 'Depth surfaces'
    item.renderOrder = -1000
    item.raycast = () => {}
    item.visible = false
    mesh.add(item)
    c.depth = { item, near, far }
  }
  const permanent = []
  // Imported planking and the continuous hull aren't all sectorized.
  // Use only invariant opaque surfaces, including the openings in their indices.
  for (const owner of [node.Static_inside, node.Static_outside]) {
    for (const obj of owner.children) {
      const g = obj.geometry
      if (
        !obj.isMesh ||
        obj.isInstancedMesh ||
        !obj.layers.isEnabled(0) ||
        !g.index ||
        g.drawRange.count !== Infinity ||
        g.index.count < 300 ||
        obj.children.length ||
        obj.material.positionNode ||
        ![M.deck, M.hull, M.copper, M.paint, M.wood, M.grating].includes(obj.material)
      )
        continue
      const depth = faces(g)
      if (!depth) continue
      const item = new T.Mesh(depth, obj.material === M.hull ? front : material)
      item.name = 'Depth shell'
      item.renderOrder = -1000
      item.raycast = () => {}
      obj.add(item)
      permanent.push({ obj, item, g })
    }
  }
  return (cut) => {
    for (const { obj, item, g } of permanent)
      item.visible = !cut && obj.geometry === g && obj.layers.isEnabled(0) && g.drawRange.count === Infinity
  }
}
