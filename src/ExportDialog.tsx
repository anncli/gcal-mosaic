import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Period } from './dates'
import { ExportFormatPicker } from './ExportFormatPicker'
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
  const [edits, setEdits] = useState<Partial<Record<ExportFormat, Partial<ExportCopy>>>>({})
  const [brandVisibility, setBrandVisibility] = useState<Partial<Record<ExportFormat, boolean>>>({})
  const [png, setPng] = useState<Blob | null>(null)
  const [error, setError] = useState<'render' | 'encode' | 'download' | 'share' | null>(null)
  const [sharing, setSharing] = useState(false)
  const [shareFailed, setShareFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const filename = getExportFilename(period, format)
  const shareData = useMemo(() => {
    const { userAgent, maxTouchPoints } = navigator
    // iPadOS can use a desktop Safari user agent.
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
      (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
    if (!png || shareFailed || !mobile || !navigator.share || !navigator.canShare) return null
    const data = { files: [new File([png], filename, { type: 'image/png' })] }
    return navigator.canShare(data) ? data : null
  }, [filename, png, shareFailed])

  const notionConfig = useMemo(() => getExportArtworkConfig(config, getExportLayout('notion', config)), [config])
  const notionRectangles = useMemo(() => calculateMosaic(events, notionConfig), [events, notionConfig])
  const getScene = useCallback((choice: ExportFormat) => {
    const copy = getExportCopy(period, edits[choice])
    const hasCopy = Boolean(copy.title.trim() || copy.subtitle.trim())
    const layout = getExportLayout(choice, config, hasCopy, brandVisibility[choice] ?? true)
    return { copy, layout }
  }, [period, config, edits, brandVisibility])
  const { layout, copy } = useMemo(() => getScene(format), [getScene, format])
  const previewTitle = layout.frame || layout.captionPlate ? copy.title.trim() : ''

  const paint = useCallback((canvas: HTMLCanvasElement, scene: ReturnType<typeof getScene>) => {
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Canvas is unavailable.')
    const { layout: composition } = scene
    context.setTransform(canvas.width / composition.width, 0, 0, canvas.height / composition.height, 0, 0)
    const notion = composition.format === 'notion'
    paintExport(context, composition, notion ? notionConfig : config, notion ? notionRectangles : rectangles, scene.copy)
  }, [config, notionConfig, notionRectangles, rectangles])

  const paintThumbnail = useCallback((choice: ExportFormat, canvas: HTMLCanvasElement) => {
    try {
      paint(canvas, getScene(choice))
    } catch {
      // The option name and description remain available if the thumbnail cannot render.
    }
  }, [getScene, paint])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>('input[name="export-format"]:checked')?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    setPng(null)
    setError(null)
    const canvas = canvasRef.current
    try {
      if (!canvas) throw new Error('Canvas is unavailable.')
      paint(canvas, { layout, copy })
    } catch {
      setError('render')
      return
    }
    if (!available) return

    let current = true
    // Prepare the current canvas before the tap so saving runs in the user's gesture.
    const timer = window.setTimeout(() => {
      try {
        canvas.toBlob((result) => {
          if (!current) return
          if (result) setPng(result)
          else setError('encode')
        }, 'image/png')
      } catch {
        if (current) setError('encode')
      }
    }, 100)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [layout, copy, paint, available, attempt])

  function closeDialog() {
    dialogRef.current?.close()
    onClose()
  }

  async function save() {
    if (!png || !available || sharing) return
    setError(null)
    if (shareData) {
      setSharing(true)
      try {
        await navigator.share(shareData)
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setShareFailed(true)
          setError('share')
        }
      } finally {
        setSharing(false)
      }
      return
    }

    try {
      const url = URL.createObjectURL(png)
      const link = document.createElement('a')
      try {
        link.href = url
        link.download = filename
        dialogRef.current?.appendChild(link)
        link.click()
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 5_000)
      }
    } catch {
      setError('download')
    }
  }

  const retry = error === 'render' || error === 'encode'
  const preparing = available && !png && !error
  const notice = !available ? 'Calendar data is unavailable for download.'
    : error === 'render' ? 'The export preview could not render.'
    : error === 'encode' ? 'The PNG could not be prepared.'
    : error === 'share' ? 'The PNG could not be shared.'
    : error === 'download' ? 'The PNG could not be downloaded. Try again.'
    : ''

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
          <ExportFormatPicker selected={format} onSelect={setFormat} paint={paintThumbnail} />

          {layout.frame && (
            <details key={format} className="export-copy">
              <summary>Customize text</summary>
              <label>
                Title
                <input type="text" value={copy.title} onChange={(event) => setEdits({
                  ...edits, [format]: { ...edits[format], title: event.currentTarget.value },
                })} />
              </label>
              <label>
                Subtitle
                <input type="text" value={copy.subtitle} onChange={(event) => setEdits({
                  ...edits, [format]: { ...edits[format], subtitle: event.currentTarget.value },
                })} />
              </label>
              <button type="button" className="export-secondary" onClick={() => setEdits({ ...edits, [format]: {} })}>Restore defaults</button>
            </details>
          )}

          <label className="export-credit">
            <input type="checkbox" checked={brandVisibility[format] ?? true} onChange={(event) => setBrandVisibility({
              ...brandVisibility, [format]: event.currentTarget.checked,
            })} />
            Show brand credit
          </label>
        </div>
        <div className="export-preview">
          <div className="export-stage">
            <canvas
              ref={canvasRef}
              width={layout.width}
              height={layout.height}
              role="img"
              aria-label={`${exportFormats[format].label} preview${previewTitle ? `, ${previewTitle}` : ''}`}
            />
          </div>
        </div>
      </div>
      <div className="export-footer">
        {notice && <p role={error ? 'alert' : 'status'} className="export-notice">{notice}</p>}
        <p className="export-dimensions">{layout.width} × {layout.height} PNG</p>
        <button
          type="button"
          className="download-button"
          onClick={retry ? () => setAttempt(attempt + 1) : save}
          disabled={!available || sharing || (!retry && !png)}
        >
          {retry ? 'Retry PNG' : preparing ? 'Preparing PNG…' : shareData ? 'Save image' : 'Download PNG'}
        </button>
      </div>
    </dialog>
  )
}
