// The book opens from disk with no web server, application or external font.
const el = (id) => document.getElementById(id)
const data = JSON.parse(el('data').textContent)
// Only the controls and presentation elements used by the offline comparison.
// The native safe setter strips executable content, including script URLs.
const safeMarkup = {
  sanitizer: {
    elements:
      'a article b br button div figcaption figure h1 h2 h3 header img input option p select span table tbody td th thead tr'.split(
        ' '
      ),
    attributes:
      'alt aria-current aria-label aria-pressed class draggable href id loading max min rel selected src style target title type value'.split(
        ' '
      ),
  },
}
const { timing, shots, floors, checks, suffix } = data
const chapters = {
  views: 'The 84 views',
  deck: 'Planks & pitch',
  moon: 'Under the moon',
  fitting: 'Structure',
  tour: 'Tour cameras',
  mobile: 'Portable',
  rates: 'Frame rates',
}
const names = {
  lead: 'A vertical lead',
  eye: 'The beam eye',
  stopper: 'The stopper knot underneath',
  bush: 'Through the lined bore',
  sling: 'The mess table between guns',
  mast: 'Ventilation at the mainmast',
  partner: 'The opening above',
  stair: 'The adjacent companionway',
  waistpost: 'The post and its foot',
  winch: 'Looking aft at the capstan',
  capstan: 'The after capstan',
  aftersteps: 'From the far side',
  afterwell: 'The after landing',
  landing: 'From the ladder',
  drum: 'The bearing under the drum',
  shot: 'The shot garland',
  foregrate: 'The forward capstan',
  screen: 'The white enclosure',
  larder: 'Along the screen',
  stove: 'Behind the copper',
  cook: 'From the forward battery',
  hatch: 'From the fore hatch',
  dresser: 'The galley dresser',
  pass: 'Through the service opening',
  service: 'Beside the range',
  pantry: 'From the battery',
  cheese: 'Cut cheese and measures',
  grates: 'The upper deck grating',
  sky: 'Above the daylights',
  spit: 'The working side of the stove',
  hearth: 'The grate and spit',
  coals: 'At the fire bars',
  counter: 'The work surface',
  brodie: 'The iron range',
  room: 'Inside the galley',
  supper: 'The preparation aisle',
  port: 'Along the return',
  half: 'Through the screen',
  ashore: 'Facing the range',
  sash: 'The glazed partition',
  quarterlight: 'Daylight from the grating',
  waist: 'Approaching the forecastle',
  foreway: 'Through the upper battery',
  forward: 'Below the forecastle',
  foredeck: 'On the forecastle',
  bulkhead: 'Looking back at the beakhead',
  beakhead: 'An open bow door',
  bowsprit: 'Looking out',
  heads: 'The outer grating',
  sill: 'A stair through the doorway',
  treads: 'The steps from outside',
  watch: 'The watch lantern',
  rail: 'Across the rail',
  cabin: 'The cabin',
  galley: 'Galley',
  fore: 'Bow entrance',
  gangway: 'Deck passage',
  QD: 'Quarterdeck',
  LGD: 'Lower gun deck',
  MGD: 'Middle gun deck',
  ORL: 'Orlop',
  HOLD: 'Hold',
}
const decks = {
  UGD: 'Upper gun deck',
  MGD: 'Middle gun deck',
  LGD: 'Lower gun deck',
  ORL: 'Orlop',
  HOLD: 'Hold',
  QD: 'Quarterdeck',
  POOP: 'Poop',
}
const sceneNotes = {
  ChartLight_meridian:
    'Follow the edge of the sunlight across the chart. The paper now receives shadows. Look for a fine reflection on the wineglass stem.',
  Below_lights:
    'The four desk candles cast separate shadows. The white slash over the left doorway was a flock of gulls drawn before its first position update.',
  Skylight_vault:
    'Compare the underside of the beams with the landing on the right. Light spreads from the hatch, with softer returns on painted timber.',
  GunStudy_coil:
    'Follow the highlight along the barrel. The nearest port, the rough casting and the angle of the eye now determine its falloff.',
  Battery_ironwork:
    'At this distance the casting shows a broad highlight from the gunport. The Cycles surface still has finer pits and a second, softer reflection.',
  Shingle_dunnage:
    'Daylight filters down the hatch. The lanterns and reflected light separate the cask heads from the shaded staves.',
  Copper_range:
    'The model now places the working face of the range aft. This old lens is almost against the back of the stove. Use the working-side view for the spit and fire bars.',
  Copper_coppers:
    'The corrected stove orientation and the glazed enclosure change the subject under this lens. The original Cycles view preserves the previous arrangement.',
  Copper_forecap:
    'The working viewer has its bars shipped. The old Cycles study stows them. Compare the bearing and gridded floor in the structural study.',
  SickBerth_daycot:
    'Light reaches the cots through the open ports and returns from the surrounding whitewash. Look under the suspended cot and at the weave on its end panel.',
  Below_lantern:
    'The hatch lights the outside of the partition. The interior is lit separately by a lantern.',
  Battery_mess:
    'Trace the suspended board from the ceiling fittings to the stopper knots below. The near studies show both ends at arm’s length.',
}
const fittingNotes = [
  [
    'lead eye stopper bush sling',
    'The ropes run from fittings under the beams through lined holes in the board and battens. Stopper knots take the load below. The assembly check samples all 160 leads and 27 lantern attachments.',
  ],
  [
    'mast partner stair waistpost winch capstan aftersteps afterwell landing drum shot foregrate',
    'The capstan bears on solid timber. Air passes through the panels around it. Two rows of shot flank the platform. The working stair is beside the platform. Its exact historical position remains uncertain.',
  ],
  [
    'screen larder stove cook hatch dresser pass service pantry cheese grates sky spit hearth coals counter brodie room supper port half ashore sash quarterlight',
    'The glazed working area recurs in the 2019 and 2022 tours. Openings above admit light. The screen pattern, provisions and exact 1805 arrangement are interpretive. Modern labels, safety signs and visitor barriers are omitted.',
  ],
  [
    'waist foreway forward foredeck bulkhead beakhead bowsprit heads sill treads watch rail',
    'Two openings below the forecastle lead to steps and the outer grating. The separate fore ladder reaches the forecastle deck. Both renderers were tested up the ladder and through both doors in both directions.',
  ],
]
const indexed = (c, k) => data[c].find((v) => v.key === k)
const label = (r) => names[r.key.replace('Survey_', '')] ?? r.caption ?? r.key
const fmt = (x) => Number(x).toFixed(1)
const diff = (x) => (x >= 0 ? '+' : '−') + fmt(Math.abs(x))
const link = (url, text) => '<a href="' + url + '">' + text + '</a>'
const time = (minutes) =>
  String(Math.floor(Math.round(minutes) / 60) % 24).padStart(2, '0') +
  ':' +
  String(Math.round(minutes) % 60).padStart(2, '0')
