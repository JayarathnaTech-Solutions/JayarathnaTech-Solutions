import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, renderHook } from '@testing-library/react'
import { onSnapshot } from 'firebase/firestore'
import { createPacketStore, useAgentPackets } from '../../lib/useAgentPackets'
import { fakePacketListeners } from '../support/packetListeners'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    doc: jest.fn((_db: unknown, path: string, id: string) => `${path}/${id}`),
    onSnapshot: jest.fn(),
}))

let store = createPacketStore()
let listeners = fakePacketListeners()
const arrived = jest.fn()

const hidden = (isHidden: boolean) =>
    Object.defineProperty(document, 'hidden', { configurable: true, value: isHidden })

beforeEach(() => {
    listeners = fakePacketListeners()
    jest.mocked(onSnapshot).mockImplementation(listeners.onSnapshot as never)
    store = createPacketStore()
    arrived.mockReset()
    store.onArrive(arrived)
})

afterEach(() => {
    hidden(false)
})

const ids = () => arrived.mock.calls.map(([, packets]) => (packets as { id: string }[]).map(({ id }) => id))

describe('the packet listeners', () => {
    it('opens one per job, however often it is asked for', () => {
        store.want(['a', 'b'])

        store.want(['a', 'b', 'a'])

        expect(listeners.opened).toEqual(['a', 'b'])
    })

    it('closes those no longer needed', () => {
        store.want(['a', 'b'])

        store.want(['b'])

        expect(listeners.closed).toEqual(['a'])
    })

    it('closes all of them on close', () => {
        store.want(['a', 'b'])

        store.close()

        expect(listeners.closed).toEqual(['a', 'b'])
    })

    it('is loading until the server answers', () => {
        store.want(['a'])

        listeners.send('a', null, { fromCache: true })

        expect(store.get('a').status).toBe('loading')
    })

    it('takes a missing document from the server as no data', () => {
        store.want(['a'])

        listeners.send('a', null)

        expect(store.get('a')).toMatchObject({ status: 'ready', data: null })
    })

    it('reports a refused read and leaves the others', () => {
        store.want(['a', 'b'])
        listeners.send('b', ['1'])

        listeners.fail('a')

        expect(store.get('a').status).toBe('failed')
        expect(store.get('b').status).toBe('ready')
    })

    it('opens a new listener on retry', () => {
        store.want(['a'])
        listeners.fail('a')

        store.retry(['a'])

        expect(listeners.opened).toEqual(['a', 'a'])
        expect(store.get('a').status).toBe('loading')
    })

    it('keeps what it read when the listener closes', () => {
        store.want(['a'])
        listeners.send('a', ['1'])

        store.want([])

        expect(store.get('a').data?.packets).toHaveLength(1)
    })
})

describe('what counts as arrived', () => {
    beforeEach(() => store.want(['a']))

    it('leaves out what was there on load', () => {
        listeners.send('a', ['1', '2'])

        expect(arrived).not.toHaveBeenCalled()
    })

    it('tells what came after loading', () => {
        listeners.send('a', ['1'])

        listeners.send('a', ['1', '2', '3'])

        expect(ids()).toEqual([['2', '3']])
    })

    it('counts the first packets of a job that had no document', () => {
        listeners.send('a', null)

        listeners.send('a', ['1'])

        expect(ids()).toEqual([['1']])
    })

    it('leaves out what came while the connection was lost, and goes on after', () => {
        listeners.send('a', ['1'])
        listeners.send('a', ['1'], { fromCache: true })
        listeners.send('a', ['1', '2'])

        listeners.send('a', ['1', '2', '3'])

        expect(ids()).toEqual([['3']])
    })

    it('leaves out what came after the browser said it was offline', () => {
        listeners.send('a', ['1'])

        window.dispatchEvent(new Event('offline'))
        listeners.send('a', ['1', '2'])

        expect(arrived).not.toHaveBeenCalled()
    })

    it('leaves out what came while the tab was hidden, also once it is shown', () => {
        listeners.send('a', ['1'])
        hidden(true)
        listeners.send('a', ['1', '2'])
        hidden(false)

        listeners.send('a', ['1', '2'])

        expect(arrived).not.toHaveBeenCalled()
    })

    it('says it is offline while answers come from the cache', () => {
        listeners.send('a', ['1'])

        listeners.send('a', ['1'], { fromCache: true })

        expect(store.isOffline()).toBe(true)
    })
})

describe('useAgentPackets', () => {
    it('follows the ids it is given and closes on unmount', () => {
        const { rerender, unmount } = renderHook(({ wanted }) => useAgentPackets(wanted), {
            initialProps: { wanted: ['a'] },
        })

        act(() => rerender({ wanted: ['b'] }))
        act(() => unmount())

        expect(listeners.opened).toEqual(['a', 'b'])
        expect(listeners.closed).toEqual(['a', 'b'])
    })
})

describe('a job that began while the view was open', () => {
    const born = () => ({ a: Date.now() + 1 })

    it('counts its first answer from the server as arrived, also after a miss in the cache', () => {
        store.want(['a'], born())
        listeners.send('a', null, { fromCache: true })

        listeners.send('a', ['1'])

        expect(ids()).toEqual([['1']])
    })

    it('stays quiet when that answer comes while the tab is hidden', () => {
        store.want(['a'], born())
        hidden(true)

        listeners.send('a', ['1'])

        expect(arrived).not.toHaveBeenCalled()
    })

    it('stays quiet when the connection dropped before the answer', () => {
        store.want(['a'], born())

        window.dispatchEvent(new Event('offline'))
        listeners.send('a', ['1'])

        expect(arrived).not.toHaveBeenCalled()
    })

    it('stays quiet when it began before the connection came back', () => {
        const startedAt = Date.now() - 1
        store.want([])
        window.dispatchEvent(new Event('online'))

        store.want(['a'], { a: startedAt })
        listeners.send('a', ['1'])

        expect(arrived).not.toHaveBeenCalled()
    })

    it('stays quiet when the server takes 10 seconds to answer', () => {
        jest.useFakeTimers()
        store.want(['a'], born())
        jest.advanceTimersByTime(10_000)

        listeners.send('a', ['1'])

        expect(arrived).not.toHaveBeenCalled()
        jest.useRealTimers()
    })
})
