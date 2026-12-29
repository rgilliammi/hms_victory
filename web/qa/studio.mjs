// Run from web after building. Isolate production meshes in a disposable browser.
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const save = captureWriter(process.argv[2])
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 800 } })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250))
  })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=standard&artStudy')
  await page.locator('#go').click()
  await page.locator('#load').waitFor({ state: 'hidden' })
  const rake = process.argv.includes('--rake')
  const items = await page.evaluate(async () => {
    const app = window.victory,
      { ship, renderer, scene, camera, sun } = app
    app.paused = true
    app.go('trucks')
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
    await renderer.setAnimationLoop(null)
    const studio = new scene.constructor()
    studio.background = sun.color.clone().setHex(0xb5b8b9)
    studio.environment = scene.environment
    studio.environmentIntensity = 1.4
    app.S.light.value.set(0.48, 0.86, 0.17).normalize()
    app.S.day.value = 0.35
    const V = (...args) => camera.position.clone().set(...args)
    for (const [x, y, z, intensity] of [
      [3, 6, 4, 3.5],
      [-3, 4, -4, 3.1],
      [1, -4, -2, 1.3],
    ]) {
      const k = new sun.constructor()
      k.color.setHex(0xffffff)
      k.target.position.set(0, 0, 0)
      k.castShadow = false
      k.position.set(x, y, z)
      k.intensity = intensity
      studio.add(k)
    }
    renderer.toneMappingExposure = 1.35
    const cam = camera.clone()
    cam.clear()
    cam.aspect = 1
    cam.fov = 20
    cam.near = 0.001
    cam.far = 60
    cam.clearViewOffset()
    cam.updateProjectionMatrix()
    // Retain the live ship transform. Procedural finishes and rope billboards
    // use the inverse pose to recover ship-local coordinates from the eye.
    const stand = new ship.body.constructor()
    stand.matrixAutoUpdate = false
    stand.matrix.copy(ship.root.matrixWorld)
    studio.add(stand)
    const entries = new Map()
    function record(id, parts, source) {
      const lo = V(Infinity, Infinity, Infinity),
        hi = V(-Infinity, -Infinity, -Infinity)
      const point = V(0, 0, 0),
        local = ship.root.matrix.clone()
      const include = (p) => {
        lo.min(p)
        hi.max(p)
      }
      for (const o of parts) {
        o.visible = true
        o.frustumCulled = false
        o.updateMatrix()
        const g = o.geometry,
          a = g.attributes
        if (a.rP) {
          for (let i = 0; i < g.instanceCount; i++)
            for (const attr of [a.rP, a.rQ]) include(point.fromBufferAttribute(attr, i))
          continue
        }
        const upper = Math.min(g.drawRange.start + g.drawRange.count, g.index?.count ?? a.position.count)
        for (let i = g.drawRange.start; i < upper; i++) {
          point.fromBufferAttribute(a.position, g.index ? g.index.getX(i) : i)
          if (o.isInstancedMesh) {
            o.getMatrixAt(0, local)
            point.applyMatrix4(local)
          }
          include(point.applyMatrix4(o.matrix))
        }
      }
      if (!Number.isFinite(lo.x)) throw Error('Empty ' + id)
      const size = hi.clone().sub(lo)
      entries.set(id, { parts, centre: lo.lerp(hi, 0.5), size, source })
    }
    const gun = ship.guns
      .filter((g) => g.deck === 'MGD')
      .sort(
        (a, b) =>
          V(1.31, 4, 5.75).distanceToSquared(V(0, 0, 0).setFromMatrixPosition(a.live)) -
          V(1.31, 4, 5.75).distanceToSquared(V(0, 0, 0).setFromMatrixPosition(b.live))
      )[0]
    const barrel = []
    ship.body.traverseVisible((o) => {
      if (!o.isInstancedMesh || !o.geometry.attributes.iLight || o.name === 'Ordnance shadows') return
      const mat = o.matrix.clone()
      for (let j = 0; j < o.count; j++) {
        o.getMatrixAt(j, mat)
        if (mat.elements.some((x, i) => Math.abs(x - gun.live.elements[i]) > 0.0001)) continue
        const m = o.clone()
        m.count = 1
        m.setMatrixAt(0, mat)
        m.geometry = o.geometry.clone()
        const a = m.geometry.attributes.iLight
        a.setXY(0, a.getX(j), a.getY(j))
        barrel.push(m)
      }
    })
    record('gun', barrel, 'battery.js')
    const collected = (key, accept) =>
      ship.body.artStudy[key].filter((o) => accept(o.geometry.boundingBox.getCenter(V(0, 0, 0))))
    record(
      'bitts',
      collected('bitts', (p) => p.x > 18.28),
      'ridingBitts.js'
    )
    const fits = collected('sickBay', (p) => Math.abs(p.x - 18.45) < 0.235 && Math.abs(p.z - 2.75) < 0.24)
    record('stool', fits, 'sickBay.js')
    record(
      'linen',
      collected('sickBay', (p) => Math.abs(p.x - 15.75) < 0.23 && Math.abs(p.z - 3) < 0.18),
      'sickBay.js'
    )
    const pillar = ship.body.artStudy.pillar[0].geometry.boundingBox.getCenter(V(0, 0, 0))
    record(
      'pillar',
      collected(
        'pillar',
        (p) => Math.abs(p.x - pillar.x) < 0.01 && Math.abs(p.z - pillar.z) < 0.01 && p.y > 5.1
      ),
      'framing.js'
    )
    const slide = ship.guns.find((g) => g.k === 'carronade' && g.m.elements[14] < 0)
    const mounted = collected('bed', (p) => p.z < 0)
    const bedCount = mounted.length
    // The stationary bed is in ship coordinates. Recover the moving
    // carriage from the matching recoil transform, even if off camera.
    ship.body.traverse((o) => {
      if (o.name !== 'Ordnance shadows' || !o.userData.sectionGeometry) return
      const matrix = o.matrix.clone()
      for (let j = 0; j < o.count; j++) {
        o.getMatrixAt(j, matrix)
        if (matrix.elements.some((v, i) => Math.abs(slide.live.elements[i] - v) > 0.0001)) continue
        const geo = o.userData.sectionGeometry.clone()
        const light = geo.attributes.iLight
        light.setXY(0, slide.l[0], slide.l[1])
        const mesh = new o.constructor(geo, o.material, 1)
        mesh.setMatrixAt(0, matrix)
        mounted.push(mesh)
      }
    })
    if (!bedCount || mounted.length === bedCount) throw Error('Incomplete slide mounting')
    record('carronade', mounted, 'carronadeSlide.js')
    const r = ship.ropes,
      a = r.geometry.attributes
    const laid = ship.body.getObjectByName('Laid breeching')
    const { stride, slotIndices, heavyIndices } = laid.userData.rig
    let slot = -1,
      dist = Infinity
    const start = V(0, 0, 0).fromBufferAttribute(a.rP, gun.first)
    for (
      let i = 0;
      i < Math.min(laid.geometry.index.count, laid.geometry.drawRange.count) / slotIndices;
      i++
    ) {
      const d = V(0, 0, 0)
        .fromBufferAttribute(laid.geometry.attributes.position, i * stride)
        .distanceTo(start)
      if (d < dist) {
        slot = i
        dist = d
      }
    }
    if (dist > 0.05) throw Error('Breeching outside near tier ' + dist)
    const b = laid.clone()
    b.geometry = laid.geometry.clone()
    b.geometry.setDrawRange(slot * slotIndices, heavyIndices)
    record('breeching', [b], 'breeching.js')
    const falls = laid.clone()
    falls.geometry = laid.geometry.clone()
    falls.geometry.setDrawRange(slot * slotIndices + heavyIndices, slotIndices - heavyIndices)
    record('falls', [falls], 'gunLines.js + breeching.js')
    for (const [id, name] of [
      ['decanter', 'Claret decanter'],
      ['glass', 'Wine glass'],
    ]) {
      const p = ship.desk.props.find((p) => p.name === name)
      const list = []
      p.group.traverse((o) => {
        if (o.isMesh) list.push(o.clone())
      })
      record(id, list, 'optics.js')
    }
    // Catch old static lamp frames left behind when replacing the swinging fittings.
    const frame = ship.body
      .getObjectByName('Static_inside')
      ?.children.find((o) => o.material === ship.materials.metal)
    if (!frame) throw Error('Missing interior metal batch')
    const p = frame.geometry.attributes.position
    for (const i of frame.geometry.index.array) {
      if (
        Math.abs(p.getX(i) + 25) < 0.09 &&
        Math.abs(p.getY(i) - 10.29) < 0.09 &&
        Math.abs(p.getZ(i) + 2) < 0.09
      )
        throw Error('Static metal through swinging cabin lamp: ' + frame.geometry.attributes.color.getX(i))
    }
    if (ship.lightwork.stands !== 7) throw Error('Expected seven silver stands, got ' + ship.lightwork.stands)
    const lantern = []
    ship.lightwork.pendants[0].hook.traverse((o) => {
      if (o.isMesh) lantern.push(o.clone())
    })
    record('lantern', lantern, 'optics.js')
    // Test all three vertices. Never slice triangles at the selection plane.
    function select(id, bounds) {
      const list = []
      ship.body.traverse((o) => {
        if (
          !o.isMesh ||
          o.isInstancedMesh ||
          o.geometry.isInstancedBufferGeometry ||
          !o.layers.test(cam.layers)
        )
          return
        if (id !== 'stove' && o.name !== 'Coppers metal') return
        const g = o.geometry,
          p = g.attributes.position
        if (id === 'stove' && [ship.materials.deck, ship.materials.wood].includes(o.material)) return
        if (!p || !g.attributes.color) return
        const indices = [],
          inside = new Uint8Array(p.count)
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i)
          inside[i] =
            x >= bounds[0] &&
            (x <= bounds[1] || (id === 'stove' && o.name === 'Coppers metal' && x < 18.2)) &&
            y >= bounds[2] &&
            y <= bounds[3] &&
            z >= bounds[4] &&
            z <= bounds[5]
        }
        for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
          const x = g.index ? g.index.getX(i) : i,
            y = g.index ? g.index.getX(i + 1) : i + 1,
            z = g.index ? g.index.getX(i + 2) : i + 2
          if (inside[x] && inside[y] && inside[z]) indices.push(x, y, z)
        }
        if (!indices.length) return
        const part = o.clone()
        part.geometry = new g.constructor()
        for (const [key, attr] of Object.entries(g.attributes)) part.geometry.setAttribute(key, attr)
        part.geometry.setIndex(indices)
        list.push(part)
      })
      record(id, list, 'galley spatial sample')
    }
    select('stove', [15.4, 18.173, 3.35, 5.174, -1.27, 1.27])
    select('pot', [18.81, 19.075, 4.209, 4.45, 2.9, 3.23])
    select('steel', [19.13, 19.38, 4.209, 4.38, 2.9, 3.23])
    const angles = [
      [1, 0.48, 1.25],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, 1, 0.0001],
    ]
    const lights = studio.children.filter((o) => o.isLight)
    window.shoot = (id, grazing) => {
      if (grazing) {
        studio.environmentIntensity = 0.45
        lights[0].position.set(4, 1, -1)
        lights[0].intensity = 6.8
        lights[1].intensity = 0.65
        lights[2].intensity = 0.38
        app.S.light.value.copy(lights[0].position).normalize()
      }
      const { parts, centre, size } = entries.get(id)
      for (const o of parts) {
        o.material = o.material.clone()
        o.material.envMapIntensity = 1
      }
      stand.add(...parts)
      const paper = document.createElement('canvas')
      paper.width = 2400
      paper.height = 1600
      const ctx = paper.getContext('2d')
      const hashes = new Set()
      for (const [i, angle] of angles.entries()) {
        cam.position
          .fromArray(angle)
          .normalize()
          .multiplyScalar(size.length() * 3.22)
          .add(centre)
        cam.position.applyMatrix4(stand.matrix)
        cam.up.set(0, 1, 0).transformDirection(stand.matrix)
        cam.lookAt(centre.clone().applyMatrix4(stand.matrix))
        renderer.render(studio, cam)
        const x = (i % 3) * 800,
          y = Math.floor(i / 3) * 800
        ctx.drawImage(renderer.domElement, x, y, 800, 800)
        const pixels = ctx.getImageData(x, y, 800, 800).data
        let hash = 0
        const colors = new Set()
        for (let k = 0; k < pixels.length; k += 44) {
          const c = pixels[k] * 65536 + pixels[k + 1] * 256 + pixels[k + 2]
          hash = Math.imul(hash ^ c, 16777619)
          colors.add(c)
        }
        if (colors.size < 8 || hashes.has(hash))
          throw Error('Empty or repeated ' + id + ' ' + i + ' ' + colors.size)
        hashes.add(hash)
      }
      stand.remove(...parts)
      return paper.toDataURL('image/jpeg', 0.96).split(',')[1]
    }
    return Array.from(entries, ([id, { size, source }]) => ({
      id,
      source,
      triangles: entries.get(id).parts.reduce((count, part) => {
        const g = part.geometry
        return (
          count +
          (Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position.count) *
            (g.instanceCount ?? 1)) /
            3
        )
      }, 0),
      mm: size.toArray().map((x) => Math.round(x * 1000)),
      angles,
    }))
  })
  for (const item of items) {
    console.log(item.id, item.mm)
    const data = await page.evaluate((id) => window.shoot(id), item.id)
    if (errors.length) throw Error(errors.join('\n'))
    save(item.id + '.jpg', Buffer.from(data, 'base64'))
  }
  if (rake)
    for (const item of items) {
      const data = await page.evaluate((id) => window.shoot(id, true), item.id)
      if (errors.length) throw Error(errors.join('\n'))
      save(item.id + '-rake.jpg', Buffer.from(data, 'base64'))
    }
  save('manifest.json', JSON.stringify(items, null, 2))
  save(
    'index.html',
    '<!doctype html><meta charset=utf-8><title>Victory studio</title><style>body{background:#162028;color:white;font:18px system-ui;margin:4%}img{width:100%}</style><h1>Victory / WebGPU studio</h1>Quarter · +X · −X · +Z · −Z · Overhead' +
      items
        .map(
          ({ id, mm, triangles }) =>
            '<h2>' +
            id +
            ' · ' +
            mm.join(' × ') +
            ' mm · ' +
            triangles.toLocaleString('en-US') +
            ' triangles</h2><a href="' +
            id +
            '.jpg"><img alt="' +
            id +
            '" src="' +
            id +
            '.jpg"></a>' +
            (rake
              ? '<details><summary>Raking light</summary><img alt="' +
                id +
                ' under raking light" src="' +
                id +
                '-rake.jpg"></details>'
              : '')
        )
        .join('')
  )
} finally {
  await browser?.close()
  await server.close()
}
