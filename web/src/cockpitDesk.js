// Original furniture in interior.py and clutter.py. Keep the aft legs
// beyond the mizzen partner, and the book and mug clear of the raked mast.
export const deskShift = 0.755
export const deskCentre = -18.4 + deskShift
export const deskSurface = -0.8046

// Remove the hovering blank slips and the five overlapping low-poly cakes.
// The bound volume, quill, mugs and slate remain interactive where supported.
export function looseStock(b, type) {
  if (!onCockpitDesk(b)) return false
  return (
    (type === 'paint' && b.faces.length === 68 && Math.abs(b.r - 0.742) < 0.002) ||
    (type === 'cloth' && b.faces.length === 12 && b.size[1] < 0.003 && b.mid[1] < -0.79)
  )
}

export function fittedLamp([x, y, z]) {
  return [
    Math.abs(x + 18.4) < 0.001 && Math.abs(y + 0.2868) < 0.001 && Math.abs(z) < 0.001 ? deskCentre : x,
    y,
    z,
  ]
}

export function onCockpitDesk(b) {
  const [x, , z] = b.mid
  const [w, h, d] = b.size
  return (
    x >= -19.39 &&
    x <= -17.41 &&
    Math.abs(z) <= 0.42 &&
    b.lo[1] >= -1.64 &&
    b.hi[1] <= -0.15 &&
    h <= 1.12 &&
    w <= 1.94 &&
    d <= 0.83
  )
}
