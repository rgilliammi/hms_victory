import { setWeather, readWeather } from './settings.js'
const $ = (s) => document.querySelector(s),
  NM = { course: 'course', t: 'topsail', g: 'topgallant', r: 'royal' }
export const sailName = (n) =>
  ({
    driver: 'Driver',
    jib: 'Jib',
    flying_jib: 'Flying jib',
    fore_topmast_staysail: 'Fore topmast staysail',
  })[n] ?? ((m) => m[0][0].toUpperCase() + m[0].slice(1) + ' ' + NM[m[1]])(n.split('_'))
export const fillRange = (i) =>
  i.style.setProperty('--slider-progress', `${((i.value - i.min) / (i.max - i.min)) * 100}%`)
export class UI {
  constructor(app) {
    this.app = app
    this.sel = 'main_t'
    const S = app.sim,
      A = app
    document.querySelectorAll('input[type=range]').forEach((i) => {
      fillRange(i)
      i.addEventListener('input', () => fillRange(i))
    })
    const tabs = [...document.querySelectorAll('#tabs [aria-controls]')]
    tabs.forEach(
      (b) =>
        (b.onclick = () => {
          const open = b.getAttribute('aria-expanded') !== 'true'
          tabs.forEach((t) => {
            const on = t === b && open
            t.setAttribute('aria-expanded', on)
            $('#' + t.getAttribute('aria-controls')).hidden = !on
          })
          app.size()
        })
    )
    if (innerWidth < 900) tabs[0].click()
    // Orthographic projection of the miniature. Targets in 1200 by 880 render pixels.
    const board = $('#board')
    const profile = new Image()
    profile.alt = ''
    profile.src = new URL('./materials/profile.webp', import.meta.url).href
    board.append(profile)
    for (const [n, x, y, w, h] of [
      ['driver', 141, 522, 166, 176],
      ['mizzen_g', 265, 287, 114, 103],
      ['mizzen_t', 276, 413, 128, 145],
      ['main_r', 475, 81, 111, 94],
      ['main_g', 490, 198, 132, 137],
      ['main_t', 490, 370, 168, 190],
      ['main_course', 489, 556, 165, 155],
      ['fore_r', 781, 135, 105, 92],
      ['fore_g', 790, 243, 120, 123],
      ['fore_t', 775, 403, 119, 179],
      ['fore_course', 761, 554, 108, 123],
      ['fore_topmast_staysail', 858, 538, 80, 135],
      ['jib', 923, 436, 90, 144],
      ['flying_jib', 1014, 343, 128, 157],
    ]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.style.cssText = `left:${x / 12}%;top:${y / 8.8}%;width:${w / 12}%;height:${h / 8.8}%`
      button.title = sailName(n)
      button.setAttribute('aria-label', button.title)
      button.setAttribute('aria-pressed', String(n === this.sel))
      button.dataset.n = n
      button.onclick = () => this.pick(n)
      button.ondblclick = () => A.toggleSail(n)
      button.append(document.createElement('i'))
      board.append(button)
    }
    $('#s-set').oninput = (e) => {
      S.ship.sails[this.sel].want = e.target.value / 100
      A.snd.rope()
      this.sync()
    }
    $('#orders').onclick = (e) => {
      const o = e.target.dataset.o
      if (!o) return
      S.course(o)
      A.snd.rope()
      this.sync()
      this.say(
        {
          full: 'Make all sail',
          battle: 'Fighting sail',
          tops: 'Topsails and staysail',
          none: 'Furl everything',
        }[o]
      )
    }
    $('#c-auto').onchange = (e) => {
      S.auto = e.target.checked
    }
    for (const k of ['fore', 'main', 'mizzen'])
      $('#s-' + k).oninput = (e) => {
        S.auto = $('#c-auto').checked = false
        S.braceWant[k] = (e.target.value * Math.PI) / 180
        A.snd.creak(0.8)
      }
    $('#s-sheet').oninput = (e) => {
      S.auto = $('#c-auto').checked = false
      S.sheetWant = (e.target.value * Math.PI) / 180
      S.jibWant = Math.sign(S.sheetWant) || 1
      A.snd.creak(0.8)
    }
    $('#b-stbd').onclick = () => A.broadside(1)
    $('#b-port').onclick = () => A.broadside(-1)
    $('#b-ports').onclick = () => A.ports(!S.portsWant)
    $('#b-bell').onclick = () => A.bell()
    $('#b-cap').onclick = () => A.capstan()
    $('#b-lamps').onclick = () => {
      A.lamps = !A.lamps
      this.press('#b-lamps', A.lamps)
    }
    $('#b-flags').onclick = () => {
      const v = !A.ship.flags.ensign.visible
      A.ship.flags.ensign.visible = A.ship.flags.admiral.visible = v
      this.press('#b-flags', v)
      A.snd.rope()
    }
    $('#cutside').onchange = () => this.cut()
    $('#s-off').oninput = () => this.cut()
    $('#s-lvl').oninput = () => this.cut()
    const w = () => A.weather(readWeather())
    for (const i of ['wind', 'wdir', 'swell', 'time', 'cloud', 'sunOffset'])
      $('#s-' + i).oninput = () => {
        w()
        this.labels()
      }
    this.w = w
    document.querySelectorAll('[data-w]').forEach(
      (b) =>
        (b.onclick = () => {
          setWeather(b.dataset.w, fillRange)
          A.weather(readWeather(), true)
          this.labels()
          this.say(b.textContent)
        })
    )
    for (const [k, v] of Object.entries(A.views)) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = v.t
      b.onclick = () => A.go(k)
      $({ sea: '#v-sea', deck: '#v-deck', below: '#v-below', details: '#v-details' }[v.g]).append(b)
      v.b = b
    }
    $('#c-drift').checked = A.drift
    $('#c-drift').onchange = (e) => {
      A.drift = e.target.checked
    }
    $('#s-vol').oninput = (e) => {
      A.snd.volume(e.target.value / 100)
      $('#v-vol').textContent = e.target.value + '%'
    }
    $('#s-q').onchange = (e) => A.quality(+e.target.value)
    $('#b-mute').onclick = () => {
      const m = A.snd.on
      m ? A.snd.stop() : A.snd.start()
      $('#b-mute').setAttribute('aria-pressed', m)
    }
    $('#b-hide').onclick = () => {
      $('#ui').hidden = true
      app.size()
      $('#b-show').hidden = false
      $('#b-show').focus()
    }
    $('#b-show').onclick = () => {
      $('#ui').hidden = false
      app.size()
      $('#b-show').hidden = true
      $('#b-hide').focus()
    }
    $('#b-steady').onclick = () => {
      S.helmsman = !S.helmsman
      S.hold = S.yaw
      this.steady()
    }
    $('#b-mid').onclick = () => {
      S.helmsman = false
      S.wheel = 0
      this.steady()
    }
    // wheel
    const wh = $('#wheel')
    let sp = ''
    for (let i = 0; i < 10; i++)
      sp += `<g transform="rotate(${i * 36})"><rect x="-3.6" y="-74" width="7.2" height="62" fill="#5a2a14"/><path d="M-4-74h8l2-9-3-9 2-9q-5-6-10 0l2 9-3 9z" fill="${i ? '#7b3b1d' : '#d6a24a'}"/></g>`
    wh.innerHTML = `<g id="wg"><circle r="66" fill="none" stroke="#3a180b" stroke-width="17"/><circle r="66" fill="none" stroke="#83401f" stroke-width="12"/><circle r="66" fill="none" stroke="#d6a24a" stroke-width="1.6"/>${sp}<circle r="17" fill="#5a2a14" stroke="#d6a24a" stroke-width="3"/><circle r="5" fill="#d6a24a"/></g>`
    let last = null
    const ang = (e) => {
      const r = wh.getBoundingClientRect()
      return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2)
    }
    wh.onpointerdown = (e) => {
      wh.setPointerCapture(e.pointerId)
      last = ang(e)
      S.helmsman = false
      this.steady()
    }
    wh.onpointermove = (e) => {
      if (last === null) return
      const a = ang(e)
      let d = a - last
      d = Math.atan2(Math.sin(d), Math.cos(d))
      last = a
      A.turn(d / (Math.PI * 2.2))
    }
    wh.onpointerup = wh.onpointercancel = () => {
      last = null
    }
    wh.onkeydown = (e) => {
      const k = { ArrowLeft: -0.08, ArrowDown: -0.08, ArrowRight: 0.08, ArrowUp: 0.08 }[e.key]
      if (k) {
        e.preventDefault()
        A.turn(k)
      } else if (e.key === 'Home') {
        S.helmsman = false
        S.wheel = 0
        this.steady()
      }
    }
    $('#dial').innerHTML =
      `<svg viewBox="-70 -70 140 140"><circle r="64" fill="rgb(11 22 29/.8)" stroke="#d6be8f" stroke-opacity=".4"/>${Array.from({ length: 32 }, (_, i) => `<path d="M0-${i % 4 ? 60 : 56}V-64" transform="rotate(${i * 11.25})" stroke="#b9b5a5" stroke-width="${i % 8 ? 1 : 2}"/>`).join('')}<g id="true-north"><path d="M-5 -55L0 -65L5 -55Z" fill="#ff9471"/><text y="-46" text-anchor="middle" fill="white" font-size="12">N</text></g><path d="M0-46Q13-30 12 0L10 38H-10L-12 0Q-13-30 0-46z" fill="#241a10" stroke="#9a6a28" stroke-width="2"/>${[
        ['fore', -26],
        ['main', 0],
        ['mizzen', 24],
      ]
        .map(
          ([k, y]) =>
            `<path id="dy-${k}" d="M-19 0Q0 0 19 0" transform="translate(0 ${y})" stroke="#e9dfc6" stroke-width="3" fill="none"/>`
        )
        .join(
          ''
        )}<path id="dy-boom" d="M0 0V17" transform="translate(0 24)" stroke="#e9dfc6" stroke-width="2.5"/><g id="dw"><path d="M0-63L-6-50H-2V-38H2V-50H6z" transform="rotate(180 0 -50)" fill="#6fc0c4"/></g></svg>`
    this.labels()
    this.sync()
    this.cut()
  }
  press(q, v) {
    $(q).setAttribute('aria-pressed', !!v)
  }
  steady() {
    this.press('#b-steady', this.app.sim.helmsman)
  }
  pick(n) {
    this.sel = n
    document
      .querySelectorAll('#board button')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.n === n))
    this.sync()
  }
  sync() {
    const s = this.app.sim.ship.sails[this.sel],
      v = Math.round(s.want * 100),
      i = $('#s-set')
    $('#n-set').textContent = sailName(this.sel)
    i.value = v
    fillRange(i)
    $('#v-set').textContent = v > 97 ? 'Set' : v < 3 ? 'Furled' : v + '%'
    i.setAttribute('aria-valuetext', $('#v-set').textContent)
  }
  labels() {
    const q = (v) => $('#s-' + v).value,
      P = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
    $('#v-wind').textContent = q('wind') + ' kn'
    $('#v-sunOffset').textContent = q('sunOffset') + '\u00b0'
    $('#v-wdir').textContent = P[Math.round(q('wdir') / 22.5) % 16]
    $('#v-swell').textContent = ((q('swell') / 10) * 0.95).toFixed(1) + ' m'
    $('#v-time').textContent =
      String((q('time') / 60) | 0).padStart(2, '0') + ':' + String(q('time') % 60).padStart(2, '0')
    $('#v-cloud').textContent = q('cloud') < 4 ? 'Clear' : q('cloud') < 13 ? 'Scattered' : 'Heavy'
  }
  cut() {
    const c = +document.querySelector('[name=cut]:checked').value,
      o = +$('#s-off').value / 10,
      l = +$('#s-lvl').value,
      N = [
        'Hold',
        'Orlop',
        'Lower gun deck',
        'Middle gun deck',
        'Upper gun deck',
        'Quarterdeck',
        'Poop',
        'All in place',
      ]
    $('#v-off').textContent = o < 0.3 ? 'Centreline' : o.toFixed(1) + ' m out'
    $('#v-lvl').textContent = N[l]
    this.app.cut(c, o, l)
  }
  say(t) {
    const e = $('#say')
    e.textContent = t
    e.classList.add('on')
    clearTimeout(this.st)
    this.st = setTimeout(() => e.classList.remove('on'), 2600)
  }
  hint(t) {
    const e = $('#hint')
    e.textContent = t
    e.classList.remove('off')
    clearTimeout(this.ht)
    this.ht = setTimeout(() => e.classList.add('off'), 11000)
  }
  tip(t, x, y) {
    const e = $('#tip')
    if (t) {
      e.textContent = t
      e.style.left = Math.min(x + 16, innerWidth - 250) + 'px'
      e.style.top = y + 16 + 'px'
    }
    e.classList.toggle('on', !!t)
  }
  frame() {
    const S = this.app.sim,
      D = 180 / Math.PI,
      T = (q, t) => {
        const e = $(q)
        if (e.textContent !== t) e.textContent = t
      }
    T('#o-spd', Math.abs(S.u / 0.5144).toFixed(1) + ' kn')
    $('#true-north').setAttribute('transform', 'rotate(' + (S.yaw * D - 77) + ')')
    T('#o-hdg', String(((Math.round(77 - S.yaw * D) % 360) + 360) % 360).padStart(3, '0') + '°')
    T('#o-wnd', Math.round(S.windKn * S.gust) + ' kn')
    T('#o-heel', Math.abs(S.roll * D).toFixed(0) + '°')
    const r = Math.round(S.rudder * D),
      rt = Math.abs(r) < 1 ? 'Rudder midships' : `Rudder ${Math.abs(r)}° ${r > 0 ? 'starboard' : 'port'}`
    T('#o-rud', rt)
    $('#wg').setAttribute('transform', `rotate(${S.wheel * 396})`)
    const w = $('#wheel')
    if (w.getAttribute('aria-valuenow') !== String(r)) {
      w.setAttribute('aria-valuenow', r)
      w.setAttribute('aria-valuetext', rt.replace('Rudder ', ''))
    }
    for (const [k, y] of [
      ['fore', -26],
      ['main', 0],
      ['mizzen', 24],
    ]) {
      $('#dy-' + k).setAttribute('transform', `translate(0 ${y}) rotate(${S.brace[k] * D})`)
      const i = $('#s-' + k),
        v = Math.round((S.auto ? S.brace : S.braceWant)[k] * D)
      if (S.auto) {
        i.value = v
        fillRange(i)
      }
      T('#v-' + k, Math.abs(v) < 2 ? 'Square' : `${Math.abs(v)}° ${v > 0 ? 'to starboard' : 'to port'}`)
    }
    $('#dy-boom').setAttribute('transform', `translate(0 24) rotate(${-S.sheet * D})`)
    const i = $('#s-sheet'),
      v = Math.round((S.auto ? S.sheet : S.sheetWant) * D)
    if (S.auto) {
      i.value = v
      fillRange(i)
    }
    T('#v-sheet', `${Math.abs(v)}° ${v > 0 ? 'to starboard' : 'to port'}`)
    this.rg ??= [...document.querySelectorAll('.ctl input[type=range]')].map((i) => [
      i,
      i.closest('.ctl').querySelector('output'),
    ])
    for (const [i, o] of this.rg)
      if (i.getAttribute('aria-valuetext') !== o.textContent) i.setAttribute('aria-valuetext', o.textContent)
    $('#dw').setAttribute('transform', `rotate(${S.trueA * D + 180})`)
    document
      .querySelectorAll('#board button')
      .forEach((b) => b.style.setProperty('--set', Math.max(0.08, S.ship.sails[b.dataset.n].set)))
  }
}
