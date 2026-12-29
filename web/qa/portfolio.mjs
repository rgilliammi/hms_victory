import { cameraFilter } from './camera-filter.mjs'
import { crossings } from './crossings.mjs'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { measureReplay, replays, shipSun, viewerPlates } from './runtime-lenses.mjs'

// Ship coordinates for the fixed P09 lenses match bay.mjs. Hours are ship time in minutes.
const cameras = [
  ['approach', 960, 88, 65, [1.46, 4.66, -3.15, 0.63, -0.19]],
  ['port', 960, 88, 56, [4.7, 4.71, -2.81, Math.PI / 2, -0.24]],
  ['along', 900, -70, 51, [-4.2, 4.64, -3.67, 0.21, -0.105]],
  ['breech', 960, 88, 54, [4.16, 4.26, -3.83, 1.28, -0.29]],
  ['loop', 920, 88, 37, [4.25, 4.38, -4.69, 0.98, -0.34]],
  ['keeper', 925, 85, 41, [3.59, 4.4, -5.81, 0.78, -0.33]],
  ['cheek', 970, -64, 46, [3.42, 4.02, -5.34, 0.64, -0.12]],
  ['opposite', 960, -64, 58, [1.46, 4.66, -3.15, 0.63, -0.19]],
  ['battery', 960, -64, 52],
  ['cabin', 975, 0, 57],
  ['floorlight', 950, 0, 50],
  ['joinery', 960, 0, 54],
  ['dining', 860, 0, 56],
  ['lgd', 920, 88, 52],
  ['cable', 920, 88, 52, [0.75, 2.31, -2.8, 0.25, -0.12]],
  ['spare', 875, 21, 53, [-21.7, -0.12, -2.18, 2.91, -0.15]],
  ['locker', 875, 21, 56, [14.1, -0.08, 2.2, 0.22, -0.14]],
  ['tools', 875, 21, 55, [18.32, 0, -2.24, -1.645, -0.09]],
  ['coils', 875, 21, 57, [17.2, -0.12, -1.13, 0.912, -0.15]],
  ['press', 875, 21, 54, [-14.21, -0.02, -2.17, 3, -0.13]],
  ['door', 875, 21, 57, [-17.31, -0.02, -2.53, -1.46, -0.13]],
  ['tier', 922, 78, 57, [9.15, 2.41, -1.65, -2.7, -0.41]],
  ['ladder', 922, 78, 62, [-10.21, 2.65, -2.4, -0.76, -0.32]],
  ['garland', 922, 78, 58, [12.23, 2.45, 2.24, 0.85, -0.31]],
  ['pillars', 912, 84, 55, [-13.3, 7.12, -2.66, -0.164, -0.09]],
  ['hatch', 946, -63, 59, [-6.1, 6.95, 2.67, 2.76, -0.15]],
  ['capstan', 898, 77, 58, [-14.9, 5.11, 3.21, 0.71, -0.26]],
  ['bars', 890, 77, 57, [-9.02, 4.96, -2.11, -2.71, -0.14]],
  ['drum', 910, 74, 53, [8.8, 4.74, -2.71, -1.17, -0.26]],
  ['range', 910, 74, 55, [19.4, 4.55, 2.3, 2.42, -0.1]],
  ['cargo', 910, 74, 55, [2.03, 4.48, 1.05, -0.78, -0.41]],
  ['stowed', 910, 74, 55, [-11.24, 6.91, -2.21, 0.52, -0.43]],
  ['kettle', 910, 74, 50, [16.86, 4.4, 2.8, 1.53, -0.04]],
  ['whelps', 916, 77, 43, [9.31, 3.72, -1.89, -1.22, 0.034]],
  ['helm', 965, 60, 52],
  ['belfry', 965, 60, 47],
  ['clapper', 922, 64, 42, [13.93, 9.22, 0.54, 2.713, 0.311]],
  ['bronze', 916, -45, 35, [13.61, 9.69, -0.38, -2.726, 0.072]],
  ['poop', 1010, 10, 54],
  ['beam', 995, 48],
  ['quarter', 980, 65],
  ['wave', 1005, 55],
  ['galleries', 950, 44],
  ['headwork', 930, -24],
  ['channels', 945, -45],
  ['hawse', 901, -23],
  ['cathead', 862, -18],
  ['chains', 880, -24],
  ['hoist', 856, -15],
  ['larboard', 955, 130],
  ['bend', 935, -45],
  ['entry', 928, -60],
  ['entryport', 928, 60],
  ['anchor', 930, -25],
  ['lion', 920, -40],
  ['eagle', 855, -30],
  ['stove', 925, 62],
  ['slide', 897, 64, 53, [16.46, 9.08, -2.62, 0.89, -0.29]],
  ['bed', 897, 64, 57, [17.15, 9.13, -2.48, 1.08, -0.37]],
  ['rollers', 902, 52, 55, [15.92, 8.47, -2.62, 0.697, -0.12]],
  ['traverse', 902, 52, 53, [15.8, 8.94, -2.14, 0.74, -0.23]],
  ['bedside', 920, -70, 50, [17.8, 6.35, 1.99, -0.89, -0.38]],
  ['screw', 897, -58, 53, [19.75, 8.88, 2.71, -2.13, -0.23]],
  ['bunk', 920, -70, 55, [16.1, 6.81, 2.19, -0.68, -0.22]],
  ['sick', 920, -70, 56, [19.51, 6.7, 2.31, -2.58, -0.14]],
  ['sling', 885, 72, 56, [-24.33, 3.09, 0.08, -2.42, -0.14]],
  ['clew', 885, 72, 48, [-24.28, 2.93, 0.54, -2.45, -0.21]],
  ['mag', 882, 30],
  ['grilles', 882, 30, 56, [18.61, -4.29, -0.32, 3.04, 0.22]],
  ['storage', 903, 16, 54, [5.88, -4.43, 0.065, 0, -0.12]],
  ['hold', 882, 30],
  ['bow', 905, -30],
  ['portrait', 420, 44],
  ['wake', 985, 26],
  ['broad', 944, 78],
  ['firstlight', 410, -8],
  ['lightair', 969, 79],
  ['windward', 942, -29],
  ['channel', 1005, -11],
  ['swell', 954, 49],
  ['lee', 977, 23],
  ['morning', 425, -29],
  ['aloft', 960, 39],
  ['running', 962, -120],
  ['stem', 897, -26],
  ['evening', 1013, -36],
  ['soundings', 480, -65],
  ['west', 929, 32],
  ['spindrift', 995, -28],
  ['glass', 1056, -46],
  ['dusk', 1075, 58],
  ['lanterns', 1090, 102],
  ['blue', 358, 78],
  ['low', 381, -32],
  ['horizon', 432, 21],
  ['breakers', 493, -137],
  ['chase', 589, 67],
  ['mainyard', 965, 47],
  ['rouse', 395, -36],
  ['headsea', 934, 129],
  ['stays', 1003, 55],
  ['sternway', 1017, -50],
  ['watchfire', 1038, -46],
  ['tops', 430, 73],
  ['ensign', 452, 76],
  ['course', 509, 89],
  ['stream', 1000, 79],
  ['counter', 953, 75],
  ['taffrail', 954, 68],
  ['gilt', 1010, -51],
  ['carved', 945, -72],
  ['moonrise', 1220, 0],
  ['nightsea', 1250, 0],
  ['moonwake', 1270, 0],
  ['leadsman', 1120, -39],
  ['sidereal', 1230, 0],
  ['closehauled', 1105, -32],
  ['evenstar', 1096, 107],
  ['lastwatch', 296, 86],
  ['dawnsea', 331, 79],
  ['palesky', 349, -29],
  ['belltime', 1142, 72],
  ['middlenight', 1400, 0],
  ['greysea', 358, 110],
  ['rising', 388, 123],
  ['silver', 1230, 0],
  ['lunar', 1256, 0],
  ['reflection', 1316, 0],
  ['daystar', 392, 98],
  ['hush', 383, 79],
  ['gold', 405, -9],
  ['moonbeam', 1290, 0],
  ['moonpath', 1340, 0],
]
const [out, pattern = '.', size = '1280', mode = 'standard'] = process.argv.slice(2)
if (new Set(cameras.map(([name]) => name)).size !== cameras.length) throw Error('Duplicate camera')
const underway = process.argv.includes('--underway')
const patternRE = cameraFilter(pattern)
const sailing = new Set(cameras.slice(cameras.findIndex(([key]) => key === 'wake')).map(([key]) => key))
const chosen = cameras.filter(([key]) => (underway || !sailing.has(key)) && patternRE.test(key))
const watch = process.argv.includes('--watch')
const sky = process.argv.includes('--full-sky') ? 'full' : null
const track = process.argv.indexOf('--track')
const replay = process.argv.indexOf('--replay')
const album = process.argv.indexOf('--match-album')
if (album >= 0) {
  if (replay >= 0 || track >= 0 || watch || process.argv.includes('--geometry'))
    throw Error('Use a standard album comparison')
  const selected = new Set(
    viewerPlates(process.argv[album + 1])
      .filter((plate) => plate.underway === underway && patternRE.test(plate.key))
      .map((plate) => plate.key)
  )
  const shots = chosen.filter(([key]) => selected.has(key))
  if (shots.length !== selected.size) throw Error('Missing album camera')
  chosen.length = 0
  for (const [key, time, offset, fov, pose] of shots) chosen.push([key, time, offset, fov, pose, null, true])
}
if (replay >= 0) {
  if (track >= 0 || underway || process.argv.includes('--geometry')) throw Error('Use a stationary replay')
  chosen.length = 0
  for (const shot of replays(process.argv[replay + 1])) {
    if (patternRE.test(shot.name)) chosen.push([shot.name, 920, 78, shot.fov, shot.pose, shot.source])
  }
}
if (track >= 0) {
  if (!watch || underway) throw Error('Use stationary --watch with --track')
  const views = JSON.parse(readFileSync(process.argv[track + 1], 'utf8'))
  chosen.length = 0
  const seen = new Set()
  for (const { key, fov, pose, rawPose } of views) {
    if (
      !/^ref(19|22)_[a-z0-9_]+$/.test(key) ||
      seen.has(key) ||
      !Array.isArray(pose) ||
      !(fov > 15 && fov < 100)
    )
      throw Error('Unexpected reference lens')
    seen.add(key)
    // Preserve the original sun even when a corrected camera crosses the centreline.
    if (patternRE.test(key)) chosen.push([key, 925, (rawPose ?? pose)[2] > 0 ? -77 : 77, fov, pose])
  }
}
if (!chosen.length) throw Error('No cameras')
for (const [name, , , fov, pose] of chosen)
  if ((fov != null && !Number.isFinite(fov)) || (pose && (pose.length !== 5 || !pose.every(Number.isFinite))))
    throw Error('Invalid camera ' + name)
