import { describe, expect, it } from '@jest/globals'
import { Timestamp, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore'
import { agentJobFromDoc, agentLimitsFromDoc } from '../../lib/agentJobs'

const docOf = (data: object | undefined) =>
    ({ id: 'a1', data: () => data }) as unknown as QueryDocumentSnapshot<DocumentData>
const at = (iso: string) => Timestamp.fromDate(new Date(iso))

const stored = {
    agent: 'nethmi',
    title: 'Test the page',
    status: 'done',
    startedAt: at('2026-12-25T19:09:36.000Z'),
    endedAt: at('2026-12-25T19:22:59.000Z'),
    activeSeconds: 803,
    tokensByDay: { '2026-12-26': 100 },
    cacheByDay: { '2026-12-26': 900 },
    model: 'claude-sonnet-5-6',
}

describe('agentJobFromDoc', () => {
    it('maps the document, with ISO times', () => {
        const job = agentJobFromDoc(docOf(stored))

        expect(job).toEqual({
            ...stored,
            id: 'a1',
            startedAt: '2026-12-25T19:09:36.000Z',
            endedAt: '2026-12-25T19:22:59.000Z',
        })
    })

    it('keeps a working job without an end, and fills what is missing', () => {
        const job = agentJobFromDoc(docOf({ agent: 'isuru', status: 'working', startedAt: stored.startedAt }))

        expect(job).toMatchObject({ endedAt: null, title: '', activeSeconds: 0, tokensByDay: {}, cacheByDay: {}, model: '' })
    })
})

describe('a job’s present stretch', () => {
    it('is read as an ISO time when saved', () => {
        const job = agentJobFromDoc(docOf({ ...stored, resumedAt: stored.endedAt }))

        expect(job?.resumedAt).toBe('2026-12-25T19:22:59.000Z')
    })

    it('is left off an older job', () => {
        expect(agentJobFromDoc(docOf(stored))).not.toHaveProperty('resumedAt')
    })
})

describe('agentLimitsFromDoc', () => {
    it('maps the saved limits', () => {
        const limits = agentLimitsFromDoc(docOf({ fiveHourPercent: 12, weeklyPercent: 40, savedAt: stored.endedAt }))

        expect(limits).toEqual({ fiveHourPercent: 12, weeklyPercent: 40, savedAt: '2026-12-25T19:22:59.000Z' })
    })

    it('is null when never saved', () => {
        const limits = agentLimitsFromDoc(docOf(undefined))

        expect(limits).toBeNull()
    })
})

describe('agentLimitsFromDoc with reset times', () => {
    const time = (iso: string) => Timestamp.fromDate(new Date(iso))
    const data = { fiveHourPercent: 1.5, weeklyPercent: 2, savedAt: time('2026-12-26T08:00:00.000Z') }
    const snapshot = (extra: object) => ({ data: () => ({ ...data, ...extra }) }) as never

    it('reads them as ISO times', () => {
        const limits = agentLimitsFromDoc(
            snapshot({ fiveHourResetsAt: time('2026-12-26T10:00:00.000Z'), weeklyResetsAt: time('2026-12-30T00:00:00.000Z') }),
        )

        expect(limits).toMatchObject({ fiveHourResetsAt: '2026-12-26T10:00:00.000Z', weeklyResetsAt: '2026-12-30T00:00:00.000Z' })
    })

    it('leaves them out when they were not saved', () => {
        const limits = agentLimitsFromDoc(snapshot({}))

        expect(Object.keys(limits!)).toEqual(['fiveHourPercent', 'weeklyPercent', 'savedAt'])
    })
})

describe('agentJobFromDoc with a bad document', () => {
    it('keeps only finite, non-negative figures under day keys', () => {
        const byDay = { '2026-12-26': 5, '2026-12-27': '9', '2026-12-28': -1, '2026-12-29': NaN, '2026-12-30': Infinity, total: 4 }

        const job = agentJobFromDoc(docOf({ ...stored, tokensByDay: byDay, cacheByDay: null }))

        expect(job).toMatchObject({ tokensByDay: { '2026-12-26': 5 }, cacheByDay: {} })
    })

    it.each([{ agent: 'mallory' }, { agent: undefined }, { startedAt: undefined }, { startedAt: 'soon' }])(
        'leaves out a job that cannot be shown: %o',
        (bad) => {
            const job = agentJobFromDoc(docOf({ ...stored, ...bad }))

            expect(job).toBeNull()
        },
    )

    it('defaults other wrong values', () => {
        const bad = { title: {}, model: 4, activeSeconds: -3, endedAt: 'later', resumedAt: 5 }

        const job = agentJobFromDoc(docOf({ ...stored, ...bad }))

        expect(job).toMatchObject({ title: '', model: '', activeSeconds: 0, endedAt: null })
        expect(job).not.toHaveProperty('resumedAt')
    })
})
