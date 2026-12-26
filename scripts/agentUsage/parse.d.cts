import type { IAgentPackets } from '../../src/types'
import type { INames } from './names.cjs'
export type ICollected = Pick<IAgentPackets, 'packets' | 'totals'>
export interface ITranscriptFigures {
    startedAt: string
    endedAt: string
    activeSeconds: number
    tokensByDay: Record<string, number>
    cacheByDay: Record<string, number>
    model: string
    finished: boolean
    interruptedAt: string | null
}
export function whoIs(agentType: string, description?: string): { agent: string; title: string } | null
export function createTranscript(options?: { isCeo?: boolean; names?: INames }): {
    add: (line: string) => void
    result: () => ITranscriptFigures | null
    packets: () => ICollected
}
export function parseLimits(
    fiveHour?: string,
    weekly?: string,
    fiveHourReset?: string,
    weeklyReset?: string,
): { fiveHourPercent: number; weeklyPercent: number; fiveHourResetsAt?: Date; weeklyResetsAt?: Date } | null
