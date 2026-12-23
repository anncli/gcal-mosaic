import { presetPeriod } from '../dates'
import { describe, expect, it } from 'vitest'
import { brand } from '../brand'
import { defaultMosaicSettings } from './config'
import { getExportArtworkConfig, getExportCopy, getExportFilename, getExportLayout, paintExport } from './export'
import { calculateMosaic } from './geometry'
import type { CalendarEvent, MosaicConfig } from './types'

const config: MosaicConfig = {
  ...defaultMosaicSettings,
  range: presetPeriod('calendar', 2026).range,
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

const annualCopy = getExportCopy(presetPeriod('calendar', 2026))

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
    expect(getExportLayout(format, config)).toMatchObject({ width, height, monthColumns })
  })

  it.each(['raw', 'notion'] as const)('leaves %s edge to edge, including when copy exists', (format) => {
    const layout = getExportLayout(format, config, true)
    expect(layout.artwork).toEqual({ x: 0, y: 0, width: layout.width, height: layout.height })
    expect(layout.frame).toBeUndefined()
  })

  it('reserves balanced gallery margins and keeps the artwork fixed when text is customized', () => {
    const defaultLayout = getExportLayout('gallery', config)
    const { artwork, frame } = getExportLayout('gallery', config, true)
    expect(defaultLayout.artwork).toEqual({ x: 300, y: 280, width: 1800, height: 2400 })
    expect(artwork).toEqual(defaultLayout.artwork)
    expect(frame!.titleY - frame!.titleSize).toBeGreaterThan(artwork.y + artwork.height)
    expect(frame!.subtitleY).toBeLessThan(defaultLayout.height - 250)
  })

  it('follows the current year until the title is customized and restores that year without overrides', () => {
    expect(getExportCopy(presetPeriod('calendar', 2026))).toEqual({ title: '2026', subtitle: 'A year of your time.' })
    expect(getExportCopy(presetPeriod('calendar', 2027), { subtitle: 'A new season' })).toEqual({ title: '2027', subtitle: 'A new season' })
    expect(getExportCopy(presetPeriod('calendar', 2027), { title: 'Field notes' }).title).toBe('Field notes')
    expect(getExportCopy(presetPeriod('calendar', 2027), {})).toEqual({ title: '2027', subtitle: 'A year of your time.' })
  })

  it('raises the Story artwork and keeps its captions within the safe area', () => {
    const { width, height, artwork, frame } = getExportLayout('story', config, true)
    expect(artwork).toEqual(getExportLayout('story', config).artwork)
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
    const credited = getExportLayout('story', config, true)
    const hidden = getExportLayout('story', config, true, false)
    expect(credited.artwork).toEqual(hidden.artwork)
    expect(credited.frame!.creditY).toBeGreaterThan(credited.frame!.subtitleY)
    expect(getExportLayout('story', config).frame!.creditY).toBe(credited.frame!.creditY)
    expect(getExportLayout('story', config, false).frame!.creditY).toBeLessThan(credited.frame!.creditY!)
    expect(hidden.frame).toMatchObject({ subtitleY: 1566, creditY: undefined })
    for (const format of ['raw', 'gallery', 'notion'] as const) {
      const layout = getExportLayout(format, config)
      expect(layout.frame?.creditY).toBeUndefined()
      expect(layout.cornerCredit).toBeDefined()
      expect(layout.cornerCredit!.right).toBeLessThan(layout.width)
      expect(layout.cornerCredit!.centerY + layout.cornerCredit!.size / 2).toBeLessThan(layout.height)
      expect(getExportLayout(format, config, true, false).cornerCredit).toBeUndefined()
    }
    expect(getExportLayout('gallery', config).cornerCredit!.centerY).toBeGreaterThan(2912)
  })
})

