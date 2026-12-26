import { squall } from './settings.js'
// Three-cascade FFT ocean computed on the GPU, with persistent whitecaps, a foam field for the wake and
// the same waves evaluated on the CPU so that the ship rides exactly what is drawn.
import * as THREE from 'three/webgpu'
import {
  Fn,
  If,
  uniform,
  instancedArray,
  instanceIndex,
  vec2,
  vec3,
  vec4,
  float,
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
  length,
  select,
  log2,
  texture,
  textureStore,
  attribute,
  varying,
  positionWorld,
  cameraPosition,
  step,
} from 'three/tsl'
import { S, skyColor, cloudShade } from './sky.js'
export const N = 256,
  LS = [397, 53, 9.1],
  CUT = [0, 0.62, 4.4, 60],
  G = 9.81
const NN = N * N,
  CH = [1.25, 1.15, 0.8]
export const W = {
  time: uniform(0),
  dt: uniform(0.016),
  ship: uniform(new THREE.Matrix4()),
  shipInv: uniform(new THREE.Matrix4()),
  speed: uniform(0),
  cut: uniform(0),
  section: uniform(0),
  inboard: uniform(0),
  center: uniform(new THREE.Vector2()),
  shift: uniform(new THREE.Vector2()),
  rs: uniform(1),
  rough: uniform(0.02),
  brk: uniform(0),
  sail: uniform(1),
  foamAmt: uniform(1),
  sheet: uniform(1),
}
const WR = 512,
  WS = 320 // wake map: texels, metres
let hs = 7
const rnd = () => {
    hs = (hs * 1664525 + 1013904223) >>> 0
    return hs / 4294967296
  },
  gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2831853 * rnd())
const XI = Float32Array.from({ length: 3 * NN * 2 }, gauss)
export const spec = { U: 7, dir: Math.atan2(0.57, 0.82), swell: 1, chop: 1 }
const h0A = new Float32Array(3 * NN * 4),
  kA = new Float32Array(3 * NN * 4),
  h0 = instancedArray(h0A, 'vec4'),
  kb = instancedArray(kA, 'vec4')
let revision = 0,
  lastSea = ''
let big = []
export function rebuild() {
  revision++
  ct = NaN // Swell changes invalidate cached harmonics even at a frozen simulation time.
  const U = Math.max(1.5, spec.U),
    wp = (0.87 * G) / U,
    re = new Float32Array(3 * NN * 2)
  for (let c = 0; c < 3; c++) {
    const dk = (2 * Math.PI) / LS[c]
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const kx = (i < N / 2 ? i : i - N) * dk,
          kz = (j < N / 2 ? j : j - N) * dk,
          k = Math.hypot(kx, kz),
          q = c * NN + j * N + i
        kA[q * 4] = kx
        kA[q * 4 + 1] = kz
        kA[q * 4 + 2] = Math.sqrt(G * k * (1 + (k * k) / 137000))
        kA[q * 4 + 3] = k > 0 ? 1 / k : 0
        let E = 0
        if (k > CUT[c] && k <= CUT[c + 1]) {
          const w = Math.sqrt(G * k),
            sg = w < wp ? 0.07 : 0.09,
            r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp)),
            Sw =
              ((0.0081 * G * G) / w ** 5) *
              Math.exp(-1.25 * (wp / w) ** 4) *
              1.7 ** r *
              Math.exp(-k * k * 0.0001),
            th = Math.atan2(kz, kx) - spec.dir,
            cs = Math.cos(th),
            p = Math.max(1, 5 / (1 + (w / wp - 1) * 1.6)),
            nrm = p > 3 ? 0.85 : 0.6366,
            D = cs > 0 ? nrm * cs ** (2 * p) + 0.012 : 0.012
          E = ((Sw * (G / (2 * w))) / k) * D * spec.chop ** 2
          const kd =
            Math.hypot(kx - 0.0532 * Math.cos(spec.dir + 0.7), kz - 0.0532 * Math.sin(spec.dir + 0.7)) /
            0.0125
          E += ((spec.swell ** 2 * 0.0565) / (Math.PI * 0.0125 ** 2)) * Math.exp(-kd * kd)
        }
        const a = Math.sqrt((E * dk * dk) / 2)
        re[q * 2] = XI[q * 2] * a * 0.7071
        re[q * 2 + 1] = XI[q * 2 + 1] * a * 0.7071
      }
  }
  const list = []
  for (let c = 0; c < 3; c++)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const q = c * NN + j * N + i,
          m = c * NN + ((N - j) % N) * N + ((N - i) % N)
        h0A[q * 4] = re[q * 2]
        h0A[q * 4 + 1] = re[q * 2 + 1]
        h0A[q * 4 + 2] = re[m * 2]
        h0A[q * 4 + 3] = -re[m * 2 + 1]
        if (c === 0) {
          const e = re[q * 2] ** 2 + re[q * 2 + 1] ** 2 + re[m * 2] ** 2 + re[m * 2 + 1] ** 2
          if (e > 1e-7) list.push([e, q])
        }
      }
  list.sort((a, b) => b[0] - a[0])
  big = list
    .slice(0, 260)
    .map(([, q]) => [
      kA[q * 4],
      kA[q * 4 + 1],
      kA[q * 4 + 2],
      h0A[q * 4],
      h0A[q * 4 + 1],
      h0A[q * 4 + 2],
      h0A[q * 4 + 3],
    ])
  h0.value.needsUpdate = true
  kb.value.needsUpdate = true
  W.rough.value = 0.012 + 0.0028 * U
  W.brk.value = Math.max(0, U - 7) * 0.03
}
let cache = null,
  ct = -1
