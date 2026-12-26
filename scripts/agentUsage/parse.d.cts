export interface ITranscriptFigures {
    startedAt: string
    endedAt: string
    activeSeconds: number
    tokensByDay: Record<string, number>
    cacheByDay: Record<string, number>
    model: string
    finished: boolean
}
export function whoIs(agentType: string, description?: string): { agent: string; title: string } | null
export function createTranscript(options?: { isCeo?: boolean }): {
    add: (line: string) => void
    result: () => ITranscriptFigures | null
}
export function parseLimits(
    fiveHour?: string,
    weekly?: string,
    fiveHourReset?: string,
    weeklyReset?: string,
): { fiveHourPercent: number; weeklyPercent: number; fiveHourResetsAt?: Date; weeklyResetsAt?: Date } | null
