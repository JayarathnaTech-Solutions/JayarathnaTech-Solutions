// Runs the real script and the real git in a made-up repository, with a fake `gh`.
/// <reference types="node" />
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

let folder: string
let bin: string

beforeAll(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'review-script-'))
    bin = path.join(folder, 'bin')
    mkdirSync(bin)
    mkdirSync(path.join(folder, 'repo', '.github', 'workflows'), { recursive: true })
    writeFileSync(path.join(folder, 'repo', '.github', 'workflows', 'agent-review.yml'), 'name: x')
    for (const args of [['init', '-q'], ['remote', 'add', 'origin', 'https://github.com/acme/site.git']]) {
        spawnSync('git', args, { cwd: path.join(folder, 'repo') })
    }
    writeFileSync(
        path.join(bin, 'gh'),
        `#!${process.execPath}
if (process.env.SLOW) setTimeout(() => {}, 60000)
else if (process.env.BROKEN) { console.error('token ghp_secret'); process.exit(1) }
else console.log(JSON.stringify(process.argv[3].includes('reviews') ? [] : [{ number: 3, author_association: 'OWNER', head: { sha: 'x' } }]))
`,
    )
    chmodSync(path.join(bin, 'gh'), 0o755)
})

afterAll(() => rmSync(folder, { recursive: true, force: true }))

const run = (args: string[], input: string, env: object = {}) =>
    spawnSync(process.execPath, [path.resolve('scripts/agent-review.mjs'), ...args], {
        input,
        encoding: 'utf8',
        cwd: path.join(folder, 'repo'),
        env: { PATH: `${bin}:${process.env.PATH}`, HOME: folder, ...env },
        timeout: 20_000,
    })
const start = () => JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: path.join(folder, 'repo') })

describe('the hook script', () => {
    it('prints the hook JSON', () => {
        const { status, stdout } = run(['hook'], start())

        expect(status).toBe(0)
        expect(JSON.parse(stdout).hookSpecificOutput.additionalContext).toContain('#3 (OWNER)')
    }, 30_000)

    it.each([['not json', {}], ['', {}]])('exits 0 and prints nothing for %j', (input, env) => {
        const { status, stdout, stderr } = run(['hook'], input, env)

        expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: '', stderr: '' })
    }, 30_000)

    it('stays silent, and shows no secret, when gh fails', () => {
        const { status, stdout, stderr } = run(['hook'], start(), { BROKEN: '1' })

        expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: '', stderr: '' })
    }, 30_000)

    it('gives up within 10 s when gh hangs', () => {
        const before = Date.now()

        const { status, stdout } = run(['hook'], start(), { SLOW: '1' })

        expect({ status, stdout }).toEqual({ status: 0, stdout: '' })
        expect(Date.now() - before).toBeLessThan(10_000)
    }, 30_000)
})

describe('the post command', () => {
    it('exits 1 and says why when it cannot post', () => {
        const { status, stderr } = run(['post', 'seven', 'review.json'], '')

        expect(status).toBe(1)
        expect(stderr).toContain('Usage')
    }, 30_000)
})
