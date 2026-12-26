import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'

const coverage = process.argv.includes('--coverage')
const options = ['--test', '--test-concurrency=1']
const report = 'coverage/lcov.info'
if (coverage) {
  mkdirSync('coverage', { recursive: true })
  options.push(
    '--experimental-test-coverage',
    '--test-coverage-include=**/web/src/**/*.js',
    '--test-coverage-include=**/scripts/survey-channel.mjs',
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    `--test-reporter-destination=${report}`
  )
}

// Keep the coverage and normal runs on the same suite. Seams and depth default to test mode.
const result = spawnSync(
  process.execPath,
  [
    ...options,
    '../scripts/survey-channel.test.mjs',
    'qa/*-test.mjs',
    'qa/testwalk.mjs',
    'qa/seams.mjs',
    'qa/depth.mjs',
  ],
  { stdio: 'inherit' }
)
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

if (coverage) {
  const files = readFileSync(report, 'utf8').replaceAll('\\', '/').split('end_of_record')
  const rows = [
    '### Node test coverage',
    'Only modules loaded by the Node suite are measured. Browser rendering is excluded.',
    '',
    '| File | Lines | Branches | Functions |',
    '| --- | ---: | ---: | ---: |',
  ]
  const total = { LH: 0, LF: 0, BRH: 0, BRF: 0, FNH: 0, FNF: 0 }
  const pct = (hit, count) => (count ? `${((100 * hit) / count).toFixed(1)}%` : '—')
  function addRow(name, c) {
    rows.push(`| ${name} | ${pct(c.LH, c.LF)} | ${pct(c.BRH, c.BRF)} | ${pct(c.FNH, c.FNF)} |`)
  }
  for (const file of files) {
    const name = file.match(/^SF:(.+)$/m)?.[1]
    if (!name) continue
    const counts = Object.fromEntries(
      Array.from(file.matchAll(/^(LH|LF|BRH|BRF|FNH|FNF):(\d+)$/gm), ([, key, value]) => [key, Number(value)])
    )
    for (const key of Object.keys(total)) total[key] += counts[key] ?? 0
    addRow(`\`${name}\``, counts)
  }
  if (!total.LF) throw new Error('No source lines in the coverage report')
  addRow('**Measured modules**', total)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, rows.join('\n') + '\n')
}
