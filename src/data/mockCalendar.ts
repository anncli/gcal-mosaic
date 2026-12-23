import { rangeWindow } from '../dates'
import type { DateRange } from '../dates'
import { DateTime } from 'luxon'
import type { CalendarEvent, CalendarMetadata } from '../mosaic/types'

export const mockTimeZone = 'America/New_York'

const calendars = {
  work: { id: 'work', name: 'Work', color: '#E2AB6E' },
  classes: { id: 'classes', name: 'Classes', color: '#A6A1DC' },
  exercise: { id: 'exercise', name: 'Exercise', color: '#88BDA8' },
  social: { id: 'social', name: 'Social', color: '#DE8C7D' },
  holidays: { id: 'holidays', name: 'Holidays', color: '#E9BFC8' },
} satisfies Record<string, CalendarMetadata>

export const mockCalendars: readonly CalendarMetadata[] = Object.values(calendars)

function seededRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

function generateMockYear(year: number): CalendarEvent[] {
  const random = seededRandom(year)
  const start = DateTime.fromObject({ year, month: 1, day: 1 }, { zone: mockTimeZone })
  const end = start.plus({ years: 1 })
  const events: CalendarEvent[] = []

  function addEvent(
    calendar: CalendarMetadata,
    starts: DateTime,
    ends: DateTime,
    color: string,
    allDay: boolean,
  ) {
    events.push({
      id: `${year}-${events.length + 1}`,
      calendarId: calendar.id,
      startMs: starts.toMillis(),
      endMs: ends.toMillis(),
      color,
      allDay,
    })
  }

  for (let date = start; date < end; date = date.plus({ days: 1 })) {
    const { month, day, weekday } = date
    const summer = month >= 6 && month <= 8
    const teaching = (month === 1 && day >= 12) || (month >= 2 && month <= 4)
      || (month === 5 && day <= 15) || (month === 8 && day >= 24)
      || (month >= 9 && month <= 11) || (month === 12 && day <= 12)
    const holiday = (month === 1 && day === 1) || (month === 7 && day === 4)
      || (month === 11 && weekday === 4 && day >= 22 && day <= 28)
      || (month === 12 && (day === 25 || day === 31))

    function timed(calendar: CalendarMetadata, minuteOfDay: number, duration: number, color = calendar.color) {
      const starts = date.set({ hour: Math.floor(minuteOfDay / 60), minute: minuteOfDay % 60 })
      addEvent(calendar, starts, starts.plus({ minutes: duration }), color, false)
    }

    if (holiday) {
      addEvent(calendars.holidays, date, date.plus({ days: 1 }), calendars.holidays.color, true)
      timed(calendars.holidays, day === 31 ? 21 * 60 : 12 * 60 + 30, day === 31 ? 210 : 150)
    }

    if (weekday <= 5 && !holiday && random() > (summer ? 0.15 : 0.07)) {
      const afternoon = teaching && (weekday === 1 || weekday === 3)
      const startMinute = afternoon ? 12 * 60 + 45 : 9 * 60 + (weekday % 3) * 15
      timed(calendars.work, startMinute, afternoon ? 235 : 145 + (weekday % 3) * 20)

      if (!afternoon && (summer || !teaching || weekday === 5)) {
        timed(calendars.work, 13 * 60 + 15, 175 + weekday * 10, '#C88E5C')
      }

      if ((weekday === 2 && random() > 0.2) || random() < 0.12) {
        timed(calendars.work, startMinute + 45, random() < 0.7 ? 45 : 75, '#F1C989')
      }
    }

    if (teaching && weekday <= 4 && !holiday && random() > 0.06) {
      const morningLecture = weekday % 2 === 1
      timed(calendars.classes, morningLecture ? 10 * 60 + 15 : 12 * 60, morningLecture ? 80 : 65)
      if (weekday !== 4 || random() > 0.4) {
        timed(calendars.classes, morningLecture ? 15 * 60 : 14 * 60, 95, '#818FCB')
      }
    }

    if ((weekday === 2 || weekday === 4 || weekday === 6) && random() > 0.17) {
      const startMinute = weekday === 6 ? 9 * 60 : (summer ? 7 : 18) * 60 + 15
      timed(calendars.exercise, startMinute, 45 + Math.floor(random() * 4) * 15)
    } else if (random() < (summer ? 0.19 : 0.08)) {
      timed(calendars.exercise, 17 * 60 + 30, 45, '#659E9B')
    }

    if (weekday >= 5 && random() < (summer ? 0.61 : 0.43)) {
      const late = weekday !== 7 && random() < 0.25
      const startMinute = late ? 21 * 60 + 30 : (weekday === 7 ? 11 : 18) * 60 + 30
      timed(calendars.social, startMinute, 90 + Math.floor(random() * 5) * 30, late ? '#BC7687' : undefined)
    } else if (weekday < 5 && random() < 0.12) {
      timed(calendars.social, 19 * 60, 120, '#EDAC90')
    }
  }

  return events
}

export function generateMockEvents(range: DateRange): CalendarEvent[] {
  const { start, end } = rangeWindow(range, mockTimeZone)
  const startMs = start.toMillis()
  const endMs = end.toMillis()
  const events: CalendarEvent[] = []
  // Include the preceding year when its New Year's Eve events can reach this range.
  const firstYear = start.month === 1 && start.day === 1 ? start.year - 1 : start.year
  for (let year = Math.max(1, firstYear); year <= Number(range.end.slice(0, 4)); year++) {
    for (const event of generateMockYear(year)) {
      if (event.startMs < endMs && event.endMs > startMs) events.push(event)
    }
  }
  return events
}
