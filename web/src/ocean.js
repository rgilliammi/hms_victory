import { dispersive } from './dispersive.js'
import { condition } from './kelvin.js'
import { pressurePatch } from './fluid.js'
import { SternTrack, wakeRates } from './wake.js'
import { squall } from './settings.js'
import { qa } from './qa.js'
// Three-cascade FFT ocean computed on the GPU, with persistent whitecaps, a foam field for the wake and
// the dominant long waves evaluated on the CPU for hull motion.
import * as THREE from 'three/webgpu'
import {
  Fn,
  If,
  uniform,
  uniformArray,
  sqrt,
  floor,
  instancedArray,
  instanceIndex,
  vec2,
  vec3,
  vec4,
  float,
  fwidth,
  int,
  uint,
  uvec2,
  cos,
  sin,
  exp,
  pow,
  abs,
  max,
  min,
  mix,
  dot,
  clamp,
  smoothstep,
  normalize,
  reflect,
  refract,
  fract,
  length,
  select,
  log2,
  exp2,
  texture,
  textureStore,
  attribute,
  varying,
  positionWorld,
  cameraViewMatrix,
  cameraPosition,
  step,
} from 'three/tsl'
import { S, rigSun, skyColor, cloudShade } from './sky.js'
import { CELLS } from './wind.js'
// How much of the wind the ship takes from the water in her lee, and the
// distance in metres over which it returns.
const LEE_DEPTH = 0.7,
  LEE_LENGTH = 90
// Integer mixing shared by the gust cells and the sun glints.
const mixBits = (v0) => {
  const v1 = v0.bitXor(v0.shiftRight(16)).mul(uint(0x7feb352d)),
    v2 = v1.bitXor(v1.shiftRight(15)).mul(uint(0x846ca68b))
  return v2.bitXor(v2.shiftRight(16))
}
const unit = (v) => float(v.shiftRight(8)).div(16777216)
const NN = N * N
export const W = {
  time: uniform(0),
  submerged: uniform(0),
  wind: uniform(new THREE.Vector2(1, 0)),
  dt: uniform(0.016),
  ship: uniform(new THREE.Matrix4()),
  shipInv: uniform(new THREE.Matrix4()),
  speed: uniform(0),
  localWater: uniform(1),
  cut: uniform(0),
  section: uniform(0),
  inboard: uniform(0),
  drift: uniform(new THREE.Vector2()),
  transport: uniform(new THREE.Vector2()),
  chop: uniform(0),
  bend: uniform(new THREE.Vector3()),
  rs: uniform(1),
  // Mean-square slope of ripples too short for the patches to hold, along the
  // wind and across it.
  ripple: uniform(new THREE.Vector2(0.005, 0.005)),
  // What a gust adds to that slope for each unit of extra wind, and how far
  // the gust field has been carried downwind.
  gustRipple: uniform(new THREE.Vector2()),
  carried: uniform(new THREE.Vector2()),
  brk: uniform(0),
  sail: uniform(1),
  foamAmt: uniform(1),
  sheet: uniform(1),
  slam: uniform(new THREE.Vector2()),
}
const WR = 512,
  WS = 320, // wake map: texels, metres
  ASTERN = 95 // how far astern of the ship the wide map is centred
// Wake foam comes from the water, not from shapes drawn round the hull.
// BREAK: the surface slope between which a crest breaks, the ship's waves and
// the sea's together, then the slope the ship's own wave must have for the
// break to be hers. SHEAR: foam per unit of the local patch's unresolved
// shear. ENTRAIN: the share of breaking foam carried under as air. SHED: air
// left by the hull's boundary layer where it closes behind the sternpost.
// SPREAD: seconds added to a track's age before its width grows as age^(1/5),
// the law measured behind ships (Reed and Milgram 2002).
const BREAK = [0.3, 0.6, 0.1, 0.25],
  SHEAR = 0.6,
  ENTRAIN = 0.35,
  SHED = 0.9,
  SPREAD = 4
// Drawing. NET: tile lengths in metres of the two layers of foam lace.
// FEATHER and COVER: the width of the foam's edge and the most of the water it
// hides, each for dense new foam and for thin old foam. SPENT: the amounts
// between which the last of it goes. BED: how strongly air
// under the surface lightens the water. CALM: stored air between which the
// track calms the sea, then the share of slope it takes from the middle and
// finest waves and from unresolved ripples.
const NET = [11, 4.1],
  FEATHER = [0.25, 0.65],
  COVER = [0.9, 0.35],
  BED = 0.33,
  SPENT = [0.06, 0.3],
  CALM = [0.008, 0.08, 0.2, 0.75, 0.7]
// Light scattered back by air under a wake: grey-green, where the sea's own scatter is teal.
const BUBBLE = new THREE.Color(0.05, 0.068, 0.064)
import {
  N,
  LS,
  CH,
  LEVELS,
  h0A,
  kA,
  spectrum,
  retarget,
  relax,
  still,
  spec,
  slopeTable,
  seaSlope,
} from './spectrum.js'
export { N, LS, G, CUT, spec, height } from './spectrum.js'
const h0 = instancedArray(h0A, 'vec4'),
  kb = instancedArray(kA, 'vec4')
let revision = 0,
  lastSea = '',
  moving = false,
  wait = 0,
  felt = NaN
// Sun glints. Facets per square metre that can mirror the sun, set by eye:
// no measured figure was checked. Finest cell in metres, redraws per second,
// and the brightest a single glint may be as a multiple of the sun's colour.
const GLINT_DENSITY = 150,
  GLINT_CELL = 0.02,
  GLINT_RATE = 10,
  GLINT_CAP = 250
// Slope variance lost at each mip of each patch. See spectrum.js.
const lostSlope = uniformArray(Array.from(slopeTable), 'float')
const windTerms = (U) => {
  // Cox and Munk (1954): mean-square slope of a wind-roughened sea, 0.00316 U
  // along the wind and 0.003 + 0.00192 U across it. Whatever the spectrum does
  // not carry is added as roughness.
  W.ripple.value.set(
    Math.max(0, 0.00316 * U - seaSlope.upwind),
    Math.max(0, 0.003 + 0.00192 * U - seaSlope.crosswind)
  )
  W.gustRipple.value.set(0.00316 * U, 0.00192 * U)
  for (let i = 0; i < slopeTable.length; i++) lostSlope.array[i] = slopeTable[i]
  let threshold = 0
  for (let i = 1; i < BREAKING.length; i++) {
    const [u0, b0] = BREAKING[i - 1],
      [u1, b1] = BREAKING[i]
    if (U >= u0) threshold = b0 + (b1 - b0) * Math.min(1, (U - u0) / (u1 - u0))
  }
  W.brk.value = breaking ?? threshold
}
// How fast foam reaches full strength once a crest folds past the threshold.
const FOAM_ONSET = 8
// Wind speed in m/s against whitecap threshold, solved so that the fraction
// of sea covered by foam, seen from above, follows Monahan and
// O'Muircheartaigh (1980), 3.84e-6 U^3.41, from 19 to 38 kn. Measured with
// ?waterDebug=white. The threshold falls as wind rises because a rougher sea
// folds more of its crests unaided.
const BREAKING = [
  [5, 0],
  [7.2, 0.3],
  [9.8, 0.27],
  [12.9, 0.215],
  [14.9, 0.2],
  [17, 0.195],
  [19.5, 0.176],
  [26, 0.16],
]
// A capture may hold the whitecap threshold to find the value a wind needs.
let breaking
// Set the sea for the current wind and swell. An established sea appears at
// once. Otherwise the waves grow or decay toward it in settle().
export function rebuild(established = true) {
  revision++
  // The tow study isolates the hull's own waves in calm water.
  if (qa.has('tow')) still()
  else if (established || Number.isNaN(felt)) spectrum()
  else retarget()
  moving = !established && !qa.has('tow')
  h0.value.needsUpdate = true
  if (Number.isNaN(felt)) kb.value.needsUpdate = true
  if (!moving || Number.isNaN(felt)) felt = Math.max(1.5, spec.U)
  windTerms(felt)
}
// Advance a changing sea. Amplitudes are uploaded ten times a second.
export function settle(dt) {
  if (!moving || !dt) return
  // Ripples and whitecaps follow the wind within a few seconds.
  felt += (Math.max(1.5, spec.U) - felt) * (1 - Math.exp(-dt / 4))
  wait += dt
  if (wait < 0.1) return
  moving = relax(wait) || Math.abs(Math.max(1.5, spec.U) - felt) > 0.02
  wait = 0
  h0.value.needsUpdate = true
  windTerms(felt)
}
const A = instancedArray(6 * NN, 'vec4'),
  B = instancedArray(6 * NN, 'vec4'),
  foam = instancedArray(3 * NN, 'float')
const cm = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x))),
  ii = (v) => vec2(v.y.negate(), v.x)
