// The workflow is read as text, and its one script is run with a fake `gh`.
/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const yaml = () => readFileSync(path.resolve('.github/workflows/agent-review.yml'), 'utf8')
const script = () => {
    const [, block] = yaml().split(/\n {8}run: \|\n/)
    return block.replace(/^ {10}/gm, '')
}
const HEAD = 'a'.repeat(40)
const review = (extra: object = {}) =>
    JSON.stringify({ event: 'COMMENT', body: 'Reviewed by Ruwan, AI code reviewer', comments: [{ path: 'a', line: 1, body: 'x' }], ...extra })

describe('the workflow file', () => {
    it('can only be started by hand', () => {
        const triggers = yaml().split('\non:\n')[1].split('\npermissions:')[0]

        expect(triggers.match(/^ {2}\S+/gm)).toEqual(['  workflow_dispatch:'])
    })

    it('asks for those two permissions and no others', () => {
        expect(yaml()).toContain('\npermissions:\n  contents: read\n  pull-requests: write\n\n')
        expect(yaml().match(/permissions:/g)).toHaveLength(1)
    })

    it('uses no action and checks nothing out', () => {
        expect(yaml()).not.toMatch(/uses:|checkout/)
    })

    it('puts no expression inside its script', () => {
        expect(script()).not.toContain('${{')
    })
})

describe('the workflow’s script', () => {
    let folder: string

    beforeEach(() => {
        folder = mkdtempSync(path.join(tmpdir(), 'workflow-'))
        writeFileSync(
            path.join(folder, 'gh'),
            `#!/bin/bash
if [[ "$*" == *"--method POST"* ]]; then cat > posted.json; echo https://github.com/x/y/pull/7#r1
else echo "$PULL"; fi
`,
        )
        chmodSync(path.join(folder, 'gh'), 0o755)
    })

    afterEach(() => rmSync(folder, { recursive: true, force: true }))

    const run = (env: object = {}) =>
        spawnSync('bash', ['-c', script()], {
            cwd: folder,
            encoding: 'utf8',
            env: { PATH: `${folder}:${process.env.PATH}`, REPO: 'x/y', PR: '7', COMMIT: HEAD, REVIEW: review(), PULL: `open ${HEAD}`, ...env },
        })
    const posted = () => (existsSync(path.join(folder, 'posted.json')) ? JSON.parse(readFileSync(path.join(folder, 'posted.json'), 'utf8')) : null)

    it('posts the review on the commit that was reviewed', () => {
        const { status } = run()

        expect(status).toBe(0)
        expect(posted()).toEqual({
            commit_id: HEAD, event: 'COMMENT', body: 'Reviewed by Ruwan, AI code reviewer',
            comments: [{ path: 'a', line: 1, side: 'RIGHT', body: 'x' }],
        })
    })

    it('passes hostile text on as text', () => {
        const hostile = '"; touch pwned; $(touch pwned) `touch pwned` \n::add-mask::x'

        run({ REVIEW: review({ comments: [{ path: hostile, line: 1, side: 'LEFT', body: hostile }] }) })

        expect(posted().comments[0].body).toBe(hostile)
        expect(existsSync(path.join(folder, 'pwned'))).toBe(false)
    })

    it('drops keys it does not know', () => {
        run({ REVIEW: review({ commit_id: 'other', comments: [{ path: 'a', line: 1, body: 'x', extra: 1 }] }) })

        expect(posted().commit_id).toBe(HEAD)
        expect(Object.keys(posted().comments[0])).toEqual(['path', 'line', 'side', 'body'])
    })

    it.each([
        ['the pull request is closed', { PULL: `closed ${HEAD}` }],
        ['the head has moved', { PULL: `open ${'b'.repeat(40)}` }],
        ['the number is not a number', { PR: '7/../../issues' }],
        ['the commit is not a commit', { COMMIT: 'main', PULL: 'open main' }],
        ['the review is not JSON', { REVIEW: '{' }],
        ['the review is two documents', { REVIEW: `${review()}${review()}` }],
        ['the event is unknown', { REVIEW: review({ event: 'DISMISS' }) }],
        ['the body is someone else’s', { REVIEW: review({ body: 'LGTM' }) }],
        ['the comments are not a list', { REVIEW: review({ comments: 'x' }) }],
    ])('refuses when %s', (_what, env) => {
        const { status } = run(env)

        expect(status).not.toBe(0)
        expect(posted()).toBeNull()
    })
})
