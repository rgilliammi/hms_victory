// RGBA stores elevation plus signed changes for heel, sinkage and trim.
export async function readKelvin() {
  const response = await fetch('ship/kelvin.bin')
  if (!response.ok) throw Error('Missing hull wave field')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  if (bytes.length !== 512 * 256 * 8 * 4) throw Error('Invalid hull wave field')
  return bytes
}

export const speeds = [3, 4.5, 5.5, 6.5, 7.5, 9, 10.5, 12]
const limit = (x) => Math.min(1, Math.max(-1, x))
export function condition(speed, roll, sink, trim, layer, weights) {
  const k = Math.max(0, speed) / 0.514444
  let i = 0
  while (i < speeds.length - 2 && k > speeds[i + 1]) i++
  const scale = Math.min(1, (k / speeds[0]) ** 2)
  layer.set(i, Math.max(0, limit((k - speeds[i]) / (speeds[i + 1] - speeds[i]))))
  weights
    .set(1.25, 0.5 * limit(roll / 0.085), 0.5 * limit(sink / 0.35), 0.5 * limit(trim / 0.012))
    .multiplyScalar(scale)
}
// CPU waterline probes share the GPU's texel centres and speed interpolation.
// Use only within the central hull region, away from the window fades.
export function hullElevation(field, x, z, layer, weights) {
  const u = (x + 96) * 4,
    v = (z + 32) * 4
  if (u < 0 || u >= 511 || v < 0 || v >= 255) return 0
  const i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j
  const start = 4 * (i + 512 * (j + 256 * layer.x))
  const value = (k) =>
    ((field[k] - 128) * weights.x +
      (field[k + 1] - 128) * weights.y +
      (field[k + 2] - 128) * weights.z +
      (field[k + 3] - 128) * weights.w) /
    127
  const plane = (k) =>
    (1 - b) * ((1 - a) * value(k) + a * value(k + 4)) + b * ((1 - a) * value(k + 2048) + a * value(k + 2052))
  return plane(start) * (1 - layer.y) + plane(start + 524288) * layer.y
}
