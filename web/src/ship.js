import { capstanReach } from './walk.js'
import { squall } from './settings.js'
import { compressedMaps } from './compressedMaps.js'
import { shadowAtlas, cabinetShadows } from './applied.js'
import { weatherDeck } from './weather.js'
import { lining, anchorSegment } from './broadside.js'
import { canvasDetail, reliefMap } from './relief.js'
import { seatTimbers } from './seating.js'
import { sectors } from './sectors.js'
import { chisel, finishCarvings } from './carving.js'
import { hatches } from './hatches.js'
import { refurnish, inspectFit } from './watch.js'
import { passageWorks } from './passage.js'
import { canvasTexture, keelY, keel } from './trim.js'
import { floorcloth, yardMaps, irradiance, finishYard } from './yard.js'
import stockURL from './materials/stock.png'
import foldsURL from './materials/folds.png'
import { fittings } from './fleet.js'
import oakURL from './materials/oak.png'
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
import { exterior } from './exterior.js'
import { contacts } from './contacts.js'
import { survey } from './survey.js'
import { charts } from './chart.js'
import { details } from './details.js'
import { optics } from './optics.js'
import { wheelRims, cable, layCable } from './joinery.js'
import { clearance, stores } from './stores.js'
import { battery } from './battery.js'
import { fitOut, reeve, oldTackle } from './outfit.js'
// The ship: materials, moving rig, cloth, rope, guns and everything that can be worked by hand.
import * as THREE from 'three/webgpu'
import {
  Fn,
  If,
  uniform,
  uniformArray,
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
  normalWorld,
  transformNormalToView,
  cameraPosition,
  bumpMap,
  faceDirection,
  Loop,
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
const stains = uniformArray(soak, 'vec2')
const V3 = (a) => new THREE.Vector3(...a)
import { deckY, sheer } from './deckLevel.js'
export { deckY, sheer }
const shp = varying(W.shipInv.mul(vec4(positionWorld, 1)).xyz, 'vShip')
const sheerN = Fn(([x]) =>
  select(x.lessThan(3), x.sub(3).div(31).pow(2).mul(1.6), x.sub(3).div(25).pow(2).mul(0.95))
)
const cutMask = Fn(() => {
  const zz = shp.y.sub(sheerN(shp.x))
  return U.side.notEqual(0).and(shp.z.mul(U.side).greaterThan(U.off)).or(zz.greaterThan(U.level)).not()
})
// --------------------------------------------------------------- lantern light below decks, worked per pixel so it falls on both sides of every bulkhead
const LP = Array.from({ length: 46 }, () => new THREE.Vector4(0, -99, 0, 0)),
  LU = uniformArray(LP, 'vec4')
const below = Fn(([bias]) => {
  const zz = shp.y.sub(sheerN(shp.x)).sub(shp.z.div(7.5).pow(2).oneMinus().mul(0.16)).sub(bias),
    waist = shp.x.greaterThan(0.5).and(shp.x.lessThan(12.5)).and(abs(shp.z).lessThan(4.6)),
    top = select(waist, 5.08, select(shp.x.lessThan(-16.9), 9.45, 7.25))
  return step(zz, top)
    .mul(
      step(abs(shp.z), max(halfB(shp.x, shp.y).sub(0.12), step(shp.x, -22.5).mul(step(2.4, shp.y)).mul(5.7)))
    )
    .mul(step(-32.4, shp.x))
    .mul(step(shp.x, 26.5))
})
const lantern = Fn(([n]) => {
  const s = float(0).toVar(),
    p = shp.toVar()
  Loop(46, ({ i }) => {
    const d = LU.element(i).xyz.sub(p).toVar(),
      r2 = dot(d, d).toVar()
    If(r2.lessThan(60), () => {
      const r = r2.sqrt(),
        hold = LU.element(i).y.lessThan(-2),
        w = smoothstep(-1.15, -0.85, d.y).mul(
          smoothstep(select(hold, float(4.2), float(2.1)), select(hold, float(3.6), float(1.7)), d.y)
        )
      const phase = LU.element(i).x.mul(13.73).add(LU.element(i).z.mul(3.47)),
        twitch = sin(T.mul(7.54).add(phase))
          .mul(0.054)
          .add(sin(T.mul(14.23).add(phase.mul(0.79))).mul(0.037))
          .add(1)
      s.addAssign(
        w
          .mul(twitch)
          .mul(dot(n, d).div(r).mul(0.62).add(0.38).max(0))
          .div(r2.mul(0.72).add(0.29))
          .mul(smoothstep(7.7, 3.5, r))
      )
    })
  })
  return s
})
const LAMPC = vec3(1, 0.552, 0.245),
  lampK = U.lamps.mul(U.flick).mul(S.day.mul(-0.25).add(1)).mul(0.635)
// --------------------------------------------------------------- hull, deck and fittings
export function makeMaterials(noise, oak, finish, stock, maps) {
  const carpet = floorcloth(THREE),
    shingle = reliefMap(true),
    weave = reliefMap(false)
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
    for (const inst of [0, 1]) {
      const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }),
        p = positionGeometry,
        n = normalGeometry,
        C = sq(attribute('color', 'vec3')),
        L0 = attribute('uv', 'vec2'),
        rm = attribute('uv1', 'vec2'),
        gl = inst ? attribute('iLight', 'vec2') : vec2(1, 0)
      const sky = sq(L0.x).mul(inst ? sq(gl.x) : 1),
        lamp = sq(L0.y.oneMinus())
          .mul(4)
          .add(inst ? sq(gl.y).mul(4) : 0)
      let slopes = null
      let col = C,
        rough = rm.x,
        metal = rm.y.oneMinus(),
        em = null,
        bump = null
      const zz = p.y.sub(sheerN(p.x)),
        t1 = tri(p, n, 0.16),
        t2 = tri(p, n, 0.9)
      // Axis projections stay attached to the stock, including moving instances.
      const planes = (map, scale) => {
        const w = abs(n).pow(vec3(6))
        return texture(map, p.xz.mul(scale))
          .mul(w.y)
          .add(texture(map, p.xy.mul(scale)).mul(w.z))
          .add(texture(map, p.yz.mul(scale)).mul(w.x))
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
            .mul(step(p.x, 28.25))
            .mul(step(0.42, az))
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
            mix(vec3(0.566, 0.336, 0.19), vec3(0.443, 0.234, 0.125), pid.mul(0.6)),
            vec3(0.56, 0.375, 0.16),
            fade.mul(0.5)
          ),
          b = mix(
            mix(vec3(0.012, 0.012, 0.014), vec3(0.03, 0.03, 0.032), pid),
            vec3(0.062, 0.062, 0.064),
            fade.mul(0.5)
          )
        let pc = mix(b, o, och)
        pc = mix(
          pc,
          mix(vec3(0.05, 0.045, 0.04), vec3(0.21, 0.125, 0.055), och),
          smoothstep(0.52, 0.8, st.y.mul(0.6).add(st.x.mul(0.4))).mul(0.7)
        )
        pc = mix(
          pc,
          vec3(0.19, 0.15, 0.11),
          smoothstep(0.8, 0.86, t2.y)
            .mul(smoothstep(0.5, 0.7, t1.w))
            .mul(0.8)
        )
        pc = mix(pc, vec3(0.01, 0.009, 0.008), seam.mul(0.62))
        // Dark plugged fastenings near the ends of each strake. Fade with distance.
        const fine = smoothstep(0.0, 1, float(1).sub(length(cameraPosition.sub(positionWorld)).div(24)))
        const butt = abs(fract(sx.add(0.5)).sub(0.5)).mul(6.4)
        const pair = abs(abs(fract(row).sub(0.5)).sub(0.27)).mul(0.285)
        const dist = length(vec2(butt.sub(0.064), pair))
        const nail = float(1)
          .sub(smoothstep(0.008, 0.017, dist))
          .mul(fine)
        const stockSide = texture(stock, vec2(sx.add(h), zz.mul(0.65).add(pid)))
        pc = pc.mul(stockSide.r.sub(0.5).mul(0.88).add(1))
        pc = pc.mul(nail.mul(-0.48).add(1))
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
        col = mix(pc.mul(grain(p.x, p.y).mul(0.43).add(1)), cc, isC)
        rough = mix(float(0.4).add(fade.mul(0.2)).sub(tide.mul(0.2)), float(0.42), isC)
        metal = isC.mul(smoothstep(0.75, 0.4, vd)).mul(0.75)
        bump = mix(
          pid.mul(0.35).add(t2.y.mul(0.22)).sub(seam),
          cid.mul(0.4).add(t2.x.mul(0.3)).sub(cs),
          isC
        ).mul(0.018)
        bump = bump.sub(nail.mul(0.004))
        const streaks = texture(finish, vec2(p.x.mul(0.31), p.y.mul(0.19)))
        const run = smoothstep(0.54, 0.82, streaks.b.mul(0.77).add(t1.x.mul(0.23)))
        const flake = smoothstep(0.73, 0.89, finishAt.r.add(run.mul(0.07)).add(seam.mul(0.09)))
        col = col.mul(timber.r.mul(0.62).add(0.69)).mul(run.mul(-0.27).add(1))
        col = mix(col, mix(vec3(0.156, 0.082, 0.037), vec3(0.069, 0.169, 0.118), isC), flake.mul(0.77))
        rough = rough.add(streaks.b.sub(0.5).mul(0.45)).add(flake.mul(0.22))
        bump = bump.mul(0.41).add(timber.g.mul(0.0018)).add(finishAt.g.mul(0.0008)).sub(flake.mul(0.001))
      } else if (cls === 'deck') {
        // 230 mm strakes, staggered four-frame butts and paired timber plugs.
        const edge = texture(finish, p.xz.mul(0.89)),
          row = p.z.add(edge.r.sub(0.5).mul(0.009)).div(0.23)
        const id = floor(row),
          frame = p.x.div(1.7),
          course = frame.add(id.mul(0.25).fract().mul(4)).div(4)
        const pid = hash(id.mul(97).add(floor(course)).add(4000))
        const dist = (a, pitch) => abs(fract(a.add(0.5)).sub(0.5)).mul(pitch)
        const across = dist(row, 0.23),
          end = dist(course, 6.8)
        const gap = min(across, end),
          seam = line(gap, float(0.0048)),
          lip = line(gap, float(0.012))
        const bolt = min(dist(frame.add(0.5), 1.7), abs(end.sub(0.055)))
        const hole = length(vec2(bolt, abs(across.sub(0.049))))
        const plug = line(hole, float(0.016)),
          rim = line(hole, float(0.019)).sub(plug)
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
        const albedo = scan(maps.wood),
          hand = scan(maps.rough).r
        const fibre = scan(maps.normal).xy.mul(2).sub(1)
        const vein = wood.r.sub(0.5).mul(0.68).add(albedo.g.sub(0.42).mul(0.86)),
          grime = wood.b.mul(0.55).add(edge.r.mul(0.45))
        const patch = texture(finish, p.xz.mul(vec2(0.115, 0.22))).r
        const scuff = smoothstep(0.61, 0.79, grime.add(patch.sub(0.5).mul(0.47)).add(pid.sub(0.5).mul(0.11)))
        const top = step(0.45, n.y.mul(faceDirection))
        const outer = max(
          step(7.21, zz),
          step(5, zz)
            .mul(step(0.65, p.x))
            .mul(step(p.x, 12.4))
            .mul(step(abs(p.z), 4.6))
        )
        const path = smoothstep(4.6, 1.4, abs(p.z)).mul(0.64).add(patch.mul(0.56)).min(1)
        const oakTone = mix(
          vec3(0.138, 0.081, 0.042),
          vec3(0.359, 0.242, 0.15),
          pid.mul(0.45).add(path.mul(0.55))
        )
        const sun = mix(
          vec3(0.271, 0.198, 0.141),
          vec3(0.56, 0.514, 0.441),
          pid.mul(0.45).add(patch.mul(0.55))
        )
        const bleach = mix(sun, vec3(0.475, 0.429, 0.36), 0.24)
        const soak = exp(end.mul(-11)).mul(patch.mul(0.39)).add(lip.mul(0.122))
        const tone = mix(vec3(0.69, 0.584, 0.46), vec3(1.19, 1.18, 1.15), cut.mul(0.72).add(path.mul(0.28)))
        const boards = mix(oakTone, bleach, outer)
          .mul(mix(vec3(1), albedo.rgb.mul(0.93).add(0.564), 0.54))
          .mul(tone)
          .mul(soak.oneMinus())
          .mul(vein.mul(1.57).add(1).max(0.19))
          .mul(patch.mul(0.56).add(0.71))
        col = mix(boards, boards.mul(vec3(0.37, 0.233, 0.172)), scuff.mul(outer.mul(0.44).add(0.53)))
        col = mix(
          col,
          mix(vec3(0.19, 0.111, 0.048), vec3(0.58, 0.399, 0.218), outer).mul(edge.r.mul(0.61).add(0.72)),
          plug
        )
        col = mix(
          col.mul(rim.mul(-0.68).add(1)).mul(lip.mul(-0.23).add(1)),
          vec3(0.012, 0.009, 0.008),
          seam.mul(0.96)
        )
        const wq = shp.xz.sub(vec2(-9.5, -2.4))
        const wet = smoothstep(1.05, 0.8, length(wq.div(vec2(1.5, 1.05))).add(patch.sub(0.5).mul(0.62)))
          .mul(outer)
          .mul(top)
        col = mix(
          vec3(0.64, 0.59, 0.48).mul(vein.mul(0.47).add(0.99)).mul(seam.mul(-0.42).add(1)),
          col.mul(wet.mul(-0.55).add(1)),
          top
        )
        rough = mix(float(0.52).sub(path.mul(0.235)), float(0.635), outer)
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
        // Quarter-sawn curl, patches of raised grain and worn pitch seams.
        const curl = wood.r.sub(0.5).mul(0.68).add(edge.r.sub(0.5).mul(0.21))
        const aged = top.mul(smoothstep(0.24, 0.79, cut.mul(0.65).add(wood.b.mul(0.35))))
        col = col.mul(mix(vec3(1), vec3(0.881, 0.902, 0.928), aged)).mul(curl.mul(0.36).add(1))
        rough = rough.add(curl.mul(0.52)).add(aged.mul(0.074)).sub(plug.mul(0.09))
        slopes = vec3(fibre.y, 0, fibre.x).mul(top.mul(0.58))
        bump = wood.g
          .mul(0.00174)
          .add(edge.g.mul(0.00062))
          .sub(lip.mul(0.0016))
          .sub(seam.mul(0.0024))
          .sub(scuff.mul(0.0008))
          .sub(rim.mul(0.0008))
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
          const batch = hash(floor(shp.x.mul(0.704).add(0.28)).add(97).add(gl.y.mul(198)))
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
      } else if (cls === 'metal') {
        const scale = finishAt.r.mul(0.68).add(t2.y.mul(0.32))
        const oxide = smoothstep(0.69, 0.85, scale)
        col = mix(C.mul(scale.mul(1.25).add(0.41)), vec3(0.105, 0.043, 0.018), oxide.mul(0.73))
        rough = rm.x.add(scale.sub(0.53).mul(0.72)).add(oxide.mul(0.23))
        const burnish = smoothstep(0.38, 0.79, finishAt.g.mul(0.64).add(t2.z.mul(0.36)))
        const hold = step(shp.y, -2)
        rough = rough.sub(burnish.mul(0.148)).add(hold.mul(0.052))
        col = col.mul(burnish.mul(0.24).add(0.901))
        metal = metal.mul(oxide.oneMinus())
        const hearth = vec3(shp.x.sub(16.9), shp.y.sub(4.37), shp.z)
        const soot = smoothstep(1.91, 0.42, dot(hearth, hearth)).mul(smoothstep(0.18, 0.71, t2.x))
        col = col.mul(soot.mul(-0.63).add(1))
        const pits = smoothstep(0.62, 0.82, t2.z).mul(oxide.mul(0.78).add(0.18))
        rough = rough.add(pits.mul(0.32)).add(soot.mul(0.22))
        bump = finishAt.g.mul(0.00065).sub(pits.mul(0.0012))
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
        col = C.mul(f.y.mul(0.32).add(0.81)).mul(r.mul(0.045).add(0.973))
        const thread = sin(p.x.add(p.y).mul(1030))
          .mul(sin(p.z.add(p.y).mul(990)))
          .mul(smoothstep(0.003, 0.0006, length(fwidth(p))))
        col = col.mul(thread.mul(0.21).add(1))
        bump = f.y.mul(0.002).add(thread.mul(0.00012))
      } else if (cls === 'paint') {
        const st = nz(vec2(p.x.add(p.z).mul(0.5), p.y.mul(0.05))),
          dirt = smoothstep(0.55, 0.85, st.y.mul(0.6).add(t1.x.mul(0.4)))
        col = mix(C.mul(t2.x.mul(0.34).add(0.8)), C.mul(0.45).add(0.01), dirt.mul(0.45))
        rough = rm.x.add(t2.y.mul(0.18))
        bump = t2.y.mul(0.002)
      } else {
        col = C.mul(t2.x.mul(0.6).add(0.68))
        rough = rm.x.add(t2.y.mul(0.16))
      }
      if (cls === 'paint' && !inst) {
        // Keep the continuous bed under the shingle when distance removes loose chips.
        const bed = smoothstep(-5.96, -6.1, p.y).mul(smoothstep(0.58, 0.91, abs(n.y)))
        const peb = texture(shingle, p.xz.mul(0.61))
        slopes = vec3(peb.x.sub(0.5), 0, peb.y.sub(0.5)).mul(bed.mul(0.83))
        col = mix(
          col,
          vec3(0.245, 0.194, 0.148).mul(peb.z.mul(0.63).add(0.38)).mul(peb.w.mul(0.61).add(0.67)),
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
        rough = mix(rough, fleck.mul(0.112).add(0.177), canvas)
        const textile = vec2(p.z.sub(1.55).div(3.68), p.x.add(26.67).div(3.08)).add(0.5)
        const rug = canvas
          .mul(step(zz, 7.16))
          .mul(step(0, min(textile.x, textile.y)))
          .mul(step(max(textile.x, textile.y), 1))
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
        const orlop = step(p.x, -10.5).mul(step(p.y, 0.68))
        const planking = step(1, abs(p.z)).mul(step(zz, 7.18)).mul(sidePlanks)
        const reveal = line(abs(fract(zz.div(0.274)).sub(0.5)), float(0.008))
        const bulwark = step(7.19, zz)
          .mul(step(4.3, abs(p.z)))
          .mul(sidePlanks)
        const wash = mix(vec3(0.645, 0.574, 0.446), vec3(0.399, 0.479, 0.462), cabin)
        const stripe = mix(
          vec3(0.625, 0.508, 0.361),
          vec3(0.556, 0.302, 0.113),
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
        const patina = lumber.mul(0.092).add(0.89).add(rubbed.mul(0.09)).sub(foot.mul(0.39))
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
          0.61,
          0.85,
          stockPaint.b.mul(0.65).add(finishAt.r.mul(0.35)).add(foot.mul(0.19))
        )
        const boardMask = max(planking, bulwark)
        col = mix(
          col,
          col.mul(stockPaint.r.sub(0.5).mul(0.76).add(1)).mul(lumber.mul(0.15).add(0.918)),
          boardMask
        )
        col = mix(col, vec3(0.158, 0.082, 0.039), boardMask.mul(rubbedThrough).mul(0.57))
        bump = bump.add(stockPaint.g.mul(0.0013).mul(boardMask))
        rough = mix(rough, float(0.42).add(rubbedThrough.mul(0.21)), max(planking, lime))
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
        const loss = smoothstep(0.78, 0.92, finishAt.r.add(dirt.mul(0.085)))
        col = col.mul(brush.mul(0.47).add(tooth.mul(0.23)).add(1)).mul(dirt.mul(-0.235).add(1))
        if (!fabric) col = mix(col, vec3(0.153, 0.087, 0.036), loss.mul(0.62))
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
      m.colorNode = col
      m.roughnessNode = clamp(rough, 0.05, 1)
      m.metalnessNode = metal
      const out_ = ['hull', 'copper', 'carved'].includes(cls),
        back = ['deck', 'paint', 'wood'].includes(cls) && !inst,
        sk = back ? select(faceDirection.lessThan(0), min(sky.mul(0.1), 0.05), sky) : sky
      m.aoNode = clamp(sk.mul(1.08), 0, 1)
      if (!out_ && cls !== 'pane')
        m.metalnessNode = float(metal).mul(smoothstep(0.0, 0.45, sk).mul(0.85).add(0.15))
      const alb = em ? C : col,
        w0 = LAMPC.mul(lampK)
      const li = out_
        ? null
        : Fn(() => {
            const q = lamp.mul(0.69).toVar(),
              dayl = float(0).toVar()
            If(
              below(cls === 'deck' ? select(faceDirection.lessThan(0), 0.06, -0.05) : float(0)).greaterThan(
                0.5
              ),
              () => {
                const gn = inst ? normalize(cross(shp.dFdx(), shp.dFdy())) : normalize(n).mul(faceDirection),
                  nn = inst
                    ? gn.mul(
                        select(
                          dot(gn, W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp)).lessThan(0),
                          -1,
                          1
                        )
                      )
                    : gn
                q.addAssign(
                  select(shp.x.lessThan(-27.4).and(nn.x.lessThan(-0.12)), 0, 1)
                    .mul(lantern(nn))
                    .mul(clamp(sk.mul(-0.5).add(1), 0.4, 1))
                    .add(0.053)
                )
                dayl.assign(
                  smoothstep(0.2, 0.9, shp.y)
                    .mul(smoothstep(0.8, 5.2, abs(shp.z)).mul(0.082).add(0.044))
                    .mul(clamp(sk.mul(-2.5).add(1), 0, 1))
                    .mul(abs(nn.y).mul(0.4).add(0.6))
                )
              }
            )
            return vec2(q, dayl)
          })() // y: daylight scattered in through the open ports
      // Cool bounce through the battery ports and raking stern light.
      const normalShip = normalize(W.shipInv.mul(vec4(normalWorld, 0)).xyz)
      const rel = shp.y.sub(sheerN(shp.x))
      const offset = step(2.9, rel).mul(step(rel, 5.1)).mul(1.7)
      const dx = abs(fract(shp.x.add(24.2).sub(offset).div(3.4).add(0.5)).sub(0.5)).mul(3.4)
      const ports = smoothstep(2.2, 6.6, abs(shp.z))
        .mul(smoothstep(1.65, 0.13, dx))
        .mul(U.ports)
        .mul(smoothstep(0.48, 1.18, rel))
        .mul(smoothstep(7.4, 6.9, rel))
      const windows = smoothstep(-21, -30, shp.x).mul(smoothstep(2.6, 3.6, rel))
      const side = normalShip.z.mul(shp.z.sign()).mul(0.48).add(0.52)
      const spillLine = smoothstep(0.97, 0.34, dx)
        .mul(smoothstep(5.86, 3, abs(shp.z)))
        .mul(normalShip.y.max(0))
      const bounced = ports
        .mul(side.mul(0.55).add(spillLine.mul(0.52)))
        .add(windows.mul(normalShip.x.mul(-0.42).add(0.58)).mul(0.54))
      const cool = out_
        ? float(0)
        : bounced
            .add(ports.mul(0.092))
            .add(smoothstep(-0.1, 3.6, shp.y.negate()).mul(0.034))
            .mul(below(float(0.035)))
            .mul(S.day)
      const field = irradiance(maps.field, shp, normalShip)
      const lampVisibility = field.z.mul(5).min(1).mul(0.61).add(0.39)
      const diffuse = field.x.mul(3.05).add(field.w.mul(1.52)).min(0.65)
      const response = below(float(0.035))
        .mul(S.day)
        .mul(mix(0.48, 1, U.ports.max(windows)))
      const open = field.y.mul(0.61).add(0.39)
      const well = smoothstep(0.1, 0.8, rel).mul(smoothstep(7.21, 6.5, rel))
      const portPath = ports.mul(smoothstep(0.22, 0.92, normalShip.y)).mul(U.ports)
      const light = out_
        ? w0.mul(lamp).mul(0.8)
        : w0
            .mul(li.x)
            .mul(lampVisibility)
            .add(w0.mul(field.z.mul(0.32)))
            .add(
              vec3(0.8, 0.91, 1).mul(
                li.y
                  .mul(S.day)
                  .add(cool.mul(0.82))
                  .add(diffuse.mul(response).mul(well.mul(-0.32).add(0.94)))
              )
            )
            .add(vec3(1, 0.68, 0.41).mul(field.w).mul(response).mul(0.64))
            .mul(open)
      m.emissiveNode = em ? em.add(alb.mul(light)) : alb.mul(light)
      if (!out_ && !em) {
        const shade = well.mul(open.oneMinus()).mul(-0.55).add(1)
        m.emissiveNode = m.emissiveNode.mul(shade).add(
          col
            .mul(vec3(0.195, 0.239, 0.27))
            .mul(portPath)
            .mul(well)
            .mul(S.day)
        )
      }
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
        )
      }
      if (['wood', 'paint', 'metal', 'deck', 'cloth'].includes(cls)) {
        // Open sky bounce in shade along the bulwarks, plus the paired helm lanterns.
        const spill = exp(abs(shp.x.add(31.1)).mul(-0.52))
          .mul(smoothstep(3.7, 4.61, rel))
          .mul(smoothstep(10, 9, rel))
          .mul(S.day)
          .mul(0.23)
        const skyFill = spill.add(smoothstep(7.16, 7.61, rel).mul(S.day).mul(0.084))
        const delta = vec3(shp.x.add(16.39), shp.y.sub(9.43), abs(shp.z).sub(1.952))
        const local = dot(delta, delta)
        const task = vec3(shp.x.add(2.193), shp.y.sub(6.714), shp.z.sub(3.58))
        const proximity = dot(task, task)
        const cockpit = vec3(shp.x.add(14.4), shp.y.add(0.348), abs(shp.z).sub(3.69))
        const pool = smoothstep(6.9, 0.48, dot(cockpit, cockpit))
          .mul(normalShip.y.mul(0.41).add(0.67))
          .mul(U.lamps)
          .mul(0.75)
        const bowFill = smoothstep(20.8, 24.6, shp.x)
          .mul(smoothstep(6.5, 5.86, shp.y))
          .mul(vec3(0.35, 0.253, 0.161))
          .mul(U.lamps.mul(0.67).add(S.day.mul(0.52)).add(0.12))
        const low = bowFill.add(
          smoothstep(-2.6, -5.7, shp.y)
            .mul(vec3(0.097, 0.065, 0.041))
            .mul(U.lamps)
        )
        const taskFill = smoothstep(2.32, 0.16, proximity)
          .mul(dot(normalShip, normalize(task)).mul(-0.55).add(0.45).max(0))
          .div(proximity.mul(3.7).add(0.46))
          .mul(U.lamps)
          .mul(U.flick)
        const glow = U.lamps
          .mul(U.flick)
          .mul(float(1).sub(smoothstep(0.08, 3.8, local)))
          .div(local.mul(4.5).add(0.52))
        m.emissiveNode = m.emissiveNode.add(
          col.mul(
            vec3(0.83, 0.91, 1)
              .mul(skyFill)
              .add(low)
              .add(vec3(1, 0.48, 0.16).mul(glow.add(taskFill).add(pool)))
          )
        )
      }
      // Sky through the three curved rows of windows. Light falls away toward
      // the partitions and switches off on the reverse face of the stern.
      if (!inst && ['paint', 'deck', 'wood', 'cloth'].includes(cls)) {
        const offsetZ = min(abs(shp.z), 5.15)
        const range = shp.x.add(31.92).sub(offsetZ.pow(2).mul(0.017))
        const near = smoothstep(0.12, 1.2, range).mul(smoothstep(9.75, 1.8, range))
        const room = smoothstep(2.86, 3.29, rel)
          .mul(smoothstep(9.45, 9.02, rel))
          .mul(smoothstep(6.4, 4.78, abs(shp.z)))
        const apertureZ = abs(fract(shp.z.div(1.193).add(0.5)).sub(0.5))
        const pattern = mix(1, smoothstep(0.54, 0.21, apertureZ), smoothstep(6, 1, range).mul(0.76))
        const incidence = normalShip.x.mul(-0.53).add(0.52).add(abs(normalShip.y).mul(0.28))
        // Ship-local window irradiance. Directional sky and warmer bounce replace
        // part of the flat fill. Sample at the surface to respect the partitions.
        const skyDir = normalize(vec3(-1, 0.32, shp.z.mul(-0.065)))
        const facing = dot(normalShip, skyDir).mul(0.5).add(0.5)
        const bounce = field.x.mul(2.6).add(field.w).clamp(0, 1)
        const transmission = open.mul(0.71).add(bounce.mul(0.29))
        const skyEnergy = near
          .mul(pattern)
          .mul(room)
          .mul(S.day)
          .mul(mix(incidence, facing, 0.58))
          .mul(transmission)
        const ground = vec3(0.97, 0.774, 0.557).mul(smoothstep(-0.19, -0.95, normalShip.y).mul(0.26))
        m.emissiveNode = m.emissiveNode.add(
          col.mul(vec3(0.39, 0.466, 0.538).add(ground.mul(bounce.mul(0.51).add(0.69)))).mul(skyEnergy)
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
        const grain = stroke.mul(0.115).add(t2.r.sub(0.5).mul(0.051))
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
          .mul(fresnel.mul(2.22).add(0.26))
        const glimmer = smoothstep(0.34, 0.048, abs(r.y.sub(0.22).add(grain)))
          .mul(ports.mul(0.082).add(aft.mul(0.078)))
          .mul(smoothstep(0.8, 0.15, abs(view.y)))
        const shine = glint
          .mul(aft)
          .mul(cls === 'wood' ? 0.58 : 1.12)
          .add(glimmer)
          .mul(polish)
          .mul(S.day)
        m.emissiveNode = m.emissiveNode.add(vec3(0.69, 0.83, 1).mul(shine))
      }
      if (cls === 'deck') {
        // Broaden the port reflections on scuffed and less polished boards.
        const eye = W.shipInv.mul(vec4(cameraPosition, 1)).xyz.sub(shp)
        const ray = normalize(eye)
        const glint = pow(abs(ray.z), 4).mul(smoothstep(0.89, 0.12, abs(ray.y)))
        const polish = smoothstep(0.62, 0.19, rough)
        const distance = float(7.2).sub(abs(shp.z)).max(0).div(abs(ray.z).max(0.12))
        const tilt = texture(finish, shp.xz.mul(0.57)).g.sub(0.5)
        const projected = shp.x.sub(ray.x.mul(distance)).add(tilt.mul(0.56))
        const error = abs(fract(projected.add(24.2).sub(offset).div(3.4).add(0.5)).sub(0.5))
        const cone = smoothstep(0.35, 0.075, error)
          .mul(smoothstep(2.4, 0.98, distance.mul(ray.y)))
          .mul(smoothstep(0.28, 0.9, abs(shp.z)))
          .mul(step(ray.z.mul(shp.z), 0))
          .mul(step(0.45, rel))
          .mul(step(rel, 7.19))
          .mul(U.ports)
          .mul(step(shp.x, 23))
          .mul(step(-25, shp.x))
        const spill = glint
          .mul(polish)
          .mul(ports.mul(0.63).add(cone.mul(1.14)))
          .mul(S.day)
          .mul(step(0.55, n.y.mul(faceDirection)))
        m.emissiveNode = m.emissiveNode.add(vec3(0.28, 0.355, 0.44).mul(spill))
      }
      if (cls === 'glass' && !inst) {
        // Angle-dependent sky and sea reflections in the slightly rippled stern lights.
        const eye = normalize(cameraPosition.sub(positionWorld))
        const incidence = dot(normalWorld, eye)
        const r = normalWorld.mul(incidence.mul(2)).sub(eye)
        const waviness = t1.x.sub(0.5).mul(0.052).add(t2.y.sub(0.5).mul(0.017))
        const band = r.y.add(waviness).add(ream).add(key.sub(0.5).mul(0.019))
        const fresnel = pow(abs(incidence).oneMinus().max(0), 3).mul(0.52).add(0.084)
        const sea = vec3(0.045, 0.097, 0.119)
        const skyTint = mix(S.hor, S.zen, smoothstep(0.0, 0.84, band)).mul(vec3(0.83, 1, 0.98))
        const mirror = mix(sea, skyTint, smoothstep(-0.035, 0.018, band))
        const rim = pow(abs(band).mul(4).add(1), -3).mul(0.06)
        m.emissiveNode = m.emissiveNode.add(
          mirror
            .mul(fresnel.add(rim).add(seed).mul(key.mul(0.28).add(0.88)))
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
          .add(LAMPC.mul(lampK).mul(0.024))
        m.emissiveNode = m.emissiveNode
          .mul(0.47)
          .add(fill.mul(strip.add(rim.mul(0.54))).mul(C.add(0.08).sqrt()))
      }
      if (cls === 'metal' || cls === 'gold') {
        const reflected = normalWorld
          .mul(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))).mul(2))
          .sub(normalize(cameraPosition.sub(positionWorld)))
        const streak = pow(abs(dot(reflected, normalize(vec3(0.54, 0.16, -0.82)))), 44)
        const sheen = pow(abs(dot(reflected, normalize(vec3(-0.27, 0.32, 0.91)))), 26)
        const stripe = smoothstep(0.23, 0.04, abs(reflected.y.sub(0.22)))
        m.emissiveNode = m.emissiveNode.add(
          C.mul(stripe.mul(0.16).add(streak.mul(0.6)).add(sheen.mul(0.46))).mul(
            LAMPC.mul(lampK).add(vec3(0.56, 0.68, 0.77).mul(S.day.mul(0.32)))
          )
        )
      }
      if (!inst && (cls === 'paint' || cls === 'deck')) {
        const height = rel.sub(float(1).sub(shp.z.div(7.5).pow(2)).mul(0.16))
        const dist = min(abs(height.sub(2.9)), min(abs(height.sub(5.1)), abs(height.sub(7.25))))
        const ink = texture(maps.contacts, shp.xz.add(vec2(32, 7)).div(14)).rgb
        const amount = mix(ink.r, mix(ink.g, ink.b, step(6, height)), step(4, height))
        const occlusion = amount
          .mul(smoothstep(0.072, 0.022, dist))
          .mul(step(0.79, normalShip.y))
          .mul(smoothstep(-17.95, -19, shp.x))
        const visibility = occlusion.mul(-0.87).add(1)
        m.colorNode = col.mul(visibility)
        m.emissiveNode = m.emissiveNode.mul(visibility)
      }
      if (cls === 'cloth') {
        const thread = texture(weave, vec2(p.x.add(p.z), p.y.add(p.z.mul(0.32))).mul(17))
        const warp = vec3(thread.r.sub(0.5), thread.g.sub(0.5), thread.r.sub(0.5))
        slopes = warp.sub(n.mul(dot(warp, n))).mul(0.23)
        rough = rough.add(thread.b.sub(0.53).mul(0.13))
        m.roughnessNode = rough.clamp(0.28, 1)
      }
      if (bump) {
        m.normalNode = bumpMap(bump)
        if (slopes)
          m.normalNode = normalize(m.normalNode.add(transformNormalToViewW(W.ship.mul(vec4(slopes, 0)).xyz)))
      }
      m.maskNode = cutMask()
      if (cls === 'deck' && !inst) {
        const level = shp.y.sub(sheerN(shp.x))
        for (const [x, deck, w, d] of hatches) {
          const hole = abs(shp.x.sub(x))
            .lessThan(w / 2 + 0.006)
            .and(abs(shp.z).lessThan(d / 2 + 0.006))
            .and(abs(level.sub(deck + 0.13)).lessThan(0.14))
          m.maskNode = m.maskNode.and(hole.not())
        }
      }
      if (inst && ['paint', 'wood', 'metal'].includes(cls)) {
        m.side = THREE.FrontSide
        m.shadowSide = THREE.DoubleSide
      }
      out[cls + (inst ? 'I' : '')] = m
    }
  return out
}
// --------------------------------------------------------------- bones and cloth
export const NB = 16,
  bones = Array.from({ length: NB }, () => new THREE.Matrix4()),
  SDV = Array.from({ length: NB * 5 }, () => new THREE.Vector4())
