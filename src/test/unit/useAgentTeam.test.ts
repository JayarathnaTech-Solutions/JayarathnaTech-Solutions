import { describe, expect, it, jest, beforeEach } from '@jest/globals'
import { act, renderHook } from '@testing-library/react'
import { limit, onSnapshot, orderBy } from 'firebase/firestore'
import { useAgentTeam } from '../../lib/useAgentTeam'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    onSnapshot: jest.fn(),
    collection: jest.fn((_db, path) => path),
    doc: jest.fn((_db, path, id) => `${path}/${id}`),
    query: jest.fn((target) => target),
    orderBy: jest.fn(),
    limit: jest.fn(),
}))

interface IListener {
    next: (snapshot: unknown) => void
    fail: (error: Error) => void
}

const listeners: Record<string, IListener> = {}
const unsubscribe = jest.fn()

beforeEach(() => {
    jest.mocked(onSnapshot).mockImplementation(((target: string, next: IListener['next'], fail: IListener['fail']) => {
        listeners[target] = { next, fail }
        return unsubscribe
    }) as never)
})

const jobs = { empty: false, metadata: { fromCache: false }, docs: [{ id: 'a1', data: () => ({ agent: 'ashen', status: 'working', startedAt: '2026-12-28T00:00:00.000Z' }) }] }
const limitsDocs = (...all: object[]) => ({ docs: all.map((data) => ({ data: () => data })) })

describe('useAgentTeam', () => {
    it('is loading until the jobs arrive', () => {
        const { result } = renderHook(() => useAgentTeam())

        expect(result.current).toMatchObject({ jobs: null, limits: undefined, error: false })
    })

    it('listens to the newest 200 jobs', () => {
        renderHook(() => useAgentTeam())

        expect(orderBy).toHaveBeenCalledWith('startedAt', 'desc')
        expect(limit).toHaveBeenCalledWith(200)
    })

    it('returns what arrives, without repeating it', () => {
        const { result } = renderHook(() => useAgentTeam())

        act(() => {
            listeners.agentJobs.next(jobs)
            listeners.agentJobs.next(jobs)
            listeners.agentLimits.next(limitsDocs({ fiveHourPercent: 1, weeklyPercent: 2 }))
        })

        expect(result.current.jobs?.map(({ id }) => id)).toEqual(['a1'])
        expect(result.current.limits).toMatchObject([{ fiveHourPercent: 1, weeklyPercent: 2 }])
    })

    it('takes missing limits as none, not as an error', () => {
        const { result } = renderHook(() => useAgentTeam())

        act(() => listeners.agentLimits.next(limitsDocs()))

        expect(result.current).toMatchObject({ limits: null, error: false })
    })

    it('keeps the newest reading of each account, and drops the unnamed one', () => {
        const { result } = renderHook(() => useAgentTeam())
        const reading = (savedAt: string, account?: string) => ({ savedAt, account })

        act(() => listeners.agentLimits.next(limitsDocs(
            reading('2026-12-20T00:00:00Z', 'a@example.com'),
            reading('2026-12-27T00:00:00Z'),
            reading('2026-12-22T00:00:00Z', 'b@example.com'),
            reading('2026-12-24T00:00:00Z', 'a@example.com'),
        )))

        expect(result.current.limits?.map(({ account, savedAt }) => [account, savedAt])).toEqual([
            ['a@example.com', '2026-12-24T00:00:00Z'],
            ['b@example.com', '2026-12-22T00:00:00Z'],
        ])
    })

    it.each(['agentJobs', 'agentLimits'])('reports a refused read of %s', (target) => {
        const { result } = renderHook(() => useAgentTeam())

        act(() => listeners[target].fail(new Error('permission-denied')))

        expect(result.current.error).toBe(true)
    })

    // Firestore answers an unreachable server with an empty list from its cache.
    it('reports an unreachable database until it answers', () => {
        const { result } = renderHook(() => useAgentTeam())

        act(() => listeners.agentJobs.next({ empty: true, metadata: { fromCache: true }, docs: [] }))
        const whileUnreachable = result.current
        act(() => listeners.agentJobs.next(jobs))

        expect(whileUnreachable).toMatchObject({ jobs: null, error: true })
        expect(result.current).toMatchObject({ jobs: [{ id: 'a1' }], error: false })
    })

    it('takes an empty list from the server as no jobs yet', () => {
        const { result } = renderHook(() => useAgentTeam())

        act(() => listeners.agentJobs.next({ empty: true, metadata: { fromCache: false }, docs: [] }))

        expect(result.current).toMatchObject({ jobs: [], error: false })
    })

    it('listens again on retry', () => {
        const { result } = renderHook(() => useAgentTeam())
        act(() => listeners.agentJobs.fail(new Error('unavailable')))

        act(() => result.current.retry())

        expect(result.current.error).toBe(false)
        expect(onSnapshot).toHaveBeenCalledTimes(4)
        expect(unsubscribe).toHaveBeenCalledTimes(2)
    })

    it('stops listening when unmounted', () => {
        const { unmount } = renderHook(() => useAgentTeam())

        unmount()

        expect(unsubscribe).toHaveBeenCalledTimes(2)
    })
})
