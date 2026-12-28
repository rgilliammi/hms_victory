// The air itself: Rayleigh, aerosol and ozone scattering over a round Earth, with multiple scattering
// (after Hillaire 2020). Worked on the CPU whenever the sun moves, so the sky, sunlight and haze always agree.
const Rg = 6360,
  Rt = 6460,
  RS = [5.802e-3, 13.558e-3, 33.1e-3],
  OZ = [0.65e-3, 1.881e-3, 0.085e-3],
  MS = 3.996e-3,
  ME = 4.44e-3,
  HR = 8,
  HM = 1.2
// Aerosol load as a multiple of the reference continental value, whose
// vertical optical depth is only 0.005. Sea air on a clear day is near 0.075.
// At this value the direct sun and the light from the sky match the measured
// fits in SERI TR-254-1703 between 15 and 40 degrees of sun.
export const SEA_AIR = 14
let haze = SEA_AIR
const TW = 256,
  TH = 48,
  Tl = new Float32Array(TW * TH * 3),
  MW = 32,
  MH = 12,
  Ml = new Float32Array(MW * MH * 3)
const top = (r, m) => {
    const d = r * r * (m * m - 1) + Rt * Rt
    return Math.max(0, -r * m + Math.sqrt(Math.max(0, d)))
  },
  ground = (r, m) => {
    const d = r * r * (m * m - 1) + Rg * Rg
    if (m >= 0 || d < 0) return -1
    const t = -r * m - Math.sqrt(d)
    return t >= 0 ? t : -1
  }
const med = (h) => {
  const a = Math.exp(-h / HR),
    b = Math.exp(-h / HM) * haze,
    o = Math.max(0, 1 - Math.abs(h - 25) / 15)
  return [a, b, o]
}
const hOf = (j) => {
    const u = j / (TH - 1)
    return u * u * 100
  },
  muOf = (i) => {
    const u = (i / (TW - 1)) * 2 - 1
    return Math.sign(u) * u * u
  }
function buildT() {
  for (let j = 0; j < TH; j++)
    for (let i = 0; i < TW; i++) {
      const r = Rg + Math.max(0.0005, hOf(j)),
        m = muOf(i),
        q = (j * TW + i) * 3
      if (ground(r, m) > 0) {
        Tl[q] = Tl[q + 1] = Tl[q + 2] = -60
        continue
      }
      const L = top(r, m),
        n = 48
      let a = 0,
        b = 0,
        o = 0
      for (let k = 0; k < n; k++) {
        const s0 = (k / n) ** 2,
          s1 = ((k + 1) / n) ** 2,
          t = (L * (s0 + s1)) / 2,
          dt = L * (s1 - s0),
          [x, y, z] = med(Math.sqrt(r * r + t * t + 2 * r * t * m) - Rg)
        a += x * dt
        b += y * dt
        o += z * dt
      }
      for (let c = 0; c < 3; c++) Tl[q + c] = -(a * RS[c] + b * ME + o * OZ[c])
    }
}
const out = [0, 0, 0]
export function trans(h, m, o = out) {
  // how much sunlight gets through, height in km, m = sine of elevation
  const v = Math.sqrt(Math.min(1, Math.max(0, h) / 100)) * (TH - 1),
    hz = -Math.sqrt(Math.max(0, 1 - (Rg / (Rg + Math.max(0, h))) ** 2)),
    soft = Math.min(1, Math.max(0, (m - hz + 0.0047) / 0.0094))
  if (!soft) {
    o[0] = o[1] = o[2] = 0
    return o
  }
  m = Math.max(m, hz + 0.0012)
  const u = ((Math.sign(m) * Math.sqrt(Math.abs(m)) + 1) / 2) * (TW - 1),
    i = Math.min(TW - 2, u | 0),
    j = Math.min(TH - 2, v | 0),
    fu = u - i,
    fv = v - j
  for (let c = 0; c < 3; c++) {
    const g = (a, b) => Tl[(b * TW + a) * 3 + c],
      lo = g(i, j) < -50 ? g(i + 1, j) : g(i, j) * (1 - fu) + g(i + 1, j) * fu,
      hi = g(i, j + 1) < -50 ? g(i + 1, j + 1) : g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu
    o[c] = Math.exp(lo * (1 - fv) + hi * fv) * soft
  }
  return o
}
function buildM() {
  const tr = [0, 0, 0]
  for (let j = 0; j < MH; j++)
    for (let i = 0; i < MW; i++) {
      const h = (j / (MH - 1)) ** 2 * 60 + 0.01,
        ms = (i / (MW - 1)) * 1.3 - 0.3,
        r = Rg + h,
        L = [0, 0, 0],
        F = [0, 0, 0],
        N = 6,
        sx = Math.sqrt(Math.max(0, 1 - ms * ms))
      for (let a = 0; a < N; a++)
        for (let b = 0; b < N; b++) {
          const mu = 1 - (2 * (a + 0.5)) / N,
            sn = Math.sqrt(1 - mu * mu),
            dx = sn * Math.cos(((b + 0.5) / N) * Math.PI),
            g = ground(r, mu),
            D = g > 0 ? g : top(r, mu),
            n = 18,
            T = [1, 1, 1]
          for (let k = 0; k < n; k++) {
            const s0 = (k / n) ** 1.6,
              s1 = ((k + 1) / n) ** 1.6,
              t = (D * (s0 + s1)) / 2,
              dt = D * (s1 - s0),
              rr = Math.sqrt(r * r + t * t + 2 * r * t * mu),
              hh = rr - Rg,
              [x, y, z] = med(hh)
            trans(hh, (r * ms + t * (mu * ms + dx * sx)) / rr, tr)
            for (let c = 0; c < 3; c++) {
              const sc = x * RS[c] + y * MS,
                ex = x * RS[c] + y * ME + z * OZ[c],
                st = Math.exp(-ex * dt),
                it = (1 - st) / Math.max(ex, 1e-9)
              L[c] += (T[c] * sc * it * tr[c]) / (4 * Math.PI)
              F[c] += T[c] * sc * it
              T[c] *= st
            }
          }
          if (g > 0) {
            trans(0, ms, tr)
            for (let c = 0; c < 3; c++) L[c] += (T[c] * tr[c] * Math.max(0, ms) * 0.06) / Math.PI
          }
        }
      for (let c = 0; c < 3; c++) Ml[(j * MW + i) * 3 + c] = L[c] / (N * N) / (1 - F[c] / (N * N))
    }
}
function multi(h, m, o) {
  const u = Math.min(1, Math.max(0, (m + 0.3) / 1.3)) * (MW - 1),
    v = Math.sqrt(Math.min(1, Math.max(0, h - 0.01) / 60)) * (MH - 1),
    i = Math.min(MW - 2, u | 0),
    j = Math.min(MH - 2, v | 0),
    a = u - i,
    b = v - j
  for (let c = 0; c < 3; c++) {
    const g = (x, y) => Ml[(y * MW + x) * 3 + c]
    o[c] = (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b
  }
  return o
}
// Aerosol phase function, Cornette and Shanks with g = 0.78.
export const aerosolPhase = (c) => {
  const g = 0.78,
    g2 = g * g
  return ((3 / (8 * Math.PI)) * (1 - g2) * (1 + c * c)) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * c, 1.5))
}
// Daylight at sea level for a sun elevation in degrees, per unit of sunlight
// outside the atmosphere: the direct beam, and the light from the whole sky
// falling on a level surface.
export function daylight(el) {
  setHaze(haze)
  const s = Math.sin((el * Math.PI) / 180),
    cs = Math.cos((el * Math.PI) / 180),
    A = new Float32Array(SW * SH * 4),
    B = new Float32Array(SW * SH * 4),
    sky = [0, 0, 0]
  skyMaps(s, A, B, [1, 1, 1])
  for (let j = 0; j < SH - 1; j++) {
    const e0 = ((j / (SH - 1)) ** 2 * Math.PI) / 2,
      e1 = (((j + 1) / (SH - 1)) ** 2 * Math.PI) / 2,
      em = (e0 + e1) / 2,
      solid = (Math.sin(e1) - Math.sin(e0)) * ((2 * Math.PI) / (SW - 1))
    for (let i = 0; i < SW - 1; i++) {
      const az = ((i + 0.5) / (SW - 1)) * Math.PI,
        p = aerosolPhase(Math.sin(em) * s + Math.cos(em) * cs * Math.cos(az)),
        q = (j * SW + i) * 4
      for (let c = 0; c < 3; c++) sky[c] += (A[q + c] + B[q + c] * p) * Math.sin(em) * solid
    }
  }
  return { sun: trans(0.02, s, [0, 0, 0]), sky }
}
export function setHaze(k) {
  if (k === haze && Tl[0]) return
  haze = k
  buildT()
  buildM()
}
export const SW = 40,
  SH = 80
