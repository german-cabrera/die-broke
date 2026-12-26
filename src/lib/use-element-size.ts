import { useCallback, useState } from 'react'

/** A ref to put on an element, and its size in pixels, kept up to date as it resizes. 0 until measured. */
export function useElementSize() {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.round(entry.contentRect.width)
        const height = Math.round(entry.contentRect.height)
        setSize((last) =>
          last.width === width && last.height === height ? last : { width, height },
        )
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}
