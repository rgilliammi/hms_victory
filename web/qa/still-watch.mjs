// Hold the camera relative to the deck while the ship moves. Record the
// actual render, then redraw at the same instant without the water and
// without spray. Analyse pixels before the movie encoder ever sees them.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { deckY } from '../src/deckLevel.js'
import { watchFailures } from './watch-quality.mjs'

const [out, length = '192', ...selection] = process.argv.slice(2)
const frames = Number(length)
if (!out || !Number.isInteger(frames) || frames < 4 || frames > 1200)
  throw Error('Supply a review folder and 4–1200 frames')
const save = captureWriter(out)
const width = 1280,
  height = 720,
  fps = 24
// Revisit the exact sweep stations with the most isolated bright samples.
function station(deck, level, from, to, z, h, angle, pitch, index) {
  const t = index / 47,
    x = from + (to - from) * t
  return {
    deck,
    x,
    y: deckY(x, level, z) + h,
    z,
    yaw: -Math.sign(z) * (angle + 0.45 * (t - 0.5)),
    pitch: pitch + 0.09 * Math.sin(6.28 * t),
  }
}
const views = {
  lower: station('LGD', 0.62, -14, 13, 2.54, 1.18, 1.47, -0.26, 15),
  seams: station('LGD', 0.62, -10, 15, -3.16, 0.92, 1.53, -0.54, 16),
  middle: station('MGD', 2.9, -9, 13, 2.64, 1.17, 1.53, -0.24, 27),
  upper: station('UGD', 5.1, -10, 14, 2.32, 1.18, 1.38, -0.31, 23),
  cabin: station('UGD', 5.1, -21, -26, -1.01, 1.12, 2.28, -0.22, 21),
  hold: station('HOLD', -6.15, 14, 18.8, 0.1, 1.38, 0.88, -0.2, 18),
  outside: { view: 'headwork' },
  broadside: { view: 'beam' },
  forward: station('LGD', 0.62, 18, 23, -0.82, 1.01, 1.14, -0.25, 24),
}
function encoder() {
  const child = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-vcodec',
      'mjpeg',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-crf',
      '15',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'fast',
      '-threads',
      '4',
      '-movflags',
      'frag_keyframe+empty_moov',
      '-f',
      'mp4',
      'pipe:1',
    ],
    { windowsHide: true }
  )
  const chunks = []
  child.stdout.on('data', (b) => chunks.push(b))
  child.stderr.pipe(process.stderr, { end: false })
  const closed = once(child, 'close')
  return {
    async write(bytes) {
      if (!child.stdin.write(bytes)) await once(child.stdin, 'drain')
    },
    async finish() {
      child.stdin.end()
      if ((await closed)[0] !== 0) throw Error('Video encoding failed')
      return Buffer.concat(chunks)
    },
    stop() {
      if (child.exitCode === null) child.kill()
    },
  }
}