const value = (x) => '<span class="' + (x >= 0 ? 'good' : 'loss') + '">' + diff(x) + '</span>'
const speedText = (pair) => fmt(pair.before.fps) + ' → ' + fmt(pair.after.fps)
const hero = timing.UHD.views
function speeds(r) {
  const main = hero[r.key]
  return r.key.startsWith('Surface_')
    ? [[timing.SurfaceFPS.views[r.key], '4K']]
    : [
        [(main ? timing['1080'] : timing.All).views[r.key], '1080p'],
        [(main ? timing.UHD : timing.Wide).views[r.key], '4K'],
      ]
}
function timingRow(r) {
  return speeds(r)
    .filter(([p]) => p)
    .map(
      ([p, tag]) =>
        '<span>' + tag + ' &nbsp; <b>' + speedText(p) + ' FPS</b> &nbsp; ' + value(p.delta) + '</span>'
    )
    .join('')
}
const chapterOrder = {
  views: [
    'ChartLight_meridian',
    'Skylight_vault',
    'GunStudy_coil',
    'Below_lights',
    'SickBerth_daycot',
    'Shingle_dunnage',
    'Battery_mess',
    'Below_tools',
  ],
  deck: [
    'Surface_pairs',
    'Surface_rake',
    'Surface_run',
    'Surface_fast',
    'Surface_ends',
    'Surface_bay',
    'Surface_lane',
    'Surface_other',
  ],
  moon: ['lunar', 'moonwake', 'nightsea', 'belltime', 'gold', 'daystar'],
  fitting: [
    'sling',
    'bush',
    'stopper',
    'eye',
    'capstan',
    'stair',
    'dresser',
    'sash',
    'room',
    'spit',
    'foregrate',
    'afterwell',
    'sill',
    'beakhead',
    'treads',
    'bowsprit',
    'watch',
    'grates',
  ].map((x) => 'Survey_' + x),
  mobile: ['galley', 'MGD', 'LGD', 'fore', 'gangway', 'cabin', 'QD', 'ORL', 'HOLD'],
}
for (const [key, order] of Object.entries(chapterOrder)) {
  const rank = (item) => (order.includes(item.key) ? order.indexOf(item.key) : 999)
  data[key].sort((a, b) => rank(a) - rank(b))
}
let section,
  item,
  series,
  mode,
  groups,
  levels = 1,
  dx = 0,
  dy = 0,
  drag = null
const original = 'Before · viewer',
  current = 'After · viewer',
  cycles = 'Cycles'
