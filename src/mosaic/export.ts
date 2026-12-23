import { brand } from '../brand'
import { paintMosaic } from './canvas'
import { civilRange, periodTitle } from '../dates'
import type { Period } from '../dates'
import type { MosaicConfig, RectangleBounds, RenderableRectangle } from './types'

export const exportFormats = {
  raw: { label: 'Raw mosaic', width: 2400, height: 3200 },
  gallery: { label: 'Gallery artwork', width: 2400, height: 3200 },
  story: { label: 'Instagram story', width: 1080, height: 1920 },
  notion: { label: 'Notion cover', width: 2400, height: 600 },
} as const

export type ExportFormat = keyof typeof exportFormats

export interface ExportCopy {
  title: string
  subtitle: string
}

interface CaptionLayout {
  textWidth: number
  titleY: number
  subtitleY: number
  titleSize: number
  subtitleSize: number
}

interface Frame extends CaptionLayout {
  color?: string
  creditY?: number
}

interface ExportLayout {
  format: ExportFormat
  width: number
  height: number
  monthColumns: number
  artwork: RectangleBounds
  frame?: Frame
  captionPlate?: { bounds: RectangleBounds; inset: number; text: CaptionLayout }
  cornerCredit?: { right: number; centerY: number; size: number }
}

const warmWhite = '#FBF8F1'

export function getExportLayout(
  format: ExportFormat,
  config: Pick<MosaicConfig, 'range' | 'monthColumns'>,
  hasCopy = true,
  showBrandCredit = true,
): ExportLayout {
  const { width, height } = exportFormats[format]
  const { monthColumns } = config

  if (format === 'gallery') {
    const artwork = { x: 300, y: 280, width: 1800, height: 2400 }
    const artworkBottom = artwork.y + artwork.height
    return {
      format, width, height, monthColumns, artwork,
      cornerCredit: showBrandCredit ? { right: artwork.x + artwork.width, centerY: height - 130, size: 32 } : undefined,
      frame: {
        color: warmWhite, textWidth: artwork.width, titleY: artworkBottom + 144, subtitleY: artworkBottom + 232,
        titleSize: 142, subtitleSize: 48,
      },
    }
  }

  if (format === 'story') {
    const artwork = { x: 126, y: 344, width: 828, height: 1104 }
    const artworkBottom = artwork.y + artwork.height
    const titleY = artworkBottom + 62
    return {
      format, width, height, monthColumns, artwork,
      frame: {
        textWidth: artwork.width, titleY, subtitleY: artworkBottom + (showBrandCredit ? 106 : 118),
        titleSize: 52, subtitleSize: 24, creditY: showBrandCredit ? (hasCopy ? artworkBottom + 145 : titleY) : undefined,
      },
    }
  }

  const notion = format === 'notion'
  const size = notion ? 14 : 32
  const inset = notion ? 20 : 30
  const captionTop = height - 154
  const captionPlate = notion ? {
    bounds: { x: width - inset - 250, y: captionTop, width: 250, height: showBrandCredit ? 134 : 104 },
    inset: 16,
    text: { textWidth: 218, titleY: captionTop + 58, subtitleY: captionTop + 87, titleSize: 46, subtitleSize: 25 },
  } : undefined

  return {
    format, width, height,
    monthColumns: notion ? civilRange(config.range).months : monthColumns,
    artwork: { x: 0, y: 0, width, height },
    captionPlate,
    cornerCredit: showBrandCredit ? {
      right: width - inset - (captionPlate?.inset ?? 0),
      centerY: notion ? height - 44 : height - inset - size / 2,
      size,
    } : undefined,
  }
}

export function getExportCopy(period: Period, overrides: Partial<ExportCopy> = {}): ExportCopy {
  const subtitle = period.kind === 'fall' || period.kind === 'spring' ? 'A semester of your time.'
    : period.kind === 'custom' ? 'A slice of your time.'
    : 'A year of your time.'
  return {
    title: overrides.title ?? periodTitle(period),
    subtitle: overrides.subtitle ?? subtitle,
  }
}

export function getExportFilename(period: Period, format: ExportFormat) {
  const slug = period.kind === 'custom'
    ? `custom-${period.range.start}-to-${period.range.end}`
    : periodTitle(period).toLowerCase().replace(/[ –]/g, '-')
  return `gcal-mosaic-${slug}-${format}.png`
}

export function getExportArtworkConfig(config: MosaicConfig, layout: ExportLayout): MosaicConfig {
  const { width, height } = layout.artwork
  if (layout.format === 'notion') {
    return { ...config, width, height, monthColumns: layout.monthColumns, dayRows: [civilRange(config.range).days] }
  }
  if (layout.monthColumns === config.monthColumns && width * config.height === height * config.width) return config
  return { ...config, width, height, monthColumns: layout.monthColumns }
}

const darkInk = { title: '#29262B', secondary: '#645E64' }
const lightInk = { title: '#FCFAF5', secondary: '#D6D0C7' }

