import { binnacleX, bowlY, binnacleBase, wheelX } from './helmLayout.js'
import { floodSystem } from './deckWash.js'
import { studding } from './studding.js'
import { tempest } from './tempest.js'
import { atlas } from './atlas.js'
import { northAngle } from './bearing.js'
import { gangways } from './gangway.js'
import { photoMode } from './photo.js'
import { lens } from './lens.js'
import { telemetry, stabilize } from './budget.js'
import { uniformWrites } from './uniformWrites.js'
import { primeShip } from './primer.js'
import { hands } from './hands.js'
import { companionways, moveRig, shroudPath, jumpFromRig, rigHint } from './ladders.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import * as THREE from 'three/webgpu'
import {
  uniform,
  depthToViewZ,
  abs,
  exp,
  pass,
  screenUV,
  Fn,
  If,
  vec2,
  float,
  smoothstep,
  length,
  vec3,
  vec4,
  mix,
  renderOutput,
  saturation,
} from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { S, rigSun, setSun, makeSky, Clouds, light } from './sky.js'
import raftsURL from './materials/rafts.webp'
import foamURL from './materials/foam.webp'
import { stations, sprayBand, hullWidth, impactRate, sprayLaunch, waterMark } from './wake.js'
import kelvinURL from '/ship/kelvin.bin?url'
import { condition, hullElevation, readKelvin } from './kelvin.js'
import {
  W,
  spec,
  rebuild,
  settle,
  compute,
  makeOcean,
  setHull,
  initWake,
  prepareWaves,
  height,
} from './ocean.js'
import { loadShip, U, T, gustPh, soak, deckY, sheer, bones } from './ship.js'
import { Sim } from './sim.js'
import { controller } from './gamepad.js'
import { soundSettings } from './soundscape.js'
import { Sound } from './audio.js'
import { Fx } from './fx.js'
import { batteryClock } from './batteryClock.js'
import { UI, sailName } from './ui.js'
import { Walker, loadSolid } from './walk.js'

import { squall, profile, rendererMenu, readWeather, setWeather } from './settings.js'
import { qa } from './qa.js'
import { carried } from './wind.js'
const $ = (s) => document.querySelector(s),
  D = Math.PI / 180,
  // Share of the indoor exposure gain withheld from the sea and sky.
  EYE_HOLD = 0.75,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches
function prepareFilters(renderer, sp, scene, camera, amber) {
  const post = new THREE.RenderPipeline(renderer),
    optics = lens(sp, scene, camera, profile),
    smoke = uniform(0),
    // The output transform expects premultiplied colour. Consume the
    // transmission mask below and present the composite as opaque.
    col = vec4(optics.color.rgb, mix(optics.color.a, 1, smoke))
  const contact = ao(sp.getTextureNode('depth'), null, camera)
  contact.radius.value = 0.46
  contact.thickness.value = 0.23
  contact.scale.value = 1.24
  contact.samples.value = 12
  // Joint bilateral tent. Reject foreground samples at rope / sky boundaries.
  const aoTex = contact.getTextureNode(),
    depth = sp.getTextureNode('depth')
  const viewZ = (uv) => depthToViewZ(depth.sample(uv).r, float(camera.near), float(camera.far), camera)
  const z = viewZ(screenUV).toVar(),
    offset = screenUV.fwidth().mul(1.16)
  let average = aoTex.r.mul(4),
    weights = float(4)
  for (const [x, y] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ]) {
    const uv = screenUV.add(offset.mul(vec3(x, y, 0).xy))
    const w = exp(abs(viewZ(uv).sub(z)).mul(-5.12)).mul(x * y === 0 ? 2 : 1)
    average = average.add(aoTex.sample(uv).r.mul(w))
    weights = weights.add(w)
  }
  const ambientVisibility = average.div(weights).clamp(0, 1)
  const surfaceShade = ambientVisibility
    .mul(0.82)
    .add(0.18)
    .mul(mix(1, ambientVisibility.mul(0.38).add(0.62), smoothstep(9, 2, abs(z))))
  // Retain only the contribution of the opaque layer behind the smoke.
  // Its front-to-back transmission is already in the colour buffer's alpha.
  const obscured = sp.getTextureNode().a.oneMinus().clamp(0, 1).mul(smoke)
  const shade = mix(surfaceShade, 1, obscured)
  // An isolated HDR sample from a glossy fitting can light up a whole
  // bench for one frame. Limit energy entering the blur, leaving the
  // directly viewed flame, sun and exterior pass untouched.
  const peak = col.r.max(col.g).max(col.b)
  const spill = vec4(col.rgb.div(peak.div(8).max(1).mul(W.inboard).add(W.inboard.oneMinus())), col.a)
  // Suppress single-sample flashes on dark interior seams. Test only
  // bright fragments and leave features supported by a neighbour intact.
  // Explicit LOD keeps the texture reads valid inside divergent flow.
  const filtered =
    profile.temporal || profile.reflect
      ? col
      : Fn(() => {
          const color = col.toVar()
          const pixel = screenUV.fwidth().toVar()
          If(W.inboard.greaterThan(0).and(peak.greaterThan(0.045)), () => {
            const support = float(0).toVar()
            for (const [dx, dy] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              const adjacent = optics.color
                .sample(screenUV.add(pixel.mul(vec2(dx, dy))))
                .level(0)
                .rgb.toVar()
              support.assign(support.max(adjacent.r.max(adjacent.g).max(adjacent.b)))
            }
            const limit = support.mul(3).add(0.018)
            const weight = W.inboard.mul(smoothstep(0.09, 0.025, support))
            color.rgb.mulAssign(mix(1, limit.div(peak).min(1), weight))
          })
          return color
        })()
  const bl = bloom(spill, squall ? 0.21 : 0.128, 0.37, squall ? 1.65 : 2.1),
    vg = smoothstep(1.05, 0.35, length(screenUV.sub(0.5).mul(vec3(1.15, 1, 1).xy)))
      .mul(0.28)
      .add(0.72)
  post.outputColorTransform = false
  const gr = saturation(
    renderOutput(
      filtered
        .mul(shade)
        .add(bl.mul(amber.mul(-0.73).add(1)))
        .mul(vg)
    ).rgb,
    1.046
  )
  post.outputNode = vec4(mix(gr, smoothstep(0, 1, gr), 0.19), 1)
  if (squall) {
    // Split tone in display space. Fade the grade away in dark cabins.
    const rgb = gr.toVar(),
      luma = rgb.r.mul(0.213).add(rgb.g.mul(0.715)).add(rgb.b.mul(0.072))
    const key = smoothstep(0.34, 0.86, luma)
    const dye = mix(vec3(0.82, 0.96, 1.045), vec3(1.06, 1.006, 0.935), key)
    const grade = saturation(rgb.mul(dye), 0.91)
    const print = mix(grade, smoothstep(0.01, 1, grade), 0.27)
      .mul(0.977)
      .add(vec3(0.009, 0.014, 0.021))
    post.outputNode = vec4(mix(gr, print, smoothstep(0.012, 0.14, luma)), 1)
  }
  // Restrained aerial perspective between the observer and the ship.
  // Keep cabin exposures and the analytic sky intact.
  const air = smoothstep(32, 230, abs(z))
    .mul(smoothstep(240, 540, abs(z)).oneMinus())
    .mul(S.day)
  post.outputNode = vec4(mix(post.outputNode.rgb, vec3(0.633, 0.71, 0.76), air.mul(0.061)), 1)
  const stormLight = uniform(0)
  const lensWash = uniform(0)
  const gradeEnabled = uniform(1)
  post.outputNode = mix(renderOutput(col.mul(shade)), post.outputNode, gradeEnabled)
  // Mist extinguishes contrast toward the horizon in a gale.
  const dry = post.outputNode
  const haze = smoothstep(24, 235, abs(z))
  post.outputNode = vec4(
    mix(dry.rgb, mix(dry.rgb.mul(vec3(0.69, 0.78, 0.87)), vec3(0.27, 0.33, 0.4), haze.mul(0.64)), stormLight),
    1
  )
  // Flecks across the eye disperse after a wave sweeps the observer.
  const filmed = post.outputNode
  post.outputNode = Fn(() => {
    const rgb = filmed.rgb.toVar()
    If(lensWash.greaterThan(0.01), () => {
      const drops = screenUV.mul(vec2(43, 26)).add(vec2(0, T.mul(0.52)))
      const cell = drops.floor()
      const seed = cell.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract()
      const beads = length(
        drops.fract().sub(vec2(seed.mul(5.7).fract(), seed.mul(12.3).fract()).mul(0.7).add(0.15))
      )
      const speck = smoothstep(0.12, 0.025, beads).mul(smoothstep(0.72, 0.98, seed))
      rgb.assign(mix(rgb, vec3(0.67, 0.78, 0.81), lensWash.mul(speck.mul(0.34).add(0.09))))
    })
    return vec4(rgb, 1)
  })()
  // Absorption increases with path length and removes red first.
  const attenuation = exp(vec3(-0.116, -0.054, -0.047).mul(abs(z).min(110)))
  const fogSea = vec3(0.034, 0.218, 0.247).mul(S.day.mul(0.85).add(0.15))
  post.outputNode = vec4(
    mix(post.outputNode.rgb, mix(fogSea, post.outputNode.rgb, attenuation), W.submerged),
    1
  )
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('exposureDebug')) {
    const rgb = post.outputNode.rgb
    const hot = rgb.r.max(rgb.g).max(rgb.b).greaterThan(0.992)
    const card = renderOutput(vec4(0.18, 0.18, 0.18, 1)).rgb
    const patch = length(screenUV.sub(0.5)).lessThan(0.038)
    post.outputNode = vec4(patch.select(card, hot.select(vec3(1, 0, 0.25), rgb)), 1)
  }
  return { post, optics, contact, gradeEnabled, stormLight, lensWash, smoke }
}

