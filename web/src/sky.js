import { squall } from './settings.js'
// The sky: scattering maps from atmos.js, cumulus and cirrus marched on the GPU into a dome picture a strip at a time,
// cloud shadows on the sea, sun, moon and stars. Two domes are kept and faded, so the weather never jumps.
import * as THREE from 'three/webgpu'
import {
  Fn,
  If,
  Break,
  Loop,
  uniform,
  vec2,
  vec3,
  vec4,
  float,
  int,
  uint,
  uvec2,
  uvec3,
  texture,
  texture3D,
  textureStore,
  wgslFn,
  instanceIndex,
  mix,
  max,
  min,
  dot,
  cos,
  sin,
  exp,
  pow,
  sqrt,
  atan,
  asin,
  acos,
  abs,
  floor,
  fract,
  length,
  smoothstep,
  hash,
  normalize,
  positionWorld,
  cameraPosition,
  clamp,
  select,
} from 'three/tsl'
import { SEA_AIR, aerosolPhase as PH, setHaze, skyMaps, trans, SW, SH } from './atmos.js'
const C = (r, g, b) => new THREE.Color(r, g, b),
  V2 = () => new THREE.Vector2()
export const S = {
  light: uniform(new THREE.Vector3(0.4, 0.6, 0.7)),
  sun: uniform(new THREE.Vector3(0, 1, 0)),
  moon: uniform(new THREE.Vector3(0, 1, 0)),
  sunH: uniform(new THREE.Vector2(1, 0)),
  lightning: uniform(0),
  sunCol: uniform(C(1, 1, 1)),
  cloudSun: uniform(C(1, 1, 1)),
  zen: uniform(C(0.1, 0.2, 0.5)),
  hor: uniform(C(0.6, 0.7, 0.9)),
  glow: uniform(C(1, 0.7, 0.4)),
  nightZ: uniform(C(0, 0, 0)),
  nightH: uniform(C(0, 0, 0)),
  grey: uniform(C(0, 0, 0)),
  night: uniform(0),
  day: uniform(1),
  cover: uniform(1),
  over: uniform(0),
  disc: uniform(1),
  fade: uniform(0),
  // Local exposure for the view out of a dark deck. Below decks the whole
  // frame is exposed for the timber, which would wash the sea and sky to
  // white. They are drawn darker by this factor, as an eye or a graded
  // photograph holds a bright window. 1 on the open deck.
  eye: uniform(1),
  offA: uniform(V2()),
  offB: uniform(V2()),
  offW: uniform(V2()),
}
const E0 = [6.4, 6.55, 6.9],
  SUN_AZ = Math.atan2(0.891, 0.454),
  hf = (v) => THREE.DataUtils.toHalfFloat(Math.min(v, 60000)),
  lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
const lut = () => {
    const t = new THREE.DataTexture(
      new Uint16Array(SW * SH * 4),
      SW,
      SH,
      THREE.RGBAFormat,
      THREE.HalfFloatType
    )
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    return t
  },
  mapR = lut(),
  mapM = lut(),
  fR = new Float32Array(SW * SH * 4),
  fM = new Float32Array(SW * SH * 4)
