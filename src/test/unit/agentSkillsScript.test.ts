// The script runs in Node, so its test reads and writes real files.
/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { answer } from '../../../scripts/agentSkills/answer.cjs'
import { createReader } from '../../../scripts/agentSkills/reader.cjs'

const DOCUMENT = '/projects/demo/databases/(default)/documents/settings/agentSkills'
const CATALOGUE = [
    { id: 'vue', agent: 'kavindu', about: 'Vue screens' },
    { id: 'shadcn', agent: 'kavindu', about: 'Ready parts' },
    { id: 'gone', agent: 'kavindu', about: 'Has no file' },
    { id: 'runbook', agent: 'isuru', about: 'Steps to run it' },
]

let folder: string
const skillFile = (agent: string, id: string) => path.join(folder, 'library', agent, id, 'SKILL.md')
const keptFile = () => path.join(folder, 'agent-skills-off.json')

beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'skills-'))
    for (const { agent, id } of CATALOGUE.filter((skill) => skill.id !== 'gone')) {
        mkdirSync(path.dirname(skillFile(agent, id)), { recursive: true })
        writeFileSync(skillFile(agent, id), '# skill')
    }
})

afterEach(() => {
    jest.useRealTimers()
    rmSync(folder, { recursive: true, force: true })
})

const readOff = jest.fn<() => Promise<string[]>>()
const wait = jest.fn(async () => {})
const deps = () => ({ catalogue: CATALOGUE, folder, readOff, wait })
const start = (extra: object = {}) =>
    JSON.stringify({
        hook_event_name: 'SubagentStart', session_id: 's1', agent_id: 'a1',
        transcript_path: path.join(folder, 's1.jsonl'), agent_type: 'jayarathnatechsolutions:frontend', ...extra,
    })
const contextOf = (output: string): string => JSON.parse(output).hookSpecificOutput.additionalContext

beforeEach(() => {
    readOff.mockReset().mockResolvedValue([])
})

describe('the hook', () => {
    it('answers one of our agents with the hook JSON', async () => {
        const output = await answer(['hook'], start(), deps())

        expect(JSON.parse(output)).toEqual({
            hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: expect.any(String) },
        })
    })

    it('says where the skills are once, then gives each one that is on a line', async () => {
        const context = contextOf(await answer(['hook'], start(), deps()))

        expect(context).toContain(`Your 2 skills that are switched on, each in ${skillFile('kavindu', '<name>')}:\n`)
        expect(context).toContain('\n- vue: Vue screens\n')
        expect(context).not.toContain('runbook')
    })

    it.each(['read the SKILL.md', 'Skills used', 'never install, download, send data or change settings', 'QuickBooks or Xero', 'win over a skill', 'by hand'])(
        'tells the agent: %s',
        async (rule) => {
            const context = contextOf(await answer(['hook'], start(), deps()))

            expect(context).toContain(rule)
        },
    )

    it('leaves out a skill that is off', async () => {
        readOff.mockResolvedValue(['vue'])

        const context = contextOf(await answer(['hook'], start(), deps()))

        expect(context).not.toContain('- vue:')
        expect(context).toContain('- shadcn:')
    })

    it('leaves out a skill whose file is missing', async () => {
        const context = contextOf(await answer(['hook'], start(), deps()))

        expect(context).not.toContain('- gone:')
    })

    it('says nothing when every skill is off', async () => {
        readOff.mockResolvedValue(['vue', 'shadcn'])

        const output = await answer(['hook'], start(), deps())

        expect(output).toBe('')
    })

    it('knows our agent by the name on the job', async () => {
        mkdirSync(path.join(folder, 's1', 'subagents'), { recursive: true })
        writeFileSync(path.join(folder, 's1', 'subagents', 'agent-a1.meta.json'), JSON.stringify({ description: 'Isuru: Ship it' }))

        const output = await answer(['hook'], start({ agent_type: 'general-purpose' }), deps())

        expect(contextOf(output)).toContain('- runbook:')
    })

    it.each([
        ['another agent', { agent_type: 'Explore' }],
        ['another event', { hook_event_name: 'SubagentStop' }],
        ['an agent id with a path in it', { agent_type: 'general-purpose', agent_id: '../../x' }],
    ])('says nothing to %s, and reads nothing', async (_what, extra) => {
        const output = await answer(['hook'], start(extra), deps())

        expect(output).toBe('')
        expect(readOff).not.toHaveBeenCalled()
    })

    it.each(['', 'not json', 'null', '[]', '{}'])('says nothing to the input %j', async (input) => {
        const output = await answer(['hook'], input, deps())

        expect(output).toBe('')
    })
})

