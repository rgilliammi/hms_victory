// Camera names are identifiers. Match a literal list with optional anchors,
// including the ^(first|second)$ form used by the documented capture commands.
export function cameraFilter(pattern) {
  if (!pattern || pattern === '.' || pattern === '.*') return { test: () => true }
  const start = pattern.startsWith('^')
  const end = pattern.endsWith('$')
  let list = pattern.slice(start ? 1 : 0, end ? -1 : undefined)
  if (list.startsWith('(') && list.endsWith(')')) list = list.slice(1, -1)
  const names = list.split('|')
  if (!names.every((name) => /^[A-Za-z0-9_-]+$/.test(name)))
    throw Error('Use literal camera names separated by |, optionally anchored with ^ and $')
  return {
    test: (key) =>
      names.some((name) =>
        start ? (end ? key === name : key.startsWith(name)) : end ? key.endsWith(name) : key.includes(name)
      ),
  }
}
