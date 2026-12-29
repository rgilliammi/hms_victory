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

// A measured performance map contains its own camera inputs. Replaying
// it must not depend on retaining a different gallery or its images.
export function mapCameras(rows, mixed = false) {
  if (!Array.isArray(rows) || !rows.length) throw Error('Empty probe set')
  const names = new Set()
  const vector = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite)
  const exterior = ['beam', 'high', 'galleries', 'headwork', 'quarter', 'portrait']
  for (const r of rows) {
    if (
      typeof r?.name !== 'string' ||
      !/^[a-zA-Z0-9_-]+$/.test(r.name) ||
      names.has(r.name) ||
      exterior.includes(r.name) ||
      r.exterior ||
      !vector(r.pose, 5) ||
      !Number.isFinite(r.fov) ||
      r.fov <= 0 ||
      r.fov >= 180 ||
      !['POOP', 'QD', 'UGD', 'MGD', 'LGD', 'ORL', 'HOLD'].includes(r.source?.deck) ||
      !vector(r.source.sun, 3) ||
      Math.hypot(...r.source.sun) < 1e-6
    )
      throw Error('Invalid camera in probe set')
    names.add(r.name)
  }
  const views = mixed === 'beam' ? ['beam'] : mixed ? exterior : []
  return [...rows, ...views.map((name) => ({ name, exterior: true, pose: [], source: rows[0].source }))]
}