function modes() {
  const imgs = item.images
  const group = (name, labels, files = imgs, wipe = false, now = current) => ({
    name,
    labels,
    files,
    wipe,
    now,
  })
  const trio = [original, current, cycles]
  const wipe = group('Wipe', [original, current], imgs.slice(0, 2), true)
  if (section === 'views' || section === 'deck') {
    const has = imgs.length === 3
    const choices = [group(has ? 'Three views' : 'Both views', trio.slice(0, imgs.length)), wipe]
    if (has) choices.push(group('After / Cycles', [current, cycles], imgs.slice(1), true))
    if (section === 'deck')
      for (const [i, name] of ['Colour', 'Normals', 'Roughness'].entries())
        choices.push(
          group(
            name,
            ['Before · ' + name, 'After · ' + name],
            [item.channels[i + 1], item.channels[i + 5]],
            false,
            'After · ' + name
          )
        )
    choices.push(group('After', [current], [imgs[1]]))
    return choices
  }
  if (section === 'moon') {
    const choices = [
      group('Lamp test', [original, current, 'After · lamps off']),
      wipe,
      group('Switch lamps', ['Lamps off', 'Lamps on'], [imgs[2], imgs[1]], true, 'Lamps on'),
      group('Both unlit', ['Before · lamps off', 'After · lamps off'], [item.previousOff, imgs[2]]),
    ]
    if (item.large.length) choices.push(group('8K originals', [original, current], item.large))
    return choices
  }
  if (section === 'fitting')
    return [
      group('Viewer', [current], [imgs[0]]),
      ...(imgs.length === 2
        ? [
            group('With Cycles', [current, 'Cycles · rebuilt']),
            group('Wipe', [current, 'Cycles · rebuilt'], imgs, true),
          ]
        : []),
    ]
  if (section === 'mobile') return [group('High and low', ['High · WebGL 2', 'Low · WebGL 2'])]
  const choices = [group('Same camera', [original, current], imgs.slice(0, 2)), wipe]
  const change = item.shift > 0
  if (imgs.length === 4) {
    const compare = change ? [imgs[3], imgs[1], imgs[2]] : [imgs[3], imgs[1]]
    choices.unshift(
      group('Tour & builds', ['Tour photograph', original, current], [imgs[3], imgs[0], imgs[1]])
    )
    choices.unshift(
      group(
        change ? 'Tour & positions' : 'Tour & viewer',
        change
          ? ['Tour photograph', 'After · original position', 'After · refitted lens']
          : ['Tour photograph', current],
        compare,
        false,
        change ? 'After · refitted lens' : current
      )
    )
  }
  if (change)
    choices.push(
      group(
        'Camera shift',
        ['Original position', 'Refitted position'],
        imgs.slice(1, 3),
        false,
        'Refitted position'
      )
    )
  return choices
}
function notes() {
  let title = 'At this station',
    message = '',
    meta = '',
    more = ''
  const k = item.key
  if (section === 'views') {
    const error = shots.views[k]
    const flag = error.after < error.before
    title = flag ? 'Closer in light and shade' : 'Further from the original study'
    message =
      sceneNotes[k] ??
      (item.panorama
        ? 'This is the opening direction of a 360° Cycles photograph. The viewer uses the same field of view and pitch.'
        : item.zone === 'forecastle'
          ? 'This exterior control includes the full ship’s rigging shadows. The Cycles section has less of the rig above it.'
          : 'Compare the direction of the light, the edge of the cast shadows and the material changes within the same frame.')
    meta =
      'Mean absolute brightness difference &nbsp; ' + fmt(error.before) + ' → ' + fmt(error.after) + ' / 255'
    if (k.startsWith('Copper_'))
      more = link(
        '#fitting/Survey_' + (k === 'Copper_forecap' ? 'foregrate' : 'spit'),
        'See the rebuilt setting'
      )
    if (k === 'Battery_mess') more = link('#fitting/Survey_sling', 'Inspect the rope attachments')
  } else if (section === 'moon') {
    title = k === 'lunar' ? 'A dark bow under moonlight' : 'The watch lights'
    message =
      k === 'lunar'
        ? 'The gilt mouldings catch light without emitting it. Zoom in just right of the centre and below the sails. One watch lantern is visible in this bearing. The other is screened by canvas.'
        : k === 'moonwake'
          ? 'This angle reveals both watch lanterns and the warm stern windows. Use the switch comparison to check that the points go dark while the visible moonlight remains.'
          : 'Both builds use the same sea, sky, weather and camera. The switch comparison keeps the ship and camera fixed while the lanterns go out.'
    if (k === 'lunar')
      meta =
        'Bright warm pixels on the bow &nbsp; ' +
        checks.previous.measurements.lunar.bow.pixels +
        ' → ' +
        checks.current.measurements.lunar.bow.pixels
    more =
      link('watch.jpg', 'Open enlarged details') + link('#fitting/Survey_watch', 'Inspect the watch lantern')
  } else if (section === 'deck') {
    const key = k.slice(8),
      a = floors.old.measurements[key]?.[0],
      b = floors.current.measurements[key]?.[0]
    title = 'A joint seen at floor level'
    message =
      'Inspect the black fastener centres and the pitch along each board. The surface normal shows the dishing, grain and worn edges. The walking mesh retains its camber. These small variations are shaded relief.'
    if (b)
      meta =
        'Centre / adjacent wood &nbsp; ' +
        fmt(100 * a.centre) +
        '% → ' +
        fmt(100 * b.centre) +
        '%<br>Dark seam width &nbsp; ' +
        fmt(a.width_mm) +
        ' → ' +
        fmt(b.width_mm) +
        ' mm in the model'
    if (item.old) more = link(item.old, 'Earlier Cycles material') + link('timber.jpg', 'Floor sheet')
    else more = 'Upper and middle deck controls have viewer captures only.'
  } else if (section === 'tour') {
    title = item.measured
      ? 'Checked against fixed landmarks'
      : item.shift
        ? 'Estimate from adjacent frames'
        : 'Original tour position'
    message = item.shift
      ? 'The alternate position moves ' +
        item.shift.toFixed(2) +
        ' m. Both viewer frames in this mode use the rebuilt ship. Choose Same camera to compare the two builds.'
      : 'The tour photograph has a curved lens. Choose the matched lens page to inspect the perspective near the centre. Museum furnishings are evidence to assess individually.'
    meta =
      'Tour view ' +
      String(item.number).padStart(2, '0') +
      ' · ' +
      (item.measured ? 'landmark and visibility checks passed' : 'context only')
    more =
      link('../Aligned' + suffix + '/lens.html#view' + item.number, 'Matched lens') +
      link('../TrackFinal' + suffix + '/lens.html#view' + item.number, 'Original position')
    if ([1, 6, 11, 17].includes(item.number))
      more += link(
        '#fitting/Survey_' + { 1: 'dresser', 6: 'stair', 11: 'room', 17: 'sling' }[item.number],
        'Inspect the assembly'
      )
  } else if (section === 'fitting') {
    message = fittingNotes.find(([keys]) => keys.split(' ').includes(k.slice(7)))[1]
    title = 'Construction detail'
    meta =
      'Additional camera · day watch' +
      (item.images.length === 2 ? ' · paired with a fresh Cycles section' : '')
    more =
      link('../Registration/structure.json', 'Assembly checks') +
      link('../Access/route.json', 'Desktop route') +
      link('#mobile/fore', 'Portable route')
  } else {
    title = 'Portable viewer'
    message =
      'Both images use the rebuilt WebGL 2 ship at 390 × 844 in desktop Chrome. These are simulated portrait settings on the desktop GPU. They do not predict phone performance.'
    meta = 'Fixed daylight · dedicated lighting and geometry'
    more =
      link('../portableFitted/review/report.json', 'Portable test report') +
      link('#fitting/Survey_sill', 'Bow steps on desktop')
  }
  if (item.eye)
    meta +=
      '<br>' +
      item.eye.map((v) => v.toFixed(2)).join(' / ') +
      ' m &nbsp; · &nbsp; ' +
      fmt(item.fov) +
      '° vertical' +
      (item.sun ? ' &nbsp; · &nbsp; sun matched' : '')
  if (item.time != null) meta += ' &nbsp; · &nbsp; ' + time(item.time) + ' ship time'
  el('notes').setHTML(
    '<div><h3>' +
      title +
      '</h3><p>' +
      message +
      '</p></div><div class="meta">' +
      meta +
      '<div class="links">' +
      more +
      '</div></div>',
    safeMarkup
  )
}
const number = (n) => String(n).padStart(2, '0')
const page = (name, key) => '#' + name + '/' + key
const further = (k) => shots.views[k]?.after >= shots.views[k]?.before
const shift = (amount) => {
  location.hash = page(section, series[(series.indexOf(item) + amount + series.length) % series.length].key)
}
function refreshZoom() {
  dx = Math.min(0, Math.max(1 - levels, dx))
  dy = Math.min(0, Math.max(1 - levels, dy))
  const tr = 'translate(' + dx * 100 + '%,' + dy * 100 + '%) scale(' + levels + ')'
  el('zoom').value = levels
  el('zoomLabel').textContent = Number(levels.toFixed(1)) + '×'
  for (const img of el('pictures').querySelectorAll('img')) img.style.transform = tr
  for (const box of el('pictures').querySelectorAll('.frame')) box.classList.toggle('grab', levels > 1)
}
function scaleTo(newLevel, x = 0.5, y = 0.5) {
  const ratio = newLevel / levels
  dx = x - (x - dx) * ratio
  dy = y - (y - dy) * ratio
  levels = newLevel
  refreshZoom()
}
function cut(x) {
  el('wiper').value = Math.min(100, Math.max(0, x))
  el('pictures').style.setProperty('--cut', el('wiper').value + '%')
}
function dragFrame(frame) {
  const loc = (e) => {
    const r = frame.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
  }
  frame.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return
    frame.setPointerCapture(e.pointerId)
    const [x, y] = loc(e)
    const wipe =
      frame.classList.contains('wipe') &&
      (levels === 1 || Math.abs(x - 0.01 * Number(el('wiper').value)) < 0.025)
    drag = { x, y, ox: dx, oy: dy, id: e.pointerId, wipe, moved: false }
    if (wipe) cut(x * 100)
    else frame.classList.add('dragging')
  }
  frame.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const [x, y] = loc(e)
    const sx = x - drag.x,
      sy = y - drag.y
    if (Math.abs(sx) + Math.abs(sy) > 0.009) drag.moved = true
    if (drag.wipe) cut(x * 100)
    else {
      dx = drag.ox + sx
      dy = drag.oy + sy
      refreshZoom()
    }
  }
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    frame.classList.remove('dragging')
    if (!drag.wipe && !drag.moved && e.type === 'pointerup') scaleTo(levels > 1 ? 1 : 2.5, drag.x, drag.y)
    drag = null
  }
  frame.onpointerup = frame.onpointercancel = frame.onlostpointercapture = release
}
function paint() {
  const group = groups[mode]
  const wall = el('pictures')
  const count = group.wipe ? 1 : group.files.length
  drag = null
  el('modes').setHTML(
    groups.map((g, i) => '<button aria-pressed="' + (i === mode) + '">' + g.name + '</button>').join(''),
    safeMarkup
  )
  for (const [i, b] of [...el('modes').children].entries())
    b.onclick = () => {
      mode = i
      paint()
      el('modes').children[i].focus({ preventScroll: true })
    }
  wall.className = section === 'mobile' ? 'phones' : count === 1 ? 'single' : count === 2 ? 'compact' : ''
  wall.style.setProperty('--cols', count)
  wall.style.setProperty('--cut', '50%')
  const layer = (file, i) =>
    '<div class="layer"><img draggable="false" src="' +
    file +
    '" alt="' +
    label(item) +
    ' · ' +
    group.labels[i] +
    '"></div>'
  const caption = (i) =>
    '<b class="' + (group.labels[i] === group.now ? 'now' : '') + '">' + group.labels[i] + '</b>'
  wall.setHTML(
    group.wipe
      ? '<figure><figcaption>' +
          caption(0) +
          caption(1) +
          '</figcaption><div class="frame wipe">' +
          group.files.map(layer).join('') +
          '</div><input type="range" min="0" max="100" aria-label="Reveal left image" id="wiper" value="50"></figure>'
      : group.files
          .map(
            (file, i) =>
              '<figure><figcaption>' +
              caption(i) +
              '<a target="_blank" rel="noopener" href="' +
              file +
              '">Full size ↗</a></figcaption><div class="frame' +
              (section === 'mobile' ? ' portrait' : '') +
              '">' +
              layer(file, i) +
              '</div></figure>'
          )
          .join(''),
    safeMarkup
  )
  if (group.wipe) el('wiper').oninput = (e) => cut(e.target.value)
  for (const box of wall.querySelectorAll('.frame')) dragFrame(box)
  refreshZoom()
}
function show(k) {
  const last = section,
    kind = groups?.[mode]?.name
  section = k[0]
  if (!Object.hasOwn(chapters, section)) section = 'views'
  el('tabs').setHTML(
    Object.entries(chapters)
      .map(
        ([id, name]) =>
          '<a href="#' + id + '"' + (section === id ? ' aria-current="page"' : '') + '>' + name + '</a>'
      )
      .join(''),
    safeMarkup
  )
  const active = el('tabs').querySelector('[aria-current]')
  if (active.offsetLeft + active.offsetWidth > el('tabs').clientWidth || el('tabs').scrollLeft)
    el('tabs').scrollLeft = active.offsetLeft - el('tabs').offsetLeft - 4
  el('compare').hidden = section === 'rates'
  el('rates').hidden = section !== 'rates'
  if (section === 'rates') {
    rates(k[1], k[2])
    return
  }
  series = data[section]
  item = indexed(section, k[1]) ?? series[0]
  const i = series.indexOf(item)
  const id = number(i + 1)
  const name = (v) => label(v) + (further(v.key) ? ' · further' : '')
  const desc =
    section === 'views'
      ? item.key.replace('_', ' / ') + (decks[item.deck] ? ' · ' + decks[item.deck] : '')
      : chapters[section]
  el('counter').textContent = id + ' of ' + series.length + '   ·   ' + desc
  el('title').textContent = label(item)
  el('chooser').setHTML(
    series
      .map(
        (v, j) =>
          '<option value="' +
          v.key +
          '"' +
          (i === j ? ' selected' : '') +
          '>' +
          number(j + 1) +
          ' · ' +
          name(v) +
          '</option>'
      )
      .join(''),
    safeMarkup
  )
  groups = modes()
  mode =
    last === section
      ? Math.max(
          0,
          groups.findIndex((g) => g.name === kind)
        )
      : 0
  levels = 1
  dx = dy = 0
  paint()
  const speed = timingRow(item)
  const timingKey = section === 'deck' ? 'SurfaceFPS' : hero[item.key] ? 'UHD' : 'Wide'
  const repeat = timing.Repeat?.views[item.key]
  el('speed').setHTML(
    speed
      ? speed +
          (repeat ? '<span>1080p repeat &nbsp; <b>' + fmt(repeat.after.fps) + ' FPS</b></span>' : '') +
          link('#rates/' + timingKey, 'Frame times & all views →')
      : 'Click an image to zoom, then drag to pan. In a wipe, use the divider to compare.',
    safeMarkup
  )
  notes()
  const base = Math.max(0, Math.min(series.length - 8, i - 3))
  el('strip').setHTML(
    series
      .slice(base, base + 8)
      .map((v, j) => {
        const file = v.images[section === 'fitting' || section === 'mobile' ? 0 : v.shift ? 2 : 1]
        return (
          '<a href="' +
          page(section, v.key) +
          '"' +
          (v === item ? ' aria-current="true"' : '') +
          ' title="' +
          name(v) +
          '"><img src="' +
          file +
          '" alt="" loading="lazy"><span class="mini">' +
          number(j + base + 1) +
          ' · ' +
          name(v) +
          '</span></a>'
        )
      })
      .join(''),
    safeMarkup
  )
  const strip = el('strip')
  const here = strip.querySelector('[aria-current]')
  strip.scrollLeft = here.offsetLeft - strip.offsetLeft - (strip.clientWidth - here.offsetWidth) / 2
}
const sets = {
  1080: '14 views · 1080p',
  UHD: '14 views · 4K',
  All: 'All views · 1080p',
  Wide: 'All views · 4K',
  SurfaceFPS: 'Floor studies · 4K',
}
if (timing.Repeat) sets.Repeat = '14 views · 1080p repeat'
const metric = (name, x) => '<div><span class="micro">' + name + '</span><b>' + x + '</b></div>'
function rates(code, filter) {
  const which = Object.hasOwn(sets, code) ? code : 'UHD'
  const set = timing[which],
    pair = set.total
  const chapter = which === 'SurfaceFPS' ? 'deck' : 'views'
  const mismatch = which === 'Wide' && filter === 'further'
  const loss = filter === 'loss'
  const rows = Object.entries(set.views)
    .filter(([key, p]) => (!mismatch || further(key)) && (!loss || p.delta < 0))
    .sort((a, b) => a[1].percent - b[1].percent)
  const cells = [
    'Camera',
    'Before FPS',
    'After FPS',
    'FPS change',
    'Change %',
    'ms / frame',
    '95% interval · ms',
    'GPU median · ms',
    'Brightness error',
  ]
  const pairText = (p, k) => [p.before, p.after].map((v) => (v[k] === null ? '–' : fmt(v[k]))).join(' → ')
  const trial = set.passes > 1 ? 'Three passes, middle pass in reverse order' : 'One complete pass'
  el('rates').setHTML(
    '<div class="row spread"><h2>Frame rates in motion</h2><select aria-label="Benchmark set" id="dataset">' +
      Object.entries(sets)
        .map(
          ([id, str]) =>
            '<option value="' + id + '"' + (id === which ? ' selected' : '') + '>' + str + '</option>'
        )
        .join('') +
      '</select></div>' +
      '<div class="aggregate">' +
      metric('Before · FPS', fmt(pair.before.fps)) +
      metric('After · FPS', fmt(pair.after.fps)) +
      metric('Change · FPS', value(pair.delta)) +
      metric('Cost · ms per frame', diff(pair.ms)) +
      '</div>' +
      '<p>' +
      trial +
      ' · ' +
      set.count +
      ' frames at each stop · ' +
      pair.after.n.toLocaleString('en-US') +
      ' frames per build. The totals above cover the whole set. The table starts with the largest losses.</p>' +
      (timing.Repeat
        ? '<p class="small">The driver interrupted the first 4K run. We excluded the incomplete run and repeated all three passes. We measured the rebuilt viewer at 1080p on the same 14 views before and after the interruption. We recorded ' +
          link('#rates/1080', fmt(timing['1080'].total.after.fps) + ' FPS initially') +
          ' and ' +
          link('#rates/Repeat', fmt(timing.Repeat.total.after.fps) + ' FPS on repeat') +
          ' against the same baseline.</p>'
        : '') +
      '<div class="row controls"><a href="#rates/' +
      which +
      '">All cameras</a>' +
      link('#rates/' + which + '/loss', 'FPS losses') +
      link('#rates/Wide/further', 'Further from Cycles (' + (data.views.length - shots.closer) + ')') +
      '<span class="small">' +
      rows.length +
      ' shown</span></div>' +
      '<div class="metrics"><table><thead><tr>' +
      cells.map((t) => '<th>' + t + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .map(([key, p]) => {
          const error = shots.views[key]
          const title = label(indexed(chapter, key))
          return (
            '<tr><td><a title="' +
            key +
            '" href="' +
            page(chapter, key) +
            '">' +
            title +
            '</a></td><td>' +
            fmt(p.before.fps) +
            '</td><td>' +
            fmt(p.after.fps) +
            '</td><td>' +
            value(p.delta) +
            '</td><td>' +
            value(p.percent) +
            '%</td><td>' +
            pairText(p, 'ms') +
            '</td><td>' +
            pairText(p, 'submit95') +
            '</td><td>' +
            pairText(p, 'gpu') +
            '</td><td class="' +
            (further(key) ? 'loss' : '') +
            '">' +
            (error ? fmt(error.before) + ' → ' + fmt(error.after) : '–') +
            '</td></tr>'
          )
        })
        .join('') +
      '</tbody></table></div><div class="note"><p>' +
      set.width +
      ' × ' +
      (set.width * 9) / 16 +
      ' viewport, ' +
      set.buffer.join(' × ') +
      ' drawing buffer. The 95th percentile is the time between frame submissions. GPU samples cover individual renders. The mean time per frame includes the final wait for the GPU.</p>' +
      '<div class="meta">Before passes &nbsp; ' +
      pair.before.passes.map(fmt).join(' / ') +
      ' FPS<br>After passes &nbsp; ' +
      pair.after.passes.map(fmt).join(' / ') +
      ' FPS<div class="links">' +
      set.folders
        .map((folder, i) => link('../' + folder + '/report.json', i ? 'After log' : 'Before log'))
        .join('') +
      '</div></div></div>',
    safeMarkup
  )
  el('dataset').onchange = (e) => {
    location.hash = '#rates/' + e.target.value
  }
}
function setup() {
  const net = 100 * (1 - shots.mean.after / shots.mean.before)
  const mark = (title, content, url) => link(url, '<span>' + title + '</span><b>' + content + '</b>')
  el('stats').setHTML(
    mark('1080p · all views · FPS', speedText(timing.All.total), '#rates/All') +
      mark('4K · all views · FPS', speedText(timing.Wide.total), '#rates/Wide') +
      mark('Closer in brightness', shots.closer + ' / ' + data.views.length, '#rates/Wide/further'),
    safeMarkup
  )
  const card = (title, body) => '<article><h3>' + title + '</h3><p>' + body + '</p></article>'
  const m = data.joinery
  el('methodText').setHTML(
    '<p>Use the left and right arrows to change views. Click a picture to zoom. Drag to pan all views together. In a wipe, move the divider or use the slider below the image. Full size opens the unscaled capture. The header shows the entire 84-view run. For 14 views the comparison includes a separate three-pass measurement and a 1080p repeat.</p><div class="cards">' +
      card(
        'Matching the cameras',
        'The two desktop builds use the same position, angle, field of view, time, weather and output size. The original Cycles series includes 76 stills and eight views projected from panoramas. No picture has been graded for this comparison. Cycles uses a section of the ship with different exposure and lens effects. New paired studies in Structure use the rebuilt geometry.'
      ) +
      card(
        'How close is the light?',
        'Each image is averaged to a 64 × 36 brightness grid. Against the original Cycles studies the mean absolute difference fell from ' +
          fmt(shots.mean.before) +
          ' to ' +
          fmt(shots.mean.after) +
          ' out of 255, a change of ' +
          fmt(net) +
          '%. This test can miss a rope passing through wood or a missing room. It also penalises deliberate geometry changes. ' +
          link('#rates/Wide/further', 'Inspect the exceptions.')
      ) +
      card(
        'Frame rate',
        'Desktop WebGPU · Standard · high · 4× MSAA · automatic scaling disabled. Chrome ' +
          data.chrome +
          ' on Windows, ' +
          data.device +
          '. Frame rate is the total animated frames divided by elapsed time. Each step advances simulation by 1/60 s. Up to three frames are queued. Vsync and the browser limit are disabled. Differences of a few FPS can reflect run variability.'
      ) +
      card(
        'Light in the viewer',
        'Static geometry supplies direction and colour for bounced light. The viewer adjusts it for sun, time, clouds and room. Eight local lights use occlusion maps. Gunport reflections follow the opening and view direction. Moving shadows, firelight, reflections and indirect light remain approximations. Portable uses its own simpler field.'
      ) +
      card(
        'Checking the evidence',
        'We kept the original cameras alongside the adjusted ones. Three positions were checked against landmark visibility. Nearby estimates have their own label. ' +
          m.before +
          ' of ' +
          m.total +
          ' assembly checks flagged the earlier geometry. That export simplified some sectors, and multiple checks can cover one fitting. The rebuilt assembly passed all checks at full detail. The planking and moonlight checks require the original defect to be detectable. ' +
          link('../Registration/report.json', 'See the camera records.')
      ) +
      card(
        'Interpreting 1805',
        'The tour records the museum ship. Repeated features, physical fit and period evidence guide the reconstruction. The ' +
          link(
            'https://www.scribd.com/document/603232025/Step-on-Board-HMS-Victory-National-Museum-of-the-Royal-Navy',
            'museum guide'
          ) +
          ' places the spit aft. A ' +
          link(
            'https://en.henkvanluinen.com/hms-victory-1-48-pof/middle-deck/blog-middle-deck-2',
            'comparison with McKay’s drawings'
          ) +
          ' highlights differences in the glazing. The screen, gratings, ladder placement and watch lights are interpretations. The private tour images stay on the local reference drive.'
      ) +
      '</div>',
    safeMarkup
  )
  el('prev').onclick = () => shift(-1)
  el('next').onclick = () => shift(1)
  el('chooser').onchange = (e) => {
    location.hash = page(section, e.target.value)
  }
  el('reset').onclick = () => {
    scaleTo(1)
    if (el('wiper')) cut(50)
  }
  el('zoom').oninput = (e) => scaleTo(Number(e.target.value))
  window.onkeydown = (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      ['SELECT', 'INPUT'].includes(e.target.tagName) ||
      section === 'rates'
    )
      return
    if (e.key === 'ArrowLeft') shift(-1)
    if (e.key === 'ArrowRight') shift(1)
  }
  window.onhashchange = () => show(location.hash.slice(1).split('/'))
  window.onhashchange()
}

