// The other half of the comparison is already in WebGPU. Deduplicate the
// control exposures while retaining links to every original gallery plate.
import { strict as assert } from 'node:assert'
import { viewerPlates } from './runtime-lenses.mjs'

export function liveAlbum(root, json, image, near) {
  const reports = {}
  const assignments = [
    ['OceanOriginal', true, true],
    ['OceanCurrent', true, false],
    ['BowOriginal', false, true],
    ['BowCurrent', false, false],
  ]
  const width = 2560,
    height = 1440
  const desktop = json('LiveDesktop', 'report.json')
  const plates = viewerPlates(root)
  const commit = json('LiveBefore', 'report.json').baseline.commit
  for (const [group, sailing, old] of assignments) {
    const report = json(group, 'report.json')
    assert.equal(report.mode, 'standard')
    assert.equal(report.watch, false)
    assert.equal(report.sky, null)
    assert.equal(report.baseline?.commit, old ? commit : undefined)
    assert.deepEqual(report.viewport, { width, height })
    assert.equal(report.device[3], 'standard')
    assert.equal(report.chrome, desktop.chrome)
    assert.deepEqual(report.device, desktop.device)
    const keys = new Set(plates.filter((p) => p.underway === sailing).map((p) => p.key))
    assert.equal(keys.size, report.results.length)
    reports[group] = {}
    for (const row of report.results) {
      assert.ok(keys.delete(row.name))
      assert.ok(row.buffer[0] >= width && row.buffer[1] >= height)
      image(group + '/' + row.name + '.jpg', row.sha256, width, height)
      reports[group][row.name] = row
    }
  }
  const book = []
  for (const { folder, key, caption, row, underway, viewport, sky } of plates) {
    const file = folder + '/' + key + '.jpg'
    image(file, row.sha256, viewport.width, viewport.height)
    const paths = { plate: [file, folder + '/report.json', viewport.width] }
    for (const [id, suffix] of [
      ['before', 'Original'],
      ['now', 'Current'],
    ]) {
      const group = (underway ? 'Ocean' : 'Bow') + suffix
      const control = reports[group][key]
      assert.equal(control.world.length, 16)
      for (const field of ['elapsed', 'speed', 'fov']) near(control[field], row[field])
      for (const [field, value] of Object.entries(row.weather)) near(control.weather[field], value)
      for (const [j, value] of row.world.entries()) near(control.world[j], value)
      assert.deepEqual(control.pose, row.pose)
      paths[id] = [group + '/' + key + '.jpg', group + '/report.json', width]
    }
    book.push({
      paths,
      name: folder + '_' + key,
      caption,
      folder,
      key,
      underway,
      fov: row.fov,
      eye: row.world.slice(12, 15),
      sky,
      weather: row.weather,
    })
  }
  return { book, commit }
}
