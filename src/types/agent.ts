export type AgentKey = 'ashen' | 'senuri' | 'kavindu' | 'tharindu' | 'nethmi' | 'isuru' | 'dilini' | 'sachini' | 'ruwan'

/** One piece of work an AI agent did, saved by scripts/agent-usage on the owner's computer. */
export interface IAgentJob {
    id: string
    agent: AgentKey
    title: string
    status: 'working' | 'done'
    /** ISO times; `endedAt` is null while working. */
    startedAt: string
    endedAt: string | null
    /** When the present stretch of work began, if the job had an earlier one. */
    resumedAt?: string
    /** Time really spent, leaving out waits between two runs of the same job. */
    activeSeconds: number
    /** New input plus output, per local `yyyy-mm-dd` day: one job can run past midnight. */
    tokensByDay: Record<string, number>
    /** Tokens read from cache, kept apart because they would hide the real figure. */
    cacheByDay: Record<string, number>
    model: string
}

/** Claude's plan limits as they stood when a team job last ended. */
export interface IAgentLimits {
    fiveHourPercent: number
    weeklyPercent: number
    savedAt: string
    /** ISO times each window starts again; not always known. */
    fiveHourResetsAt?: string
    weeklyResetsAt?: string
}

/** The limits as they stand now. */
export interface IPlanLimitsNow {
    /** Null when the figure is old and nothing says whether the window has reset. */
    fiveHourPercent: number | null
    weeklyPercent: number
}

export interface IAgentSummary {
    agent: AgentKey
    isWorking: boolean
    tokensToday: number
    tokensWeek: number
    cacheToday: number
    /** The running job, else the newest finished one. */
    latestJob: IAgentJob | null
    /** Newest first. */
    jobs: IAgentJob[]
    jobsDone: number
    /** Null until a job has finished. */
    averageTokens: number | null
    averageSeconds: number | null
    cacheTotal: number
    sentBack: number
}

export interface IAgentTeamSummary {
    /** All nine, in the ring's order. */
    agents: IAgentSummary[]
    tokensToday: number
    cacheToday: number
    tokensWeek: number
    jobsWeek: number
    lastJob: IAgentJob | null
}

/** A skill the owner can switch on or off; a row of src/content/agentSkills.json. */
export interface IAgentSkill {
    id: string
    agent: AgentKey
    about: string
    /** Given to the agent only in that kind of project. */
    only?: 'laravel'
    /** `owner/name` on GitHub; none means it is our own. */
    repo?: string
    stars?: number
}
