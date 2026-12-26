import { describe, expect, it } from '@jest/globals'
import {
    addRows,
    formatSize,
    isLive,
    newestFirst,
    packetLabel,
    packetSource,
    skillsAndFiles,
    sumPacketTotals,
    topPackets,
} from '../../lib/packetView'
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

    it('keeps a row the document has dropped', () => {
        const known = addRows([], [first])

        const rows = addRows(known, [{ ...first, packets: [buildPacket({ id: 'b' })] }])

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
            skills: 2,
        })
    })

    it.each([
        [1, 1, 1, '1 file read, 1 changed, 1 skill used.'],
        [17, 7, 2, '17 files read, 7 changed, 2 skills used.'],
    ])('writes %i read, %i changed and %i skills', (filesRead, filesChanged, skills, text) => {
        expect(skillsAndFiles({ filesRead, filesChanged, skills })).toBe(text)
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
