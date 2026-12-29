import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { marker, pruneReviews, trackReview } from '../../scripts/review-retention.mjs'

test('capture budgets include previous runs and preserve existing files', (t) => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'victory-qa-'))
  const first = path.join(parent, 'first')
  const second = path.join(parent, 'second')
  t.after(() => {
    for (const dir of [first, second]) {
      if (!fs.existsSync(dir)) continue
      for (const name of ['.victory-capture', 'frame.jpg']) {
        const file = path.join(dir, name)
        if (fs.existsSync(file)) fs.unlinkSync(file)
      }
      fs.rmdirSync(dir)
    }
    fs.rmdirSync(parent)
  })
  const save = captureWriter(first, 1)
  save('frame.jpg', Buffer.alloc(800000))
  assert.throws(() => save('../escape', 'bad'), /filename/)
  assert.throws(() => save('frame.jpg', 'bad'), /EEXIST/)
  assert.throws(() => captureWriter(first, 1), /EEXIST/)
  const next = captureWriter(second, 1)
  assert.throws(() => next('frame.jpg', Buffer.alloc(300000)), /budget/)
  assert.equal(fs.existsSync(path.join(second, 'frame.jpg')), false)
  assert.throws(() => captureWriter(path.resolve('captures'), 1), /outside/)
})

function sandbox(t) {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'victory-retention-')))
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }))
  return parent
}

test('writer retires whole comparisons on exit and enforces age even with one remaining', (t) => {
  const parent = sandbox(t)
  const writer = new URL('../../scripts/capture-budget.mjs', import.meta.url).href
  function run(set, folder) {
    const out = path.join(parent, folder)
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import {captureWriter} from ${JSON.stringify(writer)}
       captureWriter(process.argv[1])('frame.jpg','sample')`,
        out,
      ],
      { env: { ...process.env, VICTORY_REVIEW_SET: set, VICTORY_CAPTURE_MIB: '1' } }
    )
    return JSON.parse(fs.readFileSync(path.join(out, marker)))
  }
  run('one', 'before')
  run('one', 'after')
  run('two', 'second')
  assert.equal(fs.readdirSync(parent).length, 3)
  const last = run('three', 'last')
  assert.deepEqual(fs.readdirSync(parent).sort(), ['last', 'second'])
  const expiry = last.created + 14 * 86400000
  pruneReviews(parent, expiry - 1)
  assert.deepEqual(fs.readdirSync(parent), ['last'])
  assert.deepEqual(pruneReviews(parent, expiry), [path.join(parent, 'last')])
  assert.deepEqual(fs.readdirSync(parent), [])
})

test('expiry protects siblings of modified outputs and ignores unmanaged material', (t) => {
  const parent = sandbox(t)
  function fixture(name, set = name, filename = 'review.json') {
    const dir = path.join(parent, name)
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, marker), '')
    const review = trackReview(dir, set)
    fs.writeFileSync(path.join(dir, filename), 'abc')
    review.record(filename, 'abc')
    review.finish()
    return path.join(dir, filename)
  }
  fixture('before', 'pair')
  fs.writeFileSync(fixture('after', 'pair'), 'xyz')
  fs.writeFileSync(path.join(parent, 'original.png'), 'abc')
  fs.mkdirSync(path.join(parent, 'legacy'))
  fs.writeFileSync(path.join(parent, 'legacy', marker), '')
  fixture('master', 'master', 'ship.glb')
  fixture('extra')
  fs.writeFileSync(path.join(parent, 'extra', 'notes.txt'), 'abc')
  const linked = fixture('linked')
  try {
    fs.linkSync(linked, path.join(parent, 'other.json'))
  } catch (error) {
    if (!['EPERM', 'ENOTSUP'].includes(error.code)) throw error
    t.diagnostic('Hard links unavailable on this filesystem')
    fs.writeFileSync(linked, 'changed')
  }
  fs.unlinkSync(fixture('missing'))
  const names = fs.readdirSync(parent).sort()
  assert.deepEqual(pruneReviews(parent, Date.now() + 15 * 86400000), [])
  assert.deepEqual(fs.readdirSync(parent).sort(), names)
  assert.equal(fs.readFileSync(path.join(parent, 'before', 'review.json'), 'utf8'), 'abc')
})

test('an active sibling defers expiry until its writer finishes', (t) => {
  const parent = sandbox(t)
  function start(name) {
    const dir = path.join(parent, name)
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, marker), '')
    const review = trackReview(dir, 'same')
    fs.writeFileSync(path.join(dir, 'index.html'), name)
    review.record('index.html', name)
    return review
  }
  start('baseline').finish()
  const current = start('candidate')
  const later = Date.now() + 15 * 86400000
  assert.deepEqual(pruneReviews(parent, later), [])
  current.finish()
  assert.equal(pruneReviews(parent, later).length, 2)
  assert.deepEqual(fs.readdirSync(parent), [])
})
