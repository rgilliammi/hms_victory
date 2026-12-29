import { textureContext } from './texels.js'
export function floorcloth(T, scale = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(1536 * scale)
  canvas.height = Math.round(1280 * scale)
  const c = textureContext(canvas),
    indigo = '#182331',
    wine = '#762d22',
    cream = '#d2b67c',
    vermilion = '#ad5235',
    sage = '#707858'
  c.scale(canvas.width / 1536, canvas.height / 1280)
  c.fillStyle = '#602d25'
  c.fillRect(0, 0, 1536, 1280)
  function diamond(x, y, r, k) {
    c.beginPath()
    c.moveTo(x, y - r)
    c.lineTo(x + r, y)
    c.lineTo(x, y + r)
    c.lineTo(x - r, y)
    c.closePath()
    c.fillStyle = k
    c.fill()
  }
  function rose(x, y, r) {
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4
      diamond(x + 0.64 * r * Math.cos(a), y + 0.64 * r * Math.sin(a), r * 0.255, j % 2 ? vermilion : cream)
    }
    diamond(x, y, 0.39 * r, indigo)
    diamond(x, y, 0.22 * r, sage)
    diamond(x, y, 0.097 * r, cream)
  }
  for (let j = 0; j < 22; j++)
    for (let i = 0; i < 26; i++) {
      const x = i * 64 + (j % 2) * 32,
        y = j * 60
      diamond(x, y, 27, indigo)
      rose(x, y, 22)
    }
  for (const [pad, width, dye] of [
    [0, 14, indigo],
    [16, 7, cream],
    [24, 8, wine],
    [34, 69, indigo],
    [105, 5, sage],
    [113, 9, cream],
    [124, 7, indigo],
  ]) {
    c.lineWidth = width
    c.strokeStyle = dye
    c.strokeRect(pad + width / 2, pad + width / 2, 1536 - pad * 2 - width, 1280 - pad * 2 - width)
  }
  for (let i = 0; i < 23; i++) for (const y of [68, 1212]) rose(64 + 64 * i, y, 34)
  for (let i = 1; i < 18; i++) for (const x of [64, 1472]) rose(x, 68 + 63.56 * i, 34)
  for (const [r, k] of [
    [320, cream],
    [307, wine],
    [284, indigo],
    [238, cream],
    [219, wine],
    [170, indigo],
  ])
    diamond(768, 640, r, k)
  rose(768, 640, 161)
  // Duller areas in the pile around the chairs.
  const rand = (i) => Math.abs(Math.sin(i * 971.34) * 3243.718) % 1
  for (let i = 0; i < 47000; i++) {
    c.fillStyle = i % 2 ? 'rgba(221,189,146,.094)' : 'rgba(29,18,11,.13)'
    c.fillRect(rand(i) * 1536, rand(i + 867) * 1280, 2 + rand(i + 452) * 7, 1.23)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
