import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, renderHook } from '@testing-library/react'
import { useFollowedJobs } from '../../lib/useFollowedJobs'
import type { IAgentJob } from '../../types'

const NOW = new Date(2026, 11, 26, 15, 40)

const job = (id: string, status: 'working' | 'done', startedMinutes = -10): IAgentJob => ({
    id,
    agent: 'kavindu',
    title: id,
    status,
    startedAt: new Date(NOW.getTime() + startedMinutes * 60_000).toISOString(),
    endedAt: status === 'done' ? NOW.toISOString() : null,
    activeSeconds: 60,
    tokensByDay: {},
    cacheByDay: {},
    model: 'claude',
})

const follow = (first: IAgentJob[] | null) =>
    renderHook(({ jobs }) => useFollowedJobs(jobs, new Date()), { initialProps: { jobs: first } })

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms))

beforeEach(() => {
    jest.useFakeTimers({ now: NOW })
})

afterEach(() => {
    jest.useRealTimers()
})

describe('useFollowedJobs', () => {
    it('follows the running jobs, not those done on load', () => {
        const { result } = follow([job('a', 'working'), job('b', 'done')])

        expect(result.current.ids).toEqual(['a'])
    })

    it('follows a job for 30 seconds after it finishes', () => {
        const { result, rerender } = follow([job('a', 'working')])
        rerender({ jobs: [job('a', 'done')] })

        wait(29_999)
        const before = result.current.ids
        wait(1)

        expect(before).toEqual(['a'])
        expect(result.current.ids).toEqual([])
    })

    it('follows one that began and finished while the view was open', () => {
        const { result, rerender } = follow([])

        rerender({ jobs: [job('a', 'done', 1)] })

        expect(result.current.ids).toEqual(['a'])
        expect(Object.keys(result.current.startedHere)).toEqual(['a'])
    })

    it('counts as begun here only what started after the view and was not there at first', () => {
        // A browser clock that is behind makes every start look later than the view.
        const { result, rerender } = follow(null)
        rerender({ jobs: [job('ahead', 'working', 5)] })

        rerender({ jobs: [job('ahead', 'working', 5), job('resumed', 'working', -60), job('new', 'working', 1)] })

        expect(Object.keys(result.current.startedHere)).toEqual(['new'])
    })

    it('starts the 30 seconds afresh for a job that is resumed and ends again', () => {
        const { result, rerender } = follow([job('a', 'working')])
        rerender({ jobs: [job('a', 'done')] })
        wait(20_000)
        rerender({ jobs: [job('a', 'working')] })
        rerender({ jobs: [job('a', 'done')] })

        wait(20_000)

        expect(result.current.ids).toEqual(['a'])
    })
})