export let light = 1 // how bright the scene is, for the eye to settle to
export function setSun(el, cover, azimuth = SUN_AZ) {
  setHaze(SEA_AIR)
  const s = Math.sin((el * Math.PI) / 180),
    k = THREE.MathUtils,
    g = Math.max(0, cover - 1)
  skyMaps(s, fR, fM, E0)
  for (let i = 0; i < fR.length; i++) {
    mapR.image.data[i] = hf(fR[i])
    mapM.image.data[i] = hf(fM[i])
  }
  mapR.needsUpdate = mapM.needsUpdate = true
  const e = (el * Math.PI) / 180,
    m = 0.62
  S.disc.value = k.smoothstep(el, -0.37, 0.4)
  S.sun.value.set(Math.cos(azimuth) * Math.cos(e), Math.sin(e), Math.sin(azimuth) * Math.cos(e))
  S.sunH.value.set(Math.cos(azimuth), Math.sin(azimuth))
  S.moon.value.set(Math.cos(SUN_AZ + 2.5) * Math.cos(m), Math.sin(m), Math.sin(SUN_AZ + 2.5) * Math.cos(m))
  const moon = el < -5
  S.light.value.copy(moon ? S.moon.value : S.sun.value)
  if (!moon && S.light.value.y < 0.035) {
    S.light.value.y = 0.035
    S.light.value.normalize()
  }
  S.night.value = k.smoothstep(-el, 3, 14)
  S.day.value = k.smoothstep(el, -10, 12)
  S.cover.value = cover
  S.over.value = Math.min(1, g)
  const nt = k.smoothstep(-el, 2, 9)
  S.nightZ.value.setRGB(0.0016, 0.0032, 0.0085).multiplyScalar(nt)
  S.nightH.value.setRGB(0.0065, 0.0105, 0.019).multiplyScalar(nt)
  const at = (E, az) => {
    const j = Math.round(Math.sqrt(E / 90) * (SH - 1)),
      i = Math.round((az / 180) * (SW - 1)),
      q = (j * SW + i) * 4,
      c =
        Math.sin((E * Math.PI) / 180) * s +
        Math.cos((E * Math.PI) / 180) * Math.cos(e) * Math.cos((az * Math.PI) / 180),
      p = PH(c)
    return C(fR[q] + fM[q] * p, fR[q + 1] + fM[q + 1] * p, fR[q + 2] + fM[q + 2] * p)
  }
  const avg = (E, L) => {
    const c = C(0, 0, 0)
    for (const a of L) c.add(at(E, a))
    return c.multiplyScalar(1 / L.length)
  }
  avg(48, [20, 60, 100, 140, 175]).add(S.nightZ.value).toArray(tz)
  avg(6, [30, 70, 110, 150, 175]).add(S.nightH.value).toArray(th)
  S.zen.value.fromArray(tz)
  S.hor.value.fromArray(th)
  S.glow.value.copy(at(5, 9))
  const T = trans(0.02, s, [0, 0, 0]),
    T2 = trans(1.2, s, [0, 0, 0])
  S.sunCol.value.setRGB(T[0] * E0[0] * 1.064, T[1] * E0[1] * 1.018, T[2] * E0[2] * 0.952)
  S.cloudSun.value.setRGB(T2[0] * E0[0], T2[1] * E0[1], T2[2] * E0[2])
  const mc = C(0.1, 0.14, 0.24)
  if (moon) {
    S.sunCol.value.copy(mc).multiplyScalar(nt)
    S.cloudSun.value.copy(mc).multiplyScalar(nt)
  }
  if (g > 0) {
    const y = lum(S.zen.value) * 0.5 + lum(S.hor.value) * 0.5 + lum(S.sunCol.value) * 0.035,
      gr = C(y * 0.6, y * 0.66, y * 0.74),
      gh = C(y * 0.74, y * 0.81, y * 0.88),
      q = Math.min(1, g)
    S.zen.value.lerp(gr, q * 0.85)
    S.hor.value.lerp(gh, q * 0.8)
    S.sunCol.value.multiplyScalar(1 - q * 0.86)
    S.grey.value.copy(gh)
  } else S.grey.value.copy(S.hor.value)
  light =
    lum(S.zen.value) * 0.6 +
    lum(S.hor.value) * 0.5 +
    lum(S.sunCol.value) * Math.max(0, S.light.value.y) * 0.16
  return moon
}
const tz = [0, 0, 0],
  th = [0, 0, 0]
const hg = Fn(([c, g]) => {
  const q = g.mul(g)
  return q.oneMinus().div(pow(q.add(1).sub(g.mul(c).mul(2)).max(1e-4), 1.5).mul(4 * Math.PI))
})
const miePhase = (c) => {
  const g = 0.78,
    g2 = g * g
  return c
    .mul(c)
    .add(1)
    .mul(((3 / (8 * Math.PI)) * (1 - g2)) / (2 + g2))
    .div(pow(c.mul(-2 * g).add(1 + g2), 1.5))
}
export const skyBase = Fn(([d]) => {
  // the clear air in direction d
  const y = clamp(d.y, 0.0004, 1),
    h = max(length(d.xz), 1e-5),
    ca = clamp(dot(d.xz, S.sunH).div(h), -1, 1),
    u = acos(ca)
      .div(Math.PI)
      .mul((SW - 1) / SW)
      .add(0.5 / SW),
    v = sqrt(asin(y).div(Math.PI / 2))
      .mul((SH - 1) / SH)
      .add(0.5 / SH),
    uv = vec2(u, v),
    c = dot(d, S.sun)
  const a = texture(mapR, uv)
    .level(0)
    .rgb.add(texture(mapM, uv).level(0).rgb.mul(miePhase(c)))
    .add(mix(S.nightH, S.nightZ, sqrt(y)))
  return mix(a, S.grey, S.over.mul(0.75).mul(exp(y.mul(-2.5))))
})
// ------------------------------------------------------------------ noise volume: r billows, g fine cells, b broad drift, a wisps
const NV = 128,
  vol = new THREE.Storage3DTexture(NV, NV, NV)
