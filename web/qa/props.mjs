// Run from web after building: node qa/props.mjs NEW_DIRECTORY [name-or-id]
// Uses only the local production bundle. Never alters the running user's session.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const [, , out, find = ''] = process.argv
if (!out) throw Error('Supply a new directory outside the repository')
await mkdir(out)
const save = (file, data) => writeFile(join(out, file), data, { flag: 'wx' })
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const page = await browser.newPage({ viewport: { width: 640, height: 640 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=standard')
  await page.locator('#go').click()
  await page.locator('#load').waitFor({ state: 'hidden' })
  if (errors.length) throw Error(errors.join('\n'))
  const catalog = await page.evaluate(async () => {
    const app = window.victory
    const { ship, renderer, scene, camera, sun } = app
    app.paused = true
    await renderer.setAnimationLoop(null)
    const studio = new scene.constructor()
    studio.background = sun.color.clone().setHex(0x495761)
    studio.environment = scene.environment
    const key = sun.clone()
    key.castShadow = false
    key.intensity = 2.2
    key.position.set(4, 6, 3)
    studio.add(key)
    const cam = camera.clone()
    cam.aspect = 1
    cam.fov = 26
    cam.near = 0.001
    cam.far = 10
    cam.clearViewOffset()
    cam.updateProjectionMatrix()
    const registry = new Map()
    const rows = []
    const v = () => camera.position.clone().setScalar(0)
    function register(name, group, position, size, source) {
      const xyz = position.toArray().map((x) => Math.round(1000 * x))
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '@' + xyz.join('_')
      if (registry.has(id)) throw Error('Duplicate id ' + id)
      let triangles = 0
      group.traverse((o) => {
        if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
      })
      rows.push({ name, id, xyz, mm: size.toArray().map((x) => Math.round(1000 * x)), source, triangles })
      registry.set(id, { group, position, size })
    }
    for (const p of ship.desk.props)
      register(
        p.name,
        p.group,
        p.home,
        p.half.clone().multiplyScalar(2),
        ['Wine glass', 'Claret decanter'].includes(p.name) ? 'optics.js' : 'chart.js'
      )
    for (const p of ship.lightwork.pendants) {
      const min = v().setScalar(Infinity),
        max = v().setScalar(-Infinity)
      p.obj.traverse((o) => {
        if (o.isMesh) {
          const g = o.geometry
          g.computeBoundingBox()
          min.min(g.boundingBox.min)
          max.max(g.boundingBox.max)
        }
      })
      register('Lantern', p.hook, min.clone().lerp(max, 0.5), max.sub(min), 'optics.js')
    }
    const fixed = [
      ['wool', [-20.1, 6.86, -1.32], 'survey.js', [-20.05, 7.14, -2.56]],
      ['marine', [-16.6, 4.84, 0.18], 'survey.js', [-16.3, 4.99, 1.48]],
      ['trucks', [1.31, 3.57, 5.75], 'battery.js', [2.46, 3.95, 4.35]],
      ['rack', [-13.95, 6.36, -3.1], 'watch.js', [-13.1, 6.63, -1.79]],
      ['dressings', [-14.63, -0.8, 0.013], 'details.js'],
      ['messKit', [1.38, 1.43, 6.16], 'survey.js'],
      ['compass', [-25.862, 9.737, -0.312], 'details.js'],
      ['taper', [-20.7, 7.496, 0], 'optics.js'],
      ['physic', [-14.18, -0.7, -0.19], 'details.js'],
      ['plait', [20.88, 4.96, 2.2], 'watch.js'],
      ['drawer', [-1.797, 5.91, 3.224], 'passage.js'],
      ['firebuckets', [9.91, 2.33, 3.95], 'survey.js'],
    ]
    for (const [id, target, source, eye] of fixed) {
      const view = app.views[id]
      rows.push({
        name: view.t,
        id: 'scene-' + id,
        xyz: target.map((x) => Math.round(x * 1000)),
        source,
        deck: view.detail,
        eye: eye ?? view.bd,
      })
      registry.set('scene-' + id, { view: id, target })
    }
    window.sheet = async (items) => {
      const paper = document.createElement('canvas')
      paper.width = 1680
      paper.height = 112 + items.length * 436
      const ctx = paper.getContext('2d')
      ctx.fillStyle = '#101e29'
      ctx.fillRect(0, 0, paper.width, paper.height)
      function label(s, x, y, font = '20px system-ui', ink = '#e4ebec') {
        ctx.fillStyle = ink
        ctx.font = font
        ctx.fillText(s, x, y)
      }
      label(
        'HMS  VICTORY    /    ' + (items[0].deck ? 'FITTINGS IN PLACE' : 'OBJECT STUDIES'),
        24,
        43,
        'bold 26px Georgia',
        '#f1d7a6'
      )
      label('WebGPU      •      Standard      /      millimetres', 1220, 42)
      const captions = items[0].deck
        ? ['A    Original', 'B    Left', 'C    Right', 'D    Raised']
        : ['A    Quarter', 'B    Overhead', 'C    Reverse', 'D    Underside']
      captions.forEach((s, i) => label(s, 24 + i * 414, 90))
      for (const [j, row] of items.entries()) {
        const { group, position, size, view, target } = registry.get(row.id)
        const y = 110 + j * 436
        label(row.name, 24, y + 25, 'bold 22px system-ui', '#f7dba7')
        label(
          row.id +
            '     /     ' +
            (row.deck
              ? row.deck + '     ' + row.xyz.join(', ')
              : row.mm.join(' × ') + ' mm     ' + row.triangles + ' triangles'),
          440,
          y + 25,
          '18px monospace'
        )
        label(row.source, 1490, y + 25, '18px system-ui')
        if (group) {
          studio.add(group)
          group.traverse((o) => {
            o.visible = true
          })
          renderer.toneMappingExposure = 1.35
        } else app.go(view)
        const captures = new Set()
        for (let i = 0; i < 4; i++) {
          if (group) {
            const d = [
              [0.65, 0.6, 1],
              [0, 1, 0.03],
              [-0.85, 0.26, -1],
              [0.4, -1, -0.5],
            ][i]
            cam.position
              .fromArray(d)
              .normalize()
              .multiplyScalar(size.length() * 2.6)
              .add(position)
            cam.lookAt(position)
            renderer.render(studio, cam)
          } else {
            const t = v().fromArray(target)
            const delta = v().fromArray(row.eye).sub(t)
            const offset = [0, -0.31, 0.31, 0][i]
            delta.applyAxisAngle(v().set(0, 1, 0), offset)
            if (i === 3) delta.y += delta.length() * 0.23
            app.fp.p.copy(t).add(delta)
            app.fp.y = Math.atan2(delta.z, -delta.x)
            app.fp.x = Math.atan2(-delta.y, Math.hypot(delta.x, delta.z))
            camera.fov = 53
            camera.updateProjectionMatrix()
            await new Promise(requestAnimationFrame)
            app.frame()
          }
          const x = 24 + i * 414
          ctx.drawImage(renderer.domElement, x, y + 40, 388, 388)
          // A reused GPU frame can silently fill four cells with a single view.
          const pixels = ctx.getImageData(x, y + 40, 388, 388).data
          const colours = new Set()
          let hash = 2166136261
          for (let k = 0; k < pixels.length; k += 16) {
            const sample = (pixels[k] << 16) | (pixels[k + 1] << 8) | pixels[k + 2]
            colours.add(sample)
            hash = Math.imul(hash ^ sample, 16777619)
          }
          if (colours.size < 12 || captures.has(hash))
            throw Error('Blank or repeated capture ' + row.id + ' / ' + captions[i])
          captures.add(hash)
        }
        if (group) studio.remove(group)
      }
      return paper.toDataURL('image/jpeg', 0.96).split(',')[1]
    }
    return rows
  })
  if (errors.length) throw Error(errors.join('\n'))
  const selected = catalog.filter((r) => (r.name + ' ' + r.id).toLowerCase().includes(find.toLowerCase()))
  if (!selected.length) throw Error('No matching props')
  const sheets = []
  for (const type of ['fittings', 'objects']) {
    const rows = selected.filter((r) => Boolean(r.deck) === (type === 'fittings'))
    // Review one of each type first, then inspect repeated installations.
    const seen = new Set()
    const duplicates = []
    const originals = []
    for (const row of rows) {
      ;(seen.has(row.name) ? duplicates : originals).push(row)
      seen.add(row.name)
    }
    rows.splice(0, rows.length, ...originals, ...duplicates)
    for (let n = 0; n < rows.length; n += 3) {
      const items = rows.slice(n, n + 3)
      const file = type + '-' + String(1 + n / 3).padStart(2, '0') + '.jpg'
      const data = await page.evaluate((items) => window.sheet(items), items)
      if (errors.length) throw Error(errors.join('\n'))
      await save(file, Buffer.from(data, 'base64'))
      console.log(file, items.map((r) => r.name).join(', '))
      sheets.push({ file, items })
    }
  }
  await save('manifest.json', JSON.stringify({ renderer: 'standard', units: 'mm', sheets }, null, 2))
  await save(
    'feedback.json',
    JSON.stringify(
      sheets.flatMap(({ file, items }) =>
        items.map(({ id }) => ({
          file,
          id,
          column: '',
          severity: 'unreviewed',
          finding: '',
          correction: '',
          retest: '',
        }))
      ),
      null,
      2
    )
  )
  await save(
    'index.html',
    '<!doctype html><meta charset=utf-8><title>HMS Victory • Prop review</title><style>body{background:#0a141c;color:#ffebc8;font:18px system-ui;margin:3%}img{width:100%;max-width:1680px}a{color:inherit}</style><h1>HMS Victory · Prop review</h1><p>Inspect each row for support, seams, material, scale and silhouette. Cite the ID and view letter in <a href="feedback.json">feedback.json</a>. Check placement in the viewer with <a href="manifest.json">manifest.json</a>.</p>' +
      sheets
        .map(
          ({ file }) =>
            '<h2>' +
            file +
            '</h2><a href="' +
            file +
            '"><img loading=lazy alt="' +
            file +
            '" src="' +
            file +
            '"></a>'
        )
        .join('')
  )
} finally {
  await browser?.close()
  await server.close()
}
