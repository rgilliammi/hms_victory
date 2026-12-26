import assert from 'node:assert/strict'
import test from 'node:test'
import { surveyChannel } from './survey-channel.mjs'

test('only pending numeric IDs settle requests, in any order', async () => {
  const sent = []
  const socket = { send: data => sent.push(JSON.parse(data)) }
  const { send, errors } = surveyChannel(socket)
  const reply = msg => socket.onmessage({ data: JSON.stringify(msg) })
  const first = send('Page.enable')
  const second = send('Runtime.enable')
  assert.deepEqual(sent.map(m => m.id), [1, 2])
  for (const id of ['1', 'constructor', '__proto__', null, [1], 1.5, -1, 0, 3]) {
    reply({ id, result: 'invalid' })
  }
  reply({ id: 2, result: 'second' })
  reply({ id: 2, error: { message: 'duplicate' } })
  reply({ id: 1, result: 'first' })
  assert.deepEqual(await Promise.all([first, second]), ['first', 'second'])
  reply({ method: 'Runtime.exceptionThrown', params: { text: 'error' } })
  assert.deepEqual(errors, ['{"text":"error"}'])
})

test('protocol errors, late replies and failed sends stay isolated', async () => {
  const socket = { send() {} }
  const { send } = surveyChannel(socket, 10)
  const failed = send('Page.enable')
  socket.onmessage({ data: '{"id":1,"error":{"message":"failed"}}' })
  await assert.rejects(failed, /failed/)
  await assert.rejects(send('Runtime.enable'), /timed out/)
  socket.onmessage({ data: '{"id":2,"result":{}}' })
  socket.send = () => { throw new Error('closed') }
  await assert.rejects(send('Page.enable'), /closed/)
})
