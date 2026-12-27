// Run from web with a fresh output folder outside the checkout.
// node qa/underway.mjs <folder> [--tow | --relief] [--quick | --profile | --sea | --flood [--film] | --crossing] [--heavy]
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out = process.argv[2]
assert(out && !out.startsWith('--'), 'Provide a new capture folder')
const tow = process.argv.includes('--tow')
const relief = tow || process.argv.includes('--relief')
const quick = process.argv.includes('--quick')
const shots = [
  ['01-Broadside', [-7, 29, 136], [-7, 23, 0], 36],
  ['02-Overhead', [-22, 245, 0.05], [-22, 0, 0], 27],
  ['03-Bow', [43, 9, 15], [24, 1, 1.8], 40],
  ['04-Quarter', [-120, 88, 99], [-18, 19, 0], 40],
  ['05-Astern', [-107, 48, 0], [-44, 1, 0], 45],
  ['06-Waterline', [24, 3, -53], [5, 2, 0], 37],
  ['07-Stern', [-50, 12, -19], [-29, 1, -2], 40],
  ['08-Track', [-16, 49, 93], [-16, 1, 0], 34],
  ['09-Bow-high', [41, 25, 22], [22, 0, 6], 37],
]
const heavy = process.argv.includes('--heavy')
const weather = { wind: heavy ? 29 : 19, dir: 295, swell: heavy ? 2.1 : 0.68, time: 855, cloud: 0.63 }
const time = tow ? 1 : 45.2944
const views = shots.map(([name, pos, target, fov]) => ({ name, pos, target, fov, time }))
for (let i = 1; i <= 3; i++)
  for (const k of [2, 6])
    views.push({
      ...views[k],
      time: time + i * 1.2,
      name: views.length + 1 + '-' + (k === 2 ? 'Bow' : 'Stern') + '-' + i,
    })
