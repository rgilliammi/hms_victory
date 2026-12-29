import { Box3, Group, Vector3 } from 'three'
import { deckY, plankDepth } from './deckLevel.js'
import { deckPlan } from './deckSight.js'

// Bounds of loose objects from the fitted hold, including the end tier.
// Keep solid support timbers and the continuous ballast bed in the ship.
const stores = new Box3(new Vector3(-19.42, -6.52, -5.98), new Vector3(19.91, -3.03, 5.98))
const stones = new Box3(new Vector3(-20.35, -6.51, -4.39), new Vector3(20.35, -5.76, 4.39))

// If a ray reaches either tier it must fit through *every* intervening
// deck. Bound the three common hatchways (scripts/interior.py) and
// allow for camber, sheer and quantization. The orlop and lower deck
// reach the lining. Include the tapered ends as possible openings.
// Higher up, keep everything outside the central planked area open.
function gap(x, X, y, Y, z, Z) {
  return new Box3(new Vector3(x, y, z), new Vector3(X, Y, Z))
}
function apertures(h) {
  // Use the camber of each coaming, independent of the tall sheer at
  // the ends. None of these three spans crosses the sheer minimum x=3.
  function hatch(x, X, width) {
    const low = Math.min(deckY(x, h, width), deckY(X, h, width)) - plankDepth - 0.05
    const high = Math.max(deckY(x, h), deckY(X, h)) + 0.05
    return gap(x, X, low, high, -width, width)
  }
  return [hatch(-9.46, -7.04, 1.05), hatch(3.84, 7.36, 1.36), hatch(12.74, 15.06, 1.05)]
}
const orlop = [
  ...apertures(-1.75),
  gap(-34, -24.94, -1.8, -1.49, -2.38, 2.38),
  gap(22.79, 34, -1.8, -1.49, -4.14, 4.14),
]
const lower = [
  ...apertures(0.62),
  gap(-34, -27.1, 2.01, 2.36, -3.5, 3.5),
  gap(25.3, 34, 1.32, 1.69, -4.5, 4.5),
]
function openSides(level) {
  const a = level - 0.14,
    b = level + 1.64
  return [
    ...apertures(level),
    gap(-3000, -22.3, a, b, -3000, 3000),
    gap(20, 3000, a, b, -3000, 3000),
    gap(-22.3, 20, a, b, -3000, -5.65),
    gap(-22.3, 20, a, b, 5.65, 3000),
  ]
}
const upper = openSides(5.1)
// Forward grating on the upper gun deck.
upper.push(gap(8.29, 10.91, 4.96, 5.63, -1.29, 1.29))
// Even a path around the end of the lower deck has to be inside the
// hull below the gunports. The fit test intersects every edge at this
// height. Keep at least 0.25 m spare beyond the finished shell.
export const sill = gap(-29.3, 29.8, 1.2, 1.2, -8.4, 8.4)
const decks = [orlop, lower, openSides(2.9), upper]
const withSill = ([base, ...rest]) => [base, [sill], ...rest]
const original = withSill(decks)
function fittedLayers(body) {
  const plan = deckPlan(body)
  return withSill(
    decks.map((layer, i) => {
      const extra = plan[i].cuts.map(([x, y, z, X, Y, Z]) => gap(x, X, y, Y, z, Z))
      return [...layer, ...extra.filter((box) => !layer.some((g) => g.containsBox(box)))]
    })
  )
}

// A conservative rectangle of possible slopes per metre of descent.
// Carry its intersection down each path. A near-tangent view may
// admit extra pieces, but a ray clearing the actual openings survives.
function minSlope(x, near, far) {
  return x / (x < 0 ? near : far)
}
function maxSlope(x, near, far) {
  return x / (x > 0 ? near : far)
}
function intersects(p, frustum, layers, box, i, x0, x1, z0, z1) {
  if (frustum && !frustum.intersectsBox(box)) return false
  const a = box.min,
    b = box.max
  const near = p.y - b.y,
    far = p.y - a.y
  x0 = Math.max(x0, minSlope(a.x - p.x, near, far))
  x1 = Math.min(x1, maxSlope(b.x - p.x, near, far))
  z0 = Math.max(z0, minSlope(a.z - p.z, near, far))
  z1 = Math.min(z1, maxSlope(b.z - p.z, near, far))
  if (x0 > x1 || z0 > z1) return false
  const next = layers[i]
  if (!next) return true
  for (const opening of next) {
    // A camera below the high end of the sheer can see around it.
    if (p.y <= opening.max.y + 0.02) return true
    if (intersects(p, frustum, layers, opening, i + 1, x0, x1, z0, z1)) return true
  }
  return false
}
function through(p, frustum, layers, box) {
  if (p.y <= orlop[0].max.y + 0.02) return !frustum || frustum.intersectsBox(box)
  return intersects(p, frustum, layers, box, 0, -Infinity, Infinity, -Infinity, Infinity)
}

