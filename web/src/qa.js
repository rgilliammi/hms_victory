// Switches for the capture harnesses, read from ?qa=a,b on Vite's development
// server. Production builds and Node tests always see an empty set.
const query =
  import.meta.env?.DEV && typeof location !== 'undefined'
    ? new URLSearchParams(location.search).get('qa')
    : null
export const qa = new Set(query ? query.split(',') : [])