fs.mkdirSync(out)
const server = await createServer({
  server: { host: '127.0.0.1', watch: null },
  plugins: [
    {
      name: 'freeze-initial-frame',
      enforce: 'pre',
      transform(code, id) {
        if (tow && id.endsWith('/src/ocean.js')) {
          code = code
            .replace('  spectrum()', '  spectrum();h0A.fill(0)')
            .replace('const curl = smoothstep(-0.48', 'const curl = float(0).mul(smoothstep(-0.48')
            .replace('.mul(load)', '.mul(load))')
        }
        if (tow && id.endsWith('/src/main.js')) {
          code = code
            .replace(
              'sim.pose(run)',
              'sim.t=1;sim.u=6.5*.514444;sim.yaw=0;ship.root.position.set(0,0,0);ship.root.rotation.set(0,0,0);ship.root.updateMatrixWorld(true);sim.pose(run)'
            )
            .replace('W.localWater.value = app.q > 0 ? 1 : 0', 'W.localWater.value=0; W.foamAmt.value=0')
            .replace('fx.update(run, camera.position, ship.root.position)', 'fx.mesh.visible=false')
        }
        if (id.endsWith('/src/dispersive.js')) {
          assert(code.includes('renderer.compute(passes)'))
          return code.replace(
            'renderer.compute(passes)',
            'renderer.compute(passes); window.transientRead=()=>renderer.getArrayBufferAsync(src.value)'
          )
        }
        // Isolate surface relief from white coverage and particles.
        if (relief && id.endsWith('/src/ocean.js')) {
          assert(code.includes('cov = broken'))
          code = code
            .replace(/cov = broken[\s\S]*?(?=bub = clamp)/, 'cov = float(0),\n')
            .replace(
              'o.add(o.breakers, o.mist)',
              'o.add(o.breakers, o.mist);o.breakers.layers.disableAll();o.mist.layers.disableAll()'
            )
        }
        // Expose the active ping-pong buffer only inside the capture harness.
        if (id.endsWith('/src/fluid.js')) {
          assert(code.includes('sample(p) {'))
          return code.replace(
            'sample(p) {',
            'read: r => r.getArrayBufferAsync(buffers[tick & 1].value), sample(p) {'
          )
        }
        if (id.endsWith('/src/ocean.js') && process.argv.includes('--flood'))
          code += `
window.shellTest=async r=>{
 const rows=instancedArray(256*64,'vec4')
 const kernel=Fn(()=>{
 const x=float(instanceIndex.mod(256)).add(.5).mul(.25).sub(33),y=float(instanceIndex.div(256)).add(.5).mul(.3125).sub(8)
 const b=halfB(x,y),test=z=>oceanInside(vec3(x,y,z)).select(1,0)
 rows.element(instanceIndex).assign(vec4(b,test(b.sub(.1).max(0)),test(b.sub(.1).max(0).negate()),test(b.add(1))))
 })().compute(256*64)
 r.compute(kernel)
 const data=new Float32Array(await r.getArrayBufferAsync(rows.value))
 let probes=0, leaks=0, ends=0, exteriorMasked=0
 for(let i=0;i<data.length;i+=4){
 const x=(i/4%256+.5)*.25-33,y=(Math.floor(i/1024)+.5)*.3125-8
 if(data[i]>.2 && y<6){
 probes+=2
 if(x<=-29.5||x>=27.7) ends+=2
 leaks+=2-data[i+1]-data[i+2]
 exteriorMasked+=data[i+3]
 }}
 return {probes,leaks,ends,exteriorMasked}
}
`
        if (id.endsWith('/src/main.js') && process.argv.includes('--flood')) {
          code = code
            .replace(
              'sim.pose(run)',
              `sim.pose(run)
        if(window.draft!==undefined){ship.root.position.y=-window.draft;ship.root.rotation.set(0,0,0);ship.root.updateMatrixWorld(true)}`
            )
            .replace(
              'plate.frame()',
              `if(window.qaEye){const [from,to]=window.qaEye; camera.position.copy(V(...from).applyMatrix4(ship.root.matrixWorld));camera.up.set(0,1,0).applyQuaternion(ship.root.quaternion);camera.lookAt(V(...to).applyMatrix4(ship.root.matrixWorld))} plate.frame()`
            )
        }
        if (id.endsWith('/src/ocean.js') && process.argv.includes('--crossing')) {
          assert(code.includes('const displaced = sampleSea(base, sp).toVar()'))
          code = code.replace(
            'const displaced = sampleSea(base, sp).toVar()',
            `  // QA only. Invert horizontal FFT and local pressure displacement at the
  // camera, including the short bands omitted from the motion model.
  const eye = uniform(new THREE.Vector3())
  const sample = instancedArray(1,'vec4')
  const measure = Fn(()=>{
    const p=eye.xz.toVar()
    for(let i=0;i<3;i++){
      const wave=sampleSea(p,float(.06)).toVar()
      p.assign(eye.xz.sub(wave.xz))
    }
    const d=sampleSea(p,float(.06)).toVar()
    sample.element(instanceIndex).assign(vec4(eye.y.sub(d.y), length(p.add(d.xz).sub(eye.xz)),eye.y,d.y))
  })().compute(1)
  window.clearance=async (app)=>{
    eye.value.copy(app.camera.position)
    app.renderer.compute(measure)
    return [...new Float32Array(await app.renderer.getArrayBufferAsync(sample.value))]
  }
  const displaced = sampleSea(base, sp).toVar()`
          )
        }
        if (id.endsWith('/src/ocean.js')) {
          assert(code.includes('    step(renderer, ship, dt) {'))
          code = code.replace(
            '    step(renderer, ship, dt) {',
            '    readAge:r=>r.getArrayBufferAsync((tick&1?b:a).value), step(renderer, ship, dt) {'
          )
          return (
            code +
            '\nwindow.readAge=r=>farWake.readAge(r)\n' +
            '\nwindow.submerged = () => W.submerged.value\nwindow.readFlow = r => patch.read(r)\n'
          )
        }
        if (id.endsWith('/src/main.js')) {
          assert(code.includes('paused: false'))
          return code.replace('paused: false', 'paused: true')
        }
      },
    },
  ],
})
await server.listen()
let browser
const errors = []
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('WGSL')) errors.push(m.text().slice(0, 400))
  })
  page.on('pageerror', (e) => {
    if (!errors.length) console.error(e.stack)
    errors.push(e.message.slice(0, 400))
  })
  page.setDefaultTimeout(120000)
  await page.addInitScript(() => {
    let seed = 7
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?render=standard')
  await page.click('#go')
  if (process.argv.includes('--profile')) {
    const [cameraName, pos, target] = shots[heavy ? 2 : 6]
    const adapter = await page.evaluate(
      ({ w, pos, target }) => {
        const a = window.victory
        a.weather(w)
        a.drift = false
        a.fixed = 0.05
        a.quality(2)
        a.metrics.profile = true
        a.camera.position.fromArray(pos).add(a.ship.root.position)
        a.ctl.target.fromArray(target).add(a.ship.root.position)
        a.paused = false
        return a.renderer.backend.device.adapterInfo?.architecture
      },
      { w: weather, pos, target }
    )
    await page.waitForTimeout(7000)
    const runs = []
    for (let i = 0; i < 3; i++) {
      const run = await page.evaluate(async () => {
        const a = window.victory,
          m = a.metrics
        const start = performance.now(),
          cpu = [],
          gpu = [],
          frame = []
        let t = start,
          n = m.samples
        while (t - start < 30000) {
          await new Promise(requestAnimationFrame)
          const now = performance.now()
          frame.push(now - t)
          t = now
          cpu.push(m.cpu)
          if (n !== m.samples) {
            gpu.push(m.gpu)
            n = m.samples
          }
        }
        function stats(arr) {
          arr.sort((a, b) => a - b)
          return {
            count: arr.length,
            p50: arr[Math.floor(arr.length * 0.5)],
            p95: arr[Math.floor(arr.length * 0.95)],
          }
        }
        return { frame: stats(frame), cpu: stats(cpu), gpu: stats(gpu), calls: a.renderer.info.render.calls }
      })
      // A lost device can produce deceptively fast empty frames.
      // Reject the study before publishing its timing file.
      assert.deepEqual(errors, [])
      assert.ok(run.gpu.count > 0, 'No GPU timing samples')
      console.log(run)
      runs.push(run)
    }
    fs.writeFileSync(
      out + '/profile.json',
      JSON.stringify({ adapter, cameraName, pos, target, weather, runs }, null, 2)
    )
  } else if (process.argv.includes('--flood')) {
    const shell = await page.evaluate(async () => {
      const a = window.victory
      await a.renderer.setAnimationLoop(null)
      a.fixed = 0.05
      a.drift = false
      a.paused = false
      a.quality(2)
      a.weather({ wind: 2, dir: 295, swell: 0.01, time: 855, cloud: 0.63 })
      a.go('lgd')
      window.draft = 2.06
      return window.shellTest(a.renderer)
    })
    console.log(shell)
    await page.waitForTimeout(200)
    const stats = {}
    for (const [name, port, frames, draft, eye] of [
      [
        'closed',
        0,
        9,
        2.06,
        [
          [-2, 2.1, 3],
          [0, 1, 7.8],
        ],
      ],
      [
        'hold',
        0,
        4,
        2.06,
        [
          [16, -4, 1],
          [25, -2, 1],
        ],
      ],
      [
        'open',
        1,
        19,
        2.06,
        [
          [-2, 2.1, 3],
          [0, 1, 7.8],
        ],
      ],
      [
        'detail',
        1,
        3,
        2.06,
        [
          [1.1, 1.78, 5.35],
          [-0.4, 1.25, 7.5],
        ],
      ],
      [
        'wash',
        1,
        9,
        2.06,
        [
          [3, 1.7, 2],
          [-4, 1, 6.6],
        ],
      ],
      [
        'drain',
        0,
        44,
        0,
        [
          [-2, 2.1, 3],
          [0, 1, 7.8],
        ],
      ],
      [
        'bows',
        0,
        6,
        0,
        [
          [17, 1.89, 3.26],
          [25, 1.3, 3.9],
        ],
      ],
      [
        'aft',
        0,
        6,
        0,
        [
          [-17, 2, 1],
          [-26, 1, 2],
        ],
      ],
      [
        'gale',
        1,
        96,
        undefined,
        [
          [39, 7, 13],
          [24, 1, 2],
        ],
      ],
      [
        'crest',
        1,
        34,
        undefined,
        [
          [34, 5, -12],
          [23, 2, -2],
        ],
      ],
    ]) {
      const { image, ...s } = await page.evaluate(
        ([port, frames, draft, eye]) => {
          const a = window.victory
          if (draft == null && window.draft != null) {
            a.go('gangway')
            a.weather({ wind: 38, dir: 295, swell: 2.65, time: 830, cloud: 2 })
          }
          window.draft = draft ?? undefined
          window.qaEye = eye
          a.sim.flood.secure = () => false // deliberately hold lids for the immersion fixture
          a.sim.ports = a.sim.portsWant = port
          for (let j = 0; j < frames; j++) a.frame()
          const { entered, drained, bilge, pumped, onDeck, list, sink } = a.sim.flood
          return {
            entered,
            drained,
            bilge,
            pumped,
            onDeck,
            list,
            sink,
            image: a.renderer.domElement.toDataURL('image/jpeg', 0.95),
          }
        },
        [port, frames, draft, eye]
      )
      fs.writeFileSync(out + '/' + name + '.jpg', Buffer.from(image.split(',')[1], 'base64'))
      stats[name] = s
      console.log(name, s.entered, s.onDeck)
    }
    if (process.argv.includes('--film')) {
      // A slow, prescribed immersion separates lid state from pitching.
      // Release the hull before filming the gale with the live solver.
      const trace = []
      for (let frame = 0; frame < 240; frame++) {
        const { jpg, ...data } = await page.evaluate((i) => {
          const a = window.victory
          if (i === 0) {
            a.go('lgd')
            a.weather({ wind: 2, dir: 295, swell: 0.01, time: 855, cloud: 0.63 })
            a.sim.ports = a.sim.portsWant = 0
            window.draft = 2.06
            window.qaEye = [
              [-1.53, 1.98, 4.6],
              [-0.18, 1.32, 7.74],
            ]
            for (let n = 0; n < 12; n++) a.frame()
          }
          if (i === 14) a.sim.portsWant = 1
          if (i >= 45 && i < 95) window.draft = 1.03 * (1 + Math.cos((Math.PI * (i - 45)) / 50))
          if (i === 63) a.sim.portsWant = 0
          if (i === 100) {
            window.draft = undefined
            a.go('gangway')
            a.sim.portsWant = 1
            a.weather({ wind: 38, dir: 295, swell: 2.65, time: 830, cloud: 2 })
            window.qaEye = [
              [34, 5, -12],
              [23, 2, -2],
            ]
            for (let n = 0; n < 32; n++) a.frame()
          }
          a.frame()
          const { entered, onDeck, drained } = a.sim.flood
          return { entered, onDeck, drained, jpg: a.renderer.domElement.toDataURL('image/jpeg', 0.94) }
        }, frame)
        fs.writeFileSync(
          out + '/f' + String(frame).padStart(3, '0') + '.jpg',
          Buffer.from(jpg.split(',')[1], 'base64')
        )
        trace.push(data)
      }
      fs.writeFileSync(out + '/trace.json', JSON.stringify(trace))
    }
    fs.writeFileSync(out + '/audit.json', JSON.stringify({ shell, stats }, null, 2))
    assert(shell.probes > 10000 && shell.leaks === 0 && shell.exteriorMasked === 0)
    assert.equal(stats.hold.entered, 0)
    assert(
      stats.open.entered > 0 &&
        stats.drain.entered === stats.wash.entered &&
        stats.drain.onDeck < stats.wash.onDeck
    )
  } else if (process.argv.includes('--crossing')) {
    const trace = await page.evaluate(async () => {
      const a = window.victory
      a.drift = false
      a.quality(2)
      await a.renderer.setAnimationLoop(null)
      a.weather({ wind: 22, dir: 295, swell: 1.3, time: 1019, cloud: 0.63 })
      a.fixed = 0.1
      a.paused = false
      return []
    })
    await page.waitForTimeout(200)
    // Enter the same gale ten seconds into the 24 fps sea-trial film.
    for (const [steps, dt] of [
      [141, 0.1],
      [240, 1 / 24],
    ]) {
      for (let i = 0; i < steps; i += 10)
        await page.evaluate(
          ([dt, n]) => {
            const a = window.victory
            a.fixed = dt
            for (let j = 0; j < n; j++) a.frame()
          },
          [dt, Math.min(10, steps - i)]
        )
    }
    await page.evaluate(() => {
      const a = window.victory
      a.weather({ wind: 38, dir: 295, swell: 2.65, time: 830, cloud: 2 })
      a.go('gangway')
      a.fp.x = -0.22
    })
    await page.waitForTimeout(200)
    for (let i = 0; i < 120; i++) {
      const row = await page.evaluate(async (i) => {
        const a = window.victory
        a.fp.y = -1.1 - i * 0.01
        a.frame()
        const [gap, residual, eye, water] = await window.clearance(a)
        return {
          time: 10 + i / 24,
          gap,
          residual,
          eye,
          water,
          under: window.submerged(),
          roll: a.sim.roll,
          pitch: a.sim.pitch,
        }
      }, i)
      trace.push(row)
    }
    fs.writeFileSync(out + '/clearance.json', JSON.stringify(trace, null, 2))
    const min = Math.min(...trace.map((x) => x.gap))
    console.log('Minimum rendered gangway eye clearance (m)', min)
    assert.ok(
      min > 0.2 && trace.every((x) => x.residual < 0.2 && x.under === 0),
      'A wave reached the gangway camera'
    )
  } else if (process.argv.includes('--sea')) {
    // Match the same fixed-step voyage from both sides of the waterline.
    const route = [
      ['day', 855, 19, 0.68, 0.63],
      ['sun', 1019, 18, 0.88, 0.62],
      ['gale', 820, 38, 2.65, 2],
    ]
    const records = []
    await page.evaluate(async (w) => {
      const a = window.victory
      a.drift = false
      a.quality(2)
      a.weather(w)
      a.fixed = 0.1
      await a.renderer.setAnimationLoop(null)
      a.paused = false
    }, weather)
    await page.waitForTimeout(220)
    // Keep the browser responsive while the ship accelerates.
    for (let i = 0; i < 28; i++)
      await page.evaluate(() => {
        for (let j = 0; j < 10; j++) window.victory.frame()
      })
    await page.evaluate(() => window.victory.frame())
    for (const [label, time, wind, swell, cloud] of route) {
      const w = { wind, dir: 295, swell, cloud, time }
      await page.evaluate((w) => window.victory.weather(w), w)
      await page.waitForTimeout(220)
      for (const shot of [
        ['bow', null, 80],
        ['qd', [-0.3, -0.11], 10],
        ['fcsle', [0.5, -0.08], 6],
        ['gangway', [-1.81, -0.16], 12],
        ['headwork', null, 16],
        ['stern', null, 12],
        ['dive', null, 8],
      ]) {
        const { image, ...state } = await page.evaluate(([name, angles, count]) => {
          const a = window.victory
          a.go(name)
          a.paused = name === 'dive'
          if (name === 'bow') {
            const o = a.ship.root.position
            a.camera.position.set(104, 9, 30).add(o)
            a.ctl.target.set(3, 19, 0).add(o)
            a.camera.fov = 48
            a.camera.updateProjectionMatrix()
            a.ctl.update()
          }
          if (angles) [a.fp.y, a.fp.x] = angles
          for (let i = 0; i < count; i++) a.frame()
          const canvas = document.createElement('canvas')
          canvas.width = 1280
          canvas.height = 720
          canvas.getContext('2d').drawImage(a.renderer.domElement, 0, 0, 1280, 720)
          return {
            name,
            deck: a.fp.on,
            mist: a.scene.getObjectByName('Spindrift')?.visible,
            under: window.submerged(),
            height: a.camera.position.y,
            roll: a.sim.roll,
            pitch: a.sim.pitch,
            t: a.sim.t,
            image: canvas.toDataURL('image/jpeg', 0.94).split(',')[1],
          }
        }, shot)
        assert.equal(state.deck, Boolean(shot[1]))
        assert(Number.isFinite(state.roll + state.pitch + state.height))
        if (state.name === 'dive') {
          assert(state.height < 0 && state.under > 0.5)
          assert.equal(state.mist, false)
        } else assert.equal(state.under, 0)
        if (state.name === 'gangway') assert.equal(state.mist, wind > 18)
        fs.writeFileSync(out + '/' + label + '-' + state.name + '.jpg', Buffer.from(image, 'base64'))
        records.push({ ...state, weather: w })
      }
      console.log(label, records.length)
    }
    fs.writeFileSync(out + '/route.json', JSON.stringify(records, null, 2))
  } else {
    const device = await page.evaluate(async (w) => {
      const a = window.victory
      a.weather(w)
      a.drift = false
      a.fixed = 0.1
      a.quality(2)
      await new Promise((r) => setTimeout(r, 200))
      return a.renderer.backend.device.adapterInfo?.architecture
    }, weather)
    const records = []
    for (const v of views) {
      if (tow && +v.name.slice(0, 2) > 9) continue
      if (heavy && !v.name.includes('Bow')) continue
      if (quick && !/^(01|02|03|07)/.test(v.name)) continue
      const actual = await page.evaluate(async (v) => {
        const a = window.victory
        if (a.sim.t < v.time - 1e-6) {
          a.paused = false
          await new Promise((resolve) => {
            function check() {
              if (a.sim.t >= v.time - 1e-6) {
                a.paused = true
                resolve()
                return
              }
              a.fixed = Math.min(0.1, v.time - a.sim.t)
              requestAnimationFrame(check)
            }
            check()
          })
        }
        a.ctl.maxDistance = 500
        a.ctl.minPolarAngle = 0
        const o = a.ship.root.position.clone()
        o.y = 0
        a.camera.fov = v.fov
        a.camera.updateProjectionMatrix()
        a.camera.position.fromArray(v.pos).add(o)
        a.ctl.target.fromArray(v.target).add(o)
        a.ctl.update()
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
        document.querySelector('#photoOpen').click()
        const form = document.querySelector('#photo form')
        form.elements.edge.value = '2560'
        form.elements.samples.value = '8'
        return {
          time: a.sim.t,
          spill: a.scene.getObjectByName('Bow spill')?.visible,
          knots: a.sim.u / 0.5144,
          yaw: a.sim.yaw,
          exposure: a.renderer.toneMappingExposure,
        }
      }, v)
      assert(Math.abs(actual.time - v.time) < 1e-5)
      if (/^\d+-Bow/.test(v.name)) assert.equal(actual.spill, true, 'Missing bow breaker')
      if (v.name === '02-Overhead') assert.equal(actual.spill, false, 'Distant breaker still drawn')
      if (!tow && ['01-Broadside', '07-Stern', '11-Stern-1'].includes(v.name)) {
        actual.flow = await page.evaluate(async () => {
          const buf = await window.readFlow(window.victory.renderer)
          const f = new Float32Array(buf)
          let height = 0,
            speed = 0,
            shear = 0,
            energy = 0
          for (let i = 0; i < f.length; i += 4) {
            const v = Math.hypot(f[i + 1], f[i + 2])
            height = Math.max(height, Math.abs(f[i]))
            speed = Math.max(speed, v)
            shear = Math.max(shear, f[i + 3])
            energy += v * v
          }
          return { height, speed, shear, energy }
        })
        actual.transient = await page.evaluate(async () => {
          const modes = new Float32Array(await window.transientRead())
          let peak = 0,
            energy = 0,
            imaginary = 0
          for (let i = 0; i < modes.length; i += 4) {
            peak = Math.max(peak, Math.abs(modes[i]))
            energy += modes[i] ** 2
            imaginary = Math.max(imaginary, Math.abs(modes[i + 1]))
          }
          return { peak, energy, imaginary }
        })
        console.log(v.name, actual.transient)
        assert(
          actual.transient.energy > 1e-8 && actual.transient.peak < 2 && actual.transient.imaginary < 0.003
        )
        const { height, speed, shear, energy } = actual.flow
        assert(
          height > 0.01 &&
            height < 0.53 &&
            speed > 0.05 &&
            speed < 2.4 &&
            shear > 0 &&
            shear <= 1 &&
            energy > 0
        )
        if (v.name === '07-Stern')
          assert.deepEqual(actual.flow, records[0].flow, 'Paused fluid changed with camera')
        if (v.name === '11-Stern-1') assert.notEqual(energy, records[0].flow.energy, 'Frozen fluid')
      }
      const d = page.waitForEvent('download')
      await page.evaluate(() => document.querySelector('#exportPhoto').click())
      await (await d).saveAs(out + '/' + v.name + '.png')
      // Compare the distant track with open water on either side. A
      // bright stern can still hide an absent or over-wide trail.
      if (!relief && v.name === '02-Overhead') {
        // The far wake stores the air fraction and its age moment. Check
        // that old water survives and fresh injection still resets its age.
        actual.air = await page.evaluate(async () => {
          const a = new Float32Array(await window.readAge(window.victory.renderer))
          let fresh = 0,
            old = 0,
            invalid = 0
          const stride = a.length / (512 * 512)
          for (let i = 0; i < a.length; i += stride) {
            const air = a[i + 1],
              moment = a[i + 2]
            if (
              !Number.isFinite(air + moment) ||
              air < 0 ||
              air > 1.001 ||
              moment < 0 ||
              moment > air * 46 + 0.001
            )
              invalid++
            if (air > 0.04) {
              if (moment < air * 3) fresh++
              if (moment > air * 15) old++
            }
          }
          return { fresh, old, invalid, stride }
        })
        console.log('Foam age', actual.air)
        assert(actual.air.invalid === 0 && actual.air.fresh > 10 && actual.air.old > 10)
        const trail = await page.evaluate(async () => {
          const image = new Image()
          image.src = document.querySelector('#photoDownload').href
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = 720
          canvas.height = 405
          const ctx = canvas.getContext('2d')
          ctx.drawImage(image, 0, 0, 720, 405)
          const pixels = ctx.getImageData(0, 0, 720, 405).data
          const band = (offset) => {
            let total = 0
            for (let x = 55; x < 195; x++)
              for (let j = -12; j <= 12; j++) {
                const y = Math.round(154 + 0.19 * x) + j + offset
                const i = 4 * (y * 720 + x)
                total += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
              }
            return total / 3500
          }
          return { center: band(0), port: band(-40), starboard: band(40) }
        })
        actual.trail = trail
        console.log('Distant wake', trail)
        assert(
          trail.center > Math.max(trail.port, trail.starboard) + 9 && trail.center < 160,
          'Check wake extent and contrast'
        )
      }
      // The tightly framed lower-right crop contains only water. Reject the
      // former near-solid white trail and a missing wake at this fixed exposure.
      if (!relief && v.name === '07-Stern') {
        const fraction = await page.evaluate(async () => {
          const image = new Image()
          image.src = document.querySelector('#photoDownload').href
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = 960
          canvas.height = 540
          const ctx = canvas.getContext('2d')
          ctx.drawImage(image, 0, 0, 960, 540)
          const p = ctx.getImageData(595, 382, 365, 158).data
          let bright = 0
          for (let i = 0; i < p.length; i += 4)
            if (0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2] > 140) bright++
          return (bright * 4) / p.length
        })
        console.log('Stern bright fraction', fraction)
        actual.brightFraction = fraction
        if (fraction < 0.045 || fraction > 0.52)
          errors.push('Stern coverage outside review bounds: ' + fraction)
      }
      await page.evaluate(() => document.querySelector('#leavePhoto').click())
      records.push({ ...v, ...actual })
      console.log(v.name, actual.knots)
    }
    fs.writeFileSync(
      out + '/study.json',
      JSON.stringify(
        {
          device,
          relief,
          tow,
          weather: tow ? { ...weather, wind: 0, swell: 0 } : weather,
          width: 2560,
          height: 1440,
          samples: 8,
          records,
        },
        null,
        2
      )
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
