import { textureContext } from './texels.js'
// Temporary sightseeing platforms outside both middle-deck entry ports.
// One vertex-colour batch per viewer. Coordinates match Walker.at.
export function gangways(T, parent, portable = false, timber) {
  const coords = []
  const positions = [],
    normals = [],
    colors = []
  const wood = 0x97603b,
    hemp = 0xd8bb88,
    iron = 0x353438
  function add(g, c) {
    const color = new T.Color(c)
    for (const i of g.index.array) {
      const { position: p, normal: n } = g.attributes
      positions.push(p.getX(i), p.getY(i), p.getZ(i))
      normals.push(n.getX(i), n.getY(i), n.getZ(i))
      const vertical = Math.abs(n.getY(i)) < 0.5
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i)
      const tint = portable ? 0.69 + 0.23 * n.getY(i) + 0.08 * n.getX(i) : 0.62
      colors.push(color.r * tint, color.g * tint, color.b * tint)
      const along = vertical ? y * 0.8 : z * 0.37
      const across = vertical ? x + z : x * 1.13
      if (timber) coords.push(across, along)
      else coords.push(along, across)
    }
  }
  function stick(a, b, r, c) {
    const v = new T.Vector3(...a),
      u = new T.Vector3(...b),
      m = v.clone().lerp(u, 0.5)
    const geo = new T.CylinderGeometry(r, r, v.distanceTo(u), 10)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), u.sub(v).normalize()))
    add(geo.translate(m.x, m.y, m.z), c)
  }
  for (const sign of [-1, 1]) {
    const box = (x, y, z, w, h, l, c) => add(new T.BoxGeometry(w, h, l).translate(x, y, z * sign), c)
    for (let i = -2; i <= 2; i++)
      box(
        3 + i * 0.212,
        3.008,
        10,
        0.207,
        0.109,
        4.35,
        [0xb58054, 0xac764b, 0xab7445, 0xc58a56, 0xa97040][i + 2]
      )
    for (const z of [8.32, 9.58, 10.84, 12.1])
      for (let i = -2; i <= 2; i++)
        for (const offset of [-0.068, 0.068])
          add(
            new T.CylinderGeometry(0.012, 0.012, 0.005, 10).translate(
              3 + i * 0.212 + offset,
              3.063,
              z * sign
            ),
            iron
          )
    for (const x of [2.49, 3.51]) {
      box(x, 2.902, 10, 0.138, 0.16, 4.42, wood)
      box(x, 3.1, 10.24, 0.076, 0.085, 3.93, wood)
      for (let i = 0; i < 4; i++) {
        const z = 8.32 + 1.26 * i
        box(x, 3.52, z, 0.078, 1.09, 0.078, wood)
        for (const y of [3.12, 3.6, 4.02]) box(x, y, z, 0.086, 0.046, 0.086, iron)
        if (i > 0)
          for (const y of [3.6, 4.02]) {
            const pt = (t) => [x, y - 0.09 * Math.sin(t * Math.PI), sign * (z - 1.26 + 1.26 * t)]
            for (let j = 0; j < 8; j++) stick(pt(j / 8), pt((j + 1) / 8), 0.02, hemp)
          }
      }
      stick([x, 2.88, sign * 11.85], [x, 4.97, sign * 7.65], 0.034, hemp)
    }
    for (const y of [3.11, 3.6, 4.02]) box(3, y, 12.1, 1.075, 0.079, 0.072, wood)
    for (const z of [8.32, 9.58, 10.84, 12.1]) box(3, 2.81, z, 1.16, 0.1, 0.12, wood)
  }
  const g = new T.BufferGeometry()
  for (const [name, a] of Object.entries({ position: positions, normal: normals, color: colors }))
    g.setAttribute(name, new T.Float32BufferAttribute(a, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  const map = timber ?? grainMap(T)
  const material = portable
    ? new T.MeshBasicMaterial({ map, vertexColors: true })
    : new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.002, vertexColors: true, roughness: 0.72 })
  const deck = new T.Mesh(g, material)
  deck.name = 'Entry gangways'
  deck.castShadow = deck.receiveShadow = true
  parent.add(deck)
}

function grainMap(T) {
  const grain = document.createElement('canvas')
  grain.width = 512
  grain.height = 256
  const ctx = textureContext(grain)
  ctx.fillStyle = '#e3d9ce'
  ctx.fillRect(0, 0, 512, 256)
  // Periodic fibres along the long axis. Keep mobile texture allocation small.
  for (let i = 0; i < 1600; i++) {
    const y = ((i * 71) % 260) - 2
    ctx.strokeStyle = i % 3 ? '#775d4329' : '#fff9e862'
    ctx.lineWidth = 0.32 + (i % 5) * 0.24
    ctx.beginPath()
    for (let j = 0; j <= 64; j++)
      ctx.lineTo(
        j * 8,
        y + 1.7 * Math.sin((Math.PI * j) / 32 + y * 0.14) + 0.37 * Math.sin((j * Math.PI) / 4 + i)
      )
    ctx.stroke()
  }
  const map = new T.CanvasTexture(grain)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