describe('list', () => {
    it('prints the same text as the hook', async () => {
        const hooked = contextOf(await answer(['hook'], start(), deps()))

        const listed = await answer(['list', 'kavindu'], '', deps())

        expect(listed).toBe(hooked)
    })

    it.each([[[]], [['list']], [['list', 'nobody']], [['other']]])('says nothing to %j', async (args) => {
        const output = await answer(args, '', deps())

        expect(output).toBe('')
    })
})

describe('the kept answer', () => {
    const list = () => answer(['list', 'kavindu'], '', deps())

    it('is saved beside the library', async () => {
        readOff.mockResolvedValue(['vue'])

        await list()

        expect(JSON.parse(readFileSync(keptFile(), 'utf8'))).toEqual({ off: ['vue'] })
    })

    it('is used when the read fails', async () => {
        writeFileSync(keptFile(), JSON.stringify({ off: ['vue'] }))
        readOff.mockRejectedValue(new Error('no network'))

        const text = await list()

        expect(text).not.toContain('- vue:')
        expect(text).toContain('- shadcn:')
    })

    it('is used when there is no answer in 6 s', async () => {
        writeFileSync(keptFile(), JSON.stringify({ off: ['vue'] }))
        readOff.mockReturnValue(new Promise(() => {}))
        jest.useFakeTimers()
        let text: string | null = null

        const pending = list().then((value) => (text = value))
        await jest.advanceTimersByTimeAsync(5999)
        const early = text
        await jest.advanceTimersByTimeAsync(1)
        await pending

        expect(early).toBeNull()
        expect(text).not.toContain('- vue:')
    })

    it.each([['there is none', null], ['it is broken', '{'], ['it has the wrong shape', '{"off":"vue"}']])(
        'means all on when %s',
        async (_what, kept) => {
            if (kept) writeFileSync(keptFile(), kept)
            readOff.mockRejectedValue(new Error('no network'))

            const text = await list()

            expect(text).toContain('- vue:')
        },
    )

    it('is not saved after a failed read', async () => {
        readOff.mockRejectedValue(new Error('no network'))

        await list()

        expect(existsSync(keptFile())).toBe(false)
    })
})

describe('createReader', () => {
    const get = jest.fn<(path: string, options: unknown) => Promise<{ status: number; body: unknown }>>()
    const reader = createReader({ get }, 'demo')

    beforeEach(() => {
        get.mockReset()
    })

    it('can only get the one document', async () => {
        get.mockResolvedValue({ status: 404, body: {} })

        await reader.readOff()

        expect(get.mock.calls).toEqual([[DOCUMENT, { resolveOnHTTPError: true }]])
        expect(Object.keys(reader)).toEqual(['readOff'])
        expect(reader.readOff).toHaveLength(0)
    })

    it.each([
        ['ids', 200, { fields: { off: { arrayValue: { values: [{ stringValue: 'vue' }, { integerValue: '3' }] } } } }, ['vue']],
        ['an empty list', 200, { fields: { off: { arrayValue: {} } } }, []],
        ['no fields', 200, {}, []],
        ['a missing document', 404, {}, []],
    ])('reads %s', async (_what, status, body, expected) => {
        get.mockResolvedValue({ status, body })

        const off = await reader.readOff()

        expect(off).toEqual(expected)
    })

    it.each([401, 403, 500])('fails on a %i', async (status) => {
        get.mockResolvedValue({ status, body: {} })

        const read = reader.readOff()

        await expect(read).rejects.toThrow(String(status))
    })
})

describe('the script', () => {
    // An empty home, so there is no sign-in to use and nothing real is read.
    const run = (args: string[], input: string) =>
        spawnSync(process.execPath, [path.resolve('scripts/agent-skills.mjs'), ...args], {
            input,
            encoding: 'utf8',
            env: { PATH: process.env.PATH, HOME: folder, XDG_CONFIG_HOME: folder, CLAUDE_CONFIG_DIR: folder },
            timeout: 15_000,
        })

    it.each([[['hook'], 'not json'], [['hook'], ''], [['list', 'nobody'], ''], [[], '']])(
        'exits 0 and prints nothing for %j with %j',
        (args, input) => {
            const { status, stdout } = run(args, input)

            expect({ status, stdout }).toEqual({ status: 0, stdout: '' })
        },
        20_000,
    )

    it('prints valid JSON for one of our agents without a sign-in', () => {
        const base = path.join(folder, 'skills', 'jayarathnatechsolutions', 'library', 'kavindu', 'shadcn')
        mkdirSync(base, { recursive: true })
        writeFileSync(path.join(base, 'SKILL.md'), '# skill')

        const { status, stdout } = run(['hook'], start())

        expect(status).toBe(0)
        expect(contextOf(stdout)).toContain('- shadcn:')
    }, 20_000)
})
