import { describe, expect, it } from '@jest/globals'
import {
    addRows,
    formatSize,
    isLive,
    newestFirst,
    packetLabel,
    packetSource,
    filesNote,
    sumPacketTotals,
    topPackets,
} from '../../lib/packetView'
import type { IAgentPacket } from '../../types'
import { buildPacket, buildPackets } from '../support/factories'

describe('formatSize', () => {
    it.each([
        [0, '0 B'],
        [581, '581 B'],
        [1000, '1 KB'],
        [17_400, '17 KB'],
        [999_600, '1.0 MB'],
        [1_300_000, '1.3 MB'],
    ])('writes %i as %s', (bytes, text) => {
        expect(formatSize(bytes)).toBe(text)
    })
})

describe('packetLabel', () => {
    it('splits a file into its name and folder', () => {
        const label = packetLabel(buildPacket({ kind: 'file', name: 'src/lib/agentRing.ts' }))

        expect(label).toEqual({ main: 'agentRing.ts', folder: 'src/lib', kind: 'file' })
    })

    it.each([
        ['brief', 'in', 'ashen', 'Brief from Ashen'],
        ['report', 'out', 'ashen', 'Report to Ashen'],
        ['message', 'in', 'owner', 'Message from you'],
    ] as const)('names a %s by who is at the other end', (kind, direction, other, main) => {
        expect(packetLabel(buildPacket({ kind, direction, with: other, name: '' }))).toEqual({ main })
    })

    it.each([
        ['search', 'Search result'],
        ['command', 'Command result'],
        ['web', 'Name not saved'],
    ] as const)('says what it can of a %s without a name', (kind, main) => {
        expect(packetLabel(buildPacket({ kind, name: '' }))).toEqual({ main })
    })

    it.each([
        ['Read files', ['cat', 'sed', 'head', 'tail', 'awk', 'cut', 'wc', 'diff', 'jq']],
        ['Searched files', ['ls', 'find', 'grep', 'rg', 'git grep', 'git ls-files']],
        ['Ran tests', ['npx jest', 'npm test', 'npx vitest', 'npx playwright']],
        ['Checked the code', ['npx tsc', 'npx eslint', 'npx prettier', 'eslint', 'tsc']],
        ['Looked at changes in git', ['git status', 'git diff', 'git log', 'git show', 'git blame', 'git branch']],
        ['Saved work in git', ['git commit', 'git push', 'git add', 'git merge', 'git rebase']],
        ['GitHub', ['gh', 'gh pr', 'gh run']],
        ['Fetched from the web', ['curl', 'wget']],
        ['Ran a script', ['python', 'python3', 'node', 'bash', 'sh']],
        ['Changed files', ['mkdir', 'cp', 'mv', 'rm', 'touch', 'chmod', 'tar', 'zip', 'unzip']],
    ])('calls a command "%s" in plain words, with the command after its kind', (main, commands) => {
        const labels = commands.map((name) => packetLabel(buildPacket({ kind: 'command', name })))

        expect(labels).toEqual(commands.map((name) => ({ main, kind: `command result, ${name}` })))
    })

    it.each(['php artisan', 'npm run', 'git stash', 'constructor'])('keeps %s as its own name', (name) => {
        const label = packetLabel(buildPacket({ kind: 'command', name }))

        expect(label).toEqual({ main: name, kind: 'command result' })
    })

    it('renames commands only', () => {
        expect(packetLabel(buildPacket({ kind: 'web', name: 'cat' }))).toEqual({ main: 'cat', kind: 'web page' })
    })
})

describe('packetSource', () => {
    it.each([
        [{ kind: 'brief', with: 'owner' }, 'You'],
        [{ kind: 'report', with: 'tharindu' }, 'Tharindu'],
        [{ kind: 'file', name: 'Outside the project' }, 'A file outside the project'],
        [{ kind: 'web', name: 'react.dev' }, 'The web'],
        [{ kind: 'other', name: '' }, 'Not known'],
    ] as const)('says where %o is from', (packet, source) => {
        expect(packetSource(buildPacket(packet))).toBe(source)
    })
})

