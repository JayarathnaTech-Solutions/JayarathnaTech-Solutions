// The script runs in Node, so its test reads and writes real files.
/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createFollower } from '../../../scripts/agentUsage/follow.cjs'
import { handleHook } from '../../../scripts/agentUsage/live.cjs'
import { openSession } from '../../../scripts/agentUsage/state.cjs'
import { createStore } from '../../../scripts/agentUsage/store.cjs'
import { watch } from '../../../scripts/agentUsage/watch.cjs'

const SESSION = '0c051064-b3c0-4782-8776-bc7f14a0033c'
const CEO = 'agentJobs/ashen-0c051064'
const AGENT = 'agentJobs/a1'
const QA = 'jayarathnatechsolutions:qa'
const START = new Date(2026, 11, 26, 10).getTime()

const at = (seconds: number) => new Date(START + seconds * 1000).toISOString()
const prompt = (seconds: number, content = 'secret prompt') => ({ type: 'user', timestamp: at(seconds), message: { content } })
const reply = (seconds: number, id: string, output: number, content: object[] = []) => ({
    type: 'assistant',
    timestamp: at(seconds),
    message: {
        id,
        model: 'claude',
        stop_reason: 'tool_use',
        content,
        usage: { input_tokens: 0, output_tokens: output, cache_read_input_tokens: 5 },
    },
})
const launch = (seconds: number, type = QA) =>
    reply(seconds, `launch-${seconds}`, 1, [{ type: 'tool_use', name: 'Agent', input: { subagent_type: type, description: 'x' } }])
const teamCommand = (seconds: number) => prompt(seconds, '<command-name>/team</command-name>')
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('')

let root: string
let main: string
let agentFile: string
let metaFile: string
let clock: number
const alive = new Set<number>()

const session = (pid = 100) =>
    openSession(path.join(root, 'state'), SESSION, { pid, now: () => clock, isAlive: (other: number) => alive.has(other) })

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'agent-live-'))
    main = path.join(root, `${SESSION}.jsonl`)
    const agents = path.join(root, SESSION, 'subagents')
    mkdirSync(agents, { recursive: true })
    agentFile = path.join(agents, 'agent-a1.jsonl')
    metaFile = path.join(agents, 'agent-a1.meta.json')
    clock = START
    alive.clear()
    alive.add(100)
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

interface IWrite {
    path: string
    data: Record<string, unknown>
}

const hook = async (event: string, extra: object = {}, state = session()) => {
    const saved: IWrite[] = []
    const shouldWatch = await handleHook(
        { hook_event_name: event, session_id: SESSION, transcript_path: main, ...extra },
        { state, now: new Date(clock), wait: async () => {}, save: async (writes: IWrite[]) => void saved.push(...writes) },
    )
    return { saved, shouldWatch }
}
const agentInput = { agent_id: 'a1', agent_type: QA }
const meta = (description = 'Nethmi: test the page') => writeFileSync(metaFile, JSON.stringify({ description }))

describe('the lock', () => {
    it('lets one watcher per session', () => {
        alive.add(200)

        expect([session(100).takeLock(), session(200).takeLock()]).toEqual([true, false])
    })

    it('is taken over from a dead watcher', () => {
        session(100).takeLock()
        alive.delete(100)

        expect(session(200).takeLock()).toBe(true)
    })

    it('is taken over from one that stopped beating, which then gives up', () => {
        const old = session(100)
        old.takeLock()
        clock += 91_000

        expect(session(200).takeLock()).toBe(true)
        expect(old.beat()).toBe(false)
    })

    it('is kept by one that beats', () => {
        const first = session(100)
        first.takeLock()
        clock += 60_000
        first.beat()
        clock += 60_000

        expect(session(200).takeLock()).toBe(false)
    })

    it('refuses ids that are paths', () => {
        const state = session()

        state.startAgent('../x', {})

        expect(state.runningAgents()).toEqual([])
    })
})