async function sheet(id) {
  el('app').hidden = true
  const wall = el('sheet')
  wall.hidden = false
  const grid = ' style="grid-template-columns:repeat(3,minmax(0,1fr))"'
  const labels = (captions) =>
    '<div class="sheetLabels"' +
    grid +
    '>' +
    captions.map((s) => '<span>' + s + '</span>').join('') +
    '</div>'
  const row = (files, title, meta, crop) => {
    let tr = ''
    if (crop) {
      const [x, y, w] = crop
      tr =
        ' style="transform:translate(' + (-x * 100) / w + '%,' + (-y * 100) / w + '%) scale(' + 1 / w + ')"'
    }
    return (
      '<div class="striprow"' +
      grid +
      '>' +
      files.map((file) => '<div class="frame"><img src="' + file + '"' + tr + ' alt=""></div>').join('') +
      '</div><div class="labelrow row spread"><b>' +
      title +
      '</b><span class="num">' +
      meta +
      '</span></div>'
    )
  }
  const head = (t, meta) =>
    '<header><div><div class="brand">HMS Victory &nbsp; / &nbsp; 1805</div><h1>' +
    t +
    '</h1></div><div class="num">' +
    meta +
    '</div></header>'
  const note = (s) => '<div class="end">' + s + '</div>'
  const header = labels(['Before · real time', 'After · real time', 'Cycles'])
  const line = (k, chapter = 'views') => {
    const v = indexed(chapter, k)
    const timings = speeds(v)
      .map(([pair, tag]) => tag + ' &nbsp; ' + speedText(pair) + ' FPS')
      .join(' &nbsp; &nbsp; · &nbsp; &nbsp; ')
    return row(v.images, label(v), timings)
  }
  let html
  if (id === 'rooms') {
    html =
      head(
        'Light below decks',
        '14 views &nbsp; · &nbsp; 4K &nbsp; ' + speedText(timing.UHD.total) + ' FPS'
      ) +
      header +
      ['ChartLight_meridian', 'Skylight_vault', 'GunStudy_coil', 'Below_lights', 'Shingle_dunnage']
        .map((k) => line(k))
        .join('') +
      note(
        'Matched cameras &nbsp; · &nbsp; Standard WebGPU, high, 4× MSAA &nbsp; · &nbsp; three passes per view &nbsp; · &nbsp; 1080p first session, repeat in gallery &nbsp; · &nbsp; original Cycles studies'
      )
  } else if (id === 'timber') {
    html =
      head('Pitch and fastenings', 'Lower gun deck &nbsp; / &nbsp; material study') +
      labels(['Before · real time', 'After · real time', 'Cycles · rebuilt']) +
      ['pairs', 'fast', 'rake', 'run'].map((k) => line('Surface_' + k, 'deck')).join('') +
      note(
        'Matched 2560 × 1440 images &nbsp; · &nbsp; shaded relief over the cambered deck &nbsp; · &nbsp; frame rates from a separate 4K animation pass'
      )
  } else if (id === 'watch') {
    const night = (k, t, description, crop) => row(indexed('moon', k).images, t, description, crop)
    html =
      head('Under the moon', 'Moonlight &nbsp; / &nbsp; the standing watch') +
      labels(['Before · real time', 'After · real time', 'After · lanterns off']) +
      night('lunar', 'The original bearing', 'Full frame') +
      night('lunar', 'The bow mouldings and the watch lantern', '4× detail', [0.395, 0.645, 0.25]) +
      night('moonwake', 'Both lamps above the waist', '5× detail', [0.374, 0.39, 0.2]) +
      night('nightsea', 'Alongside the ship', '4× detail', [0.375, 0.6, 0.25]) +
      note(
        'Same sky, sea, bearing and camera time in each row &nbsp; · &nbsp; lanterns toggled in the viewer &nbsp; · &nbsp; no exposure adjustment to the captures'
      )
  } else if (id === 'shipwright') {
    html =
      head('The shipwright’s survey', 'Rebuilt geometry &nbsp; / &nbsp; real time') +
      [
        [['sling', 'bush', 'stopper'], 'The mess table', '160 rope runs checked'],
        [['capstan', 'stair', 'foregrate'], 'The working deck', 'Solid footings within open gratings'],
        [['sash', 'dresser', 'room'], 'A glazed working space', 'Interpretation of the galley in 1805'],
        [['beakhead', 'sill', 'bowsprit'], 'Below the forecastle', 'Two through routes to the grating'],
      ]
        .map(([keys, title, desc]) => {
          const entries = keys.map((k) => indexed('fitting', 'Survey_' + k))
          return (
            labels(entries.map(label)) +
            row(
              entries.map((v) => v.images[0]),
              title,
              desc
            )
          )
        })
        .join('') +
      note(
        'New positions for inspection &nbsp; · &nbsp; Standard WebGPU &nbsp; · &nbsp; high, 4× MSAA &nbsp; · &nbsp; individual cameras and paired Cycles sections in the gallery'
      )
  } else throw Error('Unknown sheet')
  wall.setHTML(html, safeMarkup)
  await Promise.all(Array.from(wall.querySelectorAll('img'), (img) => img.decode()))
  await document.fonts.ready
  wall.dataset.ready = 'true'
}
const proof = new URL(location.href).searchParams.get('sheet')
if (proof) sheet(proof)
else setup()
