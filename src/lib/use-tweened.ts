import { useEffect, useRef, useState } from 'react'

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

/**
 * Follows `target`, animating from wherever it is to each new target with
 * `mix` (from, to, 0 to 1). A new target mid-way starts from the current
 * in-between value, so nothing jumps. Jumps straight there for people who
 * ask for reduced motion. `mix` should be a stable function.
 */
export function useTweened<T>(target: T, mix: (from: T, to: T, t: number) => T, duration = 450): T {
  const [shown, setShown] = useState(target)
  const shownRef = useRef(target)

  useEffect(() => {
    const from = shownRef.current
    if (Object.is(from, target)) return
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const t = instant ? 1 : Math.min(1, (now - start) / duration)
      const next = t === 1 ? target : mix(from, target, easeOutCubic(t))
      shownRef.current = next
      setShown(next)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, mix, duration])

  return shown
}
