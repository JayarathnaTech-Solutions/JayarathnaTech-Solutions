import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { renderHook, waitFor } from '@testing-library/react'
import { addDoc, deleteDoc, getDocs, runTransaction, Timestamp, updateDoc } from 'firebase/firestore'
import { useWork } from '../../lib/useWork'
import { createWork, deleteWork, loadWork, moveWork, updateWork } from '../../lib/work'
import type { IWorkInput, IWorkItem, WorkActor, WorkStatus } from '../../types'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    addDoc: jest.fn(),
    updateDoc: jest.fn(),
    deleteDoc: jest.fn(),
    getDocs: jest.fn(),
    runTransaction: jest.fn(),
    collection: jest.fn((_db, path) => path),
    doc: jest.fn((_db, path, id) => `${path}/${id}`),
    query: jest.fn((target) => target),
    orderBy: jest.fn(),
    serverTimestamp: jest.fn(() => 'now'),
}))

const staff: WorkActor = { email: 'dev@example.com', name: 'Dev', role: 'developer' }

const input: IWorkInput = {
    kind: 'release',
    title: '  Version two ',
    project: ' Shop ',
    details: ' notes ',
    link: ' https://example.com ',
    severity: '',
    version: ' 2.0 ',
    rollback: ' redeploy ',
    assignee: 'dev@example.com',
    assigneeName: 'Dev',
}

const trimmed = {
    title: 'Version two',
    project: 'Shop',
    details: 'notes',
    link: 'https://example.com',
    severity: '',
    version: '2.0',
    rollback: 'redeploy',
    assignee: 'dev@example.com',
    assigneeName: 'Dev',
}

const item: IWorkItem = {
    ...input,
    id: 'w1',
    status: 'todo',
    note: '',
    decidedBy: '',
    releasedOn: '',
    createdBy: 'dev@example.com',
    createdByName: 'Dev',
    createdAt: '2026-12-01T00:00:00.000Z',
    sentBack: 0,
}

const snapshotOf = (data: object) =>
    ({ docs: [{ id: 'w1', data: () => data }] }) as unknown as Awaited<ReturnType<typeof getDocs>>

// The SDK's overloads don't type the mocked paths, so read the calls untyped.
const firstCall = (write: unknown) => (write as jest.Mock).mock.calls[0] as unknown[]
const written = () => firstCall(updateDoc)

// A stored document: the id is the document's name, not one of its fields.
const fieldsOf = (saved: IWorkItem) => Object.fromEntries(Object.entries(saved).filter(([key]) => key !== 'id'))

afterEach(() => {
    jest.useRealTimers()
})

describe('loadWork', () => {
    it('maps each document, with its time as an ISO string', async () => {
        const createdAt = Timestamp.fromDate(new Date(item.createdAt))
        jest.mocked(getDocs).mockResolvedValue(snapshotOf({ ...fieldsOf(item), createdAt }))

        const items = await loadWork()

        expect(items).toEqual([item])
    })

    it('reads an item from before the count as never sent back', async () => {
        const createdAt = Timestamp.fromDate(new Date(item.createdAt))
        const old: Record<string, unknown> = { ...fieldsOf(item), createdAt }
        delete old.sentBack
        jest.mocked(getDocs).mockResolvedValue(snapshotOf(old))

        const [loaded] = await loadWork()

        expect(loaded.sentBack).toBe(0)
    })
})

describe('createWork', () => {
    it('saves trimmed text as a new item by this person', async () => {
        await createWork(input, staff)

        expect(firstCall(addDoc)).toEqual(['workItems', {
            ...trimmed,
            kind: 'release',
            status: 'todo',
            note: '',
            decidedBy: '',
            releasedOn: '',
            createdBy: 'dev@example.com',
            createdByName: 'Dev',
            createdAt: 'now',
        }])
    })

    it('rejects when the write is refused', async () => {
        jest.mocked(addDoc).mockRejectedValueOnce(new Error('permission-denied'))

        await expect(createWork(input, staff)).rejects.toThrow('permission-denied')
    })
})

describe('updateWork', () => {
    it('writes only what may be edited, trimmed', async () => {
        await updateWork('w1', { ...item, ...input })

        expect(written()).toEqual(['workItems/w1', trimmed])
    })
})

