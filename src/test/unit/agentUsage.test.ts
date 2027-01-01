// The script runs in Node, so its test reads and writes real files.
/// <reference types="node" />
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { findPastJobs, jobFromHook } from '../../../scripts/agentUsage/jobs.cjs'
import { createTranscript, parseLimits, whoIs } from '../../../scripts/agentUsage/parse.cjs'
import { createNames } from '../../../scripts/agentUsage/names.cjs'
import { createStore } from '../../../scripts/agentUsage/store.cjs'
import agentSkills from '../../content/agentSkills.json'

// Local times, so the days are the same in any time zone.
const at = (day: number, hour: number, minute = 0, second = 0) => new Date(2026, 11, day, hour, minute, second).toISOString()

const prompt = (timestamp: string, content = 'do it', extra: object = {}) =>
    ({ type: 'user', timestamp, message: { content }, ...extra })
const toolResult = (timestamp: string) =>
    ({ type: 'user', timestamp, message: { content: [{ type: 'tool_result', content: 'secret output' }] } })
const reply = (timestamp: string, id: string, output: number, extra: { stop?: string; tool?: string; model?: string } = {}) => ({
    type: 'assistant',
    timestamp,
    message: {
        id,
        model: extra.model ?? 'claude-sonnet-5-6',
        stop_reason: extra.stop ?? 'tool_use',
        content: extra.tool ? [{ type: 'tool_use', name: extra.tool }] : [{ type: 'text', text: 'secret reply' }],
        usage: { input_tokens: 1, cache_creation_input_tokens: 10, output_tokens: output, cache_read_input_tokens: 500 },
    },
})
// Carried over from the parent: its time is long before the job's own start.
const carried = { type: 'attachment', timestamp: at(25, 8), attachment: { type: 'queued_command', prompt: 'earlier' } }
const command = (timestamp: string, name = '/team') =>
    prompt(timestamp, `<command-message>team</command-message>\n<command-name>${name}</command-name>\n<command-args>secret</command-args>`)

const parse = (lines: object[], options?: { isCeo?: boolean }) => {
    const transcript = createTranscript(options)
    lines.forEach((line) => transcript.add(JSON.stringify(line)))
    return transcript.result()!
}

describe('whoIs', () => {
    it.each([
        ['designer', 'senuri'], ['frontend', 'kavindu'], ['backend', 'tharindu'], ['qa', 'nethmi'],
        ['devops', 'isuru'], ['finance', 'dilini'], ['hr', 'sachini'], ['reviewer', 'ruwan'],
        ['researcher', 'chamodi'],
    ])('knows the %s agent', (role, agent) => {
        expect(whoIs(`jayarathnatechsolutions:${role}`, 'A job')).toEqual({ agent, title: 'A job' })
    })

    it('knows an older job by the name before the colon', () => {
        expect(whoIs('general-purpose', 'Nethmi: test in a browser')).toEqual({ agent: 'nethmi', title: 'test in a browser' })
    })

    it('knows the reviewer by name too', () => {
        expect(whoIs('general-purpose', 'Ruwan: review it')).toEqual({ agent: 'ruwan', title: 'review it' })
    })

    it('knows the researcher by name too', () => {
        expect(whoIs('general-purpose', 'Chamodi: look it up')).toEqual({ agent: 'chamodi', title: 'look it up' })
    })

    it('drops the name from a typed agent’s title and cuts it at 200', () => {
        const { title } = whoIs('jayarathnatechsolutions:qa', `Nethmi: ${'a'.repeat(300)}`)!

        expect(title).toBe('a'.repeat(200))
    })

    it.each([
        ['general-purpose', 'Explore the code'],
        ['frontend-lead', 'Frontend-lead: design'],
        ['jayarathnatechsolutions:chef', 'Cook'],
        ['general-purpose', undefined],
    ])('ignores %s "%s"', (type, description) => {
        expect(whoIs(type, description)).toBeNull()
    })
})