vol.format = THREE.RGBAFormat
vol.type = THREE.UnsignedByteType
vol.wrapS = vol.wrapT = vol.wrapR = THREE.RepeatWrapping
vol.minFilter = vol.magFilter = THREE.LinearFilter
vol.generateMipmaps = false
const h3 = wgslFn(
  `fn h3(p: vec3i, m: i32, s: u32) -> vec3f { let q = ((p % vec3i(m)) + vec3i(m)) % vec3i(m); var v = vec3u(q) * vec3u(1664525u) + vec3u(1013904223u + s * 7919u, 1013904223u + s * 104729u, 1013904223u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v = v ^ (v >> vec3u(16u)); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3f(v & vec3u(0xffffu)) / 65535.0; }`
)
const worley = wgslFn(
  `fn worley(p: vec3f, m: i32, s: u32) -> f32 { let i = vec3i(floor(p)); let f = fract(p); var d = 9.0; for (var z = -1; z < 2; z++) { for (var y = -1; y < 2; y++) { for (var x = -1; x < 2; x++) { let o = vec3i(x, y, z); let r = vec3f(o) + h3(i + o, m, s) - f; d = min(d, dot(r, r)); } } } return 1.0 - min(sqrt(d), 1.0); }`,
  [h3]
)
const perlin = wgslFn(
  `fn perlin(p: vec3f, m: i32, s: u32) -> f32 { let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var c: array<f32, 8>; for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1); c[k] = dot(h3(i + o, m, s) * 2.0 - 1.0, f - vec3f(o)); } let a = mix(mix(c[0], c[1], u.x), mix(c[2], c[3], u.x), u.y); let b = mix(mix(c[4], c[5], u.x), mix(c[6], c[7], u.x), u.y); return mix(a, b, u.z); }`,
  [h3]
)
const fillVol = Fn(() => {
  const x = instanceIndex.mod(NV),
    y = instanceIndex.div(NV).mod(NV),
    z = instanceIndex.div(NV * NV),
    p = vec3(float(x), float(y), float(z)).add(0.5).div(NV)
  const P = (f, s) => perlin(p.mul(f), int(f), uint(s)),
    Wo = (f, s) => worley(p.mul(f), int(f), uint(s))
  const pf = P(4, 1)
      .add(P(8, 2).mul(0.5))
      .add(P(16, 3).mul(0.25))
      .add(P(32, 4).mul(0.125))
      .mul(0.62)
      .add(0.5),
    w = Wo(4, 5).mul(0.6).add(Wo(9, 6).mul(0.28)).add(Wo(18, 7).mul(0.12)),
    pw = clamp(pf.sub(w.oneMinus().mul(0.62)).div(w.oneMinus().mul(-0.62).add(1)).mul(1.15).add(0.12), 0, 1)
  const fine = Wo(8, 11).mul(0.55).add(Wo(17, 12).mul(0.29)).add(Wo(34, 13).mul(0.16)),
    broad = P(3, 21).add(P(6, 22).mul(0.5)).add(P(12, 23).mul(0.25)).mul(0.75).add(0.5),
    wisp = abs(P(5, 31))
      .mul(1.4)
      .add(abs(P(11, 32)).mul(0.8))
      .add(abs(P(23, 33)).mul(0.45))
      .add(abs(P(46, 34)).mul(0.25))
      .mul(0.8)
      .oneMinus()
  textureStore(vol, uvec3(x, y, z), vec4(pw, fine, clamp(broad, 0, 1), clamp(wisp, 0, 1))).toWriteOnly()
})().compute(NV * NV * NV)
const N3 = (p) => texture3D(vol, p).level(0)
export { N3 as cloudNoise }
// ------------------------------------------------------------------ cloud field: metres, x and z across the sea, y height
const BASE = 760,
  TOP = float(1940).add(S.over.mul(1260)),
  RE = 6.36e6
