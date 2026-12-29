// The loose gear beside the guns must stay clear of recoil, face outward and sit within each deck.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Matrix4, Vector3 } from 'three'
import { workshop } from '../src/battery.js'
import { deckY } from '../src/deckLevel.js'
import { batteries, gunGear, lean, stations } from '../src/gunGear.js'

const J = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
const guns = J.guns.map(({ n, m, k }) => {
  const deck = n.split('_')[0],
    scale = Math.hypot(m[0], m[1], m[2]),
    norm = Math.hypot(m[0], m[2])
  const base = {
    x: m[12],
    z: m[14],
    dx: m[0] / norm,
    dz: m[2] / norm,
    scale,
    level: J.decks[deck] ?? J.decks.QD,
    deckY,
  }
  const g = { name: n, k, deck, base, trial: n === 'MGD_P09', m: new Matrix4().fromArray(m) }
  // Side blocks and eyes, in the order used by reeve().
  g.ends = [-1, 1].flatMap((s) => [
    new Vector3(1.6, -0.24, s * 0.91).applyMatrix4(g.m),
    new Vector3(1.6, -0.46, s * 1.05).applyMatrix4(g.m),
  ])
  g.studs = g.ends
  return g
})
const list = stations(guns)
const open = guns.filter((g) => batteries[g.deck] && g.k === 'gun' && g.base.x > batteries[g.deck].aft)
assert.equal(list.length, open.length, 'Every gun in the open batteries needs a row')

const local = ({ gun }, [x, z]) => {
  const { dx, dz, scale } = gun.base,
    a = x - gun.base.x,
    b = z - gun.base.z
  return [(a * dx + b * dz) / scale, a * -dz + b * dx]
}
for (const s of list) {
  const { bore } = s.deck
  if (s.rope) {
    const [u, v] = local(s, s.rope)
    assert(Math.abs(v) - bore > 0.62, 'Rope sponge fouls the trucks at ' + s.gun.name)
    assert(u > -0.2 && u < 1.2, 'Rope sponge out of reach at ' + s.gun.name)
  }
  for (const p of s.horn ?? []) assert(Math.abs(local(s, p)[1]) > 0.58, 'Horn fouls ' + s.gun.name)
  for (const drop of s.falls) assert(drop === 0 || (drop >= 0.3 && drop <= 0.46))
}

// A wall leaning inboard, one with a wale below, and a port.
for (const wall of [(h) => 7 - h * 0.12, (h) => (h < 0.7 ? 6.8 : 7), (h) => 7 + h * 0.1]) {
  const p = lean(0, 1, 0, (_, y) => wall(y))
  assert(p && p.foot < p.head, 'Lever must lean outboard')
  for (const h of [0.12, 0.6, 1.1, 1.5])
    assert(p.foot + ((p.head - p.foot) * h) / 1.56 < wall(h) - 0.015, 'Lever enters the planking')
}
assert.equal(
  lean(0, 1, 0, (_, y) => (y > 1 ? 0 : 7)),
  null
)

// Build the whole outfit against a plain side and check every part.
const { part } = workshop(),
  a = new Vector3(),
  b = new Vector3(),
  c = new Vector3(),
  mid = new Vector3()
let triangles = 0
function add(type, geometry, colour, rough = 0.62, sky = 0.055, metal = 0) {
  assert(rough > 0 && rough <= 1 && metal >= 0 && metal <= 1)
  const g = part(type, geometry, colour, rough, metal, sky),
    p = g.attributes.position
  for (const key of ['position', 'normal'])
    assert(g.attributes[key].array.every(Number.isFinite), 'Broken ' + key)
  const box = new Box3().setFromBufferAttribute(p)
  box.getCenter(mid)
  let volume = 0
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i).sub(mid)
    b.fromBufferAttribute(p, i + 1).sub(mid)
    c.fromBufferAttribute(p, i + 2).sub(mid)
    volume += a.dot(b.cross(c))
  }
  assert(volume > 0, `Inside-out ${type} part`)
  const deck = Object.values(batteries).some(({ over }) => {
    const level = over === 2.9 ? 0.62 : over === 5.1 ? 2.9 : 5.1
    return box.min.y > deckY(mid.x, level, mid.z) - 0.02 && box.max.y < deckY(mid.x, over, mid.z) + 0.02
  })
  assert(deck, `${type} part passes through a deck at ${mid.toArray().map((v) => v.toFixed(2))}`)
  triangles += p.count / 3
  return g
}
const stats = gunGear({
  node: { Static_inside: { children: [] } },
  M: {},
  J,
  deckY,
  guns,
  liningAt: () => 7.2,
  add,
})
assert.equal(stats.ropes, list.filter((s) => s.rope).length)
assert.equal(stats.horns, list.filter((s) => s.horn).length)
assert(triangles < 750000, 'Gun gear exceeds its triangle budget')
console.log(`Gear for ${list.length} guns passed, ${triangles} triangles`)
