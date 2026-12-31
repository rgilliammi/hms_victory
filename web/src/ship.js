import { textureContext } from './texels.js'
import { wheelPivot } from './helmLayout.js'
import { output, normalView, roughness as surfaceRoughness } from 'three/tsl'
import { finishes, stock as finishClass } from './finishes.js'
import { roomSpecular } from './roomLight.js'
import { interiorLight, gunPorts } from './interiorLight.js'
import { fixedCordage, closeBreeching } from './breeching.js'
import { dayWatch } from './dayWatch.js'
import { fitCapstan } from './capstan.js'
import { beakhead } from './beakhead.js'
import { galley } from './galley.js'
import { stockFinish } from './provisions.js'
import { rangeLayout } from './rangeLayout.js'
import { gratingBeds } from './gratingBeds.js'
import { sources, turnRange, riseRange } from './pantry.js'
import { shelfCord } from './orlopJoinery.js'
import { clearBatteryScreens } from './apertures.js'
import { capstanReach } from './walk.js'
import { squall } from './settings.js'
import { compressedMaps } from './compressedMaps.js'
import { binaryAsset } from './packedField.js'
import ropesURL from '/ship/ropes.bin?url'
import { originalCotLine } from './cabinFit.js'
import { shadowAtlas, cabinetShadows } from './applied.js'
import { propSight } from './propSight.js'
import { weatherDeck } from './weather.js'
import { lining, shell, anchorSegment, anchorCables } from './broadside.js'
import { wallCore } from './wallCore.js'
import { canvasDetail, reliefMap } from './relief.js'
import { dressBattery } from './batteryJoinery.js'
import { seatTimbers } from './seating.js'
import { releaseWelds } from './components.js'
import { sectors, stageFittings, surfacePacker, visibilityTestMaterial } from './sectors.js'
import { pendantDraws } from './pendantDraws.js'
import { chisel, finishCarvings } from './carving.js'
import { hatches } from './hatches.js'
import { bowApertures, fitBowPorts } from './bowPorts.js'
import { bracePlan } from './braces.js'
import { blockFrames, blockShell } from './blockFrames.js'
import { fitBraceGear } from './braceGear.js'
import { shroudBanks } from './shrouds.js'
import { openHatches } from './openTimber.js'
import { refurnish, inspectFit } from './watch.js'
import { fittedLamp } from './cockpitDesk.js'
import { clearCarronadeCoil } from './carronadeSlide.js'
import { passageWorks } from './passage.js'
import { canvasTexture, keelY, keel } from './trim.js'
import { floorcloth, yardMaps, irradiance, finishYard } from './yard.js'
import stockURL from './materials/stock.png'
import foldsURL from './materials/folds.png'
import { fittings } from './fleet.js'
import oakURL from './materials/oak.png'
import castURL from './materials/casting.webp'
import finishURL from './materials/finish.png'
async function surface(pool, url, name) {
  const map = await pool.read(name, () => new THREE.TextureLoader().loadAsync(url))
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  // These textures feed scalar grain, masks, normal slopes and roughness.
  // Historic charts and colour artwork have their own sRGB loaders.
  map.colorSpace = THREE.NoColorSpace
  map.anisotropy = 8
  return map
}
import { seatSwab, exterior, bindNets, ratlines, fairCanvas } from './exterior.js'
import { contacts } from './contacts.js'
import { survey, lanternLeads } from './survey.js'
import { repairs } from './repairs.js'
import { charts } from './chart.js'
import { details } from './details.js'
import { optics, watchLights, landingLights } from './optics.js'
import { wheelRims, cable, layCable } from './joinery.js'
import { clearance, stores } from './stores.js'
import { cargoHold } from './hold.js'
import { battery, carriageOchre, tubeFinish } from './battery.js'
import { fitOut, reeve, oldTackle } from './outfit.js'
// The ship: materials, moving rig, cloth, rope, guns and everything that can be worked by hand.
import * as THREE from 'three/webgpu'
import {
  Fn,
  If,
  uniform,
  uniformArray,
  renderGroup,
  attribute,
  varying,
  vec2,
  vec3,
  vec4,
  float,
  int,
  abs,
  sin,
  cos,
  fract,
  floor,
  mix,
  max,
  min,
  dot,
  cross,
  normalize,
  length,
  clamp,
  smoothstep,
  step,
  pow,
  exp,
  hash,
  fwidth,
  select,
  texture,
  positionGeometry,
  normalGeometry,
  positionWorld,
  positionView,
  normalViewGeometry,
  normalWorld,
  transformNormalToView,
  cameraPosition,
  bumpMap,
  faceDirection,
} from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { S, rigSun } from './sky.js'
import { deckWash } from './deckWash.js'
import { W, halfB } from './ocean.js'
export const U = {
  side: uniform(0),
  off: uniform(0),
  level: uniform(99),
  lamps: uniform(1),
  flick: uniform(1),
  pxk: uniform(0.001),
  ports: uniform(1),
  wet: uniform(0),
  pick: uniform(-1),
}
export const soak = Array.from({ length: 21 }, () => new THREE.Vector2())
const stains = uniformArray(soak, 'vec2').setGroup(renderGroup)
// Keep changing ship, sky and lens uniforms in their original bindings.
// Share the array inputs that are constant across all draws of a pass.
const V3 = (a) => new THREE.Vector3(...a)
import { deckY, sheer } from './deckLevel.js'
export { deckY, sheer }
const shp = varying(W.shipInv.mul(vec4(positionWorld, 1)).xyz, 'vShip')
// ?glossguns copies the museum's gloss below deck. ?glossguns=satin is closer to rubbed oil.
const gunFinish = new URLSearchParams(globalThis.location?.search).get('glossguns')
// Share of a battery's daylight that remains with every port lid shut. It
// reaches the deck through hatchways and gratings. Set by judgement. No
// measurement was found.
const SHUT = 0.14
const glossGuns = gunFinish === null ? 0.083 : gunFinish === 'satin' ? 0.12 : 0.27
const sheerN = Fn(([x]) =>
  select(x.lessThan(3), x.sub(3).div(31).pow(2).mul(1.6), x.sub(3).div(25).pow(2).mul(0.95))
)
const cutMask = Fn(() => {
  const zz = shp.y.sub(sheerN(shp.x))
  return U.side.notEqual(0).and(shp.z.mul(U.side).greaterThan(U.off)).or(zz.greaterThan(U.level)).not()
})
// Include the underside of the uppermost deck but leave its walking surface outdoors.
const below = Fn(([bias]) => {
  const zz = shp.y.sub(sheerN(shp.x)).sub(shp.z.div(7.5).pow(2).oneMinus().mul(0.16)).sub(bias),
    waist = shp.x.greaterThan(0.5).and(shp.x.lessThan(12.5)).and(abs(shp.z).lessThan(4.6)),
    top = select(waist, 5.08, select(shp.x.lessThan(-16.9), 9.45, 7.25))
  return step(zz, top)
    .mul(
      // Follow the measured inner bow right up to the hawse. Include
      // the margin on the test side so an empty beam at z=0 is outside.
      step(abs(shp.z).add(0.12), max(halfB(shp.x, shp.y), step(shp.x, -22.5).mul(step(2.4, shp.y)).mul(5.82)))
    )
    .mul(step(-32.4, shp.x))
})

const LAMPC = vec3(1, 0.552, 0.245),
  lampK = U.lamps.mul(U.flick).mul(S.day.mul(-0.25).add(1)).mul(0.635)

