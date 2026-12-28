// Validate the source images, measured camera matrices and build identity,
// then make the private, offline comparison. No shader or pixel corrections.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { replays } from './runtime-lenses.mjs'
import { liveAlbum } from './replay-sea.mjs'
const sea = process.argv.includes('--sea')
const [root, out = sea ? 'OnDeck' : 'Compare'] = process.argv.slice(2)
const dir = join(root, out)
const checkOnly = process.argv.includes('--verify')
const json = (...args) => JSON.parse(readFileSync(join(root, ...args), 'utf8'))
const checked = new Set()
function image(file, sha, width, height) {
  if (checked.has(file)) throw Error('Repeated input ' + file)
  const data = readFileSync(join(root, file))
  assert.equal(createHash('sha256').update(data).digest('hex'), sha, file)
  if (file.endsWith('.png')) {
    assert.equal(data.readUInt32BE(16), width, file)
    assert.equal(data.readUInt32BE(20), height, file)
  } else {
    assert.equal(data.readUInt16BE(0), 0xffd8, file)
    let i = 2
    while (i + 9 < data.length && data[i] === 255 && ![192, 193, 194].includes(data[i + 1])) {
      const length = data.readUInt16BE(i + 2)
      if (length < 2) throw Error(file)
      i += length + 2
    }
    assert.ok([192, 193, 194].includes(data[i + 1]), file)
    assert.equal(data.readUInt16BE(i + 5), height, file)
    assert.equal(data.readUInt16BE(i + 7), width, file)
  }
  checked.add(file)
}
function near(a, b, eps = 1e-5) {
  assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < eps, a + ' vs ' + b)
}
function matchedBook() {
  const groups = {
    now: 'LiveDesktop',
    before: 'LiveBefore',
    watch: 'LiveWatch',
    mobile: 'LiveAboard',
    prior: 'AboardBefore',
    sphere: 'SphereFronts',
  }
  const reports = Object.fromEntries(Object.entries(groups).map(([k, d]) => [k, json(d, 'report.json')]))
  const commit = reports.before.baseline.commit
  assert.match(commit, /^[a-f0-9]{40}$/)
  assert.equal(reports.prior.baseline.commit, commit)
  assert.deepEqual(reports.prior.baseline.substituted, reports.before.baseline.substituted)
  assert.ok(reports.prior.baseline.substituted.includes('src/materials/walkship.bin'))
  assert.ok(reports.prior.baseline.substituted.includes('src/materials/deckShade.bin'))
  assert.ok(reports.watch.refit.watch.hammocks && !reports.now.refit.watch)
  const frames = replays(root)
  const book = []
  for (const [id, report] of Object.entries(reports)) {
    const mobile = ['mobile', 'prior'].includes(id)
    const sphere = id === 'sphere'
    assert.equal(report.mode, sphere ? 'panorama' : mobile ? 'aboard' : 'standard')
    assert.equal(report.watch === true, id === 'watch')
    assert.equal(!!report.baseline, ['before', 'prior'].includes(id))
    assert.equal(report.chrome, reports.now.chrome)
    assert.deepEqual(report.viewport, mobile ? { width: 1792, height: 1008 } : { width: 3840, height: 2160 })
    if (!sphere) assert.deepEqual(report.device, (mobile ? reports.mobile : reports.now).device)
    const expected = frames.filter((f) => !sphere || f.source.pitch !== null)
    assert.deepEqual(
      report.results.map((r) => r.name),
      expected.map((f) => f.name)
    )
    for (const [index, frame] of expected.entries()) {
      const row = report.results[index]
      assert.deepEqual(row.source, frame.source)
      assert.deepEqual(row.pose, frame.pose)
      near(row.fov, frame.fov)
      const { width, height } = report.viewport
      assert.ok(row.buffer[0] >= width && row.buffer[1] >= height)
      image(groups[id] + '/' + row.name + '.jpg', row.sha256, width, height)
      if (sphere) continue
      const m = row.measured
      for (const n of ['positionError', 'axisError', 'fovError']) near(m[n], 0)
      const control = (mobile ? reports.mobile : reports.now).results[index]
      for (const [j, value] of m.local.entries()) near(value, reports.now.results[index].measured.local[j])
      assert.equal(m.quality, 2)
      assert.equal(m.ports, 1)
      near(row.elapsed, control.elapsed)
      for (const [field, value] of Object.entries(control.weather)) near(row.weather[field], value)
      if (!mobile && row.source.sun) near(m.sunError, 0, 0.01)
      assert.ok(row.triangles > 0)
    }
  }
  for (const { name, source, fov } of frames) {
    const { folder, key, width, height, sha256, pitch } = source
    const file = folder + '/' + key + '.png'
    image(file, sha256, width, height)
    const info = json(folder, 'settings.json')
    const paths = {}
    for (const [id, group] of Object.entries(groups)) {
      if (id === 'sphere') continue
      paths[id] = [group + '/' + name + '.jpg', group + '/report.json', reports[id].viewport.width]
    }
    paths.cycles = [
      pitch === null ? file : groups.sphere + '/' + name + '.jpg',
      folder + '/settings.json',
      pitch === null ? width : reports.sphere.viewport.width,
    ]
    book.push({
      name,
      caption: source.caption,
      zone: source.zone,
      folder,
      key,
      fov,
      eye: source.eye,
      lens: source.lens,
      sun: !!source.sun,
      panorama: pitch !== null,
      paths,
      lighting: info.lighting,
      aperture: info.fstop,
      loose: info.loose_ends,
      samples: info.samples,
    })
  }
  return { book, commit }
}
const { book, commit } = sea ? liveAlbum(root, json, image, near) : matchedBook()
const stats = {
  views: book.length,
  panoramas: book.filter((x) => x.panorama).length,
  sun: book.filter((x) => x.sun).length,
  files: checked.size,
  commit: commit.slice(0, 7),
}
if (sea) {
  stats.sea = true
  stats.angles = new Set(book.map((f) => f.key)).size
}
console.log(stats)
const data = JSON.stringify({ stats, book }).replaceAll('<', '\\u003c')
const template = readFileSync(new URL('./replay-book.html', import.meta.url), 'utf8')
const html = template
  .replace('@trio', sea ? 'before-now-gallery.jpg' : 'before-now-cycles.jpg')
  .replace('@companion', sea ? '../Compare/index.html' : '../OnDeck/index.html')
  .replace('@data', () => data)