describe('reading what was added', () => {
    it('counts a message once across passes, and a half-written line when it is whole', async () => {
        const follower = createFollower(agentFile)
        const last = JSON.stringify(reply(20, 'm1', 100))
        writeFileSync(agentFile, jsonl([prompt(0), reply(10, 'm1', 5)]) + last.slice(0, 20))
        const first = await follower.read()

        appendFileSync(agentFile, `${last.slice(20)}\n`)
        const second = await follower.read()

        expect(first.figures.tokensByDay).toEqual({ '2026-12-26': 5 })
        expect(second.figures.tokensByDay).toEqual({ '2026-12-26': 100 })
    })

    it('says when nothing was added', async () => {
        writeFileSync(agentFile, jsonl([prompt(0)]))
        const follower = createFollower(agentFile)
        await follower.read()

        expect((await follower.read()).isChanged).toBe(false)
    })

    it('keeps characters split between two passes', async () => {
        const follower = createFollower(agentFile)
        const bytes = Buffer.from(jsonl([prompt(0, 'ආයුබෝවන්')]))
        const cut = bytes.indexOf(Buffer.from('ආ')) + 1
        writeFileSync(agentFile, bytes.subarray(0, cut))
        await follower.read()

        appendFileSync(agentFile, bytes.subarray(cut))

        expect((await follower.read()).figures.startedAt).toBe(at(0))
    })
})

describe('hooks', () => {
    it('writes nothing for a session that never used the team', async () => {
        writeFileSync(main, jsonl([prompt(0), reply(1, 'c1', 9)]))

        const results = [await hook('UserPromptSubmit', { prompt: 'hello' }), await hook('Stop')]

        expect(results.flatMap(({ saved }) => saved)).toEqual([])
        expect(results[0].shouldWatch).toBe(false)
    })

    it('sets Ashen working on a prompt and done on stop, in a session that used an agent', async () => {
        writeFileSync(main, jsonl([prompt(0), launch(5)]))
        clock += 100_000

        const working = await hook('UserPromptSubmit', { prompt: 'more' })
        const done = await hook('Stop')

        expect(working.shouldWatch).toBe(true)
        expect(working.saved).toEqual([
            {
                path: CEO,
                data: expect.objectContaining({ status: 'working', title: 'Running the team', endedAt: null, resumedAt: new Date(clock) }),
            },
        ])
        expect(done.saved[0].data).toMatchObject({ status: 'done', title: 'Ran the team' })
    })

    it('counts Ashen from the prompt where the team was first used', async () => {
        writeFileSync(main, jsonl([prompt(0), reply(1, 'old', 900), prompt(100), launch(105)]))

        const { saved } = await hook('UserPromptSubmit', { prompt: 'more' })

        expect(saved[0].data).toMatchObject({ startedAt: new Date(at(100)), tokensByDay: { '2026-12-26': 1 } })
    })

    it('sets Ashen working when the prompt is the team command, before it is on disk', async () => {
        const { saved } = await hook('UserPromptSubmit', { prompt: '/team build it' })

        expect(saved[0]).toMatchObject({ path: CEO, data: { status: 'working', tokensByDay: {} } })
    })

    it('saves Ashen with the first agent when the team is first used in the middle of a turn', async () => {
        writeFileSync(main, jsonl([prompt(0)]))
        await hook('UserPromptSubmit', { prompt: 'x' })
        writeFileSync(main, jsonl([prompt(0), launch(5)]))
        meta()

        const { saved, shouldWatch } = await hook('SubagentStart', agentInput)

        expect(shouldWatch).toBe(true)
        expect(saved.map(({ path: target }) => target)).toEqual([AGENT, CEO])
        expect(saved[1].data).toMatchObject({ status: 'working', resumedAt: new Date(at(0)) })
    })

    it('does not save Ashen again when the prompt already did', async () => {
        writeFileSync(main, jsonl([prompt(0), launch(5)]))
        await hook('UserPromptSubmit', { prompt: 'x' })
        meta()

        const { saved } = await hook('SubagentStart', agentInput)

        expect(saved.map(({ path: target }) => target)).toEqual([AGENT])
    })

    it.each([
        ['Ashen done when a new prompt', 'Stop', {}, () => session().setCeo({ isWorking: true })],
        ['an agent done when it was resumed', 'SubagentStop', agentInput, () => session().startAgent('a1', {})],
    ])('does not save %s arrived while it was waiting', async (_what, event, extra, arrive) => {
        writeFileSync(main, jsonl([teamCommand(0), reply(1, 'c1', 9)]))
        writeFileSync(agentFile, jsonl([prompt(0), reply(10, 'm1', 5)]))
        meta()
        const saved: IWrite[] = []

        await handleHook(
            { hook_event_name: event, session_id: SESSION, transcript_path: main, ...extra },
            { state: session(), now: new Date(clock), wait: async () => arrive(), save: async (writes: IWrite[]) => void saved.push(...writes) },
        )

        expect(saved).toEqual([])
    })

    it('saves resumedAt on a resumed agent, and none on a new one', async () => {
        meta()
        writeFileSync(agentFile, jsonl([prompt(0)]))
        const fresh = await hook('SubagentStart', agentInput)
        writeFileSync(agentFile, jsonl([prompt(0), reply(10, 'm1', 5)]))
        clock += 500_000

        const resumed = await hook('SubagentStart', agentInput)

        expect(fresh.saved[0].data).not.toHaveProperty('resumedAt')
        expect(resumed.saved[0].data).toMatchObject({ startedAt: new Date(at(0)), resumedAt: new Date(clock) })
    })

    it('does not save an agent as working that stopped while it was being read', async () => {
        const state = session()
        const saved: IWrite[] = []

        await handleHook(
            { hook_event_name: 'SubagentStart', session_id: SESSION, transcript_path: main, ...agentInput },
            { state, now: new Date(clock), wait: async () => state.stopAgent('a1'), save: async (writes: IWrite[]) => void saved.push(...writes) },
        )

        expect(saved).toEqual([])
    })

    it('leaves no marker for someone else’s agent', async () => {
        const { shouldWatch } = await hook('SubagentStart', { agent_id: 'a1', agent_type: 'Explore' })

        expect(shouldWatch).toBe(false)
        expect(session().runningAgents()).toEqual([])
    })
})

