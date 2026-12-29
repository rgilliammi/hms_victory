import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

// The offline exporter has an entry point outside the viewer build. Compile
// it in memory so an import moved in a desktop refit cannot break the next
// WebGL bake unnoticed. A full candidate bake still checks the binary.
test('the portable exporter links against the current ship builders', () => {
  const file = fileURLToPath(new URL('../../scripts/aboard/build-exporter.mjs', import.meta.url))
  execFileSync(process.execPath, [file, '--check'], { windowsHide: true })
})
