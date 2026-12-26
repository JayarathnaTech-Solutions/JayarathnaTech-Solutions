import { describe, expect, it } from '@jest/globals'
import { Timestamp, type DocumentData, type DocumentSnapshot } from 'firebase/firestore'
import { agentPacketsFromDoc } from '../../lib/agentPackets'

const docOf = (data: object | undefined) =>
    ({ id: 'a1', data: () => data }) as unknown as DocumentSnapshot<DocumentData>
const at = (iso: string) => Timestamp.fromDate(new Date(iso))

const totals = {
    in: { count: 1, size: 10 },
    out: { count: 0, size: 0 },
    kinds: { file: 1 },
    filesRead: 1,
    filesChanged: 0,
    skills: ['api-design-principles'],
}
const packet = { id: 'p1', direction: 'in', kind: 'file', name: 'src/App.tsx', size: 10, tokens: 3 }

describe('agentPacketsFromDoc', () => {
    it('maps the document, with ISO times', () => {
        const data = { agent: 'tharindu', updatedAt: at('2026-12-26T10:00:05.000Z'), packets: [{ ...packet, at: at('2026-12-26T10:00:00.000Z') }], totals }

        const saved = agentPacketsFromDoc(docOf(data))

        expect(saved).toEqual({
            id: 'a1',
            agent: 'tharindu',
            updatedAt: '2026-12-26T10:00:05.000Z',
            packets: [{ ...packet, at: '2026-12-26T10:00:00.000Z' }],
            totals,
        })
    })

    it('is null for a job with none saved', () => {
        expect(agentPacketsFromDoc(docOf(undefined))).toBeNull()
    })

    it('fills what is missing, and never calls an undated one new', () => {
        const saved = agentPacketsFromDoc(docOf({ agent: 'isuru' }))

        expect(saved).toEqual({
            id: 'a1',
            agent: 'isuru',
            updatedAt: '1970-01-01T00:00:00.000Z',
            packets: [],
            totals: { in: { count: 0, size: 0 }, out: { count: 0, size: 0 }, kinds: {}, filesRead: 0, filesChanged: 0, skills: [] },
        })
    })
})