function fail(message, graphics = false) {
  const url = new URL(location.href)
  const automatic = !url.searchParams.get('render')
  url.searchParams.set('render', 'aboard')
  // A renderer may already have claimed the canvas. Start WebGL on a clean
  // page, preserving any other options and avoiding a fallback loop.
  if (graphics && automatic) {
    location.replace(url)
    return
  }
  $('#bar').hidden = true
  $('#loadmsg').textContent = message
  const link = document.createElement('a')
  link.href = url.href
  link.textContent = 'Walk the ship with WebGL'
  link.className = 'walkFallback'
  $('#loadmsg').after(link)
}
const st = (p, m) => {
  $('#bar').value = p
  $('#loadmsg').textContent = m
}
// A browser may not paint between successive awaited microtasks. Yield
// between the CPU-heavy fits, including in tabs without animation frames.
function loading(progress, stage) {
  st(progress, stage)
  return new Promise((resolve) => setTimeout(resolve, 0))
}
async function boot(check) {
  performance.mark('victory:boot')
  let renderer
  try {
    if (!(await check)) throw Error('No WebGPU adapter available')
    renderer = new THREE.WebGPURenderer({
      canvas: $('#view'),
      antialias: Boolean(profile.msaa),
      outputBufferType: THREE.HalfFloatType,
      reversedDepthBuffer: true,
      powerPreference: 'high-performance',
      requiredLimits: {},
    })
    await renderer.init()
    if (!renderer.backend.isWebGPUBackend) throw Error('WebGPU initialization failed')
  } catch (error) {
    console.warn('WebGPU unavailable', error)
    return fail('Desktop rendering needs a working WebGPU adapter. You can still explore every deck.', true)
  }
  uniformWrites(renderer.backend)
  performance.mark('victory:device')
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.047, 40000)
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  // Warm low directional daylight independently of sky and lamp colour.
  const amber = smoothstep(0.52, 0.14, S.light.y).mul(S.day)
  const sunTint = new THREE.Vector3(1, 1, 1)
  sun.colorNode = rigSun.mul(uniform(sunTint))
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 10, far: 330 })
  sun.shadow.bias = -0.000095
  sun.shadow.normalBias = 0.018
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target)
  const snap = stabilize(sun)
  let ocean,
    exposure = 0,
    expoWant = 0.9,
    inside = 0
  const pm = new THREE.PMREMGenerator(renderer),
    envScene = new THREE.Scene(),
    envSky = makeSky(true)
  envScene.add(envSky)
  let env,
    envT = 0,
    envDirty = true
  const sp = pass(scene, camera)
  let skyState, preparedSky, preparedOcean, earlyFilters
  function celestial(w) {
    const el = 42 * Math.sin(((w.time / 60 - 6.35) / 11.2) * Math.PI) - 1
    const h = (w.time / 60 - 6.35) / 11.2,
      e2 = h > 0 && h < 1 ? el : Math.max(-20, -1 - 90 * Math.min(Math.abs(h), Math.abs(h - 1)))
    const sunEl = Math.min(e2, 41)
    const moon = setSun(sunEl, w.cloud, (13 + (w.sunOffset ?? 0) + 180 * THREE.MathUtils.clamp(h, 0, 1)) * D)
    skyState = { sunEl, moon, weather: { time: w.time, cloud: w.cloud, sunOffset: w.sunOffset } }
    return skyState
  }
  const priming = []
  const releasePrime = []
  const prime =
    profile.msaa && !qa.size && !new URLSearchParams(location.search).has('inspectLight')
      ? (M, fittings) => {
          if (!priming.length) {
            env = pm.fromScene(envScene, 0, 1, 30000)
            scene.environment = env.texture
            envT = -Infinity
            // Cloud density and sunlight are independent of hull assembly.
            // Queue them now, after texture transfers but before the CPU
            // builds the battery. Recheck the controls when the ship is ready.
            celestial(readWeather())
            Clouds.init(renderer)
            performance.mark('victory:clouds')
            preparedSky = makeSky()
            preparedOcean = makeOcean()
            prepareWaves(renderer)
            // Compile the real post-processing chain on an empty scene
            // behind the loading screen. Only for the single-view MSAA
            // path. Temporal resolve and SSR need the finished materials.
            earlyFilters = prepareFilters(renderer, sp, scene, camera, amber)
            earlyFilters.post.render()
            performance.mark('victory:filters')
          }
          // A slow hull compilation can still be in flight once the
          // prop layouts exist. Both sets use independent sample meshes.
          priming.push(
            primeShip(renderer, scene, sp, M, fittings, [preparedSky, preparedOcean, preparedOcean.breakers])
              .then((free) => {
                releasePrime.push(free)
              })
              .catch((error) => {
                console.warn('Deferred pipeline preparation unavailable', error)
              })
          )
        }
      : null
  st(8, 'Rigging')
  const seaData = Promise.all([
    new THREE.TextureLoader().loadAsync('noise.webp'),
    fetch('ship/hull.bin').then((r) => {
      if (!r.ok) throw Error('Missing hull field')
      return r.arrayBuffer()
    }),
    loadSolid('ship/solid.vox'),
    loadSolid('ship/passages.vox'),
    new THREE.TextureLoader().loadAsync(foamURL),
    new THREE.TextureLoader().loadAsync(raftsURL),
    readKelvin(kelvinURL),
  ]).then(([noise, hull, solid, passages, foam, rafts, field]) => {
    const hb = new Float32Array(hull)
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping
    noise.colorSpace = THREE.NoColorSpace
    noise.anisotropy = 8
    noise.generateMipmaps = true
    noise.minFilter = THREE.LinearMipmapLinearFilter
    setHull(hb)
    foam.wrapS = foam.wrapT = THREE.RepeatWrapping
    foam.colorSpace = THREE.NoColorSpace
    rafts.wrapS = rafts.wrapT = THREE.RepeatWrapping
    rafts.colorSpace = THREE.NoColorSpace
    renderer.initTexture(foam)
    renderer.initTexture(rafts)
    initWake(noise, foam, rafts, field)
    performance.mark('victory:water')
    return [noise, hb, solid, passages, foam, field, rafts]
  })
  const [ship, [noise, hbA, solid, passages, foam, field, rafts]] = await Promise.all([
    loadShip(
      seaData.then(([texture]) => texture),
      (e) => st(8 + 23 * Math.min(1, e.loaded / (e.total || 6.7e6)), 'Rigging'),
      renderer,
      loading,
      prime
    ),
    seaData,
  ])
  await Promise.all(priming)
  st(79, 'Bending sail')
  performance.mark('victory:ship')
  const towLayer = new THREE.Vector2(),
    towWeights = new THREE.Vector4()
  const sky = preparedSky ?? makeSky()
  scene.add(sky, ship.root)
  if (!new URLSearchParams(location.search).has('dayWatch'))
    gangways(THREE, ship.root, false, ship.gangwayTimber)
  const sim = new Sim(ship),
    snd = new Sound(),
    fx = new Fx(scene, noise, rafts)
  const { post, optics, contact, gradeEnabled, stormLight, lensWash, smoke } =
    earlyFilters ?? prepareFilters(renderer, sp, scene, camera, amber)
  $('#filter').onclick = () => {
    gradeEnabled.value = 1 - gradeEnabled.value
    $('#filter').setAttribute('aria-pressed', String(!!gradeEnabled.value))
    $('#filter').textContent = gradeEnabled.value ? 'Filter on' : 'Filter off'
  }
  const detail = (t, d, x, y, z, a, b, c) => ({
    g: 'details',
    t,
    b: [x, y, z],
    detail: d,
    y: Math.atan2(z - c, a - x) / D,
    x: Math.atan2(b - y, Math.hypot(z - c, a - x)) / D,
  })
  const views = {
    lockerFlags: detail('Signal locker', 'POOP', -28.45, 12.12, 1.24, -30.2, 11.89, 0),
    headrail: detail('Head rails', 'QD', 31.1, 10.65, 5.18, 28.6, 8.17, 2.3),
    quarterlights: detail('Quarter galleries', 'POOP', -33.7, 9.6, 12, -30, 8, 6),
    aftlamp: detail('Stern lantern', 'POOP', -35.36, 15.87, 1.2, -33.44, 15.69, 0),
    gammon: detail('Gammoning', 'QD', 32, 13.6, 2.1, 32, 11.6, 0),
    channels: detail('Main deadeyes', 'QD', -3.68, 8.25, 10, -3.52, 7.83, 7.21),
    canvaswork: detail('Main yard', 'POOP', -6, 24, -9, -2, 23, -9),
    dressings: detail('Surgical instruments', 'ORL', -14.11, -0.243, 0.42, -14.63, -0.8, 0.013),
    messKit: detail('Mess kit', 'LGD', 0.913, 2.031, 5.31, 1.38, 1.43, 6.16),
    wool: detail('Dress coat', 'UGD', -19.71, 6.94, -2.27, -20.1, 6.86, -1.28),
    canvas: detail('Hammock lashings', 'MGD', 5.02, 4.85, 2.38, 6.17, 4.54, 3.27),
    dunnage: detail('Cask stowage', 'HOLD', 6.32, -4.84, 0.1, 8.21, -4.73, 1.48),
    trucks: detail('Gun carriage', 'MGD', 2.17, 3.38, 3.98, 3.1, 3.49, 5.75),
    helmkit: detail('Compass cards', 'QD', binnacleX - 0.54, 9.99, 0, binnacleX, bowlY + 0.068, 0),
    forepeak: detail('Forepeak lining', 'ORL', 21.96, -0.03, 0.49, 22.76, -0.08, 0),
    bows: detail('Forward bulkhead', 'MGD', 22.67, 4.85, 1.06, 25.9, 4.78, 0),
    oil: detail('Marine painting', 'UGD', -20.1, 7.36, 2.87, -18.95, 7.33, 2.88),
    plank: detail('Orlop desk', 'ORL', -18.11, -0.27, 1.32, -18, -0.82, 0),
    plait: detail('Galley stores', 'MGD', 20.34, 5.05, 0.81, 20.84, 4.79, 2.2),
    rolls: detail('Cabin chart tub', 'UGD', -25.88, 7.722, 3.46, -25.2, 7.15, 4.05),
    foliage: detail('Carved gallery brackets', 'POOP', -32.95, 7.44, 6.48, -31.3, 7.96, 5.91),
    shield: detail('Bow supporters', 'QD', 34.92, 9.1, 2.21, 32.98, 9.22, 0.25),
    screens: detail('Cockpit screens', 'ORL', -17.075, 0.11, 1.17, -17.775, -0.234, 2.54),
    rack: detail('Arms rack', 'UGD', -13.24, 6.46, -2.19, -13.95, 6.36, -3.1),
    marine: detail('Marine coat', 'MGD', -16.6, 4.97, 1.158, -16.6, 4.914, 0.18),
    armslocker: detail('Quarterdeck chest', 'QD', -11.54, 8.99, 2.39, -11.6, 8.2, 3.11),
    foresheet: detail('Foremast falls', 'QD', 18.37, 9.32, 0.63, 20, 8.67, 0.05),
    binnacle: detail(
      'Binnacle',
      'QD',
      binnacleX + 1.25,
      bowlY + 0.14,
      1.34,
      binnacleX - 0.02,
      binnacleBase + 0.884,
      0
    ),
    hatchNet: detail('Hatch netting', 'UGD', -6.38, 6.71, 2.11, -8.35, 6.02, 0.67),
    portIron: detail('Gunport lids', 'MGD', 2.54, 3.37, 9.86, 1.3, 4.35, 7.28),
    sternMess: detail('Aft windows', 'MGD', -27.45, 6.07, 1.64, -31, 6.19, 0),
    berth: detail('Admiral’s cot', 'UGD', -15.75, 7.309, 2.222, -16.9, 6.97, 3.42),
    cabinCot: detail('Hardy’s cot', 'QD', -20.79, 9.76, 2.11, -22, 9.39, 3.2),
    firebuckets: detail('Fire buckets', 'LGD', 11.93, 2.29, 2.81, 9.91, 2.33, 3.95),
    mizzenFoot: detail('Mizzen partners', 'POOP', -19.31, 12.33, 1.94, -19.6, 10.89, 0),
    voyage: detail('Cook’s Voyage', 'UGD', -30.82, 8.213, -1.36, -30.973, 7.747, -1.36),
    book: detail('Marine Dictionary', 'QD', -25.92, 10.065, 0.377, -25.92, 9.655, 0.259),
    chart: detail('Chart table', 'QD', -26.69, 10.52, 0.429, -26.69, 9.638, -0.062),
    lantern: detail('Lantern', 'QD', -24.58, 10.29, -1.938, -25, 10.29, -2),
    taper: detail('Candlelight', 'UGD', -19.97, 7.684, 0.12, -20.7, 7.389, 0),
    decanter: detail('Claret', 'UGD', -26.84, 7.72, 1.98, -27.27, 7.6, 1.65),
    needlework: detail('Stern fittings', 'MGD', -29.35, 6.18, 0.48, -31.36, 6.4, 0),
    linen: detail('Bed ticking', 'UGD', -16.76, 6.91, 2.41, -16.91, 6.72, 3.27),
    drawer: detail('Tool drawer', 'UGD', -1.8, 6.008, 2.428, -1.797, 5.91, 3.224),
    locker: detail('Tool cupboard', 'UGD', -1.82, 5.86, 2.19, -1.797, 5.675, 3.229),
    joiners: detail('Tool board', 'UGD', -1.24, 6.79, 2.22, -1.407, 6.37, 3.745),
    chest: detail('Cockpit chest', 'ORL', -13.58, -0.62, 4.12, -13.35, -1.205, 3),
    copper: detail('Cook’s bench', 'MGD', 18.61, 4.96, 2.24, 19.47, 4.25, 3.1),
    plumes: detail('Stern trophies', 'POOP', -36.65, 13.62, 0.56, -33.21, 13.08, 0),
    alcove: detail('Bed hangings', 'QD', -20.69, 9.56, 1.997, -22, 9.25, 3.22),
    floorlight: detail('Stern daylight', 'UGD', -25.12, 7.43, -2.65, -30.75, 7.225, -1.32),
    soffit: detail('Deck beams', 'UGD', -26.43, 7.52, -1.64, -26.56, 10.56, -1.7),
    windowSeat: detail('Window seats', 'UGD', -29.35, 7.93, 1.94, -30.42, 7.55, 1.69),
    joinery: detail('Cabin joinery', 'UGD', -25.33, 7.035, -2.87, -26.69, 7.159, -1.65),
    pikes: detail('Boarding pikes', 'QD', 21.5, 9.48, 1.72, 21.36, 8.53, 0.59),
    cooper: detail('Cooperage', 'UGD', -12.29, 6.96, 4.9, -12.7, 6.15, 5.96),
    bench: detail('Carpenter’s bench', 'UGD', -1.64, 6.98, 2.8, -1.4, 6.07, 3.5),
    medicine: detail('Medicine press', 'ORL', -14.06, -0.12, -1.32, -14.625, -0.228, -2.4),
    physic: detail('Surgeon’s kit', 'ORL', -13.72, -0.43, 0.25, -14.18, -0.7, -0.19),
    stove: detail('The hearth', 'MGD', 16.618, 4.365, 0.234, 17.412, 4.162, 0),
    dresser: detail('Galley dresser', 'MGD', 17.169, 4.71, 0.352, 15.788, 4.445, 0),
    compass: detail('Box compass', 'QD', -26.135, 10.28, -0.039, -25.862, 9.737, -0.312),
    portrait: { g: 'sea', t: 'Under full sail', p: [38, 4, 127], q: [4, 26, 0], f: 39 },
    quarter: { g: 'sea', t: 'Weather quarter', p: [-81, 16, -76], q: [3, 27, 0], f: 39 },
    headwork: { g: 'sea', t: 'Head rails', p: [39, 6, 15], q: [28, 7, 1.6], f: 38 },
    entryport: { g: 'sea', t: 'Entry port', p: [5.9, 3.56, 13.4], q: [3, 4.25, 7.6], f: 34 },
    bow: { g: 'sea', t: 'Off the bow', p: [82, 8, 62], q: [2, 23, 0], f: 42 },
    beam: { g: 'sea', t: 'Broadside', p: [2, 14, 146], q: [2, 24, 0], f: 36 },
    galleries: { g: 'sea', t: 'Stern galleries', p: [-51, 7.2, 6.7], q: [-31, 9.65, 0], f: 40 },
    stern: { g: 'sea', t: 'Under the stern', p: [-62, 7, 17], q: [-24, 12, 0], f: 36 },
    dive: { g: 'sea', t: 'Below the waterline', p: [28, -4.8, 14], q: [14, 2.1, 3], f: 65 },
    wave: { g: 'sea', t: 'From a wave top', p: [44, 3.2, 27], q: [6, 17, 0], f: 58 },
    high: { g: 'sea', t: 'Gull’s eye', p: [-84, 98, -74], q: [6, 12, 0], f: 44 },
    section: { g: 'sea', t: 'Side elevation', p: [0, 5, 96], q: [0, 4.6, 0], f: 34 },
    steercompass: { g: 'deck', t: 'Helm compasses', b: [binnacleX - 0.72, 'QD', 0.55], y: 0, x: -21 },
    belfry: { g: 'deck', t: 'Ship’s bell', b: [14.65, 'QD', 1.5], y: 142, x: 14 },
    skylight: { g: 'deck', t: 'Skylight', b: [-21.6, 'POOP', 1.7], y: 160, x: -16 },
    helm: { g: 'deck', t: 'At the wheel', b: [wheelX + 1.07, 'QD', 1.33], y: 129, x: -15, n: 'Quarterdeck' },
    qd: { g: 'deck', t: 'Quarterdeck', b: [-13.4, 'QD', 2.7], y: -6, x: 6 },
    waist: { g: 'deck', t: 'Gangway and boats', b: [11.6, 'QD', -5.3], y: -158, x: -4 },
    fcsle: { g: 'deck', t: 'Forecastle', b: [23.25, 'QD', -2.1], y: 171, x: 12 },
    poop: { g: 'deck', t: 'Poop', b: [-29.2, 'POOP', 1.6], y: -4, x: 6 },
    top: { g: 'deck', t: 'Maintop', b: [-5.6, 26.1, 1.5], y: -20, x: -8 },
    sprit: { g: 'deck', t: 'Bowsprit end', b: [44.2, 19.6, 1.2], y: 153, x: -15 },
    cabin: { g: 'below', t: 'Great Cabin', b: [-24.6, 'UGD', 2.85], y: 148, x: -11 },
    dining: { g: 'below', t: 'Dining cabin', b: [-19.5, 'UGD', 1.9], y: 158, x: -10 },
    hardy: { g: 'below', t: 'Captain’s cabin', b: [-24.3, 'QD', -1.6], y: 192, x: -9 },
    ward: { g: 'below', t: 'Wardroom', b: [-21.0, 'MGD', 0.9], y: 176, x: -9 },
    galley: { g: 'below', t: 'Galley', b: [17.158, 'MGD', 1.29], y: 128, x: -14 },
    sick: { g: 'below', t: 'Sick berth', b: [16.6, 'UGD', 3.2], y: -5, x: -6 },
    battery: { g: 'below', t: 'At the guns', b: [3.45, 'MGD', 3.6], y: -58, x: -23 },
    gangway: { g: 'deck', t: 'Starboard gangway', b: [3, 'MGD', 11.4], y: 154, x: 0 },
    mgd: { g: 'below', t: 'Middle gun deck', b: [-0.9, 'MGD', 1.0], y: 2, x: -4 },
    lgd: { g: 'below', t: 'Lower gun deck', b: [12.0, 'LGD', 2.2], y: 176, x: -4 },
    orlop: { g: 'below', t: 'Surgeon’s cockpit', b: [-11.3, 'ORL', 0.9], y: 176, x: -8 },
    cable: { g: 'below', t: 'Cable tier', b: [7.85, 'ORL', 1.28], y: -48, x: -18 },
    hold: { g: 'below', t: 'Hold', b: [5.6, 'HOLD', 0.5], y: 178, x: 2 },
    mag: { g: 'below', t: 'Magazine', b: [18.2, 'HOLD', 0.65], y: 167, x: 1 },
  }
  const ctl = new OrbitControls(camera, renderer.domElement)
  Object.assign(ctl, {
    enableDamping: true,
    dampingFactor: 0.07,
    minDistance: 6,
    maxDistance: 900,
    maxPolarAngle: 1.72,
    zoomSpeed: 0.8,
    enablePan: true,
  })
  const pollPad = controller()
  const keys = new Set(),
    raw = new THREE.Raycaster(),
    fp = {
      p: V(0, 0, 0),
      y: 0,
      x: 0,
      on: false,
      deck: null,
      perch: false,
      locked: false,
      climb: null,
      helm: false,
      jump: false,
      jx: 0,
      jy: 0,
      soft: false,
      ex: 0,
      ey: 0,
    },
    walker = new Walker(passages, solid),
    off = V(0, 0, 0)
  let fly = null,
    press = null
  const battery = batteryClock()
  const app = (window.victory = {
    surfaceStats: ship.surfaceStats,
    skyStats: Clouds.budget,
    S,
    walker,
    sim,
    snd,
    ship,
    fx,
    views,
    camera,
    ctl,
    fp,
    renderer,
    scene,
    lamps: true,
    paused: qa.size > 0,
    drift: !calm,
    sun,
    sunTint,
    go(k) {
      const v = views[k]
      cur = k
      ctl.maxPolarAngle = k === 'dive' ? 2.75 : 1.72
      for (const q in views) views[q].b?.setAttribute('aria-current', q === k)
      fly = null
      if (v.b && Array.isArray(v.b)) return
      app.grip?.release()
      fp.trip = null
      fp.top = null
      aimed = null
      fp.climb = null
      fp.helm = false
      $('#rescue').hidden = !v.bd
      if (v.bd) {
        fp.on = true
        ctl.enabled = false
        const [x, d, z] = v.bd
        fp.perch = k === 'sprit' || !!v.detail
        if (v.detail) {
          fp.p.set(x, d, z)
          fp.deck = v.detail
        } else if (fp.perch) {
          fp.p.set(x, d + 1.5, z)
          fp.deck = 'TOP'
        } else {
          walker.crouch = false
          walker.put(
            x,
            d === 'HOLD' ? J.decks.HOLD + 0.3 : typeof d === 'string' ? deckY(x, J.decks[d], z) + 0.05 : d,
            z
          )
          sync()
        }
        fp.y = v.y * D
        fp.x = v.x * D
        camera.fov = 65 * (innerWidth < innerHeight ? 1.25 : 1)
        size()
        mode()
      } else {
        fp.on = false
        if (fp.soft) unlock()
        if (document.pointerLockElement) document.exitPointerLock()
        mode()
        size()
        ctl.enabled = true
        camera.fov = v.f * (innerWidth < innerHeight ? 1.5 : 1)
        const R = new THREE.Matrix4().makeRotationY(sim.yaw),
          o = V(sim.x, 0, sim.z)
        off.set(...v.q).applyMatrix4(R)
        ctl.target.copy(off).add(o)
        camera.position
          .set(...v.p)
          .applyMatrix4(R)
          .add(o)
        ui?.hint(
          'Drag to look, scroll to close in. Click a sail, a gun or the bell to work it. Q and E steer.'
        )
      }
      camera.updateProjectionMatrix()
    },
    walk() {
      if (fp.on) return app.go('quarter')
      $('#tabs [aria-expanded=true]')?.click()
      app.go('qd')
      $('#view').focus({ preventScroll: true })
      lock()
    },
    use() {
      if (grip.held) {
        grip.release()
        aimed = null
        return
      }
      if (fp.trip) return
      if (fp.helm) {
        fp.helm = false
        return
      }
      if (fp.climb) return
      const r = el.getBoundingClientRect()
      cast({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })?.f?.()
    },
    climb(m, s, down) {
      const x = m.x - 2.4,
        deck = m.name === 'mizzen' ? 'POOP' : 'QD'
      const C = shroudPath(m, s, app.hb(x, deck), deckY(x, J.decks[deck]), walker.p)
      const L = C.getLength()
      fp.climb = {
        landing: (...a) => walker.landing(...a),
        P: C.points,
        C,
        L,
        d: down ? L : 0,
        m,
        s,
        up: !down,
        eye: walker.eye,
      }
      if (!down) {
        fp.x = 0.69
        fp.y = (-s * Math.PI) / 2
      }
      snd.rope()
    },
    turn(d) {
      const a = Math.floor(sim.wheel * 11)
      sim.helmsman = false
      sim.wheel = THREE.MathUtils.clamp(sim.wheel + d, -1, 1)
      if (Math.floor(sim.wheel * 11) !== a) snd.tick()
      ui.steady()
    },
    toggleSail(n) {
      const s = ship.sails[n]
      s.want = s.want > 0.5 ? 0 : 1
      ui.pick(n)
      snd.rope()
      ui.say(`${s.want ? 'Set' : 'Furl'} the ${sailName(n).toLowerCase()}`)
    },
    ports(o) {
      if (!o) battery.cancel()
      sim.portsWant = o ? 1 : 0
      ui.press('#b-ports', o)
      battery.ports(sim.t)
    },
    bell() {
      snd.bell(2)
      bellV = 5.5
    },
    capstan() {
      capW = capW > 0 ? 0 : 7
      ui.say(capW ? 'Heave round' : 'Avast heaving')
    },
    fire(g) {
      if (g.rec > 0) return
      const wait = battery.covered(g) && (sim.ports < 0.98 || !sim.portsWant)
      if (wait || app.paused) {
        if (wait && !sim.portsWant) app.ports(true)
        battery.queue(g, sim.t)
        return
      }
      g.rec = 1
      const M = new THREE.Matrix4().multiplyMatrices(ship.root.matrixWorld, g.live),
        k = g.k === 'gun' ? 2.95 + g.shift : 1.6,
        p = V(k, 0, 0).applyMatrix4(M),
        d = V(1, 0, 0).transformDirection(M),
        pan = p
          .clone()
          .sub(camera.position)
          .normalize()
          .dot(V(1, 0, 0).applyQuaternion(camera.quaternion)),
        ds = p.distanceTo(camera.position)
      // Vent plumes start at the modeled lock in battery.js. Keep
      // the trapped wisp in the rolling deck's frame, the jet in air.
      const vent = g.k === 'gun' ? V(0.136, 0.272, 0).applyMatrix4(g.live) : null
      const velocity = V(sim.u, 0, sim.v).applyAxisAngle(V(0, 1, 0), sim.yaw)
      fx.muzzle(p, d, velocity, wv, vent)
      snd.gun(ds, pan, g.k === 'gun' ? 1 : 1.25)
      sim.recoilHeel -= g.side * 0.00055
      shake = Math.max(shake, Math.min(1, 9 / (ds + 4)))
      const r = 190 + Math.random() * 190
      battery.strike(sim.t + r / 170, p.clone().addScaledVector(d, r), d)
    },
    broadside(side) {
      const L = ship.guns.filter((g) => g.side === side).sort((a, b) => b.m.elements[12] - a.m.elements[12])
      ui.say(side > 0 ? 'Starboard battery, fire' : 'Port battery, fire')
      const opening = sim.ports < 0.98 || !sim.portsWant
      if (opening && !sim.portsWant) app.ports(true)
      battery.order(L, sim.t, opening)
    },
    cut(side, o, l) {
      U.side.value = side
      U.off.value = o
      U.level.value = [-1.95, 0.45, 2.75, 4.95, 7.1, 9.3, 11.6, 99][l]
      W.cut.value = l < 3 && !side ? 1 : side
      const rig = l > 5
      ship.rig.visible = rig
      ship.flags.ensign.visible = ship.flags.admiral.visible =
        rig && $('#b-flags').getAttribute('aria-pressed') === 'true'
      W.sail.value = rig ? 1 : 0
      app.cutOn = side !== 0 || l < 7
      ship.cutMaterials(app.cutOn)
    },
    // A preset names a sea that already exists. Sliders change the wind over one.
    weather(w, established = false) {
      const ch = w.wind * 0.5144 !== spec.U || w.swell !== spec.swell || w.dir !== app.wd
      sim.windKn = w.wind
      app.wd = w.dir
      sim.windDir = (77 - (w.dir + 180)) * -D
      spec.U = w.wind * 0.5144
      spec.dir = sim.windDir
      spec.swell = w.swell
      if (ch) {
        spDirty = performance.now() + 60
        spEstablished ||= established
      }
      const previous = skyState?.weather
      const relight =
        !previous ||
        previous.time !== w.time ||
        previous.cloud !== w.cloud ||
        previous.sunOffset !== w.sunOffset
      stormLight.value =
        THREE.MathUtils.smoothstep(w.wind, 31, 38) * THREE.MathUtils.smoothstep(w.cloud, 1.65, 2)
      app.w = w
      const { sunEl, moon } = relight ? celestial(w) : skyState
      app.sunEl = sunEl
      // The atmosphere already reddens the low sun. The ship takes that colour
      // unaltered, as the sea does.
      sunTint.set(1, 1, 1)
      if (Clouds.renderer && relight) Clouds.relight = true
      expoWant = Math.min(5.2, 1.06 * Math.pow(0.62 / Math.max(0.001, light), 0.62))
      if (!exposure) exposure = expoWant
      W.foamAmt.value = 0.55 + w.wind * 0.03
      app.moon = moon
    },
    quality(q) {
      const auto = q === -1
      const native = q === 3
      if (auto || native) q = 2
      if (q === app.q && auto === meter.m.auto && native === meter.m.native) return
      if (!ocean) {
        ocean = preparedOcean ?? makeOcean()
        optics.water?.(ocean)
        scene.add(ocean)
      }
      if (q !== app.q) {
        sun.shadow.mapSize.setScalar([1024, 2048, 4096][q])
        sun.shadow.needsUpdate = true
        contact.resolutionScale = [0.56, 0.71, 0.84][q]
        app.q = q
      }
      $('#auto-target').hidden = !auto
      meter.select(q, auto, native)
    },
  })
  for (const v of Object.values(views))
    if (Array.isArray(v.b)) {
      v.bd = v.b
      v.b = null
    }
  let mode = () => {},
    cur = 'quarter',
    ui = null,
    bellV = 0,
    bellA = 0,
    capW = 0,
    shake = 0,
    spDirty = 0,
    spEstablished = false
  const wv = V(0, 0, 0)
  const lidSound = () => snd.thump(0.12 + Math.random() * 0.12)
  const impact = (p, d) => {
    p.y = height(p.x, p.z, sim.t)
    fx.splash(p, d, wv)
    const relative = p.clone().sub(camera.position)
    snd.splash(relative.length(), relative.normalize().dot(V(1, 0, 0).applyQuaternion(camera.quaternion)))
  }
  const size = () => {
    meter.fit()
    camera.aspect = innerWidth / Math.max(innerHeight, 1)
    // Panels overlay the full canvas. Keep its optical centre fixed.
    camera.updateProjectionMatrix()
  }
  app.size = size
  addEventListener('resize', size)
  const meter = telemetry(renderer, size)
  app.metrics = meter.m
  $('#s-target').onchange = (e) => {
    meter.m.target = Number(e.target.value)
  }
  if (new URLSearchParams(location.search).has('probeCost'))
    app.probeCost = { contact, mirror: optics.mirror }
  // getTexture(name) allocates missing outputs, including an undefined
  // name. Reading the primary attachment must not add a second MSAA target.
  app.metrics.halfFloat =
    renderer.getOutputBufferType() === THREE.HalfFloatType &&
    sp.renderTarget.texture.type === THREE.HalfFloatType
  app.metrics.colorAttachments = sp.renderTarget.textures.length
  const selector = $('#s-q')
  const control = rendererMenu(selector)
  selector.add(new Option('High · native', '3'), 1)
  selector.add(new Option('Auto', '-1'), 0)
  selector.value = '-1'
  app.quality(-1)
  const hbOf = (app.hb = (x, d) => {
    const y = d === 'HOLD' ? -5.4 : deckY(x, ship.J.decks[d]) + 0.6,
      i = Math.round(((x + 33) / 64) * 255),
      j = Math.round(((y + 8) / 20) * 63)
    return hbA[Math.max(0, Math.min(63, j)) * 256 + Math.max(0, Math.min(255, i))]
  })
  const medicinePress = ship.yard.press
  walker.press = medicinePress
  walker.furniture = ship.passage
  const grip = (app.grip = hands(ship, walker, camera, snd))
  // things that can be touched
  const picks = [],
    box = (at, s, o) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...s))
      m.position.copy(at)
      m.updateMatrix()
      m.matrixAutoUpdate = false
      picks.push({ m, ...o })
    },
    J = ship.J
  box(V(...J.wheel), [1.5, 1.88, 1.92], {
    t: 'Ship’s wheel. Drag to steer',
    wheel: 1,
    r: 30,
    f: () => {
      if (fp.on) {
        fp.helm = true
        sim.helmsman = false
        ui.steady()
      }
    },
  })
  box(V(J.bell[0], J.bell[1] - 0.3, J.bell[2]), [0.8, 0.9, 0.8], {
    t: 'Ship’s bell',
    f: () => app.bell(),
    r: 130,
  })
  for (const [x, n] of [
    [J.capstans.main, 'Main'],
    [J.capstans.fore, 'Fore'],
  ])
    box(V(x, deckY(x, J.decks.MGD) + 0.8, 0), [3, 1.6, 3], {
      t: n + ' capstan',
      f: () => app.capstan(),
      r: 25,
    })
  for (const g of ship.guns) {
    picks.push({ t: `Fire this gun`, f: () => app.fire(g), r: 150, g })
  }
  for (const m of J.masts)
    for (const s of [-1, 1]) {
      const dk = m.name === 'mizzen' ? 'POOP' : 'QD',
        x = m.x - 2.4,
        n = m.name
      box(V(x, deckY(x, J.decks[dk]) + 1.7, s * (hbOf(x, dk) - 0.25)), [2.6, 3.4, 0.9], {
        t: `Climb the ${n} shrouds`,
        f: () => app.climb(m, s),
        r: 3,
        walk: 1,
      })
      box(V(m.x - 1.6, m.top + 0.7, s * 1.9), [1.6, 1.5, 0.8], {
        t: 'Climb down to the deck',
        f: () => app.climb(m, s, true),
        r: 3,
        walk: 1,
      })
    }
  const cast = (e) => {
    const r = renderer.domElement.getBoundingClientRect()
    raw.setFromCamera(
      { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 },
      camera
    )
    const inv = ship.root.matrixWorld.clone().invert(),
      ray = raw.ray.clone().applyMatrix4(inv)
    let best = null,
      bd = 1e9
    const h = V(0, 0, 0)
    if (fp.on && !fp.climb && !fp.trip && !fp.helm) {
      if (!grip.held) {
        const hit = ship.passage.pick(ray, medicinePress.pick(ray))
        if (hit.distance < 2.05 && !blocked(ray, hit.distance - 0.1))
          return {
            ...hit,
            f: () => {
              hit.f()
              snd.creak(0.55)
              snd.thump(0.09)
            },
          }
      }
      const item = grip.pick(ray)
      if (item) return item
    }
    for (const p of picks) {
      if (p.walk && !fp.on) continue
      if (p.g) {
        const g = p.g,
          short = g.k === 'carronade'
        const localRay = ray.clone().applyMatrix4(g.live.clone().invert())
        const bounds = new THREE.Box3(V(-0.36, -1.11, -0.59), V(1.53, 0.33, 0.59))
        const tube = new THREE.Box3(V(1.53, -0.24, -0.24), V(short ? 1.58 : 2.94 + g.shift, 0.24, 0.24))
        if (!fp.on && g.side * ray.direction.z > 0) continue
        for (const b of [bounds, tube])
          if (localRay.intersectBox(b, h)) {
            h.applyMatrix4(g.live)
            if ((U.side.value && U.side.value * h.z > U.off.value) || h.y - sheer(h.x) > U.level.value)
              continue
            const d = h.distanceTo(ray.origin)
            if (d < Math.min(bd, fp.on ? 3.2 : p.r) && (!fp.on || !blocked(ray, d - 0.55))) {
              best = p
              bd = d
            }
          }
        continue
      }
      const bb = (p.bb ??= new THREE.Box3().setFromObject(p.m))
      if (ray.intersectBox(bb, h)) {
        const d = h.distanceTo(ray.origin)
        if (d < Math.min(bd, fp.on && !fp.perch ? 3.2 : p.r)) {
          if (fp.on && !fp.perch && !p.walk && blocked(ray, d - (p.wheel ? 0.02 : 0.55))) continue
          bd = d
          best = p
        }
      }
    }
    if (ship.rig.visible)
      for (const n in ship.sails) {
        const s = ship.sails[n],
          c = (s.cc ??=
            s.type === 'square'
              ? ((o) => {
                  const u = V(...s.u),
                    a = V(...s.o)
                  return [
                    a.clone().addScaledVector(u, s.hw),
                    a.clone().addScaledVector(u, -s.hw),
                    V(...s.s),
                    V(...s.p),
                  ]
                })()
              : s.type === 'gaff'
                ? [V(...s.tack), V(...s.throat), V(...s.peak), V(...s.clew)]
                : [V(...s.tack), V(...s.head), V(...s.clew), V(...s.clew)]),
          k = Math.max(0.12, s.set),
          q = c.map((v, i) => {
            const w = v.clone()
            if (s.type === 'square' && i > 1) w.lerp(c[3 - i], 1 - k)
            return w.applyMatrix4(bones[s.b])
          })
        for (const [a, b, d] of [
          [0, 1, 2],
          [0, 2, 3],
        ])
          if (ray.intersectTriangle(q[a], q[b], q[d], false, h)) {
            const x = h.distanceTo(ray.origin)
            if (x < bd && x < 500 && !(fp.on && fp.deck && fp.p.x < -17)) {
              bd = x
              best = {
                t: `${sailName(n)}. Click to ${s.want > 0.5 ? 'furl' : 'set'}`,
                f: () => app.toggleSail(n),
              }
            }
          }
      }
    if (fp.on && !fp.perch && !fp.climb && !fp.trip) {
      const step = stairs.choose(walker.p, fp.y)
      if (step)
        return {
          t: step.t,
          f: () => {
            fp.trip = stairs.begin(walker.p, step)
            walker.crouch = false
            aimed = null
          },
        }
    }
    if (fp.on && fp.deck && fp.deck !== 'POOP' && best && !best.wheel && !best.g && bd > 22 && inside > 0.4)
      best = null
    return best
  }
  const blocked = (ray, d) => {
    for (let q = 0.06; q < d; q += 0.052)
      if (
        walker.at(
          ray.origin.x + ray.direction.x * q,
          ray.origin.y + ray.direction.y * q,
          ray.origin.z + ray.direction.z * q
        )
      )
        return true
    return false
  }
  // on foot: the mouse is held while looking, and let go with Escape
  let aimed = null,
    stepAt = 0
  const el = renderer.domElement
  let lx = 0,
    ly = 0
  const lock = () => {
      if (matchMedia('(pointer:coarse)').matches || !el.requestPointerLock) return
      Promise.resolve(el.requestPointerLock({ unadjustedMovement: true })).catch(() =>
        Promise.resolve(el.requestPointerLock()).catch(() => {
          if (fp.on) {
            fp.locked = fp.soft = true
            press = null
            ui?.tip(null)
            mode()
          }
        })
      )
    },
    unlock = () => {
      fp.locked = fp.soft = false
      fp.ex = fp.ey = 0
      keys.clear()
      mode()
    } // where the browser will not hold the mouse, follow it freely and keep turning at the edges
  document.addEventListener('pointerlockchange', () => {
    fp.locked = document.pointerLockElement === el
    fp.soft = false
    fp.ex = fp.ey = 0
    if (!fp.locked) keys.clear()
    press = null
    ui?.tip(null)
    mode()
  })
  mode = () => {
    document.body.dataset.walk = !fp.on ? 'off' : fp.locked ? 'locked' : 'free'
    $('#walk').hidden = !fp.on
    $('#b-walk').setAttribute('aria-pressed', fp.on)
    if (fp.on) ui?.hint('')
    $('#w-free').hidden = fp.locked || matchMedia('(pointer:coarse)').matches
  }
  $('#b-walk').onclick = () => app.walk()
  $('#w-look').onclick = () => lock()
  $('#w-leave').onclick = () => app.go('quarter')
  $('#prompt').onclick = () => {
    app.use()
    el.focus({ preventScroll: true })
  }
  {
    const s = $('#stick'),
      k = s.firstElementChild
    let id = null
    const mv = (e) => {
        if (e.pointerId !== id) return
        const r = s.getBoundingClientRect(),
          x = ((e.clientX - r.left) / r.width) * 2 - 1,
          y = ((e.clientY - r.top) / r.height) * 2 - 1,
          l = Math.max(1, Math.hypot(x, y))
        fp.jx = x / l
        fp.jy = -y / l
        k.style.transform = `translate(${fp.jx * 34}px,${-fp.jy * 34}px)`
      },
      end = () => {
        id = null
        fp.jx = fp.jy = 0
        k.style.transform = ''
      }
    s.onpointerdown = (e) => {
      id = e.pointerId
      s.setPointerCapture(id)
      mv(e)
    }
    s.onpointermove = mv
    s.onpointerup = s.onpointercancel = end
  }
  el.addEventListener(
    'wheel',
    (e) => {
      if (grip.held) {
        e.preventDefault()
        grip.zoom(e.deltaY)
      }
    },
    { passive: false }
  )
  el.addEventListener('pointerdown', (e) => {
    if (grip.held && e.button === 0 && e.pointerType === 'mouse') {
      grip.release(true)
      aimed = null
      return
    }
    if (fp.locked) {
      app.use()
      return
    }
    press = { x: e.clientX, y: e.clientY, h: cast(e) }
    lx = e.clientX
    ly = e.clientY
    el.setPointerCapture(e.pointerId)
    app.drift = false
    $('#c-drift').checked = false
    if (press.h?.wheel) ctl.enabled = false
  })
  el.addEventListener('pointermove', (e) => {
    if (fp.locked) {
      if (fp.soft) {
        const X = (e.clientX / innerWidth) * 2 - 1,
          Y = (e.clientY / innerHeight) * 2 - 1,
          g = (v) => (Math.sign(v) * Math.max(0, Math.abs(v) - 0.72)) / 0.28
        fp.ex = g(X)
        fp.ey = g(Y)
      }
      fp.y -= THREE.MathUtils.clamp(e.movementX, -150, 150) * 0.0021
      fp.x = THREE.MathUtils.clamp(fp.x - THREE.MathUtils.clamp(e.movementY, -150, 150) * 0.0021, -1.45, 1.5)
      return
    }
    if (press) {
      const dx = e.clientX - lx,
        dy = e.clientY - ly
      lx = e.clientX
      ly = e.clientY
      if (press.h?.wheel) app.turn(dx / 420)
      else if (fp.on) {
        fp.y += dx * 0.0032
        fp.x = THREE.MathUtils.clamp(fp.x + dy * 0.0032, -1.35, 1.45)
      }
      ui?.tip(null)
    } else if (e.pointerType === 'mouse' && ui) {
      const h = cast(e)
      ui.tip(h?.t, e.clientX, e.clientY)
      el.style.cursor = h ? 'pointer' : 'grab'
    }
  })
  const up = (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) {
      if (fp.on && e.pointerType === 'mouse') lock()
      else press.h?.f?.()
      ui?.tip(null)
    }
    press = null
    ctl.enabled = !fp.on
  }
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', () => {
    press = null
    ctl.enabled = !fp.on
  })
  el.addEventListener('pointerleave', () => {
    fp.ex = fp.ey = 0
    ui?.tip(null)
  })
  addEventListener('keydown', (e) => {
    if (document.getElementById('plate')?.open) return
    if (
      e.target.matches?.('input,select,textarea') ||
      (e.target.matches?.('button,#wheel') &&
        !(fp.on && /^[rxt]$/i.test(e.key)) &&
        !/^[wasdqe]$/i.test(e.key)) ||
      (e.target instanceof Node && $('#ui').contains(e.target) && /^Arrow/.test(e.key)) ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return
    if (e.key.length === 1 && e.key !== ' ' && $('#letterKeys')?.checked === false) return
    const k = e.key.toLowerCase()
    keys.add(k)
    if (e.repeat || !ui) return
    if (k === 'escape' && fp.soft) return unlock()
    if (k === 'u') return $('#rescue').click()
    if (k === 'g') return $('#filter').click()
    if (fp.trip) return
    if (fp.on && k === 't') {
      grip.held?.turn?.()
      return
    }
    if (fp.on && k === 'x') {
      grip.reset()
      aimed = null
      return
    }
    if (fp.on && k === ' ') {
      e.preventDefault()
      fp.jump = true
    } else if (fp.on && k === 'e') app.use()
    else if (fp.on && k === 'c') walker.crouch = !walker.crouch
    else if (k === 'v') app.walk()
    else if (k === 'b') app.bell()
    else if (k === 'f') app.broadside(1)
    else if (k === 'h') ($('#ui').hidden ? $('#b-show') : $('#b-hide')).click()
  })
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  addEventListener('blur', () => keys.clear())
  setWeather(squall ? 'squall' : 'fair')
  const initialWeather = readWeather()
  spec.U = initialWeather.wind * 0.5144
  app.weather(initialWeather)
  rebuild()
  spDirty = 0
  sim.course('full')
  for (const n in ship.sails) ship.sails[n].set = 1
  for (let i = 0; i < 240; i++) sim.step(1 / 30)
  sim.hold = sim.yaw
  ship.cutMaterials(!!app.cutOn)
  app.go('portrait')
  st(82, 'Watching the sky')
  if (!Clouds.renderer) Clouds.init(renderer)
  walker.guns = ship.guns
  const stairs = (app.stairs = companionways(walker, J, deckY))
  const deckAt = (x, y) => {
      if (y > 13.5) return 'TOP'
      for (const k of ['POOP', 'QD', 'UGD', 'MGD', 'LGD', 'ORL'])
        if (!(k === 'POOP' && x > -16.3) && y > deckY(x, J.decks[k]) - 0.75) return k
      return 'HOLD'
    },
    sync = () => {
      fp.p.copy(walker.p)
      fp.deck = deckAt(fp.p.x, fp.p.y)
    }
  $('#rescue').onclick = () => {
    keys.clear()
    app.grip?.release()
    if (!fp.on) return
    const start = fp.climb?.C.points[0] ?? fp.trip?.start ?? fp.p
    if (!walker.recover(start)) {
      app.go('qd')
      return
    }
    fp.climb = fp.top = fp.trip = aimed = null
    fp.perch = fp.helm = fp.jump = false
    fp.jx = fp.jy = 0
    fp.x = -0.12
    sync()
    ui?.say('Back on clear planking')
  }
  let seen = 0,
    prev = performance.now(),
    prevShip = V(sim.x, 0, sim.z),
    frames = 0
  const extraCanvas = studding(ship, bones)
  $('#studding').onchange = (e) => {
    sim.studding = e.target.checked
  }
  const squallFX = tempest(THREE, scene, camera, calm)
  const plate = atlas(app, sky, fx, () => ocean)
  // Sample the fitted half breadth near the waterline. Positive rise is
  // relative motion into the hull, including pitch, heave and roll.
  // Rainwater leaves between ports on the exposed upper deck. Use the
  // local beam at each outlet and inherit the ship's velocity on release.
  const outlets = [1.3, 4.7, 8.1, 11.5].flatMap((x) =>
    [-1, 1].map((side) => {
      const y = deckY(x, ship.J.decks.UGD, 7.5) - 0.06
      const beam = hbA[Math.round((y + 8) * 3.2 - 0.5) * 256 + Math.round((x + 33) * 4 - 0.5)]
      return { x, y, z: side * (beam + 0.06), side, credit: 0 }
    })
  )
  const flooding = floodSystem(ship, deckY, foam, S.day)
  sim.flood = flooding.water
  const probes = [...stations, -26].flatMap((x, index) =>
    [-1, 1].map((side) => {
      const i = Math.round((x + 33) * 4 - 0.5)
      const beam = hbA[25 * 256 + i]
      const [lo, hi] = x > 0 ? sprayBand(index) : [-27, -25]
      return {
        x,
        side,
        z: (beam + 0.46) * side,
        lo,
        hi,
        last: null,
        credit: (index * 0.618 + side * 0.23 + 1) % 1,
      }
    })
  )
  const photo = photoMode(app, post, optics, control, profile.temporal)
  const frame = () => {
    if (photo.active) {
      keys.clear()
      photo.render()
      prev = performance.now()
      return
    }
    const now = performance.now(),
      elapsed = now - prev
    meter.begin(frames)
    let dt = Math.min((now - prev) / 1000, 0.1)
    prev = now
    if (app.fixed) dt = app.fixed
    const run = app.paused ? 0 : dt
    if (spDirty && now > spDirty) {
      // A paused or fixed-step view shows the established sea at once.
      // Under way, the waves grow or decay toward the new wind.
      rebuild(app.paused || !!app.fixed || qa.size > 0 || spEstablished)
      spDirty = 0
      spEstablished = false
    }
    settle(run)
    if (run) {
      if (!fp.on) {
        if (keys.has('q')) app.turn(-run * 0.42)
        if (keys.has('e')) app.turn(run * 0.42)
      }
      const n = Math.ceil(run / 0.034)
      for (let i = 0; i < n; i++) sim.step(run / n)
    }
    // A wake study holds the speed through the water and lets her sail on.
    if (qa.has('pace') && window.qaPace) sim.u = window.qaPace * 0.514444
    if (qa.has('tow')) {
      // Fixed 6.5 knot tow on an even keel.
      sim.t = 1
      sim.u = 6.5 * 0.514444
      sim.yaw = 0
      ship.root.position.set(0, 0, 0)
      ship.root.rotation.set(0, 0, 0)
      ship.root.updateMatrixWorld(true)
    }
    sim.pose(run)
    if (qa.has('flood') && window.draft !== undefined) {
      ship.root.position.y = -window.draft
      ship.root.rotation.set(0, 0, 0)
      ship.root.updateMatrixWorld(true)
    }
    flooding.update(run, sim, height, camera.position, app.cutOn || plate.active)
    if (run && sim.flood.secure(sim.portsWant)) {
      app.ports(false)
      ui.say('Water on the gun deck · Crew closing gunports')
    }
    extraCanvas(sim.studding === true)
    ship.lightwork.step(run, ship.root, fp.on ? walker : null)
    if (run) battery.step(sim.t, sim.ports >= 0.98 && sim.portsWant, app.fire, impact, lidSound)
    // Card north starts on -Z. Bow is +X. Match the heading readout.
    const north = northAngle(sim.yaw)
    const diff = north - ship.card.rotation.y
    ship.card.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-run * 6))
    for (const compass of ship.weather.cards) compass.rotation.y = ship.card.rotation.y
    W.time.value = sim.t
    T.value = sim.t
    W.localWater.value = app.q > 0 ? 1 : 0
    if (qa.has('tow')) W.localWater.value = W.foamAmt.value = 0
    W.speed.value = Math.max(0, sim.u)
    W.drift.value
      .set(Math.cos(sim.windDir), Math.sin(sim.windDir))
      .multiplyScalar(Math.min(0.26, sim.windKn * 0.006))
    W.wind.value.set(Math.cos(sim.windDir), Math.sin(sim.windDir))
    W.carried.value.set(carried.x, carried.z)
    W.chop.value = THREE.MathUtils.clamp(spec.swell * 0.45 + sim.windKn * 0.024, 0, 1.5)
    W.ship.value.copy(ship.root.matrixWorld)
    W.shipInv.value.copy(ship.root.matrixWorld).invert()
    {
      const a = sim.windDir - 0.25,
        v = 5 + sim.windKn * 0.5144 * 1.1
      Clouds.step(run, Math.cos(a) * v, Math.sin(a) * v, sim.x, sim.z)
      if (Clouds.settled !== seen) {
        seen = Clouds.settled
        envDirty = true
      }
    }
    U.ports.value = sim.ports
    U.flick.value = 0.9 + 0.07 * Math.sin(sim.t * 9.1) + 0.05 * Math.sin(sim.t * 23.7)
    U.lamps.value +=
      ((app.lamps ? (app.cutOn && !fp.on ? 1.62 : 1) : 0) - U.lamps.value) * Math.min(1, dt * 4)
    if (!app.paused) {
      bellA += bellV * dt
      bellV -= (bellA * 26 + bellV * 0.9) * dt
      ship.parts.bell.rotation.z = bellA * 0.5
      ship.parts.capMain.rotation.y += capW * 0.09 * dt
      ship.parts.capFore.rotation.y += capW * 0.09 * dt
      if (capW > 0 && Math.floor(sim.t * 5) !== Math.floor((sim.t - dt) * 5)) snd.tick()
    }
    // colours stream down the apparent wind
    const a = sim.app,
      fa = -Math.atan2(a.z, a.x)
    ship.flags.ensign.position.copy(V(...J.flags.ensign)).applyMatrix4(bones[ship.B.driver])
    for (const f of ['ensign', 'admiral']) {
      const aft = Math.PI + sim.sheet
      const diff = Math.atan2(Math.sin(fa - aft), Math.cos(fa - aft))
      ship.flags[f].rotation.y = f === 'ensign' ? aft + THREE.MathUtils.clamp(diff, -0.27, 0.27) : fa
      ship.flagU[f].value.set(
        THREE.MathUtils.clamp(1 - a.v / 5.5, 0, f === 'ensign' ? 0.28 : 0.58),
        THREE.MathUtils.clamp(a.v / 6, 0.3, 1.4)
      )
    }
    wv.set(Math.cos(sim.windDir), 0, Math.sin(sim.windDir)).multiplyScalar(sim.windKn * 0.5144 * 0.8)
    if (run) {
      gustPh.value = Math.min(1.5, a.v / 10)
      U.wet.value +=
        (stormLight.value - U.wet.value) * -Math.expm1(-run * (stormLight.value > U.wet.value ? 0.5 : 0.046))
      const pose = W.ship.value.elements
      condition(W.speed.value, -pose[9], -pose[13], -pose[1], towLayer, towWeights)
      for (let i = 0; i < soak.length; i++) {
        const x = -30 + 3 * i
        const z = hbA[25 * 256 + Math.round((x + 33) * 4 - 0.5)] + 0.32
        for (const side of [-1, 1]) {
          const p = V(x, 0, z * side).applyMatrix4(ship.root.matrixWorld)
          const level =
            height(p.x, p.z, sim.t) - p.y + hullElevation(field, x, z * side, towLayer, towWeights)
          const k = side < 0 ? 'x' : 'y'
          soak[i][k] = waterMark(soak[i][k], level, run)
        }
      }
      W.slam.value.multiplyScalar(Math.exp(-run * 3.8))
      for (const probe of probes) {
        const { x, z, side } = probe
        const p = V(x, 0, z).applyMatrix4(ship.root.matrixWorld)
        const water = height(p.x, p.z, sim.t) + hullElevation(field, x, z, towLayer, towWeights)
        const depth = water - p.y
        const rise = (depth - (probe.last ?? depth)) / run
        probe.last = depth
        if (x > 23) {
          const sideKey = side < 0 ? 'x' : 'y'
          const impact =
            THREE.MathUtils.smoothstep(rise, 0.42, 2.8) * THREE.MathUtils.smoothstep(depth, -0.45, 0.68)
          W.slam.value[sideKey] = Math.max(W.slam.value[sideKey], impact)
        }
        if ((fp.on && inside > 0.5) || app.cutOn || p.distanceToSquared(camera.position) > 24000) continue
        const detailed = app.q > 0 && x > 20 && p.distanceToSquared(camera.position) < 6400
        const rate =
          impactRate(sim.u, rise, depth) *
          (detailed ? (x >= 26.8 ? 1.95 : 0.84) : x > 22 ? 0.72 : x > 0 ? 0.26 : 0.13)
        probe.credit += rate * run
        while (probe.credit >= 1) {
          probe.credit--
          const force = Math.min(2.6, Math.max(0, rise))
          const fan = detailed && x >= 26 ? THREE.MathUtils.smoothstep(force, 0.4, 2.45) : 0
          const q = V(
            sim.u * 0.68 + Math.random() * 0.8,
            0,
            side * (1 + Math.random() * (1.25 + fan * 2.4) + force * 0.4)
          ).applyAxisAngle(V(0, 1, 0), sim.yaw)
          q.y = 0.68 + Math.random() * (1.32 + force)
          // Keep the pressure probes fixed, but emit anywhere along the wetted
          // contour. Sample the local breadth at impact height, including heel.
          const along = probe.lo + Math.random() * (probe.hi - probe.lo)
          const beam = hullWidth(hbA, along, depth)
          if (beam <= 0) continue
          const at = V(along, depth, side * (beam + 0.18 + Math.random() * 0.27)).applyMatrix4(
            ship.root.matrixWorld
          )
          at.addScaledVector(q, Math.random() * 0.13)
          at.y += 0.045
          if (detailed) {
            at.y += (x >= 26.8 ? 0.13 : 0.01) + force * 0.02
            const launch = sprayLaunch(sim.u, rise)
            q.y = launch * (0.51 + (0.46 + fan * 0.39) * Math.random())
            fx.droplets(at, q, wv, force)
            // A broad, short-lived plume at the leading edge of hard impacts.
            if (fan > 0.32 && x >= 26.8 && Math.random() < fan * 0.24) {
              fx.spray(
                at.clone(),
                q.clone().multiplyScalar(1.18),
                0.55 + fan * 0.52,
                0.63 + fan * 0.23,
                0.17 * fan,
                wv
              )
            }
          }
          fx.spray(
            at,
            q,
            0.085 + Math.random() * 0.21,
            detailed ? 0.34 + force * 0.14 : 0.58 + force * 0.15,
            detailed ? (x >= 26.8 ? 0.076 : 0.05) + fan * 0.19 : 0.16 + force * 0.09,
            wv
          )
        }
      }
      if (app.q > 0 && !app.cutOn && U.wet.value > 0.16 && inside < 0.5) {
        for (const drain of outlets) {
          const { x, y, z, side } = drain
          const at = V(x, y, z).applyMatrix4(ship.root.matrixWorld)
          if (at.distanceToSquared(camera.position) > 1800) continue
          const flow =
            U.wet.value *
            THREE.MathUtils.clamp(0.48 + sim.roll * side * 3 + 0.14 * Math.sin(sim.t * 3 + x), 0, 1)
          drain.credit += flow * run * 16
          while (drain.credit >= 1) {
            drain.credit--
            const v = V(sim.u, -0.7, sim.v + side * (0.62 + flow)).applyAxisAngle(V(0, 1, 0), sim.yaw)
            fx.add({
              p: at.clone(),
              v,
              k: 3,
              g: 9.81,
              drag: 0.13,
              life: 0.93,
              size: 0.085,
              grow: 0.18,
              a: 0.64,
              breeze: wv,
            })
          }
        }
      }
      if (app.q > 0 && !app.cutOn && inside < 0.5 && sim.flood.onDeck > 0.001) {
        for (const outlet of sim.flood.ports) {
          if (outlet.drain < 0.001) continue
          const at = V(outlet.x + 0.76, outlet.deck - 0.06, outlet.z + outlet.side * 0.28).applyMatrix4(
            ship.root.matrixWorld
          )
          if (at.distanceToSquared(camera.position) > 1156) continue
          outlet.credit += Math.min(18, outlet.drain * 820) * run
          while (outlet.credit >= 1) {
            outlet.credit--
            const v = V(sim.u, -0.46, sim.v + outlet.side * (0.46 + outlet.drain * 28)).applyAxisAngle(
              V(0, 1, 0),
              sim.yaw
            )
            fx.add({
              p: at.clone(),
              v,
              k: 3,
              g: 9.81,
              drag: 0.1,
              life: Math.sqrt(Math.max(0.01, outlet.deck * 0.2)),
              size: 0.07,
              grow: 0.15,
              a: 0.67,
              breeze: wv,
            })
          }
        }
      }
      if (qa.has('tow')) fx.mesh.visible = false
      else fx.update(run, camera.position, ship.root.position)
    }
    fx.gulls.visible = S.day.value > 0.35 && fx.gulls.geometry.instanceCount > 0
    if (fp.on && (fp.deck === 'ORL' || fp.deck === 'HOLD')) fx.mesh.visible = false
    // camera
    const moved = V(sim.x - prevShip.x, 0, sim.z - prevShip.z)
    prevShip.set(sim.x, 0, sim.z)
    const pad = pollPad(
      ui &&
        document.hasFocus() &&
        !document.querySelector('dialog[open]') &&
        !document.activeElement?.matches('input,select,textarea')
    )
    if (pad.walk && !plate.active) app.walk()
    if (fp.on) {
      if (pad.jump) fp.jump = true
      if (pad.duck) walker.crouch = !walker.crouch
      if (pad.rescue) $('#rescue').click()
      else if (pad.action && !fp.trip) app.use()
      const K = (...k) => (k.some((q) => keys.has(q)) ? 1 : 0),
        f = THREE.MathUtils.clamp(K('w', 'arrowup') - K('s', 'arrowdown') + fp.jy + pad.forward, -1, 1),
        s = THREE.MathUtils.clamp(K('d') - K('a') + fp.jx + pad.side, -1, 1)
      fp.y += ((K('arrowleft') - K('arrowright')) * 1.7 - pad.yaw * 2.1 - fp.ex * 2.2) * dt
      fp.x = THREE.MathUtils.clamp(
        fp.x + (K('pageup') - K('pagedown') - pad.pitch - fp.ey) * 1.4 * dt,
        -1.45,
        1.5
      )
      let y = fp.p.y
      const dx = Math.cos(fp.y) * f + Math.sin(fp.y) * s,
        dz = -Math.sin(fp.y) * f + Math.cos(fp.y) * s
      if (!fp.trip && !fp.perch && !fp.climb && !fp.helm) {
        const next = stairs.approach(walker.p, dx, dz)
        if (next) {
          fp.trip = stairs.begin(walker.p, next)
          if (fp.trip) {
            fp.trip.walk = true
            walker.crouch = false
            aimed = null
          }
        }
        if (f < 0.1) fp.releaseRig = false
        if (!fp.trip && !fp.releaseRig && !walker.air && f > 0.18 && Math.abs(dz) > 0.55)
          for (const m of J.masts) {
            const side = Math.sign(dz),
              x = m.x - 2.4,
              d = m.name === 'mizzen' ? 'POOP' : 'QD'
            if (
              Math.abs(walker.p.x - x) < 1.48 &&
              Math.abs(walker.p.y - deckY(x, J.decks[d])) < 0.58 &&
              walker.p.z * side > hbOf(x, d) - 2.05
            ) {
              app.climb(m, side)
              break
            }
          }
      }
      if (fp.trip) {
        const trip = fp.trip,
          last = trip.u
        const pace = THREE.MathUtils.clamp(dx * Math.sign(trip.to.x - trip.start.x) * 1.26, -1.26, 1.26)
        if (stairs.step(trip, dt * pace, dz * dt * 1.15)) fp.trip = null
        if (Math.floor(trip.u * 9) !== Math.floor(last * 9)) snd.step(0.7, inside)
        sync()
        y = fp.p.y + walker.eye
        fp.jump = false
      } else if (fp.climb) {
        const c = fp.climb,
          d0 = c.d
        const standing = !!c.platform
        if (fp.jump) jumpFromRig(c, fp.p, calm)
        fp.jump = false
        fp.p.copy(moveRig(c, f, s, dt, keys.has('shift') ? 5 : 3.15, fp.y))
        if (Math.floor(d0 / 0.62) !== Math.floor(c.d / 0.62)) snd.creak(0.5)
        y =
          fp.p.y +
          THREE.MathUtils.lerp(c.eye, c.platform ? 1.57 : 1.45, THREE.MathUtils.smoothstep(c.d, 0, 2))
        fp.deck = fp.p.y > 13.5 ? 'TOP' : c.m.name === 'mizzen' ? 'POOP' : 'QD'
        if (!standing && c.platform) fp.x = -0.16
        if (c.done || (c.d === 0 && f < 0 && !c.drop)) {
          fp.releaseRig = true
          const a = c.C.points[0]
          if (!walker.put(c.done ? a.x : c.m.x - 2.4 + (c.grip ?? 0), a.y, a.z) && !walker.put(a.x, a.y, a.z))
            app.go('qd')
          fp.x = -0.08
          snd.step(1, 0)
          fp.climb = null
          sync()
          y = fp.p.y + walker.eye
        }
      } else if (!fp.perch) {
        if (!walker.air && walker.gun(walker.p.x, walker.p.y, walker.p.z, 1.34)) walker.evade()
        if (fp.helm) {
          if (s) app.turn(run * s * 0.42)
          if (f) fp.helm = false
        }
        const run_ = (pad.run || keys.has('shift')) && !walker.crouch,
          v = fp.helm ? 0 : walker.crouch ? 1 : run_ ? 4.15 : 2.36,
          l = Math.max(1, Math.hypot(f, s)),
          c = Math.cos(fp.y),
          q = Math.sin(fp.y),
          n = Math.max(1, Math.ceil(dt / 0.02))
        for (let i = 0; i < n; i++)
          walker.step(dt / n, ((c * f + q * s) / l) * v, ((-q * f + c * s) / l) * v, fp.jump && !i)
        fp.jump = false
        sync()
        const st = run_ ? 1.05 : 0.74
        if (walker.dist - stepAt > st || walker.dist < stepAt) {
          stepAt = walker.dist
          snd.step(run_ ? 1 : 0.6, inside)
        }
        if (walker.landed) {
          snd.step(1.2, inside)
          walker.landed = 0
        }
        y = fp.p.y + walker.eye + (calm ? 0 : Math.sin((walker.dist / st) * Math.PI * 2) * 0.016)
      }
      camera.position.set(fp.p.x, y, fp.p.z).applyMatrix4(ship.root.matrixWorld)
      const e = new THREE.Quaternion().setFromEuler(new THREE.Euler(fp.x, fp.y - Math.PI / 2, 0, 'YXZ')),
        qs = ship.root.quaternion.clone()
      if (!calm) qs.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sim.yaw, 0)), 0.46)
      camera.quaternion.copy(qs.multiply(e))
    } else if (!plate.active) {
      camera.position.add(moved)
      ctl.target.add(moved)
      if (app.drift && !app.paused && $('#load').hidden) {
        const o = camera.position
          .clone()
          .sub(ctl.target)
          .applyAxisAngle(V(0, 1, 0), dt * (0.016 + 0.003 * Math.sin(sim.t * 0.23)))
        // A small periodic vertical drift with zero net change over a cycle.
        if (!calm) o.y += 0.21 * (Math.sin(sim.t * 0.83) - Math.sin((sim.t - run) * 0.83))
        camera.position.copy(ctl.target).add(o)
      }
      ctl.update()
      const l = camera.position.clone().applyMatrix4(W.shipInv.value),
        hy = height(camera.position.x, camera.position.z, sim.t) + 1.1
      if (cur === 'dive' && !app.cutOn) camera.position.y = Math.max(-18, camera.position.y)
      else if (camera.position.y < hy && !W.cut.value) camera.position.y = hy
    }
    if (fp.on) camera.updateMatrixWorld()
    if (run) {
      medicinePress.tick(run, walker, ship.desk.props)
      ship.passage.tick(run, walker, ship.desk.props)
      grip.step(run, keys)
    }
    if (fp.on && ui) {
      if (frames % 2 === 0 || grip.held) {
        const r = el.getBoundingClientRect()
        aimed =
          fp.trip || fp.climb || fp.helm
            ? null
            : cast({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })
      }
      const t = fp.climb
          ? rigHint(fp.climb)
          : fp.trip
            ? 'Walk forward or back on the stairs'
            : fp.helm
              ? 'A and D turn the wheel. Walk away to let go'
              : aimed?.t?.replace('. Click to', ':').replace('. Drag to steer', ': take the helm'),
        P = $('#prompt')
      if (P.dataset.t !== (t ?? '')) {
        P.dataset.t = t ?? ''
        P.hidden = !t
        P.lastElementChild.textContent = t ?? ''
        P.firstElementChild.hidden = !!fp.trip || fp.helm || !!fp.climb
      }
    }
    if (shake > 0.01 && !calm && run) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.09
      camera.position.y += (Math.random() - 0.5) * shake * 0.09
      shake *= Math.exp(-run * 6)
    }
    if (fp.on) {
      const target = (keys.has('z') ? 27 : 65) * (innerWidth < innerHeight ? 1.25 : 1)
      if (Math.abs(camera.fov - target) > 0.01) {
        camera.fov += (target - camera.fov) * (1 - Math.exp(-dt * 16))
        camera.updateProjectionMatrix()
      }
    }
    if (qa.has('flood') && window.qaEye) {
      const [from, to] = window.qaEye
      camera.position.copy(V(...from).applyMatrix4(ship.root.matrixWorld))
      camera.up.set(0, 1, 0).applyQuaternion(ship.root.quaternion)
      camera.lookAt(V(...to).applyMatrix4(ship.root.matrixWorld))
    }
    plate.frame()
    W.section.value = plate.active ? 1 : 0
    // The sightseeing gangway is outside the watertight volume. Never apply
    // open-water absorption to an observer in the hold or lower batteries.
    const outsideGangway = fp.on && fp.deck === 'MGD' && Math.abs(fp.p.z) > 7.76
    const diving = (outsideGangway || (!fp.on && camera.position.y < 9)) && !plate.active && !app.cutOn
    W.submerged.value = diving
      ? THREE.MathUtils.smoothstep(
          height(camera.position.x, camera.position.z, sim.t) - camera.position.y,
          -0.28,
          0.32
        )
      : 0
    const splash = outsideGangway
      ? THREE.MathUtils.smoothstep(
          height(camera.position.x, camera.position.z, sim.t) - camera.position.y,
          -1.55,
          -0.06
        )
      : 0
    lensWash.value =
      outsideGangway && !calm
        ? Math.max(splash, lensWash.value * Math.exp(-run * 2.4)) * (1 - W.submerged.value)
        : 0
    S.lightning.value = squallFX(
      dt,
      app.w,
      app.paused ||
        plate.active ||
        W.submerged.value > 0.5 ||
        (fp.on && !outsideGangway && !['QD', 'POOP', 'TOP'].includes(fp.deck))
    )
    camera.updateMatrixWorld()
    sky.position.copy(camera.position)
    W.rs.value = THREE.MathUtils.clamp(camera.position.y * 0.22, 0.6, 60) / 6
    U.pxk.value = (2 * Math.tan((camera.fov * D) / 2)) / renderer.domElement.height
    const under =
      fp.on &&
      fp.deck &&
      !outsideGangway &&
      !['POOP', 'TOP'].includes(fp.deck) &&
      (fp.deck !== 'QD' || fp.p.x < -17) &&
      !(fp.deck === 'UGD' && fp.p.x > 0.6 && fp.p.x < 12.4)
    inside += ((under ? 1 : fp.on && fp.deck === 'UGD' ? 0.4 : 0) - inside) * (1 - Math.exp(-dt * 2.2))
    const deepD = under && ['ORL', 'HOLD'].includes(fp.deck) ? 1 : 0,
      cutE = app.cutOn && !fp.on ? 1.25 : 1
    exposure = exposure ? exposure * Math.pow(expoWant / exposure, 1 - Math.exp(-dt * 3.2)) : expoWant // the eye takes a moment to settle
    const indoors = 1 + inside * (S.day.value * (0.98 + deepD * 1.18))
    renderer.toneMappingExposure = exposure * cutE * indoors
    // Hold back most of the indoor gain on the sea and sky seen from below.
    S.eye.value = indoors ** -EYE_HOLD
    sun.position.copy(ship.root.position).addScaledVector(S.light.value, 160)
    sun.position.y += 9
    sun.target.position.copy(ship.root.position)
    // Cover both ends of the hull even when looking down a long gun deck.
    sun.target.position.y += 9
    // Keep the complete hull and the spars that cast onto it in view.
    const extent = under && app.q === 2 ? 40 : 52
    const shadowCamera = sun.shadow.camera
    if (shadowCamera.right !== extent) {
      Object.assign(shadowCamera, { left: -extent, right: extent, top: extent, bottom: -extent })
      shadowCamera.updateProjectionMatrix()
      sun.shadow.normalBias = (0.018 * extent) / 52
      sun.shadow.needsUpdate = true
    }
    meter.m.shadow = snap(
      run,
      // The projected minimum rope width also affects the sun pass.
      [U.side.value, U.off.value, U.level.value, U.pxk.value].join('/'),
      ship.flags.ensign.visible
    )
    sun.target.updateMatrixWorld()
    if (envDirty && (!env || envT === -Infinity || (Clouds.settled === Clouds.fresh && now - envT > 120))) {
      env = pm.fromScene(envScene, 0, 1, 30000, { renderTarget: env ?? null })
      scene.environment = env.texture
      scene.environmentIntensity = 1
      envDirty = false
      envT = now
    }
    if (fx.mesh.visible) fx.powder?.prepare(camera, ship.root.matrixWorld)
    smoke.value = fx.mesh.visible && fx.powder?.visible ? 1 : 0
    ship.rig.userData.sortBlocks(camera)
    ship.yard.step(camera)
    ship.passage.step(camera, app.cutOn)
    ship.updateCasters(sun, app.cutOn)
    const localEye = camera.position.clone().applyMatrix4(W.shipInv.value)
    ship.desk.focus(localEye, camera)
    meter.m.refined = ship.detail(localEye, app.q)
    const interior = under && !app.cutOn
    // There are no sea-facing ports below the lower battery. Omit
    // the displaced surface there, even when a crest passes eye height.
    if (!plate.active) ocean.visible = !(fp.on && deepD && !app.cutOn)
    W.inboard.value = interior ? 1 - THREE.MathUtils.smoothstep(Math.abs(localEye.z), 7.4, 8.2) : 0
    // Reduce radial tessellation for aerial views. The horizon and the
    // fine normal bands are retained. Hysteresis avoids threshold chatter.
    const aerial = !fp.on && camera.position.y > (ocean.level === 1 ? 76 : 94)
    const constrained = meter.m.auto && meter.m.scale <= 0.8
    ocean.density(
      interior ? Math.min(app.q, deepD ? 0 : 1) : aerial || constrained ? Math.min(app.q, 1) : app.q
    )
    ocean.mist.visible =
      app.q > 0 &&
      sim.windKn > 18 &&
      !plate.active &&
      !app.cutOn &&
      !interior &&
      W.submerged.value < 0.5 &&
      camera.position.y < 78
    ocean.breakers.visible =
      W.submerged.value < 0.5 &&
      app.q > 0 &&
      !plate.active &&
      !app.cutOn &&
      W.speed.value > 0.45 &&
      (localEye.x - 24) ** 2 + localEye.y ** 2 + localEye.z ** 2 < 10000
    meter.m.seaLevel = ocean.level
    meter.m.waves = compute(renderer, ship.root.position, run, ocean.level)
    optics.tick(
      [
        cur,
        plate.section,
        app.w.time,
        app.w.cloud,
        camera.aspect,
        renderer.domElement.width,
        renderer.domElement.height,
        U.level.value,
        U.side.value,
        U.off.value,
        app.q,
      ].join('|')
    )
    post.render()
    snd.update(run, {
      wind: sim.app.v,
      wx: sim.app.x,
      wz: sim.app.z,
      canvas:
        Object.values(sim.ship.sails).reduce((v, a) => v + a.set, 0) /
        Math.max(1, Object.keys(sim.ship.sails).length),
      listener: camera.position.clone().applyMatrix4(W.shipInv.value),
      right: V(1, 0, 0)
        .applyQuaternion(camera.quaternion)
        .applyQuaternion(ship.root.quaternion.clone().invert()),
      gust: sim.gust,
      speed: Math.max(0, sim.u),
      luff: sim.luff,
      sea: spec.swell * 0.5 + spec.U * 0.06,
      inside,
      rollRate: sim.rv ?? 0,
      day: S.day.value,
    })
    if (ui && frames % 3 === 0) ui.frame()
    frames++
    meter.end(now, frames, elapsed, app.paused)
  }
  await loading(88, 'Lighting the ship')
  performance.mark('victory:scene')
  app.frame = frame
  // Differential captures need the same camera, sea state and exposure.
  // Re-render the current inputs without stepping animation or controls.
  app.redraw = () => post.render()
  frame()
  performance.mark('victory:submitted')
  st(96, 'Waiting on the wind')
  const afloat = renderer.backend.device.queue.onSubmittedWorkDone()
  // The initial view is already in the queue. Overlap effect shaders
  // with its presentation without extending the GPU fence or waiting for them.
  fx.primeBattery(renderer, sp).catch((e) => console.warn('Firing effects will compile on use', e))
  await afloat
  for (const release of releasePrime) release()
  performance.mark('victory:ready')
  st(100, 'Ready to sail')
  renderer.setAnimationLoop(frame)
  $('#load').classList.add('ready')
  $('#bar').hidden = true
  $('#go').hidden = $('#gofine').hidden = false
  $('#go').focus()
  $('#go').onclick = () => {
    soundSettings(snd, $('#p-view'))
    try {
      snd.start()
    } catch {
      $('#b-mute').disabled = true
      $('#b-mute').textContent = 'Sound unavailable'
      console.warn('Sound unavailable')
    }
    $('#load').classList.add('off')
    setTimeout(() => ($('#load').hidden = true), 1200)
    $('#ui').hidden = false
    ui = app.ui = new UI(app)
    size()
    $('#tabs [aria-expanded=true]')?.click()
    app.go('portrait')
    $('#view').focus({ preventScroll: true })
    ui.say('Course east, wind on the quarter')
  }
}
export function launch(check) {
  return boot(check).catch((e) => {
    console.error(e)
    fail('The ship could not be loaded: ' + e.message)
  })
}
