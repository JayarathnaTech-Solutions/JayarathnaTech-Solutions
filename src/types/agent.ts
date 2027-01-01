export type AgentKey = 'ashen' | 'chamodi' | 'senuri' | 'kavindu' | 'tharindu' | 'nethmi' | 'isuru' | 'dilini' | 'sachini' | 'ruwan'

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

export type PacketKind =
    | 'brief' | 'message' | 'report' | 'file' | 'change' | 'command' | 'web' | 'browser' | 'search' | 'skill' | 'other'

/** One thing an agent received or sent. Only its kind, name and size are kept, never what was in it. */
export interface IAgentPacket {
    id: string
    at: string
    direction: 'in' | 'out'
    kind: PacketKind
    /** Empty when nothing was safe to keep. */
    name: string
    /** Who is at the other end of a brief, message or report. */
    with?: AgentKey | 'owner'
    /** Bytes. */
    size: number
    /** An estimate, on received ones only. */
    tokens?: number
}

export interface IPacketTotal {
    count: number
    size: number
}

/** What one job received and sent; `id` is the job's. */
export interface IAgentPackets {
    id: string
    agent: AgentKey
    /** Written at least once a minute while the job runs, so an old one means the script has stopped. */
    updatedAt: string
    /** The newest 150, oldest first. */
    packets: IAgentPacket[]
    /** For the whole job, also what is no longer in `packets`. */
    totals: {
        in: IPacketTotal
        out: IPacketTotal
        kinds: Partial<Record<PacketKind, number>>
        filesRead: number
        filesChanged: number
        skills: string[]
    }
}

/** Claude's plan limits as they stood when a figure last moved. */
export interface IAgentLimits {
    fiveHourPercent: number
    weeklyPercent: number
    savedAt: string
    /** The Claude account's email; the old single document has none. */
    account?: string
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
    /** How many of the agent's jobs are running at once. */
    workingCount: number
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
    /** All ten, in the ring's order. */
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
    /** Kind of work, such as `motion`; an agent gets its skills by group. */
    group?: string
    /** `owner/name` on GitHub; none means it is our own. */
    repo?: string
    stars?: number
}