function relativeLuminance(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function storyInk(background: string) {
  const luminance = relativeLuminance(background)
  const blackContrast = (luminance + 0.05) / 0.05
  const whiteContrast = 1.05 / (luminance + 0.05)
  const preferDark = blackContrast >= whiteContrast
  const preferred = preferDark ? darkInk : lightInk
  const fallback = preferDark ? '#000000' : '#FFFFFF'

  function readable(color: string) {
    const ink = relativeLuminance(color)
    const contrast = (Math.max(luminance, ink) + 0.05) / (Math.min(luminance, ink) + 0.05)
    return contrast >= 4.5 ? color : fallback
  }

  return { title: readable(preferred.title), secondary: readable(preferred.secondary) }
}

function paintCaption(
  context: CanvasRenderingContext2D,
  layout: ExportLayout,
  caption: CaptionLayout,
  copy: ExportCopy,
  ink: typeof darkInk,
) {
  const title = copy.title.trim()
  const subtitle = copy.subtitle.trim()
  const plate = layout.captionPlate
  const align = plate ? 'right' : layout.format === 'gallery' ? 'left' : 'center'
  const anchor = plate ? plate.bounds.x + plate.bounds.width - plate.inset
    : align === 'left' ? layout.artwork.x
    : layout.width / 2
  const serif = "Georgia, 'Times New Roman', serif"
  context.save()
  context.textAlign = align
  context.textBaseline = align === 'center' ? 'middle' : 'alphabetic'

  function line(text: string, y: number, size: number, fontFamily: string, color: string, fontStyle = '') {
    if (!text) return
    context.font = `${fontStyle}${size}px ${fontFamily}`
    const measuredWidth = context.measureText(text).width
    if (measuredWidth > caption.textWidth) context.font = `${fontStyle}${size * caption.textWidth / measuredWidth}px ${fontFamily}`
    // Align the visible lettering even when a serif glyph has a side bearing.
    const metrics = context.measureText(text)
    const x = align === 'left' ? anchor + (metrics.actualBoundingBoxLeft || 0)
      : align === 'right' ? anchor - (metrics.actualBoundingBoxRight || 0)
      : anchor
    context.fillStyle = color
    context.fillText(text, x, y, caption.textWidth)
  }

  line(title, caption.titleY, caption.titleSize, serif, ink.title)
  if (align !== 'center') line(subtitle, caption.subtitleY, caption.subtitleSize, serif, ink.secondary, 'italic ')
  else line(subtitle, title ? caption.subtitleY : caption.titleY, caption.subtitleSize, 'system-ui, sans-serif', ink.secondary)
  context.restore()
}

function paintBrandMark(context: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const padding = size * brand.markPadding / 25.6
  const columnWidth = (size - padding * 2) / brand.columns.length
  const markHeight = size - padding * 2
  context.fillStyle = brand.markColor
  context.fillRect(x, y, size, size)
  for (const [index, column] of brand.columns.entries()) {
    const left = x + padding + index * columnWidth
    for (const { start, end, color } of column) {
      context.fillStyle = color
      context.fillRect(left, y + padding + markHeight * start / 100, columnWidth, markHeight * (end - start) / 100)
    }
  }
}

function paintBrandCredit(
  context: CanvasRenderingContext2D,
  anchorX: number,
  centerY: number,
  { size = 22, corner = false, backdrop = false, color = darkInk.secondary } = {},
) {
  const gap = Math.round(size * 7 / 22)
  context.save()
  context.font = `650 ${Math.round(size * 21 / 22)}px system-ui, sans-serif`
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  const wordmarkWidth = context.measureText(brand.name).width
  const width = size + gap + wordmarkWidth
  const x = Math.round(anchorX - (corner ? width : width / 2))
  if (backdrop) {
    const padding = Math.round(size / 4)
    context.fillStyle = 'rgba(251, 248, 241, 0.86)'
    context.fillRect(x - padding, centerY - size / 2 - padding, Math.ceil(width) + padding * 2, size + padding * 2)
  }
  paintBrandMark(context, x, centerY - size / 2, size)
  context.fillStyle = color
  context.fillText(brand.name, x + size + gap, centerY)
  context.restore()
}

export function paintExport(
  context: CanvasRenderingContext2D,
  layout: ExportLayout,
  config: MosaicConfig,
  rectangles: readonly RenderableRectangle[],
  copy: ExportCopy,
) {
  if (layout.frame) {
    context.fillStyle = layout.frame.color ?? config.backgroundColor
    context.fillRect(0, 0, layout.width, layout.height)
  }

  paintMosaic(context, config, rectangles, layout.artwork)
  if (layout.frame) {
    const ink = layout.format === 'story' ? storyInk(config.backgroundColor) : darkInk
    if (copy.title.trim() || copy.subtitle.trim()) paintCaption(context, layout, layout.frame, copy, ink)
    if (layout.frame.creditY !== undefined) {
      paintBrandCredit(context, layout.width / 2, layout.frame.creditY, { color: ink.secondary })
    }
  }
  if (layout.captionPlate) {
    const { bounds: { x, y, width, height }, text } = layout.captionPlate
    context.fillStyle = warmWhite
    context.fillRect(x, y, width, height)
    paintCaption(context, layout, text, copy, darkInk)
  }
  if (layout.cornerCredit) {
    const { right, centerY, size } = layout.cornerCredit
    paintBrandCredit(context, right, centerY, { size, corner: true, backdrop: !layout.frame && !layout.captionPlate })
  }
}