// The procedural seams, joints and recessed heads are defined in metres.
// Offsetting texture UVs cannot sample a change in their height. Differentiate
// the assembled height once, retaining both pixel dimensions in view space.
const reliefNormal = Fn(([h]) => {
  const n = normalViewGeometry.mul(faceDirection)
  const x = positionView.dFdx(),
    y = positionView.dFdy()
  const a = cross(y, n),
    b = cross(n, x)
  const det = dot(x, a)
  const delta = a
    .mul(h.dFdx())
    .add(b.mul(h.dFdy()))
    .mul(det.sign().div(det.abs().max(1e-10)))
  const filtered = delta.div(dot(delta, delta).mul(1.46).add(1).sqrt())
  return normalize(n.sub(filtered))
})
// --------------------------------------------------------------- hull, deck and fittings
export function makeMaterials(noise, oak, finish, stock, maps) {
  const carpet = floorcloth(THREE),
    shingle = reliefMap(true),
    weave = reliefMap(false)
  maps.carpet = carpet
  maps.contacts = shadowAtlas()
  const nz = (u) => texture(noise, u),
    tri = Fn(([p, n, s]) => {
      const w = pow(abs(n), vec3(4)).toVar()
      w.divAssign(w.x.add(w.y).add(w.z))
      return nz(p.zy.mul(s))
        .mul(w.x)
        .add(nz(p.xz.mul(s)).mul(w.y))
        .add(nz(p.xy.mul(s)).mul(w.z))
    })
  const line = (d, w) => {
    const f = max(fwidth(d), 1e-5)
    return smoothstep(w.add(f), max(w.sub(f), 0), d).mul(clamp(w.mul(2.2).div(f), 0, 1))
  }
  // Narrow grain bends with the timber. Filter the fine fibres as the view recedes.
  const grain = (u, v) => {
    const warp = nz(vec2(u.mul(0.13), v.mul(0.66))).x.sub(0.5)
    const t = v.add(warp.mul(0.042))
    const long = nz(vec2(u.mul(0.085), t.mul(1.53))).y
    const pores = nz(vec2(u.mul(0.62), t.mul(7.4))).x
    return long.mul(0.67).add(pores.mul(0.33)).sub(0.5)
  }
  const out = {},
    sq = (c) => c.mul(c)
  for (const cls of [
    'hull',
    'copper',
    'deck',
    'grating',
    'glass',
    'lamp',
    'flame',
    'pane',
    'gold',
    'metal',
    'cloth',
    'wood',
    'carved',
    'paint',
  ])
    for (const inst of maps.fitting && ['metal', 'wood'].includes(cls) ? [0, 1, 2] : [0, 1]) {
      const Surface = cls === 'hull' ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial
      // A grazing triangle in the laid rope can cover one MSAA sample
      // while its centre is far outside the triangle. Centre sampling
      // extrapolates the strand dye before squaring it, producing an HDR
      // flash. Interpolate at a covered location, before material decoding.
      const surfaceAttribute = (key, type) => {
        const a = attribute(key, type)
        return cls === 'cloth' ? varying(a).setInterpolation('perspective', 'centroid') : a
      }
      const m = new Surface({ side: THREE.DoubleSide }),
        p = positionGeometry,
        n = normalGeometry,
        C = sq(surfaceAttribute('color', 'vec3')),
        L0 = surfaceAttribute('uv', 'vec2'),
        rm = surfaceAttribute('uv1', 'vec2'),
        gl = inst ? attribute('iLight', 'vec2') : vec2(1, 0)
      const sky = sq(L0.x).mul(inst ? sq(gl.x) : 1),
        lamp = sq(L0.y.oneMinus())
          .mul(4)
          .add(inst ? sq(gl.y).mul(4) : 0)
      const laid = cls === 'cloth' ? step(rm.x, -0.5) : float(0)
      let slopes = null,
        checkedFloor = null
      let col = C,
        rough = cls === 'paint' ? abs(rm.x) : rm.x,
        metal = rm.y.oneMinus(),
        em = null,
        bump = null
      const profile = (name) => vec4(...finishes[name])
      let finishProfile = profile(finishClass[cls])
      const zz = p.y.sub(sheerN(p.x)),
        t1 = tri(p, n, 0.16),
        t2 = tri(p, n, 0.9)
      // On transverse beams use the same length axis across the eased lower edge.
      const transverse = cls === 'paint' && !inst ? step(rm.x, -0.01) : null
      const stockUV = (coords, along) => (transverse ? mix(coords, along, transverse) : coords)
      // Axis projections stay attached to the stock, including moving instances.
      const planes = (map, scale) => {
        const w = abs(n).pow(vec3(6))
        return texture(map, stockUV(p.xz, p.zx).mul(scale))
          .mul(w.y)
          .add(texture(map, p.xy.mul(scale)).mul(w.z))
          .add(texture(map, stockUV(p.yz, p.zy).mul(scale)).mul(w.x))
          .div(w.x.add(w.y).add(w.z).max(0.001))
      }
      const stockFace = planes(stock, vec2(0.274, 1.08))
      const timber = mix(planes(oak, vec2(0.59, 1.33)), stockFace, 0.73),
        finishAt = planes(finish, vec2(1.37))
      // Drawn-out seeds and low ripples in hand-made lights.
      const span = mix(p.x, p.z, step(abs(n.z), abs(n.x)))
      const sheet = vec2(span, p.y)
      const key = hash(
        floor(span.mul(3.4))
          .add(floor(p.y.mul(3)).mul(101))
          .add(2300)
      )
      const arc = length(sheet.add(vec2(1.36, 2.7)))
      const ream = sin(arc.mul(73).add(t2.x.mul(3)))
        .mul(0.005)
        .add(sin(span.mul(21).add(p.y.mul(5))).mul(0.009))
      const seed = smoothstep(0.86, 0.98, texture(finish, sheet.mul(vec2(4, 12))).r).mul(0.31)
      if (cls === 'hull') {
        const az = abs(p.z),
          och = step(1.17, zz)
            .mul(step(zz, 2.46))
            .add(step(3.44, zz).mul(step(zz, 4.66)))
            .add(step(5.62, zz).mul(step(zz, 6.74)))
            .add(step(7.7, zz).mul(step(zz, 8.5)))
            // Carry the bands round the bow. They die out against the stem itself.
            .mul(step(p.x, 31))
            .mul(step(mix(float(0.42), float(0.3), step(0, p.x)), az))
        const row = zz.div(0.285),
          id = floor(row),
          h = hash(id.add(40)),
          sx = p.x.add(h.mul(23)).div(6.4),
          pid = hash(id.mul(7).add(floor(sx)).add(500)),
          seam = max(
            line(abs(fract(row).sub(0.5)).oneMinus().sub(0.5).abs(), float(0.022)),
            line(abs(fract(sx).sub(0.5)).oneMinus().sub(0.5).abs(), float(0.0012))
          )
        const st = nz(vec2(p.x.mul(0.45), p.y.mul(0.028))),
          wear = t1.x.mul(0.6).add(t2.y.mul(0.4)),
          fade = smoothstep(0.42, 0.72, wear)
        const o = mix(
            mix(vec3(0.592, 0.413, 0.196), vec3(0.545, 0.371, 0.17), pid.mul(0.6)),
            vec3(0.61, 0.443, 0.226),
            fade.mul(0.5)
          ),
          b = mix(
            mix(vec3(0.008, 0.009, 0.011), vec3(0.016, 0.018, 0.022), pid),
            vec3(0.037, 0.04, 0.045),
            fade.mul(0.42)
          )
        let pc = mix(b, o, och)
        pc = mix(
          pc,
          mix(vec3(0.023, 0.022, 0.022), vec3(0.21, 0.125, 0.055), och),
          smoothstep(0.62, 0.9, st.y.mul(0.6).add(st.x.mul(0.4))).mul(0.16)
        )
        pc = mix(
          pc,
          vec3(0.19, 0.15, 0.11),
          smoothstep(0.8, 0.86, t2.y)
            .mul(smoothstep(0.5, 0.7, t1.w))
            .mul(0.24)
        )
        // Lampblack over the wales stays dark in raking sun. Let worn
        // patches and the exposed edges catch light individually.
        const black = och.oneMinus().mul(smoothstep(0.42, 1.2, p.y))
        pc = pc.mul(mix(vec3(1), vec3(0.51, 0.59, 0.66), black))
        pc = mix(pc, vec3(0.005, 0.005, 0.006), seam.mul(0.43))
        // Dark plugged fastenings near the ends of each strake. Fade with distance.
        const fine = smoothstep(0.0, 1, float(1).sub(length(cameraPosition.sub(positionWorld)).div(24)))
        const butt = abs(fract(sx.add(0.5)).sub(0.5)).mul(6.4)
        const pair = abs(abs(fract(row).sub(0.5)).sub(0.27)).mul(0.285)
        const dist = length(vec2(butt.sub(0.064), pair))
        const nail = float(1)
          .sub(smoothstep(0.008, 0.017, dist))
          .mul(fine)
        const stockSide = texture(stock, vec2(sx.add(h), zz.mul(0.65).add(pid)))
        pc = pc.mul(stockSide.r.sub(0.5).mul(0.052).add(1))
        pc = pc.mul(nail.mul(-0.2).add(1))
        const tide = smoothstep(2.2, 0.5, p.y.add(t1.x.mul(1.4))),
          salt = smoothstep(0.3, 1.2, p.y)
            .mul(smoothstep(2.6, 1.4, p.y))
            .mul(smoothstep(0.55, 0.8, t2.y))
        pc = mix(pc, vec3(0.014, 0.017, 0.012), tide.mul(0.55))
        pc = mix(pc, vec3(0.55, 0.54, 0.5), salt.mul(0.22))
        const cy = p.y.add(az.mul(0.35)),
          cr = cy.div(0.36),
          cx = p.x.add(floor(cr).mod(2).mul(0.61)).div(1.22),
          cid = hash(floor(cr).mul(31).add(floor(cx)).add(900)),
          cs = max(
            line(abs(fract(cr).sub(0.5)).oneMinus().sub(0.5).abs(), float(0.012)),
            line(abs(fract(cx).sub(0.5)).oneMinus().sub(0.5).abs(), float(0.004))
          ),
          vd = t1.x.mul(0.55).add(t2.x.mul(0.3)).add(cid.mul(0.2))
        let cc = mix(vec3(0.36, 0.15, 0.065), vec3(0.17, 0.095, 0.05), smoothstep(0.3, 0.55, vd))
        cc = mix(cc, vec3(0.13, 0.24, 0.18), smoothstep(0.62, 0.85, vd))
        cc = mix(cc, vec3(0.03, 0.025, 0.02), cs.mul(0.7))
        const oxideEdge = cs.mul(smoothstep(0.33, 0.74, vd))
        cc = mix(cc, vec3(0.086, 0.177, 0.136), oxideEdge.mul(0.48))
        const isC = step(p.y, 0.38)
        col = mix(pc.mul(grain(p.x, p.y).mul(0.035).add(1)), cc, isC)
        rough = mix(float(0.4).add(fade.mul(0.2)).sub(tide.mul(0.2)).sub(black.mul(0.085)), float(0.42), isC)
        metal = isC.mul(smoothstep(0.75, 0.4, vd)).mul(0.75)
        bump = mix(
          pid.mul(0.18).add(t2.y.mul(0.071)).sub(seam.mul(0.72)),
          cid.mul(0.4).add(t2.x.mul(0.3)).sub(cs),
          isC
        ).mul(0.018)
        bump = bump.sub(nail.mul(0.004)).add(stockSide.g.mul(0.00058).mul(isC.oneMinus()))
        const streaks = texture(finish, vec2(p.x.mul(0.31), p.y.mul(0.19)))
        const run = smoothstep(0.54, 0.82, streaks.b.mul(0.77).add(t1.x.mul(0.23)))
        // Copper keeps its broken film. Painted strakes lose only small chips along a seam.
        const flake = mix(
          smoothstep(0.88, 0.98, finishAt.r.add(run.mul(0.04)).add(seam.mul(0.12))),
          smoothstep(0.73, 0.89, finishAt.r.add(run.mul(0.07)).add(seam.mul(0.09))),
          isC
        )
        col = col
          .mul(mix(timber.r.mul(0.055).add(0.9725), timber.r.mul(0.62).add(0.69), isC))
          .mul(run.mul(mix(float(-0.09), float(-0.27), isC)).add(1))
        // Keep small chips distinct from the darker paint on the wales.
        const exposed = mix(vec3(0.156, 0.082, 0.037), vec3(0.069, 0.169, 0.118), isC)
        col = mix(col, exposed, flake.mul(max(och, isC).mul(0.42).add(0.35)))
        // Preserve narrower highlights on dark paint between the weathered areas.
        const tar = max(och, isC).oneMinus()
        m.specularIntensityNode = mix(1, streaks.b.mul(0.18).add(0.067), tar)
        rough = rough.add(streaks.b.sub(0.5).mul(mix(float(0.225), float(0.45), isC))).add(flake.mul(0.22))
        rough = mix(rough, rough.mul(0.46).add(0.365), tar)
        bump = bump
          .mul(0.41)
          .add(timber.g.mul(mix(float(0.0003), float(0.0018), isC)))
          .add(finishAt.g.mul(mix(float(0.00022), float(0.0004), isC)))
          .sub(flake.mul(0.001))
      } else if (cls === 'deck') {
        // 230 mm strakes, staggered four-frame butts and paired timber plugs.
        const top = step(0.45, n.y.mul(faceDirection))
        const inside = top.mul(step(0.45, zz)).mul(step(zz, 5.35))
        const lower = inside.mul(step(zz, 1.14))
        const edge = texture(finish, p.xz.mul(0.89))
        const checks = texture(finish, p.xz.mul(vec2(2.31, 6.78)))
        const spread = checks.r.mul(0.62).add(edge.g.mul(0.38))
        const row = p.z
          .add(edge.r.sub(0.5).mul(0.009))
          .add(checks.g.sub(0.5).mul(0.004).mul(inside))
          .div(0.23)
        const id = floor(row),
          frame = p.x.div(1.7),
          course = frame.add(id.mul(0.25).fract().mul(4)).div(4)
        const pid = hash(id.mul(97).add(floor(course)).add(4000))
        const dist = (a, pitch) => abs(fract(a.add(0.5)).sub(0.5)).mul(pitch)
        const across = dist(row, 0.23),
          end = dist(course, 6.8)
        // Pitch is proud in short stretches and sunk elsewhere. The paying
        // feathers into the wood at checks and around the ends of the planks.
        const gap = min(across, end)
        const packed = smoothstep(0.46, 0.74, spread).mul(inside)
        const bleed = smoothstep(0.086, 0.009, end).mul(lower)
        const width = edge.r
          .mul(0.002)
          .add(0.0036)
          .add(packed.mul(0.0023))
          .add(lower.mul(0.00083))
          .add(lower.mul(smoothstep(0.54, 0.72, spread)).mul(0.0053))
          .add(bleed.mul(0.0024))
        const seam = line(gap, width)
        const lip = line(gap, mix(float(0.012), width.add(0.008).add(packed.mul(0.007)), inside))
        const bolt = min(dist(frame.add(0.5), 1.7), abs(end.sub(0.055)))
        const pin = hash(
          id
            .mul(83)
            .add(floor(frame.mul(2).add(0.5)))
            .add(step(0.5, fract(row)).mul(67))
            .add(5670)
        )
        const hole = length(
          vec2(
            bolt.mul(pin.sub(0.5).mul(inside).mul(0.27).add(1)),
            abs(across.sub(0.049).add(pin.sub(0.5).mul(inside).mul(0.009)))
          )
        )
        const head = float(0.016).add(pin.sub(0.32).mul(inside).mul(0.0054)).add(lower.mul(0.0016))
        const plug = line(hole, head)
        const rim = line(hole, head.add(0.003)).sub(plug)
        const stain = smoothstep(0.053, 0.016, hole.add(checks.r.sub(0.5).mul(0.026))).mul(inside)
        // Each length of timber has its own cut, width of growth rings and direction.
        const cut = hash(
          id
            .add(139)
            .mul(27)
            .add(floor(zz.add(0.34)).mul(83))
            .add(floor(course).mul(13))
        )
        const boardUV = vec2(
          fract(course)
            .mul(mix(-0.94, 0.94, step(0.5, cut)))
            .add(pid),
          fract(row).mul(cut.mul(0.079).add(0.109)).add(cut.mul(0.829))
        )
        const wood = texture(stock, boardUV).grad(
          vec2(p.x.dFdx().mul(0.14), p.z.dFdx().mul(0.62)),
          vec2(p.x.dFdy().mul(0.14), p.z.dFdy().mul(0.62))
        )
        // Keep the long grain parallel to the seams. Gradients cross plank boundaries
        // without forcing a low mip on the randomised cut.
        const cutUV = vec2(p.z.mul(0.724).add(cut), p.x.mul(0.404).add(pid.mul(0.83)))
        const scan = (map) =>
          texture(map, cutUV).grad(p.zx.dFdx().mul(vec2(0.724, 0.404)), p.zx.dFdy().mul(vec2(0.724, 0.404)))
        // Scan coordinates in metres. The source grain runs along V.
        const surface = texture(maps.detail, p.zx.div(1.83).add(vec2(cut, pid))).grad(
          p.zx.dFdx().div(1.83),
          p.zx.dFdy().div(1.83)
        )
        const pores = surface.b.sub(0.5)
        const albedo = scan(maps.wood).mul(pores.mul(2.6).add(1)),
          hand = surface.a.sub(0.53).mul(0.8).add(0.67)
        const fibre = surface.xy.sub(0.5).mul(1.6)
        const vein = wood.r.sub(0.5).mul(0.68).add(albedo.g.sub(0.42).mul(0.86)),
          grime = wood.b.mul(0.55).add(edge.r.mul(0.45))
        const patch = texture(finish, p.xz.mul(vec2(0.115, 0.22))).r
        const scuff = smoothstep(0.61, 0.79, grime.add(patch.sub(0.5).mul(0.47)).add(pid.sub(0.5).mul(0.11)))
        const outer = max(
          step(7.21, zz),
          step(5, zz)
            .mul(step(0.65, p.x))
            .mul(step(p.x, 12.4))
            .mul(step(abs(p.z), 4.6))
        )
        const path = smoothstep(4.6, 1.4, abs(p.z)).mul(0.64).add(patch.mul(0.56)).min(1)
        const oakTone = mix(
          vec3(0.176, 0.118, 0.071),
          vec3(0.372, 0.273, 0.182),
          pid.mul(0.45).add(path.mul(0.55))
        )
        const sun = mix(
          vec3(0.302, 0.275, 0.236),
          vec3(0.398, 0.372, 0.33),
          pid.mul(0.45).add(patch.mul(0.55))
        )
        const bleach = mix(sun, vec3(0.362, 0.336, 0.294), 0.3)
        const soak = exp(end.mul(-11)).mul(patch.mul(0.39)).add(lip.mul(0.122))
        const tone = mix(
          mix(vec3(0.72, 0.65, 0.57), vec3(0.84, 0.82, 0.79), outer),
          vec3(1.17, 1.16, 1.14),
          cut.mul(0.72).add(path.mul(0.28))
        )
        // Retain the scan's pores and end checks. Reduce the colour jump between
        // adjoining scrubbed boards without washing out the grain.
        // Sanded pale stock in the upper batteries. Retain more of the
        // darker oak colour below, where drying limited wet scrubbing.
        const sanded = mix(vec3(0.308, 0.234, 0.163), vec3(0.403, 0.336, 0.247), step(2.84, zz))
        const worn = mix(oakTone, sanded, 0.68)
        // On the exposed deck the scan and the procedural vein describe
        // the same grain. Reduce the doubled contrast in raking sunlight.
        const openDeck = step(7.21, zz).mul(top)
        const boards = mix(worn, bleach, outer)
          .mul(
            mix(
              vec3(1),
              albedo.rgb.mul(1.24).add(0.45),
              mix(float(0.74), float(0.5), outer).sub(openDeck.mul(0.105))
            )
          )
          .mul(tone)
          .mul(soak.oneMinus())
          .mul(
            vein
              .mul(mix(float(0.91), float(0.92), outer).sub(openDeck.mul(0.22)))
              .add(1)
              .max(0.26)
          )
          .mul(patch.mul(0.26).add(0.87))
        col = mix(boards, boards.mul(vec3(0.62, 0.56, 0.5)), scuff.mul(outer.mul(-0.2).add(0.42)))
        col = mix(
          col,
          mix(vec3(0.31, 0.235, 0.155), vec3(0.53, 0.485, 0.41), outer).mul(edge.r.mul(0.61).add(0.72)),
          plug
        )
        col = mix(
          col.mul(rim.mul(-0.19).add(1)).mul(lip.mul(-0.16).add(1)),
          vec3(0.012, 0.009, 0.008),
          seam.mul(openDeck.mul(-0.042).add(0.91))
        )
        const wq = shp.xz.sub(vec2(-9.5, -2.4))
        const wet = smoothstep(1.05, 0.8, length(wq.div(vec2(1.5, 1.05))).add(patch.sub(0.5).mul(0.62)))
          .mul(outer)
          .mul(top)
        col = mix(
          vec3(0.735, 0.715, 0.665).mul(vein.mul(0.18).add(1)).mul(seam.mul(-0.32).add(1)),
          col.mul(wet.mul(-0.55).add(1)),
          top
        )
        rough = mix(float(0.57).sub(path.mul(0.155)), float(0.635), outer)
          .add(vein.mul(0.51).add(cut.sub(0.5).mul(0.18)))
          .add(scuff.mul(0.19))
          .sub(wet.mul(0.43))
        // Two scuffed truck paths in the arc between each port and loading position.
        const tier = shp.y.sub(sheerN(shp.x)),
          shift = step(2.9, tier).mul(step(tier, 5)).mul(1.7)
        const bay = abs(fract(shp.x.add(24.2).sub(shift).div(3.4).add(0.5)).sub(0.5)).mul(3.4)
        const track = smoothstep(0.116, 0.033, abs(bay.sub(0.502).add(vein.mul(0.08))))
          .mul(smoothstep(2.11, 3.68, abs(shp.z)))
          .mul(smoothstep(6.84, 5.73, abs(shp.z)))
          .mul(smoothstep(0.22, 0.57, tier))
          .mul(smoothstep(5.61, 5.42, tier))
          .mul(top)
        col = col.mul(track.mul(t2.x.mul(-0.44).sub(0.062)).add(1))
        rough = rough.add(hand.sub(0.69).mul(0.61)).sub(track.mul(0.165))
        // Scrubbed traffic lanes have a broken satin sheen. Pitch stays matte.
        const traffic = path.mul(top).mul(step(0.5, tier)).mul(step(tier, 5)).mul(step(-18, p.x))
        const rub = traffic.mul(seam.oneMinus()).mul(smoothstep(0.21, 0.74, patch.add(vein.mul(0.32))))
        rough = mix(rough, rough.mul(0.68).add(0.034).max(0.23), rub).add(seam.mul(traffic).mul(0.19))
        col = col.mul(rub.mul(0.13).add(1))
        // Quarter-sawn curl, patches of raised grain and worn pitch seams.
        const curl = wood.r.sub(0.5).mul(0.68).add(edge.r.sub(0.5).mul(0.21))
        const aged = top.mul(smoothstep(0.24, 0.79, cut.mul(0.65).add(wood.b.mul(0.35))))
        col = col.mul(mix(vec3(1), vec3(0.881, 0.902, 0.928), aged)).mul(curl.mul(0.36).add(1))
        finishProfile = mix(finishProfile, profile('wornOak'), top.mul(outer.oneMinus()))
        const grainWear = curl.mul(0.86).add(edge.g.sub(0.5).mul(0.24)).clamp(-0.34, 0.31)
        col = col.mul(grainWear.mul(top).add(1))
        // The museum floor is heavily worn. Keep the contrast of dark
        // fastening seats in dry scrubbed oak without duplicating its finish.
        const ferrule = mix(vec3(0.027, 0.021, 0.016), vec3(0.074, 0.051, 0.032), pin).mul(
          checks.g.mul(0.96).add(0.62)
        )
        const tar = vec3(0.012, 0.009, 0.007).mul(checks.g.mul(1.32).add(0.44))
        const drag = smoothstep(0.84, 0.35, spread).mul(lip).mul(0.2).add(0.72)
        const salt = wood.b.mul(0.62).add(checks.r.mul(0.38))
        const split = smoothstep(0.56, 0.76, salt).mul(lip).mul(inside)
        col = col.mul(stain.mul(-0.47).add(1)).mul(split.mul(-0.58).add(1))
        col = mix(col, mix(ferrule, tar, lower.mul(0.19)), plug.mul(inside))
        // A little paying gathers in pulled end grain and drags along a
        // few fasteners. Break the trail at the grain, never in the bore.
        const streak = smoothstep(0.022, 0.003, across.sub(0.049).add(checks.r.sub(0.5).mul(0.014)).abs())
          .mul(smoothstep(0.118, 0.016, bolt.add(checks.g.sub(0.5).mul(0.054))))
          .mul(smoothstep(0.54, 0.94, pin))
          .mul(smoothstep(0.34, 0.77, salt.add(spread.mul(0.22))))
          .mul(lower)
        const wick = smoothstep(0.047, 0.005, gap)
          .mul(smoothstep(0.052, 0.009, end))
          .mul(smoothstep(0.38, 0.73, spread.add(checks.g.mul(0.18))))
          .mul(lower)
        const residue = max(streak, wick)
        col = mix(col, tar, max(seam.mul(inside).mul(drag), residue.mul(0.86)))
        col = col.mul(rim.mul(pin.mul(0.72).add(0.24)).mul(inside).add(1))
        rough = rough
          .sub(grainWear.mul(top).mul(0.32))
          .add(curl.mul(0.52))
          .add(aged.mul(0.074))
          .add(cut.sub(0.6).mul(0.21).mul(traffic))
          .sub(plug.mul(0.09))
        rough = mix(rough, checks.g.mul(0.26).add(0.426), seam.max(plug).max(residue).mul(inside))
        // Wear follows the raised sides of the plank seams. Keep pitch
        // and plugs matte and leave the weather decks alone.
        const ridge = smoothstep(0.057, 0.009, across).mul(seam.oneMinus()).mul(plug.oneMinus())
        const rubbedEdge = traffic.mul(ridge).mul(smoothstep(0.23, 0.73, edge.g.add(curl.mul(0.6))))
        rough = rough.sub(rubbedEdge.mul(0.17)).max(0.22)
        slopes = vec3(fibre.y, 0, fibre.x).mul(top.mul(openDeck.mul(-0.19).add(0.88)))
        bump = wood.g
          .mul(0.00236)
          .add(edge.g.mul(0.00062))
          .sub(lip.mul(0.001))
          .sub(seam.mul(0.0016))
          .sub(scuff.mul(0.0008))
          .sub(rim.mul(0.0004))
        const hollow = smoothstep(0.045, 0.013, hole)
        const eased = smoothstep(0.028, 0.005, gap)
        const cup = fract(row).sub(0.5).pow(2).mul(cut.sub(0.32).mul(0.009))
        const wear = eased
          .mul(-0.0017)
          .sub(hollow.mul(0.0027))
          .sub(plug.mul(0.0013))
          .sub(residue.mul(0.00084))
          .sub(split.mul(0.0016))
          .sub(seam.mul(spread.mul(0.0031).add(0.00042)))
          .add(cup)
        bump = bump.add(wear.mul(inside).mul(smoothstep(0.046, 0.009, fwidth(p.x).max(fwidth(p.z)))))
      } else if (cls === 'wood') {
        const cutFace = vec2(
          p.z
            .mul(abs(n.y))
            .add(p.y.mul(abs(n.y).oneMinus()))
            .mul(0.92),
          mix(p.x, p.z, abs(n.x)).mul(0.51)
        )
        const polished = texture(maps.veneer, cutFace)
        const heart = texture(maps.heart, cutFace.mul(0.68))
        const vein = timber.r
          .sub(0.5)
          .mul(0.71)
          .add(polished.r.sub(0.46).mul(0.83))
          .add(heart.r.sub(0.21).mul(0.77))
        const worn = smoothstep(0.59, 0.84, finishAt.r.mul(0.54).add(timber.b.mul(0.46)))
        col = C.mul(vein.mul(inst ? 1.12 : 1.98).add(1.02)).mul(
          t1.y.mul(inst ? 0.32 : 0.65).add(inst ? 0.84 : 0.68)
        )
        if (inst) {
          // The cask heads have a distinct grain, wet chime and occasional cooper's mark.
          const radius = length(p.xz)
          const barrel = step(p.y.abs(), 0.68)
            .mul(step(0.28, p.y.abs()))
            .mul(step(0.72, abs(n.y)))
            .mul(step(shp.y, -3))
          // Use the stable instance seed. A world grid can split one stave into two colours.
          const batch = gl.y.sub(0.015).div(0.064).clamp(0, 1).mul(0.66).add(0.17)
          const rings = texture(stock, p.xz.mul(vec2(0.31, 0.93)).add(vec2(batch, gl.y.mul(7))))
          const chime = smoothstep(0.46, 0.31, radius.div(abs(p.y).max(0.02)).oneMinus())
          const stamp = abs(abs(p.x).sub(p.z.add(0.135).mul(0.62)))
          const brand = min(stamp, abs(p.x))
            .lessThan(0.006)
            .and(p.z.greaterThan(-0.135))
            .and(p.z.lessThan(-0.049))
          col = mix(
            col,
            C.mul(rings.r.mul(1.43).add(0.25))
              .mul(batch.mul(0.43).add(0.69))
              .mul(chime.mul(-0.38).add(1))
              .mul(select(brand.and(batch.greaterThan(0.46)), 0.23, 1)),
            barrel
          )
          const wear = smoothstep(0.59, 0.79, finishAt.r.mul(0.54).add(timber.b.mul(0.46)))
          const tide = step(shp.y, -3).mul(smoothstep(0.58, 0.23, p.x.mul(0.68).add(timber.g)))
          const stain = mix(vec3(0.58, 0.54, 0.49), vec3(1.19, 1.18, 1.15), batch)
          col = mix(col, col.mul(stain).mul(tide.mul(-0.38).add(1)), step(shp.y, -3))
          const grime = smoothstep(0.36, 0.72, t2.g).mul(0.21)
          col = mix(col, vec3(0.168, 0.08, 0.026), wear.mul(0.61)).mul(grime.oneMinus())
        }
        col = mix(col, col.mul(0.59).add(vec3(0.087, 0.047, 0.019)), worn.mul(0.7))
        rough = rm.x.add(vein.mul(0.31)).sub(0.082).add(worn.mul(0.21))
        if (!inst) {
          // Long, differently sawn leaves on polished cabin table tops.
          const cabinet = step(p.x, -18)
            .mul(step(4.91, p.y))
            .mul(step(0.98, abs(n.y)))
            .mul(step(C.b, 0.14))
          const leaf = p.z.mul(3.45),
            cut = hash(floor(leaf).add(floor(p.y).mul(51)).add(90))
          const flame = texture(stock, vec2(p.x.mul(0.29).add(cut), p.z.mul(0.92).add(cut.mul(0.62))))
          const joint = line(abs(fract(leaf.add(0.5)).sub(0.5)), float(0.004))
          col = mix(
            col,
            col.mul(flame.r.mul(1.23).add(0.33)).mul(cut.mul(0.24).add(0.9)).mul(joint.mul(-0.48).add(1)),
            cabinet
          )
          rough = mix(rough, float(0.24).add(flame.b.mul(0.18)), cabinet)
        }
        bump = polished.r
          .mul(0.00048)
          .add(heart.r.mul(0.00024))
          .add(timber.g.mul(0.0012))
          .add(finishAt.g.mul(0.00041))
        if (!inst) {
          // The long stock of the mess boards runs across the ship. Identify
          // the workshop finish without affecting the varnished cabin tables.
          const board = step(abs(C.b.sub(0.089)), 0.0002).mul(step(abs(sky.sub(0.08)), 0.0002))
          const sawn = texture(stock, vec2(p.z.mul(0.41).add(p.y.mul(0.36)), p.x.mul(1.38)))
          col = mix(col, C.mul(sawn.r.mul(1.6).add(0.2)).mul(finishAt.r.mul(0.45).add(0.74)), board)
          rough = mix(rough, rm.x.add(sawn.b.sub(0.5).mul(0.24)), board)
          bump = mix(bump, sawn.g.mul(0.0021).add(finishAt.g.mul(0.00036)), board)
        }
        if (inst) {
          // Dry, faded cooperage. Keep the grain along the cask axis on the
          // staves and across the boards on the heads. Preserve pitch seams.
          const cask = step(shp.y, -3).mul(step(0.19, C.r)).mul(step(C.r, 0.36))
          const side = cask.mul(smoothstep(0.78, 0.42, abs(n.y)))
          const fibre = texture(stock, vec2(p.y.mul(0.55).add(gl.y.mul(9)), p.x.mul(1.23).add(p.z.mul(1.62))))
          const silver = fibre.r.mul(0.52).add(0.74)
          col = mix(col, col.mul(vec3(1.09, 1.29, 1.53)).mul(mix(1, silver, side)), cask)
          // A plug is split timber. Fade the uniform red on the inset ends.
          const plug = step(shp.y, -3).mul(step(abs(C.r.sub(0.129)), 0.002))
          col = mix(col, vec3(0.172, 0.114, 0.072).mul(silver).mul(gl.y.mul(6).add(0.68)), plug)
          rough = mix(rough, float(0.6).add(fibre.b.mul(0.21)), cask.max(plug))
          bump = bump.add(fibre.g.mul(side).mul(0.0011))
        }
        finishProfile = mix(finishProfile, profile('varnish'), step(shp.x, -18).mul(step(2.85, shp.y)))
        if (inst) finishProfile = mix(finishProfile, profile('barrel'), step(shp.y, -3))
        const pore = timber.g.sub(0.5).mul(0.62).add(polished.r.sub(0.5).mul(0.34)).clamp(-0.29, 0.29)
        col = col.mul(pore.add(1))
        rough = rough.sub(pore.mul(0.46)).sub(worn.mul(0.072))
        bump = bump.add(pore.mul(0.0012))
      } else if (cls === 'metal') {
        finishProfile = mix(finishProfile, profile('brass'), step(C.b.mul(1.8), C.r).mul(step(0.19, C.r)))
        const scale = finishAt.r.mul(0.68).add(t2.y.mul(0.32))
        const oxide = smoothstep(0.69, 0.85, scale)
        col = mix(C.mul(scale.mul(1.25).add(0.41)), vec3(0.105, 0.043, 0.018), oxide.mul(0.73))
        rough = rm.x.add(scale.sub(0.53).mul(0.72)).add(oxide.mul(0.23))
        const burnish = smoothstep(0.38, 0.79, finishAt.g.mul(0.64).add(t2.z.mul(0.36)))
        const hold = step(shp.y, -2)
        rough = rough.sub(burnish.mul(0.148)).add(hold.mul(0.052))
        col = col.mul(burnish.mul(0.24).add(0.901))
        metal = metal.mul(oxide.oneMinus())
        const hearth = vec3(shp.x.sub(turnRange - 16.9), shp.y.sub(4.37 + riseRange), shp.z)
        const soot = smoothstep(1.91, 0.42, dot(hearth, hearth)).mul(smoothstep(0.18, 0.71, t2.x))
        col = col.mul(soot.mul(-0.63).add(1))
        const pits = smoothstep(0.62, 0.82, t2.z).mul(oxide.mul(0.78).add(0.18))
        rough = rough.sub(burnish.mul(0.094)).add(pits.mul(0.32)).add(soot.mul(0.22))
        bump = finishAt.g.mul(0.00065).sub(pits.mul(0.0012))
        if (inst) {
          // Gun-local casting scale and rubbed ridges stay on the gun during recoil.
          // The hoops also have a near-neutral base. Exclude the hold
          // from gun blacking and keep the oxidised bands matte.
          const casting = step(C.r, 0.095)
            .mul(step(abs(C.r.sub(C.g)), 0.015))
            .mul(hold.oneMinus())
          const band = hold.mul(step(abs(C.r.sub(0.05)), 0.003))
          const ash = finishAt.g.mul(0.39).add(gl.y.mul(3.6)).add(0.62)
          col = mix(col, mix(vec3(0.138, 0.123, 0.104), vec3(0.185, 0.092, 0.039), oxide).mul(ash), band)
          rough = mix(rough, burnish.mul(-0.12).add(0.76), band)
          metal = mix(metal, oxide.oneMinus().mul(0.31), band)
          // Only the barrel receives the 420 mm Blender bake. Other ironwork
          // retains its existing finish, even when painted the same colour.
          const tube = step(abs(rm.x.sub(tubeFinish)), 0.0002)
          const scale = planes(maps.cast, vec2(1 / 0.42))
          const grain = mix(finishAt.b, scale.g, tube)
            .sub(0.48)
            .add(tri(p, n, 1.85).x.sub(0.5).mul(0.58))
          const pores = mix(smoothstep(0.63, 0.83, finishAt.r), scale.b, tube)
          const wear = smoothstep(0.53, 0.78, finishAt.r.add(grain.mul(0.38)))
          const edge = smoothstep(0.23, 0.9, abs(n.x))
          const rubbed = wear.mul(0.64).add(edge.mul(0.26))
          // Oiled iron reads through the specular lobe. Suppress the broad
          // timber streaks and retain small pits. Axial position is gun-local.
          const bore = L0.x.oneMinus().mul(3).clamp(0, 1)
          // Keep the blacking continuous. Limit warm oxide to pits and
          // worn corners, leaving the aperture reflection legible.
          const mottle = scale.g.sub(0.5).mul(tube)
          const rust = smoothstep(0.63, 0.84, tri(p, n, 2.6).x.add(mottle.mul(0.48)))
            .mul(tube)
            .mul(pores.mul(0.55).add(edge.mul(0.23)).add(0.22))
          const black = mix(vec3(0.014, 0.015, 0.017), vec3(0.012, 0.013, 0.015), tube)
            .mul(grain.mul(0.28).add(1))
            .mul(mottle.mul(0.51).add(1))
          const skin = mix(
            mix(black, vec3(0.069, 0.059, 0.052), rubbed.mul(0.31)),
            vec3(0.07, 0.041, 0.025),
            rust.mul(0.42)
          ).mul(bore.mul(-0.83).add(1))
          col = mix(col, skin.mul(pores.mul(-0.63).add(1)), casting)
          rough = mix(
            rough,
            grain
              .mul(0.15)
              .add(0.39)
              .sub(rubbed.mul(0.125))
              .add(pores.mul(0.16))
              .add(bore.mul(0.46))
              .add(tube.mul(0.007))
              .add(mottle.mul(0.19))
              .add(rust.mul(0.16)),
            casting
          )
          // Opt-in comparison of coatings below deck. The open decks keep the
          // standard finish. No 1805 instruction on sheen has been found.
          if (glossGuns) {
            const covered = step(shp.y.sub(sheerN(shp.x)), 7)
            rough = mix(rough, rough.sub(glossGuns).max(0.14), casting.mul(tube).mul(covered))
          }
          bump = mix(
            bump,
            mix(grain.mul(0.00072).sub(pores.mul(0.00084)), scale.r.mul(0.0034).sub(pores.mul(0.0016)), tube),
            casting
          )
          // Blacking is a dull coating over the iron. As a pure metal with a
          // near-black base the tube reflected almost nothing between highlights.
          metal = mix(metal, metal.mul(0.3), casting.mul(tube))
        }
        if (!inst) {
          // The range is blacked iron. Preserve cast texture without the
          // red oxide of the fittings or the colours of the copper vessels.
          const stove = step(max(abs(hearth.x), abs(hearth.z)), 1.31).mul(step(abs(hearth.y), 0.86))
          const blacking = stove.mul(step(C.r, 0.068))
          col = mix(
            col,
            vec3(0.034, 0.033, 0.032).mul(finishAt.r.mul(0.74).add(0.66)).mul(soot.mul(-0.41).add(1)),
            blacking
          )
          // Rubbed rims and inclined returns above the firebox catch
          // skylight. Keep vertical soot-blackened plates diffuse.
          const lipWear = normalGeometry.y.max(0).mul(soot.oneMinus()).mul(blacking)
          col = col.mul(lipWear.mul(0.42).add(1))
          rough = mix(rough, finishAt.g.mul(0.18).add(0.37).sub(lipWear.mul(0.16)), blacking)
          // Cookware on the two preparation tables (passage.js). Heat darkens
          // the bases while handling polishes the rolled rims.
          const pot = step(abs(shp.x.sub(19.255)), 0.445)
            .mul(step(abs(abs(shp.z).sub(3.067)), 0.14))
            .mul(step(4.211, shp.y))
            .mul(step(shp.y, 4.409))
          const scale = smoothstep(4.307, 4.221, shp.y).mul(pot).mul(t2.x.mul(0.44).add(0.49))
          const lip = smoothstep(0.012, 0.003, abs(shp.y.sub(4.367))).mul(pot)
          col = col.mul(scale.mul(-0.57).add(1)).mul(lip.mul(0.28).add(1))
          rough = rough.add(scale.mul(0.22)).sub(lip.mul(0.085))
          // Interior of the open pot, excluding handles and brass lip.
          const centre = vec2(shp.x.sub(19.255), abs(shp.z).sub(3.067))
          const radial = length(centre)
          const well = smoothstep(0.113, 0.102, radial)
            .mul(pot)
            .mul(smoothstep(4.365, 4.339, shp.y))
          const scour = sin(radial.mul(1940).add(t2.z.mul(6))).mul(smoothstep(0.002, 0.0002, fwidth(radial)))
          col = col.mul(well.mul(-0.49).add(1)).mul(scour.mul(well).mul(0.083).add(1))
          rough = rough.add(well.mul(0.11))
          bump = bump.add(pot.mul(t2.y).mul(0.00045)).add(well.mul(scour).mul(0.000034))
        }
      } else if (cls === 'grating') {
        const q = abs(fract(p.xz.div(0.15)).sub(0.5)),
          bar = smoothstep(0.24, 0.3, max(q.x, q.y))
        col = mix(vec3(0.006), C.mul(t2.x.mul(0.6).add(0.65)), bar)
      } else if (cls === 'glass') {
        col = vec3(0.02, 0.028, 0.032)
        rough = float(0.07)
        em = vec3(1, 0.56, 0.22).mul(U.lamps).mul(S.day.oneMinus()).mul(t1.x.mul(0.55)).mul(U.flick)
        bump = ream.mul(0.0014).add(seed.mul(0.00034))
        rough = key.mul(0.095).add(0.065)
      } else if (cls === 'lamp') {
        col = vec3(0.5, 0.45, 0.3)
        rough = float(0.15)
        em = vec3(1, 0.55, 0.2).mul(U.lamps).mul(S.day.mul(-0.6).add(1)).mul(3.25).mul(U.flick)
      } else if (cls === 'flame') em = C.mul(U.lamps).mul(U.flick).mul(9)
      else if (cls === 'pane') {
        const sight = normalize(positionWorld.sub(cameraPosition))
        const level = sight.y.add(ream).add(key.sub(0.5).mul(0.012))
        const skyLight = mix(S.hor, S.zen, smoothstep(0.01, 0.84, level)).mul(1.86)
        const water = mix(vec3(0.062, 0.161, 0.186), S.hor.mul(0.74), exp(abs(level).mul(-6)))
        col = vec3(0.016, 0.024, 0.022)
        rough = key.mul(0.08).add(0.09)
        bump = ream.mul(0.0016).add(seed.mul(0.00043))
        em = mix(water, skyLight, smoothstep(-0.012, 0.009, level))
          .mul(S.day.mul(0.96).add(0.04))
          .mul(mix(vec3(0.797, 0.942, 0.91), vec3(1, 1, 0.964), key))
          .mul(seed.oneMinus())
          .mul(t1.x.mul(0.33).add(0.81))
      } else if (cls === 'gold') {
        col = C.mul(t2.x.mul(0.5).add(0.68))
        rough = rm.x.add(t2.y.mul(0.22))
        metal = metal.mul(smoothstep(0.93, 0.85, t2.y))
      } else if (cls === 'carved') {
        const d = smoothstep(0.45, 0.8, t2.w.mul(0.5).add(t2.y.mul(0.5)))
        col = C.mul(mix(float(1.06), float(0.62), d))
        rough = rm.x.add(t2.y.mul(0.2))
      } else if (cls === 'cloth') {
        const f = nz(vec2(p.x.add(p.y).mul(0.8), p.z.add(p.y).mul(0.8)))
        const r = hash(
          floor(p.x.div(0.268))
            .add(floor(p.z.div(0.3)).mul(17))
            .add(4000)
        )
        col = C.mul(f.y.mul(0.42).add(0.76)).mul(r.mul(0.045).add(0.973))
        const thread = sin(p.x.add(p.y).mul(1030))
          .mul(sin(p.z.add(p.y).mul(990)))
          .mul(smoothstep(0.003, 0.0006, length(fwidth(p))))
        col = col.mul(thread.mul(0.21).add(1))
        // Yarn twists against the strand lay. Fade the two scales separately.
        const run = rm.x.negate().sub(1)
        const yarnUV = vec2(run.mul(1.3), rm.y.div(18.849556).add(run.mul(0.64)))
        const fuzz = texture(finish, yarnUV).r.sub(0.48)
        const wrap = rm.y.mul(3).add(run.mul(94)).add(fuzz.mul(1.8))
        const ridges = sin(wrap).mul(smoothstep(3.2, 0.7, fwidth(wrap)))
        const valley = smoothstep(0.4, 1, cos(rm.y))
        const yarn = wrap.mul(2.0).sub(run.mul(39)).add(fuzz.mul(3.4))
        const filaments = sin(yarn).mul(smoothstep(3.1, 0.68, fwidth(yarn)))
        let fibre = fuzz.mul(0.9).add(ridges.mul(0.23)).add(filaments.mul(0.17)).sub(valley.mul(0.26))
        if (maps.fitting) {
          // Resolve the smaller yarn bundles at arm's length on the P09 bight.
          const here = step(19, rm.y)
          const threadLay = rm.y.mul(5).add(run.mul(149)).add(fuzz.mul(2.9))
          const yarnLight = smoothstep(3.2, 0.72, fwidth(threadLay)).mul(sin(threadLay))
          const fleck = texture(finish, vec2(run.mul(0.45), rm.y.mul(0.36).add(run.mul(10.5)))).b
          fibre = fibre.add(here.mul(yarnLight.mul(0.32).add(fleck.sub(0.45).mul(0.89)).add(0.13)))
        }
        col = mix(col, C.mul(vec3(1.41, 1.36, 1.3)).mul(fibre.add(1).max(0.32)), laid)
        rough = mix(rough, float(0.87), laid)
        metal = mix(metal, float(0), laid)
        bump = mix(f.y.mul(0.002).add(thread.mul(0.00012)), fibre.mul(0.00125), laid)
        if (!inst) {
          // The slings are round stock. Evaluate cos(3 theta - pitch)
          // from their normals to avoid an angular UV seam.
          const sling = step(abs(C.r.sub(0.49)), 0.0004)
            .mul(step(abs(C.g.sub(0.378)), 0.0004))
            .mul(step(abs(n.y), 0.32))
            .mul(step(zz, 5.2))
            .mul(step(0.72, zz))
          const phase = p.y.mul(251)
          const lay = n.x
            .mul(n.x.mul(n.x).mul(4).sub(3))
            .mul(cos(phase))
            .add(n.z.mul(float(3).sub(n.z.mul(n.z).mul(4))).mul(sin(phase)))
          const groove = smoothstep(-0.24, 0.91, lay)
            .mul(smoothstep(1.8, 0.21, fwidth(phase)))
            .mul(sling)
          col = col.mul(groove.mul(-0.32).add(1))
          bump = bump.sub(groove.mul(0.0019))
        }
      } else if (cls === 'paint') {
        const st = nz(vec2(p.x.add(p.z).mul(0.5), p.y.mul(0.05))),
          dirt = smoothstep(0.55, 0.85, st.y.mul(0.6).add(t1.x.mul(0.4)))
        col = mix(C.mul(t2.x.mul(0.09).add(0.94)), C.mul(0.62).add(0.01), dirt.mul(0.16))
        rough = rm.x.add(t2.y.mul(0.18))
        finishProfile = mix(finishProfile, profile('whitewash'), step(0.48, min(C.r, min(C.g, C.b))))
        const tooth = timber.g.sub(0.5).mul(0.24)
        col = col.mul(tooth.add(1))
        rough = rough.sub(tooth.mul(0.48))
        bump = t2.y.mul(0.0014).add(tooth.mul(0.0017))
      } else {
        col = C.mul(t2.x.mul(0.6).add(0.68))
        rough = rm.x.add(t2.y.mul(0.16))
      }
      if (!inst && (cls === 'paint' || cls === 'wood')) {
        // Painted sides of the ship's boats. Keep the longitudinal laps on
        // the curved sheer and scuff principally the exposed land of each lap.
        const boatZone = step(0.5, p.x)
          .mul(step(p.x, 12.5))
          .mul(step(7.38, p.y))
          .mul(step(p.y, 9.4))
          .mul(step(abs(p.z), 4.24))
        // Exposed varnish catches broken highlights instead of a solid white stripe.
        if (cls === 'wood') {
          const varnish = boatZone.mul(step(C.g.mul(2.25), C.r)).mul(step(0.12, C.r))
          rough = mix(rough, max(rough, timber.b.mul(0.22).add(0.57)), varnish)
          col = col.mul(varnish.mul(0.62).add(1))
        }
        const boat = boatZone.mul(step(C.r.mul(1.24), C.g)).mul(step(0.014, C.g))
        const lift = abs(p.x.sub(7.1).div(4.8)).pow(2.2).mul(0.304)
        const lap = p.y.sub(lift).div(0.14)
        const lip = smoothstep(0.058, 0.004, abs(fract(lap).sub(0.5))).mul(
          smoothstep(0.24, 0.04, fwidth(lap))
        )
        const chips = smoothstep(0.71, 0.92, finishAt.g.mul(0.56).add(timber.b.mul(0.44)).add(lip.mul(0.19)))
        const enamel = col.mul(timber.g.mul(1.04).add(1.21)).mul(lip.mul(-0.63).add(1))
        col = mix(col, mix(enamel, vec3(0.23, 0.121, 0.046), chips.mul(0.63)), boat)
        rough = mix(rough, float(0.34).add(chips.mul(0.3)).add(timber.g.mul(0.14)), boat)
        bump = bump.sub(lip.mul(boat).mul(0.003))
      }
      if (cls === 'paint' && !inst) {
        // Keep the continuous bed under the shingle when distance removes loose chips.
        const bed = smoothstep(-5.96, -6.1, p.y).mul(smoothstep(0.58, 0.91, abs(n.y)))
        const peb = texture(shingle, p.xz.mul(1.04))
        slopes = vec3(peb.x.sub(0.5), 0, peb.y.sub(0.5)).mul(bed.mul(0.83))
        col = mix(
          col,
          vec3(0.134, 0.116, 0.098).mul(peb.z.mul(0.63).add(0.38)).mul(peb.w.mul(0.61).add(0.67)),
          bed
        )
        rough = mix(rough, float(0.89), bed)
        const canvas = step(abs(rm.x.sub(0.35)), 0.003)
          .mul(step(0.96, abs(n.y)))
          .mul(step(p.x, -19))
          .mul(step(5, zz))
        const fleck = tri(p, n, 2.8).y
        col = mix(
          col,
          col
            .mul(vec3(0.852, 0.928, 0.965))
            .add(vec3(0.024, 0.028, 0.031))
            .mul(fleck.mul(0.18).add(0.91)),
          canvas
        )
        rough = mix(rough, fleck.mul(0.135).add(0.34), canvas)
        const textile = vec2(p.z.sub(1.55).div(3.68), p.x.add(26.67).div(3.08)).add(0.5)
        const rug = canvas
          .mul(step(zz, 7.16))
          .mul(step(0, min(textile.x, textile.y)))
          .mul(step(max(textile.x, textile.y), 1))
        checkedFloor = canvas.mul(rug.oneMinus())
        const thread = texture(carpet, textile).rgb
        col = mix(col, thread.mul(0.72).add(0.019).mul(fleck.mul(0.47).add(0.79)), rug)
        rough = mix(rough, float(0.878), rug)
        bump = bump.add(fleck.mul(0.0008).mul(canvas))
      }
      if (cls === 'paint' && !inst) {
        // The export uses a common ochre for the gun decks, cockpit and cabin linings.
        const sidePlanks = step(abs(C.r.sub(0.49)), 0.002).mul(step(abs(C.g.sub(0.29)), 0.002))
        const lime = step(abs(C.r.sub(0.62)), 0.002).mul(step(abs(C.g.sub(0.57)), 0.002))
        const trim = step(abs(C.r.sub(0.52)), 0.002).mul(step(abs(C.g.sub(0.3)), 0.002))
        const cabin = step(p.x, -18.8).mul(step(4.99, zz)).mul(step(zz, 9.5))
        // Follow the underside of the lower gun deck. A horizontal cutoff
        // put a hard colour change through the raised cockpit stiles.
        const over = float(0.62)
          .add(sheerN(p.x).mul(0.913))
          .add(float(1).sub(p.z.div(7.5).pow(2)).mul(0.16))
        const orlop = step(p.x, -10.5).mul(step(p.y, over))
        // The planked counter closes the gunroom right across the centre line.
        const counter = step(p.x, -27.2).mul(step(zz, 2.92))
        const planking = max(step(1, abs(p.z)), counter)
          .mul(step(zz, 7.18))
          .mul(sidePlanks)
        const course = zz.div(0.274)
        const reveal = line(abs(fract(course).sub(0.5)), float(0.014))
        const driven = vec2(
          fract(p.x.mul(1.36)).sub(0.5).mul(0.735),
          abs(fract(course.add(0.5)).sub(0.5))
            .sub(0.31)
            .mul(0.274)
        )
        const head = line(length(driven), float(0.0068)).mul(planking)
        const halo = smoothstep(0.018, 0.005, length(driven)).mul(planking)
        const bulwark = step(7.19, zz)
          .mul(step(4.3, abs(p.z)))
          .mul(sidePlanks)
        const wash = mix(vec3(0.645, 0.574, 0.446), vec3(0.399, 0.479, 0.462), cabin)
        // Pale yellow oil paint is an interpretation. Avoid equating the
        // museum's present white coating with Victory's wartime scheme.
        const stripe = mix(
          vec3(0.665, 0.548, 0.372),
          vec3(0.674, 0.516, 0.291),
          step(2.87, zz).mul(step(zz, 5.07))
        )
        const field = zz.div(0.274),
          lumber = hash(floor(field).add(9))
        const foot = step(0.65, zz)
          .mul(step(zz, 7.19))
          .mul(
            float(1).sub(
              smoothstep(0.03, 0.22, min(abs(zz.sub(0.67)), min(abs(zz.sub(2.94)), abs(zz.sub(5.14)))))
            )
          )
        const rubbed = texture(finish, vec2(p.x.mul(0.43), field.mul(0.48))).r
        const patina = lumber.mul(0.07).add(0.91).add(rubbed.mul(0.06)).sub(foot.mul(0.24))
        bump = bump.sub(reveal.mul(planking).mul(0.002))
        col = mix(
          col,
          stripe.mul(patina).mul(t2.y.mul(0.11).add(0.92)).mul(reveal.mul(-0.65).add(1)),
          planking
        )
        col = mix(
          col,
          wash.mul(t2.y.mul(0.16).add(0.906)),
          max(lime, max(sidePlanks, trim).mul(max(cabin, orlop)))
        )
        const warm = vec3(0.573, 0.275, 0.141).mul(patina).mul(reveal.mul(-0.56).add(1))
        col = mix(col, warm, bulwark)
        const stockPaint = texture(
          stock,
          vec2(p.x.mul(0.215).add(lumber), zz.mul(0.78).add(lumber.mul(0.31)))
        )
        const rubbedThrough = smoothstep(
          0.8,
          0.95,
          stockPaint.b.mul(0.65).add(finishAt.r.mul(0.35)).add(foot.mul(0.19))
        )
        const boardMask = max(planking, bulwark)
        col = mix(
          col,
          col.mul(stockPaint.r.sub(0.5).mul(0.3).add(1)).mul(lumber.mul(0.11).add(0.942)),
          boardMask
        )
        col = mix(col, vec3(0.158, 0.082, 0.039), boardMask.mul(rubbedThrough).mul(0.4))
        col = col.mul(halo.mul(-0.09).add(1)).mul(head.mul(-0.29).add(1))
        bump = bump.add(stockPaint.g.mul(0.0013).mul(boardMask)).sub(head.mul(0.002))
        // Split leather on the fire buckets, with a fine grain under the dressing.
        const leather = step(abs(C.r.sub(0.032)), 0.0003).mul(step(abs(C.g.sub(0.023)), 0.0003))
        const hide = planes(finish, vec2(5.7, 6.3))
        const fleck = smoothstep(0.67, 0.87, hide.b.mul(0.77).add(finishAt.r.mul(0.23)))
        col = mix(col, C.mul(hide.r.mul(1.83).add(0.26)).add(vec3(0.103, 0.062, 0.028).mul(fleck)), leather)
        bump = bump.add(hide.b.mul(0.0015).mul(leather))
        rough = mix(rough, hide.r.mul(0.38).add(0.22), leather)
        rough = mix(rough, float(0.42).add(rubbedThrough.mul(0.21)), max(planking, lime))
        // Linear R/G/B = wash, raised brush marks, local roughness. Keep
        // each stroke on its timber, also on the newly fitted galley sash.
        const washMask = max(lime, max(planking, step(0.46, min(C.r, min(C.g, C.b)))))
          .mul(step(0.57, zz))
          .mul(step(zz, 7.28))
        const plane = stockUV(vec2(p.x, p.y.add(p.z)), vec2(p.z, p.x.add(p.y)))
        const brush = texture(maps.brush, plane.mul(vec2(1.14, 1.63)))
        const shadowBand = smoothstep(0.65, 0.99, abs(n.x))
        const soffit = zz.sub(float(1).sub(p.z.div(7.5).pow(2)).mul(0.16)).add(0.05)
        const bearing = smoothstep(0.087, 0.009, min(abs(soffit.sub(2.9)), abs(soffit.sub(5.1))))
        col = col.mul(bearing.mul(shadowBand).mul(transverse).mul(-0.39).add(1))
        bump = bump.add(brush.g.sub(0.52).mul(0.00069).mul(washMask))
        rough = rough.add(brush.b.sub(0.531).mul(0.84).mul(washMask))
        const chalk = brush.r.sub(0.5).mul(0.326).add(brush.g.sub(0.518).mul(0.079))
        col = col.mul(chalk.mul(washMask).add(1))
        // The food and earthenware share the same draw call as white paint.
        // Reuse the fine surface samples, with different colour and gloss
        // at a biscuit's toasted rim, the cut cheese and the hanging skins.
        const provisions = step(abs(rm.x.sub(stockFinish.rough)), 0.0003).mul(
          step(abs(sky.sub(stockFinish.sky)), 0.0003)
        )
        const skins = step(4.29, zz).mul(step(0.5, abs(p.z)))
        // The colour ratios survive the contact darkening around a foot.
        const redClay = step(abs(C.g.sub(C.r.mul(0.092 / 0.283))), 0.001)
        const chinaClay = step(abs(C.g.sub(C.r.mul(0.565 / 0.621))), 0.001)
        const clay = max(redClay, chinaClay).mul(skins.oneMinus())
        const pore = hide.g.mul(0.66).add(hide.r.mul(0.34)).sub(0.5)
        const flecks = smoothstep(0.588, 0.796, hide.b.add(finishAt.r.mul(0.15)))
        const roast = smoothstep(0.2, 0.84, abs(n.y)).mul(0.35).add(0.65)
        const grooves = sin(n.x.mul(27).add(n.z.mul(21)).add(brush.r.mul(2))).mul(0.051)
        const bodyTint = C.mul(pore.mul(0.72).add(1))
          .mul(flecks.mul(-0.27).add(1))
          .mul(mix(roast, grooves.add(0.81).add(n.y.mul(0.29)), skins))
          .mul(mix(vec3(1, 0.906, 0.841), vec3(1, 0.985, 0.96), clay))
        col = mix(col, bodyTint, provisions)
        rough = mix(
          rough,
          mix(float(0.655), float(0.244), clay).sub(skins.mul(0.23)).add(pore.mul(0.48)),
          provisions
        )
        bump = mix(bump, pore.mul(0.00093).sub(flecks.mul(0.00024)).add(brush.g.mul(0.00035)), provisions)
        const mess = step(p.x, -20.45)
          .mul(step(2.84, zz))
          .mul(step(zz, 5.02))
          .mul(max(trim, lime))
          .mul(step(abs(n.y), 0.62))
        col = mix(
          col,
          mix(vec3(0.198, 0.079, 0.031), vec3(0.058, 0.021, 0.011), trim).mul(t1.y.mul(0.4).add(0.85)),
          mess
        )
        // Desaturate the lamp cast on lead-grey joinery without changing whites.
        const joinery = orlop
          .mul(step(-1.66, p.y))
          .mul(step(0.029, C.b.sub(C.r)))
          .mul(step(0.22, C.b))
        col = mix(col, col.mul(vec3(0.63, 0.916, 1.28)), joinery)
        const wear = step(p.y, -5.82)
        col = mix(col, col.mul(t2.x.add(0.48)), wear)
      }
      if (cls === 'paint' || cls === 'carved' || cls === 'gold' || cls === 'cloth') {
        const fabric = cls === 'cloth'
        const tooth = finishAt.r.sub(0.5)
        const brush = fabric ? tooth : timber.r.sub(0.5)
        const dirt = smoothstep(0.59, 0.86, finishAt.b.mul(0.68).add(t1.x.mul(0.32)))
        // Oil paint hides the grain. Its wear is a few small chips, not a wash.
        const solid = cls === 'paint'
        const loss = solid
          ? smoothstep(0.84, 0.93, finishAt.r.add(dirt.mul(0.04)).add(brush.mul(0.07)))
          : smoothstep(0.78, 0.92, finishAt.r.add(dirt.mul(0.085)))
        col = col
          .mul(
            brush
              .mul(solid ? 0.24 : 0.47)
              .add(tooth.mul(solid ? 0.13 : 0.23))
              .add(1)
          )
          .mul(dirt.mul(solid ? -0.15 : -0.235).add(1))
        if (!fabric) col = mix(col, vec3(0.153, 0.087, 0.036), loss.mul(solid ? 0.42 : 0.62))
        if (solid && !inst) {
          // Sheltered cabin trim. Retain brush relief but reduce grey mottling
          // on the painted overhead and casings in the after cabin.
          const casing = smoothstep(-20, -22, p.x)
            .mul(step(6.69, zz))
            .mul(step(zz, 7.26))
            .mul(step(0.36, C.r))
            .mul(step(0.37, C.b))
            .mul(step(0.4, C.g))
          col = mix(col, mix(C, col, 0.37), casing.mul(0.83))
        }
        rough = rough.add(tooth.mul(0.39)).add(dirt.mul(0.14)).sub(0.044)
        bump = (bump || float(0)).add(finishAt.g.mul(0.00063)).add(brush.mul(0.00088))
      }
      if (cls === 'hull') {
        // Moving contact and a wider, dull salt band on the planks above it.
        const station = shp.x.add(30).div(3).clamp(0, 19.999)
        const ends = mix(stains.element(int(station)), stains.element(int(station).add(1)), fract(station))
        const mark = mix(ends.x, ends.y, smoothstep(-0.35, 0.35, shp.z))
        const line = shp.y.sub(mark).add(t2.y.sub(0.5).mul(0.32))
        const drain = smoothstep(
          0.66,
          0.96,
          t1.g.mul(0.81).add(sin(shp.x.mul(38).add(t2.x.mul(2))).mul(0.19))
        )
        const wet = smoothstep(0.32, -0.12, line.sub(drain.mul(0.42)))
        const salt = smoothstep(0.3, 0.66, line)
          .mul(smoothstep(1.54, 0.64, line))
          .mul(t1.r)
        col = col.mul(wet.mul(-0.31).add(1)).add(vec3(0.037, 0.034, 0.029).mul(salt))
        rough = rough.mul(wet.mul(-0.54).add(1)).add(salt.mul(0.16))
      }
      if (['wood', 'deck', 'metal', 'glass', 'paint', 'pane'].includes(cls)) {
        const exposure = smoothstep(7.1, 8.4, shp.y).max(smoothstep(5.9, 7.6, abs(shp.z)))
        let film = U.wet
          .mul(exposure)
          .mul(smoothstep(0.18, 0.68, t1.g))
          .toVar()
        if (cls === 'deck') {
          const wash = deckWash(shp, shp.y.sub(sheerN(shp.x)), T, t2.x).mul(step(0.6, n.y))
          const pool = wash.g
          col = mix(col, vec3(0.025, 0.072, 0.089), pool.mul(0.67)).add(
            vec3(0.27, 0.33, 0.35).mul(wash.b).mul(0.56)
          )
          film = film.max(wash.r)
          rough = rough.mul(pool.mul(-0.73).add(1))
          // A thin film migrates down the camber into the waterways.
          const edge = smoothstep(3.8, 7.1, abs(shp.z))
          const rivulet = sin(abs(shp.z).mul(9).sub(T.mul(3.3)).add(t2.y.mul(6)).add(shp.x.mul(0.7)))
            .mul(0.5)
            .add(0.5)
          film = film
            .add(
              U.wet
                .mul(exposure)
                .mul(edge)
                .mul(smoothstep(0.48, 0.96, rivulet))
                .mul(0.43)
            )
            .min(1)
        }
        col = col.mul(film.mul(cls === 'wood' || cls === 'deck' ? -0.31 : -0.12).add(1))
        rough = rough.mul(film.mul(-0.53).add(1))
      }
      if (inst && cls === 'wood') {
        // Ochre-painted trucks and cheeks. Masks use the authored pattern colours
        // and local coordinates so a rolling ship does not slide across the stain.
        const value = C.r.div(carriageOchre[0])
        const cheek = step(0.85, value)
          .mul(step(value, 1.1))
          .mul(step(abs(C.g.sub(value.mul(carriageOchre[1]))), 0.003))
        const truck = step(abs(C.r.sub(0.128)), 0.003)
          .add(step(abs(C.r.sub(0.165)), 0.002))
          .mul(step(0.404, abs(p.z)))
          .mul(step(p.y, -0.63))
        finishProfile = mix(mix(finishProfile, profile('gunStock'), cheek), profile('truck'), truck)
        const abrasion = smoothstep(0.32, 0.77, finishAt.r.add(timber.g.mul(0.26)))
        const lower = smoothstep(-0.42, -0.86, p.y)
        const strokes = grain(p.x, p.y.add(p.z.mul(0.21)))
        // Exposed edges pick up polish. Abrasion and grain break up the paint.
        const rounded = smoothstep(0.997, 0.8, max(abs(n.x), max(abs(n.y), abs(n.z))))
        const wear = rounded.mul(abrasion).mul(cheek)
        // Resolve the coat and the exposed timber separately. Offset the
        // two cheeks so their scratches don't run through the carriage.
        const film = texture(
          maps.brush,
          vec2(p.x.mul(1.13).add(p.z.mul(0.36)), p.y.add(p.z.mul(0.78)).mul(1.53))
        )
        const oakFace = texture(maps.detail, vec2(p.y.add(p.z), p.x).div(1.83))
        const pores = oakFace.b.sub(0.5)
        const thin = smoothstep(0.38, 0.165, film.r).mul(lower.mul(0.38).add(rounded.mul(0.52)).add(0.34))
        const pigment = vec3(0.478, 0.234, 0.061)
          .mul(value)
          .mul(timber.g.mul(0.12).add(0.93))
          .mul(strokes.mul(0.08).add(0.98))
          .mul(pores.mul(0.3).add(1))
          .mul(film.r.sub(0.5).mul(0.56).add(1))
        const chips = smoothstep(0.51, 0.76, abrasion.mul(0.42).add(pores.mul(0.8)).add(rounded.mul(0.33)))
        const chipped = mix(
          pigment,
          vec3(0.209, 0.11, 0.047),
          abrasion.mul(lower).mul(0.41).max(chips).max(thin.min(1))
        )
        col = mix(col, chipped.mul(lower.mul(-0.24).add(1)), cheek).mul(wear.mul(0.38).add(1))
        const dx = min(abs(p.x.add(0.055)), abs(p.x.sub(1.24)))
        const radial = length(vec2(dx, p.y.add(select(p.x.lessThan(0.6), 0.915, 0.889))))
        const growth = sin(radial.mul(218).add(timber.r.mul(12)))
        col = mix(
          col,
          C.mul(vec3(0.96, 1.16, 1.42))
            .mul(timber.g.mul(0.65).add(0.58))
            .mul(growth.mul(0.106).add(0.95)),
          truck
        )
        rough = mix(rough, abrasion.mul(0.16).add(mix(float(0.44), float(0.52), cheek)), max(cheek, truck))
          .sub(wear.mul(0.22))
          .add(oakFace.a.sub(0.53).mul(0.24).mul(cheek))
          .add(film.b.sub(0.55).mul(0.8).mul(cheek))
        bump = mix(
          bump,
          timber.r
            .mul(0.00078)
            .add(pores.mul(0.0012).mul(cheek))
            .add(growth.mul(0.00021).mul(truck))
            .add(film.g.sub(0.52).mul(0.00094).sub(thin.mul(0.00035)).mul(cheek)),
          max(cheek, truck)
        )
      }
      if (cls === 'cloth') finishProfile = mix(finishProfile, profile('wool'), step(C.g, 0.07))
      if (!em && cls !== 'pane') {
        const grainSample = ['wood', 'paint', 'deck', 'hull'].includes(cls) ? timber.g : t2.y
        const pores = grainSample.sub(0.5).mul(finishProfile.y)
        col = col.mul(pores.add(1))
        rough = mix(rough, finishProfile.x, 0.23).sub(pores.mul(0.54))
        if (bump) bump = bump.mul(finishProfile.z)
      }
      // These two finishes share existing draw batches. Glazed china
      // should not inherit oak pores, nor white damask the wool mottling.
      if (!inst && (cls === 'paint' || cls === 'cloth')) {
        const china = cls === 'paint'
        const surface = profile(china ? 'porcelain' : 'damask')
        const match = step(abs(rm.x.sub(surface.x)), 0.0002)
        finishProfile = mix(finishProfile, surface, match)
        col = mix(col, mix(C, col, china ? 0.048 : 0.28), match)
        rough = mix(rough, surface.x, match)
        bump = mix(bump, bump.mul(surface.z), match)
      }
      if (cls === 'cloth' && !inst) {
        // A light sailcloth panel scatters more softly than a dark wool
        // blanket. Preserve the yarn relief and leave laid rope alone.
        const linen = laid.oneMinus().mul(step(0.295, C.g)).mul(step(0.167, C.b))
        col = mix(col, mix(col, C, 0.37).mul(1.17), linen)
        bump = bump.mul(linen.mul(-0.23).add(1))
        // Lambskin gun sponges share the cloth draw but have a matted pile.
        const wool = step(C.sub(vec3(0.56, 0.49, 0.36)).length(), 0.003).mul(step(0.949, rm.x))
        const lockUV = vec2(shp.x.add(shp.z.mul(0.79)), shp.y.add(shp.z.mul(0.47)))
        const locks = texture(maps.brush, lockUV.mul(7.3))
        const tuft = locks.r.sub(0.5).mul(1.38).add(locks.g.sub(0.5).mul(0.65))
        col = mix(col, C.mul(vec3(0.86, 0.84, 0.8)).mul(tuft.add(0.93).clamp(0.42, 1.38)), wool)
        bump = mix(bump, bump.mul(0.31).add(tuft.mul(0.0031)), wool)
      }
      if (checkedFloor) {
        // Clear dressing over painted canvas. Keep the raking window reflection
        // continuous rather than cutting holes in it with the oak pore field.
        rough = mix(rough, finishAt.g.mul(0.055).add(0.485), checkedFloor)
        bump = bump.mul(checkedFloor.mul(-0.87).add(1))
        col = mix(col, mix(col, C.mul(vec3(0.956, 0.978, 1.0)), 0.53), checkedFloor)
        // Upholstery shares the trim batch, but only needs light hide grain.
        const surface = profile('seatHide')
        const soft = step(abs(rm.x.sub(surface.x)), 0.0002)
        col = mix(col, C.mul(finishAt.r.mul(0.28).add(0.86)), soft)
        rough = mix(rough, surface.x.add(finishAt.b.sub(0.5).mul(0.11)), soft)
        bump = mix(bump, finishAt.g.mul(0.00036), soft)
        finishProfile = mix(finishProfile, surface, soft)
      }
      if (cls === 'paint' && !inst) {
        const bulkhead = step(shp.x, -20)
          .mul(step(2.86, zz))
          .mul(step(zz, 5.02))
          .mul(step(abs(n.y), 0.62))
          .mul(step(abs(C.r.sub(0.62)), 0.002).max(step(abs(C.r.sub(0.52)), 0.002)))
        rough = mix(rough, rough.mul(0.12).add(0.437), bulkhead)
        bump = bump.mul(bulkhead.mul(-0.82).add(1))
      }
      // The trial atlas is unique to the assembled P09 gun. Its UVs identify
      // both sides of every piece, so shadow under a washer stays on the cheek.
      const fitted = inst === 2 ? texture(maps.fitting, attribute('fitting', 'vec2')) : null
      if (fitted) {
        const cavity = fitted.r.sqrt()
        const cloud = fitted.g.sub(0.5).mul(0.68)
        const tooth = fitted.b.sub(0.5)
        const polished = smoothstep(0.38, 0.86, fitted.g.add(tooth.mul(0.55)))
        if (cls === 'metal') {
          const tube = step(abs(rm.x.sub(tubeFinish)), 0.0002)
          const band = step(abs(rm.x.sub(0.29)), 0.001)
          const lip = smoothstep(0.14, 0.78, abs(n.x)).mul(band)
          const high = polished.mul(0.68).add(lip.mul(0.32))
          const blacking = mix(vec3(0.013, 0.014, 0.016), vec3(0.062, 0.061, 0.057), high)
          col = mix(col.mul(2.2), blacking.mul(sq(L0.x)), tube.add(band))
          metal = metal.mul(0.85)
          rough = rough.mul(0.46).add(0.24).sub(high.mul(0.165)).add(tooth.mul(0.17))
          bump = bump.mul(1.42).add(tooth.mul(0.00165)).add(cloud.mul(0.00086))
        } else {
          const joint = smoothstep(0.009, 0.001, abs(p.y.add(0.52))).mul(step(0, p.x))
          const heel = smoothstep(-0.38, -0.89, p.y)
          const abrasion = smoothstep(0.7, 0.92, fitted.g.add(tooth.mul(0.57)))
          const edge = smoothstep(0.985, 0.81, max(abs(n.x), max(abs(n.y), abs(n.z))))
          const rubbed = abrasion.mul(heel.mul(0.48).add(0.24)).add(edge.mul(0.39))
          // Pigment covers the long grain on the cheeks. Expose oak only
          // at worn edges, leaving the end of the axles and the trucks bare.
          const painted = step(0.43, C.r)
          const film = mix(col, vec3(0.56, 0.253, 0.041).mul(C.r.div(0.492)), painted.mul(0.69))
          bump = bump.mul(painted.mul(-0.58).add(1))
          col = mix(film, vec3(0.22, 0.098, 0.031), rubbed).mul(joint.mul(-0.7).add(1))
          // Signed distance to the stepped top, lower arris and end of the cheek.
          // Break the ochre in short chips rather than outlining the whole timber.
          const cheek = smoothstep(0.383, 0.402, abs(p.z)).mul(step(0.43, C.r))
          const stair = step(0, p.x).add(step(0.35, p.x)).add(step(0.68, p.x)).add(step(0.97, p.x))
          const top = stair.mul(0.108).sub(0.516)
          const edgeDist = min(abs(p.y.sub(top)), min(abs(p.y.add(0.835)), abs(p.x.add(0.38))))
          const broken = smoothstep(0.023, 0.003, edgeDist.add(tooth.mul(0.027)))
            .mul(cheek)
            .mul(smoothstep(0.26, 0.68, fitted.g.add(tooth)))
          const rub = mix(vec3(0.16, 0.063, 0.02), vec3(0.67, 0.4, 0.18), polished)
          col = mix(col, rub, broken)
          // Soft contact with the section of the bight that moves rigidly
          // with each cheek. Never bake the changing run to the ship's side.
          const slack = step(0, p.z).mul(0.111).sub(0.029)
          const q = vec3(p.x, p.y, abs(p.z))
          const gap = (a, b) => {
            const ab = b.sub(a)
            const u = dot(q.sub(a), ab).div(dot(ab, ab)).clamp(0, 1)
            return length(q.sub(a).sub(ab.mul(u)))
          }
          const bend = vec3(
            slack.mul(-0.22).sub(0.383),
            slack.negate().sub(0.728),
            slack.mul(0.28).add(0.421)
          )
          const loop = vec3(-0.239, slack.mul(-0.74).sub(0.619), slack.mul(0.28).add(0.476))
          const rise = vec3(0.07, -0.32, 0.466)
          const distToLine = min(gap(bend, loop), min(gap(loop, rise), gap(rise, vec3(0.38, -0.247, 0.412))))
          const shade = smoothstep(0.155, 0.03, distToLine).mul(0.74)
          col = col.mul(shade.oneMinus())
          rough = rough.sub(broken.mul(0.16)).sub(painted.mul(0.05))
          rough = rough.sub(polished.mul(0.09))
          bump = bump.add(tooth.mul(0.00066)).sub(joint.mul(0.002))
        }
        col = col.mul(cloud.mul(0.43).add(tooth.mul(0.36)).add(1)).mul(cavity.mul(0.85).add(0.15))
        rough = rough.add(cavity.oneMinus().mul(0.32))
      }
      m.colorNode = col
      m.roughnessNode = clamp(rough, 0.05, 1)
      m.metalnessNode = metal
      const out_ = ['hull', 'copper', 'carved'].includes(cls),
        back = ['deck', 'paint', 'wood'].includes(cls) && !inst,
        sk = back ? select(faceDirection.lessThan(0), min(sky.mul(0.1), 0.05), sky) : sky
      m.aoNode = clamp(sk.mul(1.08), 0, 1)
      if (!out_ && cls !== 'pane')
        m.metalnessNode = float(metal).mul(smoothstep(0.0, 0.45, sk).mul(0.85).add(0.15))
      const w0 = LAMPC.mul(lampK)
      const floorRay = cls === 'deck' ? normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp)) : null

      const normalShip = normalize(W.shipInv.mul(vec4(normalWorld, 0)).xyz)
      const rel = shp.y.sub(sheerN(shp.x))
      // Work in deck height, including the transverse crown. At the
      // centreline the lower overhead was sampling the staggered row above.
      const storey = rel.sub(float(1).sub(shp.z.div(7.5).pow(2)).mul(0.16))
      // Sample the room on the visible side of the slab. Coplanar planks
      // cross the nominal deck by millimetres along the cambered mesh.
      const room = storey.add(normalShip.y.mul(0.09))
      const stagger = step(2.9, room).mul(step(room, 5.1)).mul(1.7)
      const dx = abs(fract(shp.x.add(24.2).sub(stagger).div(3.4).add(0.5)).sub(0.5)).mul(3.4)
      const ports = smoothstep(2.2, 6.6, abs(shp.z))
      const windows = smoothstep(-21, -30, shp.x).mul(smoothstep(2.6, 3.6, rel))
      const field = irradiance(maps.field, shp, normalShip)

      const diffuse = field.x.mul(3.05).add(field.w.mul(1.52)).min(0.65)

      const open = field.y.mul(0.61).add(0.39)
      // Only the exterior and lamps/glass retain their original survey light.
      // Covered surfaces receive the measured directional field at the BRDF.
      const light = w0.mul(lamp).mul(out_ ? 0.8 : 0.69)
      m.emissiveNode = em ? em.add(C.mul(light)) : out_ ? col.mul(light) : vec3(0)
      if (cls === 'metal' || cls === 'gold')
        m.emissiveNode = col.mul(light.add(w0.mul(field.z.mul(0.32)))).mul(open)
      if (cls === 'hull' || cls === 'carved') {
        // Sky reflected off the water lifts downward facing edges.
        const lift = normalShip.y
          .negate()
          .max(0)
          .mul(0.44)
          .add(0.25)
          .mul(smoothstep(13, 0, shp.y))
          .mul(
            sin(shp.x.mul(1.47).add(shp.y.mul(0.8)).sub(T.mul(1.72)))
              .mul(0.17)
              .add(1)
          )
        m.emissiveNode = m.emissiveNode.add(
          col
            .mul(S.hor)
            .mul(lift)
            .mul(vec3(0.84, 0.937, 0.98))
            .add(
              col
                .mul(vec3(0.235, 0.146, 0.073))
                .mul(S.day)
                .mul(smoothstep(-0.054, 0.035, S.sun.y))
                .mul(smoothstep(1, 5, shp.y))
            )
        )
      }
      if (cls === 'carved' || cls === 'gold') {
        // Soft reflected water light on the mouldings under the sills.
        const ends = smoothstep(29.6, 31.7, abs(shp.x)).mul(smoothstep(13.8, 12, shp.y))
        const bounce = normalShip.x.abs().mul(0.36).add(normalShip.y.negate().max(0).mul(0.47)).add(0.215)
        m.emissiveNode = m.emissiveNode.add(
          C.mul(vec3(0.226, 0.197, 0.159))
            .mul(ends)
            .mul(bounce)
            .mul(S.day)
            .mul(smoothstep(-0.054, 0.035, S.sun.y))
        )
      }
      if (['wood', 'paint', 'metal', 'deck', 'cloth'].includes(cls)) {
        // Open sky bounce in shade along the bulwarks, plus the paired helm lanterns.
        const spill = exp(abs(shp.x.add(31.1)).mul(-0.52))
          .mul(smoothstep(3.7, 4.61, rel))
          .mul(smoothstep(10, 9, rel))
          .mul(S.day)
          .mul(0.23)
        const skids = smoothstep(1, 2, shp.x)
          .mul(smoothstep(12.4, 11.4, shp.x))
          .mul(smoothstep(4.5, 4, abs(shp.z)))
          .mul(smoothstep(9.6, 9.2, shp.y))
        // Stern window return should favour inward-facing furniture.
        // The reveal and overhead are sheltered by the thickness of the stern.
        const shelter = smoothstep(-22, -28, shp.x)
          .mul(smoothstep(9.55, 9.12, rel))
          .mul(smoothstep(6.5, 4.9, abs(shp.z)))
        const facingSky = normalShip.x.negate().max(0).mul(0.56).add(normalShip.y.max(0).mul(0.34))
        const skyFill = spill
          .add(smoothstep(7.16, 7.61, rel).mul(S.day).mul(skids.mul(0.095).add(0.084)))
          .mul(mix(1, facingSky.add(0.15), shelter))
        const delta = vec3(shp.x.add(16.39), shp.y.sub(9.43), abs(shp.z).sub(1.952))
        const local = dot(delta, delta)

        const glow = U.lamps
          .mul(U.flick)
          .mul(float(1).sub(smoothstep(0.08, 3.8, local)))
          .div(local.mul(4.5).add(0.52))
        m.emissiveNode = m.emissiveNode.add(
          col.mul(
            vec3(0.83, 0.91, 1)
              .mul(skyFill)
              .add(vec3(1, 0.48, 0.16).mul(glow))
          )
        )
      }

      if (cls === 'cloth') {
        // Soft edge scatter along folds and the shoulders of dark wool.
        const grazing = pow(
          abs(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))))
            .oneMinus()
            .max(0),
          3
        )
        m.emissiveNode = m.emissiveNode.add(
          col
            .max(vec3(0.027, 0.029, 0.043))
            .sqrt()
            .mul(grazing)
            .mul(mix(1, 0.28, step(C.g, 0.07)))
            .mul(laid.oneMinus())
            .mul(S.day.mul(0.075).add(U.lamps.mul(0.018)))
        )
      }
      if (cls === 'paint' || cls === 'wood') {
        // Project the stern lights into the waxed floorcloth and the varnished joinery.
        const view = normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp))
        const r = normalShip.mul(dot(view, normalShip).mul(2)).sub(view)
        // Reflect a ray from the polished surface into a curved bank of lights.
        // Signed vertical distance is in ship space, including the deck sheer.
        const stroke = finishAt.g.sub(0.5)
        const tier = step(5.02, rel).add(step(7.21, rel))
        const sightX = tier.mul(-0.441).sub(31.518)
        const sightY = vec3(6.424, 8.569, 10.601)
        const cy = mix(sightY.x, mix(sightY.y, sightY.z, step(1.5, tier)), step(0.5, tier))
        const spacing = mix(1.205, mix(1.193, 1.111, step(1.5, tier)), step(0.5, tier))
        const curvature = mix(0.0163, 0.0197, tier.mul(0.5))
        const first = shp.x.sub(sightX).max(0).div(r.x.negate().max(0.18))
        const outerZ = shp.z.add(r.z.mul(first)).clamp(-5.2, 5.2)
        const travel = shp.x
          .sub(sightX)
          .sub(outerZ.mul(outerZ).mul(curvature))
          .max(0)
          .div(r.x.negate().max(0.18))
        const grain = stroke.mul(0.036).add(t2.r.sub(0.5).mul(0.018))
        const through = shp.z.add(r.z.mul(travel)).add(grain)
        const dh = shp.y
          .add(r.y.mul(travel))
          .sub(cy)
          .add(through.mul(through).mul(0.002))
          .add(grain.mul(1.27))
        const bias = rough.mul(0.207).add(travel.mul(0.012)).add(0.003)
        const u = fract(through.div(spacing).add(0.5)).sub(0.5).mul(spacing)
        const aperture = smoothstep(bias.add(0.371), float(0.371).sub(bias), abs(u))
          .mul(smoothstep(bias.add(0.53), float(0.53).sub(bias), abs(dh)))
          .mul(smoothstep(5.36, 4.85, abs(through)))
        const bars = smoothstep(0.009, 0.066, abs(fract(u.mul(4.12)).sub(0.5)).mul(0.24)).mul(
          smoothstep(0.008, 0.065, abs(fract(dh.mul(3.86)).sub(0.5)).mul(0.26))
        )
        const aft = smoothstep(-22, -25, shp.x)
          .mul(smoothstep(-32, -30, shp.x))
          .mul(step(2.89, rel))
          .mul(step(rel, 9.43))
        const polish = smoothstep(0.56, 0.21, rough)
        const fresnel = pow(abs(dot(normalShip, view)).oneMinus().max(0), 4)
        const glint = aperture
          .mul(smoothstep(-0.21, -0.73, r.x))
          .mul(mix(0.48, 1, bars))
          .mul(fresnel.mul(1.28).add(0.21))
        const glimmer = smoothstep(0.34, 0.048, abs(r.y.sub(0.22).add(grain)))
          .mul(ports.mul(0.082).add(aft.mul(0.078)))
          .mul(smoothstep(0.8, 0.15, abs(view.y)))
        const shine = glint
          .mul(aft)
          .mul(cls === 'wood' ? 0.58 : 0.39)
          .add(glimmer)
          .mul(polish)
          .mul(S.day)
        m.emissiveNode = m.emissiveNode.add(vec3(0.69, 0.83, 1).mul(shine))
      }
      if (cls === 'deck') {
        // Broaden the port reflections on scuffed and less polished boards.
        const ray = floorRay
        // The film is thinnest across raised grain. At oblique angles
        // even a dry board picks up the bright strip beyond a gun port.
        const fresnel = ray.y.abs().oneMinus().clamp(0, 1).pow(4)
        const glint = abs(ray.z).mul(0.72).add(0.28).mul(fresnel.mul(1.85).add(0.36))

        const narrowing = abs(shp.x).sub(7).max(0).pow(2).mul(0.007)
        const distance = float(7.18).sub(narrowing).sub(abs(shp.z)).max(0).div(abs(ray.z).max(0.12))
        // Use the actual board slopes. A polished patch cannot reflect an
        // entire port through the solid mass of a gun.
        const tilt = slopes.z.mul(0.84).add(t2.x.sub(0.5).mul(0.29))
        const projected = shp.x.sub(ray.x.mul(distance)).add(tilt.mul(1.5)).add(slopes.x.mul(distance))
        const error = abs(fract(projected.add(24.2).sub(stagger).div(3.4).add(0.5)).sub(0.5))
        // Project the reflection onto the aperture in metres. Break up its
        // rim with the scanned deck normal and vary width with roughness.
        const height = distance.mul(ray.y.add(tilt.mul(0.67)))
        const blur = rough.mul(0.65)
        const barrel = smoothstep(0.096, 0.024, error).mul(smoothstep(0.39, 0.11, abs(height.sub(1.08))))
        const cone = smoothstep(0.31, 0.065, error)
          .mul(barrel.mul(-0.67).add(1))
          .mul(smoothstep(0.105, 0.28, abs(ray.z)))
          .mul(smoothstep(11, 6, distance))
          .mul(smoothstep(25, 20, abs(projected)))
          .mul(smoothstep(0.62, 0.12, abs(height.sub(1.05)).sub(blur)))
          .mul(smoothstep(0.28, 0.9, abs(shp.z)))
          .mul(step(ray.z.mul(shp.z), 0))
          .mul(step(0.45, rel))
          .mul(step(rel, 7.19))
          .mul(U.ports)
          .mul(step(shp.x, 23))
          .mul(step(-25, shp.x))
        const spill = glint
          .mul(smoothstep(0.735, 0.295, rough))
          .mul(cone)
          .mul(S.day)
          .mul(open)
          .mul(step(0.55, normalShip.y))
          .mul(diffuse.add(0.42))
        // Sky reflected along the aisle grazes the long grain even
        // when the eye direction misses the centre of the port.
        const grazing = smoothstep(0.46, 0.085, abs(ray.y.add(slopes.z.mul(0.4))))
          .mul(smoothstep(0.71, 0.29, rough))
          .mul(S.day)
          .mul(U.ports)
          .mul(open)
          .mul(step(0.55, normalShip.y))
          .mul(step(0.45, rel))
          .mul(step(rel, 7.19))
          .mul(smoothstep(1.5, 3.5, abs(shp.z)))
          .mul(smoothstep(-18, -14, shp.x))
        const cadence = smoothstep(1.67, 0.28, dx).mul(0.37).add(0.63)
        // Suppress the secondary lobe inboard of the screens. Keep enough
        // variation in the timber that the aisle does not read as wet.
        const exposed = smoothstep(-20, -15, shp.x).mul(smoothstep(23, 17, shp.x))
        const scatter = t2.x.mul(0.61).add(0.56).mul(exposed)
        m.emissiveNode = m.emissiveNode.add(
          vec3(0.35, 0.467, 0.57)
            .mul(spill.mul(0.83).add(grazing.mul(cadence).mul(0.165)))
            .mul(scatter)
        )
      }
      if (cls === 'glass' && !inst) {
        // Angle-dependent sky and sea reflections in the slightly rippled stern lights.
        const eye = normalize(cameraPosition.sub(positionWorld))
        const incidence = dot(normalWorld, eye)
        const r = normalWorld.mul(incidence.mul(2)).sub(eye)
        const waviness = t1.x.sub(0.5).mul(0.052).add(t2.y.sub(0.5).mul(0.017))
        const band = r.y.add(waviness).add(ream).add(key.sub(0.5).mul(0.019))
        const fresnel = pow(abs(incidence).oneMinus().max(0), 4).mul(0.71).add(0.066)
        const sea = vec3(0.045, 0.097, 0.119)
        const skyTint = mix(S.hor, S.zen, smoothstep(0.0, 0.84, band)).mul(vec3(0.83, 1, 0.98))
        const mirror = mix(sea, skyTint, smoothstep(-0.035, 0.018, band))
        // Individual panes deviate slightly from the curved sash plane.
        const stern = smoothstep(-29, -31.5, shp.x)
        const reflectedBand = band.add(stern.mul(key.sub(0.5)).mul(0.095))
        const rim = pow(abs(reflectedBand).mul(4).add(1), -3).mul(0.06)
        m.emissiveNode = m.emissiveNode.add(
          mirror
            .mul(
              fresnel
                .add(rim)
                .add(seed)
                .mul(key.sub(0.5).mul(stern.mul(0.48).add(0.28)).add(1.02))
            )
            .mul(S.day)
            .mul(mix(0.45, 1, step(shp.x, -26)))
        )
      }
      if (cls === 'metal' || cls === 'gold') {
        const view = normalize(cameraPosition.sub(positionWorld))
        const rim = pow(dot(normalWorld, view).abs().oneMinus().max(0), 2)
        const strip = pow(normalShip.y.mul(0.5).add(0.5), 5)
        const fill = vec3(0.53, 0.72, 0.96)
          .mul(S.day.mul(0.067).add(0.006))
          .mul(smoothstep(-1.4, 0.5, shp.y).mul(0.84).add(0.16))
          .add(LAMPC.mul(lampK).mul(field.z).mul(0.024))
        m.emissiveNode = m.emissiveNode.mul(inst ? 0.39 : 0.47).add(
          fill
            .mul(inst ? 0.61 : 1)
            .mul(strip.add(rim.mul(0.54)))
            .mul(C.add(0.08).sqrt())
        )
      }
      if (cls === 'metal' || cls === 'gold') {
        const reflected = normalWorld
          .mul(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))).mul(2))
          .sub(normalize(cameraPosition.sub(positionWorld)))
        if (cls === 'metal') {
          // Broad reflected port in black iron and a warmer, interrupted glint
          // on copper. Reflect in ship space so it rolls with the battery.
          const ray = W.shipInv.mul(vec4(reflected, 0)).xyz
          const aperture = smoothstep(0.57, 0.95, ray.z.mul(shp.z.sign())).mul(
            smoothstep(0.23, 0.035, abs(ray.y.sub(0.135)))
          )
          const band = smoothstep(1.85, 3.65, abs(shp.z))
            .mul(smoothstep(7.16, 6.29, abs(shp.z)))
            .mul(step(0.55, rel))
            .mul(step(rel, 5))
            .mul(smoothstep(-18, -16, shp.x))
            .mul(smoothstep(22.8, 21.7, shp.x))
          // Oblique reflected sky from the opposite row breaks the dark
          // breech silhouette. Use a broad lobe for rubbed blacking.
          const opposite = smoothstep(0.38, 0.86, ray.z.mul(shp.z.sign()).negate()).mul(
            smoothstep(0.31, 0.04, abs(ray.y.sub(0.11)))
          )
          const shine = aperture
            .add(opposite.mul(inst ? 0.53 : 0.12))
            .mul(band)
            .mul(inst ? 1.08 : 1.55)
            .mul(open)
            .mul(U.ports)
            .mul(S.day)
            .mul(rough.clamp(0.16, 0.85).oneMinus())
            .mul(t2.x.mul(0.64).add(0.68))
          m.emissiveNode = m.emissiveNode.add(
            C.add(0.012)
              .sqrt()
              .mul(shine)
              .mul(vec3(0.45, 0.49, 0.54))
          )
        }
        const streak = pow(abs(dot(reflected, normalize(vec3(0.54, 0.16, -0.82)))), 44)
        const sheen = pow(abs(dot(reflected, normalize(vec3(-0.27, 0.32, 0.91)))), 26)
        const stripe = smoothstep(0.23, 0.04, abs(reflected.y.sub(0.22)))
        m.emissiveNode = m.emissiveNode.add(
          C.mul(stripe.mul(0.16).add(streak.mul(0.6)).add(sheen.mul(0.46))).mul(
            LAMPC.mul(lampK)
              .mul(field.z)
              .mul(below(float(0)))
              .add(vec3(0.56, 0.68, 0.77).mul(S.day.mul(0.32)))
          )
        )
      }
      if (!inst && !out_ && cls === 'metal') {
        // The fire door covers the negative-Z end of the grate. Only
        // the inward-facing returns and grate edges catch the embers.
        const bed = vec3(shp.x.sub(turnRange - 17.89), shp.y.sub(3.84 + riseRange), shp.z.add(0.17).mul(0.51))
        const spill = smoothstep(0.083, 0.005, dot(bed, bed)).mul(dot(normalShip, bed).mul(-7).clamp(0, 1))
        m.emissiveNode = m.emissiveNode.add(vec3(0.18, 0.026, 0.003).mul(spill).mul(U.lamps).mul(U.flick))
      }
      // A recessed bore cannot reflect the overhead strip or the open port.
      if (inst && cls === 'metal') m.emissiveNode = m.emissiveNode.mul(sq(L0.x))
      if (!inst && (cls === 'paint' || cls === 'deck')) {
        const height = rel.sub(float(1).sub(shp.z.div(7.5).pow(2)).mul(0.16))
        const dist = min(abs(height.sub(2.9)), min(abs(height.sub(5.1)), abs(height.sub(7.25))))
        const ink = texture(maps.contacts, shp.xz.add(vec2(32, 7)).div(vec2(21, 14))).rgb
        const amount = mix(ink.r, mix(ink.g, ink.b, step(6, height)), step(4, height))
        const occlusion = amount
          .mul(smoothstep(0.072, 0.022, dist))
          .mul(step(0.79, normalShip.y))
          .mul(smoothstep(-11, -11.5, shp.x))
        const visibility = occlusion.mul(-0.96).add(1)
        m.colorNode = col.mul(visibility)
        m.emissiveNode = m.emissiveNode.mul(visibility)
      }
      if (!em && !out_) {
        const sternShade = smoothstep(-22, -29, shp.x)
          .mul(smoothstep(9.48, 9.12, rel))
          .mul(smoothstep(5, 5.5, rel))
          .mul(smoothstep(6.4, 4.84, abs(shp.z)))
          .mul(S.day)
          .mul(smoothstep(0.6, -0.6, normalShip.y))
        // The broad cabin return otherwise lights the outside of the sash
        // and the quarter gallery after sunset. Confine this correction to
        // the exterior stern shell and leave the lamps and glazing intact.
        const counter = shp.x.sub(shp.z.mul(shp.z).mul(0.017))
        const gallery = smoothstep(-29.5, -30.1, counter).mul(smoothstep(4.36, 5.2, abs(shp.z)))
        const outerStern = smoothstep(-30.93, -31.68, counter).max(gallery)
        const afterglow = outerStern.mul(smoothstep(0.029, -0.031, S.sun.y))
        const gain = sternShade.mul(-0.39).add(1).mul(afterglow.mul(-0.948).add(1))
        m.emissiveNode = m.emissiveNode.mul(gain)
      }
      if (['metal', 'gold', 'wood', 'deck', 'paint', 'glass', 'pane'].includes(cls)) {
        const view = normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp))
        const localDay = S.day.mul(mix(SHUT, 1, U.ports.max(windows))).mul(smoothstep(-2, 0.1, rel))
        roomSpecular(
          m,
          maps.field,
          shp,
          rel,
          normalShip,
          view,
          localDay,
          w0,
          finishProfile.w
            .mul(below(float(0.06)))
            .mul(open)
            .mul(fitted ? 1.55 : 1)
        )
      }
      if (cls === 'cloth') {
        const thread = texture(weave, vec2(p.x.add(p.z), p.y.add(p.z.mul(0.32))).mul(17))
        const warp = vec3(thread.r.sub(0.5), thread.g.sub(0.5), thread.r.sub(0.5))
        slopes = warp
          .sub(n.mul(dot(warp, n)))
          .mul(0.23)
          .mul(laid.oneMinus())
        rough = rough.add(thread.b.sub(0.53).mul(0.13))
        m.roughnessNode = rough.clamp(0.28, 1)
      }
      if (bump) {
        m.normalNode =
          cls === 'deck'
            ? reliefNormal(bump.mul(0.71))
            : cls === 'wood' || cls === 'paint' || cls === 'metal'
              ? reliefNormal(bump.mul(cls === 'metal' ? 0.126 : 0.23))
              : bumpMap(bump)
        if (slopes)
          m.normalNode = normalize(m.normalNode.add(transformNormalToViewW(W.ship.mul(vec4(slopes, 0)).xyz)))
      }
      m.maskNode = cutMask()
      if (inst && ['paint', 'wood', 'metal'].includes(cls)) {
        m.side = THREE.FrontSide
        m.shadowSide = THREE.DoubleSide
      }
      if (fitted && cls === 'metal') {
        // Resolve the port and entryway at their local directions. The room
        // probe filters these small sources down to a broad grey streak.
        const eye = normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp))
        const ray = normalShip.mul(dot(normalShip, eye).mul(2)).sub(eye)
        const lobe = (centre, size) => {
          const delta = centre.sub(shp)
          const radius = float(size).div(length(delta).max(0.55)).add(rough.mul(0.41))
          const miss = length(normalize(delta).sub(ray)).div(radius)
          return smoothstep(1.5, 0.3, miss)
        }
        const glint = lobe(vec3(4.71, 4.05, -7.27), 0.53)
          .mul(U.ports)
          .add(lobe(vec3(1.29, 4.01, -7.31), 0.79))
          .mul(smoothstep(-7.31, -6.97, shp.z))
          .mul(S.day)
          .mul(rough.oneMinus().pow(2))
          .mul(fitted.b.mul(0.95).add(0.58))
        m.emissiveNode = m.emissiveNode.add(vec3(0.143, 0.163, 0.192).mul(glint).mul(sq(L0.x)))
      }
      if (fitted) m.emissiveNode = m.emissiveNode.mul(fitted.r.mul(0.92).add(0.08))
      if (!out_ && !em) {
        const weight = below(cls === 'deck' ? select(normalShip.y.lessThan(0), 0.104, -0.045) : float(0.023))
        const metallic = cls === 'metal' || cls === 'gold'
        const contact = fitted ? fitted.r.mul(0.86).add(0.14) : 1
        const view = normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp))
        const offset = cls === 'deck' && !inst ? normalize(n).mul(faceDirection) : normalShip
        const surface = cls === 'gold' ? S.day : float(1)
        const sheen = metallic ? 0.32 : cls === 'deck' ? 0.22 : 0.014
        m.emissiveNode = m.emissiveNode.mul(mix(surface, sheen, weight))
        if (!inst && ['deck', 'paint', 'wood', 'metal'].includes(cls)) {
          const lampVector = select(
            shp.x.lessThan(6.5),
            vec3(...watchLights[1].slice(0, 3)),
            vec3(...watchLights[0].slice(0, 3))
          ).sub(shp)
          const radius = dot(lampVector, lampVector).add(0.062)
          const spill = dot(lampVector, normalShip)
            .max(0)
            .div(radius.pow(1.5))
            .mul(smoothstep(10.5, 0.18, radius))
            .mul(smoothstep(7.44, 7.69, shp.y))
            .mul(U.lamps)
            .mul(U.flick)
            .mul(S.night)
          m.emissiveNode = m.emissiveNode.add(col.mul(vec3(1.35, 0.437, 0.062)).mul(spill))
        }
        interiorLight(m, {
          field: maps.field,
          apertures: maps.apertures,
          p: shp,
          n: normalShip,
          offset,
          view,
          level: room,
          weight,
          ports: U.ports,
          lamps: U.lamps.mul(U.flick),
          contact,
          metal: metallic,
          tube: inst && cls === 'metal' ? step(abs(rm.x.sub(tubeFinish)), 0.0002).mul(sq(L0.x)) : null,
        })
      }
      out[cls + (fitted ? 'F' : inst ? 'I' : '')] = m
    }
  return out
}
// --------------------------------------------------------------- bones and cloth
export const NB = 16,
  bones = Array.from({ length: NB }, () => new THREE.Matrix4()),
  SDV = Array.from({ length: NB * 5 }, () => new THREE.Vector4())
