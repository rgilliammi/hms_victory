import { spawn } from 'node:child_process'
import { once } from 'node:events'

export function encoder(fps, crf = 15) {
  if (!Number.isInteger(crf) || crf < 0 || crf > 51) throw Error('Invalid video quality')
  const child = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-vcodec',
      'mjpeg',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-crf',
      String(crf),
      // Fractional pixel ratios can leave an odd backing buffer.
      // Pad up to one pixel per side without resampling the scene.
      '-vf',
      'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'fast',
      '-threads',
      '4',
      '-movflags',
      'frag_keyframe+empty_moov',
      '-f',
      'mp4',
      'pipe:1',
    ],
    { windowsHide: true }
  )
  const chunks = []
  child.stdout.on('data', (b) => chunks.push(b))
  child.stderr.pipe(process.stderr, { end: false })
  const closed = once(child, 'close')
  return {
    async write(bytes) {
      if (!child.stdin.write(bytes)) await once(child.stdin, 'drain')
    },
    async finish() {
      child.stdin.end()
      if ((await closed)[0] !== 0) throw Error('Video encoding failed')
      return Buffer.concat(chunks)
    },
    stop() {
      if (child.exitCode === null) child.kill()
    },
  }
}
