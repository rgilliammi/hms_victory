// One gust field for the whole viewer. The water draws it as cat's paws and
// the simulation samples it at the ship, so a gust seen crossing the sea is
// the gust the sails feel. The field is two sizes of smooth cells, stretched
// two to one along the wind and carried downwind at the mean wind speed.
// The water shader in ocean.js evaluates the same cells from the same integers.

// Cell length along the wind and across it in metres, and half the swing in
// wind speed each size contributes. Together the factor spans 0.78 to 1.22,
// the range of the gusts this field replaced.
export const CELLS = [
  [400, 200, 0.14],
  [80, 40, 0.08],
]
// Distance the field has been carried downwind, in metres.
export const carried = { x: 0, z: 0 }
export function carry(dt, direction, speed) {
  carried.x += Math.cos(direction) * speed * dt
  carried.z += Math.sin(direction) * speed * dt
}
// A number from 0 to 1 for a cell. The shader repeats these steps.
export function cellValue(i, j, salt) {
  let v = ((Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801)) + salt) >>> 0
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d) >>> 0
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b) >>> 0
  v = (v ^ (v >>> 16)) >>> 0
  return (v >>> 8) / 16777216
}
// Wind speed at a point as a multiple of the mean. x and z are in metres and
// direction is the heading the wind blows toward, in radians.
export function gust(x, z, direction) {
  const c = Math.cos(direction),
    s = Math.sin(direction),
    px = x - carried.x,
    pz = z - carried.z,
    along = px * c + pz * s,
    across = pz * c - px * s
  let factor = 1
  CELLS.forEach(([length, width, swing], salt) => {
    const u = along / length,
      v = across / width,
      i = Math.floor(u),
      j = Math.floor(v),
      fu = u - i,
      fv = v - j,
      a = fu * fu * (3 - 2 * fu),
      b = fv * fv * (3 - 2 * fv),
      low = cellValue(i, j, salt) * (1 - a) + cellValue(i + 1, j, salt) * a,
      high = cellValue(i, j + 1, salt) * (1 - a) + cellValue(i + 1, j + 1, salt) * a
    factor += swing * (2 * (low * (1 - b) + high * b) - 1)
  })
  return factor
}
