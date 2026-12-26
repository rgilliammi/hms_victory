// Shared Chrome DevTools request channel for the local regression surveys.
export function surveyChannel(socket, timeoutMs = 60000) {
  const pending = new Map()
  const errors = []
  let nextId = 0

  socket.onmessage = ({ data }) => {
    let msg
    try {
      msg = JSON.parse(data)
    } catch {
      errors.push('Invalid DevTools JSON')
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (Object.hasOwn(msg, 'id')) {
      if (!Number.isSafeInteger(msg.id) || msg.id <= 0) return
      const request = pending.get(msg.id)
      if (!request) return
      pending.delete(msg.id)
      clearTimeout(request.timer)
      if (msg.error) request.reject(new Error(msg.error.message))
      else request.resolve(msg.result)
    } else if (msg.method === 'Runtime.exceptionThrown' ||
               msg.params?.type === 'error' || msg.params?.entry?.level === 'error') {
      errors.push(JSON.stringify(msg.params).slice(0, 400))
    }
  }

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(method + ' timed out'))
      }, timeoutMs)
      pending.set(id, { resolve, reject, timer })
      try {
        socket.send(JSON.stringify({ method, params, id }))
      } catch (error) {
        pending.delete(id)
        clearTimeout(timer)
        reject(error)
      }
    })
  }

  return { send, errors }
}