const evolve = Fn(() => {
  const h = h0.element(instanceIndex),
    k = kb.element(instanceIndex),
    p = k.z.mul(W.time).negate(),
    e = vec2(cos(p), sin(p)),
    H = cm(h.xy, e)
      .add(cm(h.zw, vec2(e.x, e.y.negate())))
      .toVar(),
    iH = ii(H).toVar(),
    nx = k.x.mul(k.w),
    nz = k.y.mul(k.w),
    c = instanceIndex.div(NN),
    q = instanceIndex.mod(NN)
  const o = c.mul(2 * NN).add(q)
  A.element(o).assign(vec4(H.add(ii(iH.mul(nx))), iH.mul(nz).add(ii(iH.mul(k.x)))))
  A.element(o.add(NN)).assign(
    vec4(
      iH.mul(k.y).add(ii(H.mul(k.x.mul(nx).negate()))),
      H.mul(k.y.mul(nz).negate()).add(ii(H.mul(k.x.mul(nz).negate())))
    )
  )
})().compute(3 * NN)
const stage = (src, dst, Ns, col, size = N, fields = 6) =>
  Fn(() => {
    const i = instanceIndex.mod(size * size),
      f = instanceIndex.sub(i),
      x = i.mod(size),
      y = i.div(size),
      a = col ? y : x,
      o = col ? x : y
    const r = a.mod(2 * Ns),
      k = r.mod(Ns),
      j = a
        .div(2 * Ns)
        .mul(Ns)
        .add(k),
      at = (v) => (col ? f.add(v.mul(size)).add(o) : f.add(o.mul(size)).add(v))
    const u = src.element(at(j)),
      v = src.element(at(j.add(size / 2))),
      th = float(r).mul(Math.PI / Ns),
      w = vec2(cos(th), sin(th))
    dst.element(instanceIndex).assign(u.add(vec4(cm(v.xy, w), cm(v.zw, w))))
  })().compute(fields * (size * size))
const passes = [evolve]
{
  let s = A,
    d = B
  for (const col of [0, 1])
    for (let n = 1; n < N; n *= 2) {
      passes.push(stage(s, d, n, col))
      ;[s, d] = [d, s]
    }
}
const transform = passes.slice()
const stx = (n) => {
  const t = new THREE.StorageTexture(n, n)
  t.type = THREE.HalfFloatType
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  return t
}
export const disp = LS.map(() => stx(N)),
  der = LS.map(() => stx(N))
LS.forEach((L, c) =>
  passes.push(
    Fn(() => {
      const p = A.element(instanceIndex.add(2 * c * NN)),
        q = A.element(instanceIndex.add((2 * c + 1) * NN)),
        l = float(CH[c]),
        jx = l.mul(q.y).add(1),
        jz = l.mul(q.z).add(1),
        J = jx.mul(jz).sub(l.mul(l).mul(q.w).mul(q.w)),
        F = foam.element(instanceIndex.add(c * NN))
      const nf = max(
        F.mul(exp(W.dt.mul(c === 0 ? -0.61 : c === 1 ? -1.12 : -2.4))),
        clamp(float([0.682, 0.524, 0.34][c]).add(W.brk).sub(J).mul(FOAM_ONSET), 0, 1)
      )
      F.assign(nf)
      const uv = uvec2(instanceIndex.mod(N), instanceIndex.div(N))
      textureStore(disp[c], uv, vec4(p.y.mul(l), p.x, p.z.mul(l), nf)).toWriteOnly()
      textureStore(
        der[c],
        uv,
        vec4(p.w.div(max(jx, 0.35)), q.x.div(max(jz, 0.35)), nf, clamp(float(1).sub(J), 0, 1))
      ).toWriteOnly()
    })().compute(NN)
  )
)
// hull half breadth: x -33..31, y -8..12
// Use the same measured, faired surface for the wake, foam and hull cutout.
import gauge from './materials/lining.json'
const offsets = new THREE.DataTexture(
  Uint16Array.from(gauge.flat(), (v) => THREE.DataUtils.toHalfFloat(v)),
  241,
  67,
  THREE.RedFormat,
  THREE.HalfFloatType
)
offsets.minFilter = offsets.magFilter = THREE.LinearFilter
offsets.needsUpdate = true
// For the breaker and spindrift vertices the waterline is fixed at 12 cm.
// Its vertical smoothstep is exactly zero. Emitting it with three literals
// produces an abstract float that Firefox rejects in a vertex entry point.
const wetBeam = (x, y = null) => {
  const level = y ?? float(0.12)
  const fitted = texture(
    offsets,
    vec2(x.add(30).mul(4).add(0.5).div(241), level.add(7.75).mul(8).add(0.5).div(67))
  ).level(0).r
  const end = smoothstep(26, 29, abs(x))
  return mix(fitted, halfB(x, level), y ? max(smoothstep(0.25, 0.84, y), end) : end)
}
export let hullTex
export function setHull(arr) {
  const h = new Uint16Array(256 * 64)
  for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(arr[i])
  hullTex = new THREE.DataTexture(h, 256, 64, THREE.RedFormat, THREE.HalfFloatType)
  hullTex.minFilter = hullTex.magFilter = THREE.LinearFilter
  hullTex.needsUpdate = true
}
export const halfB = (x, y) => texture(hullTex, vec2(x.add(33).div(64), y.add(8).div(20))).level(0).r
// Intersect every exterior water layer with the same measured hull.
// Near the ends the fitted wake contour tapers sooner than the shell.
export const oceanInside = Fn(([p]) => {
  const beam = float(0).toVar()
  // The measured beam is under 9 m. Skip the two hull maps in open water.
  If(p.x.greaterThan(-32.9).and(p.x.lessThan(30.9)).and(abs(p.z).lessThan(10)), () => {
    beam.assign(max(wetBeam(p.x, p.y), halfB(p.x, p.y)))
  })
  return beam.greaterThan(0.001).and(abs(p.z).lessThan(beam.add(0.015).add(W.inboard.mul(0.34))))
})
// Two world-aligned windows. R is white surface foam, G is longer lived entrained air.
function wakeField(span) {
  const elapsed = uniform(0)
  const surface = stx(WR)
  surface.wrapS = surface.wrapT = THREE.ClampToEdgeWrapping
  surface.generateMipmaps = false
  surface.minFilter = THREE.LinearFilter
  const center = uniform(new THREE.Vector2()),
    shift = uniform(new THREE.Vector2()),
    rates = uniform(new THREE.Vector4())
  // The distant field also transports the first age moment of entrained air.
  // Keep the higher-frequency near solve at two channels.
  const aged = span === WS,
    type = aged ? 'vec3' : 'vec2'
  const a = instancedArray(WR * WR, type),
    b = instancedArray(WR * WR, type)
  const pass = (src, dst) =>
    Fn(() => {
      const x = int(instanceIndex.mod(WR)),
        y = int(instanceIndex.div(WR)),
        sx = x.add(int(shift.x)),
        sy = y.add(int(shift.y)),
        ok = sx
          .greaterThan(0)
          .and(sx.lessThan(WR - 1))
          .and(sy.greaterThan(0))
          .and(sy.lessThan(WR - 1))
      const g = (i, j) => src.element(uint(sy.add(j).mul(WR).add(sx.add(i))))
      const wp = vec2(float(x), float(y)).add(0.5).div(WR).sub(0.5).mul(span).add(center)
      const l = W.shipInv.mul(vec4(wp.x, 0, wp.y, 1)).xyz
      const v = (aged ? vec3(0) : vec2(0)).toVar()
      const current = patch.sample(wp)
      If(ok, () => {
        // First-order outward transport on the same five taps as diffusion.
        // Limit the sum of weights even in a slow frame to preserve positivity.
        const old = g(0, 0)
        const age = aged ? smoothstep(1.5, 24, old.z.div(old.y.max(0.0001))) : float(0)
        const aft = max(l.x.negate().sub(29), 0)
        const offset = W.bend.x
          .mul(smoothstep(0, 12, aft))
          .add(W.bend.y.sub(W.bend.x).mul(smoothstep(12, 36, aft)))
          .add(W.bend.z.sub(W.bend.y).mul(smoothstep(36, 80, aft)))
        // A turbulent wake's width grows as the fifth root of its age, so water
        // a distance z off the track's centre moves outward at z / 5t.
        const since = aft.div(W.speed.max(0.5)).add(SPREAD)
        const outward = W.ship
          .mul(vec4(0, 0, l.z.sub(offset).div(since.mul(5)).clamp(-0.5, 0.5), 0))
          .xz.mul(smoothstep(0, 4, aft))

        // Residual vorticity shears air streaks as the crest recedes.
        const orbit = texture(disp[0], wp.div(LS[0]).add(0.5 / N))
          .level(0)
          .xz.mul(-0.085)
          .clamp(-0.22, 0.22)
        const drift = outward
          .add(current.yz)
          .add(W.drift)
          .add(orbit)
          .mul(elapsed.mul(WR / span))
        const extent = abs(drift.x).add(abs(drift.y))
        const flow = drift.mul(min(1, rates.x.mul(4).oneMinus().div(max(0.0001, extent))))
        // Open the old bubble plume gradually around the turning track.
        // Advect age and air with identical weights, including during stalls.
        const diffusivity = rates.x.mul(age.mul(0.58).add(0.2))
        const airDrift = W.drift
          .add(current.yz.mul(0.18))
          .add(orbit.mul(age))
          .add(outward)
          .mul(elapsed.mul(WR / span))
        const air = airDrift.mul(
          min(
            1,
            diffusivity
              .mul(4)
              .oneMinus()
              .div(abs(airDrift.x).add(abs(airDrift.y)).max(0.0001))
          )
        )
        const pair = (f, b) => (aged ? vec3(f, b, b) : vec2(f, b))
        const diff = pair(rates.x, diffusivity)
        const fx = pair(flow.x, air.x),
          fy = pair(flow.y, air.y)
        const centerWeight = diff.mul(4).oneMinus().sub(abs(fx)).sub(abs(fy)).max(0)
        v.assign(
          g(0, 0)
            .mul(centerWeight)
            .add(g(1, 0).mul(diff.sub(min(fx, 0))))
            .add(g(-1, 0).mul(diff.add(max(fx, 0))))
            .add(g(0, 1).mul(diff.sub(min(fy, 0))))
            .add(g(0, -1).mul(diff.add(max(fy, 0))))
            // Dilute both concentration and age moment as the plume widens.
            .mul(pair(rates.y, rates.z.mul(elapsed.mul(age).mul(-0.009).add(1).max(0))))
        )
        if (aged) v.z.addAssign(v.y.mul(elapsed))
      })
      // The steady wave field reaches from 96 m astern to the stem.
      If(l.x.greaterThan(-95).and(l.x.lessThan(31)).and(abs(l.z).lessThan(30.5)), () => {
        const gap = abs(l.z).sub(wetBeam(l.x, l.y))
        // Where the ship's waves and the sea's together stand too steep, the
        // crest spills: at the bow shoulder, along the diverging waves and
        // where the flow closes astern. A passing sea makes it come and go.
        const e = 0.5,
          h = bowWave(l),
          own = W.ship.mul(
            vec4(
              bowWave(l.add(vec3(e, 0, 0)))
                .sub(h)
                .div(e),
              0,
              bowWave(l.add(vec3(0, 0, e)))
                .sub(h)
                .div(e),
              0
            )
          ).xz,
          sea = texture(der[1], wp.div(LS[1]).add(0.5 / N)).level(0).xy
        const breaking = smoothstep(BREAK[0], BREAK[1], length(own.add(sea)))
          .mul(smoothstep(BREAK[2], BREAK[3], length(own)))
          .mul(smoothstep(0, 0.6, gap))
        // The local patch keeps the shear and convergence it cannot resolve,
        // which is the churn against the hull.
        const source = breaking.add(current.w.mul(SHEAR))
        // The boundary layer leaves the hull at the sternpost, as wide as the after body.
        // Give abs and smoothstep a concrete f32 even at this fixed station.
        const body = wetBeam(float(-24).toVar(), l.y)
        const shed = smoothstep(-33, -30, l.x)
          .mul(smoothstep(-27.5, -29.5, l.x))
          .mul(smoothstep(body.add(0.8), body.sub(0.8), abs(l.z)))
          .mul(smoothstep(0.5, 3.5, W.speed))
        const injection = vec2(source, source.mul(ENTRAIN).add(shed.mul(SHED))).min(1)
        v.xy.addAssign(max(injection.sub(v.xy), vec2(0)).mul(rates.w))
      })
      dst.element(instanceIndex).assign(v)
      textureStore(surface, uvec2(uint(x), uint(y)), aged ? vec4(v, 1) : vec4(v, 0, 1)).toWriteOnly()
    })().compute(WR * WR)
  const passes = [pass(a, b), pass(b, a)]
  let tick = 0
  return {
    surface,
    center,
    readAge: (renderer) => renderer.getArrayBufferAsync((tick & 1 ? b : a).value),
    step(renderer, ship, dt) {
      elapsed.value = dt
      // The wide window sits astern of the ship, where the track is.
      const cell = span / WR,
        e = W.ship.value.elements,
        back = span === WS ? ASTERN : 0,
        x = Math.round((ship.x - e[0] * back) / cell),
        z = Math.round((ship.z - e[2] * back) / cell)
      shift.value.set(x - Math.round(center.value.x / cell), z - Math.round(center.value.y / cell))
      center.value.set(x * cell, z * cell)
      rates.value.set(...wakeRates(dt, span === 64, W.chop.value))
      renderer.compute(passes[tick++ & 1])
    },
  }
}
let noise, tracer, rafts, nearWake, farWake, patch, transient
const track = new SternTrack()
export function initWake(noiseTex, foam, cells, field) {
  atlas = new THREE.DataTexture(field, 512, 2048)
  atlas.minFilter = atlas.magFilter = THREE.LinearFilter
  atlas.needsUpdate = true
  rafts = cells
  tracer = foam
  noise = noiseTex
  transient = dispersive(W, stx, stage, cm)
  patch = pressurePatch(W, wetBeam, stx, disp[0])
  nearWake = wakeField(64)
  farWake = wakeField(WS)
}
// Compile the spectrum and both FFT sweeps during assembly. They write
// only scratch buffers overwritten in full by the next transform. Leave
// all persistent foam, displacement and derivative passes to the real sea.
export function prepareWaves(renderer) {
  renderer.compute(transform)
  performance.mark('victory:waves')
}
let nearTime = 0,
  farTime = 0
