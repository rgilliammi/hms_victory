// Keep image analysis in Pillow and all capture writes under the shared budget.
import { readFileSync } from 'node:fs'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const { page, report } = JSON.parse(readFileSync(0, 'utf8'))
const save = captureWriter(process.argv[2])
save('report.json', JSON.stringify(report, null, 2))
save('index.html', page)
