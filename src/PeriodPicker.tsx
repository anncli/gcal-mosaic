import { formatDateRange, presetPeriod, rangeProblem } from './dates'
import type { DateRange, Period, PeriodKind } from './dates'

export interface PeriodSelection {
  kind: PeriodKind
  year: string
  dates?: DateRange
}

const minYear = 1900
const maxYear = 2100
const emptyDates = { start: '', end: '' }

const periodOptions: Record<PeriodKind, string> = {
  calendar: 'Calendar year',
  academic: 'Academic year',
  fall: 'Fall semester',
  spring: 'Spring semester',
  custom: 'Custom dates',
}

export function resolvePeriod(selection: PeriodSelection) {
  const { kind, dates } = selection
  const year = Number(selection.year)
  const suggested = kind !== 'custom' && Number.isInteger(year) && year >= minYear && year <= maxYear
    ? presetPeriod(kind, year)
    : null
  const range = dates ?? suggested?.range ?? emptyDates
  const error = kind !== 'custom' && !suggested ? 'Enter a valid year.' : rangeProblem(range)
  const period: Period | null = error ? null : suggested ? { ...suggested, range } : { kind: 'custom', range }
  return { period, suggested, range, error }
}

export function PeriodPicker({ selection, onChange }: {
  selection: PeriodSelection
  onChange: (selection: PeriodSelection) => void
}) {
  const { kind, year, dates } = selection
  const { period, suggested, range, error } = resolvePeriod(selection)

  function changeKind(next: PeriodKind) {
    onChange({ kind: next, year, dates: next === 'custom' ? period?.range : undefined })
  }

  const dateInputs = (
    <div className="period-dates">
      <label>
        Start date
        <input type="date" value={range.start} onChange={(event) =>
          onChange({ ...selection, dates: { ...range, start: event.currentTarget.value } })
        } />
      </label>
      <label>
        End date
        <input type="date" value={range.end} onChange={(event) =>
          onChange({ ...selection, dates: { ...range, end: event.currentTarget.value } })
        } />
      </label>
    </div>
  )

  return (
    <div className="period-picker">
      <label>
        Time period
        <span className="select-wrap">
          <select value={kind} onChange={(event) => changeKind(event.currentTarget.value as PeriodKind)}>
            {Object.entries(periodOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </span>
      </label>
      {kind === 'custom' ? dateInputs : (
        <>
          <div className="period-year">
            <label htmlFor="period-start-year">{kind === 'academic' ? 'Academic year' : 'Year'}</label>
            <div className={kind === 'academic' ? 'academic-year-value' : undefined}>
              <input
                id="period-start-year"
                type="number"
                min={minYear}
                max={maxYear}
                value={year}
                aria-label={kind === 'academic' ? 'Academic year start' : undefined}
                aria-describedby={kind === 'academic' && suggested ? 'period-end-year' : undefined}
                onChange={(event) => onChange({ kind, year: event.currentTarget.value })}
              />
              {kind === 'academic' && suggested && <span id="period-end-year">–{suggested.range.end.slice(0, 4)}</span>}
            </div>
          </div>
          {suggested && (
            <details className="period-adjustment" key={kind}>
              <summary>Adjust dates <span>{period ? formatDateRange(range) : 'Check dates'}</span></summary>
              {dateInputs}
              {dates && <button type="button" onClick={() => onChange({ kind, year })}>Reset dates</button>}
            </details>
          )}
        </>
      )}
      {error && <p className="setting-description" role="status">{error}</p>}
    </div>
  )
}
