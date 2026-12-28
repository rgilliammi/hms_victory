import * as T from 'three'
const V = (x, y, z) => new T.Vector3(x, y, z)
export function drawTackle(guns, rP, rQ, phase) {
  for (const g of guns) {
    let i = g.first,
      k = 0
    let run = 0
    const line = (a, b) => {
      // Arclength in metres, reset only at an actual line termination.
      if (phase) phase(i, run)
      run += a.distanceTo(b)
      rP.setXYZ(i, a.x, a.y, a.z)
      rQ.setXYZ(i++, b.x, b.y, b.z)
    }
    for (const s of [-1, 1]) {
      const point = (x, y, z) => V(x, y, z * s).applyMatrix4(g.live)
      const end = g.ends[k++],
        block = g.ends[k++],
        eye = point(0.38, -0.247, 0.412)
      const bend = eye.clone().lerp(end, 0.5)
      const hauled = eye.distanceTo(end)
      const weight = 0.039 * Math.sin(g.base.x * 4.27 + s)
      bend.y -= Math.max(0.025, 0.425 + weight - 0.18 * hauled)
      bend.x += weight * Math.max(0, 1.45 - hauled)
      // A bight seated over the neck of the cascabel. On long carriages
      // it drops behind the step before rising to the cheek ring.
      const neck = point(-0.194, 0.077, 0)
      // Extra slack hangs inboard of the step. Keep ring and neck contacts fixed.
      const slack = g.trial ? (s > 0 ? 0.082 : -0.029) : 0
      const lead =
        g.k === 'gun'
          ? [
              neck,
              point(-0.205, 0.049, 0.092),
              point(-0.345, -0.245, 0.193),
              point(-0.452 - slack * 0.49, -0.554 - slack * 0.43, 0.231),
              point(-0.458 - slack * 0.55, -0.689 - slack, 0.309),
              point(-0.383 - slack * 0.22, -0.728 - slack, 0.421 + slack * 0.28),
              point(-0.239, -0.619 - slack * 0.74, 0.476 + slack * 0.28),
              point(0.07, -0.32, 0.466),
              eye,
            ]
          : [neck, point(-0.14, -0.078, 0.265), eye]
      const curve = new T.CatmullRomCurve3(lead)
      const span = new T.CatmullRomCurve3([eye, bend, end])
      const split = g.k === 'gun' ? 11 : 6
      const knots = [0, 0.084, 0.148, 0.258, 0.375, 0.45, 0.516, 0.578, 0.646, 0.75, 0.875, 1]
      run = 0
      let a = neck
      for (let j = 1; j <= 14; j++) {
        const b =
          j <= split
            ? curve.getPoint(split === 11 ? knots[j] : j / split)
            : span.getPoint((j - split) / (14 - split))
        line(a, b)
        a = b
      }
      for (const t of [-0.035, 0, 0.035]) {
        const first = g.k === 'gun' ? point(0.268, -0.455 + t, 0.501) : point(0.15, -0.455 + t, 0.457)
        const last = block.clone().add(V(0, t, 0))
        run = 0
        let prev = first
        for (let j = 1; j <= 4; j++) {
          const u = j / 4,
            p = first.clone().lerp(last, u)
          p.y -= 4 * u * (1 - u) * Math.max(0.006, 0.069 + weight * 0.28 - 0.025 * hauled + t * 0.24)
          line(prev, p)
          prev = p
        }
      }
    }
  }
}

// The working end comes off the fixed block on the clear side of the
// trial bay. Follow deck camber for every turn, leaving the entrance clear.
export function looseFall(guns, line) {
  const gun = guns.find((g) => g.name === 'MGD_P09')
  if (!gun) return
  const block = gun.ends[1]
  const onDeck = (x, z) => V(x, gun.base.deckY(x, gun.base.level, z) + 0.012, z)
  const cx = block.x + 0.118,
    cz = block.z + 1.23
  const start = onDeck(cx - 0.19, cz)
  const lead = new T.CatmullRomCurve3([
    block,
    V(block.x - 0.048, block.y - 0.26, block.z + 0.055),
    onDeck(cx - 0.21, cz - 0.75),
    onDeck(cx - 0.15, cz - 0.45),
    start,
  ])
  let run = 0
  const segment = (a, b) => {
    line(a, b, run)
    run += a.distanceTo(b)
  }
  let a = block
  for (let i = 1; i <= 18; i++) {
    const b = lead.getPoint(i / 18)
    b.y = Math.max(b.y, onDeck(b.x, b.z).y)
    segment(a, b)
    a = b
  }
  for (let i = 1; i <= 96; i++) {
    const angle = (i * Math.PI) / 12,
      r =
        0.19 -
        (0.034 * i) / 24 +
        0.005 * Math.sin(angle * 1.08) +
        0.005 * Math.sin(angle * 2.05) +
        0.004 * Math.sin(angle * 0.25)
    const b = onDeck(
      cx - r * Math.cos(angle) + 0.009 * Math.sin(angle * 2),
      cz + 1.53 * r * Math.sin(angle) + 0.008 * Math.sin(angle * 3.07)
    )
    segment(a, b)
    a = b
  }
}

// A packed fitting stores two runs of 14 breeching and 12 hauling segments.
// Validate the packing before recovering the fixed ring and block positions.
export function bindTackle(guns, src) {
  const start = src.length / 13 - 52 * guns.length
  if (start < 0 || !Number.isInteger(start)) throw Error('Incomplete gun tackle')
  for (const [i, g] of guns.entries()) {
    g.first = start + i * 52
    g.ends = []
    for (const side of [0, 26]) {
      const k = (g.first + side) * 13
      for (let j = 0; j < 26; j++) {
        const radius = src[k + j * 13 + 3]
        if (Math.abs(radius - (j < 14 ? 0.032 : 0.012)) > 0.00001)
          throw Error('Unexpected gun tackle packing')
      }
      for (const j of [13, 21]) g.ends.push(V().fromArray(src, k + j * 13 + 4))
    }
  }
  return start
}
