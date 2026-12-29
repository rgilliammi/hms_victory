import * as T from 'three/webgpu'

// Share each historical scan across all its uses. Keep a small preview on
// screen while loading and after releasing the close-up texture.
const previews = import.meta.glob('./materials/folios/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})
const loader = new T.TextureLoader(),
  library = new Map()
function printing(t) {
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 12
  return t
}
async function readPage(name) {
  const t = await loader.loadAsync('history/' + name + '.jpg')
  // Loading the file can finish before decoding the full-size pixels.
  // Keep the preview bound until the browser can hand them to WebGPU.
  try {
    await t.image.decode?.()
    return t
  } catch (error) {
    t.dispose()
    throw error
  }
}
export function facsimile(name) {
  if (library.has(name)) return library.get(name)
  const url = previews['./materials/folios/' + name + '.webp']
  if (!url) throw Error('Missing preview ' + name)
  const changes = [],
    small = printing(loader.load(url))
  let large = null,
    pending = false,
    retry = 0,
    until = 0
  const show = (t) => {
    for (const change of changes) change(t)
  }
  const page = {
    bind(fn) {
      changes.push(fn)
      fn(large || small)
    },
    focus(now) {
      until = now + 1800
      if (large || pending || now < retry) return
      pending = true
      readPage(name).then(
        (t) => {
          pending = false
          // The reader can leave the room or turn again during the request.
          if (performance.now() > until) {
            t.dispose()
            return
          }
          large = printing(t)
          show(large)
        },
        () => {
          pending = false
          retry = performance.now() + 15000
          console.warn('Using printed preview for ' + name)
        }
      )
    },
    expire(now) {
      if (!large || now < until) return
      show(small)
      large.dispose()
      large = null
    },
  }
  library.set(name, page)
  return page
}
export function releasePrints(now) {
  for (const item of library.values()) item.expire(now)
}
