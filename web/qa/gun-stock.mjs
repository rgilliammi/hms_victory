import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ordnance } from '../src/battery.js'

// Export the exact split corners. Changing the source order invalidates the UV bake.
const out = []
for (const [type, geo] of ordnance(false, false, true)) {
  const { position, normal, color, uv1 } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    for (const a of [position, normal, color]) out.push(a.getX(i), a.getY(i), a.getZ(i))
    out.push(uv1.getX(i), uv1.getY(i), type === 'wood' ? 1 : 0)
  }
}
writeFileSync(join(process.argv[2], 'stock.bin'), new Uint8Array(new Float32Array(out).buffer), {
  flag: 'wx',
})
