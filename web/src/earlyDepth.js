import * as T from 'three/webgpu'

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
  const tmp = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3()
  function faces(src) {
    const p = src.attributes.position,
      ids = src.index.array
    const xyz = p.itemSize === 3 && !p.normalized && !p.isInterleavedBufferAttribute ? p.array : null
    const subset = []
    for (let i = 0; i < ids.length; i += 3) {
      if (xyz) {
        tmp.fromArray(xyz, 3 * ids[i])
        a.fromArray(xyz, 3 * ids[i + 1]).sub(tmp)
        b.fromArray(xyz, 3 * ids[i + 2]).sub(tmp)
      } else {
        tmp.fromBufferAttribute(p, ids[i])
        a.fromBufferAttribute(p, ids[i + 1]).sub(tmp)
        b.fromBufferAttribute(p, ids[i + 2]).sub(tmp)
      }
      if (a.cross(b).lengthSq() >= 0.000036) subset.push(ids[i], ids[i + 1], ids[i + 2])
    }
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
      mesh.material.side !== T.DoubleSide ||
      mesh.material.positionNode ||
      !mesh.material.depthWrite
    )
      continue
    const near = faces(geo),
      far = geo === low ? near : faces(low)
    if (!near && !far) continue
    const item = new T.Mesh(near || far, material)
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
      const item = new T.Mesh(depth, material)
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
