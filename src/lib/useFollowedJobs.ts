import { useEffect, useRef, useState } from 'react'
import { isWorking } from './agentMetrics'
import type { IAgentJob } from '../types'

// The script saves a job as done first, and its last packets a moment later.
const AFTER_END_MS = 30_000

interface IFollowed {
    jobs: IAgentJob[] | null
    /** Null until the jobs have been read once. */
    atFirst: Set<string> | null
    /** Seen working, or begun here: their end is still to be followed. */
    unfinished: Set<string>
    /** Done a moment ago; the number tells one ending from the next. */
    ending: Map<string, number>
    startedHere: Record<string, number>
}

const follow = (before: IFollowed, jobs: IAgentJob[], openedAt: number, turn: number): IFollowed => {
    const atFirst = before.atFirst ?? new Set(jobs.map((job) => job.id))
    const unfinished = new Set(before.unfinished)
    const ending = new Map(before.ending)
    const startedHere = { ...before.startedHere }

    jobs.forEach((job) => {
        const startedAt = new Date(job.startedAt).getTime()
        // Never one that was there at first, whatever the two clocks say.
        if (!atFirst.has(job.id) && startedAt > openedAt && !(job.id in startedHere)) {
            startedHere[job.id] = startedAt
            unfinished.add(job.id)
        }
        if (job.status === 'working') {
            unfinished.add(job.id)
            ending.delete(job.id)
        } else if (unfinished.delete(job.id)) {
            ending.set(job.id, turn)
        }
    })

    return { jobs, atFirst, unfinished, ending, startedHere }
}

/**
 * The jobs whose packets to listen to for the dots: those running, and for a
 * short while those seen to finish. `startedHere` has when each job that began
 * after the view opened did so.
 */
export const useFollowedJobs = (jobs: IAgentJob[] | null, now: Date) => {
    const [openedAt] = useState(() => Date.now())
    const [followed, setFollowed] = useState<IFollowed & { turn: number }>(() => ({
        jobs: null,
        atFirst: null,
        unfinished: new Set(),
        ending: new Map(),
        startedHere: {},
        turn: 0,
    }))
    const timers = useRef(new Map<string, number>())

    // While rendering, not in an effect: the listener must not close in between.
    if (jobs && jobs !== followed.jobs) {
        const turn = followed.turn + 1
        setFollowed({ ...follow(followed, jobs, openedAt, turn), turn })
    }

    const { ending } = followed

    useEffect(() => {
        ending.forEach((turn, id) => {
            const key = `${id} ${turn}`
            if (timers.current.has(key)) return
            const close = () =>
                setFollowed((previous) => {
                    if (previous.ending.get(id) !== turn) return previous
                    const rest = new Map(previous.ending)
                    rest.delete(id)
                    return { ...previous, ending: rest }
                })
            timers.current.set(key, window.setTimeout(close, AFTER_END_MS))
        })
    }, [ending])

    useEffect(() => {
        const set = timers.current
        return () => {
            set.forEach(window.clearTimeout)
            set.clear()
        }
    }, [])

    const running = jobs?.filter((job) => isWorking(job, now)).map((job) => job.id) ?? []
    return { ids: [...running, ...ending.keys()], startedHere: followed.startedHere }
}
