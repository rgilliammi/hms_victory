import { bubbles } from './wash.js'

bubbles().then((channels) =>
  self.postMessage(
    channels,
    channels.map((c) => c.buffer)
  )
)
