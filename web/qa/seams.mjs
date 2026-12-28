import { strict as assert } from 'node:assert'
import { readFile, writeFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright-core'

// Runs in a private browser page. Work in ship coordinates, ignoring camera culling.
function inspect({ mode, mm, fixture, targets = [] }) {
  const pitch = mm / 1000,
    meshes = [],
    hits = [],
    views = []
  let triangles = 0
  function add(name, p, index) {
    meshes.push({ name, p, index })
    triangles += (index?.length ?? p.length / 3) / 3
  }
  if (fixture) {
    function plate(x, end, y, h, name) {
      add(name, [x, y, 0, end, y, 0, end, y, h, x, y, h], [0, 1, 2, 0, 2, 3])
    }
    plate(0, 0.4, 0, 1, 'left')
    plate(0.4 + fixture.width, 0.99, 0, 1, 'right')
    if (fixture.taper) meshes[1].p[9] += fixture.taper
    if (fixture.floor) plate(0, 1, -fixture.floor, 1, 'back')
  } else {
    const app = mode === 'standard' ? window.victory : window.aboard
    app.renderer.setAnimationLoop(null)
    const root = app.ship?.root ?? app.scene
    if (app.ship) {
      // Force near sector indices even when the initial camera is at sea.
      const cam = app.camera.clone()
      cam.fov = 0.001
      cam.updateProjectionMatrix()
      app.ship.passage.visibility(cam, root.position.clone().set(0, 0, 0), true, () => false)
    }
    root.updateWorldMatrix(true, true)
    const inverse = root.matrixWorld.clone().invert(),
      v = root.position.clone()
    const labels = new Map(Object.entries(app.ship?.materials ?? {}).map(([k, m]) => [m, k]))
    const cache = new Map()
    root.traverse((o) => {
      if (o.userData.drawOnly) return
      if (!o.isMesh || !o.layers.mask || ['Visibility bounds', 'Sun proxy'].includes(o.name)) return
      const g = o.geometry,
        a = g.attributes.position
      if (!a || g.isInstancedBufferGeometry || o.material?.colorWrite === false) return
      if (mode === 'aboard' && !(a.array instanceof Int16Array)) return // exclude sky and ocean
      const local = inverse.clone().multiply(o.matrixWorld)
      const scale = a.array instanceof Int16Array && mode === 'aboard' ? 1 / 450 : 1
      const name =
        [o.parent?.name, o.name, labels.get(o.material) ?? o.material?.name].filter(Boolean).join('/') ||
        'mesh ' + meshes.length
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        const mat = local.clone()
        if (o.isInstancedMesh) {
          o.getMatrixAt(k, mat)
          mat.premultiply(local)
        }
        let entry = cache.get(a)
        if (!entry || !entry.mat.equals(mat)) {
          const p = new Float32Array(a.count * 3)
          for (let i = 0; i < a.count; i++)
            v.fromBufferAttribute(a, i)
              .multiplyScalar(scale)
              .applyMatrix4(mat)
              .toArray(p, i * 3)
          entry = { mat, p }
          cache.set(a, entry)
        }
        add(name + (o.isInstancedMesh ? ' #' + k : ''), entry.p, g.index?.array)
      }
    })
  }
  // Orthographic software depth pass. Clipping at the eye plane allows inspections inside enclosed decks.
  function scan(axis, sign, eye, u0, u1, v0, v1, label, tilt = 0) {
    if (!fixture) console.log('Section ' + label)
    const u = axis === 0 ? 2 : 0,
      v = axis === 1 ? 2 : 1
    const w = Math.ceil((u1 - u0) / pitch),
      h = Math.ceil((v1 - v0) / pitch)
    const z = new Float32Array(w * h).fill(-Infinity),
      ids = new Uint32Array(w * h)
    const limit = eye * sign
    for (let id = 0; id < meshes.length; id++) {
      const { p, index } = meshes[id],
        n = index?.length ?? p.length / 3
      for (let i = 0; i < n; i += 3) {
        const a = index ? index[i] * 3 : i * 3,
          b = index ? index[i + 1] * 3 : a + 3,
          c = index ? index[i + 2] * 3 : a + 6
        const A = p[a + axis] * sign,
          B = p[b + axis] * sign,
          C = p[c + axis] * sign
        if (Math.min(A, B, C) >= limit) continue
        const x = (p[a + u] - u0) / pitch,
          y = (p[a + v] - v0) / pitch
        const X = (p[b + u] - u0) / pitch,
          Y = (p[b + v] - v0) / pitch,
          S = (p[c + u] - u0) / pitch,
          T = (p[c + v] - v0) / pitch
        const l = Math.max(0, Math.ceil(Math.min(x, X, S))),
          r = Math.min(w - 1, Math.floor(Math.max(x, X, S)))
        const t = Math.max(0, Math.ceil(Math.min(y, Y, T))),
          d = Math.min(h - 1, Math.floor(Math.max(y, Y, T)))
        if (l > r || t > d) continue
        const det = (X - x) * (T - y) - (Y - y) * (S - x)
        if (Math.abs(det) < 1e-9) continue
        const da = (T - y) / det,
          db = (y - Y) / det
        for (let j = t; j <= d; j++) {
          let f = (l - x) * da - ((j - y) * (S - x)) / det,
            g = (l - x) * db + ((j - y) * (X - x)) / det
          for (let k = j * w + l, end = j * w + r; k <= end; k++, f += da, g += db) {
            if (f < -1e-7 || g < -1e-7 || f + g > 1.0000001) continue
            const q = A + (B - A) * f + (C - A) * g
            if (q < limit && q > z[k]) {
              z[k] = q
              ids[k] = id
            }
          }
        }
      }
    }
    const before = hits.length
    // Track narrow valleys with nearly level shoulders across consecutive rows or columns.
    for (const vertical of [false, true]) {
      const stride = vertical ? w : 1,
        n = vertical ? h : w,
        lines = vertical ? w : h
      let prev = []
      function finish(run) {
        if (run.count * pitch < Math.max(0.075, run.max * pitch * 2.5)) return
        const { k, q } = run.sample,
          pt = []
        pt[u] = u0 + (k % w) * pitch
        pt[v] = v0 + Math.floor(k / w) * pitch
        pt[axis] = q * sign
        const projected = pt[axis]
        if (tilt) {
          const [, y, z] = pt
          pt[1] = 0.8 * y - 0.6 * tilt * z
          pt[2] = 0.6 * tilt * y + 0.8 * z
        }
        hits.push({
          projected,
          view: label,
          xyz: pt.map((x) => +x.toFixed(4)),
          span: run.count * mm,
          width: [run.min * mm, run.max * mm],
          open: run.clear / run.count,
          depth: run.deep === Infinity ? null : Math.round(run.deep * 1000),
          parts: run.parts,
          along: tilt && !vertical ? 'YZ' : 'XYZ'[vertical ? u : v],
          score: Math.round(
            run.count * mm * (1 + run.clear / run.count) * (run.max - run.min >= 2 ? 1.5 : 1)
          ),
          pixel: k,
        })
      }
      for (let row = 0; row < lines; row++) {
        const next = []
        let cur = 0
        for (let i = 2, k = (vertical ? row : row * w) + 2 * stride; i < n - 3; i++, k += stride) {
          const q = z[k]
          if (!(q - z[k + stride] > 0.035) || Math.abs(q - z[k - stride]) > 0.012) continue
          let j = 1,
            low = Infinity
          while (j * mm <= 85 && i + j < n - 2 && z[k + j * stride] < q - 0.025) {
            low = Math.min(low, z[k + j * stride])
            j++
          }
          const b = k + j * stride
          if (
            j === 1 ||
            i + j >= n - 2 ||
            Math.abs(q - z[b]) > 0.018 ||
            Math.abs(z[b] - z[b + stride]) > 0.012 ||
            q - low < 0.055
          )
            continue
          while (cur < prev.length && prev[cur].i < i - 2) finish(prev[cur++])
          let run = prev[cur]
          if (run && Math.abs(run.i - i) <= 2 && Math.abs(run.q - q) < 0.024 && Math.abs(run.last - j) <= 3)
            cur++
          else
            run = {
              count: 0,
              min: Infinity,
              max: 0,
              deep: 0,
              clear: 0,
              parts: [meshes[ids[k]].name, meshes[ids[b]].name],
            }
          run.count++
          run.i = i
          run.last = j
          run.q = q
          if (j - 1 > run.max) run.sample = { k: k + Math.floor(j / 2) * stride, q }
          run.min = Math.min(run.min, j - 1)
          run.max = Math.max(run.max, j - 1)
          run.deep = Math.max(run.deep, q - low)
          if (low === -Infinity) run.clear++
          next.push(run)
        }
        while (cur < prev.length) finish(prev[cur++])
        prev = next
      }
      for (const run of prev) finish(run)
    }
    const group = hits.slice(before).sort((a, b) => b.score - a.score)
    views.push([label, group.length])
    // Keep depth evidence for the strongest candidates in every section.
    if (!fixture) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 144
      const ctx = canvas.getContext('2d'),
        pic = ctx.createImageData(144, 144)
      const requested = targets.filter((t) => t.view === label)
      for (const hit of requested) {
        const p = hit.xyz.slice()
        if (tilt) {
          const [, y, z] = p
          p[1] = 0.8 * y + 0.6 * tilt * z
          p[2] = 0.8 * z - 0.6 * tilt * y
        }
        hit.projected = p[axis]
        hit.pixel = Math.round((p[v] - v0) / pitch) * w + Math.round((p[u] - u0) / pitch)
        hit.current = group
          .filter((g) => g.along === hit.axis && Math.hypot(...g.xyz.map((x, i) => x - hit.xyz[i])) < 0.04)
          .map((g) => [g.width, g.depth, g.span])
      }
      for (const hit of [...group.slice(0, 32), ...requested]) {
        const x = hit.pixel % w,
          y = Math.floor(hit.pixel / w)
        for (let i = 0; i < 144 * 144; i++) {
          const a = x + (i % 144) - 72,
            b = y + Math.floor(i / 144) - 72
          const q = a < 0 || a >= w || b < 0 || b >= h ? -Infinity : z[b * w + a]
          const l = Math.max(25, Math.min(250, 185 + 340 * (q - hit.projected * sign)))
          pic.data.set(q === -Infinity ? [7, 32, 58, 255] : [l, l * 0.93, l * 0.8, 255], 4 * i)
        }
        ctx.putImageData(pic, 0, 0)
        ctx.strokeStyle = '#ff6344'
        ctx.beginPath()
        ctx.arc(72, 72, 13, 0, 7)
        ctx.stroke()
        hit.preview = canvas.toDataURL()
      }
    }
    for (const hit of group) {
      delete hit.pixel
      delete hit.projected
    }
  }
  if (fixture) scan(1, 1, 1, 0, 1, 0, 1, 'test')
  else {
    for (const [y, label] of [
      [70, 'Above'],
      [11, 'Poop'],
      [8.9, 'Weather'],
      [6.55, 'Upper'],
      [4.5, 'Middle'],
      [2.35, 'Lower'],
      [0.05, 'Orlop'],
      [-2.4, 'Hold'],
    ])
      scan(1, 1, y, -39, 51, -15, 15, label)
    scan(1, -1, -12, -39, 51, -15, 15, 'Keel')
    for (const s of [-1, 1]) {
      for (const z of [22, 4, 0])
        scan(2, s, z * s, -39, 51, -10, 18, (s > 0 ? 'Starboard' : 'Port') + ' ' + z)
      scan(0, s, 57 * s, -17, 17, -10, 18, s > 0 ? 'Bow' : 'Stern')
      scan(0, s, 0, -17, 17, -10, 18, s > 0 ? 'Looking aft' : 'Looking forward')
      scan(2, s, 24 * s, -39, 51, 18, 65, s > 0 ? 'Rig right' : 'Rig left')
    }
    // Rotate the ship about its length to catch cracks hidden behind the rails.
    const streams = new Set(meshes.map((m) => m.p))
    for (const s of [-1, 1]) {
      function rotate(direction) {
        for (const p of streams)
          for (let i = 1; i < p.length; i += 3) {
            const y = p[i],
              z = p[i + 1]
            p[i] = 0.8 * y + 0.6 * direction * z
            p[i + 1] = 0.8 * z - 0.6 * direction * y
          }
      }
      rotate(s)
      scan(
        1,
        1,
        70,
        -37,
        38,
        s > 0 ? -18 : -6,
        s > 0 ? 6 : 18,
        s > 0 ? 'Oblique starboard' : 'Oblique port',
        s
      )
      if (s === -1) rotate(-s)
    }
  }
  return {
    targets,
    mode,
    mm,
    triangles,
    meshes: meshes.length,
    views,
    hits: hits.sort((a, b) => b.score - a.score),
  }
}