describe('the watcher', () => {
    const update = jest.fn<(path: string, data: Record<string, unknown>) => Promise<void>>()

    beforeEach(() => {
        update.mockReset().mockResolvedValue(undefined)
    })

    /** Runs a watcher, doing one step between each of its waits. */
    const run = async (steps: Array<() => unknown>) => {
        let passes = 0
        await watch({
            state: session(),
            sessionId: SESSION,
            transcript: main,
            now: () => clock,
            wait: async (ms: number) => {
                clock += ms
                await steps[passes++]?.()
                if (passes > 3000) throw new Error('never ended')
            },
            update,
        })
        return passes
    }
    const writesTo = (target: string) => update.mock.calls.filter(([written]) => written === target).map(([, data]) => data)
    const stopAll = () => {
        session().stopAgent('a1')
        session().setCeo({ isWorking: false })
    }
    const startAgent = (info: object = {}) => {
        writeFileSync(agentFile, jsonl([prompt(0), reply(10, 'm1', 5)]))
        session().startAgent('a1', { agentType: QA, ...info })
    }
    const ceoWorks = () => {
        writeFileSync(main, jsonl([teamCommand(0), reply(10, 'c1', 9)]))
        session().setCeo({ isWorking: true, isSaved: true })
    }

    it('writes only figures, of Ashen and of running agents', async () => {
        startAgent()
        ceoWorks()

        await run([() => {}, stopAll])

        expect(writesTo(AGENT)).toEqual([{ tokensByDay: { '2026-12-26': 5 }, cacheByDay: { '2026-12-26': 5 }, activeSeconds: 10 }])
        expect(writesTo(CEO)).toEqual([{ tokensByDay: { '2026-12-26': 9 }, cacheByDay: { '2026-12-26': 5 }, activeSeconds: 10 }])
    })

    it('writes nothing while nothing changes, and only what did', async () => {
        startAgent()

        await run([() => {}, () => {}, () => appendFileSync(agentFile, jsonl([reply(10, 'm2', 1)])), stopAll])

        expect(writesTo(AGENT)).toHaveLength(2)
        expect(writesTo(AGENT)[1]).toEqual({ tokensByDay: { '2026-12-26': 6 }, cacheByDay: { '2026-12-26': 10 } })
    })

    it('tries again after a write that failed', async () => {
        startAgent()
        update.mockRejectedValueOnce(new Error('offline'))

        await run([() => {}, () => {}, stopAll])

        expect(writesTo(AGENT)).toHaveLength(2)
    })

    it('leaves a finished agent and a stopped Ashen alone', async () => {
        startAgent()
        ceoWorks()

        await run([stopAll])

        expect(update).not.toHaveBeenCalled()
    })

    it('writes the title once it is known, while the job has the placeholder', async () => {
        startAgent({ isUntitled: true })

        await run([() => {}, () => meta(), () => {}, stopAll])

        expect(writesTo(AGENT).filter((data) => 'title' in data)).toEqual([{ title: 'test the page' }])
    })

    it('never writes the title of a job that already has its name', async () => {
        startAgent()
        meta()

        await run([() => {}, stopAll])

        expect(writesTo(AGENT)[0]).not.toHaveProperty('title')
    })

    it('ends when Ashen has stopped and no agent runs', async () => {
        startAgent()
        session().setCeo({ isWorking: false })

        const passes = await run([() => {}, () => session().stopAgent('a1')])

        expect(passes).toBe(2)
    })

    it('runs on while a background agent works after Ashen stopped', async () => {
        startAgent()
        session().setCeo({ isWorking: false })

        const passes = await run([() => {}, () => {}, () => {}, stopAll])

        expect(passes).toBe(4)
    })

    it('ends after 30 minutes without a change, and forgets the dead agents', async () => {
        startAgent()

        const passes = await run([])

        expect(passes).toBe(361)
        expect(session().runningAgents()).toEqual([])
    })

    it('goes on past 3 hours while the work does', async () => {
        startAgent()
        let count = 0
        // Each pass is made to take a minute, to get there in few of them.
        const grow = () => {
            clock += 55_000
            appendFileSync(agentFile, jsonl([reply(10, `n${count++}`, 1)]))
        }

        const passes = await run([...Array.from({ length: 200 }, () => grow), stopAll])

        expect(passes).toBe(201)
    })

    it('does nothing when another one is watching', async () => {
        alive.add(200)
        session(200).takeLock()

        expect(await run([])).toBe(0)
    })

    it('frees the lock when it ends', async () => {
        await run([])
        alive.add(200)

        expect(session(200).takeLock()).toBe(true)
    })
})

