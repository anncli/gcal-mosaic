import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { presetPeriod } from './dates'
import { generateMockEvents, mockCalendars, mockTimeZone } from './data/mockCalendar'
import { MosaicCanvas } from './MosaicCanvas'
import { defaultMosaicSettings } from './mosaic/config'
import { calculateMosaic } from './mosaic/geometry'
import type { MosaicConfig } from './mosaic/types'

// These palettes apply only to synthetic art on the landing page.
const brightPalette: Readonly<Record<string, string>> = {
  '#E2AB6E': '#039BE5',
  '#C88E5C': '#3F51B5',
  '#F1C989': '#7986CB',
  '#A6A1DC': '#8E24AA',
  '#818FCB': '#AD1457',
  '#88BDA8': '#33B679',
  '#659E9B': '#0B8043',
  '#DE8C7D': '#F4511E',
  '#BC7687': '#D50000',
  '#EDAC90': '#F6BF26',
  '#E9BFC8': '#D81B60',
}

const coastalPalette: Readonly<Record<string, string>> = {
  '#E2AB6E': '#377C84',
  '#C88E5C': '#215461',
  '#F1C989': '#81A9A7',
  '#88BDA8': '#BCA466',
  '#659E9B': '#8B8558',
  '#DE8C7D': '#BB6653',
  '#BC7687': '#894449',
  '#EDAC90': '#D29373',
}

const examples: readonly {
  config: MosaicConfig
  palette?: Readonly<Record<string, string>>
}[] = [
  {
    config: {
      ...defaultMosaicSettings,
      range: presetPeriod('calendar', 2025).range,
      timeZone: mockTimeZone,
      calendarIds: ['classes', 'exercise', 'social'],
      timeMode: 'compressed',
      backgroundColor: '#eae6dc',
      backgroundStyle: 'textured',
      showMonthLabels: false,
    },
  },
  {
    config: {
      ...defaultMosaicSettings,
      range: presetPeriod('calendar', 2026).range,
      timeZone: mockTimeZone,
      calendarIds: mockCalendars.map(({ id }) => id),
      timeMode: 'compressed',
      backgroundStyle: 'textured',
    },
    palette: brightPalette,
  },
  {
    config: {
      ...defaultMosaicSettings,
      range: presetPeriod('calendar', 2024).range,
      timeZone: mockTimeZone,
      calendarIds: ['work', 'exercise', 'social'],
      showMonthLabels: false,
    },
    palette: coastalPalette,
  },
]

function SampleArtwork({ config, palette, featured }: {
  config: MosaicConfig
  palette?: Readonly<Record<string, string>>
  featured: boolean
}) {
  const rectangles = useMemo(() => {
    const events = generateMockEvents(config.range)
    return calculateMosaic(palette ? events.map((event) => ({
      ...event,
      color: palette[event.color] ?? event.color,
    })) : events, config)
  }, [config, palette])

  return (
    <div className={featured ? 'gallery-print featured-print' : 'gallery-print'}>
      <MosaicCanvas config={config} rectangles={rectangles} description={`Sample ${config.range.start.slice(0, 4)} mosaic in ${config.timeMode === 'clock' ? 'clock time' : 'compressed time'}`} />
    </div>
  )
}

export function Landing({ connection, notice, onDemo }: { connection: ReactNode; notice: string; onDemo: () => void }) {
  return (
    <>
      <section className="landing-intro" aria-labelledby="landing-heading">
        <h1 id="landing-heading">Your time in color.</h1>
        <p className="landing-description">Turn the colors of your Google Calendar into personal artwork.</p>
        <div className="landing-actions">
          {connection}
          <button type="button" className="text-button demo-button" onClick={onDemo}>Try the demo</button>
        </div>
        {notice && <p className="connection-notice" role="status">{notice}</p>}
        <p className="privacy-note">Read-only access. Calendar data is processed in your browser.</p>
      </section>
      <figure className="landing-gallery" aria-label="Example mosaics made with demo data">
        {examples.map(({ config, palette }, index) => (
          <SampleArtwork key={config.range.start} config={config} palette={palette} featured={index === 1} />
        ))}
      </figure>
    </>
  )
}
