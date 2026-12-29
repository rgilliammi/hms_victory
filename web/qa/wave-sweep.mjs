// Compare both production transforms on the same WebGPU adapter. Hold
// the source buffer constant, including across repeated dispatches.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { runFirefox } from './firefox.mjs'

async function measure() {
  const { WebGPURenderer, tsl, waveSweep } = await import('/@id/virtual:wave-test')
  const { Fn, instancedArray, instanceIndex, float, cos, sin, vec2, vec4 } = tsl
  const renderer = new WebGPURenderer()
  await renderer.init()
  const device = renderer.backend.device
  if (!device) throw Error('WebGPU required')
  // Original one-dispatch-per-stage, with separate row and column strides.
  const product = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x)))
  const stage = (src, dst, n, col, size, fields) =>
    Fn(() => {
      const i = instanceIndex.mod(size * size),
        f = instanceIndex.sub(i),
        x = i.mod(size),
        y = i.div(size),
        a = col ? y : x,
        o = col ? x : y
      const r = a.mod(2 * n),
        j = a
          .div(2 * n)
          .mul(n)
          .add(r.mod(n)),
        at = (v) => (col ? f.add(v.mul(size)).add(o) : f.add(o.mul(size)).add(v))
      const u = src.element(at(j)),
        v = src.element(at(j.add(size / 2))),
        th = float(r).mul(Math.PI / n),
        w = vec2(cos(th), sin(th))
      dst.element(instanceIndex).assign(u.add(vec4(product(v.xy, w), product(v.zw, w))))
    })().compute(fields * size * size)

  const results = []
  for (const [size, fields] of [
    [128, 1],
    [256, 6],
  ]) {
    const make = () => instancedArray(size * size * fields, 'vec4')
    const input = make(),
      ping = make(),
      pong = make()
    const source = input.value.array
    for (let i = 0; i < source.length; i++)
      source[i] = (Math.sin(5.17 * i + 0.32) * Math.cos(i * i * 0.0073)) / size
    const reference = []
    let src = input
    for (const col of [false, true])
      for (let n = 1; n < size; n *= 2) {
        const dst = src === ping ? pong : ping
        reference.push(stage(src, dst, n, col, size, fields))
        src = dst
      }
    const out = make()
    const sweep = [waveSweep(input, ping, size, fields), waveSweep(ping, out, size, fields)]
    renderer.compute(reference)
    const before = new Float32Array(await renderer.getArrayBufferAsync(src.value))
    renderer.compute(sweep)
    const after = new Float32Array(await renderer.getArrayBufferAsync(out.value))
    if (before.length !== source.length || after.length !== source.length) throw Error('Incomplete readback')
    let changes = 0,
      peak = 0,
      energy = 0
    for (let i = 0; i < before.length; i++) {
      const diff = Math.abs(before[i] - after[i])
      if (diff) changes++
      peak = Math.max(peak, diff)
      energy += after[i] ** 2
    }
    if (!(energy > 1 && peak < 0.00001))
      throw Error('Wave mismatch ' + JSON.stringify({ size, energy, peak, changes }))
    const timings = [[], []]
    for (const mode of [0, 1, 1, 0, 0, 1, 1, 0, 0, 1]) {
      const list = mode ? sweep : reference
      const t = performance.now()
      for (let i = 0; i < 64; i++) renderer.compute(list)
      await device.queue.onSubmittedWorkDone()
      timings[mode].push((performance.now() - t) / 64)
    }
    const ms = timings.map((a) => a.sort((a, b) => a - b)[2])
    results.push({ size, fields, floats: before.length, changes, peak, ms })
  }
  const vendor = device.adapterInfo.vendor
  renderer.dispose()
  return { vendor, results }
}

const virtualId = 'virtual:wave-test'
const server = await createServer({
  plugins: [
    {
      name: 'wave-test',
      resolveId(id) {
        if (id === virtualId) return id
      },
      load(id) {
        if (id === virtualId)
          return "export { WebGPURenderer } from 'three/webgpu';export * as tsl from 'three/tsl';export {waveSweep} from '/src/waveSweep.js'"
      },
      configureServer(s) {
        s.middlewares.use('/wave-test.html', (_req, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">')
        })
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0, hmr: false, open: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0] + 'wave-test.html'
  const errors = []
  if (process.argv[2] === 'firefox') {
    const reply = await runFirefox(url, errors, {
      width: 1280,
      height: 720,
      expression: '(' + measure.toString() + ')().then(JSON.stringify)',
    })
    console.log(reply)
  } else {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const page = await browser.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 800))
    })
    await page.goto(url)
    console.log(JSON.stringify(await page.evaluate(measure)))
  }
  if (errors.length) throw Error(errors.slice(0, 3).join('\n'))
} finally {
  await browser?.close()
  await server.close()
}
