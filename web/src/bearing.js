import { textureContext } from './texels.js'
export function northAngle(yaw) {
  return ((77 - 90) * Math.PI) / 180 - yaw
}
export function compassFace() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const c = textureContext(canvas)
  c.fillStyle = '#e4cca0'
  c.fillRect(0, 0, 768, 768)
  c.translate(384, 384)
  c.strokeStyle = '#332619'
  c.lineWidth = 3
  for (const r of [365, 356, 327, 280, 270, 250, 164, 77, 48]) {
    c.beginPath()
    c.arc(0, 0, r, 0, 7)
    c.stroke()
  }
  for (let i = 0; i < 360; i++) {
    c.rotate(Math.PI / 180)
    c.fillStyle = '#282123'
    c.fillRect(-1, -355, i % 5 ? 1 : 3, i % 10 ? (i % 5 ? 9 : 21) : 29)
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < 32; i++) {
    c.save()
    c.rotate((i * Math.PI) / 16)
    const a = i % 4 === 0 ? 246 : i % 2 === 0 ? 183 : 124
    for (const s of [-1, 1]) {
      c.fillStyle = s < 0 ? '#252729' : i === 0 ? '#872e1e' : '#cfab62'
      c.beginPath()
      c.moveTo(0, -a)
      c.lineTo(s * (i % 4 === 0 ? 23 : 10), -55)
      c.lineTo(0, -25)
      c.closePath()
      c.fill()
      c.stroke()
    }
    if (!(i % 4)) {
      c.font = 'bold 39px Georgia'
      c.fillStyle = i ? '#211d18' : '#932817'
      c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 4], 0, -304)
    }
    c.restore()
  }
  return canvas
}
