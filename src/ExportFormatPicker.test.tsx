import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ExportFormatPicker } from './ExportFormatPicker'

describe('export format selector', () => {
  it('offers all four formats as one labeled radio group with descriptions', () => {
    const html = renderToStaticMarkup(<ExportFormatPicker selected="story" onSelect={() => {}} paint={() => {}} />)
    expect(html).toContain('<legend>Format</legend>')
    const radios = html.match(/<input\b[^>]+>/g) ?? []
    expect(radios).toHaveLength(4)
    expect(radios.every((input) => input.includes('type="radio"') && input.includes('name="export-format"'))).toBe(true)
    const checked = radios.filter((input) => input.includes('checked=""'))
    expect(checked).toHaveLength(1)
    expect(checked[0]).toContain('value="story"')
    expect(checked[0]).toContain('aria-describedby="format-description-story"')
    for (const name of ['Raw mosaic', 'Gallery artwork', 'Instagram story', 'Notion cover']) {
      expect(html).toContain(name)
    }
    for (const description of ['Full-bleed artwork', 'A framed, personal keepsake', 'Ready to share', 'A wide, decorative page cover']) {
      expect(html).toContain(description)
    }
  })

  it('keeps decorative thumbnails small and preserves the format proportions', () => {
    const html = renderToStaticMarkup(<ExportFormatPicker selected="raw" onSelect={() => {}} paint={() => {}} />)
    expect(html.match(/class="format-thumbnail" aria-hidden="true"/g)).toHaveLength(4)
    expect(html.match(/<canvas width="120" height="160"/g)).toHaveLength(2)
    expect(html).toContain('<canvas width="90" height="160"')
    expect(html).toContain('<canvas width="160" height="40"')
  })
})
