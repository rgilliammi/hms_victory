import { MeshoptSimplifier as simplifier } from 'meshoptimizer/simplifier'

// Keep the rims and linings intact in both mesh reductions. Bucket by
// station before searching for a bore so most vertices need no distance test.
export function boreMask(leads) {
  const byX = new Map()
  for (const { foot } of leads) {
    const key = Math.round(foot[0] * 10)
    for (const k of [key - 1, key, key + 1]) {
      if (!byX.has(k)) byX.set(k, [])
      byX.get(k).push(foot)
    }
  }
  return (x, y, z) => {
    // Preserve the reveal on both faces of the poop rail. The
    // distant cell tolerance is as large as half the clear opening.
    if (Math.abs(x + 26.208) < 0.165 && Math.abs(y - 11.177) < 0.142 && Math.abs(Math.abs(z) - 5.31) < 0.39)
      return true
    // A 24 mm cloth simplification can cut an anchor cable almost
    // in half. Keep the fluted profile and its sleeve together.
    if (x > 26.78 && x < 28.64 && y > 3.3 && y < 4.39 && Math.abs(z) > 0.57 && Math.abs(z) < 2.26) return true
    if (Math.abs(z) < 2.33 || y < 0.89 || y > 5.3) return false
    const rows = byX.get(Math.round(x * 10))
    if (rows)
      for (const [a, b, c] of rows)
        if (Math.abs(a - x) < 0.026 && Math.abs(z - c) < 0.026 && y <= b + 0.004 && y > b - 0.115) return true
    return false
  }
}

// The workshop produces millions of face corners. Test
// its five channels directly in the inner loop. A new channel, dye with
// alpha or a different vector width must still use the complete check.
function comparator(attributes) {
  const all = Object.values(attributes)
  const { position, normal, color, uv, uv1 } = attributes
  if (
    all.length === 5 &&
    position.itemSize === 3 &&
    normal?.itemSize === 3 &&
    color?.itemSize === 3 &&
    uv?.itemSize === 2 &&
    uv1?.itemSize === 2
  ) {
    const p = position.array,
      n = normal.array,
      c = color.array,
      l = uv.array,
      m = uv1.array
    return (a, b) => {
      const i = a * 3,
        j = b * 3,
        x = a * 2,
        y = b * 2
      return (
        p[i] === p[j] &&
        p[i + 1] === p[j + 1] &&
        p[i + 2] === p[j + 2] &&
        n[i] === n[j] &&
        n[i + 1] === n[j + 1] &&
        n[i + 2] === n[j + 2] &&
        c[i] === c[j] &&
        c[i + 1] === c[j + 1] &&
        c[i + 2] === c[j + 2] &&
        l[x] === l[y] &&
        l[x + 1] === l[y + 1] &&
        m[x] === m[y] &&
        m[x + 1] === m[y + 1]
      )
    }
  }
  return (a, b) => {
    for (const { array: v, itemSize: d } of all)
      for (let l = 0; l < d; l++) if (v[d * a + l] !== v[d * b + l]) return false
    return true
  }
}

// Hash positions, compare every component before welding. In particular UV0 and
// UV1 hold irradiance and surface properties, not disposable texture coordinates.
export function weld(attributes, faces) {
  const same = comparator(attributes)
  const bits = new Uint32Array(
    attributes.position.array.buffer,
    attributes.position.array.byteOffset,
    attributes.position.array.length
  )
  const count = faces.length * 3,
    table = new Int32Array(2 ** Math.ceil(Math.log2(count * 1.35))).fill(-1)
  const remap = new Uint32Array(count),
    indices = new Uint32Array(count)
  let n = 0,
    k = 0
  for (let i = 0; i < faces.length; i++)
    for (let j = 0; j < 3; j++) {
      const a = faces[i] + j,
        s = 3 * a
      let h =
        (Math.imul(bits[s], 73856093) ^
          Math.imul(bits[s + 1], 19349663) ^
          Math.imul(bits[s + 2], 83492791)) >>>
        0
      h = (h ^ (h >>> 16)) & (table.length - 1)
      while (table[h] >= 0 && !same(a, remap[table[h]])) h = (h + 1) & (table.length - 1)
      if (table[h] === -1) {
        remap[n] = a
        table[h] = n++
      }
      indices[k++] = table[h]
    }
  const buffers = {}
  for (const [key, { array: v, itemSize: d }] of Object.entries(attributes)) {
    const buf = new v.constructor(n * d)
    if (d === 3) {
      for (let i = 0; i < n; i++) {
        const x = i * 3,
          y = remap[i] * 3
        buf[x] = v[y]
        buf[x + 1] = v[y + 1]
        buf[x + 2] = v[y + 2]
      }
    } else if (d === 2) {
      for (let i = 0; i < n; i++) {
        const x = i * 2,
          y = remap[i] * 2
        buf[x] = v[y]
        buf[x + 1] = v[y + 1]
      }
    } else for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) buf[i * d + j] = v[remap[i] * d + j]
    buffers[key] = buf
  }
  return { buffers, indices }
}

function simplify(positions, ids32, protect) {
  if (!simplifier.supported || ids32.length < 3000) return null
  const target = Math.floor((ids32.length * 0.32) / 3) * 3
  const flags = ['ErrorAbsolute', 'LockBorder', 'Prune']
  let pins
  if (protect)
    for (let i = 0; i < positions.length; i += 3) {
      if (!protect(positions[i], positions[i + 1], positions[i + 2])) continue
      pins ??= new Uint8Array(positions.length / 3)
      pins[i / 3] = 1
    }
  const [ids, error] = pins
    ? simplifier.simplifyWithAttributes(
        ids32,
        positions,
        3,
        new Float32Array(),
        0,
        [],
        pins,
        target,
        0.012,
        flags
      )
    : simplifier.simplify(ids32, positions, 3, target, 0.012, flags)
  if (ids.length === 0 || ids.length > ids32.length * 0.86) return null
  return { ids, error }
}

// Inputs and outputs are plain typed arrays so a worker and the in-process
// path can run exactly the same weld, pin selection and simplification.
export async function splitSurface(attributes, leads, times = {}) {
  const start = performance.now()
  if (simplifier.supported) await simplifier.ready
  const ready = performance.now()
  times.setup = ready - start
  const protect = leads?.length ? boreMask(leads) : null
  const p = attributes.position.array,
    bins = new Map()
  for (let j = 0; j < p.length; j += 9) {
    const x = (p[j] + p[j + 3] + p[j + 6]) / 3
    const y = (p[j + 1] + p[j + 4] + p[j + 7]) / 3
    const key = Math.floor((x + 32) / 14) * 4 + (y < 0.4 ? 0 : y < 4.9 ? 1 : y < 8 ? 2 : 3)
    let list = bins.get(key)
    if (!list) bins.set(key, (list = []))
    list.push(j / 3)
  }
  const small = []
  for (const [key, faces] of bins)
    if (faces.length < 7000) {
      small.push(...faces)
      bins.delete(key)
    }
  if (small.length) bins.set('rest', small)
  const parts = []
  times.bins = performance.now() - ready
  times.weld = times.reduce = 0
  for (const [key, faces] of bins) {
    const t0 = performance.now()
    const { buffers, indices } = weld(attributes, faces)
    const t1 = performance.now()
    times.weld += t1 - t0
    const reduced = simplify(buffers.position, indices, protect)
    times.reduce += performance.now() - t1
    parts.push({ key, buffers, indices, reduced })
  }
  return parts
}
