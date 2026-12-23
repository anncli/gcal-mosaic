import { describe, expect, it } from 'vitest'
import { brand } from '../brand'
import { defaultMosaicSettings } from './config'
import { getExportArtworkConfig, getExportCopy, getExportLayout, paintExport } from './export'
import { calculateMosaic } from './geometry'
import type { CalendarEvent, MosaicConfig } from './types'

const config: MosaicConfig = {
  ...defaultMosaicSettings,
  year: 2026,
  timeZone: 'America/New_York',
  calendarIds: ['art'],
  visibleStartHour: 6,
  visibleEndHour: 22,
  timeMode: 'compressed',
  unoccupiedTimeScale: 0.25,
  backgroundColor: '#CDC0A9',
  backgroundStyle: 'textured',
  showMonthLabels: false,
}

const events: CalendarEvent[] = Array.from({ length: 12 }, (_, index) => {
  const month = String(index + 1).padStart(2, '0')
  return {
    id: month,
    calendarId: 'art',
    startMs: Date.parse(`2026-${month}-01T15:00:00Z`),
    endMs: Date.parse(`2026-${month}-01T16:00:00Z`),
    color: '#B54031',
    allDay: false,
  }
})

describe('export layouts', () => {
  it.each([
    ['raw', 2400, 3200, 3], ['gallery', 2400, 3200, 3],
    ['story', 1080, 1920, 3], ['notion', 2400, 600, 12],
  ] as const)('sets the output and month grid for %s', (format, width, height, monthColumns) => {
    expect(getExportLayout(format)).toMatchObject({ width, height, monthColumns })
  })

  it.each(['raw', 'notion'] as const)('leaves %s edge to edge, including when copy exists', (format) => {
    const layout = getExportLayout(format, true)
    expect(layout.artwork).toEqual({ x: 0, y: 0, width: layout.width, height: layout.height })
    expect(layout.frame).toBeUndefined()
  })

  it('reserves balanced gallery margins and keeps the artwork fixed when text is customized', () => {
    const defaultLayout = getExportLayout('gallery')
    const { artwork, frame } = getExportLayout('gallery', true)
    expect(defaultLayout.artwork).toEqual({ x: 300, y: 280, width: 1800, height: 2400 })
    expect(artwork).toEqual(defaultLayout.artwork)
    expect(frame!.titleY - frame!.titleSize).toBeGreaterThan(artwork.y + artwork.height)
    expect(frame!.subtitleY).toBeLessThan(defaultLayout.height - 250)
  })

  it('follows the current year until the title is customized and restores that year without overrides', () => {
    expect(getExportCopy(2026)).toEqual({ title: '2026', subtitle: 'A year of your time.' })
    expect(getExportCopy(2027, { subtitle: 'A new season' })).toEqual({ title: '2027', subtitle: 'A new season' })
    expect(getExportCopy(2027, { title: 'Field notes' }).title).toBe('Field notes')
    expect(getExportCopy(2027, {})).toEqual({ title: '2027', subtitle: 'A year of your time.' })
  })

  it('raises the Story artwork and keeps its captions within the safe area', () => {
    const { width, height, artwork, frame } = getExportLayout('story', true)
    expect(artwork).toEqual(getExportLayout('story').artwork)
    expect(artwork.width / artwork.height).toBe(3 / 4)
    expect(artwork.x * 2 + artwork.width).toBe(width)
    expect(artwork.y).toBe(344)
    expect(artwork.y * 2 + artwork.height).toBeLessThan(height)
    expect(frame!.titleY - (artwork.y + artwork.height)).toBe(62)
    expect(frame!.subtitleY - frame!.titleY).toBe(44)
    expect(artwork.y).toBeGreaterThanOrEqual(250)
    expect(frame!.titleY - frame!.titleSize / 2).toBeGreaterThan(artwork.y + artwork.height)
    expect(frame!.subtitleY + frame!.subtitleSize / 2).toBeLessThanOrEqual(height - 250)
  })

  it('keeps the Story wordmark separate from the other formats’ corner logos', () => {
    const credited = getExportLayout('story', true)
    const hidden = getExportLayout('story', true, false)
    expect(credited.artwork).toEqual(hidden.artwork)
    expect(credited.frame!.creditY).toBeGreaterThan(credited.frame!.subtitleY)
    expect(getExportLayout('story').frame!.creditY).toBe(credited.frame!.creditY)
    expect(getExportLayout('story', false).frame!.creditY).toBeLessThan(credited.frame!.creditY!)
    expect(hidden.frame).toMatchObject({ subtitleY: 1566, creditY: undefined })
    for (const format of ['raw', 'gallery', 'notion'] as const) {
      const layout = getExportLayout(format)
      expect(layout.frame?.creditY).toBeUndefined()
      expect(layout.cornerCredit).toBeDefined()
      expect(layout.cornerCredit!.right).toBeLessThan(layout.width)
      expect(layout.cornerCredit!.centerY + layout.cornerCredit!.size / 2).toBeLessThan(layout.height)
      expect(getExportLayout(format, true, false).cornerCredit).toBeUndefined()
    }
    expect(getExportLayout('gallery').cornerCredit!.centerY).toBeGreaterThan(2912)
  })
})

