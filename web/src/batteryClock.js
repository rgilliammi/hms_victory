// Recoil, port travel and spray all use the ship's clock. Suspending a
// tab, pausing the ship or taking a high-resolution photo must also stop
// the run along the battery. Closing the ports cancels unfired guns only.
export function batteryClock() {
  const pending = new Map()
  const splashes = [],
    lids = []
  const covered = ({ deck }) => deck === 'LGD' || deck === 'MGD' || deck === 'UGD'
  return {
    covered,
    ports(now, random = Math.random) {
      lids.length = 0
      for (let i = 0; i < 14; i++) lids.push(now + 0.09 * i + random() * 0.06)
    },
    queue(gun, at) {
      if (!pending.has(gun)) pending.set(gun, at)
    },
    order(guns, now, opening, random = Math.random) {
      const start = now + (opening ? 1.7 : 0)
      for (let i = 0; i < guns.length; i++) this.queue(guns[i], start + i * 0.062 + random() * 0.13)
    },
    cancel() {
      pending.clear()
    },
    strike(at, place, direction) {
      splashes.push({ at, place, direction })
    },
    step(now, open, fire, splash, thump) {
      while (lids.length && now >= lids[0]) {
        lids.shift()
        thump()
      }
      // A fractional opening is insufficient clearance for the lower guns.
      if (pending.size) {
        for (const [gun, at] of pending) {
          if (at > now || (!open && covered(gun))) continue
          pending.delete(gun)
          fire(gun)
        }
      }
      let kept = 0
      for (let i = 0; i < splashes.length; i++) {
        const s = splashes[i]
        if (s.at <= now) splash(s.place, s.direction)
        else splashes[kept++] = s
      }
      splashes.length = kept
    },
  }
}
