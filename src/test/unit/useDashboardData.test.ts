import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, renderHook } from '@testing-library/react'
import { limit, onSnapshot } from 'firebase/firestore'
import { useDashboardData } from '../../lib/useDashboardData'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    onSnapshot: jest.fn(),
    collection: jest.fn((_db, name) => name),
    query: jest.fn((name) => name),
    where: jest.fn(),
    limit: jest.fn(),
    orderBy: jest.fn(),
}))

interface IListener {
    next: (snapshot: unknown) => void
    fail: (error: Error) => void
}

const PUBLIC_PARTS = ['projects', 'quotes', 'testimonials']
const ADMIN_PARTS = ['customers', 'engagements', 'expenses', 'invoices', 'receipts']

const listeners: Record<string, IListener> = {}
const unsubscribe = jest.fn()

beforeEach(() => {
    Object.keys(listeners).forEach((name) => delete listeners[name])
    jest.mocked(onSnapshot).mockImplementation(((
        name: string,
        _options: unknown,
        next: IListener['next'],
        fail: IListener['fail'],
    ) => {
        listeners[name] = { next, fail }
        return unsubscribe
    }) as never)
})

const snapshot = (ids: string[] = [], fromCache = false) => ({
    docs: ids.map((id) => ({ id, data: () => ({ amount: 5, spentOn: '2026-12-01' }) })),
    empty: ids.length === 0,
    metadata: { fromCache },
})

const answer = (names: string[], ids: Record<string, string[]> = {}) =>
    act(() => names.forEach((name) => listeners[name].next(snapshot(ids[name]))))

describe('useDashboardData', () => {
    it('opens no listener on the money collections for non-admins', () => {
        renderHook(() => useDashboardData(false))

        expect(Object.keys(listeners).sort()).toEqual(PUBLIC_PARTS)
    })

    it('gives non-admins no money data', () => {
        const { result } = renderHook(() => useDashboardData(false))

        answer(PUBLIC_PARTS)

        expect(result.current.data).toMatchObject({ billing: null, expenses: null })
    })

    it('is loading until every part has answered', () => {
        const { result } = renderHook(() => useDashboardData(true))

        answer([...PUBLIC_PARTS, ...ADMIN_PARTS.slice(1)])

        expect(result.current).toMatchObject({ data: null, error: false })
    })

    it('replaces what it had when a snapshot arrives again', () => {
        const { result } = renderHook(() => useDashboardData(true))
        answer([...PUBLIC_PARTS, ...ADMIN_PARTS], { expenses: ['e1'] })

        answer(['expenses'], { expenses: ['e1', 'e2'] })

        expect(result.current.data?.expenses?.map(({ id }) => id)).toEqual(['e1', 'e2'])
    })

    it('counts every pending testimonial and lists five', () => {
        const { result } = renderHook(() => useDashboardData(false))

        answer(PUBLIC_PARTS, { testimonials: ['1', '2', '3', '4', '5', '6'] })

        expect(result.current.data?.pendingTestimonialsCount).toBe(6)
        expect(result.current.data?.pendingTestimonials).toHaveLength(5)
    })

    it('caps how many pending testimonials it reads', () => {
        renderHook(() => useDashboardData(false))

        expect(limit).toHaveBeenCalledWith(100)
    })

    it('lists the newest pending testimonials first', () => {
        const { result } = renderHook(() => useDashboardData(false))
        const docs = [1, 2, 3, 4, 5, 6].map((day) => ({ id: `t${day}`, data: () => ({ createdAt: `2026-12-0${day}T08:00:00.000Z` }) }))
        answer(['projects', 'quotes'])

        act(() => listeners.testimonials.next({ docs, empty: false, metadata: { fromCache: false } }))

        expect(result.current.data?.pendingTestimonials.map(({ id }) => id)).toEqual(['t6', 't5', 't4', 't3', 't2'])
    })

    it('reports a refused listener', () => {
        const { result } = renderHook(() => useDashboardData(true))

        act(() => listeners.expenses.fail(new Error('permission-denied')))

        expect(result.current.error).toBe(true)
    })

    it('takes an empty answer from the cache as no connection, not as no data', () => {
        const { result } = renderHook(() => useDashboardData(false))
        answer(['projects', 'testimonials'])

        act(() => listeners.quotes.next(snapshot([], true)))

        expect(result.current).toMatchObject({ data: null, error: true })
    })

    it('recovers by itself when the server confirms a collection is empty', () => {
        const { result } = renderHook(() => useDashboardData(false))
        answer(['projects', 'testimonials'])
        act(() => listeners.quotes.next(snapshot([], true)))

        answer(['quotes'])

        expect(result.current).toMatchObject({ error: false, data: { quotes: [] } })
    })

    it('asks to hear when an empty answer is confirmed', () => {
        renderHook(() => useDashboardData(false))

        expect(jest.mocked(onSnapshot).mock.calls.map((call) => call[1])).toEqual(
            Array(3).fill({ includeMetadataChanges: true }),
        )
    })

    it('keeps showing an empty collection when the connection drops later', () => {
        const { result } = renderHook(() => useDashboardData(false))
        answer(PUBLIC_PARTS)

        act(() => listeners.quotes.next(snapshot([], true)))

        expect(result.current).toMatchObject({ error: false, data: { quotes: [] } })
    })

    it('opens new listeners on retry and recovers', () => {
        const { result } = renderHook(() => useDashboardData(false))
        act(() => listeners.quotes.fail(new Error('unavailable')))

        act(() => result.current.retry())
        answer(PUBLIC_PARTS)

        expect(onSnapshot).toHaveBeenCalledTimes(6)
        expect(result.current).toMatchObject({ error: false, data: { quotes: [] } })
    })

    it('closes every listener on unmount', () => {
        const { unmount } = renderHook(() => useDashboardData(true))

        unmount()

        expect(unsubscribe).toHaveBeenCalledTimes(8)
    })
})
