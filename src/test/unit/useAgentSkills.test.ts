import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, renderHook } from '@testing-library/react'
import { onSnapshot, setDoc } from 'firebase/firestore'
import { useAgentSkills } from '../../lib/useAgentSkills'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    onSnapshot: jest.fn(),
    setDoc: jest.fn(),
    doc: jest.fn((_db, path, id) => `${path}/${id}`),
    arrayUnion: jest.fn((...ids) => ({ union: ids })),
    arrayRemove: jest.fn((...ids) => ({ remove: ids })),
    serverTimestamp: jest.fn(() => 'now'),
}))

type Next = (snapshot: unknown) => void
let next: Next
let fail: (error: Error) => void
const unsubscribe = jest.fn()

beforeEach(() => {
    jest.mocked(onSnapshot).mockImplementation(((_target: string, _options: object, onNext: Next, onFail: typeof fail) => {
        next = onNext
        fail = onFail
        return unsubscribe
    }) as never)
    jest.mocked(setDoc).mockResolvedValue(undefined)
})

const snapshot = (off?: string[], fromCache = false) => ({
    exists: () => off !== undefined,
    metadata: { fromCache },
    data: () => (off === undefined ? undefined : { off }),
})

describe('useAgentSkills', () => {
    it('is loading until the document arrives', () => {
        const { result } = renderHook(() => useAgentSkills())

        expect(result.current).toMatchObject({ off: null, error: false })
    })

    // A missing document that the server confirms changes only the metadata.
    it('listens to the one document, metadata included', () => {
        renderHook(() => useAgentSkills())

        expect(onSnapshot).toHaveBeenCalledWith(
            'settings/agentSkills' as never, { includeMetadataChanges: true }, expect.any(Function), expect.any(Function),
        )
    })

    it('returns the ids that are off', () => {
        const { result } = renderHook(() => useAgentSkills())

        act(() => next(snapshot(['vue'])))

        expect([...result.current.off!]).toEqual(['vue'])
    })

    it('takes a missing document as all on', () => {
        const { result } = renderHook(() => useAgentSkills())

        act(() => next(snapshot()))

        expect(result.current.off?.size).toBe(0)
        expect(result.current.error).toBe(false)
    })

    it('uses a cached document while offline', () => {
        const { result } = renderHook(() => useAgentSkills())

        act(() => next(snapshot(['vue'], true)))

        expect(result.current).toMatchObject({ off: new Set(['vue']), error: false })
    })

    it('does not take an empty cache as all on', () => {
        const { result } = renderHook(() => useAgentSkills())

        act(() => next(snapshot(undefined, true)))

        expect(result.current).toMatchObject({ off: null, error: true })
    })

    it('recovers once the server answers', () => {
        const { result } = renderHook(() => useAgentSkills())
        act(() => next(snapshot(undefined, true)))

        act(() => next(snapshot()))

        expect(result.current).toMatchObject({ off: new Set(), error: false })
    })

    it('reports a refused read', () => {
        const { result } = renderHook(() => useAgentSkills())

        act(() => fail(new Error('permission-denied')))

        expect(result.current.error).toBe(true)
    })

    it('listens again on retry', () => {
        const { result } = renderHook(() => useAgentSkills())
        act(() => fail(new Error('unavailable')))

        act(() => result.current.retry())

        expect(result.current.error).toBe(false)
        expect(onSnapshot).toHaveBeenCalledTimes(2)
        expect(unsubscribe).toHaveBeenCalledTimes(1)
    })

    it('stops listening when unmounted', () => {
        const { unmount } = renderHook(() => useAgentSkills())

        unmount()

        expect(unsubscribe).toHaveBeenCalledTimes(1)
    })

    it.each([
        [false, { union: ['vue', 'shadcn'] }],
        [true, { remove: ['vue', 'shadcn'] }],
    ])('saves isOn %s without replacing the list', async (isOn, off) => {
        const { result } = renderHook(() => useAgentSkills())

        await act(() => result.current.setSkills(['vue', 'shadcn'], isOn))

        expect(setDoc).toHaveBeenCalledWith('settings/agentSkills' as never, { off, updatedAt: 'now' }, { merge: true })
    })

    it('writes nothing for no ids', async () => {
        const { result } = renderHook(() => useAgentSkills())

        await act(() => result.current.setSkills([], false))

        expect(setDoc).not.toHaveBeenCalled()
    })

    it('rejects when the write fails', async () => {
        jest.mocked(setDoc).mockRejectedValue(new Error('permission-denied'))
        const { result } = renderHook(() => useAgentSkills())

        const write = result.current.setSkills(['vue'], false)

        await expect(write).rejects.toThrow('permission-denied')
    })
})
