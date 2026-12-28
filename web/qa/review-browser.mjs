// Local, read-only browser checks for a bound portfolio. No new captures on disk.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

if (!process.argv[2]) throw Error('Provide the private capture root')
const root = fs.realpathSync(process.argv[2])
const url = (file) => pathToFileURL(path.join(root, file)).href
const exists = (file) => fs.existsSync(path.join(root, file))
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-networking'],
})

async function introduction(page) {
  const links = page.locator('figure>a')
  const dialog = page.locator('dialog')
  assert.equal(await links.count(), 12)
  const rooms = new Set()
  await links.first().click()
  for (let i = 0; i < 12; i++) {
    const [src, room] = await links.nth(i).evaluate((a) => [a.href, a.dataset.station])
    if (room) rooms.add(room)
    const actual = await dialog.evaluate(async (d) => {
      const img = d.querySelector('img')
      await img.decode()
      const link = d.querySelector('div a')
      return [
        img.src,
        link.hidden ? undefined : link.getAttribute('href'),
        d.scrollWidth - d.clientWidth,
        d.scrollHeight - d.clientHeight,
      ]
    })
    assert.deepEqual(actual, [src, room, 0, 0])
    await page.keyboard.press('ArrowRight')
  }
  assert.equal(rooms.size, 8)
  assert.equal(
    await dialog.locator('img').evaluate((img) => img.src),
    await links.first().evaluate((a) => a.href)
  )
  await page.keyboard.press('Escape')
  assert(!(await dialog.isVisible()))
}

async function assignments(page) {
  const links = await page.locator('article a').evaluateAll((links) => links.map((a) => a.href))
  assert(links.length > 0 && links.length % 2 === 0)
  let pair
  for (const href of links) {
    await page.goto(href)
    const photos = await page.evaluate(async () => {
      const images = Array.from(document.images)
      for (const img of images) img.loading = 'eager'
      await Promise.all(images.map((img) => img.decode()))
      return images.map((img) => img.src)
    })
    assert(photos.length)
    assert(!photos.some((p) => p.includes('2017_')))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    if (href.endsWith('-artist.html')) {
      pair = photos
      assert(await page.locator('code').count())
    } else {
      assert.deepEqual(photos, pair)
      assert.equal(await page.locator('code').count(), 0)
    }
  }
  console.log(links.length / 2, 'artist and reviewer pairs')
}

async function observations(page) {
  const deck = page.locator('#deck')
  await page.locator('#clear').click()
  const images = new Set()
  let total = 0
  for (const code of ['LGD', 'MGD', 'UGD']) {
    await deck.selectOption(code)
    const picker = page.locator('#pick')
    const count = await picker.locator('option').count()
    for (let i = 0; i < count; i++) {
      await picker.selectOption({ index: i })
      const photo = page.locator('#photo img')
      const src = await photo.evaluate((img) => img.src)
      assert.match(src, /\/stills\/(2019|2022)_/)
      if (!images.has(src)) await photo.evaluate((img) => img.decode())
      images.add(src)
    }
    total += count
  }
  assert(total > 0 && images.size > 0)
  await deck.selectOption('LGD')
  await page.locator('#search').fill('exit sign')
  assert.match(await page.locator('#review').innerText(), /Exclude modern/)
  await page.locator('#search').fill('no matching observation')
  assert(await page.locator('#next').isDisabled())
  console.log(total, 'observations and', images.size, 'distinct images')
}

async function tour(page) {
  const seen = new Set()
  const first = page.url()
  do {
    assert(!seen.has(page.url()))
    seen.add(page.url())
    assert(seen.size <= 8)
    await page.getByText('Drag or use').waitFor()
    const frame = () => page.screenshot({ type: 'jpeg', quality: 75 })
    const initial = await frame()
    await page.keyboard.press('ArrowRight')
    assert(!initial.equals(await frame()))
    await page.getByText('Reset').click()
    await page.getByLabel('Zoom in').click()
    assert(!initial.equals(await frame()))
    await page.getByText('Reset').click()
    await page.mouse.move(180, 211)
    await page.mouse.down()
    await page.mouse.move(310, 205)
    await page.mouse.up()
    assert(!initial.equals(await frame()))
    await page.getByText('Next', { exact: true }).click()
  } while (page.url() !== first)
  assert.equal(seen.size, fs.readdirSync(path.join(root, 'Turn')).filter((f) => f.endsWith('.html')).length)
  console.log(seen.size, 'panoramas')
}

try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(90000)
  for (const [width, height] of [
    [1350, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    for (const file of [
      'Victory1805.html',
      'Highlights.html',
      'DeckReview.html',
      'Handoff/index.html',
      'Turn/companionway.html',
    ]) {
      if (file !== 'Victory1805.html' && !exists(file)) continue
      await page.goto(url(file))
      if (file === 'Highlights.html') await introduction(page)
      else if (file === 'DeckReview.html') await observations(page)
      else if (file === 'Handoff/index.html') await assignments(page)
      else if (file.startsWith('Turn/')) await tour(page)
      else {
        await page.evaluate(async () => {
          await Promise.all(
            Array.from(document.images, (img) => {
              img.loading = 'eager'
              return img.decode()
            })
          )
        })
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, file)
      console.log(width, file, 'passed')
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
