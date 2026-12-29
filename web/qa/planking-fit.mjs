import assert from 'node:assert/strict'
import { acrossDeck } from '../src/deckSight.js'
import { deckY } from '../src/deckLevel.js'

// Read the finished floor meshes, after all of the shipwrights have cut them.
// A test based only on the list of intended cuts misses the narrowing hull
// and any through-holes in the source model.
function fittedPlanks() {
  const { node, materials, passage } = window.victory.ship
  const meshes = []
  for (const group of [node.Static_inside, node.Static_outside]) {
    for (const o of group.children) {
      if (o.material !== materials.deck) continue
      const {
        index,
        attributes: { position },
      } = o.geometry
      const vertices = new Float32Array(index.count * 3)
      for (let i = 0; i < index.count; i++) {
        const j = index.getX(i)
        vertices[i * 3] = position.getX(j)
        vertices[i * 3 + 1] = position.getY(j)
        vertices[i * 3 + 2] = position.getZ(j)
      }
      meshes.push(new Uint8Array(vertices.buffer).toBase64())
    }
  }
  return { plan: passage.plan, meshes }
}

const scale = 20,
  width = 54 * scale,
  depth = 16 * scale
function cover(hits, vertices, deck) {
  const p = vertices
  for (let i = 0; i < p.length; i += 9) {
    const near = (j) =>
      p[j + 1] >= deck.low &&
      p[j + 1] <= deck.high &&
      Math.abs(p[j + 1] - deckY(p[j], deck.h, p[j + 2])) < 0.097
    if (!near(i) || !near(i + 3) || !near(i + 6)) continue
    const x = p[i],
      z = p[i + 2],
      u = p[i + 3],
      w = p[i + 5],
      a = p[i + 6],
      c = p[i + 8]
    const det = (u - x) * (c - z) - (w - z) * (a - x)
    if (!det) continue
    const left = Math.max(0, Math.floor((27 + Math.min(x, u, a)) * scale))
    const right = Math.min(width, Math.ceil((27 + Math.max(x, u, a)) * scale))
    const bottom = Math.max(0, Math.floor((8 + Math.min(z, w, c)) * scale))
    const top = Math.min(depth, Math.ceil((8 + Math.max(z, w, c)) * scale))
    for (let j = left; j < right; j++)
      for (let k = bottom; k < top; k++) {
        const dx = (j + 0.5) / scale - 27 - x,
          dz = (k + 0.5) / scale - 8 - z
        const s = (dx * (c - z) - dz * (a - x)) / det,
          t = (dz * (u - x) - dx * (w - z)) / det
        if (s >= -1e-7 && t >= -1e-7 && s + t <= 1.0000001) hits[j * depth + k] = 1
      }
  }
}

export async function checkPlanking(page) {
  const { plan, meshes } = await page.evaluate(fittedPlanks)
  const triangles = meshes.map((b64) => {
    const bytes = Buffer.from(b64, 'base64')
    return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
  })
  assert.equal(plan.length, 5)
  return plan.map((deck) => {
    const hits = new Uint8Array(width * depth)
    for (const p of triangles) cover(hits, p, deck)
    const slab = [deck]
    let blocked = 0
    for (let i = 0; i < width; i++)
      for (let j = 0; j < depth; j++) {
        const x = (i + 0.5) / scale - 27,
          z = (j + 0.5) / scale - 8
        if (!acrossDeck(slab, { x, y: deck.high + 0.23, z }, x, deck.low - 0.27, z, 0, 0, 0)) continue
        if (!hits[i * depth + j]) assert.fail(`Culled through open deck at x=${x}, deck=${deck.h}, z=${z}`)
        blocked++
      }
    assert(blocked > 300 * scale * scale, 'Occlusion unexpectedly disabled')
    return { level: deck.h, openings: deck.cuts.length, blocked }
  })
}
