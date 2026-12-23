import { defaultMosaicSettings, monthRegions } from './config'
import { paintTexture } from './texture'
import type { MosaicConfig, RectangleBounds, RenderableRectangle } from './types'

const monthLabels = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

function pixelEdge(value: number) {
  // Absorb floating-point noise at shared half-pixel edges.
  return Math.round(value + 1e-9)
}

function paintMonthLabels(context: CanvasRenderingContext2D, config: MosaicConfig, bounds: RectangleBounds) {
  const regions = monthRegions(config)
  const scaleX = bounds.width / config.width
  const scaleY = bounds.height / config.height
  const landscape = bounds.width > bounds.height
  const labelSize = landscape ? bounds.height * 0.05 : Math.min(bounds.width / 3, bounds.height / 4) * 0.085
  const inset = labelSize * 0.7

  context.save()
  context.textAlign = 'left'
  context.textBaseline = 'top'
  context.lineJoin = 'round'
  context.strokeStyle = '#F8F5EF'
  context.fillStyle = '#494443'

  for (const { first, x: left, y: top, width } of regions) {
    const label = monthLabels[first.month - 1]
    const visibleWidth = width * scaleX
    const horizontalInset = Math.min(inset, visibleWidth * 0.12)
    context.font = `600 ${labelSize}px system-ui, sans-serif`
    const fullWidth = context.measureText(label).width + labelSize * 0.2
    const fit = Math.min(1, (visibleWidth - 2 * horizontalInset) / fullWidth)
    // A few selected days can be too narrow for a legible label at this scale.
    if (fit < 0.65) continue

    const fontSize = labelSize * fit
    context.font = `600 ${fontSize}px system-ui, sans-serif`
    context.lineWidth = fontSize * 0.2
    const x = bounds.x + left * scaleX + horizontalInset
    const y = bounds.y + top * scaleY + inset
    context.strokeText(label, x, y)
    context.fillText(label, x, y)
  }

  context.restore()
}

export function paintMosaic(
  context: CanvasRenderingContext2D,
  config: MosaicConfig,
  rectangles: readonly RenderableRectangle[],
  bounds: RectangleBounds = { x: 0, y: 0, width: context.canvas.width, height: context.canvas.height },
) {
  const { x, y, width, height } = bounds
  const scaleX = width / config.width
  const scaleY = height / config.height

  context.fillStyle = config.backgroundColor
  context.fillRect(x, y, width, height)

  if (config.backgroundStyle === 'textured') paintTexture(context, config.backgroundColor, bounds)

  for (const rectangle of rectangles) {
    const left = pixelEdge(rectangle.x * scaleX)
    const top = pixelEdge(rectangle.y * scaleY)
    const right = pixelEdge((rectangle.x + rectangle.width) * scaleX)
    const bottom = pixelEdge((rectangle.y + rectangle.height) * scaleY)

    context.fillStyle = rectangle.color
    context.fillRect(x + left, y + top, right - left, bottom - top)
  }

  if (config.showMonthLabels ?? defaultMosaicSettings.showMonthLabels) {
    paintMonthLabels(context, config, bounds)
  }
}
