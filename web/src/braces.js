import { Vector3 as V } from 'three'
import { shroudBanks } from './shrouds.js'

// Replace the old, approximate returns in the source data. Identify the
// pendant, its blocks and the chain of strips by topology. A changed export
// must never silently eat an unrelated piece of standing rigging.
function imported(f, ship) {
  const skip = new Set(),
    leads = new Map(),
    stays = new Map(),
    retire = new Set()
  const point = (i) => new V().fromArray(f, i)
  function removeBlock(p, bone) {
    const i = ship.blocks.findIndex((b) => b[7] === bone && new V(...b).distanceToSquared(p) < 1e-6)
    if (i < 0 || retire.has(i)) throw Error('Check brace blocks')
    retire.add(i)
  }
  for (let i = 0; i < f.length; i += 12) {
    const k = f[i + 8]
    if (f[i + 10] === 1 && !k && !f[i + 9] && f[i + 4] - f[i] > 12 && Math.abs(f[i + 7] - 0.004) < 1e-6) {
      const a = point(i),
        b = point(i + 4),
        drop = f[i + 7] * a.distanceTo(b)
      stays.set(Math.round(a.y * 10), (t) => shift(a.clone().lerp(b, t), 0, -4 * t * (1 - t) * drop, 0))
    }
    if (k < 1 || k > 9 || f[i + 9] || f[i + 10] || Math.abs(f[i + 7] - 0.012) > 1e-6) continue
    const p = point(i),
      q = point(i + 4),
      s = Math.sign(p.z)
    const pendant = i - (k === 5 ? 24 : 12)
    if (
      f[pendant + 8] !== k ||
      f[pendant + 9] !== k ||
      point(pendant + 4).distanceTo(p) > 0.001 ||
      point(i + 12).distanceTo(p) > 0.09
    )
      throw Error('Check exported pendant')
    const first = k === 9 || k === 5 ? pendant : i - 60
    if (first !== pendant) {
      for (let j = first; j < pendant; j += 12)
        if (f[j + 10] !== 1 || point(j).distanceTo(q) > 0.62) throw Error('Check stay strop')
    }
    let end = i + 12
    if (k !== 5) {
      // Follow the return from its own lead to the former deck pin.
      let prev = q
      do {
        end += 12
        if (
          end > i + 12 * 16 ||
          point(end).distanceTo(prev) > 0.002 ||
          f[end + 10] ||
          f[end + 8] ||
          f[end + 9]
        )
          throw Error('Check exported brace fall')
        prev = point(end + 4)
      } while (prev.y > 9.1)
    }
    for (let j = first; j <= end; j += 12) skip.add(j / 12)
    removeBlock(p, k)
    removeBlock(q, 0)
    leads.set(k * s, { q, eye: point(i + 16) })
  }
  if (leads.size !== 18 || retire.size !== 36) throw Error('Check brace pairs')
  return { stays, leads, skip, blocks: ship.blocks.filter((_, i) => !retire.has(i)) }
}

const shift = (p, x, y, z) => new V(p.x + x, p.y + y, p.z + z)
const Y = new V(0, 1, 0)
const fore = new V(1, 0, 0)
const across = new V(0, 0, 1)
const sizes = [0, 0.019, 0.016, 0.0095, 0.008, 0.021, 0.016, 0.01, 0.008, 0.011, 0.01, 0.0065]

