import type { DocumentData, DocumentSnapshot } from 'firebase/firestore'
import { toIsoString } from './firestore'
import type { IAgentPacket, IAgentPackets } from '../types'

/** Null when none are saved for the job. */
export const agentPacketsFromDoc = (doc: DocumentSnapshot<DocumentData>): IAgentPackets | null => {
    const data = doc.data()
    if (!data) return null
    const packets: IAgentPacket[] = data.packets ?? []
    return {
        id: doc.id,
        agent: data.agent,
        // Not "now" for a missing time: that would show a stopped job as live.
        updatedAt: data.updatedAt ? toIsoString(data.updatedAt) : new Date(0).toISOString(),
        packets: packets.map((packet) => ({ ...packet, at: toIsoString(packet.at) })),
        totals: {
            in: { count: 0, size: 0 },
            out: { count: 0, size: 0 },
            kinds: {},
            filesRead: 0,
            filesChanged: 0,
            skills: [],
            ...data.totals,
        },
    }
}
