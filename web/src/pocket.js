import { fitViewport } from './viewport.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { tracking, miniature } from './tracking.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import hullURL from './materials/roadstead.bin?url'
import appleURL from './materials/victory.usdz?url'

const $ = (id) => document.getElementById(id)
async function geometry() {
  const response = await fetch(hullURL)
  if (!response.ok) throw Error('Ship data unavailable')
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const groups = []
  let vertices = 0,
    indices = 0,
    offset = 0
  while (offset < bytes.byteLength) {
    const [n, t] = new Uint32Array(bytes, offset, 2)
    if (!n || !t || t % 3 || offset + 8 + n * 12 + t * 4 > bytes.byteLength)
      throw Error('Incomplete ship data')
    groups.push({ offset: offset + 8, n, t })
    offset += 8 + n * 12 + t * 4
    vertices += n
    indices += t
  }
  const p = new Float32Array(vertices * 3),
    normal = new Int8Array(vertices * 3),
    c = new Uint8Array(vertices * 3),
    tri = new Uint32Array(indices)
  let a = 0,
    b = 0
  for (const { offset, n, t } of groups) {
    const xyz = new Int16Array(bytes, offset, 3 * n),
      ids = new Uint32Array(bytes, offset + n * 12, t)
    for (let i = 0; i < n * 3; i++) p[3 * a + i] = xyz[i] / 450
    normal.set(new Int8Array(bytes, offset + n * 6, n * 3), a * 3)
    c.set(new Uint8Array(bytes, offset + n * 9, n * 3), a * 3)
    for (let i = 0; i < t; i++) tri[b + i] = ids[i] + a
    a += n
    b += t
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
  g.setAttribute('color', new T.BufferAttribute(c, 3, true))
  g.setIndex(new T.BufferAttribute(tri, 1))
  g.computeBoundingSphere()
  return g
}

function gallery(origin) {
  const surface = (w, h, draw) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    draw(canvas.getContext('2d'))
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return map
  }
  const grain = surface(1024, 256, (c) => {
    c.fillStyle = '#4a251b'
    c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 940; i++) {
      const y = 256 * Math.random()
      c.strokeStyle = i % 2 ? '#b26a3829' : '#130e112e'
      c.beginPath()
      for (let j = 0; j <= 128; j++)
        c.lineTo(j * 8, y + 2 * Math.sin(j * 0.12 + y * 0.06) + Math.sin(j * 0.25) + Math.random())
      c.stroke()
    }
  })
  const walnut = new T.MeshStandardMaterial({ map: grain, roughness: 0.32 })
  const bronze = new T.MeshStandardMaterial({ color: 0xd7a457, metalness: 0.48, roughness: 0.27 })
  const ebony = new T.MeshStandardMaterial({ color: 0x231b18, roughness: 0.5 })
  const shape = (geo, mat, x, y, z) => {
    const o = new T.Mesh(geo, mat)
    o.position.set(x, y, z)
    origin.add(o)
  }
  for (const [w, h, d, y, mat, r] of [
    [83, 0.41, 25, 0.205, ebony, 0.18],
    [84, 0.58, 26, 0.7, walnut, 0.25],
    [83, 0.115, 25.3, 1.0475, bronze, 0.05],
    [82.6, 1.48, 24.8, 1.845, walnut, 0.16],
    [83, 0.14, 25.2, 2.655, bronze, 0.06],
    [83.5, 0.45, 25.6, 2.95, walnut, 0.18],
    [82, 0.1, 24, 3.225, ebony, 0.045],
  ])
    shape(new RoundedBoxGeometry(w, h, d, 2, r), mat, 4, y, 0)
  for (const x of [-15, 14]) {
    for (const [r, b, h, y] of [
      [1.8, 2.1, 0.19, 3.37],
      [1.12, 1.6, 0.32, 3.625],
      [0.8, 0.8, 1.15, 4.36],
      [1.35, 1, 0.38, 4.85],
      [1.38, 1.38, 0.31, 5.15],
    ])
      shape(new T.CylinderGeometry(r, b, h, 40), bronze, x, y, 0)
  }
  const plaque = surface(1536, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 1536, 48)
    for (const [p, v] of [
      [0, '#975927'],
      [0.28, '#ffdf98'],
      [0.75, '#c58b47'],
      [1, '#f6cb83'],
    ])
      g.addColorStop(p, v)
    c.fillStyle = g
    c.fillRect(0, 0, 1536, 128)
    c.strokeStyle = c.fillStyle = '#382117'
    c.lineWidth = 3
    c.strokeRect(9, 9, 1518, 110)
    c.textAlign = 'center'
    c.font = 'bold 83px Georgia,serif'
    c.fillText('H M S   V I C T O R Y     ·     1 8 0 5', 768, 93)
    for (const x of [36, 1500]) {
      c.beginPath()
      c.arc(x, 64, 8, 0, Math.PI * 2)
      c.fill()
    }
  })
  for (const sign of [-1, 1])
    shape(
      new T.PlaneGeometry(16, 1.33).rotateY(sign < 0 ? Math.PI : 0),
      new T.MeshBasicMaterial({ map: plaque }),
      3,
      1.84,
      12.415 * sign
    )
}
async function boot() {
  const ui = document.createElement('div')
  ui.id = 'pocket'
  ui.innerHTML = `<style>
  #pocket{position:fixed;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;color:#f8efe0;z-index:12;font:16px "Alegreya Sans",sans-serif}
  #pocket header{padding:calc(18px + env(safe-area-inset-top)) 20px 34px;background:linear-gradient(#0b2338a8,transparent);text-shadow:0 1px 6px #07152188}
  #pocket strong{display:block;font:28px "IM Fell DW Pica",serif}
  #pocket footer{background:linear-gradient(transparent,#081923e8 50%);padding:60px 14px calc(18px + env(safe-area-inset-bottom));text-align:center}
  #pocket nav{display:flex;flex-wrap:wrap;justify-content:center;gap:7px;margin:8px 0}
  #pocket :is(a,button){pointer-events:auto;font:600 15px "Alegreya Sans",sans-serif;text-decoration:none;background:#122635e8;border:1px solid #ebd5b264;color:#fff1d6;padding:11px 13px;border-radius:5px;cursor:pointer}
  #pocket [rel=ar],#pocket .xr{background:#f2ca86;color:#162c38}
  #pocket small{display:block;max-width:480px;margin:auto;color:#e7eced}
  </style><header><strong>HMS Victory</strong>1805 &nbsp; · &nbsp; Museum model</header>
  <footer><nav><button id="broad">Broadside</button><button id="astern">Stern</button><button id="prow">Bow</button></nav>
  <nav id="experiences"><a class="xr" href="?render=aboard">First person · AR / VR</a><a href="?render=standard">Desktop</a></nav>
  <small role="status" id="mobile-help">Drag to orbit · Pinch to inspect</small></footer>`
  document.body.append(ui)
  const actions = $('experiences'),
    hint = $('mobile-help')
  if (
    /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    const link = document.createElement('a')
    link.rel = 'ar'
    link.href = appleURL
    // Quick Look needs a direct image child of the anchor.
    const icon = document.createElement('img')
    icon.src =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="86" height="16"><text x="0" y="13" font-size="14" fill="#122635" font-family="sans-serif">View in AR</text></svg>'
      )
    icon.alt = 'View in AR'
    link.append(icon)
    actions.prepend(link)
  }
  const renderer = new T.WebGLRenderer({
    canvas: $('view'),
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.xr.enabled = true
  renderer.xr.setFramebufferScaleFactor(0.85)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.08, 1600)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.09
  controls.minDistance = 4
  controls.maxDistance = 650
  const light = new T.DirectionalLight(0xfff1d8, 2.1)
  light.position.set(-18, 55, 35)
  scene.add(light, new T.HemisphereLight(0xfff7ed, 0x9caeba, 1.77))
  const sky = new T.Mesh(
    new T.SphereGeometry(750, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 ray;void main(){vec3 d=normalize(ray);float a=smoothstep(-.55,.68,d.y);
    vec3 sky=mix(vec3(.009,.019,.029),vec3(.124,.203,.265),a)+.062*exp(-5.*abs(d.y+.14));
    gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
    }`,
    })
  )
  const ship = new T.Mesh(
    await geometry(),
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.79 })
  )
  ship.geometry.computeBoundingBox()
  const keel = -ship.geometry.boundingBox.min.y
  const origin = new T.Group()
  origin.add(ship)
  const base = keel + 4.6
  ship.position.y = base
  gallery(origin)
  scene.add(origin, sky)
  const rim = new T.DirectionalLight(0xffd094, 1.5)
  rim.position.set(18, 34, -45)
  scene.add(rim)
  function pose(key) {
    const [p, t] = {
      broad: [
        [0, 45, 155],
        [7, 32, 0],
      ],
      astern: [
        [-73, 27, 21],
        [-23, 20, 0],
      ],
      prow: [
        [74, 24, 18],
        [26, 21, 0],
      ],
    }[key]
    camera.position.fromArray(p)
    controls.target.fromArray(t)
    if (key === 'broad') camera.position.z = Math.max(176, 170 / camera.aspect)
    else if (camera.aspect < 1)
      camera.position
        .sub(controls.target)
        .multiplyScalar(Math.min(1.68, 0.93 / camera.aspect))
        .add(controls.target)
    controls.update()
  }
  for (const k of ['broad', 'astern', 'prow']) $(k).onclick = () => pose(k)
  const resize = () => {
    if (renderer.xr.isPresenting) return
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    fitViewport(
      renderer,
      innerWidth,
      innerHeight,
      Math.min(devicePixelRatio, 1.7, Math.sqrt(1750000 / (innerWidth * innerHeight)))
    )
  }
  addEventListener('resize', resize)
  resize()
  pose('broad')
  const reticle = new T.Mesh(
    new T.RingGeometry(0.115, 0.125, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdc89, side: T.DoubleSide })
  )
  reticle.visible = false
  scene.add(reticle)
  const tracked = tracking(scene),
    model = miniature(origin)
  let locating = false,
    ar = false,
    hit = null,
    placed = false,
    active = null,
    entering = false
  const overlay = document.createElement('div')
  overlay.hidden = true
  overlay.style.cssText =
    'position:fixed;bottom:6vh;left:4vw;right:4vw;text-align:center;color:white;text-shadow:0 1px 3px black'
  overlay.addEventListener('beforexrselect', (e) => e.preventDefault())
  const caption = document.createElement('p')
  overlay.append(caption)
  for (const [label, fn] of [
    ['↶', () => (origin.rotation.y += Math.PI / 8)],
    ['↷', () => (origin.rotation.y -= Math.PI / 8)],
    ['−', () => model.scale(origin.scale.x / 1.2)],
    ['+', () => model.scale(origin.scale.x * 1.2)],
    ['Place again', reposition],
    ['Exit', () => active?.end()],
  ]) {
    const btn = document.createElement('button')
    btn.textContent = label
    btn.onclick = fn
    btn.style.cssText =
      'min-height:44px;min-width:42px;margin:2px;background:#112837eb;color:white;border-radius:9px'
    overlay.append(btn)
  }
  document.body.append(overlay)
  function reposition() {
    if (!ar) return
    origin.visible = placed = false
    model.reset()
    caption.textContent = 'Aim at a level surface and tap to place'
  }
  function restore() {
    locating = false
    tracked.reset()
    model.reset()
    overlay.hidden = true
    try {
      hit?.cancel()
    } catch {}
    hit = null
    ar = placed = false
    active = null
    reticle.visible = false
    sky.visible = origin.visible = true
    origin.position.set(0, 0, 0)
    origin.scale.setScalar(1)
    origin.quaternion.identity()
    ship.position.set(0, base, 0)
    controls.enabled = true
    ui.hidden = false
    camera.near = 0.08
    camera.far = 1600
    // End listeners run before Three has restored the non-XR framebuffer.
    queueMicrotask(() => {
      if (!active) {
        resize()
        pose('broad')
      }
    })
  }
  function place(e) {
    if (locating || !ar || placed || e?.inputSource?.gamepad?.buttons[1]?.pressed) return
    if (hit && !reticle.visible) return
    if (hit && reticle.visible) origin.position.copy(reticle.position)
    else {
      const c = renderer.xr.getCamera()
      c.getWorldDirection(origin.position).multiplyScalar(1.4).add(c.position)
      origin.position.y -= 0.23
    }
    caption.textContent = 'Turn or resize with the controls below'
    placed = true
    reticle.visible = false
    origin.visible = true
  }
  async function enter(mode) {
    if (active || entering) return
    entering = true
    try {
      const cameraAR = mode === 'immersive-ar'
      const session = await navigator.xr.requestSession(mode, {
        optionalFeatures: cameraAR
          ? ['hit-test', 'hand-tracking', 'dom-overlay']
          : ['local-floor', 'hand-tracking'],
        ...(cameraAR ? { domOverlay: { root: overlay } } : {}),
      })
      active = session
      ar = cameraAR
      locating = ar && !!session.requestHitTestSource
      session.addEventListener('end', restore, { once: true })
      session.addEventListener('select', place)
      session.addEventListener('squeeze', reposition)
      if (ar) {
        reposition()
        overlay.hidden = !session.domOverlayState
      }
      renderer.xr.setReferenceSpaceType('local')
      controls.enabled = false
      ui.hidden = true
      sky.visible = false
      camera.position.set(0, 0, 0)
      camera.quaternion.identity()
      camera.near = 0.025
      camera.far = 40
      camera.updateProjectionMatrix()
      ship.position.y = base
      origin.scale.setScalar(0.012)
      origin.visible = placed = !ar
      origin.position.set(0, -0.42, -1.7)
      if (!ar) scene.background = new T.Color(0x182936)
      session.addEventListener(
        'end',
        () => {
          scene.background = null
        },
        { once: true }
      )
      await renderer.xr.setSession(session)
      if (ar && session.requestHitTestSource) {
        try {
          const space = await session.requestReferenceSpace('viewer')
          const src = await session.requestHitTestSource({ space })
          if (active === session) hit = src
          else src.cancel()
        } catch {
          /* No plane detection. Use a viewer-relative placement. */
        } finally {
          if (active === session) locating = false
        }
      }
    } catch (error) {
      if (active) await active.end().catch(() => {})
      restore()
      hint.textContent = 'Could not enter XR. ' + error.message
    } finally {
      entering = false
    }
  }
  renderer.setAnimationLoop((time, frame) => {
    if (!renderer.xr.isPresenting) controls.update()
    if (frame && active) {
      const hands = tracked.sample(frame, renderer.xr.getReferenceSpace())
      if (placed) model.update(time, active.inputSources, hands)
      else if (ar && hands.some((h) => h.pressed)) place()
    }
    if (frame && ar && hit && !placed) {
      const pose = frame
        .getHitTestResults(hit)
        .map((r) => r.getPose(renderer.xr.getReferenceSpace()))
        .find((p) => p && p.transform.matrix[5] > 0.94)
      reticle.visible = !!pose && !placed
      if (pose) reticle.position.copy(pose.transform.position)
    }
    renderer.render(scene, camera)
  })
  $('load').hidden = true
  for (const [mode, label] of [
    ['immersive-ar', 'Tabletop AR'],
    ['immersive-vr', 'Miniature VR'],
  ]) {
    if (
      !navigator.xr?.isSessionSupported ||
      !(await navigator.xr.isSessionSupported(mode).catch(() => false))
    )
      continue
    const b = document.createElement('button')
    b.className = 'xr'
    b.textContent = label
    b.onclick = () => enter(mode)
    actions.prepend(b)
    if (mode === 'immersive-ar') hint.textContent = 'In AR, aim at a level surface and tap to place the ship.'
  }
  if (!isSecureContext) hint.textContent = 'WebXR requires HTTPS. Drag to orbit or pinch to inspect.'
}
boot().catch((e) => {
  $('loadmsg').textContent = 'Exterior unavailable. ' + e.message
  console.error(e)
})
