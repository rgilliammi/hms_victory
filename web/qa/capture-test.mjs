import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { captureWriter } from '../../scripts/capture-budget.mjs'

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