for (const [width, floor, count] of [
  [0, 0, 0],
  [0.02, 0, 1],
  [0.02, 0.12, 1],
  [0.02, 0.01, 0],
  [0.18, 0, 0],
]) {
  const result = inspect({ mm: 5, fixture: { width, floor } })
  assert.equal(result.hits.length, count)
  if (count) assert.equal(result.hits[0].open, floor ? 0 : 1)
}
const wedge = inspect({ mm: 5, fixture: { width: 0.01, taper: 0.04 } })
assert.equal(wedge.hits.length, 1)
assert(wedge.hits[0].width.every((value, i) => Math.abs(value - [10, 50][i]) <= wedge.mm))
const [, , mode = 'test', out, step = '5'] = process.argv
if (mode === 'test') console.log('Seam fixtures passed')
else {
  const mm = Number(step)
  assert(
    ['standard', 'aboard'].includes(mode) && out && Number.isInteger(mm) && mm >= 3 && mm <= 10,
    'Usage: node qa/seams.mjs standard|aboard NEW_OUTPUT_PREFIX [3..10 mm] [targets.json]'
  )
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  let browser
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--disable-background-networking'],
    })
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
    page.on('console', (msg) => {
      if (msg.text().startsWith('Section ')) console.log(msg.text())
    })
    page.on('pageerror', (e) => console.error(e.message.slice(0, 200)))
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=' + mode)
    await page.locator('#go').waitFor({ timeout: 150000 })
    const result = await page.evaluate(inspect, {
      mode,
      mm,
      targets: process.argv[5] ? JSON.parse(await readFile(process.argv[5], 'utf8')) : [],
    })
    assert(result.triangles > 10000 && result.views.length === 23)
    const data = JSON.stringify(result).replaceAll('<', '\\u003c')
    for (const h of result.hits) delete h.preview
    console.log(result.triangles, result.meshes, result.views, result.hits.length)
    await writeFile(out + '.json', JSON.stringify(result, null, 2), { flag: 'wx' })
    await writeFile(out + '.html', report(data), { flag: 'wx' })
  } finally {
    await browser?.close()
    await server.close()
  }
}
function report(data) {
  return `<!doctype html><meta charset="utf-8"><title>Victory | Joint inspection</title>
<style>body{font:16px system-ui;background:#102330;color:#eee;margin:3%}article{display:flex;gap:24px;align-items:center;border-top:1px solid #456;padding:10px}img{width:184px;image-rendering:pixelated}select,input,button{padding:8px;margin:5px}small{color:#bcd}b{color:#ffc684}</style>
<h1>HMS Victory · Joint inspection</h1><p id="summary"></p>
<p>Depth sections · Light surfaces are nearer. Navy means no surface behind the slit in this direction. Red rings mark the widest sample. Check intentional joints, rails and rigging before making changes.</p>
<select id="view"><option value="">All sections</option></select><label><input type="checkbox" id="clear">Through gaps</label>
<label><input type="checkbox" id="taper">Varying width</label>
<label><input type="checkbox" id="pictures" checked>With preview</label>
<label>Minimum span (mm)<input type="number" id="span" value="75"></label>
<p id="count"></p><div id="rows"></div><button id="more">Show more</button>
<script>
const data=${data},el=id=>document.getElementById(id)
el('summary').textContent=data.mode+' · '+data.triangles.toLocaleString()+' triangles · '+data.mm+' mm sampling · '+data.hits.length+' candidate runs including repeats across views'
for(const [name,n] of data.views)el('view').add(new Option(name+' ('+n+')',name))
let limit=60
function show(){
 const hits=data.hits.filter(h=>(!el('view').value||el('view').value===h.view)&&(!el('clear').checked||h.open>0)&&(!el('taper').checked||h.width[1]-h.width[0]>=2*data.mm)&&(!el('pictures').checked||h.preview)&&h.span>=Number(el('span').value))
 el('count').textContent=hits.length+' matches'
 el('rows').replaceChildren()
 for(const h of hits.slice(0,limit)){
 const row=document.createElement('article')
 if(h.preview){const img=new Image();img.src=h.preview;row.append(img)}
 const text=document.createElement('div')
 for(const [tag,value] of [['b',h.view+' · '+h.width.join('–')+' mm wide · '+h.span+' mm along '+h.along],['p','Ship XYZ (m)   '+h.xyz.join('  /  ')],['p',h.open?Math.round(h.open*100)+'% of rows open through':'Maximum drop '+h.depth+' mm'],['small',h.parts.join(' ↔ ')]]){
 const item=document.createElement(tag);item.textContent=value;text.append(item)
 }
 row.append(text);el('rows').append(row)
 }
 el('more').hidden=limit>=hits.length
}
document.onchange=()=>{limit=60;show()}
el('more').onclick=()=>{limit+=60;show()}
show()</script>`
}
