import type { MosaicConfig } from './types'

export const monthsPerYear = 12

export const defaultMosaicSettings = {
  width: 3,
  height: 4,
  monthColumns: 3,
  visibleStartHour: 0,
  visibleEndHour: 24,
  timeMode: 'clock',
  backgroundColor: '#F3EFE6',
  backgroundStyle: 'solid',
  showMonthLabels: true,
} satisfies Omit<MosaicConfig, 'year' | 'timeZone' | 'calendarIds'>

export function monthSize({ width, height, monthColumns }: Pick<MosaicConfig, 'width' | 'height' | 'monthColumns'>) {
  return {
    monthWidth: width / monthColumns,
    monthHeight: height / Math.ceil(monthsPerYear / monthColumns),
  }
}
