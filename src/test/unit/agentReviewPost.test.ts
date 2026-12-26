// `gh`, the clock and the review file are all fakes: nothing is posted.
/// <reference types="node" />
import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { checkReview, post } from '../../../scripts/agentReview/post.cjs'

const HEAD = 'a'.repeat(40)
const PATCH = [
    '@@ -1,4 +1,4 @@',
    ' one',
    '-two',
    '+TWO',
    ' three',
    ' four',
    '@@ -20,2 +20,3 @@ function x() {',
    ' twenty',
    '+more',
    ' last',
    '\\ No newline at end of file',
].join('\n')
const FILES = [{ filename: 'src/a.ts', patch: PATCH }, { filename: 'logo.png' }]
const review = (extra: object = {}) => ({
    commit: HEAD, event: 'COMMENT', body: 'Reviewed by Ruwan, AI code reviewer\n\nLooks right.',
    comments: [{ path: 'src/a.ts', line: 2, side: 'RIGHT', body: '**Minor** name it.' }], ...extra,
})
const comment = (extra: object) => review({ comments: [{ path: 'src/a.ts', line: 2, body: 'x', ...extra }] })

describe('checkReview', () => {
    it('passes a good one', () => {
        expect(checkReview(review(), FILES)).toEqual([])
    })

    it.each([
        [1, 'RIGHT'], [3, 'RIGHT'], [4, 'RIGHT'], [20, 'RIGHT'], [21, 'RIGHT'], [22, 'RIGHT'], [2, 'LEFT'], [2, undefined],
    ])('takes a comment on line %i, side %s', (line, side) => {
        expect(checkReview(comment({ line, side }), FILES)).toEqual([])
    })

    it.each([
        ['a line between the hunks', { line: 10 }],
        ['line 0', { line: 0 }],
        ['a line past the end', { line: 23 }],
        ['a kept line on the left', { line: 1, side: 'LEFT' }],
        ['a text line number', { line: '2' }],
        ['an unknown side', { side: 'BOTH' }],
        ['a file that did not change', { path: 'src/b.ts' }],
        ['a path out of the repository', { path: '../../etc/passwd' }],
        ['a file with no diff', { path: 'logo.png' }],
        ['an empty comment', { body: '' }],
        ['a key GitHub would not get', { start_line: 1 }],
    ])('refuses %s', (_what, extra) => {
        expect(checkReview(comment(extra), FILES)).not.toEqual([])
    })

    it.each([
        ['nothing', null],
        ['a list', []],
        ['no commit', review({ commit: undefined })],
        ['a short commit', review({ commit: 'abc1234' })],
        ['an unknown event', review({ event: 'MERGE' })],
        ['a body by someone else', review({ body: 'LGTM' })],
        ['comments that are not a list', review({ comments: {} })],
        ['a comment that is not an object', review({ comments: ['x'] })],
        ['an unknown key', review({ commit_id: HEAD })],
        ['60,000 characters', review({ body: `Reviewed by Ruwan, AI code reviewer ${'x'.repeat(60_000)}` })],
        ['more bytes than a runner takes', review({ body: `Reviewed by Ruwan, AI code reviewer ${'ක'.repeat(45_000)}` })],
    ])('refuses %s', (_what, value) => {
        expect(checkReview(value, FILES)).not.toEqual([])
    })

    it.each(['**Blocker** data is lost', '**Major**: no check', '**blocker:** x'])('refuses to approve with %j', (body) => {
        const value = { ...comment({ body }), event: 'APPROVE' }

        expect(checkReview(value, FILES)).toEqual([expect.stringContaining('APPROVE')])
    })

    it('refuses to approve when the review’s own text names a blocker', () => {
        const body = 'Reviewed by Ruwan, AI code reviewer\n\n**Blocker** a file outside the diff breaks.'

        expect(checkReview(review({ event: 'APPROVE', body }), FILES)).toEqual([expect.stringContaining('APPROVE')])
    })

    it('lets changes be requested for a blocker', () => {
        const value = { ...comment({ body: '**Blocker** x' }), event: 'REQUEST_CHANGES' }

        expect(checkReview(value, FILES)).toEqual([])
    })

    it('takes a review with no comments', () => {
        expect(checkReview(review({ event: 'APPROVE', comments: undefined }), FILES)).toEqual([])
    })
})

