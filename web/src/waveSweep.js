import {
  Fn,
  cos,
  float,
  invocationLocalIndex,
  sin,
  vec2,
  vec4,
  workgroupArray,
  workgroupBarrier,
  workgroupId,
} from 'three/tsl'

export const cm = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x)))

// Each wave field contains two complex values per texel. Keep all Stockham
// stages of one row together, then transpose it on write. The second pass
// does the same on columns, putting the result back in the input layout.
// At most 256 invocations and two 4 KiB banks per group. No partial groups
// or divergent branches around barriers, including on Firefox.
export function waveSweep(source, target, size, fields) {
  if ((size !== 128 && size !== 256) || !Number.isInteger(fields) || fields < 1)
    throw Error('Unsupported wave field')
  return Fn(() => {
    const lane = invocationLocalIndex
    const row = workgroupId.x
    const base = row.mul(size)
    const column = row.mod(size)
    const offset = row.sub(column).mul(size)
    const banks = [workgroupArray('vec4', size), workgroupArray('vec4', size)]
    let swap = 0
    for (let n = 1; n < size; n *= 2) {
      const r = lane.mod(2 * n)
      const j = lane
        .div(2 * n)
        .mul(n)
        .add(r.mod(n))
      const read = (i) => (n === 1 ? source.element(base.add(i)) : banks[1 - swap].element(i))
      const u = read(j).toVar()
      const v = read(j.add(size / 2)).toVar()
      const th = float(r).mul(Math.PI / n)
      const w = vec2(cos(th), sin(th))
      const value = u.add(vec4(cm(v.xy, w), cm(v.zw, w)))
      if (2 * n === size) {
        target.element(offset.add(lane.mul(size)).add(column)).assign(value)
      } else {
        banks[swap].element(lane).assign(value)
        workgroupBarrier()
        swap = 1 - swap
      }
    }
  })()
    .compute([fields * size, 1, 1], [size])
    .setName('Sea spectrum ' + size)
}