export function height(x, z, t) {
  // surface height of the long waves at a point
  if (ct !== t) {
    cache = big.map((b) => {
      const c = Math.cos(b[2] * t),
        s = Math.sin(b[2] * t)
      return [
        b[0],
        b[1],
        b[3] * c - b[4] * s + b[5] * c + b[6] * s,
        b[3] * s + b[4] * c + b[6] * c - b[5] * s,
      ]
    })
    ct = t
  }
  let h = 0
  for (const b of cache) {
    const p = b[0] * x + b[1] * z
    h += b[2] * Math.cos(p) - b[3] * Math.sin(p)
  }
  return h
}
const A = instancedArray(6 * NN, 'vec4'),
  B = instancedArray(6 * NN, 'vec4'),
  foam = instancedArray(3 * NN, 'float')
const cm = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x))),
  ii = (v) => vec2(v.y.negate(), v.x)
const evolve = Fn(() => {
  const h = h0.element(instanceIndex),
    k = kb.element(instanceIndex),
    p = k.z.mul(W.time),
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
const stage = (src, dst, Ns, col) =>
  Fn(() => {
    const i = instanceIndex.mod(NN),
      f = instanceIndex.sub(i),
      x = i.mod(N),
      y = i.div(N),
      a = col ? y : x,
      o = col ? x : y
    const r = a.mod(2 * Ns),
      k = r.mod(Ns),
      j = a
        .div(2 * Ns)
        .mul(Ns)
        .add(k),
      at = (v) => (col ? f.add(v.mul(N)).add(o) : f.add(o.mul(N)).add(v))
    const u = src.element(at(j)),
      v = src.element(at(j.add(N / 2))),
      th = float(r).mul(Math.PI / Ns),
      w = vec2(cos(th), sin(th))
    dst.element(instanceIndex).assign(u.add(vec4(cm(v.xy, w), cm(v.zw, w))))
  })().compute(6 * NN)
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
        F.mul(exp(W.dt.mul(c === 0 ? -0.35 : c === 1 ? -0.75 : -2))),
        clamp(float([0.62, 0.47, 0.3][c]).add(W.brk).sub(J).mul(2.6), 0, 1)
      )
      F.assign(nf)
      const uv = uvec2(instanceIndex.mod(N), instanceIndex.div(N))
      textureStore(disp[c], uv, vec4(p.y.mul(l), p.x, p.z.mul(l), nf)).toWriteOnly()
      textureStore(der[c], uv, vec4(p.w.div(max(jx, 0.35)), q.x.div(max(jz, 0.35)), nf, 1)).toWriteOnly()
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
const wetBeam = (x, y) => {
  const fitted = texture(
    offsets,
    vec2(x.add(30).mul(4).add(0.5).div(241), y.add(7.75).mul(8).add(0.5).div(67))
  ).level(0).r
  return mix(fitted, halfB(x, y), max(smoothstep(0.25, 0.84, y), smoothstep(26, 29, abs(x))))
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
// --- wake foam, in a window that follows the ship
const wA = instancedArray(WR * WR, 'float'),
  wB = instancedArray(WR * WR, 'float')
export const wakeT = stx(WR)
wakeT.wrapS = wakeT.wrapT = THREE.ClampToEdgeWrapping
wakeT.generateMipmaps = false
wakeT.minFilter = THREE.LinearFilter
let wakePass, noise
export function initWake(noiseTex) {
  noise = noiseTex
  const mk = (src, dst) =>
    Fn(() => {
      const x = int(instanceIndex.mod(WR)),
        y = int(instanceIndex.div(WR)),
        sx = x.add(int(W.shift.x)),
        sy = y.add(int(W.shift.y)),
        ok = sx
          .greaterThan(0)
          .and(sx.lessThan(WR - 1))
          .and(sy.greaterThan(0))
          .and(sy.lessThan(WR - 1))
      const g = (a, b) => src.element(uint(sy.add(b).mul(WR).add(sx.add(a)))),
        v = float(0).toVar()
      If(ok, () => {
        v.assign(
          g(0, 0)
            .mul(0.9)
            .add(g(1, 0).add(g(-1, 0)).add(g(0, 1)).add(g(0, -1)).mul(0.025))
        )
      })
      v.mulAssign(exp(W.dt.mul(-0.055)))
      const wp = vec2(float(x), float(y)).add(0.5).div(WR).sub(0.5).mul(WS).add(W.center),
        l = W.shipInv.mul(vec4(wp.x, 0, wp.y, 1)).xyz
      const b = wetBeam(l.x, l.y),
        az = abs(l.z),
        dd = az.sub(b),
        sp = clamp(W.speed.div(4), 0, 1.6),
        n = texture(noise, wp.mul(0.09).add(vec2(W.time.mul(0.21), 0))).level(0)
      const inX = step(-31, l.x).mul(step(l.x, 28.8)),
        bow = smoothstep(10, 27, l.x),
        edge = exp(dd.mul(dd).mul(-1.1)).mul(inX).mul(bow.mul(1.5).add(0.3)),
        arm = az.sub(l.x.oneMinus().add(26).mul(0.33)),
        crest = exp(arm.mul(arm).mul(-0.3))
          .mul(smoothstep(27, 22, l.x))
          .mul(smoothstep(4, 22, l.x)),
        stern = exp(l.x.add(30.5).pow(2).mul(-0.22))
          .mul(smoothstep(6.2, 1, az))
          .mul(1.25)
      const src_ = edge
        .add(crest.mul(0.8))
        .add(stern)
        .mul(sp)
        .mul(smoothstep(0.38, 0.75, n.x.mul(0.6).add(n.y.mul(0.5))))
      v.assign(min(max(v, src_.mul(0.95)), 1))
      dst.element(instanceIndex).assign(v)
      textureStore(wakeT, uvec2(uint(x), uint(y)), vec4(v, 0, 0, 1)).toWriteOnly()
    })().compute(WR * WR)
  wakePass = [mk(wA, wB), mk(wB, wA)]
}
let tick = 0
const cx = { x: 0, z: 0, init: false }
export function compute(renderer, ship, dt) {
  const tx = WS / WR,
    nx = Math.round(ship.x / tx) * tx,
    nz = Math.round(ship.z / tx) * tx
  if (!cx.init) {
    cx.x = nx
    cx.z = nz
    cx.init = true
  }
  // Reuse both FFT displacement and ping-pong foam while the sea is stationary.
  const key = dt
    ? ''
    : [revision, nx, nz, W.speed.value, W.foamAmt.value, W.time.value, ...W.ship.value.elements].join(',')
  if (!dt && key === lastSea) return false
  lastSea = key
  W.shift.value.set(Math.round((nx - cx.x) / tx), Math.round((nz - cx.z) / tx))
  cx.x = nx
  cx.z = nz
  W.center.value.set(nx, nz)
  W.dt.value = dt
  renderer.compute(passes)
  renderer.compute(wakePass[tick++ & 1])
  return true
}
export const bowWave = Fn(([l]) => {
  // the sea the hull pushes up, in ship coordinates
  const az = abs(l.z),
    u = W.speed,
    a = clamp(u.mul(u).mul(0.05), 0, 1.25),
    arm = az.sub(float(27).sub(l.x).mul(0.33)),
    d = max(float(27).sub(l.x), 0),
    v = exp(arm.mul(arm).mul(-0.17))
      .mul(exp(d.mul(-0.028)))
      .mul(smoothstep(29, 25, l.x))
  const k = float(G).div(max(u.mul(u), 3)),
    tr = cos(k.mul(l.x.sub(26)))
      .mul(exp(az.mul(az).mul(-0.006)))
      .mul(smoothstep(30, 20, l.x))
      .mul(exp(d.mul(-0.011)))
  return a.mul(v.mul(squall ? 1.06 : 0.85).add(tr.mul(0.32)))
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
export function makeOcean() {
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
  const D = Fn(() => {
    const d = vec3(0).toVar()
    LS.forEach((L, c) =>
      d.addAssign(texture(disp[c], base.div(L).add(0.5 / N)).level(clamp(log2(sp.div(L / N)), 0, 8)).xyz)
    )
    const l = W.shipInv.mul(vec4(base.x, 0, base.y, 1)).xyz
    d.y.addAssign(bowWave(l))
    return d
  })()
  const dv = D.toVar()
  // In the educational section the sea forms the ground beneath
  // the exposed keel. Keep the real wave field and sky reflections.
  m.positionNode = vec3(base.x, W.section.mul(-8.35), base.y).add(dv)
  const hh = varying(dv.y, 'vHt')
  const wuv = positionWorld.xz.sub(W.center).div(WS).add(0.5),
    loc = W.shipInv.mul(vec4(positionWorld, 1)).xyz
  m.maskNode = Fn(() => {
    const b = wetBeam(loc.x, loc.y),
      inside = loc.x
        .greaterThan(-29.5)
        .and(loc.x.lessThan(27.7))
        .and(abs(loc.z).lessThan(b.sub(0.035).add(W.inboard.mul(0.31))))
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
      fo = float(0).toVar()
    LS.forEach((L, c) => {
      const t = texture(der[c], vb.div(L).add(0.5 / N))
      s.addAssign(t.xy)
      fo.addAssign(t.z.mul([0.95, 0.75, 0.25][c]))
    })
    const L0 = W.shipInv.mul(vec4(vb.x, 0, vb.y, 1)).xyz,
      e = 0.6,
      b0 = bowWave(L0),
      bx = bowWave(L0.add(vec3(e, 0, 0)))
        .sub(b0)
        .div(e),
      bz = bowWave(L0.add(vec3(0, 0, e)))
        .sub(b0)
        .div(e),
      gw = W.ship.mul(vec4(bx, 0, bz, 0))
    s.addAssign(gw.xz)
    // Fine moving capillary ripples fade before they become subpixel glitter.
    const micro = texture(noise, vb.mul(0.46).add(vec2(W.time.mul(0.046), W.time.mul(-0.061)))).xy.sub(0.5)
    s.addAssign(
      micro
        .mul(0.069)
        .mul(smoothstep(72, 8, dist))
        .mul(W.foamAmt)
    )
    const Nn = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(),
      nv = max(dot(Nn, V), 0.03),
      sig = W.rough.add(smoothstep(15, 1500, dist).mul(0.125)).toVar()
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
    const sky = skyColor(r, sig.mul(26).add(1.5)).toVar()
    // the ship's own image in the water: hull bands and a pyramid of canvas, met by the mirrored ray
    const lo = loc,
      lr_ = W.shipInv.mul(vec4(r, 0)).xyz,
      lr = vec3(lr_.xy, select(abs(lr_.z).lessThan(0.002), float(0.002), lr_.z)),
      side = select(lo.z.greaterThan(0), float(1), float(-1)),
      th = side.mul(6.6).sub(lo.z).div(lr.z),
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
        mix(vec3(0.02), vec3(0.46, 0.25, 0.07), band).mul(amb.add(S.sunCol.mul(lit).mul(0.3))),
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
      mix(sky, vec3(0.62, 0.55, 0.42).mul(amb.add(S.sunCol.mul(lit.mul(0.22).add(0.05)))), sailIn.mul(0.5))
    )
    // light coming back out of the water
    const deep = vec3(0.003, 0.021, 0.038),
      teal = vec3(0.01, 0.088, 0.098),
      sh = cloudShade(positionWorld.xz.sub(W.ship.mul(vec4(0, 0, 0, 1)).xz)).toVar(),
      sunC = S.sunCol.mul(sh).toVar(),
      sunK = sunC.mul(max(S.light.y, 0)),
      body = deep.mul(amb.mul(2.6).add(sunK.mul(0.42))).toVar()
    const back = pow(max(dot(V, normalize(S.light.negate().mul(vec3(1, 0.15, 1)))), 0), 3),
      lift = clamp(hh.add(0.35), 0, 2.6)
    body.addAssign(
      teal.mul(sunC).mul(lift.mul(back.mul(0.36).add(0.045)).mul(nv.oneMinus().mul(0.6).add(0.4)))
    )
    body.addAssign(teal.mul(amb).mul(lift).mul(0.13))
    // sun on the facets
    const H = normalize(S.light.add(V)),
      nh = max(dot(Nn, H), 0),
      a2 = sig.add(0.006).mul(sig.add(0.006)).mul(1.6),
      dn = nh.mul(nh).mul(a2.sub(1)).add(1),
      spc = a2.div(dn.mul(dn).mul(Math.PI)),
      vh_ = max(dot(V, H), 0),
      Fs = float(0.02).add(pow(vh_.oneMinus(), 5).mul(0.98)),
      glit = sunC.mul(min(spc.mul(Fs).mul(0.47), 36)).mul(smoothstep(-0.01, 0.06, S.light.y))
    const c = mix(body, sky, F).add(glit).toVar()
    // foam: whitecaps, wake, wash along the planking
    const wk = select(
        abs(wuv.x.sub(0.5))
          .lessThan(0.49)
          .and(abs(wuv.y.sub(0.5)).lessThan(0.49)),
        texture(wakeT, wuv).level(0).r,
        float(0)
      ),
      n1 = texture(noise, vb.mul(0.13)),
      n2 = texture(
        noise,
        vb
          .mul(0.61)
          .add(n1.xy.mul(0.12))
          .add(vec2(W.time.mul(0.081), W.time.mul(-0.048)))
      ),
      lace = n2.y.mul(0.62).add(n1.x.mul(0.25)).add(n2.x.mul(0.13))
    // Diverging shoulders and a broken trail of entrained air. Both die
    // away as speed drops. Sample the same moving noise as the foam field.
    let breakers = float(0)
    {
      const aft = max(loc.x.negate().sub(24), 0),
        lateral = abs(loc.z)
      const width = aft.mul(0.135).add(3.5)
      const ripple = n1.r.sub(0.5).mul(3.1).add(n2.b.sub(0.5).mul(1.6))
      const churn = lateral.add(ripple).div(width)
      const tail = exp(churn.mul(churn).negate())
        .mul(exp(aft.mul(-0.018)))
        .mul(smoothstep(-22, -32, loc.x))
      const run = max(loc.x.negate().add(27), 0)
      const shoulder = lateral.sub(run.mul(0.33)).add(ripple).div(run.mul(0.039).add(0.9))
      const crest = exp(shoulder.mul(shoulder).negate())
        .mul(exp(run.mul(-0.025)))
        .mul(smoothstep(28, 23, loc.x))
      breakers = tail
        .mul(1.05)
        .add(crest.mul(1.35))
        .mul(smoothstep(0.2, 3.4, W.speed))
        .mul(n2.r.mul(0.72).add(0.52))
    }
    const ed = abs(loc.z).sub(wetBeam(loc.x, loc.y)),
      wash = exp(max(ed, 0).mul(-2.2))
        .mul(smoothstep(0.04, 0.37, ed))
        .mul(smoothstep(0.3, 3, W.speed))
        .mul(step(-30.5, loc.x))
        .mul(step(loc.x, 28.6))
        .mul(squall ? 0.91 : 0.62),
      ff = clamp(
        fo
          .mul(W.foamAmt)
          .mul(squall ? 1.42 : 1)
          .add(wk.mul(squall ? 1.95 : 1.25))
          .add(wash)
          .add(breakers.mul(squall ? 1 : 0.58))
          .mul(
            mix(1, smoothstep(-0.025, 0.18, ed), smoothstep(-31, -28, loc.x).mul(smoothstep(29, 26, loc.x)))
          ),
        0,
        1.6
      ),
      cov = smoothstep(ff.oneMinus().sub(0.1), ff.oneMinus().add(0.3), lace).mul(smoothstep(0.03, 0.25, ff)),
      bub = clamp(ff.mul(0.32), 0, 0.4)
    c.addAssign(
      teal
        .mul(amb.add(sunK.mul(0.3)))
        .mul(bub)
        .mul(1.6)
    )
    c.assign(
      mix(
        c,
        vec3(0.8, 0.85, 0.87).mul(amb.mul(1.05).add(sunC.mul(max(dot(Nn, S.light), 0).mul(0.24)))),
        cov
          .mul(0.86)
          .mul(mix(1, smoothstep(0.08, 0.68, n2.z.mul(0.73).add(n1.r.mul(0.44))), exp(dist.mul(-0.019))))
          .mul(exp(dist.mul(-0.00035)))
      )
    )
    const vd = V.negate(),
      hz = exp(dist.div(6100).pow(2).mul(-1)).oneMinus()
    return mix(
      c,
      skyColor(vec3(vd.x, 0.006, vd.z), 3),
      clamp(hz.add(smoothstep(300, 9000, dist).mul(0.18)), 0, 1)
    )
  })()
  // Three bounded grid resources share the same shader, wave textures and uniforms.
  // The exponential ring spacing concentrates vertices around the observer.
  const levels = [
      [164, 264],
      [300, 456],
      [480, 720],
    ],
    cache = []
  const o = new THREE.Mesh(new THREE.BufferGeometry(), m)
  o.frustumCulled = false
  o.renderOrder = 1
  o.name = 'Sea'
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
