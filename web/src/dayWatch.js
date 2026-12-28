import { components, replaceParts } from './components.js'

const near = (a, b) => Math.abs(a - b) < 0.002

// scripts/interior.py, hammock(): five nettles at each end of the canvas.
// Measure both endpoints, not just the line thickness. The cot bridles,
// mess table slings, outside nettings and gun tackle remain in service.
function nettles(F, candidates, body, full) {
  const [x, , z] = body.mid
  const loop = body.lo[1] + 0.33 + 0.42 * 0.55
  const found = []
  for (const side of [-1, 1]) {
    for (const u of [-1, -0.5, 0, 0.5, 1]) {
      const hem = loop - 0.33 + (full ? 0.1 : 0.05) * u * u
      const lines = candidates.filter(
        (i) =>
          near(F[i], x + 0.972 * side) &&
          near(F[i + 1], hem) &&
          near(F[i + 2], z + 0.0495 * u) &&
          near(F[i + 4], x + 1.35 * side) &&
          near(F[i + 5], loop) &&
          near(F[i + 6], z)
      )
      if (lines.length !== 1) return null
      found.push(lines[0])
    }
  }
  return found
}

// Optional daylight photography. Work only on the loaded instance, before
// the rope sweep and before survey() trades sling bodies for detailed cloth.
// Preserve complete assemblies whenever a body, blanket or line is ambiguous.
export function dayWatch(group, M, F) {
  const cloth = group.children.find((o) => o.material === M.cloth).geometry
  const parts = components(cloth)
  const remove = new Set()
  const lines = new Set()
  const candidates = []
  for (let i = 0; i < F.length; i += 12) {
    if (Math.abs(F[i + 3] - 0.006) > 0.00001 || !near(Math.abs(F[i] - F[i + 4]), 0.378)) continue
    if (!(F[i + 7] || F[i + 8] || F[i + 9] || F[i + 10] || F[i + 11])) candidates.push(i)
  }
  let hammocks = 0
  for (const b of parts) {
    const [w, h, d] = b.size
    if (b.faces.length !== 192 || !near(w, 1.944) || !near(d, 0.66)) continue
    const full = near(h, 0.331)
    if (!full && !near(h, 0.281)) continue
    const bedding = parts.filter(
      (q) =>
        near(q.size[0], 1.62) &&
        near(q.mid[0], b.mid[0]) &&
        Math.abs(q.mid[2] - b.mid[2]) < 0.06 &&
        Math.abs(q.mid[1] - b.mid[1]) < 0.1
    )
    if (bedding.length !== Number(full)) continue
    if (full && (bedding[0].faces.length !== 160 || !near(bedding[0].size[2], 0.594))) continue
    const match = nettles(F, candidates, b, full)
    if (!match) continue
    remove.add(b)
    if (full) remove.add(bedding[0])
    for (const i of match) lines.add(i)
    hammocks++
  }
  replaceParts(cloth, parts, (b) => remove.has(b))
  // Other fittings address the rope buffer by original offset.
  for (const i of lines) F[i + 3] = 0
  return { hammocks, blankets: remove.size - hammocks, nettles: lines.size }
}
