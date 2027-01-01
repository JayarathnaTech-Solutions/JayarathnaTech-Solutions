// The script runs in Node, so its test reads and writes real files.
/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import catalogue from '../../content/agentSkills.json'
import { answer } from '../../../scripts/agentSkills/answer.cjs'
import { createReader } from '../../../scripts/agentSkills/reader.cjs'

const DOCUMENT = '/projects/demo/databases/(default)/documents/settings/agentSkills'
const CATALOGUE = [
    { id: 'vue', agent: 'kavindu', about: 'Vue screens', group: 'frameworks' },
    { id: 'shadcn', agent: 'kavindu', about: 'Ready parts' },
    { id: 'nuxt', agent: 'kavindu', about: 'Nuxt sites', group: 'frameworks' },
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

    it('says where the skills are once, then names the ones that are on by group', async () => {
        const context = contextOf(await answer(['hook'], start(), deps()))

        expect(context).toContain(`Your 3 skills that are switched on, by group, each in ${skillFile('kavindu', '<name>')}:\n`)
        expect(context).toContain('\n- frameworks: vue, nuxt\n- core: shadcn\n')
        expect(context).not.toContain('runbook')
        expect(context).toMatch(/node "[^"]*agent-skills\.mjs" list kavindu "<group>"/)
    })

    it.each(['First step, before any other', 'read the SKILL.md', 'Skills used', 'never install, download, send data or change settings', 'QuickBooks or Xero', 'win over a skill', 'by hand'])(
        'tells the agent: %s',
        async (rule) => {
            const context = contextOf(await answer(['hook'], start(), deps()))

            expect(context).toContain(rule)
        },
    )

    it('leaves out a skill that is off', async () => {
        readOff.mockResolvedValue(['vue'])

        const context = contextOf(await answer(['hook'], start(), deps()))

        expect(context).toContain('\n- core: shadcn\n- frameworks: nuxt\n')
    })

    it('leaves out a skill whose file is missing', async () => {
        const context = contextOf(await answer(['hook'], start(), deps()))

        expect(context).not.toContain('gone')
    })

    it('says nothing when every skill is off', async () => {
        readOff.mockResolvedValue(['vue', 'nuxt', 'shadcn'])

        const output = await answer(['hook'], start(), deps())

        expect(output).toBe('')
    })

    it('knows our agent by the name on the job', async () => {
        mkdirSync(path.join(folder, 's1', 'subagents'), { recursive: true })
        writeFileSync(path.join(folder, 's1', 'subagents', 'agent-a1.meta.json'), JSON.stringify({ description: 'Isuru: Ship it' }))

        const output = await answer(['hook'], start({ agent_type: 'general-purpose' }), deps())

        expect(contextOf(output)).toContain('- core: runbook')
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

    it('says what each skill in a group is for', async () => {
        const text = await answer(['list', 'kavindu', 'frameworks'], '', deps())

        expect(text).toBe('- vue: Vue screens\n- nuxt: Nuxt sites')
    })

    it.each([[[]], [['list']], [['list', 'nobody']], [['list', 'kavindu', 'no such group']], [['other']]])('says nothing to %j', async (args) => {
        const output = await answer(args, '', deps())

        expect(output).toBe('')
    })
})

describe('skills only for Laravel projects', () => {
    const SKILLS = [
        { id: 'plain', agent: 'kavindu', about: 'For any project' },
        { id: 'eloquent', agent: 'kavindu', about: 'Laravel models', only: 'laravel' },
        { id: 'blade', agent: 'kavindu', about: 'Laravel views', only: 'laravel' },
    ]
    const NOTE = '2 skills for Laravel projects only are left out: this is not a Laravel project.'
    let project: string

    beforeEach(() => {
        for (const { agent, id } of SKILLS) {
            mkdirSync(path.dirname(skillFile(agent, id)), { recursive: true })
            writeFileSync(skillFile(agent, id), '# skill')
        }
        project = path.join(folder, 'project')
        mkdirSync(path.join(project, '.git'), { recursive: true })
        mkdirSync(path.join(project, 'app', 'models'), { recursive: true })
    })

    const composer = (where: string, content: unknown) =>
        writeFileSync(path.join(where, 'composer.json'), typeof content === 'string' ? content : JSON.stringify(content))
    const laravel = { require: { 'laravel/framework': '^12.0' } }
    const hooked = async (cwd?: unknown) => contextOf(await answer(['hook'], start({ cwd }), { ...deps(), catalogue: SKILLS }))
    const listed = (cwd: string) => answer(['list', 'kavindu'], '', { ...deps(), catalogue: SKILLS, cwd })

    it('are given in one, from a folder below it', async () => {
        composer(project, laravel)

        const context = await hooked(path.join(project, 'app', 'models'))

        expect(context).toContain('Your 3 skills')
        expect(context).not.toContain('left out')
    })

    it('are given by list for the current folder', async () => {
        composer(project, laravel)

        const text = await listed(project)

        expect(text).toContain('- laravel: eloquent, blade')
    })

    it('are left out elsewhere, with one line saying so', async () => {
        const context = await hooked(project)

        expect(context).toContain('Your 1 skills')
        expect(context).not.toContain('eloquent')
        expect(context.split('\n').filter((line) => line === NOTE)).toHaveLength(1)
    })

    it('are given at the root of a repository that keeps Laravel in a folder', async () => {
        mkdirSync(path.join(project, 'backend'))
        composer(path.join(project, 'backend'), laravel)

        const text = await listed(project)

        expect(text).toContain('- laravel: eloquent, blade')
    })

    it.each(['vendor', 'node_modules', '.cache'])('are left out when only %s holds Laravel', async (name) => {
        mkdirSync(path.join(project, name))
        composer(path.join(project, name), laravel)

        const text = await listed(project)

        expect(text).toContain(NOTE)
    })

    it('are not looked for above the git root', async () => {
        composer(folder, laravel)

        const text = await listed(project)

        expect(text).toContain(NOTE)
    })

    it.each([
        ['a broken file', '{'],
        ['null', 'null'],
        ['another framework', { require: { 'symfony/symfony': '*' } }],
        ['Laravel only for development', { 'require-dev': { 'laravel/framework': '*' } }],
    ])('are left out when composer.json is %s', async (_what, content) => {
        composer(project, content)

        const text = await listed(project)

        expect(text).toContain(NOTE)
    })

    it.each([undefined, 7, '', 'relative/folder'])('are left out when the hook gives the folder %j', async (cwd) => {
        composer(project, laravel)

        const context = await hooked(cwd)

        expect(context).toContain(NOTE)
    })

    it('are not counted when they are switched off', async () => {
        readOff.mockResolvedValue(['eloquent', 'blade'])

        const text = await listed(project)

        expect(text).not.toContain('left out')
    })
})

describe('an agent with too many skills to name', () => {
    const GROUPS = 40
    const MANY = Array.from({ length: GROUPS * 20 }, (_, n) => ({
        id: `research-skill-${n}`, agent: 'chamodi', about: `Finds thing ${n}`, group: `group ${Math.floor(n / 20)}`,
    }))
    const indexFile = () => path.join(folder, 'agent-skills-index-chamodi.md')
    const many = () => ({ ...deps(), catalogue: MANY })
    const listed = () => answer(['list', 'chamodi'], '', many())

    beforeEach(() => {
        for (const { agent, id } of MANY) {
            mkdirSync(path.dirname(skillFile(agent, id)), { recursive: true })
            writeFileSync(skillFile(agent, id), '# skill')
        }
    })

    it('is given each group’s count instead of the names, with every rule', async () => {
        const short = contextOf(await answer(['hook'], start({ agent_type: 'jayarathnatechsolutions:researcher' }), many()))
        const full = await answer(['list', 'kavindu'], '', deps())
        const rules = full.slice(full.indexOf('First step'))

        expect(short.length).toBeLessThanOrEqual(9500)
        expect(short).toContain('Your 800 skills')
        expect(short).toContain('\n- group 0: 20\n- group 1: 20\n')
        expect(short).not.toContain('research-skill-')
        expect(short).toContain(skillFile('chamodi', '<name>'))
        expect(short).toContain(indexFile())
        expect(short.endsWith(rules)).toBe(true)
    })

    it('has an index of what each skill that is on is for, by group', async () => {
        readOff.mockResolvedValue(['research-skill-1', ...MANY.slice(20, 40).map(({ id }) => id)])

        const short = await listed()
        const index = readFileSync(indexFile(), 'utf8')

        expect(short).toContain('- group 0: 19\n- group 2: 20\n')
        expect(index).toContain('## group 0\n- research-skill-0: Finds thing 0\n- research-skill-2: Finds thing 2\n')
        expect(index).not.toContain('research-skill-1:')
        expect(index).not.toContain('## group 1\n')
        expect(index.match(/^## /gm)).toHaveLength(GROUPS - 1)
        expect(index.match(/^- /gm)).toHaveLength(800 - 21)
    })

    it('can be started 20 at once', async () => {
        const texts = await Promise.all(Array.from({ length: 20 }, listed))

        expect(new Set(texts).size).toBe(1)
        expect(texts[0]).toContain(indexFile())
        expect(readFileSync(indexFile(), 'utf8').match(/^- /gm)).toHaveLength(800)
        expect(readdirSync(folder).sort()).toEqual(['agent-skills-index-chamodi.md', 'agent-skills-off.json', 'library'])
    })

    it('is still answered when the index cannot be written', async () => {
        mkdirSync(indexFile())

        const short = await listed()

        expect(short).toContain('- group 0: 20')
        expect(short).toMatch(/node "[^"]*agent-skills\.mjs" list chamodi "<group>"/)
        expect(short).not.toContain(indexFile())
        expect(short).toContain('Skills used')
        expect(readdirSync(folder).filter((name) => name.includes('index-chamodi.md.'))).toEqual([])
    })

    it('is not sent to an index that is out of date', async () => {
        writeFileSync(indexFile(), '## group 0\n- research-skill-0: Finds thing 0\n')
        chmodSync(folder, 0o500)

        const short = await listed().finally(() => chmodSync(folder, 0o700))

        expect(short).not.toContain(indexFile())
        expect(short).toContain('list chamodi "<group>"')
    })
})

describe('the real catalogue', () => {
    const HOOK_LIMIT = 10_000

    it.each([...new Set(catalogue.map(({ agent }) => agent))])('fits in what a hook may say, for %s', async (agent) => {
        for (const { id } of catalogue.filter((skill) => skill.agent === agent)) {
            mkdirSync(path.dirname(skillFile(agent, id)), { recursive: true })
            writeFileSync(skillFile(agent, id), '# skill')
        }
        const project = path.join(folder, 'laravel')
        mkdirSync(path.join(project, '.git'), { recursive: true })
        writeFileSync(path.join(project, 'composer.json'), '{"require":{"laravel/framework":"*"}}')

        const text = await answer(['list', agent], '', { ...deps(), catalogue, cwd: project })

        expect(text).toContain('Skills used')
        // The folders are longer on a real computer than here.
        expect(text.length).toBeLessThan(HOOK_LIMIT - 500)
    }, 20_000)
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

        expect(text).toContain('\n- frameworks: nuxt\n')
        expect(text).toContain('- core: shadcn')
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
        expect(text).toContain('\n- frameworks: nuxt\n')
    })

    it.each([['there is none', null], ['it is broken', '{'], ['it has the wrong shape', '{"off":"vue"}']])(
        'means all on when %s',
        async (_what, kept) => {
            if (kept) writeFileSync(keptFile(), kept)
            readOff.mockRejectedValue(new Error('no network'))

            const text = await list()

            expect(text).toContain('- frameworks: vue, nuxt')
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
        expect(contextOf(stdout)).toContain('shadcn')
    }, 20_000)
})
