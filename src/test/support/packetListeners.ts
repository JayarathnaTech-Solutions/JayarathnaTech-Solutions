import { buildPacket } from './factories'

interface IListener {
    next: (snapshot: unknown) => void
    fail: (error: Error) => void
}

/** The document as the script writes it, with one received file per id. */
const saved = (packetIds: string[], overrides: object) => ({
    agent: 'kavindu',
    updatedAt: new Date(2026, 11, 26, 15, 40).toISOString(),
    packets: packetIds.map((id) => ({ ...buildPacket({ id, name: `src/lib/file${id}.ts` }) })),
    totals: {
        in: { count: packetIds.length, size: 17_000 * packetIds.length },
        out: { count: 0, size: 0 },
        kinds: { file: packetIds.length },
        filesRead: packetIds.length,
        filesChanged: 0,
        skills: [],
    },
    ...overrides,
})

/** Stands in for `onSnapshot` on the `agentPackets` documents; `doc` must give `path/id`. */
export const fakePacketListeners = () => {
    const listeners: Record<string, IListener> = {}
    const opened: string[] = []
    const closed: string[] = []

    return {
        opened,
        closed,
        onSnapshot: (path: unknown, ...rest: unknown[]) => {
            const [next, fail] = rest.filter((value) => typeof value === 'function') as [IListener['next'], IListener['fail']]
            const [collection, id] = String(path).split('/')
            if (collection !== 'agentPackets') return () => {}
            listeners[id] = { next, fail }
            opened.push(id)
            return () => closed.push(id)
        },
        /** Null packet ids mean there is no document. */
        send: (id: string, packetIds: string[] | null, { fromCache = false, fields = {} } = {}) => {
            const data = packetIds ? saved(packetIds, fields) : undefined
            listeners[id].next({ id, exists: () => data !== undefined, data: () => data, metadata: { fromCache } })
        },
        fail: (id: string) => listeners[id].fail(new Error('permission-denied')),
    }
}
