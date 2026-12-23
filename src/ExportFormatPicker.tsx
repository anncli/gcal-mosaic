import { useLayoutEffect, useRef } from 'react'
import { exportFormats } from './mosaic/export'
import type { ExportFormat } from './mosaic/export'

export const formatOptions = [
  { format: 'raw', description: 'Full-bleed artwork' },
  { format: 'gallery', description: 'A framed, personal keepsake' },
  { format: 'story', description: 'Ready to share' },
  { format: 'notion', description: 'A wide, decorative page cover' },
] as const satisfies readonly { format: ExportFormat; description: string }[]

type PaintThumbnail = (format: ExportFormat, canvas: HTMLCanvasElement) => void

function ExportThumbnail({ format, paint }: { format: ExportFormat; paint: PaintThumbnail }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { width, height } = exportFormats[format]
  const scale = 160 / Math.max(width, height)

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (canvas) paint(format, canvas)
  }, [format, paint])

  return (
    <span className="format-thumbnail" aria-hidden="true">
      <canvas ref={canvasRef} width={Math.round(width * scale)} height={Math.round(height * scale)} />
    </span>
  )
}

export function ExportFormatPicker({ selected, onSelect, paint }: {
  selected: ExportFormat
  onSelect: (format: ExportFormat) => void
  paint: PaintThumbnail
}) {
  return (
    <fieldset className="format-picker">
      <legend>Format</legend>
      <div className="format-options">
        {formatOptions.map(({ format, description }) => (
          <label className="format-option" key={format}>
            <input
              type="radio"
              name="export-format"
              value={format}
              checked={selected === format}
              aria-labelledby={`format-name-${format}`}
              aria-describedby={`format-description-${format}`}
              onChange={() => onSelect(format)}
            />
            <span className="format-option-content">
              <ExportThumbnail format={format} paint={paint} />
              <span className="format-copy">
                <span className="format-name" id={`format-name-${format}`}>{exportFormats[format].label}</span>
                <span className="format-description" id={`format-description-${format}`}>{description}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
