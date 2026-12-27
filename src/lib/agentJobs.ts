import type { DocumentData, DocumentSnapshot, QueryDocumentSnapshot } from 'firebase/firestore'
import { toIsoString } from './firestore'
import type { IAgentJob, IAgentLimits } from '../types'

export const agentJobFromDoc = (doc: QueryDocumentSnapshot<DocumentData>): IAgentJob => {
    const data = doc.data()
    return {
        id: doc.id,
        agent: data.agent,
        title: data.title ?? '',
        status: data.status,
        startedAt: toIsoString(data.startedAt),
        endedAt: data.endedAt ? toIsoString(data.endedAt) : null,
        ...(data.resumedAt && { resumedAt: toIsoString(data.resumedAt) }),
        activeSeconds: data.activeSeconds ?? 0,
        tokensByDay: data.tokensByDay ?? {},
        cacheByDay: data.cacheByDay ?? {},
        model: data.model ?? '',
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
