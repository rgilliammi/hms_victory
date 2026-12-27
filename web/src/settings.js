// Keep the menu, loader, shaders and photo sampling on the same renderer.
export const modes = {
  standard: { label: 'Standard · MSAA', msaa: true },
  temporal: { label: 'Temporal AA', temporal: true },
  reflection: { label: 'Reflections', reflect: true },
  cinema: { label: 'Cinema · both', temporal: true, reflect: true },
  squall: { label: 'Squall · Cinematic', temporal: true, reflect: true, storm: true },
  aboard: { label: 'Walk · Mobile, AR & VR' },
  model: { label: 'Model · AR & VR' },
}

export function selectMode(query, device) {
  const requested = new URLSearchParams(query).get('render')
  if (requested === 'mobile') return 'aboard'
  if (Object.hasOwn(modes, requested)) return requested
  const handheld =
    /Android|iPad|iPhone|iPod|Quest/i.test(device.userAgent) ||
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1)
  return handheld || !device.gpu ? 'aboard' : 'standard'
}
export const renderMode = selectMode(globalThis.location?.search, globalThis.navigator ?? {})
export const profile = modes[renderMode]
export const squall = Boolean(profile.storm)

export function rendererMenu(detail) {
  const control = document.createElement('div')
  control.className = 'ctl'
  const label = document.createElement('label')
  label.htmlFor = 'lens'
  label.textContent = 'Rendering'
  const select = document.createElement('select')
  select.id = 'lens'
  select.title = 'Changing rendering reloads the ship'
  for (const [key, mode] of Object.entries(modes)) select.add(new Option(mode.label, key))
  select.value = renderMode
  select.onchange = () => {
    const url = new URL(location.href)
    url.searchParams.set('render', select.value)
    location.assign(url)
  }
  control.append(label, select)
  detail.parentElement.after(control)
  return control
}

// Swell and cloud sliders store tenths. Presets preserve the current wind direction.
export const presets = {
  raking: { wind: 13, swell: 10, time: 960, cloud: 10, sunOffset: 88 },
  fair: { wind: 13, swell: 10, time: 840, cloud: 10 },
  gold: { wind: 11, swell: 9, time: 1030, cloud: 9 },
  storm: { wind: 38, swell: 40, time: 990, cloud: 20 },
  gale: { wind: 31, swell: 24, time: 930, cloud: 18 },
  night: { wind: 10, swell: 9, time: 1330, cloud: 8 },
  squall: { wind: 19, swell: 25, time: 1038, cloud: 13 },
}
export function setWeather(name, refresh) {
  for (const [key, value] of Object.entries({ sunOffset: 0, ...presets[name] })) {
    const input = document.getElementById('s-' + key)
    input.value = value
    refresh?.(input)
  }
}
export function readWeather() {
  const value = (k) => Number(document.getElementById('s-' + k).value)
  return {
    wind: value('wind'),
    dir: value('wdir'),
    sunOffset: value('sunOffset'),
    swell: value('swell') / 10,
    time: value('time'),
    cloud: value('cloud') / 10,
  }
}
export const photos = {
  desktop: { edges: [1920, 2560, 3840], samples: [8, 32] },
  portable: { edges: [1024, 1440, 1920], samples: [4, 8] },
}
export function photoSize(width, height, requested, limit) {
  const ratio = Math.max(width, 1) / Math.max(height, 1)
  const wide = Math.max(ratio, 1 / ratio),
    pixels = 8294400
  const long = Math.min(requested, limit, Math.floor(Math.sqrt(pixels * wide)))
  const short = Math.max(1, Math.min(Math.round(long / wide), Math.floor(pixels / long)))
  return ratio >= 1 ? [long, short] : [short, long]
}
