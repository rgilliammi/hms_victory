// Wind sea and swell on three FFT patches, shared by the GPU and the ship.
// Spectra follow Horvath, "Empirical directional wave spectra for computer
// graphics" (2015): fetch-limited JONSWAP with Donelan-Banner spreading.
export const N = 256,
  // Each patch hands over to the next at its sixth harmonic, so no band
  // tiles visibly and none is counted twice.
  LS = [1500, 210, 20],
  CUT = [0, (12 * Math.PI) / 210, (12 * Math.PI) / 20, 39],
  G = 9.81
const NN = N * N
export const CH = [1.25, 1.15, 0.8]
let hs = 7
const rnd = () => {
    hs = (hs * 1664525 + 1013904223) >>> 0
    return hs / 4294967296
  },
  gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2831853 * rnd())
// One fixed pair of variates per bin. Wind changes only the amplitudes, so
// phases never jump.
const XI = Float32Array.from({ length: 3 * NN * 2 }, gauss)
// U in m/s and dir in radians. swell is its significant height in metres,
// swellLength its wavelength and swellDir its own heading. fetch in metres
// overrides the default below.
export const spec = { U: 7, dir: Math.atan2(0.57, 0.82), swell: 1, swellLength: 131, chop: 1 }
export const h0A = new Float32Array(3 * NN * 4),
  kA = new Float32Array(3 * NN * 4)
const amplitude = new Float32Array(3 * NN),
  goal = new Float32Array(3 * NN),
  rate = new Float32Array(3 * NN)
