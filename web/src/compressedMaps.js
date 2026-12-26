import { LoadingManager, RGBAFormat } from 'three'

const urls = import.meta.glob('./materials/gpu/*.ktx2', { eager: true, query: '?url', import: 'default' })

// Scope aborts to this optional worker pool. Required ship assets and the
// original textures load independently, even if the transcoder never arrives.
export function compressedMaps(renderer, portable = false) {
  const stats = {},
    manager = new LoadingManager()
  const enabled =
    renderer &&
    typeof Worker !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    new URLSearchParams(location.search).get('textures') !== 'original'
  let loader,
    ready,
    initializing,
    closed = false

  async function start() {
    const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js')
    if (closed) return
    loader = new KTX2Loader(manager).setWorkerLimit(portable ? 1 : 2).detectSupport(renderer)
    const c = loader.workerConfig
    // Prefer BC1 over BC7 for the single-channel portable grain.
    if (portable && c.dxtSupported && !c.etc2Supported) c.bptcSupported = false
    return loader
  }
  async function decode(name, url) {
    const pool = await (ready ??= start())
    if (!pool || closed) return
    const c = pool.workerConfig
    // Three supports ASTC for UASTC inputs only. ETC1S would expand to RGBA.
    const etc1s = name === 'boards' || name === 'grain'
    if (!(c.etc2Supported || c.dxtSupported || c.bptcSupported || (!etc1s && c.astcSupported))) return

    // Three r188 starts its workers in parse(). Wait for its shared WASM
    // initialization first so a late fetch cannot spawn workers after close.
    initializing ??= pool.init()
    const bytes = fetch(url, { signal: manager.abortController.signal }).then((r) => {
      if (!r.ok) throw Error('Missing ' + name + ' texture')
      return r.arrayBuffer()
    })
    const [buffer] = await Promise.all([bytes, initializing])
    if (closed) return
    const map = await new Promise((resolve, reject) => pool.parse(buffer, resolve, reject))
    if (
      closed ||
      !map.isCompressedTexture ||
      map.format === RGBAFormat ||
      map.mipmaps.length !== 1 + Math.floor(Math.log2(Math.max(map.image.width, map.image.height)))
    ) {
      map.dispose()
      return
    }
    return map
  }
  function close() {
    if (closed) return
    closed = true
    manager.abort()
    // Balance Three's loader registration exactly once, even if an older
    // browser could not cancel a response already in flight.
    const dispose = () => loader.dispose()
    initializing?.then(dispose, dispose)
  }
  async function read(name, fallback) {
    if (!name || !enabled) return fallback()
    const url = urls['./materials/gpu/' + name + '.ktx2']
    if (!url) return fallback()
    let timer
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          close()
          reject(Error('Texture deadline exceeded'))
        }, 15000)
      })
      const map = await Promise.race([decode(name, url), timeout])
      if (map) {
        stats[name] = {
          format: map.format,
          levels: map.mipmaps.length,
          bytes: map.mipmaps.reduce((sum, m) => sum + m.data.byteLength, 0),
        }
        return map
      }
    } catch (error) {
      console.warn('Using original ' + name + ' texture', error)
    } finally {
      clearTimeout(timer)
    }
    stats[name] = { original: true }
    return fallback()
  }
  return { read, stats, close }
}
