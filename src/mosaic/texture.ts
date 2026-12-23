import type { RectangleBounds } from './types'

const columns = 91
const toneOffsets = [0, -3, 3, -6]

interface Block {
  left: number
  right: number
  top: number
  bottom: number
  tone: number
}

function columnRandom(column: number) {
  // Mix neighboring column seeds before drawing heights to avoid diagonal bands.
  let state = column + 1
  state = Math.imul(state ^ (state >>> 16), 0x45d9f3b)
  state = Math.imul(state ^ (state >>> 16), 0x45d9f3b)
  state ^= state >>> 16
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function createBlocks() {
  const blocks: Block[] = []

  for (let column = 0; column < columns; column++) {
    const random = columnRandom(column)
    const nextHeight = () => 0.055 + 0.255 * random() ** 2
    const left = column / columns
    const right = (column + 1) / columns
    let height = nextHeight()
    let top = -height * random()
    let tone = Math.floor(random() * toneOffsets.length)

    // Coordinates span the full canvas and get scaled only when painted.
    while (top < 1) {
      const bottom = Math.min(1, top + height)
      blocks.push({ left, right, top: Math.max(0, top), bottom, tone })
      top = bottom
      height = nextHeight()
      tone = (tone + 1 + Math.floor(random() * (toneOffsets.length - 1))) % toneOffsets.length
    }
  }

  return blocks
}

const textureBlocks = createBlocks()

export function paintTexture(context: CanvasRenderingContext2D, baseColor: string, bounds: RectangleBounds) {
  if (!/^#[\da-f]{6}$/i.test(baseColor)) return
  const channels = [1, 3, 5].map((start) => Number.parseInt(baseColor.slice(start, start + 2), 16))
  const palette = toneOffsets.map((offset) =>
    `rgb(${channels.map((channel) => Math.max(0, Math.min(255, channel + offset))).join(', ')})`,
  )
  const { x, y, width, height } = bounds

  for (const block of textureBlocks) {
    const left = Math.round(block.left * width)
    const top = Math.round(block.top * height)
    const right = Math.round(block.right * width)
    const bottom = Math.round(block.bottom * height)
    context.fillStyle = palette[block.tone]
    context.fillRect(x + left, y + top, right - left, bottom - top)
  }
}
