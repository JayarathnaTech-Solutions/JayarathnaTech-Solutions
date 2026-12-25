import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from './reducedMotion'

const COUNT_MS = 1100

const easeOut = (progress: number) => 1 - (1 - progress) ** 3

/** The number to show on the way to `target`, from the one shown last. */
export const useCountUp = (target: number, startAtZero: boolean) => {
    const [shown, setShown] = useState(() => (startAtZero ? 0 : target))
    const latest = useRef(shown)

    useEffect(() => {
        const from = latest.current
        if (from === target || prefersReducedMotion()) return
        const startedAt = performance.now()
        let frame = 0
        const step = () => {
            const progress = Math.min(1, (performance.now() - startedAt) / COUNT_MS)
            latest.current = Math.round(from + (target - from) * easeOut(progress))
            setShown(latest.current)
            if (progress < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
        return () => cancelAnimationFrame(frame)
    }, [target])

    return prefersReducedMotion() ? target : shown
}
