import {
  abs,
  vec2,
  vec3,
  mix,
  texture3D,
  step,
  floor,
  fract,
  smoothstep,
  select,
  normalize,
  dot,
  pow,
  specularColorBlended,
  roughness,
} from 'three/tsl'

// Coarse two-bounce RGB transport. Alpha carries the response to the lamp
// survey separately so that it cannot light a room when the lamps go out.
export function transfer(grid, p, n) {
  const uvw = p
    .add(n.mul(0.235))
    .xzy.add(vec3(33, 8, 7))
    .div(vec3(64, 16, 20))
  const v = texture3D(
    grid,
    uvw
      .mul(vec3(128, 32, 80))
      .clamp(vec3(0.5), vec3(127.5, 31.5, 79.5))
      .add(vec3(0, 0, 100))
      .div(vec3(320, 80, 180))
  ).level(0)
  return v.mul(v)
}

export function roomSpecular(material, atlas, p, h, n, view, day, lamps, weight) {
  const setup = material.setupLightingModel.bind(material)
  material.setupLightingModel = (...args) => {
    const model = setup(...args)
    // Three applies sky visibility at the end of indirect(). Room probes
    // already include the bulkheads, so add their light after that mask.
    const base = model.indirect.bind(model)
    model.indirect = (builder) => {
      base(builder)
      const cosine = abs(dot(view, n)).clamp(0, 1)
      const ray = n.mul(dot(n, view).mul(2)).sub(view)
      const tier = step(-1.75, h)
        .add(step(0.62, h))
        .add(step(2.9, h))
        .add(step(5.1, h))
        .add(step(7.25, h))
        .add(step(9.45, h))
      const x = p.x.add(31).mul(0.25).clamp(0, 15)
      const z = p.z.add(6).mul(0.25).clamp(0, 3)
      const blurred = smoothstep(0.14, 0.62, roughness)
      // Blend four neighbouring viewpoints. The texture interpolates in Z.
      const read = (ix) => {
        const dir = normalize(ray.mul(4.5).add(vec3(x.sub(ix).mul(4), 0, 0)))
        const oct = dir.xz.div(abs(dir.x).add(abs(dir.y)).add(abs(dir.z)))
        const folded = abs(oct.yx)
          .oneMinus()
          .mul(step(vec2(0), oct).mul(2).sub(1))
        const uv = select(dir.y.lessThan(0), folded, oct).mul(0.5).add(0.5).clamp(0.016, 0.984)
        const tile = tier.mul(16).add(ix)
        const sample = (t) => {
          const coord = vec3(
            t.mod(6).add(uv.x).mul(32).add(128),
            floor(t.div(6)).mod(2).add(uv.y).mul(32),
            floor(t.div(12)).mul(4).add(100.5).add(z)
          ).div(vec3(320, 80, 180))
          return texture3D(atlas, coord).level(0)
        }
        const a = sample(tile)
        const b = sample(tile.add(112))
        return mix(a.mul(a), b.mul(b), blurred)
      }
      const sampled = mix(read(floor(x)), read(floor(x).add(1).min(15)), fract(x))
      const radiance = sampled.rgb.mul(day).add(lamps.mul(sampled.a))
      const f = mix(specularColorBlended, vec3(1), pow(cosine.oneMinus(), 5))
      builder.context.reflectedLight.indirectSpecular.addAssign(
        radiance.mul(f).mul(roughness.oneMinus().pow(2)).mul(weight)
      )
    }
    return model
  }
}
