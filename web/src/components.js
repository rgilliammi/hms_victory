// Different trades repeatedly inspect the same large imported meshes, often
// changing just the index stream. Cache only exact position equivalence.
// The accepted faces, representative vertex, colours, bounds and connectivity
// must all follow the *current* mesh, including in-place edits without a
// version bump. Release the temporary maps when the assembly is finished.
let welds = new WeakMap()
export function releaseWelds() {
  welds = new WeakMap()
}
function same(a, b) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
function seams(p, data, all) {
  if (!data || p.count < 16000 || !(data instanceof Float32Array)) return null
  const old = welds.get(p)
  if (old && same(data, old.data)) return old.lookup
  if (!all) return null
  const size = 2 ** Math.ceil(Math.log2(p.count * 1.5))
  const ids = new Int32Array(size)
  const lookup = new Int32Array(p.count)
  for (let i = 0; i < p.count; i++) lookup[i] = representative(p, data, ids, i)
  welds.set(p, { data: data.slice(), lookup })
  return lookup
}
function representative(p, data, ids, i) {
  const size = ids.length
  const x = Math.round((data ? data[3 * i] : p.getX(i)) * 10000)
  const y = Math.round((data ? data[3 * i + 1] : p.getY(i)) * 10000)
  const z = Math.round((data ? data[3 * i + 2] : p.getZ(i)) * 10000)
  const hash = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
  let h = (hash ^ (hash >>> 16)) & (size - 1)
  while (ids[h]) {
    const other = ids[h] - 1
    if (
      Math.round((data ? data[3 * other] : p.getX(other)) * 10000) === x &&
      Math.round((data ? data[3 * other + 1] : p.getY(other)) * 10000) === y &&
      Math.round((data ? data[3 * other + 2] : p.getZ(other)) * 10000) === z
    )
      break
    h = (h + 1) & (size - 1)
  }
  if (!ids[h]) ids[h] = i + 1
  return ids[h] - 1
}
function components(geo, accept) {
  // Rejoin split normals by matching the exported positions within each material.
  const { position: p, color: c } = geo.attributes,
    indices = geo.index.array
  if (!indices.length) return []
  const data = p.itemSize === 3 && !p.isInterleavedBufferAttribute && !p.normalized ? p.array : null
  const dye = c.itemSize === 3 && !c.isInterleavedBufferAttribute && !c.normalized ? c.array : null
  // The imported ship's dye is RGBA16 UNORM. The face filter tests
  // about six million leading vertices. Read RGB directly, using the
  // exact division performed by the BufferAttribute getters.
  const rgba =
    c.itemSize === 4 &&
    c.normalized &&
    !c.isInterleavedBufferAttribute &&
    !c.isFloat16BufferAttribute &&
    c.array instanceof Uint16Array
      ? c.array
      : null
  // This runs on each material at several stages of the refit. Store an
  // integer vertex index in the hash table, never a rounded string key.
  // Compare all three quantised coordinates on a collision. Seams with
  // split normals still have to join exactly as in the original export.
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, p.count * 1.5)))
  const lookup = seams(p, data, !accept)
  const ids = new Int32Array(lookup ? p.count : size),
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
      if (lookup) {
        const k = lookup[i]
        if (!ids[k]) ids[k] = i + 1
        parent[i] = ids[k] - 1
      } else parent[i] = representative(p, data, ids, i)
    }
    return root(i)
  }
  const faces = new Uint32Array(indices.length / 3)
  let used = 0
  for (let j = 0; j < indices.length; j += 3) {
    const i = indices[j]
    if (accept) {
      const keep = rgba
        ? accept(rgba[4 * i] / 65535, rgba[4 * i + 1] / 65535, rgba[4 * i + 2] / 65535, i)
        : dye
          ? accept(dye[3 * i], dye[3 * i + 1], dye[3 * i + 2], i)
          : accept(c.getX(i), c.getY(i), c.getZ(i), i)
      if (!keep) continue
    }
    const a = vertex(i),
      b = vertex(indices[j + 1]),
      d = vertex(indices[j + 2])
    parent[b] = a
    parent[d] = a
    faces[used++] = j
  }
  const groups = []
  // Reuse the hash table as root-to-group lookup once welding is complete.
  ids.fill(0, 0, p.count)
  for (let f = 0; f < used; f++) {
    const j = faces[f]
    const i = root(indices[j])
    if (!ids[i])
      ids[i] = groups.push({
        faces: [],
        lo: [Infinity, Infinity, Infinity],
        hi: [-Infinity, -Infinity, -Infinity],
        r: c.getX(i),
        g: c.getY(i),
        b: c.getZ(i),
      })
    groups[ids[i] - 1].faces.push(j)
  }
  // Include each distinct source vertex once, including both sides of a
  // quantised seam which can differ slightly in the unrounded bounds.
  for (let i = 0; i < parent.length; i++) {
    if (parent[i] === -1) continue
    const { lo, hi } = groups[ids[root(i)] - 1]
    const x = data ? data[3 * i] : p.getX(i),
      y = data ? data[3 * i + 1] : p.getY(i),
      z = data ? data[3 * i + 2] : p.getZ(i)
    lo[0] = Math.min(lo[0], x)
    lo[1] = Math.min(lo[1], y)
    lo[2] = Math.min(lo[2], z)
    hi[0] = Math.max(hi[0], x)
    hi[1] = Math.max(hi[1], y)
    hi[2] = Math.max(hi[2], z)
  }
  for (const g of groups) {
    g.mid = g.lo.map((v, i) => (v + g.hi[i]) * 0.5)
    g.size = g.lo.map((v, i) => g.hi[i] - v)
  }
  return groups
}
function replaceParts(geo, list, fn) {
  const idx = geo.index.array
  let skip
  for (const part of list)
    if (fn(part)) {
      skip ??= new Uint8Array(idx.length / 3)
      for (const j of part.faces) skip[j / 3] = 1
    }
  if (!skip) return
  let size = 0
  for (let i = 0; i < skip.length; i++) if (!skip[i]) size += 3
  const next = new idx.constructor(size)
  let offset = 0
  for (let j = 0; j < idx.length; j += 3)
    if (!skip[j / 3]) {
      next[offset++] = idx[j]
      next[offset++] = idx[j + 1]
      next[offset++] = idx[j + 2]
    }
  geo.setIndex(new geo.index.constructor(next, 1))
}

export { components, replaceParts }
