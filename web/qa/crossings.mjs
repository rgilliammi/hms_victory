// Serialized by Playwright. Run against the actual installation, including
// live collision, the chosen portable archive and the current stairs.
export function crossings(portable) {
  const { walker, stairs } = portable ? window.aboard.game : window.victory
  function towards(w, x, z, returnToStair = false, v = 1.45) {
    for (let j = 0; j < 900; j++) {
      const { x: a, y: b, z: c } = w.p,
        dx = x - a,
        dz = z - c,
        d = Math.hypot(dx, dz)
      if (d < 0.024) return
      if (stairs.approach(w.p, (dx * v) / d, (dz * v) / d)) {
        if (returnToStair) return
        throw Error('Another ladder blocks access')
      }
      w.step(1 / 60, (dx * v) / d, (dz * v) / d, false)
      if (w.at(w.p.x, w.p.y + w.eye, w.p.z)) throw Error('Head collision at doorway')
      if (Math.hypot(w.p.x - a, w.p.z - c) < 0.00001 || w.air || Math.abs(w.p.y - b) > 0.32)
        throw Error('Blocked towards ' + x + ',' + z + ' at ' + [a, b, c, w.air].join(' '))
    }
    throw Error('Cannot reach ' + x + ',' + z)
  }
  function transit(w) {
    const through = []
    for (let side of [1, -1]) {
      if (!w.put(9.75, 5.33, 1.022)) throw Error('No start')
      const start = { ...w.p }
      // Pass outboard of the bit at x=22.5 before turning towards either doorway.
      const path = [
        [20.24, 1.022],
        [20.24, 1.25 * side],
        [24.2, 1.25 * side],
        [24.44, 1.48 * side],
        [27.39, 1.48 * side],
      ]
      for (let q of path) towards(w, ...q)
      const head = { ...w.p }
      for (let q of path.reverse()) towards(w, ...q)
      towards(w, start.x, start.z)
      const end = { ...w.p }
      if (head.y < 6.912 || end.x > 10.01 || Math.abs(end.y - start.y) > 0.08)
        throw Error('Did not cross head grating')
      through.push({ start, head, end })
    }
    return through
  }
  function forecastle(w, stairs) {
    const { a, b } = stairs.links.find((l) => l.a.deck === 'UGD' && l.b.deck === 'QD' && l.x1 > 10)
    if (!w.put(a.x, a.y, a.z)) throw Error('Fore ladder foot')
    const start = { ...w.p }
    let crest, rail
    for (let down of [false, true]) {
      const link = stairs.choose(w.p, down ? Math.PI : 0)
      if (!link || link.down !== down) throw Error('Fore ladder not selectable')
      const trip = stairs.begin(w.p, link)
      if (!trip) throw Error('Fore ladder blocked')
      let done = false
      for (let j = 0; j < 440 && !done; j++) {
        done = stairs.step(trip, 1 / 60)
        if (w.at(w.p.x, w.p.y + w.eye, w.p.z)) throw Error('Head collision')
      }
      if (!done) throw Error('Climb timed out')
      if (!down) {
        crest = { ...w.p }
        towards(w, 23.25, 2.61)
        rail = { ...w.p }
        towards(w, b.x, b.z, true)
      }
    }
    if (crest.y < 7.4 || rail.x < 23.1 || Math.abs(w.p.y - start.y) > 0.08)
      throw Error('Incomplete visit to forecastle')
    return { start, crest, rail, end: { ...w.p } }
  }
  function roundhouses(w) {
    return [-1, 1].map((side) => {
      if (!w.put(9.75, 5.33, 1.022)) throw Error('No upper deck')
      const start = { ...w.p }
      const route = [
        [20.24, 1.022],
        [20.24, side * 1.25],
        [23.98, side * 1.25],
        [23.98, side * 3.15],
      ]
      for (const point of route) towards(w, ...point)
      towards(w, 25.721, side * 3.15)
      for (let j = 0; j < 30; j++) w.step(1 / 60, 0, 0, false)
      const eye = w.p.y + w.eye
      const position = { ...w.p }
      if (w.crouch || w.p.x < 25.69 || Math.abs(eye - 8.375) > 0.055)
        throw Error('Cannot see the roundhouse lights')
      for (const point of route.reverse()) towards(w, ...point)
      towards(w, start.x, start.z)
      return { start, position, eye, end: { ...w.p } }
    })
  }
  function helm(w) {
    return [-1, 1].map((side) => {
      const z = side * 1.354
      if (!w.put(-12.86, 7.9, z)) throw Error('No approach to the helm')
      const start = { ...w.p }
      towards(w, -18.12, z)
      const station = { ...w.p }
      towards(w, -21.61, z)
      const through = { ...w.p }
      towards(w, start.x, start.z)
      if (w.crouch || Math.abs(start.y - w.p.y) > 0.068) throw Error('Cannot return from the wheel')
      return { start, station, through, end: { ...w.p } }
    })
  }
  const saved = { ...walker, p: { ...walker.p } }
  try {
    walker.crouch = false
    return {
      doors: transit(walker),
      forecastle: forecastle(walker, stairs),
      roundhouses: roundhouses(walker),
      helm: helm(walker),
    }
  } finally {
    Object.assign(walker.p, saved.p)
    saved.p = walker.p
    Object.assign(walker, saved)
  }
}