describe('export artwork', () => {
  it.each(['raw', 'gallery', 'story'] as const)('reuses the unchanged portrait configuration for %s', (format) => {
    expect(getExportArtworkConfig(config, getExportLayout(format, true))).toBe(config)
  })

  it('recalculates Notion months in chronological order while preserving the active settings', () => {
    const artworkConfig = getExportArtworkConfig(config, getExportLayout('notion'))
    expect(artworkConfig).toEqual({ ...config, width: 2400, height: 600, monthColumns: 12 })

    const rectangles = calculateMosaic(events, artworkConfig)
    expect(rectangles.map(({ x }) => x)).toEqual(events.map((_, index) => index * 200))
    expect(rectangles.every(({ y, height, color }) => y >= 0 && y + height <= 600 && color === '#B54031')).toBe(true)
    const clock = calculateMosaic(events, { ...artworkConfig, timeMode: 'clock' })
    expect(rectangles[0].height).toBeGreaterThan(clock[0].height)
    expect(calculateMosaic(events, { ...artworkConfig, calendarIds: [] })).toEqual([])
  })

  it('paints the frame, unscaled artwork, and fitted copy directly into the target canvas', () => {
    const layout = getExportLayout('gallery', true, false)
    const rectangles = [{ x: 0, y: 0, width: 1, height: 1, color: '#B54031' }]
    const fills: { color: string; bounds: number[] }[] = []
    const captions: { text: string; x: number; y: number; width: number; font: string }[] = []
    const context = {
      canvas: { width: layout.width, height: layout.height },
      fillStyle: '',
      font: '',
      save() {},
      restore() {},
      fillRect(...bounds: number[]) { fills.push({ color: this.fillStyle, bounds }) },
      measureText(text: string) { return { width: text === 'Long title' ? 3600 : 100, actualBoundingBoxLeft: text === 'Long title' ? -6 : 0 } },
      fillText(text: string, x: number, y: number, width: number) { captions.push({ text, x, y, width, font: this.font }) },
    }
    paintExport(context as unknown as CanvasRenderingContext2D, layout, config, rectangles, { title: ' Long title ', subtitle: '2026' })

    expect(fills[0]).toEqual({ color: '#FBF8F1', bounds: [0, 0, 2400, 3200] })
    expect(fills[1]).toEqual({ color: config.backgroundColor, bounds: [300, 280, 1800, 2400] })
    expect(fills.at(-1)).toEqual({ color: '#B54031', bounds: [300, 280, 600, 600] })
    for (const { bounds: [x, y, width, height] } of fills.slice(2, -1)) {
      expect(x).toBeGreaterThanOrEqual(300)
      expect(y).toBeGreaterThanOrEqual(280)
      expect(x + width).toBeLessThanOrEqual(2100)
      expect(y + height).toBeLessThanOrEqual(2680)
    }
    expect(captions).toEqual([
      { text: 'Long title', x: 294, y: 2824, width: 1800, font: "71px Georgia, 'Times New Roman', serif" },
      { text: '2026', x: 300, y: 2912, width: 1800, font: "italic 48px Georgia, 'Times New Roman', serif" },
    ])

    captions.length = 0
    paintExport(context as unknown as CanvasRenderingContext2D, layout, { ...config, year: 2027 }, [])
    expect(captions.map(({ text, x }) => [text, x])).toEqual([['2027', 300], ['A year of your time.', 300]])

    for (const format of ['raw', 'gallery', 'notion'] as const) {
      captions.length = 0
      paintExport(context as unknown as CanvasRenderingContext2D, getExportLayout(format), config, [])
      expect(captions.at(-1)?.text).toBe('GCal Mosaic')
    }
  })

  it.each([true, false])('right-aligns Notion text on one panel with watermark enabled = %s', (showWatermark) => {
    const layout = getExportLayout('notion', true, showWatermark)
    const fills: { color: string; bounds: number[] }[] = []
    const captions: { text: string; x: number; y: number; align: string }[] = []
    const context = {
      canvas: { width: layout.width, height: layout.height },
      fillStyle: '',
      textAlign: '',
      save() {},
      restore() {},
      fillRect(...bounds: number[]) { fills.push({ color: this.fillStyle, bounds }) },
      measureText() { return { width: 120, actualBoundingBoxRight: 2 } },
      fillText(text: string, x: number, y: number) { captions.push({ text, x, y, align: this.textAlign }) },
    }
    paintExport(context as unknown as CanvasRenderingContext2D, layout, {
      ...getExportArtworkConfig(config, layout), year: 2027, backgroundStyle: 'solid',
    }, [])

    expect(fills.slice(0, 2)).toEqual([
      { color: config.backgroundColor, bounds: [0, 0, 2400, 600] },
      { color: '#FBF8F1', bounds: [2130, 446, 250, showWatermark ? 134 : 104] },
    ])
    expect(captions.slice(0, 2)).toEqual([
      { text: '2027', x: 2362, y: 504, align: 'right' },
      { text: 'A year of your time.', x: 2362, y: 533, align: 'right' },
    ])
    expect(fills.filter(({ color }) => color === '#FBF8F1')).toHaveLength(1)
    if (showWatermark) {
      expect(fills[2]).toEqual({ color: brand.markColor, bounds: [2226, 549, 14, 14] })
      expect(captions[2]).toEqual({ text: brand.name, x: 2244, y: 556, align: 'left' })
    } else {
      expect(fills).toHaveLength(2)
      expect(captions).toHaveLength(2)
    }
  })

  it.each([
    ['#F3EFE6', '#29262B', '#645E64'],
    ['#252234', '#FCFAF5', '#D6D0C7'],
    ['#777777', '#000000', '#000000'],
    ['#757575', '#FFFFFF', '#FFFFFF'],
  ])('paints the Story frame in %s and adapts all text colors', (backgroundColor, titleInk, secondaryInk) => {
    const layout = getExportLayout('story')
    const fills: { color: string; bounds: number[] }[] = []
    const textColors: string[] = []
    const context = {
      canvas: { width: layout.width, height: layout.height },
      fillStyle: '',
      save() {},
      restore() {},
      fillRect(...bounds: number[]) { fills.push({ color: this.fillStyle, bounds }) },
      measureText() { return { width: 120 } },
      fillText() { textColors.push(this.fillStyle) },
    }

    paintExport(context as unknown as CanvasRenderingContext2D, layout, { ...config, backgroundColor }, [])

    expect(fills[0]).toEqual({ color: backgroundColor, bounds: [0, 0, 1080, 1920] })
    expect(fills[1]).toEqual({ color: backgroundColor, bounds: [126, 344, 828, 1104] })
    const tiles = fills.filter(({ color }) => color.startsWith('rgb('))
    expect(tiles.length).toBeGreaterThan(0)
    for (const { bounds: [x, y, width, height] } of tiles) {
      expect(x).toBeGreaterThanOrEqual(126)
      expect(y).toBeGreaterThanOrEqual(344)
      expect(x + width).toBeLessThanOrEqual(954)
      expect(y + height).toBeLessThanOrEqual(1448)
    }
    expect(textColors).toEqual([titleInk, secondaryInk, secondaryInk])
  })

  it('paints the shared logo and wordmark below the Story mosaic and captions inside the safe area', () => {
    const layout = getExportLayout('story', true)
    const fills: { color: string; x: number; y: number; width: number; height: number }[] = []
    const captions: { text: string; x: number; y: number }[] = []
    const context = {
      canvas: { width: layout.width, height: layout.height },
      fillStyle: '',
      save() {},
      restore() {},
      fillRect(x: number, y: number, width: number, height: number) { fills.push({ color: this.fillStyle, x, y, width, height }) },
      measureText() { return { width: 120 } },
      fillText(text: string, x: number, y: number) { captions.push({ text, x, y }) },
    }
    const canvasContext = context as unknown as CanvasRenderingContext2D
    const settings = { ...config, backgroundStyle: 'solid' } as const
    const copy = { title: 'A year in color', subtitle: '2026' }

    paintExport(canvasContext, layout, settings, [], copy)
    const [mark, ...blocks] = fills.slice(2)
    const wordmark = captions.at(-1)!
    expect(mark.color).toBe(brand.markColor)
    expect(mark.y).toBeGreaterThan(layout.artwork.y + layout.artwork.height)
    expect(mark.y).toBeGreaterThan(layout.frame!.subtitleY + layout.frame!.subtitleSize / 2)
    expect(mark.y + mark.height).toBeLessThanOrEqual(layout.height - 250)
    expect(blocks.map(({ color }) => color)).toEqual(brand.columns.flatMap((column) => column.map(({ color }) => color)))
    expect(wordmark).toEqual({ text: brand.name, x: mark.x + mark.width + 7, y: mark.y + mark.height / 2 })
    expect(Math.abs((mark.x + wordmark.x + 120) / 2 - layout.width / 2)).toBeLessThanOrEqual(0.5)

    fills.length = 0
    captions.length = 0
    paintExport(canvasContext, getExportLayout('story', true, false), settings, [], copy)
    expect(fills).toHaveLength(2)
    expect(captions.map(({ text }) => text)).toEqual(['A year in color', '2026'])

    captions.length = 0
    paintExport(canvasContext, getExportLayout('story'), settings, [])
    expect(captions.map(({ text }) => text)).toEqual(['2026', 'A year of your time.', brand.name])
  })
})
