import type { DocumentData, DocumentSnapshot } from 'firebase/firestore'
import { countFrom, isAgentKey, isoOrNull, isRecord } from './agentJobs'
import type { IAgentPacket, IAgentPackets, IPacketTotal, PacketKind } from '../types'

const KINDS: PacketKind[] = [
    'brief', 'message', 'report', 'file', 'change', 'command', 'web', 'browser', 'search', 'skill', 'other',
]

const isCount = (value: unknown) => value === countFrom(value)

const isPacket = (packet: unknown): packet is Record<string, unknown> =>
    isRecord(packet) &&
    typeof packet.id === 'string' &&
    isoOrNull(packet.at) !== null &&
    (packet.direction === 'in' || packet.direction === 'out') &&
    KINDS.includes(packet.kind as PacketKind) &&
    typeof packet.name === 'string' &&
    isCount(packet.size) &&
    (packet.tokens === undefined || isCount(packet.tokens)) &&
    (packet.with === undefined || typeof packet.with === 'string')

const totalFrom = (value: unknown): IPacketTotal => {
    const total = isRecord(value) ? value : {}
    return { count: countFrom(total.count), size: countFrom(total.size) }
}

const totalsFrom = (value: unknown): IAgentPackets['totals'] => {
    const totals = isRecord(value) ? value : {}
    const kinds = isRecord(totals.kinds) ? totals.kinds : {}
    return {
        in: totalFrom(totals.in),
        out: totalFrom(totals.out),
        kinds: Object.fromEntries(
            KINDS.filter((kind) => kind in kinds && isCount(kinds[kind])).map((kind) => [kind, kinds[kind] as number]),
        ),
        filesRead: countFrom(totals.filesRead),
        filesChanged: countFrom(totals.filesChanged),
        skills: Array.isArray(totals.skills) ? totals.skills.filter((skill) => typeof skill === 'string') : [],
    }
}

/** Null when none are saved for the job, or they belong to no agent of ours. */
export const agentPacketsFromDoc = (doc: DocumentSnapshot<DocumentData>): IAgentPackets | null => {
    const data = doc.data()
    if (!data || !isAgentKey(data.agent)) return null
    const packets: unknown[] = Array.isArray(data.packets) ? data.packets : []
    return {
        id: doc.id,
        agent: data.agent,
        // Not "now" for a missing time: that would show a stopped job as live.
        updatedAt: isoOrNull(data.updatedAt) ?? new Date(0).toISOString(),
        packets: packets
            .filter(isPacket)
            .map((packet) => ({ ...packet, at: isoOrNull(packet.at) }) as unknown as IAgentPacket),
        totals: totalsFrom(data.totals),
    }
}
