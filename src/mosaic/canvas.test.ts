import { presetPeriod } from '../dates'
import { describe, expect, it } from 'vitest'
import { paintMosaic } from './canvas'
import { defaultMosaicSettings } from './config'
import { calculateMosaic } from './geometry'
import type { CalendarEvent, MosaicConfig, RenderableRectangle } from './types'

type DrawCall =
  | { kind: 'rect'; color: string; x: number; y: number; width: number; height: number }
  | { kind: 'outline' | 'label'; color: string; text: string; x: number; y: number; font: string }

const config: MosaicConfig = { ...defaultMosaicSettings, range: presetPeriod('calendar', 2026).range, timeZone: 'UTC', calendarIds: ['test'] }
const eventColor = '#C00087'
const eventRect: RenderableRectangle = { color: eventColor, x: 0, y: 0, width: 0.5, height: 0.5 }

function paint(settings: MosaicConfig, rectangles: readonly RenderableRectangle[] = [], width = 360, height = 480) {
  const calls: DrawCall[] = []
  const context = {
    canvas: { width, height },
    fillStyle: '',
    strokeStyle: '',
    font: '',
    measureText(text: string) {
      return { width: Number.parseFloat(this.font.split(' ')[1]) * text.length * 0.6 }
    },
    fillRect(x: number, y: number, width: number, height: number) {
      calls.push({ kind: 'rect', color: this.fillStyle, x, y, width, height })
    },
    strokeText(text: string, x: number, y: number) {
      calls.push({ kind: 'outline', color: this.strokeStyle, text, x, y, font: this.font })
    },
    fillText(text: string, x: number, y: number) {
      calls.push({ kind: 'label', color: this.fillStyle, text, x, y, font: this.font })
    },
    save() {},
    restore() {},
  }

  paintMosaic(context as unknown as CanvasRenderingContext2D, settings, rectangles)
  return calls
}

