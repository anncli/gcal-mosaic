import { defaultMosaicSettings, monthSize } from './config'
import { paintTexture } from './texture'
import type { MosaicConfig, RenderableRectangle } from './types'

const monthLabels = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

function pixelEdge(value: number) {
  // Absorb floating-point noise at shared half-pixel edges.
  return Math.round(value + 1e-9)
}

function paintMonthLabels(context: CanvasRenderingContext2D, config: MosaicConfig, scaleX: number, scaleY: number) {
  const { monthWidth, monthHeight } = monthSize(config)
  const regionWidth = monthWidth * scaleX
  const regionHeight = monthHeight * scaleY
  const fontSize = Math.min(regionWidth, regionHeight) * 0.085
  const inset = fontSize * 0.7

  context.save()
  context.font = `600 ${fontSize}px system-ui, sans-serif`
  context.textAlign = 'left'
  context.textBaseline = 'top'
  context.lineJoin = 'round'
  context.lineWidth = fontSize * 0.2
  context.strokeStyle = '#F8F5EF'
  context.fillStyle = '#494443'

  for (const [index, label] of monthLabels.entries()) {
    const x = (index % config.monthColumns) * regionWidth + inset
    const y = Math.floor(index / config.monthColumns) * regionHeight + inset
    context.strokeText(label, x, y)
    context.fillText(label, x, y)
  }

  context.restore()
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

  if (config.backgroundStyle === 'textured') paintTexture(context, config.backgroundColor)

  for (const rectangle of rectangles) {
    const left = pixelEdge(rectangle.x * scaleX)
    const top = pixelEdge(rectangle.y * scaleY)
    const right = pixelEdge((rectangle.x + rectangle.width) * scaleX)
    const bottom = pixelEdge((rectangle.y + rectangle.height) * scaleY)

    context.fillStyle = rectangle.color
    context.fillRect(left, top, right - left, bottom - top)
  }

  if (config.showMonthLabels ?? defaultMosaicSettings.showMonthLabels) {
    paintMonthLabels(context, config, scaleX, scaleY)
  }
}
