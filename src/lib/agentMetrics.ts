// The AI team view's figures, worked out from the saved jobs. All days are local.
import { toDay } from './invoices'
import type { AgentKey, IAgentJob, IAgentSummary, IAgentTeamSummary, IAgentLimits, IPlanLimitsNow, IWorkItem } from '../types'

interface IAgent {
    key: AgentKey
    name: string
    initials: string
    role: string
}

/** In the ring's order. */
export const AGENTS: IAgent[] = [
    { key: 'ashen', name: 'Ashen Perera', initials: 'AP', role: 'Chief executive' },
    { key: 'chamodi', name: 'Chamodi Weerasinghe', initials: 'CH', role: 'Researcher' },
    { key: 'senuri', name: 'Senuri Fernando', initials: 'SF', role: 'UI/UX designer' },
    { key: 'kavindu', name: 'Kavindu Silva', initials: 'KA', role: 'Frontend developer' },
    { key: 'tharindu', name: 'Tharindu Bandara', initials: 'TH', role: 'Backend developer' },
    { key: 'ruwan', name: 'Ruwan Dissanayake', initials: 'RU', role: 'Code reviewer' },
    { key: 'nethmi', name: 'Nethmi Wickramasinghe', initials: 'NE', role: 'QA engineer' },
    { key: 'isuru', name: 'Isuru Gunawardena', initials: 'IS', role: 'DevOps engineer' },
    { key: 'dilini', name: 'Dilini Rathnayake', initials: 'DI', role: 'Finance officer' },
    { key: 'sachini', name: 'Sachini Herath', initials: 'SA', role: 'HR officer' },
]

// The computer may be switched off mid-job, which leaves it saved as working.
const STALE_AFTER_MS = 6 * 60 * 60 * 1000

/** When the work going on now began: a resumed job's start is long before it. */
export const workingSince = (job: IAgentJob): string => job.resumedAt ?? job.startedAt

export const isWorking = (job: IAgentJob, now: Date): boolean =>
    job.status === 'working' && now.getTime() - new Date(workingSince(job)).getTime() < STALE_AFTER_MS

/** Today and the six days before it. */
const weekEnding = (now: Date): string[] =>
    Array.from({ length: 7 }, (_, back) => toDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)))

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const onDays = (byDay: Record<string, number>, days: string[]) => sum(days.map((day) => byDay[day] ?? 0))
const allDays = (byDay: Record<string, number>) => sum(Object.values(byDay))
const average = (values: number[]) => (values.length ? Math.round(sum(values) / values.length) : null)

const isInWeek = (job: IAgentJob, days: string[]) =>
    days.some((day) => day in job.tokensByDay) ||
    [job.startedAt, job.endedAt].some((time) => time !== null && days.includes(toDay(new Date(time))))

const newestFirst = (a: string | null, b: string | null) => (b ?? '').localeCompare(a ?? '')

const lastFinished = (jobs: IAgentJob[]): IAgentJob | null =>
    jobs.filter((job) => job.status === 'done').sort((a, b) => newestFirst(a.endedAt, b.endedAt))[0] ?? null

/** The running job, else the one that finished last. A stale one is neither. */
const latestOf = (jobs: IAgentJob[], now: Date): IAgentJob | null =>
    jobs.filter((job) => isWorking(job, now)).sort((a, b) => newestFirst(a.startedAt, b.startedAt))[0] ?? lastFinished(jobs)

/** The jobs whose data an agent's panel shows: those working now, else the last one. */
export const dataJobs = ({ jobs, latestJob }: IAgentSummary, now: Date): IAgentJob[] => {
    const running = jobs.filter((job) => isWorking(job, now))
    if (running.length) return running
    const last = latestJob ?? jobs[0]
    return last ? [last] : []
}

const summariseAgent = (agent: AgentKey, all: IAgentJob[], workItems: IWorkItem[], now: Date): IAgentSummary => {
    const jobs = all.filter((job) => job.agent === agent).sort((a, b) => newestFirst(a.startedAt, b.startedAt))
    const done = jobs.filter((job) => job.status === 'done')
    const days = weekEnding(now)
    const email = `${agent}@jayarathnatechsolutions.com`
    const workingCount = jobs.filter((job) => isWorking(job, now)).length

    return {
        agent,
        isWorking: workingCount > 0,
        workingCount,
        tokensToday: sum(jobs.map((job) => onDays(job.tokensByDay, [days[0]]))),
        tokensWeek: sum(jobs.map((job) => onDays(job.tokensByDay, days))),
        cacheToday: sum(jobs.map((job) => onDays(job.cacheByDay, [days[0]]))),
        latestJob: latestOf(jobs, now),
        jobs,
        jobsDone: done.length,
        averageTokens: average(done.map((job) => allDays(job.tokensByDay))),
        averageSeconds: average(done.map((job) => job.activeSeconds)),
        cacheTotal: sum(jobs.map((job) => allDays(job.cacheByDay))),
        sentBack: sum(workItems.filter((item) => item.assignee === email).map((item) => item.sentBack)),
    }
}

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000

const hasPassed = (time: string | undefined, now: Date): boolean =>
    time !== undefined && new Date(time).getTime() <= now.getTime()

const fiveHourNow = (limits: IAgentLimits, now: Date): number | null => {
    if (hasPassed(limits.fiveHourResetsAt, now)) return 0
    const isOld = !limits.fiveHourResetsAt && now.getTime() - new Date(limits.savedAt).getTime() > FIVE_HOURS_MS
    return isOld ? null : limits.fiveHourPercent
}

/** A window that has reset since the figures were saved has used nothing yet. */
export const planLimitsAt = (limits: IAgentLimits, now: Date): IPlanLimitsNow => ({
    fiveHourPercent: fiveHourNow(limits, now),
    weeklyPercent: hasPassed(limits.weeklyResetsAt, now) ? 0 : limits.weeklyPercent,
})

const newestReadingFirst = (a: IAgentLimits, b: IAgentLimits) => Date.parse(b.savedAt) - Date.parse(a.savedAt)

/**
 * One reading per Claude account, the newest first. The old document names no
 * account, so it counts only while there is no other.
 */
export const limitsByAccount = (readings: IAgentLimits[]): IAgentLimits[] => {
    const sorted = [...readings].sort(newestReadingFirst)
    const named = sorted.filter((reading) => reading.account)
    if (!named.length) return sorted.slice(0, 1)
    return named.filter((reading, index) => named.findIndex((other) => other.account === reading.account) === index)
}

const STALE_ACCOUNT_MS = 14 * 24 * 60 * 60 * 1000

/** Leaves out accounts not heard from for 14 days, unless that would leave none. */
export const recentLimits = (accounts: IAgentLimits[], now: Date) => {
    const recent = accounts.filter((reading) => now.getTime() - Date.parse(reading.savedAt) < STALE_ACCOUNT_MS)
    return recent.length ? recent : accounts
}

export const summariseTeam = (jobs: IAgentJob[], workItems: IWorkItem[], now: Date): IAgentTeamSummary => {
    const agents = AGENTS.map(({ key }) => summariseAgent(key, jobs, workItems, now))
    const days = weekEnding(now)

    return {
        agents,
        tokensToday: sum(agents.map((agent) => agent.tokensToday)),
        cacheToday: sum(agents.map((agent) => agent.cacheToday)),
        tokensWeek: sum(agents.map((agent) => agent.tokensWeek)),
        jobsWeek: jobs.filter((job) => isInWeek(job, days)).length,
        lastJob: lastFinished(jobs),
    }
}