describe('work that was cut off', () => {
    const update = async () => {}
    const saveFinished = jest.fn<(write: IWrite) => Promise<void>>()
    const interrupted = (seconds: number, text = '[Request interrupted by user]') => ({
        type: 'user',
        timestamp: at(seconds),
        message: { content: [{ type: 'text', text }] },
    })
    const ceoWorks = (since = START) => session().setCeo({ isWorking: true, isSaved: true, since })

    beforeEach(() => {
        saveFinished.mockReset().mockResolvedValue(undefined)
        writeFileSync(main, jsonl([teamCommand(0), reply(10, 'c1', 9)]))
    })

    const run = async (steps: Array<() => unknown>) => {
        let passes = 0
        await watch({
            state: session(),
            sessionId: SESSION,
            transcript: main,
            now: () => clock,
            wait: async (ms: number) => {
                clock += ms
                await steps[passes++]?.()
                if (passes > 3000) throw new Error('never ended')
            },
            update,
            saveFinished,
        })
        return passes
    }

    it.each(['[Request interrupted by user]', '[Request interrupted by user for tool use]'])(
        'sets Ashen done within a pass of "%s"',
        async (text) => {
            ceoWorks()

            const passes = await run([() => appendFileSync(main, jsonl([interrupted(12, text)]))])

            expect(passes).toBeLessThanOrEqual(2)
            expect(saveFinished).toHaveBeenCalledTimes(1)
            expect(saveFinished.mock.calls[0][0]).toMatchObject({
                path: CEO,
                data: { status: 'done', title: 'Ran the team', endedAt: new Date(at(12)) },
            })
            expect(session().ceo()?.isWorking).toBe(false)
        },
    )

    it('sets Ashen done when stopped before the first reply', async () => {
        writeFileSync(main, jsonl([teamCommand(0), interrupted(2)]))
        ceoWorks()

        await run([])

        expect(saveFinished.mock.calls.map(([{ data }]) => data)).toEqual([expect.objectContaining({ status: 'done', tokensByDay: {} })])
    })

    it('sets an interrupted agent done, and leaves Ashen working', async () => {
        ceoWorks()
        meta()
        writeFileSync(agentFile, jsonl([prompt(0), reply(10, 'm1', 5), interrupted(11)]))
        session().startAgent('a1', { agentType: QA, since: START })

        await run([() => {}, () => session().setCeo({ isWorking: false })])

        expect(saveFinished.mock.calls.map(([write]) => write.path)).toEqual([AGENT])
        expect(saveFinished.mock.calls[0][0].data).toMatchObject({ status: 'done', title: 'test the page' })
    })

    it('ignores a stop from before the newest prompt, which may not be on disk yet', async () => {
        appendFileSync(main, jsonl([interrupted(12)]))
        ceoWorks(START + 13_000)

        await run([() => {}, () => session().setCeo({ isWorking: false })])

        expect(saveFinished).not.toHaveBeenCalled()
    })

    it('does not set Ashen done when a new prompt came while it was saving', async () => {
        appendFileSync(main, jsonl([interrupted(12)]))
        ceoWorks()
        saveFinished.mockImplementationOnce(async () => ceoWorks(START + 20_000))

        await run([() => {}, () => session().setCeo({ isWorking: false })])

        expect(saveFinished).toHaveBeenCalledTimes(1)
    })

    it('tries again when saving the finish failed', async () => {
        appendFileSync(main, jsonl([interrupted(12)]))
        ceoWorks()
        saveFinished.mockRejectedValueOnce(new Error('offline'))

        await run([])

        expect(saveFinished).toHaveBeenCalledTimes(2)
        expect(session().ceo()?.isWorking).toBe(false)
    })

    it('sets everything done after 30 minutes without a change, dated by its last message', async () => {
        ceoWorks()
        meta()
        writeFileSync(agentFile, jsonl([prompt(0), reply(20, 'm1', 5)]))
        session().startAgent('a1', { agentType: QA, since: START })

        await run([])

        expect(saveFinished.mock.calls.map(([{ path: target, data }]) => [target, data.status, data.endedAt])).toEqual([
            [AGENT, 'done', new Date(at(20))],
            [CEO, 'done', new Date(at(10))],
        ])
    })

    const QUIET_PASSES = 361

    it('tries again when saving a quiet finish failed, and ends once it is saved', async () => {
        ceoWorks()
        saveFinished.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'))

        const passes = await run([])

        expect(saveFinished).toHaveBeenCalledTimes(3)
        expect(passes).toBe(QUIET_PASSES + 2)
        expect(session().ceo()?.isWorking).toBe(false)
    })

    it('gives up after 3 quiet hours when a finish can never be saved', async () => {
        ceoWorks()
        saveFinished.mockRejectedValue(new Error('offline'))

        const passes = await run([])

        expect(passes).toBe((3 * 60 * 60_000) / 5000 + 1)
        // Over 2,000 passes on real files: slow while other suites run.
    }, 30_000)

    it('keeps a prompt that comes while a quiet finish is being saved', async () => {
        ceoWorks()
        meta()
        writeFileSync(agentFile, jsonl([prompt(0), reply(20, 'm1', 5)]))
        session().startAgent('a1', { agentType: QA, since: START })
        let promptedAt = 0
        saveFinished.mockImplementationOnce(async () => {
            promptedAt = clock
            ceoWorks(promptedAt)
        })
        let stillWorking: boolean | undefined
        const look = () => {
            stillWorking = session().ceo()?.isWorking
            session().setCeo({ isWorking: false })
        }

        await run([...Array.from({ length: QUIET_PASSES }, () => () => {}), look])

        expect(stillWorking).toBe(true)
        expect(saveFinished.mock.calls.map(([write]) => write.path)).toEqual([AGENT])
    })

    it('does not count the time the computer slept as quiet', async () => {
        ceoWorks()
        const sleep = () => void (clock += 8 * 60 * 60_000)

        const passes = await run([() => {}, sleep])

        expect(passes).toBe(QUIET_PASSES)
    })

    it('finishes work that is cut off after more than 3 hours', async () => {
        ceoWorks()
        let count = 0
        // Each pass is made to take a minute, to get past 3 hours in few of them.
        const grow = () => {
            clock += 55_000
            appendFileSync(main, jsonl([reply(10, `n${count++}`, 1)]))
        }

        await run([...Array.from({ length: 200 }, () => grow), () => appendFileSync(main, jsonl([interrupted(12_000)]))])

        expect(saveFinished).toHaveBeenCalledTimes(1)
    })

    it('does not take a message that quotes a stop for one', async () => {
        writeFileSync(main, jsonl([teamCommand(0), prompt(20, '[Request interrupted by user] why does it say this?')]))

        const { figures } = await createFollower(main, { isCeo: true }).read()

        expect(figures).toMatchObject({ resumedAt: at(20), interruptedAt: null })
    })

    it('knows when a resumed agent started before anything slow', async () => {
        const seen: object[] = []
        const state = session()

        await handleHook(
            { hook_event_name: 'SubagentStart', session_id: SESSION, transcript_path: main, ...agentInput },
            { state, now: new Date(clock), wait: async () => void seen.push(state.agent('a1')!), save: async () => {} },
        )

        expect(seen[0]).toEqual({ since: START })
    })

    it('counts a stop as the end of its run and not as a new prompt', async () => {
        writeFileSync(main, jsonl([teamCommand(0), reply(10, 'c1', 9), interrupted(12)]))

        const { figures } = await createFollower(main, { isCeo: true }).read()

        expect(figures).toMatchObject({ resumedAt: at(0), endedAt: at(12), activeSeconds: 12, finished: true, interruptedAt: at(12) })
    })

    it('forgets a stop once there is a new prompt', async () => {
        writeFileSync(main, jsonl([teamCommand(0), interrupted(12), prompt(20)]))

        const { figures } = await createFollower(main, { isCeo: true }).read()

        expect(figures).toMatchObject({ resumedAt: at(20), finished: false, interruptedAt: null })
    })

    it('remembers when a prompt and an agent started', async () => {
        writeFileSync(main, jsonl([teamCommand(0), launch(5)]))
        meta()
        await hook('UserPromptSubmit', { prompt: 'x' })

        await hook('SubagentStart', agentInput)

        expect(session().ceo()).toEqual({ isWorking: true, isSaved: true, since: START })
        expect(session().agent('a1')).toMatchObject({ since: START })
    })
})

