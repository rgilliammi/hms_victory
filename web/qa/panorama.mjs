// Embed each projection in its own local page so WebGL can read it on file://.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { stationsFor } from './runtime-lenses.mjs'

const [out, cabin, upper, battery, orlop] = process.argv.slice(2)
const stations = stationsFor(cabin, upper, battery, orlop)
const template = fs.readFileSync(new URL('./panorama.html', import.meta.url), 'utf8')
function page([dir, key, title, pitch], index) {
  if (!/^[a-zA-Z0-9_-]+$/.test(dir)) throw Error('Supply sibling capture directory names')
  const folder = path.join(path.dirname(out), dir)
  const record = JSON.parse(fs.readFileSync(path.join(folder, 'settings.json')))
  const frame = fs.readFileSync(path.join(folder, key + '.png'))
  if (
    record.projection !== 'equirectangular' ||
    record.width !== record.height * 2 ||
    frame.readUInt32BE(16) !== record.width ||
    frame.readUInt32BE(20) !== record.height ||
    createHash('sha256').update(frame).digest('hex') !== record.views[key].sha256
  )
    throw Error('Check projection or settings for ' + key)
  return template
    .replaceAll('@title', title)
    .replaceAll('@pitch', String(pitch))
    .replaceAll('@previous', stations[(index + stations.length - 1) % stations.length][1])
    .replaceAll('@next', stations[(index + 1) % stations.length][1])
    .replaceAll('@position', index + 1 + ' / ' + stations.length)
    .replaceAll('@source', '../' + dir + '/' + key + '.png')
    .replace('@png', frame.toString('base64'))
}
const save = captureWriter(out)
stations.forEach((station, i) => save(station[1] + '.html', page(station, i)))