describe('reading a subagent transcript', () => {
    it('starts at its own prompt, not at the lines carried from the parent', () => {
        const job = parse([carried, prompt(at(26, 1)), reply(at(26, 1, 5), 'm1', 100)])

        expect(job).toMatchObject({ startedAt: at(26, 1), endedAt: at(26, 1, 5), activeSeconds: 300 })
    })

    it('counts a message written on several lines once, by its last line', () => {
        const job = parse([prompt(at(26, 1)), reply(at(26, 1, 1), 'm1', 5), reply(at(26, 1, 2), 'm1', 100)])

        expect(job.tokensByDay).toEqual({ '2026-12-26': 111 })
        expect(job.cacheByDay).toEqual({ '2026-12-26': 500 })
    })

    it('splits tokens at local midnight', () => {
        const job = parse([prompt(at(25, 23, 59)), reply(at(25, 23, 59, 30), 'm1', 9), reply(at(26, 0, 1), 'm2', 19)])

        expect(job.tokensByDay).toEqual({ '2026-12-25': 20, '2026-12-26': 30 })
    })

    it('leaves out the wait between two runs', () => {
        const job = parse([
            prompt(at(26, 1)),
            reply(at(26, 1, 1), 'm1', 1, { tool: 'SubagentHandback' }),
            toolResult(at(26, 1, 1, 30)),
            prompt(at(26, 5), 'one more thing'),
            reply(at(26, 5, 1), 'm2', 1, { stop: 'end_turn' }),
        ])

        expect(job).toMatchObject({ activeSeconds: 150, startedAt: at(26, 1), endedAt: at(26, 5, 1), finished: true })
    })

    it('is not finished while it is still using tools', () => {
        const job = parse([prompt(at(26, 1)), reply(at(26, 1, 1), 'm1', 1)])

        expect(job.finished).toBe(false)
    })

    it('skips lines that are not messages, broken ones and made-up replies', () => {
        const transcript = createTranscript()
        transcript.add('not json')
        transcript.add(JSON.stringify(prompt(at(26, 1))))
        transcript.add(JSON.stringify(reply(at(26, 1, 1), 'm1', 1)))
        transcript.add(JSON.stringify(reply(at(26, 1, 2), 'm2', 999, { model: '<synthetic>' })))

        expect(transcript.result()).toMatchObject({ tokensByDay: { '2026-12-26': 12 }, model: 'claude-sonnet-5-6' })
    })

    it('is nothing without a prompt', () => {
        expect(parse([carried])).toBeNull()
    })
})

describe('reading the CEO’s transcript', () => {
    const before = [prompt(at(26, 1), 'hello'), reply(at(26, 1, 1), 'm0', 1000, { stop: 'end_turn' })]

    it.each(['/team', '/jayarathnatechsolutions:team'])('counts from %s on', (name) => {
        const job = parse([...before, command(at(26, 2), name), reply(at(26, 2, 1), 'm1', 9)], { isCeo: true })

        expect(job).toMatchObject({ startedAt: at(26, 2), activeSeconds: 60, tokensByDay: { '2026-12-26': 20 } })
    })

    it('leaves out the subagents’ own messages', () => {
        const side = { ...reply(at(26, 2, 2), 'm2', 900), isSidechain: true }

        const job = parse([command(at(26, 2)), reply(at(26, 2, 1), 'm1', 9), side], { isCeo: true })

        expect(job.tokensByDay).toEqual({ '2026-12-26': 20 })
    })

    it.each([
        ['without the command', before],
        ['where the command is only quoted', [prompt(at(26, 1), 'type <command-name>/team</command-name>'), reply(at(26, 1, 1), 'm1', 1)]],
    ])('is nothing %s', (_what, lines) => {
        expect(parse(lines, { isCeo: true })).toBeNull()
    })
})

describe('parseLimits', () => {
    it('reads the two percentages', () => {
        expect(parseLimits('12', '40.5')).toEqual({ fiveHourPercent: 12, weeklyPercent: 40.5 })
    })

    it.each([['101', '1'], ['-1', '1'], ['1', 'many'], ['1', ''], ['1', undefined]])('refuses %s and %s', (a, b) => {
        expect(parseLimits(a, b)).toBeNull()
    })

    it('keeps one decimal', () => {
        expect(parseLimits('12.34', '99.96')).toEqual({ fiveHourPercent: 12.3, weeklyPercent: 100 })
    })

    it('reads the two reset times', () => {
        const limits = parseLimits('1', '2', '2026-12-26T12:00:00Z', '2026-12-30T05:30:00.000+05:30')

        expect(limits).toMatchObject({
            fiveHourResetsAt: new Date('2026-12-26T12:00:00Z'),
            weeklyResetsAt: new Date('2026-12-30T00:00:00Z'),
        })
    })

    it('takes a weekly reset without a 5-hour one', () => {
        const limits = parseLimits('1', '2', '', '2026-12-30T00:00:00Z')

        expect(Object.keys(limits!)).toEqual(['fiveHourPercent', 'weeklyPercent', 'weeklyResetsAt'])
    })

    it.each(['soon', '1700000000', '2026-12-26', '2026-12-26T12:00:00', '2026-13-45T12:00:00Z', '$(rm -rf /)'])(
        'drops the reset time %j but keeps the percentages',
        (reset) => {
            expect(parseLimits('1', '2', reset, reset)).toEqual({ fiveHourPercent: 1, weeklyPercent: 2 })
        },
    )
})

