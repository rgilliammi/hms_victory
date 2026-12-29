import { packFields } from './pack-fields.mjs'

export default {
  base: './',
  plugins: [packFields()],
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
}
