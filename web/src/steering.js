import * as T from 'three/webgpu'
import { fixedCordage } from './breeching.js'

// The museum wheel (005636) shows bare drum either side of a short bank of
// turns. Half a turn puts the two leads on opposite tangents of the drum.
const turns = 5.5
const gauge = 0.022
const radius = 0.16 + gauge
const pitch = 0.046
const half = (turns * pitch) / 2
export const standOffset = 0.609

export function leadSeat(wheel, side) {
  return [wheel[0] + side * half, wheel[2] + side * radius]
}

// Keep the path with the deck while the axle turns beneath the line. A
// rotating helix would tear its two hanging ends away from their fairleads.
export function tillerLine(wheel, deckY) {
  const [x, y, z] = wheel
  const lead = (side) => {
    const [a, b] = leadSeat(wheel, side)
    const bottom = deckY(a, 7.25, b) + 0.018
    return [new T.Vector3(a, bottom, b), new T.Vector3(a, y - 0.042, b)]
  }
  const points = lead(-1)
  for (let i = 0; i <= turns * 32; i++) {
    const angle = (i * Math.PI) / 16
    points.push(
      new T.Vector3(x - half + (i * pitch) / 32, y + radius * Math.sin(angle), z - radius * Math.cos(angle))
    )
  }
  points.push(...lead(1).reverse())
  const curve = new T.CatmullRomCurve3(points)
  curve.arcLengthDivisions = points.length * 6
  const g = fixedCordage([{ curve, gauge, samples: Math.ceil(curve.getLength() * 58) }])
  const c = g.attributes.color
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 1.35, c.getY(i) * 1.42, c.getZ(i) * 1.5)
  return g
}

// Fixed standards under the revolving axle, with a broad foot and a
// shouldered bearing seat. Retain the footprints, fitting each foot to
// the local sheer rather than to the deck height between the two posts.
export function helmStands(woods, wheel, shop, deckY) {
  const posts = woods.filter(
    ({ mid: [x, y, z], size: [w, h, d] }) =>
      Math.abs(Math.abs(x - wheel[0]) - standOffset) < 0.002 &&
      Math.abs(y - wheel[1] + 0.55) < 0.002 &&
      Math.abs(z) < 0.002 &&
      Math.abs(w - 0.14) < 0.002 &&
      Math.abs(h - 1.2) < 0.002 &&
      Math.abs(d - 0.4) < 0.002
  )
  const paint = [0.025, 0.022, 0.021]
  for (const {
    mid: [x, , z],
    size: [w, , d],
    hi,
  } of posts) {
    const base = deckY(x + w / 2, 7.25, d / 2) - 0.001
    const top = hi[1]
    const section = (bottom, end, width, breadth, radius) =>
      shop.box(x, (bottom + end) / 2, z, width, end - bottom, breadth, paint, radius, 'paint', 0.67)
    section(base, base + 0.103, w, d, 0.009)
    section(base + 0.096, base + 0.135, w - 0.004, d - 0.017, 0.007)
    section(base + 0.131, top - 0.241, w - 0.026, d - 0.107, 0.013)
    section(top - 0.25, top - 0.201, w - 0.007, d - 0.035, 0.008)
    section(top - 0.21, top, w, d, 0.014)
  }
  return posts
}

// 06-06 and 014378. Retain the exported openings and both stair mouths.
// The black mouldings follow the camber of the transverse break beam.
export function helmFront(shop, lights, deckY) {
  const black = [0.021, 0.019, 0.018]
  const ochre = [0.42, 0.236, 0.079]
  const edge = [0.54, 0.335, 0.135]
  const rail = (x, y, z, w, h, d, color, bevel = 0.005) =>
    shop.box(x, y, z, w, h, d, color, bevel, 'paint', 0.42)
  for (const {
    mid: [, , z],
  } of lights) {
    const foot = deckY(-16.87, 7.25, z) + 0.045
    const top = 8.815
    const height = top - foot
    const mid = (top + foot) / 2
    // Raised fields with two stepped beads. The rails return under the
    // existing sills. Keep the face behind the projecting sill nosing.
    rail(-16.875, mid, z, 0.045, height, 0.834, ochre)
    rail(-16.843, mid, z, 0.025, height - 0.184, 0.646, edge, 0.011)
    rail(-16.832, mid, z, 0.023, height - 0.217, 0.613, ochre, 0.01)
    for (const s of [-1, 1]) {
      rail(-16.832, mid, z + s * 0.389, 0.056, height, 0.062, ochre)
      rail(-16.827, mid + s * (height / 2 - 0.038), z, 0.062, 0.077, 0.72, ochre)
      rail(-16.821, mid, z + s * 0.351, 0.027, height - 0.137, 0.018, edge)
      rail(-16.819, mid + s * (height / 2 - 0.08), z, 0.029, 0.018, 0.696, edge)
    }
    rail(-16.821, 9.842, z, 0.138, 0.036, 0.787, edge)
  }
  for (const [x, dy, width, height] of [
    [-16.48, -0.101, 0.031, 0.36],
    [-16.466, 0.054, 0.066, 0.054],
    [-16.457, -0.149, 0.048, 0.035],
    [-16.465, -0.239, 0.085, 0.065],
  ]) {
    const g = new T.BoxGeometry(width, height, 11.36, 1, 1, 28)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i)
      p.setXYZ(i, x + p.getX(i), deckY(-16.6, 9.45, z) + dy + p.getY(i), z)
    }
    g.computeVertexNormals()
    shop.part('paint', g, black, 0.36, 0, 0.78)
  }
}