describe('createStore', () => {
    const patch = jest.fn<(path: string, body: unknown) => Promise<unknown>>(async () => ({}))
    const store = createStore({ patch }, 'demo')

    it('writes a job as Firestore values', async () => {
        await store.write('agentJobs/a1', { title: 't', activeSeconds: 3, endedAt: null, startedAt: new Date(at(26, 1)), tokensByDay: { '2026-12-26': 5 } })

        expect(patch).toHaveBeenCalledWith('/projects/demo/databases/(default)/documents/agentJobs/a1', {
            fields: {
                title: { stringValue: 't' },
                activeSeconds: { integerValue: '3' },
                endedAt: { nullValue: null },
                startedAt: { timestampValue: at(26, 1) },
                tokensByDay: { mapValue: { fields: { '2026-12-26': { integerValue: '5' } } } },
            },
        })
    })

    it('writes the limits', async () => {
        await store.write('agentLimits/main_0123456789abcdef', { weeklyPercent: 1.5 })

        expect(patch).toHaveBeenCalledTimes(1)
    })

    it.each([
        'staff/a@example.com', 'agentJobs', 'agentJobs/a1/more/b', 'agentJobs/../staff', 'agentLimits/other', 'agentLimits/latest', 'agentLimits/uid1_0123456789abcdef',
        'workItems/w1', 'xagentJobs/a1', 'agentJobs/a1?x=1',
    ])('refuses to write %s', async (target) => {
        await expect(store.write(target, {})).rejects.toThrow('Refused')
        expect(patch).not.toHaveBeenCalled()
    })
})

describe('jobs on this computer', () => {
    const SESSION = '0c051064-b3c0-4782-8776-bc7f14a0033c'
    let root: string
    let folder: string
    let main: string

    const jsonl = (lines: object[]) => lines.map((line) => JSON.stringify(line)).join('\n')
    const addAgent = (id: string, meta: object, lines: object[]) => {
        writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${id}.meta.json`), JSON.stringify(meta))
        writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${id}.jsonl`), jsonl(lines))
    }

    beforeAll(() => {
        root = mkdtempSync(path.join(tmpdir(), 'agent-usage-'))
        folder = path.join(root, '-project')
        main = path.join(folder, `${SESSION}.jsonl`)
        mkdirSync(path.join(folder, SESSION, 'subagents'), { recursive: true })
        writeFileSync(main, jsonl([command(at(26, 1)), reply(at(26, 1, 1), 'c1', 9, { stop: 'end_turn' })]))
        addAgent('a1', { agentType: 'jayarathnatechsolutions:qa', description: 'Nethmi: test' }, [
            prompt(at(26, 1)),
            reply(at(26, 1, 2), 'm1', 9, { tool: 'SubagentHandback' }),
        ])
        addAgent('a2', { agentType: 'general-purpose', description: 'Explore' }, [prompt(at(26, 1)), reply(at(26, 1, 2), 'm2', 9)])
    })

    afterAll(() => rmSync(root, { recursive: true, force: true }))

    const hook = (event: string, extra: object = {}) =>
        jobFromHook(
            { hook_event_name: event, session_id: SESSION, transcript_path: main, ...extra },
            { now: new Date(at(26, 3)), wait: async () => {} },
        )
    const agentHook = { agent_id: 'a1', agent_type: 'jayarathnatechsolutions:qa' }

    it('finds the company’s past jobs and nobody else’s', async () => {
        const jobs = await findPastJobs(root)

        expect(jobs.map(({ path: target }: { path: string }) => target).sort()).toEqual(['agentJobs/a1', 'agentJobs/ashen-0c051064'])
    })

    it('saves only the contract’s fields', async () => {
        const [{ data }] = await findPastJobs(root)

        expect(Object.keys(data).sort()).toEqual(
            ['activeSeconds', 'agent', 'cacheByDay', 'endedAt', 'model', 'startedAt', 'status', 'title', 'tokensByDay'],
        )
        expect(JSON.stringify(data)).not.toContain('secret')
    })

    it('saves a working job when one starts', async () => {
        const write = await hook('SubagentStart', { agent_id: 'new1', agent_type: 'jayarathnatechsolutions:devops' })

        expect(write).toMatchObject({
            path: 'agentJobs/new1',
            data: { agent: 'isuru', title: 'Job in progress', status: 'working', endedAt: null, startedAt: new Date(at(26, 3)) },
        })
    })

    it('saves the finished figures when one stops', async () => {
        const transcript = path.join(folder, SESSION, 'subagents', 'agent-a1.jsonl')

        const write = await hook('SubagentStop', { ...agentHook, agent_transcript_path: transcript })

        expect(write).toMatchObject({
            path: 'agentJobs/a1',
            data: { agent: 'nethmi', title: 'test', status: 'done', activeSeconds: 120, endedAt: new Date(at(26, 1, 2)) },
        })
    })

    it('updates the CEO’s job on stop', async () => {
        const write = await hook('Stop')

        expect(write).toMatchObject({ path: 'agentJobs/ashen-0c051064', data: { agent: 'ashen', status: 'done', activeSeconds: 60 } })
    })

    it.each([
        ['someone else’s agent', 'SubagentStart', { agent_id: 'x1', agent_type: 'Explore' }],
        ['an id that is a path', 'SubagentStart', { agent_id: '../x', agent_type: 'jayarathnatechsolutions:qa' }],
        ['another event', 'PreToolUse', {}],
        ['a session with no transcript', 'Stop', { transcript_path: '/nowhere/none.jsonl' }],
    ])('saves nothing for %s', async (_what, event, extra) => {
        const write = await hook(event, extra).catch(() => null)

        expect(write).toBeNull()
    })
})

