import { once } from 'node:events'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'

// Drive an installed Firefox through its local BiDi endpoint in a fresh profile.
// The evaluated function returns a string, avoiding nested BiDi value wrappers.
export async function runFirefox(url, errors, { width, height, preload = [], expression }) {
  if (new URL(url).hostname !== '127.0.0.1') throw Error('Expected a local QA server')
  const sock = net.createServer()
  sock.listen(0, '127.0.0.1')
  await once(sock, 'listening')
  const port = sock.address().port
  sock.close()
  await once(sock, 'close')
  const temp = fs.realpathSync(os.tmpdir())
  const profile = fs.mkdtempSync(path.join(temp, 'victory-trial-'))
  const ff = spawn(
    process.env.VICTORY_FIREFOX || 'C:/Program Files/Mozilla Firefox/firefox.exe',
    [
      '-new-instance',
      '-no-remote',
      '-profile',
      profile,
      '--remote-debugging-port',
      String(port),
      'about:blank',
    ],
    { windowsHide: true }
  )
  const exit = once(ff, 'exit')
  let socket,
    id = 0
  const wait = new Map()
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const seq = ++id
      const timer = setTimeout(
        () => reject(Error(method + ' timed out')),
        method === 'script.evaluate' ? 300000 : 20000
      )
      wait.set(seq, (msg) => {
        clearTimeout(timer)
        if (msg.error) reject(Error(msg.message))
        else resolve(msg.result)
      })
      socket.send(JSON.stringify({ id: seq, method, params }))
    })
  }
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Firefox BiDi did not launch')), 30000)
      function log(b) {
        if (b.toString().includes('listening on ws://') && b.toString().includes(':' + port)) {
          clearTimeout(timer)
          resolve()
        }
      }
      ff.stdout.on('data', log)
      ff.stderr.on('data', log)
      exit.catch(reject)
    })
    socket = new WebSocket('ws://127.0.0.1:' + port + '/session')
    await once(socket, 'open')
    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data)
      if (msg.id) {
        // Only answer a request we made. Ignore unknown or repeated IDs.
        const reply = wait.get(msg.id)
        wait.delete(msg.id)
        if (typeof reply === 'function') reply(msg)
      } else if (msg.params?.level === 'error' && errors.length < 12)
        errors.push(msg.params.text?.slice(0, 500))
    }
    await send('session.new', { capabilities: {} })
    const {
      contexts: [{ context }],
    } = await send('browsingContext.getTree')
    await send('session.subscribe', { events: ['log.entryAdded'] })
    await send('browsingContext.setViewport', { context, viewport: { width, height }, devicePixelRatio: 1 })
    for (const fn of preload) await send('script.addPreloadScript', { functionDeclaration: fn.toString() })
    await send('browsingContext.navigate', { context, url, wait: 'interactive' })
    const r = await send('script.evaluate', {
      expression,
      awaitPromise: true,
      target: { context },
    })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.text)
    return r.result.value
  } finally {
    if (socket?.readyState === 1) {
      await send('browser.close').catch(() => {})
      socket.close()
    }
    const timer = setTimeout(() => ff.kill(), 8000)
    await exit.catch(() => {})
    clearTimeout(timer)
    if (
      path.dirname(profile) === temp &&
      fs.realpathSync(profile) === profile &&
      path.basename(profile).startsWith('victory-trial-')
    )
      fs.rmSync(profile, { recursive: true, maxRetries: 4 })
  }
}
