import { useLayoutEffect, useRef } from 'react'
import { paintMosaic } from './mosaic/canvas'
import type { MosaicConfig, RenderableRectangle } from './mosaic/types'

export function MosaicCanvas({ config, rectangles, description }: {
  config: MosaicConfig
  rectangles: readonly RenderableRectangle[]
  description: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return

    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const pixelWidth = Math.max(1, Math.round(width * window.devicePixelRatio))
      const pixelHeight = Math.max(1, Math.round(height * window.devicePixelRatio))
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight
      paintMosaic(context, config, rectangles)
    }

    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    window.addEventListener('resize', draw)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', draw)
    }
  }, [config, rectangles])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={description}
      style={{ aspectRatio: config.width / config.height, backgroundColor: config.backgroundColor }}
    >
      {description}
    </canvas>
  )
}