describe('the watcher’s packets', () => {
    const update = async () => {}
    const savePackets = jest.fn<(path: string, data: Record<string, unknown>) => Promise<void>>()
    let waits: number[]

    beforeEach(() => {
        savePackets.mockReset().mockResolvedValue(undefined)
        waits = []
    })

    const run = async (steps: Array<() => unknown>, save: typeof savePackets | null = savePackets) => {
        let passes = 0
        await watch({
            state: session(),
            sessionId: SESSION,
            transcript: main,
            now: () => clock,
            wait: async (ms: number) => {
                waits.push(ms)
                clock += ms
                await steps[passes++]?.()
                if (passes > 3000) throw new Error('never ended')
            },
            update,
            savePackets: save ?? undefined,
        })
    }
    const startAgent = (id = 'a1') => {
        writeFileSync(path.join(root, SESSION, 'subagents', `agent-${id}.jsonl`), jsonl([prompt(0), reply(10, 'm1', 5)]))
        session().startAgent(id, { agentType: QA })
    }
    const stop = () => session().stopAgent('a1')
    const idle = (passes: number) => Array.from({ length: passes }, () => () => {})

    it('saves a running job’s packets whole', async () => {
        startAgent()

        await run([() => {}, stop])

        expect(savePackets.mock.calls).toEqual([
            [
                'agentPackets/a1',
                {
                    agent: 'nethmi',
                    updatedAt: new Date(START + 5000),
                    packets: [expect.objectContaining({ kind: 'brief', at: new Date(at(0)) })],
                    totals: expect.objectContaining({ filesRead: 0 }),
                },
            ],
        ])
    })

    it('writes them again within a minute when nothing is new', async () => {
        startAgent()

        await run([...idle(24), stop])

        expect(savePackets.mock.calls.map(([, data]) => (data.updatedAt as Date).getTime() - START)).toEqual([5000, 55_000, 105_000])
    })

    it('writes them as soon as something new arrives', async () => {
        startAgent()
        const message = () => appendFileSync(agentFile, jsonl([prompt(20, 'more')]))

        await run([() => {}, message, stop])

        expect(savePackets).toHaveBeenCalledTimes(2)
    })

    it('writes once more when the job finished while it was writing, so nothing older is left', async () => {
        startAgent()
        savePackets.mockImplementationOnce(async () => {
            appendFileSync(agentFile, jsonl([prompt(20, 'the last')]))
            stop()
        })

        await run([() => {}])

        expect(savePackets.mock.calls.at(-1)![1].packets).toHaveLength(2)
    })

    it('tries again after a write that failed', async () => {
        startAgent()
        savePackets.mockRejectedValueOnce(new Error('denied'))

        await run([() => {}, () => {}, stop])

        expect(savePackets).toHaveBeenCalledTimes(2)
    })

    it('saves none unless it is given the way to', async () => {
        startAgent()

        await run([() => {}, stop], null)

        expect(savePackets).not.toHaveBeenCalled()
    })

    it.each([
        [3, 5000],
        [4, 10_000],
    ])('with %i running passes every %i ms', async (running, every) => {
        for (let index = 1; index <= running; index++) startAgent(`a${index}`)
        const stopAll = () => session().runningAgents().forEach(([id]) => session().stopAgent(id))

        await run([stopAll])

        expect(waits).toEqual([every])
    })
})

