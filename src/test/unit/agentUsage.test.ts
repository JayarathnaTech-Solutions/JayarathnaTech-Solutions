// The script runs in Node, so its test reads and writes real files.
/// <reference types="node" />
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { findPastJobs, jobFromHook } from '../../../scripts/agentUsage/jobs.cjs'
import { createTranscript, parseLimits, whoIs } from '../../../scripts/agentUsage/parse.cjs'
import { createStore } from '../../../scripts/agentUsage/store.cjs'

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
    ])('knows the %s agent', (role, agent) => {
        expect(whoIs(`jayarathnatechsolutions:${role}`, 'A job')).toEqual({ agent, title: 'A job' })
    })

    it('knows an older job by the name before the colon', () => {
        expect(whoIs('general-purpose', 'Nethmi: test in a browser')).toEqual({ agent: 'nethmi', title: 'test in a browser' })
    })

    it('knows the reviewer by name too', () => {
        expect(whoIs('general-purpose', 'Ruwan: review it')).toEqual({ agent: 'ruwan', title: 'review it' })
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
        await store.write('agentLimits/latest', { weeklyPercent: 1.5 })

        expect(patch).toHaveBeenCalledTimes(1)
    })

    it.each([
        'staff/a@example.com', 'agentJobs', 'agentJobs/a1/more/b', 'agentJobs/../staff', 'agentLimits/other',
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