const cover = Fn(([q]) => {
  const w = N3(vec3(q.x.div(23000), 0.37, q.y.div(23000))).b,
    w2 = N3(vec3(q.x.div(6900).add(0.3), 0.71, q.y.div(6900))).b
  return clamp(
    S.cover.mul(0.45).sub(0.075).add(w.sub(0.5).mul(1.25)).add(w2.sub(0.5).mul(0.95)).add(S.over.mul(0.42)),
    0,
    1
  ).mul(smoothstep(0, 0.65, S.cover))
})
const density = Fn(([p, h, cv, fineK]) => {
  // Shear the cloud tops relative to their bases. Sparse banks have a
  // shallower vertical profile than the growing cells under heavy cover.
  const b = N3(vec3(p.x.add(p.y.mul(0.8)).div(4120), p.y.div(2550), p.z.div(2810))),
    foot = smoothstep(0, 0.07, h),
    crown = smoothstep(mix(0.54, 1.03, cv), mix(-0.18, 0.32, cv), h),
    m = cv.mul(foot).mul(crown).mul(0.92),
    k = clamp(b.r.sub(m.oneMinus()).div(mix(0.46, m.max(0.2), 0.35)), 0, 1).toVar()
  If(k.greaterThan(0.001).and(fineK.greaterThan(0.01)), () => {
    // Distort the smaller cells with the broader layer. Breaking up the
    // smooth windward edge should leave the distant bank and cover intact.
    const roll = N3(p.div(654)),
      curl = roll.bga.sub(0.5).mul(47),
      ridge = N3(p.add(curl).zxy.div(212)),
      shred = N3(p.sub(curl.mul(0.36)).yzx.div(73)),
      // At shallow angles adjacent ray samples can be farther apart
      // than a whole cell. Fade the fine erosion toward its local mean
      // before it breaks distant cloud banks into rows of white dots.
      detail = smoothstep(0.46, 0.94, fineK),
      f = roll.g
        .mul(0.44)
        .add(ridge.g.mul(0.35))
        .add(mix(0.5, shred.g, detail).mul(0.21)),
      e = mix(f, f.oneMinus(), clamp(h.mul(6), 0, 1))
        .mul(0.95)
        .mul(fineK)
        .mul(h.mul(0.3).add(0.8))
    const billow = ridge.r.sub(0.5).mul(0.29).add(shred.a.sub(0.5).mul(detail).mul(0.106)).mul(fineK)
    k.assign(clamp(k.add(billow).sub(e).div(e.oneMinus().max(0.1)), 0, 1))
  })
  return pow(k, 0.62)
    .mul(smoothstep(0.004, 0.085, k))
    .mul(smoothstep(0, 0.4, h).mul(0.65).add(0.35))
})
// The sun, moon, stars and clear atmosphere remain analytic at display
// resolution. Only the slowly changing cloud radiance and opacity are cached.
// Retain FP16 for the whole blend. Each scale divides into 16 fast strips or
// 160 background strips with no wasted rows, preserving the weather cadence.
const params = new URLSearchParams(globalThis.location?.search)
const skyMode = params.get('sky')
const pixels =
  Math.max(globalThis.innerWidth || 0, globalThis.innerHeight || 0) *
  Math.min(globalThis.devicePixelRatio || 1, 2)
const scale =
  skyMode === 'full'
    ? 8
    : skyMode === 'compact'
      ? 4
      : pixels > 2560 || params.get('render') === 'cinema'
        ? 7
        : pixels < 1000
          ? 4
          : 6
const LO_W = 768,
  LO_H = 160,
  HI_W = scale * LO_W,
  HI_H = scale * LO_H
const tex = (w, h, mip) => {
  const t = new THREE.StorageTexture(w, h)
  t.type = THREE.HalfFloatType
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  t.generateMipmaps = mip
  return t
}
const hi = [tex(HI_W, HI_H, false), tex(HI_W, HI_H, false)],
  lo = [tex(LO_W, LO_H, true), tex(LO_W, LO_H, true)],
  SHN = 384,
  SHW = 26000,
  shd = [tex(SHN, SHN, false), tex(SHN, SHN, false)]
