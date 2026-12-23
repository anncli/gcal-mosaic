import { brand } from '../brand'
import { paintMosaic } from './canvas'
import { defaultMosaicSettings, monthsPerYear } from './config'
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

interface Frame {
  color: string
  textWidth: number
  titleY: number
  subtitleY: number
  titleSize: number
  subtitleSize: number
  creditY?: number
}

interface ExportLayout {
  format: ExportFormat
  width: number
  height: number
  monthColumns: number
  artwork: RectangleBounds
  frame?: Frame
  cornerCredit?: { right: number; centerY: number; size: number }
}

export function getExportLayout(format: ExportFormat, hasCopy = true, showBrandCredit = true): ExportLayout {
  const { width, height } = exportFormats[format]
  const { monthColumns } = defaultMosaicSettings

  if (format === 'gallery') {
    const artwork = { x: 300, y: 280, width: 1800, height: 2400 }
    const artworkBottom = artwork.y + artwork.height
    return {
      format, width, height, monthColumns, artwork,
      cornerCredit: showBrandCredit ? { right: artwork.x + artwork.width, centerY: height - 130, size: 32 } : undefined,
      frame: {
        color: '#FBF8F1', textWidth: artwork.width, titleY: artworkBottom + 144, subtitleY: artworkBottom + 232,
        titleSize: 142, subtitleSize: 48,
      },
    }
  }

  if (format === 'story') {
    return {
      format, width, height, monthColumns,
      artwork: { x: 126, y: 408, width: 828, height: 1104 },
      frame: {
        color: '#F8F5EF', textWidth: 828, titleY: 1574, subtitleY: showBrandCredit ? 1618 : 1630,
        titleSize: 52, subtitleSize: 24, creditY: showBrandCredit ? (hasCopy ? 1657 : 1574) : undefined,
      },
    }
  }

  const size = format === 'notion' ? 22 : 32
  const inset = format === 'notion' ? 20 : 30
  return {
    format, width, height,
    monthColumns: format === 'notion' ? monthsPerYear : monthColumns,
    artwork: { x: 0, y: 0, width, height },
    cornerCredit: showBrandCredit ? { right: width - inset, centerY: height - inset - size / 2, size } : undefined,
  }
}

export function getExportCopy(year: number, overrides: Partial<ExportCopy> = {}): ExportCopy {
  return {
    title: overrides.title ?? String(year),
    subtitle: overrides.subtitle ?? 'A year of your time.',
  }
}

export function getExportArtworkConfig(config: MosaicConfig, layout: ExportLayout): MosaicConfig {
  const { width, height } = layout.artwork
  if (layout.monthColumns === config.monthColumns && width * config.height === height * config.width) return config
  return { ...config, width, height, monthColumns: layout.monthColumns }
}

function paintCaption(
  context: CanvasRenderingContext2D,
  layout: ExportLayout,
  frame: Frame,
  copy: ExportCopy,
) {
  const title = copy.title.trim()
  const subtitle = copy.subtitle.trim()
  const gallery = layout.format === 'gallery'
  const serif = "Georgia, 'Times New Roman', serif"
  context.save()
  context.textAlign = gallery ? 'left' : 'center'
  context.textBaseline = gallery ? 'alphabetic' : 'middle'

  function line(text: string, y: number, size: number, fontFamily: string, color: string, fontStyle = '') {
    if (!text) return
    context.font = `${fontStyle}${size}px ${fontFamily}`
    const measuredWidth = context.measureText(text).width
    if (measuredWidth > frame.textWidth) context.font = `${fontStyle}${size * frame.textWidth / measuredWidth}px ${fontFamily}`
    // Align the ink with the artwork even when a serif glyph has a side bearing.
    const x = gallery ? layout.artwork.x + (context.measureText(text).actualBoundingBoxLeft || 0) : layout.width / 2
    context.fillStyle = color
    context.fillText(text, x, y, frame.textWidth)
  }

  line(title, frame.titleY, frame.titleSize, serif, '#29262B')
  if (gallery) line(subtitle, frame.subtitleY, frame.subtitleSize, serif, '#645E64', 'italic ')
  else line(subtitle, title ? frame.subtitleY : frame.titleY, frame.subtitleSize, 'system-ui, sans-serif', '#645E64')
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

function paintBrandCredit(context: CanvasRenderingContext2D, anchorX: number, centerY: number, size = 22, corner = false, backdrop = false) {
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
  context.fillStyle = '#645E64'
  context.fillText(brand.name, x + size + gap, centerY)
  context.restore()
}

export function paintExport(
  context: CanvasRenderingContext2D,
  layout: ExportLayout,
  config: MosaicConfig,
  rectangles: readonly RenderableRectangle[],
  overrides: Partial<ExportCopy> = {},
) {
  if (layout.frame) {
    context.fillStyle = layout.frame.color
    context.fillRect(0, 0, layout.width, layout.height)
  }

  paintMosaic(context, config, rectangles, layout.artwork)
  if (layout.frame) {
    const copy = getExportCopy(config.year, overrides)
    if (copy.title.trim() || copy.subtitle.trim()) paintCaption(context, layout, layout.frame, copy)
  }
  if (layout.frame?.creditY !== undefined) paintBrandCredit(context, layout.width / 2, layout.frame.creditY)
  if (layout.cornerCredit) {
    const { right, centerY, size } = layout.cornerCredit
    paintBrandCredit(context, right, centerY, size, true, !layout.frame)
  }
}