// Slope variance a renderer loses when it reads a patch at each mip level,
// nine levels per patch, and the total the spectrum represents. A texture mip
// averages the slopes of every wave shorter than its texels. Those slopes
// must return as roughness, or the distant sea turns into a mirror.
// The table holds the variance along the wind for every patch and level, then
// the variance across it. Wind waves are steeper along the wind.
export const LEVELS = 9
export const slopeTable = new Float32Array(2 * 3 * LEVELS)
export const seaSlope = { total: 0, upwind: 0, crosswind: 0 }
const BANDS = 64,
  bandOf = new Uint8Array(3 * NN),
  lost = new Float32Array(3 * LEVELS * BANDS),
  energy = new Float64Array(2 * 3 * BANDS)
{
  // Logarithmic bands from the longest wave of the long patch to the shortest.
  const low = Math.log((2 * Math.PI) / LS[0]),
    span = Math.log(CUT[3] * 1.5) - low,
    sinc = (x) => (x < 1e-6 ? 1 : Math.sin(x) / x)
  for (let c = 0; c < 3; c++) {
    for (let level = 0; level < LEVELS; level++)
      for (let b = 0; b < BANDS; b++) {
        // A box filter one mip texel wide, for a wave crossing it diagonally.
        const k = Math.exp(low + ((b + 0.5) / BANDS) * span),
          half = (k * (LS[c] / N) * 2 ** level) / (2 * Math.SQRT2)
        // The filter response ripples. A coarser level never loses less.
        const below = level ? lost[(c * LEVELS + level - 1) * BANDS + b] : 0
        lost[(c * LEVELS + level) * BANDS + b] = Math.max(below, 1 - sinc(half) ** 4)
      }
    const dk = (2 * Math.PI) / LS[c]
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = Math.hypot((i < N / 2 ? i : i - N) * dk, (j < N / 2 ? j : j - N) * dk)
        bandOf[c * NN + j * N + i] =
          k > 0 ? Math.min(BANDS - 1, Math.max(0, Math.floor(((Math.log(k) - low) / span) * BANDS))) : 0
      }
  }
}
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
      // Ripples answer the wind in seconds. The longest waves take most of a
      // minute. Real seas need hours. This is compressed for the viewer.
      rate[q] = 1 / Math.min(40, Math.max(1.5, 40 * (0.05 / Math.max(k, 1e-4)) ** 0.75))
    }
}
// A fetch that reproduces the probable wave heights of the Beaufort scale,
// limited to the fully developed sea for that wind.
export const fetchFor = (U) => Math.min(1650 * U * U, G * ((0.0469 * U ** 1.62) / (0.00222 * U)) ** 2)
const sech2 = (x) => {
  const e = Math.exp(-2 * Math.abs(x))
  return (4 * e) / ((1 + e) * (1 + e))
}
// Set the target amplitudes for the current wind and swell.
export function retarget() {
  const U = Math.max(1.5, spec.U),
    F = spec.fetch ?? fetchFor(U),
    wp = 22 * ((G * G) / (U * F)) ** (1 / 3),
    alpha = 0.076 * ((U * U) / (F * G)) ** 0.22,
    swellDir = spec.swellDir ?? spec.dir + 0.7,
    ws = Math.sqrt((G * 2 * Math.PI) / spec.swellLength)
  let swellSum = 0
  const swell = new Float32Array(3 * NN)
  for (let c = 0; c < 3; c++) {
    const dk = (2 * Math.PI) / LS[c]
    for (let i = 0; i < NN; i++) {
      const q = c * NN + i,
        kx = kA[q * 4],
        kz = kA[q * 4 + 1],
        k = Math.hypot(kx, kz)
      goal[q] = 0
      if (!(k > CUT[c] && k <= CUT[c + 1])) continue
      const w = Math.sqrt(G * k),
        toBins = (G / (2 * w) / k) * dk * dk,
        peak = (at, gamma) => {
          const sg = w < at ? 0.07 : 0.09
          return (
            Math.exp(-1.25 * (at / w) ** 4) * gamma ** Math.exp(-((w - at) ** 2) / (2 * sg * sg * at * at))
          )
        }
      // Wind sea.
      const x = w / wp,
        beta =
          x < 0.95
            ? 2.61 * x ** 1.3
            : x < 1.6
              ? 2.28 * x ** -1.3
              : 10 ** (-0.4 + 0.8393 * Math.exp(-0.567 * Math.log(x * x)))
      let th = Math.atan2(kz, kx) - spec.dir
      th -= 2 * Math.PI * Math.round(th / (2 * Math.PI))
      const D = (beta / (2 * Math.tanh(beta * Math.PI))) * sech2(beta * th)
      const sea =
        ((alpha * G * G) / w ** 5) * peak(wp, 3.3) * Math.exp(-k * k * 0.0001) * D * toBins * spec.chop ** 2
      // Swell: a narrow, long-crested train with its own heading.
      const half = Math.cos((Math.atan2(kz, kx) - swellDir) / 2)
      swell[q] = (peak(ws, 6) / w ** 5) * half ** 80 * toBins
      swellSum += swell[q]
      goal[q] = sea
    }
  }
  // Scale the discrete swell to its stated height, whatever the bin layout.
  const gain = swellSum > 0 ? (spec.swell / 4) ** 2 / swellSum : 0
  for (let q = 0; q < 3 * NN; q++) goal[q] = Math.sqrt((goal[q] + swell[q] * gain) / 2)
}
function write() {
  for (let c = 0; c < 3; c++)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const q = c * NN + j * N + i,
          m = c * NN + ((N - j) % N) * N + ((N - i) % N),
          a = amplitude[q] * 0.7071,
          b = amplitude[m] * 0.7071
        h0A[q * 4] = XI[q * 2] * a
        h0A[q * 4 + 1] = XI[q * 2 + 1] * a
        h0A[q * 4 + 2] = XI[m * 2] * b
        h0A[q * 4 + 3] = -XI[m * 2 + 1] * b
      }
  stamp = NaN
  let variance = 0
  energy.fill(0)
  const wx = Math.cos(spec.dir),
    wz = Math.sin(spec.dir)
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < NN; i++) {
      const q = c * NN + i,
        e = 2 * amplitude[q] * amplitude[q]
      if (!e) continue
      variance += e
      // Slope variance of this wave along the wind and across it.
      const along = (kA[q * 4] * wx + kA[q * 4 + 1] * wz) ** 2,
        all = kA[q * 4] ** 2 + kA[q * 4 + 1] ** 2
      energy[c * BANDS + bandOf[q]] += e * along
      energy[(3 + c) * BANDS + bandOf[q]] += e * (all - along)
    }
  seaSlope.upwind = seaSlope.crosswind = 0
  for (let axis = 0; axis < 2; axis++)
    for (let c = 0; c < 3; c++) {
      const from = (axis * 3 + c) * BANDS
      for (let level = 0; level < LEVELS; level++) {
        let sum = 0
        for (let b = 0; b < BANDS; b++) sum += energy[from + b] * lost[(c * LEVELS + level) * BANDS + b]
        slopeTable[(axis * 3 + c) * LEVELS + level] = sum
      }
      for (let b = 0; b < BANDS; b++) seaSlope[axis ? 'crosswind' : 'upwind'] += energy[from + b]
    }
  seaSlope.total = seaSlope.upwind + seaSlope.crosswind
  height.ceiling = 5 * Math.sqrt(variance) + 0.05
}
// Build an established sea at once. Tests, captures and the first frame use this.
export function spectrum() {
  retarget()
  amplitude.set(goal)
  write()
}
// Flat water for the tow study.
export function still() {
  amplitude.fill(0)
  goal.fill(0)
  write()
}
// Move each bin toward its target. Returns false once the sea has arrived.
export function relax(dt) {
  let moving = false
  for (let q = 0; q < 3 * NN; q++) {
    const d = goal[q] - amplitude[q]
    if (d === 0) continue
    if (Math.abs(d) < 1e-6) amplitude[q] = goal[q]
    else {
      amplitude[q] += d * (1 - Math.exp(-dt * rate[q]))
      moving = true
    }
  }
  write()
  return moving
}

