import * as T from 'three/webgpu'

// The sector builder stores a material's vertices together. Combine only
// compatible identity-transform draws, without duplicating vertex buffers.
// Keep the original meshes and their shadow selection for camera changes.
export function batchSectors(cells, report = {}, limit = 2400000) {
  const byPosition = new Map()
  for (const c of cells) {
    if (!c.mesh.name.startsWith('Section ') || c.mesh.material.transparent) continue
    const p = c.geo.attributes.position
    if (p !== c.low.attributes.position) continue
    if (!byPosition.has(p)) byPosition.set(p, [])
    byPosition.get(p).push(c)
  }
  const runs = []
  // Keep each upload bounded. Large single draws stay on the original path.
  const groups = []
  for (const source of byPosition.values()) {
    // The renderer needs a centre for depth sorting even when
    // frustumCulled is false. Without a sphere the first draw of
    // EACH batch scans the entire shared vertex store twice. Reuse
    // the union across this store so every split keeps its sort key.
    const bounds = new T.Box3()
    for (const { geo } of source) {
      if (!geo.boundingBox) {
        bounds.setFromBufferAttribute(geo.attributes.position)
        break
      }
      bounds.union(geo.boundingBox)
    }
    const sphere = bounds.getBoundingSphere(new T.Sphere())
    let size = 0,
      group = []
    for (const cell of source) {
      const count = Math.max(cell.geo.index.count, cell.low.index.count)
      if (size + count > limit) {
        if (group.length >= 3) groups.push({ group, bounds, sphere })
        size = 0
        group = []
      }
      if (count <= limit) {
        group.push(cell)
        size += count
      }
    }
    if (group.length >= 3) groups.push({ group, bounds, sphere })
  }
  for (const { group, bounds, sphere } of groups) {
    const first = group[0]
    if (
      group.length < 3 ||
      group.some(
        (c) =>
          c.mesh.parent !== first.mesh.parent ||
          c.mesh.material !== first.mesh.material ||
          Object.entries(first.geo.attributes).some(
            ([k, a]) => c.geo.attributes[k] !== a || c.low.attributes[k] !== a
          )
      )
    )
      continue
    for (const depth of [false, true]) {
      const meshes = group.map((c) => (depth ? c.depth?.item : c.mesh)).filter(Boolean)
      if (meshes.length < 3) continue
      const capacity = group.reduce(
        (n, c) =>
          n +
          (depth
            ? Math.max(c.depth?.near?.index.count ?? 0, c.depth?.far?.index.count ?? 0)
            : Math.max(c.geo.index.count, c.low.index.count)),
        0
      )
      const g = new T.BufferGeometry()
      g.attributes = { ...meshes[0].geometry.attributes }
      g.boundingBox = bounds
      g.boundingSphere = sphere
      // An opening far view may use under half of the maximum index
      // capacity. WebGPU initializes the complete array on first use,
      // regardless of drawRange. Grow only if a later close view needs it.
      g.setIndex(new T.BufferAttribute(new Uint32Array(0), 1))
      const item = new T.Mesh(g, meshes[0].material)
      item.frustumCulled = false
      item.renderOrder = meshes[0].renderOrder
      item.receiveShadow = meshes[0].receiveShadow
      item.userData.drawOnly = true
      item.name = depth ? 'Depth batch' : 'Sector batch'
      item.visible = false
      item.raycast = () => {}
      first.mesh.parent.add(item)
      const slots = meshes.map((mesh) => ({ mesh, prev: null, version: 0 }))
      let stable = 0
      runs.push((cut, budget, opening) => {
        item.visible = false
        let n = 0,
          needed = 0
        for (const slot of slots) {
          const m = slot.mesh
          const index =
            m.visible && m.layers.isEnabled(0) && !m.geometry.userData.rangeOnly ? m.geometry.index : null
          if (index) {
            n++
            needed += Math.min(m.geometry.drawRange.count, index.count)
          }
          if (slot.prev !== index || slot.version !== index?.version) {
            stable = 0
            slot.prev = index
            slot.version = index?.version
          }
        }
        if (cut || n < 3) return budget
        // The known opening portrait is rendered before the user can move.
        // Pack its groups on their first upload instead of allocating the
        // individual GPU buffers and immediately replacing them.
        if (opening && !meshes[0].castShadow) stable = 2
        if (stable++ < 2) return budget
        if (stable === 3) {
          if (budget < needed) {
            report.deferred++
            stable--
            return budget
          }
          if (g.index.count < needed) {
            const size = g.index.count ? capacity : needed
            g.index.dispose()
            g.setIndex(new T.BufferAttribute(new Uint32Array(size), 1))
          }
          let offset = 0
          for (const { mesh, prev } of slots) {
            if (!prev) continue
            const count = Math.min(mesh.geometry.drawRange.count, prev.count)
            g.index.array.set(prev.array.subarray(0, count), offset)
            offset += count
          }
          g.index.clearUpdateRanges()
          g.index.addUpdateRange(0, offset)
          g.index.needsUpdate = true
          g.setDrawRange(0, offset)
          budget -= offset
          report.batchIndices += offset
          report.rebuilds++
        }
        item.visible = true
        report.batched += n - 1
        for (const { mesh, prev } of slots)
          if (prev) {
            if (depth) mesh.visible = false
            else mesh.layers.set(2)
          }
        return budget
      })
    }
  }
  return (cut, moving = false, opening = false) => {
    report.batchIndices = report.rebuilds = report.batched = report.deferred = 0
    let budget = opening ? Infinity : moving ? Math.min(600000, limit) : limit
    for (const draw of runs) budget = draw(cut, budget, opening)
  }
}