describe('rows', () => {
    const first = buildPackets({ id: 'job1', packets: [buildPacket({ id: 'a', at: '2026-12-26T10:00:00Z' })] })
    const second = buildPackets({ id: 'job2', packets: [buildPacket({ id: 'a', at: '2026-12-26T11:00:00Z' })] })

    it('joins the jobs into one list, newest first, telling equal ids apart', () => {
        const rows = newestFirst(addRows([], [first, second]))

        expect(rows.map((row) => row.key)).toEqual(['job2:a', 'job1:a'])
    })

    // More in the totals than in the list: the oldest were left out.
    const cut = (packets: IAgentPacket[]) => ({
        ...first,
        packets,
        totals: { ...first.totals, in: { count: 151, size: 1 } },
    })
    const at = (id: string, minute: number, overrides: Partial<IAgentPacket> = {}) =>
        buildPacket({ id, at: `2026-12-26T10:0${minute}:00Z`, ...overrides })
    const keys = (rows: { key: string }[]) => rows.map((row) => row.key)

    it('takes the newer packet of a known row, in its place', () => {
        const known = addRows([], [{ ...first, packets: [at('a', 0, { tokens: undefined }), at('b', 1)] }])

        const rows = addRows(known, [{ ...first, packets: [at('a', 0, { tokens: 500 }), at('b', 1)] }])

        expect(rows.map((row) => [row.key, row.packet.tokens])).toEqual([['job1:a', 500], ['job1:b', 9000]])
        expect(rows[1]).toBe(known[1])
    })

    it.each([
        ['newer than the oldest left', cut([at('a', 1)]), at('b', 2)],
        ['the only one', { ...first, packets: [] }, at('b', 0)],
        ['older, with nothing left out', { ...first, packets: [at('a', 1)] }, at('b', 0)],
    ])('drops a row taken back that was %s', (_case, document, takenBack) => {
        const known = addRows([], [{ ...first, packets: [takenBack] }])

        const rows = addRows(known, [document])

        expect(keys(rows)).not.toContain('job1:b')
    })

    it('keeps a row left out that is as old as the oldest one kept', () => {
        const known = addRows([], [{ ...first, packets: [at('b', 1)] }])

        const rows = addRows(known, [cut([at('c', 1)])])

        expect(keys(rows)).toEqual(['job1:b', 'job1:c'])
    })

    it('leaves the rows of a job whose document it was not given', () => {
        const known = addRows([], [first, second])

        expect(addRows(known, [first])).toBe(known)
    })

    it('keeps a row the document has dropped', () => {
        const known = addRows([], [first])

        const rows = addRows(known, [cut([buildPacket({ id: 'b', at: '2026-12-26T12:00:00Z' })])])

        expect(rows.map((row) => row.key)).toEqual(['job1:a', 'job1:b'])
    })

    it('returns the same list when nothing is new', () => {
        const known = addRows([], [first])

        expect(addRows(known, [first])).toBe(known)
    })
})

describe('totals', () => {
    const totals = (count: number, skills: string[]) => ({
        in: { count, size: count * 10 },
        out: { count: 1, size: 5 },
        kinds: {},
        filesRead: 2,
        filesChanged: 1,
        skills,
    })

    it('adds the jobs up, counting a skill once', () => {
        const sum = sumPacketTotals([
            buildPackets({ totals: totals(3, ['tdd', 'review']) }),
            buildPackets({ totals: totals(4, ['tdd']) }),
        ])

        expect(sum).toEqual({
            in: { count: 7, size: 70 },
            out: { count: 2, size: 10 },
            filesRead: 4,
            filesChanged: 2,
            skills: ['tdd', 'review'],
        })
    })

    it.each([
        [1, 1, '1 file read, 1 changed.'],
        [17, 7, '17 files read, 7 changed.'],
    ])('writes %i read and %i changed', (filesRead, filesChanged, text) => {
        expect(filesNote({ filesRead, filesChanged })).toBe(text)
    })
})

describe('skill packets', () => {
    const skill = (name: string) => buildPacket({ kind: 'skill', name })

    it.each([
        ['react-best-practices', 'React best practices'],
        ['react-best-practices, fix-layout-shift, break-ui', 'React best practices and 2 more'],
    ])('names %s as %s', (name, main) => {
        expect(packetLabel(skill(name))).toEqual({ main, kind: 'skill' })
    })

    it('keeps one read of several skills as one entry of the largest', () => {
        const top = topPackets([skill('react-best-practices, break-ui')])

        expect(top).toMatchObject([{ main: 'React best practices and 1 more', name: 'React best practices, Break UI', times: 1 }])
    })
})

describe('topPackets', () => {
    const read = (id: string, name: string, tokens: number) => buildPacket({ id, kind: 'file', name, tokens })

    it('joins by kind and name and lists the 5 largest, largest first', () => {
        const top = topPackets([
            read('1', 'a.ts', 10),
            read('2', 'b.ts', 50),
            read('3', 'a.ts', 70),
            read('4', 'c.ts', 40),
            read('5', 'd.ts', 30),
            read('6', 'e.ts', 20),
            read('7', 'f.ts', 1),
        ])

        expect(top.map(({ main, tokens, times }) => [main, tokens, times])).toEqual([
            ['a.ts', 80, 2],
            ['b.ts', 50, 1],
            ['c.ts', 40, 1],
            ['d.ts', 30, 1],
            ['e.ts', 20, 1],
        ])
    })

    it('joins commands by their plain name', () => {
        const run = (id: string, name: string) => buildPacket({ id, kind: 'command', name, tokens: 10 })

        const top = topPackets([run('1', 'cat'), run('2', 'sed')])

        expect(top).toEqual([
            { key: 'command:Read files', main: 'Read files', name: 'Read files', kind: 'command result', tokens: 20, times: 2 },
        ])
    })

    it('leaves out what was sent', () => {
        expect(topPackets([buildPacket({ direction: 'out', tokens: undefined })])).toEqual([])
    })
})

describe('isLive', () => {
    const now = new Date('2026-12-26T10:10:00Z')

    it.each([
        ['2026-12-26T10:08:01Z', true],
        ['2026-12-26T10:08:00Z', false],
    ])('takes a change at %s as live: %s', (updatedAt, live) => {
        expect(isLive(updatedAt, now)).toBe(live)
    })
})