const save = captureWriter(out)
const viewport = { width: +size, height: Math.round((+size * 9) / 16) }
const printRun = process.argv.includes('--print') && (underway || replay >= 0) && viewport.width > 3840
const reference = process.argv.indexOf('--baseline')
let baseline
if (reference >= 0) {
  if ((replay < 0 && album < 0) || watch || process.argv.includes('--check-fit'))
    throw Error('Compare the original standard viewer with --replay or --match-album')
  const { previousViewer } = await import('./previous-viewer.mjs')
  baseline = await previousViewer(process.argv[reference + 1])
}
const server = await preview({
  plugins: baseline ? [baseline.plugin] : [],
  preview: { host: '127.0.0.1', port: 0, open: false },
})
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const page = await browser.newPage({
    viewport: printRun ? { width: 1600, height: 900 } : viewport,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message.slice(0, 500))
  })
  page.setDefaultTimeout(180000)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'victory', {
      configurable: true,
      set(app) {
        Object.defineProperty(window, 'victory', { value: app, writable: true, configurable: true })
        app.paused = true
      },
    })
  })
  await page.goto(
    'http://127.0.0.1:' +
      server.httpServer.address().port +
      '/?render=' +
      mode +
      (watch ? '&dayWatch' : '') +
      (sky ? '&sky=' + sky : '')
  )
  await page.locator('#go').waitFor()
  await page.evaluate(() => window.victory.quality(2))
  await page.locator('#go').click()
  await page.locator('#load').waitFor({ state: 'hidden' })
  await page.addStyleTag({
    content:
      'body > :not(canvas):not(:has(canvas)), #ui,#walk,#tip,#b-show,#load {visibility:hidden!important}',
  })
  const device = await page.evaluate(async () => {
    const a = await navigator.gpu.requestAdapter()
    return [a.info.vendor, a.info.architecture, a.info.description, document.querySelector('#lens')?.value]
  })
  console.log(device)
  const refit = baseline
    ? null
    : await page.evaluate(() => {
        const { refit, yard } = window.victory.ship
        const { lowerBattery, orlopJoinery, orlopSide, hatchPillars } = yard.stats.repairs
        const { caskLashings, hearth, sickBay, carronadeBeds } = yard.stats.repairs
        return {
          watch: refit.watch,
          batteryJoinery: yard.stats.batteryJoinery,
          tableLeads: window.victory.ship.measured.messLeads?.length,
          bitts: yard.stats.repairs.bitts,
          lowerBattery,
          orlopJoinery,
          orlopSide,
          hatchPillars,
          caskLashings,
          hearth,
          sickBay,
          carronadeBeds,
        }
      })
  console.log(refit)
  if (process.argv.includes('--check-fit')) {
    for (const [name, actual, expected] of [
      ['mess tables', refit.batteryJoinery?.tables, 40],
      ['trestles', refit.batteryJoinery?.trestles, 160],
      ['table suspension lines', refit.tableLeads, 160],
      ['riding bitts', refit.bitts?.standards, 4],
      ['cable runs', refit.lowerBattery?.cables, 2],
      ['shot garlands', refit.lowerBattery?.shot, 56],
      ['carronade beds', refit.carronadeBeds, 2],
      ['hatch pillars', refit.hatchPillars, 42],
      ['orlop screen boards', refit.orlopJoinery?.boards, 182],
      ['orlop lining gaps', refit.orlopSide?.gaps, 0],
      ['hearth chain', refit.hearth?.links, 138],
      ['sick berth stools', refit.sickBay?.stools, 3],
    ])
      if (actual !== expected)
        throw Error('Installed ' + name + ': expected ' + expected + ', found ' + actual)
  }
  if (device[3] !== mode) throw Error('Unexpected renderer')
  await page.evaluate(() => {
    const { views } = window.victory
    views.hawse = { p: [53, 3, 0], q: [26, 5.6, 0], f: 31 }
    views.cathead = { p: [33, 7.2, 13], q: [23.8, 7.8, 5.55], f: 29 }
    views.chains = { p: [23, 4.45, 17], q: [17, 6.82, 6.9], f: 34 }
    views.hoist = { p: [30.15, 10.05, 9.55], q: [26.1, 9.96, 6.47], f: 33 }
    views.larboard = { p: [31.12, 9.4, -8.4], q: [26.5, 9.88, -6.5], f: 31 }
    views.bend = { p: [29.53, 9.33, 8.07], q: [26.99, 9.41, 6.51], f: 36 }
    views.entry = { p: [4.21, 4.65, 13], q: [3, 4.02, 7.68], f: 46 }
    views.entryport = { p: [4.21, 4.65, -13], q: [3, 4.02, -7.68], f: 46 }
    views.anchor = { p: [33, 8.6, 15.8], q: [23.6, 8.34, 5.96], f: 27 }
    views.lion = { p: [39, 8, 7.8], q: [32, 9.25, 0], f: 35 }
    views.eagle = { p: [32, 12.61, 7], q: [26, 10.54, 5.7], f: 24 }
  })
  if (underway)
    await page.evaluate(async (fresh) => {
      const a = window.victory
      a.drift = false
      a.weather({ ...a.w, time: 940, wind: fresh ? 24 : 15, cloud: 0.9, swell: fresh ? 1.68 : 1.15 })
      a.fixed = 0.1
      a.paused = false
      const start = performance.now()
      while (a.sim.t < (fresh ? 37 : 18)) {
        if (performance.now() - start > 160000) throw Error('Sailing simulation did not advance')
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
      a.paused = true
      a.fixed = 0
      for (const [name, p, q, f] of [
        ['wake', [-71, 8, -66], [0, 25, 0], 43],
        ['broad', [1, 7, -128], [2, 26, 0], 34],
        ['firstlight', [-98, 5, -78], [1, 26, 0], 35],
        ['lightair', [-84, 17, -68], [0, 25, 0], 39],
        ['windward', [88, 8, -62], [1, 25, 0], 39],
        ['channel', [-67, 5, -39], [-4, 17, 0], 42],
        ['swell', [-95, 6, -95], [-9, 26, 0], 30],
        ['lee', [75, 4, 108], [4, 24, 0], 32],
        ['morning', [-95, 6, -100], [-13, 29, 0], 29],
        ['aloft', [-79, 39, -84], [-12, 26, 0], 36],
        ['running', [90, 10, 70], [1, 26, 0], 38],
        ['stem', [60, 5, -29], [18, 12, 0], 39],
        ['evening', [76, 7, -83], [6, 27, 0], 36],
        ['soundings', [79, 6, -87], [2, 26, 0], 35],
        ['west', [-68, 5, -46], [-14, 16, 0], 39],
        ['spindrift', [71, 4, -63], [15, 21, 0], 39],
        ['glass', [-64, 5, 25], [-25, 10, 0], 29],
        ['dusk', [-117, 6, 91], [-2, 27, 0], 29],
        ['lanterns', [-55, 8, -12], [-29, 10.2, 0], 24],
        ['blue', [89, 4, 89], [12, 23, 0], 38],
        ['low', [-104, 4, -70], [5, 23, 0], 34],
        ['horizon', [-21, 4, -185], [-7, 19, 0], 29],
        ['breakers', [103, 3, 54], [0, 23, 0], 39],
        ['chase', [125, 4, -17], [0, 23, 0], 35],
        ['mainyard', [-36, 32, 37], [-2, 23, 0], 38],
        ['rouse', [-82, 17, -97], [-14, 24, 0], 36],
        ['headsea', [68, 3, 21], [22, 9, 0], 30],
        ['stays', [44, 13, -39], [10, 13, 0], 28],
        ['sternway', [-66, 5, 14], [-26, 9, 0], 27],
        ['watchfire', [-59, 5, 33], [-17, 12, 0], 33],
        ['tops', [-67, 58, -25], [-9, 29, 0], 41],
        ['ensign', [-63, 22, -27], [-24, 17, 0], 26],
        ['course', [-46, 14, -29], [-3, 12, 0], 27],
        ['stream', [-78, 20, 7], [-22, 5, 0], 29],
        ['counter', [-49, 3.3, 0], [-31, 6.1, 0], 26],
        ['taffrail', [-50, 4, -14], [-31, 8.1, 0], 29],
        ['gilt', [-48, 7, 17], [-31, 7, 0], 27],
        ['carved', [-57, 5, 0], [-31, 8.5, 0], 28],
        ['moonrise', [76, 2.7, 38], [9, 27, 3], 53],
        ['nightsea', [104, 4, 81], [1, 26, 0], 38],
        ['moonwake', [-78, 34, -19], [-18, 15, 0], 40],
        ['leadsman', [-82, 5, 64], [-7, 25, 0], 39],
        ['sidereal', [65, 2.9, 11], [9, 26, 0], 47],
        ['closehauled', [-65, 4, -65], [-9, 24, 0], 42],
        ['evenstar', [87, 4, 82], [4, 27, 0], 36],
        ['lastwatch', [-71, 6, -28], [-18, 14, 0], 31],
        ['dawnsea', [90, 5, -90], [1, 26, 0], 32],
        ['palesky', [-101, 5, -78], [-2, 25, 0], 31],
        ['belltime', [-62, 4, -15], [-26, 10, 0], 31],
        ['middlenight', [62, 4, 56], [5, 26, 0], 43],
        ['greysea', [94, 4, 5], [2, 26, 0], 39],
        ['rising', [109, 5, -51], [5, 29, 0], 36],
        ['silver', [85, 3, 18], [0, 30, 0], 49],
        ['lunar', [76, 4, 71], [4, 42, 0], 62],
        ['reflection', [77, 3, 86], [5, 33, 0], 50],
        ['daystar', [-102, 5, -47], [-8, 28, 0], 35],
        ['hush', [-95, 4, -79], [-10, 28, 0], 34],
        ['gold', [-94, 3, -51], [-4, 28, 0], 38],
        ['moonbeam', [71, 3, 66], [14, 34, -2], 52],
        ['moonpath', [71, 3, -6], [6, 30, 0], 55],
      ])
        a.views[name] = { p, q, f }
    }, process.argv.includes('--fresh'))
  if (printRun) await page.setViewportSize(viewport)
  const results = []
  for (const shot of chosen) {
    if (replay >= 0) {
      const [time, offset] = await page.evaluate(shipSun, [shot[5].sun, shot[5].deck])
      shot[1] = time
      shot[2] = offset
    }
    const row = await page.evaluate(async ([name, time, sunOffset, fov, pose, source, matchAlbum]) => {
      const a = window.victory
      document.activeElement.blur()
      a.paused = true
      a.go(pose ? 'marine' : name)
      const sailing = a.sim.t >= 18
      const cloud = {
        glass: 0.87,
        dusk: 1.26,
        lanterns: 0.65,
        blue: 1.12,
        low: 1.19,
        horizon: 1.54,
        breakers: 1.39,
        chase: 1.23,
        mainyard: 1.09,
        rouse: 0.87,
        headsea: 1.21,
        stays: 0.91,
        sternway: 1.12,
        watchfire: 0.84,
        tops: 0.74,
        ensign: 1.18,
        course: 1.06,
        stream: 0.83,
        moonrise: 0.12,
        nightsea: 0.57,
        moonwake: 0.35,
        leadsman: 0.62,
        sidereal: 0.15,
        closehauled: 0.74,
        evenstar: 1.02,
        lastwatch: 0.22,
        dawnsea: 0.72,
        palesky: 0.93,
        belltime: 0.3,
        middlenight: 0.75,
        greysea: 1.34,
        rising: 0.89,
        silver: 0.34,
        lunar: 0.28,
        reflection: 0.45,
        daystar: 0.78,
        hush: 0.59,
        gold: 1.13,
        moonbeam: 0.41,
        moonpath: 0.57,
        swell: 1.11,
        lee: 1.16,
        morning: 0.83,
        aloft: 0.96,
        running: 1.22,
        stem: 1.04,
        evening: 0.76,
        soundings: 0.92,
        west: 1.03,
        spindrift: 1.15,
      }[name]
      const cloudy = ['lightair', 'firstlight', 'windward', 'channel', 'wake'].includes(name)
      a.weather({
        ...a.w,
        time,
        sunOffset,
        wind: sailing ? a.w.wind : 13,
        cloud: cloud ?? (cloudy ? 0.9 : 0),
      })
      a.sim.ports = a.sim.portsWant = sailing ? 0 : 1
      if (pose) {
        a.fp.perch = true
        a.fp.deck =
          pose[1] > 8
            ? 'QD'
            : pose[1] > 6
              ? 'UGD'
              : pose[1] > 3.42
                ? 'MGD'
                : pose[1] > 1
                  ? 'LGD'
                  : pose[1] < -2
                    ? 'HOLD'
                    : 'ORL'
        a.fp.p.set(...pose.slice(0, 3))
        if (source) a.fp.deck = source.deck
        a.fp.y = pose[3]
        a.fp.x = pose[4]
      }
      a.camera.zoom =
        pose || a.fp.on ? Math.tan((65 * Math.PI) / 360) / Math.tan(((fov || 65) * Math.PI) / 360) : 1
      if (!source && !matchAlbum && !location.search.includes('dayWatch')) a.camera.zoom = 1
      a.camera.updateProjectionMatrix()
      let stable = 0,
        last = 0
      const start = performance.now()
      for (let i = 0; i < 600; i++) {
        await new Promise((r) => requestAnimationFrame(r))
        const v = a.renderer.toneMappingExposure
        stable = Math.abs(v - last) < 0.0002 ? stable + 1 : 0
        last = v
        if (i > 13 && stable >= 6 && performance.now() - start > 650) break
      }
      return {
        name,
        elapsed: a.sim.t,
        speed: a.sim.u,
        weather: a.w,
        exposure: last,
        fov: a.camera.getEffectiveFOV(),
        pose,
        world: a.camera.matrixWorld.toArray(),
        fixturePixels: a.ship.lightwork?.targets?.lamps
          ?.filter((p) => p[1] > 8.8)
          .map((p) => {
            const v = a.camera.position
              .clone()
              .set(...p)
              .applyMatrix4(a.ship.root.matrixWorld)
              .project(a.camera)
            return { p, uv: [(1 + v.x) * 0.5, (1 - v.y) * 0.5], depth: v.z }
          }),
        buffer: [a.renderer.domElement.width, a.renderer.domElement.height],
        triangles: a.renderer.info.render.triangles,
      }
    }, shot)
    if (replay >= 0) {
      row.source = shot[5]
      row.measured = await page.evaluate(measureReplay, { pose: shot[4], fov: shot[3], source: shot[5] })
    }
    if (
      (printRun || replay >= 0 || album >= 0) &&
      (row.buffer[0] < viewport.width || row.buffer[1] < viewport.height)
    )
      throw Error('Print size would require upsampling')
    if (errors.length) throw Error(errors.join(' ').slice(0, 500))
    const frame = await page.screenshot({ type: 'jpeg', quality: 97 })
    if (process.argv.includes('--geometry') && !results.length) {
      const { section } = await import('./section.mjs')
      const chunks = []
      await page.exposeFunction('takeSection', (data) => {
        chunks.push(Buffer.from(data, 'base64'))
      })
      const zone =
        ['stern', 'upper', 'lower', 'orlop', 'hold', 'sickbay', 'gunroom', 'forecastle'].find((key) =>
          process.argv.includes('--' + key)
        ) ?? 'battery'
      const { stamp, ...header } = await page.evaluate(section, {
        zone,
        surround: process.argv.includes('--surround'),
      })
      if (stamp) save('stamp.png', Buffer.from(stamp.split(',')[1], 'base64'))
      save('section.bin', Buffer.concat(chunks))
      save('section.json', JSON.stringify(header, null, 2))
      if (process.argv.includes('--stern')) {
        const { floorcloth } = await import('../src/floorcloth.js')
        const rug = await page.evaluate(
          floorcloth.toString().replace(/^function floorcloth/, '(function floorcloth') +
            ')({CanvasTexture:class{constructor(canvas){this.image=canvas}}}).image.toDataURL()'
        )
        save('floorcloth.png', Buffer.from(rug.split(',')[1], 'base64'))
      }
      console.log(header.parts)
    }
    save(row.name + '.jpg', frame)
    if (process.argv.includes('--lamp-check')) {
      // The lamp control fades over real time, even with the sea frozen.
      // Give both transitions identical time and verify a stationary lens.
      const switchLamps = async (lit) => {
        const state = await page.evaluate(async (on) => {
          const a = window.victory
          if (!a.paused) throw Error('Pause for lamp comparison')
          const step = a.fixed
          a.lamps = on
          a.fixed = 0.1
          for (let i = 0; i < 24; i++) await new Promise(requestAnimationFrame)
          a.fixed = step
          return {
            t: a.sim.t,
            exposure: a.renderer.toneMappingExposure,
            world: a.camera.matrixWorld.toArray(),
          }
        }, lit)
        if (state.t !== row.elapsed || state.world.some((x, i) => Math.abs(x - row.world[i]) > 1e-6))
          throw Error('Lamp check moved the camera')
        return state
      }
      const control = await switchLamps(false)
      const dark = await page.screenshot({ type: 'jpeg', quality: 97 })
      save(row.name + '-unlit.jpg', dark)
      row.unlit = { ...control, sha256: createHash('sha256').update(dark).digest('hex') }
      await switchLamps(true)
    }
    results.push({ ...row, sha256: createHash('sha256').update(frame).digest('hex') })
    console.log(row.name, row.exposure, row.triangles)
  }
  if (process.argv.includes('--route')) {
    const route = await page.evaluate(async () => {
      const a = window.victory
      a.go('lgd')
      a.fp.perch = false
      a.fp.y = 0
      if (!a.walker.put(-9.69, 1.02, 0)) throw Error('Ladder approach blocked')
      const start = { ...a.walker.p }
      a.paused = false
      a.fp.jy = 1
      let climbing = false
      for (let frame = 0; frame < 600; frame++) {
        await new Promise(requestAnimationFrame)
        if (a.fp.trip) climbing = true
        else if (climbing) break
      }
      a.fp.jy = 0
      a.paused = true
      const end = { ...a.walker.p }
      if (!climbing || a.fp.trip || end.y - start.y < 2) throw Error('Incomplete ladder passage')
      return { start, end, climbing }
    })
    route.crossings = await page.evaluate(crossings, false)
    save('route.json', JSON.stringify(route))
    console.log(route)
  }
  save(
    'report.json',
    JSON.stringify(
      {
        device,
        mode,
        watch,
        sky,
        refit,
        baseline: baseline?.info,
        viewport,
        chrome: browser.version(),
        results,
      },
      null,
      2
    )
  )
} finally {
  await browser?.close()
  await new Promise((done) => server.httpServer.close(done))
}