const BM = uniformArray(bones, 'mat4'),
  SD = uniformArray(SDV, 'vec4')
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
      .mul(0.21)
      .mul(smoothstep(1, 0.84, abs(un)))
      .mul(hang)
      .mul(s)
      .mul(f)
    // Radial pull fans from the clews fade toward the centre of the foot.
    const inset = abs(un).sub(1).abs(),
      drop = vv.oneMinus().max(0)
    const pull = sin(inset.mul(54).sub(drop.mul(19)))
      .mul(0.132)
      .mul(smoothstep(0.62, 0.06, inset.add(drop.mul(0.39))))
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
export async function loadShip(noise, onProgress, renderer) {
  const pool = compressedMaps(renderer)
  const load = (url, name) => surface(pool, url, name)
  const dl = new DRACOLoader()
  dl.setDecoderPath('draco/')
  const gl = new GLTFLoader()
  gl.setDRACOLoader(dl)
  const [J, ropeB, gltf, oak, finish, stock, foldMap, maps, carvings] = await Promise.all([
    fetch('ship/ship.json').then((r) => r.json()),
    fetch('ship/ropes.bin').then((r) => r.arrayBuffer()),
    gl.loadAsync('ship/ship.glb', onProgress),
    load(oakURL, 'oak'),
    load(finishURL, 'finish'),
    load(stockURL, 'stock'),
    load(foldsURL),
    yardMaps(load),
    chisel(),
  ]).finally(pool.close)
  const M = makeMaterials(noise, oak, finish, stock, maps),
    root = new THREE.Group(),
    rig = new THREE.Group(),
    body = new THREE.Group(),
    node = {}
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
  // Keep the working circle clear of the middle-deck stair landing.
  for (const mesh of node.Capstan_main.children) {
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) - J.capstans.main,
        z = p.getZ(i),
        r = Math.hypot(x, z)
      if (r > capstanReach && Math.abs(p.getY(i) - 4.52) < 0.06) {
        p.setX(i, J.capstans.main + (x * capstanReach) / r)
        p.setZ(i, (z * capstanReach) / r)
      }
    }
    p.needsUpdate = true
    mesh.geometry.computeBoundingBox()
    mesh.geometry.computeBoundingSphere()
  }
  parts.rudderAxis = V3(J.rudder[1]).sub(V3(J.rudder[0])).normalize()
  J.lamps.forEach((l, i) => LP[i]?.set(...l, 1))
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
  // --- canvas
  for (const n in sails) {
    const b = sails[n].b,
      m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92 }),
      p = positionGeometry,
      ng = normalGeometry,
      uv = attribute('uv', 'vec2'),
      kind = attribute('uv1', 'vec2').x,
      mat = BM.element(b),
      i = int(b)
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
    const vn = varying(nn, 'vCloth' + b),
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
          .add(600 + b * 40)
      ),
      big = texture(noise, uv.mul(0.021).add(b * 0.13)),
      mot = texture(noise, uv.mul(0.11)),
      wv = texture(noise, uv.mul(1.9)),
      sk = texture(noise, vec2(uv.y.mul(0.012), uv.x.mul(0.22)))
    let c = mix(vec3(0.64, 0.565, 0.43), vec3(0.8, 0.735, 0.6), mot.x.mul(0.55).add(mot.y.mul(0.45)))
    c = mix(c, vec3(0.56, 0.47, 0.33), id.mul(0.34))
    c = mix(c, vec3(0.44, 0.36, 0.25), smoothstep(0.55, 0.92, big.x).mul(0.42))
    c = mix(c, vec3(0.36, 0.3, 0.22), smoothstep(0.62, 0.95, sk.y).mul(0.3))
    c = mix(c, vec3(0.34, 0.27, 0.17), seam.mul(0.3))
    c = mix(c, c.mul(0.74), step(0.25, kind).mul(0.55))
    c = c.mul(wv.y.mul(0.14).add(0.92))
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
    m.roughnessNode = mot.y.mul(0.13).add(0.751)
    const nap = texture(finish, uv.mul(vec2(0.74, 0.56)))
    c = c.mul(nap.r.mul(0.24).add(0.88)).mul(
      smoothstep(0.58, 0.81, sk.x.mul(0.58).add(nap.b.mul(0.42)))
        .mul(-0.19)
        .add(1)
    )
    const tensionLines = texture(loom, uv.mul(vec2(0.25, 0.333))).r.sub(0.5)
    if (sails[n].type === 'square') {
      const clothDepth = depth.sub(1),
        rise = clothDepth.div(sails[n].H),
        edge = abs(uv.x).div(sails[n].hw)
      const reinforce = smoothstep(0.1, 0.016, abs(clothDepth.sub(sails[n].H * 0.27))).max(
        smoothstep(0.1, 0.02, abs(clothDepth.sub(sails[n].H * 0.414)))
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
      .add(wv.y.mul(0.0007))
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
  const innerSkin = lining(node, M),
    weather = weatherDeck({ J, F, node, M, body, parts, deckY, cutMask, U, liningAt: innerSkin })
  const exteriorStats = exterior(F, J, node, body, M, deckY)
  // Move the two slung cots and their suspension lines aft of the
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
  for (let j = 0; j < F.length; j += 12) {
    if (
      Math.abs(F[j] + 23.4) < 1.01 &&
      Math.abs(F[j + 1] - 2.6091) < 0.005 &&
      Math.abs(F[j + 3] - 0.007) < 0.0001
    ) {
      for (const k of [j, j + 4]) {
        F[k] -= 2.48
        F[k + 1] += cotRise
        F[k + 2] -= Math.sign(F[k + 2]) * 1.35
      }
    }
  }
  for (let i = 0; i < cnt; i++) {
    if (anchorSegment(F, i * 12) || cable(F, i * 12)) continue
    // Discard the original short table suspension lines where the new four-corner slings run.
    const o1 = i * 12
    if (
      Math.abs(F[o1 + 3] - 0.009) < 0.0001 &&
      Math.abs(F[o1 + 2]) > 2.9 &&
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
    const o = i * 12,
      sag = F[o + 7],
      a = F[o + 8],
      b = F[o + 9],
      k =
        sag > 0
          ? Math.min(
              12,
              Math.max(
                5,
                Math.round(Math.hypot(F[o] - F[o + 4], F[o + 1] - F[o + 5], F[o + 2] - F[o + 6]) / 1.6)
              )
            )
          : 1
    for (let j = 0; j < k; j++) {
      P.push(F[o], F[o + 1], F[o + 2], F[o + 3])
      Q.push(F[o + 4], F[o + 5], F[o + 6], sag)
      X.push(j / k, (j + 1) / k)
      Y.push(a, b, F[o + 10], i)
    }
  }
  const refit = {
    braces: clearance(node.Static_inside, M, J, deckY),
    casks: stores(node.Static_inside, M, body),
  }
  wheelRims(parts.wheel, M, J, body, deckY)
  refit.cables = layCable(F, body, M)
  const guns = battery(J, body, M, deckY)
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
    const w = max(rP.w, dist.mul(U.pxk).mul(0.62)).mul(hid)
    vN.assign(sd)
    vS.assign(positionGeometry.y)
    vU.assign(dot(c.sub(A), ax))
    vR.assign(rP.w)
    return c.add(sd.mul(positionGeometry.y.mul(w)))
  })()
  const vk = varying(rY.z, 'vRopeK')
  const rn = Fn(() => {
    const nW = normalize(W.ship.mul(vec4(vN, 0)).xyz),
      v = normalize(cameraPosition.sub(positionWorld)),
      s = clamp(vS, -1, 1)
    return normalize(nW.mul(s).add(v.mul(s.mul(s).oneMinus().max(0).sqrt())))
  })
  const twist = vU.mul(float(2.83).div(max(vR, 0.009))).add(vS.mul(3.6))
  // Filter fine yarn separately so it disappears before the three-strand lay.
  const yarn = sin(twist.mul(6).add(sin(vU.mul(13)))).mul(smoothstep(0.42, 0.05, fwidth(twist)))
  const cord = sin(twist)
    .mul(0.239)
    .add(yarn.mul(0.125))
    .mul(smoothstep(0.72, 0.09, fwidth(twist)))
  rm.normalNode = transformNormalToViewW(normalize(rn().add(W.ship.mul(vec4(vN, 0)).xyz.mul(cord))))
  const rc = RC.element(int(vk.add(0.5)))
  rm.colorNode = rc
    .mul(U.wet.mul(-0.23).add(1))
    .mul(yarn.mul(0.124).add(1))
    .mul(cord.mul(0.26).add(1))
    .mul(
      texture(finish, vec2(vU.mul(1.6), vS.mul(0.24)))
        .r.mul(0.46)
        .add(0.77)
    )
    .mul(
      sin(vU.mul(float(2.83).div(max(vR, 0.009))).add(vS.mul(3.6)))
        .mul(smoothstep(0.84, 0.18, fwidth(vU).div(max(vR, 0.009))))
        .mul(0.31)
        .add(0.94)
    )
    .mul(
      texture(noise, vec2(vU.mul(0.05), vk.mul(0.31)))
        .x.mul(0.6)
        .add(0.68)
    )
  const ub = below(float(0))
  rm.aoNode = mix(float(0.85), float(0.035), ub)
  rm.emissiveNode = rm.colorNode
    .mul(LAMPC)
    .mul(lampK)
    .mul(
      Fn(() => {
        const q = float(0).toVar()
        If(ub.greaterThan(0.5), () => {
          q.assign(
            lantern(normalize(W.shipInv.mul(vec4(cameraPosition.sub(positionWorld), 0)).xyz)).add(0.035)
          )
        })
        return q
      })()
    )
    .add(
      rm.colorNode
        .mul(vec3(0.8, 0.9, 1))
        .mul(S.day)
        .mul(ub)
        .mul(smoothstep(0.2, 0.9, shp.y))
        .mul(smoothstep(0.8, 5.2, abs(shp.z)).mul(0.082).add(0.044))
    )
  rm.maskNode = Fn(() =>
    shp.y.sub(sheerN(shp.x)).lessThan(9.3).or(U.level.lessThan(50)).and(cutMask().not()).not()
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
    const n = J.blocks.length,
      a = new Float32Array(n * 4),
      q = new Float32Array(n * 4),
      c = new Float32Array(n),
      qt = new THREE.Quaternion(),
      z = new THREE.Vector3(0, 1, 0)
    J.blocks.forEach((b, i) => {
      a.set(b.slice(0, 4), i * 4)
      qt.setFromUnitVectors(z, new THREE.Vector3(b[4], b[5], b[6]).normalize())
      q.set([qt.x, qt.y, qt.z, qt.w], i * 4)
      c[i] = b[7]
    })
    g.setAttribute('bP', new THREE.InstancedBufferAttribute(a, 4))
    g.setAttribute('bQ', new THREE.InstancedBufferAttribute(q, 4))
    g.setAttribute('bC', new THREE.InstancedBufferAttribute(c, 1))
    g.instanceCount = n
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
    const low = new THREE.InstancedBufferGeometry()
    const shell = new THREE.SphereGeometry(1, 10, 7).scale(0.309, 0.535, 0.243)
    low.index = shell.index
    low.setAttribute('position', shell.attributes.position)
    low.setAttribute('normal', shell.attributes.normal)
    low.setAttribute(
      'tint',
      new THREE.Float32BufferAttribute(
        Array.from({ length: shell.attributes.position.count }, () => [0.156, 0.063, 0.022]).flat(),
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
  // --- flags
  const flag = (name, img, L, H, at) => {
    const g = new THREE.PlaneGeometry(1, 1, 48, 18),
      m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.9 }),
      u = attribute('uv', 'vec2'),
      t = u.x,
      s = u.y.oneMinus(),
      P = Fn(([t, s]) => {
        const e = t.pow(0.75),
          w = sin(t.mul(9.5).sub(T.mul(6.2)).sub(s.mul(1.2)))
            .mul(0.62)
            .add(sin(t.mul(19).sub(T.mul(9.7)).add(s.mul(3))).mul(0.2))
            .mul(e)
            .mul(H * 0.123)
            .mul(
              sin(T.mul(1.38).sub(t.mul(3)))
                .mul(0.116)
                .add(1)
            )
            .mul(U_[name].y),
          dr = U_[name].x
        return vec3(
          t.mul(L).mul(0.95).mul(dr.mul(-0.55).add(1)),
          s
            .mul(-H)
            .sub(t.mul(t).mul(L).mul(dr.mul(0.8).add(0.05)))
            .add(
              cos(t.mul(9).sub(T.mul(6)))
                .mul(t)
                .mul(H * 0.03)
            ),
          w
        )
      })
    const p0 = P(t, s).toVar(),
      n = normalize(cross(P(t.add(0.01), s).sub(p0), P(t, s.sub(0.02)).sub(p0)))
    m.positionNode = p0
    const vn = varying(n, 'vF' + name)
    m.normalNode = transformNormalToView(normalize(vn)).mul(faceDirection)
    const c = texture(img, u)
    m.colorNode = c.rgb.mul(
      texture(noise, u.mul(vec2(2, 1)))
        .x.mul(0.25)
        .add(0.84)
    )
    m.emissiveNode = c.rgb.mul(rigSun).mul(0.07)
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
    ensign: flag('ensign', ensignTex(), 11, 5.5, J.flags.ensign),
    admiral: flag('admiral', georgeTex(), 4.6, 3, J.flags.admiral),
  }
  const cabinFit = refurnish(node, M)
  const lightwork = optics({ body, node, M, cutMask, U, time: T })
  const desk = charts(body, cutMask, U, node, M, lightwork, deckY)
  const card = details({ node, body, M, deckY, cutMask, U, time: T, lightwork })
  const measured = survey({ body, node, M, J, deckY, cutMask, U })
  measured.cabinFit = cabinFit
  measured.fleet = fittings(body, M, node, deckY)
  measured.exterior = exteriorStats
  measured.contacts = contacts(node, M, body, deckY)
  const shading = {}
  cabinetShadows(node, M, deckY, maps.contacts, shading)
  const yard = finishYard(node, M, body, cutMask, maps, ropes, deckY, desk)
  keel(node)
  Object.assign(yard.stats, shading)
  yard.stats.watch = inspectFit(body, node, M, cutMask, deckY)
  yard.stats.carvings = finishCarvings(body, node, M, deckY, carvings)
  const passage = passageWorks(body, node, M, deckY, guns)
  // Rebuild imported bounds after the vertex-level fitting passes.
  for (const group of Object.values(node))
    for (const o of group.children)
      if (o.isMesh && !o.isInstancedMesh && o.frustumCulled) o.geometry.computeBoundingSphere()
  yard.stats.joinery = seatTimbers(node, M, body, deckY, J)
  const spatial = await sectors(body, M, node)
  yard.stats.sectors = spatial.report
  passage.visibility = spatial.step
  const detail = canvasDetail(sails, bones)
  return {
    materials: M,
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
    f(c.getContext('2d'))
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