shd.forEach((t) => {
  t.wrapS = THREE.ClampToEdgeWrapping
})
const row = uniform(0, 'uint'),
  dirOf = Fn(([u, v]) => {
    const a = u.sub(0.5).mul(Math.PI * 2),
      e = v.mul(v).mul(Math.PI / 2)
    return vec3(cos(a).mul(cos(e)), max(sin(e), 0.0008), sin(a).mul(cos(e)))
  }),
  hit = (y, h) => {
    const b = y.mul(RE)
    return b.negate().add(sqrt(b.mul(b).add(h.mul(2 * RE))))
  }
const march = (dst, rows) =>
  Fn(() => {
    const x = instanceIndex.mod(HI_W),
      y = instanceIndex.div(HI_W).add(row),
      d = dirOf(float(x).add(0.5).div(HI_W), float(y).add(0.5).div(HI_H)).toVar(),
      sky = skyBase(d).toVar(),
      cs = dot(d, S.light)
    const t0 = hit(d.y, float(BASE)).toVar(),
      t1 = min(hit(d.y, TOP), t0.add(38000)).toVar(),
      n = 180,
      ds = t1.sub(t0).div(n).toVar(),
      Tr = float(1).toVar(),
      L = vec3(0).toVar(),
      far = float(0).toVar(),
      wt = float(0).toVar()
    const sunE = S.cloudSun,
      amb = S.zen.mul(1.15).add(S.hor.mul(0.35)),
      low = S.hor
        .mul(0.34)
        .add(S.zen.mul(0.12))
        .add(sunE.mul(max(S.light.y, 0)).mul(0.01)),
      j = hash(instanceIndex.add(row.mul(HI_W)))
        .sub(0.5)
        .mul(0.4),
      t = t0.add(ds.mul(j.add(0.5))).toVar()
    const ph = hg(cs, float(0.78))
        .mul(0.55)
        .add(hg(cs, float(-0.22)).mul(0.45)),
      ph2 = hg(cs, float(0.42))
        .mul(0.6)
        .add(hg(cs, float(-0.12)).mul(0.4)),
      ph3 = float(1 / (4 * Math.PI))
    If(t0.lessThan(95000), () => {
      Loop(n, () => {
        const p = d.mul(t).toVar(),
          alt = p.y.add(dot(p.xz, p.xz).div(2 * RE)),
          q = p.xz.add(S.offW).toVar(),
          h = alt.sub(BASE).div(TOP.sub(BASE)).toVar(),
          cv = cover(q).toVar()
        If(cv.greaterThan(0.08), () => {
          const pp = vec3(q.x, alt, q.y).toVar(),
            k = density(pp, h, cv, smoothstep(37000, 4900, t).mul(0.68).add(0.32)).toVar()
          If(k.greaterThan(0.004), () => {
            const od = float(0).toVar()
            let s = 0,
              st = 34
            for (let i = 0; i < 6; i++) {
              s += st
              const a = pp.add(S.light.mul(s - st / 2)),
                ha = a.y.sub(BASE).div(TOP.sub(BASE))
              od.addAssign(
                // Materialize f32 before smoothstep. Firefox rejects all-literal
                // calls whose result remains an abstract float in WGSL.
                density(a, ha, cv, float(i < 3 ? 0.7 : 0).toVar())
                  .mul(step01(ha))
                  .mul(st)
              )
              st *= 1.75
            }
            const sg = float(0.062),
              o = od.mul(sg),
              ext = k.mul(sg),
              pdr = exp(o.add(k.mul(1.4)).mul(-2))
                .oneMinus()
                .mul(0.55)
                .add(0.45),
              dir = sunE
                .mul(
                  exp(o.negate())
                    .mul(ph)
                    .add(exp(o.mul(-0.34)).mul(ph2).mul(0.72))
                    .add(exp(o.mul(-0.1)).mul(ph3).mul(1.15))
                )
                .mul(mix(pdr, 1, smoothstep(0.2, 0.95, cs)))
                .mul(1.55),
              am = mix(low, amb, clamp(h.mul(1.15).add(0.08), 0, 1))
                .mul(k.mul(-0.35).add(0.95))
                .mul(smoothstep(0.06, 0.72, h).mul(0.26).add(0.81))
                .mul(1.0),
              a = exp(ext.mul(ds).negate()),
              w = Tr.mul(a.oneMinus())
            L.addAssign(dir.add(am).mul(w))
            far.addAssign(t.mul(w))
            wt.addAssign(w)
            Tr.mulAssign(a)
          })
        })
        If(Tr.lessThan(0.012), () => {
          Break()
        })
        t.addAssign(ds)
      })
    })
    const a = clamp(Tr.oneMinus().mul(1.012), 0, 1).toVar(),
      dist = far.div(max(wt, 1e-4)),
      air = exp(dist.div(24000).negate()).mul(smoothstep(120000, 50000, dist)),
      col = mix(sky.mul(a), L, air).toVar()
    // cirrus: ice drawn out in streaks at 8.6 km
    const tc = hit(d.y, float(8600)),
      c = d.xz.mul(tc).add(S.offW.mul(1.6)),
      cw = N3(vec3(c.x.div(61000), 0.13, c.y.div(61000))).b,
      wx = N3(vec3(c.x.div(38000), 0.5, c.y.div(38000))),
      r = vec2(c.x.mul(0.83).add(c.y.mul(0.55)), c.y.mul(0.83).sub(c.x.mul(0.55))).add(
        wx.br.sub(0.5).mul(vec2(2600, 1500))
      ),
      w1 = N3(vec3(r.x.div(74000), 0.27, r.y.div(26000))).b,
      w2 = N3(vec3(r.x.div(26000), 0.63, r.y.div(10500))).b,
      w3 = N3(vec3(r.x.div(9000), 0.11, r.y.div(3700))).b
    const ci = smoothstep(
        0.0,
        0.55,
        w1
          .sub(0.5)
          .mul(1.3)
          .add(w2.sub(0.5).mul(0.75))
          .add(w3.sub(0.5).mul(0.42))
          .add(cw.sub(0.5).mul(1.6))
          .add(S.cover.sub(1).mul(0.15))
          .add(0.06)
      )
        .mul(0.195)
        .mul(exp(tc.div(-110000)))
        .mul(S.over.mul(0.7).oneMinus()),
      cc = S.cloudSun
        .mul(hg(cs, float(0.72)).mul(0.75).add(0.085))
        .mul(1.1)
        .add(S.zen.mul(0.55)),
      ca = ci.mul(a.oneMinus())
    col.addAssign(mix(sky, cc, exp(tc.div(-160000))).mul(ca))
    a.addAssign(ca)
    textureStore(dst, uvec2(x, y), vec4(col, a)).toWriteOnly()
  })().compute(HI_W * rows)