// Each sail and its shadow read the same rig pose throughout a render.
// Share those two arrays instead of uploading all 16 bones on every draw.
const BM = uniformArray(bones, 'mat4').setGroup(renderGroup),
  SD = uniformArray(SDV, 'vec4').setGroup(renderGroup)
export const T = uniform(0),
  gustPh = uniform(0)
// space deformation of a sail: reefing and furling, filling, shaking in the wind
let folds
const deform = Fn(([p, b]) => {
  const o = SD.element(b.mul(5)),
    a1 = SD.element(b.mul(5).add(1)),
    a2 = SD.element(b.mul(5).add(2)),
    s3 = SD.element(b.mul(5).add(3)),
    a4 = SD.element(b.mul(5).add(4)),
    d = p.sub(o.xyz).toVar(),
    r = vec3(p).toVar(),
    s = s3.x,
    f = s3.y,
    fl = s3.z,
    up = vec3(0, 1, 0)
  If(o.w.equal(1), () => {
    const a = dot(d, a1.xyz),
      n = dot(d, a2.xyz),
      v = d.y.negate().div(a1.w),
      vv = clamp(v, 0, 1.2),
      pl = a2.w.mul(v),
      un = a.div(s3.w),
      g = s.oneMinus(),
      hang = smoothstep(0, 0.06, vv)
    const breathe = sin(T.mul(0.9).add(b.toFloat().mul(1.7)).add(vv.mul(1.5)))
        .mul(0.041)
        .mul(gustPh)
        .mul(vv)
        .mul(smoothstep(1, 0.78, abs(un)))
        .add(1),
      fold = sin(
        vv
          .mul(46)
          .add(un.mul(5))
          .add(sin(a.mul(2.1)).mul(0.9))
      )
        .mul(0.21)
        .add(sin(a.mul(3.7).add(vv.mul(11))).mul(0.1))
    const wave = sin(T.mul(7.3).sub(vv.mul(6)).add(a.mul(1.1)))
      .mul(0.55)
      .add(sin(T.mul(11.7).add(vv.mul(9)).sub(a.mul(1.9))).mul(0.3))
      .mul(fl)
      .mul(vv.mul(0.75).add(0.05))
      .add(
        sin(T.mul(3.1).add(a.mul(0.55)).sub(vv.mul(4)))
          .mul(0.035)
          .mul(vv)
      )
    const foldUV = vec2(un.mul(0.48).add(0.5), clamp(vv, 0, 1).mul(0.976).add(0.012)).clamp(0.01, 0.99)
    const tension = texture(folds, foldUV)
      .level(0)
      .r.sub(0.5)
      .mul(0.058)
      .mul(smoothstep(1, 0.84, abs(un)))
      .mul(hang)
      .mul(s)
      .mul(f)
    // Radial pull fans from the clews fade toward the centre of the foot.
    const inset = abs(un).sub(1).abs(),
      drop = vv.oneMinus().max(0)
    const pull = sin(inset.mul(54).sub(drop.mul(19)))
      .mul(0.036)
      .mul(smoothstep(0.51, 0.06, inset.add(drop.mul(0.39))))
      .mul(hang)
      .mul(s)
    const nn = tension
      .add(pull)
      .add(pl)
      .add(n.sub(pl).mul(f).mul(breathe).mul(s.mul(0.75).add(0.25)))
      .add(wave.mul(s).mul(hang))
      .add(
        sin(a.mul(2.33).sub(T.mul(4.7)).add(vv.mul(9)))
          .mul(0.043)
          .mul(gustPh)
          .mul(s)
          .mul(vv)
          .mul(smoothstep(0.4, 0.86, abs(un)))
          .mul(smoothstep(1, 0.82, vv))
      )
      .add(
        g
          .mul(s)
          .mul(2.1)
          .mul(sin(vv.mul(3.14159)))
      )
      .add(fold.mul(g).mul(hang))
      .add(hang.mul(g).mul(0.16))
    const y = select(
      v.greaterThan(0),
      v
        .mul(s)
        .mul(a1.w)
        .add(hang.mul(g).mul(un.mul(un).mul(-0.35).add(0.62)).mul(vv.mul(0.8).add(0.2)))
        .add(cos(un.mul(12)).mul(0.4).mul(g).mul(s).mul(vv).mul(1.2)),
      d.y.negate()
    )
    const sheet = o.xyz.add(a1.xyz.mul(a)).add(a2.xyz.mul(nn)).sub(up.mul(y))
    r.assign(mix(p, sheet, smoothstep(0.001, 0.051, vv)))
  })
    .ElseIf(o.w.equal(2), () => {
      const a = dot(d, a1.xyz),
        q = d.sub(a1.xyz.mul(a)).toVar(),
        n = dot(q, a2.xyz),
        g = s.oneMinus(),
        w = clamp(length(q).div(6), 0, 1)
      const wave = sin(T.mul(8.3).sub(w.mul(8)).add(a.mul(0.7)))
        .mul(fl)
        .mul(w)
        .mul(0.5)
        .add(
          sin(T.mul(3.7).add(a.mul(0.4)).sub(w.mul(3)))
            .mul(0.03)
            .mul(w)
        )
      q.addAssign(a2.xyz.mul(n.mul(f.sub(1)).add(wave)))
      q.mulAssign(s.mul(0.9).add(0.1))
      q.addAssign(
        a2.xyz.mul(
          sin(a.mul(5))
            .mul(0.22)
            .mul(g)
            .mul(min(w.mul(4), 1))
        )
      )
      r.assign(o.xyz.add(a1.xyz.mul(a.mul(s.mul(0.93).add(0.07)))).add(q))
    })
    .ElseIf(o.w.equal(3), () => {
      const a = dot(d, a1.xyz),
        n = dot(d, a2.xyz),
        g = s.oneMinus(),
        w = clamp(a.div(a1.w), 0, 1.2),
        wave = sin(T.mul(6.9).sub(w.mul(9)).add(d.y.mul(0.5)))
          .mul(fl)
          .mul(w)
          .mul(0.6)
          .add(
            sin(T.mul(2.9).sub(w.mul(4)).add(d.y.mul(0.3)))
              .mul(0.04)
              .mul(w)
          )
      r.assign(
        p.sub(a1.xyz.mul(a.mul(g).mul(0.93))).add(
          a2.xyz.mul(
            n
              .mul(f.sub(1))
              .add(wave.mul(s))
              .add(
                sin(a.mul(3.6).add(d.y.mul(0.4)))
                  .mul(0.26)
                  .mul(g)
                  .mul(min(w.mul(5), 1))
              )
          )
        )
      )
    })
  return r
})
const place = Fn(([p, c]) => {
  const b = c.mod(32),
    q = vec3(p).toVar()
  If(c.greaterThanEqual(32).and(c.lessThan(60)), () => {
    q.assign(deform(p, b))
  })
  return select(c.greaterThanEqual(60), p, BM.element(min(b, 15)).mul(vec4(q, 1)).xyz)
})
export async function loadShip(noiseSource, onProgress, renderer, loading, prime) {
  const pool = compressedMaps(renderer)
  const load = (url, name) => surface(pool, url, name)
  const dl = new DRACOLoader()
  dl.setDecoderPath('draco/')
  // Don't wait two more network round trips for the decoder after
  // receiving the hull. Surface preload failure with the other inputs.
  dl.preload()
  const gl = new GLTFLoader()
  gl.setDRACOLoader(dl)
  const [J, ropeB, gltf, oak, finish, stock, foldMap, maps, carvings, cast, noise] = await Promise.all([
    fetch('ship/ship.json').then((r) => r.json()),
    binaryAsset(ropesURL),
    gl.loadAsync('ship/ship.glb', onProgress).finally(() => dl.dispose()),
    load(oakURL, 'oak'),
    load(finishURL, 'finish'),
    load(stockURL, 'stock'),
    load(foldsURL),
    yardMaps(load),
    chisel(),
    load(castURL),
    noiseSource,
    dl.decoderPending,
  ]).finally(pool.close)
  performance.mark('victory:resources')
  await loading?.(35, 'Setting the spars')
  maps.cast = cast
  const openings = J.lids.concat(bowApertures())
  maps.apertures = gunPorts(openings)
  // Image uploads can synchronise with queued pipeline creation on
  // Firefox. Issue known texture transfers while the yard is still
  // building geometry, before submitting either scene or shadow pass.
  if (renderer)
    for (const t of [noise, oak, finish, stock, foldMap, ...Object.values(maps)])
      if (t?.isTexture) renderer.initTexture(t)
  performance.mark('victory:surfaces')
  let fitting = null
  if (new URLSearchParams(location.search).has('foundry')) {
    const [atlas, corners] = await Promise.all([
      new THREE.TextureLoader().loadAsync(new URL('./materials/fitting.webp', import.meta.url).href),
      fetch(new URL('./materials/fitting.bin', import.meta.url)).then((r) => r.arrayBuffer()),
    ])
    atlas.anisotropy = 8
    maps.fitting = atlas
    fitting = new Uint16Array(corners)
  }
  const M = makeMaterials(noise, oak, finish, stock, maps),
    root = new THREE.Group(),
    rig = new THREE.Group(),
    body = new THREE.Group(),
    node = {}
  // The planking and lining enclose the frames, so only their outer faces can
  // be seen. The lining shares its finish with the other paintwork.
  if (renderer) {
    M.lining = M.paint.clone()
    // A clone drops the room lighting, which is installed on the instance.
    M.lining.setupLightingModel = M.paint.setupLightingModel
    M.lining.shadowSide = M.hull.shadowSide = THREE.DoubleSide
    M.lining.side = M.hull.side = THREE.FrontSide
  }
  renderer?.initTexture(maps.carpet)
  const paintings = new Map()
  // Omit discard entirely on an intact ship to permit early depth rejection.
  const cuts = Object.values(M)
    .filter((m) => m.maskNode)
    .map((m) => [m, m.maskNode])
  function cutMaterials(enabled) {
    for (const [m, mask] of cuts) {
      const next = enabled ? mask : null
      if (m.maskNode !== next) {
        m.maskNode = next
        m.needsUpdate = true
      }
    }
    // A cutaway can look into the wall.
    for (const m of [M.hull, M.lining]) if (m) m.side = enabled ? THREE.DoubleSide : THREE.FrontSide
  }
  // An external image copy can fence the deferred WebGPU compilations.
  // These two small canvas maps are independent of the actual flag meshes.
  const flagEnsign = ensignTex(),
    flagAdmiral = georgeTex()
  renderer?.initTexture(flagEnsign)
  renderer?.initTexture(flagAdmiral)
  // Start the common materials as soon as their maps are bound. The
  // fitting-specific formats follow once the rig and cabins exist.
  if (prime) {
    cutMaterials(false)
    prime(M)
    await loading?.(36, 'Preparing the timbers')
  }
  folds = foldMap
  const loom = canvasTexture()
  root.add(body, rig)
  const byName = {}
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      const k = o.parent !== gltf.scene ? o.parent.name : o.name
      ;(byName[k.replace(/\.\d+$/, '')] ??= []).push(o)
    }
  })
  const cls = (o) => o.material.name.replace('W_', '').replace(/\.\d+$/, '')
  const grp = (k, parent, inst) => {
    const g = new THREE.Group()
    g.name = k
    for (const o of byName[k] ?? []) {
      const m = new THREE.Mesh(o.geometry, M[cls(o)] ?? M.paint)
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = true
      if (['pane', 'flame', 'lamp', 'glass'].includes(cls(o))) m.castShadow = false
      g.add(m)
    }
    parent.add(g)
    node[k] = g
    return g
  }
  for (const k in byName)
    if (!k.startsWith('Sail_') && !k.startsWith('Gun_')) grp(k, k.startsWith('Spar_') ? rig : body)
  clearBatteryScreens(node.Static_inside, M, deckY)
  // Translate the master before installing the new pivot. Wheel, turned
  // grips, moving shadow, pick volume and portable export then share an axis.
  const sourceWheel = J.wheel
  const offsetWheel = V3(wheelPivot).sub(V3(sourceWheel))
  for (const mesh of node.Wheel.children) mesh.geometry.translate(...offsetWheel.toArray())
  J.wheel = [...wheelPivot]
  // pivots: wheel, bell, capstans turn about their own axes
  const pivot = (k, p) => {
    const g = node[k],
      w = new THREE.Group()
    w.position.copy(p)
    g.position.copy(p).negate()
    body.add(w)
    w.add(g)
    return w
  }
  J.rudder[0][1] = keelY(J.rudder[0][1])
  const parts = {
    wheel: pivot('Wheel', V3(J.wheel)),
    bell: pivot('Bell', V3(J.bell)),
    capMain: pivot('Capstan_main', new THREE.Vector3(J.capstans.main, 0, 0)),
    capFore: pivot('Capstan_fore', new THREE.Vector3(J.capstans.fore, 0, 0)),
    rudder: pivot('Rudder', V3(J.rudder[0])),
  }
  // Keep both working circles clear of the stair landings and pillars.
  for (const key of ['main', 'fore'])
    for (const mesh of node['Capstan_' + key].children) {
      const centre = J.capstans[key],
        reach = key === 'main' ? capstanReach : 2.46
      const p = mesh.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) - centre,
          z = p.getZ(i),
          r = Math.hypot(x, z)
        if (r > reach) {
          p.setX(i, centre + (x * reach) / r)
          p.setZ(i, (z * reach) / r)
        }
      }
      p.needsUpdate = true
      mesh.geometry.computeBoundingBox()
      mesh.geometry.computeBoundingSphere()
    }
  parts.rudderAxis = V3(J.rudder[1]).sub(V3(J.rudder[0])).normalize()
  const stowed = new URLSearchParams(location.search).has('dayWatch')
  for (const key of ['main', 'fore']) fitCapstan(node['Capstan_' + key], M, J.capstans[key], stowed)
  J.lamps = J.lamps.map(fittedLamp).map(sources)
  J.lamps.push(...landingLights)

  // --- bones
  const B = {}
  J.bones.forEach((n, i) => (B[n] = i))
  const sails = {}
  for (const n in J.sails) {
    const s = J.sails[n],
      b = B[n.replace('course', 'c')],
      q = (sails[n] = { name: n, b, set: 1, want: 1, fill: 1, flut: 0, ...s }),
      v = SDV.slice(b * 5, b * 5 + 5)
    if (s.type === 'square') {
      const o = V3(s.o),
        N = V3(s.n)
      v[0].set(...s.o, 1)
      v[1].set(...s.u, s.H)
      v[2].set(...s.n, V3(s.foot).sub(o).dot(N))
      v[3].set(1, 1, 0, s.hw)
      q.area = ((s.hw * 2 + V3(s.p).distanceTo(V3(s.s))) / 2) * s.H
      q.centre = V3(s.o).lerp(V3(s.foot), 0.5)
    } else if (s.type === 'stay') {
      const t = V3(s.tack),
        h = V3(s.head),
        c = V3(s.clew),
        d = h.clone().sub(t).normalize(),
        N = d.clone().cross(c.clone().sub(t)).normalize()
      if (N.z < 0) N.negate()
      v[0].set(...s.tack, 2)
      v[1].set(d.x, d.y, d.z, h.distanceTo(t))
      v[2].set(N.x, N.y, N.z, 0)
      v[3].set(1, 1, 0, 1)
      q.axis = d
      q.tackV = t
      q.area = 0.5 * h.clone().sub(t).cross(c.clone().sub(t)).length()
      q.centre = t
        .clone()
        .add(h)
        .add(c)
        .multiplyScalar(1 / 3)
      const f = c.clone().sub(t)
      f.addScaledVector(d, -f.dot(d))
      q.ang0 = Math.atan2(f.z, Math.hypot(f.x, f.y))
    } else {
      const t = V3(s.tack),
        c = V3(s.clew),
        X = c.clone().sub(t).setY(0).normalize(),
        N = new THREE.Vector3(-X.z, 0, X.x)
      if (N.z < 0) N.negate()
      v[0].set(...s.tack, 3)
      v[1].set(X.x, 0, X.z, c.distanceTo(t))
      v[2].set(N.x, N.y, N.z, 0)
      v[3].set(1, 1, 0, 1)
      q.area = 0.5 * (V3(s.throat).distanceTo(t) + V3(s.peak).distanceTo(c)) * c.distanceTo(t) * 0.95
      q.centre = t.clone().add(c).add(V3(s.peak)).add(V3(s.throat)).multiplyScalar(0.25)
    }
  }
  await loading?.(37, 'Bending the canvas')
  // --- canvas
  for (const n in sails) {
    // Keep the dimensions and the bone selector in per-sail uniforms.
    // Baking the values and even the bone number into the varying name
    // made the driver compile the whole canvas and shadow shader 14 times.
    const b = sails[n].b,
      m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92 }),
      p = positionGeometry,
      ng = normalGeometry,
      uv = attribute('uv', 'vec2'),
      kind = attribute('uv1', 'vec2').x,
      i = uniform(b, 'int'),
      mat = BM.element(i),
      dye = uniform(new THREE.Vector2(600 + b * 40, b * 0.13))
    const h = 0.16,
      tA = normalize(
        cross(
          ng,
          abs(ng.y)
            .lessThan(0.9)
            .select(vec3(0, 1, 0), vec3(1, 0, 0))
        )
      ),
      tB = cross(ng, tA),
      P0 = deform(p, i).toVar(),
      PA = deform(p.add(tA.mul(h)), i),
      PB = deform(p.add(tB.mul(h)), i),
      nn = mat.mul(vec4(normalize(cross(PA.sub(P0), PB.sub(P0))), 0)).xyz
    m.positionNode = mat.mul(vec4(P0, 1)).xyz
    const vn = varying(nn, 'vCloth'),
      nl = normalize(vn).mul(faceDirection.mul(1)),
      nW = normalize(W.ship.mul(vec4(normalize(vn), 0)).xyz)
    const cl = uv.x.div(0.61),
      sd = abs(fract(cl).sub(0.5)),
      sw = fwidth(cl).max(0.0001),
      seam = smoothstep(float(0.05).add(sw), float(0.05).sub(sw).max(0), sd).mul(
        clamp(float(0.12).div(sw), 0, 1)
      ),
      id = hash(
        floor(cl.add(0.5))
          .add(floor(uv.y.div(11.3)).mul(17))
          .add(dye.x)
      ),
      big = texture(noise, uv.mul(0.021).add(dye.y)),
      mot = texture(noise, uv.mul(0.11)),
      wv = texture(noise, uv.mul(1.9)),
      sk = texture(noise, vec2(uv.y.mul(0.012), uv.x.mul(0.22)))
    let c = mix(vec3(0.64, 0.565, 0.43), vec3(0.8, 0.735, 0.6), mot.x.mul(0.55).add(mot.y.mul(0.45)))
    c = mix(c, vec3(0.56, 0.47, 0.33), id.mul(0.34))
    c = mix(c, vec3(0.44, 0.36, 0.25), smoothstep(0.55, 0.92, big.x).mul(0.42))
    c = mix(c, vec3(0.36, 0.3, 0.22), smoothstep(0.62, 0.95, sk.y).mul(0.3))
    c = mix(c, vec3(0.34, 0.27, 0.17), seam.mul(0.3))
    c = mix(c, c.mul(0.74), step(0.25, kind).mul(0.55))
    // Damp cloth and raised seams vary together under backlighting.
    const slub = wv.y.sub(0.5).mul(0.21).add(mot.x.sub(0.5).mul(0.11))
    c = c.mul(slub.add(0.99))
    // Double rows of stitches carry across each cloth. Fade them out before the thread pitch aliases.
    const depth = abs(uv.y),
      along = abs(fract(depth.mul(42)).sub(0.5))
    const stitch = smoothstep(0.28, 0.11, along)
      .mul(smoothstep(0.012, 0.003, abs(sd.sub(0.037))))
      .mul(smoothstep(0.01, 0.002, sw))
    const lap = smoothstep(0.026, 0.012, sd).mul(smoothstep(0.16, 0.02, sw))
    const salt = smoothstep(0.36, 0.84, mot.y.mul(0.67).add(big.z.mul(0.33)))
    const weave = sin(uv.x.mul(642))
      .mul(sin(uv.y.mul(706)))
      .mul(smoothstep(0.006, 0.001, length(fwidth(uv))))
    const reef = step(0.25, kind)
    c = c
      .mul(vec3(1, 0.989, 0.961))
      .mul(salt.mul(-0.116).add(1.062))
      .mul(lap.mul(0.089).add(1))
      .mul(stitch.mul(-0.54).add(1))
      .mul(weave.mul(0.07).add(1))
    c = mix(c, c.mul(vec3(0.817, 0.767, 0.692)), reef.mul(0.34))
    m.roughnessNode = mot.y.mul(0.13).add(finishes.canvas[0] - 0.065)
    const nap = texture(finish, uv.mul(vec2(0.74, 0.56)))
    c = c.mul(nap.r.mul(0.24).add(0.88)).mul(
      smoothstep(0.58, 0.81, sk.x.mul(0.58).add(nap.b.mul(0.42)))
        .mul(-0.19)
        .add(1)
    )
    const tensionLines = texture(loom, uv.mul(vec2(0.25, 0.333))).r.sub(0.5)
    if (sails[n].type === 'square') {
      const { H, hw } = sails[n]
      const size = uniform(new THREE.Vector4(H, hw, H * 0.27, H * 0.414)),
        clothDepth = depth.sub(1),
        rise = clothDepth.div(size.x),
        edge = abs(uv.x).div(size.y)
      const reinforce = smoothstep(0.1, 0.016, abs(clothDepth.sub(size.z))).max(
        smoothstep(0.1, 0.02, abs(clothDepth.sub(size.w)))
      )
      const patch = smoothstep(1.69, 1.77, edge.add(rise))
      c = c.mul(reinforce.mul(-0.122).add(1)).mul(patch.mul(-0.067).add(1))
    }
    const damp = U.wet.mul(smoothstep(0.21, 0.73, big.r))
    const edgeWear = smoothstep(0.56, 0.85, mot.y).mul(seam)
    m.colorNode = c
      .mul(tensionLines.mul(0.245).add(1))
      .mul(damp.mul(-0.22).add(1))
      .mul(edgeWear.mul(-0.14).add(1))
    const crease = texture(noise, uv.mul(vec2(0.13, 0.06)))
      .bias(3)
      .x.mul(0.03)
      .add(tensionLines.mul(0.036))
      .add(mot.y.mul(0.004))
      .add(seam.mul(-0.0043).add(lap.mul(0.002)).add(stitch.mul(-0.0008)))
      .add(wv.y.mul(0.0011))
    const base = transformNormalToView(normalize(vn)).mul(faceDirection)
    m.normalNode = Fn(() => {
      const g = vec2(crease.dFdx(), crease.dFdy()),
        vp = positionWorld,
        dx = vp.dFdx(),
        dy = vp.dFdy(),
        N = nW.mul(faceDirection),
        r1 = cross(dy, N),
        r2 = cross(N, dx),
        det = dot(dx, r1),
        gr = r1.mul(g.x).add(r2.mul(g.y)).mul(det.sign())
      return normalize(transformNormalToViewW(N.mul(abs(det)).sub(gr.mul(0.9))))
    })()
    const facing = nW.mul(faceDirection),
      thru = max(dot(facing, S.light).negate(), 0)
    {
      // Backlit flax, with greater optical depth at seams, patches and wet spots.
      const thin = mot.y
        .mul(0.39)
        .add(big.r.mul(0.28))
        .add(0.63)
        .mul(slub.add(1))
        .mul(seam.mul(-0.55).add(1))
        .mul(reef.mul(-0.54).add(1))
      m.emissiveNode = c
        .mul(vec3(1, 0.71, 0.36))
        .mul(rigSun)
        .mul(damp.mul(-0.36).add(1))
        .mul(thru.mul(squall ? 0.39 : 0.33))
        .mul(step(0.25, kind).mul(-0.45).add(1))
        .mul(thin)
    }
    m.aoNode = float(0.92)
    m.shadowSide = THREE.DoubleSide
    const g = new THREE.Mesh(byName['Sail_' + n][0].geometry, m)
    if (sails[n].type === 'square') fairCanvas(g.geometry)
    g.castShadow = g.receiveShadow = true
    g.frustumCulled = false
    g.name = 'Sail_' + n
    rig.add(g)
    sails[n].mesh = g
  }
  // --- cordage: every rope is a run of camera-facing strips whose two ends ride on their own spars
  const F = new Float32Array(ropeB),
    cnt = F.length / 12,
    P = [],
    Q = [],
    X = [],
    Y = []
  // Short paired reef points. Both ends share the canvas deformation,
  // with a small catenary so they never become straight painted marks.
  for (const s of Object.values(sails)) {
    if (s.type !== 'square' || s.H < 7) continue
    for (const h of [0.27, 0.414]) {
      const half = V3(s.s).distanceTo(V3(s.p)) * 0.5,
        span = s.hw + (half - s.hw) * h
      const v = V3(s.o).lerp(V3(s.foot), h),
        count = Math.floor(span / 0.48)
      for (let j = 1; j < count; j++) {
        const u = (j / count) * 2 - 1
        const p = v.clone().addScaledVector(V3(s.u), u * span)
        // Follow the exported cloth depth rather than its chord.
        const g = s.mesh.geometry,
          pos = g.attributes.position
        let best = Infinity,
          k = 0
        for (let i = 0; i < pos.count; i++) {
          const d = (pos.getY(i) - p.y) ** 2 + (pos.getZ(i) - p.z) ** 2
          if (d < best) {
            k = i
            best = d
          }
        }
        p.fromBufferAttribute(pos, k)
        const end = p.clone().addScaledVector(V3(s.u), 0.072 * Math.sin(17 * j))
        end.y -= 0.32 + 0.06 * Math.cos(j * 19)
        end.addScaledVector(V3(s.n), 0.092)
        P.push(...p, 0.011)
        Q.push(...end, 0.045)
        X.push(0, 1)
        Y.push(32 + s.b, 32 + s.b, 2, -2)
      }
    }
  }
  await loading?.(38, 'Fitting out the deck')
  const innerSkin = lining(node, M),
    weather = weatherDeck({
      J,
      F,
      node,
      M,
      body,
      parts,
      deckY,
      cutMask,
      U,
      liningAt: innerSkin,
      paintings,
      sourceWheel,
    })
  const mop = seatSwab(F, deckY)
  performance.mark('victory:weatherDeck')
  await loading?.(39, 'Setting the anchors')
  const gripes = new Map()
  const exteriorStats = exterior(F, J, node, body, M, deckY, (i, curve) =>
    gripes.set(i, { curve, samples: Math.ceil(curve.getLength() * 25) })
  )
  const anchors = anchorCables(F)
  exteriorStats.broadside.cables = anchors.length
  if (gripes.size || anchors.length) {
    const mesh = new THREE.Mesh(fixedCordage([...gripes.values(), ...anchors]), M.cloth)
    mesh.name = 'Boat gripes and anchor cables'
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
  const banks = shroudBanks(F)
  const rigging = bracePlan(F, J, banks)
  exteriorStats.blocks = rigging.blocks.length
  const rungs = ratlines(
    F,
    (a, b, r, sag, n) => {
      for (let j = 0; j < n; j++) {
        P.push(a.x, a.y, a.z, r)
        Q.push(b.x, b.y, b.z, sag)
        X.push(j / n, (j + 1) / n)
        Y.push(0, 0, 4, 0)
      }
    },
    banks
  )
  const strips = (x, y, z, r, u, v, w, sag, a, b, dye, id) => {
    const n = sag > 0 ? Math.min(12, Math.max(5, Math.round(Math.hypot(x - u, y - v, z - w) / 1.6))) : 1
    for (let j = 0; j < n; j++) {
      P.push(x, y, z, r)
      Q.push(u, v, w, sag)
      X.push(j / n, (j + 1) / n)
      Y.push(a, b, dye, id)
    }
  }
  for (const [index, { a, b, r, i, j, sag, dye }] of rigging.runs.entries())
    strips(a.x, a.y, a.z, r, b.x, b.y, b.z, sag, i, j, dye, cnt + index)
  bindNets(F, (a, b) => {
    P.push(F[a], F[a + 1], F[a + 2], 0.011)
    Q.push(F[b], F[b + 1], F[b + 2], 0)
    X.push(0, 1)
    Y.push(0, 0, 2, 0)
  })
  // Move the two slung cots aft of the
  // lower battery, clear of the long guns even with the ports shut.
  const cotRise = deckY(-25.88, 0.62, 1.35) - deckY(-23.4, 0.62, 2.7)
  for (const obj of node.Static_inside.children)
    if (obj.material === M.cloth) {
      const { position: p, color: c } = obj.geometry.attributes
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        if (
          Math.abs(x + 23.4) < 0.98 &&
          Math.abs(Math.abs(z) - 2.7) < 0.38 &&
          y > 2.23 &&
          y < 2.74 &&
          [0.866, 0.707, 0.748].some((v) => Math.abs(c.getX(i) - v) < 0.003)
        )
          p.setXYZ(i, x - 2.48, y + cotRise, z - Math.sign(z) * 1.35)
      }
      p.needsUpdate = true
    }

  const watch = new URLSearchParams(location.search).has('dayWatch')
    ? dayWatch(node.Static_inside, M, F)
    : null
  clearCarronadeCoil(F, deckY)
  const suspended = lanternLeads(F)
  for (let i = 0; i < cnt; i++) {
    // Zero radius marks a strip that solid ironwork has replaced.
    if (rungs.has(i) || rigging.skip.has(i) || !F[i * 12 + 3]) continue
    if (gripes.has(i)) {
      i += 15
      continue
    }
    if (originalCotLine(F, i * 12) || anchorSegment(F, i * 12) || cable(F, i * 12)) continue
    if (shelfCord(F, i * 12)) continue
    // Discard the original short table suspension lines where the new four-corner slings run.
    const o1 = i * 12
    if (
      Math.abs(F[o1 + 3] - 0.009) < 0.0001 &&
      Math.abs(F[o1 + 2]) > 2.5 &&
      Math.abs(F[o1 + 2] - F[o1 + 6]) < 0.002 &&
      Math.abs(Math.abs(F[o1] - F[o1 + 4]) - 0.13) < 0.002 &&
      F[o1 + 5] - F[o1 + 1] > 1.1 &&
      F[o1 + 5] < 6.5
    )
      continue
    if (oldTackle(F, i * 12)) {
      i += 53
      continue
    }
    const o = i * 12
    strips(
      F[o],
      F[o + 1],
      F[o + 2],
      F[o + 3],
      F[o + 4],
      F[o + 5],
      F[o + 6],
      F[o + 7],
      F[o + 8],
      F[o + 9],
      F[o + 10],
      i
    )
  }
  await loading?.(41, 'Securing the battery')
  const hold = cargoHold(body, !!renderer)
  const refit = {
    watch,
    braces: clearance(node.Static_inside, M, J, deckY),
    casks: stores(node.Static_inside, M, body, hold),
    hold: hold.stats,
  }
  wheelRims(parts.wheel, M, J, body, deckY)
  refit.cables = layCable(F, body, M)
  const guns = battery(J, body, M, deckY, fitting)
  performance.mark('victory:battery')
  await loading?.(42, 'Running out the guns')
  const updateTackle = reeve(guns, P, Q, X, Y, innerSkin)
  fitOut(body, M, J, deckY, guns, innerSkin)
  const tackle = () => updateTackle(rg.attributes)
  const rg = new THREE.InstancedBufferGeometry()
  rg.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)
  )
  rg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12).fill(0.577), 3))
  rg.setIndex([0, 1, 2, 0, 2, 3])
  rg.setAttribute('rP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4))
  rg.setAttribute('rQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 4))
  rg.setAttribute('rX', new THREE.InstancedBufferAttribute(new Float32Array(X), 2))
  rg.setAttribute('rY', new THREE.InstancedBufferAttribute(new Float32Array(Y), 4))
  rg.instanceCount = X.length / 2
  tackle()
  const rm = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 })
  const rP = attribute('rP', 'vec4'),
    rQ = attribute('rQ', 'vec4'),
    rX = attribute('rX', 'vec2'),
    rY = attribute('rY', 'vec4'),
    RC = uniformArray(
      [
        [0.4, 0.3, 0.17],
        [0.028, 0.022, 0.017],
        [0.21, 0.17, 0.115],
        [0.5, 0.41, 0.27],
        [0.17, 0.125, 0.075],
        [0.2, 0.145, 0.08],
        [0.045, 0.03, 0.022],
      ].map((c) => new THREE.Vector3(...c)),
      'vec3'
    )
  const coverage = varying(float(1), 'vRopeCoverage')
  const axis = varying(vec3(0), 'vRopeAxis')
  const vN = varying(vec3(0), 'vRopeN'),
    vS = varying(float(0), 'vRopeS'),
    vU = varying(float(0), 'vRopeU'),
    vR = varying(float(0.02), 'vRopeR')
  rm.positionNode = Fn(() => {
    const ca = int(rY.x),
      cb = int(rY.y),
      A = place(rP.xyz, ca).toVar(),
      Bq = place(rQ.xyz, cb).toVar(),
      L = length(Bq.sub(A)),
      // Only slack lines move, pinned to both original attachment points.
      swing = sin(T.mul(1.93).add(A.x.mul(0.36)).add(A.y.mul(0.42)))
        .mul(gustPh)
        .mul(0.085),
      at = (t) => mix(A, Bq, t).sub(vec3(0, 1, swing).mul(t.mul(t.oneMinus()).mul(4).mul(rQ.w).mul(L))),
      p0 = at(rX.x).toVar(),
      p1 = at(rX.y).toVar(),
      ax = p1.sub(p0).toVar(),
      len = max(length(ax), 1e-5)
    ax.divAssign(len)
    const c = mix(p0.sub(ax.mul(rP.w.mul(0.5))), p1.add(ax.mul(rP.w.mul(0.5))), positionGeometry.x).toVar(),
      eye = W.shipInv.mul(vec4(cameraPosition, 1)).xyz,
      vd = eye.sub(c).toVar(),
      dist = length(vd)
    vd.divAssign(dist)
    const sd = normalize(cross(ax, vd).add(vec3(1e-5, 0, 0)))
    const sl = int(max(rY.x, rY.y)),
      hid = float(1).toVar()
    If(sl.greaterThanEqual(32).and(sl.lessThan(60)), () => {
      hid.assign(
        mix(
          smoothstep(0.02, 0.35, SD.element(sl.mod(32).mul(5).add(3)).x),
          1,
          select(min(ca, cb).lessThan(32), 1, 0)
        )
      )
    })
    If(sl.greaterThanEqual(60), () => {
      hid.assign(step(0.5, U.ports))
    })
    // Negative dye blends from strip to a round laid rope on the same path.
    const core = smoothstep(0.97, 0.58, rY.z.negate())
    // Preserve a continuous silhouette at distance, but temper contrast
    // where the strand occupies only a fraction of the rasterized strip.
    const pixel = dist.mul(U.pxk)
    const radius = max(rP.w, pixel.mul(0.58))
    coverage.assign(rP.w.div(radius.max(0.00001)))
    const w = radius.mul(hid).mul(core)
    axis.assign(ax)
    vN.assign(sd)
    vS.assign(positionGeometry.y)
    vU.assign(dot(c.sub(A), ax).add(rY.w.negate().sub(4).max(0)))
    vR.assign(rP.w)
    return c.add(sd.mul(positionGeometry.y.mul(w)))
  })()
  const vk = varying(max(rY.z, 0), 'vRopeK')
  const rn = Fn(() => {
    const nW = normalize(W.ship.mul(vec4(vN, 0)).xyz),
      s = clamp(vS, -1, 1)
    // Project the eye ray onto the cross section, even when sighting along a line.
    const tangent = W.ship.mul(vec4(axis, 0)).xyz
    const front = normalize(cross(nW, tangent))
    return normalize(nW.mul(s).add(front.mul(s.mul(s).oneMinus().max(0).sqrt())))
  })
  const tackleMask = step(varying(rY.w, 'vRun'), -3)
  // Increase the apparent lay angle towards the silhouette. Break up the
  // uniform pitch slightly without moving the ends of the rope.
  const warp = vS
    .mul(vS)
    .mul(vS)
    .mul(0.88)
    .add(sin(vU.mul(18)).mul(0.18))
  const breeching = step(0.023, vR).mul(tackleMask)
  const twist = vU
    .mul(breeching.mul(0.22).add(2.15).div(max(vR, 0.009)))
    .add(vS.mul(3.6))
    .add(warp.mul(tackleMask))
  // Filter fine yarn separately so it disappears before the three-strand lay.
  const yarn = sin(twist.mul(6).add(sin(vU.mul(13)))).mul(smoothstep(0.42, 0.05, fwidth(twist)))
  // A narrow valley between neighbouring strands, filtered before it aliases.
  const relief = smoothstep(3.1, 0.72, fwidth(twist))
  const valley = smoothstep(0.18, 0.96, cos(twist)).mul(relief)
  const cord = sin(twist)
    .mul(0.33)
    .add(yarn.mul(0.17))
    .mul(smoothstep(2.65, 0.47, fwidth(twist)))
  const strandNormal = normalize(rn().add(W.ship.mul(vec4(vN.sub(axis.mul(0.57)), 0)).xyz.mul(cord)))
  rm.normalNode = transformNormalToViewW(strandNormal)
  const tarred = step(abs(vk.sub(1)), 0.01).add(step(abs(vk.sub(6)), 0.01))
  rm.roughnessNode = mix(mix(finishes.hemp[0], finishes.tarred[0], tarred), finishes.breeching[0], breeching)
  const rc = RC.element(int(vk.add(0.5)))
  rm.colorNode = rc
    .mul(mix(vec3(1), vec3(0.95, 0.93, 0.92), breeching))
    .mul(U.wet.mul(-0.23).add(1))
    .mul(yarn.mul(0.124).add(1))
    .mul(valley.mul(-0.52).add(1))
    .mul(cord.mul(0.26).add(1))
    .mul(
      texture(finish, vec2(vU.mul(1.6), vS.mul(0.24)))
        .r.mul(0.46)
        .add(0.77)
    )
    .mul(
      sin(twist)
        .mul(smoothstep(0.84, 0.18, fwidth(vU).div(max(vR, 0.009))))
        .mul(tackleMask.mul(-0.12).add(0.2))
        .add(0.94)
    )
    .mul(
      texture(noise, vec2(vU.mul(0.05), vk.mul(0.31)))
        .x.mul(0.6)
        .add(0.68)
    )
  const ub = below(float(0))
  const strand = normalize(W.shipInv.mul(vec4(strandNormal, 0)).xyz)
  const ropeField = irradiance(maps.field, shp, strand)
  const visibility = ropeField.y.mul(0.68).add(0.32)
  rm.aoNode = mix(float(0.85), visibility.mul(0.077), ub)
  // The ribbon expands to a pixel for stability. Cover only the MSAA
  // samples owed to the real diameter, retaining one sample for fine lines.
  rm.alphaToCoverage = true
  rm.opacityNode = coverage.max(0.23).min(1)
  interiorLight(rm, {
    field: maps.field,
    apertures: maps.apertures,
    p: shp,
    n: strand,
    offset: strand,
    view: normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp)),
    level: shp.y.sub(sheerN(shp.x)),
    weight: ub,
    ports: U.ports,
    lamps: U.lamps.mul(U.flick),
    contact: valley.mul(-0.26).add(1),
  })
  rm.maskNode = Fn(() =>
    abs(vS)
      .greaterThan(float(1).sub(valley.mul(0.118)))
      .or(shp.y.sub(sheerN(shp.x)).lessThan(9.3).or(U.level.lessThan(50)).and(cutMask().not()))
      .not()
  )()
  const ropes = new THREE.Mesh(rg, rm)
  ropes.frustumCulled = false
  ropes.castShadow = ropes.receiveShadow = true
  ropes.name = 'Ropes'
  body.add(ropes)
  // --- blocks
  // The sheave and both cheeks use the same animated anchor as the standing part.
  {
    const pieces = []
    function piece(geo, col) {
      const g = geo.index ? geo.toNonIndexed() : geo
      const rgb = new Float32Array(3 * g.attributes.position.count)
      for (let i = 0; i < rgb.length; i += 3) rgb.set(col, i)
      g.setAttribute('tint', new THREE.BufferAttribute(rgb, 3))
      g.deleteAttribute('uv')
      pieces.push(g)
    }
    const bronze = [0.45, 0.243, 0.085],
      tar = [0.027, 0.022, 0.015]
    for (const s of [-1, 1]) {
      const cheek = new THREE.SphereGeometry(1, 24, 16),
        p = cheek.attributes.position
      const shape = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.68)
      for (let i = 0; i < p.count; i++)
        p.setXYZ(i, 0.303 * shape(p.getX(i)), 0.54 * shape(p.getY(i)), s * 0.187 + 0.098 * shape(p.getZ(i)))
      cheek.computeVertexNormals()
      piece(cheek, [0.244, 0.117, 0.038])
      piece(
        new THREE.CylinderGeometry(0.065, 0.065, 0.065, 16).rotateX(Math.PI / 2).translate(0, 0, 0.281 * s),
        tar
      )
      piece(
        new THREE.CylinderGeometry(0.038, 0.038, 0.013, 14).rotateX(Math.PI / 2).translate(0, 0, 0.318 * s),
        bronze
      )
      piece(new THREE.TorusGeometry(0.091, 0.011, 6, 18).translate(0, 0, 0.285 * s), bronze)
    }
    piece(new THREE.CylinderGeometry(0.234, 0.234, 0.205, 36).rotateX(Math.PI / 2), tar)
    // Grooved sheave lips and a seized strop following the same rig bone as the cheeks.
    for (const s of [-1, 1])
      piece(new THREE.TorusGeometry(0.233, 0.022, 8, 36).translate(0, 0, s * 0.065), bronze)
    for (let i = -2; i <= 2; i++)
      piece(
        new THREE.TorusGeometry(0.148, 0.015, 7, 20)
          .scale(0.59, 1, 1)
          .rotateX(Math.PI / 2)
          .translate(0, 0.505 + i * 0.027, 0),
        [0.141, 0.094, 0.051]
      )
    for (const s of [-1, 1]) {
      const pts = []
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16
        pts.push(
          new THREE.Vector3(
            0.305 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7,
            0.542 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7,
            0.139 * s
          )
        )
      }
      piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 32, 0.038, 7, true), tar)
    }
    const e = mergeGeometries(pieces),
      g = new THREE.InstancedBufferGeometry()
    g.attributes = { ...e.attributes }
    const { n, a, q, c } = blockFrames(rigging.blocks)
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }),
      qn = attribute('bQ', 'vec4'),
      rot = (v) => v.add(cross(qn.xyz, cross(qn.xyz, v).add(v.mul(qn.w))).mul(2)),
      v = positionGeometry

    const code = int(attribute('bC', 'float')),
      origin = attribute('bP', 'vec4')
    const orient = (x) => BM.element(min(code.mod(32), 15)).mul(vec4(rot(x), 0)).xyz
    m.positionNode = place(origin.xyz, code).add(orient(v).mul(origin.w))
    m.normalNode = transformNormalToViewW(
      normalize(varying(W.ship.mul(vec4(orient(normalGeometry), 0)).xyz, 'vBlk'))
    )
    m.colorNode = attribute('tint', 'vec3').mul(
      sin(v.y.mul(49).add(v.x.mul(18)))
        .mul(0.064)
        .add(0.98)
    )
    m.aoNode = float(0.84)
    // Near and distant blocks retain the same anchors and shader. Only change the instance
    // buffers when a block crosses a threshold. The cheaper silhouette casts distant shadows.
    const low = blockShell()
    low.setAttribute(
      'tint',
      new THREE.Float32BufferAttribute(
        Array.from({ length: low.attributes.position.count }, () => [0.156, 0.063, 0.022]).flat(),
        3
      )
    )
    const streams = [g, low].map((geo) => {
      const mesh = new THREE.Mesh(geo, m)
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      rig.add(mesh)
      for (const [name, size] of [
        ['bP', 4],
        ['bQ', 4],
        ['bC', 1],
      ])
        geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size))
      return geo
    })
    const eye = new THREE.Vector3(),
      point = new THREE.Vector3(),
      tier = new Int8Array(n).fill(-1)
    rig.userData.sortBlocks = (camera) => {
      rig.worldToLocal(camera.getWorldPosition(eye))
      let changed = false
      for (let i = 0; i < n; i++) {
        point.fromArray(a, i * 4).applyMatrix4(bones[c[i] % 32])
        const range = Math.max(8, a[i * 4 + 3] * 51) + (tier[i] === 0 ? 2 : 0)
        const next = +(point.distanceToSquared(eye) > range * range)
        if (next !== tier[i]) {
          changed = true
          tier[i] = next
        }
      }
      if (!changed) return
      for (const geo of streams) geo.instanceCount = 0
      for (let i = 0; i < n; i++) {
        const geo = streams[tier[i]],
          j = geo.instanceCount++,
          d = geo.attributes
        d.bP.array.set(a.subarray(4 * i, 4 * i + 4), j * 4)
        d.bQ.array.set(q.subarray(4 * i, 4 * i + 4), j * 4)
        d.bC.setX(j, c[i])
      }
      for (const geo of streams) for (const key of ['bP', 'bQ', 'bC']) geo.attributes[key].needsUpdate = true
    }
  }

  // --- port lids
  const lids = [],
    tiers = {}
  for (const l of J.lids) (tiers[l.t] ??= []).push(l)
  for (const t in tiers) {
    const L = tiers[t],
      { w, hh } = L[0],
      bx = (x, y, z, sx, sy, sz, c) => {
        const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z),
          n = 24
        g.setAttribute(
          'color',
          new THREE.BufferAttribute(
            new Float32Array(n * 3).map((_, i) => Math.sqrt(c[i % 3])),
            3
          )
        )
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2))
        g.setAttribute(
          'uv1',
          new THREE.BufferAttribute(
            new Float32Array(n * 2).map((_, i) => (i % 2 ? 1 : 0.45)),
            2
          )
        )
        return g
      }
    // Ring bolts and inner battens share the animated lid transform.
    const fitting = (geo, c) => {
      const n = geo.attributes.position.count
      geo.setAttribute(
        'color',
        new THREE.BufferAttribute(
          Float32Array.from({ length: n * 3 }, (_, i) => Math.sqrt(c[i % 3])),
          3
        )
      )
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2))
      geo.setAttribute(
        'uv1',
        new THREE.BufferAttribute(
          Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0.35 : 0.38)),
          2
        )
      )
      return geo
    }
    const iron = [0.036, 0.03, 0.027]
    const g = mergeGeometries([
      ...[-1, 1].flatMap((s) => [
        fitting(
          new THREE.CylinderGeometry(0.04, 0.04, 0.206, 20)
            .rotateX(Math.PI / 2)
            .translate(0.063, -0.025, s * w * 0.3),
          iron
        ),
        fitting(
          new THREE.TorusGeometry(0.042, 0.009, 8, 22).translate(0.093, -hh * 0.786, s * w * 0.3),
          iron
        ),
        bx(0.077, -hh * 0.774, s * w * 0.3, 0.023, 0.114, 0.097, iron),
        bx(0.061, -hh * 0.51, s * w * 0.161, 0.004, hh * 0.91, 0.006, [0.004, 0.004, 0.004]),
      ]),
      fitting(
        new THREE.TorusGeometry(0.06, 0.012, 8, 28).rotateY(Math.PI / 2).translate(-0.093, -hh * 0.72, 0),
        iron
      ),
      fitting(
        new THREE.CylinderGeometry(0.021, 0.024, 0.054, 12)
          .rotateZ(Math.PI / 2)
          .translate(-0.078, -hh * 0.66, 0),
        iron
      ),
      ...[0.235, 0.48, 0.73].map((k) =>
        bx(-0.059, -hh * k, 0, 0.005, 0.006, w * 0.897, [0.108, 0.014, 0.008])
      ),
      bx(0.03, -hh / 2, 0, 0.06, hh * 1.024, w * 1.012, [0.016, 0.015, 0.015]),
      bx(-0.03, -hh / 2, 0, 0.055, hh * 0.9, w * 0.9, [0.36, 0.042, 0.024]),
      ...[-1, 1].flatMap((s) => [
        bx(0.055, -0.036, s * w * 0.3, 0.075, 0.071, 0.177, [0.024, 0.022, 0.018]),
        ...[0.17, 0.39, 0.65, 0.81].map((k) =>
          bx(0.081, -hh * k, s * w * 0.3, 0.018, 0.028, 0.028, [0.106, 0.084, 0.063])
        ),
      ]),
      ...[-1, 1].map((s) =>
        bx(0.066, -hh / 2 + 0.05, s * w * 0.3, 0.02, hh * 0.85, 0.07, [0.045, 0.03, 0.022])
      ),
    ])
    g.setAttribute(
      'iLight',
      new THREE.InstancedBufferAttribute(
        new Float32Array(L.length * 2).map((_, i) => (i % 2 ? 0 : 0.95)),
        2
      )
    )
    const im = new THREE.InstancedMesh(g, M.paintI, L.length)
    im.castShadow = im.receiveShadow = true
    im.frustumCulled = false
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    body.add(im)
    L.forEach((l, i) => {
      const n = V3(l.n),
        up = new THREE.Vector3(0, 1, 0),
        a = new THREE.Vector3().crossVectors(n, up).normalize(),
        m = new THREE.Matrix4().makeBasis(n, up, a).setPosition(V3(l.h))
      lids.push({ im, i, m, shut: l.shut, open: Math.abs(l.open), side: l.s > 0 ? -1 : 1 })
    })
  }
  await loading?.(44, 'Hoisting the colours')
  // --- flags
  const flag = (name, img, L, H, at) => {
    // Feed both flags the same shaders, including in the sun pass. Keep
    // precomputed amplitudes at the original precision before uniform upload.
    const cloth = uniform(new THREE.Vector4(L, -H, H * 0.123, H * 0.066)),
      edge = uniform(new THREE.Vector2(H * 0.03, name === 'ensign' ? 10 : 6))
    const g = new THREE.PlaneGeometry(1, 1, 72, 28),
      m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.9 }),
      u = attribute('uv', 'vec2'),
      t = u.x,
      s = u.y.oneMinus(),
      P = Fn(([t, s]) => {
        const e = t.pow(0.75),
          w = sin(t.mul(9.5).sub(T.mul(6.2)).sub(s.mul(1.2)))
            .mul(0.62)
            .add(sin(t.mul(19).sub(T.mul(9.7)).add(s.mul(3))).mul(0.2))
            .add(
              sin(t.mul(33).sub(T.mul(14.9)).add(s.mul(7.9)))
                .mul(t.pow(3))
                .mul(0.144)
            )
            .add(
              cos(t.mul(12).sub(T.mul(7.3)).sub(s.mul(17)))
                .mul(t)
                .mul(0.067)
            )
            .add(
              sin(t.mul(14.2).sub(T.mul(7.3)).sub(s.mul(4.3)))
                .mul(t)
                .mul(t)
                .mul(0.34)
            )
            .mul(e)
            .mul(cloth.z)
            .mul(
              sin(T.mul(1.38).sub(t.mul(3)))
                .mul(0.116)
                .add(1)
            )
            .mul(U_[name].y),
          dr = U_[name].x
        return vec3(
          t.mul(cloth.x).mul(0.95).mul(dr.mul(-0.55).add(1)),
          s
            .mul(cloth.y)
            .sub(t.mul(t).mul(cloth.x).mul(dr.mul(0.8).add(0.05)))
            .add(
              sin(T.mul(5.6).sub(t.mul(11)).add(s.mul(2.2)))
                .mul(t.pow(3))
                .mul(cloth.w)
            )
            .add(
              cos(t.mul(9).sub(T.mul(6)))
                .mul(t)
                .mul(edge.x)
            ),
          w
        )
      })
    const p0 = P(t, s).toVar(),
      n = normalize(cross(P(t.add(0.01), s).sub(p0), P(t, s.sub(0.02)).sub(p0)))
    m.positionNode = p0
    const vn = varying(n, 'vFlagNormal')
    m.normalNode = transformNormalToView(normalize(vn)).mul(faceDirection)
    const c = texture(img, u)
    const panels = abs(fract(s.mul(edge.y).add(0.5)).sub(0.5))
    const fold = smoothstep(0.026, 0.002, panels)
    const hem = smoothstep(0.992, 0.999, t).add(smoothstep(0.012, 0.001, t))
    m.colorNode = c.rgb
      .mul(fold.mul(-0.14).add(1))
      .mul(hem.mul(-0.21).add(1))
      .mul(
        texture(noise, u.mul(vec2(2, 1)))
          .x.mul(0.25)
          .add(0.84)
      )
    m.emissiveNode = c.rgb.mul(rigSun).mul(fold.mul(-0.56).add(1)).mul(0.033)
    const o = new THREE.Mesh(g, m)
    o.castShadow = true
    o.frustumCulled = false
    o.position.copy(V3(at))
    o.name = name
    body.add(o)
    return o
  }
  for (const mast of J.masts)
    for (const [key, yard] of Object.entries(mast.yards)) {
      const id = mast.name + '_' + key,
        s = sails[id] ?? sails[mast.name + '_course']
      if (!s || s.b !== B[id]) continue
      const n = Math.ceil((s.hw * 2) / 0.65),
        ties = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.023, 0.023, 1, 7),
          new THREE.MeshStandardNodeMaterial({ color: 0x806341 }),
          n + 1
        )
      for (let i = 0; i <= n; i++) {
        const a = s.hw * ((2 * i) / n - 1),
          p = V3(yard.c).addScaledVector(V3(yard.u), a),
          q = V3(s.o).addScaledVector(V3(s.u), a)
        q.y -= 0.047
        ties.setMatrixAt(i, new THREE.Matrix4().makeScale(1, p.y - q.y, 1).setPosition(p.lerp(q, 0.5)))
      }
      const turns = new THREE.InstancedMesh(
        new THREE.TorusGeometry(1, 0.038, 6, 20).rotateY(Math.PI / 2),
        ties.material,
        (n + 1) * 2
      )
      const axis = V3(yard.u).normalize()
      const orient = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis)
      const spar = node['Spar_' + id]
      // Measure spar taper directly from its exported vertices at each lashing.
      const center = V3(yard.c),
        radial = new THREE.Vector3(),
        stations = new Map()
      for (const mesh of spar.children) {
        const pos = mesh.geometry.attributes.position
        // The turned yard spans both arms through the origin. Reject nearby
        // footropes and sail lashings, which are offset by up to half a metre.
        if (pos.count !== 234) continue // Eleven lathed sections in this export.
        let root = false
        for (let k = 0; k < pos.count; k++) {
          radial.fromBufferAttribute(pos, k).sub(center)
          if (Math.abs(radial.dot(axis)) < 0.008 && Math.abs(radial.length() - yard.d * 0.5) < 0.004) {
            root = true
            break
          }
        }
        if (!root) continue
        for (let k = 0; k < pos.count; k++) {
          radial.fromBufferAttribute(pos, k).sub(center)
          const l = radial.dot(axis),
            r = radial.addScaledVector(axis, -l).length()
          if (r > yard.d * 0.19 && r < yard.d * 0.51) {
            const key = Math.round(Math.abs(l) * 100) / 100
            stations.set(key, Math.max(stations.get(key) || 0, r))
          }
        }
      }
      const table = Array.from(stations).sort((a, b) => a[0] - b[0])
      if (table.length < 2) table.splice(0, table.length, [0, yard.d * 0.5], [yard.L * 0.5, yard.d * 0.225])
      turns.name = 'Turns ' + id
      for (let i = 0; i <= n; i++) {
        const a = s.hw * ((2 * i) / n - 1),
          u = Math.abs(a)
        let j = 1
        while (j < table.length - 1 && table[j][0] < u) j++
        const [l, r0] = table[j - 1],
          [h, r1] = table[j]
        const r = THREE.MathUtils.lerp(r0, r1, THREE.MathUtils.clamp((u - l) / (h - l), 0, 1)) + 0.002
        for (let j = 0; j < 2; j++)
          turns.setMatrixAt(
            2 * i + j,
            new THREE.Matrix4().compose(
              center.clone().addScaledVector(axis, a + (j - 0.5) * 0.019),
              orient,
              new THREE.Vector3(0.183, r, r)
            )
          )
      }
      spar.add(ties, turns)
    }
  const flags = {
    ensign: flag('ensign', flagEnsign, 11, 5.5, J.flags.ensign),
    admiral: flag('admiral', flagAdmiral, 4.6, 3, J.flags.admiral),
  }
  const cabinFit = refurnish(node, M)
  performance.mark('victory:outfit')
  await loading?.(46, 'Fitting the cabins')
  const lightwork = optics({ body, node, M, cutMask, U, time: T, suspended, field: maps.field })
  // The books, papers and smaller fittings do not use the shared hull
  // materials. Give them the same light, including when they are carried.
  const litProps = new Set(Object.values(M))
  const illuminate = (material) => {
    if (litProps.has(material)) return
    litProps.add(material)
    const n = normalize(W.shipInv.mul(vec4(normalWorld, 0)).xyz)
    const view = normalize(W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp))
    interiorLight(material, {
      field: maps.field,
      apertures: maps.apertures,
      p: shp,
      n,
      offset: n,
      view,
      level: shp.y.sub(sheerN(shp.x)),
      weight: below(float(0.02)),
      ports: U.ports,
      lamps: U.lamps.mul(U.flick),
      metal: material.metalness > 0.3,
    })
  }
  const desk = charts(body, cutMask, node, M, lightwork, deckY, illuminate)
  const card = details({ node, body, M, deckY, cutMask, U, time: T, lightwork, paintings, seats: hold.seats })
  await loading?.(49, 'Stowing supplies')
  const measured = survey({ body, node, M, J, deckY, cutMask, U, paintings, hold })
  hold.seal()
  performance.mark('victory:survey')
  const staged = loading && stageFittings(body, M, measured.messLeads)
  await loading?.(53, 'Dressing the decks')
  measured.pendants = suspended
  measured.cabinFit = cabinFit
  measured.fleet = fittings(body, M, node, deckY)
  performance.mark('victory:fleet')
  measured.exterior = exteriorStats
  measured.contacts = contacts(node, M, body, deckY)
  const shading = {}
  cabinetShadows(node, M, deckY, maps.contacts, shading, J.wheel, F, mop)
  const lamps = renderer && loading ? pendantDraws(body, lightwork.pendants, surfacePacker()) : null
  const probeMaterial = visibilityTestMaterial()
  if (prime) {
    guns.prepareContacts()
    const props = new Set(litProps)
    for (const value of Object.values(M)) props.delete(value)
    prime(M, { body, rig, sails, ropes, flags, props, probeMaterial })
  }
  performance.mark('victory:cabinet')
  await loading?.(57, 'Preparing the sails')
  const yard = finishYard(node, M, body, cutMask, maps, ropes, deckY, desk, innerSkin, U.lamps.mul(U.flick))
  performance.mark('victory:yard')
  await loading?.(62, 'Checking the passages')
  keel(node)
  Object.assign(yard.stats, shading)
  yard.stats.watch = inspectFit(body, node, M, cutMask, deckY, lightwork.moving)
  performance.mark('victory:watch')
  yard.stats.carvings = finishCarvings(body, node, M, deckY, carvings)
  performance.mark('victory:carvings')
  const passage = passageWorks(body, node, M, deckY, guns, hold)
  performance.mark('victory:passage')
  // Rebuild imported bounds after the vertex-level fitting passes.
  for (const group of Object.values(node))
    for (const o of group.children)
      if (o.isMesh && !o.isInstancedMesh && o.frustumCulled) o.geometry.computeBoundingSphere()
  yard.stats.joinery = seatTimbers(node, M, body, deckY, J)
  yard.stats.batteryJoinery = dressBattery(node.Static_inside, M, body, deckY)
  performance.mark('victory:joinery')
  await loading?.(64, 'Securing the stores')
  yard.stats.repairs = repairs({
    body,
    node,
    M,
    J,
    F,
    deckY,
    guns,
    liningAt: innerSkin,
    pillars: measured.posts,
  })
  yard.stats.rangeLayout = rangeLayout({ node, M, body, lightwork })
  performance.mark('victory:range')
  await loading?.(66, 'Setting up the rigging')
  yard.stats.beakhead = beakhead(node, M, body)
  yard.stats.galley = galley({ node, M, body, cutMask, U })
  yard.stats.gratingBeds = gratingBeds({ node, M, body })
  yard.stats.openHatches = openHatches({ node, M, body }, hatches)
  yard.stats.bowPorts = fitBowPorts({ body, node, M, lids })
  yard.stats.braceGear = fitBraceGear({ body, node, M }, rigging)
  // Read both skins after the last opening is cut through them.
  const planking = node.Static_outside.children.find((o) => o.material === M.hull)
  const breadths = renderer && [lining(node, M), shell(planking.geometry, -2.45)]
  releaseWelds()
  const spatial = await sectors(body, M, node, measured.messLeads, loading, hold, probeMaterial, staged)
  performance.mark('victory:sectors')
  const skins = []
  body.traverse((o) => {
    if (o.isMesh && o.layers.isEnabled(0) && [M.hull, M.lining].includes(o.material)) skins.push(o)
  })
  const core = breadths && wallCore(body, ...breadths, skins)
  // The paintings are first used by the complete scene. Publish their
  // maps after worker assembly, when the compiler has had time to run.
  if (renderer) for (const img of paintings.values()) renderer.initTexture(img)
  paintings.clear()
  renderer?.initTexture(maps.contacts)
  performance.mark('victory:paintings')
  const ropesNear = closeBreeching(body, M.cloth, guns, rg.attributes)
  const stepYard = yard.step
  yard.step = (camera) => {
    stepYard(camera)
    ropesNear(camera)
  }
  yard.stats.sectors = spatial.report
  const propsInSight = renderer && loading ? propSight(desk.props) : null
  passage.visibility = (camera, p, cut, blocked) => {
    spatial.step(camera, p, cut, blocked)
    core?.(p, cut)
    lamps?.(p, cut, blocked, spatial.frustum)
    desk.updateCups(spatial.frustum, blocked)
    if (propsInSight) spatial.report.propSkips = propsInSight(blocked, cut)
  }
  const detail = canvasDetail(sails, bones)
  // Compile extra outputs only for an explicit inspection run.
  const inspection = new URLSearchParams(location.search).has('inspectLight') ? uniform(0) : null
  if (inspection) {
    for (const m of [...Object.values(M), rm]) {
      const setup = m.setupLightingModel.bind(m)
      m.setupLightingModel = (...args) => {
        const model = setup(...args)
        const finish = model.finish.bind(model)
        model.finish = (builder) => {
          finish(builder)
          const { reflectedLight: r, outgoingLight } = builder.context
          If(inspection.equal(6), () => {
            outgoingLight.assign(r.directDiffuse.add(r.directSpecular))
          })
          If(inspection.equal(8), () => {
            outgoingLight.assign(r.indirectSpecular)
          })
          If(inspection.equal(7), () => {
            outgoingLight.assign(r.indirectDiffuse.add(r.indirectSpecular))
          })
        }
        return model
      }
      const fill = m.emissiveNode
      m.emissiveNode = select(inspection.greaterThan(5), vec3(0), fill)
      const channels = [
        m.colorNode,
        normalView.mul(0.5).add(0.5),
        vec3(surfaceRoughness),
        vec3(m.aoNode),
        fill,
      ]
      m.outputNode = channels.reduce(
        (value, node, i) => select(inspection.equal(i + 1), vec4(node, 1), value),
        output
      )
    }
  }
  return {
    inspection,
    cutMaterials,
    updateCasters: spatial.updateCasters,
    materials: M,
    gangwayTimber: maps.wood,
    openings,
    J,
    passage,
    surfaceStats: pool.stats,
    detail,
    yard,
    weather,
    measured,
    desk,
    card,
    lightwork,
    refit,
    tackle,
    root,
    rig,
    rigging,
    body,
    node,
    parts,
    sails,
    B,
    guns,
    lids,
    ropes,
    flags,
    flagU: U_,
  }
}
const U_ = { ensign: uniform(new THREE.Vector2(0.1, 1)), admiral: uniform(new THREE.Vector2(0.1, 1)) }
import { cameraViewMatrix } from 'three/tsl'
function transformNormalToViewW(n) {
  return cameraViewMatrix.mul(vec4(n, 0)).xyz
}
const cv = (w, h, f) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    f(textureContext(c))
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  },
  WH = '#e2dccd',
  RD = '#bd1c22',
  BL = '#152a66'
