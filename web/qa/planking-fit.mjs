import assert from 'node:assert/strict'
import { BufferAttribute } from 'three'
import { shell } from '../src/broadside.js'
import { acrossDeck } from '../src/deckSight.js'
import { acrossSide, beam, planks, top, quarters } from '../src/sideSight.js'
import { sill } from '../src/hold.js'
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
  const hull = node.Static_outside.children.find((o) => o.material === materials.hull).geometry
  const p = hull.attributes.position
  const xyz = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    xyz[3 * i] = p.getX(i)
    xyz[3 * i + 1] = p.getY(i)
    xyz[3 * i + 2] = p.getZ(i)
  }
  return {
    plan: passage.plan,
    meshes,
    xyz: new Uint8Array(xyz.buffer).toBase64(),
    ids: new Uint8Array(Uint32Array.from(hull.index.array).buffer).toBase64(),
  }
}

function floats(base64, Type = Float32Array) {
  const bytes = Buffer.from(base64, 'base64')
  return new Type(bytes.buffer, bytes.byteOffset, bytes.length / 4)
}

// A model change can cut another port, change a rail or narrow the bow.
// Check the *outermost* triangle on both sides in every overlapping
// region. Adjacent points are closer than half the aperture margin.
function checkSill(p, ids) {
  const { min: a, max: b } = sill
  let crossings = 0
  for (let i = 0; i < ids.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const u = ids[i + k] * 3,
        v = ids[i + ((k + 1) % 3)] * 3
      const y = p[u + 1],
        Y = p[v + 1]
      if (y > a.y || Y < a.y || y === Y) continue
      const t = (a.y - y) / (Y - y)
      const x = p[u] + t * (p[v] - p[u]),
        z = p[u + 2] + t * (p[v + 2] - p[u + 2])
      assert(
        Math.min(x - a.x, b.x - x, z - a.z, b.z - z) > 0.25,
        'Hold sight bounds cut through the fitted shell'
      )
      crossings++
    }
  assert(crossings > 400, 'Missing hull surface at the hold visibility test')
}

function checkSides(xyz, ids) {
  checkSill(floats(xyz), floats(ids, Uint32Array))
  const at = shell(
    {
      attributes: { position: new BufferAttribute(floats(xyz), 3) },
      index: { array: floats(ids, Uint32Array) },
    },
    -3
  )
  for (const sign of [-1, 1]) {
    let n = 0
    for (const [end, bottom, edge] of planks)
      for (let i = -end * scale; i <= end * scale; i++)
        for (let j = Math.ceil(bottom * scale); j <= top * scale; j++) {
          const x = i / scale,
            y = j / scale
          if (!acrossSide({ x, y, z: sign * 48 }, x, y, 0, 0, 0, 0)) continue
          const z = at(x, y, sign)
          if (z < edge || z > beam)
            assert.fail(`Culled through side at ${x},${y}, side ${sign}, hull breadth ${z}`)
          n++
        }
    assert(n > 500 * scale * scale, 'Side visibility test is no longer exercising broadside cover')
    for (const [x0, x1, y0, y1, z0, z1] of quarters) {
      let aft = 0
      for (let i = Math.ceil(x0 * scale); i <= x1 * scale; i++) {
        for (let j = Math.ceil(y0 * scale); j <= y1 * scale; j++) {
          const x = i / scale,
            y = j / scale
          if (!acrossSide({ x, y, z: sign * 48 }, x, y, 0, 0, 0, 0)) continue
          const z = at(x, y, sign)
          if (z < z0 || z > z1) assert.fail('Stern opening at ' + [x, y, sign, z, z0, z1])
          aft++
        }
      }
      assert(aft > 8 * scale * scale, 'Missing after planking coverage')
    }
  }
}

const scale = 20,
  half = 33,
  width = 2 * half * scale,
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
    const left = Math.max(0, Math.floor((half + Math.min(x, u, a)) * scale))
    const right = Math.min(width, Math.ceil((half + Math.max(x, u, a)) * scale))
    const bottom = Math.max(0, Math.floor((8 + Math.min(z, w, c)) * scale))
    const top = Math.min(depth, Math.ceil((8 + Math.max(z, w, c)) * scale))
    for (let j = left; j < right; j++)
      for (let k = bottom; k < top; k++) {
        const dx = (j + 0.5) / scale - half - x,
          dz = (k + 0.5) / scale - 8 - z
        const s = (dx * (c - z) - dz * (a - x)) / det,
          t = (dz * (u - x) - dx * (w - z)) / det
        if (s >= -1e-7 && t >= -1e-7 && s + t <= 1.0000001) hits[j * depth + k] = 1
      }
  }
}

export async function checkPlanking(page) {
  const { plan, meshes, xyz, ids } = await page.evaluate(fittedPlanks)
  checkSides(xyz, ids)
  const triangles = meshes.map((b64) => floats(b64))
  assert.equal(plan.filter((d) => !d.aft).length, 5)
  assert.equal(plan.filter((d) => d.aft).length, 4)
  const poop = plan.find((d) => d.h === 9.45)
  assert(
    poop.cuts.some(([x, , z, X, , Z]) => x < -24.5 && X > -24.5 && z < 0 && Z > 0),
    'Missing skylight sightline'
  )
  return plan.map((deck) => {
    const hits = new Uint8Array(width * depth)
    for (const p of triangles) cover(hits, p, deck)
    const slab = [deck]
    let blocked = 0
    for (let i = 0; i < width; i++)
      for (let j = 0; j < depth; j++) {
        const x = (i + 0.5) / scale - half,
          z = (j + 0.5) / scale - 8
        if (!acrossDeck(slab, { x, y: deck.high + 0.23, z }, x, deck.low - 0.27, z, 0, 0, 0)) continue
        if (!hits[i * depth + j]) assert.fail(`Culled through open deck at x=${x}, deck=${deck.h}, z=${z}`)
        blocked++
      }
    assert(blocked > (deck.aft ? 56 : 300) * scale * scale, 'Occlusion unexpectedly disabled')
    return { level: deck.h, openings: deck.cuts.length, blocked }
  })
}
