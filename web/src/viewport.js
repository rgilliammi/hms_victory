import { Vector2 } from 'three'

const size = new Vector2()

// Assigning the same width or height still clears a canvas. Quality
// selection, overlays and duplicate resize events may all ask for the
// same surface. Inspect the renderer itself so exports and XR transitions
// which changed its size outside the UI are restored correctly.
export function fitViewport(renderer, width, height, ratio) {
  renderer.getSize(size)
  const canvas = renderer.domElement
  if (
    size.x === width &&
    size.y === height &&
    renderer.getPixelRatio() === ratio &&
    canvas.width === Math.floor(width * ratio) &&
    canvas.height === Math.floor(height * ratio)
  )
    return
  renderer.setDrawingBufferSize(width, height, ratio)
}