// The viewer fit check derives each range from every instance, including
// the uncropped stowage stream. A moved barrel must enlarge this bound.
export function containsCargo({ casks, stones: rock }) {
  const covers = (b, range) => !range || range.every((v) => b.containsPoint(new Vector3(...v)))
  return covers(stores, casks) && covers(stones, rock)
}

const CASKS = 1
export const BALLAST = 2
export function holdSight(p, cut, frustum, layers = original) {
  if (cut) return CASKS | BALLAST
  if (!canSeeHold(p, false)) return 0
  return (
    (through(p, frustum, layers, stores) ? CASKS : 0) | (through(p, frustum, layers, stones) ? BALLAST : 0)
  )
}

// All of the loose ballast and the stowed casks are below y=-3 and
// within x=±22, z=±8. Below the sill of the lowest gunport there is no
// way in from the sea. A sightline from above must cross the y=.4 plane
// inside the hull. Bound it at the shallowest possible point of the cargo.
// Err on the side of drawing, including views down the hatchways.
export function canSeeHold(p, cut) {
  if (cut) return true
  const height = Math.max(0, p.y - 0.4) + 1e-5
  return (Math.abs(p.z) - 9) * 3.4 <= (9 + 8) * height && (Math.abs(p.x) - 34) * 3.4 <= (34 + 22) * height
}

// Generated fittings below the lower gun deck are enclosed. All paths
// from outside the hull to such a box must cross y=1.2 within the ship.
// The lowest gunport sill is 1.37 plus sheer. Project the farthest corner
// at the highest point in the box, allowing every possible opening, even
// an open deck. No assumptions about current FOV or camera controls.
export function behindShell(p, box, cut) {
  if (cut || box.max.y >= 1.2) return false
  const h = Math.max(0, p.y - 1.2) + 1e-5
  const d = 1.2 - box.max.y
  return (
    (p.z - 9) * d > (9 - box.min.z) * h ||
    (-p.z - 9) * d > (9 + box.max.z) * h ||
    (p.x - 34) * d > (34 - box.min.x) * h ||
    (-p.x - 34) * d > (34 + box.max.x) * h
  )
}

// Leave the continuous bed, collision field and all hatch openings in
// place. Build loose pieces exactly once and before the first visible
// frame. Exporters need the complete original hierarchy immediately.
export function cargoHold(body, live) {
  // All planking is cut before the first visibility pass.
  let layers
  const queue = []
  const casks = [],
    ballast = [],
    seats = []
  const stats = {
    loaded: false,
    active: false,
    instances: 0,
    ms: 0,
    casksActive: false,
    stonesActive: false,
    casksLoaded: false,
    stonesLoaded: false,
  }
  let sealed = false
  const barrels = live ? new Group() : body
  const bed = live ? new Group() : body
  if (live) {
    barrels.name = 'Hold stores'
    bed.name = 'Loose ballast'
    barrels.visible = bed.visible = false
    body.add(barrels, bed)
  }
  function build(mask) {
    if (!queue.length) return
    const start = performance.now()
    for (let i = 0; i < queue.length; ) {
      const { type, task } = queue[i]
      if (!(mask & type)) {
        i++
        continue
      }
      const group = type === CASKS ? barrels : bed
      const first = group.children.length
      task(group)
      queue.splice(i, 1)
      if (type === CASKS) stats.casksLoaded = true
      else stats.stonesLoaded = true
      for (let j = first; j < group.children.length; j++) {
        const o = group.children[j]
        if (o.userData.cooperage) casks.push(o)
        else if (o.userData.shingle) ballast.push(o)
        else continue
        stats.instances += o.count
      }
    }
    stats.ms += performance.now() - start
    stats.loaded = stats.stonesLoaded || stats.casksLoaded
  }
  return {
    stats,
    casks,
    ballast,
    seats,
    add(task, type = CASKS) {
      if (sealed) throw Error('Hold already fitted')
      queue.push({ task, type })
    },
    seal() {
      sealed = true
      seats.length = 0
      if (!live) build(CASKS | BALLAST)
    },
    step(p, cut, frustum) {
      const mask = live ? holdSight(p, cut, frustum, (layers ??= fittedLayers(body))) : CASKS | BALLAST
      stats.active = !!mask
      stats.casksActive = !!(mask & CASKS)
      stats.stonesActive = !!(mask & BALLAST)
      if ((stats.casksActive && !stats.casksLoaded) || (stats.stonesActive && !stats.stonesLoaded))
        build(mask)
      if (live) {
        barrels.visible = stats.casksActive
        bed.visible = stats.stonesActive
      }
      return stats.active
    },
  }
}
