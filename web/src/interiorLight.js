import { W } from './ocean.js'
import {
  cameraPosition,
  diffuseContribution,
  dot,
  float,
  mix,
  normalize,
  roughness,
  smoothstep,
  specularColorBlended,
  step,
  texture3D,
  texture3DLoad,
  vec3,
  min,
  fract,
  If,
  select,
  vec2,
  vec4,
  uniformArray,
  renderGroup,
  Loop,
  int,
} from 'three/tsl'
import { Vector3 } from 'three/webgpu'
import lights from './materials/pointLights.json'
import { S } from './sky.js'
import { skylights } from './pantry.js'
// The half-texel border belongs to its own sub-volume. The local normals
// evaluate the six cosine lobes independently of roll and of the camera.
// The two alpha lanes store warm secondary return and nearby occlusion.
function inRoom(field, p, n, offset) {
  const cell = p
    .add(offset.mul(0.135))
    .xzy.add(vec3(33, 8, 7))
    .mul(5)
    .clamp(vec3(0.5), vec3(319.5, 79.5, 99.5))
  const get = (z) => texture3D(field, cell.add(vec3(0, 0, z)).div(vec3(320, 80, field.image.depth))).level(0)
  const a = get(180),
    b = get(280),
    c = get(380)
  const sky = mix(b.rgb, a.rgb, step(vec3(0), n))
  const sun = dot(sky.mul(sky), n.mul(n))
  const w = c.rgb.mul(255).sub(128).div(127)
  const flame = w.mul(w.abs()).mul(16)
  return { sun, bounce: a.a.mul(a.a).mul(0.25), openness: b.a, flame, warm: c.a.mul(c.a).mul(2) }
}

// Four short-range distances per texel, arranged in the last four slices
// of the probe volume per fixed source. Keep the visibility comparison
// independent of the camera and the ship's roll. No extra texture binding.
function lampShadow(field, p, n, src, layer) {
  const delta = src.sub(p)
  const r = delta.length().max(0.001)
  const facing = dot(delta, n).div(r).clamp(0, 1)
  const v = delta.negate().sub(n.mul(0.004))
  const d = v.div(v.abs().dot(vec3(1)).max(0.001))
  const oct = select(
    d.y.greaterThan(0),
    d.zx
      .abs()
      .oneMinus()
      .mul(step(vec2(0), d.xz).mul(2).sub(1)),
    d.xz
  )
  const uv = oct.add(1).mul(160).sub(0.5)
  const bias = r.mul(0.014).add(0.006).add(facing.oneMinus().mul(0.017))
  const tap = (x, y) => {
    const pixel = uv.add(0.5).floor().add(vec2(x, y)).clamp(0, 319)
    const block = pixel.y.div(80).floor()
    const pos = vec3(pixel.x, pixel.y.sub(block.mul(80)), block.add(layer.mul(4)).add(480))
    // Each RGBA texel stores four independent depths, across block boundaries.
    // Fetch exactly one packed record per tap, with no trilinear neighbours.
    const sample = texture3DLoad(field, pos)
    const difference = sample.mul(sample).mul(4).add(bias).sub(r)
    return dot(smoothstep(vec4(-0.009), vec4(0.006), difference), vec4(0.25))
  }
  // Quadratic reconstruction across packed texels. Centre the kernel on
  // the nearest texel so both value and slope agree across cell borders.
  const f = fract(uv.add(0.5)).sub(0.5)
  const weights = (t) =>
    vec3(t.negate().add(0.5).pow(2).mul(0.5), float(0.75).sub(t.mul(t)), t.add(0.5).pow(2).mul(0.5))
  const a = weights(f.x),
    b = weights(f.y)
  const row = (y) => dot(a, vec3(tap(-1, y), tap(0, y), tap(1, y)))
  const visible = dot(b, vec3(row(-1), row(0), row(1)))
  return facing.mul(visible).div(r.mul(r).add(0.036)).min(6.4)
}