const step01 = (h) => select(h.greaterThan(0).and(h.lessThan(1)), 1, 0)
const shrink = (src, dst) =>
  Fn(() => {
    const x = instanceIndex.mod(LO_W),
      y = instanceIndex.div(LO_W),
      c = vec4(0).toVar()
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        c.addAssign(
          texture(
            src,
            vec2(
              float(x)
                .add((i + 0.5) / 4)
                .div(LO_W),
              float(y)
                .add((j + 0.5) / 4)
                .div(LO_H)
            )
          ).level(0)
        )
    textureStore(dst, uvec2(x, y), c.div(16)).toWriteOnly()
  })().compute(LO_W * LO_H)
const shade = (dst) =>
  Fn(() => {
    // light left at sea level after the clouds between it and the sun
    const x = instanceIndex.mod(SHN),
      y = instanceIndex.div(SHN),
      q0 = vec2(float(x), float(y)).add(0.5).div(SHN).sub(0.5).mul(SHW).add(S.offW),
      l = S.light,
      sl = l.xz.div(max(l.y, 0.12)),
      od = float(0).toVar(),
      n = 14,
      detail = float(0.35).toVar()
    for (let i = 0; i < n; i++) {
      const h = (i + 0.5) / n,
        al = TOP.sub(BASE).mul(h).add(BASE),
        q = q0.add(sl.mul(al))
      od.addAssign(density(vec3(q.x, al, q.y), float(h).toVar(), cover(q), detail))
    }
    textureStore(
      dst,
      uvec2(x, y),
      vec4(exp(od.mul(TOP.sub(BASE).div(n)).mul(-0.01).div(max(l.y, 0.25))), 0, 0, 1)
    ).toWriteOnly()
  })().compute(SHN * SHN)
// ------------------------------------------------------------------ keeping the domes fresh
const QUICK = HI_H / 16,
  SLOW = HI_H / 160,
  mk = (i) => ({
    quick: march(hi[i], QUICK),
    slow: march(hi[i], SLOW),
    shrink: shrink(hi[i], lo[i]),
    shade: shade(shd[i]),
  })
