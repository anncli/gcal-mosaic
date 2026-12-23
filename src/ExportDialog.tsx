import type { Period } from './dates'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { exportFormats, getExportArtworkConfig, getExportCopy, getExportFilename, getExportLayout, paintExport } from './mosaic/export'
import type { ExportCopy, ExportFormat } from './mosaic/export'
import { calculateMosaic } from './mosaic/geometry'
import type { CalendarEvent, MosaicConfig, RenderableRectangle } from './mosaic/types'

interface ExportDialogProps {
  period: Period
  config: MosaicConfig
  events: readonly CalendarEvent[]
  rectangles: readonly RenderableRectangle[]
  available: boolean
  onClose: () => void
}

export function ExportDialog({ period, config, events, rectangles, available, onClose }: ExportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [format, setFormat] = useState<ExportFormat>('raw')
  const [galleryEdits, setGalleryEdits] = useState<Partial<ExportCopy>>({})
  const [storyEdits, setStoryEdits] = useState<Partial<ExportCopy>>({})
  const [brandVisibility, setBrandVisibility] = useState<Partial<Record<ExportFormat, boolean>>>({})
  const showBrandCredit = brandVisibility[format] ?? true
  const [saving, setSaving] = useState(false)
  const [renderError, setRenderError] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const edits = format === 'gallery' ? galleryEdits : storyEdits
  const setEdits = format === 'gallery' ? setGalleryEdits : setStoryEdits
  const copy = useMemo(() => getExportCopy(period, format === 'notion' ? undefined : edits), [period, format, edits])
  const hasCopy = Boolean(copy.title.trim() || copy.subtitle.trim())
  const { range, monthColumns } = config
  const layout = useMemo(() => getExportLayout(format, { range, monthColumns }, hasCopy, showBrandCredit),
    [format, range, monthColumns, hasCopy, showBrandCredit])
  const previewTitle = layout.frame || layout.captionPlate ? copy.title.trim() : ''
  const artworkConfig = useMemo(() => getExportArtworkConfig(config, layout), [config, layout])
  const artworkRectangles = useMemo(() => (
    artworkConfig === config ? rectangles : calculateMosaic(events, artworkConfig)
  ), [artworkConfig, config, events, rectangles])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  useLayoutEffect(() => {
    const context = canvasRef.current?.getContext('2d', { alpha: false })
    if (!context) {
      setRenderError(true)
      return
    }
    paintExport(context, layout, artworkConfig, artworkRectangles, copy)
    setRenderError(false)
  }, [layout, artworkConfig, artworkRectangles, copy])

  function closeDialog() {
    dialogRef.current?.close()
    onClose()
  }

  async function download() {
    const canvas = canvasRef.current
    if (!canvas || !available || saving || renderError) return
    setSaving(true)
    setDownloadError(false)
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('The canvas did not produce a PNG.')

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = getExportFilename(period, format)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setDownloadError(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="export-dialog"
      aria-labelledby="export-heading"
      onCancel={(event) => {
        event.preventDefault()
        closeDialog()
      }}
    >
      <div className="export-header">
        <h2 id="export-heading">Download artwork</h2>
        <button type="button" className="export-secondary" onClick={closeDialog}>Close</button>
      </div>
      <div className="export-body">
        <div className="export-options">
          <div>
            <label htmlFor="export-format">Format</label>
            <div className="select-wrap">
              <select id="export-format" value={format} onChange={(event) => {
                setFormat(event.currentTarget.value as ExportFormat)
                setDownloadError(false)
              }}>
                {Object.entries(exportFormats).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
          <p className="export-dimensions">{layout.width} × {layout.height} PNG</p>

          {layout.frame && (
            <details key={format} className="export-copy">
              <summary>Customize text</summary>
              <label>
                Title
                <input type="text" value={copy.title} onChange={(event) => setEdits({ ...edits, title: event.currentTarget.value })} />
              </label>
              <label>
                Subtitle
                <input type="text" value={copy.subtitle} onChange={(event) => setEdits({ ...edits, subtitle: event.currentTarget.value })} />
              </label>
              <button type="button" className="export-secondary" onClick={() => setEdits({})}>Restore defaults</button>
            </details>
          )}

          <label className="export-credit">
            <input type="checkbox" checked={showBrandCredit} onChange={(event) => setBrandVisibility({ ...brandVisibility, [format]: event.currentTarget.checked })} />
            {format === 'story' ? 'Show brand credit' : 'Show watermark'}
          </label>

          <button type="button" className="download-button" onClick={download} disabled={!available || saving || renderError}>
            {saving ? 'Preparing PNG…' : 'Download PNG'}
          </button>
          {!available && <p role="status">Calendar data is unavailable for download.</p>}
          {renderError && <p role="alert">This browser could not render the export preview.</p>}
          {downloadError && <p role="alert">The PNG could not be created. Try downloading again.</p>}
        </div>
        <div className="export-preview">
          <canvas
            ref={canvasRef}
            width={layout.width}
            height={layout.height}
            role="img"
            aria-label={`${exportFormats[format].label} preview${previewTitle ? `, ${previewTitle}` : ''}`}
          />
        </div>
      </div>
    </dialog>
  )
}
