// Match a perspective camera in ship coordinates. Factory Blender cameras at
// 16:9 use horizontal sensor fit. A panorama uses the reader's opening view.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const decks = {
  upper: 'UGD',
  sickbay: 'UGD',
  battery: 'MGD',
  lower: 'LGD',
  gunroom: 'LGD',
  orlop: 'ORL',
  hold: 'HOLD',
  stern: 'UGD',
  forecastle: 'QD',
}
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const radians = 180 / Math.PI
const liveGroups = new Set(['Scud', 'Inspection', 'CleanWard', 'BlueWatch', 'Aftercast', 'Prints'])

// Several photographs appear in two books. Preserve both actual plates, but
// only render each control once. Check the transforms against both originals.
export function viewerPlates(root) {
  const plates = []
  const reports = new Map()
  for (const book of ['portfolio', 'sea-studies', 'counter', 'night']) {
    for (const { groups } of json(new URL('./' + book + '.json', import.meta.url))) {
      for (const [folder, key, caption] of groups.flat()) {
        if (!liveGroups.has(folder)) continue
        if (!reports.has(folder)) reports.set(folder, json(join(root, folder, 'report.json')))
        const report = reports.get(folder)
        const row = report.results.find((item) => item.name === key)
        if (!row || report.mode !== 'standard' || !report.watch)
          throw Error('Expected WebGPU day watch ' + key)
        plates.push({
          folder,
          key,
          caption,
          row,
          viewport: report.viewport,
          sky: report.sky,
          underway: row.elapsed >= 18,
        })
      }
    }
  }
  return plates
}

export function lens(view, pitch = null) {
  const { eye_m: eye, aim_m: aim, lens_mm: focal } = view
  if (![eye, aim].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)))
    throw Error('Invalid eye or aim')
  const [x, y, z] = aim.map((p, i) => p - eye[i])
  if (
    !Math.hypot(x, z) ||
    !(pitch === null
      ? Number.isFinite(focal) && focal > 0
      : focal === null && y === 0 && Number.isFinite(pitch) && Math.abs(pitch) <= 1.57)
  )
    throw Error('Invalid lens')
  const tangent = pitch === null ? 18 / focal : 0.97
  return {
    pose: [...eye, Math.atan2(-z, x), pitch ?? Math.atan2(y, Math.hypot(x, z))],
    fov: radians * 2 * Math.atan((tangent * 9) / 16),
  }
}

export function replays(root) {
  const frames = []
  const names = new Set()
  function add(folder, key, caption, pitch = null) {
    if (!/^[A-Za-z]+$/.test(folder) || !/^[a-z]+$/.test(key)) throw Error('Check plate name')
    const name = folder + '_' + key
    if (names.has(name)) throw Error('Repeated plate ' + name)
    const info = json(join(root, folder, 'settings.json'))
    const view = info.views[key]
    const deck = decks[info.zone]
    if (!deck || !view || info.width / info.height !== (pitch === null ? 16 / 9 : 2)) throw Error(name)
    const source = {
      folder,
      key,
      caption,
      zone: info.zone,
      deck,
      sha256: view.sha256,
      eye: view.eye_m,
      aim: view.aim_m,
      width: info.width,
      height: info.height,
      lens: view.lens_mm,
      pitch,
      sun: info.sun_w_m2 ? view.to_sun : null,
    }
    names.add(name)
    frames.push({ name, ...lens(view, pitch), source })
  }
  for (const book of ['daylight', 'gun-study', 'portfolio', 'berth', 'forecastle']) {
    for (const { groups } of json(new URL('./' + book + '.json', import.meta.url))) {
      for (const [folder, key, title] of groups.flat()) {
        if (!liveGroups.has(folder)) add(folder, key, title)
      }
    }
  }
  for (const row of stationsFor('SternSphere', 'DeckSphere', 'GunSphere', 'OrlopSphere')) add(...row)
  return frames
}

export function stationsFor(cabin, upper, battery, orlop) {
  if (!cabin || !upper) throw Error('Supply the cabin and upper deck spheres')
  return [
    [upper, 'companionway', 'Beside the hatch', -0.19],
    [upper, 'lanes', 'Across the battery', -0.16],
    [battery, 'batterywalk', 'The middle gun deck', -0.13],
    [battery, 'train', 'The port gun', -0.31],
    [orlop, 'augers', 'The workbench', -0.21],
    [orlop, 'writing', 'The cockpit', -0.22],
    [cabin, 'astrolabe', 'The chart table', -0.25],
    [cabin, 'panels', 'The stern lights', -0.12],
  ].filter(([dir]) => dir)
}

// Run inside the viewer. Only the public weather controls are used for
// relighting. The normal exposure, sky, lights, geometry and shaders stay on.
export function shipSun([sun, deck]) {
  const a = window.victory
  a.fp.deck = deck
  if (!sun) return [920, 78]
  const dir = a.ship.root.position
    .clone()
    .set(...sun)
    .normalize()
    .applyQuaternion(a.ship.root.quaternion)
  const el = (Math.asin(dir.y) * 180) / Math.PI
  if (el < 0 || el > 41) throw Error('Cannot match sun elevation ' + el)
  const h = 1 - Math.asin((el + 1) / 42) / Math.PI
  const time = 60 * (6.35 + 11.2 * h)
  const az = (Math.atan2(dir.z, dir.x) * 180) / Math.PI
  const offset = ((az - 13 - 180 * h + 540) % 360) - 180
  return [time, offset]
}

export function measureReplay({ pose, fov, source, portable = false }) {
  const a = portable ? window.aboard : window.victory
  const c = a.camera
  const local = portable ? c.matrixWorld : a.ship.root.matrixWorld.clone().invert().multiply(c.matrixWorld)
  const sun = portable
    ? a.game.light.uniforms.sun.value
    : a.sun.position
        .clone()
        .sub(a.sun.target.position)
        .normalize()
        .applyQuaternion(a.ship.root.quaternion.clone().invert())
  const ports = portable ? a.game.sim.ports : a.sim.ports
  const quality = portable ? a.frameStats.tier : a.q
  const m = local.elements
  const [x, y, z, yaw, pitch] = pose
  const right = [Math.sin(yaw), 0, Math.cos(yaw)]
  const forward = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch)]
  const positionError = Math.hypot(m[12] - x, m[13] - y, m[14] - z)
  const axisError = Math.max(
    ...forward.map((v, i) => Math.abs(v + m[8 + i])),
    ...right.map((v, i) => Math.abs(v - m[i]))
  )
  const sunError = source.sun ? (sun.angleTo(sun.clone().set(...source.sun)) * 180) / Math.PI : null
  const fovError = Math.abs(c.getEffectiveFOV() - fov)
  if (
    ![positionError, axisError, fovError, sunError ?? 0].every(Number.isFinite) ||
    positionError > 1e-5 ||
    axisError > 1e-5 ||
    fovError > 1e-5 ||
    (!portable && (sunError ?? 0) > 0.01) ||
    Math.abs(c.aspect - 16 / 9) > 1e-6 ||
    c.view?.enabled ||
    c.filmOffset ||
    ports !== 1 ||
    quality !== 2
  )
    throw Error(
      JSON.stringify({
        positionError,
        axisError,
        sunError,
        fovError,
        aspect: c.aspect,
        view: c.view,
        ports,
        quality,
      })
    )
  return { local: m, positionError, axisError, fovError, sunError, sun: sun.toArray(), ports, quality }
}