describe('a hook’s packets', () => {
    const savePackets = jest.fn<(write: IWrite) => Promise<void>>()
    const save = jest.fn<(writes: IWrite[]) => Promise<void>>(async () => {})

    beforeEach(() => {
        savePackets.mockReset().mockResolvedValue(undefined)
        save.mockClear()
        writeFileSync(main, jsonl([teamCommand(0), reply(10, 'c1', 9)]))
        writeFileSync(agentFile, jsonl([prompt(0), reply(10, 'm1', 5)]))
        meta()
    })

    const fire = (event: string, extra: object = {}, saver: typeof savePackets | null = savePackets) =>
        handleHook(
            { hook_event_name: event, session_id: SESSION, transcript_path: main, ...extra },
            { state: session(), now: new Date(clock), wait: async () => {}, save, savePackets: saver ?? undefined },
        )

    it.each([
        ['SubagentStop', agentInput, 'agentPackets/a1', 'nethmi'],
        ['Stop', {}, 'agentPackets/ashen-0c051064', 'ashen'],
    ])('saves the finished ones on %s', async (event, extra, target, agent) => {
        await fire(event, extra)

        expect(savePackets).toHaveBeenCalledWith({
            path: target,
            data: expect.objectContaining({ agent, updatedAt: new Date(at(10)), packets: expect.any(Array) }),
        })
    })

    it('saves the job without them, and none, unless it is given the way to', async () => {
        await fire('SubagentStop', agentInput, null)

        expect(save.mock.calls[0][0].map((write) => Object.keys(write))).toEqual([['path', 'data']])
        expect(savePackets).not.toHaveBeenCalled()
    })

    it('keeps the job when saving them fails', async () => {
        savePackets.mockRejectedValue(new Error('denied'))

        await expect(fire('SubagentStop', agentInput)).resolves.toBe(false)
        expect(save).toHaveBeenCalledTimes(1)
    })
})

