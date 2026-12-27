export const N = 256,
  LS = [397, 53, 9.1],
  CUT = [0, 0.62, 4.4, 60],
  G = 9.81
const NN = N * N
export const CH = [1.25, 1.15, 0.8]
let hs = 7
const rnd = () => {
    hs = (hs * 1664525 + 1013904223) >>> 0
    return hs / 4294967296
  },
  gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2831853 * rnd())
const XI = Float32Array.from({ length: 3 * NN * 2 }, gauss)
export const spec = { U: 7, dir: Math.atan2(0.57, 0.82), swell: 1, chop: 1 }
export const h0A = new Float32Array(3 * NN * 4),
  kA = new Float32Array(3 * NN * 4)
let big = []
export function spectrum() {
  ct = NaN // Swell changes invalidate cached harmonics even at a frozen simulation time.
  const U = Math.max(1.5, spec.U),
    // Limited fetch in the viewer. A gale preset should not instantly
    // create a fully developed open-ocean sea. Retain wind for short chop.
    fetchSpeed = U <= 9 ? U : 9 + 4.5 * Math.tanh((U - 9) / 4.5),
    wp = (0.87 * G) / fetchSpeed,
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
          E =
            ((Sw * (G / (2 * w))) / k) *
            D *
            spec.chop ** 2 *
            (1 + Math.min(0.53, Math.max(0, U - 3) * 0.078) * Math.min(1, k * 1.65))
          const kd =
            Math.hypot(kx - 0.048 * Math.cos(spec.dir + 0.7), kz - 0.048 * Math.sin(spec.dir + 0.7)) / 0.0125
          E += ((spec.swell ** 2 * 0.067) / (Math.PI * 0.0125 ** 2)) * Math.exp(-kd * kd)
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
        if (c === 0 && q < m) {
          const e = re[q * 2] ** 2 + re[q * 2 + 1] ** 2 + re[m * 2] ** 2 + re[m * 2 + 1] ** 2
          if (e > 1e-7) list.push([e, q])
        }
      }
  list.sort((a, b) => b[0] - a[0])
  big = list
    .slice(0, 130)
    .map(([, q]) => [
      kA[q * 4],
      kA[q * 4 + 1],
      kA[q * 4 + 2],
      h0A[q * 4],
      h0A[q * 4 + 1],
      h0A[q * 4 + 2],
      h0A[q * 4 + 3],
      CH[0] * kA[q * 4 + 3],
    ])
  cache = new Float64Array(big.length * 6)
  height.ceiling = big.reduce((sum, b) => sum + 2 * (Math.hypot(b[3], b[4]) + Math.hypot(b[5], b[6])), 0)
}
let cache = new Float64Array(0),
  ct = NaN
// The inverse FFT uses +kx, so a downwind travelling component has -wt.
// Keep one of each conjugate pair and precompute time terms once per step.
export function height(x, z, t) {
  if (ct !== t) {
    let i = 0
    for (const b of big) {
      const c = 2 * Math.cos(b[2] * t),
        s = -2 * Math.sin(b[2] * t),
        l = b[7]
      cache[i++] = b[0]
      cache[i++] = b[1]
      cache[i++] = b[3] * c - b[4] * s + b[5] * c + b[6] * s
      cache[i++] = b[3] * s + b[4] * c + b[6] * c - b[5] * s
      cache[i++] = l * b[0]
      cache[i++] = l * b[1]
    }
    ct = t
  }
  // Invert the renderer's horizontal displacement once, then recover
  // height at the material point. Short ripples contribute little buoyancy.
  let X = x,
    Z = z,
    h = 0
  for (let n = 0; n < 2; n++) {
    h = 0
    let dx = 0,
      dz = 0
    for (let i = 0; i < cache.length; i += 6) {
      const p = cache[i] * X + cache[i + 1] * Z,
        c = Math.cos(p),
        s = Math.sin(p)
      if (n) h += cache[i + 2] * c - cache[i + 3] * s
      else {
        const a = cache[i + 2] * s + cache[i + 3] * c
        dx += a * cache[i + 4]
        dz += a * cache[i + 5]
      }
    }
    X = x + dx
    Z = z + dz
  }
  return h
}
