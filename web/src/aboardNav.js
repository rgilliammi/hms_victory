import { tracking } from './tracking.js'
import { moveRig, shroudPath, jumpFromRig } from './ladders.js'
import * as T from 'three'
import { deckY, deckNames } from './aboardShip.js'

const stops = {
  POOP: ['Poop deck', -29.2, 1.6, -4],
  QD: ['Quarterdeck', -13.4, 2.7, -6],
  fore: ['Forecastle', 23.25, -2.1, 171, 'QD'],
  hardy: ['Captain’s cabin', -24.3, -1.6, 192, 'QD'],
  UGD: ['Upper gun deck', -2.65, -1.5, 3],
  cabin: ['Great cabin', -24.6, 2.85, 148, 'UGD'],
  gangway: ['Starboard gangway', 3, 11.4, 154, 'MGD'],
  MGD: ['Middle gun deck', -0.9, 1, 2],
  galley: ['Galley', 17.158, 1.29, 128, 'MGD'],
  LGD: ['Lower gun deck', 12, 2.2, 176],
  ORL: ['Orlop', -11.3, 0.9, 176],
  HOLD: ['Hold', 5.6, 0.5, 178],
}
const rad = Math.PI / 180
const clamp = T.MathUtils.clamp
export function navigation(game, camera, rig, renderer, sound) {
  const { sim, ship, walker: w, stairs, levels, levelAt, beam } = game
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches,
    tilt = new T.Quaternion(),
    angles = new T.Euler()
  const keys = new Set(),
    stick = { side: 0, forward: 0 }
  const head = new T.Vector3(),
    eye = new T.Vector3(),
    facing = new T.Vector3(),
    prev = new T.Vector3()
  const state = {
    yaw: 0,
    pitch: 0,
    trip: null,
    climb: null,
    snap: 0,
    entered: false,
    tap: false,
    crouch: false,
    eye,
    stick,
    keys,
  }
  const up = new T.Vector3(0, 1, 0)
  const gamepads = new Map(),
    tracked = tracking(rig)
  let turning = false,
    handWalk = false
  let nextStep = 0,
    baseHeight = 0
  function releaseMovement() {
    keys.clear()
    stick.side = stick.forward = 0
    state.tap = false
  }
  function reset() {
    releaseMovement()
    gamepads.clear()
    tracked.reset()
    turning = handWalk = false
  }
  function visit(name) {
    const [, x, z, yaw, d = name] = stops[name]
    if (!w.put(x, d === 'HOLD' ? -6.12 : deckY(x, ship.J.decks[d], z), z)) return false
    state.yaw = yaw * rad
    state.pitch = name === 'galley' ? -14 * rad : -0.105
    state.trip = null
    state.climb = null
    w.crouch = state.crouch = false
    state.entered = false
    releaseMovement()
    state.stop = name
    return true
  }
  function climb(m, side) {
    const deck = m.name === 'mizzen' ? 'POOP' : 'QD',
      x = m.x - 2.4,
      y = deckY(x, ship.J.decks[deck]),
      h = beam(x, deck)
    const curve = shroudPath(m, side, h, y, w.p)
    state.climb = {
      landing: (...a) => w.landing(...a),
      d: 0,
      C: curve,
      L: curve.getLength(),
      m,
      s: side,
      start: { ...w.p },
      eye: w.eye,
      direction: 1,
    }
    if (!renderer.xr.isPresenting) {
      state.yaw = (-side * Math.PI) / 2
      state.pitch = 0.69
    }
  }
  function readXR(frame) {
    if (!frame) return
    const pose = frame.getViewerPose(renderer.xr.getReferenceSpace())
    if (!pose || frame.session.visibilityState === 'visible-blurred') {
      reset()
      state.entered = false
      return
    }
    const { position, orientation } = pose.transform
    head.copy(position)
    facing.set(0, 0, -1).applyQuaternion(orientation)
    const offset = Math.atan2(-facing.z, facing.x)
    state.pitch = Math.asin(clamp(facing.y, -1, 1))
    if (!state.entered) {
      state.entered = true
      prev.copy(head)
      baseHeight = head.y
      state.snap = state.yaw - offset
    }
    let forward = state.tap ? (state.climb?.direction ?? 1) : 0,
      side = 0,
      turn = 0,
      crouch = false,
      deckStep = 0
    const sources = frame.session.inputSources
    const hands = tracked.sample(frame, renderer.xr.getReferenceSpace())
    const moving = hands.find((h) => h.left && h.down)
    if (moving && !handWalk && state.climb) state.climb.direction *= -1
    handWalk = !!moving
    if (moving) forward = state.climb?.direction ?? 0.74
    const steer = hands.find((h) => !h.left && h.down)
    if (steer && !turning) {
      // Project the pinch onto the viewer's right axis.
      const d = steer.point.clone().sub(head)
      const lateral = d.x * Math.sin(offset) + d.z * Math.cos(offset)
      state.snap -= (lateral < 0 ? -1 : 1) * 30 * rad
    }
    turning = !!steer
    for (const source of sources) {
      if (source.hand) continue
      const pad = source.gamepad
      if (!pad || pad.axes.length < 2) continue
      const buttons = Array.from(pad.buttons).map((b) => b.pressed)
      const last = gamepads.get(source) ?? []
      const axis = (i) => {
        const v = pad.axes[(pad.axes.length >= 4 ? 2 : 0) + i] ?? 0
        return Math.abs(v) < 0.18 ? 0 : v
      }
      if (source.handedness === 'right') {
        turn = axis(0)
        if (sources.length === 1) forward = -axis(1)
        if (buttons[3] && !last[3]) sim.portsWant = 1 - sim.portsWant
        if (buttons[0] && !last[0]) {
          if (state.climb) state.jump = true
          else game.fire()
        }
        if (buttons[4] && !last[4]) game.nextCourse()
        if (buttons[5] && !last[5]) game.toggleLight()
      } else {
        side = axis(0)
        forward = -axis(1)
        if (buttons[3] && !last[3]) sim.windKn = sim.windKn === 13 ? 20 : sim.windKn === 20 ? 6 : 13
        if (buttons[4] && !last[4]) deckStep++
        if (buttons[5] && !last[5]) deckStep--
      }
      crouch ||= !!buttons[1]
      gamepads.set(source, buttons)
    }
    // Finish sampling both controllers before a transfer. Retain their button
    // edges, but discard the old room-space displacement and heading.
    const target = deckStep && levels[levelAt(w.p) + deckStep]
    if (target && visit(target)) {
      state.snap = state.yaw - offset
      state.entered = true
      state.lock = Math.abs(turn) > 0.3
      prev.copy(head)
      baseHeight = head.y
      return
    }
    if (Math.abs(turn) > 0.68 && !state.lock) {
      state.snap -= Math.sign(turn) * 30 * rad
      state.lock = true
    }
    if (Math.abs(turn) < 0.3) state.lock = false
    state.yaw = state.snap + offset
    if (!state.trip && !state.climb) {
      // Advance the virtual body only over supported planking. Compensate the
      // remaining tracked offset in the XR rig so leaning cannot cross walls.
      const step = head.clone().sub(prev).setY(0).applyAxisAngle(up, state.snap)
      const count = Math.ceil(step.length() / 0.032)
      if (count > 0 && count < 14)
        for (let i = 0; i < count; i++) {
          const x = w.p.x + step.x / count,
            z = w.p.z + step.z / count
          const y = w.stable(x, w.p.y, z, crouch ? 0.96 : 1.34)
          if (y === null) break
          w.eye += w.p.y - y
          Object.assign(w.p, { x, y, z })
        }
    }
    prev.copy(head)
    state.crouch = crouch
    stick.forward = forward
    stick.side = side
  }
  function step(dt, frame, pad = { forward: 0, side: 0, yaw: 0, pitch: 0 }) {
    readXR(frame)
    const held = (k) => (keys.has(k) ? 1 : 0)
    if (!renderer.xr.isPresenting) {
      state.yaw += (held('arrowleft') - held('arrowright') - pad.yaw) * dt * 2
      state.pitch = clamp(
        state.pitch + (held('arrowup') - held('arrowdown') - pad.pitch) * 1.4 * dt,
        -1.43,
        1.43
      )
    }
    const f = clamp(pad.forward + stick.forward + held('w') - held('s'), -1, 1),
      s = clamp(pad.side + stick.side + held('d') - held('a'), -1, 1)
    const c = Math.cos(state.yaw),
      t = Math.sin(state.yaw)
    const dx = c * f + t * s,
      dz = -t * f + c * s
    const xr = renderer.xr.isPresenting
    w.crouch = state.crouch || !!held('c')
    if (!state.trip && !state.climb) {
      const next = stairs.approach(w.p, dx, dz)
      if (next) state.trip = stairs.begin(w.p, next)
      if (f < 0.1) state.releaseRig = false
      if (!state.trip && !state.releaseRig && !w.air && f > 0.18 && Math.abs(dz) > 0.52)
        for (const m of ship.J.masts) {
          const d = m.name === 'mizzen' ? 'POOP' : 'QD',
            x = m.x - 2.4,
            side = Math.sign(dz)
          if (
            Math.abs(w.p.x - x) < 1.48 &&
            Math.abs(w.p.y - deckY(x, ship.J.decks[d])) < 0.58 &&
            w.p.z * side > beam(x, d) - 2.05
          ) {
            climb(m, side)
            break
          }
        }
    }
    if (state.trip) {
      const tr = state.trip,
        dir = Math.sign(tr.to.x - tr.start.x),
        before = tr.u
      if (stairs.step(tr, dt * clamp(dx * dir, -1, 1) * 1.26, dz * dt * 1.15)) state.trip = null
      if (Math.floor(before * 9) !== Math.floor(tr.u * 9)) sound.step(0.68, levelAt(w.p) < 5 ? 1 : 0)
    } else if (state.climb) {
      const r = state.climb
      if (state.jump || pad.jump) jumpFromRig(r, w.p, xr || reduced)
      const before = r.d
      const standing = !!r.platform
      const pos = moveRig(r, f, s, dt, xr ? 1.8 : 3.1, state.yaw)
      if (Math.floor(before / 0.62) !== Math.floor(r.d / 0.62)) sound.creak(0.5)
      if (!xr && !standing && r.platform) state.pitch = -0.16
      Object.assign(w.p, { x: pos.x, y: pos.y, z: pos.z })
      w.eye = T.MathUtils.lerp(r.eye, r.platform ? 1.57 : 1.45, T.MathUtils.smoothstep(r.d, 0, 2))
      if (r.done || (r.d <= 0 && f < 0 && !r.drop)) {
        if (
          !w.put(r.done ? r.start.x : r.m.x - 2.4 + r.grip, r.start.y, r.start.z) &&
          !w.put(r.start.x, r.start.y, r.start.z)
        )
          visit('QD')
        state.releaseRig = true
        sound.step(1, 0)
        state.climb = null
        state.pitch = 0
        // Wait for release before a held select can start another climb.
        state.tap = false
      }
    } else {
      if (w.gun(w.p.x, w.p.y, w.p.z, 1.34)) w.evade()
      const speed =
        (w.crouch ? 1 : xr ? 1.52 : pad.run || held('shift') ? 3.8 : 2.36) / Math.max(1, Math.hypot(dx, dz))
      const n = Math.max(1, Math.ceil(dt / 0.021))
      for (let i = 0; i < n; i++) w.step(dt / n, dx * speed, dz * speed, !i && (state.jump || pad.jump))
      if (w.dist > nextStep) {
        sound.step(0.57, levelAt(w.p) < 5 ? 1 : 0)
        nextStep = w.dist + 0.76
      }
    }
    state.jump = false
    eye.copy(w.p)
    eye.y += w.eye
    if (xr) {
      eye.y += clamp(head.y - baseHeight, -0.69, 0.045) + 0.05
      if (!state.trip && !state.climb)
        eye.y = Math.max(w.p.y + 0.54, Math.min(eye.y, w.p.y + w.roof(w.p.x, w.p.y, w.p.z) - 0.105))
      rig.rotation.y = state.snap
      rig.position.copy(head).applyAxisAngle(up, state.snap).negate().add(eye)
    } else {
      rig.rotation.y = 0
      rig.position.set(0, 0, 0)
      camera.position.copy(eye)
      camera.rotation.set(state.pitch, state.yaw - Math.PI / 2, 0, 'YXZ')
      if (!reduced)
        camera.quaternion.premultiply(
          tilt.setFromEuler(angles.set(-sim.roll * 0.46, 0, -sim.pitch * 0.46, 'XZY'))
        )
    }
    rig.updateMatrixWorld(true)
  }
  function bind(session) {
    reset()
    state.entered = false
    state.lock = false
    // A single-button source has no backward axis. Release to stop, then
    // hold again to reverse. A full ascent always leaves descent available.
    const tap = (e) => {
      const source = e.inputSource
      if (source?.hand || source?.gamepad?.axes.length >= 2) return
      const down = e.type === 'selectstart'
      if (down && !state.tap && state.climb) state.climb.direction *= -1
      state.tap = down
    }
    session.addEventListener('selectstart', tap)
    session.addEventListener('selectend', tap)
    session.addEventListener('visibilitychange', () => {
      reset()
      state.entered = false
    })
    session.addEventListener('inputsourceschange', reset)
    session.addEventListener(
      'end',
      () => {
        reset()
        state.crouch = false
        state.pitch = 0
        state.entered = false
      },
      { once: true }
    )
  }
  return Object.assign(state, {
    visit,
    recover() {
      const origin = state.climb?.start ?? state.trip?.start ?? w.p
      if (!w.recover(origin)) return visit('QD')
      reset()
      state.trip = state.climb = null
      state.entered = state.crouch = false
      state.pitch = -0.12
      return true
    },
    step,
    reset,
    bind,
    stops,
    deck: () => (state.climb ? 'Rigging' : deckNames[levels[levelAt(w.p)]]),
  })
}