describe('mosaic presentation', () => {
  it('defaults to a 3:4 full-day mosaic with a solid off-white background and month labels', () => {
    expect(defaultMosaicSettings).toEqual({
      width: 3, height: 4, monthColumns: 3, visibleStartHour: 0, visibleEndHour: 24,
      timeMode: 'clock', backgroundColor: '#F3EFE6', backgroundStyle: 'solid', showMonthLabels: true,
    })
    const calls = paint({ ...config, showMonthLabels: undefined, backgroundStyle: undefined })
    expect(calls.filter(({ kind }) => kind === 'rect')).toEqual([
      { kind: 'rect', color: '#F3EFE6', x: 0, y: 0, width: 360, height: 480 },
    ])
    expect(calls.filter(({ kind }) => kind === 'label')).toHaveLength(12)
  })

  it('preserves the original solid paint and exact event colors with labels off', () => {
    expect(paint({ ...config, backgroundColor: '#173553', showMonthLabels: false }, [eventRect])).toEqual([
      { kind: 'rect', color: '#173553', x: 0, y: 0, width: 360, height: 480 },
      { kind: 'rect', color: eventColor, x: 0, y: 0, width: 60, height: 60 },
    ])
  })

  it('draws twelve chronological labels with a consistent corner inset above the event layer', () => {
    const calls = paint(config, [eventRect])
    const labels = calls.filter((call): call is Exclude<DrawCall, { kind: 'rect' }> => call.kind === 'label')
    expect(labels.map(({ text }) => text)).toEqual(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'])
    const startsInDays = [1, 32, 60, 0.5, 30.5, 61.5, 0, 31, 62, 0, 31, 61]
    for (const [index, label] of labels.entries()) {
      expect(label.x).toBeCloseTo(startsInDays[index] * 360 / 92 + 7.14)
      expect(label.y).toBeCloseTo(Math.floor(index / 3) * 120 + 7.14)
      expect(Number.parseFloat(label.font.split(' ')[1])).toBeCloseTo(10.2)
    }
    expect(labels[0].x).toBeGreaterThan(0)
    expect(labels[0].y).toBeGreaterThan(0)
    expect(calls[1]).toMatchObject({ kind: 'rect', color: eventColor })
    expect(calls[2]).toMatchObject({ ...labels[0], kind: 'outline', color: '#F8F5EF' })
  })

  it('covers the whole canvas with subtle blocks that span month rows', () => {
    const settings = { ...config, backgroundColor: '#4878A8', backgroundStyle: 'textured', showMonthLabels: false } as const
    const [base, ...calls] = paint(settings, [], 910, 1200)
    expect(base).toMatchObject({ kind: 'rect', color: '#4878A8', x: 0, y: 0, width: 910, height: 1200 })
    const blocks = calls.filter((call) => call.kind === 'rect')
    const shades = new Set(blocks.map(({ color }) => color))
    expect(shades).toContain('rgb(66, 114, 162)')
    expect(shades).toContain('rgb(75, 123, 171)')
    for (const color of shades) {
      const [red, green, blue] = color.match(/\d+/g)!.map(Number)
      expect(Math.abs(red - 72)).toBeLessThanOrEqual(6)
      expect(green - red).toBe(48)
      expect(blue - green).toBe(48)
    }
    for (let x = 0; x < 910; x += 10) {
      const column = blocks.filter((block) => block.x === x)
      let top = 0
      for (const block of column) {
        expect(block.y).toBe(top)
        expect(block.width).toBe(10)
        top += block.height
      }
      expect(top).toBe(1200)
    }
    for (const boundary of [300, 600, 900]) {
      const spanning = blocks.filter(({ y, height }) => y < boundary && y + height > boundary)
      expect(spanning.length).toBeGreaterThan(85)
    }
  })

  it('uses the same pattern for different dates, time modes and month layouts', () => {
    const settings = { ...config, backgroundStyle: 'textured', showMonthLabels: false } as const
    expect(paint({ ...settings, range: presetPeriod('calendar', 2024).range, timeMode: 'compressed', monthColumns: 4 })).toEqual(paint(settings))
  })

  it('keeps the same block boundaries and tones across draws and backing resolutions', () => {
    const settings = { ...config, backgroundStyle: 'textured', showMonthLabels: false } as const
    const normal = paint(settings).filter((call) => call.kind === 'rect')
    expect(paint(settings)).toEqual(normal)
    const doubled = paint(settings, [], 720, 960).filter((call) => call.kind === 'rect')
    expect(doubled).toHaveLength(normal.length)
    for (const [index, low] of normal.entries()) {
      const high = doubled[index]
      expect(high.color).toBe(low.color)
      expect(Math.abs(high.x / 2 - low.x)).toBeLessThanOrEqual(0.5)
      expect(Math.abs(high.y / 2 - low.y)).toBeLessThanOrEqual(0.5)
      expect(Math.abs((high.x + high.width) / 2 - (low.x + low.width))).toBeLessThanOrEqual(0.5)
      expect(Math.abs((high.y + high.height) / 2 - (low.y + low.height))).toBeLessThanOrEqual(0.5)
    }
  })

  it.each(['clock', 'compressed'] as const)('keeps %s event geometry and colors across presentation settings', (timeMode) => {
    const events: CalendarEvent[] = [{
      calendarId: 'test', id: 'midnight', startMs: Date.parse('2026-01-01T00:15Z'),
      endMs: Date.parse('2026-01-01T05:00Z'), allDay: false, color: eventColor,
    }]
    const settings = { ...config, timeMode, showMonthLabels: false }
    const textured = { ...settings, backgroundStyle: 'textured', showMonthLabels: true } as const
    const rectangles = calculateMosaic(events, settings)
    expect(rectangles).toHaveLength(1)
    expect(calculateMosaic(events, textured)).toEqual(rectangles)

    const solidCalls = paint(settings, rectangles).filter(({ color }) => color === eventColor)
    const texturedCalls = paint(textured, rectangles)
    expect(texturedCalls.filter(({ color }) => color === eventColor)).toEqual(solidCalls)
    const eventIndex = texturedCalls.findIndex(({ color }) => color === eventColor)
    expect(texturedCalls.slice(0, eventIndex)).toEqual(paint({ ...textured, showMonthLabels: false }))
    expect(texturedCalls.slice(1, eventIndex).every(({ kind }) => kind === 'rect')).toBe(true)
    expect(texturedCalls[eventIndex + 1].kind).toBe('outline')
  })
})

it('keeps five-month labels at the annual font size and centers April and May', () => {
  const labels = paint({ ...config, range: presetPeriod('spring', 2027).range })
    .filter((call): call is Exclude<DrawCall, { kind: 'rect' }> => call.kind === 'label')
  expect(labels.map(({ text }) => text)).toEqual(['JAN', 'FEB', 'MAR', 'APR', 'MAY'])
  expect(labels[3].x - labels[0].x).toBeCloseTo(14.5 * 360 / 90)
  expect(labels[4].x - labels[3].x).toBeCloseTo(30 * 360 / 90)
  expect(labels[4].y - labels[0].y).toBeCloseTo(240)
  expect(labels.every(({ font }) => Number.parseFloat(font.split(' ')[1]) === 120 * 0.085)).toBe(true)
})

it('fits a narrow label and omits any month too narrow for legible text', () => {
  const labels = paint({
    ...config, monthColumns: 2, range: { start: '2026-04-28', end: '2026-06-01' },
  }).filter((call): call is Exclude<DrawCall, { kind: 'rect' }> => call.kind === 'label')
  expect(labels.map(({ text }) => text)).toEqual(['APR', 'MAY'])
  const [apr, may] = labels.map(({ font }) => Number.parseFloat(font.split(' ')[1]))
  expect(apr).toBeLessThan(may)
  expect(apr).toBeGreaterThanOrEqual(may * 0.65)
  const width = 3 * 360 / 61
  const aprilRight = (61 - 34) * 360 / 61 / 2 + width
  expect(labels[0].x + 1.9 * apr).toBeLessThan(aprilRight)
})

it('uses a readable cover label size and omits only regions that cannot fit', () => {
  const labels = paint({
    ...config, width: 2400, height: 600, dayRows: [124],
    range: { start: '2026-04-30', end: '2026-08-31' },
  }, [], 2400, 600).filter((call): call is Exclude<DrawCall, { kind: 'rect' }> => call.kind === 'label')
  expect(labels.map(({ text }) => text)).toEqual(['MAY', 'JUN', 'JUL', 'AUG'])
  expect(labels.every(({ font }) => Number.parseFloat(font.split(' ')[1]) === 30)).toBe(true)
})
