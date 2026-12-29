import { acoustics } from './soundscape.js'
import { bubbles, washRate } from './wash.js'

// Start the device in the user gesture. Mix the extra spray layer into
// the opening fade as soon as its grains are ready. A blocked module
// worker should still yield between small batches on the main thread.
export async function prepareWash(
  make = () => new Worker(new URL('./washWorker.js', import.meta.url), { type: 'module' })
) {
  let worker, timer
  try {
    worker = make()
    return await new Promise((resolve, reject) => {
      timer = setTimeout(reject, 5000)
      worker.onmessage = ({ data }) => resolve(data)
      worker.onmessageerror = worker.onerror = (e) => {
        e.preventDefault()
        reject()
      }
    })
  } catch {
    return bubbles(() => new Promise((done) => setTimeout(done, 0)))
  } finally {
    clearTimeout(timer)
    worker?.terminate()
  }
}

// Sound-generated ship ambience and the existing interactive effects share one master bus.
export class Sound {
  constructor() {
    this.on = false
    this.vol = 0.8
    this.levels = { wind: 1, sea: 1, effects: 1 }
    this.voices = 0
    this.limit = 48
  }
  level(key, value) {
    this.levels[key] = value
    this.bus?.[key].gain.setTargetAtTime(value, this.ctx.currentTime, 0.035)
  }
  voice(node) {
    this.voices++
    node.onended = () => {
      this.voices--
    }
    return node
  }
  pause(value) {
    this.paused = value
    if (value) this.ctx?.suspend()
    else if (this.on) this.ctx?.resume()
  }
  handle(name, impact = 0.38) {
    if (!this.on || impact < 0.1) return
    const metal = /cup|glass|rule|dividers|ink|sextant|bottle/i.test(name)
    const gain = Math.min(0.13, impact * 0.068)
    this.burst({ f: metal ? 1800 : 730, v: gain, d: 0.11, wet: 0.13 })
    if (metal) this.tone(1240 + Math.random() * 100, 0.21, gain * 0.48, { wet: 0.18 })
    else this.tone(132, 0.09, gain, { to: 83 })
  }
  start() {
    if (this.ctx) {
      if (!this.paused) this.ctx.resume().catch(() => {})
      this.on = true
      return
    }
    const c = (this.ctx = new AudioContext()),
      M = (this.master = c.createGain()),
      k = c.createDynamicsCompressor()
    this.bus = {}
    for (const [key, value] of Object.entries(this.levels)) {
      const bus = c.createGain()
      bus.gain.value = value
      bus.connect(M)
      this.bus[key] = bus
    }
    if (this.paused) c.suspend()
    const recover = () => {
      if (this.on && !this.paused && !document.hidden && ['interrupted', 'suspended'].includes(c.state))
        c.resume().catch(() => {})
    }
    document.addEventListener('visibilitychange', recover)
    document.addEventListener('pointerdown', recover)
    document.addEventListener('keydown', recover)
    M.gain.value = 0
    k.threshold.value = -16
    k.ratio.value = 5
    M.connect(k).connect(c.destination)
    M.gain.linearRampToValueAtTime(this.vol, c.currentTime + 2.5)
    this.on = true
    const noise = (sec, brown) => {
      const b = c.createBuffer(2, c.sampleRate * sec, c.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch)
        let l = 0
        for (let i = 0; i < d.length; i++) {
          const w = Math.random() * 2 - 1
          if (brown) {
            l = (l + 0.02 * w) / 1.02
            d[i] = l * 3.5
          } else d[i] = w
        }
        const f = (c.sampleRate * 0.2) | 0
        for (let i = 0; i < f; i++) d[i] = (d[i] * i) / f + d[d.length - f + i] * (1 - i / f)
      }
      return b
    }
    this.white = noise(4)
    this.brown = noise(7, true)
    const rv = (this.rev = c.createConvolver()),
      ir = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / c.sampleRate) * 2.1)
    }
    rv.buffer = ir
    const rg = c.createGain()
    rg.gain.value = 0.32
    rv.connect(rg).connect(this.bus.effects)
    const loop = (buf, type, f, q, rate = 1, channel = 'sea') => {
      const s = c.createBufferSource()
      s.buffer = buf
      s.loop = true
      s.playbackRate.value = rate
      const b = c.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      const g = c.createGain()
      g.gain.value = 0
      const pan = c.createStereoPanner()
      s.connect(b).connect(g).connect(pan).connect(this.bus[channel])
      s.start(0, Math.random() * 3)
      return { b, g, pan }
    }
    // Independent rates prevent phase locking. No unfiltered noise reaches the master.
    const bed = (f, q, rate, bus = 'wind') => loop(this.brown, 'bandpass', f, q, rate, bus)
    this.L = {
      wind: bed(420, 0.76, 0.83),
      gust: bed(1100, 0.64, 1.37),
      wire: bed(650, 7, 0.97),
      canvas: bed(170, 1.42, 1.69),
      wash: bed(420, 0.85, 1.15, 'sea'),
      foam: bed(1480, 0.61, 2.54, 'sea'),
      bow: bed(680, 0.55, 1.86, 'sea'),
      wake: bed(910, 0.88, 1.13, 'sea'),
      bilge: bed(95, 1.04, 0.57, 'sea'),
      fire: bed(1200, 0.48, 2.2, 'effects'),
    }
    prepareWash()
      .then((channels) => {
        const spray = c.createBuffer(2, channels[0].length, washRate)
        channels.forEach((data, i) => spray.copyToChannel(data, i))
        this.L.spray = loop(spray, 'lowpass', 3200, 0.78, 0.89, 'sea')
      })
      .catch((e) => console.warn('Spray ambience unavailable', e))
    fetch(new URL('./materials/salute.wav', import.meta.url))
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .then((b) => (this.report = b))
      .catch(console.warn)
    fetch(new URL('./materials/underway.wav', import.meta.url))
      .then((r) => r.arrayBuffer())
      .then((data) => c.decodeAudioData(data))
      .then((buffer) => {
        this.L.hull = loop(buffer, 'lowpass', 3200, 0.52)
      })
      .catch((e) => console.warn('Hull ambience unavailable', e))
    this.next = { fire: 0.1, block: 2, glass: 4, creak: 1, flap: 1, gull: 6, slap: 2 }
  }
  stop() {
    this.on = false
    this.ctx?.suspend()
  }
  volume(v) {
    this.vol = v
    if (this.ctx)
      this.master.gain
        .cancelScheduledValues(this.ctx.currentTime)
        .setTargetAtTime(v, this.ctx.currentTime, 0.1)
  }
  out(pan = 0, wet = 0.3, channel = 'effects') {
    const c = this.ctx,
      g = c.createGain(),
      p = c.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    g.connect(p)
    p.connect(this.bus[channel])
    if (wet && channel === 'effects') {
      const w = c.createGain()
      w.gain.value = wet
      p.connect(w).connect(this.rev)
    }
    return g
  }
  env(g, a, d, v, t) {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v, t + a)
    g.gain.exponentialRampToValueAtTime(1e-4, t + a + d)
  }
  burst({
    f = 800,
    q = 1,
    type = 'bandpass',
    a = 0.005,
    d = 0.2,
    v = 0.3,
    pan = 0,
    wet = 0.3,
    to,
    rate = 1,
    delay = 0,
    buf,
    channel = 'effects',
  }) {
    if (!this.on || this.paused || this.voices >= this.limit) return
    const c = this.ctx,
      t = c.currentTime + delay,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = this.out(pan, wet, channel)
    s.buffer = buf ?? this.white
    s.playbackRate.value = rate
    b.type = type
    b.frequency.setValueAtTime(f, t)
    if (to) b.frequency.exponentialRampToValueAtTime(to, t + a + d)
    b.Q.value = q
    this.env(g, a, d, v, t)
    s.connect(b).connect(g)
    this.voice(s).start(t, Math.random() * 2)
    s.stop(t + a + d + 0.1)
  }
  tone(f, d, v, { type = 'sine', to, pan = 0, wet = 0.3, a = 0.003, delay = 0 } = {}) {
    if (!this.on || this.paused || this.voices >= this.limit) return
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      g = this.out(pan, wet)
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d)
    this.env(g, a, d, v, t)
    o.connect(g)
    this.voice(o).start(t)
    o.stop(t + a + d + 0.1)
  }
  bell(n = 1) {
    this.describe?.('Ship’s bell')
    for (let i = 0; i < n; i++) {
      const dl = Math.floor(i / 2) * 1.35 + (i % 2) * 0.42
      for (const [r, v, d] of [
        [1, 0.3, 3.6],
        [2.0, 0.16, 2.4],
        [2.42, 0.15, 1.9],
        [3.01, 0.1, 1.3],
        [4.15, 0.07, 0.8],
        [5.6, 0.05, 0.4],
      ])
        this.tone(742 * r, d, v, { wet: 0.5, delay: dl })
      this.burst({ f: 4200, d: 0.03, v: 0.18, delay: dl })
    }
  }
  gun(dist, pan, big = 1) {
    if (this.lastReport === undefined || performance.now() - this.lastReport > 950) {
      this.describe?.(pan < -0.2 ? 'Cannon fire · left' : pan > 0.2 ? 'Cannon fire · right' : 'Cannon fire')
      this.lastReport = performance.now()
    }
    if (!this.on || this.paused) return
    const time = this.ctx.currentTime
    const rapid = time - (this.lastShot ?? -5) < 0.18
    this.lastShot = time
    const delay = dist / 343,
      near = Math.min(1, 42 / (dist + 12)),
      mass = near * big
    // Reserve headroom for reports during a rolling discharge. Low end persists
    // across adjacent guns instead of restarting every layer on each muzzle.
    if (time - (this.lastBoom ?? -2) > 0.19) {
      this.lastBoom = time
      this.tone(116, 0.83, 0.48 * mass, { to: 37, pan: pan * 0.42, a: 0.006, delay, wet: 0.08 })
      this.burst({
        buf: this.brown,
        type: 'lowpass',
        f: 390,
        to: 62,
        q: 1.2,
        d: 1.38,
        v: 1.38 * mass,
        pan,
        delay,
        wet: 0.12,
      })
      if (dist < 24)
        this.burst({ buf: this.brown, f: 172, q: 2, d: 0.58, v: 0.78 * mass, pan, delay: delay + 0.125 })
    }
    if (!this.report) {
      this.burst({ f: 940, to: 88, d: 0.38, v: mass, pan, delay })
      return
    }
    if (this.voices >= this.limit + 12) return
    const c = this.ctx,
      source = c.createBufferSource(),
      output = this.out(pan, 0.055),
      filter = c.createBiquadFilter()
    filter.frequency.value = 12200 / (1 + dist * 0.014)
    source.buffer = this.report
    source.playbackRate.value = (0.84 - 0.11 * (big - 1)) * (0.96 + 0.08 * Math.random())
    const start = time + delay,
      peak = (rapid ? 1.17 : 1.86) * Math.sqrt(mass)
    output.gain.setValueAtTime(peak, start)
    output.gain.setValueAtTime(peak, start + 0.43)
    output.gain.exponentialRampToValueAtTime(0.0001, start + 1.65)
    source.connect(filter).connect(output)
    this.voice(source).start(start)
    source.stop(start + 1.7)
  }
  splash(dist, pan) {
    if (!this.on || this.paused || dist > 135) return
    const time = this.ctx.currentTime
    if (time - (this.lastSpray ?? -1) < 0.28) return
    this.lastSpray = time
    this.burst({
      buf: this.brown,
      type: 'lowpass',
      f: 730,
      to: 138,
      q: 0.72,
      a: 0.025,
      d: 0.39,
      v: 0.39 / (1 + (dist / 24) ** 2),
      pan,
      channel: 'sea',
      delay: dist / 343,
    })
  }
  tick() {
    this.burst({ f: 1500, q: 5, d: 0.035, v: 0.16 })
    this.tone(190, 0.06, 0.1, { type: 'triangle' })
  }
  rope() {
    this.describe?.('Tackle running')
    this.burst({ f: 520, to: 1100, q: 2, a: 0.15, d: 0.7, v: 0.11, rate: 0.5 })
    for (let i = 0; i < 4; i++) this.creak(0.5, i * 0.16)
  }
  step(k, inside) {
    const r = (inside ? 0.83 : 1) * (0.9 + Math.random() * 0.25)
    this.burst({
      f: 260 * r,
      q: 0.7,
      type: 'lowpass',
      a: 0.004,
      d: 0.085,
      v: 0.2 * k,
      wet: 0.06 + inside * 0.28,
    })
    this.burst({ f: 1500 * r, q: 1.2, a: 0.002, d: 0.03, v: 0.035 * k, wet: 0.05 })
    if (Math.random() < 0.07) this.creak(0.4)
  }
  thump(v = 0.3) {
    this.tone(78, 0.28, v, { to: 42 })
    this.burst({ f: 260, d: 0.1, v: v * 0.6 })
  }
  creak(v = 1, delay = 0, channel = 'effects') {
    if (!this.on || this.paused || this.voices >= this.limit) return
    const c = this.ctx,
      t = c.currentTime + delay,
      d = 0.25 + Math.random() * 0.75,
      o = c.createOscillator(),
      b = c.createBiquadFilter(),
      g = this.out(Math.random() * 1.4 - 0.7, 0.35, channel),
      f = 34 + Math.random() * 46
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f, t)
    for (let i = 1; i < 7; i++)
      o.frequency.linearRampToValueAtTime(f * (0.75 + Math.random() * 0.7), t + (d * i) / 6)
    b.type = 'bandpass'
    b.frequency.value = 330 + Math.random() * 620
    b.Q.value = 7
    this.env(g, d * 0.4, d * 0.6, 0.13 * v, t)
    o.connect(b).connect(g)
    this.voice(o).start(t)
    o.stop(t + d + 0.2)
  }
  gull() {
    const p = Math.random() * 1.6 - 0.8,
      n = (2 + Math.random() * 4) | 0,
      f = 1050 + Math.random() * 350
    for (let i = 0; i < n; i++) {
      this.tone(f * (1.1 - i * 0.03), 0.26, 0.028, {
        to: f * 0.62,
        type: 'sawtooth',
        pan: p,
        wet: 1,
        a: 0.05,
        delay: i * 0.33,
      })
      this.tone(f * 2.2, 0.22, 0.012, { to: f * 1.3, pan: p, wet: 1, a: 0.05, delay: i * 0.33 })
    }
  }
  update(dt, s) {
    if (!this.on || this.paused) return
    const t = this.ctx.currentTime,
      mix = acoustics(s, t),
      o = 1 - mix.cover * 0.86
    if (this.lastMix === undefined || t - this.lastMix > 0.042) {
      for (const [name, l] of Object.entries(this.L)) {
        const [gain, f, pan] = mix[name]
        l.g.gain.setTargetAtTime(gain, t, 0.23)
        l.b.frequency.setTargetAtTime(f, t, 0.31)
        l.pan.pan.setTargetAtTime(pan, t, 0.12)
      }
      this.lastMix = t
    }
    const N = this.next
    if ((N.fire -= dt) < 0) {
      if (mix.hearth > 0.06) {
        this.burst({ f: 2400, d: 0.07, v: 0.11 * mix.hearth, pan: mix.pan(17, 0), wet: 0.08 })
        if (Math.random() < 0.06) this.tone(615, 0.38, 0.034 * mix.hearth, { to: 580, pan: mix.pan(17, 0) })
      }
      N.fire = 0.09 + Math.random() * 0.55
    }
    if ((N.block -= dt) < 0) {
      const pan = mix.pan([-19.6, -3.1, 21.3][Math.floor(Math.random() * 3)], 0)
      for (const delay of [0, 0.084])
        this.burst({ f: 445 + Math.random() * 115, v: 0.15 * mix.air, d: 0.13, pan, delay })
      N.block = 2 + Math.random() * 8
    }
    if ((N.glass -= dt) < 0) {
      const a = s.listener
      if (a && a.x < -21 && a.y > 4 && mix.cover > 0.3 && mix.strain > 0.18)
        this.tone(1260, 0.17, 0.012 * mix.strain, { pan: mix.pan(-31, 0) })
      N.glass = 3 + Math.random() * 7
    }
    if ((N.creak -= dt) < 0) {
      this.creak((0.35 + mix.cover * 0.9) * (0.6 + Math.min(1.5, Math.abs(s.rollRate) * 28)), 0, 'sea')
      N.creak = 1.5 + Math.random() * (6.4 - mix.cover * 2.7 - mix.strain)
    }
    if ((N.flap -= dt) < 0) {
      if (s.luff > 0.06)
        this.burst({
          buf: this.brown,
          type: 'bandpass',
          f: 180 + Math.random() * 260,
          q: 0.8,
          a: 0.012,
          d: 0.13 + Math.random() * 0.14,
          v: Math.min(1.1, s.luff * 2.2) * o,
          pan: Math.random() - 0.5,
          channel: 'wind',
        })
      N.flap = 0.06 + Math.random() * (0.5 - Math.min(0.36, s.luff))
    }
    if ((N.gull -= dt) < 0) {
      if (s.day > 0.4 && mix.cover < 0.5 && s.wind < 11) this.gull()
      N.gull = 38 + Math.random() * 62
    }
    if ((N.slap -= dt) < 0) {
      this.burst({
        buf: this.brown,
        type: 'lowpass',
        f: 435 + mix.crest * 360,
        to: 130,
        a: 0.08,
        d: 0.7,
        v: (0.22 + s.speed * 0.065) * mix.water * (1 - 0.65 * mix.cover) + 0.51 * mix.rush,
        pan: mix.washPan * 0.72,
        channel: 'sea',
      })
      N.slap = (0.75 + Math.random() * (4.8 - 2.5 * mix.water)) / (1 + mix.rush)
    }
  }
}