// Retain diffuse return in shadow. The four actual wicks on the stand
// illuminate each other's shadows. Both tool-room lanterns contribute
// across the centreline. Use only the closer source down in the hold.
const sources = uniformArray(
  lights.map((x) => new Vector3(...x)),
  'vec3'
).setGroup(renderGroup)
function localCandle(field, p, n, level, incident) {
  const lighting = incident.toVar()
  If(level.lessThan(0.65).and(level.greaterThan(-5.94)), () => {
    const hold = level.lessThan(-1.98)
    const desk = p.x.lessThan(0)
    const first = select(hold, select(p.x.greaterThan(9), int(6), int(7)), select(desk, int(0), int(4)))
    const last = select(hold, first.add(1), select(desk, int(4), int(6)))
    const centre = select(
      hold,
      sources.element(first),
      select(desk, vec3(-17.645, -0.33, 0), vec3(17, 0.3593, 0))
    )
    const span = p.sub(centre).length()
    If(span.lessThan(3.82), () => {
      const light = float(0).toVar()
      Loop({ start: first, end: last, type: 'int', condition: '<' }, ({ i }) => {
        const source = sources.element(i)
        const delta = source.sub(p)
        If(
          dot(delta, n)
            .greaterThan(0)
            .and(dot(delta, delta).lessThan(3.98 * 3.98)),
          () => {
            const contribution = lampShadow(field, p, n, source, float(i))
            light.addAssign(contribution.mul(smoothstep(3.98, 3.52, delta.length())))
          }
        )
      })
      const blend = smoothstep(3.82, 2.36, span).mul(smoothstep(0.62, 0.22, level))
      const intensity = select(hold, 2.46, select(desk, 0.283, 1.428))
      lighting.assign(mix(incident, light.mul(intensity), blend.mul(0.9)))
    })
  })
  return lighting
}

// One column per paired port. The opening centres on the middle battery
// are staggered by half a bay. The ship is narrower at both ends, so a
// single port plane for the whole ship misplaces the reflected highlights.
export function gunPorts(lids) {
  const stations = []
  for (const [tier, length] of [
    ['LGD', 15],
    ['MGD', 14],
    ['UGD', 15],
  ]) {
    const row = lids.filter((l) => l.t === tier && l.h[2] < 0).sort((a, b) => a.h[0] - b.h[0])
    if (row.length !== length) throw Error('Unexpected port count on ' + tier)
    for (const { h, hh } of row) stations.push(new Vector3(h[0], h[1] - hh / 2, -h[2]))
  }
  return uniformArray(stations, 'vec3').setGroup(renderGroup)
}