describe('names that are safe to keep', () => {
    let root: string
    let project: string
    const names = createNames()

    beforeAll(() => {
        root = mkdtempSync(path.join(tmpdir(), 'agent-names-'))
        project = path.join(root, 'project')
        mkdirSync(path.join(project, '.git'), { recursive: true })
        mkdirSync(path.join(project, 'src'))
        mkdirSync(path.join(root, 'private'))
        writeFileSync(path.join(root, 'private', 'secret.txt'), 'x')
        symlinkSync(path.join(root, 'private'), path.join(project, 'link'))
    })

    afterAll(() => rmSync(root, { recursive: true, force: true }))

    it('names a file inside the project by its relative path', () => {
        expect(names.path(path.join(project, 'src', 'App.tsx'), project)).toBe('src/App.tsx')
    })

    it.each([
        '../private/secret.txt',
        'src/../../private/secret.txt',
        '/etc/passwd',
        'link/secret.txt',
        'link/new-file',
        '~/.ssh/id_rsa',
        '$HOME/.env',
    ])('keeps no path for %s', (file) => {
        expect(names.path(file, project)).toBe('Outside the project')
    })

    it('knows no project outside a repository', () => {
        expect(names.rootOf(path.join(root, 'private'))).toBeNull()
    })

    it('finds the project from a folder inside it', () => {
        expect(names.rootOf(path.join(project, 'src'))).toBe(project)
    })

    it.each([`src/a\nSECRET`, `src/${'a'.repeat(300)}`, 42, undefined])('keeps no name for the odd path %j', (file) => {
        expect(names.path(file, project)).toBe('')
    })

    it.each([
        ['git diff --stat HEAD', 'git diff'],
        ['npx jest src/test/unit/a.test.ts', 'npx jest'],
        ['npm run build', 'npm run'],
        ['ls -la /home/x/SECRET', 'ls'],
        ['cd /a/SECRET && npm test -- SECRET', 'npm test'],
        ['cd "/a b/SECRET"; git log', 'git log'],
        ['FOO=SECRET npm test', 'npm test'],
        ['FOO="SECRET value" BAR=\'SECRET\' node SECRET.js', 'node'],
        ['curl -H "Authorization: Bearer SECRET" https://SECRET@x.test', 'curl'],
        ['bash -c "echo SECRET"', 'bash'],
        ['cat > /tmp/SECRET <<EOF\nSECRET\nEOF', 'cat'],
        ['# SECRET note\ngit status', 'git status'],
        ['timeout 60 npx tsc -b', 'npx tsc'],
        ['git SECRET', 'git'],
        ['S=/tmp/SECRET; git status', 'git status'],
        ['set -euo pipefail\nD="/a/SECRET"\nls $D', 'ls'],
        ['FOO=$(cat SECRET) npm test', ''],
        ['FOO=SECRET\\ npm git diff', ''],
        ['SECRET --flag', ''],
        ['/home/SECRET/bin/tool run', ''],
        ['$SECRET', ''],
        ['constructor toString', ''],
        ['git constructor', 'git'],
        ['', ''],
    ])('names the command %j as %j', (command, name) => {
        expect(names.command(command)).toBe(name)
    })

    it.each([
        ['https://user:SECRET@docs.example.com:8443/SECRET?q=SECRET#SECRET', 'docs.example.com'],
        ['example.com/SECRET', 'example.com'],
        ['http://localhost:5173/admin', 'localhost'],
        ['file:///home/SECRET', ''],
        ['data:text/plain,SECRET', ''],
        ['back', ''],
        ['SECRET words here', ''],
        [undefined, ''],
    ])('names the address %j as %j', (url, name) => {
        expect(names.host(url)).toBe(name)
    })

    it.each([
        ['api-design-principles', 'api-design-principles'],
        ['jayarathnatechsolutions:api-design-principles', 'api-design-principles'],
        ['SECRET', ''],
        [undefined, ''],
    ])('names the skill %j as %j', (skill, name) => {
        expect(names.skill(skill)).toBe(name)
    })
})