describe('export artwork', () => {
  it.each(['raw', 'gallery', 'story'] as const)('reuses the unchanged portrait configuration for %s', (format) => {
    expect(getExportArtworkConfig(config, getExportLayout(format, config, true))).toBe(config)
  })

  it('recalculates Notion months in chronological order while preserving the active settings', () => {
    const artworkConfig = getExportArtworkConfig(config, getExportLayout('notion', config))
    expect(artworkConfig).toEqual({ ...config, width: 2400, height: 600, monthColumns: 12, dayRows: [365] })

    const rectangles = calculateMosaic(events, artworkConfig)
    const starts = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    for (const [index, rect] of rectangles.entries()) {
      expect(rect.x).toBeCloseTo(starts[index] * 2400 / 365)
      expect(rect.width).toBeCloseTo(2400 / 365)
    }
    expect(rectangles.every(({ y, height, color }) => y >= 0 && y + height <= 600 && color === '#B54031')).toBe(true)
    const clock = calculateMosaic(events, { ...artworkConfig, timeMode: 'clock' })
    expect(rectangles[0].height).toBeGreaterThan(clock[0].height)
    expect(calculateMosaic(events, { ...artworkConfig, calendarIds: [] })).toEqual([])
  })

  it('paints the frame, unscaled artwork, and fitted copy directly into the target canvas', () => {
    const layout = getExportLayout('gallery', config, true, false)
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
    paintExport(context as unknown as CanvasRenderingContext2D, layout, config, [], getExportCopy(presetPeriod('calendar', 2027)))
    expect(captions.map(({ text, x }) => [text, x])).toEqual([['2027', 300], ['A year of your time.', 300]])

    for (const format of ['raw', 'gallery', 'notion'] as const) {
      captions.length = 0
      paintExport(context as unknown as CanvasRenderingContext2D, getExportLayout(format, config), config, [], annualCopy)
      expect(captions.at(-1)?.text).toBe('GCal Mosaic')
    }
  })

  it.each([true, false])('right-aligns Notion text on one panel with watermark enabled = %s', (showWatermark) => {
    const layout = getExportLayout('notion', config, true, showWatermark)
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
      ...getExportArtworkConfig(config, layout), backgroundStyle: 'solid',
    }, [], getExportCopy(presetPeriod('calendar', 2027)))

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
    const layout = getExportLayout('story', config)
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

    paintExport(context as unknown as CanvasRenderingContext2D, layout, { ...config, backgroundColor }, [], annualCopy)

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
    const layout = getExportLayout('story', config, true)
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
    paintExport(canvasContext, getExportLayout('story', config, true, false), settings, [], copy)
    expect(fills).toHaveLength(2)
    expect(captions.map(({ text }) => text)).toEqual(['A year in color', '2026'])

    captions.length = 0
    paintExport(canvasContext, getExportLayout('story', config), settings, [], annualCopy)
    expect(captions.map(({ text }) => text)).toEqual(['2026', 'A year of your time.', brand.name])
  })
})

describe('period exports', () => {
  it.each([
    ['calendar', 2026, '2026', 'A year of your time.', '2026'],
    ['academic', 2026, '2026–2027', 'A year of your time.', '2026-2027'],
    ['fall', 2026, 'Fall 2026', 'A semester of your time.', 'fall-2026'],
    ['spring', 2027, 'Spring 2027', 'A semester of your time.', 'spring-2027'],
  ] as const)('adapts the caption and filename for %s', (kind, year, title, subtitle, slug) => {
    const period = presetPeriod(kind, year)
    expect(getExportCopy(period)).toEqual({ title, subtitle })
    expect(getExportFilename(period, 'story')).toBe(`gcal-mosaic-${slug}-story.png`)
  })

  it('uses concise custom captions and full dates in the filename', () => {
    const period = { kind: 'custom', range: { start: '2026-02-12', end: '2026-04-18' } } as const
    expect(getExportCopy(period)).toEqual({ title: 'Feb 12–Apr 18, 2026', subtitle: 'A slice of your time.' })
    expect(getExportFilename(period, 'raw')).toBe('gcal-mosaic-custom-2026-02-12-to-2026-04-18-raw.png')
  })

  it('preserves a semester portrait grid and exports the same months in one Notion row', () => {
    const range = presetPeriod('fall', 2026).range
    const semester = { ...config, range, monthColumns: 2 }
    expect(getExportArtworkConfig(semester, getExportLayout('gallery', semester))).toBe(semester)
    const exported = getExportArtworkConfig(semester, getExportLayout('notion', semester))
    expect(exported.monthColumns).toBe(4)
    const starts = [0, 30, 61, 91]
    calculateMosaic(events, exported).forEach(({ x }, index) => expect(x).toBeCloseTo(starts[index] * 2400 / 122))
  })
})

it('fills the Notion width with one equal strip per selected day', () => {
  const settings = { ...config, range: { start: '2026-04-12', end: '2026-07-18' }, monthColumns: 2 }
  const exported = getExportArtworkConfig(settings, getExportLayout('notion', settings))
  const first = { ...events[3], startMs: Date.parse('2026-04-12T15:00Z'), endMs: Date.parse('2026-04-12T16:00Z') }
  const last = { ...events[6], startMs: Date.parse('2026-07-18T15:00Z'), endMs: Date.parse('2026-07-18T16:00Z') }
  const rectangles = calculateMosaic([first, ...events, last], exported)
  expect(rectangles).toHaveLength(5)
  const dayWidth = 2400 / 98
  for (const [index, rect] of rectangles.entries()) {
    expect(rect.x).toBeCloseTo([0, 19, 50, 80, 97][index] * dayWidth)
    expect(rect.width).toBeCloseTo(dayWidth)
  }
  expect(rectangles[0].x).toBe(0)
  expect(rectangles[4].x + dayWidth).toBeCloseTo(2400)
  expect(rectangles.every(({ y }) => y === rectangles[0].y)).toBe(true)
})