// --- The ship's own copy of the sea.
// The whole long patch and the low band of the middle patch, down to waves
// 13 m long, are transformed on small grids ten times a second and blended in
// time. The hull averages shorter waves. Fields match the GPU displacement up
// to interpolation, with no readback.
const STEP = 0.1
const mirrors = [
  { c: 0, M: 128, limit: CUT[1] },
  { c: 1, M: 64, limit: (2 * Math.PI * 16) / LS[1] },
].map(({ c, M, limit }) => {
  const bins = []
  for (let sj = -M / 2 + 1; sj < M / 2; sj++)
    for (let si = -M / 2 + 1; si < M / 2; si++) {
      const q = c * NN + ((sj + N) % N) * N + ((si + N) % N),
        k = Math.hypot(kA[q * 4], kA[q * 4 + 1])
      if (k > CUT[c] && k <= Math.min(limit, CUT[c + 1])) bins.push(q, ((sj + M) % M) * M + ((si + M) % M))
    }
  const bits = Math.log2(M),
    reverse = Uint16Array.from({ length: M }, (_, i) => {
      let r = 0
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b)
      return r
    }),
    cos = Float64Array.from({ length: M / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / M)),
    sin = Float64Array.from({ length: M / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / M))
  return {
    c,
    M,
    L: LS[c],
    bins: Uint32Array.from(bins),
    reverse,
    cos,
    sin,
    // Two snapshots in time. Each holds h + i dx, then i dz, row major.
    slots: [0, 1].map(() => ({
      re: [new Float64Array(M * M), new Float64Array(M * M)],
      im: [new Float64Array(M * M), new Float64Array(M * M)],
    })),
    line: [new Float64Array(M), new Float64Array(M)],
  }
})
// Unnormalised inverse transform with e^{+ikx}, in place on one strided line.
function inverse(m, re, im, start, stride) {
  const { M, reverse, cos, sin } = m,
    [a, b] = m.line
  for (let i = 0; i < M; i++) {
    a[reverse[i]] = re[start + i * stride]
    b[reverse[i]] = im[start + i * stride]
  }
  for (let size = 2; size <= M; size *= 2) {
    const half = size / 2,
      step = M / size
    for (let i = 0; i < M; i += size)
      for (let j = 0; j < half; j++) {
        const wr = cos[j * step],
          wi = sin[j * step],
          p = i + j,
          q = p + half,
          xr = a[q] * wr - b[q] * wi,
          xi = a[q] * wi + b[q] * wr
        a[q] = a[p] - xr
        b[q] = b[p] - xi
        a[p] += xr
        b[p] += xi
      }
  }
  for (let i = 0; i < M; i++) {
    re[start + i * stride] = a[i]
    im[start + i * stride] = b[i]
  }
}
// Snapshot index held by each slot, the pair in use and the blend between them.
let stamp = NaN
const held = [NaN, NaN]
let early = 0,
  late = 1,
  blend = 0
function snapshot(slot, t) {
  let ceiling = 0
  for (const m of mirrors) {
    const { M, bins } = m,
      { re, im } = m.slots[slot]
    for (const f of [0, 1]) {
      re[f].fill(0)
      im[f].fill(0)
    }
    const hRe = re[0],
      hIm = im[0],
      zRe = re[1],
      zIm = im[1]
    for (let n = 0; n < bins.length; n += 2) {
      const q = bins[n] * 4,
        at = bins[n + 1],
        c = Math.cos(kA[q + 2] * t),
        s = Math.sin(kA[q + 2] * t),
        // H = h0(k) e^{-iwt} + conj(h0(-k)) e^{+iwt}
        hr = h0A[q] * c + h0A[q + 1] * s + h0A[q + 2] * c - h0A[q + 3] * s,
        hi = h0A[q + 1] * c - h0A[q] * s + h0A[q + 3] * c + h0A[q + 2] * s,
        nx = kA[q] * kA[q + 3],
        nz = kA[q + 1] * kA[q + 3]
      // H is Hermitian and H n is anti-Hermitian, so one transform returns
      // height in its real part and a displacement in its imaginary part.
      hRe[at] = hr * (1 + nx)
      hIm[at] = hi * (1 + nx)
      zRe[at] = hr * nz
      zIm[at] = hi * nz
    }
    for (const f of [0, 1]) {
      for (let row = 0; row < M; row++) inverse(m, re[f], im[f], row * M, 1)
      for (let col = 0; col < M; col++) inverse(m, re[f], im[f], col, M)
    }
    let top = 0
    for (let i = 0; i < M * M; i++) top = Math.max(top, Math.abs(hRe[i]))
    ceiling += top
  }
  return ceiling
}
function fields(t) {
  if (stamp === t) return
  if (Number.isNaN(stamp)) held.fill(NaN)
  stamp = t
  const index = Math.floor(t / STEP)
  blend = t / STEP - index
  let ceiling = 0
  early = held.indexOf(index)
  late = held.indexOf(index + 1)
  if (early < 0) {
    early = late === 0 ? 1 : 0
    held[early] = index
    ceiling = snapshot(early, index * STEP)
  }
  if (late < 0) {
    late = 1 - early
    held[late] = index + 1
    ceiling = snapshot(late, (index + 1) * STEP)
  }
  // Leave room for the surface between grid points.
  if (ceiling) height.ceiling = ceiling * 1.15 + 0.05
}
// Periodic Lanczos sample of one grid. The top octave of each mirrored band
// has only two to four points per wave, so a short kernel would flatten it.
const TAPS = 6
const lanczos = (x) => {
  if (x === 0) return 1
  const p = Math.PI * x
  return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p)
}
const wu = new Float64Array(TAPS),
  wv = new Float64Array(TAPS)
