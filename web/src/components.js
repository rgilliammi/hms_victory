function components(geo, accept = () => true) {
  // Rejoin split normals by matching the exported positions within each material.
  const { position: p, color: c } = geo.attributes,
    indices = geo.index.array
  const ids = new Map(),
    parent = new Int32Array(p.count).fill(-1)
  function root(i) {
    while (i !== parent[i]) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  function vertex(i) {
    if (parent[i] === -1) {
      const key =
        Math.round(p.getX(i) * 10000) +
        ',' +
        Math.round(p.getY(i) * 10000) +
        ',' +
        Math.round(p.getZ(i) * 10000)
      if (!ids.has(key)) ids.set(key, i)
      parent[i] = ids.get(key)
    }
    return root(i)
  }
  const faces = []
  for (let j = 0; j < indices.length; j += 3) {
    const i = indices[j]
    if (!accept(c.getX(i), c.getY(i), c.getZ(i), i)) continue
    const a = vertex(i),
      b = vertex(indices[j + 1]),
      d = vertex(indices[j + 2])
    parent[b] = a
    parent[d] = a
    faces.push(j)
  }
  const groups = new Map()
  for (const j of faces) {
    const i = root(indices[j])
    if (!groups.has(i))
      groups.set(i, {
        faces: [],
        lo: [Infinity, Infinity, Infinity],
        hi: [-Infinity, -Infinity, -Infinity],
        r: c.getX(i),
        g: c.getY(i),
        b: c.getZ(i),
      })
    const group = groups.get(i)
    group.faces.push(j)
    for (let q = j; q < j + 3; q++)
      for (let n = 0; n < 3; n++) {
        const v = p.getComponent(indices[q], n)
        group.lo[n] = Math.min(group.lo[n], v)
        group.hi[n] = Math.max(group.hi[n], v)
      }
  }
  for (const g of groups.values()) {
    g.mid = g.lo.map((v, i) => (v + g.hi[i]) * 0.5)
    g.size = g.lo.map((v, i) => g.hi[i] - v)
  }
  return [...groups.values()]
}
function replaceParts(geo, list, fn) {
  const skip = new Set()
  for (const part of list) if (fn(part)) for (const j of part.faces) skip.add(j)
  if (!skip.size) return
  const next = [],
    idx = geo.index.array
  for (let j = 0; j < idx.length; j += 3) if (!skip.has(j)) next.push(idx[j], idx[j + 1], idx[j + 2])
  geo.setIndex(next)
}

export { components, replaceParts }
