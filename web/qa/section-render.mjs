// Blender stages its PNGs in a new sibling. Retain them through the common writer.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { captureWriter } from '../../scripts/capture-budget.mjs'
const [blender, src, out, width, samples, ...shots] = process.argv.slice(2)
if (!shots.length || !shots.every((s) => /^[a-z]+$/.test(s))) throw Error('Choose a view')
const temp = path.join(path.dirname(out), '.cycles-' + randomUUID())
const save = captureWriter(out)
const script = fileURLToPath(new URL('./section-cycles.py', import.meta.url))
const result = spawnSync(
  blender,
  [
    '-b',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '-P',
    script,
    '--',
    src,
    temp,
    width,
    samples,
    ...shots,
  ],
  { stdio: 'inherit', windowsHide: true }
)
if (result.status !== 0) throw result.error || Error('Cycles failed: ' + temp)
for (const file of [...shots.map((s) => s + '.png'), 'settings.json']) {
  const name = path.join(temp, file)
  save(file, fs.readFileSync(name))
  fs.unlinkSync(name)
}
fs.rmdirSync(temp)
