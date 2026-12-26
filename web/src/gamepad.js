// Standard mapping only. Sample each frame to avoid stale disconnect state.
export function stick(x = 0, y = 0) {
  const r = Math.hypot(x, y)
  const k = r > 0.17 ? Math.min(1, (r - 0.17) / 0.83) / r : 0
  return [x * k, y * k]
}
export function controller() {
  let last = null,
    previous = []
  return (enabled, pads) => {
    const empty = { side: 0, forward: 0, yaw: 0, pitch: 0 }
    let pad
    try {
      if (enabled)
        pad = Array.from(pads ?? navigator.getGamepads?.() ?? []).find(
          (p) => p?.connected && p.mapping === 'standard'
        )
    } catch {
      pad = null
    }
    if (!pad) {
      last = null
      previous = []
      return empty
    }
    const [side, y] = stick(...pad.axes),
      [yaw, pitch] = stick(...pad.axes.slice(2))
    const down = pad.buttons.map((b) => b.pressed)
    const edge = (i) => last === pad.index && down[i] && !previous[i]
    const state = {
      side,
      forward: -y,
      yaw,
      pitch,
      action: edge(0),
      duck: edge(1),
      jump: edge(2),
      rescue: edge(3),
      walk: edge(9),
      run: down[10],
    }
    previous = down
    last = pad.index
    return state
  }
}