const georgeTex = () =>
  cv(768, 512, (g) => {
    g.fillStyle = WH
    g.fillRect(0, 0, 768, 512)
    g.fillStyle = RD
    g.fillRect(0, 205, 768, 102)
    g.fillRect(333, 0, 102, 512)
  })
const ensignTex = () =>
  cv(1024, 512, (g) => {
    g.fillStyle = WH
    g.fillRect(0, 0, 1024, 512)
    g.fillStyle = RD
    g.fillRect(0, 222, 1024, 68)
    g.fillRect(478, 0, 68, 512)
    g.save()
    g.beginPath()
    g.rect(0, 0, 478, 222)
    g.clip()
    g.fillStyle = BL
    g.fillRect(0, 0, 478, 222)
    const ln = (c, w, a, b) => {
      g.strokeStyle = c
      g.lineWidth = w
      g.beginPath()
      g.moveTo(...a)
      g.lineTo(...b)
      g.stroke()
    }
    ln(WH, 46, [0, 0], [478, 222])
    ln(WH, 46, [478, 0], [0, 222])
    for (const [a, b, dx, dy] of [
      [[0, 0], [239, 111], -3, 7],
      [[478, 222], [239, 111], 3, -7],
      [[478, 0], [239, 111], -3, -7],
      [[0, 222], [239, 111], 3, 7],
    ])
      ln(RD, 14, [a[0] + dx, a[1] + dy], [b[0] + dx, b[1] + dy])
    ln(WH, 74, [239, 0], [239, 222])
    ln(WH, 74, [0, 111], [478, 111])
    ln(RD, 44, [239, 0], [239, 222])
    ln(RD, 44, [0, 111], [478, 111])
    g.restore()
  })