function setup({ width, height, fps, diagnose }) {
  const a = window.victory
  const sea = a.scene.getObjectByName('Sea')
  const spray = a.fx.mesh
  if (!sea || !spray || !a.redraw) throw Error('Missing control layers')
  a.drift = false
  a.paused = true
  a.fixed = 1 / fps
  // Three caches scene passes by animation-frame ID. Each redraw needs
  // a fresh renderer frame with zero elapsed time, even in one JS task.
  a.renderer.frameAutoUpdate = false
  a.weather({ ...a.w, time: 840, cloud: 0.16, wind: 21 })
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d', { willReadFrequently: true })
  const picture = () => c.toDataURL('image/jpeg', 0.96).split(',')[1]
  function read() {
    ctx.drawImage(a.renderer.domElement, 0, 0, width, height)
    const data = ctx.getImageData(0, 0, width, height).data
    const y = new Uint8Array(width * height)
    for (let i = 0; i < y.length; i++)
      y[i] = (data[i * 4] * 54 + data[i * 4 + 1] * 183 + data[i * 4 + 2] * 19) >> 8
    return y
  }
  let last, prior, investigated
  // Keep the camera, exposure and current wave field. Hide exactly one
  // family at a time to distinguish a highlight from a hole in the hull.
  function controls() {
    const layers = new Map([
      ['normal', []],
      ['cable', []],
      ['strips', []],
      ['battery', []],
    ])
    a.scene.traverseVisible((obj) => {
      if (obj.name === 'Laid breeching') layers.get('cable').push(obj)
      if (obj.name === 'Ropes') layers.get('strips').push(obj)
      if (obj.isInstancedMesh && obj.geometry.attributes.iLight) layers.get('battery').push(obj)
    })
    const controls = {}
    for (const [name, list] of layers) {
      for (const o of list) o.visible = false
      a.renderer.updateFrame(0)
      a.redraw()
      read()
      controls[name] = { hidden: list.length, image: picture() }
      for (const o of list) o.visible = true
    }
    return controls
  }
  window.station = (pose) => {
    prior = last = null
    investigated = false
    a.paused = true
    a.go(pose.view || 'marine')
    if (!pose.view) {
      a.fp.perch = true
      a.fp.deck = pose.deck
      a.fp.p.set(pose.x, pose.y, pose.z)
      a.fp.y = pose.yaw
      a.fp.x = pose.pitch
    }
    for (let i = 0; i < 38; i++) {
      a.renderer.updateFrame(0)
      a.frame()
    }
    a.paused = false
  }
  window.watchFrame = (i) => {
    a.renderer.updateFrame(1 / fps)
    a.frame()
    const wet = read(),
      image = picture()
    const t = a.sim.t,
      exposure = a.renderer.toneMappingExposure
    const pose = () => [...a.camera.position.toArray(), ...a.camera.quaternion.toArray(), a.camera.fov]
    const camera = pose()
    const visible = sea.visible,
      particles = spray.visible
    sea.visible = false
    a.renderer.updateFrame(0)
    a.redraw()
    const dry = read()
    sea.visible = visible
    spray.visible = false
    a.renderer.updateFrame(0)
    a.redraw()
    const clear = read()
    spray.visible = particles
    if (
      a.sim.t !== t ||
      a.renderer.toneMappingExposure !== exposure ||
      pose().some((n, j) => n !== camera[j])
    )
      throw Error('Redraw advanced the scene')
    const waterPeak = { strength: 0 }
    let flash = 0,
      ocean = 0,
      droplets = 0,
      unknown = 0,
      core = 0,
      low = 0,
      strongest = 0,
      x = 0,
      y = 0,
      changed = 0,
      isolated = 0,
      isolatedSea = 0,
      source = ''
    for (let j = width + 1; j < wet.length - width - 1; j++) {
      const z = wet[j]
      if (Math.abs(z - dry[j]) > 40) changed++
      if (z > 90 && z - Math.max(wet[j - 1], wet[j + 1], wet[j - width], wet[j + width]) > 45) {
        isolated++
        if (z - dry[j] > 40) isolatedSea++
      }
      if (!prior) continue
      const mid = last.wet[j]
      const spike = mid - Math.max(z, prior[j])
      if (spike < 65 || mid < 105) continue
      flash++
      const water = mid - last.dry[j] > 40
      const spray = mid - last.clear[j] > 40
      if (water) ocean++
      else if (spray) droplets++
      else {
        unknown++
        // Thin moving lines can pass between successive pixel centres.
        // A flare has an interior still brighter than either neighbourhood.
        if (
          mid -
            Math.max(
              prior[j + 1],
              prior[j - 1],
              prior[j - width],
              prior[j + width],
              wet[j + 1],
              wet[j - 1],
              wet[j - width],
              wet[j + width]
            ) >
          45
        )
          core++
      }
      if (j > wet.length * 0.75 && water) low++
      if ((water || spray) && spike > waterPeak.strength) {
        waterPeak.strength = spike
        waterPeak.at = [j % width, Math.floor(j / width)]
        waterPeak.source = water ? 'sea' : 'spray'
      }
      if (spike > strongest) {
        x = j % width
        y = Math.floor(j / width)
        source = water ? 'sea' : spray ? 'spray' : 'other'
        strongest = spike
      }
    }
    let inspect = i === diagnose
    if (diagnose === -2 && last && !investigated) {
      let hot = 0
      for (let j = 0; j < wet.length; j++) if (wet[j] > 170 && wet[j] - last.wet[j] > 100) hot++
      if (hot > 220) inspect = true
    }
    if (inspect) investigated = true
    prior = last?.wet
    last = { wet, dry, clear }
    return {
      image,
      t,
      exposure,
      camera,
      visible,
      controls: inspect ? controls() : null,
      waterPeak,
      particles,
      changed,
      isolated,
      isolatedSea,
      peak:
        i < 2 ? null : { frame: i - 1, flash, ocean, droplets, unknown, core, low, strongest, x, y, source },
    }
  }
  return {
    agent: navigator.userAgent,
    vendor: a.renderer.backend.device.adapterInfo.vendor,
    buffer: [a.renderer.domElement.width, a.renderer.domElement.height],
    time: a.w.time,
    wind: a.w.wind,
    cloud: a.w.cloud,
  }
}

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width, height } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250))
  })
  page.setDefaultTimeout(180000)
  await page.addInitScript(() =>
    Object.defineProperty(window, 'victory', {
      configurable: true,
      set(a) {
        Object.defineProperty(window, 'victory', { value: a, configurable: true, writable: true })
        a.paused = true
      },
    })
  )
  await page.goto(server.resolvedUrls.local[0] + '?render=standard')
  await page.locator('#go').waitFor()
  await page.evaluate(() => window.victory.quality(2))
  await page.click('#go')
  await page.locator('#load').waitFor({ state: 'hidden' })
  await page.evaluate(() => window.victory.renderer.setAnimationLoop(null))
  const diagnose = Number(process.env.VICTORY_FLASH_FRAME ?? -1)
  const device = await page.evaluate(setup, { width, height, fps, diagnose })
  console.log(device)
  const results = {}
  const skip = Number(process.env.VICTORY_WATCH_SKIP ?? 0)
  if (!Number.isInteger(skip) || skip < 0 || skip > 2000) throw Error('Invalid pre-roll')
  if (skip) {
    await page.evaluate((pose) => window.station(pose), views.middle)
    for (let i = 0; i < skip; i += 24)
      await page.evaluate(
        (n) => {
          const a = window.victory
          for (let j = 0; j < n; j++) {
            a.renderer.updateFrame(1 / 24)
            a.frame()
          }
        },
        Math.min(24, skip - i)
      )
  }
  for (const id of selection.length ? selection : Object.keys(views)) {
    if (!Object.hasOwn(views, id)) throw Error('Unknown watch station')
    await page.evaluate((pose) => window.station(pose), views[id])
    const video = encoder()
    const records = []
    let last,
      top = 0,
      proof
    try {
      for (let i = 0; i < frames; i++) {
        const { image, controls, ...record } = await page.evaluate((i) => window.watchFrame(i), i)
        if (controls) {
          for (const [name, state] of Object.entries(controls)) {
            console.log(id, i, name, state.hidden)
            save(id + '-' + name + '.jpg', Buffer.from(state.image, 'base64'))
          }
        }
        const frame = Buffer.from(image, 'base64')
        if (!i) save(id + '.jpg', frame)
        if (record.peak?.strongest > top) {
          top = record.peak.strongest
          proof = last
        }
        last = frame
        await video.write(frame)
        records.push(record)
      }
      if (proof) save(id + '-peak.jpg', proof)
      save(id + '.mp4', await video.finish())
    } finally {
      video.stop()
    }
    if (errors.length) throw Error(errors.join(' ').slice(0, 800))
    const counts = {}
    for (const k of [
      'changed',
      'isolated',
      'isolatedSea',
      'flash',
      'ocean',
      'droplets',
      'unknown',
      'core',
      'low',
    ])
      counts[k] = records.reduce((n, r) => n + (r[k] ?? r.peak?.[k] ?? 0), 0)
    if (
      (id === 'hold' && counts.changed) ||
      (['outside', 'lower'].includes(id) && counts.changed < frames * 25)
    )
      throw Error('Invalid ocean control ' + id)
    results[id] = { pose: views[id], records, counts }
    console.log(id, counts, 'max core', Math.max(...records.map((r) => r.peak?.core ?? 0)))
  }
  save('results.json', JSON.stringify({ device, width, height, fps, frames, skip, results }))
  const failures = watchFailures(results)
  if (failures.length) throw Error(failures.join('\n'))
} finally {
  await browser?.close()
  await server.close()
}
