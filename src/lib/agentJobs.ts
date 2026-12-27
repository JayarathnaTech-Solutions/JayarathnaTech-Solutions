import { Timestamp, type DocumentData, type DocumentSnapshot, type QueryDocumentSnapshot } from 'firebase/firestore'
import { AGENTS } from './agentMetrics'
import { toIsoString } from './firestore'
import type { AgentKey, IAgentJob, IAgentLimits } from '../types'

// The rules can't look inside maps and lists, and a connected computer may be broken or stolen,
// so nothing saved there is trusted to have the right type.

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

export const countFrom = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0

export const isAgentKey = (value: unknown): value is AgentKey => AGENTS.some(({ key }) => key === value)

/** Unlike `toIsoString`, never "now": that would show an old job as live. */
export const isoOrNull = (value: unknown): string | null =>
    value instanceof Timestamp || (typeof value === 'string' && !Number.isNaN(Date.parse(value)))
        ? toIsoString(value)
        : null

const byDayFrom = (value: unknown): Record<string, number> =>
    Object.fromEntries(
        Object.entries(isRecord(value) ? value : {}).filter(
            (entry): entry is [string, number] => /^\d{4}-\d{2}-\d{2}$/.test(entry[0]) && entry[1] === countFrom(entry[1]),
        ),
    )

const textFrom = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Null for a job the view can't show: not one of our agents, or no start time. */
export const agentJobFromDoc = (doc: QueryDocumentSnapshot<DocumentData>): IAgentJob | null => {
    const data = doc.data()
    const startedAt = isoOrNull(data.startedAt)
    if (!isAgentKey(data.agent) || !startedAt) return null
    const resumedAt = isoOrNull(data.resumedAt)
    return {
        id: doc.id,
        agent: data.agent,
        title: textFrom(data.title),
        status: data.status,
        startedAt,
        endedAt: isoOrNull(data.endedAt),
        ...(resumedAt && { resumedAt }),
        activeSeconds: countFrom(data.activeSeconds),
        tokensByDay: byDayFrom(data.tokensByDay),
        cacheByDay: byDayFrom(data.cacheByDay),
        model: textFrom(data.model),
    }
}

/** Null until they have been saved once. */
export const agentLimitsFromDoc = (doc: DocumentSnapshot<DocumentData>): IAgentLimits | null => {
    const data = doc.data()
    if (!data) return null
    return {
        fiveHourPercent: data.fiveHourPercent,
        weeklyPercent: data.weeklyPercent,
        savedAt: toIsoString(data.savedAt),
        ...(data.account && { account: data.account }),
        ...(data.fiveHourResetsAt && { fiveHourResetsAt: toIsoString(data.fiveHourResetsAt) }),
        ...(data.weeklyResetsAt && { weeklyResetsAt: toIsoString(data.weeklyResetsAt) }),
    }
}
