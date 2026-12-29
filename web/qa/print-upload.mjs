// Read back the exact sRGB pixels sampled by the desktop renderer. The
// chart only arrives on entering the cabin, well after startup checks.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { runFirefox } from './firefox.mjs'

async function compare(files) {
  const adapter = await navigator.gpu.requestAdapter()
  const device = await adapter.requestDevice()
  const errors = []
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message.slice(0, 240)))
  async function copy(source) {
    const { width, height } = source
    const size = [width, height],
      stride = Math.ceil(width / 64) * 256
    const texture = device.createTexture({
      size,
      format: 'rgba8unorm-srgb',
      usage:
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING,
    })
    const start = performance.now()
    device.queue.copyExternalImageToTexture(
      { source, flipY: true },
      { texture, premultipliedAlpha: false },
      size
    )
    const ms = performance.now() - start
    const buffer = device.createBuffer({
      size: stride * height,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })
    const encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: stride }, size)
    device.queue.submit([encoder.finish()])
    await buffer.mapAsync(GPUMapMode.READ)
    const data = new Uint8Array(buffer.getMappedRange()).slice()
    buffer.unmap()
    buffer.destroy()
    texture.destroy()
    return { data, ms, stride }
  }
  const results = []
  for (const file of files) {
    const image = new Image()
    image.src = file
    await image.decode()
    const html = await copy(image)
    const bitmap = await createImageBitmap(await (await fetch(file)).blob())
    const { width, height } = bitmap
    if (width !== image.width || height !== image.height) throw Error('Size mismatch ' + file)
    const fast = await copy(bitmap)
    bitmap.close()
    let changed = 0,
      peak = 0
    for (let y = 0; y < height; y++) {
      const line = y * fast.stride
      for (let i = line; i < line + width * 4; i++) {
        const diff = Math.abs(html.data[i] - fast.data[i])
        if (diff) changed++
        peak = Math.max(peak, diff)
      }
    }
    results.push({
      file,
      width,
      height,
      changed,
      peak,
      element: Math.round(html.ms * 10) / 10,
      bitmap: Math.round(fast.ms * 10) / 10,
    })
  }
  device.destroy()
  return JSON.stringify({ agent: navigator.userAgent, results, errors })
}
const files = readdirSync('public/history')
  .filter((f) => f.endsWith('.jpg'))
  .sort()
assert(files.length >= 13 && files.includes('bellin.jpg'))
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = server.resolvedUrls.local[0] + 'history/19.jpg'
const errors = []
let b
try {
  let raw
  if (process.argv[2] === 'firefox') {
    raw = await runFirefox(url, errors, {
      width: 1280,
      height: 720,
      expression: '(' + compare.toString() + ')(' + JSON.stringify(files) + ')',
    })
  } else {
    b = await chromium.launch({ channel: 'chrome', headless: true })
    const page = await b.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(url)
    raw = await page.evaluate(compare, files)
  }
  const result = JSON.parse(raw)
  console.log(result.agent)
  console.table(result.results)
  assert.deepEqual([...errors, ...result.errors], [])
  assert.equal(result.results.length, files.length)
  for (const row of result.results) assert.equal(row.changed, 0, row.file)
} finally {
  await b?.close()
  await server.close()
}
