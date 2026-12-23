import { useEffect } from 'react'

export function useVisualViewport(enabled: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!enabled || !viewport) return
    const root = document.documentElement

    function update() {
      if (!viewport) return
      const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 100
      root.toggleAttribute('data-keyboard-open', keyboard)
      if (keyboard) {
        root.style.setProperty('--visible-top', `${viewport.offsetTop}px`)
        root.style.setProperty('--visible-height', `${viewport.height}px`)
      } else {
        root.style.removeProperty('--visible-top')
        root.style.removeProperty('--visible-height')
      }
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      root.removeAttribute('data-keyboard-open')
      root.style.removeProperty('--visible-top')
      root.style.removeProperty('--visible-height')
    }
  }, [enabled])
}