// two maps over (angle from the sun's bearing, square root of elevation): molecular plus multiple scattering, and aerosol single scattering without its phase
export function skyMaps(sinSun, A, B, E) {
  const r = Rg + 0.02,
    tr = [0, 0, 0],
    mu2 = [0, 0, 0],
    cs = Math.sqrt(Math.max(0, 1 - sinSun * sinSun)),
    n = 24
  for (let j = 0; j < SH; j++) {
    const el = ((j / (SH - 1)) ** 2 * Math.PI) / 2,
      mu = Math.max(0.0008, Math.sin(el)),
      ce = Math.cos(el),
      D = top(r, mu)
    for (let i = 0; i < SW; i++) {
      const az = (i / (SW - 1)) * Math.PI,
        cg = mu * sinSun + ce * cs * Math.cos(az),
        pr = (3 / (16 * Math.PI)) * (1 + cg * cg),
        T = [1, 1, 1],
        L = [0, 0, 0],
        M = [0, 0, 0]
      for (let k = 0; k < n; k++) {
        const s0 = (k / n) ** 2,
          s1 = ((k + 1) / n) ** 2,
          t = (D * (s0 + s1)) / 2,
          dt = D * (s1 - s0),
          rr = Math.sqrt(r * r + t * t + 2 * r * t * mu),
          h = rr - Rg,
          m = (r * sinSun + t * cg) / rr,
          [x, y, z] = med(h)
        trans(h, m, tr)
        multi(h, m, mu2)
        for (let c = 0; c < 3; c++) {
          const R = x * RS[c],
            ex = R + y * ME + z * OZ[c],
            st = Math.exp(-ex * dt),
            w = (T[c] * (1 - st)) / Math.max(ex, 1e-9)
          L[c] += w * (R * pr * tr[c] + (R + y * MS) * mu2[c])
          M[c] += w * y * MS * tr[c]
          T[c] *= st
        }
      }
      const q = (j * SW + i) * 4
      for (let c = 0; c < 3; c++) {
        A[q + c] = L[c] * E[c]
        B[q + c] = M[c] * E[c]
      }
      A[q + 3] = B[q + 3] = 1
    }
  }
}
