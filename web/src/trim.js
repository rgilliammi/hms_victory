import loading from './materials/load.json' with { type: 'json' }
import offsets from './materials/lining.json' with { type: 'json' }
import linen from './materials/cloth.json' with { type: 'json' }
import * as T from 'three/webgpu'
export function fairRun(x, y, z) {
  return (
    z *
    (1 -
      loading.rake *
        Math.sin(Math.PI * T.MathUtils.clamp(-y / 7.4, 0, 1)) ** 1.35 *
        Math.min(1, Math.abs(z) / 2))
  )
}
// Register the outer deadwood and rudder with the measured operating draught.
// Nothing above the bottom tier of casks moves, including the port rebates.
export const keelY = (y) => y + loading.keelRise * T.MathUtils.clamp((-y - 5.6) / 2.46, 0, 1) ** 1.35
export function keel(node) {
  for (const group of [node.Static_outside, node.Rudder])
    for (const o of group.children) {
      const g = o.geometry,
        { position: p, normal: n } = g.attributes
      if ((g.boundingBox?.min.y ?? -9) > -5.6) continue
      const v = new T.Vector3()
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        if (y >= -5.6) continue
        v.fromBufferAttribute(n, i)
        v.y /= (keelY(y + 0.004) - keelY(y - 0.004)) / 0.008
        n.setXYZ(i, ...v.normalize())
        p.setY(i, keelY(y))
      }
      p.needsUpdate = n.needsUpdate = true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
}
export function clearanceAt(x, y) {
  const u = (x + 30) * 4,
    v = (y + 7.75) * 8,
    i = Math.floor(u),
    j = Math.floor(v)
  if (i < 0 || i >= 240 || j < 0 || j >= 66) return 10
  const row = (k) => T.MathUtils.lerp(offsets[k][i], offsets[k][i + 1], u - i)
  return T.MathUtils.lerp(row(j), row(j + 1), v - j)
}
// Ease the outboard ends of transverse bearers into the lining. Preserve
// the original corner bevel through the transition, including the foot of
// a brace where the hold narrows very quickly with depth.
export function fitBearer(g) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i)
    const limit = clearanceAt(p.getX(i), p.getY(i)) - 0.094
    if (Math.abs(z) < limit - 0.08 || limit <= 0.15) continue
    p.setZ(i, Math.sign(z) * (limit - 0.08 * Math.exp((limit - 0.08 - Math.abs(z)) / 0.08)))
  }
  p.needsUpdate = true
}

// Scribe the feet of the orlop frames and shelves to the inside face of the planking.
// Run the magazine linings inboard toward the head, with a straight clear aisle.
export function lineHold(group, M) {
  let scribed = 0
  for (const o of group.children) {
    const g = o.geometry,
      p = g.attributes.position
    if (![M.paint, M.metal, M.wood, M.cloth, M.deck].includes(o.material)) continue
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      if (y >= 0 || y < -7.3) continue
      // Seat the mainmast step on the adjusted keel, including its two
      // after corners. The old 7.1 m datum was below the copper skin.
      if (
        o.material === M.wood &&
        x > -3.92 &&
        x < -2.28 &&
        Math.abs(y + 7.1) < 0.01 &&
        Math.abs(Math.abs(z) - 0.65) < 0.012
      ) {
        p.setY(i, -6.902)
        p.setZ(i, Math.sign(z) * 0.34)
        scribed++
        continue
      }
      // The original two steps share a flat datum. The forefoot rises
      // sharply beneath the foremast. House the heel in a tapered step
      // bearing on the rising keelson, keeping the mast partners fixed.
      if (x > 20.48 && x < 22.12 && Math.abs(z) < 0.68 && y < -6.37) {
        if (o.material === M.wood && Math.abs(Math.abs(z) - 0.65) < 0.01) {
          if (y < -6.75) {
            p.setY(i, -6.575 + (x - 20.5) * 0.157)
            p.setZ(i, Math.sign(z) * 0.14)
          } else p.setY(i, -5.85)
          scribed++
        } else if (o.material === M.paint && Math.abs(y + 6.6) < 0.005) {
          p.setY(i, -5.94)
          scribed++
        }
        continue
      }
      // The last rider is narrower than the usual centreline exclusion.
      if (Math.abs(z) < 0.75 && !(x > 19.2 && x < 19.6 && y < -6.39 && Math.abs(z) > 0.44)) continue
      const aft = x >= 15.42 && x <= 19.38 && y < -4.29 && Math.abs(z) >= 1.3 && Math.abs(z) < 2.09
      const width = clearanceAt(x, y)
      if (width < 0.18) continue
      const max = width - 0.112
      let d = Math.abs(z)
      if (aft && o.material === M.wood && Math.abs(y + 5.8) < 0.04) d -= 0.32
      if (d > max - 0.18) d = Math.min(max, max - 0.18 + (d - max + 0.18) * 0.63)
      if (d !== Math.abs(z)) {
        p.setZ(i, Math.sign(z) * d)
        scribed++
      }
    }
    p.needsUpdate = true
  }
  return scribed
}
// Retain tension wrinkles. The running rig still supplies the large-scale belly and reefing.
export function canvasTexture() {
  const [n, m, pts] = linen.canvas,
    heights = new Uint8Array(pts.length)
  pts.forEach(([x, y, h], i) => {
    const u = (i % (n + 1)) / n,
      v = Math.floor(i / (n + 1)) / m
    const mid = Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    const wave = (h - 0.34 * mid + 0.067) * Math.min(1, 9 * Math.min(u, v, 1 - u, 1 - v))
    heights[i] = T.MathUtils.clamp(128 + wave * 2150, 0, 255)
  })
  const t = new T.DataTexture(heights, n + 1, m + 1, T.RedFormat)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.wrapS = t.wrapT = T.MirroredRepeatWrapping
  t.needsUpdate = true
  return t
}
export function drape(key, place) {
  const [n, m, pts] = linen[key],
    g = new T.PlaneGeometry(1, 1, n, m)
  pts.forEach(([x, y, z], i) =>
    g.attributes.position.setXYZ(i, ...place(x, y, z, (i % (n + 1)) / n, Math.floor(i / (n + 1)) / m))
  )
  g.computeVertexNormals()
  return g
}
