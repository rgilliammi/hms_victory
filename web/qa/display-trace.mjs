import { spawn } from 'node:child_process'
import { once } from 'node:events'

// Only measure the disposable test browser's GPU process. No system-wide
// capture, privilege changes, existing session termination or user profiles.
export async function displayTrace(browser, save) {
  const binary = process.env.VICTORY_PRESENTMON
  if (process.platform !== 'win32' || !binary)
    throw Error('Set VICTORY_PRESENTMON to the installed PresentMon executable')
  const cdp = await browser.newBrowserCDPSession()
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
  await cdp.detach()
  const gpu = processInfo.find((p) => p.type.toLowerCase() === 'gpu')
  if (!gpu) throw Error('No test browser GPU process')
  const proc = spawn(
    binary,
    [
      '--process_id',
      String(gpu.id),
      '--date_time',
      '--output_stdout',
      '--session_name',
      'Victory' + process.pid,
      '--terminate_on_proc_exit',
      '--timed',
      '75',
      '--terminate_after_timed',
      '--no_console_stats',
    ],
    { windowsHide: true }
  )
  const chunks = [],
    errors = []
  proc.stdout.on('data', (b) => chunks.push(b))
  proc.stderr.on('data', (b) => errors.push(b))
  const finished = once(proc, 'close')
  await new Promise((resolve) => setTimeout(resolve, 800))
  if (proc.exitCode !== null) throw Error('PresentMon failed ' + Buffer.concat(errors))
  return async () => {
    const [code] = await finished
    const csv = Buffer.concat(chunks)
    if (code || !csv.length) throw Error('PresentMon returned ' + code + ' ' + Buffer.concat(errors))
    save('present.csv', csv)
  }
}
