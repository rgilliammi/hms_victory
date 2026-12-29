// Repeatable cameras for the open ship, deck fittings and the transitions
// to a hold and a cutaway. Keep the clock stopped during each sequence.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { containsCargo } from '../src/hold.js'
import { inspectBilge } from './inner-envelope.mjs'
import { previousViewer } from './previous-viewer.mjs'
import { crossings } from './crossings.mjs'
import { checkPlanking } from './planking-fit.mjs'
import { checkBow } from './bow-fit.mjs'
import { checkBraces } from './brace-fit.mjs'
import { checkHeads, checkHelm } from './fit-clearance.mjs'

// The comparison path is read-only. Repeat the original sequence to
// preserve exposure and temporal history without keeping duplicate stills.
const visibility = process.argv[2] === '--visibility'
const compare = process.argv[2] === '--compare'
// Use --pair <commit> [poses...] for strict same-camera checks without
// storing a second set of captures. Each pass receives a fresh profile.
const pair = process.argv[2] === '--pair'
const [out, ...selected] = process.argv.slice(compare || pair ? 3 : 2)
if (pair && !out) throw Error('Supply a revision to compare')
const baseline = compare ? JSON.parse(readFileSync(join(out, 'fit.json'), 'utf8')) : null
if (compare && selected.length) throw Error('Compare the complete original camera sequence')
const save = compare || visibility || pair ? null : captureWriter(out)
if (compare) selected.push(...baseline.shots.map((s) => s.name))
const viewport = { width: 1600, height: 900 }
const poses = {
  portrait: {},
  beam: {},
  quarter: {},
  headwork: {},
  entryport: {},
  galleries: {},
  dive: {},
  high: {},
  stern: {},
  forecastle: { deck: 'UGD', p: [22.84, 7.93, 0.1], q: [25.41, 7.61, 3] },
  door: { deck: 'UGD', p: [23.82, 7.93, 3.14], q: [25.87, 7.58, 3.15] },
  roundhouse: { deck: 'UGD', p: [25.84, 8.37, -3.13], q: [26.83, 8.25, -4.19] },
  headSteps: { deck: 'UGD', p: [23.981, 7.496, -3.15], q: [25.14, 6.87, -3.15] },
  headSeat: { deck: 'UGD', p: [25.39, 7.85, 3.108], q: [26.085, 7.28, 3.19] },
  headLight: { deck: 'UGD', p: [25.769, 8.382, 3.13], q: [26.38, 8.35, 3.22] },
  headOut: { deck: 'UGD', p: [25.771, 8.382, -3.137], q: [24.82, 7.31, -3.15] },
  headTop: { deck: 'QD', p: [23.3, 9.516, 2.78], q: [25.8, 8.51, 3.15] },
  helmFace: { deck: 'QD', p: [-8.84, 9.34, 0.51], q: [-16.21, 9.13, 0] },
  helmSide: { deck: 'QD', p: [-13.9, 9.16, -3.4], q: [-16, 8.86, 0] },
  wheel: { deck: 'QD', p: [-11.8, 9.28, 1.62], q: [-16.2, 9.04, 0] },
  helmBreak: { deck: 'QD', p: [-10.41, 9.31, -0.02], q: [-17.64, 9.32, 0] },
  helmClose: { deck: 'QD', p: [-15.34, 9.438, -1.792], q: [-18.1, 9.28, 0] },
  helmHands: { deck: 'QD', p: [-18.11, 9.634, 1.463], q: [-18.03, 9.024, 0] },
  helmAft: { deck: 'QD', p: [-21.916, 9.697, -1.224], q: [-17.33, 9.149, -0.822] },
  helmBox: { deck: 'QD', p: [-14.083, 9.198, 0.911], q: [-16.57, 8.719, 0] },
  oldCard: { deck: 'QD', p: [-11.85, 9.368, 1.34], q: [-13.12, 8.839, 0] },
  helmkit: {},
  binnacle: {},
  helm: {},
  belfry: { deck: 'QD', p: [11.9, 10, -1.89], q: [14.39, 8.88, 0] },
  skid: { deck: 'QD', p: [4, 12, 2.6], q: [8.6, 8.73, 0] },
  afterBitts: { deck: 'POOP', p: [-22.7, 12.26, 3.72], q: [-18.62, 10.77, 0] },
  shrouds: { deck: 'QD', p: [-14.75, 11.1, -0.97], q: [-15.3, 10.14, -5.73] },
  mainRat: { deck: 'QD', p: [-7.43, 11.34, 10.23], q: [-6.85, 10.41, 6.32] },
  foreRat: { deck: 'QD', p: [15.13, 12.93, -9.9], q: [18.21, 10.52, -5.67] },
  mizRat: { deck: 'POOP', p: [-22.4, 12.81, -2.7], q: [-22.48, 11.82, -5.32] },
  mastTop: { deck: 'QD', p: [-8.41, 22.1, 7.32], q: [-4.64, 22.34, 1.99] },
  oldBelay: { deck: 'QD', p: [0.3, 9.23, -1.83], q: [-2.43, 9.03, 0] },
  oldFore: { deck: 'QD', p: [24.745, 9.68, -1.992], q: [22.4, 9.52, 0] },
  foreBitts: { deck: 'QD', p: [-2.07, 9.35, 2.641], q: [0.18, 8.364, 0.87] },
  foreCleats: { deck: 'QD', p: [15.62, 9.62, 2.073], q: [13.242, 9.253, 0.747] },
  skidTop: { deck: 'QD', p: [11.77, 12.119, -3.49], q: [11.151, 8.017, -2.8] },
  skidAft: { deck: 'QD', p: [3.75, 10.1, -3.657], q: [11.481, 8.41, -2.323] },
  mainBlock: { deck: 'POOP', p: [-28.333, 12.702, 8.304], q: [-26.201, 11.161, 5.533] },
  poopSide: { deck: 'POOP', p: [-23.162, 12.44, 2.698], q: [-25.861, 11.357, 5.248] },
  mainBit: { deck: 'POOP', p: [-22.82, 12.26, 1.854], q: [-20.904, 11.538, 0.904] },
  fife: { deck: 'QD', p: [-10.276, 9.374, -3.437], q: [-10.656, 8.888, -6.635] },
  taffrail: { deck: 'POOP', p: [-27.25, 13.12, 0.32], q: [-30.774, 13.67, 0] },
  gaff: { deck: 'POOP', p: [-37.515, 30.44, 6.648], q: [-31.113, 30.117, 4.795] },
  bowPorts: { deck: 'QD', p: [26.02, 5.37, 10.65], q: [23.27, 4.99, 4.41] },
  hawse: { deck: 'QD', p: [29.83, 3.73, -9.24], q: [24.2, 3.71, -4.61] },
  chase: { deck: 'MGD', p: [21.5, 5.23, 1.7], q: [24.22, 4.87, 4.77] },
  seizing: { deck: 'LGD', p: [17.744, 2.569, 0.82], q: [18.347, 2.209, 1.591] },
  seizingPort: { deck: 'LGD', p: [17.744, 2.569, -0.82], q: [18.347, 2.209, -1.591] },
  riding: { deck: 'LGD', p: [21, 3.17, -1.19], q: [25.11, 2.95, -3.2] },
  hawseOut: { deck: 'QD', p: [30.78, 4.04, 3.221], q: [28.17, 3.86, 1.405] },
  hawseIn: { deck: 'LGD', p: [25.828, 3.21, -0.177], q: [27.52, 3.72, -1.346] },
  splitDoor: { deck: 'QD', p: [25.776, 5.177, 7.34], q: [24.39, 4.825, 4.89] },
  splitInside: { deck: 'MGD', p: [22.845, 5.267, 2.632], q: [24.39, 4.825, 4.89] },
  lowerShut: { deck: 'QD', p: [27.245, 2.751, 6.637], q: [25.62, 2.53, 4.27] },
  pairClosed: { deck: 'QD', p: [25.776, 5.177, 7.34], q: [24.39, 4.825, 4.89], shut: true },
  battery: {},
  cabin: {},
  floorChart: { deck: 'UGD', p: [-25.1, 7.12, 0.73], q: [-25.35, 6.31, -0.25] },
  book: {},
  voyage: {},
  chart: {},
  chartRoll: { deck: 'QD', p: [-27.28, 10.031, -0.18], q: [-27.482, 9.672, 0.202] },
  waist: {},
  hold: { deck: 'HOLD', p: [6, -5.15, 0.17], q: [8.9, -5.26, 0] },
  ballast: { deck: 'HOLD', p: [-17, -5.35, 0.1], q: [-15.94, -6, 0.19] },
  slice: { view: 'section', cut: [1, 0, 7] },
  return: { view: 'portrait' },
  hatchDown: { deck: 'MGD', p: [5.4, 4.82, 0.55], q: [5.46, -6.1, -0.4] },
}
async function comparePixels(pair) {
  const pixels = async (data) => {
    const format = data.startsWith('iVBOR') ? 'png' : 'webp'
    const blob = await (await fetch('data:image/' + format + ';base64,' + data)).blob()
    const bitmap = await createImageBitmap(blob)
    const { width, height } = bitmap
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    return ctx.getImageData(0, 0, width, height)
  }
  const [a, b] = await Promise.all(pair.map(pixels))
  if (a.width !== b.width || a.height !== b.height) throw Error('Render dimensions changed')
  let peak = 0,
    at = -1,
    changed = 0,
    distinct = 0,
    total = 0
  for (let i = 0; i < a.data.length; i += 4) {
    let delta = 0
    for (let c = i; c < i + 3; c++) {
      const d = Math.abs(a.data[c] - b.data[c])
      total += d
      delta = Math.max(d, delta)
    }
    if (delta > peak) {
      peak = delta
      at = i / 4
    }
    if (delta > 0) changed++
    if (delta > 20) distinct++
  }
  return {
    changed,
    distinct,
    peak,
    at: [at % a.width, Math.floor(at / a.width)],
    mean: total / (a.width * a.height * 3),
  }
}
function cargoBounds() {
  const parent = window.victory.ship.body
  const result = {}
  for (const [type, name] of [
    ['casks', 'Hold stores'],
    ['stones', 'Loose ballast'],
  ]) {
    const group = parent.getObjectByName(name)
    if (!group?.children.length) continue
    let extent
    const scratch = group.matrix.clone()
    for (const mesh of group.children) {
      const packed = mesh.userData.stowage
      if (!packed) {
        if (!mesh.userData.shingle) continue
        mesh.computeBoundingBox()
        if (!extent) extent = mesh.boundingBox.clone()
        else extent.union(mesh.boundingBox)
        continue
      }
      mesh.geometry.computeBoundingBox()
      const local = mesh.geometry.boundingBox
      const tmp = local.clone()
      if (!extent) extent = tmp.clone().makeEmpty()
      for (let i = 0; i < packed.length; i += 16)
        extent.union(tmp.copy(local).applyMatrix4(scratch.fromArray(packed, i)))
    }
    if (extent) result[type] = [extent.min.toArray(), extent.max.toArray()]
  }
  return result
}