describe('moveWork', () => {
    const update = jest.fn()

    const storeStatus = (status: WorkStatus | null, saved: object = { kind: 'release' }) =>
        jest.mocked(runTransaction).mockImplementation(async (_db, run) =>
            run({ get: async () => ({ exists: () => status !== null, data: () => ({ ...saved, status }) }), update } as never),
        )

    const qa: WorkActor = { email: 'qa@example.com', name: 'QA', role: 'qa' }
    const fail = { to: 'todo', label: 'Fail', needsNote: true } as const

    it.each([
        ['task', {}, 1],
        ['bug', { sentBack: 2 }, 3],
    ])('counts QA failing a %s from the saved document', async (kind, savedCount, sentBack) => {
        storeStatus('review', { kind, ...savedCount })

        // The screen's copy is stale: it must not be what is counted from.
        await moveWork({ ...item, status: 'review', sentBack: 9 }, fail, qa, 'Broken')

        expect(update.mock.calls[0][1]).toEqual({ status: 'todo', note: 'Broken', decidedBy: 'qa@example.com', sentBack })
    })

    it.each<[string, WorkStatus, WorkActor]>([
        ['a design', 'review', qa],
        ['a task reopened', 'done', qa],
        ['a task failed by someone else', 'review', { ...qa, role: 'admin' }],
    ])('does not count %s', async (what, from, who) => {
        storeStatus(from, { kind: what === 'a design' ? 'design' : 'task' })

        await moveWork({ ...item, status: from }, fail, who, 'Broken')

        expect(update.mock.calls[0][1]).not.toHaveProperty('sentBack')
    })
    it.each<[WorkStatus, WorkStatus]>([
        ['todo', 'doing'],
        ['doing', 'todo'],
        ['doing', 'review'],
        ['review', 'doing'],
    ])('writes only the status from %s to %s', async (from, to) => {
        storeStatus(from)

        await moveWork({ ...item, status: from }, { to, label: '', needsNote: false }, staff, 'ignored')

        expect(update.mock.calls[0][1]).toEqual({ status: to })
    })

    it.each<[WorkStatus, WorkStatus]>([
        ['review', 'done'],
        ['review', 'approved'],
        ['review', 'todo'],
        ['approved', 'todo'],
    ])('signs the decision from %s to %s', async (from, to) => {
        storeStatus(from)

        await moveWork({ ...item, status: from }, { to, label: '', needsNote: false }, staff, ' Because ')

        expect(update.mock.calls[0][1]).toEqual({ status: to, note: 'Because', decidedBy: 'dev@example.com' })
    })

    it('empties the release day when reopening', async () => {
        storeStatus('done')

        await moveWork({ ...item, status: 'done' }, { to: 'todo', label: 'Reopen', needsNote: true }, staff, 'Broken')

        expect(update.mock.calls[0][1]).toEqual({ status: 'todo', note: 'Broken', decidedBy: 'dev@example.com', releasedOn: '' })
    })

    it('dates a release with today when it goes live', async () => {
        jest.useFakeTimers()
        jest.setSystemTime(new Date(2026, 11, 26, 23, 30))

        storeStatus('approved')

        await moveWork({ ...item, status: 'approved' }, { to: 'done', label: 'Mark as live', needsNote: false }, staff, '')

        expect(update.mock.calls[0][1]).toEqual({ status: 'done', releasedOn: '2026-12-26' })
    })

    // The button was offered for the status on screen, and would mean another step now.
    it.each([['review'], [null]] as const)('refuses when the item is %s by now', async (status) => {
        storeStatus(status)

        const move = moveWork({ ...item, status: 'todo' }, { to: 'doing', label: 'Start', needsNote: false }, staff, '')

        await expect(move).rejects.toThrow('changed')
        expect(update).not.toHaveBeenCalled()
    })
})

describe('deleteWork', () => {
    it('deletes that item', async () => {
        await deleteWork('w1')

        expect(firstCall(deleteDoc)).toEqual(['workItems/w1'])
    })
})

describe('useWork', () => {
    it('is null while loading', () => {
        jest.mocked(getDocs).mockReturnValue(new Promise(() => {}))

        const { result } = renderHook(() => useWork())

        expect(result.current).toMatchObject({ items: null, error: false })
    })

    it('returns the items', async () => {
        jest.mocked(getDocs).mockResolvedValue(snapshotOf(fieldsOf(item)))

        const { result } = renderHook(() => useWork())

        await waitFor(() => expect(result.current.items).toEqual([item]))
    })

    it('reports a failed load', async () => {
        jest.mocked(getDocs).mockRejectedValue(new Error('unavailable'))

        const { result } = renderHook(() => useWork())

        await waitFor(() => expect(result.current).toMatchObject({ items: null, error: true }))
    })
})
