import { useEffect, useState } from 'react'

const EVERY_MS = 10_000

/**
 * The time of this render. It re-renders on its own, so "so far" counts up and
 * "today" moves on at midnight while the page stays open.
 */
export const useNow = () => {
    const [, setTicks] = useState(0)

    useEffect(() => {
        const timer = window.setInterval(() => setTicks((ticks) => ticks + 1), EVERY_MS)
        return () => window.clearInterval(timer)
    }, [])

    // Read on each render, not kept in state: a job that has just arrived would
    // otherwise be newer than "now".
    return new Date()
}
