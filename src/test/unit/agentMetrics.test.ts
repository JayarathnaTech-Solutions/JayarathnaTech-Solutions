import { describe, expect, it } from '@jest/globals'
import { AGENTS, dataJobs, isWorking, planLimitsAt, summariseTeam } from '../../lib/agentMetrics'
import type { AgentKey, IAgentJob, IAgentSummary } from '../../types'
import { buildWorkItem } from '../support/factories'

// Local times, so the days are the same in any time zone.
const local = (day: number, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString()
const NOW = new Date(2026, 11, 26, 12, 0)

const job = (overrides: Partial<IAgentJob> = {}): IAgentJob => ({
    id: 'j1',
    agent: 'nethmi',
    title: 'Test the page',
    status: 'done',
    startedAt: local(26, 9),
    endedAt: local(26, 10),
    activeSeconds: 600,
    tokensByDay: { '2026-12-26': 100 },
    cacheByDay: { '2026-12-26': 1000 },
    model: 'm',
    ...overrides,
})

const summaryOf = (jobs: IAgentJob[], agent: AgentKey = 'nethmi', now = NOW): IAgentSummary =>
    summariseTeam(jobs, [], now).agents.find((summary) => summary.agent === agent)!

describe('AGENTS', () => {
    it('lists the ten, each once, with their initials and roles', () => {
        const listed = AGENTS.map(({ key, initials, role }) => `${key} ${initials} ${role}`)

        expect(listed.sort()).toEqual([
            'ashen AP Chief executive', 'chamodi CH Researcher', 'dilini DI Finance officer', 'isuru IS DevOps engineer',
            'kavindu KA Frontend developer', 'nethmi NE QA engineer', 'ruwan RU Code reviewer',
            'sachini SA HR officer', 'senuri SF UI/UX designer', 'tharindu TH Backend developer',
        ])
    })
})

describe('isWorking', () => {
    const running = job({ status: 'working', endedAt: null, startedAt: local(26, 9) })

    it.each([
        ['just under 6 hours', new Date(2026, 11, 26, 14, 59), true],
        ['6 hours', new Date(2026, 11, 26, 15, 0), false],
    ])('is judged at %s after the start', (_what, now, expected) => {
        expect(isWorking(running, now)).toBe(expected)
    })

    it('is false for a finished job', () => {
        expect(isWorking(job(), NOW)).toBe(false)
    })
})

describe('summariseTeam', () => {
    it('has all ten with nothing when there are no jobs', () => {
        const team = summariseTeam([], [], NOW)

        expect(team).toMatchObject({ tokensToday: 0, cacheToday: 0, tokensWeek: 0, jobsWeek: 0, lastJob: null })
        expect(team.agents).toHaveLength(10)
        expect(team.agents.find(({ agent }) => agent === 'ashen')).toEqual({
            agent: 'ashen', isWorking: false, workingCount: 0, tokensToday: 0, tokensWeek: 0, cacheToday: 0, latestJob: null,
            jobs: [], jobsDone: 0, averageTokens: null, averageSeconds: null, cacheTotal: 0, sentBack: 0,
        })
    })

    it('splits today from the week at local midnight', () => {
        const overnight = job({ tokensByDay: { '2026-12-25': 70, '2026-12-26': 30 }, cacheByDay: { '2026-12-25': 7, '2026-12-26': 3 } })

        const summary = summaryOf([overnight], 'nethmi', new Date(2026, 11, 26, 0, 1))

        expect(summary).toMatchObject({ tokensToday: 30, tokensWeek: 100, cacheToday: 3, cacheTotal: 10, averageTokens: 100 })
    })

    it('counts today and the six days before it, not the seventh', () => {
        const jobs = [
            job({ id: 'in', startedAt: local(20, 0), endedAt: local(20, 1), tokensByDay: { '2026-12-20': 5 } }),
            job({ id: 'out', startedAt: local(19, 23), endedAt: local(19, 23, 59), tokensByDay: { '2026-12-19': 900 } }),
        ]

        const team = summariseTeam(jobs, [], NOW)

        expect(team).toMatchObject({ tokensToday: 0, tokensWeek: 5, jobsWeek: 1 })
    })

    it('averages finished jobs only, and is null before one finishes', () => {
        const running = job({ status: 'working', endedAt: null, startedAt: local(26, 11) })

        expect(summaryOf([running])).toMatchObject({ jobsDone: 0, averageTokens: null, averageSeconds: null, tokensToday: 100 })
    })

    it('rounds the averages', () => {
        const jobs = [job(), job({ id: 'j2', activeSeconds: 601, tokensByDay: { '2026-12-26': 101 } })]

        expect(summaryOf(jobs)).toMatchObject({ jobsDone: 2, averageTokens: 101, averageSeconds: 601 })
    })

    it('shows the running job as the agent’s latest, but the team’s last job is a finished one', () => {
        const running = job({ id: 'run', status: 'working', endedAt: null, startedAt: local(26, 8) })
        const done = job({ id: 'done', startedAt: local(26, 9) })

        const team = summariseTeam([running, done], [], NOW)

        expect(team.lastJob?.id).toBe('done')
        expect(summaryOf([running, done])).toMatchObject({ isWorking: true, latestJob: { id: 'run' } })
    })

    it('takes a stale working job as neither working nor done', () => {
        const stale = job({ id: 'stale', status: 'working', endedAt: null, startedAt: local(26, 1) })
        const done = job({ id: 'done', startedAt: local(24, 9), endedAt: local(24, 10) })

        const summary = summaryOf([done, stale])

        expect(summary).toMatchObject({ isWorking: false, jobsDone: 1, latestJob: { id: 'done' } })
        expect(summary.jobs.map(({ id }) => id)).toEqual(['stale', 'done'])
    })

    it('counts the agent’s copies at work, without the stale and the finished ones', () => {
        const running = (id: string, hour: number) =>
            job({ id, status: 'working', endedAt: null, startedAt: local(26, hour) })

        const summary = summaryOf([running('a', 8), running('b', 9), running('stale', 1), job({ id: 'done' })])

        expect(summary).toMatchObject({ isWorking: true, workingCount: 2 })
    })

    it('counts a resumed job’s six hours from when it was resumed', () => {
        const resumed = job({ status: 'working', endedAt: null, startedAt: local(26, 1), resumedAt: local(26, 11) })

        expect(summaryOf([resumed]).isWorking).toBe(true)
    })

    it('picks the last to finish as the team’s last job', () => {
        const long = job({ id: 'long', agent: 'ashen', startedAt: local(26, 1), endedAt: local(26, 11) })
        const short = job({ id: 'short', startedAt: local(26, 9), endedAt: local(26, 10) })

        expect(summariseTeam([short, long], [], NOW).lastJob?.id).toBe('long')
    })

    it.each([
        ['running', local(26, 11)],
        ['stale', local(26, 1)],
    ])('has no last job while the only one is %s', (_what, startedAt) => {
        const unfinished = job({ status: 'working', endedAt: null, startedAt })

        expect(summariseTeam([unfinished], [], NOW).lastJob).toBeNull()
    })

    it('adds up what was sent back to each agent', () => {
        const items = [
            buildWorkItem({ assignee: 'kavindu@jayarathnatechsolutions.com', sentBack: 2 }),
            buildWorkItem({ id: 'w2', assignee: 'kavindu@jayarathnatechsolutions.com', sentBack: 1 }),
            buildWorkItem({ id: 'w3', assignee: 'kavindu@example.com', sentBack: 9 }),
        ]

        const team = summariseTeam([], items, NOW)

        expect(team.agents.filter(({ sentBack }) => sentBack > 0)).toMatchObject([{ agent: 'kavindu', sentBack: 3 }])
    })
})

describe('planLimitsAt', () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 26, hour)).toISOString()
    const saved = { fiveHourPercent: 84.5, weeklyPercent: 41, savedAt: at(8) }
    const resets = { ...saved, fiveHourResetsAt: at(10), weeklyResetsAt: at(20) }

    it('shows what was saved before either reset', () => {
        expect(planLimitsAt(resets, new Date(at(9)))).toEqual({ fiveHourPercent: 84.5, weeklyPercent: 41 })
    })

    it('shows 0 from the moment a window resets', () => {
        expect(planLimitsAt(resets, new Date(at(10)))).toEqual({ fiveHourPercent: 0, weeklyPercent: 41 })
    })

    it('does the same for the week', () => {
        expect(planLimitsAt(resets, new Date(at(21)))).toEqual({ fiveHourPercent: 0, weeklyPercent: 0 })
    })

    it('trusts a reset time still ahead, however old the figure', () => {
        const limits = { ...saved, fiveHourResetsAt: at(20) }

        expect(planLimitsAt(limits, new Date(at(19))).fiveHourPercent).toBe(84.5)
    })

    it.each([
        ['5 hours', new Date(at(13)), 84.5],
        ['over 5 hours', new Date(Date.UTC(2026, 11, 26, 13, 1)), null],
    ])('without a reset time, judges a 5-hour figure %s old', (_what, now, expected) => {
        expect(planLimitsAt(saved, now)).toEqual({ fiveHourPercent: expected, weeklyPercent: 41 })
    })
})

describe('dataJobs', () => {
    const now = new Date(2026, 11, 26, 15, 40)
    const job = (id: string, status: 'working' | 'done', hour: number): IAgentJob => ({
        id,
        agent: 'kavindu',
        title: id,
        status,
        startedAt: new Date(2026, 11, 26, hour).toISOString(),
        endedAt: status === 'done' ? new Date(2026, 11, 26, hour, 30).toISOString() : null,
        activeSeconds: 60,
        tokensByDay: {},
        cacheByDay: {},
        model: 'claude',
    })
    const of = (jobs: IAgentJob[]) => dataJobs(summariseTeam(jobs, [], now).agents[3], now).map(({ id }) => id)

    it('takes every job working now', () => {
        expect(of([job('a', 'working', 14), job('b', 'working', 15), job('c', 'done', 13)])).toEqual(['b', 'a'])
    })

    it('takes the last job when none is working', () => {
        expect(of([job('a', 'done', 9), job('b', 'done', 12)])).toEqual(['b'])
    })

    it('takes a job that never recorded an end when there is no other', () => {
        expect(of([job('a', 'working', 2)])).toEqual(['a'])
    })

    it('is empty for an agent without jobs', () => {
        expect(of([])).toEqual([])
    })
})