describe('updating part of a job', () => {
    const patch = jest.fn<(path: string, body: unknown, options?: { queryParams: URLSearchParams }) => Promise<unknown>>(async () => ({}))
    const store = createStore({ patch }, 'demo')

    beforeEach(() => {
        patch.mockClear()
    })

    it('names only those fields, on a job that exists', async () => {
        await store.update('agentJobs/a1', { activeSeconds: 3 })

        expect(patch.mock.calls[0][2]!.queryParams.toString()).toBe('updateMask.fieldPaths=activeSeconds&currentDocument.exists=true')
    })

    it.each([
        ['agentLimits/latest', { activeSeconds: 1 }],
        ['staff/a', { title: 'x' }],
        ['agentJobs/a1', { status: 'working' }],
        ['agentJobs/a1', { endedAt: null }],
    ])('refuses %s %o', async (target, data) => {
        await expect(store.update(target, data)).rejects.toThrow('Refused')
        expect(patch).not.toHaveBeenCalled()
    })
})

describe('a Claude process that is gone', () => {
    const CLAUDE = 500
    const saveFinished = jest.fn<(write: IWrite) => Promise<void>>()
    const running = new Set<number>()
    const ceoWorks = (claudePid: unknown = CLAUDE) =>
        session().setCeo({ isWorking: true, isSaved: true, since: START, claudePid: claudePid as number })
    const startAgent = () => {
        meta()
        writeFileSync(agentFile, jsonl([prompt(0), reply(20, 'm1', 5)]))
        session().startAgent('a1', { agentType: QA, since: START, claudePid: CLAUDE })
    }
    const die = () => running.delete(CLAUDE)
    const finished = () => saveFinished.mock.calls.map(([{ path: target, data }]) => [target, data.status, data.endedAt])
    const QUIET_PASSES = 360

    beforeEach(() => {
        saveFinished.mockReset().mockResolvedValue(undefined)
        running.clear()
        running.add(CLAUDE)
        writeFileSync(main, jsonl([teamCommand(0), reply(10, 'c1', 9)]))
    })

    const run = async (steps: Array<() => unknown>) => {
        let passes = 0
        await watch({
            state: session(),
            sessionId: SESSION,
            transcript: main,
            now: () => clock,
            wait: async (ms: number) => {
                clock += ms
                await steps[passes++]?.()
                if (passes > 3000) throw new Error('never ended')
            },
            update: async () => {},
            saveFinished,
            isAlive: (pid: number) => running.has(pid),
        })
        return passes
    }

    it('has its work set done a pass later, dated by the last message', async () => {
        ceoWorks()
        startAgent()

        const passes = await run([die])

        expect(passes).toBeLessThanOrEqual(3)
        expect(finished()).toEqual([
            [AGENT, 'done', new Date(at(20))],
            [CEO, 'done', new Date(at(10))],
        ])
    })

    it('leaves the finish to a last stop hook that lands before the next pass', async () => {
        ceoWorks()

        await run([die, () => session().setCeo({ isWorking: false })])

        expect(saveFinished).not.toHaveBeenCalled()
    })

    it('does not finish a job that a new process has prompted since', async () => {
        ceoWorks()
        running.add(600)

        await run([die, () => session().setCeo({ isWorking: true, isSaved: true, since: START + 1, claudePid: 600 }), () => {}, () => session().setCeo({ isWorking: false })])

        expect(saveFinished).not.toHaveBeenCalled()
    })

    it('judges each job by its own process', async () => {
        running.add(600)
        ceoWorks(600)
        startAgent()

        await run([die, () => {}, () => {}, () => session().setCeo({ isWorking: false })])

        expect(finished().map(([target]) => target)).toEqual([AGENT])
    })

    it('tries again when saving failed', async () => {
        ceoWorks()
        saveFinished.mockRejectedValueOnce(new Error('offline'))

        const passes = await run([die])

        expect(saveFinished).toHaveBeenCalledTimes(2)
        expect(passes).toBeLessThanOrEqual(5)
    })

    it.each([undefined, 0, -1, 'x', 1.5])('waits the 30 quiet minutes when the process id is %p', async (claudePid) => {
        ceoWorks(claudePid ?? null)

        const passes = await run([die])

        expect(passes).toBeGreaterThanOrEqual(QUIET_PASSES)
        expect(saveFinished).toHaveBeenCalledTimes(1)
    })

    const hookIn = (claudePid: string | undefined, event: string, extra: object = {}) =>
        handleHook(
            { hook_event_name: event, session_id: SESSION, transcript_path: main, ...extra },
            { state: session(), now: new Date(clock), wait: async () => {}, save: async () => {}, claudePid },
        )

    it('is kept with each job by the hooks that start it', async () => {
        writeFileSync(main, jsonl([teamCommand(0), launch(5)]))
        meta()

        await hookIn('500', 'UserPromptSubmit', { prompt: 'x' })
        await hookIn('500', 'SubagentStart', agentInput)

        expect(session().ceo()).toMatchObject({ claudePid: 500 })
        expect(session().agent('a1')).toMatchObject({ claudePid: 500 })
    })

    it('moves Ashen to the new process when an agent starts in it', async () => {
        ceoWorks()
        meta()

        await hookIn('600', 'SubagentStart', agentInput)

        expect(session().ceo()).toMatchObject({ claudePid: 600, since: START })
    })

    it.each([undefined, '', '0', '-5', '12abc'])('is not kept when it is %p', async (value) => {
        await hookIn(value, 'UserPromptSubmit', { prompt: '/team' })

        expect(session().ceo()).not.toHaveProperty('claudePid')
    })
})
