// Build a local comparison. Images stay in their immutable capture directories.
// Never copy private reference material or point the application at the library.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { plates } from './relight-data.mjs'
const [root, album, suffix, library] = process.argv.slice(2).filter((v) => v !== '--verify')
if (!root || !/^[A-Za-z][A-Za-z0-9_-]+$/.test(album ?? '') || !/^[A-Za-z0-9]*$/.test(suffix ?? ''))
  throw Error('Supply the capture root, new album name, run suffix and optional local reference root')
const verify = process.argv.includes('--verify')
const out = resolve(root, album)
const read = (path) => readFileSync(join(out, path))
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const code = (file) => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const book = plates(root, suffix, library)
const json = JSON.stringify(book)
const html = code('./relight.html')
  .replace('@data', () => json.replaceAll('<', '\\u003c'))
  .replace('@script', () => code('./relight-page.mjs'))
assert.ok(!html.includes('@data') && !html.includes('@script'))
const url = pathToFileURL(join(out, 'index.html')).href
const digests = {}
const save = verify ? null : captureWriter(out)
function output(name, bytes) {
  if (verify) assert.equal(sha(bytes), sha(read(name)), name)
  else save(name, bytes)
  digests[name] = sha(bytes)
}
output('measurements.json', JSON.stringify(book, null, 2) + '\n')
output('index.html', html)
const sheets = ['rooms', 'timber', 'watch', 'shipwright']
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] })
const page = await browser.newPage({ viewport: { width: 2260, height: 1550 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => errors.push(e.message))
page.on('requestfailed', (req) => {
  const why = req.failure()?.errorText
  if (why !== 'net::ERR_ABORTED') errors.push([req.url(), why])
})
page.on('request', (r) => {
  if (!r.url().startsWith('file:')) errors.push(r.url())
})
const links = new Set()
const collect = async () => {
  for (const href of await page.locator('a[href]').evaluateAll((list) => list.map((v) => v.href)))
    links.add(href)
}
async function decode() {
  await page.locator('#pictures img').first().waitFor({ timeout: 8000 })
  const sizes = await page.locator('#pictures img').evaluateAll((imgs) =>
    Promise.all(
      imgs.map(async (i) => {
        await i.decode()
        return [i.naturalWidth, i.naturalHeight]
      })
    )
  )
  assert.ok(sizes.every(([w, h]) => w >= 390 && h >= 300))
  assert.equal(await page.evaluate(() => /undefined|NaN|\bnull\b/.test(document.body.innerText)), false)
  await collect()
  return sizes
}
async function goto(anchor) {
  await page.goto(url + '#' + anchor)
  await page.waitForFunction(
    ([chapter, key]) => {
      const active = document.querySelector('#tabs a[aria-current]')
      if (!active || active.getAttribute('href') !== '#' + chapter) return false
      if (chapter === 'rates') return document.querySelector('#dataset')?.value === key
      return document.querySelector('#chooser')?.value === key
    },
    anchor.split('/'),
    { timeout: 9500 }
  )
}
async function layout(w) {
  await page.setViewportSize({ width: w, height: 900 })
  await goto('views/ChartLight_meridian')
  assert.equal((await decode()).length, 3)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), w)
  await page.getByRole('button', { name: 'Wipe', exact: true }).click()
  const comp = await decode()
  assert.deepEqual(comp, [
    [3840, 2160],
    [3840, 2160],
  ])
  await page.locator('#wiper').fill('37')
  assert.equal(
    await page.locator('#pictures').evaluate((node) => node.style.getPropertyValue('--cut')),
    '37%'
  )
  await page.locator('#zoom').fill('2.5')
  const mat = await page
    .locator('#pictures img')
    .evaluateAll((images) => images.map((i) => i.style.transform))
  assert.equal(mat[0], mat[1])
  assert.match(mat[0], /scale\(2\.5\)/)
  await page.click('#reset')
  await page.click('#next')
  await page.waitForFunction(() => document.querySelector('#chooser').value === 'Skylight_vault')
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() => document.querySelector('#chooser').value === 'ChartLight_meridian')
  await page.selectOption('#chooser', 'GunStudy_coil')
  await page.waitForFunction(() => document.querySelector('#chooser').value === 'GunStudy_coil')
  await page.getByRole('button', { name: 'Three views' }).click()
  await decode()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), w)
  await goto('rates/Wide')
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 84)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), w)
  await page.locator('#rates a[href="#rates/Wide/further"]').click()
  await page.waitForFunction(
    (n) => document.querySelectorAll('tbody tr').length === n,
    book.views.length - book.shots.closer
  )
  await collect()
}
try {
  for (const id of sheets) {
    const name = id + '.jpg'
    if (!verify) {
      await page.goto(url + '?sheet=' + id)
      await page.waitForSelector('#sheet[data-ready]', { timeout: 20000 })
      const bytes = await page.locator('#sheet').screenshot({ type: 'jpeg', quality: 96, timeout: 30000 })
      assert.ok(bytes.length >= 100000)
      output(name, bytes)
    } else {
      const bytes = read(name)
      assert.ok(bytes.length > 100000)
      digests[name] = sha(bytes)
    }
  }
  const manifest = JSON.stringify({ sourceFiles: book.files, digests }, null, 2) + '\n'
  if (verify) assert.equal(read('hashes.json').toString(), manifest)
  else save('hashes.json', manifest)
  for (const width of [1580, 800, 390]) await layout(width)
  await page.setViewportSize({ width: 1520, height: 910 })
  for (const [section, records] of Object.entries({
    views: book.views,
    deck: book.deck,
    moon: book.moon,
    fitting: book.fitting,
    tour: book.tour,
    mobile: book.mobile,
  })) {
    for (const record of verify ? records : records.slice(0, 2)) {
      await goto(section + '/' + record.key)
      const count = await page.locator('#modes button').count()
      for (let j = 0; j < (record === records[0] || section === 'moon' ? count : 1); j++) {
        await page.locator('#modes button').nth(j).click()
        await decode()
      }
    }
  }
  for (const [key, timings] of Object.entries(book.timing)) {
    await goto('rates/' + key)
    await collect()
    assert.equal(await page.locator('tbody tr').count(), Object.keys(timings.views).length)
  }
  for (const src of links) {
    const target = new URL(src)
    if (target.protocol === 'https:') continue
    assert.equal(target.protocol, 'file:')
    const file = fileURLToPath(target)
    assert.ok(statSync(file).isFile(), file)
    if (target.hash.startsWith('#view') && file.endsWith('lens.html'))
      assert.ok(readFileSync(file, 'utf8').includes('id="' + target.hash.slice(1) + '"'), src)
    if (file === join(out, 'index.html') && target.hash) {
      const [chapter, key] = target.hash.slice(1).split('/')
      if (key && chapter !== 'rates')
        assert.ok(
          book[chapter].some((v) => v.key === key),
          src
        )
    }
  }
  assert.deepEqual(errors, [])
  console.log(verify ? 'Verified' : 'Created', url, book.files, 'source files,', links.size, 'destinations')
  for (const [key, set] of Object.entries(book.timing))
    console.log(
      key,
      set.total.before.fps.toFixed(2),
      set.total.after.fps.toFixed(2),
      set.total.ms.toFixed(3),
      'ms change'
    )
} finally {
  if (errors.length) console.log(errors.slice(0, 6))
  await browser.close()
}