describe('post', () => {
    const REVIEW_URL = 'https://github.com/acme/site/pull/7#pullrequestreview-2'
    let file: object | string
    let state: string
    let head: string
    let reviewsAfter: number
    let runStatus: string
    let time: number
    let dispatched: { args: string[]; input: string } | null
    let asked: number

    const posted = () => ({
        id: 2, user: { login: 'github-actions[bot]' }, commit_id: HEAD, html_url: REVIEW_URL,
        body: (file as { body: string }).body.replaceAll('\n', '\r\n'),
    })

    const run = jest.fn(async (program: string, args: string[], options?: { input?: string }): Promise<string> => {
        if (program === 'git') return 'https://github.com/acme/site.git\n'
        if (args[0] === 'workflow') {
            dispatched = { args, input: options!.input! }
            return 'https://github.com/acme/site/actions/runs/99\n'
        }
        if (args[0] === 'run') return JSON.stringify({ status: runStatus, conclusion: runStatus === 'completed' ? 'failure' : '' })
        const target = args[1]
        if (target.includes('/files')) return JSON.stringify([FILES.slice(0, 1), FILES.slice(1)])
        if (target.includes('/reviews')) {
            if (!dispatched) return JSON.stringify([[{ ...posted(), id: 1 }]])
            asked += 1
            return JSON.stringify([[{ ...posted(), id: 1 }, ...(asked > reviewsAfter ? [posted()] : [])]])
        }
        return JSON.stringify({ state, head: { sha: head } })
    })

    const deps = () => ({
        run,
        cwd: '/repo',
        readFile: async () => (typeof file === 'string' ? file : JSON.stringify(file)),
        wait: async (ms: number) => void (time += ms),
        now: () => time,
    })
    const send = (...args: string[]) => post(args.length ? args : ['7', 'review.json'], deps())

    beforeEach(() => {
        file = review()
        state = 'open'
        head = HEAD
        reviewsAfter = 2
        runStatus = 'in_progress'
        time = 0
        dispatched = null
        asked = 0
        run.mockClear()
    })

    it('starts the workflow and gives the review’s address', async () => {
        const result = await send()

        expect(result).toEqual({ ok: true, message: REVIEW_URL })
    })

    it('sends the inputs as JSON on stdin, without the commit inside the review', async () => {
        await send()

        expect(dispatched!.args).toEqual(['workflow', 'run', 'agent-review.yml', '--repo', 'acme/site', '--json'])
        const inputs = JSON.parse(dispatched!.input)
        expect(inputs).toMatchObject({ pr: '7', commit: HEAD })
        expect(Object.keys(JSON.parse(inputs.review))).toEqual(['event', 'body', 'comments'])
    })

    it('takes another repository', async () => {
        await send('7', 'review.json', '--repo', 'other/place')

        expect(dispatched!.args).toContain('other/place')
    })

    it.each([
        [['abc', 'review.json']], [['7/../../x', 'review.json']], [['0', 'review.json']], [['7']],
        [['7', 'review.json', '--repo', 'a/b?x']], [['7', 'review.json', '--repo', '../..']],
        [['7', 'review.json', '--repo']], [['7', 'review.json', 'extra']],
    ])('refuses the arguments %j before asking anything', async (args) => {
        const result = await post(args, deps())

        expect(result.ok).toBe(false)
        expect(run.mock.calls.filter(([program]) => program === 'gh')).toEqual([])
    })

    it.each([
        ['the pull request is closed', () => (state = 'closed'), 'not open'],
        ['the head has moved', () => (head = 'c'.repeat(40)), 'moved'],
        ['the file is not JSON', () => (file = '{'), 'review.json'],
        ['the review does not pass', () => (file = comment({ line: 10 })), 'src/a.ts:10'],
    ])('starts nothing when %s, and says why', async (_what, change, reason) => {
        change()

        const result = await send()

        expect(result).toEqual({ ok: false, message: expect.stringContaining(reason) })
        expect(dispatched).toBeNull()
    })

    it('says when the workflow run failed, without waiting the whole time', async () => {
        reviewsAfter = 99
        runStatus = 'completed'

        const result = await send()

        expect(result).toEqual({ ok: false, message: expect.stringContaining('actions/runs/99') })
        expect(time).toBeLessThan(30_000)
    })

    it('keeps waiting when GitHub does not answer once', async () => {
        const real = run.getMockImplementation()!
        let isDown = true
        run.mockImplementation(async (program, args, options) => {
            if (args[0] === 'run' && isDown) {
                isDown = false
                throw new Error('HTTP 502')
            }
            return real(program, args, options)
        })

        const result = await send()

        run.mockImplementation(real)
        expect(result).toEqual({ ok: true, message: REVIEW_URL })
    })

    it('finds the review even when the run’s status never answers', async () => {
        const real = run.getMockImplementation()!
        run.mockImplementation(async (program, args, options) => {
            if (args[0] === 'run') throw new Error('HTTP 502')
            return real(program, args, options)
        })

        const result = await send()

        run.mockImplementation(real)
        expect(result).toEqual({ ok: true, message: REVIEW_URL })
    })

    it('says GitHub did not answer when the review never shows', async () => {
        reviewsAfter = 99
        const real = run.getMockImplementation()!
        run.mockImplementation(async (program, args, options) => {
            if (args[0] === 'run') throw new Error('HTTP 502')
            return real(program, args, options)
        })

        const result = await send()

        run.mockImplementation(real)
        expect(result).toEqual({ ok: false, message: expect.stringMatching(/90 s.*HTTP 502/s) })
        expect(time).toBe(90_000)
    })

    it('gives up after 90 s', async () => {
        reviewsAfter = 99

        const result = await send()

        expect(result).toEqual({ ok: false, message: expect.stringContaining('90 s') })
        expect(time).toBe(90_000)
    })

    it('says when GitHub refuses to start the workflow', async () => {
        const real = run.getMockImplementation()!
        run.mockImplementation(async (program, args, options) => {
            if (args[0] === 'workflow') throw new Error('HTTP 403: not allowed')
            return real(program, args, options)
        })

        const result = await send()

        run.mockImplementation(real)
        expect(result).toEqual({ ok: false, message: expect.stringContaining('403') })
    })
})