export function compute(renderer, ship, dt, level = 2) {
  const pose = W.ship.value.elements
  condition(W.speed.value, -pose[9], -pose[13], -pose[1], layer.value, weights.value)
  const key = dt
    ? ''
    : [revision, W.speed.value, W.foamAmt.value, W.time.value, ...W.ship.value.elements].join(',')
  if (!dt && key === lastSea) return false
  lastSea = key
  W.dt.value = dt
  renderer.compute(passes)
  if (dt > 0) {
    const e = W.ship.value.elements
    W.transport.value.addScaledVector(W.drift.value, dt)
    W.bend.value.set(...track.update(ship.x, ship.z, Math.atan2(-e[2], e[0])))
    // Material coordinates and wave phase still update every frame. Step
    // the coarser foam maps at a lower rate with the actual elapsed time.
    nearTime += dt
    farTime += dt
    if (level === 2 || nearTime >= 1 / 40) {
      patch.step(renderer, ship, nearTime)
      transient.step(renderer, ship, nearTime, level)
      nearWake.step(renderer, ship, nearTime)
      nearTime = 0
    }
    if (level === 2 || farTime >= 1 / 24) {
      farWake.step(renderer, ship, farTime)
      farTime = 0
    }
  }
  return true
}
const layer = uniform(new THREE.Vector2())
const weights = uniform(new THREE.Vector4())
let atlas
const bowWave = Fn(([l]) => {
  const aft = max(l.x.negate().sub(29), 0)
  const bend = W.bend.x
    .mul(smoothstep(0, 12, aft))
    .add(W.bend.y.sub(W.bend.x).mul(smoothstep(12, 36, aft)))
    .add(W.bend.z.sub(W.bend.y).mul(smoothstep(36, 80, aft)))
  const z = l.z.sub(bend)
  const h = float(0).toVar()
  If(l.x.greaterThan(-96).and(l.x.lessThan(32)).and(abs(z).lessThan(31.5)), () => {
    // Refract the free train with two crossing currents. Keep the
    // contact region identical to the CPU waterline probes.
    const free = max(smoothstep(1, 17, aft), smoothstep(9, 20, abs(z)))
    const t = W.time
    const a1 = sin(l.x.mul(0.19).add(z.mul(0.43)).add(t.mul(0.47)))
    const a2 = sin(l.x.mul(0.53).sub(z.mul(0.32)).add(t.mul(0.78)).add(a1))
    const x = l.x.add(free.mul(a1.mul(0.46).add(a2.mul(0.21))))
    const cross = z.add(free.mul(a2.mul(0.38).sub(a1.mul(0.14))))
    const uv = vec2(x.add(96.125).div(128), cross.add(32.125).div(64).add(layer.x).div(8))
    const a = texture(atlas, uv).level(0)
    const b = texture(atlas, uv.add(vec2(0, 1 / 8))).level(0)
    const height = dot(mix(a, b, layer.y).mul(255).sub(128).div(127), weights)
    h.assign(
      height
        .mul(free.mul(a2.mul(0.16).add(a1.mul(0.12))).add(1))
        .mul(smoothstep(-96, -65, l.x))
        .mul(smoothstep(32, 29, l.x))
        .mul(smoothstep(31, 23, abs(z)))
    )
  })
  return h
})
const spacing = uniform(new THREE.Vector2())
function grid(q) {
  const R = q.rings,
    M = q.spokes,
    pos = new Float32Array((R + 1) * M * 3),
    idx = new Uint32Array(R * M * 6)
  let n = 0
  for (let i = 0; i <= R; i++)
    for (let j = 0; j < M; j++) {
      const o = (i * M + j) * 3,
        a = ((j + (i % 2) * 0.5) / M) * 2 * Math.PI
      pos[o] = Math.cos(a)
      pos[o + 1] = i / R
      pos[o + 2] = Math.sin(a)
    }
  for (let i = 0; i < R; i++)
    for (let j = 0; j < M; j++) {
      const a = i * M + j,
        b = i * M + ((j + 1) % M),
        c = a + M,
        d = b + M
      idx.set(i % 2 ? [a, b, c, b, d, c] : [a, b, d, a, d, c], n)
      n += 6
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  return g
}
// Both sheets use one draw call. The cross-section turns back on itself
// before spilling outwards. The first and last rows penetrate the ocean.
function bowSheets(sampleSea) {
  const count = 128,
    rows = 12
  const points = [],
    indices = []
  for (const side of [-1, 1]) {
    for (let i = 0; i <= count; i++) {
      const x = 28.52 - 10 * (i / count) ** 1.45
      for (let j = 0; j <= rows; j++) {
        const a = points.length / 3,
          b = a - rows - 1
        points.push(x, j / rows, side)
        if (i && j) indices.push(b - 1, b, a, a, a - 1, b - 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setIndex(indices)
  const mat = new THREE.MeshBasicNodeMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  mat.forceSinglePass = true
  const coord = varying(vec3(0), 'vBreaker')
  mat.positionNode = Fn(() => {
    const p = attribute('position', 'vec3'),
      x = p.x,
      t = p.y,
      side = p.z
    const run = float(28.52).sub(x)
    const phase = run.sub(W.time.mul(2.18)).add(side.mul(9))
    const ragged = texture(noise, vec2(phase.mul(0.124), W.time.mul(0.053)))
      .level(1)
      .x.sub(0.5)
    const beam = wetBeam(x)
    const foot = W.ship.mul(vec4(x, 0, beam.add(0.06).add(run.mul(0.065)).add(ragged.mul(0.36)).mul(side), 1))
    // Follow the changing elevation underneath each row, including the
    // outer edge as it folds down into the next trough.
    const sweep = t
      .mul(t)
      .mul(1.17)
      .sub(sin(t.mul(6.283)).mul(0.089))
      .mul(smoothstep(0.5, 4.1, W.speed))
    const path = foot.xz.add(W.ship.mul(vec4(sweep.mul(-0.25), 0, sweep.mul(side), 0)).xz)
    const d = sampleSea(path, float(0.06))
    const root = vec3(path.x, 0, path.y).add(d.xyz)
    const h = root.y.sub(foot.y)
    const drive = smoothstep(0.45, 3.85, W.speed)
      .mul(smoothstep(0, 0.72, run))
      .mul(smoothstep(10, 1.1, run))
      .mul(smoothstep(4, 0, run).mul(0.59).add(0.9))
    const slam = mix(W.slam.x, W.slam.y, step(0, side))
    const force = drive.mul(h.mul(0.39).add(0.49).add(slam.mul(0.64)).add(ragged.mul(0.98)).clamp(0.08, 1.92))
    const arc = t.mul(t.oneMinus()).mul(4)
    const chop = texture(rafts, vec2(phase.mul(0.075), t.mul(0.023).sub(W.time.mul(0.061)))).level(3).r
    // Spanwise pulses pinch off sections of the lip as it spills.
    const pulse = smoothstep(0.21, 0.73, chop.add(ragged.mul(0.38)))
    // Rising face, outward throw, then gravity pulls torn tips back into the sea.
    const spill = smoothstep(0.36, 0.88, t.add(ragged.mul(0.17)))
    const height = force
      .mul(arc)
      .mul(pulse.mul(0.32).add(0.13).add(slam.mul(0.29)))
      .sub(spill.mul(0.13))
      .sub(0.105)
    const reach = force.mul(arc).mul(spill.mul(0.29).add(pulse.mul(0.14)))
    coord.assign(vec3(phase, t, force.mul(pulse.mul(0.78).add(0.22))))
    return root.add(W.ship.mul(vec4(reach.mul(-0.31), height, reach.mul(side), 0)).xyz)
  })()
  const drift = coord.y.sub(W.time.mul(0.61))
  const fold = texture(noise, vec2(coord.x.mul(0.044), drift.mul(0.08))).xy.sub(0.5)
  const streak = texture(tracer, vec2(coord.x.mul(0.136), drift.mul(0.155)).add(fold.mul(0.072))).r
  const bubbles = texture(rafts, vec2(coord.x.mul(0.29), drift.mul(0.19)).add(fold.mul(0.13))).r
  const white = smoothstep(0.07, 0.68, coord.y.add(streak.mul(0.48)).sub(0.16))
  const light = S.hor.mul(0.63).add(S.zen.mul(0.38)).add(rigSun.mul(0.19))
  mat.colorNode = mix(vec3(0.056, 0.142, 0.163), vec3(0.86, 0.93, 0.97), white)
    .mul(light)
    .mul(bubbles.mul(0.63).add(0.69))
  const holes = streak.mul(0.52).add(bubbles.mul(0.41)).add(fold.x.mul(0.29)).add(0.04)
  const fade = smoothstep(88, 52, length(positionWorld.sub(cameraPosition)))
  mat.maskNode = oceanInside(W.shipInv.mul(vec4(positionWorld, 1)).xyz).not()
  mat.opacityNode = smoothstep(0.06, 0.42, coord.z)
    .mul(fade)
    .mul(smoothstep(0.29, 0.69, holes.add(fold.x.mul(0.26)).sub(coord.y.mul(0.12))))
    .mul(smoothstep(0.99, 0.64, coord.y))
    .mul(0.73)
  const mesh = new THREE.Mesh(g, mat)
  mesh.name = 'Bow spill'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}

// A wrapping lattice samples world-space breakers. Lift filaments only
// where the wave is actually folding and feather both edges of the grid.
function crestMist() {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1))
  const n = 54,
    span = 156,
    pts = []
  for (let i = 0; i < n * n; i++) {
    const jitter = (j) => Math.sin(j * 43.12 + 1.7) * 0.39
    pts.push(
      ((i % n) + 0.5 + jitter(i)) / n,
      (Math.floor(i / n) + 0.5 + jitter(i * 17)) / n,
      jitter(i * 9) + 0.5
    )
  }
  g.setAttribute('sourceCell', new THREE.InstancedBufferAttribute(new Float32Array(pts), 3))
  g.instanceCount = n * n
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  })
  m.forceSinglePass = true
  const uv = varying(vec4(0), 'vWindFoam')
  m.positionNode = Fn(() => {
    const seed = attribute('sourceCell', 'vec3'),
      quad = attribute('position', 'vec3')
    const start = fract(seed.xy.sub(cameraPosition.xz.div(span)))
      .sub(0.5)
      .mul(span)
      .add(cameraPosition.xz)
    const sample = (i) => texture(disp[i], start.div(LS[i]).add(0.5 / N)).level(0)
    const swell = sample(0),
      d = swell.add(sample(1))
    const center = vec3(start.x, 0, start.y).add(d.xyz)
    const dist = length(center.sub(cameraPosition))
    const ship = W.shipInv.mul(vec4(center, 1))
    const outside = smoothstep(0.5, 3, abs(ship.z).sub(wetBeam(ship.x))).max(smoothstep(30, 35, abs(ship.x)))
    const load = smoothstep(0.08, 0.7, swell.w)
      .mul(smoothstep(-0.15, 0.9, d.y))
      .mul(smoothstep(77, 46, dist))
      .mul(smoothstep(3, 10, dist))
      .mul(outside)
      .mul(smoothstep(1.09, 1.56, W.foamAmt))
    const t = quad.x.add(0.5)
    const lift = t.mul(seed.z.add(0.4)).mul(1.65).mul(t.mul(-0.38).add(1))
    const drift = W.wind
      .mul(t.mul(seed.z.mul(2.4).add(2.3)))
      .add(vec2(W.wind.y, W.wind.x.negate()).mul(quad.x).mul(seed.z.sub(0.5)).mul(2))
    uv.assign(vec4(t, quad.y, load, seed.z))
    return center.add(
      vec3(drift.x, quad.y.mul(lift.add(0.7)).add(lift).sub(0.21), drift.y).mul(smoothstep(0, 0.08, load))
    )
  })()
  const streak = texture(noise, vec2(uv.x.mul(0.15).sub(W.time.mul(0.23)), uv.y.mul(0.39)).add(uv.w)).g
  const edge = smoothstep(0.5, 0.05, abs(uv.y)).mul(smoothstep(1, 0.2, uv.x))
  m.maskNode = oceanInside(W.shipInv.mul(vec4(positionWorld, 1)).xyz).not()
  m.opacityNode = edge
    .mul(smoothstep(0.29, 0.64, streak))
    .mul(uv.z)
    .mul(0.57)
  m.colorNode = S.hor.mul(0.68).add(rigSun.mul(0.23)).add(S.lightning.mul(0.3))
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.name = 'Spindrift'
  return mesh
}

export function makeOcean() {
  const debug = import.meta.env.DEV ? new URLSearchParams(location.search).get('waterDebug') : null
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }),
    p = attribute('position', 'vec3'),
    far = 24000,
    gr = 9.2
  const rad = exp(p.y.mul(gr))
      .sub(1)
      .mul(far / (Math.exp(gr) - 1))
      .mul(mix(W.rs, 1, p.y.mul(p.y))),
    sp = rad.mul(spacing.x).add(W.rs.mul(spacing.y)),
    base = p.xz.mul(rad).add(vec2(cameraPosition.x, cameraPosition.z))
  const vb = varying(base, 'vBase'),
    vh = varying(float(0), 'vH')
  // Roll a breaking lip out of the displaced mesh. Keep its root in the
  // same surface as the incident wave, including during pitch and heel.

  const sampleSea = Fn(([base, sp]) => {
    const d = vec3(0).toVar()
    LS.forEach((L, c) =>
      d.addAssign(texture(disp[c], base.div(L).add(0.5 / N)).level(clamp(log2(sp.div(L / N)), 0, 8)).xyz)
    )
    const flow = patch.sample(base)
    d.xz.addAssign(flow.yz.mul(0.14))
    // The FFT moves vertices laterally. Evaluate pressure at their new
    // position so the oncoming wave cannot pull the crest away from the stem.
    const l = W.shipInv.mul(vec4(base.x.add(d.x), 0, base.y.add(d.z), 1)).xyz
    d.y.addAssign(bowWave(l).add(flow.x.mul(0.34).add(transient.sample(base))))
    const local = W.shipInv.mul(vec4(base.x.add(d.x), d.y, base.y.add(d.z), 1)).xyz
    const edge = abs(local.z).sub(wetBeam(local.x, local.y))
    const load = smoothstep(15, 26, local.x)
      .mul(smoothstep(29, 27, local.x))
      .mul(smoothstep(0.4, 4.1, W.speed))
      .mul(W.localWater)
    const curl = smoothstep(-0.48, 0.7, edge)
      .mul(smoothstep(1.95, 0.7, edge))
      .mul(local.y.mul(0.48).add(flow.w).add(0.32).clamp(0.06, 1.08))
      .mul(load)
      .mul(qa.has('tow') ? 0 : 1)
    d.addAssign(W.ship.mul(vec4(0, 0.09, local.z.sign().mul(0.06), 0)).xyz.mul(curl))
    return vec4(d, curl)
  })
  if (qa.has('crossing')) {
    // Invert horizontal FFT and local pressure displacement at the camera,
    // including the short bands omitted from the motion model.
    const eye = uniform(new THREE.Vector3())
    const sample = instancedArray(1, 'vec4')
    const measure = Fn(() => {
      const p = eye.xz.toVar()
      for (let i = 0; i < 3; i++) {
        const wave = sampleSea(p, float(0.06)).toVar()
        p.assign(eye.xz.sub(wave.xz))
      }
      const d = sampleSea(p, float(0.06)).toVar()
      sample.element(instanceIndex).assign(vec4(eye.y.sub(d.y), length(p.add(d.xz).sub(eye.xz)), eye.y, d.y))
    })().compute(1)
    window.seaQA.clearance = async (app) => {
      eye.value.copy(app.camera.position)
      app.renderer.compute(measure)
      return [...new Float32Array(await app.renderer.getArrayBufferAsync(sample.value))]
    }
  }
  const displaced = sampleSea(base, sp).toVar()
  const dv = displaced.xyz
  const lipStrength = varying(displaced.w, 'vStrength')
  // In the educational section the sea forms the ground beneath
  // the exposed keel. Keep the real wave field and sky reflections.
  m.positionNode = vec3(base.x, W.section.mul(-8.35), base.y).add(dv)
  const hh = varying(dv.y, 'vHt')
  const loc = W.shipInv.mul(vec4(positionWorld, 1)).xyz
  m.maskNode = Fn(() => {
    const inside = oceanInside(loc)
    const tank = W.cut
      .notEqual(0)
      .and(abs(loc.x).lessThan(38))
      .and(loc.z.mul(W.cut).greaterThan(-0.4))
      .and(abs(loc.z).lessThan(165))
    return inside.or(tank).not().or(W.section.greaterThan(0))
  })()
  m.colorNode = Fn(() => {
    const V = cameraPosition.sub(positionWorld).toVar(),
      dist = length(V).toVar()
    V.divAssign(dist)
    const s = vec2(0).toVar(),
      fo = float(0).toVar(),
      fold = float(0).toVar()
    // Air left by the hull damps the shortest waves for minutes. From any
    // distance a ship's track shows mostly as this smoother lane.
    const calm = (() => {
      const read = (field, span) => {
        const uv = positionWorld.xz.sub(field.center).div(span)
        return [
          texture(field.surface, uv.add(0.5)).level(0).y,
          smoothstep(0.493, 0.4, max(abs(uv.x), abs(uv.y))),
        ]
      }
      const [near, nearFade] = read(nearWake, 64),
        [far, farFade] = read(farWake, WS)
      return smoothstep(CALM[0], CALM[1], mix(far.mul(farFade), near, nearFade))
    })()
    LS.forEach((L, c) => {
      const t = texture(der[c], vb.div(L).add(0.5 / N))
      s.addAssign(c ? t.xy.mul(calm.mul(-CALM[c + 1]).add(1)) : t.xy)
      if (c < 2) fold.addAssign(t.w.mul(c === 0 ? 0.86 : 0.33))
      fo.addAssign(t.z.mul([0.95, 0.75, 0.25][c]))
    })
    const L0 = W.shipInv.mul(vec4(base.x.add(dv.x), 0, base.y.add(dv.z), 1)).xyz,
      e = 0.27,
      b0 = bowWave(L0),
      bx = bowWave(L0.add(vec3(e, 0, 0)))
        .sub(b0)
        .div(e),
      bz = bowWave(L0.add(vec3(0, 0, e)))
        .sub(b0)
        .div(e),
      gw = W.ship.mul(vec4(bx, 0, bz, 0))
    const localHeight = (p) => patch.sample(p).x.mul(0.34).add(transient.sample(p))
    const eta = localHeight(base)
    const gradient = vec2(localHeight(base.add(vec2(e, 0))), localHeight(base.add(vec2(0, e))))
      .sub(eta)
      .div(e)
    s.addAssign(varying(gw.xz.add(gradient), 'wakeSlope'))
    // Fine moving capillary ripples fade before they become subpixel glitter.
    const micro = texture(noise, vb.mul(0.46).add(vec2(W.time.mul(0.046), W.time.mul(-0.061)))).xy.sub(0.5)
    s.addAssign(
      micro
        .mul(0.124)
        .mul(smoothstep(172, 16, dist))
        .mul(W.foamAmt)
    )
    // Entrained air damps short waves, leaving a satin track even
    // where individual flecks of foam are too small to resolve.
    const trailUV = positionWorld.xz.sub(farWake.center).div(WS)
    const remnant = texture(farWake.surface, trailUV.add(0.5))
      .level(0)
      .g.mul(smoothstep(0.49, 0.4, max(abs(trailUV.x), abs(trailUV.y))))
    s.mulAssign(remnant.mul(-0.1).add(1))
    // Short divergent ripples come from the moving hull even in still water.
    // Break the reflected streaks without adding white water or ambient wind.
    const disturbed = varying(
      smoothstep(0.012, 0.14, abs(b0).add(length(gw.xz).mul(0.65))),
      'wakeDisturbance'
    )
    const ripple = texture(noise, vb.mul(0.063).add(vec2(W.time.mul(0.033), W.time.mul(-0.015)))).xy.sub(0.5)
    s.addAssign(
      ripple
        .mul(disturbed)
        .mul(smoothstep(145, 24, dist))
        .mul(0.19)
    )
    // Wind speed here as a multiple of the mean. The same cells as wind.js.
    const gustFactor = (() => {
      const p = vb.sub(W.carried),
        along = dot(p, W.wind),
        sideways = dot(p, vec2(W.wind.y.negate(), W.wind.x)),
        factor = float(1).toVar()
      CELLS.forEach(([long, wide, swing], salt) => {
        const at = vec2(along.div(long), sideways.div(wide)),
          cell = floor(at),
          f = at.sub(cell),
          w = f.mul(f).mul(f.mul(-2).add(3)),
          value = (dx, dy) =>
            unit(
              mixBits(
                uint(int(cell.x).add(dx))
                  .mul(uint(1597334677))
                  .bitXor(uint(int(cell.y).add(dy)).mul(uint(3812015801)))
                  .add(uint(salt))
              )
            )
        factor.addAssign(
          mix(mix(value(0, 0), value(1, 0), w.x), mix(value(0, 1), value(1, 1), w.x), w.y)
            .mul(2)
            .sub(1)
            .mul(swing)
        )
      })
      // The hull and sails shelter the water to leeward. The calm patch is as
      // wide as the ship looks from upwind and fades over a few ship lengths.
      // Its depth and length are set by eye. No measurement covers a
      // square-rigger.
      const downwind = normalize(W.shipInv.mul(vec4(W.wind.x, 0, W.wind.y, 0)).xz),
        behind = dot(loc.xz, downwind),
        aside = abs(dot(loc.xz, vec2(downwind.y.negate(), downwind.x))),
        breadth = abs(downwind.y).mul(30).add(abs(downwind.x).mul(8)),
        lee = smoothstep(0, 8, behind)
          .mul(exp(behind.max(0).div(-LEE_LENGTH)))
          .mul(smoothstep(breadth.add(12), breadth.mul(0.5), aside))
      return factor.mul(lee.mul(-LEE_DEPTH).add(1))
    })()
    const Nn = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(),
      nv = max(dot(Nn, V), 0.03),
      sig = float(0).toVar(),
      slope2 = float(0).toVar(),
      axes = vec2(0).toVar()
    {
      // Slope variance this pixel cannot resolve. Each patch contributes what
      // its texture filter averaged away, read from the spectrum by mip level.
      // The sampler uses up to eight anisotropic taps, so the level follows
      // the short side of the footprint until the long side is eight times it.
      const dx = length(vb.dFdx()),
        dy = length(vb.dFdy()),
        level = log2(max(max(dx, dy).div(8), min(dx, dy)).max(1e-5))
      // x is the variance along the wind and y the variance across it. A gust
      // raises the ripples under it and a lull flattens them, which shows as
      // cat's paws through reflection alone.
      const variance = vec2(W.ripple)
        .add(W.gustRipple.mul(gustFactor.sub(1)))
        .max(0)
        .mul(calm.mul(-CALM[4]).add(1))
        .toVar()
      LS.forEach((L, c) => {
        const at = clamp(level.add(Math.log2(N / L)), 0, LEVELS - 1),
          low = int(floor(at)),
          high = min(low.add(1), LEVELS - 1),
          read = (row) =>
            mix(
              lostSlope.element(low.add(row * LEVELS)),
              lostSlope.element(high.add(row * LEVELS)),
              fract(at)
            )
        variance.addAssign(vec2(read(c), read(3 + c)))
      })
      // Where the mean slope still changes across the pixel, that change is
      // unresolved too. Capped so one steep facet cannot blur the whole view.
      const aliasing = dot(s.dFdx(), s.dFdx()).add(dot(s.dFdy(), s.dFdy())).mul(0.5).min(0.03)
      axes.assign(variance.add(aliasing.mul(0.5)).max(1e-5))
      // Mean variance along one axis, for the terms that ignore direction.
      slope2.assign(axes.x.add(axes.y).mul(0.5))
      sig.assign(sqrt(slope2))
    }
    const F = float(0.02)
      .add(
        pow(nv.oneMinus(), exp(sig.mul(-2.7)).mul(5))
          .mul(0.98)
          .div(sig.pow(1.5).mul(22.7).add(1))
      )
      .toVar()
    const r = reflect(V.negate(), Nn).toVar()
    r.y.assign(abs(r.y).add(sig.mul(0.35)))
    r.assign(normalize(r))
    const sky = skyColor(r, sig.mul(24).add(1.25)).toVar()
    // the ship's own image in the water: hull bands and a pyramid of canvas, met by the mirrored ray
    const lo = loc,
      lr_ = W.shipInv.mul(vec4(r, 0)).xyz,
      lr = vec3(lr_.xy, select(abs(lr_.z).lessThan(0.002), float(0.002), lr_.z)),
      side = select(lo.z.greaterThan(0), float(1), float(-1)),
      th = side
        .mul(halfB(lo.x, float(1.5)).max(0.5))
        .sub(lo.z)
        .div(lr.z),
      hx = lo.add(lr.mul(th)),
      ts = side.mul(1.5).sub(lo.z).div(lr.z),
      sx = lo.add(lr.mul(ts))
    const sf = clamp(th.mul(0.16), 0.25, 9),
      hullIn = step(0, th)
        .mul(smoothstep(sf.add(30.5).negate(), sf.sub(30.5), hx.x))
        .mul(smoothstep(sf.add(28), float(28).sub(sf), hx.x))
        .mul(smoothstep(sf.mul(0.5).add(9.6), float(9.6).sub(sf.mul(0.5)), hx.y))
        .mul(exp(max(th, 0).mul(-0.014))),
      yy = hx.y.sub(hx.x.sub(3).div(30).pow(2).mul(1.3)),
      bw = sf.mul(0.35),
      bd = (lo_, hi) =>
        smoothstep(float(lo_).sub(bw), float(lo_).add(bw), yy).mul(
          smoothstep(float(hi).add(bw), float(hi).sub(bw), yy)
        ),
      band = clamp(bd(1.17, 2.46).add(bd(3.44, 4.66)).add(bd(5.62, 6.74)).add(bd(7.7, 8.5)), 0, 1)
    const amb = S.hor.mul(0.55).add(S.zen.mul(0.3)),
      lit = max(dot(S.light, W.ship.mul(vec4(0, 0, side, 0)).xyz), 0)
    sky.assign(
      mix(
        sky,
        mix(vec3(0.02), vec3(0.46, 0.25, 0.07), band).mul(amb.add(rigSun.mul(lit).mul(0.3))),
        hullIn.mul(0.88)
      )
    )
    const wdt = float(29).sub(sx.y.mul(0.42)),
      sailIn = step(0, ts)
        .mul(smoothstep(0, 2, wdt.sub(abs(sx.x.add(-3)))))
        .mul(smoothstep(10, 13, sx.y))
        .mul(smoothstep(60, 54, sx.y))
        .mul(hullIn.oneMinus())
        .mul(W.sail)
    sky.assign(
      mix(sky, vec3(0.62, 0.55, 0.42).mul(amb.add(rigSun.mul(lit.mul(0.22).add(0.05)))), sailIn.mul(0.5))
    )
    // light coming back out of the water
    const deep = vec3(0.0038, 0.0145, 0.021),
      teal = vec3(0.016, 0.072, 0.078),
      sh = cloudShade(positionWorld.xz.sub(W.ship.mul(vec4(0, 0, 0, 1)).xz)).toVar(),
      sunC = S.sunCol.mul(sh).toVar(),
      sunK = sunC.mul(max(S.light.y, 0)),
      body = deep.mul(amb.mul(2.6).add(sunK.mul(0.42))).toVar()
    const back = pow(max(dot(V, normalize(S.light.negate().mul(vec3(1, 0.15, 1)))), 0), 3),
      lift = clamp(hh.add(0.35), 0, 2.6)
    body.addAssign(
      teal.mul(sunC).mul(lift.mul(back.mul(0.36).add(0.045)).mul(nv.oneMinus().mul(0.6).add(0.4)))
    )
    body.addAssign(teal.mul(amb).mul(lift).mul(0.125))
    // Folded crests scatter backlight through their thin faces.
    const thin = smoothstep(0.11, 0.73, fold).mul(smoothstep(-0.28, 0.54, hh))
    const scatter = vec3(0.018, 0.3, 0.227)
      .mul(thin)
      .mul(amb.mul(0.55).add(sunC.mul(back.mul(0.91).add(0.07))))
    body.addAssign(scatter)
    // Recover broad wind streaks at distances where individual crest
    // normals are below a pixel. Use the low band rather than a tiled mask.
    const swell = texture(der[0], vb.div(LS[0]).add(0.5 / N)).xy
    body.mulAssign(dot(swell, swell).mul(9).min(0.42).add(0.88))
    // Sun on the facets. Slopes within a pixel are Gaussian about the drawn
    // slope, wider along the wind than across it.
    // Reflected radiance is E F p / (4 cos(view) cos^4(half) (1 + Lv + Ll))
    // with Smith shadowing, after Ross, Dion and Potvin (2005) as used by
    // Bruneton, Neyret and Holzschuch (2010). sunC is the sun's irradiance.
    const H = normalize(S.light.add(V)),
      nh = max(dot(Nn, H), 0.05),
      nh2 = nh.mul(nh),
      // Slope a facet needs to mirror the sun to the eye, less the drawn slope.
      need = H.xz.div(max(H.y, 0.02)).negate().sub(s),
      across = vec2(W.wind.y.negate(), W.wind.x),
      offset = vec2(dot(need, W.wind), dot(need, across)),
      density = exp(dot(offset.mul(offset), vec2(1).div(axes)).mul(-0.5)).div(
        sqrt(axes.x.mul(axes.y)).mul(2 * Math.PI)
      ),
      vh_ = max(dot(V, H), 0),
      Fs = float(0.02).add(pow(vh_.oneMinus(), 5).mul(0.98))
    // The Gaussian is the average over many facets. A pixel near the eye
    // holds only a few, so the sun there breaks into separate flashes. Count
    // the facets that mirror the sun within a cell fixed to the water and
    // scale the smooth term by count over expectation. The mean is unchanged
    // and the far sea, with many facets per cell, stays smooth. After Zirr
    // and Kaplanyan (2016) and Deliot and Belcour (2023), much reduced.
    const sparkle = (() => {
      const ax = vb.dFdx(),
        ay = vb.dFdy(),
        major = max(length(ax), length(ay)).max(1e-4),
        minor = abs(ax.x.mul(ay.y).sub(ax.y.mul(ay.x))).div(major),
        // Cell edge in metres as a power of two, never finer than GLINT_CELL.
        size = log2(max(max(minor.mul(1.5), major.div(4)), GLINT_CELL)).toVar(),
        coarse = floor(size)
      const count = (up) => {
        const edge = exp2(coarse.add(up)),
          cell = floor(vb.div(edge)),
          id = uint(int(cell.x))
            .mul(uint(1597334677))
            .bitXor(uint(int(cell.y)).mul(uint(3812015801)))
            .add(uint(up * 747796405)),
          // Each cell redraws ten times a second on its own phase.
          slot = uint(int(floor(W.time.mul(GLINT_RATE).add(unit(mixBits(id)))))),
          h = mixBits(id.bitXor(slot.mul(uint(2798796415)))),
          h2 = mixBits(h.add(uint(0x9e3779b9))),
          expected = edge.mul(edge).mul(GLINT_DENSITY).mul(density).max(1e-4),
          any = exp(expected.negate()).oneMinus().max(1e-4),
          mean = expected.div(any),
          spread = sqrt(max(mean.mul(expected.add(1).sub(mean)), 0)),
          // Sum of two uniform draws, scaled to unit variance.
          draw = float(h2.bitAnd(uint(0xffff)))
            .add(float(h2.shiftRight(16)))
            .div(65536)
            .sub(1)
            .mul(2.449)
        return step(unit(h), any)
          .mul(max(1, mean.add(draw.mul(spread))))
          .div(expected)
      }
      return mix(count(0), count(1), fract(size))
    })()
    // Fraction of facets hidden from a direction at elevation cosine c.
    const hidden = (c) => {
      const cz = clamp(c, 0.01, 0.999),
        a = cz.div(sqrt(cz.mul(cz).oneMinus().mul(slope2).mul(2)))
      return select(
        a.lessThan(1.6),
        a
          .mul(a)
          .mul(0.396)
          .sub(a.mul(1.259))
          .add(1)
          .div(a.mul(a).mul(2.181).add(a.mul(3.535))),
        0
      )
    }
    const glit = sunC
      .mul(
        min(
          Fs.mul(density)
            .mul(mix(sparkle, float(1), W.inboard))
            .div(
              nv
                .mul(4)
                .mul(nh2.mul(nh2))
                .mul(hidden(V.y).add(hidden(S.light.y)).add(1))
            ),
          GLINT_CAP
        )
      )
      .mul(smoothstep(-0.01, 0.06, S.light.y))
    const contact = exp(max(abs(loc.z).sub(wetBeam(loc.x, loc.y)), 0).mul(-0.42)).mul(
      smoothstep(32, 26, abs(loc.x))
    )
    const c = mix(body, sky.mul(vec3(0.94, 0.944, 0.93)), F)
      .add(glit)
      .add(scatter.mul(F).mul(0.43))
      .mul(contact.mul(-0.29).add(1))
      .toVar()
    // Cool transmission and forward scattering through breaking crests.
    c.addAssign(teal.mul(lipStrength).mul(amb.add(sunK.mul(back.mul(0.6).add(0.08)))))
    // foam: whitecaps, wake, wash along the planking
    // Independent scales of turbulent flow prevent the fine texture from
    // repeating in parallel rows along the two stern streams.
    // Project down and out across a sloping bow wave. On the outer face
    // height falls as beam increases. A positive Z offset here used to
    // collapse the UVs on one tack and smear white foam into vertical bars.
    const face = smoothstep(13, 23, loc.x)
      .mul(smoothstep(32, 28, loc.x))
      .mul(smoothstep(15, 9, abs(loc.z)))
      .mul(smoothstep(0.6, 3.4, W.speed))
    const slope = W.ship.mul(vec4(-0.25, 0, loc.z.sign().mul(-0.84), 0)).xz
    const water = positionWorld.xz.sub(W.transport).add(slope.mul(positionWorld.y).mul(face))
    const eddy = texture(noise, water.mul(0.0093).add(vec2(W.time.mul(0.004), 0))).xy.sub(0.5)
    const curl = vec2(eddy.y, eddy.x.negate()).mul(smoothstep(-20, -55, loc.x).mul(4.1).add(0.52))
    const sampleField = (field, span) => {
      const uv = positionWorld.xz.add(curl).sub(field.center).div(span)
      const fade = smoothstep(0.493, 0.4, max(abs(uv.x), abs(uv.y)))
      return [texture(field.surface, uv.add(0.5)).level(0).xyz, fade]
    }
    const [near, nf] = sampleField(nearWake, 64),
      [far, ffade] = sampleField(farWake, WS)
    const wk = mix(far.xy.mul(ffade), near.xy, nf),
      n1 = texture(
        noise,
        water
          .mul(0.039)
          .add(eddy.mul(0.16))
          .sub(vec2(0, W.time.mul(0.011)))
      ),
      n2 = texture(
        noise,
        vec2(water.x.mul(0.177).add(water.y.mul(0.073)), water.y.mul(0.153).sub(water.x.mul(0.105)))
          .add(eddy.mul(0.082))
          .add(vec2(W.time.mul(0.032), W.time.mul(-0.024)))
      ),
      lace = n2.y.mul(0.49).add(n1.x.mul(0.33)).add(n2.x.mul(0.18))
    // Two skewed samplings of a periodic vorticity bake move through
    // the wind-advected coordinates. Their phase never resets on a turn.
    const uv0 = water.add(eddy.mul(1.37)).add(n1.xy.sub(0.5).mul(0.18))
    const swirl = texture(tracer, uv0.div(62).add(vec2(W.time.mul(0.0013), 0))).r
    const filaments = texture(
      tracer,
      vec2(uv0.x.mul(0.81).add(uv0.y.mul(0.59)), uv0.y.mul(0.81).sub(uv0.x.mul(0.59)))
        .div(19.7)
        .add(vec2(0, W.time.mul(-0.0027)))
    ).r
    // Pitted fresh foam loses its connected film as the tracer ages.
    const cells = texture(
      rafts,
      water
        .mul(0.305)
        .add(eddy.mul(0.022))
        .add(vec2(0, W.time.mul(0.014)))
    ).r
    // Fine air holes use a second orientation in metres. Keep the warp small:
    // severe distortion of this layer reads like polished marble astern.
    const churn = smoothstep(-23, -34, loc.x)
      .mul(smoothstep(0.025, 0.24, wk.x.add(wk.y)))
      .mul(smoothstep(98, 42, dist))
    const beads = texture(
      rafts,
      vec2(water.x.mul(0.67).sub(water.y.mul(0.41)), water.y.mul(0.67).add(water.x.mul(0.41)))
        .add(eddy.mul(0.035))
        .sub(vec2(W.time.mul(0.066), 0))
    ).r
    const gaps = smoothstep(0.15, 0.6, beads.mul(0.71).add(cells.mul(0.29)))
    // The foam lace, laid twice. Each layer is flat in value, so the square of
    // the larger is flat too. Past the size of a pixel a layer averages to grey
    // and cannot be cut: the fine layer drops out first, then the edge widens
    // until cover is just the amount.
    const web = texture(rafts, water.div(NET[0]).add(eddy.mul(0.03))).g
    const mesh = texture(
      rafts,
      vec2(water.x.mul(0.74).sub(water.y.mul(0.67)), water.y.mul(0.74).add(water.x.mul(0.67)))
        .div(NET[1])
        .add(eddy.mul(0.03))
    ).g
    const grain = length(fwidth(water)).mul(512),
      fine = smoothstep(1.5, 5, grain.div(NET[1])),
      coarse = smoothstep(1.5, 5, grain.div(NET[0]))
    const net = max(web, mesh.mul(fine.oneMinus())).pow(fine.oneMinus().add(1))
    const froth = swirl.mul(0.32).add(filaments.mul(0.24)).add(cells.mul(0.37)).add(n1.y.mul(0.07)).add(0.024)
    const ed = abs(loc.z).sub(wetBeam(loc.x, loc.y)),
      // A pressure lip follows the moving stem. It breaks in place instead of
      // depositing another solid trail in the persistent foam buffer.
      lip = ed.sub(smoothstep(28, 16, loc.x).mul(1.35).add(0.32)).add(eddy.y.mul(1.36)),
      breaker = exp(lip.mul(lip).mul(-0.63))
        .mul(smoothstep(4, 20, loc.x))
        .mul(smoothstep(29.4, 27.6, loc.x))
        .mul(smoothstep(0.4, 3.4, W.speed)),
      wash = exp(max(ed, 0).mul(-2.2))
        .mul(smoothstep(0.04, 0.37, ed))
        .mul(smoothstep(0.3, 3, W.speed))
        .mul(step(-30.5, loc.x))
        .mul(step(loc.x, 28.6))
        .mul(squall ? 0.91 : 0.62),
      // Whitecaps, as before.
      white = fo
        .mul(W.foamAmt.min(1.23))
        .mul(smoothstep(0.56, 1.58, W.foamAmt))
        .mul(squall ? 1.06 : 1)
        .clamp(0, 1.6),
      laceMix = mix(lace, froth, smoothstep(0.01, 0.26, wk.y).mul(0.64))
        .add(filaments.sub(0.5).mul(0.19))
        .add(cells.sub(0.5).mul(face.mul(0.21).add(0.25)))
        .add(gaps.sub(0.61).mul(churn).mul(0.36)),
      caps = smoothstep(
        white.min(0.93).oneMinus().sub(0.055),
        white.min(0.93).oneMinus().add(0.42),
        laceMix
      ).mul(smoothstep(0.03, 0.25, white)),
      // Foam the ship makes: what the wake maps hold, and the wash and lip against the hull.
      made = wk.x
        .add(wash.mul(0.59))
        .add(breaker.mul(0.43).mul(smoothstep(0.02, 0.38, length(s)).mul(0.64).add(0.64)))
        .add(lipStrength.mul(0.26))
        .mul(mix(1, smoothstep(-0.025, 0.18, ed), smoothstep(-31, -28, loc.x).mul(smoothstep(29, 26, loc.x))))
        .clamp(0, 1),
      ff = white.add(made).min(1.6),
      // One rule draws it. The amount is also its age: dense foam is new,
      // sharp-edged and nearly opaque, and as it thins its edge feathers and
      // the water shows through. A threshold at 1 - amount on a lace of flat
      // histogram covers that share of the surface.
      spent = made.oneMinus(),
      feather = mix(mix(FEATHER[0], FEATHER[1], spent), 1, coarse),
      trail = smoothstep(spent.sub(feather.mul(0.3)), spent.add(feather.mul(0.7)), net)
        .mul(mix(COVER[0], COVER[1], spent))
        .mul(smoothstep(SPENT[0], SPENT[1], made)),
      broken = caps.add(caps.oneMinus().mul(trail)),
      // Wind stretches the breaking fronts. Stern bubbles retain their own history.
      ribbons = texture(
        tracer,
        vec2(
          dot(water, W.wind).mul(0.038).sub(W.time.mul(0.021)),
          dot(water, vec2(W.wind.y, W.wind.x.negate())).mul(0.198)
        ).add(eddy.mul(0.24))
      ).r,
      spray = thin
        .mul(smoothstep(0.82, 1.52, W.foamAmt))
        .mul(smoothstep(0.27, 0.83, ribbons))
        .mul(0.78),
      // The relief study isolates the surface from white coverage.
      cov = qa.has('relief') ? float(0) : broken.add(broken.oneMinus().mul(spray)),
      // Air under the surface is seen through it: light scattered back up,
      // strongest looking straight down and lost in the reflection at a low angle.
      bub = clamp(wk.y.sqrt().mul(BED).add(ff.mul(0.106)), 0, 0.72).mul(F.oneMinus())
    c.addAssign(
      mix(teal, BUBBLE, smoothstep(0.02, 0.3, wk.y))
        .mul(amb.add(sunK.mul(0.3)))
        .mul(bub)
        .mul(2.21)
    )
    c.assign(
      mix(
        c,
        vec3(0.75, 0.81, 0.83).mul(amb.mul(1.05).add(sunC.mul(max(dot(Nn, S.light), 0).mul(0.24)))),
        cov
          .mul(cells.mul(0.52).add(0.564))
          .mul(mix(1, gaps.mul(0.31).add(0.565), churn))
          .mul(mix(1, smoothstep(0.08, 0.68, n2.z.mul(0.73).add(n1.r.mul(0.44))), exp(dist.mul(-0.019))))
          .mul(exp(dist.mul(-0.00035)))
      )
    )
    c.addAssign(S.lightning.mul(vec3(0.046, 0.086, 0.135)).mul(cov.add(F)))
    // Beyond the critical angle the surface reflects deeper water.
    If(W.submerged.greaterThan(0), () => {
      const ray = refract(V.negate(), Nn.negate(), 1.333)
      const window = smoothstep(0.66, 0.82, dot(V.negate(), Nn))
      const above = skyColor(normalize(ray.add(vec3(0, 0.002, 0))), float(2)).mul(vec3(0.4, 0.77, 0.83))
      const underside = mix(vec3(0.008, 0.094, 0.102).mul(amb), above, window).add(
        sunC
          .mul(vec3(0.16, 0.38, 0.41))
          .mul(pow(dot(ray, S.light).max(0), 52))
          .mul(window)
      )
      c.assign(mix(c, mix(underside, amb.mul(vec3(0.17, 0.34, 0.37)), cov), W.submerged))
    })
    if (debug === 'fluid')
      return patch
        .sample(vb)
        .xyz.mul(vec3(2, 0.5, 0.5))
        .add(0.5)
    if (debug === 'history') return vec3(wk, 0)
    if (debug === 'crest') return vec3(breaker, wash, fo)
    if (debug === 'coverage') return vec3(cov)
    // White where foam covers at least 0.4 of the surface, for counting.
    if (debug === 'white') return vec3(step(0.4, cov).mul(4))
    if (debug === 'hull') return vec3(smoothstep(-0.2, 0.2, ed), contact, 0)
    if (debug === 'slope') return Nn.mul(0.5).add(0.5)
    if (debug === 'reflection') return sky.mul(F)
    if (debug === 'height') return vec3(hh.mul(0.4).add(0.5))
    const vd = V.negate(),
      hz = exp(dist.div(4650).pow(2).mul(-1)).oneMinus()
    return mix(
      c,
      skyColor(vec3(vd.x, 0.006, vd.z), 3),
      clamp(hz.add(smoothstep(300, 9000, dist).mul(0.18)), 0, 1)
    ).mul(S.eye)
  })()
  // Three bounded grid resources share the same shader, wave textures and uniforms.
  // The exponential ring spacing concentrates vertices around the observer.
  const levels = [
      [164, 264],
      [300, 456],
      [432, 648],
    ],
    cache = []
  const o = new THREE.Mesh(new THREE.BufferGeometry(), m)
  // Supply the two longest wave bands for the optional half-resolution
  // reflection pass. Resolve capillary glints in the analytic shader only.
  o.reflectionNormal = Fn(() => {
    const slope = texture(der[0], vb.div(LS[0]).add(0.5 / N)).xy.add(
      texture(der[1], vb.div(LS[1]).add(0.5 / N)).xy
    )
    return cameraViewMatrix.mul(vec4(normalize(vec3(slope.x.negate(), 1, slope.y.negate())), 0)).xyz
  })()
  o.frustumCulled = false
  o.renderOrder = 1
  o.name = 'Sea'
  o.breakers = bowSheets(sampleSea)
  o.mist = crestMist()
  o.add(o.breakers, o.mist)
  if (qa.has('relief')) {
    o.breakers.layers.disableAll()
    o.mist.layers.disableAll()
  }
  o.density = (q) => {
    if (o.level === q) return
    const [rings, spokes] = levels[q]
    o.geometry = cache[q] ??= grid({ rings, spokes })
    spacing.value.set(Math.max((2 * Math.PI) / spokes, gr / rings), (far * gr) / rings / Math.exp(gr))
    o.level = q
  }
  o.density(2)
  return o
}

