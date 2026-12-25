import { useEffect, useState } from 'react'
import { prefersReducedMotion } from './reducedMotion'

// A little over the longest intro animation in agents.css.
const INTRO_MS = 1500

/**
 * True while the board is shown for the first time. It is held above the board,
 * so a board that comes back after a lost connection doesn't play it again.
 */
export const useIntro = (isShown: boolean) => {
    const [isDone, setIsDone] = useState(false)

    useEffect(() => {
        if (!isShown || isDone) return
        const timer = window.setTimeout(() => setIsDone(true), INTRO_MS)
        return () => window.clearTimeout(timer)
    }, [isShown, isDone])

    return isShown && !isDone && !prefersReducedMotion()
}
