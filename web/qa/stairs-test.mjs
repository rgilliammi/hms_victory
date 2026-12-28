import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Walker } from '../src/walk.js'
import { companionways } from '../src/ladders.js'
import assert from 'node:assert/strict'
const { guns } = JSON.parse(fs.readFileSync(new URL('./measured.json', import.meta.url)))
const W = new Walker(gunzipSync(fs.readFileSync(new URL('../dist/ship/passages.vox', import.meta.url))))
W.guns = guns.map(([name, k, scale, elements, shift]) => ({
  name,
  k,
  base: { scale },
  live: { elements },
  shift,
}))
const decks = { POOP: 9.45, QD: 7.25, UGD: 5.1, MGD: 2.9, LGD: 0.62, ORL: -1.75, HOLD: -6.15 }
function height(x, l, z) {
  const t = Math.max(0, Math.min(1, (l + 2) / 3.2))
  return (
    l +
    t * t * (3 - 2 * t) * (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2) +
    0.16 * (1 - (z / 7.5) ** 2)
  )
}
const stairs = companionways(W, { decks }, height)
assert.equal(stairs.links.length, 13, 'Expected thirteen companionways')
for (const [i, l] of stairs.links.entries()) {
  for (const reverse of [false, true]) {
    const from = reverse ? l.b : l.a,
      to = reverse ? l.a : l.b
    const pick = stairs.choose(from, to.x > from.x ? 0 : Math.PI)
    assert.equal(pick?.to, to, 'Wrong destination at stair ' + i)
    const trip = stairs.begin(from, pick)
    let clips = []
    assert(trip, 'Start obstructed at stair ' + i)
    do {
      const done = stairs.step(trip, 1 / 60)
      const { x, y, z } = W.p
      if (W.at(x, y + W.eye, z)) clips.push([trip.u, x, y + W.eye, z].map((u) => +u.toFixed(2)))
      if (done) break
    } while (trip.u < 1)
    assert(W.free(to.x, to.y, to.z, 1.33), 'End obstructed at stair ' + i)
    if (!reverse || clips.length)
      console.log(i, from.deck, to.deck, clips.length, clips[0] || '', clips.at(-1) || '')
    assert.equal(clips.length, 0, 'Head collision at stair ' + i)
  }
}

for (const link of stairs.links) {
  const from = link.a
  const tr = stairs.begin(from, { link, down: false, to: link.b })
  stairs.step(tr, tr.duration * 0.5)
  const before = { ...W.p }
  stairs.step(tr, 0)
  assert.deepEqual(W.p, before)
  stairs.step(tr, 0, 0.08)
  assert(Math.abs(W.p.z - before.z) > 0.05, 'Lateral motion blocked at ' + link.x0 + ' ' + from.deck)
  stairs.step(tr, -tr.duration)
  assert.equal(W.p.x, from.x)
  Object.assign(W.p, from)
  assert(W.recover(), 'No rescue on ' + from.deck)
  assert(W.free(W.p.x, W.p.y, W.p.z, 1.34))
}

// Test the escape aisle beyond the final tread, with both hands of approach.
const cap = stairs.links.find((l) => l.a.deck === 'MGD' && l.b.deck === 'UGD' && l.x0 < 0)
for (const sign of [-1, 1]) {
  const tr = stairs.begin(cap.b, { link: cap, down: true, to: cap.a })
  assert(stairs.step(tr, tr.duration))
  for (let i = 0; i < 60; i++) W.step(1 / 60, 0, sign * 2.36, false)
  assert(sign * W.p.z > 1.9, 'Blocked at the main capstan')
  for (let i = 0; i < 115; i++) W.step(1 / 60, -2.36, 0, false)
  assert(W.p.x < -13.65 && !W.outside(), 'Cannot walk clear past the capstan')
}
let checked = 0
for (const d of Object.values(decks)) {
  for (let x = -32.5; x < -19; x += 0.125)
    for (let z = -7; z <= 7; z += 0.125) {
      const y = W.stable(x, height(x, d, z), z)
      if (y === null) continue
      Object.assign(W.p, { x, y, z })
      assert(!W.outside(), 'Supported footing rejected at ' + JSON.stringify(W.p))
      checked++
    }
}
assert(checked > 10000)
assert(W.put(3, 3, 11.4))
const tr = stairs.begin(cap.b, { link: cap, down: true, to: cap.a })
assert(stairs.step(tr, tr.duration))
for (let i = 0; i < 145; i++) W.step(1 / 60, -2.36, 0, false)
assert(W.p.x > -11.72 && W.p.x < -11.32, 'Must reach the drum and stop against it ' + JSON.stringify(W.p))
console.log(checked, 'aft footings and both capstan exits passed')
