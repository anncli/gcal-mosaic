import type { MosaicConfig, RenderableRectangle } from './types'

function pixelEdge(value: number) {
  // Absorb floating-point noise at shared half-pixel edges.
  return Math.round(value + 1e-9)
}

export function paintMosaic(
  context: CanvasRenderingContext2D,
  config: MosaicConfig,
  rectangles: readonly RenderableRectangle[],
) {
  const { width, height } = context.canvas
  const scaleX = width / config.width
  const scaleY = height / config.height

  context.fillStyle = config.backgroundColor
  context.fillRect(0, 0, width, height)

  for (const rectangle of rectangles) {
    const left = pixelEdge(rectangle.x * scaleX)
    const top = pixelEdge(rectangle.y * scaleY)
    const right = pixelEdge((rectangle.x + rectangle.width) * scaleX)
    const bottom = pixelEdge((rectangle.y + rectangle.height) * scaleY)

    context.fillStyle = rectangle.color
    context.fillRect(left, top, right - left, bottom - top)
  }
}
