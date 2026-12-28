// Share the existing visibility binding to stay within 16 sampled textures.
// Slices 100-179 hold diffuse light on the left and 6 by 2 reflection
// tiles on the right. Four consecutive slices interpolate across the beam.
export function packTransport(bytes, { bounceGrid, rooms }) {
  const data = new Uint8Array(320 * 80 * 180 * 4)
  data.set(bytes)
  const offset = (x, y, k) => 4 * ((100 + k) * 80 * 320 + y * 320 + x)
  for (let k = 0; k < 80; k++)
    for (let y = 0; y < 32; y++) {
      const i = (k * 32 + y) * 512
      data.set(bounceGrid.image.data.subarray(i, i + 512), offset(0, y, k))
    }
  for (let i = 0; i < 896; i++) {
    const tile = Math.floor(i / 4)
    const k = Math.floor(tile / 12) * 4 + (i % 4)
    const start = ((i % 224) * 4 + Math.floor(i / 224)) * 4096
    for (let y = 0; y < 32; y++) {
      const j = start + y * 128
      data.set(
        rooms.image.data.subarray(j, j + 128),
        offset(128 + (tile % 6) * 32, (Math.floor(tile / 6) % 2) * 32 + y, k)
      )
    }
  }
  return data
}
