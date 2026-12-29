import { Group } from 'three'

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

// Leave the continuous bed, collision field and all hatch openings in
// place. Build loose pieces exactly once and before the first visible
// frame. Exporters need the complete original hierarchy immediately.
export function cargoHold(body, live) {
  const group = live ? new Group() : body
  const queue = []
  if (live) {
    group.name = 'Hold stores'
    group.visible = false
    body.add(group)
  }
  const stats = { loaded: false, active: false, instances: 0, ms: 0 }
  const casks = [],
    ballast = [],
    seats = []
  function build() {
    const start = performance.now()
    for (const task of queue) task(group)
    queue.length = 0
    for (const o of group.children) {
      if (o.userData.cooperage) casks.push(o)
      else if (o.userData.shingle) ballast.push(o)
      else continue
      stats.instances += o.count
    }
    stats.ms = performance.now() - start
    stats.loaded = true
  }
  return {
    stats,
    casks,
    ballast,
    seats,
    add(task) {
      if (stats.loaded) throw Error('Hold already fitted')
      queue.push(task)
    },
    seal() {
      seats.length = 0
      if (!live) build()
    },
    step(p, cut) {
      stats.active = !live || canSeeHold(p, cut)
      if (stats.active && !stats.loaded) build()
      if (live) group.visible = stats.active
      return stats.active
    },
  }
}