describe('packets from a transcript', () => {
    const CWD = '/work/project'
    const names = createNames({ isRepository: (folder: string) => folder === CWD, real: (file: string) => file })
    let count = 0
    const line = (type: string, content: unknown, extra: object = {}) => ({
        type,
        timestamp: at(26, 1, 0, count),
        uuid: `u${count++}`,
        cwd: CWD,
        message: { content },
        ...extra,
    })
    const ask = (content: string, extra: object = {}) => line('user', content, extra)
    const toolUse = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input })
    const says = (id: string, blocks: object[], usage: object = { input_tokens: 0, output_tokens: 1 }) =>
        line('assistant', blocks, { message: { id, model: 'claude', content: blocks, usage } })
    const back = (id: string, content = 'SECRET output', extra: object = {}, block: object = {}) =>
        line('user', [{ type: 'tool_result', tool_use_id: id, content, ...block }], extra)
    const read = (lines: object[], options: { isCeo?: boolean } = {}) => {
        const transcript = createTranscript({ ...options, names })
        lines.forEach((entry) => transcript.add(JSON.stringify(entry)))
        return transcript.packets()
    }
    /** One call and its result, after the brief. */
    const call = (name: string, input: object, extra: object = {}, block: object = {}) =>
        read([ask('SECRET brief'), says('m1', [toolUse('t1', name, input)]), back('t1', 'SECRET output', extra, block)])
    const second = (name: string, input: object) => call(name, input).packets[1]

    it('takes the first prompt as the brief from Ashen, and keeps none of it', () => {
        const { packets } = read([ask('SECRET brief')])

        expect(packets).toEqual([{ id: expect.any(String), at: expect.any(String), direction: 'in', kind: 'brief', name: '', with: 'ashen', size: 12 }])
    })

    it.each([
        ['Read', { file_path: `${CWD}/src/App.tsx` }, 'in', 'file', 'src/App.tsx'],
        ['Read', { file_path: '/home/x/.env' }, 'in', 'file', 'Outside the project'],
        ['Edit', { file_path: `${CWD}/a.ts`, new_string: 'SECRET' }, 'out', 'change', 'a.ts'],
        ['Write', { file_path: `${CWD}/b.ts`, content: 'SECRET' }, 'out', 'change', 'b.ts'],
        ['Bash', { command: 'TOKEN=SECRET git diff SECRET' }, 'in', 'command', 'git diff'],
        ['Grep', { pattern: 'SECRET' }, 'in', 'search', ''],
        ['WebFetch', { url: 'https://example.com/SECRET' }, 'in', 'web', 'example.com'],
        ['WebSearch', { query: 'SECRET' }, 'in', 'web', ''],
        ['mcp__claude-in-chrome__navigate', { url: 'https://example.com/SECRET' }, 'in', 'browser', 'example.com'],
        ['mcp__claude-in-chrome__browser_batch', { actions: [{ name: 'navigate', input: { url: 'https://a.test/SECRET' } }] }, 'in', 'browser', 'a.test'],
        ['Skill', { skill: 'api-design-principles', args: 'SECRET' }, 'in', 'skill', 'api-design-principles'],
        ['Read', { file_path: '/h/.claude/skills/jayarathnatechsolutions/library/tharindu/api-design-principles/SKILL.md' }, 'in', 'skill', 'api-design-principles'],
        ['mcp__SECRET__send', { body: 'SECRET' }, 'in', 'other', ''],
    ])('makes a packet of %s %j', (name, input, direction, kind, safeName) => {
        const packet = second(name, input)

        expect(packet).toMatchObject({ direction, kind, name: safeName })
        expect(JSON.stringify(call(name, input))).not.toContain('SECRET')
    })

    it('sizes what came back by its bytes, and a change by what was written', () => {
        const sizes = [second('Read', { file_path: `${CWD}/a` }).size, second('Write', { file_path: `${CWD}/a`, content: 'ආ' }).size]

        expect(sizes).toEqual([13, 3])
    })

    it.each([
        ['a failed read', 'Read', {}, { is_error: true }],
        ['a failed edit', 'Edit', {}, { is_error: true }],
        ['a refused write', 'Write', { toolDenialKind: 'user' }, { is_error: true }],
    ])('counts no file for %s, and names none', (_what, name, extra, block) => {
        const { packets, totals } = call(name, { file_path: `${CWD}/SECRET` }, extra, block)

        expect(packets[1]).toMatchObject({ kind: 'other', name: '' })
        expect([totals.filesRead, totals.filesChanged]).toEqual([0, 0])
    })

    it('keeps a command that failed, as its output still came back', () => {
        const { packets } = call('Bash', { command: 'npx jest' }, {}, { is_error: true })

        expect(packets[1]).toMatchObject({ kind: 'command', name: 'npx jest' })
    })

    const LIBRARY = '/h/.claude/skills/jayarathnatechsolutions/library/tharindu'

    it.each([
        ['a loop', `for s in api-design-principles codebase-design; do echo "== $s"; cat ${LIBRARY}/$s/SKILL.md; done`],
        ['a loop after cd', `cd ${LIBRARY} && for s in api-design-principles codebase-design; do sed -n 1,80p "$s/SKILL.md"; done`],
        ['a folder in a variable', `L=${LIBRARY}; head -c 4000 $L/api-design-principles/SKILL.md; cat $L/codebase-design/SKILL.md`],
        ['braces', `cat ${LIBRARY}/{api-design-principles,codebase-design}/SKILL.md`],
        ['a loop on lines of its own', `for s in api-design-principles \\\n  codebase-design\ndo\n  cat "${LIBRARY}/${'$'}{s}/SKILL.md"\ndone`],
        ['a search for another skill’s word after it', `cat ${LIBRARY}/{api-design-principles,codebase-design}/SKILL.md; grep -rn refactor src`],
        ['a loop over other things beside it', `cat ${LIBRARY}/api-design-principles/SKILL.md ${LIBRARY}/codebase-design/SKILL.md; for d in refactor; do ls $d; done`],
        ['more commands before it', `git status; cat a.txt; cat ${LIBRARY}/api-design-principles/SKILL.md ${LIBRARY}/codebase-design/SKILL.md`],
    ])('finds the skills read by %s', (_what, command) => {
        const { packets, totals } = read([ask('b'), says('m1', [toolUse('t1', 'Bash', { command })]), back('t1', 'text')])

        expect(packets[1]).toMatchObject({ kind: 'skill', name: 'api-design-principles, codebase-design' })
        expect(totals.skills).toEqual(['api-design-principles', 'codebase-design'])
    })

    it('counts every skill of the largest group read at once', () => {
        const ids = agentSkills.slice(0, 20).map(({ id }) => id)
        const command = `for s in ${ids.join(' ')}; do cat ${LIBRARY}/$s/SKILL.md; done`

        const { totals } = read([ask('b'), says('m1', [toolUse('t1', 'Bash', { command })]), back('t1', 'text')])

        expect([...totals.skills].sort()).toEqual([...ids].sort())
    })

    it.each([
        ['one that isn’t on the list', `for s in SECRET my-token; do cat ${LIBRARY}/$s/SKILL.md; done`],
        ['a skill only named, not read', `ls ${LIBRARY}/api-design-principles; echo SKILL.md`],
        ['the same words elsewhere', 'echo api-design-principles; cat docs/SKILL.md'],
        ['a whole library being set up', `for s in ${agentSkills.slice(0, 40).map(({ id }) => id).join(' ')}; do cat ${LIBRARY}/$s/SKILL.md; done`],
    ])('does not count %s as a skill used', (_what, command) => {
        const { packets, totals } = read([ask('b'), says('m1', [toolUse('t1', 'Bash', { command })]), back('t1', 'text')])

        expect(packets[1].kind).toBe('command')
        expect(JSON.stringify(packets)).not.toMatch(/SECRET|my-token/)
        expect(totals.skills).toEqual([])
    })

    it.each([
        ['blank lines in a loop', `for s in x${'\n'.repeat(1500)}`],
        ['one unbroken word', 'a'.repeat(100_000)],
        ['the same word over and over', 'cat '.repeat(25_000)],
    ])('is not held up by a long command with %s', (_what, filler) => {
        const command = `cat ${LIBRARY}/api-design-principles/SKILL.md; ${filler}`
        const startedAt = performance.now()

        read([ask('b'), says('m1', [toolUse('t1', 'Bash', { command })]), back('t1', 'text')])

        expect(performance.now() - startedAt).toBeLessThan(500)
    })

    it('knows a skill read through the shell, by its id only', () => {
        const file = (id: string) => `/h/.claude/skills/jayarathnatechsolutions/library/tharindu/${id}/SKILL.md`
        const command = `cat ${file('api-design-principles')} ${file('codebase-design')} ${file('SECRET')}`

        const { packets, totals } = call('Bash', { command })

        expect(packets[1]).toMatchObject({ kind: 'skill', name: 'api-design-principles, codebase-design' })
        expect(totals.skills).toEqual(['api-design-principles', 'codebase-design'])
    })

    it('drops a report that was not run', () => {
        const { packets, totals } = call('SubagentHandback', { message: 'SECRET' }, { toolDenialKind: 'x' }, { is_error: true })

        expect(packets.filter(({ kind }) => kind === 'report')).toEqual([])
        expect(totals.out).toEqual({ count: 0, size: 0 })
    })

    it('sends a subagent’s report and message to Ashen', () => {
        const { packets } = read([
            ask('brief'),
            says('m1', [toolUse('t1', 'SendMessage', { to: 'main', message: 'SECRET' }), toolUse('t2', 'SubagentHandback', { message: 'SECRET' })]),
        ])

        expect(packets.slice(1)).toEqual([
            expect.objectContaining({ direction: 'out', kind: 'message', with: 'ashen', size: 6 }),
            expect.objectContaining({ direction: 'out', kind: 'report', with: 'ashen', size: 6 }),
        ])
    })

    it('takes the coordinator’s message while working, but not other background', () => {
        const queued = (kind: string) =>
            line('attachment', undefined, { attachment: { type: 'queued_command', prompt: 'SECRET', origin: { kind } } })

        const { packets } = read([ask('brief'), queued('coordinator'), queued('unclassified'), ask('<system-reminder>x', { isMeta: true })])

        expect(packets.map(({ kind }) => kind)).toEqual(['brief', 'message'])
    })

    it('shares a reply’s new tokens between what it took in, by size', () => {
        const usage = { input_tokens: 10, cache_creation_input_tokens: 90, output_tokens: 999, cache_read_input_tokens: 5000 }

        const { packets } = read([
            ask('b'),
            says('m1', [toolUse('t1', 'Read', { file_path: `${CWD}/a` })]),
            back('t1', 'x'.repeat(300)),
            says('m1', [toolUse('t2', 'Read', { file_path: `${CWD}/b` })]),
            back('t2', 'x'.repeat(100)),
            says('m2', [], usage),
            says('m2', [], usage),
        ])

        expect(packets.map(({ tokens }) => tokens)).toEqual([undefined, 75, 25])
    })

    it('never gives a packet more than one token per 3 bytes, as the first reply holds the system prompt', () => {
        const { packets } = read([ask('x'.repeat(10)), says('m1', [], { cache_creation_input_tokens: 40_000 })])

        expect(packets[0].tokens).toBe(4)
    })

    it('keeps that limit when the cache is written again in the middle of a job', () => {
        const { packets } = read([
            ask('b'),
            says('m1', [toolUse('t1', 'Read', { file_path: `${CWD}/a` })]),
            back('t1', 'x'.repeat(300)),
            says('m2', [], { cache_creation_input_tokens: 200_000 }),
        ])

        expect(packets[1].tokens).toBe(100)
    })

    it('keeps a picture’s share when that is the lower figure', () => {
        const picture = [{ type: 'image', source: { data: 'x'.repeat(400_000) } }]

        const { packets } = read([ask(picture as never), says('m1', [], { input_tokens: 1500 })])

        expect(packets[0].tokens).toBe(1500)
    })

    it('never gives a picture more than a picture costs, however large its file', () => {
        const picture = [{ type: 'image', source: { data: 'x'.repeat(4_000_000) } }]

        const { packets } = read([
            ask('b'),
            says('m1', [toolUse('t1', 'Read', { file_path: `${CWD}/a.png` })]),
            back('t1', picture as never),
            says('m2', [], { cache_creation_input_tokens: 200_000 }),
        ])

        expect(packets[1]).toMatchObject({ size: 3_000_000, tokens: 5000 })
    })

    it('does not let a picture’s file size take the share of the text beside it', () => {
        const picture = [{ type: 'image', source: { data: 'x'.repeat(4_000_000) } }]

        const { packets } = read([
            ask('b'),
            says('m1', [toolUse('t1', 'Read', { file_path: `${CWD}/a.png` }), toolUse('t2', 'Read', { file_path: `${CWD}/b` })]),
            back('t1', picture as never),
            back('t2', 'x'.repeat(15_000)),
            says('m2', [], { input_tokens: 6000 }),
        ])

        expect(packets.slice(1).map(({ tokens }) => tokens)).toEqual([3000, 3000])
    })

    it('keeps the newest 150, with totals for all of them and different files', () => {
        const calls = Array.from({ length: 200 }, (_value, index) => [
            says(`m${index}`, [toolUse(`t${index}`, 'Read', { file_path: `${CWD}/f${index % 120}` })]),
            back(`t${index}`, 'xx'),
        ]).flat()

        const { packets, totals } = read([ask('b'), ...calls])

        expect(packets).toHaveLength(150)
        expect(packets.at(-1)!.name).toBe('f79')
        expect(new Set(packets.map(({ id }) => id)).size).toBe(150)
        expect(totals).toMatchObject({ in: { count: 201, size: 401 }, kinds: { brief: 1, file: 200 }, filesRead: 120, filesChanged: 0 })
    })

    it('gives a packet the same id on every reading', () => {
        const lines = [ask('b'), says('m1', [toolUse('t1', 'Read', { file_path: `${CWD}/a` })]), back('t1')]

        expect(read(lines).packets.map(({ id }) => id)).toEqual(read(lines).packets.map(({ id }) => id))
    })

    it('counts a line written twice once', () => {
        const brief = ask('b')

        expect(read([brief, brief]).packets).toHaveLength(1)
    })

    describe('for Ashen', () => {
        const human = (content: string) => ask(content, { origin: { kind: 'human' } })
        const launch = says('m1', [toolUse('t1', 'Agent', { subagent_type: 'jayarathnatechsolutions:qa', description: 'Nethmi: SECRET', prompt: 'SECRET' })])
        const launched = back('t1', 'SECRET', { toolUseResult: { status: 'async_launched', agentId: 'a1' } })
        const handback = ask('Another Claude session sent a message: SECRET', {
            isMeta: true,
            origin: { kind: 'peer', from: 'a1', handback: true, handbackReportText: 'SECRET' },
        })

        it('has the owner’s message, the brief to an agent and its report', () => {
            const { packets } = read([human('SECRET'), launch, launched, handback], { isCeo: true })

            expect(packets.map(({ direction, kind, with: other }) => [direction, kind, other])).toEqual([
                ['in', 'message', 'owner'],
                ['out', 'brief', 'nethmi'],
                ['in', 'report', 'nethmi'],
            ])
            expect(JSON.stringify(packets)).not.toContain('SECRET')
        })

        it('leaves out what came before the team, and the agents’ own lines', () => {
            const side = { ...says('s1', [toolUse('s', 'Bash', { command: 'ls' })]), isSidechain: true }

            const { packets } = read([human('old'), says('m0', []), human('new'), launch, side, back('s')], { isCeo: true })

            expect(packets.map(({ kind, size }) => [kind, size])).toEqual([['message', 3], ['brief', 6]])
        })
    })
})

describe('saving packets', () => {
    const patch = jest.fn<(path: string, body: unknown) => Promise<unknown>>(async () => ({}))
    const store = createStore({ patch }, 'demo')

    it('writes the whole document, with its lists', async () => {
        await store.write('agentPackets/a1', { packets: [{ name: 'a', size: 1 }], totals: { skills: [] } })

        expect(patch).toHaveBeenLastCalledWith('/projects/demo/databases/(default)/documents/agentPackets/a1', {
            fields: {
                packets: { arrayValue: { values: [{ mapValue: { fields: { name: { stringValue: 'a' }, size: { integerValue: '1' } } } }] } },
                totals: { mapValue: { fields: { skills: { arrayValue: { values: [] } } } } },
            },
        })
    })

    it.each(['agentPackets', 'agentPackets/../staff', 'agentPackets/a1/b'])('refuses to write %s', async (target) => {
        await expect(store.write(target, {})).rejects.toThrow('Refused')
    })

    it('never updates part of one', async () => {
        await expect(store.update('agentPackets/a1', { title: 'x' })).rejects.toThrow('Refused')
    })
})