// A camera may miss a surface changed after an early worker handoff.
// Fingerprint each immutable source stream once, including the ones
// behind the planking. Never read the transient camera draw buffers.
async function streams() {
  const entries = []
  const hashes = new Map()
  const { body, materials } = window.victory.ship
  const names = new Map(Object.entries(materials).map(([k, m]) => [m, k]))
  body.traverse((o) => {
    const g = o.userData.sectionGeometry
    if (g) entries.push([o.name, names.get(o.material), g])
  })
  let bytes = 0
  const parts = []
  for (const [name, material, g] of entries) {
    const channels = []
    for (const [key, a] of Object.entries({ index: g.index, ...g.attributes })) {
      if (!a) continue
      const data = a.array
      if (!hashes.has(data)) {
        bytes += data.byteLength
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
        hashes.set(data, Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join(''))
      }
      channels.push([
        key,
        a.itemSize,
        a.normalized,
        a.data?.stride,
        a.offset,
        data.constructor.name,
        hashes.get(data),
      ])
    }
    parts.push(JSON.stringify([name, material, channels]))
  }
  if (!entries.length || !bytes) throw Error('No static surfaces found')
  return { bytes, parts }
}

async function snapshot({ name, pose, inspect, lossless }) {
  const a = window.victory
  // Keep the same map and book scans while the GPU catches up. The full
  // Bellin chart can otherwise arrive between reads in the great cabin.
  if (inspect || lossless) a.ship.desk.focus = () => {}
  a.go(pose.view || (pose.p ? 'marine' : name))
  if (pose.cut || a.cutOn) a.cut(...(pose.cut || [0, 0, 7]))
  const ports = pose.shut ? 0 : 1
  if (a.sim.ports !== ports) {
    a.sim.portsWant = a.sim.ports = ports
    a.sim.pose(0)
  }
  if (pose.p) {
    const [x, y, z] = pose.p,
      [X, Y, Z] = pose.q
    a.fp.perch = true
    a.fp.deck = pose.deck
    a.fp.p.set(x, y, z)
    a.fp.y = Math.atan2(z - Z, X - x)
    a.fp.x = Math.atan2(Y - y, Math.hypot(z - Z, X - x))
  }
  for (let i = 0; i < 26; i++) {
    a.renderer.updateFrame(0)
    a.frame()
  }
  const canvas = a.renderer.domElement
  // Inspect the actual pixels during a synchronous burst (as in the photo
  // tool), with asynchronous GPU results, and with all query proxies forced
  // visible. Re-run only visibility and post so exposure, water and sun stay put.
  let samples
  if (inspect) {
    const renderer = a.renderer
    const stats = a.ship.yard.stats.sectors
    const { width, height } = canvas
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
    const read = () => {
      ctx.drawImage(canvas, 0, 0)
      return ctx.getImageData(0, 0, width, height).data
    }
    const draw = () => {
      renderer.updateFrame(0)
      a.ship.passage.step(a.camera, a.cutOn)
      a.redraw()
    }
    draw()
    const burst = read()
    const queued = stats.culled
    for (let i = 0; i < 10; i++) {
      await new Promise(requestAnimationFrame)
      draw()
    }
    const settled = read()
    const hidden = stats.culled
    const query = renderer.isOccluded
    let control
    try {
      renderer.isOccluded = () => false
      for (let i = 0; i < 8 && (i < 2 || stats.culled); i++) {
        await new Promise(requestAnimationFrame)
        draw()
      }
      draw()
      if (stats.culled) throw Error('Incomplete full geometry control at ' + name)
      control = read()
    } finally {
      renderer.isOccluded = query
    }
    function diff(data) {
      let changed = 0,
        peak = 0
      for (let i = 0; i < data.length; i += 4) {
        const delta = Math.max(
          Math.abs(data[i] - control[i]),
          Math.abs(data[i + 1] - control[i + 1]),
          Math.abs(data[i + 2] - control[i + 2])
        )
        if (delta) changed++
        peak = Math.max(peak, delta)
      }
      return { changed, peak }
    }
    samples = { queued, hidden, burst: diff(burst), settled: diff(settled) }
  }
  const image = inspect ? null : canvas.toDataURL(lossless ? 'image/png' : 'image/webp', 0.96).split(',')[1]
  const local = a.ship.root.matrixWorld.clone().invert()
  const center = a.camera.position.clone().applyMatrix4(local)
  return {
    samples,
    image,
    name,
    pose,
    eye: center.toArray(),
    direction: a.camera.getWorldDirection(center).transformDirection(local).toArray(),
    fov: a.camera.fov,
    buffer: [canvas.width, canvas.height],
    exposure: a.renderer.toneMappingExposure,
    hold: a.ship.refit.hold,
    stones: a.ship.measured.stones,
    triangles: a.renderer.info.render.triangles,
    calls: a.renderer.info.render.drawCalls,
  }
}