// Retain the sun shadow map and the surface BRDF. Replace broad environment
// light and heuristic returns inside the shell with the local hemisphere.
export function interiorLight(
  material,
  {
    field,
    apertures,
    p,
    n,
    offset,
    view,
    level,
    weight,
    ports,
    lamps,
    contact = 1,
    metal = false,
    tube = null,
  }
) {
  const setup = material.setupLightingModel.bind(material)
  material.setupLightingModel = (...args) => {
    const model = setup(...args)
    const base = model.indirect.bind(model)
    model.indirect = (builder) => {
      base(builder)
      // On the weather side of the hull the mix has zero weight. Skip
      // the probe volume, lamp shadows and shaft integration together.
      If(weight.greaterThan(0), () => {
        const light = builder.context.reflectedLight
        const { sun, bounce, openness, flame, warm } = inRoom(field, p, n, offset)
        const deep = smoothstep(0.58, -0.23, level)
        const window = smoothstep(-22, -29, p.x).mul(smoothstep(2, 3.2, level))
        const open = ports.max(window).max(deep)
        const covered = openness.mul(0.73).add(0.27)
        const skyPower = mix(0.13, 1, open).mul(S.over.mul(-0.29).add(1)).mul(S.day)
        const upper = smoothstep(4.98, 5.17, level)
        const lower = smoothstep(2.96, 2.71, level).mul(deep.oneMinus())
        const hold = smoothstep(-1.96, -2.65, level)
        const down = smoothstep(0.04, 0.86, n.y.negate())
        const sideLight = smoothstep(2.3, 6.1, p.z.abs())
        // Stop skylight leaking through thin plank ceilings. Diffuse return
        // drops away from the open companionways, including the beam faces.
        const well = min(p.x.add(8.2).abs(), min(p.x.sub(5.6).abs(), p.x.sub(13.9).abs()))
        const hatch = smoothstep(3.43, 0.66, well).mul(smoothstep(3.3, 0.64, p.z.abs()))
        const battery = smoothstep(0.36, 0.71, level)
          .mul(smoothstep(-21, -17, p.x))
          .mul(smoothstep(24, 20, p.x))
          .mul(smoothstep(7.22, 6.84, level))
        const overhead = smoothstep(6.48, 6.98, level)
          .mul(smoothstep(7.48, 7.27, level))
          .mul(smoothstep(-19, -16, p.x))
          .mul(hatch.mul(-0.64).add(1))
        const sector = mix(0.79, 0.41, upper)
          .mul(battery.mul(-0.23).add(1))
          .mul(upper.mul(down).mul(-0.76).add(1))
          .mul(upper.mul(sideLight).mul(-0.16).add(1))
          .mul(overhead.mul(-0.81).add(1))
        const fill = lower.mul(0.012).add(0.0038).add(lower.mul(window).mul(0.059))
        const area = hatch
          .mul(upper.mul(0.077).add(lower.mul(0.048)).add(0.051))
          .mul(n.y.mul(0.59).add(0.48).max(0.08))
        // Light entering the open battery, clipped to the nearest port. The
        // response of the iron uses the same aperture from the reflected ray.
        const upperTier = step(5.1, level)
        const middle = step(2.9, level).mul(upperTier.oneMinus())
        const pitch = p.x.add(24.2).sub(middle.mul(1.7)).div(3.4)
        const bay = pitch.add(0.5).floor().clamp(0, middle.negate().add(14))
        const station = bay.add(middle.mul(15)).add(upperTier.mul(29))
        const port = apertures.element(int(station))
        const reach = port.z.sub(p.z.abs())
        const toPort = vec3(port.x.sub(p.x), port.y.sub(p.y), p.z.sign().mul(reach.sub(0.32)))
        const opening = dot(toPort, toPort)
        const toward = normalize(toPort.add(vec3(0.00001)))
        const beam = ports
          .mul(battery)
          .mul(sideLight)
          .mul(S.day)
          .mul(S.over.mul(-0.4).add(1))
          .mul(smoothstep(-0.12, 0.36, reach))
        const incidence = dot(toward, n).max(0)
        const sill = beam.mul(incidence.mul(0.81).add(0.11)).div(opening.add(0.58))
        // Light from the two small openings above the sill of the galley.
        // They see the sky through a second grille, independently of the ports.
        const [x, z] = skylights[1]
        const roof = vec3(float(x).sub(p.x), float(5.44).sub(p.y), p.z.sign().mul(z).sub(p.z))
        const under = smoothstep(2.84, 3.05, level).mul(smoothstep(5.15, 4.95, level))
        const diffuseSky = S.day.mul(S.over.mul(-0.34).add(1))
        const shafts = smoothstep(2.52, 0.31, roof.xz.length())
          .mul(under)
          .mul(diffuseSky)
          .mul(dot(n, normalize(roof)).max(0).mul(0.86).add(0.141))
          .div(dot(roof, roof).add(0.71))
        // Spill from the open companionways and the vertically aligned mainmast
        // gratings. Die out across the deck before reaching the shipside.
        const landing = min(p.x.add(8.21).abs(), p.x.sub(13.96).abs())
        const landingLight = smoothstep(6.775, 1.74, landing)
          .mul(smoothstep(3.73, 0.72, p.z.abs()))
          .mul(under)
          .mul(n.y.mul(0.61).add(0.78).max(0.071))
          .mul(diffuseSky)
        const shaftLight = smoothstep(2.25, 0.37, p.x.add(5.55).abs())
          .mul(smoothstep(2, 0.7, p.z.abs()))
          .mul(smoothstep(0.47, 0.9, level))
          .mul(smoothstep(7.09, 6.67, level))
          .mul(diffuseSky)
          .mul(n.y.mul(0.47).add(0.53))
        const irradiance = sun.mul(11).mul(sector).add(fill).add(area).min(1.64)
        const diffuse = vec3(0.96, 1, 1.057)
          .mul(irradiance)
          .add(vec3(0.34, 0.09, -0.21).mul(bounce.mul(10).mul(sector).min(1)))
          .mul(skyPower)
          .mul(deep.mul(-0.84).add(1))
          .add(
            vec3(0.88, 0.93, 1).mul(
              sill.mul(1.03).add(shafts.mul(1.069)).add(landingLight.mul(0.111)).add(shaftLight.mul(0.109))
            )
          )
        const amber = vec3(1, 0.407, 0.128).mul(lamps)
        const lampPower = mix(mix(0.077, 0.024, upper), 0.355, deep)
          .mul(hold.mul(2.65).add(1))
          .mul(S.day.mul(-0.13).add(1))
        const direct = dot(n, flame).max(0)
        const illumination = localCandle(field, p, n, level, direct.min(5.97))
        const lamp = amber.mul(lampPower).mul(illumination.add(warm.mul(0.86)).add(0.011))
        const night = vec3(0.002, 0.003, 0.005).mul(S.day.oneMinus()).mul(deep.oneMinus()).mul(open)
        const reflectance = diffuseContribution.mul(model.totalScatteringDielectric.oneMinus())
        const ambient = diffuse.add(lamp).add(night).mul(covered).mul(contact)
        const standing = light.indirectDiffuse
        standing.assign(mix(standing, ambient.mul(reflectance), weight))
        // Integrate scattering up to the visible surface. Project each sample
        // along the sun vector onto the neighbouring open port in ship space.
        const eye = W.shipInv.mul(vec4(cameraPosition, 1)).xyz
        const dir = W.shipInv.mul(vec4(S.sun, 0)).xyz
        const side = dir.z.sign()
        const h = eye.y
          .sub(0.13)
          .sub(eye.x.sub(3).abs().pow(2).mul(0.0016))
          .add(eye.z.mul(eye.z).mul(0.00284))
        const intensity = S.day
          .mul(S.over.oneMinus())
          .mul(ports)
          .mul(smoothstep(0.02, 0.16, dir.y))
          .mul(smoothstep(0.2, 0.46, dir.z.abs()))
          .mul(smoothstep(0.5, 0.85, h))
          .mul(smoothstep(7.16, 6.88, h))
          .mul(smoothstep(23, 20, eye.x.abs()))
          .mul(smoothstep(1, 2, eye.z.mul(side)))
          .mul(smoothstep(6.9, 6, eye.z.abs()))
        If(intensity.greaterThan(0.001), () => {
          const top = step(5.1, h),
            mid = step(2.9, h).mul(top.oneMinus())
          const slope = dir.xy.div(dir.z.abs().max(0.2))
          const steps = 9
          const span = eye.sub(p).length().min(5).div(steps)
          const haze = float(0).toVar()
          Loop(steps, ({ i }) => {
            const pt = eye.sub(view.mul(span.mul(float(i).add(0.5))))
            const across = pt.z.mul(side)
            const projected = pt.x.add(float(6.5).sub(across).mul(slope.x))
            const index = projected
              .add(24.2)
              .sub(mid.mul(1.7))
              .div(3.4)
              .add(0.5)
              .floor()
              .clamp(0, mid.negate().add(14))
            const gate = apertures.element(int(index.add(mid.mul(15)).add(top.mul(29))))
            const depth = gate.z.sub(across)
            const projectedPort = pt.xy.add(slope.mul(depth)).sub(gate.xy)
            const d = projectedPort.abs()
            // The projecting muzzle screens the centre of the opening.
            const clearance = projectedPort.add(vec2(0, 0.035)).length()
            haze.addAssign(
              smoothstep(0.51, 0.32, d.x)
                .mul(smoothstep(0.4, 0.29, d.y))
                .mul(smoothstep(0.136, 0.245, clearance))
                // The sill shadows the bottom of the opening on the inboard face.
                .mul(smoothstep(-0.07, 0.15, projectedPort.y).mul(0.91).add(0.09))
                .mul(smoothstep(0.08, 0.42, depth))
                .mul(smoothstep(4, 0.8, depth))
            )
          })
          const phase = dot(view, dir).negate().max(0).pow(6).mul(0.023).add(0.0011)
          standing.addAssign(vec3(1, 0.8, 0.58).mul(haze).mul(span).mul(phase).mul(intensity).mul(weight))
        })
        const ray = n.mul(dot(n, view).mul(2)).sub(view)
        const spec = dot(ray, normalize(flame.add(vec3(0.000001))))
          .max(0)
          .pow(roughness.mul(-64).add(82))
        const fresnel = mix(specularColorBlended, vec3(1), dot(n, view).abs().clamp(0, 1).oneMinus().pow(5))
        const point = amber.mul(spec).mul(direct.min(7)).mul(roughness.oneMinus().pow(2))
        const portSpec = metal
          ? dot(ray, toward)
              .clamp(0, 1)
              .pow(roughness.mul(-35).add(52))
              .mul(beam)
              .mul(6)
              .div(opening.mul(0.28).add(0.79))
              .mul(roughness.oneMinus())
          : 0
        // For the cylindrical gun barrel the near sill covers a large solid
        // angle. The portion of the sky reflected in the upper surface narrows
        // rapidly towards the breech. Only the moving casting gets this lobe.
        const glint = tube
          ? beam
              .mul(tube)
              .mul(smoothstep(mix(0.961, 1.42, upper), 0.218, reach))
              .mul(n.y.mul(0.91).add(0.09).max(0).pow(1.8))
              .mul(smoothstep(-0.45, 0.21, ray.y))
              .mul(roughness.oneMinus().pow(1.4))
              .mul(mix(12.05, 23, upper))
          : 0
        const localSpec = point
          .add(ambient.mul(roughness.mul(-0.64).add(0.92)))
          .add(portSpec)
          .add(glint)
          .mul(fresnel)
        const room = light.indirectSpecular
          .mul(deep.mul(-0.17).add(tube ? 0.35 : metal ? 0.62 : 0.31))
          .mul(overhead.mul(-0.76).add(1))
          .add(localSpec)
        light.indirectSpecular.assign(mix(light.indirectSpecular, room, weight))
        const key = weight.mul(S.day)
        light.directDiffuse.mulAssign(key.mul(3.62).add(1))
        light.directSpecular.mulAssign(key.mul(0.99).add(1))
      })
    }
    return model
  }
}
