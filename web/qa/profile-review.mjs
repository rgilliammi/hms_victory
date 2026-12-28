// Inspect Chrome DevTools CPU profiles from lighting-run --cpu-trace.
// Count leaf samples once, with separate inclusive totals for the rendering pipeline.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
const [root, out, ...inputs] = process.argv.slice(2)
assert.ok(inputs.length)
for (const name of [out, ...inputs]) assert.match(name, /^[\w-]+$/)
const save = captureWriter(path.join(root, out))
const runs = []
for (const name of inputs) {
  const read = (key) => JSON.parse(readFileSync(path.join(root, name, key + '.json'), 'utf8'))
  const meta = read('report')
  for (const { name: key, pass, warm } of meta.results) {
    const id = (meta.passes > 1 ? 'p' + pass + '_' : '') + key
    const raw = read(id + '_cpu')
    const parent = new Map()
    const nodes = new Map(raw.nodes.map((n) => [n.id, n]))
    for (const n of raw.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
    assert.ok(raw.samples.length && raw.samples.length === raw.timeDeltas.length)
    const leaf = new Map(),
      stack = new Map(),
      inclusive = new Map()
    const add = (m, k) => m.set(k, (m.get(k) ?? 0) + 1)
    const fn = (i) => nodes.get(i).callFrame.functionName || '(anonymous)'
    for (const i of raw.samples) {
      const chain = []
      for (let j = i; j !== undefined; j = parent.get(j)) chain.push(fn(j))
      add(leaf, chain[0])
      add(stack, chain.slice(0, 5).reverse().join(' > '))
      for (const f of new Set(chain)) add(inclusive, f)
    }
    const top = (m) =>
      Array.from(m, ([f, n]) => ({ f, n, pct: Number(((100 * n) / raw.samples.length).toFixed(2)) }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 20)
    const row = {
      name,
      key,
      pass,
      turn: meta.turn,
      count: meta.count,
      warm,
      samples: raw.samples.length,
      leaf: top(leaf),
      stack: top(stack),
      inclusive: top(inclusive),
    }
    runs.push(row)
    console.log(
      name,
      key,
      row.samples,
      row.leaf
        .slice(0, 6)
        .map((s) => s.f + ' ' + s.pct + '%')
        .join(', ')
    )
  }
}
save('profiles.json', JSON.stringify(runs, null, 2))
