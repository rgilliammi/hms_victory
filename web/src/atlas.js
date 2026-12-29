import { wheelX } from './helmLayout.js'
import * as T from 'three/webgpu'

// Local anchors live inside the surviving half of the hull.
const plates = [
  [
    'Full length',
    -1,
    74,
    [
      ['Poop deck', -24, 10.9, 'The raised deck above the cabins.'],
      ['Quarterdeck', wheelX, 9.12, 'The wheel stands under the poop, just aft of the binnacle.'],
      ['Waist', 5, 7.9, 'Boats are stowed over the open waist.'],
      ['Forecastle', 21, 8.8, 'The forward working deck.'],
      ['Orlop', -15, -0.6, 'The surgeon worked below the waterline.'],
      ['Hold', -4, -4, 'Stores and ballast sit low in the hull.'],
      ['Lower battery', 7, 1.7, 'The lowest gun deck carried the heaviest long guns.'],
      ['Middle battery', 17, 4, 'The middle gun deck also housed the galley.'],
    ],
  ],
  [
    'Stern',
    -20,
    29,
    [
      ['Stern lights', -30, 10.5, 'Glazed galleries admit daylight into the cabins.'],
      ['Great cabin', -24, 9, 'The admiral’s quarters occupied the after end of the quarterdeck.'],
      ['Helm', -15, 9, 'The wheel transmitted motion to the tiller by rope.'],
      ['Rudder', -29, -3, 'The rudder turns the flow of water at the stern.'],
      ['Wardroom', -24, 4.8, 'Officers gathered here to dine.'],
      ['Cockpit', -16, -0.55, 'Sheltered below the batteries, the wounded received treatment here.'],
    ],
  ],
  [
    'Amidships',
    0,
    30,
    [
      ['Mainmast', -3, 11, 'The mast passes through the decks to its step below.'],
      ['Upper gun deck', 4, 6.2, 'The open waist admits light from above.'],
      ['Middle gun deck', 10, 4, 'The middle row of ports is visible from the water.'],
      ['Orlop', -9, -0.65, 'The lowest continuous deck lies beneath the guns.'],
      ['Stowage', 0, -4, 'Casks were packed low to keep weight down.'],
      ['Lower gun deck', 9, 1.5, 'Gun crews lived and slept between the guns.'],
    ],
  ],
  [
    'Bow',
    17,
    31,
    [
      ['Waist', 7, 7.7, 'The gangways link the after and forward decks.'],
      ['Foremast', 21.3, 11, 'The forward square sails are carried here.'],
      ['Beakhead', 26, 8.5, 'The head projects beyond the forward bulkhead.'],
      ['Cable space', 9, -0.7, 'Heavy anchor cables were led below for stowage.'],
      ['Galley', 17, 4, 'The iron stove provided hot meals for the crew.'],
      ['Stem', 26, 1, 'The forward timbers rise from the keel.'],
    ],
  ],
]
export function atlas(app, sky, fx, getOcean) {
  const dlg = document.createElement('dialog')
  dlg.id = 'plate'
  dlg.setAttribute('aria-label', 'HMS Victory longitudinal section')
  dlg.innerHTML =
    '<header><strong>HMS Victory</strong> <span>Longitudinal section · 1805</span><button>Return to ship</button></header><nav></nav><svg aria-hidden="true"></svg><section></section><footer aria-live="polite"></footer>'
  document.body.append(dlg)
  const { camera, scene, ship, ctl } = app
  const svg = dlg.querySelector('svg'),
    group = dlg.querySelector('section'),
    note = dlg.querySelector('footer')
  let index = 0,
    focus = -1,
    restore,
    dirty = true
  function choose(i) {
    index = i
    focus = -1
    dirty = true
    for (const [k, b] of [...dlg.querySelectorAll('nav button')].entries())
      b.setAttribute('aria-pressed', String(k === i))
    group.replaceChildren()
    const list = plates[i][3]
    list.forEach(([name, , , caption], j) => {
      const b = document.createElement('button')
      b.textContent = name
      b.onclick = () => {
        focus = focus === j ? -1 : j
        dirty = true
        for (const item of group.children) item.setAttribute('aria-pressed', String(item === b))
        for (const item of group.children) item.hidden = focus >= 0 && item !== b
        note.textContent = caption + (focus >= 0 ? ' · Select again to zoom out.' : '')
      }
      b.style.left = (((j % (list.length / 2)) + 0.5) * 200) / list.length + '%'
      b.style.top = j < list.length / 2 ? '22%' : '83%'
      group.append(b)
    })
    note.textContent = 'Select a label to inspect that part of the ship.'
  }
  plates.forEach(([label], i) => {
    const btn = document.createElement('button')
    btn.textContent = label
    btn.onclick = () => choose(i)
    dlg.querySelector('nav').append(btn)
  })
  dlg.querySelector('header button').onclick = () => dlg.close()
  dlg.onclose = () => restore()
  document.getElementById('atlas').onclick = () => {
    if (app.fp.on) app.go('quarter')
    const old = camera.clone(),
      target = ctl.target.clone(),
      bg = scene.background,
      paused = app.paused,
      weather = app.w
    const objects = [fx.mesh, fx.gulls, ship.rig, ship.flags.ensign, ship.flags.admiral]
    const visible = objects.map((o) => o.visible)
    restore = () => {
      document.body.classList.remove('studying')
      app.ui.cut()
      objects.forEach((o, i) => {
        o.visible = visible[i]
      })
      scene.background = bg
      camera.copy(old)
      ctl.target.copy(target)
      ctl.enabled = true
      if (app.w !== weather) app.weather(weather)
      app.paused = paused
      app.size()
    }
    app.paused = true
    if (weather.time !== 840 || weather.cloud !== 1) app.weather({ ...weather, time: 840, cloud: 1 })
    ctl.enabled = false
    app.cut(1, 0.015, 7)
    getOcean().visible = sky.visible = true
    objects.forEach((o) => {
      o.visible = false
    })
    document.body.classList.add('studying')
    dlg.showModal()
    app.size()
    choose(0)
  }
  addEventListener('resize', () => {
    dirty = true
  })
  return {
    get section() {
      return dlg.open ? index : -1
    },
    get active() {
      return dlg.open
    },
    frame() {
      if (!dlg.open) return
      const [, x, width, list] = plates[index],
        h = innerHeight,
        w = innerWidth
      const cx = focus < 0 ? x : list[focus][1],
        cy = focus < 0 ? 3 : list[focus][2]
      const centre = new T.Vector3(cx, cy, 0).applyMatrix4(ship.root.matrixWorld)
      const span = focus >= 0 ? Math.max(10, (13 * h) / w) : Math.max((width * h) / w, index ? 38 : 39)
      camera.clearViewOffset()
      camera.fov = (360 / Math.PI) * Math.atan(span / 300)
      camera.updateProjectionMatrix()
      camera.position.set(cx, cy, 150).applyMatrix4(ship.root.matrixWorld)
      camera.up.set(0, 1, 0).applyQuaternion(ship.root.quaternion)
      camera.lookAt(centre)
      camera.updateMatrixWorld()
      if (!dirty) return
      dirty = false
      svg.innerHTML = list
        .map(([, a, b], j) => {
          if (focus >= 0 && j !== focus) return ''
          const q = new T.Vector3(a, b, 0).applyMatrix4(ship.root.matrixWorld).project(camera)
          const X = ((1 + q.x) * w) / 2,
            Y = ((1 - q.y) * h) / 2
          const u = (((j % (list.length / 2)) + 0.5) * w * 2) / list.length,
            t = j < list.length / 2
          return (
            '<path d="M' +
            u +
            ' ' +
            h * (t ? 0.22 : 0.83) +
            ' V' +
            h * (t ? 0.29 : 0.76) +
            ' L' +
            X +
            ' ' +
            Y +
            '"/><circle cx="' +
            X +
            '" cy="' +
            Y +
            '" r="3"/>'
          )
        })
        .join('')
    },
  }
}