let P = null,
  act = 0,
  y = 0,
  quick = true,
  fadeTo = 0
const wind = { x: 0, z: 0 },
  now = V2(),
  at = [V2(), V2()]
export const Clouds = {
  budget: { width: HI_W, height: HI_H, bytes: HI_W * HI_H * 16 },
  renderer: null,
  fresh: 0,
  settled: 0, // fresh counts finished domes
  init(r) {
    this.renderer = r
    r.compute(fillVol)
    P = [mk(0), mk(1)]
    act = 1
    this.begin(true)
    while (y < HI_H) this.strip()
    this.finish()
    S.fade.value = fadeTo
    this.settled = this.fresh
    this.begin(false)
  },
  begin(q) {
    const i = 1 - act
    quick = q
    y = 0
    at[i].copy(now)
    S.offW.value.copy(now)
  },
  strip() {
    const p = P[1 - act]
    row.value = y
    this.renderer.compute(quick ? p.quick : p.slow)
    y += quick ? QUICK : SLOW
  },
  finish() {
    const i = 1 - act
    this.renderer.compute(P[i].shrink)
    this.renderer.compute(P[i].shade)
    act = i
    fadeTo = i
    this.fresh++
    y = -1
  },
  step(dt, wx, wz, sx, sz) {
    // wind aloft in m/s, ship position, seconds
    // Integrate wind so changing its bearing cannot reproject the whole voyage.
    wind.x += wx * dt
    wind.z += wz * dt
    now.set(sx - wind.x, sz - wind.z)
    if (this.relight) {
      this.relight = false
      this.begin(true)
      while (y < HI_H) this.strip()
      this.finish()
      S.fade.value = fadeTo
      this.settled = this.fresh
    }
    const df = (Math.sign(fadeTo - S.fade.value) * dt) / (quick ? 0.35 : 1.6)
    S.fade.value = Math.abs(fadeTo - S.fade.value) <= Math.abs(df) ? fadeTo : S.fade.value + df
    if (y < 0) {
      if (S.fade.value === fadeTo) {
        this.settled = this.fresh
        if (dt) this.begin(false)
      }
    } else {
      this.strip()
      if (y >= HI_H) this.finish()
    }
    S.offA.value.copy(now).sub(at[0])
    S.offB.value.copy(now).sub(at[1])
  },
}
const uvOf = Fn(([d, off]) => {
  const y = max(d.y, 0.0008),
    t = min(hit(y, float(1100)), 90000),
    e = normalize(vec3(d.x.mul(t).add(off.x), y.mul(t), d.z.mul(t).add(off.y)))
  return vec2(
    atan(e.z, e.x)
      .div(Math.PI * 2)
      .add(0.5),
    sqrt(asin(clamp(e.y, 0, 1)).div(Math.PI / 2))
  )
})
const dome = (T, d, lod) =>
  mix(texture(T[0], uvOf(d, S.offA)).level(lod), texture(T[1], uvOf(d, S.offB)).level(lod), S.fade)