// Steel (1794), Braces and Topsail Braces. For the ship-specific
// reconstruction, b63–69 and b72–73 in the Victory rigging notes.
// Each long run has two attachment codes. Seizings, guides and the
// adjacent parts of the rope move in the same frame as their fitting.
export function bracePlan(f, ship, banks = shroudBanks(f)) {
  const { stays, leads, skip, blocks } = imported(f, ship)
  const runs = [],
    routes = [],
    fittings = []
  const run = (a, b, r, i = 0, j = 0, sag = 0, dye = 0) => {
    const rope = { a, b, r, i, j, sag, dye: r < 0.0092 && dye === 0 ? 4 : dye }
    runs.push(rope)
    return rope
  }
  const block = (p, size, dir, k = 0) => blocks.push([...p, size, ...dir.clone().normalize(), k])
  const fit = (type, p, axis = fore) => fittings.push({ type, p, axis })
  const leg = (mast, s, n) => banks.get(mast + '/' + s).legs.at(n)
  const peak = new V(...ship.driver.gb)
  const along = new V(...ship.driver.ga).sub(peak).normalize()
  for (let k = 1; k <= 11; k++)
    for (const s of [-1, 1]) {
      const name = ship.bones[k],
        mast = ship.masts[Math.floor((k - 1) / 4)],
        yard = mast.yards[name.split('_')[1]]
      // The crossjack pendants sit further inboard of the yard ends.
      const reach = k === 9 ? yard.L / 2 - 2.52 : yard.L * 0.485
      const arm = new V(...yard.c).addScaledVector(new V(...yard.u), -s * reach)
      const r = sizes[k],
        moving = k >= 10 ? 12 : 0
      const route = { name, k, s, arm, parts: [], fall: [] }
      routes.push(route)
      let last, standing
      function attach(p, bone = 0) {
        last = { p, bone }
      }
      function haul(p, bone = 0, sag = 0) {
        const span = run(last.p, p, r, last.bone, bone, sag)
        route.parts.push(span)
        attach(p, bone)
        return span
      }
      function fall(p, sag = 0) {
        route.fall.push(haul(p, 0, sag))
      }
      function strop(p, guide, direction = Y, code = 0) {
        const size = Math.max(0.143, r * 11)
        block(guide, size, direction, code)
        for (const sign of [-1, 1]) {
          const end = shift(guide, 0.033 * sign, 0, 0)
          run(shift(p, 0.035 * sign, 0, 0), end, Math.max(0.01, r * 0.75), code, code, 0, 1)
        }
        return guide
      }
      function stayPoint(tag, t) {
        const stay = stays.get(tag)
        if (!stay) throw Error('Check stay for ' + name)
        return stay(t)
      }
      function collar(tag, start, lead, span = 0.31) {
        standing = stayPoint(tag, start)
        const p = stayPoint(tag, lead)
        return strop(p, shift(p, 0, -0.16, s * span))
      }

      function belay(label, p) {
        route.belay = label
        route.end = p
      }
      // A pair of riding turns and a crossed turn on an upright pin.
      function pin(label, center, radius) {
        const size = r + radius
        belay(label, center)
        for (let n = 0; n <= 20; n++) {
          const a = (n * Math.PI) / 4
          const x = Math.cos(a),
            z = Math.sin(a)
          const scale = radius > 0.1 ? size / Math.max(Math.abs(x), Math.abs(z)) : size
          const p = shift(center, x * scale, n * r * 0.27, z * scale)
          if (n) haul(p)
          else fall(p)
        }
        haul(shift(last.p, -0.085, -0.06, -s * 0.045))
      }
      // A horizontal two-horn cleat. The mounting face and direction
      // are shared with the solid fitting and the figure-eight turns.
      function cleat(label, p, normal, scale = 1, offset = 0, side = s) {
        const axis = new V().crossVectors(Y, normal)
        if (offset >= 0) fittings.push({ type: 'cleat', p, axis, normal, scale })
        belay(label, p.clone().addScaledVector(Y, offset))
        for (let n = 0; n < 4; n++) {
          const sign = (n % 2 === 0 ? 1 : -1) * side
          for (let j = 0; j <= 5; j++) {
            const a = (Math.PI * j) / 5
            const u = sign * (scale * 0.078 + (0.025 * scale + r) * Math.sin(a))
            const v = sign * (0.035 * scale + r) * Math.cos(a)
            const q = p
              .clone()
              .addScaledVector(axis, u)
              .addScaledVector(Y, v + offset)
              .addScaledVector(normal, 0.029 * scale + r * (1 + n * 0.65))
            if (!n && !j) fall(q)
            else haul(q)
          }
        }
        haul(last.p.clone().addScaledVector(Y, -0.125).addScaledVector(normal, 0.045))
      }
      function shroudCleat(mast, n, y, label) {
        const p = leg(mast, s, n).at(y)
        fit('shroud', p, new V(0, 0, -s))
        cleat(label, shift(p, 0, 0, -s * 0.06), new V(0, 0, -s), 0.94)
      }
      function bitt(label, p, front = false) {
        // A sheave in a cheek on the post leads to the riding turns
        // above it. Keep the return out of the solid post and cross rail.
        const cheek = front ? shift(p, 0.222, -0.38, 0) : shift(p, 0, -0.38, s * 0.19)
        const axis = front ? fore : new V(0, 0, s)
        const turn = front ? new V(0, 0, s) : fore
        fit('cheek', cheek, axis)
        fall(cheek.clone().addScaledVector(turn, 0.062), 0.002)
        for (let j = 1; j <= 6; j++) {
          const a = (j * Math.PI) / 6
          haul(
            cheek
              .clone()
              .addScaledVector(turn, 0.062 * Math.cos(a))
              .addScaledVector(Y, -0.062 * Math.sin(a))
          )
        }
        haul(front ? shift(p, 0.216, -0.052, -s * 0.07) : shift(p, -0.174, -0.15, s * 0.19))
        pin(label, p, front ? 0.15 : 0.121)
      }

      let guide
      switch (k) {
        case 1:
          guide = collar(264, 0.078, 0.059, 0.45)
          break
        case 2:
          guide = collar(264, 0.089, 0.106, 0.52)
          break
        case 3:
          guide = collar(441, 0.075, 0.096)
          break
        case 4:
          guide = collar(550, 0.062, 0.09, 0.36)
          break
        case 5: {
          const original = leads.get(s * k)
          guide = original.q
          standing = original.eye
          fit('snatch', guide, new V(0, 0, s))
          block(guide, 0.212, across)
          break
        }
        case 6: {
          standing = stayPoint(247, 0.1)
          const band = new V(-20.11, 23.08, s * 0.39)
          guide = strop(band, shift(band, 1.087, -1.26, s * 0.76))
          break
        }
        case 7:
          guide = collar(378, 0.046, 0.069, 0.36)
          break
        case 8:
          guide = collar(458, 0.042, 0.068, 0.34)
          break
        case 9: {
          const shroud = leg('main', -s, -1)
          standing = shroud.at(23.78 + s * 0.19)
          const p = shroud.at(standing.y - 0.21)
          guide = strop(p, shift(p, -0.105, -0.19, s * 0.04))
          break
        }
        case 10:
        case 11: {
          standing = peak.clone().addScaledVector(along, 0.16)
          const p = peak.clone().addScaledVector(along, k === 10 ? 0.24 : 0.075)
          guide = strop(
            p,
            shift(p, k === 10 ? -0.17 : -0.246, k === 10 ? -0.28 : -0.105, s * (k === 10 ? 0.276 : 0.172)),
            Y,
            moving
          )
          break
        }
      }
      route.guide = guide
      if (k === 11) {
        // The topgallant is single, secured directly to the arm.
        attach(arm, k)
        haul(guide, moving, 0.009)
      } else {
        const dir = guide.clone().sub(arm).normalize()
        const pendant = arm.clone().addScaledVector(dir, Math.min(1.6, yard.L * 0.08))
        const length = Math.max(0.139, r * 11)
        run(arm, pendant, r * 1.32, k, k)
        block(pendant, length, dir, k)
        // Separate the two sides of a sheave rather than giving
        // both legs the same path. Seat them in the moving shell.
        const offset = new V().crossVectors(dir, Y).setLength(0.16 * length * s)
        route.pendant = pendant
        attach(standing, moving)
        let lead, returning
        if (k === 5) {
          // Span to the aftermost mizzen shroud. Both parts pass
          // through thimbles so the moving line cannot leave a hook.
          const shroud = leg('mizzen', s, -1)
          const station = shroud.at(14.15)
          lead = shift(station, -0.09, -0.35, s * 2.87)
          returning = shift(lead, 0.12, 0.16, s * 0.15)
          for (const point of [lead, returning]) {
            run(station, point, 0.012, 0, 0, 0.005)
            fit('thimble', point, pendant.clone().sub(guide).normalize())
          }
          haul(lead, 0, 0.005)
        }
        haul(pendant.clone().add(offset), k, 0.009)
        attach(pendant.clone().sub(offset), k)
        if (returning) haul(returning, 0, 0.013)
        haul(guide, moving, returning ? 0.005 : 0.013)
      }

      switch (k) {
        case 1: {
          const p = new V(0.36, 8.52, s * 1.1)
          fit('fore-bitt', p)
          bitt('fore brace bitts', p)
          break
        }
        case 2: {
          const p = stayPoint(264, 0.431)
          fall(strop(p, shift(p, 0, -0.19, s * 0.73)), 0.002)
          const eye = new V(12.029, 7.456, s * 1.75)
          fit('eye', eye)
          fall(strop(eye, shift(eye, -0.18, 0.24, 0)), 0.002)
          const q = new V(10.6, 7.56, s * 1.75)
          fit('skid', q)
          pin('second skid', q, 0.025)
          break
        }
        case 3: {
          const eye = new V(19.42, 23.94, s * 1.34)
          fit('eye', eye)
          fall(strop(eye, shift(eye, -0.19, -0.09, 0)), 0.004)
          cleat('belfry', new V(13.255, 9.19, s * 0.7), fore)
          break
        }
        case 4:
        case 7:
        case 8: {
          // Lead outside the top, kept clear of both the upper
          // shrouds and the platform. Royal belays are inferred.
          const main = k === 4
          const eye = new V(
            main ? -3.57 : k === 7 ? -20.75 : -21.29,
            main ? 26.033 : 24.44,
            s * (main ? 3.58 : 2.5)
          )
          fit('edge', eye, new V(0, 0, s))
          fall(strop(eye, shift(eye, 0, -0.02, s * 0.24)), 0.004)
          if (main) shroudCleat('main', 2, 10.24, 'main shroud 3')
          else if (k === 7) shroudCleat('mizzen', 3, 12.23, 'mizzen shroud 4')
          else shroudCleat('mizzen', 4, 12.13, 'mizzen shroud 5')
          break
        }
        case 5:
          fall(shift(guide, 0, 0, -s * 0.618))
          cleat('poop cleat', new V(-25.84, 11.218, s * 5.107), new V(0, 0, -s), 1.39)
          break
        case 6:
          bitt('mizzen topsail bitts', new V(-20.9, 11.553, s * 0.9), true)
          break
        case 9: {
          const shroud = leg('main', -s, -1)
          const p = shroud.at(21.68)
          fall(strop(p, shift(p, 0.175, -0.14, s * 0.092)), 0.002)
          pin(
            'opposite quarterdeck pin 6',
            s === 1 ? new V(-3.068, 8.33, -5.859) : new V(-3.57, 8.342, 5.859),
            0.022
          )
          break
        }
        case 10:
          cleat('outer taffrail', new V(-32.848, 13.28, s * 1.36), fore)
          break
        case 11:
          cleat('middle taffrail', new V(-32.86, 13.28, 0), fore, 1.24, s * 0.016)
          break
      }
    }
  return { runs, routes, fittings, blocks, skip }
}
