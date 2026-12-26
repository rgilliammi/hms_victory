import * as T from 'three/webgpu'

// Bake a wrapped height field once. XY encode the slope, B is cavity and A
// is mineral / yarn variation. All four channels are linear data.
export function reliefMap(stone) {
  const N = stone ? 512 : 128,
    h = new Float32Array(N * N),
    data = new Uint8Array(N * N * 4)
  const at = (x, y) => (x & (N - 1)) + N * (y & (N - 1))
  let seed = 1805
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  if (stone) {
    for (let i = 0; i < 1250; i++) {
      const x = rand() * N,
        y = rand() * N,
        r = 5 + rand() * 12,
        s = r * (0.48 + 0.51 * rand())
      const a = rand() * Math.PI,
        c = Math.cos(a),
        t = Math.sin(a),
        tone = 90 + rand() * 165
      for (let j = -17; j <= 17; j++)
        for (let k = -17; k <= 17; k++) {
          const u = (j * c - k * t) / r,
            v = (j * t + k * c) / s,
            b = 1 - u * u - v * v
          if (b <= 0) continue
          const n = at(Math.floor(x) + j, Math.floor(y) + k),
            z = s * (0.29 + 0.58 * Math.sqrt(b)) + 0.32 * rand()
          if (z > h[n]) {
            h[n] = z
            data[4 * n + 3] = tone
          }
        }
    }
  } else {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = Math.sin((x * Math.PI) / 8),
          v = Math.sin((y * Math.PI) / 8),
          n = at(x, y)
        h[n] =
          1.3 * Math.max(Math.abs(u) * (0.75 + 0.25 * v), Math.abs(v) * (0.75 - 0.25 * u)) + 0.09 * rand()
        data[n * 4 + 3] = 100 + 125 * rand()
      }
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const n = at(x, y),
        a = h[at(x - 1, y)],
        b = h[at(x + 1, y)],
        c = h[at(x, y - 1)],
        d = h[at(x, y + 1)]
      data[4 * n] = 128 + Math.round(126 * Math.tanh(0.46 * (a - b)))
      data[4 * n + 1] = 128 + Math.round(126 * Math.tanh(0.46 * (c - d)))
      data[4 * n + 2] = Math.min(255, h[n] * (stone ? 38 : 185))
    }
  const m = new T.DataTexture(data, N, N)
  m.wrapS = m.wrapT = T.RepeatWrapping
  m.anisotropy = 4
  m.generateMipmaps = true
  m.minFilter = T.LinearMipmapLinearFilter
  m.magFilter = T.LinearFilter
  m.needsUpdate = true
  return m
}

// Split shared edges exactly once in rest space. The shader displaces the new
// samples using the same bone, attachment, reefing and wind functions.
function refine(g) {
  const out = new T.BufferGeometry(),
    p = g.attributes.position
  const faces = g.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i)
  const edges = new Map(),
    ab = [],
    idx = []
  function mid(a, b) {
    const key = Math.min(a, b) * p.count + Math.max(a, b)
    let k = edges.get(key)
    if (k === undefined) {
      k = p.count + ab.length / 2
      ab.push(a, b)
      edges.set(key, k)
    }
    return k
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2],
      x = mid(a, b),
      y = mid(b, c),
      z = mid(c, a)
    idx.push(a, x, z, x, b, y, z, y, c, x, y, z)
  }
  for (const [name, a] of Object.entries(g.attributes)) {
    const d = a.itemSize,
      buf = new Float32Array((p.count + edges.size) * d)
    for (let i = 0; i < p.count; i++) for (let j = 0; j < d; j++) buf[i * d + j] = a.getComponent(i, j)
    for (let i = 0; i < edges.size; i++)
      for (let j = 0; j < d; j++)
        buf[(p.count + i) * d + j] = 0.5 * (buf[ab[i * 2] * d + j] + buf[ab[i * 2 + 1] * d + j])
    out.setAttribute(name, new T.BufferAttribute(buf, d))
  }
  out.setIndex(idx)
  out.normalizeNormals()
  return out
}
export function canvasDetail(sails, bones) {
  const list = Object.values(sails).map((s) => {
    const base = s.mesh.geometry
    base.computeBoundingBox()
    return { s, base, bounds: base.boundingBox, high: null }
  })
  const local = new T.Vector3(),
    inv = new T.Matrix4()
  return (p, quality) => {
    let count = 0
    for (const c of list) {
      const { s, base, bounds } = c
      local.copy(p).applyMatrix4(inv.copy(bones[s.b]).invert())
      const close =
        quality === 2 && s.set > 0.18 && bounds.distanceToPoint(local) < (s.mesh.geometry === base ? 4 : 5.5)
      s.mesh.geometry = close ? (c.high ??= refine(base)) : base
      if (close) count++
    }
    return count
  }
}