// The two displacements use the same coordinates, kernel and blend. Read
// them together on each iteration of the inverse surface map. Both FFT
// grids are powers of two, so wrapping also works for negative coordinates.
const displacement = new Float64Array(2)
function sample(m, x, z, flow) {
  const { M, L } = m,
    mask = M - 1,
    from = m.slots[early],
    to = m.slots[late],
    a = flow ? from.im[0] : from.re[0],
    b = flow ? to.im[0] : to.re[0],
    c = from.im[1],
    d = to.im[1],
    u = (x / L) * M,
    v = (z / L) * M,
    iu = Math.floor(u),
    iv = Math.floor(v)
  let su = 0,
    sv = 0
  for (let i = 0; i < TAPS; i++) {
    su += wu[i] = lanczos(u - iu - i + 2)
    sv += wv[i] = lanczos(v - iv - i + 2)
  }
  let sum = 0,
    across = 0
  for (let j = 0; j < TAPS; j++) {
    const row = ((iv + j - 2) & mask) * M
    let line = 0,
      side = 0
    for (let i = 0; i < TAPS; i++) {
      const at = row + ((iu + i - 2) & mask)
      line += wu[i] * (a[at] + (b[at] - a[at]) * blend)
      if (flow) side += wu[i] * (c[at] + (d[at] - c[at]) * blend)
    }
    sum += wv[j] * line
    across += wv[j] * side
  }
  if (flow) {
    flow[0] = sum / (su * sv)
    flow[1] = across / (su * sv)
  }
  return sum / (su * sv)
}
// Height of the drawn surface above a world point at simulation time t.
// The renderer moves water sideways, so first find the material point.
export function height(x, z, t) {
  fields(t)
  let X = x,
    Z = z
  for (let n = 0; n < 3; n++) {
    let dx = 0,
      dz = 0
    for (const m of mirrors) {
      sample(m, X, Z, displacement)
      dx += CH[m.c] * displacement[0]
      dz += CH[m.c] * displacement[1]
    }
    X = x + dx
    Z = z + dz
  }
  let h = 0
  for (const m of mirrors) h += sample(m, X, Z)
  return h
}
// Exact sum of the same bins, for tests.
export function heightExact(x, z, t) {
  const at = (X, Z) => {
    let h = 0,
      dx = 0,
      dz = 0
    for (const m of mirrors)
      for (let n = 0; n < m.bins.length; n += 2) {
        const q = m.bins[n] * 4,
          c = Math.cos(kA[q + 2] * t),
          s = Math.sin(kA[q + 2] * t),
          hr = h0A[q] * c + h0A[q + 1] * s + h0A[q + 2] * c - h0A[q + 3] * s,
          hi = h0A[q + 1] * c - h0A[q] * s + h0A[q + 3] * c + h0A[q + 2] * s,
          p = kA[q] * X + kA[q + 1] * Z,
          cp = Math.cos(p),
          sp = Math.sin(p),
          imag = hr * sp + hi * cp
        h += hr * cp - hi * sp
        dx += imag * kA[q] * kA[q + 3] * CH[m.c]
        dz += imag * kA[q + 1] * kA[q + 3] * CH[m.c]
      }
    return [h, dx, dz]
  }
  let X = x,
    Z = z
  for (let n = 0; n < 3; n++) {
    const [, dx, dz] = at(X, Z)
    X = x + dx
    Z = z + dz
  }
  return at(X, Z)[0]
}
height.ceiling = 0