// Readbacks for the capture harness. They exist only on the development server.
if (qa.size)
  window.seaQA = {
    hold(value) {
      breaking = value
      if (value !== undefined) W.brk.value = value
    },
    readAge: (renderer) => farWake.readAge(renderer),
    readFlow: (renderer) => patch.read(renderer),
    readTransient: (renderer) => transient.read(renderer),
    submerged: () => W.submerged.value,
    // Probe the hull mask 10 cm inside the skin on both sides and 1 m outside.
    async shellTest(renderer) {
      const rows = instancedArray(256 * 64, 'vec4')
      const kernel = Fn(() => {
        const x = float(instanceIndex.mod(256)).add(0.5).mul(0.25).sub(33),
          y = float(instanceIndex.div(256)).add(0.5).mul(0.3125).sub(8)
        const b = halfB(x, y),
          test = (z) => oceanInside(vec3(x, y, z)).select(1, 0)
        rows
          .element(instanceIndex)
          .assign(vec4(b, test(b.sub(0.1).max(0)), test(b.sub(0.1).max(0).negate()), test(b.add(1))))
      })().compute(256 * 64)
      renderer.compute(kernel)
      const data = new Float32Array(await renderer.getArrayBufferAsync(rows.value))
      let probes = 0,
        leaks = 0,
        ends = 0,
        exteriorMasked = 0
      for (let i = 0; i < data.length; i += 4) {
        const x = (((i / 4) % 256) + 0.5) * 0.25 - 33,
          y = (Math.floor(i / 1024) + 0.5) * 0.3125 - 8
        if (data[i] > 0.2 && y < 6) {
          probes += 2
          if (x <= -29.5 || x >= 27.7) ends += 2
          leaks += 2 - data[i + 1] - data[i + 2]
          exteriorMasked += data[i + 3]
        }
      }
      return { probes, leaks, ends, exteriorMasked }
    },
  }
