import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Walker } from '../src/walk.js'
import assert from 'node:assert/strict'
const { views, guns } = JSON.parse(fs.readFileSync(new URL('./measured.json', import.meta.url)))
const W = new Walker(gunzipSync(fs.readFileSync(new URL('../dist/ship/passages.vox', import.meta.url))))
W.guns = guns.map(([name, k, scale, elements, shift]) => ({
  name,
  k,
  base: { scale },
  live: { elements },
  shift,
}))
const decks = { POOP: 9.45, QD: 7.25, UGD: 5.1, MGD: 2.9, LGD: 0.62, ORL: -1.75, HOLD: -6.15 }
function height(x, d, z) {
  const l = decks[d],
    t = Math.max(0, Math.min(1, (l + 2) / 3.2))
  return d === 'HOLD'
    ? l
    : l +
        t * t * (3 - 2 * t) * (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2) +
        0.16 * (1 - (z / 7.5) ** 2)
}
const sites = {
  POOP: [
    [-17.2, -3.9],
    [-17.2, 3.9],
    [-21, 1],
  ],
  QD: [
    [-14.6, -3.9],
    [-14.6, 3.9],
    [0.02, -2.6],
    [12.95, 2.6],
    [-6.75, 0],
    [-22, 1],
    [-2, 2],
    [17, 2],
  ],
  UGD: [
    [2.85, -2.6],
    [10.2, 2.6],
    [-9.8, 0],
    [-6.7, 0],
    [12.4, 0],
    [-15, 1],
    [6, 0.5],
    [23, 1],
  ],
  MGD: [
    [-9.8, 0],
    [-6.7, 0],
    [12.4, 0],
    [15.45, 0],
    [-15, 1],
    [6, 2],
    [23, 1],
  ],
  LGD: [
    [-9.8, 0],
    [-6.7, 0],
    [12.4, 0],
    [15.45, 0],
    [-21, 1.5],
    [6, 2],
    [22, 1],
  ],
  ORL: [
    [-9.8, 0],
    [-6.7, 0],
    [12.4, 0],
    [15.45, 0],
    [-18, 1],
    [6, 2],
    [20, 1],
  ],
  HOLD: [
    [-9.8, 0],
    [15.45, 0],
    [-15, 1],
    [8, 1],
    [2, 0],
  ],
}
const size = 512,
  n = size * 128,
  pos = (i) => [((i % size) - 256) / 8, ((i >> 9) - 64) / 8]
for (const d in decks) {
  if (process.argv[4] && !process.argv[4].includes(d)) continue
  const points = [
    ...Object.entries(views)
      .filter(([k, v]) => v[1] === d)
      .map(([k, [x, , z]]) => [x, z, k]),
    ...sites[d],
  ]
  const grid = new Float32Array(n).fill(-99),
    labels = new Int32Array(n),
    counts = []
  for (let i = 0; i < n; i++) {
    const [x, z] = pos(i)
    if ((d === 'POOP' && x > -16.4) || (d === 'QD' && x > 0.65 && x < 12.35 && Math.abs(z) < 4.55)) continue
    const y = height(x, d, z),
      f = W.stable(x, y, z, process.env.LOW ? 0.96 : 1.34)
    if (f !== null) grid[i] = f
  }
  for (let i = 0; i < n; i++)
    if (grid[i] > -90 && !labels[i]) {
      const q = [i],
        l = counts.length + 1
      labels[i] = l
      for (const a of q)
        for (const b of [a - 1, a + 1, a + size, a - size])
          if (!labels[b] && Math.abs(grid[a] - grid[b]) < 0.33) {
            labels[b] = l
            q.push(b)
          }
      counts.push(q.length)
    }
  const order = counts.map((v, i) => i + 1).sort((a, b) => counts[b - 1] - counts[a - 1])
  const data = points.map(([x, z, key]) => {
    let best = 999,
      cell
    for (let j = 0; j < n; j++)
      if (labels[j]) {
        const [a, b] = pos(j),
          r = (a - x) ** 2 + (b - z) ** 2
        if (r < best) {
          cell = j
          best = r
        }
      }
    return [key || x + ',' + z, order.indexOf(labels[cell]), +Math.sqrt(best).toFixed(2), pos(cell)]
  })
  console.log(
    d,
    order
      .slice(0, 5)
      .map((l) => counts[l - 1])
      .join(','),
    data.map(([k, l, r]) => k + '=' + l + (r > 0.21 ? '@' + r : '')).join(' ')
  )
  assert(
    data.every(([, region]) => region === 0),
    'Disconnected destination on ' + d
  )
  const targets = data.map(([k, l, r, [x, z]]) => (z * 8 + 64) * size + x * 8 + 256)
  const test = true
  if (test) {
    let distance = 0,
      success = 0,
      fail = 0,
      steps = 0
    const errors = []
    const start = targets[0]
    const parent = new Int32Array(n).fill(-1),
      queue = [start]
    parent[start] = start
    for (const a of queue) {
      const [x, z] = pos(a)
      for (const b of [a - 1, a + 1, a - size, a + size])
        if (parent[b] === -1 && Math.abs(grid[a] - grid[b]) < 0.32) {
          const [u, v] = pos(b)
          // A free endpoint can still require climbing a chair at mid-step.
          // Explore with the same four substeps as the replay below.
          Object.assign(W.p, { x, y: grid[a], z })
          W.air = false
          W.vx = (u - x) * 8
          W.vz = (v - z) * 8
          W.step(0.125, W.vx, W.vz, false)
          if (W.p.x !== u || W.p.z !== v || W.p.y !== grid[b]) continue
          parent[b] = a
          queue.push(b)
        }
    }
    for (let j = 1; j < targets.length; j++) {
      let cell = targets[j]
      if (parent[cell] === -1) {
        errors.push(data[j][0] + ' unreachable')
        fail++
        continue
      }
      const path = []
      while (cell !== start) {
        path.push(cell)
        cell = parent[cell]
      }
      const [x, z] = pos(start)
      Object.assign(W.p, { x, y: grid[start], z })
      W.air = false
      W.dist = 0
      let passed = true
      for (const goal of path.reverse()) {
        const [u, v] = pos(goal)
        for (let l = 0; l < 5; l++) {
          const a = W.p.x,
            b = W.p.z
          if (Math.abs(a - u) + Math.abs(b - v) < 0.001) break
          const vx = (u - a) * 8,
            vz = (v - b) * 8
          W.vx = vx
          W.vz = vz
          W.step(0.125, vx, vz, false)
          steps++
          if (Math.abs(W.p.x - a) + Math.abs(W.p.z - b) < 0.0001) {
            passed = false
            break
          }
        }
        if (!passed || Math.hypot(W.p.x - u, W.p.z - v) > 0.01) {
          errors.push(data[j][0] + ' stuck ' + pos(goal))
          passed = false
          break
        }
      }
      if (passed) success++
      else fail++
      distance += W.dist
    }
    console.log('Walked', d, distance.toFixed(1), success, fail, errors.join(' / '))
    assert.equal(fail, 0, d + ': ' + errors.join(' / '))
  }

  if (process.env.MAP) {
    let [left, right] = process.env.MAP.split(',').map(Number)
    for (let z = -5; z <= 5; z += 0.25) {
      let row = ''
      for (let x = left; x <= right; x += 0.125) {
        const i = (z * 8 + 64) * 512 + x * 8 + 256
        row += !labels[i] ? ' ' : '.123456789abc'[order.indexOf(labels[i])] || '#'
      }
      console.log(z.toFixed(2).padStart(6), row)
    }
  }
}