for (const name of selected) if (!Object.hasOwn(poses, name)) throw Error('Unknown camera ' + name)
const originals = new Map()
let referenceStreams
for (const revision of pair ? [out, null] : [visibility && process.env.VICTORY_FIT_COMMIT]) {
  const control = revision ? await previousViewer(revision) : null
  const server = await preview({
    plugins: control ? [control.plugin] : [],
    preview: { host: '127.0.0.1', port: 0, open: false },
  })
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const page = await browser.newPage({ viewport })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 300))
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
    const device = await page.evaluate(async () => {
      const a = window.victory
      a.renderer.setAnimationLoop(null)
      a.renderer.frameAutoUpdate = false
      a.drift = false
      a.fixed = 1 / 60
      a.weather({ ...a.w, time: 840, wind: 21, cloud: 0.16 })
      await document.fonts.ready
      return {
        agent: navigator.userAgent,
        gpu: a.renderer.backend.device.adapterInfo.vendor,
        time: a.w.time,
        wind: a.w.wind,
        cloud: a.w.cloud,
        quality: a.q,
      }
    })
    if (pair && process.env.VICTORY_MATCH_SURFACES === '1') {
      const current = await page.evaluate(streams)
      if (control) referenceStreams = current
      else {
        const diff = current.parts.findIndex((p, i) => referenceStreams.parts[i] !== p)
        if (
          current.parts.length !== referenceStreams.parts.length ||
          current.bytes !== referenceStreams.bytes ||
          diff !== -1
        )
          throw Error('Different section streams at ' + diff)
        console.log('Compared', current.parts.length, 'section streams,', current.bytes, 'bytes')
      }
    }
    const bilge = await page.evaluate(inspectBilge)
    console.log('Hull clearance', bilge)
    const shots = []
    for (const name of selected.length ? selected : Object.keys(poses)) {
      const { image, ...shot } = await page.evaluate(snapshot, {
        name,
        pose: poses[name],
        inspect: visibility,
        lossless: pair,
      })
      const data = image && Buffer.from(image, 'base64')
      if (visibility) {
        const { queued, burst, settled } = shot.samples
        // Measured 4x MSAA control redraws differed at isolated pixels by
        // up to 12 levels. Report those differences too. Always reject
        // a stale skip, a bright point or a cluster, regardless of image mean.
        const mismatch = ({ changed, peak }) => changed > 5 || peak > 12
        const message = 'Visibility at ' + name + ' ' + JSON.stringify(shot.samples)
        if (queued || mismatch(burst) || mismatch(settled)) errors.push(message)
        else if (burst.changed || settled.changed) console.log(message)
      } else if (!image || image.length < 4000) throw Error('Empty capture ' + name)
      else if (pair && control) originals.set(name, data)
      else if (compare || pair) {
        const previous = pair ? originals.get(name) : readFileSync(join(out, name + '.webp'))
        if (pair) originals.delete(name)
        if (!data.equals(previous)) {
          const change = await page.evaluate(comparePixels, [previous.toString('base64'), image])
          if (change.changed) errors.push('Different pixels at ' + name + ' ' + JSON.stringify(change))
        }
      } else save(name + '.webp', data)
      shots.push(shot)
      if (shot.hold) {
        if (shots.length === 1 && ['portrait', 'beam'].includes(name) && shot.hold.loaded)
          errors.push('Hold assembled for the opening exterior')
        if (
          ['hold', 'ballast', 'slice'].includes(name) &&
          (!shot.hold.active ||
            !shot.hold.loaded ||
            !(shot.stones > 20000) ||
            shot.hold.instances <= shot.stones)
        )
          errors.push('Incomplete cargo at ' + name)
        if (
          ['portrait', 'beam', 'quarter', 'high', 'helm', 'cabin', 'return'].includes(name) &&
          shot.hold.active
        )
          errors.push('Hidden cargo activated at ' + name)
        if (
          name === 'hatchDown' &&
          !(
            shot.hold.stonesActive &&
            shot.hold.casksActive &&
            shot.hold.casksLoaded &&
            shot.hold.stonesLoaded
          )
        )
          errors.push('Missing cargo under hatch')
      }
      console.log(
        name,
        Math.round(shot.triangles / 1000),
        shot.calls,
        shot.hold?.loaded,
        shot.hold?.active,
        shot.stones
      )
    }
    const planks = await checkPlanking(page)
    const cargo = await page.evaluate(cargoBounds)
    if (
      !containsCargo(cargo) ||
      (shots.some((r) => r.hold?.stonesLoaded) && !cargo.stones) ||
      (shots.some((r) => r.hold?.casksLoaded) && !cargo.casks)
    )
      errors.push('Hold sight bounds do not cover the fitted cargo')
    const routes = await page.evaluate(crossings, false)
    const heads = await checkHeads(page, routes.roundhouses)
    console.log('Roundhouse clearances', heads)
    const helm = await checkHelm(page)
    console.log('Wheel clearances', helm)
    const braces = await checkBraces(page)
    console.log('Brace clearances', braces)
    const bow = await checkBow(page)
    console.log('Bow clearances', bow)
    if (visibility) {
      const active = shots.filter((s) => s.samples.hidden > 0)
      if (!selected.length && !active.length) errors.push('No active GPU occlusion across the ship')
      console.log(
        'Visibility',
        shots.length,
        'cameras',
        active.length,
        'with GPU skips',
        errors.length,
        'failures'
      )
    } else if (pair && control) console.log('Recorded', shots.length, 'reference views in memory')
    else if (compare || pair)
      console.log('Compared', shots.length, 'views in memory. Differences', errors.length)
    else
      save(
        'fit.json',
        JSON.stringify(
          { device, viewport, shots, errors, bilge, cargo, planks, routes, heads, helm, bow, braces },
          null,
          2
        )
      )
    if (errors.length) throw Error(errors.join('\n'))
  } finally {
    await browser?.close()
    await server.close()
  }
}
