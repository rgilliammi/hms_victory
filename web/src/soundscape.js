// Ship-local metres. Bearing is the listener's right vector in ship axes.
const unit = (x) => Math.max(0, Math.min(1, x))
export function acoustics(s, t) {
  const { x = 0, y = 9, z = 0 } = s.listener ?? {}
  const { x: rx = 0, z: rz = 1 } = s.right ?? {}
  // Deck identifiers describe floor elevation. Both gangways are outside
  // even though they share a floor with the middle gun deck.
  const rail = Math.abs(z)
  const entry =
    unit((rail - 6.15) / 1.95) * unit((1.65 - Math.abs(x - 3)) / 0.98) * unit(1.8 - Math.abs(y - 4.5))
  const open = unit((rail - 7.55) / 0.74)
  const cover = unit(s.inside) * (1 - Math.max(entry, open)),
    speed = unit(s.speed / 5),
    wind = unit(s.wind / 17)
  const sea = unit(s.sea / 2.6),
    strain = unit(Math.abs(s.rollRate) * 26)
  const high = unit((y - 9) / 16),
    gust = unit((s.gust - 0.78) / 0.44)
  const air =
    wind ** 0.78 *
    (0.72 + 0.34 * gust + 0.08 * Math.sin(t * 1.31) + 0.055 * Math.sin(t * 2.13)) *
    (1 + 0.35 * high) *
    (1 - 0.94 * cover)
  const direction = -(rx * (s.wx ?? 0) + rz * (s.wz ?? 0)) / Math.max(0.01, s.wind)
  const pan = (a, b) =>
    Math.max(-1, Math.min(1, (rx * (a - x) + rz * (b - z)) / Math.max(1, Math.hypot(a - x, b - z))))
  const close = (a, b, c, r) => 1 / (1 + ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (r * r))
  const water = (0.13 + 0.87 * sea) * (0.65 + 0.35 * speed)
  const shelter = 1 - 0.82 * cover
  const nearSide = unit((rail - 2) / 5.5) * unit((14 - y) / 8) * unit((34 - Math.abs(x)) / 7)
  const rush = (0.18 + nearSide * 0.82) * (0.33 + 0.67 * speed) * (0.55 + sea) * shelter
  const crest = unit(
    0.47 + 0.27 * Math.sin(t * 1.42 + x * 0.41) + 0.22 * Math.sin(t * 0.92 + z) + 0.12 * Math.sin(t * 2.75)
  )
  const flank = z < 0 ? -1 : 1
  const washPan = pan(x + 3 * Math.sin(0.69 * t), flank * 7.45)

  const hearth = close(17, 4.35, 0, 2.4) * cover
  const cable = unit(air * (0.44 + wind + strain * 0.23))
  return {
    wind: [air * 0.67, 340 + air * 470 + 100 * Math.sin(0.81 * t), direction * 0.56],
    gust: [air * (0.13 + 0.21 * gust), 1020 + wind * 810 + 225 * Math.sin(0.69 * t), direction * 0.74],
    wire: [cable * cable * 0.11, 525 + 390 * wind + 32 * Math.sin(1.4 * t), direction * 0.64],
    canvas: [air * 0.14 * (s.canvas ?? 1), 130 + 120 * gust, -direction * 0.4],
    wash: [rush * (0.39 + crest * 0.7), 260 + 360 * crest + 400 * speed, washPan * 0.73],
    foam: [rush * (0.19 + crest ** 2 * 0.83), 890 + 1280 * crest + 930 * speed, pan(x - 2, flank * 8) * 0.67],
    spray: [rush * (0.28 + 0.77 * crest), 1500 + 2400 * crest, washPan * 0.58],
    bow: [water * (0.065 + 0.44 * close(25, 4, 0, 13)) * shelter, 360 + speed * 1200, pan(26, 0)],
    wake: [speed * (0.05 + 0.28 * close(-29, 4, 0, 12)) * shelter, 490 + 610 * sea, pan(-29, 0)],
    bilge: [cover * water * (0.09 + 0.16 * unit((4 - y) / 9)), 104 + 44 * strain, pan(x, z > 0 ? 7 : -7)],
    fire: [hearth * 0.062, 1080 + 200 * Math.sin(4 * t), pan(17, 0)],
    hull: [(0.59 + 0.74 * sea + 0.34 * speed) * (1 - 0.6 * cover), 9800 - 8700 * cover, 0],
    rush,
    crest,
    washPan,
    hearth,
    strain,
    water,
    pan,
    air,
    cover,
    high,
  }
}
export function soundSettings(sound, host) {
  const field = document.createElement('fieldset')
  const title = document.createElement('legend')
  title.textContent = 'Sound mix'
  field.append(title)
  for (const [key, name] of Object.entries({
    wind: 'Wind and canvas',
    sea: 'Sea and hull',
    effects: 'Effects',
  })) {
    const label = document.createElement('label'),
      slider = document.createElement('input')
    slider.type = 'range'
    slider.min = '0'
    slider.max = '100'
    slider.value = '100'
    slider.style.setProperty('--slider-progress', '100%')
    slider.oninput = () => {
      slider.style.setProperty('--slider-progress', slider.value + '%')
      sound.level(key, Number(slider.value) / 100)
    }
    label.append(name, slider)
    field.append(label)
  }
  const cc = document.createElement('input'),
    label = document.createElement('label')
  cc.type = 'checkbox'
  cc.id = 'mixCaption'
  label.append(cc, ' Sound captions')
  field.append(label)
  const shortcuts = document.createElement('input'),
    control = document.createElement('label')
  shortcuts.type = 'checkbox'
  shortcuts.checked = true
  shortcuts.id = 'letterKeys'
  control.append(shortcuts, ' Letter shortcuts and WASD')
  field.append(control)
  const caption = document.createElement('div')
  caption.className = 'soundCaption'
  caption.hidden = true
  caption.setAttribute('role', 'status')
  cc.onchange = () => {
    caption.hidden = !cc.checked
    caption.textContent = ''
  }
  let clear
  sound.describe = (text) => {
    if (!cc.checked) return
    caption.textContent = text
    clearTimeout(clear)
    clear = setTimeout(() => {
      caption.textContent = ''
    }, 2400)
  }
  const help = document.createElement('small')
  help.textContent =
    host.id === 'controls'
      ? 'Gamepad · Move and look with the sticks. A fires, B crouches, Y recovers.'
      : 'Gamepad · Start toggles walking. Move and look with the sticks. A interacts, B crouches, Y recovers.'
  field.append(help)
  host.append(field)
  document.body.append(caption)
}
