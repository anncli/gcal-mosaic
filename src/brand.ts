export const brand = {
  name: 'GCal Mosaic',
  markColor: '#302C34',
  markPadding: 3,
  columns: [
    [{ start: 16, end: 58, color: '#E2AB6E' }, { start: 72, end: 94, color: '#DE8C7D' }],
    [{ start: 6, end: 34, color: '#A6A1DC' }, { start: 49, end: 83, color: '#88BDA8' }],
    [{ start: 27, end: 65, color: '#DE8C7D' }, { start: 80, end: 100, color: '#A6A1DC' }],
    [{ start: 12, end: 42, color: '#88BDA8' }, { start: 58, end: 93, color: '#E2AB6E' }],
  ],
} as const

export const brandColumnGradients = brand.columns.map((column) => {
  const stops = column.flatMap(({ start, end, color }) => [
    `transparent ${start}%`, `${color} ${start}% ${end}%`, `transparent ${end}%`,
  ])
  return `linear-gradient(${stops.join(', ')})`
})