export const cloudShade = Fn(([rel]) => {
  const u = (o) => rel.add(o).div(SHW).add(0.5),
    r = length(rel),
    s = mix(texture(shd[0], u(S.offA)).level(0).r, texture(shd[1], u(S.offB)).level(0).r, S.fade)
  return mix(
    1,
    s,
    smoothstep(80, 900, r)
      .mul(0.31)
      .add(0.69)
      .mul(smoothstep(SHW * 0.5, SHW * 0.36, r))
      .mul(S.over.oneMinus())
  )
})
// The shadow map covers kilometres. A single sample at ship centre
// keeps thin rigging and particles in the same light as the nearby sea.
export const rigSun = S.sunCol.mul(cloudShade(vec2(0)))
export const skyColor = Fn(([dir, lod]) => {
  const d = normalize(vec3(dir.x, max(dir.y, 0.002), dir.z)),
    q = dome(lo, d, max(lod.sub(1.3), 0))
  return skyBase(d).mul(q.a.oneMinus()).add(q.rgb)
})
const stars = Fn(([d]) => {
  const p = d.mul(640),
    i = floor(p),
    h = hash(dot(i, vec3(1, 57.31, 113.17)).add(20000)),
    r = length(fract(p).sub(0.5))
  return smoothstep(0.9955, 1, h)
    .pow(2)
    .mul(smoothstep(0.46, 0.05, r))
    .mul(1.7)
    .mul(smoothstep(0.0, 0.25, d.y))
})
export function makeSky(env) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false })
  m.colorNode = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar()
    if (env)
      return mix(
        skyColor(d, float(1.3)),
        S.hor.mul(vec3(0.05, 0.16, 0.2)).add(S.zen.mul(0.05)),
        smoothstep(0.0, -0.012, d.y)
      )
    const base = skyBase(d),
      q = dome(hi, vec3(d.x, max(d.y, 0.0009), d.z), 0),
      thru = q.a.oneMinus(),
      c = base.mul(thru).add(q.rgb).toVar(),
      a = acos(clamp(dot(d, S.sun), -1, 1)),
      dm = dot(d, S.moon),
      edge = smoothstep(-0.004, 0.004, d.y)
    const limb = sqrt(clamp(a.div(0.00485).pow(2).oneMinus(), 0, 1))
      .mul(0.6)
      .add(0.4)
    c.addAssign(
      S.cloudSun
        .mul(smoothstep(0.00505, 0.00465, a))
        .mul(limb)
        .mul(95)
        .mul(S.disc)
        .mul(edge)
        .mul(thru.mul(thru))
    )
    // Narrow forward-scattering aureole falls away behind cloud.
    c.addAssign(
      S.cloudSun
        .mul(
          exp(a.mul(-31))
            .mul(0.32)
            .add(exp(a.mul(-135)).mul(1.45))
        )
        .mul(S.disc)
        .mul(thru)
        .mul(edge)
    )
    const ma = acos(clamp(dm, -1, 1)),
      mare = N3(d.mul(17)).r.mul(0.55).add(0.55)
    c.addAssign(vec3(0.85, 0.92, 1).mul(stars(d)).mul(S.night).mul(thru))
    c.addAssign(
      vec3(0.95, 0.95, 0.88)
        .mul(
          smoothstep(0.0076, 0.0071, ma)
            .mul(3.2)
            .mul(mare)
            .mul(thru)
            .add(pow(max(dm, 0), 900).mul(0.1))
            .add(pow(max(dm, 0), 40).mul(0.018))
        )
        .mul(S.night)
    )
    // Integrate a short shaft through the existing cloud shadow field.
    // Restrict to sky pixels near the sun above the horizon.
    If(a.lessThan(0.78).and(d.y.greaterThan(0.005)).and(S.day.greaterThan(0.1)), () => {
      const slope = d.xz.sub(S.sun.xz.mul(d.y.div(S.sun.y.max(0.06))))
      const open = cloudShade(slope.mul(420))
        .add(cloudShade(slope.mul(970)))
        .mul(0.5)
      const air = exp(a.mul(-4.8))
        .mul(exp(d.y.mul(-2.6)))
        .mul(smoothstep(0.78, 0.41, a))
        .mul(edge)
      c.addAssign(S.cloudSun.mul(air).mul(open).mul(0.105).mul(thru))
    })
    const sheet = pow(max(dot(d, normalize(vec3(-0.65, 0.24, 0.72))), 0), 8)
    c.addAssign(vec3(0.49, 0.64, 0.93).mul(S.lightning).mul(sheet.add(0.13)).mul(q.a.mul(0.72).add(0.28)))
    if (squall) {
      // A bank of rain opposite the light, with a break around the solar disc.
      const veil = smoothstep(0.08, 1.02, a).mul(smoothstep(0.0, 0.22, d.y).mul(0.56).add(0.44))
      const bank = veil.mul(S.day).mul(smoothstep(0.4, 1.3, S.cover))
      const density = q.a.mul(0.37).add(0.57).mul(bank)
      c.mulAssign(mix(vec3(1), vec3(0.12, 0.19, 0.26), density))
      c.addAssign(
        S.cloudSun
          .mul(exp(a.mul(-5.4)))
          .mul(0.09)
          .mul(thru)
      )
    }
    return mix(c, S.hor.mul(vec3(0.05, 0.16, 0.2)).mul(exp(d.y.mul(2.4))), smoothstep(0.0, -0.012, d.y)) // below the horizon: the deep, seen through a cutaway
  })()
  if (!env) m.colorNode = m.colorNode.mul(S.eye)
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m)
  s.scale.setScalar(26000)
  s.frustumCulled = false
  s.renderOrder = 2
  return s
}
