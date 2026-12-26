import { tempest } from './tempest.js'
import { gangways } from './gangway.js'
import * as T from 'three'
import { fit } from './aboardShip.js'
import { navigation } from './aboardNav.js'
import { controller } from './gamepad.js'
import { soundSettings } from './soundscape.js'
import { Sound } from './audio.js'
import './aboard.css'
import { photoMode } from './photo.js'

const $ = (id) => document.getElementById(id)
const actions = ['Full sail', 'Battle sail', 'Topsails', 'Furl sails']
async function start() {
  const renderer = new T.WebGLRenderer({
    canvas: $('view'),
    powerPreference: 'high-performance',
    antialias: true,
    alpha: true,
  })
  const scene = new T.Scene(),
    rig = new T.Group(),
    camera = new T.PerspectiveCamera(74, 1, 0.035, 660)
  rig.add(camera)
  scene.add(rig)
  renderer.xr.enabled = true
  renderer.xr.setReferenceSpaceType('local')
  const progress = (n) => {
    $('bar').value = n
    $('loadmsg').textContent = 'Preparing the decks · ' + Math.floor(n) + '%'
  }
  progress(6)
  const game = await fit(scene, progress, renderer)
  gangways(T, scene, true)
  const { sim, ship, walker, levelAt, light } = game
  const smoke = Array.from({ length: 21 }, (_, i) => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false, color: 0xe5d8c3 })
    )
    if (!i) {
      const c = document.createElement('canvas')
      c.width = c.height = 96
      const ctx = c.getContext('2d'),
        r = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
      r.addColorStop(0, 'white')
      r.addColorStop(0.48, 'rgba(255,255,255,.6)')
      r.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = r
      ctx.fillRect(0, 0, 96, 96)
      sprite.material.map = new T.CanvasTexture(c)
    }
    sprite.visible = false
    scene.add(sprite)
    return sprite
  })
  for (const [i, puff] of smoke.entries()) {
    puff.material.map = smoke[0].material.map
    if (i >= 9) {
      puff.material.blending = T.AdditiveBlending
      puff.material.color.setRGB(6, i < 12 ? 2.4 : 1.3, 0.12)
    }
  }
  const sound = new Sound(),
    nav = navigation(game, camera, rig, renderer, sound)
  let day = 1,
    course = 0,
    quality = 1,
    auto = true,
    started = false,
    prev = 0,
    avg = 20,
    frames = 0,
    slow = 0,
    fast = 0
  const frameStats = { triangles: 0, calls: 0, ms: 0, tier: 1 }
  const ui = document.createElement('div')
  ui.id = 'aboard'
  ui.innerHTML = `<div class="strip"><button id="where" aria-controls="decks" aria-expanded="false" aria-label="Choose deck"></button><span id="course"></span><button id="systems" aria-controls="controls" aria-expanded="false">Ship</button></div>
 <section id="decks" hidden></section>
 <section id="controls" hidden>
 <button id="vr" hidden>Walk in VR</button><button id="walkAR" hidden>Walk in AR</button>
 <button id="sail"></button><button id="ports">Close gunports</button>
 <button id="port">Helm to port</button><button id="starboard">Helm to starboard</button>
 <button id="wind">Wind · 13 kn</button><button id="tempest" aria-pressed="false">Storm</button><button id="sun">Dusk</button>
 <button id="detail">Detail · Auto</button><button id="silence">Mute</button>
 <button id="mobileRescue">I'm stuck</button><button id="mobileFilter" aria-pressed="true">Filter on</button>
 <button id="ring">Ring bell</button>
 <a href="?render=model">Tabletop AR / VR</a><a href="?render=standard">Desktop view</a>
 <small>Walk towards a stair or climb the side ropes. In XR, pinch left to walk and pinch right on either side of your gaze to turn. With controllers use the left stick to walk, right to snap turn, grip to crouch and right trigger to fire. X and Y change decks. A changes sails and B changes light. Click the left stick for wind and the right for gunports. With a single select button, hold to move. On the rigging, release and hold again to reverse.</small>
 </section>
 <div id="pad"><i></i></div><div class="right"><button id="jump">Jump</button><button id="duck">Crouch</button><button id="salvo">Fire gun</button></div>
 <div role="status" id="aboardTip"></div>`
  ui.hidden = true
  document.body.append(ui)
  soundSettings(sound, $('controls'))
  const pollPad = controller()
  const keys = nav.keys
  function panel(id) {
    for (const name of ['decks', 'controls']) $(name).hidden = id === name ? !$(id).hidden : true
    for (const [name, target] of [
      ['where', 'decks'],
      ['systems', 'controls'],
    ]) {
      $(name).setAttribute('aria-controls', target)
      $(name).setAttribute('aria-expanded', String(!$(target).hidden))
    }
    nav.reset()
    center()
  }
  let messageUntil = 0
  function say(s) {
    messageUntil = performance.now() + 3700
    $('aboardTip').textContent = s
  }
  const click = (id, f) => ($(id).onclick = f)
  click('where', () => panel('decks'))
  click('mobileRescue', () => {
    nav.recover()
    panel(null)
  })
  click('mobileFilter', () => {
    const f = light.uniforms.grade
    f.value = 1 - f.value
    $('mobileFilter').textContent = f.value ? 'Filter on' : 'Filter off'
    $('mobileFilter').setAttribute('aria-pressed', String(!!f.value))
  })
  click('systems', () => panel('controls'))
  for (const [id, [title]] of Object.entries(nav.stops)) {
    const b = document.createElement('button')
    b.textContent = title
    b.dataset.stop = id
    b.onclick = () => {
      panel()
      if (!nav.visit(id)) say('Landing obstructed')
    }
    $('decks').append(b)
  }
  game.nextCourse = () => {
    sound.rope()
    course = (course + 1) % 4
    sim.course(['full', 'battle', 'tops', 'furl'][course])
    $('sail').textContent = actions[(course + 1) % 4]
    say(actions[course])
  }
  $('sail').textContent = actions[1]
  click('sail', game.nextCourse)
  game.toggleLight = () => {
    day = day === 1 ? 0.13 : 1
    $('sun').textContent = day === 1 ? 'Dusk' : 'Daylight'
  }
  click('sun', game.toggleLight)
  click('ports', () => {
    sound.thump(0.15)
    sim.portsWant = 1 - sim.portsWant
    $('ports').textContent = sim.portsWant ? 'Close gunports' : 'Open gunports'
  })
  click('port', () => {
    sound.tick()
    sim.hold += Math.PI / 12
    say('Course 15° to port')
  })
  click('starboard', () => {
    sound.tick()
    sim.hold -= Math.PI / 12
    say('Course 15° to starboard')
  })
  const rain = tempest(T, scene, camera, matchMedia('(prefers-reduced-motion: reduce)').matches, 1800)
  let priorWind = 13
  function storm(on) {
    if (on) priorWind = sim.windKn
    sim.windKn = on ? 38 : priorWind
    $('tempest').setAttribute('aria-pressed', String(on))
    $('wind').textContent = 'Wind · ' + sim.windKn + ' kn'
  }
  click('tempest', () => storm(sim.windKn !== 38))
  click('wind', () => {
    if (sim.windKn === 38) storm(false)
    sim.windKn = sim.windKn === 13 ? 20 : sim.windKn === 20 ? 6 : 13
    $('wind').textContent = 'Wind · ' + sim.windKn + ' kn'
  })
  click('ring', () => {
    sound.bell(2)
    game.bell = sim.t
  })
  click('silence', () => {
    if (sound.on) sound.stop()
    else sound.start()
    $('silence').textContent = sound.on ? 'Mute' : 'Sound on'
  })
  click('jump', () => {
    nav.jump = true
  })
  click('duck', () => {
    nav.crouch = !nav.crouch
    $('duck').textContent = nav.crouch ? 'Stand' : 'Crouch'
  })
  game.fire = () => {
    if (sim.ports < 0.98 || !sim.portsWant) {
      say('Open the gunports first')
      return
    }
    if (nav.trip || nav.climb) {
      say('Return to the deck to fire')
      return
    }
    const deck = game.levels[levelAt(walker.p)]
    const point = new T.Vector3(),
      dir = new T.Vector3(Math.cos(nav.yaw), 0, -Math.sin(nav.yaw))
    let best = Infinity,
      gun
    for (const g of ship.guns) {
      const gunDeck = g.deck === 'FC' || g.deck === 'CAR' ? 'QD' : g.deck
      if (g.rec > 0 || gunDeck !== deck) continue
      point.setFromMatrixPosition(g.live).sub(nav.eye)
      const range = point.length()
      if (range > 3.6) continue
      const score = range - 0.5 * dir.dot(point)
      if (score >= best) continue
      // Check the line to the breech against static bulkheads and fittings.
      let blocked = false
      for (let d = 0.12; d < range - 0.24; d += 0.05) {
        const t = d / range
        if (walker.at(nav.eye.x + t * point.x, nav.eye.y + t * point.y, nav.eye.z + t * point.z)) {
          blocked = true
          break
        }
      }
      if (blocked) continue
      if (score < best) {
        best = score
        gun = g
      }
    }
    if (!gun) {
      say('Move closer to a gun on this deck')
      return
    }
    gun.rec = 1
    sim.recoilHeel += 0.002 * gun.side
    const muzzle = light.uniforms.burst.value
      .set(gun.k === 'gun' ? 2.95 + gun.shift : 1.6, 0, 0)
      .applyMatrix4(gun.live)
    game.shot = { t: sim.t, p: muzzle.clone(), d: new T.Vector3(1, 0, 0).transformDirection(gun.live) }
    light.uniforms.flash.value = 1
    sound.gun(muzzle.distanceTo(nav.eye), gun.side * 0.42)
    say(gun.name.replaceAll('_', ' ') + ' fired')
  }
  click('salvo', game.fire)
  const view = $('view'),
    pad = $('pad')
  let thumb = null,
    look = null,
    px = 0,
    py = 0
  function center() {
    thumb = look = null
    pad.firstChild.style.transform = ''
    nav.stick.side = nav.stick.forward = 0
  }
  function move(e) {
    if (e.pointerId !== thumb) return
    const rect = pad.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2,
      y = e.clientY - rect.top - rect.height / 2
    const l = Math.max(Math.hypot(x, y), rect.width * 0.37)
    nav.stick.side = x / l
    nav.stick.forward = -y / l
    pad.firstChild.style.transform = 'translate(' + (32 * x) / l + 'px,' + (32 * y) / l + 'px)'
  }
  pad.onpointerdown = (e) => {
    thumb = e.pointerId
    pad.setPointerCapture(thumb)
    move(e)
  }
  pad.onpointermove = move
  pad.onlostpointercapture = (e) => {
    if (thumb === e.pointerId) {
      thumb = null
      pad.firstChild.style.transform = ''
      nav.stick.side = nav.stick.forward = 0
    }
  }
  view.onpointerdown = (e) => {
    if (!$('controls').hidden || !$('decks').hidden) {
      panel()
      return
    }
    look = e.pointerId
    view.setPointerCapture(look)
    px = e.clientX
    py = e.clientY
  }
  view.onpointermove = (e) => {
    if (e.pointerId !== look) return
    nav.yaw -= (e.clientX - px) * 0.005
    nav.pitch = T.MathUtils.clamp(nav.pitch - (e.clientY - py) * 0.0045, -1.47, 1.47)
    px = e.clientX
    py = e.clientY
  }
  view.onlostpointercapture = () => (look = null)
  addEventListener('keydown', (e) => {
    if (
      e.key === ' ' &&
      !e.repeat &&
      !e.target.matches?.('button,input,select,a') &&
      !document.querySelector('dialog[open]')
    ) {
      e.preventDefault()
      nav.jump = true
    }
    if (e.key === 'Escape') {
      panel()
      return
    }
    if (e.key.length === 1 && !$('letterKeys').checked) return
    if (e.target.matches?.('input,select,textarea') || !$('controls').hidden || !$('decks').hidden) return
    if (!e.metaKey && !e.ctrlKey) keys.add(e.key.toLowerCase())
  })
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  addEventListener('blur', () => {
    nav.reset()
    center()
  })
  document.addEventListener('visibilitychange', () => {
    nav.reset()
    center()
    prev = 0
  })
  function resize() {
    if (renderer.xr.isPresenting) return
    const cap = [470000, 950000, 1850000][quality]
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 1 ? 84 : 72
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(cap / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  addEventListener('resize', resize)
  function tier(value) {
    quality = value
    fast = slow = 0
    frameStats.tier = value
    $('detail').textContent = 'Detail · ' + (auto ? 'Auto' : ['Low', 'Medium', 'High'][quality])
    resize()
  }
  click('detail', () => {
    const next = auto ? 2 : quality - 1
    auto = next < 0
    tier(auto ? 1 : next)
  })
  let entering = false,
    passthrough = false
  async function enter(mode) {
    if (entering || renderer.xr.isPresenting) return
    entering = true
    let session
    try {
      session = await navigator.xr.requestSession(mode, {
        optionalFeatures: ['local-floor', 'hand-tracking'],
      })
      passthrough = mode === 'immersive-ar'
      light.sky.visible = !passthrough
      session.addEventListener(
        'end',
        () => {
          passthrough = false
          light.sky.visible = true
          ui.hidden = false
          prev = 0
          $('ports').textContent = sim.portsWant ? 'Close gunports' : 'Open gunports'
          $('wind').textContent = 'Wind · ' + sim.windKn + ' kn'
          $('duck').textContent = 'Crouch'
          queueMicrotask(resize)
        },
        { once: true }
      )
      if (auto) tier(1)
      renderer.xr.setFramebufferScaleFactor([0.65, 0.8, 1][quality])
      renderer.xr.setFoveation([1, 0.75, 0.45][quality])
      nav.bind(session)
      panel()
      ui.hidden = true
      prev = 0
      await renderer.xr.setSession(session)
    } catch (error) {
      if (session) await session.end().catch(() => {})
      passthrough = false
      light.sky.visible = true
      ui.hidden = false
      say('XR unavailable · ' + error.message)
    } finally {
      entering = false
    }
  }
  for (const [id, mode] of [
    ['vr', 'immersive-vr'],
    ['walkAR', 'immersive-ar'],
  ]) {
    navigator.xr
      ?.isSessionSupported?.(mode)
      .then((ok) => {
        $(id).hidden = !ok
      })
      .catch(() => {})
    click(id, () => enter(mode))
  }
  const photo = photoMode(
    {
      renderer,
      camera,
      size: resize,
      get ui() {
        return started
      },
      beforePhoto() {
        panel()
        prev = 0
      },
      afterPhoto() {
        light.uniforms.photoGain.value = 1
        prev = 0
      },
    },
    {
      render() {
        light.uniforms.photoGain.value = renderer.toneMappingExposure
        renderer.render(scene, camera)
      },
    },
    null,
    $('detail'),
    false
  )
  function frame(now, frame) {
    if ((document.hidden && !frame) || frame?.session?.visibilityState === 'hidden') return
    if (photo.active) {
      photo.render()
      return
    }
    if (frame && frame.session.visibilityState === 'visible-blurred') {
      prev = 0
      return
    }
    const dt = prev ? T.MathUtils.clamp((now - prev) * 0.001, 0, 0.075) : 0
    prev = now
    const pad = pollPad(
      started &&
        !renderer.xr.isPresenting &&
        document.hasFocus() &&
        $('controls').hidden &&
        $('decks').hidden &&
        !document.querySelector('dialog[open]')
    )
    if (pad.duck) $('duck').click()
    if (pad.rescue) $('mobileRescue').click()
    else if (pad.action) $('salvo').click()
    nav.step(dt, frame, pad)
    const tick = !started ? 0 : dt
    game.update(
      tick,
      nav.eye,
      quality,
      sim.windKn === 38 ? day * 0.46 : day,
      nav.yaw,
      nav.pitch,
      !!frame,
      camera,
      frame ? renderer.xr.getCamera().cameras : null
    )
    rain(
      tick,
      { wind: sim.windKn, cloud: 2, dir: 285 },
      passthrough || nav.eye.y < 7.9 || (nav.eye.x < -17 && nav.eye.y < 11.1)
    )
    if (passthrough) light.sea.visible = false
    if (game.shot) {
      const { t, p, d } = game.shot,
        age = sim.t - t
      smoke.forEach((s, i) => {
        if (i >= 9) {
          const fire = i < 12,
            life = fire ? 0.18 : 0.28 + 0.04 * (i - 12)
          s.visible = age >= 0 && age < life
          if (!s.visible) return
          s.position
            .copy(p)
            .addScaledVector(d, fire ? 0.4 + (i - 9) * 0.65 : 0.3 + (1 - Math.exp(-3 * age)) * (3 + (i % 5)))
          if (!fire) {
            s.position.y += age * (3 * Math.sin(i * 3.7) + 1 - 5 * age)
            s.position.x += age * Math.cos(i * 2.8) * 3
          }
          s.scale.setScalar(fire ? 1.9 - (i - 9) * 0.38 : 0.13)
          s.material.opacity = 1 - age / life
          return
        }
        const k = age - 0.029 * i
        s.visible = k >= 0 && k < 7
        if (!s.visible) return
        s.position.copy(p).addScaledVector(d, (0.4 + 0.25 * i) * Math.sqrt(k) + k * 0.41)
        s.position.y += k * (0.55 + 0.29 * Math.sin(i * 3.9))
        s.position.x += k * (0.68 * Math.cos(i * 4.45) - 0.62)
        const drift = k - 1 + Math.exp(-k)
        s.position.x += sim.app.x * 0.58 * drift
        s.position.z += sim.app.z * 0.58 * drift
        s.material.opacity = 0.72 * (1 - k / 7) ** 1.5
        s.scale.setScalar(0.24 + Math.sqrt(k) * 1.63)
      })
      if (age > 7.4) game.shot = null
    }
    if (game.bell !== undefined) {
      const t = sim.t - game.bell
      ship.parts.bell.rotation.z = Math.sin(t * 6) * 0.77 * Math.exp(-t)
    }
    renderer.render(scene, camera)
    frameStats.triangles = renderer.info.render.triangles
    frameStats.calls = renderer.info.render.calls
    if (!started) return
    if (dt > 0) avg += 0.045 * (dt * 1000 - avg)
    frameStats.ms = avg
    if (auto && frames > 55) {
      const goal = frame ? 13.9 : 22
      slow = avg > goal * 1.12 ? slow + dt : 0
      fast = avg < goal * 0.79 ? fast + dt : 0
      if (slow > 2.4 && quality > 0) {
        tier(quality - 1)
        if (frame) renderer.xr.setFoveation([1, 0.75, 0.45][quality])
      }
      if (fast > 7 && quality < 2) {
        tier(quality + 1)
        if (frame) renderer.xr.setFoveation([1, 0.75, 0.45][quality])
      }
    }
    if (++frames % 10 === 1 && !frame) {
      $('where').textContent = nav.deck() + ' ▾'
      $('course').textContent =
        (sim.u / 0.51444).toFixed(1) +
        ' kn · ' +
        ((437 - (Math.round((sim.yaw * 180) / Math.PI) % 360)) % 360) +
        '°'
      if (performance.now() > messageUntil)
        $('aboardTip').textContent = nav.climb
          ? (nav.climb.hintUntil ??= performance.now() + 3000) > performance.now()
            ? nav.climb.platform
              ? 'Walk on the top · Back at ropes to descend'
              : 'Forward to climb · Back to descend'
            : ''
          : nav.trip
            ? 'On the stairs'
            : ''
    }
    sound.update(tick, {
      wind: sim.app.v,
      wx: sim.app.x,
      wz: sim.app.z,
      canvas:
        Object.values(sim.ship.sails).reduce((v, a) => v + a.set, 0) /
        Math.max(1, Object.keys(sim.ship.sails).length),
      listener: nav.eye,
      right: { x: Math.sin(nav.yaw), z: Math.cos(nav.yaw) },
      gust: sim.gust,
      speed: Math.max(0, sim.u),
      luff: sim.luff,
      sea: sim.windKn / 13,
      inside: nav.climb
        ? 0
        : levelAt(walker.p) === 5
          ? walker.p.x < -17
            ? 1
            : 0
          : levelAt(walker.p) === 4 && walker.p.x > 0.6 && walker.p.x < 12.4
            ? 0.4
            : levelAt(walker.p) < 5
              ? 1
              : 0,
      rollRate: sim.rv ?? 0,
      day,
    })
  }
  if (!nav.visit('QD')) throw Error('Quarterdeck landing unavailable')
  resize()
  frame(performance.now())
  window.aboard = { sound, game, nav, renderer, camera, scene, frameStats, rig }
  $('loadmsg').textContent = 'Walk the ship or open Ship for available XR modes.'
  $('bar').hidden = true
  $('go').hidden = false
  $('gofine').hidden = false
  click('go', () => {
    $('load').hidden = true
    ui.hidden = false
    started = true
    prev = 0
    try {
      sound.start()
    } catch {
      $('silence').disabled = true
      $('silence').textContent = 'Sound unavailable'
    }
    say('Left thumb to walk · Drag to look')
    renderer.setAnimationLoop(frame)
  })
}
start().catch((e) => {
  console.error(e)
  $('loadmsg').textContent = 'Walkthrough unavailable. ' + e.message
  const a = document.createElement('a')
  a.href = '?render=model'
  a.textContent = 'Open lightweight exterior'
  $('loadmsg').after(a)
})