const pagePath = join(dir, 'index.html')
if (checkOnly) assert.equal(readFileSync(pagePath, 'utf8') === html, true, 'Stale comparison')
const save = checkOnly ? null : captureWriter(dir)
if (save) save('index.html', html)
const url = pathToFileURL(pagePath).href
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1650, height: 980 } })
  const errors = []
  page.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err.message)
  })
  page.on('requestfailed', (r) => errors.push(r.url()))
  for (const [sheet, file] of [
    ['pair', 'side-by-side.jpg'],
    ['trio', sea ? 'before-now-gallery.jpg' : 'before-now-cycles.jpg'],
  ]) {
    await page.goto(url + '?sheet=' + sheet)
    await page.waitForSelector('#sheet[data-ready]', { timeout: 60000 })
    const proof = page.locator('#sheet')
    const bounds = await proof.boundingBox()
    if (save) save(file, await proof.screenshot({ type: 'jpeg', quality: 96, timeout: 60000 }))
    else {
      const shot = await page.evaluate(async (file) => {
        const pic = new Image()
        pic.src = file
        await pic.decode()
        return [pic.naturalWidth, pic.naturalHeight]
      }, file)
      assert.deepEqual(shot, [Math.ceil(bounds.width), Math.ceil(bounds.height)])
    }
    console.log(file, bounds.width, bounds.height)
  }
  await page.goto(url)
  await page.waitForSelector('main[data-ready]')
  assert.equal(await page.locator('#shots option').count(), book.length)
  assert.equal(await page.locator('#frame img').count(), 2)
  for (const mode of await page.locator('#mode option').evaluateAll((o) => o.map((x) => x.value))) {
    await page.selectOption('#mode', mode)
    await page.waitForSelector('main[data-ready]')
    const pics = await page
      .locator('#frame img')
      .evaluateAll((o) => o.map((x) => [x.dataset.kind, x.naturalWidth, x.naturalHeight]))
    for (const [kind, w, h] of pics) {
      assert.equal(w, book[0].paths[kind][2])
      assert.equal(w / h, 16 / 9)
    }
    console.log(mode, pics.map(([kind]) => kind).join(' / '))
  }
  await page.selectOption('#mode', 'pair')
  await page.waitForSelector('main[data-ready]')
  await page.click('#wipe')
  await page.click('#twice')
  await page.locator('#split').focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#split').inputValue(), '51')
  const transforms = await page
    .locator('#frame img')
    .evaluateAll((o) => o.map((x) => getComputedStyle(x).transform))
  assert.ok(transforms[0] === transforms[1] && transforms[0].startsWith('matrix(2,'))
  await page.click('#wipe')
  await page.click('#next')
  await page.waitForSelector('main[data-ready]')
  assert.ok(page.url().endsWith('#' + book[1].name))
  await page.keyboard.press('ArrowLeft')
  await page.waitForSelector('main[data-ready]')
  assert.ok(page.url().endsWith('#' + book[0].name))
  for (const width of [1366, 800, 390]) {
    await page.setViewportSize({ width, height: 865 })
    await page.goto(url + '#' + (sea ? 'Scud_helm' : 'GunStudy_coil') + '/trio')
    await page.waitForFunction(
      () => document.querySelector('main[data-ready]') && document.querySelectorAll('#frame img').length === 3
    )
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.selectOption('#shots', book.at(-1).name)
    await page.waitForSelector('main[data-ready]')
    assert.equal(await page.locator('#reader').isVisible(), !sea)
    await page.selectOption('#mode', 'pair')
    await page.waitForSelector('main[data-ready]')
    await page.click('#wipe')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.click('#wipe')
  }
  if (checkOnly) {
    await page.setViewportSize({ width: 1580, height: 910 })
    await page.selectOption('#mode', 'trio')
    for (const view of book) {
      await page.selectOption('#shots', view.name)
      await page.waitForSelector('main[data-ready]')
      const visible = await page
        .locator('#frame img')
        .evaluateAll((o) =>
          o.map((x) => [x.dataset.kind, x.getAttribute('src'), x.naturalWidth, x.naturalHeight])
        )
      assert.equal(visible.length, 3)
      assert.equal(await page.evaluate(() => document.body.innerText.includes('undefined')), false)
      for (const [id, src, w, h] of visible) {
        assert.equal(src, '../' + view.paths[id][0])
        assert.equal(w, view.paths[id][2])
        assert.equal(w / h, 16 / 9)
      }
    }
  }
  assert.deepEqual(errors, [])
  console.log('Checked controls, zoom, alignment and mobile layout')
} finally {
  await browser.close()
}
