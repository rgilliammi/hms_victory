// Reference renderer from the last committed viewer. No checkout, no changes
// to dist. Build into memory and mount those assets on a loopback preview.
import { execFileSync } from 'node:child_process'
import { relative, sep } from 'node:path'
import { createGzip } from 'node:zlib'
import { build } from 'vite'

function git(...args) {
  return execFileSync('git', args, { maxBuffer: 96 * 1024 * 1024 })
}
export async function previousViewer(revision, { fixedWake = false } = {}) {
  if (!/^[0-9a-f]{7,40}$/.test(revision)) throw Error('Supply a Git commit ID')
  const commit = git('rev-parse', '--verify', revision + '^{commit}')
    .toString()
    .trim()
  const names = new Set(git('ls-tree', '-r', '--name-only', commit, 'src').toString().trim().split('\n'))
  const diff = git('diff', '--relative', '--no-renames', '--name-only', commit, '--', '.')
    .toString()
    .trim()
    .split('\n')
    .filter(Boolean)
  // Even when a change is confined to imported modules, prove that
  // the baseline uses the intended entry by reading it from Git.
  // The release predates packed fields. Keep that build on the
  // exact original public asset path, with no current packer hooks.
  const unpacked =
    diff.includes('vite.config.js') &&
    git('show', commit + ':web/vite.config.js')
      .toString()
      .trim() === "export default { base: './', build: { target: 'esnext', chunkSizeWarningLimit: 4000 } }"
  const changed = new Set(['src/main.js'])
  for (const path of diff) {
    if (path.startsWith('qa/') || path === 'README.md' || path === 'biome.json') continue
    if (unpacked && (path === 'vite.config.js' || path === 'pack-fields.mjs')) continue
    // New modules cannot be imported by the baseline. The load hook also
    // rejects them if they appear through a glob in the earlier source.
    if (path.startsWith('src/') && !names.has(path)) continue
    if (!/^src\/.*\.(js|bin)$/.test(path)) throw Error('Check input ' + path + ' before comparing revisions')
    changed.add(path)
  }
  // Optional, explicitly labelled compatibility control. Firefox rejects
  // the old all-literal smoothstep when the bow sheets first draw. Use the
  // frozen, single-fix version of ocean.js, not today's water simulation.
  const compatibility = {}
  if (fixedWake) {
    const path = 'src/ocean.js'
    if (
      git('rev-parse', commit + ':web/' + path)
        .toString()
        .trim() !== '59c5064c6eec6679b711d4324af39cb0065ea3f7'
    )
      throw Error('The wake control applies only to the affected ocean shader')
    compatibility[path] = '3d4e3220b763b5b31dc24a7c10fc994bb7060a02'
    changed.add(path)
    console.log('Baseline compatibility fix: static waterline blend only', compatibility)
  }
  const loaded = new Set()
  const source = {
    name: 'victory-from-git',
    enforce: 'pre',
    load(id) {
      const [full, query] = id.split('?')
      const path = relative(process.cwd(), full).split(sep).join('/')
      if (!path.startsWith('src/')) return null
      if (!names.has(path)) throw Error('Unexpected input ' + path)
      if (!changed.has(path)) return null
      const bytes = compatibility[path]
        ? git('cat-file', 'blob', compatibility[path])
        : git('show', commit + ':web/' + path)
      loaded.add(path)
      if (path.endsWith('.bin') && query === 'url') {
        const ref = this.emitFile({ type: 'asset', name: path.split('/').at(-1), source: bytes })
        return 'export default import.meta.ROLLUP_FILE_URL_' + ref
      }
      if (!path.endsWith('.js') || query) throw Error('Cannot substitute ' + id)
      return bytes.toString('utf8')
    },
  }
  const built = await build({
    ...(unpacked ? { configFile: false, base: './' } : {}),
    plugins: [source],
    worker: { plugins: () => [source] },
    build: {
      write: false,
      copyPublicDir: false,
      ...(unpacked ? { target: 'esnext', chunkSizeWarningLimit: 4000 } : {}),
    },
    logLevel: 'error',
  })
  const files = new Map()
  for (const result of [built].flat())
    for (const asset of result.output) {
      files.set('/' + asset.fileName, Buffer.from(asset.type === 'chunk' ? asset.code : asset.source))
    }
  if (!files.has('/index.html') || !loaded.has('src/main.js')) throw Error('Baseline entry point missing')
  const mime = {
    html: 'text/html',
    wasm: 'application/wasm',
    css: 'text/css',
    js: 'text/javascript',
    json: 'application/json',
    woff2: 'font/woff2',
    woff: 'font/woff',
    png: 'image/png',
    jpg: 'image/jpeg',
    webp: 'image/webp',
    svg: 'image/svg+xml',
  }
  const plugin = {
    name: 'victory-baseline-preview',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url.split('?')[0]
        const key = path === '/' ? '/index.html' : path
        const file = files.get(key)
        if (!file) {
          if (!key.startsWith('/assets/')) return next()
          res.writeHead(404)
          return res.end()
        }
        // Vite compresses ordinary preview responses *after* plugin hooks.
        // Match its threshold, MIME set and stream level for cold-load A/B.
        // Otherwise the in-memory revision alone pays for uncompressed JS.
        const type = mime[key.split('.').at(-1)] || 'application/octet-stream'
        res.setHeader('Content-Type', type)
        res.setHeader('Cache-Control', 'no-cache')
        if (
          req.method !== 'HEAD' &&
          file.length >= 1024 &&
          /text|javascript|\/json|xml|application\/wasm/i.test(type) &&
          /\bgzip\b/.test(req.headers['accept-encoding'] || '')
        ) {
          res.setHeader('Content-Encoding', 'gzip')
          const gzip = createGzip()
          gzip.pipe(res)
          gzip.end(file)
        } else res.end(file)
      })
    },
  }
  console.log('Baseline', commit, loaded.size, 'substitutions', files.size, 'outputs')
  return { info: { commit, substituted: [...loaded].sort(), compatibility }, plugin }
}
